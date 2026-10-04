/**
 * Dos partidas en el mismo mundo evolucionan a sus personajes por separado.
 *
 * Antes los rasgos vivían en `personaje`, que es del mundo: el Bakugo de una
 * partida arrastraba las grietas de la otra. Y peor: el cargador de mundos
 * los reescribía con los del disco en cada arranque, así que el arco de un
 * personaje se borraba al reiniciar el servidor.
 */

import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { decisionDeEmergencia, type DecisionDirector } from '@umbral/shared';
import type { Db } from '../src/db/client.js';
import { HISTORIA_ID, historiaDePrueba, sembrar } from './ayuda.js';
import { crearHistoria } from '../src/db/repos/historia.js';
import { abrirHistoria, jugarTurnoCompleto } from '../src/engine/turno.js';
import { ProveedorSimulado } from '../src/llm/simulado.js';
import { obtenerPersonaje, rasgosEnPartida } from '../src/db/repos/personaje.js';
import { rebobinar } from '../src/engine/rebobinado.js';

let db: Db;
let proveedor: ProveedorSimulado;
const OTRA = 'historia-otra';

beforeEach(async () => {
  ({ db } = await sembrar());
  proveedor = new ProveedorSimulado();
  await abrirHistoria(db, HISTORIA_ID, 'Despiertas.');
  await crearHistoria(db, { ...historiaDePrueba(), id: OTRA, turnoActualId: null });
  await abrirHistoria(db, OTRA, 'Despiertas en otra partida.');
});

afterEach(async () => {
  await db.cerrar();
});

function marcaAKaede(): DecisionDirector {
  return {
    ...decisionDeEmergencia(['kaede']),
    formativo: [
      { personajeId: 'kaede', suceso: 'La dejaste en ridículo', rasgo: 'arrogancia', direccion: 'baja' },
    ],
  };
}

async function turnoQueMarca(historiaId: string) {
  proveedor.encolarJson(marcaAKaede());
  proveedor.encolarTexto('Kaede aparta la vista.');
  proveedor.encolarJson({ hechos: [], estados: [], siguientePasoDelHilo: null });
  return jugarTurnoCompleto({ db, proveedor, historiaId, entradaJugador: 'Me río de ella' });
}

describe('los rasgos son de la partida', () => {
  it('lo que le pasa a Kaede en una partida no le pasa en la otra', async () => {
    await turnoQueMarca(HISTORIA_ID);

    const aqui = await rasgosEnPartida(db, HISTORIA_ID, 'kaede');
    const alli = await rasgosEnPartida(db, OTRA, 'kaede');
    expect(aqui.find((r) => r.nombre === 'arrogancia')?.estado).toBe('grieta');
    expect(alli.find((r) => r.nombre === 'arrogancia')?.estado).toBe('estable');
  });

  it('el personaje del mundo no se toca', async () => {
    await turnoQueMarca(HISTORIA_ID);
    const delMundo = await obtenerPersonaje(db, 'kaede');
    expect(delMundo?.rasgos.find((r) => r.nombre === 'arrogancia')?.actual).toBe(7);
  });

  it('rebobinar devuelve los rasgos de la partida', async () => {
    const t = await turnoQueMarca(HISTORIA_ID);
    await rebobinar(db, HISTORIA_ID, t.id);
    const r = await rasgosEnPartida(db, HISTORIA_ID, 'kaede');
    expect(r.find((x) => x.nombre === 'arrogancia')).toMatchObject({ actual: 7, estado: 'estable' });
  });
});
