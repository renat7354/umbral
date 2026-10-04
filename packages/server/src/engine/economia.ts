/**
 * La economía del registro.
 *
 * El modelo dice QUÉ se movió y por qué; esto decide CUÁNTO. Si se dejara la
 * magnitud a un modelo, todo subiría cada turno y en treinta turnos los
 * números no significarían nada. Aquí, sin trucos: los débiles mejoran
 * rápido, los fuertes se estancan, y el talento explica a los prodigios.
 */

import type { BandaLetra, SistemaMundo } from '@umbral/shared';

export const acotar100 = (n: number) => Math.max(0, Math.min(100, Math.round(n)));

/** `max(0, redondear( 6 × (talento/5) × (1 − valor/100)^1.5 ))` */
export function subidaAtributo(talento: number, valor: number): number {
  const restante = Math.max(0, 1 - valor / 100);
  return Math.max(0, Math.round(6 * (talento / 5) * restante ** 1.5));
}

/**
 * `max(1, redondear( 8 × (1 − distanciaAlExtremo/100)^1.5 ))`, con signo.
 *
 * El mínimo de 1 existe porque una relación siempre debe poder moverse: un
 * techo en las relaciones frustraría mucho más que en los atributos.
 */
export function cambioRelacion(valor: number, direccion: 'sube' | 'baja'): number {
  const distancia = direccion === 'sube' ? 100 - valor : valor;
  const magnitud = Math.max(1, Math.round(8 * (1 - distancia / 100) ** 1.5));
  return direccion === 'sube' ? magnitud : -magnitud;
}

/** Conocer a alguien siempre avanza algo, pero cada vez menos. */
export function subidaConocimiento(valor: number): number {
  if (valor >= 100) return 0;
  return Math.min(100 - valor, Math.max(1, subidaAtributo(5, valor)));
}

function tramo(valor: number, bandas: BandaLetra[]): { banda: BandaLetra; desde: number } {
  let desde = 0;
  for (const banda of bandas) {
    if (valor <= banda.hasta) return { banda, desde };
    desde = banda.hasta + 1;
  }
  const ultima = bandas[bandas.length - 1]!;
  return { banda: ultima, desde: (bandas[bandas.length - 2]?.hasta ?? -1) + 1 };
}

/** "F+", "E-", "C". Cada tramo se parte en tres por posición dentro de él. */
export function letraDe(valor: number, bandas: BandaLetra[]): string {
  const { banda, desde } = tramo(valor, bandas);
  const ancho = banda.hasta - desde + 1;
  // En enteros, para que los bordes de cada tercio no dependan del redondeo.
  const posicion = (valor - desde) * 3;
  const signo = posicion < ancho ? '-' : posicion < 2 * ancho ? '' : '+';
  return `${banda.letra}${signo}`;
}

/** La letra sin signo: lo que se ve de alguien a quien conoces a medias. */
export function letraAproximada(valor: number, bandas: BandaLetra[]): string {
  return tramo(valor, bandas).banda.letra;
}

/** El rango no se otorga: se alcanza al cruzar el umbral del mundo. */
export function rangoDe(valores: number[], sistema: SistemaMundo): string {
  const escalones = [...sistema.rangos.escalones].sort((a, b) => a.umbral - b.umbral);
  if (valores.length === 0) return escalones[0]?.nombre ?? '';
  const base =
    sistema.rangos.base === 'maximo'
      ? Math.max(...valores)
      : valores.reduce((a, b) => a + b, 0) / valores.length;
  let rango = escalones[0]?.nombre ?? '';
  for (const e of escalones) if (base >= e.umbral) rango = e.nombre;
  return rango;
}
