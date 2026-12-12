/**
 * Lo que ocurre DESPUÉS de que el jugador ya esté leyendo.
 *
 * Extraer hechos, mover estados, anotar lo que marcó a alguien, empujar el
 * hilo. Nada de esto debe hacer esperar a nadie: para cuando corre, el pasaje
 * ya está en pantalla.
 *
 * Y una regla que se cumple sin excepción: **antes de tocar cualquier fila se
 * llama a `registrarCambio`**. Es lo que hace que rebobinar sea exacto en vez
 * de aproximado.
 */

import { z } from 'zod';
import {
  JUGADOR,
  MULTITUD,
  SENALES_AVANCE,
  TIPOS_VINCULO,
  type DecisionDirector,
  type SenalAvance,
  type Eco,
  type EntradaDirector,
  type Personaje,
  type Rasgo,
  type RetratosMundo,
  type TiradaGuardada,
} from '@umbral/shared';
import type { Db } from '../db/client.js';
import type { ProveedorModelo } from '../llm/provider.js';
import type { ProveedorEmbeddings } from '../embeddings/index.js';
import { nuevoId } from '../util/id.js';
import { registrarCambio, sellarEfectos } from '../db/repos/efecto.js';
import { guardarHecho, listarHechos, marcarSuperado } from '../db/repos/memoria.js';
import {
  guardarEstado,
  obtenerEstado,
  obtenerExpedientes,
  conRasgosDePartida,
  guardarRasgosEnPartida,
  listarPersonajes,
} from '../db/repos/personaje.js';
import {
  describirMotivo,
  normalizar,
  validarHechos,
  type ContextoValidacion,
  type PersonajeDelReparto,
} from './memoria/validar-hechos.js';
import {
  cerrarHilo,
  formativosPrevios,
  guardarFormativo,
  listarHilos,
  obtenerHilo,
  guardarHilo,
  guardarRelacion,
  obtenerRelacion,
  subirUrgenciaDeIgnorados,
  subirUrgenciaPorTiempo,
} from '../db/repos/hilo.js';
import { elencoTrasDecision } from './escena.js';
import {
  SISTEMA_EXTRACTOR,
  bloqueEstableExtractor,
  mensajeExtractor,
  type ContextoExtractor,
} from './prompts/extractor.js';
import { CUANDO, FRANJAS, minutoRelativo, type Cuando, type Franja } from './calendario.js';
import { guardarFecha } from '../db/repos/fecha.js';
import { aliasAMarcas, marcasAIds, resolverMarcasEn } from './conocidos.js';
import { conocidosDe, nombrablesDe } from '../db/repos/conocidos.js';
import { generarSugerencias } from './sugerencias.js';
import { encolarNacidos, type ColaRetratos } from './retratos/cola.js';
import { fijarLugarFinal, fijarMemoria, guardarResultadoMotor, guardarSugerencias, obtenerTurno, ramaHasta } from '../db/repos/turno.js';
import {
  abrirCondicion,
  condicionesActivas,
  condicionesResueltas,
  resolverCondicion,
  type Condicion,
} from '../db/repos/condicion.js';
import {
  ResueltoEsquema, SIN_RETRATOS, emocionesDelTurno, validarResuelto, variantesParaElPrompt, type ContextoResuelto,
} from './resuelto.js';
import { variantesServibles } from './retratos/servibles.js';
import type { CarpetasRetratos } from './retratos/almacen.js';
import { variantesDe } from './retratos/catalogo.js';
import { guardarRetratos, retratosVigentes } from '../db/repos/retrato.js';
import { romanceProhibido } from './menores.js';
import {
  SISTEMA_RESUELTO,
  bloqueEstableResuelto,
  etiquetasDeHilos,
  mensajeResuelto,
  traducirEtiquetas,
  vivosDelMensaje,
  type HechoParaResuelto,
} from './prompts/resuelto.js';
import { estadoDesdeCondiciones } from './registro-texto.js';
import { asegurarFichas } from './fichas.js';
import { obtenerHistoria } from '../db/repos/historia.js';
import { obtenerMundo } from '../db/repos/mundo.js';
import { aplicarRegistro, rechazoDeMenores, tipoResultante, RELACION_DESCONOCIDO } from './registro.js';
import { acotar100, bandaIndice, cambioRelacion, indiceDeLetra } from './economia.js';
import { valorCentralDeLetra } from './intento.js';
import { guardarAtributo, guardarCabecera, listarAtributos, obtenerCabecera } from '../db/repos/registro.js';
import { aplicarEcosLlegados, marcarEcosAlJugador } from './ecos/llegada.js';
import { ecosQueSabenLosPresentes } from '../db/repos/eco.js';
import { TURNOS_ENTRE_PASADAS, pasadaDeEcos } from './ecos/pasada.js';

/** Cuántos turnos aguanta una grieta sin refuerzo antes de cerrarse. */
const TURNOS_PARA_QUE_CIERRE_UNA_GRIETA = 12;

