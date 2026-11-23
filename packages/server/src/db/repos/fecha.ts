/**
 * Las fechas que nacen jugando: una cita para mañana, un plazo de tres días.
 * La extracción propone la expresión, el motor calcula el minuto y aquí se
 * guarda. Rebobinar las deshace (`fecha` está en la lista de efecto.ts).
 */

import type { Db } from '../client.js';
import { nuevoId } from '../../util/id.js';
import { registrarCambio } from './efecto.js';

export interface FechaDePartida {
  id: string;
  historiaId: string;
  turnoId: string;
  titulo: string;
  minuto: number;
  sinHora: boolean;
  quienes: string[];
  cita: string;
}

interface FilaFecha {
  id: string;
  historia_id: string;
  turno_id: string;
  titulo: string;
  minuto: number;
  sin_hora: boolean;
  quienes: string[];
  cita: string;
}

function aFecha(f: FilaFecha): FechaDePartida {
  return {
    id: f.id,
    historiaId: f.historia_id,
    turnoId: f.turno_id,
    titulo: f.titulo,
    minuto: f.minuto,
    sinHora: f.sin_hora,
    quienes: f.quienes,
    cita: f.cita,
  };
}

/** Guarda la fecha y deja registrado el cambio para que rebobinar la borre. */
export async function guardarFecha(
  db: Db,
  turnoId: string,
  f: Omit<FechaDePartida, 'id' | 'turnoId'>,
): Promise<FechaDePartida> {
  const id = nuevoId('fecha');
  await registrarCambio(db, turnoId, 'fecha', [id]);
  await db.query(
    `INSERT INTO fecha (id, historia_id, turno_id, titulo, minuto, sin_hora, quienes, cita)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
    [id, f.historiaId, turnoId, f.titulo, f.minuto, f.sinHora, JSON.stringify(f.quienes), f.cita],
  );
  return { ...f, id, turnoId };
}

/** Las fechas nacidas en los turnos de la rama activa, por minuto. */
export async function fechasDeLaRama(
  db: Db,
  historiaId: string,
  turnoIds: string[],
): Promise<FechaDePartida[]> {
  if (turnoIds.length === 0) return [];
  const { rows } = await db.query<FilaFecha>(
    `SELECT * FROM fecha WHERE historia_id = $1 AND turno_id = ANY($2::text[])
     ORDER BY minuto, creado_en, id`,
    [historiaId, turnoIds],
  );
  return rows.map(aFecha);
}
