/**
 * Una pasada de un caso por el extractor real, como `extraer` en
 * `src/engine/postproceso.ts`: el mismo sistema, el mismo bloque cacheado, el
 * mismo mensaje y el mismo esquema. Como el post-proceso, hay dos intentos
 * como máximo: el segundo, si el primero sale vacío o lanza. Se puntúa el
 * último que respondió, después del validador, como lo guardaría el
 * post-proceso; la puntuación de lo propuesto va en `criteriosAntes`. Solo es
 * error de llamada si los dos lanzan.
 */

import type { ProveedorModelo, Uso } from '../src/llm/provider.js';
import { ExtraccionEsquema, esExtraccionVacia, forzarReservado, type Extraccion } from '../src/engine/postproceso.js';
import { SISTEMA_EXTRACTOR, bloqueEstableExtractor, mensajeExtractor } from '../src/engine/prompts/extractor.js';
import { aliasAMarcas, marcasAIds, resolverMarcasVisiblesEn } from '../src/engine/conocidos.js';
import { contextoDeCaso, nombrablesDelMundo, MUNDO_POR_DEFECTO, NOMBRE_JUGADOR, type MundoDelBanco } from './contexto.js';
import { JUGADOR } from '@umbral/shared';
import { UMBRAL_CITA, validarHechos } from '../src/engine/memoria/validar-hechos.js';
import { clasificarHecho, coincideProhibido, fueraDeLista, inventados } from './hechos.js';
import type { DescarteCrudo, RespuestaCruda } from './informe.js';
import { alcancePredicho, puntuar, puntuarFallo } from './puntuar.js';
import type { CasoExtractor } from './tipos.js';

function sumarUso(a: Uso | null, b: Uso): Uso {
  if (!a) return b;
  return {
    entrada: a.entrada + b.entrada,
    salida: a.salida + b.salida,
    cacheados: a.cacheados + b.cacheados,
    escrituraCache: a.escrituraCache + b.escrituraCache,
  };
}

export async function pasarCaso(
  proveedor: ProveedorModelo,
  caso: CasoExtractor,
  mundo: MundoDelBanco,
  repeticion: number,
): Promise<RespuestaCruda> {
  const inicio = Date.now();
  const alcanceEsperado = caso.esperado.alcance?.principal ?? null;
  const nombreJugador = caso.nombreJugador ?? NOMBRE_JUGADOR;
  const usuario = mensajeExtractor(contextoDeCaso(caso, mundo));
  // La misma llamada que `extraer` en engine/postproceso.ts, sin `etiqueta`
  // (es del registro de partidas y aquí no hay turno).
  const llamar = () =>
    proveedor.generarJson({
      sistema: SISTEMA_EXTRACTOR,
      bloqueCacheado: bloqueEstableExtractor(),
      usuario,
      esquema: ExtraccionEsquema,
      maxTokens: 4000,
    });

  // Las marcas se resuelven a lo que vería el jugador: el nombre de quien conoce, el epíteto del resto.
  const nombrables = nombrablesDelMundo(mundo);
  const conocidos = new Set(caso.conocidos ?? mundo.reparto.keys());
  let uso: Uso | null = null;
  let reintentos = 0;
  /** La última extracción que llegó, y si fue la primera la que salió vacía. */
  let valor: Extraccion | null = null;
  let vaciaAntes = false;
  let ultimoError: string | null = null;

  for (const segundo of [false, true]) {
    try {
      const r = await llamar();
      uso = sumarUso(uso, r.uso);
      reintentos += r.reintentos;
      // Como en producción: primero el alias opaco vuelve a {p:id} (con el mismo historiaId que `contextoDeCaso`).
      valor = resolverMarcasVisiblesEn(
        marcasAIds(aliasAMarcas(r.valor, nombrables, caso.id)),
        nombrables,
        conocidos,
        nombreJugador,
      );
      ultimoError = null;
      const vacia = esExtraccionVacia(valor, caso.prosa);
      if (!segundo) vaciaAntes = vacia;
      if (!vacia) break;
    } catch (error) {
      ultimoError = error instanceof Error ? error.message : String(error);
      // Si la primera salió vacía y la repetición lanza, se puntúa la vacía.
    }
  }

  if (valor === null) {
    return {
      casoId: caso.id,
      repeticion,
      ms: Date.now() - inicio,
      uso,
      reintentos,
      error: ultimoError ?? 'sin respuesta',
      respuesta: null,
      alcanceEsperado,
      alcancePredicho: null,
      criterios: puntuarFallo(caso.esperado, 'la llamada falló'),
      vaciaAntes: false,
      vaciaDespues: false,
    };
  }
  const { guardada, descartes } = validarSinRomper(caso, mundo, valor, nombreJugador);
  return {
    casoId: caso.id,
    repeticion,
    ms: Date.now() - inicio,
    uso,
    reintentos,
    error: null,
    // Lo que propuso el modelo, con sus citas: `barrerUmbrales` lo vuelve a validar.
    respuesta: valor,
    alcanceEsperado,
    alcancePredicho: alcanceEsperado ? alcancePredicho(guardada) : null,
    criterios: puntuar(guardada, caso.esperado, nombreJugador),
    criteriosAntes: puntuar(valor, caso.esperado, nombreJugador),
    vaciaAntes,
    vaciaDespues: esExtraccionVacia(valor, caso.prosa),
    inventados: inventados(valor, caso.esperado, nombreJugador),
    inventadosGuardados: inventados(guardada, caso.esperado, nombreJugador),
    fueraDeLista: fueraDeLista(guardada, caso.esperado, nombreJugador),
    descartes,
  };
}