export const ExtraccionEsquema = z.object({
  hechos: z.array(
    z.object({
      texto: z.string().min(1),
      /** La frase literal del pasaje o de la entrada del jugador que lo respalda. Obligatoria. */
      cita: z.string(),
      importancia: z.number().int().min(1).max(5),
      anclado: z.boolean(),
      entidades: z.array(z.string()),
      /**
       * Solo para lo que hizo el protagonista: 'publico' delante de gente
       * ajena, 'reservado' entre pocos, 'intimo' a solas con alguien.
       * 'ninguno' si el hecho no es algo que hizo el protagonista.
       */
      alcance: z.enum(['publico', 'reservado', 'intimo', 'ninguno']),
    }),
  ),
  estados: z.array(
    z.object({
      personajeId: z.string().min(1),
      ubicacion: z.string(),
      /**
       * Dónde está y qué hace, en una frase. Nunca estados físicos: esos son
       * efectos y los lleva el motor (F10). No se arrastra de un turno a otro.
       */
      situacionActual: z.string(),
    }),
  ),
  siguientePasoDelHilo: z.string().nullable(),
  /** Dónde está el protagonista al ACABAR el pasaje: nombre corto, como un lugar de escena. '' si no consta. */
  lugarDelProtagonista: z.string().default(''),
  /** Citas, plazos y promesas con fecha que nacen en este pasaje. El motor calcula el día. */
  fechas: z
    .array(
      z.object({
        titulo: z.string(),
        cuando: z.enum(CUANDO as [Cuando, ...Cuando[]]),
        dias: z.number().int(),
        franja: z.enum(FRANJAS as [Franja, ...Franja[]]),
        quienes: z.array(z.string()),
        cita: z.string(),
      }),
    )
    .default([]),

  // --- El registro. Todo con default: un extractor que no lo rellena no rompe nada.

  /** Esfuerzo dirigido que la escena muestra. QUÉ y por qué; el cuánto es del motor. */
  esfuerzos: z
    .array(
      z.object({
        personajeId: z.string().min(1),
        clave: z.string().min(1),
        motivo: z.string().min(1),
      }),
    )
    .default([]),
  /** Cómo cambió lo que alguien de la escena siente hacia el protagonista. */
  relaciones: z
    .array(
      z.object({
        personajeId: z.string().min(1),
        direccion: z.enum(['sube', 'baja']),
        /** 'grave' cuenta doble: humillar en público, salvar una vida, traicionar. */
        peso: z.enum(['normal', 'grave']),
        /** La clase de vínculo. Obligatorio: el motor rechaza 'romantico' con un menor. */
        tipo: z.enum(TIPOS_VINCULO),
        naturaleza: z.string(),
        motivo: z.string().min(1),
      }),
    )
    .default([]),
  /** Cómo cambió lo que un personaje presente siente por otro presente. */
  entreEllos: z
    .array(
      z.object({
        deId: z.string().min(1),
        aId: z.string().min(1),
        direccion: z.enum(['sube', 'baja']),
        /** La clase de vínculo. Obligatorio: el motor rechaza 'romantico' con un menor. */
        tipo: z.enum(TIPOS_VINCULO),
        naturaleza: z.string().min(1),
        motivo: z.string().min(1),
      }),
    )
    .default([]),
  objetos: z
    .array(
      z.object({
        poseedorId: z.string().min(1),
        nombre: z.string().min(1),
        descripcion: z.string(),
        cantidad: z.number().int().min(1),
        accion: z.enum(['gana', 'pierde']),
      }),
    )
    .default([]),
  dinero: z
    .array(
      z.object({ personajeId: z.string().min(1), cambio: z.number().int(), motivo: z.string() }),
    )
    .default([]),
  /** A quién ha visto el protagonista actuar, fallar, entrenar o abrirse. */
  conocido: z
    .array(z.object({ personajeId: z.string().min(1), motivo: z.string().min(1) }))
    .default([]),
  /** Ids de los rumores que la prosa enseña que alguien mencionó o dejó ver al protagonista. */
  ecosMencionados: z.array(z.string()).default([]),
});

export type Extraccion = z.infer<typeof ExtraccionEsquema>;

/** Lo que devuelve el modelo antes de validar: los campos con default pueden faltar. */
export type EntradaExtraccion = z.input<typeof ExtraccionEsquema>;

export const EXTRACCION_VACIA: Extraccion = {
  hechos: [], estados: [], siguientePasoDelHilo: null, lugarDelProtagonista: '', fechas: [], esfuerzos: [], relaciones: [],
  entreEllos: [], objetos: [], dinero: [], conocido: [], ecosMencionados: [],
};

/** Ningún hecho ni cambio de relación en un pasaje de más de 150 palabras. */
export function esExtraccionVacia(extraccion: Extraccion, prosa: string): boolean {
  const palabras = prosa.split(/\s+/).filter(Boolean).length;
  return (
    palabras > 150 &&
    extraccion.hechos.length === 0 &&
    extraccion.relaciones.length === 0 &&
    extraccion.entreEllos.length === 0
  );
}

export type AlcanceExtraido = Extraccion['hechos'][number]['alcance'];

/**
 * «Íntimo» exige estar a solas con una persona: exactamente un personaje en
 * escena aparte del protagonista. Con más, o con nadie, pasa a «reservado».
 * La regla es del código, no del modelo (§7 del diseño).
 */
export function forzarReservado(alcance: AlcanceExtraido, enEscena: readonly string[]): AlcanceExtraido {
  if (alcance !== 'intimo') return alcance;
  return enEscena.filter((id) => id !== JUGADOR).length === 1 ? 'intimo' : 'reservado';
}

export interface OpcionesPostproceso {
  db: Db;
  proveedor: ProveedorModelo;
  embeddings?: ProveedorEmbeddings;
  /** Cola de retratos: al final se encolan los presentes nacidos en partida. */
  retratos?: ColaRetratos | null;
  /** Las carpetas de retratos; sin ellas no se mira ninguno. */
  carpetas?: CarpetasRetratos;
  historiaId: string;
  turnoId: string;
  indice: number;
  entrada: EntradaDirector;
  decision: DecisionDirector;
  prosa: string;
  /** Cuánto tiempo de ficción cubrió este turno. Mueve la urgencia de los hilos. */
  minutosTranscurridos: number;
  /** Para qué sirve la escena. Alimenta las sugerencias. */
  proposito: string;
  /** La escena que cerró este turno, si cerró alguna. Dispara la pasada de ecos. */
  escenaCerrada: string | null;
  /** El reloj al cerrar el turno. Los ecos llegan contra él. */
  minutoActual: number;
  /** Turnos que lleva la escena en curso. En escenas largas, la pasada se lanza cada 8. */
  turnosEnEscena: number;
  /** La tirada del turno (F8). Con ella, el esfuerzo del extractor no sube al protagonista. */
  tirada?: TiradaGuardada | null;
  /** Este turno abrió una escena (un corte de verdad). Es una señal de avance (F10). */
  escenaNueva: boolean;
  /** Cuántos presentó de verdad `aplicarPresentaciones` en este turno (F10). */
  presentados: number;
}

export interface ResultadoPostproceso {
  hechosCreados: number;
  estadosActualizados: number;
  grietasAbiertas: number;
  cambiosConsolidados: number;
  grietasCerradas: number;
}

