import { describe, expect, it } from 'vitest';
import { CALENDARIO_POR_DEFECTO as C } from '../src/engine/reloj.js';
import { describirCuando, diasEntre, fechasParaDirector, minutoDeIso, minutoRelativo } from '../src/engine/calendario.js';
import type { FechaDelMundo } from '@umbral/shared';
import type { FechaDePartida } from '../src/db/repos/fecha.js';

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
  it('sin_hora ya pasada se queda en hoy, sin inventar una hora', () => {
    const ahora = minutoDeIso(C, '2026-04-07T15:00');
    const r = minutoRelativo(C, ahora, 'hoy', 0, 'sin_hora');
    expect(r.minuto).toBe(ahora);
    expect(r.sinHora).toBe(true);
    const tarde = minutoDeIso(C, '2026-04-07T23:30');
    expect(minutoRelativo(C, tarde, 'hoy', 0, 'sin_hora').minuto).toBe(tarde);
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
  it('lo de hoy que ya pasó y no tiene hora es solo «hoy», sin coma colgando', () => {
    expect(describirCuando(C, HOY_10, m('2026-04-07T09:00'), true)).toBe('hoy');
  });
  it('ayer', () => {
    expect(describirCuando(C, m('2026-04-08T10:00'), m('2026-04-07T18:00'), false)).toBe('ayer');
  });
  it('con un calendario de nombres propios, «dentro de n días» usa sus nombres', () => {
    const propio = {
      ...C,
      diasSemana: ['Solis', 'Lunar', 'Marcial', 'Mercurial', 'Jovial', 'Venerial', 'Saturnal'],
      meses: ['Uno', 'Dos', 'Tres', 'Cuarto', 'Quinto', 'Sexto', 'Séptimo', 'Octavo', 'Noveno', 'Décimo', 'Undécimo', 'Duodécimo'],
    };
    // El 12 de abril de 2026 es domingo: el primer nombre de la lista.
    expect(describirCuando(propio, HOY_10, minutoDeIso(propio, '2026-04-12T12:00'), true))
      .toBe('dentro de 5 días (Solis 12 de Cuarto)');
  });
});

describe('diasEntre', () => {
  it('cuenta medianoches, no bloques de 24 horas', () => {
    expect(diasEntre(C, m0('2026-04-07T23:50'), m0('2026-04-08T00:10'))).toBe(1);
    expect(diasEntre(C, m0('2026-04-07T00:10'), m0('2026-04-07T23:50'))).toBe(0);
  });
});
function m0(iso: string) { return minutoDeIso(C, iso); }

describe('fechasParaDirector', () => {
  const AHORA = minutoDeIso(C, '2026-04-08T10:00');
  const delMundo = (id: string, cuando: string, publica: boolean): FechaDelMundo => ({
    id,
    titulo: `Fecha ${id}`,
    cuando,
    sinHora: false,
    publica,
    descripcion: '',
  });
  const dePartida = (titulo: string, cuando: string): FechaDePartida => ({
    id: titulo,
    historiaId: 'h',
    turnoId: 't',
    titulo,
    minuto: minutoDeIso(C, cuando),
    sinHora: false,
    quienes: [],
    cita: '',
  });

  it('una pública a 3 días entra, en palabras; una a 10 días no', () => {
    const r = fechasParaDirector(
      C,
      AHORA,
      [delMundo('a', '2026-04-11T18:00', true), delMundo('b', '2026-04-18T18:00', true)],
      [],
    );
    expect(r).toHaveLength(1);
    expect(r[0]!.origen).toBe('mundo');
    expect(r[0]!.secreta).toBe(false);
    expect(r[0]!.cuando).toContain('dentro de 3 días');
  });

  it('una secreta a 2 días no entra', () => {
    const r = fechasParaDirector(C, AHORA, [delMundo('s', '2026-04-10T18:00', false)], []);
    expect(r).toEqual([]);
  });

  it('una secreta el mismo día entra, marcada como secreta', () => {
    const r = fechasParaDirector(C, AHORA, [delMundo('s', '2026-04-08T20:00', false)], []);
    expect(r).toHaveLength(1);
    expect(r[0]!.secreta).toBe(true);
  });

  it('una secreta de ayer, a menos de 24 h, entra; de hace dos días no', () => {
    const entra = fechasParaDirector(C, AHORA, [delMundo('s', '2026-04-07T18:00', false)], []);
    expect(entra).toHaveLength(1);
    const noEntra = fechasParaDirector(C, AHORA, [delMundo('s', '2026-04-06T18:00', false)], []);
    expect(noEntra).toEqual([]);
  });

  it('una de la partida de ayer entra como «ayer»', () => {
    const r = fechasParaDirector(C, AHORA, [], [dePartida('Cita con Lía', '2026-04-07T18:00')]);
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({ titulo: 'Cita con Lía', cuando: 'ayer', origen: 'partida', secreta: false });
  });

  it('se ordenan por minuto y se quedan en 8', () => {
    const muchas = Array.from({ length: 10 }, (_, i) => dePartida(`F${i}`, `2026-04-1${i % 5}T1${i % 5}:00`));
    const r = fechasParaDirector(C, AHORA, [], muchas);
    expect(r).toHaveLength(8);
    const minutos = r.map((f) => muchas.find((m) => m.titulo === f.titulo)!.minuto);
    expect(minutos).toEqual([...minutos].sort((a, b) => a - b));
  });
});
