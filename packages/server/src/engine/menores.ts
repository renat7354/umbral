/**
 * La guardia de menores.
 *
 * Nada romántico puede implicar a un menor. La marca de menor sale solo de
 * los datos (los fijos del mundo y la historia), nunca de lo que escriba un
 * modelo, y lo desconocido cuenta como menor.
 *
 * Esta fase levanta el muro de `tipo`. La marca `romantico` de los rumores y
 * la red de palabras sobre el texto llegan después: por eso el núcleo ya
 * recibe el texto, aunque todavía no lo mira.
 */

import { JUGADOR, type TipoVinculo } from '@umbral/shared';
import type { Db } from '../db/client.js';
import { obtenerHistoria } from '../db/repos/historia.js';
import { obtenerPersonaje } from '../db/repos/personaje.js';

/** El protagonista, de la historia; el resto, de `fijos.menor`. Sin dato: menor. */
export async function esMenor(db: Db, historiaId: string, id: string): Promise<boolean> {
  if (id === JUGADOR) {
    const historia = await obtenerHistoria(db, historiaId);
    return historia?.protagonistaMenor !== false;
  }
  const personaje = await obtenerPersonaje(db, id);
  return personaje?.fijos.menor !== false;
}

/** Lo que se va a escribir y puede tener carácter romántico. */
export interface CaracterDeLaEscritura {
  tipo?: TipoVinculo;
  /** La naturaleza que acompaña a la escritura. La red de palabras la leerá. */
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
