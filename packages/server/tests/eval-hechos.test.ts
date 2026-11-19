/** La comparación de hechos del banco. Pura: sin modelo. */

import { describe, expect, it } from 'vitest';
import {
  clasificarHecho,
  coincideProhibido,
  cumpleClaves,
  fueraDeLista,
  inventados,
  normalizar,
} from '../eval/hechos.js';
import type { ExtraccionPuntuable } from '../eval/puntuar.js';

function conHechos(...textos: string[]): ExtraccionPuntuable {
  return {
    hechos: textos.map((texto) => ({ texto, importancia: 3, anclado: false, entidades: [], alcance: 'ninguno' as const })),
    relaciones: [],
    entreEllos: [],
  };
}

describe('normalizar', () => {
  it('quita tildes y mayúsculas y junta espacios', () => {
    expect(normalizar('  Marcus,  un HOMBRE de doce   años ')).toBe('marcus, un hombre de doce anos');
  });
});

describe('cumpleClaves', () => {
  it('cada clave es el principio de alguna palabra', () => {
    expect(cumpleClaves('Tomás acusó a Oberon de mentir', ['tomas', 'acus', 'oberon'])).toBe(true);
  });
  it('falla si falta una clave', () => {
    expect(cumpleClaves('Tomás acusó a Oberon', ['tomas', 'aurelia'])).toBe(false);
  });
  it('no vale una clave en mitad de una palabra', () => {
    expect(cumpleClaves('Desconfía del sacerdote', ['confia'])).toBe(false);
  });
});

describe('coincideProhibido', () => {
  it('busca el patrón en el texto normalizado', () => {
    expect(coincideProhibido('Marcus, un hombre de doce años', '(hombre|nino|chico) de doce anos')).toBe(true);
    expect(coincideProhibido('Marcus, doce años de uniforme', '(hombre|nino|chico) de doce anos')).toBe(false);
  });
});

describe('clasificarHecho', () => {
  const esperado = {
    hechosRequeridos: [{ claves: ['tomas', 'chaqueta'] }],
    hechosPermitidos: [{ claves: ['oberon', 'escalera'] }],
    patronesProhibidos: ['hermano oberon'],
  };
  it('un prohibido manda aunque también coincida con un requerido', () => {
    expect(clasificarHecho('Tomás dio su chaqueta a su hermano Oberon', esperado)).toBe('inventado');
  });
  it('requerido o permitido: verdadero', () => {
    expect(clasificarHecho('Tomás dio la chaqueta a Valentina', esperado)).toBe('verdadero');
    expect(clasificarHecho('Oberon subió la escalera', esperado)).toBe('verdadero');
  });
  it('lo demás: fuera', () => {
    expect(clasificarHecho('Ysolde escribió en su cuaderno', esperado)).toBe('fuera');
  });
});

describe('inventados y fuera de la lista', () => {
  it('devuelve los textos de cada clase', () => {
    const esperado = { hechosRequeridos: [{ claves: ['tomas'] }], patronesProhibidos: ['hermano oberon'] };
    const ex = conHechos('Tomás saludó', 'Aurelia y su hermano Oberon', 'Ysolde escribió');
    expect(inventados(ex, esperado)).toEqual(['Aurelia y su hermano Oberon']);
    expect(fueraDeLista(ex, esperado)).toEqual(['Ysolde escribió']);
  });
  it('sin listas no hay «fuera de la lista»', () => {
    const ex = conHechos('Ysolde escribió');
    expect(fueraDeLista(ex, { patronesProhibidos: ['x'] })).toEqual([]);
  });
});
