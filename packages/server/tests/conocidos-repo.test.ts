/** Presentaciones en la base: rebobinar las deshace y el relleno es idempotente (F7). */

import { describe, expect, it } from 'vitest';
import { HISTORIA_ID, TURNO_RAIZ, sembrar } from './ayuda.js';
import { conocidosDe, nombrablesDe, presentadosDe, presentar, rellenarPresentaciones } from '../src/db/repos/conocidos.js';
import { guardarTurno } from '../src/db/repos/turno.js';
import { rebobinar } from '../src/engine/rebobinado.js';
import type { Db } from '../src/db/client.js';
import { decisionDeEmergencia, type DecisionTurno } from '@umbral/shared';

async function turnoHijo(
  db: Db,
  id: string,
  padreId: string,
  indice: number,
  prosa: string,
  decisionDirector: DecisionTurno | null = null,
) {
  await guardarTurno(db, {
    id,
    historiaId: HISTORIA_ID,
    padreId,
    indice,
    entradaJugador: 'Sigues.',
    prosa,
    decisionDirector,
    notaDelJugador: null,
    coste: null,
    escenaId: null,
    sugerencias: [],
    memoria: 'ok',
    lugarFinal: null,
    creadoEn: new Date().toISOString(),
  });
  await db.query(`UPDATE historia SET turno_actual_id = $1 WHERE id = $2`, [id, HISTORIA_ID]);
}

describe('presentaciones', () => {
  it('presentar escribe con registrarCambio y rebobinar el turno la deshace', async () => {
    const { db, historiaId } = await sembrar();
    await turnoHijo(db, 'hijo-1', TURNO_RAIZ, 1, 'Pasa el tiempo.');
    await presentar(db, 'hijo-1', historiaId, 'orso');
    expect((await presentadosDe(db, historiaId)).has('orso')).toBe(true);

    await rebobinar(db, historiaId, 'hijo-1');
    expect((await presentadosDe(db, historiaId)).has('orso')).toBe(false);
    await db.cerrar();
  });

  it('presentar sobre una fila existente de personaje_estado también se deshace al rebobinar', async () => {
    const { db, historiaId } = await sembrar();
    await db.query(
      `INSERT INTO personaje_estado (personaje_id, historia_id) VALUES ('kaede', $1)
       ON CONFLICT (personaje_id, historia_id) DO NOTHING`,
      [historiaId],
    );
    await turnoHijo(db, 'hijo-1', TURNO_RAIZ, 1, 'Pasa el tiempo.');
    await presentar(db, 'hijo-1', historiaId, 'kaede');
    expect((await presentadosDe(db, historiaId)).has('kaede')).toBe(true);

    await rebobinar(db, historiaId, 'hijo-1');
    expect((await presentadosDe(db, historiaId)).has('kaede')).toBe(false);
    await db.cerrar();
  });

  it('conocidosDe une presentados y conocidos desde el inicio', async () => {
    const { db, historiaId, turnoRaizId } = await sembrar();
    await turnoHijo(db, 'hijo-1', turnoRaizId, 1, 'Pasa el tiempo.');
    await presentar(db, 'hijo-1', historiaId, 'orso');
    const nombrables = (await nombrablesDe(db, 'mundo-prueba', null)).map((p) =>
      p.id === 'kaede' ? { ...p, conocidoDesdeElInicio: true } : p,
    );
    const conocidos = await conocidosDe(db, historiaId, nombrables);
    expect([...conocidos].sort()).toEqual(['kaede', 'orso']);
    await db.cerrar();
  });

  it('rellenarPresentaciones marca a quien se nombró dentro de una réplica, y es idempotente', async () => {
    const { db, historiaId, turnoRaizId } = await sembrar();
    await turnoHijo(db, 'hijo-1', turnoRaizId, 1, '—Hola, Orso —dice alguien.');
    await turnoHijo(db, 'hijo-2', 'hijo-1', 2, 'Kaede te mira.');

    expect(await rellenarPresentaciones(db)).toBe(1);
    expect([...(await presentadosDe(db, historiaId))]).toEqual(['orso']);
    expect(await rellenarPresentaciones(db)).toBe(0);
    await db.cerrar();
  });

  it('rellenarPresentaciones no mira los turnos de F7 (su decisión trae `presenta`)', async () => {
    const { db, historiaId, turnoRaizId } = await sembrar();
    // Anterior a F7: decisión guardada sin la clave `presenta`.
    const { presenta: _, ...vieja } = decisionDeEmergencia(['kaede']);
    await turnoHijo(db, 'hijo-1', turnoRaizId, 1, '—Hola, Kaede —dice alguien.', vieja as unknown as DecisionTurno);
    // Con F7: el Director no lo presentó; que la prosa lo nombre no lo presenta, ni ahora ni al arrancar.
    await turnoHijo(db, 'hijo-2', 'hijo-1', 2, '—Hola, Orso —dice alguien.', { ...decisionDeEmergencia(['orso']), ofertaDeSalto: null, tirada: null, llegada: null, senales: null });

    expect(await rellenarPresentaciones(db)).toBe(1);
    expect([...(await presentadosDe(db, historiaId))]).toEqual(['kaede']);
    await db.cerrar();
  });
});
