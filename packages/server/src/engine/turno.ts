/**
 * La orquestación de un turno.
 *
 * El orden importa y no es negociable:
 *
 *   precarga (sin IA) → Director (y árbitro) → reparto, si el Director pide a
 *   alguien → Narrador (en streaming) → **responder** → post-proceso
 *
 * El post-proceso va detrás de la respuesta a propósito. Extraer memoria,
 * mover estados y empujar hilos cuesta varios segundos, y hacer esperar al
 * jugador por trabajo que no va a leer es la forma más tonta de arruinar el
 * ritmo de una lectura.
 */

import {
  JUGADOR,
  type CosteTurno,
  type DecisionDirector,
  type DecisionTurno,
  type DestinoSalto,
  type EntradaDirector,
  type Escena,
  type LlegadaGuardada,
  type ResenaEnContexto,
  type TiradaGuardada,
  type Turno,
} from '@umbral/shared';
import type { Db } from '../db/client.js';
import { USO_CERO, estimarSalida, type EtiquetaLlamada, type ProveedorModelo, type Uso } from '../llm/provider.js';
import { registrarCambio, sellarEfectos } from '../db/repos/efecto.js';
import { crearPersonajeDePartida, guardarEstado } from '../db/repos/personaje.js';
import { elencoTrasDecision } from './escena.js';
import { repartir, resolverEleccion, type ContextoReparto, type PersonajeNuevoValido } from './reparto.js';
import type { ProveedorEmbeddings } from '../embeddings/index.js';
import { nuevoId } from '../util/id.js';
import { fijarTurnoActual, obtenerHistoria } from '../db/repos/historia.js';
import { guardarPuerta, guardarResultadoMotor, guardarTurno, obtenerTurno, ramaHasta } from '../db/repos/turno.js';
import { condicionesActivas, restaEn } from '../db/repos/condicion.js';
import { listarAtributos, listarObjetos } from '../db/repos/registro.js';
import { aplicarPresentaciones } from '../db/repos/conocidos.js';
import { abrirEscena, siguienteIndiceDeEscena, turnosEnEscena } from '../db/repos/escena.js';
import {
  aplicarRitmo,
  corregirPorProsa,
  instantesSeguidosEn,
  resolverRitmo,
} from './ritmo.js';
import { formatearMomento } from './reloj.js';
import { montarEntradaDirector } from './precarga.js';
import { dirigir } from './director.js';
import { MODO_PUERTA, M_PALABRAS, PuertaDeSalida, contarPalabras, type ModoPuerta } from './puerta/puerta.js';
import { crearJuez, type JuezPuerta } from './puerta/juez.js';
import { montarContextoNarracion, narrar, narrarContinuacion } from './narrador.js';
import { postprocesar } from './postproceso.js';
import type { ColaRetratos } from './retratos/cola.js';
import type { CarpetasRetratos } from './retratos/almacen.js';
import { arbitrar, sanearIntento, type IntentoPropuesto } from './arbitro.js';
import { resolverIntento, semillaDe, textoDeResultado, type IntentoSaneado, type ResultadoTirada } from './tirada.js';
import { aplicarIntento, aliadosEntre, costeEnPalabras, dificultadDe } from './intento.js';
import type { ResultadoPrecarga } from './precarga.js';

/** Sin ficha todavía, el protagonista vale esto en cualquier clave (S18). */
const VALOR_SIN_FICHA = 50;

export interface OpcionesTurno {
  db: Db;
  proveedor: ProveedorModelo;
  embeddings?: ProveedorEmbeddings;
  historiaId: string;
  entradaJugador: string;
  /** La nota del "así no": rebobinar dirigiendo en vez de volver a tirar. */
  notaDelJugador?: string | null;
  /** Para regenerar: el turno del que debe colgar el nuevo. */
  padreForzado?: string | null;
  /**
   * El salto que pide el jugador, aceptando la oferta del Director o cortando
   * por su cuenta. Cuando viene, manda sobre lo que el Director decidiera: el
   * ritmo es suyo, y esa es la mitad del trato que le devuelve el control.
   */
  saltoPedido?: DestinoSalto | null;
  /** La puerta de salida (F9): 'medida' observa y 'corte' corta. Solo para las pruebas; por defecto, `MODO_PUERTA`. */
  modoPuerta?: ModoPuerta;
  /**
   * El juez de la puerta, que absuelve o confirma las frases que R1 rechaza. Sin
   * la opción, el turno crea el de verdad (`crearJuez`, paso 'puerta'); con null,
   * la puerta va sin juez. Solo las pruebas lo cambian.
   */
  juezPuerta?: JuezPuerta | null;
  /** La cola de retratos de los personajes de partida; sin ella, el post-proceso no encola. */
  retratos?: ColaRetratos | null;
  /** Las carpetas de retratos (las del contexto); sin ellas, la pasada de lo resuelto no mira retratos. */
  carpetas?: CarpetasRetratos;
}

export type EventoMotor =
  | { tipo: 'pensando'; fase: 'director' | 'narrador' }
  | { tipo: 'decision'; decision: DecisionTurno; descartes: string[] }
  /**
   * `presentados`: los ids que la puerta de salida ya aceptó como presentación en
   * este turno (sus `confirmadas`), con este fragmento incluido. Es solo para la
   * ruta, que los da por conocidos al velar el stream, como quedarán al guardar el
   * turno; no viaja al jugador. Solo crece a lo largo del turno.
   */
  | { tipo: 'fragmento'; texto: string; presentados: string[] }
  /** El motor dice lo que el Narrador no llegó a contar (la puerta cortó antes del resultado de la tirada). */
  | { tipo: 'aviso_motor'; texto: string }
  | { tipo: 'fin'; turno: Turno }
  | {
      /**
       * El post-proceso ha terminado.
       *
       * Llega segundos después de 'fin', con el stream todavía abierto. Sin
       * él, las sugerencias y los estados que el post-proceso escribe no se
       * veían hasta la siguiente recarga: el lector se pintaba en 'fin', que
       * es antes de que existieran.
       */
      tipo: 'listo';
    }
  | { tipo: 'error'; mensaje: string };

