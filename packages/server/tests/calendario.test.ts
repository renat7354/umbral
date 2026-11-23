import { describe, expect, it } from 'vitest';
import { CALENDARIO_POR_DEFECTO as C } from '../src/engine/reloj.js';
import { describirCuando, diasEntre, minutoDeIso, minutoRelativo } from '../src/engine/calendario.js';

// El calendario por defecto empieza el martes 7 de abril a las 08:20: el minuto 0.
const HOY_10 = 100; // 10:00 del día 1

describe('minutoDeIso', () => {
  it('cuenta los minutos desde el inicio del calendario', () => {
    expect(minutoDeIso(C, '2026-04-07T08:20')).toBe(0);
    expect(minutoDeIso(C, '2026-04-08T09:20')).toBe(25 * 60);
  });
  it('rechaza una fecha mal escrita', () => {
    expect(() => minutoDeIso(C, '8 de abril')).toThrow();
  });
});

describe('minutoRelativo', () => {
  it('mañana por la tarde son las 17:00 del día siguiente', () => {
    const { minuto, sinHora } = minutoRelativo(C, HOY_10, 'manana', 0, 'tarde');
    expect(minuto).toBe(minutoDeIso(C, '2026-04-08T17:00'));
    expect(sinHora).toBe(false);
  });
  it('en_dias usa los días, y sin_hora deja el mediodía marcado como sin hora', () => {
    const r = minutoRelativo(C, HOY_10, 'en_dias', 3, 'sin_hora');
    expect(r.minuto).toBe(minutoDeIso(C, '2026-04-10T12:00'));
    expect(r.sinHora).toBe(true);
  });
  it('hoy con una franja que ya pasó cae dentro de un rato, no en el pasado', () => {
    const r = minutoRelativo(C, minutoDeIso(C, '2026-04-07T23:30'), 'hoy', 0, 'noche');
    expect(r.minuto).toBe(minutoDeIso(C, '2026-04-08T00:30'));
  });
  it('en_dias acota los días entre 3 y 60', () => {
    expect(minutoRelativo(C, HOY_10, 'en_dias', 1, 'manana').minuto).toBe(minutoDeIso(C, '2026-04-10T09:00'));
    expect(minutoRelativo(C, HOY_10, 'en_dias', 400, 'manana').minuto).toBe(minutoDeIso(C, '2026-06-06T09:00'));
  });
});

describe('describirCuando', () => {
  const m = (iso: string) => minutoDeIso(C, iso);
  it('hoy, mañana, pasado mañana y dentro de n días', () => {
    expect(describirCuando(C, HOY_10, m('2026-04-07T18:00'), false)).toBe('hoy a las 18:00');
    expect(describirCuando(C, HOY_10, m('2026-04-08T09:00'), false)).toBe('mañana a las 09:00');
    expect(describirCuando(C, HOY_10, m('2026-04-09T12:00'), true)).toBe('pasado mañana');
    expect(describirCuando(C, HOY_10, m('2026-04-12T12:00'), true)).toBe('dentro de 5 días (Domingo 12 de abril)');
  });
  it('lo que ya pasó', () => {
    expect(describirCuando(C, HOY_10, m('2026-04-07T09:00'), false)).toBe('hoy, a las 09:00 (ya pasó la hora)');
    expect(describirCuando(C, m('2026-04-09T10:00'), m('2026-04-07T18:00'), false)).toBe('hace 2 días');
  });
});

describe('diasEntre', () => {
  it('cuenta medianoches, no bloques de 24 horas', () => {
    expect(diasEntre(C, m0('2026-04-07T23:50'), m0('2026-04-08T00:10'))).toBe(1);
    expect(diasEntre(C, m0('2026-04-07T00:10'), m0('2026-04-07T23:50'))).toBe(0);
  });
});
function m0(iso: string) { return minutoDeIso(C, iso); }