export async function postprocesar(
  opciones: OpcionesPostproceso,
): Promise<ResultadoPostproceso> {
  const { db, historiaId, turnoId, indice, decision, prosa } = opciones;
  const enEscena = elencoTrasDecision(decision);
  // La rama de este turno: los efectos y la ficha solo cuentan lo abierto en ella.
  const ramaIds = (await ramaHasta(db, turnoId)).map((t) => t.id);
  // Lo que el motor cuenta como avance (F10). Se escribe al final, antes de sellar.
  const senales = new Set<SenalAvance>();
  // Lo que saben de ti los presentes: lo mismo que el Narrador tuvo como «Ha oído».
  const saben = await ecosQueSabenLosPresentes(db, historiaId, enEscena);
  const base = { historiaId, turnoId };
  // A quién conoce el protagonista (F7): el extractor y las sugerencias reciben
  // su mensaje velado, y lo que el extractor marca se resuelve antes de validar.
  // Va después de `aplicarPresentaciones`: quien se presentó en este turno ya cuenta.
  const historia = await obtenerHistoria(db, historiaId);
  const nombrables = historia ? await nombrablesDe(db, historia.mundoId, historiaId) : [];
  const conocidos = { nombrables, conocidos: await conocidosDe(db, historiaId, nombrables), historiaId };

  /*
   * En paralelo: extraer la memoria y pedir las sugerencias.
   *
   * Son independientes y ninguna debe esperar a la otra. Y las dos corren
   * cuando el jugador ya está leyendo, así que lo que tarden no se nota.
   */
  const [{ extraccion, memoria, reparto }, sugerencias] = await Promise.all([
    extraer(opciones, enEscena, saben, conocidos),
    generarSugerencias(opciones.proveedor, {
      prosa: opciones.prosa,
      proposito: opciones.proposito,
      presentes: opciones.entrada.elenco
        .filter((p) => enEscena.includes(p.personajeId))
        .map((p) => ({ nombre: p.nombre, resena: p.resena })),
      ultimaAccion: opciones.entrada.entradaJugador,
      conocidos,
    }, { paso: 'sugerencias', ...base }),
    // Las fichas de quien estuvo aquí, en paralelo: lo que se aplica más abajo
    // necesita que existan, y generarlas no depende de la extracción.
    asegurarFichas(
      { db, proveedor: opciones.proveedor, historiaId, etiqueta: { paso: 'fichas', ...base } },
      [JUGADOR, ...enEscena],
    ),
  ]);

  if (sugerencias.length > 0) {
    await guardarSugerencias(db, turnoId, sugerencias);
  }

  const resultado: ResultadoPostproceso = {
    hechosCreados: 0,
    estadosActualizados: 0,
    grietasAbiertas: 0,
    cambiosConsolidados: 0,
    grietasCerradas: 0,
  };

  // --- Hechos -------------------------------------------------------------
  // Los testigos los pone el código, no el modelo: quien estaba en escena lo
  // vio, y nadie más. Es demasiado importante para delegarlo.
  const testigos = [...enEscena, JUGADOR];
  const idsValidos = new Set(opciones.entrada.elenco.map((p) => p.personajeId));

  const validados = hechosValidados(
    extraccion.hechos,
    {
      fuentes: { prosa, entradaJugador: opciones.entrada.entradaJugador ?? '' },
      reparto,
      protagonista: { id: JUGADOR, nombre: opciones.entrada.historia.nombreJugador },
      presentes: enEscena,
    },
    turnoId,
  );

  const vectores = await calcularVectores(
    opciones.embeddings,
    validados.map((v) => v.hecho.texto),
  );

  // Los hechos nuevos de este turno, tal como se guardaron: los juzga la pasada de lo resuelto.
  const hechosNuevos: HechoParaResuelto[] = [];
  for (const [i, { hecho, cita }] of validados.entries()) {
    const id = nuevoId('hecho');
    const entidades = hecho.entidades.filter((e) => idsValidos.has(e) || e === JUGADOR);
    const forzado = forzarReservado(hecho.alcance, enEscena);
    const alcance = forzado === 'ninguno' ? null : forzado;
    await registrarCambio(db, turnoId, 'hecho', [id]);
    await guardarHecho(
      db,
      {
        id,
        historiaId,
        turnoOrigenId: turnoId,
        texto: hecho.texto,
        cita,
        importancia: hecho.importancia,
        anclado: hecho.anclado,
        superadoPor: null,
        entidades,
        testigos: alcance === 'publico' ? [...testigos, MULTITUD] : testigos,
        alcance,
        ecosRevisado: false,
        creadoEn: new Date().toISOString(),
      },
      vectores[i] ?? null,
    );
    hechosNuevos.push({ id, texto: hecho.texto, entidades });
    resultado.hechosCreados++;
  }

  // --- Estados ------------------------------------------------------------
  const estadosPedidos = new Map(extraccion.estados.map((e) => [e.personajeId, e]));

  for (const personajeId of enEscena) {
    if (!idsValidos.has(personajeId)) continue;
    const pedido = estadosPedidos.get(personajeId);
    const actual = await obtenerEstado(db, historiaId, personajeId);

    await registrarCambio(db, turnoId, 'personaje_estado', [personajeId, historiaId]);
    await guardarEstado(db, {
      personajeId,
      historiaId,
      ubicacion: pedido?.ubicacion || actual?.ubicacion || null,
      // No se arrastra (F10): «con fiebre» de hace tres turnos ya no es verdad. Lo físico va en los efectos.
      situacionActual: pedido?.situacionActual || '',
      ultimaAparicion: indice,
    });
    resultado.estadosActualizados++;
  }

  // --- El lugar del protagonista --------------------------------------------
  // Dato del propio turno (como la memoria): rebobinar no necesita registrarlo.
  try {
    const lugar = extraccion.lugarDelProtagonista.trim();
    if (lugar) await fijarLugarFinal(db, turnoId, lugar);
  } catch (e) {
    console.error('[postproceso] no se pudo guardar el lugar del protagonista:', e);
  }

  // --- Las fechas de la partida -----------------------------------------------
  // El modelo dice cuándo en palabras (con cita); el motor calcula el minuto
  // contra el reloj con que acaba el turno. Rebobinar las deshace.
  try {
    const mundo = historia ? await obtenerMundo(db, historia.mundoId) : null;
    if (mundo && extraccion.fechas.length > 0) {
      const { aceptadas, descartes } = validarFechas(extraccion.fechas, {
        prosa,
        entrada: opciones.entrada.entradaJugador ?? '',
        idsValidos,
      });
      for (const d of descartes) console.error(`  validador: fecha descartada en el turno ${turnoId} ${d}`);
      for (const f of aceptadas) {
        const { minuto, sinHora } = minutoRelativo(mundo.calendario, opciones.minutoActual, f.cuando, f.dias, f.franja);
        await guardarFecha(db, turnoId, { historiaId, titulo: f.titulo, minuto, sinHora, quienes: f.quienes, cita: f.cita });
      }
    }
  } catch (e) {
    console.error('[postproceso] no se pudieron guardar las fechas:', e);
  }

  // --- Evolución de personaje ---------------------------------------------
  for (const formativo of decision.formativo) {
    const efecto = await aplicarFormativo(opciones, formativo);
    if (efecto === 'grieta') resultado.grietasAbiertas++;
    if (efecto === 'consolidado') resultado.cambiosConsolidados++;
  }

  resultado.grietasCerradas = await cerrarGrietasOlvidadas(opciones, enEscena);

  // --- Hilos --------------------------------------------------------------
  if (decision.hiloQueAvanza) {
    const hilo = await obtenerHilo(db, decision.hiloQueAvanza.hiloId);
    if (hilo) {
      senales.add('hilo');
      await registrarCambio(db, turnoId, 'hilo', [hilo.id]);
      await guardarHilo(db, {
        ...hilo,
        siguientePaso: extraccion.siguientePasoDelHilo || hilo.siguientePaso,
        // Un hilo que acaba de moverse deja de apretar durante un rato.
        urgencia: Math.max(0, hilo.urgencia - 2),
        ultimoAvance: indice,
      });
      for (const r of decision.relacionesDelHilo) {
        const actual = await obtenerRelacion(db, historiaId, r.deId, r.aId);
        const tipo = tipoResultante(r.tipo, actual?.tipo);
        if (await rechazoDeMenores(db, historiaId, [r.deId, r.aId], tipo, `${r.naturaleza} ${r.motivo}`, `el vínculo de hilo ${r.deId}→${r.aId}`)) {
          continue;
        }
        const id = actual?.id ?? nuevoId('rel');
        const desde = actual?.intensidad ?? RELACION_DESCONOCIDO;
        await registrarCambio(db, turnoId, 'relacion', [id]);
        const intensidad = acotar100(desde + cambioRelacion(desde, r.direccion));
        if (actual?.observada) {
          // Ya lo había visto el jugador: fuera de cámara solo se mueve la
          // intensidad y el tipo, sin enseñarle naturaleza nueva ni triángulo.
          await guardarRelacion(db, { ...actual, intensidad, notaReciente: r.motivo, tipo });
        } else {
          await guardarRelacion(db, {
            id,
            historiaId,
            deId: r.deId,
            aId: r.aId,
            tipo,
            naturaleza: r.naturaleza.trim() || actual?.naturaleza || 'desconocido',
            intensidad,
            notaReciente: r.motivo,
            ultimoCambio: indice,
            ultimaDireccion: r.direccion,
            // Fuera de cámara: el jugador no lo ha visto.
            observada: false,
            porRumor: actual?.porRumor ?? false,
          });
        }
      }
    }
  }

  // --- Lo resuelto (F10) ----------------------------------------------------
  // Después de los hilos, para que el que avanzó ya esté escrito. Si falla, el
  // turno sigue sin nada de esto: ni un efecto a medias.
  try {
    const r = await pasadaDeLoResuelto(opciones, { enEscena, idsValidos, hechosNuevos, ramaIds, conocidos });
    if (r.hilosCerrados > 0) senales.add('hilo');
    if (r.efectos > 0) senales.add('efecto');
  } catch (e) {
    console.error(`  resuelto: falló en el turno ${turnoId}; no se aplica nada —`, e instanceof Error ? e.message : e);
  }

  // Los hilos que llevan tiempo parados se vuelven más insistentes. No se
  // registra como efecto del turno: es deriva del mundo, no consecuencia de
  // esta escena, y rebobinar no debería congelar el mundo.
  /*
   * El mundo aprieta por tiempo, y si no pasó tiempo, por turnos ignorados.
   *
   * Las dos a la vez sumaban hasta cuatro puntos en un solo turno: tras un
   * salto nocturno había dos hilos clavados en 10 de 10, y con dos hilos
   * gritando a la vez el Director acaba amontonándolos en la misma escena.
   */
  const subioPorTiempo = await subirUrgenciaPorTiempo(
    db,
    historiaId,
    opciones.minutosTranscurridos,
  );
  if (!subioPorTiempo) {
    await subirUrgenciaDeIgnorados(db, historiaId, indice);
  }

  // Sellar cierra el registro del turno: guarda también el estado FINAL de
  // cada fila tocada, que es lo que permite rehacer estos cambios si el
  // jugador vuelve a entrar en esta rama después de haberla abandonado.
  // --- Registro -----------------------------------------------------------
  const registro = await aplicarRegistro(opciones, extraccion, enEscena);
  if (registro.relacionesGraves > 0) senales.add('relacion_grave');

  // --- La ficha: el estado sale de los efectos (F10) --------------------------
  try {
    await estadoDeLasFichas(opciones, [JUGADOR, ...enEscena], ramaIds);
  } catch (e) {
    console.error('[postproceso] no se pudo poner el estado de las fichas:', e);
  }

  // Las bandas fijas, DESPUÉS de todo lo que mueve atributos (los esfuerzos incluidos):
  // un esfuerzo puede mover al PNJ dentro de su tercio, nunca sacarlo. Así el turno
  // se sella con la misma letra con la que se tira.
  try {
    await fijarBandasEnFichas(db, historiaId, turnoId, indice, enEscena);
  } catch (e) {
    console.error('[postproceso] no se pudieron fijar las bandas en las fichas:', e);
  }

  // --- Ecos ---------------------------------------------------------------
  // Los rumores guardados llegan con el reloj, cada turno.
  await aplicarEcosLlegados(db, historiaId, turnoId, indice, opciones.minutoActual);
  // Los que la decisión o la prosa dicen que han alcanzado al protagonista.
  // Por la decisión llega por un medio (una nota, un cuchicheo) y sin cara;
  // en la prosa te lo dijo en persona quien lo sabía, y solo si estaba en la
  // lista que tuvieron delante el Narrador y el extractor.
  const sabenPorId = new Map(saben.map((e) => [e.id, e]));
  await marcarEcosAlJugador(db, historiaId, turnoId, indice, [
    ...(decision.ecoAlJugador
      ? [{ id: decision.ecoAlJugador.ecoId, medio: decision.ecoAlJugador.medio, quien: null }]
      : []),
    ...extraccion.ecosMencionados.flatMap((id) => {
      const eco = sabenPorId.get(id);
      return eco ? [{ id, medio: 'en persona', quien: eco.hacia }] : [];
    }),
  ]);
  // Al cerrar una escena, o cada 8 turnos si la escena se alarga.
  if (
    opciones.escenaCerrada !== null ||
    (opciones.turnosEnEscena > 0 && opciones.turnosEnEscena % TURNOS_ENTRE_PASADAS === 0)
  ) {
    await pasadaDeEcos(opciones, { paso: 'rumores', ...base });
  }

  await fijarMemoria(db, turnoId, memoria);

  // --- Las señales de avance (F10) ---------------------------------------------
  // Dato del propio turno, como la memoria: rebobinar no necesita registrarlo.
  if (opciones.tirada) senales.add('tirada');
  if (opciones.escenaNueva) senales.add('escena');
  if (opciones.presentados > 0) senales.add('presentacion');
  const lista = SENALES_AVANCE.filter((s) => senales.has(s));
  if (decision.rupturaDeBucle && decision.rupturaDeBucle !== 'ninguna' && lista.length === 0) {
    console.log(`  bucle: ruptura de bucle sin otra señal de avance en el turno ${turnoId} (${decision.rupturaDeBucle})`);
  }
  await guardarResultadoMotor(db, turnoId, lista);

  await sellarEfectos(db, turnoId);

  // Sin esperar y fuera de cualquier transacción: un retrato nunca retrasa ni rompe el turno.
  if (opciones.retratos) void encolarNacidos(db, opciones.retratos, historiaId, enEscena);

  void prosa;
  return resultado;
}

