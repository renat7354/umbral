/**
 * La tabla de precios única del servidor. La usan el informe de coste y el
 * banco de pruebas. Precios por millón de tokens, en USD.
 *
 * Copiados de la tabla de precios de Anthropic el 2026-11-18 (cambia la fecha
 * si los vuelves a copiar).
 */

import type { Uso } from './provider.js';

export interface Precio {
  entrada: number;
  salida: number;
  /** Fracción del precio de entrada que cuesta leer de la caché. */
  lecturaCache: number;
}

export const PRECIOS: Record<string, Precio> = {
  'claude-opus-5': { entrada: 5, salida: 25, lecturaCache: 0.1 },
  'claude-opus-5-5': { entrada: 4, salida: 20, lecturaCache: 0.05 },
  'claude-sonnet-5': { entrada: 2, salida: 10, lecturaCache: 0.1 },
  'claude-sonnet-5-5': { entrada: 2, salida: 10, lecturaCache: 0.05 },
  'claude-haiku-5-5': { entrada: 0.1, salida: 0.5, lecturaCache: 0.1 },
  'claude-haiku-4-5': { entrada: 1, salida: 5, lecturaCache: 0.1 },
  // Gemini: 50 USD por millón de tokens de salida; una imagen son unos 1290 tokens
  // (unos 0,065 USD). 2026-12-12, medido en el piloto: unos 0,067 USD por imagen.
  'gemini-3.1-flash-image': { entrada: 0, salida: 50, lecturaCache: 0 },
};

/** El precio de un modelo: id exacto, o el prefijo más largo (ids con fecha). */
export function precioDe(modelo: string): Precio | null {
  if (PRECIOS[modelo]) return PRECIOS[modelo];
  const prefijo = Object.keys(PRECIOS)
    .filter((k) => modelo.startsWith(`${k}-`))
    .sort((a, b) => b.length - a.length)[0];
  return prefijo ? (PRECIOS[prefijo] ?? null) : null;
}

/** Coste en USD. La lectura de caché se cobra según el modelo (5 % o 10 % de la entrada); la escritura, al 125 %. */
export function costeUsd(modelo: string, uso: Uso): number | null {
  const precio = precioDe(modelo);
  if (!precio) return null;
  return (
    (uso.entrada * precio.entrada +
      uso.cacheados * precio.entrada * precio.lecturaCache +
      uso.escrituraCache * precio.entrada * 1.25 +
      uso.salida * precio.salida) /
    1_000_000
  );
}
