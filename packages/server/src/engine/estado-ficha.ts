/**
 * El estado de una ficha, calculado al leer (F10).
 *
 * El estado guardado en la cabecera solo se recalcula en el post-proceso de los
 * turnos en que la entidad está presente: quien vuelve a escena tras un efecto
 * con duración llegaría con el estado caducado. Con la ficha verificada, el
 * estado sale de los efectos activos en el índice del turno que se va a jugar.
 * Una ficha sin verificar (de antes de F10) conserva el guardado.
 */

import type { FichaCompleta } from '@umbral/shared';
import type { Db } from '../db/client.js';
import { condicionesActivas } from '../db/repos/condicion.js';
import { estadoDesdeCondiciones } from './registro-texto.js';

export async function estadoVigente(
  db: Db,
  historiaId: string,
  entidad: string,
  ficha: FichaCompleta,
  indice: number,
  ramaIds: string[],
): Promise<string> {
  if (!ficha.cabecera.estadoVerificado) return ficha.cabecera.estado;
  return estadoDesdeCondiciones(await condicionesActivas(db, historiaId, entidad, indice, ramaIds));
}
