import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { JUGADOR } from '@umbral/shared';
import type { Db } from '../src/db/client.js';
import { HISTORIA_ID, sembrar } from './ayuda.js';
import {
  crearCabeceraSiFalta,
  guardarAtributo,
  guardarHabilidad,
  guardarObjeto,
  guardarTalento,
  listarAtributos,
  obtenerFicha,
} from '../src/db/repos/registro.js';
import { guardarRelacion, obtenerRelacion } from '../src/db/repos/hilo.js';

let db: Db;
beforeEach(async () => {
  ({ db } = await sembrar());
});
afterEach(async () => {
  await db.cerrar();
});

const cabecera = {
  historiaId: HISTORIA_ID,
  personajeId: JUGADOR,
  titulo: 'Alumna de traslado',
  afiliacion: 'Clase 1-A',
  estado: 'entera',
  dinero: 340,
  conocimiento: 100,
  estadoVerificado: true,
};

describe('la ficha de una partida', () => {
  it('se crea una vez: la segunda no pisa la primera', async () => {
    expect(await crearCabeceraSiFalta(db, cabecera)).toBe(true);
    expect(await crearCabeceraSiFalta(db, { ...cabecera, dinero: 0 })).toBe(false);
    expect((await obtenerFicha(db, HISTORIA_ID, JUGADOR))?.cabecera.dinero).toBe(340);
  });

  it('reúne atributos, talentos, habilidades y solo los objetos que se tienen', async () => {
    await crearCabeceraSiFalta(db, cabecera);
    await guardarTalento(db, { historiaId: HISTORIA_ID, personajeId: JUGADOR, clave: 'control', valor: 7 });
    await guardarAtributo(db, {
      historiaId: HISTORIA_ID,
      personajeId: JUGADOR,
      clave: 'control',
      valor: 31,
      base: 25,
      evidencia: 'aguantaste el eco',
      ultimoCambio: 4,
    });
    await guardarHabilidad(db, {
      id: 'hab-1',
      historiaId: HISTORIA_ID,
      personajeId: JUGADOR,
      nombre: 'Lectura de intención',
      descripcion: '',
      valor: 22,
      procedencia: 'cuatro años de kendo',
      adquiridaEnTurno: 0,
      ultimoCambio: null,
    });
    for (const [id, perdido] of [
      ['obj-1', null],
      ['obj-2', 3],
    ] as const) {
      await guardarObjeto(db, {
        id,
        historiaId: HISTORIA_ID,
        poseedorId: JUGADOR,
        nombre: id,
        descripcion: '',
        cantidad: 1,
        obtenidoEnTurno: 0,
        perdidoEnTurno: perdido,
      });
    }

    const ficha = await obtenerFicha(db, HISTORIA_ID, JUGADOR);
    expect(ficha?.talentos).toEqual([expect.objectContaining({ clave: 'control', valor: 7 })]);
    expect(ficha?.atributos[0]).toMatchObject({ valor: 31, ultimoCambio: 4 });
    expect(ficha?.habilidades[0]?.procedencia).toBe('cuatro años de kendo');
    expect(ficha?.objetos.map((o) => o.id)).toEqual(['obj-1']);
  });

  it('sin cabecera no hay ficha', async () => {
    expect(await obtenerFicha(db, HISTORIA_ID, 'kaede')).toBeNull();
  });

  it('lista los atributos de toda la partida, para el ranking', async () => {
    for (const p of [JUGADOR, 'kaede']) {
      await guardarAtributo(db, {
        historiaId: HISTORIA_ID,
        personajeId: p,
        clave: 'control',
        valor: 20,
        base: 20,
        evidencia: '',
        ultimoCambio: null,
      });
    }
    expect(await listarAtributos(db, HISTORIA_ID)).toHaveLength(2);
    expect(await listarAtributos(db, HISTORIA_ID, 'kaede')).toHaveLength(1);
  });
});

describe('la relación de alguien contigo', () => {
  it('se lee en una dirección', async () => {
    await guardarRelacion(db, {
      id: 'rel-1',
      historiaId: HISTORIA_ID,
      deId: 'kaede',
      aId: JUGADOR,
      tipo: 'otro',
      naturaleza: 'te vigila',
      intensidad: 12,
      notaReciente: '',
      ultimoCambio: 3,
      ultimaDireccion: 'sube',
      observada: false, porRumor: false,
    });
    const r = await obtenerRelacion(db, HISTORIA_ID, 'kaede', JUGADOR);
    expect(r).toMatchObject({ intensidad: 12, ultimaDireccion: 'sube', ultimoCambio: 3 });
    expect(await obtenerRelacion(db, HISTORIA_ID, JUGADOR, 'kaede')).toBeNull();
  });
});
