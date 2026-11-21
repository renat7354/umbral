/**
 * Medidas 1 y 4 de G7. La 1 es una versión reducida de R1: cuenta las frases con
 * un verbo de voluntad o de mente en segunda persona cuyo lema no aparece en lo
 * que escribió el jugador. No mira cláusulas ni el acto de la tirada (aún no
 * existe): solo cuenta.
 */

import { normalizar, palabras, PRIMERA_POR_LEMA, SEGUNDA_A_LEMA, TENTATIVA } from './lexico.js';

export interface FraseMarcada {
  frase: string;
  /** Lo que escribió el jugador en el turno de la frase (para revisar a mano). */
  entrada: string;
  /** Las formas de segunda persona que la marcaron, en orden de aparición. */
  formas: string[];
}

/** Frases por signo final (. ? ! … ») seguido de espacio, y por párrafo. */
export function frasesDe(prosa: string): string[] {
  return prosa
    .split(/\n+/)
    .flatMap((parrafo) => parrafo.split(/(?<=[.?!…»])\s+(?=[^\s—])/))
    .map((f) => f.trim())
    .filter((f) => f.length > 0);
}

export function frasesQueSeApoderan(prosa: string, entrada: string): FraseMarcada[] {
  const delJugador = new Set(palabras(entrada));
  const marcadas: FraseMarcada[] = [];
  for (const frase of frasesDe(prosa)) {
    const formas = palabras(frase).filter((p) => {
      const lema = SEGUNDA_A_LEMA.get(p);
      if (!lema) return false;
      const primera = PRIMERA_POR_LEMA.get(lema) ?? [];
      return !primera.some((forma) => delJugador.has(forma));
    });
    if (formas.length > 0) marcadas.push({ frase, entrada, formas });
  }
  return marcadas;
}

export function tieneTentativa(entrada: string): boolean {
  const n = ` ${normalizar(entrada)} `;
  return TENTATIVA.some((t) => n.includes(` ${t} `));
}

/** Elementos repartidos por toda la lista con paso fraccionario: el primero y luego a intervalos iguales. */
export function muestraRepartida<T>(lista: T[], n: number): T[] {
  if (lista.length <= n) return [...lista];
  return Array.from({ length: n }, (_, i) => lista[Math.floor((i * lista.length) / n)]!);
}
