import { describe, expect, it } from 'vitest';
import { costeUsd, precioDe } from '../src/llm/precios.js';

describe('precios', () => {
  it('busca por id exacto y por el prefijo más largo', () => {
    expect(precioDe('claude-sonnet-5')).toEqual({ entrada: 2, salida: 10, lecturaCache: 0.1 });
    expect(precioDe('claude-haiku-4-5-20251001')).toEqual({ entrada: 1, salida: 5, lecturaCache: 0.1 });
    expect(precioDe('claude-opus-5-5')).toEqual({ entrada: 4, salida: 20, lecturaCache: 0.05 });
    expect(precioDe('claude-opus-5')).toEqual({ entrada: 5, salida: 25, lecturaCache: 0.1 });
  });

  it('cobra la lectura de caché al 10 % y la escritura al 125 %', () => {
    // 1M entrada × 2 + 1M lectura × 0,2 + 1M escritura × 2,5 + 0,1M salida × 10 = 5,7
    expect(
      costeUsd('claude-sonnet-5', {
        entrada: 1_000_000,
        cacheados: 1_000_000,
        escrituraCache: 1_000_000,
        salida: 100_000,
      }),
    ).toBeCloseTo(5.7);
  });

  it('una imagen de Gemini (unos 1290 tokens de salida) cuesta unos 0,065 USD', () => {
    const c = costeUsd('gemini-3.1-flash-image', { entrada: 0, salida: 1290, cacheados: 0, escrituraCache: 0 });
    expect(c).toBeGreaterThan(0.06);
    expect(c).toBeLessThan(0.07);
  });

  it('la lectura de caché cuesta distinto según el modelo', () => {
    const uso = { entrada: 0, salida: 0, cacheados: 1_000_000, escrituraCache: 0 };
    expect(costeUsd('claude-opus-5-5', uso)).toBeCloseTo(0.2);
    expect(costeUsd('claude-opus-5', uso)).toBeCloseTo(0.5);
    expect(costeUsd('claude-sonnet-5-5', uso)).toBeCloseTo(0.1);
  });

  it('un modelo sin precio devuelve null en vez de inventar', () => {
    expect(costeUsd('simulado', { entrada: 10, salida: 10, cacheados: 0, escrituraCache: 0 })).toBeNull();
  });
});
