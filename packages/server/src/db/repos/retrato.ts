/**
 * La emoción vigente de cada personaje (`retrato_estado`). Una fila por turno
 * y personaje; la vigente es la del turno más reciente de la rama. Rebobinar
 * las deshace: la tabla está en la lista de efecto.ts.
 */

import type { Db } from '../client.js';
import { registrarCambio } from './efecto.js';

export async function guardarRetratos(
  db: Db,
  historiaId: string,
  turnoId: string,
  filas: { personajeId: string; variante: string }[],
): Promise<void> {
  for (const f of filas) {
    await registrarCambio(db, turnoId, 'retrato_estado', [turnoId, f.personajeId]);
    await db.query(
      `INSERT INTO retrato_estado (historia_id, turno_id, personaje_id, variante)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (turno_id, personaje_id) DO UPDATE SET variante = EXCLUDED.variante`,
      [historiaId, turnoId, f.personajeId, f.variante],
    );
  }
}

/** Por personaje, la variante de su fila en el turno más reciente (por `indice`) de la rama. */
export async function retratosVigentes(db: Db, ramaIds: string[]): Promise<Map<string, string>> {
  if (ramaIds.length === 0) return new Map();
  const { rows } = await db.query<{ personaje_id: string; variante: string }>(
    `SELECT DISTINCT ON (r.personaje_id) r.personaje_id, r.variante
       FROM retrato_estado r JOIN turno t ON t.id = r.turno_id
      WHERE r.turno_id = ANY($1::text[])
      ORDER BY r.personaje_id, t.indice DESC`,
    [ramaIds],
  );
  return new Map(rows.map((r) => [r.personaje_id, r.variante]));
}

/** Si el personaje tiene alguna fila en la rama: ha estado en escena. */
export async function haEstadoEnEscena(db: Db, ramaIds: string[], personajeId: string): Promise<boolean> {
  if (ramaIds.length === 0) return false;
  const { rows } = await db.query(
    `SELECT 1 FROM retrato_estado WHERE turno_id = ANY($1::text[]) AND personaje_id = $2 LIMIT 1`,
    [ramaIds, personajeId],
  );
  return rows.length > 0;
}
