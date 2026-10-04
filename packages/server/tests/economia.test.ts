/**
 * La economía del registro. Si estas cifras se mueven, cambia el ritmo de
 * progreso de todas las partidas: es una decisión, no un detalle.
 */

import { describe, expect, it } from 'vitest';
import { SISTEMA_POR_DEFECTO } from '@umbral/shared';
import {
  cambioRelacion,
  letraAproximada,
  letraDe,
  rangoDe,
  subidaAtributo,
  subidaConocimiento,
} from '../src/engine/economia.js';

const BANDAS = SISTEMA_POR_DEFECTO.bandas;

describe('subidaAtributo, la tabla del spec', () => {
  it.each([
    [5, 0, 6],
    [8, 0, 10],
    [3, 60, 1],
    [8, 80, 1],
  ])('talento %i desde %i sube %i', (talento, valor, esperado) => {
    expect(subidaAtributo(talento, valor)).toBe(esperado);
  });

  it('al tocar techo deja de subir', () => {
    expect(subidaAtributo(3, 95)).toBe(0);
  });

  it('un talento 8 desde F acaba pasando a un talento 3 desde E-, en un número razonable de esfuerzos', () => {
    let prodigio = 0;
    let noble = 35;
    let esfuerzos = 0;
    while (prodigio <= noble && esfuerzos < 50) {
      prodigio += subidaAtributo(8, prodigio);
      noble += subidaAtributo(3, noble);
      esfuerzos++;
    }
    expect(prodigio).toBeGreaterThan(noble);
    expect(esfuerzos).toBeLessThanOrEqual(15);
  });

  it('repetir quinientas veces no acerca a nadie a 100', () => {
    let v = 0;
    for (let i = 0; i < 500; i++) v += subidaAtributo(10, v);
    expect(v).toBeLessThan(95);
  });

  it('el crecimiento es sublineal: cien esfuerzos tardíos dan menos que los diez primeros', () => {
    let v = 0;
    let primeros = 0;
    for (let i = 0; i < 10; i++) {
      const s = subidaAtributo(5, v);
      primeros += s;
      v += s;
    }
    for (let i = 10; i < 400; i++) v += subidaAtributo(5, v);
    const antes = v;
    for (let i = 0; i < 100; i++) v += subidaAtributo(5, v);
    expect(v - antes).toBeLessThan(primeros);
  });
});

describe('cambioRelacion', () => {
  it('ganarse a alguien indiferente es más rápido que a quien te odia', () => {
    expect(cambioRelacion(50, 'sube')).toBeGreaterThan(cambioRelacion(5, 'sube'));
  });

  it('una amistad muy sólida cuesta más de un desaire perderla', () => {
    expect(Math.abs(cambioRelacion(90, 'baja'))).toBeLessThan(
      Math.abs(cambioRelacion(30, 'baja')),
    );
  });

  it('siempre se mueve al menos uno, y con signo', () => {
    expect(cambioRelacion(2, 'sube')).toBeGreaterThanOrEqual(1);
    expect(cambioRelacion(98, 'baja')).toBeLessThanOrEqual(-1);
  });
});

describe('subidaConocimiento', () => {
  it('siempre suma algo hasta llegar a 100', () => {
    expect(subidaConocimiento(0)).toBeGreaterThan(0);
    expect(subidaConocimiento(97)).toBeGreaterThanOrEqual(1);
    expect(subidaConocimiento(100)).toBe(0);
  });
});

describe('las letras', () => {
  it.each([
    [0, 'F-'],
    [10, 'F'],
    [18, 'F+'],
    [21, 'E-'],
    [31, 'E+'],
    [50, 'D+'],
    [51, 'C-'],
    [100, 'SS+'],
  ])('%i es %s', (valor, letra) => {
    expect(letraDe(valor, BANDAS)).toBe(letra);
  });

  it('la aproximada es la letra sin signo', () => {
    expect(letraAproximada(18, BANDAS)).toBe('F');
    expect(letraAproximada(51, BANDAS)).toBe('C');
  });
});

describe('el rango se deriva', () => {
  it('por la media de atributos', () => {
    const sistema = {
      ...SISTEMA_POR_DEFECTO,
      rangos: {
        base: 'media' as const,
        escalones: [
          { nombre: 'Sin licencia', umbral: 0 },
          { nombre: 'Provisional', umbral: 30 },
        ],
      },
    };
    expect(rangoDe([20, 20, 20, 20], sistema)).toBe('Sin licencia');
    expect(rangoDe([30, 40, 20, 40], sistema)).toBe('Provisional');
  });

  it('o por el máximo, si el mundo premia destacar en una sola cosa', () => {
    const sistema = {
      ...SISTEMA_POR_DEFECTO,
      rangos: {
        base: 'maximo' as const,
        escalones: [
          { nombre: 'Pasajero', umbral: 0 },
          { nombre: 'Habitual', umbral: 40 },
        ],
      },
    };
    expect(rangoDe([10, 10, 45, 10], sistema)).toBe('Habitual');
  });

  it('sin atributos, el primer escalón', () => {
    expect(rangoDe([], SISTEMA_POR_DEFECTO)).toBe('Novato');
  });
});