/**
 * El post-proceso en curso de cada historia.
 *
 * Mientras dura, el turno siguiente de esa historia espera: así el Director no
 * lee memoria a medio escribir y los `registrarCambio` de dos turnos no se
 * intercalan. Rebobinar, regenerar, activar y borrar esperan lo mismo.
 */
const postprocesoEnCurso = new Map<string, Promise<void>>();

export function esperarPostproceso(historiaId: string): Promise<void> {
  return postprocesoEnCurso.get(historiaId) ?? Promise.resolve();
}

/**
 * Genera un turno y va emitiendo lo que ocurre.
 *
 * El consumidor recibe el evento 'fin' en cuanto el turno está guardado. El
 * post-proceso ya está lanzado para entonces (aunque el consumidor deje de
 * leer, sigue), y el turno siguiente de la historia lo espera.
 */
export async function* jugarTurno(
  opciones: OpcionesTurno,
): AsyncGenerator<EventoMotor, void, void> {
  const { db, proveedor, historiaId } = opciones;
  const turnoId = nuevoId('turno');

  // Cronómetro por fase. La latencia hasta la primera palabra es lo que decide
  // si el turno se siente vivo o colgado, y sin medirla solo se puede suponer.
  const cronometro = { inicio: Date.now(), precarga: 0, director: 0, narrador: 0 };
  const marcar = () => Date.now() - cronometro.inicio;

  await esperarPostproceso(historiaId);

  yield { tipo: 'pensando', fase: 'director' };

  const precarga = await montarEntradaDirector(db, {
    historiaId,
    entradaJugador: opciones.entradaJugador,
    notaDelJugador: opciones.notaDelJugador ?? null,
    ...(opciones.embeddings ? { embeddings: opciones.embeddings } : {}),
  });
  const { entrada, turnoPadre, candidatos, calendario, escenaEnCurso, rama } = precarga;

  const padre =
    opciones.padreForzado !== undefined && opciones.padreForzado !== null
      ? { id: opciones.padreForzado, indice: (turnoPadre?.indice ?? 0) }
      : turnoPadre;

  cronometro.precarga = marcar();

  // El árbitro corre a la vez que el Director, con la misma entrada: no añade espera.
  const [{ decision, uso: usoDirector, descartes }, arbitraje] = await Promise.all([
    dirigir(proveedor, entrada, { paso: 'director', historiaId, turnoId }),
    precarga.contextoArbitro
      ? arbitrar(proveedor, precarga.contextoArbitro, { paso: 'arbitro', historiaId, turnoId })
      : Promise.resolve({ intento: null, uso: USO_CERO }),
  ]);
  cronometro.director = marcar();

  const indice = (padre?.indice ?? -1) + 1;
  // La tirada se resuelve aquí, antes de narrar: el motor la calcula, el modelo solo la propuso.
  // Las condiciones cuentan solo en la rama de la que cuelga el turno nuevo.
  const ramaIds =
    padre && padre.id !== turnoPadre?.id
      ? (await ramaHasta(db, padre.id)).map((t) => t.id)
      : rama.map((t) => t.id);
  /*
   * El reparto (F8b) va después del Director porque depende de su decisión, y
   * a la vez que la tirada: no se necesitan. La tirada no cuenta con quien
   * llega, que el árbitro no conocía.
   */
  const [tirada, reparto] = await Promise.all([
    arbitraje.intento
      ? resolverTirada(db, precarga, decision, arbitraje.intento, { historiaId, turnoId, indice, ramaIds })
      : Promise.resolve(null),
    resolverLlegada(proveedor, precarga, decision, { paso: 'reparto', historiaId, turnoId }),
  ]);
  if (tirada) descartes.push(...tirada.descartes);
  descartes.push(...reparto.descartes);
  const llegada = reparto.llegada;

  // Quien llega entra en escena este mismo turno, con el papel como motivo.
  const decisionConLlegada: DecisionDirector = llegada
    ? { ...decision, entran: [...decision.entran, llegada.entra] }
    : decision;
  // El nuevo aún no tiene fila: el Narrador y el post-proceso lo conocen por aquí.
  const entradaConLlegada: EntradaDirector = llegada?.nuevo
    ? {
        ...entrada,
        elenco: [...entrada.elenco, llegada.resena!],
        menores: llegada.nuevo.fijos.menor !== false ? [...entrada.menores, llegada.nuevo.id] : entrada.menores,
      }
    : entrada;

  /*
   * La oferta de salto aún no existe: se rellena al final del turno.
   *
   * Un personaje nuevo no va en este evento: su fila aún no existe, así que el
   * velo de la API no lo conoce y su id saldría crudo. Llega en 'fin', ya
   * guardado y velado. Uno del elenco sí va: el velo ya lo conoce.
   */
  const decisionDelEvento = llegada?.nuevo ? decision : decisionConLlegada;
  yield {
    tipo: 'decision',
    decision: {
      ...decisionDelEvento,
      ofertaDeSalto: null,
      tirada: tirada?.guardada ?? null,
      llegada: llegada && !llegada.nuevo ? llegada.guardada : null,
      // Las escribe el post-proceso con guardarResultadoMotor; aquí nacen sin calcular.
      senales: null,
    },
    descartes,
  };

  yield { tipo: 'pensando', fase: 'narrador' };

  /*
   * El ritmo se resuelve aquí, entre el Director y el Narrador.
   *
   * Tiene que ser antes de narrar porque el Narrador necesita el propósito de
   * la escena y saber si su pasaje abre después de un salto. Y solo se
   * RESUELVE: escribir es más abajo, cuando el turno ya exista y los efectos
   * puedan colgar de él.
   */
  const historiaActual = await obtenerHistoria(db, historiaId);
  if (!historiaActual) throw new Error(`No existe la historia ${historiaId}`);

  /*
   * El destino lo fija el motor aunque el Director ya lo sepa.
   *
   * Es un cinturón: al Director se le ha dicho el salto en su prompt y debería
   * devolverlo tal cual, pero si se desvía, el jugador pidió una cosa concreta
   * y eso es lo que tiene que pasar.
   */
  const decisionEfectiva: DecisionDirector = opciones.saltoPedido
    ? {
        ...decisionConLlegada,
        escena: {
          accion: 'corta',
          salto: {
            hasta: opciones.saltoPedido,
            etiqueta: etiquetaDe(opciones.saltoPedido),
          },
          nueva: decision.escena.nueva ?? {
            titulo: 'Más adelante',
            lugar: escenaEnCurso?.lugar ?? '',
            proposito: '',
            condicionSalida: '',
          },
        },
      }
    : decisionConLlegada;

  const turnosEnEscenaActual = escenaEnCurso ? await turnosEnEscena(db, escenaEnCurso.id) : 0;
  const resolucion = resolverRitmo({
    decision: decisionEfectiva,
    calendario,
    relojActual: historiaActual.relojMinuto,
    climaActual: historiaActual.clima,
    escenaAbierta: escenaEnCurso,
    siguienteIndice: await siguienteIndiceDeEscena(db, historiaId),
    instantesSeguidos: instantesSeguidosEn(rama),
    turnosEnEscena: turnosEnEscenaActual,
    saltoDelJugador: Boolean(opciones.saltoPedido),
  });

  const contexto = await montarContextoNarracion(
    db,
    historiaId,
    entradaConLlegada,
    decisionConLlegada,
    candidatos,
    {
      resolucion,
      escenaEnCurso,
      // El momento de DESPUÉS del salto: el de la entrada es el de antes.
      momento: formatearMomento(calendario, resolucion.minutoNuevo, resolucion.clima),
      momentoAnterior: entrada.historia.momento,
    },
    {
      resultado: tirada?.resultado ? textoDeResultado(tirada.resultado) : null,
      // Las que ya tenía el protagonista, antes de lo que cueste esta tirada.
      condiciones: await tiposDeCondicionesActivas(db, historiaId, indice, ramaIds),
    },
    llegada?.nuevo ? { ...llegada.nuevo, historiaId } : null,
    { indice, ramaIds },
  );

  let usoNarrador: Uso = USO_CERO;
  // Para estimar el coste si el stream se corta y no llega su `fin`: igual que `ConRegistro`.
  let usoInicio: Uso = USO_CERO;
  let caracteresDeSalida = 0;
  let llegoElFin = false;

  let primeraPalabra = 0;

  /*
   * La puerta de salida (F9). El estado de partida es lo que el motor sabe antes
   * de que el Narrador escriba: la entrada, la tirada, quién está presentado.
   */
  // MODO_PUERTA_PRUEBAS solo lo fija vitest.config.ts; en producción no existe y manda MODO_PUERTA.
  const modoPuerta =
    opciones.modoPuerta ?? (process.env.MODO_PUERTA_PRUEBAS === 'medida' ? 'medida' : MODO_PUERTA);
  const juezPuerta =
    opciones.juezPuerta === undefined
      ? crearJuez(proveedor, { paso: 'puerta', historiaId, turnoId })
      : (opciones.juezPuerta ?? undefined);
  const puerta = new PuertaDeSalida(
    modoPuerta,
    {
      entrada: opciones.entradaJugador,
      acto: tirada?.guardada?.acto ?? null,
      plantillaResultado: tirada?.resultado ? textoDeResultado(tirada.resultado) : null,
      nombrables: contexto.conocidos.nombrables,
      conocidos: [...contexto.conocidos.conocidos],
      presenta: decision.presenta,
      confirmadas: [],
      resultadoContado: false,
    },
    juezPuerta,
  );

  for await (const fragmento of narrar(proveedor, contexto, { paso: 'narrador', historiaId, turnoId })) {
    if (fragmento.tipo === 'texto' && fragmento.texto) {
      if (!primeraPalabra) primeraPalabra = marcar();
      caracteresDeSalida += fragmento.texto.length;
      const { soltar, cortar } = await puerta.añadir(fragmento.texto);
      if (soltar) yield { tipo: 'fragmento', texto: soltar, presentados: puerta.confirmadas };
      if (cortar) break;
    } else if (fragmento.tipo === 'inicio' && fragmento.uso) {
      usoInicio = fragmento.uso;
    } else if (fragmento.tipo === 'pensamiento') {
      caracteresDeSalida += fragmento.caracteres ?? 0;
    } else if (fragmento.tipo === 'fin' && fragmento.uso) {
      usoNarrador = fragmento.uso;
      llegoElFin = true;
    }
  }
  if (!llegoElFin && puerta.fueCortado) {
    usoNarrador = { ...usoInicio, salida: estimarSalida(caracteresDeSalida) };
  }
  const cierre = await puerta.cerrar();
  if (cierre.soltar) yield { tipo: 'fragmento', texto: cierre.soltar, presentados: puerta.confirmadas };
  // En medida, la prosa entera; en corte, hasta la última frase que pasó.
  let prosa = puerta.textoSoltado;
  const registroPuerta = puerta.registro(puerta.textoRecibido);

  /*
   * La continuación: si la puerta cortó y lo soltado no llega a M_PALABRAS, el
   * Narrador sigue desde ahí en una segunda llamada, con su propia puerta (que
   * parte del estado de la primera). Un solo intento: si también corta, se queda
   * así. Una puerta averiada no corta, así que un turno que ya va sin puerta
   * nunca llega aquí.
   */
  let puertaFinal = puerta;
  if (puerta.fueCortado && !registroPuerta.error && contarPalabras(puerta.textoSoltado) < M_PALABRAS) {
    const p2 = puerta.paraContinuar();
    // El separador sale con el primer fragmento de la continuación, y solo si sale alguno.
    const separador = puerta.textoSoltado === '' || puerta.textoSoltado.endsWith('\n') ? '' : '\n\n';
    let separadorEmitido = false;
    let empezada = false;
    let uso2: Uso = USO_CERO;
    let usoInicio2: Uso = USO_CERO;
    let caracteres2 = 0;
    let llegoElFin2 = false;
    try {
      const regla = registroPuerta.corte?.regla ?? 'R1';
      for await (const fragmento of narrarContinuacion(proveedor, contexto, puerta.textoSoltado, regla, {
        paso: 'narrador',
        historiaId,
        turnoId,
      })) {
        if (fragmento.tipo === 'texto' && fragmento.texto) {
          caracteres2 += fragmento.texto.length;
          // El blanco con que empiece la continuación sobra: el separador ya abre el párrafo.
          const texto = empezada ? fragmento.texto : fragmento.texto.replace(/^\s+/, '');
          if (!texto) continue;
          empezada = true;
          const { soltar, cortar } = await p2.añadir(texto);
          if (soltar) {
            if (!separadorEmitido && separador) yield { tipo: 'fragmento', texto: separador, presentados: p2.confirmadas };
            separadorEmitido = true;
            yield { tipo: 'fragmento', texto: soltar, presentados: p2.confirmadas };
          }
          if (cortar) break;
        } else if (fragmento.tipo === 'inicio' && fragmento.uso) {
          usoInicio2 = fragmento.uso;
        } else if (fragmento.tipo === 'pensamiento') {
          caracteres2 += fragmento.caracteres ?? 0;
        } else if (fragmento.tipo === 'fin' && fragmento.uso) {
          uso2 = fragmento.uso;
          llegoElFin2 = true;
        }
      }
      const cierre2 = await p2.cerrar();
      if (cierre2.soltar) {
        if (!separadorEmitido && separador) yield { tipo: 'fragmento', texto: separador, presentados: p2.confirmadas };
        separadorEmitido = true;
        yield { tipo: 'fragmento', texto: cierre2.soltar, presentados: p2.confirmadas };
      }
      prosa = puerta.textoSoltado + (separadorEmitido ? separador : '') + p2.textoSoltado;
      registroPuerta.continuacion = {
        palabras: contarPalabras(p2.textoSoltado),
        cortada: p2.fueCortado,
        corte: p2.registro(p2.textoRecibido).corte,
      };
      puertaFinal = p2;
    } catch (error) {
      // Si la continuación falla, la prosa se queda con lo de la primera puerta y el turno sigue.
      // Si ya había soltado algo, el jugador lo vio: se guarda también, para que la rama sea lo que leyó,
      // y el aviso del motor y las presentaciones salen de esa segunda puerta.
      if (separadorEmitido) {
        prosa = puerta.textoSoltado + separador + p2.textoSoltado;
        puertaFinal = p2;
        registroPuerta.continuacion = {
          palabras: contarPalabras(p2.textoSoltado),
          cortada: true,
          corte: p2.registro(p2.textoRecibido).corte,
        };
      }
      console.error('  La continuación del Narrador falló; el pasaje se queda corto:', error instanceof Error ? error.message : error);
    }
    if (!llegoElFin2) uso2 = { ...usoInicio2, salida: estimarSalida(caracteres2) };
    usoNarrador = {
      entrada: usoNarrador.entrada + uso2.entrada,
      salida: usoNarrador.salida + uso2.salida,
      cacheados: usoNarrador.cacheados + uso2.cacheados,
      escrituraCache: usoNarrador.escrituraCache + uso2.escrituraCache,
    };
  }

  /*
   * Si se cortó antes de que el resultado de la tirada se contara, lo dice el
   * motor: sin esto el jugador se quedaría sin saber cómo le fue.
   */
  const lineaMotor =
    puerta.fueCortado && tirada?.resultado && !(puertaFinal.resultadoContado || puerta.resultadoContado)
      ? textoDeResultado(tirada.resultado)
      : null;
  const tiradaGuardada = tirada?.guardada ? { ...tirada.guardada, lineaMotor } : null;
  if (lineaMotor) yield { tipo: 'aviso_motor', texto: lineaMotor };
  // La puerta lo cortó todo, también la continuación: el jugador no se queda ante un blanco sin saber por qué.
  if (puerta.fueCortado && !prosa.trim()) {
    registroPuerta.vacio = true;
    console.error('  [puerta] el pasaje quedó vacío tras el corte y la continuación');
    yield {
      tipo: 'aviso_motor',
      texto: 'El Narrador no pudo escribir este pasaje sin decidir por ti. Regenera el turno o escribe otra acción.',
    };
  }
  cronometro.narrador = marcar();

  // Con la prosa ya escrita, el motor puede enmendar una banda que el Director
  // eligió a ciegas: un pasaje con conversación no dura un minuto.
  const ritmoFinal = corregirPorProsa(resolucion, prosa);
  const enmendado = ritmoFinal.minutosTranscurridos !== resolucion.minutosTranscurridos;

  /*
   * El registro por turno.
   *
   * Lleva el ritmo además de la latencia porque las dos cosas se miran juntas:
   * "va lento" puede ser el Director tardando o la ficción sin avanzar, y son
   * problemas distintos con arreglos distintos.
   */
  const seg = (ms: number) => `${(ms / 1000).toFixed(1)}s`;
  console.log(
    `  turno ${indiceDelTurno(padre)}: precarga ${seg(cronometro.precarga)} · ` +
      `director ${seg(cronometro.director - cronometro.precarga)} · ` +
      `primera palabra ${seg(primeraPalabra)} · total ${seg(cronometro.narrador)}`,
  );
  /*
   * Lo que el motor HIZO, no lo que el Director pidió.
   *
   * El registro decía "corta" en turnos donde el suelo de escena había
   * bloqueado el corte, que es justo la información que uno necesita cuando
   * está mirando por qué el ritmo va como va.
   */
  const queHizo = ritmoFinal.ofertaDeSalto
    ? 'ofrece corte'
    : ritmoFinal.escenaACerrar
      ? 'corta'
      : decision.escena.accion === 'corta'
        ? 'continua (corte bloqueado)'
        : 'continua';

  console.log(
    `           ${queHizo} · ${decision.avance}` +
      `${enmendado ? ' → breve (enmendado por la prosa)' : ''} · ` +
      `+${ritmoFinal.minutosTranscurridos} min · ` +
      `${prosa.split(/\s+/).filter(Boolean).length} palabras (${decision.compas})` +
      `${ritmoFinal.ofertaDeSalto ? ` → ${ritmoFinal.ofertaDeSalto.etiqueta}` : ''}` +
      (entrada.respiroPendiente
        ? ` · respiro sugerido (${entrada.respiroPendiente.causa}) → ${decision.compas === 'respiro' ? 'elegido' : 'aplazado'}`
        : '') +
      (registroPuerta.corte
        ? ` · puerta: ${registroPuerta.corte.regla} «${registroPuerta.corte.motivo}» ` +
          `(${modoPuerta === 'corte' ? 'cortó' : 'cortaría'} a ${registroPuerta.corte.palabrasAntes} palabras)`
        : ''),
  );

  const turno: Turno = {
    id: turnoId,
    historiaId,
    padreId: padre?.id ?? null,
    indice,
    entradaJugador: opciones.entradaJugador,
    prosa,
    // La oferta de salto la pone el motor, no el modelo: es lo que el Director
    // pidió y el motor decidió preguntar antes de hacer.
    // La tirada también es del motor, y sobrescribe cualquier valor.
    decisionDirector: {
      ...decisionConLlegada,
      ofertaDeSalto: ritmoFinal.ofertaDeSalto,
      tirada: tiradaGuardada,
      llegada: llegada?.guardada ?? null,
      // Las escribe el post-proceso con guardarResultadoMotor; aquí nacen sin calcular.
      senales: null,
    },
    notaDelJugador: opciones.notaDelJugador ?? null,
    coste: sumarCoste(usoDirector, usoNarrador),
    escenaId: ritmoFinal.escenaId,
    sugerencias: [],
    minuto: ritmoFinal.minutoNuevo,
    memoria: null,
    lugarFinal: null,
    creadoEn: new Date().toISOString(),
  };

  await guardarTurno(db, turno);
  // Solo si hay algo que anotar: un pasaje limpio deja `puerta` en null. Los rechazos absueltos también se anotan, para medir.
  if (registroPuerta.rechazos.length > 0) {
    try {
      await guardarPuerta(db, turno.id, registroPuerta);
    } catch (error) {
      console.error('  No se pudo guardar el registro de la puerta:', error instanceof Error ? error.message : error);
    }
  }

  /*
   * El personaje nuevo se escribe aquí y no antes de narrar: sus efectos cuelgan
   * del turno, que tiene que existir. Va en una transacción con su estado; si
   * falla, no queda nada y el turno sigue sin él.
   */
  let decisionAlPostproceso = decisionConLlegada;
  let entradaAlPostproceso = entradaConLlegada;
  if (llegada?.nuevo) {
    const nuevo = llegada.nuevo;
    try {
      await db.transaction(async (tx) => {
        await crearPersonajeDePartida(tx, turno.id, historiaId, nuevo);
        await registrarCambio(tx, turno.id, 'personaje_estado', [nuevo.id, historiaId]);
        await guardarEstado(tx, {
          personajeId: nuevo.id,
          historiaId,
          ubicacion: contexto.ritmo.lugar || null,
          situacionActual: '',
          ultimaAparicion: indice,
        });
      });
      console.log(`  reparto: llega ${nuevo.id} (${llegada.guardada.papel})`);
    } catch (error) {
      console.error('  No se pudo crear el personaje nuevo; el turno sigue sin él:', error instanceof Error ? error.message : error);
      decisionAlPostproceso = decision;
      entradaAlPostproceso = entrada;
      if (turno.decisionDirector) {
        turno.decisionDirector = {
          ...turno.decisionDirector,
          entran: turno.decisionDirector.entran.filter((e) => e.personajeId !== nuevo.id),
          llegada: null,
        };
        try {
          await guardarTurno(db, turno);
        } catch (e) {
          console.error('  Tampoco se pudo quitar al personaje de la decisión guardada:', e instanceof Error ? e.message : e);
        }
      }
    }
  }

  // El turno ya está guardado y leído: si esto falla, se pierde la presentación
  // (el nombre sigue velado, que es lo seguro), no el turno.
  // Cuántas fueron nuevas de verdad: es una señal de avance (F10).
  let presentados = 0;
  try {
    presentados = (
      await aplicarPresentaciones(db, turno.id, historiaId, decision.presenta, puertaFinal.confirmadas, contexto.conocidos.nombrables)
    ).length;
  } catch (error) {
    console.error('  No se pudieron aplicar las presentaciones:', error);
  }
  /*
   * El coste de la tirada, en una transacción: si algo falla, no queda nada a
   * medias. El turno sigue con la tirada guardada y sin coste.
   */
  // Lo que el post-proceso sabe de la tirada: sin coste aplicado, es como si no la hubiera
  // y el protagonista progresa por el esfuerzo normal.
  let tiradaAlPostproceso = turno.decisionDirector?.tirada ?? null;
  if (tirada?.intento && tirada.resultado) {
    const { intento, resultado, presentes } = tirada;
    try {
      await db.transaction((tx) =>
        aplicarIntento(tx, {
          turnoId: turno.id,
          historiaId,
          indice,
          intento,
          resultado,
          presentes,
          nombreJugador: entrada.historia.nombreJugador,
        }),
      );
    } catch (error) {
      console.error('  No se pudo aplicar el coste de la tirada:', error instanceof Error ? error.message : error);
      // La transacción no dejó nada: la tirada guardada no puede decir que hubo coste.
      tiradaAlPostproceso = null;
      const guardada = turno.decisionDirector?.tirada;
      if (turno.decisionDirector && guardada) {
        turno.decisionDirector = { ...turno.decisionDirector, tirada: { ...guardada, coste: null } };
        try {
          await guardarTurno(db, turno);
        } catch (e) {
          console.error('  Tampoco se pudo quitar el coste de la tirada guardada:', e instanceof Error ? e.message : e);
        }
      }
    }
  }
  await aplicarRitmo(db, turno.id, historiaId, ritmoFinal);
  await fijarTurnoActual(db, historiaId, turno.id);

  // El turno ya está guardado: la cuenta lo incluye.
  const turnosEnEscenaFinal = await turnosEnEscena(db, ritmoFinal.escenaId);

  // Se lanza y se registra ANTES de emitir 'fin', para que ningún turno nuevo
  // pueda colarse entre medias; si el consumidor deja de leer, sigue igual.
  const enCurso = postprocesar({
    db,
    proveedor,
    ...(opciones.embeddings ? { embeddings: opciones.embeddings } : {}),
    retratos: opciones.retratos ?? null,
    ...(opciones.carpetas ? { carpetas: opciones.carpetas } : {}),
    historiaId,
    turnoId: turno.id,
    indice,
    entrada: entradaAlPostproceso,
    decision: decisionAlPostproceso,
    prosa,
    minutosTranscurridos: ritmoFinal.minutosTranscurridos,
    proposito: resolucion.escenaNueva?.proposito ?? escenaEnCurso?.proposito ?? '',
    escenaCerrada: ritmoFinal.escenaACerrar,
    minutoActual: ritmoFinal.minutoNuevo,
    turnosEnEscena: turnosEnEscenaFinal,
    tirada: tiradaAlPostproceso,
    // Lo que el motor HIZO, como en el registro de arriba: un corte que cierra la
    // escena abierta y abre otra. La escena de relleno de una partida vieja no cuenta.
    escenaNueva: ritmoFinal.escenaACerrar !== null && ritmoFinal.escenaNueva !== null,
    presentados,
  })
    .then(() => undefined)
    .catch(async (error: unknown) => {
      console.error('  post-proceso: falló —', error instanceof Error ? error.message : error);
      // Lo ya escrito (presentaciones, coste de la tirada) se sella igual (S25):
      // sin sello, volver a esta rama no lo rehace.
      try {
        await sellarEfectos(db, turno.id);
      } catch (e) {
        console.error('  post-proceso: tampoco se pudo sellar —', e instanceof Error ? e.message : e);
      }
      // Sin post-proceso no se sabe si el turno avanzó: ni cuenta para el bucle ni lo corta.
      // Si llegó a escribir las señales antes de fallar (al sellar), se quedan.
      try {
        const guardado = await obtenerTurno(db, turno.id);
        if (guardado?.decisionDirector?.senales == null) await guardarResultadoMotor(db, turno.id, 'desconocido');
      } catch (e) {
        console.error('  post-proceso: tampoco se pudieron guardar las señales —', e instanceof Error ? e.message : e);
      }
    });
  postprocesoEnCurso.set(historiaId, enCurso);
  void enCurso.finally(() => {
    if (postprocesoEnCurso.get(historiaId) === enCurso) postprocesoEnCurso.delete(historiaId);
  });

  // El jugador ya puede leer. Todo lo que viene después es trabajo invisible.
  yield { tipo: 'fin', turno };

  await enCurso;

  // El post-proceso ha escrito sugerencias, estados y memoria. El lector se
  // pintó en 'fin', que fue antes de todo eso: hay que avisarle.
  yield { tipo: 'listo' };
}

