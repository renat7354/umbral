import { describe, expect, it } from 'vitest';
import { costeUsd, precioDe } from '../src/llm/precios.js';

describe('precios', () => {
  it('busca por id exacto y por el prefijo más largo', () => {
    expect(precioDe('claude-sonnet-5')).toEqual({ entrada: 2, salida: 10 });
    expect(precioDe('claude-haiku-4-5-20251001')).toEqual({ entrada: 1, salida: 5 });
    expect(precioDe('claude-opus-5-5')).toEqual({ entrada: 4, salida: 20 });
    expect(precioDe('claude-opus-5')).toEqual({ entrada: 5, salida: 25 });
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

  it('un modelo sin precio devuelve null en vez de inventar', () => {
    expect(costeUsd('simulado', { entrada: 10, salida: 10, cacheados: 0, escrituraCache: 0 })).toBeNull();
  });
});
