import { describe, expect, it } from 'vitest';
import { HISTORIA_ID, sembrar } from './ayuda.js';
import {
  abrirEscena,
  cerrarEscena,
  escenaAbierta,
  escenasDe,
  obtenerEscena,
  siguienteIndiceDeEscena,
  turnosEnEscena,
} from '../src/db/repos/escena.js';
import { fijarReloj, obtenerHistoria } from '../src/db/repos/historia.js';

function escenaDePrueba(id: string, indice: number) {
  return {
    id,
    historiaId: HISTORIA_ID,
    indice,
    titulo: 'El asiento vacío',
    lugar: 'Aula 1-A',
    proposito: 'Que descubras que Kaede miente',
    condicionSalida: 'Cuando suene el timbre',
    minutoInicio: indice * 100,
    minutoFin: null,
    estado: 'abierta' as const,
  };
}

describe('el repositorio de escenas', () => {
  it('abre una escena y la encuentra como la abierta de la historia', async () => {
    const { db } = await sembrar();
    await abrirEscena(db, escenaDePrueba('esc-1', 1));

    const abierta = await escenaAbierta(db, HISTORIA_ID);
    expect(abierta?.id).toBe('esc-1');
    expect(abierta?.proposito).toBe('Que descubras que Kaede miente');
  });

  it('cerrar una escena le pone fin y deja de ser la abierta', async () => {
    const { db } = await sembrar();
    await abrirEscena(db, escenaDePrueba('esc-1', 1));
    await cerrarEscena(db, 'esc-1', 240);

    expect(await escenaAbierta(db, HISTORIA_ID)).toBeNull();
    const cerrada = await obtenerEscena(db, 'esc-1');
    expect(cerrada?.estado).toBe('cerrada');
    expect(cerrada?.minutoFin).toBe(240);
  });

  it('solo hay una escena abierta a la vez', async () => {
    const { db } = await sembrar();
    await abrirEscena(db, escenaDePrueba('esc-1', 1));
    await cerrarEscena(db, 'esc-1', 100);
    await abrirEscena(db, escenaDePrueba('esc-2', 2));

    expect((await escenaAbierta(db, HISTORIA_ID))?.id).toBe('esc-2');
    expect(await escenasDe(db, HISTORIA_ID)).toHaveLength(2);
  });

  it('cuenta los turnos que cuelgan de una escena', async () => {
    const { db, turnoRaizId } = await sembrar();
    await abrirEscena(db, escenaDePrueba('esc-1', 1));
    await db.query(`UPDATE turno SET escena_id = $1 WHERE id = $2`, ['esc-1', turnoRaizId]);

    expect(await turnosEnEscena(db, 'esc-1')).toBe(1);
  });

  it('el siguiente índice empieza en 1 y va subiendo', async () => {
    const { db } = await sembrar();
    expect(await siguienteIndiceDeEscena(db, HISTORIA_ID)).toBe(1);

    await abrirEscena(db, escenaDePrueba('esc-1', 1));
    expect(await siguienteIndiceDeEscena(db, HISTORIA_ID)).toBe(2);
  });
});

describe('el reloj de la historia', () => {
  it('empieza en cero y sin clima', async () => {
    const { db } = await sembrar();
    const historia = await obtenerHistoria(db, HISTORIA_ID);
    expect(historia?.relojMinuto).toBe(0);
    expect(historia?.clima).toBe('');
  });

  it('se fija y se vuelve a leer', async () => {
    const { db } = await sembrar();
    await fijarReloj(db, HISTORIA_ID, 1340, 'despejado');

    const historia = await obtenerHistoria(db, HISTORIA_ID);
    expect(historia?.relojMinuto).toBe(1340);
    expect(historia?.clima).toBe('despejado');
  });
});