/**
 * Variante bloqueante, para pruebas y para el cargador de mundos: juega el
 * turno entero, post-proceso incluido, y devuelve el resultado.
 */
export async function jugarTurnoCompleto(opciones: OpcionesTurno): Promise<Turno> {
  let turno: Turno | null = null;
  for await (const evento of jugarTurno(opciones)) {
    if (evento.tipo === 'fin') turno = evento.turno;
    if (evento.tipo === 'error') throw new Error(evento.mensaje);
  }
  if (!turno) throw new Error('El turno no llegó a generarse');
  return turno;
}

/** Crea el turno raíz de una historia a partir de la escena inicial del mundo. */
export async function abrirHistoria(
  db: Db,
  historiaId: string,
  escenaInicial: string,
  apertura: { lugar?: string; proposito?: string; condicionSalida?: string; titulo?: string } = {},
): Promise<Turno> {
  const historia = await obtenerHistoria(db, historiaId);
  if (!historia) throw new Error(`No existe la historia ${historiaId}`);

  /*
   * El propósito de la apertura lo declara el MUNDO.
   *
   * El Director solo le pone propósito a las escenas que abre él, y la primera
   * no la abre: sin esto, los primeros turnos de toda partida corrían sin
   * objetivo —y el propósito es justo lo que evita que el Narrador decore—.
   */
  const escena: Escena = {
    id: nuevoId('esc'),
    historiaId,
    indice: 1,
    titulo: apertura.titulo ?? 'Apertura',
    lugar: apertura.lugar ?? '',
    proposito: apertura.proposito ?? '',
    condicionSalida: apertura.condicionSalida ?? '',
    minutoInicio: 0,
    minutoFin: null,
    estado: 'abierta',
  };
  await abrirEscena(db, escena);

  const turno: Turno = {
    id: nuevoId('turno'),
    historiaId,
    padreId: null,
    indice: 0,
    entradaJugador: '',
    prosa: escenaInicial,
    decisionDirector: null,
    notaDelJugador: null,
    coste: null,
    escenaId: escena.id,
    sugerencias: [],
    minuto: historia.relojMinuto,
    memoria: 'ok',
    lugarFinal: null,
    creadoEn: new Date().toISOString(),
  };

  await guardarTurno(db, turno);
  await fijarTurnoActual(db, historiaId, turno.id);
  return turno;
}

