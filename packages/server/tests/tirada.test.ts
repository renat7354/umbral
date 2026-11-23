import { describe, expect, it } from 'vitest';
import { SISTEMA_POR_DEFECTO, TIRADA_POR_DEFECTO } from '@umbral/shared';
import { bandaIndice, indiceDeLetra, letraDe } from '../src/engine/economia.js';
import {
  mulberry32,
  resolverIntento,
  semillaDe,
  textoDeResultado,
  type IntentoSaneado,
} from '../src/engine/tirada.js';

const BANDAS = SISTEMA_POR_DEFECTO.bandas;
const CONFIG = { tirada: TIRADA_POR_DEFECTO, costesPorClave: {} };
const CTX = { oposicionEsPersonaje: false, inventario: [] as { objetoId: string; nombre: string }[] };
const intento = (extra: Partial<IntentoSaneado> = {}): IntentoSaneado => ({
  clave: 'fuerza',
  oposicion: 'Brann',
  acto: 'empujas la puerta',
  factores: [],
  ...extra,
});
const f = (n: number, aFavor = true, anula = false) =>
  Array.from({ length: n }, () => ({ tipo: 'preparacion' as const, aFavor, anula }));

/** Un valor que cae en el índice dado, buscándolo en todo el rango. */
const valorEnIndice = (i: number) => {
  for (let v = 0; v <= 100; v++) if (bandaIndice(v, BANDAS) === i) return v;
  throw new Error('sin valor');
};
/** Tira con el modificador fijo: el valor cae `mod` índices por encima de la dificultad. */
const tirar = (mod: number, semilla: number, extra: Partial<IntentoSaneado> = {}) => {
  const dif = 6;
  return resolverIntento(intento(extra), valorEnIndice(dif + mod), dif, 0, CONFIG, CTX, semilla, BANDAS);
};

describe('bandaIndice e indiceDeLetra', () => {
  it('usa la misma partición que letraDe en todo el rango', () => {
    for (let v = 0; v <= 100; v++) {
      expect(indiceDeLetra(letraDe(v, BANDAS), BANDAS)).toBe(bandaIndice(v, BANDAS));
    }
  });
  it('E- contra E da -1 y E- contra D+ da -5', () => {
    expect(indiceDeLetra('E-', BANDAS) - indiceDeLetra('E', BANDAS)).toBe(-1);
    expect(indiceDeLetra('E-', BANDAS) - indiceDeLetra('D+', BANDAS)).toBe(-5);
  });
  it('una letra que no existe lanza', () => {
    expect(() => indiceDeLetra('Z', BANDAS)).toThrow();
  });
});

describe('semilla y dados', () => {
  it('semillaDe es estable y cambia con otro turno', () => {
    expect(semillaDe('t1', 'fuerza')).toBe(semillaDe('t1', 'fuerza'));
    expect(semillaDe('t1', 'fuerza')).not.toBe(semillaDe('t2', 'fuerza'));
  });
  it('mulberry32 es determinista', () => {
    expect(mulberry32(7)()).toBe(mulberry32(7)());
  });
});

describe('distribución', () => {
  const contar = (mod: number) => {
    const c = { exito: 0, exito_con_coste: 0, fallo: 0 };
    for (let s = 0; s < 10000; s++) c[tirar(mod, s).resultado]++;
    const pct = { exito: c.exito / 100, coste: c.exito_con_coste / 100, fallo: c.fallo / 100 };
    console.log('distribución mod', mod, JSON.stringify(pct));
    return pct;
  };
  it('con 0: 16,7 / 41,7 / 41,7', () => {
    const p = contar(0);
    expect(Math.abs(p.exito - 16.7)).toBeLessThanOrEqual(1);
    expect(Math.abs(p.coste - 41.7)).toBeLessThanOrEqual(1);
    expect(Math.abs(p.fallo - 41.7)).toBeLessThanOrEqual(1);
  });
  it('con +1: éxito o con coste suma 72', () => {
    const p = contar(1);
    expect(Math.abs(p.exito + p.coste - 72)).toBeLessThanOrEqual(1);
  });
});

describe('las reglas', () => {
  it('el margen es determinista', () => {
    const a = tirar(5, 1);
    expect(a.resultado).toBe('exito');
    expect(a.dados).toBeNull();
    const b = tirar(-5, 1);
    expect(b.resultado).toBe('fallo');
    expect(b.dados).toBeNull();
  });
  it('la táctica que anula sube la base a -2 y con tres factores el techo es +1', () => {
    const dif = 10;
    const valor = valorEnIndice(4); // base -6
    const sin = resolverIntento(intento(), valor, dif, 0, CONFIG, CTX, 1, BANDAS);
    expect(sin.modificador).toBe(-6);
    const solo = resolverIntento(intento({ factores: f(1, true, true) }), valor, dif, 0, CONFIG, CTX, 1, BANDAS);
    expect(solo.modificador).toBe(-2 + 1);
    const tres = resolverIntento(
      intento({ factores: [...f(1, true, true), ...f(2)] }),
      valor,
      dif,
      0,
      CONFIG,
      CTX,
      1,
      BANDAS,
    );
    expect(tres.modificador).toBe(1);
  });
  it('los factores se acotan a ±3', () => {
    expect(tirar(0, 1, { factores: f(5) }).modificador).toBe(3);
    expect(tirar(0, 1, { factores: f(5, false) }).modificador).toBe(-3);
  });
  it('las condiciones restan fuera del tope', () => {
    const r = resolverIntento(intento({ factores: f(5) }), valorEnIndice(6), 6, 2, CONFIG, CTX, 1, BANDAS);
    expect(r.modificador).toBe(1);
  });
});