// ---------------------------------------------------------------------------

interface ResultadoResuelto {
  /** Efectos abiertos o resueltos. */
  efectos: number;
  hilosCerrados: number;
  /** Las entidades con un efecto abierto o resuelto en esta pasada. */
  entidades: string[];
}

/**
 * La pasada de lo resuelto (F10): qué hecho nuevo deja viejo a otro, qué efecto
 * del catálogo empieza o termina, qué hilo se cierra. El modelo lo propone con
 * el mensaje velado; `validarResuelto` lo comprueba en código; y se escribe todo
 * en una transacción, con `registrarCambio` antes de cada fila. Si algo lanza,
 * no queda nada a medias. Con el catálogo vacío se lanza igual: los superados
 * y los hilos no dependen de él.
 */
async function pasadaDeLoResuelto(
  opciones: OpcionesPostproceso,
  c: {
    enEscena: string[];
    idsValidos: ReadonlySet<string>;
    hechosNuevos: HechoParaResuelto[];
    ramaIds: string[];
    conocidos: ContextoExtractor['conocidos'];
  },
): Promise<ResultadoResuelto> {
  const { db, historiaId, turnoId, indice, prosa } = opciones;
  const historia = await obtenerHistoria(db, historiaId);
  const mundo = historia ? await obtenerMundo(db, historia.mundoId) : null;
  const catalogo = mundo?.sistema.condiciones ?? [];
  // Sin bloque de retratos en el mundo no se mira nada: ni sección en el prompt ni filas.
  // Si el cálculo falla, la pasada sigue sin retratos: sus hechos e hilos no dependen de ellos.
  let retratos = SIN_RETRATOS;
  if (mundo?.retratos && opciones.carpetas) {
    try {
      retratos = await retratosDeLaEscena(opciones, opciones.carpetas, c.enEscena, mundo.retratos);
    } catch (e) {
      console.error(`  retratos: no se pudieron calcular en el turno ${turnoId}; la pasada sigue sin retratos —`, e instanceof Error ? e.message : e);
    }
  }

  // Vivos y de antes de este turno, del más antiguo al más reciente (listarHechos da el orden contrario).
  const vivos = (await listarHechos(db, historiaId))
    .filter((h) => h.superadoPor === null && h.turnoOrigenId !== turnoId)
    .reverse()
    .map((h) => ({ id: h.id, texto: h.texto, entidades: h.entidades }));

  const activas: Condicion[] = [];
  const resueltas: Condicion[] = [];
  for (const e of new Set([JUGADOR, ...c.enEscena])) {
    activas.push(...(await condicionesActivas(db, historiaId, e, indice, c.ramaIds)));
    resueltas.push(...(await condicionesResueltas(db, historiaId, e, c.ramaIds)));
  }
  const hilosAbiertos = (await listarHilos(db, historiaId)).filter((h) => h.estado !== 'cerrado');

  const { valor } = await opciones.proveedor.generarJson({
    sistema: SISTEMA_RESUELTO,
    bloqueCacheado: bloqueEstableResuelto(),
    usuario: mensajeResuelto({
      prosa,
      entradaJugador: opciones.entrada.entradaJugador ?? '',
      nombreJugador: opciones.entrada.historia.nombreJugador,
      enEscena: c.enEscena,
      catalogo,
      activas,
      resueltas,
      hechosNuevos: c.hechosNuevos,
      hechosVivos: vivos,
      hilosAbiertos,
      conocidos: c.conocidos,
      variantes: variantesParaElPrompt(retratos),
    }),
    esquema: ResueltoEsquema,
    modelo: 'director',
    maxTokens: 1500,
    etiqueta: { paso: 'resuelto', historiaId, turnoId },
  });

  // El mismo orden que el extractor: alias → marca → id; después, las etiquetas de los hilos
  // (con la misma lista que recibió el mensaje).
  const propuesta = traducirEtiquetas(
    marcasAIds(aliasAMarcas(valor, c.conocidos.nombrables, c.conocidos.historiaId)),
    etiquetasDeHilos(hilosAbiertos),
  );
  const contexto: ContextoResuelto = {
    fuentes: { prosa, entradaJugador: opciones.entrada.entradaJugador ?? '' },
    hechosNuevos: c.hechosNuevos,
    // Solo los que vio el modelo: no puede citar lo que no tuvo delante.
    hechosVivos: vivosDelMensaje(vivos, c.enEscena),
    // Solo de los presentes se cargan activas y resueltas: con un ausente no se
    // comprobarían ni los duplicados ni la regla de no reabrir.
    entidadesValidas: new Set([...c.enEscena, JUGADOR]),
    catalogo,
    activas,
    resueltas,
    hilosAbiertos: new Set(hilosAbiertos.map((h) => h.id)),
    retratos,
  };
  const r = validarResuelto(propuesta, contexto);
  for (const rechazo of r.rechazos) console.error(`  resuelto: rechazado en el turno ${turnoId}: ${rechazo}`);

  // La emoción de cada presente con retrato: la validada, o la del turno anterior
  // si sigue la misma escena, o 'neutral'. Quien no estaba en el anterior acaba de entrar.
  const conRetrato = [...retratos.variantesPorEntidad.keys()];
  let filasRetrato: { personajeId: string; variante: string }[] = [];
  if (conRetrato.length > 0) {
    try {
      const anteriorId = c.ramaIds.at(-2);
      const anterior = anteriorId ? await obtenerTurno(db, anteriorId) : null;
      const actual = await obtenerTurno(db, turnoId);
      const mismaEscena = anterior !== null && anterior.escenaId === actual?.escenaId;
      const anteriores = anteriorId ? await retratosVigentes(db, [anteriorId]) : new Map<string, string>();
      filasRetrato = emocionesDelTurno(r.emociones, conRetrato, anteriores, mismaEscena, retratos);
    } catch (e) {
      console.error(`  retratos: no se pudieron preparar las filas en el turno ${turnoId}; no se guarda ninguna —`, e instanceof Error ? e.message : e);
    }
  }

  const porTipo = new Map(catalogo.map((t) => [t.tipo, t]));
  const porId = new Map(activas.map((x) => [x.id, x]));
  const tocadas = new Set<string>();
  await db.transaction(async (tx) => {
    for (const s of r.superados) {
      await registrarCambio(tx, turnoId, 'hecho', [s.antiguoId]);
      await marcarSuperado(tx, s.antiguoId, s.nuevoId);
    }
    for (const a of r.abrir) {
      // El validador solo deja pasar tipos del catálogo.
      const tipo = porTipo.get(a.tipo)!;
      await abrirCondicion(tx, turnoId, {
        historiaId,
        entidad: a.entidad,
        tipo: a.tipo,
        indiceInicio: indice,
        duracion: tipo.duracion,
        cita: a.cita,
        causa: a.causa,
        claves: tipo.claves,
        resta: tipo.resta,
      });
      tocadas.add(a.entidad);
    }
    for (const x of r.resolver) {
      await resolverCondicion(tx, turnoId, x.condicionId, indice);
      const condicion = porId.get(x.condicionId);
      if (condicion) tocadas.add(condicion.entidad);
    }
    for (const h of r.cerrar) await cerrarHilo(tx, turnoId, h.hiloId, h.hechoId);
    await guardarRetratos(tx, historiaId, turnoId, filasRetrato);
  });

  return { efectos: r.abrir.length + r.resolver.length, hilosCerrados: r.cerrar.length, entidades: [...tocadas] };
}

