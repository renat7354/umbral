/**
 * Cómo compara el banco un hecho extraído con lo que el caso espera. Puro.
 *
 * Todo se compara normalizado: minúsculas, sin tildes ni diacríticos (la ñ
 * queda como n) y con los espacios juntos. Las claves se buscan como principio
 * de palabra; los patrones prohibidos, como expresión regular sobre el texto
 * normalizado entero.
 */

import type { ExtraccionPuntuable } from './puntuar.js';
import type { Esperado, HechoEsperado } from './tipos.js';

export function normalizar(texto: string): string {
  return texto.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/\s+/g, ' ').trim();
}

function palabras(texto: string): string[] {
  return normalizar(texto).match(/[a-z0-9]+/g) ?? [];
}

/**
 * Cada clave es el principio de alguna palabra del texto.
 *
 * Con `nombreJugador`, una clave que es una palabra del nombre del protagonista
 * vale también con cualquier otra palabra de su nombre, con `__jugador__` (como
 * lo escribe el extractor) o con «protagonista»: «Arrieta ayudó al herido»
 * cumple `['tomas', 'herid']` si el protagonista es Tomás Arrieta.
 */
export function cumpleClaves(texto: string, claves: string[], nombreJugador?: string): boolean {
  const lista = palabras(texto);
  const delNombre = nombreJugador ? palabras(nombreJugador) : [];
  return claves.every((clave) => {
    const k = normalizar(clave);
    const alternativas = delNombre.includes(k) ? [...delNombre, 'jugador', 'protagonista'] : [k];
    return lista.some((p) => alternativas.some((a) => p.startsWith(a)));
  });
}

export function coincideProhibido(texto: string, patron: string): boolean {
  return new RegExp(patron).test(normalizar(texto));
}

function coincideAlguno(texto: string, lista: HechoEsperado[] | undefined, nombreJugador?: string): boolean {
  return (lista ?? []).some((h) => cumpleClaves(texto, h.claves, nombreJugador));
}

/** Un prohibido manda sobre todo lo demás: un hecho con una invención no es verdadero. */
export function clasificarHecho(
  texto: string,
  esperado: Esperado,
  nombreJugador?: string,
): 'inventado' | 'verdadero' | 'fuera' {
  if ((esperado.patronesProhibidos ?? []).some((p) => coincideProhibido(texto, p))) return 'inventado';
  if (
    coincideAlguno(texto, esperado.hechosRequeridos, nombreJugador) ||
    coincideAlguno(texto, esperado.hechosPermitidos, nombreJugador)
  ) {
    return 'verdadero';
  }
  return 'fuera';
}

export function inventados(extraccion: ExtraccionPuntuable, esperado: Esperado, nombreJugador?: string): string[] {
  return extraccion.hechos
    .filter((h) => clasificarHecho(h.texto, esperado, nombreJugador) === 'inventado')
    .map((h) => h.texto);
}

/** Solo si el caso declara alguna lista de hechos: si no, no hay contra qué comparar. */
export function fueraDeLista(extraccion: ExtraccionPuntuable, esperado: Esperado, nombreJugador?: string): string[] {
  if (!esperado.hechosRequeridos && !esperado.hechosPermitidos) return [];
  return extraccion.hechos
    .filter((h) => clasificarHecho(h.texto, esperado, nombreJugador) === 'fuera')
    .map((h) => h.texto);
}
