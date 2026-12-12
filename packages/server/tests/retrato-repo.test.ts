/** La tabla retrato_estado: la emoción vigente por personaje, por rama y rebobinable. */

import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '../src/db/client.js';
import { HISTORIA_ID, TURNO_RAIZ, sembrar } from './ayuda.js';
import { deshacerEfectos, sellarEfectos } from '../src/db/repos/efecto.js';
import { guardarTurno } from '../src/db/repos/turno.js';
import { guardarRetratos, haEstadoEnEscena, retratosVigentes } from '../src/db/repos/retrato.js';

let db: Db;

async function turno(id: string, padreId: string, indice: number) {
  await guardarTurno(db, {
    id, historiaId: HISTORIA_ID, padreId, indice, entradaJugador: 'x', prosa: 'y',
    decisionDirector: null, notaDelJugador: null, coste: null, escenaId: null,
    sugerencias: [], memoria: 'ok', lugarFinal: null, creadoEn: new Date().toISOString(),
  });
}

describe('retrato_estado', () => {
  beforeEach(async () => {
    ({ db } = await sembrar());
    await turno('t1', TURNO_RAIZ, 1);
    await turno('t2', 't1', 2);
  });
  afterEach(async () => {
    await db.cerrar();
  });

  it('rebobinar el turno borra la fila y el personaje deja de haber estado en escena', async () => {
    await guardarRetratos(db, HISTORIA_ID, 't1', [{ personajeId: 'kaede', variante: 'neutral' }]);
    expect(await haEstadoEnEscena(db, ['t1'], 'kaede')).toBe(true);
    await sellarEfectos(db, 't1');
    await deshacerEfectos(db, 't1');
    expect(await haEstadoEnEscena(db, ['t1'], 'kaede')).toBe(false);
    expect((await db.query(`SELECT 1 FROM retrato_estado`)).rows).toEqual([]);
  });

  it('con dos turnos en la rama, la vigente es la del segundo', async () => {
    await guardarRetratos(db, HISTORIA_ID, 't1', [
      { personajeId: 'kaede', variante: 'neutral' },
      { personajeId: 'otra', variante: 'alegre' },
    ]);
    await guardarRetratos(db, HISTORIA_ID, 't2', [{ personajeId: 'kaede', variante: 'enfadada' }]);
    const v = await retratosVigentes(db, ['t1', 't2']);
    expect(v.get('kaede')).toBe('enfadada');
    expect(v.get('otra')).toBe('alegre');
  });

  it('una rama hermana no ve las filas de la otra', async () => {
    await turno('b2', 't1', 2);
    await guardarRetratos(db, HISTORIA_ID, 'b2', [{ personajeId: 'kaede', variante: 'triste' }]);
    expect((await retratosVigentes(db, ['t1', 't2'])).size).toBe(0);
    expect(await haEstadoEnEscena(db, ['t1', 't2'], 'kaede')).toBe(false);
  });
});