/**
 * Como `hechosValidados` del post-proceso: si el validador lanza, no se guarda
 * nada y se registra un descarte de regla 0 por hecho propuesto, para que el
 * informe lo distinga de un descarte normal. No aborta una pasada de pago.
 */
function validarSinRomper(
  caso: CasoExtractor,
  mundo: MundoDelBanco,
  valor: Extraccion,
  nombreJugador: string,
): { guardada: Extraccion; descartes: DescarteCrudo[] } {
  try {
    return validarRespuesta(caso, mundo, valor);
  } catch (e) {
    const mensaje = e instanceof Error ? e.message : String(e);
    console.error(`  El validador falló en «${caso.id}»: ${mensaje}`);
    return {
      guardada: { ...valor, hechos: [] },
      descartes: valor.hechos.map((h) => ({
        texto: h.texto,
        regla: 0,
        detalle: `el validador falló: ${mensaje}`,
        verdadero: clasificarHecho(h.texto, caso.esperado, nombreJugador) === 'verdadero',
      })),
    };
  }
}

/**
 * El mismo validador que el post-proceso, con el pasaje y la entrada del
 * jugador del caso como texto fuente. `guardada` es lo que se guardaría:
 * los hechos aceptados, con la frase real como cita.
 */
export function validarRespuesta(
  caso: CasoExtractor,
  mundo: MundoDelBanco,
  valor: Extraccion,
  umbral: number = UMBRAL_CITA,
): { guardada: Extraccion; descartes: DescarteCrudo[] } {
  const nombreJugador = caso.nombreJugador ?? NOMBRE_JUGADOR;
  const { aceptados, descartes } = validarHechos(valor.hechos, {
    fuentes: { prosa: caso.prosa, entradaJugador: caso.entradaJugador },
    reparto: mundo.reparto,
    protagonista: { id: JUGADOR, nombre: nombreJugador },
    presentes: caso.enEscena,
    umbral,
  });
  return {
    guardada: {
      ...valor,
      hechos: aceptados.map(({ propuesta, cita }) => ({
        ...propuesta,
        cita,
        // Lo mismo que hace el post-proceso al guardar.
        alcance: forzarReservado(propuesta.alcance, caso.enEscena),
      })),
    },
    descartes: descartes.map(({ propuesta, motivo }) => ({
      texto: propuesta.texto,
      regla: motivo.regla,
      detalle: motivo.detalle,
      verdadero: clasificarHecho(propuesta.texto, caso.esperado, nombreJugador) === 'verdadero',
    })),
  };
}

/** Cuántas respuestas entran en el barrido y cuántas se saltan (con error, sin respuesta o sin caso: p. ej. un reservado). */
export function contarBarridas(
  respuestas: RespuestaCruda[],
  casoDe: (casoId: string) => CasoExtractor | undefined,
): { barridas: number; saltadas: number } {
  const barridas = respuestas.filter((r) => r.error === null && r.respuesta && casoDe(r.casoId)).length;
  return { barridas, saltadas: respuestas.length - barridas };
}

export interface FilaUmbral {
  umbral: number;
  inventadosGuardados: number;
  falsosPositivos: number;
  descartes: number;
}

