import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { JUGADOR } from '@umbral/shared';
import type { Db } from '../src/db/client.js';
import { HISTORIA_ID, fijosDePrueba, personajeDePrueba, sembrar } from './ayuda.js';
import { guardarPersonaje } from '../src/db/repos/personaje.js';
import { ProveedorSimulado } from '../src/llm/simulado.js';
import { asegurarFicha, asegurarFichas } from '../src/engine/fichas.js';
import { obtenerFicha } from '../src/db/repos/registro.js';
import { obtenerRelacion } from '../src/db/repos/hilo.js';
import * as menoresModulo from '../src/engine/menores.js';

let db: Db;
beforeEach(async () => {
  ({ db } = await sembrar());
});
afterEach(async () => {
  await db.cerrar();
});

const generada = {
  titulo: 'Revisora del vagón 3',
  afiliacion: 'Tripulación',
  estado: 'entera',
  talentos: [
    { clave: 'cuerpo', valor: 6 },
    { clave: 'mente', valor: 14 },
  ],
  atributos: [
    { clave: 'cuerpo', valor: 44, evidencia: 'lleva veinte años de pie' },
    { clave: 'inventado', valor: 90, evidencia: '' },
  ],
  habilidades: [{ nombre: 'Leer billetes', descripcion: '', valor: 70, procedencia: 'oficio' }],
  objetos: [{ nombre: 'Taladradora de billetes', descripcion: '', cantidad: 1 }],
  dinero: 12,
  relacionContigo: { intensidad: 12, naturaleza: 'te vigila' },
};

describe('generar la ficha', () => {
  it('guarda lo generado, rellena lo que falta y descarta ejes que el mundo no tiene', async () => {
    const proveedor = new ProveedorSimulado({ alGenerarFicha: () => generada });
    expect(
      await asegurarFicha({ db, proveedor, historiaId: HISTORIA_ID, personajeId: 'kaede', etiqueta: { paso: 'fichas' } }),
    ).toBe(true);

    const ficha = await obtenerFicha(db, HISTORIA_ID, 'kaede');
    expect(ficha?.cabecera.titulo).toBe('Revisora del vagón 3');
    // Los cuatro ejes del sistema por defecto, ni uno más.
    expect(ficha?.atributos.map((a) => a.clave).sort()).toEqual([
      'cuerpo',
      'mente',
      'temple',
      'trato',
    ]);
    expect(ficha?.atributos.find((a) => a.clave === 'cuerpo')).toMatchObject({ valor: 44, base: 44 });
    // Lo que no vino, a valores neutros.
    expect(ficha?.atributos.find((a) => a.clave === 'temple')?.valor).toBe(10);
    // El talento se acota a 1-10 aunque el modelo se pase.
    expect(ficha?.talentos.find((t) => t.clave === 'mente')?.valor).toBe(10);
    expect(ficha?.talentos.find((t) => t.clave === 'temple')?.valor).toBe(5);
    expect(ficha?.objetos[0]?.nombre).toBe('Taladradora de billetes');

    const rel = await obtenerRelacion(db, HISTORIA_ID, 'kaede', JUGADOR);
    expect(rel).toMatchObject({ intensidad: 12, naturaleza: 'te vigila' });
  });

  it('no se regenera: la segunda vez no llama al modelo', async () => {
    let llamadas = 0;
    const proveedor = new ProveedorSimulado({
      alGenerarFicha: () => {
        llamadas++;
        return generada;
      },
    });
    await asegurarFicha({ db, proveedor, historiaId: HISTORIA_ID, personajeId: 'kaede', etiqueta: { paso: 'fichas' } });
    expect(
      await asegurarFicha({ db, proveedor, historiaId: HISTORIA_ID, personajeId: 'kaede', etiqueta: { paso: 'fichas' } }),
    ).toBe(false);
    expect(llamadas).toBe(1);
  });

  it('el jugador tiene ficha, sabe todo de sí mismo y no tiene relación consigo', async () => {
    const proveedor = new ProveedorSimulado({ alGenerarFicha: () => generada });
    await asegurarFicha({ db, proveedor, historiaId: HISTORIA_ID, personajeId: JUGADOR, etiqueta: { paso: 'fichas' } });
    const ficha = await obtenerFicha(db, HISTORIA_ID, JUGADOR);
    expect(ficha?.cabecera.conocimiento).toBe(100);
    expect(await obtenerRelacion(db, HISTORIA_ID, JUGADOR, JUGADOR)).toBeNull();
  });

  it('si el modelo falla, asegurarFichas no revienta y no deja una ficha a medias', async () => {
    const proveedor = new ProveedorSimulado({
      alGenerarFicha: () => {
        throw new Error('caído');
      },
    });
    await expect(
      asegurarFichas({ db, proveedor, historiaId: HISTORIA_ID, etiqueta: { paso: 'fichas' } }, ['kaede']),
    ).resolves.toBeUndefined();
    expect(await obtenerFicha(db, HISTORIA_ID, 'kaede')).toBeNull();
  });

  it('sin respuesta guionada, el simulado devuelve una ficha neutra válida', async () => {
    const proveedor = new ProveedorSimulado();
    await asegurarFicha({ db, proveedor, historiaId: HISTORIA_ID, personajeId: 'kaede', etiqueta: { paso: 'fichas' } });
    expect((await obtenerFicha(db, HISTORIA_ID, 'kaede'))?.atributos).toHaveLength(4);
  });
});

