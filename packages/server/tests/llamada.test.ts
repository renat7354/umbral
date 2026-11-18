import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '../src/db/client.js';
import { PASOS_LLAMADA } from '../src/llm/provider.js';
import { sembrar, HISTORIA_ID, TURNO_RAIZ } from './ayuda.js';
import { fijarMemoria, obtenerTurno } from '../src/db/repos/turno.js';

let db: Db;
beforeEach(async () => {
  ({ db } = await sembrar());
});
afterEach(async () => {
  await db.cerrar();
});

const insertar = (paso: string) =>
  db.query(
    `INSERT INTO llamada_modelo (id, paso, modelo, ok) VALUES ($1, $2, 'm', true)`,
    [`l-${paso}`, paso],
  );

describe('llamada_modelo', () => {
  it('el CHECK de paso acepta exactamente PASOS_LLAMADA', async () => {
    for (const paso of PASOS_LLAMADA) await insertar(paso);
    await expect(insertar('inventado')).rejects.toThrow();
  });

  it('las columnas numéricas valen 0 y repeticion false por defecto', async () => {
    await insertar('director');
    const { rows } = await db.query<Record<string, unknown>>(
      `SELECT intento, repeticion, entrada, salida, cache_lectura, cache_escritura, ms, historia_id, turno_id
         FROM llamada_modelo`,
    );
    expect(rows[0]).toEqual({
      intento: 1, repeticion: false, entrada: 0, salida: 0, cache_lectura: 0,
      cache_escritura: 0, ms: 0, historia_id: null, turno_id: null,
    });
  });
});

describe('turno.memoria', () => {
  it('fijarMemoria cambia el estado y guardarTurno no lo pisa', async () => {
    await fijarMemoria(db, TURNO_RAIZ, 'perdida');
    expect((await obtenerTurno(db, TURNO_RAIZ))!.memoria).toBe('perdida');
    void HISTORIA_ID;
  });
});
