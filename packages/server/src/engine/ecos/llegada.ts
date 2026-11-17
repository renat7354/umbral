/**
 * Los rumores guardados llegan cuando el reloj de la historia alcanza su
 * minuto, y mueven medio paso la relación de quien los oye hacia el jugador.
 *
 * Solo se toca la intensidad: la naturaleza, la nota y la flecha son lo que
 * el jugador ve en su ficha, y un rumor que aún no le ha llegado no debe
 * asomar ahí.
 */
import { JUGADOR } from '@umbral/shared';
import type { Db } from '../../db/client.js';
import { ecosPendientesDeLlegar, guardarEco } from '../../db/repos/eco.js';
import { registrarCambio } from '../../db/repos/efecto.js';
import { guardarRelacion, obtenerRelacion } from '../../db/repos/hilo.js';
import { nuevoId } from '../../util/id.js';
import { acotar100, medioPasoRelacion } from '../economia.js';
import { RELACION_DESCONOCIDO } from '../registro.js';

export async function aplicarEcosLlegados(
  db: Db,
  historiaId: string,
  turnoId: string,
  _indice: number,
  minuto: number,
): Promise<number> {
  const llegados = await ecosPendientesDeLlegar(db, historiaId, minuto);
  for (const eco of llegados) {
    const actual = await obtenerRelacion(db, historiaId, eco.hacia, JUGADOR);
    const id = actual?.id ?? nuevoId('rel');
    const desde = actual?.intensidad ?? RELACION_DESCONOCIDO;
    await registrarCambio(db, turnoId, 'relacion', [id]);
    await guardarRelacion(db, {
      id,
      historiaId,
      deId: eco.hacia,
      aId: JUGADOR,
      naturaleza: actual?.naturaleza ?? 'desconocido',
      intensidad: acotar100(desde + medioPasoRelacion(desde, eco.reaccion)),
      notaReciente: actual?.notaReciente ?? '',
      ultimoCambio: actual?.ultimoCambio ?? null,
      ultimaDireccion: actual?.ultimaDireccion ?? null,
      observada: actual?.observada ?? false,
    });
    await registrarCambio(db, turnoId, 'eco', [eco.id]);
    await guardarEco(db, { ...eco, aplicado: true });
  }
  return llegados.length;
}