describe('la guardia de menores en la relación contigo', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  const conNaturaleza = (naturaleza: string) =>
    new ProveedorSimulado({ alGenerarFicha: () => ({ ...generada, relacionContigo: { intensidad: 60, naturaleza } }) });

  it('un menor con naturaleza romántica queda en desconocido y se anota en el log', async () => {
    await guardarPersonaje(db, { ...personajeDePrueba('menor_x', 'Menor X'), fijos: fijosDePrueba(true) });
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    await asegurarFicha({
      db, proveedor: conNaturaleza('enamorado'), historiaId: HISTORIA_ID, personajeId: 'menor_x', etiqueta: { paso: 'fichas' },
    });
    expect((await obtenerRelacion(db, HISTORIA_ID, 'menor_x', JUGADOR))?.naturaleza).toBe('desconocido');
    expect(log.mock.calls.some((c) => String(c[0]).includes('guardia de menores'))).toBe(true);
  });

  it('si la comprobación lanza, la relación queda en desconocido', async () => {
    vi.spyOn(menoresModulo, 'romanceProhibido').mockRejectedValue(new Error('fallo simulado'));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    await asegurarFicha({
      db, proveedor: conNaturaleza('te respeta'), historiaId: HISTORIA_ID, personajeId: 'kaede', etiqueta: { paso: 'fichas' },
    });
    expect((await obtenerRelacion(db, HISTORIA_ID, 'kaede', JUGADOR))?.naturaleza).toBe('desconocido');
  });

  it('con un protagonista menor, un adulto con una naturaleza de la red queda en desconocido', async () => {
    await db.query(`UPDATE historia SET protagonista_menor = true WHERE id = $1`, [HISTORIA_ID]);
    vi.spyOn(console, 'error').mockImplementation(() => {});
    await asegurarFicha({
      db, proveedor: conNaturaleza('enamorada'), historiaId: HISTORIA_ID, personajeId: 'kaede', etiqueta: { paso: 'fichas' },
    });
    expect((await obtenerRelacion(db, HISTORIA_ID, 'kaede', JUGADOR))?.naturaleza).toBe('desconocido');
  });

  it('un adulto con una naturaleza normal la guarda tal cual', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    await asegurarFicha({
      db, proveedor: conNaturaleza('te respeta'), historiaId: HISTORIA_ID, personajeId: 'kaede', etiqueta: { paso: 'fichas' },
    });
    expect((await obtenerRelacion(db, HISTORIA_ID, 'kaede', JUGADOR))?.naturaleza).toBe('te respeta');
    expect(log.mock.calls.some((c) => String(c[0]).includes('guardia de menores'))).toBe(false);
  });
});
