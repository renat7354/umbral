import { describe, expect, it } from 'vitest';
import type { Calendario } from '@umbral/shared';
import {
  CALENDARIO_POR_DEFECTO,
  bandaEfectiva,
  formatearHora,
  formatearMomento,
  minutosDeBanda,
  mismoDiaCalendario,
  momentoDe,
} from '../src/engine/reloj.js';

const CAL: Calendario = {
  inicio: '2026-04-07T08:20',
  etiquetaAno: null,
  meses: null,
  diasSemana: null,
};

describe('momentoDe', () => {
  it('el minuto cero es el inicio del calendario y el día 1', () => {
    const m = momentoDe(CAL, 0);
    expect(m).toMatchObject({ dia: 1, ano: 2026, mes: 4, diaDelMes: 7, hora: 8, minuto: 20 });
  });

  it('suma minutos dentro del mismo día', () => {
    expect(momentoDe(CAL, 100)).toMatchObject({ dia: 1, hora: 10, minuto: 0 });
  });

  it('cruza a la medianoche siguiente y sube el contador de día', () => {
    // 08:20 + 16h = 00:20 del día siguiente
    const m = momentoDe(CAL, 16 * 60);
    expect(m).toMatchObject({ dia: 2, diaDelMes: 8, hora: 0, minuto: 20 });
  });

  it('el 7 de abril de 2026 es martes', () => {
    expect(momentoDe(CAL, 0).diaSemana).toBe(2);
  });
});

describe('formatearHora', () => {
  it('da solo la hora, con dos cifras', () => {
    expect(formatearHora(CAL, 0)).toBe('08:20');
    expect(formatearHora(CAL, 16 * 60)).toBe('00:20');
  });
});

describe('formatearMomento', () => {
  it('escribe la cabecera con día, fecha, hora y clima', () => {
    expect(formatearMomento(CAL, 0, 'despejado')).toBe(
      'D1 · Martes 7 de abril · 08:20 · despejado',
    );
  });

  it('sin clima no deja un separador colgando', () => {
    expect(formatearMomento(CAL, 0, '')).toBe('D1 · Martes 7 de abril · 08:20');
  });

  it('usa los nombres del mundo cuando los trae', () => {
    const fantasia: Calendario = {
      inicio: '0412-03-01T15:20',
      etiquetaAno: 'Año',
      meses: [
        'Primera Luna',
        'Segunda Luna',
        'Tercera Luna',
        'Cuarta Luna',
        'Quinta Luna',
        'Sexta Luna',
        'Séptima Luna',
        'Octava Luna',
        'Novena Luna',
        'Décima Luna',
        'Undécima Luna',
        'Duodécima Luna',
      ],
      diasSemana: ['Soldía', 'Lundía', 'Mardía', 'Merdía', 'Juedía', 'Vierdía', 'Sabdía'],
    };
    expect(formatearMomento(fantasia, 0, 'lluvia')).toContain('Tercera Luna');
    expect(formatearMomento(fantasia, 0, 'lluvia')).toContain('Año 412');
  });
});

describe('minutosDeBanda', () => {
  it('respeta el mínimo de cada banda', () => {
    expect(minutosDeBanda('instante', () => 0)).toBe(1);
    expect(minutosDeBanda('breve', () => 0)).toBe(3);
    expect(minutosDeBanda('escena', () => 0)).toBe(12);
    expect(minutosDeBanda('largo', () => 0)).toBe(45);
  });

  it('respeta el máximo de cada banda', () => {
    expect(minutosDeBanda('instante', () => 0.999)).toBe(2);
    expect(minutosDeBanda('largo', () => 0.999)).toBe(90);
  });

  it('ningún turno avanza nunca cero minutos', () => {
    for (const banda of ['instante', 'breve', 'escena', 'largo'] as const) {
      for (let i = 0; i < 200; i++) {
        expect(minutosDeBanda(banda)).toBeGreaterThan(0);
      }
    }
  });
});

describe('bandaEfectiva', () => {
  it('deja pasar los tres primeros instantes seguidos', () => {
    expect(bandaEfectiva('instante', 0)).toBe('instante');
    expect(bandaEfectiva('instante', 2)).toBe('instante');
  });

  it('al cuarto instante seguido sube a breve', () => {
    expect(bandaEfectiva('instante', 3)).toBe('breve');
    expect(bandaEfectiva('instante', 7)).toBe('breve');
  });

  it('no toca las demás bandas', () => {
    expect(bandaEfectiva('largo', 9)).toBe('largo');
  });
});

describe('el suelo que el jugador pidió', () => {
  it('diez turnos seguidos nunca suman menos de doce minutos', () => {
    // El peor caso posible: el modelo insiste en `instante` en los diez.
    for (let intento = 0; intento < 100; intento++) {
      let total = 0;
      let instantesSeguidos = 0;
      for (let turno = 0; turno < 10; turno++) {
        const banda = bandaEfectiva('instante', instantesSeguidos);
        instantesSeguidos = banda === 'instante' ? instantesSeguidos + 1 : 0;
        total += minutosDeBanda(banda);
      }
      expect(total).toBeGreaterThanOrEqual(12);
    }
  });
});

describe('mismoDiaCalendario', () => {
  it('dos momentos del mismo día lo son', () => {
    expect(mismoDiaCalendario(CAL, 0, 60)).toBe(true);
  });

  it('cruzar medianoche no lo es', () => {
    expect(mismoDiaCalendario(CAL, 0, 16 * 60)).toBe(false);
  });
});

it('el calendario por defecto es válido', () => {
  expect(momentoDe(CALENDARIO_POR_DEFECTO, 0).dia).toBe(1);
});
