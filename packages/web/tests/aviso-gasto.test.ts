import { describe, expect, it } from 'vitest';
import {
  AVISOS_VACIOS,
  UMBRALES_POR_DEFECTO,
  decidirAviso,
  formatoUsd,
  guardarVistos,
  leerVistos,
  umbralesDe,
  CLAVE_ALMACEN,
} from '../src/lib/aviso-gasto.js';

const U = UMBRALES_POR_DEFECTO;
const dia1 = new Date(2026, 10, 30, 21, 0); // 30 nov, hora local
const dia2 = new Date(2026, 11, 1, 9, 0); // 1 dic: otro día y otro mes

describe('decidirAviso', () => {
  it('por debajo de los umbrales no avisa', () => {
    const d = decidirAviso({ hoyUsd: 1.5, mesUsd: 10 }, AVISOS_VACIOS, U, dia1);
    expect(d.mensaje).toBeNull();
    expect(d.vistos.dia).toEqual({ clave: '2026-11-30', usd: 1.5, avisado: false });
    expect(d.vistos.mes).toEqual({ clave: '2026-11', usd: 10, avisado: false });
  });

  it('CUJ 6: al pasar de 2 USD en el día avisa una vez', () => {
    const a = decidirAviso({ hoyUsd: 1.9, mesUsd: 10 }, AVISOS_VACIOS, U, dia1);
    const b = decidirAviso({ hoyUsd: 2.03, mesUsd: 10.13 }, a.vistos, U, dia1);
    expect(b.mensaje).toBe('Hoy llevas 2,03 USD');
    const c = decidirAviso({ hoyUsd: 2.4, mesUsd: 10.5 }, b.vistos, U, dia1);
    expect(c.mensaje).toBeNull();
  });

  it('el umbral del mes avisa una vez al mes', () => {
    const a = decidirAviso({ hoyUsd: 0.5, mesUsd: 30.1 }, AVISOS_VACIOS, U, dia1);
    expect(a.mensaje).toBe('Este mes llevas 30,10 USD');
    const b = decidirAviso({ hoyUsd: 0.9, mesUsd: 30.5 }, a.vistos, U, dia1);
    expect(b.mensaje).toBeNull();
  });

  it('los dos a la vez salen en una sola línea', () => {
    const d = decidirAviso({ hoyUsd: 2.03, mesUsd: 30.4 }, AVISOS_VACIOS, U, dia1);
    expect(d.mensaje).toBe('Hoy llevas 2,03 USD · este mes, 30,40 USD');
  });

  it('un día nuevo vuelve a avisar del día, y un mes nuevo del mes', () => {
    const a = decidirAviso({ hoyUsd: 2.5, mesUsd: 31 }, AVISOS_VACIOS, U, dia1);
    expect(a.mensaje).not.toBeNull();
    const b = decidirAviso({ hoyUsd: 2.1, mesUsd: 2.1 }, a.vistos, U, dia2);
    expect(b.mensaje).toBe('Hoy llevas 2,10 USD');
  });

  it('si el gasto baja, el servidor ya cambió de periodo aunque la fecha del cliente no', () => {
    const a = decidirAviso({ hoyUsd: 2.5, mesUsd: 12 }, AVISOS_VACIOS, U, dia1);
    const b = decidirAviso({ hoyUsd: 0.2, mesUsd: 12.2 }, a.vistos, U, dia1);
    expect(b.mensaje).toBeNull();
    expect(b.vistos.dia?.avisado).toBe(false);
    const c = decidirAviso({ hoyUsd: 2.2, mesUsd: 14.2 }, b.vistos, U, dia1);
    expect(c.mensaje).toBe('Hoy llevas 2,20 USD');
  });

  it('justo en el umbral avisa', () => {
    expect(decidirAviso({ hoyUsd: 2, mesUsd: 5 }, AVISOS_VACIOS, U, dia1).mensaje).toBe('Hoy llevas 2,00 USD');
  });
});

describe('formatoUsd', () => {
  it('coma decimal y dos decimales', () => {
    expect(formatoUsd(2.034)).toBe('2,03 USD');
    expect(formatoUsd(30)).toBe('30,00 USD');
  });
});

describe('umbralesDe', () => {
  it('por defecto 2 y 30', () => {
    expect(umbralesDe({})).toEqual({ diaUsd: 2, mesUsd: 30 });
  });
  it('lee las variables de Vite y descarta lo que no es un número positivo', () => {
    expect(umbralesDe({ VITE_AVISO_DIA_USD: '0.5', VITE_AVISO_MES_USD: 'nada' })).toEqual({ diaUsd: 0.5, mesUsd: 30 });
    expect(umbralesDe({ VITE_AVISO_DIA_USD: '-1' })).toEqual({ diaUsd: 2, mesUsd: 30 });
  });
});

describe('el almacén', () => {
  it('sin almacén o con basura, vacío; y guardar no lanza aunque el almacén falle', () => {
    expect(leerVistos(null)).toEqual(AVISOS_VACIOS);
    expect(leerVistos({ getItem: () => '{roto' })).toEqual(AVISOS_VACIOS);
    expect(leerVistos({ getItem: () => { throw new Error('bloqueado'); } })).toEqual(AVISOS_VACIOS);
    expect(() => guardarVistos({ setItem: () => { throw new Error('lleno'); } }, AVISOS_VACIOS)).not.toThrow();
  });
  it('lo guardado se lee igual', () => {
    const mapa = new Map<string, string>();
    const almacen = { getItem: (k: string) => mapa.get(k) ?? null, setItem: (k: string, v: string) => void mapa.set(k, v) };
    const v = decidirAviso({ hoyUsd: 2.5, mesUsd: 3 }, AVISOS_VACIOS, U, dia1).vistos;
    guardarVistos(almacen, v);
    expect(mapa.has(CLAVE_ALMACEN)).toBe(true);
    expect(leerVistos(almacen)).toEqual(v);
  });
  it('una forma que no casa se descarta', () => {
    expect(leerVistos({ getItem: () => JSON.stringify({ dia: { clave: 1 }, mes: null }) })).toEqual(AVISOS_VACIOS);
  });
});
