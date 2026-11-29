import { estimarSalida } from '../src/llm/provider.js';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { ProveedorSimulado } from '../src/llm/simulado.js';
import { ConReintentos, ErrorDeModelo, type OpcionesJson, type ProveedorModelo } from '../src/llm/index.js';
import { USO_CERO } from '../src/llm/provider.js';
import { aUso } from '../src/llm/anthropic.js';
import { DecisionDirectorEsquema } from '@umbral/shared';

const EsquemaSimple = z.object({ nombre: z.string(), edad: z.number() });

describe('proveedor simulado', () => {
  it('devuelve el JSON guionado', async () => {
    const p = new ProveedorSimulado({ guionJson: [{ nombre: 'Kaede', edad: 24 }] });
    const { valor } = await p.generarJson({
      sistema: 's',
      usuario: 'u',
      esquema: EsquemaSimple,
    });
    expect(valor).toEqual({ nombre: 'Kaede', edad: 24 });
  });

  it('consume el guion en orden', async () => {
    const p = new ProveedorSimulado({
      guionJson: [
        { nombre: 'uno', edad: 1 },
        { nombre: 'dos', edad: 2 },
      ],
    });
    const a = await p.generarJson({ sistema: '', usuario: '', esquema: EsquemaSimple });
    const b = await p.generarJson({ sistema: '', usuario: '', esquema: EsquemaSimple });
    expect([a.valor.nombre, b.valor.nombre]).toEqual(['uno', 'dos']);
  });

  it('rechaza un guion que no valida contra el esquema', async () => {
    const p = new ProveedorSimulado({ guionJson: [{ nombre: 'Kaede' }] });
    await expect(
      p.generarJson({ sistema: '', usuario: '', esquema: EsquemaSimple }),
    ).rejects.toThrow(/no valida/);
  });

  it('usa el gancho de reserva cuando se agota el guion', async () => {
    const p = new ProveedorSimulado({
      alGenerarJson: () => ({ nombre: 'de reserva', edad: 0 }),
    });
    const { valor } = await p.generarJson({ sistema: '', usuario: '', esquema: EsquemaSimple });
    expect(valor.nombre).toBe('de reserva');
  });

  it('se queja con claridad si no hay guion ni gancho', async () => {
    const p = new ProveedorSimulado();
    await expect(
      p.generarJson({ sistema: '', usuario: '', esquema: EsquemaSimple }),
    ).rejects.toThrow(/sin respuestas guionadas/);
  });

  it('el stream entrega el texto por trozos y acaba con el uso', async () => {
    const p = new ProveedorSimulado({ guionTexto: ['El tren no se detiene nunca.'] });
    const trozos: string[] = [];
    let recibioFin = false;

    for await (const f of p.generarStream({ sistema: '', usuario: 'u' })) {
      if (f.tipo === 'texto') trozos.push(f.texto);
      if (f.tipo === 'fin') recibioFin = true;
    }

    expect(trozos.length).toBeGreaterThan(1);
    expect(trozos.join('')).toBe('El tren no se detiene nunca.');
    expect(recibioFin).toBe(true);
  });
});

describe('reintentos', () => {
  it('reintenta una estructura inválida y devuelve la siguiente buena', async () => {
    const simulado = new ProveedorSimulado({
      guionJson: [{ falta: 'todo' }, { nombre: 'Kaede', edad: 24 }],
    });
    const p = new ConReintentos(simulado, 2);

    const { valor, reintentos } = await p.generarJson({
      sistema: '',
      usuario: '',
      esquema: EsquemaSimple,
    });
    expect(valor.nombre).toBe('Kaede');
    expect(reintentos).toBe(1);
  });

  it('se rinde con un mensaje claro si todos los intentos fallan', async () => {
    const simulado = new ProveedorSimulado({ guionJson: [{ mal: 1 }, { mal: 2 }] });
    const p = new ConReintentos(simulado, 2);
    await expect(
      p.generarJson({ sistema: '', usuario: '', esquema: EsquemaSimple }),
    ).rejects.toThrow(/tras 2 intentos/);
  });

  it('no reintenta el stream de prosa', async () => {
    // Reintentar a media escena duplicaría texto que el jugador ya está leyendo.
    const simulado = new ProveedorSimulado({ guionTexto: ['una sola vez'] });
    const p = new ConReintentos(simulado, 3);
    const trozos: string[] = [];
    for await (const f of p.generarStream({ sistema: '', usuario: '' })) {
      if (f.tipo === 'texto') trozos.push(f.texto);
    }
    expect(trozos.join('')).toBe('una sola vez');
  });
});

