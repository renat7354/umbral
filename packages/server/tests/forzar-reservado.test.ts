/** «Íntimo» exige exactamente un personaje en escena aparte del protagonista (§7 del diseño). */

import { describe, expect, it } from 'vitest';
import { JUGADOR } from '@umbral/shared';
import { forzarReservado } from '../src/engine/postproceso.js';

describe('forzarReservado', () => {
  it('a solas con una persona, se queda íntimo', () => {
    expect(forzarReservado('intimo', ['valentina'])).toBe('intimo');
    expect(forzarReservado('intimo', ['valentina', JUGADOR])).toBe('intimo');
  });

  it('con un tercero delante, pasa a reservado', () => {
    expect(forzarReservado('intimo', ['valentina', 'haruto'])).toBe('reservado');
  });

  it('sin nadie más en escena, pasa a reservado', () => {
    expect(forzarReservado('intimo', [])).toBe('reservado');
  });

  it('no toca los demás alcances', () => {
    for (const a of ['publico', 'reservado', 'ninguno'] as const) {
      expect(forzarReservado(a, ['valentina', 'haruto'])).toBe(a);
    }
  });
});
