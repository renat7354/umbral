import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '../src/db/client.js';
import { HISTORIA_ID, TURNO_RAIZ, sembrar } from './ayuda.js';
import { guardarTurno } from '../src/db/repos/turno.js';
import { gastoEntre, registrarLlamada, resumenPorPaso } from '../src/db/repos/llamada.js';

import { formatearResumen, leerArgumentos } from '../src/coste-texto.js';
let db: Db;
beforeEach(async () => {
  ({ db } = await sembrar());
});
afterEach(async () => {
  await db.cerrar();
});

async function turno(id: string, indice: number, memoria: 'ok' | 'perdida' | null) {
  await guardarTurno(db, {
    id, historiaId: HISTORIA_ID, padreId: TURNO_RAIZ, indice, entradaJugador: 'x', prosa: 'y',
    decisionDirector: null, notaDelJugador: null, coste: null, escenaId: null, sugerencias: [],
    memoria, lugarFinal: null, creadoEn: new Date().toISOString(),
  });
}

const fila = (turnoId: string | null, paso: 'director' | 'extractor' | 'fichas', extra: Partial<Parameters<typeof registrarLlamada>[1]> = {}) =>
  registrarLlamada(db, {
    historiaId: HISTORIA_ID, turnoId, paso, modelo: 'claude-sonnet-5', intento: 1, repeticion: false,
    ok: true, motivoError: null, entrada: 1_000_000, salida: 0, cacheLectura: 0, cacheEscritura: 0, ms: 10,
    ...extra,
  });

describe('resumenPorPaso', () => {
  it('cuenta solo los turnos con filas, separa reintentos y repeticiones y calcula la media', async () => {
    await turno('t1', 1, 'ok');
    await turno('t2', 2, 'perdida');
    await turno('t-viejo', 3, 'ok'); // sin filas: anterior a E0, fuera del alcance
    await fila('t1', 'director'); // 2 USD
    await fila(null, 'fichas'); // 2 USD, sin turno, entre la primera y la última fila del alcance
    await fila('t2', 'extractor', { intento: 2 }); // 2 USD, reintento
    await fila('t2', 'extractor', { repeticion: true }); // 2 USD, repetición

    const r = await resumenPorPaso(db, {});
    expect(r.turnos).toBe(2);
    expect(r.mediaPorTurnoUsd).toBeCloseTo(3); // 6 USD con turno / 2 turnos
    expect(r.totalUsd).toBeCloseTo(8);
    const extractor = r.porPaso.find((p) => p.paso === 'extractor')!;
    expect([extractor.llamadas, extractor.reintentos, extractor.repeticiones]).toEqual([2, 1, 1]);
    expect([extractor.usdReintentos, extractor.usdRepeticiones]).toEqual([2, 2]);
    const director = r.porPaso.find((p) => p.paso === 'director')!;
    expect([director.usdReintentos, director.usdRepeticiones]).toEqual([0, 0]);
    expect(r.memoriaPerdida).toEqual({ n: 1, pct: 50 });
    expect(r.sinTerminar.n).toBe(0);
    expect(r.turnosDiariosCon50).toBe(0); // floor(50/30/3)
  });

  it('cuenta los turnos sin terminar y avisa de modelos sin precio', async () => {
    await turno('t1', 1, null);
    await fila('t1', 'director', { modelo: 'simulado' });
    const r = await resumenPorPaso(db, {});
    expect(r.sinTerminar).toEqual({ n: 1, pct: 100 });
    expect(r.modelosSinPrecio).toEqual(['simulado']);
  });

  it('ultimosTurnos se queda con los N más recientes', async () => {
    await turno('t1', 1, 'ok');
    await fila('t1', 'director');
    await new Promise((r) => setTimeout(r, 5));
    await turno('t2', 2, 'ok');
    await fila('t2', 'director', { entrada: 2_000_000 });
    const r = await resumenPorPaso(db, { ultimosTurnos: 1 });
    expect(r.turnos).toBe(1);
    expect(r.mediaPorTurnoUsd).toBeCloseTo(4);
  });

  it('la ventana suma todas las filas entre desde y hasta', async () => {
    const antes = new Date(Date.now() - 1000).toISOString();
    await fila(null, 'fichas');
    await fila(null, 'fichas');
    const despues = new Date(Date.now() + 1000).toISOString();
    expect(await gastoEntre(db, antes, despues)).toEqual({ usd: 4, llamadas: 2 });
    const r = await resumenPorPaso(db, { desde: antes, hasta: despues });
    expect(r.ventana).toEqual({ desde: antes, hasta: despues, usd: 4, llamadas: 2 });
  });
});

describe('npm run coste', () => {
  it('lee --turnos, --historia, --desde y --hasta', () => {
    expect(leerArgumentos(['--turnos', '30', '--desde', '2026-11-18T10:00:00Z', '--hasta', '2026-11-18T12:00:00Z'])).toEqual({
      ultimosTurnos: 30, desde: '2026-11-18T10:00:00Z', hasta: '2026-11-18T12:00:00Z',
    });
  });

  it('el texto muestra la media, la ventana, los turnos diarios y los avisos', () => {
    const texto = formatearResumen({
      alcance: { historiaId: null, ultimosTurnos: 30 }, turnos: 30,
      porPaso: [{ paso: 'narrador', llamadas: 30, reintentos: 1, repeticiones: 1, entrada: 1, salida: 2, cacheLectura: 3, cacheEscritura: 4, usd: 2, usdReintentos: 0.5, usdRepeticiones: 0.25 }],
      totalUsd: 3.6, mediaPorTurnoUsd: 0.12,
      ventana: { desde: 'A', hasta: 'B', usd: 3.61, llamadas: 150 },
      hoyUsd: 3.6, mesUsd: 10, turnosDiariosCon50: 13,
      memoriaPerdida: { n: 1, pct: 3 }, sinTerminar: { n: 0, pct: 0 }, modelosSinPrecio: ['simulado'],
    });
    expect(texto).toContain('0,12');
    expect(texto).toContain('Total registrado entre A y B');
    expect(texto).toContain('13');
    expect(texto).toContain('simulado');
    expect(texto).toMatch(/memoria perdida.*1/i);
    expect(texto).toMatch(/Reintentos: 0,5\d* USD · repeticiones: 0,25\d* USD/);
  });

  it('rechaza --turnos que no sea un entero positivo', () => {
    expect(() => leerArgumentos(['--turnos', 'abc'])).toThrow(/--turnos/);
    expect(() => leerArgumentos(['--turnos', '-3'])).toThrow(/--turnos/);
    expect(() => leerArgumentos(['--turnos', '2.5'])).toThrow(/--turnos/);
    expect(() => leerArgumentos(['--turnos', '0'])).toThrow(/--turnos/);
  });

  it('rechaza fechas sin desfase y da un ejemplo', () => {
    expect(() => leerArgumentos(['--desde', '2026-11-18T10:00:00'])).toThrow(/2026-11-18T10:00:00Z/);
    expect(() => leerArgumentos(['--hasta', 'ayer'])).toThrow(/--hasta/);
    expect(leerArgumentos(['--desde', '2026-11-18T10:00:00+01:00']).desde).toBe('2026-11-18T10:00:00+01:00');
  });
});
