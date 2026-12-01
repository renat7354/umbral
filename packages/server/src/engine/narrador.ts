/**
 * La segunda pasada: la prosa.
 *
 * Recibe el paquete ya curado por el Director y escribe. En streaming, para que
 * el jugador empiece a leer mientras se genera: es la diferencia entre esperar
 * a que aparezca un bloque de texto y ver cómo se escribe la página.
 */

import {
  JUGADOR,
  type DecisionDirector,
  type EntradaDirector,
  type Escena,
  type Hecho,
  type Personaje,
} from '@umbral/shared';
import type { ResolucionRitmo } from './ritmo.js';
import type { EtiquetaLlamada, ProveedorModelo, Uso } from '../llm/provider.js';
import type { Db } from '../db/client.js';
import {
  conRasgosDePartida,
  listarEstados,
  obtenerExpedientes,
} from '../db/repos/personaje.js';
import {
  SISTEMA_NARRADOR,
  bloqueEstableNarrador,
  frasesDeCondiciones,
  mensajeVolatilNarrador,
} from './prompts/narrador.js';
import { elencoTrasDecision } from './escena.js';
import { obtenerHistoria } from '../db/repos/historia.js';
import { obtenerMundo } from '../db/repos/mundo.js';
import { obtenerFicha } from '../db/repos/registro.js';
import { ecosQueSabenLosPresentes } from '../db/repos/eco.js';
import { obtenerHecho } from '../db/repos/memoria.js';
import {
  ecoEnPalabras,
  escalaFrenteA,
  estadoNotable,
  llevasEnPalabras,
  relacionEnPalabras,
  vinculoEnPalabras,
} from './registro-texto.js';
import { listarVinculosEntre, obtenerRelacion } from '../db/repos/hilo.js';
import { conocidosDe, nombrableDe, nombrablesDe } from '../db/repos/conocidos.js';
import type { PersonajeNombrable } from './nombres.js';
import { estadoVigente } from './estado-ficha.js';

export interface FragmentoNarracion {
  tipo: 'texto' | 'fin' | 'inicio' | 'pensamiento';
  texto?: string;
  uso?: Uso;
  /** Solo en 'pensamiento': lo que ha pensado, para estimar el coste de un stream cortado. */
  caracteres?: number;
}

export interface RegistroEnPalabras {
  /** Por personaje: dónde está frente al protagonista. */
  frente: Record<string, string>;
  /** Por personaje: su estado, si no está entero. */
  estados: Record<string, string>;
  /** Lo que lleva encima el protagonista. */
  llevas: string;
  /** Por personaje: cómo trata al protagonista, según su nivel de relación. */
  contigo: Record<string, string>;
  /** Lo que hay entre los presentes, en palabras: "Ysolde con Oberon: recelo, le debe el puesto." */
  entreEllos: string[];
  /** Por personaje presente: los rumores que ya ha oído, en palabras. */
  oido: Record<string, string[]>;
}

export interface ContextoNarracion {
  entrada: EntradaDirector;
  decision: DecisionDirector;
  expedientes: Personaje[];
  memorias: Hecho[];
  estados: Record<string, { ubicacion: string | null; situacionActual: string }>;
  /** El registro en palabras. Nunca cifras: ver `registro-texto.ts`. */
  registro: RegistroEnPalabras;
  /** A quién conoce el protagonista (F7). */
  conocidos: { nombrables: PersonajeNombrable[]; conocidos: Set<string> };
  /** Lo que salió de la tirada de este turno, en palabras; null si no hubo. */
  resultado: string | null;
  /** Cómo está el protagonista, en frases. Sin turnos ni restas. */
  condiciones: string[];
  /** Para qué sirve esta escena y si el pasaje abre después de un salto. */
  ritmo: {
    proposito: string;
    lugar: string;
    minutosDelSalto: number;
    etiquetaSalto: string;
    /**
     * El momento YA resuelto de este pasaje.
     *
     * No vale el de `entrada.historia`: ese es el de antes del turno, y tras
     * un salto el Narrador escribía la hora vieja. Llegó a poner "las once y
     * cincuenta" en un pasaje que el reloj situaba a las 08:28.
     */
    momento: string;
    /**
     * El momento del pasaje ANTERIOR.
     *
     * Hace falta porque ahora los personajes citan horas: Orso reclamó "ayer,
     * a las 23:44" un freno que el reloj situaba a las 23:57. Con la hora de
     * antes delante, el Narrador no tiene que inventársela.
     */
    momentoAnterior: string;
  };
}

/**
 * Reúne lo que el Narrador va a ver.
 *
 * La propiedad que importa: aquí se cargan los expedientes de quien actúa **y
 * de nadie más**. Es lo que mantiene el prompt del Narrador pequeño por muy
 * grande que sea el elenco del mundo.
 */
