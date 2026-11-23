import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { decisionDeEmergencia } from '@umbral/shared';
import type { Db } from '../src/db/client.js';
import {
  frasesDeCondiciones,
  mensajeVolatilNarrador,
  type ContextoNarrador,
} from '../src/engine/prompts/narrador.js';
import { textoDeResultado, type ResultadoTirada } from '../src/engine/tirada.js';
import { montarEntradaDirector } from '../src/engine/precarga.js';
import { HISTORIA_ID, sembrar } from './ayuda.js';

const RESULTADO: ResultadoTirada = {
  resultado: 'exito_con_coste',
  modificador: 3,
  dados: [4, 5],
  banda: 'D+',
  costes: [{ tipo: 'condicion', condicion: 'herido', turnos: 4, claves: ['cuerpo'], resta: 1 }],
} as unknown as ResultadoTirada;

describe('el Narrador recibe la tirada y las condiciones en palabras', () => {
  let db: Db;
  beforeEach(async () => {
    ({ db } = await sembrar());
  });
  afterEach(async () => {
    await db.cerrar();
  });

  async function contexto(extra: Partial<ContextoNarrador>): Promise<ContextoNarrador> {
    const { entrada } = await montarEntradaDirector(db, { historiaId: HISTORIA_ID, entradaJugador: 'salto el muro' });
    return {
      ritmo: { proposito: '', lugar: '', minutosDelSalto: 0, etiquetaSalto: '', momento: 'D1', momentoAnterior: '' },
      entrada,
      decision: decisionDeEmergencia(['kaede']),
      expedientes: [],
      memorias: [],
      estados: {},
      conocidos: { nombrables: [], conocidos: new Set<string>() },
      ...extra,
    } as ContextoNarrador;
  }

  it('con tirada, la sección «Lo que acaba de pasar» lleva el resultado y la instrucción', async () => {
    const m = mensajeVolatilNarrador(await contexto({ resultado: textoDeResultado(RESULTADO) }));
    expect(m).toContain('# Lo que acaba de pasar');
    expect(m).toContain('Lo consigues, pero te cuesta: quedas herido.');
    expect(m).toContain('Cuéntalo en el primer párrafo, sin cifras ni tiradas: solo lo que se ve');
  });

  it('sin tirada, no hay sección', async () => {
    const m = mensajeVolatilNarrador(await contexto({ resultado: null }));
    expect(m).not.toContain('# Lo que acaba de pasar');
  });

  it('con condiciones, una línea «Cómo estás:» con las frases', async () => {
    const m = mensajeVolatilNarrador(await contexto({ condiciones: frasesDeCondiciones(['herido', 'agotado']) }));
    expect(m).toContain('**Cómo estás:** Estás herido; te cuesta moverte. Estás agotado.');
  });

  it('sin condiciones, no hay línea', async () => {
    const m = mensajeVolatilNarrador(await contexto({ condiciones: [] }));
    expect(m).not.toContain('Cómo estás');
  });

  it('cansado y turbado tienen frase propia', () => {
    expect(frasesDeCondiciones(['cansado', 'turbado'])).toEqual([
      'Estás cansado; el cuerpo pide parar.',
      'Estás turbado; te cuesta ordenar lo que piensas.',
    ]);
  });

  it('un tipo desconocido usa la frase por defecto', () => {
    expect(frasesDeCondiciones(['aturdido'])).toEqual(['Estás aturdido.']);
  });

  it('ninguna cifra de la tirada llega al Narrador', async () => {
    const m = mensajeVolatilNarrador(
      await contexto({ resultado: textoDeResultado(RESULTADO), condiciones: frasesDeCondiciones(['herido']) }),
    );
    // Dados, modificador, letra de banda, turnos de una condición.
    expect(m).not.toMatch(/\b4\s*\+\s*5\b|\b9\b|modificador|\b[A-E][+-](?!\w)|\b(?:\d+|cuatro)\s+turnos\b/i);
    const seccion = m.split('# Lo que acaba de pasar')[1]!.split('\n# ')[0]!;
    expect(seccion).not.toMatch(/\d/);
    const estas = m.split('**Cómo estás:**')[1]!.split('\n')[0]!;
    expect(estas).not.toMatch(/\d/);
  });

  it('el velado de nombres no rompe las frases nuevas', async () => {
    const m = mensajeVolatilNarrador(
      await contexto({ resultado: 'No lo consigues, y pierdes la llave.', condiciones: ['Estás herido; te cuesta moverte.'] }),
    );
    expect(m).toContain('No lo consigues, y pierdes la llave.');
    expect(m).toContain('Estás herido; te cuesta moverte.');
  });
});
