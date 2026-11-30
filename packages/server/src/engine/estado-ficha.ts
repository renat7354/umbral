/**
 * El estado de una ficha, calculado al leer (F10).
 *
 * El estado guardado en la cabecera solo se recalcula en el post-proceso de los
 * turnos en que la entidad está presente: quien vuelve a escena tras un efecto
 * con duración llegaría con el estado caducado. El estado sale de los efectos
 * activos en el índice del turno que se va a jugar. Se pide solo para quien está
 * en escena, así que vale también para una ficha sin verificar (de antes de F10):
 * su estado viejo no llega a los modelos, y el post-proceso de ese turno la
 * verifica (decisión del autor tras el cierre de E2).
 */

import type { Db } from '../db/client.js';
import { condicionesActivas } from '../db/repos/condicion.js';
import { estadoDesdeCondiciones } from './registro-texto.js';

export async function estadoVigente(
  db: Db,
  historiaId: string,
  entidad: string,
  indice: number,
  ramaIds: string[],
): Promise<string> {
  return estadoDesdeCondiciones(await condicionesActivas(db, historiaId, entidad, indice, ramaIds));
}