/**
 * Cómo se lee cada salto en voz alta.
 *
 * Vive aquí y no en el reloj porque es texto de cara al jugador: el reloj hace
 * aritmética, esto es la etiqueta del botón.
 */
const ETIQUETAS: Record<DestinoSalto, string> = {
  mas_tarde: 'un rato después',
  esa_tarde: 'esa tarde',
  esa_noche: 'esa noche',
  dia_siguiente: 'a la mañana siguiente',
  dias_despues: 'unos días después',
  semana_despues: 'una semana después',
};

const etiquetaDe = (destino: DestinoSalto) => ETIQUETAS[destino];

const indiceDelTurno = (padre: { indice: number } | null | undefined) =>
  (padre?.indice ?? -1) + 1;

interface TiradaResuelta {
  guardada: TiradaGuardada | null;
  intento: IntentoSaneado | null;
  resultado: ResultadoTirada | null;
  /** Los presentes del turno, sin el protagonista. */
  presentes: string[];
  descartes: string[];
}

/**
 * Sanea lo que propuso el árbitro y tira. Los presentes son los de ahora más
 * los que entran según el Director. Si algo falla, el turno sigue sin tirada.
 */
async function resolverTirada(
  db: Db,
  precarga: ResultadoPrecarga,
  decision: DecisionDirector,
  propuesto: IntentoPropuesto,
  c: { historiaId: string; turnoId: string; indice: number; ramaIds: string[] },
): Promise<TiradaResuelta | null> {
  try {
    const { entrada, sistema, bandas, contextoArbitro } = precarga;
    const presentes = [
      ...new Set([...entrada.enEscenaAhora, ...decision.entran.map((e) => e.personajeId)]),
    ].filter((id) => id !== JUGADOR);

    const { intento, descartes } = sanearIntento(propuesto, {
      ejes: sistema.atributos.map((a) => a.clave),
      presentes,
      conBandas: new Set(presentes.filter((id) => bandas.has(id))),
      obstaculos: new Set(sistema.obstaculos.map((o) => o.id)),
      entradaJugador: entrada.entradaJugador,
      // Los mismos que vio el árbitro: solo lo que sabe el protagonista, comprobado aquí aunque el prompt falle.
      hechosVivos: new Map((contextoArbitro?.hechos ?? []).map((h) => [h.id, h.entidades])),
      aliadosPresentes: (await aliadosEntre(db, c.historiaId, presentes)).length,
    });
    for (const d of descartes) console.log(`  árbitro: ${d}`);
    if (!intento) return { guardada: null, intento: null, resultado: null, presentes, descartes };

    const valor =
      (await listarAtributos(db, c.historiaId, JUGADOR)).find((a) => a.clave === intento.clave)?.valor ??
      VALOR_SIN_FICHA;
    const dificultad = dificultadDe(
      intento.oposicion,
      presentes.map((id) => {
        const b = bandas.get(id);
        return b ? { id, bandas: b } : { id };
      }),
      sistema,
      intento.clave,
    );
    const resta = restaEn(
      await condicionesActivas(db, c.historiaId, JUGADOR, c.indice, c.ramaIds),
      intento.clave,
    );
    const inventario = (await listarObjetos(db, c.historiaId, JUGADOR)).map((o) => ({
      objetoId: o.id,
      nombre: o.nombre,
    }));
    const resultado = resolverIntento(
      intento,
      valor,
      dificultad,
      resta,
      { tirada: sistema.tirada, costesPorClave: sistema.costesPorClave },
      { oposicionEsPersonaje: presentes.includes(intento.oposicion), inventario },
      semillaDe(c.turnoId, intento.clave),
      sistema.bandas,
    );
    console.log(
      `  tirada: ${intento.clave} contra ${intento.oposicion} · modificador ${resultado.modificador} · ` +
        `dados ${resultado.dados ? resultado.dados.join('+') : '—'} · ${resultado.resultado}`,
    );
    return {
      guardada: {
        clave: intento.clave,
        oposicion: intento.oposicion,
        acto: intento.acto,
        factores: intento.factores,
        modificador: resultado.modificador,
        dados: resultado.dados,
        resultado: resultado.resultado,
        coste: costeEnPalabras(resultado.costes),
        lineaMotor: null,
      },
      intento,
      resultado,
      presentes,
      descartes,
    };
  } catch (error) {
    console.error('  No se pudo resolver la tirada; el turno sigue sin ella:', error instanceof Error ? error.message : error);
    return null;
  }
}