/**
 * Lo que la pasada necesita de los retratos (E3): qué variantes con imagen
 * tiene cada presente, con quién no vale 'enamorado' y si hay combate. Un
 * retrato roto deja a ese personaje sin retrato y no tumba la pasada.
 */
async function retratosDeLaEscena(
  opciones: OpcionesPostproceso,
  carpetas: CarpetasRetratos,
  enEscena: string[],
  catalogo: RetratosMundo,
): Promise<ContextoResuelto['retratos']> {
  const { db, historiaId, turnoId } = opciones;
  const variantesPorEntidad = new Map<string, ReadonlySet<string>>();
  for (const id of enEscena) {
    try {
      const v = await variantesServibles(db, carpetas, historiaId, id);
      if (v.size > 0) variantesPorEntidad.set(id, v);
    } catch (e) {
      console.error(`  retratos: no se pudieron leer los de ${id} en el turno ${turnoId}; se queda sin retrato —`, e instanceof Error ? e.message : e);
    }
  }
  if (variantesPorEntidad.size === 0) return SIN_RETRATOS;

  // 'enamorado' solo con un vínculo romántico hacia el protagonista y sin un menor implicado.
  const prohibido = new Set<string>();
  for (const id of variantesPorEntidad.keys()) {
    const vinculo = await obtenerRelacion(db, historiaId, id, JUGADOR);
    if (vinculo?.tipo !== 'romantico' || (await romanceProhibido(db, historiaId, [id, JUGADOR], { tipo: 'romantico' }))) {
      prohibido.add(id);
    }
  }

  return {
    variantesPorEntidad,
    romanceProhibido: prohibido,
    // Decisión del diseño: hay combate si el árbitro tiró contra un presente.
    hayCombate: !!opciones.tirada && enEscena.includes(opciones.tirada.oposicion),
    soloEnCombate: new Set(variantesDe(catalogo).filter((v) => v.soloEnCombate).map((v) => v.id)),
  };
}

