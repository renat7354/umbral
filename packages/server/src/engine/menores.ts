/**
 * La guardia de menores.
 *
 * Nada romántico puede implicar a un menor. La marca de menor sale solo de
 * los datos (los fijos del mundo y la historia), nunca de lo que escriba un
 * modelo, y lo desconocido cuenta como menor.
 *
 * Tres comprobaciones, en este orden: el muro de `tipo` (F1), la marca
 * `romantico` que el modelo pone a los rumores y la red de palabras sobre el
 * texto (F5). El muro y la marca son lo firme; la red atrapa lo que el modelo
 * etiquete mal.
 */

import { JUGADOR, type TipoVinculo } from '@umbral/shared';
import type { Db } from '../db/client.js';
import { obtenerHistoria } from '../db/repos/historia.js';
import { esDeLaPartida, obtenerPersonaje } from '../db/repos/personaje.js';

/**
 * El protagonista, de la historia; el resto, de `fijos.menor`. Sin dato, sin
 * historia o con un personaje de otro mundo o de otra partida: menor.
 */
export async function esMenor(db: Db, historiaId: string, id: string): Promise<boolean> {
  const historia = await obtenerHistoria(db, historiaId);
  if (!historia) return true;
  if (id === JUGADOR) return historia.protagonistaMenor !== false;
  const personaje = await obtenerPersonaje(db, id);
  if (!personaje || personaje.mundoId !== historia.mundoId || !esDeLaPartida(personaje, historiaId)) return true;
  return personaje.fijos.menor !== false;
}

/**
 * La red: palabras completas y frases cerradas, sin raíces (§8 del diseño).
 * Es la segunda comprobación, para lo que el modelo etiquete mal; el muro es
 * `tipo` y la marca `romantico`. Se compara tras normalizar: sin tildes, en
 * minúsculas y con los espacios simples.
 */
export const RED_ROMANTICA: readonly string[] = [
  'enamorado', 'enamorada', 'enamorarse', 'besar', 'beso', 'besos', 'romance', 'romántico',
  'romántica', 'su pareja', 'novio', 'novia', 'amante', 'atracción por', 'la desea', 'lo desea',
  'seducir',
];

function normalizarRed(texto: string): string {
  const palabras = texto.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().match(/[a-z0-9]+/g) ?? [];
  return ` ${palabras.join(' ')} `;
}

const RED_NORMALIZADA = RED_ROMANTICA.map((t) => normalizarRed(t).trim());

/** La palabra o frase de la red que aparece en el texto, o null. */
export function naturalezaRomantica(texto: string): string | null {
  const t = normalizarRed(texto);
  const i = RED_NORMALIZADA.findIndex((termino) => t.includes(` ${termino} `));
  return i === -1 ? null : RED_ROMANTICA[i]!;
}

/** Lo que se va a escribir y puede tener carácter romántico. */
export interface CaracterDeLaEscritura {
  tipo?: TipoVinculo;
  /** La marca que el modelo pone a un rumor: si la versión que viaja es romántica. */
  romantico?: boolean;
  /** La naturaleza que acompaña a la escritura; la red de palabras la lee. */
  texto?: string;
}

/** El núcleo puro: el motivo del rechazo, o null si se puede escribir. */
export function romanceProhibidoCon(
  menores: ReadonlySet<string>,
  ids: readonly string[],
  caracter: CaracterDeLaEscritura,
): string | null {
  const menor = ids.find((id) => menores.has(id));
  if (menor === undefined) return null;
  if (caracter.tipo === 'romantico') return `tipo 'romantico' con un menor implicado (${menor})`;
  if (caracter.romantico === true) return `marca 'romantico' con un menor implicado (${menor})`;
  const enLaRed = caracter.texto ? naturalezaRomantica(caracter.texto) : null;
  if (enLaRed) return `«${enLaRed}» en el texto con un menor implicado (${menor})`;
  return null;
}

/** La versión con base: calcula los menores con `esMenor` y llama al núcleo. */
export async function romanceProhibido(
  db: Db,
  historiaId: string,
  ids: readonly string[],
  caracter: CaracterDeLaEscritura,
): Promise<string | null> {
  const menores = new Set<string>();
  for (const id of ids) {
    if (await esMenor(db, historiaId, id)) menores.add(id);
  }
  return romanceProhibidoCon(menores, ids, caracter);
}