interface LlegadaResuelta {
  guardada: LlegadaGuardada;
  entra: DecisionDirector['entran'][number];
  /** Solo si nace en esta partida. Se escribe cuando el turno ya existe. */
  nuevo: PersonajeNuevoValido | null;
  /** Su reseña, para el Narrador y el post-proceso de este turno. Null si es del elenco. */
  resena: ResenaEnContexto | null;
}

/**
 * Si el Director pidió a alguien, el reparto lo elige o lo inventa y el motor
 * lo valida. Nunca lanza: si algo falla, el turno sigue sin nadie nuevo.
 */
async function resolverLlegada(
  proveedor: ProveedorModelo,
  precarga: ResultadoPrecarga,
  decision: DecisionDirector,
  etiqueta: EtiquetaLlamada,
): Promise<{ llegada: LlegadaResuelta | null; descartes: string[] }> {
  const pedido = decision.pidePersonaje;
  if (!pedido) return { llegada: null, descartes: [] };
  const base = precarga.baseReparto;
  if (!base) return { llegada: null, descartes: ['Reparto: sin contexto, no llega nadie'] };
  try {
    const dentro = new Set(elencoTrasDecision(decision));
    const elenco = base.elenco.map((p) => ({ ...p, enEscena: dentro.has(p.id) }));
    const escena = (decision.escena.accion === 'corta' ? decision.escena.nueva : null) ?? precarga.escenaEnCurso;
    const contexto: ContextoReparto = {
      mundo: base.mundo,
      papel: pedido.papel,
      motivo: pedido.motivo,
      escena: { titulo: escena?.titulo ?? '', lugar: escena?.lugar ?? '', proposito: escena?.proposito ?? '' },
      elenco,
      menoresDelMundo: base.menoresDelMundo,
      epitetosOcupados: base.epitetosOcupados,
    };
    const { eleccion } = await repartir(proveedor, contexto, etiqueta);
    if (!eleccion) return { llegada: null, descartes: ['Reparto: no respondió, no llega nadie'] };

    // Puede lanzar si se agotan los intentos del id: lo recoge el catch.
    const r = resolverEleccion(eleccion, elenco, base.validacion, { papel: pedido.papel, menores: base.menores });
    /*
     * Los descartes del reparto llevan el nombre que propuso el modelo y ids
     * que el velo no conoce: van solo al registro del servidor, nunca al
     * evento ni a «¿Por qué?».
     */
    for (const d of r.descartes) console.log(`  reparto: ${d}`);
    const personajeId = r.existenteId ?? r.personaje?.id ?? null;
    if (!personajeId) {
      return { llegada: null, descartes: ['Reparto: nadie válido, no llega nadie (el detalle, en el registro del servidor)'] };
    }

    const motivoDiegetico = pedido.papel.trim() || r.personaje?.papel || 'llega a la escena';
    return {
      llegada: {
        guardada: { personajeId, nuevo: r.personaje !== null, papel: pedido.papel, motivo: pedido.motivo },
        entra: { personajeId, motivoDiegetico },
        nuevo: r.personaje,
        resena: r.personaje
          ? {
              personajeId,
              nombre: r.personaje.nombre,
              resena: r.personaje.resena,
              situacion: 'despierto',
              turnosAusente: 0,
              ubicacion: null,
            }
          : null,
      },
      descartes: [],
    };
  } catch (error) {
    // El mensaje puede llevar cualquier cosa: al registro, no al evento.
    console.error('  No se pudo resolver el reparto; el turno sigue sin nadie nuevo:', error instanceof Error ? error.message : error);
    return { llegada: null, descartes: ['Reparto: falló, no llega nadie'] };
  }
}

/** Los tipos de las condiciones del protagonista. Si la lectura falla, ninguna: el turno sigue. */
async function tiposDeCondicionesActivas(db: Db, historiaId: string, indice: number, ramaIds: string[]): Promise<string[]> {
  try {
    return (await condicionesActivas(db, historiaId, JUGADOR, indice, ramaIds)).map((c) => c.tipo);
  } catch (error) {
    console.error('  No se pudieron leer las condiciones del protagonista:', error instanceof Error ? error.message : error);
    return [];
  }
}

function sumarCoste(director: Uso, narrador: Uso): CosteTurno {
  return {
    tokensEntradaDirector: director.entrada,
    tokensSalidaDirector: director.salida,
    tokensEntradaNarrador: narrador.entrada,
    tokensSalidaNarrador: narrador.salida,
    tokensCacheados: director.cacheados + narrador.cacheados,
    tokensEscrituraCache: director.escrituraCache + narrador.escrituraCache,
  };
}