/**
 * El estado de la cabecera sale de los efectos activos (F10), para el
 * protagonista y cada presente con ficha. Una ficha sin verificar (de antes de
 * F10) se verifica en cuanto la entidad sale en escena: con efectos, los suyos;
 * sin ellos, el estado normal (decisión del autor tras el cierre de E2). Solo se
 * escribe lo que cambia, y con `registrarCambio`: rebobinar lo deshace.
 */
async function estadoDeLasFichas(
  opciones: OpcionesPostproceso,
  ids: string[],
  ramaIds: string[],
): Promise<void> {
  const { db, historiaId, turnoId, indice } = opciones;
  for (const id of new Set(ids)) {
    const cabecera = await obtenerCabecera(db, historiaId, id);
    if (!cabecera) continue;
    // Lo que verá el turno siguiente.
    const estado = estadoDesdeCondiciones(await condicionesActivas(db, historiaId, id, indice + 1, ramaIds));
    if (estado === cabecera.estado && cabecera.estadoVerificado) continue;
    await registrarCambio(db, turnoId, 'ficha', [historiaId, id]);
    await guardarCabecera(db, { ...cabecera, estado, estadoVerificado: true });
  }
}

/**
 * En cada eje con banda fija de un PNJ presente, el valor central del tercio de
 * esa banda (§12): la ficha generada por un modelo no cuenta como dato fijo, y
 * así el Director y el Narrador ven la misma letra con la que se tira. Solo se
 * escribe si el valor ha salido de ese tercio; los ejes sin banda no se tocan.
 */
