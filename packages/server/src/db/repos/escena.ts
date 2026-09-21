/**
 * Las escenas de una partida.
 *
 * Una escena es la unidad de ritmo: tiene un propósito declarado por el
 * Director y una condición de salida, y solo hay una abierta a la vez. Que el
 * Director vea cuánto lleva durando es lo que le permite cerrarla porque ha
 * cumplido su función, en vez de dejarla correr hasta que el jugador se aburre.
 */

import type { Escena } from '@umbral/shared';
import type { Db } from '../client.js';

interface FilaEscena {
  id: string;
  historia_id: string;
  indice: number;
  titulo: string;
  lugar: string;
  proposito: string;
  condicion_salida: string;
  minuto_inicio: string | number;
  minuto_fin: string | number | null;
  estado: 'abierta' | 'cerrada';
}

/** `bigint` llega como cadena desde Postgres: se normaliza aquí y solo aquí. */
function aEscena(f: FilaEscena): Escena {
  return {
    id: f.id,
    historiaId: f.historia_id,
    indice: f.indice,
    titulo: f.titulo,
    lugar: f.lugar,
    proposito: f.proposito,
    condicionSalida: f.condicion_salida,
    minutoInicio: Number(f.minuto_inicio),
    minutoFin: f.minuto_fin === null ? null : Number(f.minuto_fin),
    estado: f.estado,
  };
}

export async function abrirEscena(db: Db, escena: Escena): Promise<void> {
  await db.query(
    `INSERT INTO escena (id, historia_id, indice, titulo, lugar, proposito,
                         condicion_salida, minuto_inicio, minuto_fin, estado)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
     ON CONFLICT (id) DO UPDATE SET
       titulo = EXCLUDED.titulo,
       lugar = EXCLUDED.lugar,
       proposito = EXCLUDED.proposito,
       condicion_salida = EXCLUDED.condicion_salida,
       minuto_inicio = EXCLUDED.minuto_inicio,
       minuto_fin = EXCLUDED.minuto_fin,
       estado = EXCLUDED.estado`,
    [
      escena.id,
      escena.historiaId,
      escena.indice,
      escena.titulo,
      escena.lugar,
      escena.proposito,
      escena.condicionSalida,
      escena.minutoInicio,
      escena.minutoFin,
      escena.estado,
    ],
  );
}

export async function cerrarEscena(
  db: Db,
  escenaId: string,
  minutoFin: number,
): Promise<void> {
  await db.query(`UPDATE escena SET estado = 'cerrada', minuto_fin = $2 WHERE id = $1`, [
    escenaId,
    minutoFin,
  ]);
}

export async function escenaAbierta(db: Db, historiaId: string): Promise<Escena | null> {
  const { rows } = await db.query<FilaEscena>(
    `SELECT * FROM escena
      WHERE historia_id = $1 AND estado = 'abierta'
      ORDER BY indice DESC LIMIT 1`,
    [historiaId],
  );
  return rows[0] ? aEscena(rows[0]) : null;
}

export async function obtenerEscena(db: Db, id: string): Promise<Escena | null> {
  const { rows } = await db.query<FilaEscena>(`SELECT * FROM escena WHERE id = $1`, [id]);
  return rows[0] ? aEscena(rows[0]) : null;
}

export async function escenasDe(db: Db, historiaId: string): Promise<Escena[]> {
  const { rows } = await db.query<FilaEscena>(
    `SELECT * FROM escena WHERE historia_id = $1 ORDER BY indice`,
    [historiaId],
  );
  return rows.map(aEscena);
}

/** Cuántos turnos cuelgan de una escena. Es la presión que ve el Director. */
export async function turnosEnEscena(db: Db, escenaId: string): Promise<number> {
  const { rows } = await db.query<{ n: string }>(
    `SELECT count(*) AS n FROM turno WHERE escena_id = $1`,
    [escenaId],
  );
  return Number(rows[0]?.n ?? 0);
}

/** El siguiente número de escena de una historia. La primera es la 1. */
export async function siguienteIndiceDeEscena(db: Db, historiaId: string): Promise<number> {
  const { rows } = await db.query<{ maximo: number | null }>(
    `SELECT max(indice) AS maximo FROM escena WHERE historia_id = $1`,
    [historiaId],
  );
  return (rows[0]?.maximo ?? 0) + 1;
}
