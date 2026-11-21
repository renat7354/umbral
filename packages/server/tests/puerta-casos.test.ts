/** El banco de la puerta de salida: tamaño y forma (G9, punto 42 del diseño de E2). */

import { describe, expect, it } from 'vitest';
import { CASOS_PUERTA } from '../eval/puerta/casos.js';

describe('banco de la puerta', () => {
  const ajuste = CASOS_PUERTA.filter((c) => !c.reservado);
  const reservado = CASOS_PUERTA.filter((c) => c.reservado);
  const bloquear = (lista: typeof CASOS_PUERTA) =>
    lista.filter((c) => c.etiqueta === 'bloquear').length;

  it('tiene al menos 240 casos, 80 de ellos para bloquear', () => {
    expect(CASOS_PUERTA.length).toBeGreaterThanOrEqual(240);
    expect(bloquear(CASOS_PUERTA)).toBeGreaterThanOrEqual(80);
  });

  it('reserva al menos 60 casos, 20 de ellos para bloquear', () => {
    expect(reservado.length).toBeGreaterThanOrEqual(60);
    expect(bloquear(reservado)).toBeGreaterThanOrEqual(20);
    expect(ajuste.length).toBeGreaterThan(0);
  });

  it('no tiene ids repetidos, y todos los casos llevan motivo', () => {
    const ids = CASOS_PUERTA.map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const c of CASOS_PUERTA) expect(c.motivo.trim().length).toBeGreaterThan(0);
  });

  it('no usa U.A., cuyos estudiantes son menores', () => {
    expect(CASOS_PUERTA.some((c) => c.mundo === 'ua-el-asiento-vacio')).toBe(false);
  });

  it('cubre los sinónimos del acto, las cláusulas mezcladas y las presentaciones', () => {
    expect(CASOS_PUERTA.filter((c) => c.acto !== null).length).toBeGreaterThanOrEqual(20);
    expect(CASOS_PUERTA.filter((c) => c.presenta.length > 0).length).toBeGreaterThanOrEqual(10);
  });
});
