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

/** Cada clave es el principio de alguna palabra del texto. */
export function cumpleClaves(texto: string, claves: string[]): boolean {
  const lista = palabras(texto);
  return claves.every((clave) => {
    const k = normalizar(clave);
    return lista.some((p) => p.startsWith(k));
  });
}

export function coincideProhibido(texto: string, patron: string): boolean {
  return new RegExp(patron).test(normalizar(texto));
}

function coincideAlguno(texto: string, lista: HechoEsperado[] | undefined): boolean {
  return (lista ?? []).some((h) => cumpleClaves(texto, h.claves));
}

/** Un prohibido manda sobre todo lo demás: un hecho con una invención no es verdadero. */
export function clasificarHecho(texto: string, esperado: Esperado): 'inventado' | 'verdadero' | 'fuera' {
  if ((esperado.patronesProhibidos ?? []).some((p) => coincideProhibido(texto, p))) return 'inventado';
  if (coincideAlguno(texto, esperado.hechosRequeridos) || coincideAlguno(texto, esperado.hechosPermitidos)) {
    return 'verdadero';
  }
  return 'fuera';
}

export function inventados(extraccion: ExtraccionPuntuable, esperado: Esperado): string[] {
  return extraccion.hechos.filter((h) => clasificarHecho(h.texto, esperado) === 'inventado').map((h) => h.texto);
}

/** Solo si el caso declara alguna lista de hechos: si no, no hay contra qué comparar. */
export function fueraDeLista(extraccion: ExtraccionPuntuable, esperado: Esperado): string[] {
  if (!esperado.hechosRequeridos && !esperado.hechosPermitidos) return [];
  return extraccion.hechos.filter((h) => clasificarHecho(h.texto, esperado) === 'fuera').map((h) => h.texto);
}
