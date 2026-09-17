/**
 * Rebobinar.
 *
 * La historia es un árbol, no una lista: rebobinar nunca borra, solo mueve la
 * hoja activa y abre ramas hermanas. Lo descartado se queda donde está.
 *
 * El trabajo de verdad no es mover el puntero, es **deshacer lo que esos turnos
 * escribieron en la memoria**. Si solo se borrara el texto, la partida seguiría
 * arrastrando hechos de escenas que el jugador descartó, y la historia
 * empezaría a no tener sentido sin que se pudiera ver por qué.
 *
 * Saltar entre ramas se resuelve como un sistema de deshacer/rehacer: se
 * deshace hacia el ancestro común y se rehace hacia el destino.
 */

import type { Turno } from '@umbral/shared';
import type { Db } from '../db/client.js';
import { deshacerEfectos, rehacerEfectos } from '../db/repos/efecto.js';
import { fijarTurnoActual, obtenerHistoria } from '../db/repos/historia.js';
import { hermanos, obtenerTurno, ramaHasta } from '../db/repos/turno.js';

export interface ResultadoRebobinado {
  /** La nueva hoja activa. */
  turnoActual: Turno;
  turnosDeshechos: number;
  turnosRehechos: number;
  efectosDeshechos: number;
  efectosRehechos: number;
}

/**
 * Deja `destinoId` como hoja activa, venga de donde venga la rama actual.
 *
 * Sirve para las tres operaciones de la interfaz: volver atrás (el destino es
 * un ancestro), hojear variantes (el destino es un primo) y regenerar (se
 * vuelve al padre y luego se juega un turno nuevo).
 */
export async function activarTurno(
  db: Db,
  historiaId: string,
  destinoId: string,
): Promise<ResultadoRebobinado> {
  const historia = await obtenerHistoria(db, historiaId);
  if (!historia) throw new Error(`No existe la historia ${historiaId}`);

  const destino = await obtenerTurno(db, destinoId);
  if (!destino || destino.historiaId !== historiaId) {
    throw new Error(`El turno ${destinoId} no pertenece a esta historia`);
  }

  const ramaActual = historia.turnoActualId ? await ramaHasta(db, historia.turnoActualId) : [];
  const ramaDestino = await ramaHasta(db, destinoId);

  const corte = longitudDelPrefijoComun(ramaActual, ramaDestino);

  // Deshacer de la hoja hacia atrás: el orden inverso es obligatorio, porque
  // un turno pudo modificar algo que el anterior había creado.
  const aDeshacer = ramaActual.slice(corte).reverse();
  let efectosDeshechos = 0;
  for (const turno of aDeshacer) {
    efectosDeshechos += await deshacerEfectos(db, turno.id);
  }

  // Rehacer hacia delante, en el orden en que ocurrieron.
  const aRehacer = ramaDestino.slice(corte);
  let efectosRehechos = 0;
  for (const turno of aRehacer) {
    efectosRehechos += await rehacerEfectos(db, turno.id);
  }

  await fijarTurnoActual(db, historiaId, destinoId);

  return {
    turnoActual: destino,
    turnosDeshechos: aDeshacer.length,
    turnosRehechos: aRehacer.length,
    efectosDeshechos,
    efectosRehechos,
  };
}

/**
 * Retrocede un turno: la hoja pasa a ser el padre del turno indicado.
 *
 * El turno descartado sigue existiendo; simplemente deja de estar en la rama
 * activa. Si luego se genera otro, nacen como hermanos y se pueden hojear.
 */
export async function rebobinar(
  db: Db,
  historiaId: string,
  turnoId: string,
): Promise<ResultadoRebobinado> {
  const turno = await obtenerTurno(db, turnoId);
  if (!turno) throw new Error(`No existe el turno ${turnoId}`);
  if (!turno.padreId) {
    throw new Error('No se puede rebobinar la escena de apertura: no hay nada antes');
  }
  return activarTurno(db, historiaId, turno.padreId);
}

/** Las variantes de un mismo momento, para hojear entre ellas. */
export async function variantesDe(
  db: Db,
  turnoId: string,
): Promise<{ turnos: Turno[]; posicion: number }> {
  const turnos = await hermanos(db, turnoId);
  return { turnos, posicion: turnos.findIndex((t) => t.id === turnoId) };
}

/**
 * Cuántos turnos comparten las dos ramas desde la raíz.
 *
 * Si las ramas divergen en la posición 3, todo lo anterior es común y no hay
 * que tocarlo: deshacer y rehacer trabajo idéntico sería lento y arriesgado.
 */
function longitudDelPrefijoComun(a: Turno[], b: Turno[]): number {
  let i = 0;
  while (i < a.length && i < b.length && a[i]?.id === b[i]?.id) i++;
  return i;
}