export async function montarContextoNarracion(
  db: Db,
  historiaId: string,
  entrada: EntradaDirector,
  decision: DecisionDirector,
  candidatos: Hecho[],
  ritmo: {
    resolucion: ResolucionRitmo;
    escenaEnCurso: Escena | null;
    momento: string;
    momentoAnterior: string;
  },
  tirada: { resultado: string | null; condiciones: string[] } = { resultado: null, condiciones: [] },
  /**
   * El personaje que nace en este turno (F8b). Su fila se escribe cuando el
   * turno ya existe, después de narrar: hasta entonces vive aquí. Entra en los
   * expedientes y en los nombrables, así que el Narrador lo ve velado.
   */
  recienLlegado: Personaje | null = null,
  /**
   * El índice del turno que se juega y la rama: con la ficha verificada, el
   * estado de cada PNJ se calcula al leer (un efecto puede haber caducado
   * mientras estaba fuera). Sin esto, se usa el guardado.
   */
  vigencia: { indice: number; ramaIds: string[] } | null = null,
): Promise<ContextoNarracion> {
  const enEscena = elencoTrasDecision(decision);
  const idsConSalientes = [...new Set([...enEscena, ...decision.salen.map((s) => s.personajeId)])];

  const [delMundo, estados] = await Promise.all([
    obtenerExpedientes(db, idsConSalientes),
    listarEstados(db, historiaId),
  ]);
  // En quién se ha convertido cada uno EN ESTA PARTIDA, no en el mundo.
  const expedientes = await conRasgosDePartida(db, historiaId, delMundo);
  const llega = recienLlegado && idsConSalientes.includes(recienLlegado.id) ? recienLlegado : null;
  if (llega && !expedientes.some((p) => p.id === llega.id)) expedientes.push(llega);

  const elegidas = new Set(decision.memoriasUsadas);
  const memorias = candidatos.filter((h) => elegidas.has(h.id));

  const porId: ContextoNarracion['estados'] = {};
  for (const e of estados) {
    porId[e.personajeId] = { ubicacion: e.ubicacion, situacionActual: e.situacionActual };
  }

  const { resolucion, escenaEnCurso } = ritmo;

  /*
   * El registro, traducido. El Narrador nunca ve una cifra de atributo,
   * talento ni relación: ve quién está por encima de quién y lo que lleva
   * encima el protagonista, para no contradecirlo.
   */
  const registro: RegistroEnPalabras = { frente: {}, estados: {}, llevas: '', contigo: {}, entreEllos: [], oido: {} };
  const historia = await obtenerHistoria(db, historiaId);
  const mundo = historia ? await obtenerMundo(db, historia.mundoId) : null;
  // A quién conoce el protagonista: el resto llega al Narrador con su epíteto (F7).
  const nombrables = historia ? await nombrablesDe(db, historia.mundoId, historiaId) : [];
  // Sin él aquí, su nombre saldría sin velar. No está presentado: no es conocido.
  if (recienLlegado && !nombrables.some((n) => n.id === recienLlegado.id)) {
    nombrables.push(nombrableDe(recienLlegado.id, recienLlegado.nombre, recienLlegado.fijos));
  }
  const conocidos = await conocidosDe(db, historiaId, nombrables);
  const propia = await obtenerFicha(db, historiaId, JUGADOR);
  if (mundo && propia) {
    registro.llevas = llevasEnPalabras(propia, mundo.sistema);
    for (const id of idsConSalientes) {
      const ajena = await obtenerFicha(db, historiaId, id);
      if (!ajena) continue;
      const frente = escalaFrenteA(ajena, propia, mundo.sistema);
      if (frente) registro.frente[id] = frente;
      const estado = vigencia
        ? await estadoVigente(db, historiaId, id, vigencia.indice, vigencia.ramaIds)
        : ajena.cabecera.estado;
      if (estadoNotable(estado)) registro.estados[id] = estado;
    }
  }

  /*
   * El nivel de relación, aunque la ficha aún no exista: la relación puede
   * haberse movido antes. Es lo que hace que alguien que te tiene confianza
   * te trate así en todas las escenas, no solo en la que lo ganaste.
   */
  if (mundo) {
    for (const id of idsConSalientes) {
      const relacion = await obtenerRelacion(db, historiaId, id, JUGADOR);
      if (relacion) registro.contigo[id] = relacionEnPalabras(relacion, mundo.sistema);
    }

    // Lo que hay entre los presentes: que se vea en cómo se colocan, no que se diga.
    const presentes = new Set(idsConSalientes);
    const nombre = (id: string) => entrada.elenco.find((e) => e.personajeId === id)?.nombre ?? id;
    for (const r of await listarVinculosEntre(db, historiaId, [...presentes])) {
      if (presentes.has(r.aId)) {
        registro.entreEllos.push(vinculoEnPalabras(nombre(r.deId), nombre(r.aId), r, mundo.sistema));
      }
    }
  }

  // Lo que ya han oído de ti, para que lleguen sabiéndolo. El texto del hecho
  // es la verdad frente a la que se compara la versión que corre. La misma
  // lista acotada que ve el extractor: solo esos ids pueden darse por mencionados.
  const nombreDe = (id: string) => entrada.elenco.find((e) => e.personajeId === id)?.nombre ?? id;
  for (const eco of await ecosQueSabenLosPresentes(db, historiaId, idsConSalientes)) {
    const verdad = (await obtenerHecho(db, eco.hechoId))?.texto ?? '';
    (registro.oido[eco.hacia] ??= []).push(ecoEnPalabras(eco, nombreDe(eco.desde), verdad));
  }

  return {
    entrada,
    decision,
    expedientes,
    memorias,
    estados: porId,
    registro,
    conocidos: { nombrables, conocidos },
    resultado: tirada.resultado,
    condiciones: frasesDeCondiciones(tirada.condiciones),
    ritmo: {
      proposito: resolucion.escenaNueva?.proposito ?? escenaEnCurso?.proposito ?? '',
      lugar: resolucion.escenaNueva?.lugar ?? escenaEnCurso?.lugar ?? '',
      minutosDelSalto: resolucion.minutosDelSalto,
      etiquetaSalto: decision.escena.salto?.etiqueta ?? '',
      momento: ritmo.momento,
      momentoAnterior: ritmo.momentoAnterior,
    },
  };
}

