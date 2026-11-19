/**
 * Una pasada de un caso por el extractor real, como `extraer` en
 * `src/engine/postproceso.ts`: el mismo sistema, el mismo bloque cacheado, el
 * mismo mensaje y el mismo esquema. Si la extracción sale vacía, se repite una
 * vez, como el post-proceso, y se puntúa la segunda.
 */

import type { ProveedorModelo, Uso } from '../src/llm/provider.js';
import { ExtraccionEsquema, esExtraccionVacia } from '../src/engine/postproceso.js';
import { SISTEMA_EXTRACTOR, bloqueEstableExtractor, mensajeExtractor } from '../src/engine/prompts/extractor.js';
import { contextoDeCaso, type MundoDelBanco } from './contexto.js';
import { fueraDeLista, inventados } from './hechos.js';
import type { RespuestaCruda } from './informe.js';
import { alcancePredicho, puntuar, puntuarFallo } from './puntuar.js';
import type { CasoExtractor } from './tipos.js';

function sumarUso(a: Uso, b: Uso): Uso {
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
  try {
    const primera = await llamar();
    let valor = primera.valor;
    let uso = primera.uso;
    let reintentos = primera.reintentos;
    const vaciaAntes = esExtraccionVacia(valor, caso.prosa);
    if (vaciaAntes) {
      const segunda = await llamar();
      valor = segunda.valor;
      uso = sumarUso(uso, segunda.uso);
      reintentos += segunda.reintentos;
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
      criterios: puntuar(valor, caso.esperado),
      vaciaAntes,
      vaciaDespues: esExtraccionVacia(valor, caso.prosa),
      inventados: inventados(valor, caso.esperado),
      fueraDeLista: fueraDeLista(valor, caso.esperado),
    };
  } catch (error) {
    const motivo = error instanceof Error ? error.message : String(error);
    return {
      casoId: caso.id,
      repeticion,
      ms: Date.now() - inicio,
      uso: null,
      reintentos: 0,
      error: motivo,
      respuesta: null,
      alcanceEsperado,
      alcancePredicho: null,
      criterios: puntuarFallo(caso.esperado, 'la llamada falló'),
    };
  }
}

/** Por defecto, todos menos los reservados; con `--reservados`, solo ellos. Después, `--casos`. */
export function seleccionarCasos(
  todos: CasoExtractor[],
  filtro: { casos: string[] | null; reservados: boolean },
): CasoExtractor[] {
  const elegidos = todos.filter((c) => (c.reservado === true) === filtro.reservados);
  return filtro.casos ? elegidos.filter((c) => filtro.casos!.includes(c.id)) : elegidos;
}