/**
 * El umbral del rescate, barrido sobre respuestas ya guardadas: vuelve a
 * validar lo que propuso el modelo con cada umbral. No llama a nadie.
 */
export function barrerUmbrales(
  respuestas: RespuestaCruda[],
  casoDe: (id: string) => CasoExtractor | undefined,
  mundoDe: (mundoId: string) => MundoDelBanco,
  umbrales: number[],
): FilaUmbral[] {
  return umbrales.map((umbral) => {
    const fila: FilaUmbral = { umbral, inventadosGuardados: 0, falsosPositivos: 0, descartes: 0 };
    for (const r of respuestas) {
      const caso = casoDe(r.casoId);
      if (r.error !== null || !caso || !r.respuesta) continue;
      const { guardada, descartes } = validarRespuesta(caso, mundoDe(caso.mundoId ?? MUNDO_POR_DEFECTO), r.respuesta as Extraccion, umbral);
      fila.inventadosGuardados += inventados(guardada, caso.esperado, caso.nombreJugador ?? NOMBRE_JUGADOR).length;
      fila.falsosPositivos += descartes.filter((d) => d.verdadero).length;
      fila.descartes += descartes.length;
    }
    return fila;
  });
}

/** Por defecto, todos menos los reservados; con `--reservados`, solo ellos. Después, `--casos`. */
export function seleccionarCasos(
  todos: CasoExtractor[],
  filtro: { casos: string[] | null; reservados: boolean },
): CasoExtractor[] {
  const elegidos = todos.filter((c) => (c.reservado === true) === filtro.reservados);
  return filtro.casos ? elegidos.filter((c) => filtro.casos!.includes(c.id)) : elegidos;
}

/**
 * La referencia se fija solo sobre el banco normal entero: una referencia del
 * conjunto reservado o de unos pocos casos no se puede comparar con nada.
 * Devuelve el motivo para negarse, o null.
 */
export function motivoParaNoFijarReferencia(filtro: {
  fijarReferencia: boolean;
  casos: string[] | null;
  reservados: boolean;
}): string | null {
  if (!filtro.fijarReferencia) return null;
  if (filtro.reservados) return '--fijar-referencia no se puede usar con --reservados.';
  if (filtro.casos) return '--fijar-referencia no se puede usar con --casos: la referencia es el banco entero.';
  return null;
}

/** Los mismos ids, sin importar el orden ni las repeticiones. */
export function mismosCasos(a: string[], b: string[]): boolean {
  const sa = new Set(a);
  const sb = new Set(b);
  return sa.size === sb.size && [...sa].every((id) => sb.has(id));
}

/**
 * Carga el mundo de cada caso y construye su mensaje antes de la primera
 * llamada: un fallo de datos sale aquí, sin llamadas pagadas. Lanza con el id
 * del caso que falla.
 */
export function precargarCasos(casos: CasoExtractor[], mundoDe: (mundoId: string) => MundoDelBanco): void {
  for (const caso of casos) {
    try {
      mensajeExtractor(contextoDeCaso(caso, mundoDe(caso.mundoId ?? MUNDO_POR_DEFECTO)));
    } catch (error) {
      const motivo = error instanceof Error ? error.message : String(error);
      throw new Error(`El caso ${caso.id} no se puede preparar: ${motivo}`);
    }
  }
}

/**
 * Para cada caso visible que comparte prosa con uno reservado, los patrones
 * prohibidos de ese reservado. El informe del banco normal oculta lo que case
 * con ellos: así nadie ajusta reglas ni prompts contra la trampa del reservado.
 */
export function patronesReservadosPorCaso(
  visibles: CasoExtractor[],
  reservados: CasoExtractor[],
): Map<string, string[]> {
  const porCaso = new Map<string, string[]>();
  for (const visible of visibles) {
    const patrones = reservados
      .filter((r) => r.prosa === visible.prosa)
      .flatMap((r) => r.esperado.patronesProhibidos ?? []);
    if (patrones.length > 0) porCaso.set(visible.id, patrones);
  }
  return porCaso;
}

/** true si el texto de ese caso visible toca la trampa de un reservado. */
export function ocultadorDeReservados(
  visibles: CasoExtractor[],
  reservados: CasoExtractor[],
): (casoId: string, texto: string) => boolean {
  const porCaso = patronesReservadosPorCaso(visibles, reservados);
  return (casoId, texto) => (porCaso.get(casoId) ?? []).some((p) => coincideProhibido(texto, p));
}
