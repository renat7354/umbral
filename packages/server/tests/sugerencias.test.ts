import { describe, expect, it, vi } from 'vitest';
import type { ProveedorModelo } from '../src/llm/provider.js';
import { generarSugerencias } from '../src/engine/sugerencias.js';
import { mensajeSugerencias } from '../src/engine/prompts/sugerencias.js';
import type { PersonajeNombrable } from '../src/engine/nombres.js';

const contexto = {
  prosa: 'Kaede aparta la mirada y no dice nada.',
  proposito: 'Que descubras que miente',
  presentes: [{ nombre: 'Kaede', resena: 'Orgullosa, miente por costumbre.' }],
  ultimaAccion: 'Le pregunto dónde estuvo anoche',
  conocidos: { nombrables: [], conocidos: new Set<string>() },
};

function proveedorQueDevuelve(sugerencias: string[]): ProveedorModelo {
  return {
    nombre: 'falso',
    esReal: false,
    generarJson: vi.fn(async () => ({
      valor: { sugerencias },
      uso: { entrada: 0, salida: 0, cacheados: 0, escrituraCache: 0 },
      reintentos: 0,
    })),
    generarStream: vi.fn(),
  } as unknown as ProveedorModelo;
}

describe('generarSugerencias', () => {
  it('devuelve las tres que da el modelo', async () => {
    const proveedor = proveedorQueDevuelve([
      'Preguntarle por la carta',
      'Dejarlo pasar y mirar a otro lado',
      'Contarle lo que viste tú',
    ]);

    expect(await generarSugerencias(proveedor, contexto, { paso: 'sugerencias' })).toHaveLength(3);
  });

  it('pide el modelo rápido, no el del Director', async () => {
    const proveedor = proveedorQueDevuelve(['a', 'b', 'c']);
    await generarSugerencias(proveedor, contexto, { paso: 'sugerencias' });

    expect(proveedor.generarJson).toHaveBeenCalledWith(
      expect.objectContaining({ modelo: 'rapido' }),
    );
  });

  it('si el modelo falla, no hay sugerencias y no se lanza nada', async () => {
    const proveedor = {
      nombre: 'roto',
      esReal: false,
      generarJson: vi.fn(async () => {
        throw new Error('la API se cayó');
      }),
      generarStream: vi.fn(),
    } as unknown as ProveedorModelo;

    expect(await generarSugerencias(proveedor, contexto, { paso: 'sugerencias' })).toEqual([]);
  });

  it('recorta a tres si el modelo devuelve de más', async () => {
    const proveedor = proveedorQueDevuelve(['a', 'b', 'c', 'd', 'e']);
    expect(await generarSugerencias(proveedor, contexto, { paso: 'sugerencias' })).toHaveLength(3);
  });

  it('descarta las vacías en vez de pintar botones en blanco', async () => {
    const proveedor = proveedorQueDevuelve(['Preguntar', '   ', 'Callar']);
    expect(await generarSugerencias(proveedor, contexto, { paso: 'sugerencias' })).toEqual(['Preguntar', 'Callar']);
  });
});

describe('mensajeSugerencias y los conocidos (F7)', () => {
  const orso: PersonajeNombrable = {
    id: 'orso', nombre: 'Orso Vainbrecht', alias: [], epiteto: 'el revisor del chaleco gris',
    nombreEsPalabra: false, conocidoDesdeElInicio: false,
  };

  it('con Orso oculto, el mensaje no contiene «Orso»', () => {
    const m = mensajeSugerencias({
      prosa: 'El revisor te mira. Orso Vainbrecht no dice nada.',
      proposito: 'Que Orso te deje pasar',
      presentes: [{ nombre: 'Orso Vainbrecht', resena: 'Orso revisa billetes.' }],
      ultimaAccion: 'Le enseño el billete a Orso',
      conocidos: { nombrables: [orso], conocidos: new Set() },
    });
    expect(m).not.toContain('Orso');
    expect(m).toContain('el revisor del chaleco gris');
  });
});
