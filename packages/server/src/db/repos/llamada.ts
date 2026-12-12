/**
 * Lo que cuesta cada llamada al modelo. Una fila por intento, con éxito o sin él.
 * No es un efecto del turno: rebobinar no la toca, porque el gasto ya está hecho.
 */

import type { ResumenCoste, ResumenCostePaso } from '@umbral/shared';
import type { Db } from '../client.js';
import type { PasoLlamada } from '../../llm/provider.js';
import { costeUsd } from '../../llm/precios.js';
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
  /** La salida es una estimación (stream cortado o sin uso final). */
  estimado: boolean;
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
  estimado: boolean;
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
    estimado: f.estimado ?? false,
    creadoEn: new Date(f.creado_en).toISOString(),
  };
}

export async function registrarLlamada(
  db: Db,
  fila: Omit<LlamadaModelo, 'id' | 'creadoEn' | 'estimado'> & { estimado?: boolean },
): Promise<void> {
  await db.query(
    `INSERT INTO llamada_modelo (id, historia_id, turno_id, paso, modelo, intento, repeticion, ok,
                                 motivo_error, entrada, salida, cache_lectura, cache_escritura, ms, estimado)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)`,
    [
      nuevoId('llam'), fila.historiaId, fila.turnoId, fila.paso, fila.modelo, fila.intento,
      fila.repeticion, fila.ok, fila.motivoError, fila.entrada, fila.salida, fila.cacheLectura,
      fila.cacheEscritura, Math.round(fila.ms), fila.estimado ?? false,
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

function usdDe(f: LlamadaModelo): number | null {
  return costeUsd(f.modelo, {
    entrada: f.entrada, salida: f.salida, cacheados: f.cacheLectura, escrituraCache: f.cacheEscritura,
  });
}

async function filasEntre(db: Db, desde: string, hasta: string): Promise<LlamadaModelo[]> {
  const { rows } = await db.query<FilaLlamada>(
    `SELECT * FROM llamada_modelo WHERE creado_en >= $1 AND creado_en <= $2 ORDER BY serie`,
    [desde, hasta],
  );
  return rows.map(aLlamada);
}

export async function gastoEntre(
  db: Db,
  desde: string,
  hasta: string,
): Promise<{ usd: number; llamadas: number }> {
  const filas = await filasEntre(db, desde, hasta);
  return { usd: filas.reduce((s, f) => s + (usdDe(f) ?? 0), 0), llamadas: filas.length };
}

/** Lo gastado en un paso desde `desde` (ISO), como `gastoEntre` pero sin tope superior. */
export async function gastoDePasoDesde(db: Db, paso: PasoLlamada, desde: string): Promise<number> {
  const { rows } = await db.query<FilaLlamada>(
    `SELECT * FROM llamada_modelo WHERE paso = $1 AND creado_en >= $2`,
    [paso, desde],
  );
  return rows.map(aLlamada).reduce((s, f) => s + (usdDe(f) ?? 0), 0);
}

export async function resumenPorPaso(
  db: Db,
  o: { historiaId?: string; ultimosTurnos?: number; desde?: string; hasta?: string },
): Promise<ResumenCoste> {
  // 1. Turnos del alcance.
  const { rows: turnos } = await db.query<{ id: string; memoria: string | null }>(
    `SELECT t.id, t.memoria FROM turno t
      WHERE t.indice > 0
        AND ($1::text IS NULL OR t.historia_id = $1)
        AND EXISTS (SELECT 1 FROM llamada_modelo l WHERE l.turno_id = t.id)
      ORDER BY t.creado_en DESC
      ${o.ultimosTurnos ? 'LIMIT $2' : ''}`,
    o.ultimosTurnos ? [o.historiaId ?? null, o.ultimosTurnos] : [o.historiaId ?? null],
  );
  const ids = turnos.map((t) => t.id);

  // 2. Filas de esos turnos y filas sin turno dentro de su intervalo.
  const { rows: conTurno } = ids.length
    ? await db.query<FilaLlamada>(`SELECT * FROM llamada_modelo WHERE turno_id = ANY($1) ORDER BY serie`, [ids])
    : { rows: [] as FilaLlamada[] };
  const filasTurno = conTurno.map(aLlamada);
  let sinTurno: LlamadaModelo[] = [];
  if (filasTurno.length) {
    const fechas = filasTurno.map((f) => f.creadoEn).sort();
    const { rows } = await db.query<FilaLlamada>(
      `SELECT * FROM llamada_modelo WHERE turno_id IS NULL AND creado_en >= $1 AND creado_en <= $2
          AND ($3::text IS NULL OR historia_id = $3)`,
      [fechas[0], fechas.at(-1), o.historiaId ?? null],
    );
    sinTurno = rows.map(aLlamada);
  }
  const todas = [...filasTurno, ...sinTurno];

  // 3. Por paso.
  const porPaso = new Map<string, ResumenCostePaso>();
  const sinPrecio = new Set<string>();
  for (const f of todas) {
    const p = porPaso.get(f.paso) ?? {
      paso: f.paso, llamadas: 0, reintentos: 0, repeticiones: 0, entrada: 0, salida: 0,
      cacheLectura: 0, cacheEscritura: 0, usd: 0, usdReintentos: 0, usdRepeticiones: 0,
    };
    const usd = usdDe(f);
    if (usd === null) sinPrecio.add(f.modelo);
    p.llamadas++;
    if (f.intento > 1) {
      p.reintentos++;
      p.usdReintentos += usd ?? 0;
    }
    if (f.repeticion) {
      p.repeticiones++;
      p.usdRepeticiones += usd ?? 0;
    }
    p.entrada += f.entrada;
    p.salida += f.salida;
    p.cacheLectura += f.cacheLectura;
    p.cacheEscritura += f.cacheEscritura;
    p.usd = (p.usd ?? 0) + (usd ?? 0);
    porPaso.set(f.paso, p);
  }

  const usdTurno = filasTurno.reduce((s, f) => s + (usdDe(f) ?? 0), 0);
  const totalUsd = todas.reduce((s, f) => s + (usdDe(f) ?? 0), 0);
  const media = ids.length ? usdTurno / ids.length : null;
  const pct = (n: number) => (ids.length ? Math.round((100 * n) / ids.length) : 0);
  const perdidas = turnos.filter((t) => t.memoria === 'perdida').length;
  const nulas = turnos.filter((t) => t.memoria === null).length;

  const ahora = new Date();
  const inicioDia = new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate()).toISOString();
  const inicioMes = new Date(ahora.getFullYear(), ahora.getMonth(), 1).toISOString();
  const fin = new Date(ahora.getTime() + 60_000).toISOString();

  return {
    alcance: { historiaId: o.historiaId ?? null, ultimosTurnos: o.ultimosTurnos ?? null },
    turnos: ids.length,
    porPaso: [...porPaso.values()],
    totalUsd,
    mediaPorTurnoUsd: media,
    ventana:
      o.desde && o.hasta ? { desde: o.desde, hasta: o.hasta, ...(await gastoEntre(db, o.desde, o.hasta)) } : null,
    hoyUsd: (await gastoEntre(db, inicioDia, fin)).usd,
    mesUsd: (await gastoEntre(db, inicioMes, fin)).usd,
    turnosDiariosCon50: media ? Math.floor(50 / 30 / media) : null,
    memoriaPerdida: { n: perdidas, pct: pct(perdidas) },
    sinTerminar: { n: nulas, pct: pct(nulas) },
    modelosSinPrecio: [...sinPrecio].sort(),
  };
}
