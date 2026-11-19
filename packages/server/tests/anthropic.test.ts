import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { ProveedorAnthropic, type ClienteMensajes } from '../src/llm/anthropic.js';
import { ErrorDeModelo } from '../src/llm/provider.js';

const USO_API = { input_tokens: 10, output_tokens: 5, cache_read_input_tokens: 100, cache_creation_input_tokens: 7 };

function proveedor(messages: Partial<ClienteMensajes['messages']>) {
  return new ProveedorAnthropic(
    { apiKey: 'x', modeloNarrador: 'claude-opus-5', modeloDirector: 'claude-sonnet-5', modeloRapido: 'claude-haiku-5-5' },
    { messages } as unknown as ClienteMensajes,
  );
}

const respuesta = (texto: string, stop_reason = 'end_turn') => ({
  content: [{ type: 'text', text: texto }],
  stop_reason,
  stop_details: null,
  usage: USO_API,
});

describe('ProveedorAnthropic.generarJson', () => {
  it('valida con el esquema y devuelve uso y modelo', async () => {
    const p = proveedor({ create: vi.fn(async () => respuesta('{"a":1}')) as never });
    const r = await p.generarJson({ sistema: '', usuario: '', esquema: z.object({ a: z.number() }) });
    expect(r.valor).toEqual({ a: 1 });
    expect(r.modelo).toBe('claude-sonnet-5');
    expect(r.uso).toEqual({ entrada: 10, salida: 5, cacheados: 100, escrituraCache: 7 });
  });

  it('el carril rápido usa su modelo', async () => {
    const create = vi.fn(async () => respuesta('{"a":1}'));
    const p = proveedor({ create: create as never });
    const r = await p.generarJson({ sistema: '', usuario: '', esquema: z.object({ a: z.number() }), modelo: 'rapido' });
    expect(r.modelo).toBe('claude-haiku-5-5');
  });

  it('una respuesta que no valida lanza con el uso y el modelo', async () => {
    const p = proveedor({ create: vi.fn(async () => respuesta('{"a":"no"}')) as never });
    const error = await p
      .generarJson({ sistema: '', usuario: '', esquema: z.object({ a: z.number() }) })
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ErrorDeModelo);
    expect((error as ErrorDeModelo).uso?.salida).toBe(5);
    expect((error as ErrorDeModelo).modelo).toBe('claude-sonnet-5');
  });

  it('el carril rápido manda effort low solo si el modelo lo admite (Haiku 5.5)', async () => {
    const create = vi.fn(async () => respuesta('{"a":1}'));
    const p = proveedor({ create: create as never });
    await p.generarJson({ sistema: '', usuario: '', esquema: z.object({ a: z.number() }), modelo: 'rapido' });
    const llamada = create.mock.calls[0] as unknown as [{ output_config: { effort?: string } }];
    expect(llamada[0].output_config.effort).toBe('low');
  });

  it('el carril rápido no manda effort a Haiku 4.5', async () => {
    const create = vi.fn(async () => respuesta('{"a":1}'));
    const p = new ProveedorAnthropic(
      { apiKey: 'x', modeloNarrador: 'claude-opus-5', modeloDirector: 'claude-sonnet-5', modeloRapido: 'claude-haiku-4-5-20251001' },
      { messages: { create } } as unknown as ClienteMensajes,
    );
    await p.generarJson({ sistema: '', usuario: '', esquema: z.object({ a: z.number() }), modelo: 'rapido' });
    const llamada = create.mock.calls[0] as unknown as [{ output_config: Record<string, unknown> }];
    expect('effort' in llamada[0].output_config).toBe(false);
  });

  it('un texto que no es JSON lanza con el uso y el modelo', async () => {
    const p = proveedor({ create: vi.fn(async () => respuesta('esto no es json')) as never });
    const error = (await p
      .generarJson({ sistema: '', usuario: '', esquema: z.object({ a: z.number() }) })
      .catch((e: unknown) => e)) as ErrorDeModelo;
    expect(error).toBeInstanceOf(ErrorDeModelo);
    expect(error.message).toContain('no devolvió JSON');
    expect(error.uso?.salida).toBe(5);
    expect(error.modelo).toBe('claude-sonnet-5');
  });

  it('un rechazo lanza con el uso', async () => {
    const p = proveedor({ create: vi.fn(async () => respuesta('', 'refusal')) as never });
    const error = (await p
      .generarJson({ sistema: '', usuario: '', esquema: z.object({}) })
      .catch((e: unknown) => e)) as ErrorDeModelo;
    expect(error.uso?.entrada).toBe(10);
  });

  it('un error de red lanza sin uso pero con el modelo', async () => {
    const p = proveedor({ create: vi.fn(async () => { throw new Error('ECONNRESET'); }) as never });
    const error = (await p
      .generarJson({ sistema: '', usuario: '', esquema: z.object({}) })
      .catch((e: unknown) => e)) as ErrorDeModelo;
    expect(error.uso).toBeUndefined();
    expect(error.modelo).toBe('claude-sonnet-5');
  });
});

function streamFalso(eventos: unknown[], final: unknown, cortarTras?: number) {
  return {
    async *[Symbol.asyncIterator]() {
      for (const [i, e] of eventos.entries()) {
        if (cortarTras !== undefined && i === cortarTras) throw new Error('socket hang up');
        yield e;
      }
    },
    finalMessage: async () => final,
  };
}

const inicio = { type: 'message_start', message: { usage: { input_tokens: 40, output_tokens: 1, cache_read_input_tokens: 9000 } } };
const delta = (text: string) => ({ type: 'content_block_delta', delta: { type: 'text_delta', text } });

describe('ProveedorAnthropic.generarStream', () => {
  it('emite inicio con la entrada de message_start, el texto y un fin con el uso final', async () => {
    const p = proveedor({
      stream: vi.fn(() => streamFalso([inicio, delta('Hola')], { stop_reason: 'end_turn', usage: USO_API })) as never,
    });
    const f: unknown[] = [];
    for await (const x of p.generarStream({ sistema: '', usuario: '' })) f.push(x);
    expect(f[0]).toEqual({ tipo: 'inicio', uso: { entrada: 40, salida: 1, cacheados: 9000, escrituraCache: 0 }, modelo: 'claude-opus-5' });
    expect(f[1]).toEqual({ tipo: 'texto', texto: 'Hola' });
    expect(f[2]).toEqual({ tipo: 'fin', uso: { entrada: 10, salida: 5, cacheados: 100, escrituraCache: 7 }, modelo: 'claude-opus-5' });
  });

  it('un corte a mitad lanza con el uso de message_start', async () => {
    const p = proveedor({
      stream: vi.fn(() => streamFalso([inicio, delta('Ho'), delta('la')], null, 2)) as never,
    });
    const error = await (async () => {
      try {
        for await (const _ of p.generarStream({ sistema: '', usuario: '' })) { /* consumir */ }
      } catch (e) {
        return e as ErrorDeModelo;
      }
      return null;
    })();
    expect(error).toBeInstanceOf(ErrorDeModelo);
    expect(error!.uso?.entrada).toBe(40);
    expect(error!.modelo).toBe('claude-opus-5');
  });
});
