/**
 * Lo que cuesta cada llamada al modelo. Una fila por intento, con éxito o sin él.
 * No es un efecto del turno: rebobinar no la toca, porque el gasto ya está hecho.
 */

import type { Db } from '../client.js';
import type { PasoLlamada } from '../../llm/provider.js';
import { nuevoId } from '../../util/id.js';

export interface LlamadaModelo {
  id: string;
  historiaId: string | null;
  turnoId: string | null;
  paso: PasoLlamada;
  modelo: string;
  intento: number;
  repeticion: boolean;
  ok: boolean;
  motivoError: string | null;
  entrada: number;
  salida: number;
  cacheLectura: number;
  cacheEscritura: number;
  ms: number;
  creadoEn: string;
}

interface FilaLlamada {
  id: string;
  historia_id: string | null;
  turno_id: string | null;
  paso: PasoLlamada;
  modelo: string;
  intento: number;
  repeticion: boolean;
  ok: boolean;
  motivo_error: string | null;
  entrada: number;
  salida: number;
  cache_lectura: number;
  cache_escritura: number;
  ms: number;
  creado_en: Date | string;
}

export function aLlamada(f: FilaLlamada): LlamadaModelo {
  return {
    id: f.id,
    historiaId: f.historia_id,
    turnoId: f.turno_id,
    paso: f.paso,
    modelo: f.modelo,
    intento: f.intento,
    repeticion: f.repeticion,
    ok: f.ok,
    motivoError: f.motivo_error,
    entrada: f.entrada,
    salida: f.salida,
    cacheLectura: f.cache_lectura,
    cacheEscritura: f.cache_escritura,
    ms: f.ms,
    creadoEn: new Date(f.creado_en).toISOString(),
  };
}

export async function registrarLlamada(
  db: Db,
  fila: Omit<LlamadaModelo, 'id' | 'creadoEn'>,
): Promise<void> {
  await db.query(
    `INSERT INTO llamada_modelo (id, historia_id, turno_id, paso, modelo, intento, repeticion, ok,
                                 motivo_error, entrada, salida, cache_lectura, cache_escritura, ms)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)`,
    [
      nuevoId('llam'), fila.historiaId, fila.turnoId, fila.paso, fila.modelo, fila.intento,
      fila.repeticion, fila.ok, fila.motivoError, fila.entrada, fila.salida, fila.cacheLectura,
      fila.cacheEscritura, Math.round(fila.ms),
    ],
  );
}

/** Todas, en orden de creación. */
export async function listarLlamadas(db: Db): Promise<LlamadaModelo[]> {
  const { rows } = await db.query<FilaLlamada>(
    `SELECT * FROM llamada_modelo ORDER BY serie`,
  );
  return rows.map(aLlamada);
}
