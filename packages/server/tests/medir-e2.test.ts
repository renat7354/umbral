/** Las medidas de F6. Puras: sin modelo ni base de datos. */

import { describe, expect, it } from 'vitest';
import {
  normalizar,
  palabras,
  SEGUNDA_A_LEMA,
  PRIMERA_POR_LEMA,
  TENTATIVA,
  VERBOS_MENTE,
  VERBOS_VOLUNTAD,
} from '../eval/medir/lexico.js';

describe('léxico mínimo', () => {
  it('normaliza tildes, mayúsculas y signos', () => {
    expect(normalizar('¡Respondió, Ysolde!')).toBe('respondio ysolde');
    expect(palabras('—Te LEVANTAS y te vas.')).toEqual(['te', 'levantas', 'y', 'te', 'vas']);
  });

  it('tiene al menos 30 verbos de voluntad, 10 de mente y 12 de tentativa', () => {
    expect(VERBOS_VOLUNTAD.length).toBeGreaterThanOrEqual(30);
    expect(VERBOS_MENTE.length).toBeGreaterThanOrEqual(10);
    expect(TENTATIVA.length).toBeGreaterThanOrEqual(12);
  });

  it('cada forma de segunda persona lleva a su lema, y el lema a sus formas de primera', () => {
    expect(SEGUNDA_A_LEMA.get('dices')).toBe('decir');
    expect(PRIMERA_POR_LEMA.get('decir')).toContain('digo');
    expect(SEGUNDA_A_LEMA.get('decides')).toBe('decidir');
  });

  it('no repite ninguna forma de segunda persona entre lemas', () => {
    const todas = [...VERBOS_VOLUNTAD, ...VERBOS_MENTE].flatMap((v) => v.segunda);
    expect(new Set(todas).size).toBe(todas.length);
  });
});
