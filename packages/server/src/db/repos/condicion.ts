/**
 * Las condiciones activas: «herido», «cansado», estados que duran turnos.
 * Que una esté activa se calcula al leer (no se escribe nada al pasar el
 * tiempo). Rebobinar las deshace: `condicion` está en la lista de efecto.ts.
 */

import type { Db } from '../client.js';
import { nuevoId } from '../../util/id.js';
import { registrarCambio } from './efecto.js';

export interface Condicion {
  id: string;
  historiaId: string;
  /** El turno que la abrió; sirve para filtrar por rama. */
  turnoId: string;
  /** Id de un personaje, o `__jugador__`. */
  entidad: string;
  tipo: string;
  indiceInicio: number;
  indiceFin: number | null;
  duracion: number | null;
  cita: string | null;
  /** Id de un hecho, o null. */
  causa: string | null;
  claves: string[];
  resta: number;
}

interface FilaCondicion {
  id: string;
  historia_id: string;
  turno_id: string;
  entidad: string;
  tipo: string;
  indice_inicio: number;
  indice_fin: number | null;
  duracion: number | null;
  cita: string | null;
  causa: string | null;
  claves: string[];
  resta: number;
}

function aCondicion(f: FilaCondicion): Condicion {
  return {
    id: f.id,
    historiaId: f.historia_id,
    turnoId: f.turno_id,
    entidad: f.entidad,
    tipo: f.tipo,
    indiceInicio: f.indice_inicio,
    indiceFin: f.indice_fin,
    duracion: f.duracion,
    cita: f.cita,
    causa: f.causa,
    claves: f.claves,
    resta: f.resta,
  };
}

/** Abre la condición y deja registrado el cambio para que rebobinar la borre. */
export async function abrirCondicion(
  db: Db,
  turnoId: string,
  c: Omit<Condicion, 'id' | 'indiceFin' | 'turnoId'>,
): Promise<Condicion> {
  const id = nuevoId('condicion');
  await registrarCambio(db, turnoId, 'condicion', [id]);
  await db.query(
    `INSERT INTO condicion (id, historia_id, turno_id, entidad, tipo, indice_inicio,
       duracion, cita, causa, claves, resta)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
    [id, c.historiaId, turnoId, c.entidad, c.tipo, c.indiceInicio, c.duracion, c.cita,
      c.causa, JSON.stringify(c.claves), c.resta],
  );
  return { ...c, id, turnoId, indiceFin: null };
}

/**
 * Las condiciones activas de una entidad en `indiceActual`, solo las abiertas
 * en los turnos de la rama activa (`turnoIds`). Activa: sin `indice_fin` y
 * (sin duración, o `indiceActual < indiceInicio + duracion`). No escribe.
 */
export async function condicionesActivas(
  db: Db,
  historiaId: string,
  entidad: string,
  indiceActual: number,
  turnoIds: string[],
): Promise<Condicion[]> {
  if (turnoIds.length === 0) return [];
  const { rows } = await db.query<FilaCondicion>(
    `SELECT * FROM condicion
     WHERE historia_id = $1 AND entidad = $2 AND turno_id = ANY($3::text[])
       AND indice_fin IS NULL
       AND (duracion IS NULL OR $4 < indice_inicio + duracion)
     ORDER BY indice_inicio, id`,
    [historiaId, entidad, turnoIds, indiceActual],
  );
  return rows.map(aCondicion);
}

/**
 * Las condiciones ya resueltas (con `indice_fin`) de una entidad, solo las
 * abiertas en los turnos de la rama activa. No escribe.
 */
export async function condicionesResueltas(
  db: Db,
  historiaId: string,
  entidad: string,
  turnoIds: string[],
): Promise<Condicion[]> {
  if (turnoIds.length === 0) return [];
  const { rows } = await db.query<FilaCondicion>(
    `SELECT * FROM condicion
     WHERE historia_id = $1 AND entidad = $2 AND turno_id = ANY($3::text[])
       AND indice_fin IS NOT NULL
     ORDER BY indice_inicio, id`,
    [historiaId, entidad, turnoIds],
  );
  return rows.map(aCondicion);
}

/** Da por resuelta una condición en `indice`; rebobinar el turno la reactiva. */
export async function resolverCondicion(db: Db, turnoId: string, id: string, indice: number): Promise<void> {
  await registrarCambio(db, turnoId, 'condicion', [id]);
  await db.query(`UPDATE condicion SET indice_fin = $2 WHERE id = $1`, [id, indice]);
}

/** La suma de `resta` de las condiciones que afectan a esa clave. */
export function restaEn(condiciones: Condicion[], clave: string): number {
  return condiciones
    .filter((c) => c.claves.includes(clave))
    .reduce((s, c) => s + c.resta, 0);
}
