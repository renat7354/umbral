import { describe, expect, it } from 'vitest';
import { altRetrato } from '../src/componentes/Retrato.js';
import { urlRetrato } from '../src/lib/api.js';

describe('retrato', () => {
  it('el alt lleva el nombre y la emoción en palabras', () => {
    expect(altRetrato('Valentina', 'alegria')).toBe('Valentina, alegre');
    expect(altRetrato('Valentina', 'combate')).toBe('Valentina, en combate');
  });
  it('una variante desconocida deja solo el nombre', () => {
    expect(altRetrato('Valentina', 'rara')).toBe('Valentina');
  });
  it('la url usa el alias y la variante', () => {
    expect(urlRetrato('h1', 'a1', 'neutral')).toBe('/api/historias/h1/retratos/a1/neutral');
  });
});