export async function* narrar(
  proveedor: ProveedorModelo,
  contexto: ContextoNarracion,
  etiqueta: EtiquetaLlamada,
): AsyncIterable<FragmentoNarracion> {
  yield* narrarConMensaje(proveedor, contexto, mensajeVolatilNarrador(contexto), etiqueta);
}

/**
 * La continuación de un pasaje que la puerta dejó corto: el mismo Narrador, con
 * lo ya escrito delante y la orden de seguir desde ahí sin decidir por el
 * protagonista. Un solo intento; si también se corta, se queda así.
 */
export async function* narrarContinuacion(
  proveedor: ProveedorModelo,
  contexto: ContextoNarracion,
  yaEscrito: string,
  regla: 'R1' | 'R2',
  etiqueta: EtiquetaLlamada,
): AsyncIterable<FragmentoNarracion> {
  // El tipo de fallo, sin la frase cortada: repetirla invitaría a escribirla otra vez.
  const aviso =
    regla === 'R2'
      ? 'El intento anterior nombraba a alguien que el protagonista aún no conoce: llámalo solo por cómo se le ve.'
      : 'El intento anterior decidía por el protagonista.';
  const reglas =
    'No decidas por el protagonista: ni palabras, ni actos, ni decisiones que el jugador no escribió. ' +
    'Cuenta lo que hacen los demás y el mundo, y termina en un momento en que le toque al jugador.';
  const bloque = yaEscrito.trim()
    ? `\n\n# Lo que ya está escrito de este pasaje\n\n${yaEscrito}\n\n# Sigue\n\n` +
      'Continúa el pasaje justo desde ahí, en un párrafo nuevo, sin repetir nada de lo escrito. ' +
      `${aviso} ${reglas}`
    : `\n\n# Escribe el pasaje de nuevo\n\n${aviso} ${reglas}`;
  yield* narrarConMensaje(proveedor, contexto, mensajeVolatilNarrador(contexto) + bloque, etiqueta);
}

async function* narrarConMensaje(
  proveedor: ProveedorModelo,
  contexto: ContextoNarracion,
  usuario: string,
  etiqueta: EtiquetaLlamada,
): AsyncIterable<FragmentoNarracion> {
  const flujo = proveedor.generarStream({
    sistema: SISTEMA_NARRADOR,
    usuario,
    bloqueCacheado: bloqueEstableNarrador(contexto.entrada),
    // Con el pensamiento siempre activo, los tokens de pensar cuentan contra
    // max_tokens; el tope solo cobra lo que se usa.
    maxTokens: 4000,
    etiqueta,
  });

  for await (const fragmento of flujo) {
    if (fragmento.tipo === 'texto') {
      yield { tipo: 'texto', texto: fragmento.texto };
    } else if (fragmento.tipo === 'fin') {
      yield { tipo: 'fin', uso: fragmento.uso };
    }
    else if (fragmento.tipo === 'inicio') {
      yield { tipo: 'inicio', uso: fragmento.uso };
    } else if (fragmento.tipo === 'pensamiento') {
      yield { tipo: 'pensamiento', caracteres: fragmento.caracteres };
    }
  }
}
