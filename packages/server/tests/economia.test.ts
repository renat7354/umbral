/**
 * La economía del registro. Si estas cifras se mueven, cambia el ritmo de
 * progreso de todas las partidas: es una decisión, no un detalle.
 */

import { describe, expect, it } from 'vitest';
import { NIVELES_RELACION_POR_DEFECTO, SISTEMA_POR_DEFECTO } from '@umbral/shared';
import {
  cambioRelacion,
  medioPasoRelacion,
  letraAproximada,
  letraDe,
  nivelDeRelacion,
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

  it('es rápida en la zona media y lenta cerca del extremo: nada de bola de nieve', () => {
    expect(cambioRelacion(50, 'sube')).toBe(4);
    expect(cambioRelacion(90, 'sube')).toBe(1);
    expect(cambioRelacion(90, 'sube')).toBeLessThan(cambioRelacion(70, 'sube'));
  });

  it('de desconocido a vínculo hacen falta una decena larga de momentos', () => {
    let v = 50;
    let momentos = 0;
    while (v < 85) {
      v += cambioRelacion(v, 'sube');
      momentos++;
    }
    expect(momentos).toBeGreaterThanOrEqual(9);
    expect(momentos).toBeLessThanOrEqual(16);
  });

  it('un momento grave cuenta el doble, en las dos direcciones', () => {
    expect(cambioRelacion(50, 'baja', 'grave')).toBe(-8);
    expect(cambioRelacion(50, 'sube', 'grave')).toBe(2 * cambioRelacion(50, 'sube'));
    expect(cambioRelacion(90, 'sube', 'grave')).toBe(2);
  });

  it('una humillación pública lleva a un neutral al recelo; un desaire, no', () => {
    // 50 → 42 → 34: dos momentos graves y ya cae por debajo de Cordial.
    let grave = 50;
    for (let i = 0; i < 2; i++) grave += cambioRelacion(grave, 'baja', 'grave');
    expect(grave).toBeLessThanOrEqual(34);
    let leve = 50;
    for (let i = 0; i < 2; i++) leve += cambioRelacion(leve, 'baja');
    expect(leve).toBeGreaterThan(34);
  });

  it('siempre se mueve al menos uno, y con signo', () => {
    expect(cambioRelacion(2, 'sube')).toBeGreaterThanOrEqual(1);
    expect(cambioRelacion(98, 'baja')).toBeLessThanOrEqual(-1);
  });
});

describe('nivelDeRelacion', () => {
  it.each([
    [0, 'Enemistad'],
    [14, 'Enemistad'],
    [15, 'Recelo'],
    [50, 'Cordial'],
    [55, 'Simpatía'],
    [70, 'Confianza'],
    [85, 'Vínculo'],
    [100, 'Vínculo'],
  ])('%i es %s', (valor, nombre) => {
    expect(nivelDeRelacion(valor, SISTEMA_POR_DEFECTO).nombre).toBe(nombre);
  });

  it('un mundo puede renombrarlos', () => {
    const sistema = {
      ...SISTEMA_POR_DEFECTO,
      nivelesRelacion: [
        { hasta: 50, nombre: 'Extraño', trato: 'x' },
        { hasta: 100, nombre: 'Compañero', trato: 'y' },
      ],
    };
    expect(nivelDeRelacion(60, sistema).nombre).toBe('Compañero');
  });

  // La regla dura de U.A.: los niveles miden cercanía. Si alguno hablara de
  // romance, entraría en mundos donde está prohibido.
  it('ningún nivel por defecto habla de romance', () => {
    for (const n of NIVELES_RELACION_POR_DEFECTO) {
      expect(`${n.nombre} ${n.trato}`).not.toMatch(/amor|amante|pareja|romance|enamor|novi[oa]|beso/i);
    }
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

describe('medioPasoRelacion', () => {
  it('es la mitad de presenciarlo, y al menos uno', () => {
    expect(medioPasoRelacion(50, 'baja')).toBe(-2);
    expect(medioPasoRelacion(95, 'sube')).toBe(1);
  });
  it('nunca pasa de lo que mueve presenciarlo', () => {
    for (let v = 0; v <= 100; v++) {
      for (const r of ['sube', 'baja'] as const) {
        const medio = medioPasoRelacion(v, r);
        expect(Math.abs(medio)).toBeLessThanOrEqual(Math.abs(cambioRelacion(v, r)));
        expect(Math.sign(medio)).toBe(Math.sign(cambioRelacion(v, r)));
      }
    }
  });
});