async function fijarBandasEnFichas(
  db: Db,
  historiaId: string,
  turnoId: string,
  indice: number,
  enEscena: string[],
): Promise<void> {
  const historia = await obtenerHistoria(db, historiaId);
  const mundo = historia ? await obtenerMundo(db, historia.mundoId) : null;
  if (!mundo) return;
  const { bandas } = mundo.sistema;
  const ejes = new Set(mundo.sistema.atributos.map((a) => a.clave));
  const personajes = new Map((await listarPersonajes(db, mundo.id, historiaId)).map((p) => [p.id, p]));

  for (const id of enEscena) {
    const fijas = personajes.get(id)?.fijos.bandas;
    if (!fijas) continue;
    const atributos = await listarAtributos(db, historiaId, id);
    for (const [clave, letra] of Object.entries(fijas)) {
      if (!ejes.has(clave)) continue;
      const atributo = atributos.find((a) => a.clave === clave);
      if (!atributo || bandaIndice(atributo.valor, bandas) === indiceDeLetra(letra, bandas)) continue;
      await registrarCambio(db, turnoId, 'atributo', [historiaId, id, clave]);
      await guardarAtributo(db, { ...atributo, valor: valorCentralDeLetra(letra, bandas), ultimoCambio: indice });
    }
  }
}

/**
 * Todo el reparto del mundo y de esta partida con sus datos fijos: el validador
 * reconoce también a los ausentes y a los que nacieron jugando (F8b).
 */
async function repartoDelMundo(
  db: Db,
  mundoId: string | undefined,
  historiaId: string,
): Promise<Map<string, PersonajeDelReparto>> {
  if (!mundoId) return new Map();
  const personajes = await listarPersonajes(db, mundoId, historiaId);
  return new Map(personajes.map((p) => [p.id, { ...p.fijos, nombre: p.nombre }]));
}

/**
 * El validador es código puro. Si aun así lanza, no se guarda ningún hecho
 * sin verificar y el resto del post-proceso sigue: el turno sigue siendo válido.
 */
function hechosValidados(
  hechos: Extraccion['hechos'],
  contexto: ContextoValidacion,
  turnoId: string,
): { hecho: Extraccion['hechos'][number]; cita: string }[] {
  try {
    const { aceptados, descartes } = validarHechos(hechos, contexto);
    for (const d of descartes) {
      console.error(`  validador: descartado en el turno ${turnoId} «${d.propuesta.texto}» — ${describirMotivo(d.motivo)}`);
    }
    return aceptados.map((a) => ({ hecho: a.propuesta, cita: a.cita }));
  } catch (error) {
    console.error(
      `  validador: falló en el turno ${turnoId}; no se guarda ningún hecho —`,
      error instanceof Error ? error.message : error,
    );
    return [];
  }
}

export type PropuestaFecha = Extraccion['fechas'][number];

/**
 * Una fecha solo se guarda si el pasaje o la entrada del jugador la dicen: la
 * cita tiene que aparecer literal (con la normalización de las citas de los
 * hechos). Código puro: los ids que no son de personajes se quitan de `quienes`.
 */
export function validarFechas(
  propuestas: readonly PropuestaFecha[],
  contexto: { prosa: string; entrada: string; idsValidos: ReadonlySet<string> },
): { aceptadas: PropuestaFecha[]; descartes: string[] } {
  const fuentes = [contexto.prosa, contexto.entrada].map((t) => ` ${normalizar(t)} `);
  const aceptadas: PropuestaFecha[] = [];
  const descartes: string[] = [];
  for (const p of propuestas) {
    const titulo = p.titulo.trim();
    const cita = normalizar(p.cita);
    if (!titulo) {
      descartes.push('«(sin título)» — título vacío');
    } else if (!cita) {
      descartes.push(`«${titulo}» — cita vacía`);
    } else if (!fuentes.some((f) => f.includes(` ${cita} `))) {
      descartes.push(`«${titulo}» — la cita no aparece en el pasaje ni en la entrada`);
    } else {
      aceptadas.push({
        ...p,
        titulo,
        quienes: p.quienes.filter((q) => contexto.idsValidos.has(q) || q === JUGADOR),
      });
    }
  }
  return { aceptadas, descartes };
}

async function extraer(
  opciones: OpcionesPostproceso,
  enEscena: string[],
  saben: Eco[],
  conocidos: ContextoExtractor['conocidos'],
): Promise<{ extraccion: Extraccion; memoria: 'ok' | 'perdida'; reparto: Map<string, PersonajeDelReparto> }> {
  const historia = await obtenerHistoria(opciones.db, opciones.historiaId);
  const mundo = historia ? await obtenerMundo(opciones.db, historia.mundoId) : null;
  const reparto = await repartoDelMundo(opciones.db, historia?.mundoId, opciones.historiaId);
  const pedir = async (repeticion: boolean) => {
    const { valor } = await opciones.proveedor.generarJson({
      sistema: SISTEMA_EXTRACTOR,
      bloqueCacheado: bloqueEstableExtractor(),
      usuario: mensajeExtractor({
        entrada: opciones.entrada,
        decision: opciones.decision,
        prosa: opciones.prosa,
        enEscena,
        ejes: (mundo?.sistema.atributos ?? []).map(({ clave, nombre }) => ({ clave, nombre })),
        saben: saben.map((e) => ({ id: e.id, hacia: e.hacia, version: e.version })),
        reparto,
        conocidos,
      }),
      esquema: ExtraccionEsquema,
      maxTokens: 4000,
      etiqueta: {
        paso: 'extractor',
        historiaId: opciones.historiaId,
        turnoId: opciones.turnoId,
        repeticion,
      },
    });
    // Las marcas {p:id} son solo la interfaz del extractor: se resuelven al nombre
    // canónico aquí, antes del validador y de cualquier escritura.
    // Antes, el alias opaco de un oculto vuelve a su marca {p:id}, y una marca en
    // un campo de id vuelve a ser el id, para que no se pierda.
    const conIds = marcasAIds(aliasAMarcas(valor, conocidos.nombrables, conocidos.historiaId));
    // {p:__jugador__} es el protagonista: se guarda con su nombre, no como «alguien».
    return resolverMarcasEn(conIds, conocidos.nombrables, opciones.entrada.historia.nombreJugador);
  };

  /*
   * Una repetición, en línea, antes de aplicar nada: así nada se duplica.
   * Si la repetición también falla, el turno sigue sin memoria y queda marcado.
   * Perder un turno de memoria es malo; perder el turno es peor.
   */
  for (const repeticion of [false, true]) {
    try {
      const extraccion = await pedir(repeticion);
      if (!esExtraccionVacia(extraccion, opciones.prosa)) return { extraccion, memoria: 'ok', reparto };
      if (repeticion) return { extraccion, memoria: 'ok', reparto }; // vacía dos veces: se acepta como está
      console.error(`  extractor: extracción vacía en el turno ${opciones.turnoId}; se repite`);
    } catch (error) {
      console.error(
        `  extractor: falló en el turno ${opciones.turnoId}${repeticion ? ' (repetición)' : ''} —`,
        error instanceof Error ? error.message : error,
      );
    }
  }
  return { extraccion: EXTRACCION_VACIA, memoria: 'perdida', reparto };
}

