/** La cita del hecho: se guarda, se lee, y sin cita queda en null («sin verificar»). */

import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Hecho } from '@umbral/shared';
import type { Db } from '../src/db/client.js';
import { HISTORIA_ID, sembrar } from './ayuda.js';
import { guardarHecho, obtenerHecho } from '../src/db/repos/memoria.js';

let db: Db;
beforeEach(async () => {
  ({ db } = await sembrar());
});
afterEach(async () => {
  await db.cerrar();
});

const base: Omit<Hecho, 'id' | 'texto' | 'cita'> = {
  historiaId: HISTORIA_ID,
  turnoOrigenId: null,
  importancia: 3,
  anclado: false,
  superadoPor: null,
  entidades: ['kaede'],
  testigos: [],
  alcance: null,
  ecosRevisado: false,
  creadoEn: new Date().toISOString(),
};

describe('hecho.cita', () => {
  it('guarda y lee la cita', async () => {
    await guardarHecho(db, { ...base, id: 'h-cita', texto: 'Kaede guarda la carta', cita: 'Kaede guarda la carta en el abrigo' });
    expect((await obtenerHecho(db, 'h-cita'))!.cita).toBe('Kaede guarda la carta en el abrigo');
  });

  it('sin cita queda en null', async () => {
    await guardarHecho(db, { ...base, id: 'h-sin', texto: 'Kaede tiene la llave', cita: null });
    expect((await obtenerHecho(db, 'h-sin'))!.cita).toBeNull();
  });

  it('reescribir un hecho actualiza la cita', async () => {
    await guardarHecho(db, { ...base, id: 'h-re', texto: 'Kaede ríe', cita: null });
    await guardarHecho(db, { ...base, id: 'h-re', texto: 'Kaede ríe', cita: 'Kaede ríe por lo bajo' });
    expect((await obtenerHecho(db, 'h-re'))!.cita).toBe('Kaede ríe por lo bajo');
  });
});
