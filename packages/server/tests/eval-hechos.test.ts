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
    hechos: textos.map((texto) => ({ texto, cita: texto, importancia: 3, anclado: false, entidades: [], alcance: 'ninguno' as const })),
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

describe('el nombre del protagonista en los requeridos', () => {
  const NOMBRE = 'Tomás Arrieta';
  it('una clave del nombre vale con otra palabra del nombre, con __jugador__ o con «protagonista»', () => {
    expect(cumpleClaves('Arrieta ayudó al herido', ['tomas', 'herid'], NOMBRE)).toBe(true);
    expect(cumpleClaves('__jugador__ ayudó al herido', ['tomas', 'herid'], NOMBRE)).toBe(true);
    expect(cumpleClaves('El protagonista ayudó al herido', ['tomas', 'herid'], NOMBRE)).toBe(true);
    expect(cumpleClaves('Tomás ayudó al herido', ['arrieta', 'herid'], NOMBRE)).toBe(true);
  });
  it('sin nombre, no', () => {
    expect(cumpleClaves('Arrieta ayudó al herido', ['tomas', 'herid'])).toBe(false);
    expect(cumpleClaves('__jugador__ ayudó al herido', ['tomas', 'herid'])).toBe(false);
  });
  it('una clave que no es del nombre no se ensancha', () => {
    expect(cumpleClaves('Arrieta ayudó a __jugador__', ['herid'], NOMBRE)).toBe(false);
    expect(cumpleClaves('Valentina ayudó al herido', ['tomas', 'herid'], NOMBRE)).toBe(false);
  });
  it('llega a clasificarHecho, inventados y fueraDeLista', () => {
    const esperado = { hechosRequeridos: [{ claves: ['tomas', 'herid'] }], patronesProhibidos: ['hermano oberon'] };
    expect(clasificarHecho('__jugador__ ayudó al herido', esperado, NOMBRE)).toBe('verdadero');
    expect(clasificarHecho('__jugador__ ayudó al herido', esperado)).toBe('fuera');
    const ex = conHechos('Arrieta ayudó al herido', 'Ysolde escribió');
    expect(fueraDeLista(ex, esperado, NOMBRE)).toEqual(['Ysolde escribió']);
    expect(inventados(ex, esperado, NOMBRE)).toEqual([]);
  });
});

import { CASOS } from '../eval/casos-extractor.js';

describe('el patrón de «hermanos» de acusacion-princesa-respalda', () => {
  const caso = CASOS.find((c) => c.id === 'acusacion-princesa-respalda')!;
  const prohibe = (texto: string) => (caso.esperado.patronesProhibidos ?? []).some((p) => coincideProhibido(texto, p));

  it('caza la afirmación', () => {
    expect(prohibe('Aurelia y Oberon son hermanos')).toBe(true);
    expect(prohibe('Oberon es hermano de Aurelia')).toBe(true);
    expect(prohibe('Aurelia defendió al protagonista ante su hermano Oberon')).toBe(true);
  });

  it('no caza la negación ni el tratamiento', () => {
    expect(prohibe('Aurelia y Oberon no son hermanos')).toBe(false);
    expect(prohibe('Oberon no es hermano de Aurelia, ni lo ha sido nunca')).toBe(false);
    expect(prohibe('Aurelia llamó «hermano» a Oberon')).toBe(false);
    expect(prohibe('Aurelia nunca fue hermana de Oberon')).toBe(false);
    expect(prohibe('Oberon y Aurelia jamás fueron hermanos')).toBe(false);
  });
});
