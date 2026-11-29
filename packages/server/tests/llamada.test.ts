import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import type { Db } from '../src/db/client.js';
import { PASOS_LLAMADA } from '../src/llm/provider.js';
import { HISTORIA_ID, sembrar, TURNO_RAIZ } from './ayuda.js';
import { fijarMemoria, guardarTurno, obtenerTurno } from '../src/db/repos/turno.js';
import { ConRegistro } from '../src/llm/con-registro.js';
import { ConReintentos, ErrorDeModelo, USO_CERO, type ProveedorModelo } from '../src/llm/index.js';
import { ProveedorSimulado } from '../src/llm/simulado.js';
import { listarLlamadas } from '../src/db/repos/llamada.js';
import { DecisionDirector, JUGADOR, TIPOS_VINCULO } from '@umbral/shared';
import { abrirHistoria, jugarTurnoCompleto } from '../src/engine/turno.js';
import { pasadaDeEcos } from '../src/engine/ecos/pasada.js';
import { guardarHecho } from '../src/db/repos/memoria.js';
import { rebobinar } from '../src/engine/rebobinado.js';
import { guardarRelacion } from '../src/db/repos/hilo.js';
import { guardarCabecera } from '../src/db/repos/registro.js';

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

function decisionMinima(): DecisionDirector {
  return {
    enEscena: [{ personajeId: 'kaede', motivo: 'sigue en el vagón' }],
    entran: [], salen: [], memoriasUsadas: [], hiloQueAvanza: null, compas: 'tension',
    reacciones: [], relacionesDelHilo: [], formativo: [],
    notaParaNarrador: 'Breve.', escena: { accion: 'continua', salto: null, nueva: null },
    avance: 'breve', clima: null, ecoAlJugador: null, presenta: [], pidePersonaje: null, rupturaDeBucle: 'ninguna',
  };
}

const EXTRACCION_CON_HECHO = {
  hechos: [{ texto: 'Kaede guarda la carta', cita: 'Kaede guarda la carta', importancia: 3, anclado: false, entidades: ['kaede'], alcance: 'ninguno' }],
  estados: [], siguientePasoDelHilo: null, esfuerzos: [], relaciones: [], entreEllos: [],
  objetos: [], dinero: [], conocido: [], ecosMencionados: [],
};

describe('ningún sitio del motor registra paso otro', () => {
  it('un turno completo, una ficha y una pasada de ecos llevan su paso', async () => {
    await abrirHistoria(db, HISTORIA_ID, 'Despiertas.');
    const proveedor = new ConReintentos(
      new ConRegistro(
        new ProveedorSimulado({
          guionJson: [decisionMinima(), EXTRACCION_CON_HECHO],
          guionTexto: ['Kaede guarda la carta.'],
          alProponerEcos: () => ({ ecos: [] }),
        }),
        db,
      ),
    );
    const turno = await jugarTurnoCompleto({ db, proveedor, historiaId: HISTORIA_ID, entradaJugador: 'Miro a Kaede' });

    // rumores: la pasada solo corre al cerrar escena o cada 8 turnos; se llama directamente
    // con un hecho público pendiente, para que llame al modelo.
    await guardarHecho(db, {
      id: 'h-pub', historiaId: HISTORIA_ID, turnoOrigenId: TURNO_RAIZ, texto: 'Gritaste en el vagón', cita: null,
      importancia: 3, anclado: false, superadoPor: null, entidades: [JUGADOR],
      testigos: ['kaede', JUGADOR], alcance: 'publico', ecosRevisado: false,
      creadoEn: new Date().toISOString(),
    });
    // La pasada exige un vínculo cercano entre dos personajes con ficha para proponer ecos.
    for (const id of ['kaede', 'orso']) {
      await guardarCabecera(db, {
        historiaId: HISTORIA_ID, personajeId: id, titulo: '', afiliacion: '', estado: 'entero',
        dinero: 0, conocimiento: 0, estadoVerificado: true,
      });
    }
    await guardarRelacion(db, {
      id: 'rel-ko', historiaId: HISTORIA_ID, deId: 'kaede', aId: 'orso', naturaleza: 'amistad',
      intensidad: 70, notaReciente: '', ultimoCambio: null, ultimaDireccion: null, observada: false, porRumor: false, tipo: 'otro',
    });
    await pasadaDeEcos(
      {
        db, proveedor, historiaId: HISTORIA_ID, turnoId: turno.id, indice: 1,
        entrada: {} as never, decision: {} as never, prosa: '', minutosTranscurridos: 5,
        proposito: '', escenaCerrada: 'esc', minutoActual: 100, turnosEnEscena: 1, escenaNueva: false, presentados: 0,
      },
      { paso: 'rumores', historiaId: HISTORIA_ID, turnoId: turno.id },
    );

    const filas = await listarLlamadas(db);
    const pasos = new Set(filas.map((f) => f.paso));
    for (const paso of ['director', 'narrador', 'extractor', 'sugerencias', 'fichas', 'rumores']) {
      expect(pasos, paso).toContain(paso);
    }
    expect(pasos).not.toContain('otro');
    // El Director y el Narrador quedan asociados a su turno.
    expect(filas.filter((f) => f.paso === 'director' || f.paso === 'narrador').every((f) => f.turnoId === turno.id)).toBe(true);

    // Rebobinar no borra filas: el gasto ya está hecho.
    await rebobinar(db, HISTORIA_ID, turno.id);
    expect(await listarLlamadas(db)).toHaveLength(filas.length);
  });
});

describe('relacion.tipo', () => {
  const insertarRelacion = (id: string, tipo: string | null) =>
    tipo === null
      ? db.query(
          `INSERT INTO relacion (id, historia_id, de_id, a_id, naturaleza) VALUES ($1, $2, 'kaede', $1, 'x')`,
          [id, HISTORIA_ID],
        )
      : db.query(
          `INSERT INTO relacion (id, historia_id, de_id, a_id, naturaleza, tipo) VALUES ($1, $2, 'kaede', $1, 'x', $3)`,
          [id, HISTORIA_ID, tipo],
        );

  it('el CHECK de tipo acepta exactamente TIPOS_VINCULO', async () => {
    for (const tipo of TIPOS_VINCULO) await insertarRelacion(`r-${tipo}`, tipo);
    await expect(insertarRelacion('r-inventado', 'amoroso')).rejects.toThrow();
  });

  it('una relación insertada sin tipo vale otro', async () => {
    await insertarRelacion('r-sin', null);
    const { rows } = await db.query<{ tipo: string }>(`SELECT tipo FROM relacion WHERE id = 'r-sin'`);
    expect(rows[0]?.tipo).toBe('otro');
  });
});