describe('costes', () => {
  const fallo = (cfg: typeof CONFIG = CONFIG, ctx = CTX, extra: Partial<IntentoSaneado> = {}) =>
    resolverIntento(intento(extra), valorEnIndice(0), 6, 0, cfg, ctx, 1, BANDAS);
  it('exito: ninguno', () => {
    expect(tirar(5, 1).costes).toEqual([]);
  });
  it('el de la tabla por clave y el default', () => {
    const cfg = {
      ...CONFIG,
      costesPorClave: {
        fuerza: {
          exitoConCoste: { tipo: 'magullado', turnos: 4, claves: ['fuerza', 'destreza'], resta: -2 },
          fallo: { tipo: 'roto', turnos: 5, claves: ['fuerza'], resta: -3 },
        },
      },
    };
    expect(fallo(cfg).costes).toEqual([
      { tipo: 'condicion', condicion: 'roto', turnos: 5, claves: ['fuerza'], resta: -3 },
    ]);
    expect(fallo().costes).toEqual([
      { tipo: 'condicion', condicion: 'herido', turnos: 3, claves: ['fuerza'], resta: -1 },
    ]);
    let medio;
    for (let s = 0; s < 200 && !medio; s++) {
      const r = tirar(0, s);
      if (r.resultado === 'exito_con_coste') medio = r;
    }
    expect(medio!.costes).toEqual([
      { tipo: 'condicion', condicion: 'cansado', turnos: 2, claves: ['fuerza'], resta: -1 },
    ]);
  });
  it('la relación solo con clave social y oponente personaje', () => {
    const social = { ...CONFIG, tirada: { ...TIRADA_POR_DEFECTO, clavesSociales: ['fuerza'] } };
    const pers = { ...CTX, oposicionEsPersonaje: true };
    expect(fallo(social, pers).costes).toContainEqual({ tipo: 'relacion', con: 'Brann' });
    expect(fallo(social, CTX).costes.some((c) => c.tipo === 'relacion')).toBe(false);
    expect(fallo(CONFIG, pers).costes.some((c) => c.tipo === 'relacion')).toBe(false);
  });
  it('el objeto sustituye a la condición en un fallo', () => {
    const ctx = { ...CTX, inventario: [{ objetoId: 'o1', nombre: 'La Llave Vieja' }] };
    const r = fallo(CONFIG, ctx, { acto: 'Fuerzas la cerradura con la llave vieja' });
    expect(r.costes).toEqual([{ tipo: 'objeto', objetoId: 'o1', nombre: 'La Llave Vieja' }]);
  });
});

describe('textoDeResultado', () => {
  const casos = [
    { resultado: 'exito' as const, modificador: 3, dados: null, costes: [] },
    {
      resultado: 'exito_con_coste' as const,
      modificador: 0,
      dados: [3, 4] as [number, number],
      costes: [{ tipo: 'condicion' as const, condicion: 'cansado', turnos: 2, claves: ['fuerza'], resta: -1 }],
    },
    {
      resultado: 'fallo' as const,
      modificador: -2,
      dados: [1, 2] as [number, number],
      costes: [
        { tipo: 'condicion' as const, condicion: 'herido', turnos: 3, claves: ['fuerza'], resta: -1 },
        { tipo: 'relacion' as const, con: 'Brann' },
      ],
    },
    {
      resultado: 'fallo' as const,
      modificador: -2,
      dados: [1, 2] as [number, number],
      costes: [{ tipo: 'objeto' as const, objetoId: 'o1', nombre: 'la llave' }],
    },
  ];
  it('habla en palabras y sin cifras', () => {
    for (const c of casos) {
      const t = textoDeResultado(c);
      expect(t).not.toMatch(/\d/);
      expect(t).not.toMatch(/\b[A-F][+-]?(?=\s|\.|,|$)/);
      expect(t.toLowerCase()).not.toContain('modificador');
      expect(t).not.toContain('Brann');
    }
    expect(textoDeResultado(casos[0]!)).toBe('Lo consigues.');
    expect(textoDeResultado(casos[1]!)).toBe('Lo consigues, pero te cuesta: quedas cansado.');
    expect(textoDeResultado(casos[2]!)).toContain('No lo consigues, y quedas herido');
    expect(textoDeResultado(casos[2]!)).toContain('se resiente');
    expect(textoDeResultado(casos[3]!)).toBe('No lo consigues, y pierdes la llave.');
  });
});
