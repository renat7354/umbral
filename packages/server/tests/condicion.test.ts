/** La tabla condicion: activa al leer, por rama y rebobinable. */

import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '../src/db/client.js';
import { HISTORIA_ID, TURNO_RAIZ, sembrar } from './ayuda.js';
import { abrirCondicion, condicionesActivas, restaEn } from '../src/db/repos/condicion.js';
import type { Condicion } from '../src/db/repos/condicion.js';
import { deshacerEfectos, rehacerEfectos, sellarEfectos } from '../src/db/repos/efecto.js';
import { guardarTurno } from '../src/db/repos/turno.js';
import { TABLAS_ESPERADAS } from '../src/db/migrate.js';

let db: Db;

async function turno(id: string, padreId: string, indice: number) {
  await guardarTurno(db, {
    id, historiaId: HISTORIA_ID, padreId, indice, entradaJugador: 'x', prosa: 'y',
    decisionDirector: null, notaDelJugador: null, coste: null, escenaId: null,
    sugerencias: [], memoria: 'ok', lugarFinal: null, creadoEn: new Date().toISOString(),
  });
}

const base = {
  historiaId: HISTORIA_ID, entidad: '__jugador__', tipo: 'herido', indiceInicio: 5,
  duracion: 3 as number | null, cita: null, causa: null, claves: ['fuerza'], resta: 2,
};

describe('condicion', () => {
  beforeEach(async () => {
    ({ db } = await sembrar());
    await turno('t5', TURNO_RAIZ, 5);
  });
  afterEach(async () => {
    await db.cerrar();
  });

  it('una condición de 3 turnos abierta en 5 está activa en 5, 6 y 7 y no en 8', async () => {
    await abrirCondicion(db, 't5', base);
    const en = async (i: number) =>
      (await condicionesActivas(db, HISTORIA_ID, '__jugador__', i, ['t5'])).length;
    expect([await en(5), await en(6), await en(7), await en(8)]).toEqual([1, 1, 1, 0]);
  });

  it('sin duración sigue activa; con indice_fin deja de estarlo', async () => {
    const c = await abrirCondicion(db, 't5', { ...base, duracion: null });
    expect(await condicionesActivas(db, HISTORIA_ID, '__jugador__', 500, ['t5'])).toHaveLength(1);
    await db.query(`UPDATE condicion SET indice_fin = 9 WHERE id = $1`, [c.id]);
    expect(await condicionesActivas(db, HISTORIA_ID, '__jugador__', 10, ['t5'])).toEqual([]);
  });

  it('rebobinar el turno que la abrió la borra', async () => {
    await abrirCondicion(db, 't5', base);
    await sellarEfectos(db, 't5');
    await deshacerEfectos(db, 't5');
    const { rows } = await db.query(`SELECT id FROM condicion`);
    expect(rows).toEqual([]);
  });

  it('volver a la rama la rehace igual que estaba', async () => {
    const c = await abrirCondicion(db, 't5', base);
    await sellarEfectos(db, 't5');
    await deshacerEfectos(db, 't5');
    await rehacerEfectos(db, 't5');
    const activas = await condicionesActivas(db, HISTORIA_ID, '__jugador__', 5, ['t5']);
    expect(activas).toHaveLength(1);
    expect(activas[0]).toMatchObject({ id: c.id, tipo: 'herido', claves: ['fuerza'], resta: 2, duracion: 3 });
  });

  it('una condición abierta en otra rama no cuenta', async () => {
    await turno('b5', TURNO_RAIZ, 5);
    await abrirCondicion(db, 'b5', base);
    expect(await condicionesActivas(db, HISTORIA_ID, '__jugador__', 5, ['t5'])).toEqual([]);
    expect(await condicionesActivas(db, HISTORIA_ID, '__jugador__', 5, [])).toEqual([]);
  });

  it('restaEn suma solo las que incluyen la clave', () => {
    const c = (claves: string[], resta: number) =>
      ({ ...base, id: 'x', turnoId: 't', indiceFin: null, claves, resta }) as Condicion;
    expect(restaEn([c(['fuerza'], 2), c(['fuerza', 'astucia'], 1), c(['astucia'], 4)], 'fuerza')).toBe(3);
    expect(restaEn([], 'fuerza')).toBe(0);
  });

  it('condicion está en las tablas esperadas', () => {
    expect(TABLAS_ESPERADAS).toContain('condicion');
  });
});
