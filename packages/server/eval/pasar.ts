/**
 * Una pasada de un caso por el extractor real, como `extraer` en
 * `src/engine/postproceso.ts`: el mismo sistema, el mismo bloque cacheado, el
 * mismo mensaje y el mismo esquema. Como el post-proceso, hay dos intentos
 * como máximo: el segundo, si el primero sale vacío o lanza. Se puntúa el
 * último que respondió; solo es error de llamada si los dos lanzan.
 */

import type { ProveedorModelo, Uso } from '../src/llm/provider.js';
import { ExtraccionEsquema, esExtraccionVacia, type Extraccion } from '../src/engine/postproceso.js';
import { SISTEMA_EXTRACTOR, bloqueEstableExtractor, mensajeExtractor } from '../src/engine/prompts/extractor.js';
import { contextoDeCaso, MUNDO_POR_DEFECTO, NOMBRE_JUGADOR, type MundoDelBanco } from './contexto.js';
import { coincideProhibido, fueraDeLista, inventados } from './hechos.js';
import type { RespuestaCruda } from './informe.js';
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
      valor = r.valor;
      ultimoError = null;
      const vacia = esExtraccionVacia(r.valor, caso.prosa);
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
  return {
    casoId: caso.id,
    repeticion,
    ms: Date.now() - inicio,
    uso,
    reintentos,
    error: null,
    respuesta: valor,
    alcanceEsperado,
    alcancePredicho: alcanceEsperado ? alcancePredicho(valor) : null,
    criterios: puntuar(valor, caso.esperado, nombreJugador),
    vaciaAntes,
    vaciaDespues: esExtraccionVacia(valor, caso.prosa),
    inventados: inventados(valor, caso.esperado, nombreJugador),
    fueraDeLista: fueraDeLista(valor, caso.esperado, nombreJugador),
  };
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
