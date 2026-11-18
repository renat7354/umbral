import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import type { Db } from '../src/db/client.js';
import { PASOS_LLAMADA } from '../src/llm/provider.js';
import { sembrar, TURNO_RAIZ } from './ayuda.js';
import { fijarMemoria, guardarTurno, obtenerTurno } from '../src/db/repos/turno.js';
import { ConRegistro } from '../src/llm/con-registro.js';
import { ConReintentos, ErrorDeModelo, USO_CERO, type ProveedorModelo } from '../src/llm/index.js';
import { ProveedorSimulado } from '../src/llm/simulado.js';
import { listarLlamadas } from '../src/db/repos/llamada.js';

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
    const turno = (await obtenerTurno(db, TURNO_RAIZ))!;
    await guardarTurno(db, { ...turno, memoria: 'ok' });
    expect((await obtenerTurno(db, TURNO_RAIZ))!.memoria).toBe('perdida');
  });
});

const esquema = z.object({ a: z.number() });
const json = (p: ProveedorModelo, etiqueta = { paso: 'director' as const, historiaId: 'h', turnoId: 't' }) =>
  p.generarJson({ sistema: '', usuario: 'hola', esquema, etiqueta });

describe('ConRegistro', () => {
  it('una llamada buena y una que falla dejan cada una su fila', async () => {
    const p = new ConRegistro(new ProveedorSimulado({ guionJson: [{ a: 1 }, { a: 'mal' }] }), db);
    await json(p);
    await expect(json(p)).rejects.toThrow();
    const filas = await listarLlamadas(db);
    expect(filas.map((f) => [f.paso, f.ok, f.historiaId, f.turnoId, f.modelo])).toEqual([
      ['director', true, 'h', 't', 'simulado'],
      ['director', false, 'h', 't', 'desconocido'],
    ]);
    expect(filas[1]!.motivoError).toMatch(/no valida/);
  });

  it('un reintento deja dos filas, la segunda con intento 2', async () => {
    const p = new ConReintentos(new ConRegistro(new ProveedorSimulado({ guionJson: [{ a: 'mal' }, { a: 2 }] }), db));
    await json(p);
    expect((await listarLlamadas(db)).map((f) => [f.intento, f.ok])).toEqual([[1, false], [2, true]]);
  });

  it('un error con uso guarda sus tokens', async () => {
    const interno = {
      nombre: 'falso', esReal: true,
      generarJson: async () => {
        throw new ErrorDeModelo('no valida', undefined, { uso: { ...USO_CERO, entrada: 50, salida: 9 }, modelo: 'claude-sonnet-5' });
      },
      generarStream: () => (async function* () {})(),
    } as unknown as ProveedorModelo;
    await expect(json(new ConRegistro(interno, db))).rejects.toThrow();
    const [f] = await listarLlamadas(db);
    expect([f!.entrada, f!.salida, f!.modelo, f!.ok]).toEqual([50, 9, 'claude-sonnet-5', false]);
  });

  it('un stream cortado deja una fila con ok false y la entrada de inicio', async () => {
    const interno = {
      nombre: 'falso', esReal: true,
      generarJson: async () => { throw new Error('no'); },
      async *generarStream() {
        yield { tipo: 'inicio' as const, uso: { ...USO_CERO, entrada: 40 }, modelo: 'claude-opus-5' };
        yield { tipo: 'texto' as const, texto: 'Ho' };
        throw new ErrorDeModelo('socket hang up', undefined, { uso: { ...USO_CERO, entrada: 40 }, modelo: 'claude-opus-5' });
      },
    } as unknown as ProveedorModelo;
    const p = new ConRegistro(interno, db);
    await expect(
      (async () => {
        for await (const _ of p.generarStream({ sistema: '', usuario: '', etiqueta: { paso: 'narrador' } })) { /* leer */ }
      })(),
    ).rejects.toThrow();
    const [f] = await listarLlamadas(db);
    expect([f!.paso, f!.ok, f!.entrada, f!.modelo]).toEqual(['narrador', false, 40, 'claude-opus-5']);
  });

  it('un stream completo deja una fila buena con el uso del fin', async () => {
    const p = new ConRegistro(new ProveedorSimulado({ guionTexto: ['Hola mundo'] }), db);
    for await (const _ of p.generarStream({ sistema: '', usuario: 'abcd', etiqueta: { paso: 'narrador' } })) { /* leer */ }
    const [f] = await listarLlamadas(db);
    expect([f!.ok, f!.modelo]).toEqual([true, 'simulado']);
    expect(f!.salida).toBeGreaterThan(0);
  });

  it('una llamada sin etiqueta se guarda como otro', async () => {
    const p = new ConRegistro(new ProveedorSimulado({ guionJson: [{ a: 1 }] }), db);
    await p.generarJson({ sistema: '', usuario: '', esquema });
    expect((await listarLlamadas(db))[0]!.paso).toBe('otro');
  });

  it('si falla la escritura de la fila, la llamada sigue y el fallo sale en consola', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const p = new ConRegistro(new ProveedorSimulado({ guionJson: [{ a: 1 }] }), db);
    await db.query(`DROP TABLE llamada_modelo`);
    await expect(json(p)).resolves.toMatchObject({ valor: { a: 1 } });
    expect(error).toHaveBeenCalled();
    error.mockRestore();
  });
});