async function calcularVectores(
  embeddings: ProveedorEmbeddings | undefined,
  textos: string[],
): Promise<(number[] | null)[]> {
  if (!embeddings?.activo || textos.length === 0) return textos.map(() => null);
  try {
    const vectores = await embeddings.generar(textos);
    return textos.map((_, i) => vectores[i] ?? null);
  } catch {
    return textos.map(() => null);
  }
}

/**
 * Grieta y consolidación.
 *
 * El primer golpe a un rasgo abre una grieta: el personaje duda, se
 * contradice, vacila — que es lo que hace un personaje real en mitad de su
 * arco. Solo un segundo suceso sobre el mismo rasgo consolida el cambio.
 */
async function aplicarFormativo(
  opciones: OpcionesPostproceso,
  formativo: DecisionDirector['formativo'][number],
): Promise<'grieta' | 'consolidado' | 'ninguno'> {
  const { db, historiaId, turnoId, indice } = opciones;

  // Los rasgos de ESTA partida: los del mundo son solo el punto de partida.
  const [personaje] = await conRasgosDePartida(
    db,
    historiaId,
    await obtenerExpedientes(db, [formativo.personajeId]),
  );
  if (!personaje) return 'ninguno';

  const previos = await formativosPrevios(
    db,
    historiaId,
    formativo.personajeId,
    formativo.rasgo,
  );
  const consolida = previos.length > 0;

  const sucesoId = nuevoId('form');
  await registrarCambio(db, turnoId, 'suceso_formativo', [sucesoId]);
  await guardarFormativo(db, {
    id: sucesoId,
    personajeId: formativo.personajeId,
    historiaId,
    turnoId,
    suceso: formativo.suceso,
    efectoInterno: '',
    rasgo: formativo.rasgo,
    direccion: formativo.direccion,
    consolidado: consolida,
    creadoEn: new Date().toISOString(),
  });

  await registrarCambio(db, turnoId, 'personaje_estado', [personaje.id, historiaId]);
  await guardarRasgosEnPartida(
    db,
    historiaId,
    personaje.id,
    moverRasgo(personaje, formativo, consolida, indice),
  );

  return consolida ? 'consolidado' : 'grieta';
}

function moverRasgo(
  personaje: Personaje,
  formativo: DecisionDirector['formativo'][number],
  consolida: boolean,
  indice: number,
): Rasgo[] {
  const paso = consolida ? 2 : 1;
  const delta = formativo.direccion === 'sube' ? paso : -paso;
  const existente = personaje.rasgos.find(
    (r) => r.nombre.toLowerCase() === formativo.rasgo.toLowerCase(),
  );

  if (!existente) {
    // Un rasgo que nadie había nombrado: nace ya movido respecto a su base.
    const base = 5;
    return [
      ...personaje.rasgos,
      {
        nombre: formativo.rasgo,
        base,
        actual: acotar(base + delta),
        estado: consolida ? 'estable' : 'grieta',
        nota: formativo.suceso,
        turnoGrieta: consolida ? null : indice,
      },
    ];
  }

  return personaje.rasgos.map((r) =>
    r === existente
      ? {
          ...r,
          actual: acotar(r.actual + delta),
          estado: consolida ? ('estable' as const) : ('grieta' as const),
          nota: formativo.suceso,
          turnoGrieta: consolida ? null : (r.turnoGrieta ?? indice),
        }
      : r,
  );
}

const acotar = (n: number) => Math.max(0, Math.min(10, n));

/**
 * Una grieta que nada refuerza se cierra: el personaje recae en quien era.
 * Es deliberado — la gente recae, y eso también es una historia.
 */
async function cerrarGrietasOlvidadas(
  opciones: OpcionesPostproceso,
  enEscena: string[],
): Promise<number> {
  const { db, historiaId, turnoId, indice } = opciones;
  if (enEscena.length === 0) return 0;

  const personajes = await conRasgosDePartida(
    db,
    historiaId,
    await obtenerExpedientes(db, enEscena),
  );
  let cerradas = 0;

  for (const p of personajes) {
    const caducadas = p.rasgos.filter(
      (r) =>
        r.estado === 'grieta' &&
        r.turnoGrieta !== null &&
        indice - r.turnoGrieta > TURNOS_PARA_QUE_CIERRE_UNA_GRIETA,
    );
    if (caducadas.length === 0) continue;

    await registrarCambio(db, turnoId, 'personaje_estado', [p.id, historiaId]);
    await guardarRasgosEnPartida(
      db,
      historiaId,
      p.id,
      p.rasgos.map((r) =>
        caducadas.includes(r)
          ? {
              ...r,
              actual: r.base,
              estado: 'estable' as const,
              nota: `${r.nota ? `${r.nota}. ` : ''}Con el tiempo volvió a ser quien era`,
              turnoGrieta: null,
            }
          : r,
      ),
    );
    cerradas += caducadas.length;
  }

  return cerradas;
}