describe('el simulado con el esquema real del Director', () => {
  it('acepta una decisión completa', async () => {
    const decision = {
      enEscena: [{ personajeId: 'kaede', motivo: 'sigue ahí' }],
      entran: [],
      salen: [],
      memoriasUsadas: [],
      hiloQueAvanza: null,
      compas: 'respiro',
      formativo: [],
      notaParaNarrador: 'Escena tranquila.',
      escena: { accion: 'continua', salto: null, nueva: null },
      avance: 'breve',
      clima: null,
      // Obligatorio en el esquema del Director (F8b): sin pedir a nadie.
      pidePersonaje: null, rupturaDeBucle: 'ninguna',
      // `ofertaDeSalto` se omite a propósito: lo pone el motor, no el modelo,
      // y el esquema tiene que dejar pasar una decisión que no lo traiga.
    };
    const p = new ProveedorSimulado({ guionJson: [decision] });
    const { valor } = await p.generarJson({
      sistema: '',
      usuario: '',
      esquema: DecisionDirectorEsquema,
    });
    expect(valor.compas).toBe('respiro');
  });
});

describe('aUso', () => {
  it('separa la escritura de caché de la entrada', () => {
    expect(
      aUso({
        input_tokens: 100,
        output_tokens: 20,
        cache_creation_input_tokens: 900,
        cache_read_input_tokens: 5000,
      }),
    ).toEqual({ entrada: 100, salida: 20, cacheados: 5000, escrituraCache: 900 });
  });

  it('trata como 0 lo que no viene', () => {
    expect(aUso(undefined)).toEqual({ entrada: 0, salida: 0, cacheados: 0, escrituraCache: 0 });
  });
});

describe('etiquetas y modelo', () => {
  it('el simulado dice su modelo en el JSON y en el stream, con un inicio antes del texto', async () => {
    const p = new ProveedorSimulado({ guionJson: [{ a: 1 }], guionTexto: ['Hola mundo'] });
    const r = await p.generarJson({ sistema: '', usuario: '', esquema: z.object({ a: z.number() }) });
    expect(r.modelo).toBe('simulado');
    const tipos: string[] = [];
    for await (const f of p.generarStream({ sistema: '', usuario: '' })) {
      tipos.push(f.tipo);
      if (f.tipo === 'inicio' || f.tipo === 'fin') expect(f.modelo).toBe('simulado');
    }
    expect(tipos[0]).toBe('inicio');
    expect(tipos.at(-1)).toBe('fin');
  });

  it('ConReintentos numera cada intento en la etiqueta', async () => {
    const vistos: (number | undefined)[] = [];
    const interno = {
      nombre: 'falso',
      esReal: false,
      async generarJson(o: OpcionesJson<unknown>) {
        vistos.push(o.etiqueta?.intento);
        if (vistos.length === 1) throw new ErrorDeModelo('mal');
        return { valor: 1, uso: USO_CERO, reintentos: 0, modelo: 'm' };
      },
      generarStream: () => (async function* () {})(),
    } as unknown as ProveedorModelo;
    await new ConReintentos(interno).generarJson({
      sistema: '', usuario: '', esquema: z.number(), etiqueta: { paso: 'director' },
    });
    expect(vistos).toEqual([1, 2]);
  });

  it('ErrorDeModelo lleva el uso y el modelo cuando los hay', () => {
    const e = new ErrorDeModelo('no valida', undefined, { uso: USO_CERO, modelo: 'claude-sonnet-5' });
    expect(e.uso).toEqual(USO_CERO);
    expect(e.modelo).toBe('claude-sonnet-5');
  });
});

describe('estimarSalida', () => {
  it('cuatro caracteres por token, redondeando hacia arriba', () => {
    expect(estimarSalida(0)).toBe(0);
    expect(estimarSalida(9)).toBe(3);
    expect(estimarSalida(8)).toBe(2);
  });
});
