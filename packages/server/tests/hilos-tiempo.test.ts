/**
 * El mundo se mueve mientras el jugador no mira.
 *
 * Antes la urgencia de un hilo subía por número de turnos, así que tres
 * minutos y tres días pesaban exactamente lo mismo. Atarla al tiempo
 * transcurrido es lo que hace que un salto nocturno se note al volver.
 */

import { describe, expect, it } from 'vitest';
import type { Db } from '../src/db/client.js';
import { HISTORIA_ID, sembrar } from './ayuda.js';
import { guardarHilo, listarHilos, subirUrgenciaPorTiempo } from '../src/db/repos/hilo.js';

async function conHilo(urgencia: number): Promise<Db> {
  const { db } = await sembrar();
  await guardarHilo(db, {
    id: 'hilo-1',
    historiaId: HISTORIA_ID,
    titulo: 'Alguien vigila el vagón 7',
    descripcion: 'Hay una puerta que nadie abre.',
    participantes: [],
    estado: 'abierto',
    siguientePaso: 'La puerta aparece entornada.',
    urgencia,
    ultimoAvance: 0,
    cerradoPor: null,
  });
  return db;
}

const urgenciaDe = async (db: Db) => (await listarHilos(db, HISTORIA_ID))[0]!.urgencia;

describe('la urgencia sube con el tiempo transcurrido', () => {
  it('un turno normal no la mueve', async () => {
    const db = await conHilo(3);
    await subirUrgenciaPorTiempo(db, HISTORIA_ID, 20);
    expect(await urgenciaDe(db)).toBe(3);
  });

  it('cuatro horas suben uno', async () => {
    const db = await conHilo(3);
    await subirUrgenciaPorTiempo(db, HISTORIA_ID, 240);
    expect(await urgenciaDe(db)).toBe(4);
  });

  it('doce horas suben tres', async () => {
    const db = await conHilo(3);
    await subirUrgenciaPorTiempo(db, HISTORIA_ID, 12 * 60);
    expect(await urgenciaDe(db)).toBe(6);
  });

  it('ni el salto más largo dispara todos los hilos a la vez', async () => {
    const db = await conHilo(3);
    await subirUrgenciaPorTiempo(db, HISTORIA_ID, 7 * 24 * 60);
    expect(await urgenciaDe(db)).toBe(6);
  });

  it('el tope sigue siendo diez', async () => {
    const db = await conHilo(9);
    await subirUrgenciaPorTiempo(db, HISTORIA_ID, 12 * 60);
    expect(await urgenciaDe(db)).toBe(10);
  });

  it('un hilo cerrado no se mueve', async () => {
    const { db } = await sembrar();
    await guardarHilo(db, {
      id: 'hilo-cerrado',
      historiaId: HISTORIA_ID,
      titulo: 'Resuelto',
      descripcion: 'Ya está.',
      participantes: [],
      estado: 'cerrado',
      siguientePaso: '',
      urgencia: 3,
      ultimoAvance: 0,
      cerradoPor: null,
    });

    await subirUrgenciaPorTiempo(db, HISTORIA_ID, 12 * 60);
    expect(await urgenciaDe(db)).toBe(3);
  });

  it('un salto de doce horas mueve más que uno de diez minutos', async () => {
    const corto = await conHilo(3);
    await subirUrgenciaPorTiempo(corto, HISTORIA_ID, 10);

    const largo = await conHilo(3);
    await subirUrgenciaPorTiempo(largo, HISTORIA_ID, 12 * 60);

    expect(await urgenciaDe(largo)).toBeGreaterThan(await urgenciaDe(corto));
  });
});
