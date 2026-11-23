/**
 * La economía del registro.
 *
 * El modelo dice QUÉ se movió y por qué; esto decide CUÁNTO. Si se dejara la
 * magnitud a un modelo, todo subiría cada turno y en treinta turnos los
 * números no significarían nada. Aquí, sin trucos: los débiles mejoran
 * rápido, los fuertes se estancan, y el talento explica a los prodigios.
 */

import {
  NIVELES_RELACION_POR_DEFECTO,
  type BandaLetra,
  type NivelRelacion,
  type SistemaMundo,
} from '@umbral/shared';

export const acotar100 = (n: number) => Math.max(0, Math.min(100, Math.round(n)));

/** `max(0, redondear( 6 × (talento/5) × (1 − valor/100)^1.5 ))` */
export function subidaAtributo(talento: number, valor: number): number {
  const restante = Math.max(0, 1 - valor / 100);
  return Math.max(0, Math.round(6 * (talento / 5) * restante ** 1.5));
}

/** Lo más que se mueve una relación en un turno, en la zona media. */
const CAMBIO_RELACION_MAXIMO = 4;

/**
 * `max(1, redondear( 4 × 4 × p × (1 − p) ))`, con signo, donde p = valor/100.
 *
 * Rápida en la zona media y lenta en los extremos, en las dos direcciones:
 * ganarse a alguien neutral cuesta poco, y tanto un lazo profundo como un odio
 * profundo cuestan de construir y aguantan un desaire. La fórmula anterior
 * aceleraba hacia arriba —a 50 sumaba 3 por gesto y a 90 sumaba 7— y era la
 * misma bola de nieve que hacía que en OOC dos personajes fueran pareja en
 * nueve días.
 *
 * El mínimo de 1 existe porque una relación siempre debe poder moverse.
 *
 * Un momento 'grave' cuenta el doble. Sin eso, saludar a alguien y humillarlo
 * delante de toda la corte movían lo mismo, y en la partida de prueba el sumo
 * sacerdote seguía "Cordial" después de dos acusaciones públicas mientras la
 * prosa lo enseñaba esquivándote.
 */
export function cambioRelacion(
  valor: number,
  direccion: 'sube' | 'baja',
  peso: PesoMomento = 'normal',
): number {
  const p = Math.max(0, Math.min(1, valor / 100));
  const base = Math.max(1, Math.round(CAMBIO_RELACION_MAXIMO * 4 * p * (1 - p)));
  const magnitud = peso === 'grave' ? base * 2 : base;
  return direccion === 'sube' ? magnitud : -magnitud;
}

/**
 * Lo que mueve un rumor: la mitad de presenciarlo, y al menos uno.
 * Un rumor tiñe la primera impresión; lo vivido cara a cara pesa más.
 */
export function medioPasoRelacion(valor: number, reaccion: 'sube' | 'baja'): number {
  const entero = cambioRelacion(valor, reaccion);
  const medio = Math.max(1, Math.round(Math.abs(entero) / 2));
  return entero > 0 ? medio : -medio;
}

/** Cuánto pesa un momento en una relación. 'grave' es lo que se recuerda años. */
export type PesoMomento = 'normal' | 'grave';

/** El nivel de relación en que cae un valor, con los niveles del mundo. */
export function nivelDeRelacion(valor: number, sistema: SistemaMundo): NivelRelacion {
  const niveles = [...(sistema.nivelesRelacion ?? NIVELES_RELACION_POR_DEFECTO)].sort(
    (a, b) => a.hasta - b.hasta,
  );
  return niveles.find((n) => valor <= n.hasta) ?? niveles[niveles.length - 1]!;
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

/**
 * El índice de un valor en la lista de letras partida en tercios:
 * F- = 0, F = 1, F+ = 2, E- = 3… Misma partición que `letraDe`.
 */
export function bandaIndice(valor: number, bandas: BandaLetra[]): number {
  const { banda, desde } = tramo(valor, bandas);
  const ancho = banda.hasta - desde + 1;
  const posicion = (valor - desde) * 3;
  const tercio = posicion < ancho ? 0 : posicion < 2 * ancho ? 1 : 2;
  return bandas.indexOf(banda) * 3 + tercio;
}

/** El índice de una letra con su signo. Sin signo cuenta como el tercio central. Una letra que no existe lanza. */
export function indiceDeLetra(letra: string, bandas: BandaLetra[]): number {
  const signo = letra.endsWith('-') ? 0 : letra.endsWith('+') ? 2 : 1;
  const sola = signo === 1 ? letra : letra.slice(0, -1);
  const i = bandas.findIndex((b) => b.letra === sola);
  if (i < 0) throw new Error(`La letra «${letra}» no existe en las bandas del mundo.`);
  return i * 3 + signo;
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
