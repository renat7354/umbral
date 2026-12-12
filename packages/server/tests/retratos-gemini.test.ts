import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Config } from '../src/config.js';
import { generarImagen, generarYRegistrar } from '../src/engine/retratos/gemini.js';
import { listarLlamadas } from '../src/db/repos/llamada.js';
import { sembrar } from './ayuda.js';

const cfg = { geminiApiKey: 'clave-falsa', modeloRetrato: 'gemini-3.1-flash-image' } as Config;
const imagen = { mime: 'image/png', datos: Buffer.from('abc') };
const respuesta = (cuerpo: unknown) => ({ json: async () => cuerpo }) as Response;
const buena = { candidates: [{ content: { parts: [{ inlineData: { data: Buffer.from('PNG!').toString('base64') } }] } }], usageMetadata: { candidatesTokenCount: 1290 } };

afterEach(() => vi.unstubAllGlobals());

describe('cliente de Gemini', () => {
  it('construye la petición y parsea la imagen', async () => {
    const f = vi.fn().mockResolvedValue(respuesta(buena));
    vi.stubGlobal('fetch', f);
    const r = await generarImagen(cfg, 'hola', [imagen]);
    expect(r.png.toString()).toBe('PNG!');
    expect(r.tokensSalida).toBe(1290);
    const [url, init] = f.mock.calls[0]!;
    expect(url).toContain('/v1beta/models/gemini-3.1-flash-image:generateContent');
    expect(init.headers['x-goog-api-key']).toBe('clave-falsa');
    const cuerpo = JSON.parse(init.body);
    expect(cuerpo.contents[0].parts[0]).toEqual({ text: 'hola' });
    expect(cuerpo.contents[0].parts[1].inline_data).toEqual({ mime_type: 'image/png', data: Buffer.from('abc').toString('base64') });
    expect(cuerpo.generationConfig).toEqual({ responseModalities: ['IMAGE'], imageConfig: { aspectRatio: '3:2' } });
  });

  it('los tokens de salida suman los del pensamiento si vienen', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(respuesta({ ...buena, usageMetadata: { candidatesTokenCount: 1290, thoughtsTokenCount: 210 } })));
    expect((await generarImagen(cfg, 'x', [])).tokensSalida).toBe(1500);
  });

  it('sin imagen o con error lanza en español', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(respuesta({ candidates: [{ finishReason: 'SAFETY' }] })));
    await expect(generarImagen(cfg, 'x', [])).rejects.toThrow(/sin imagen.*SAFETY/);
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(respuesta({ error: { status: 'RESOURCE_EXHAUSTED', message: 'cuota' } })));
    await expect(generarImagen(cfg, 'x', [])).rejects.toThrow(/RESOURCE_EXHAUSTED/);
  });

  it('generarYRegistrar registra el éxito y el fallo', async () => {
    const { db } = await sembrar();
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(respuesta(buena)));
    expect((await generarYRegistrar(db, cfg, 'x', [], { historiaId: null })).toString()).toBe('PNG!');
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(respuesta({ candidates: [] })));
    await expect(generarYRegistrar(db, cfg, 'x', [], { historiaId: null })).rejects.toThrow();
    const filas = (await listarLlamadas(db)).filter((l) => l.paso === 'retrato');
    expect(filas.map((l) => [l.ok, l.salida])).toEqual([[true, 1290], [false, 0]]);
    expect(filas[0]!.modelo).toBe('gemini-3.1-flash-image');
    expect(filas[1]!.motivoError).toMatch(/sin imagen/);
  });
});
