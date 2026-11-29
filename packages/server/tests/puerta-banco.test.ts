/** El banco de la puerta (no reservados) debe cumplir G9: una regresión del léxico falla en la suite. */

import { describe, expect, it } from 'vitest';
import { CASOS_PUERTA } from '../eval/puerta/casos.js';
import { G9_PRECISION, G9_SENSIBILIDAD, cargarMundos, cumpleG9, idsNoSeleccionados, medir, pasarBanco, seleccionarCasos } from '../eval/puerta/pasar.js';

describe('banco de la puerta (G9)', () => {
  it('los no reservados cumplen precisión y sensibilidad', async () => {
    const casos = seleccionarCasos(CASOS_PUERTA, { casos: null, reservados: false });
    expect(casos.length).toBeGreaterThan(200);
    const m = medir(pasarBanco(casos, await cargarMundos(casos.map((c) => c.mundo))));
    expect(m.total.precision ?? 1, 'precisión').toBeGreaterThanOrEqual(G9_PRECISION);
    expect(m.total.sensibilidad ?? 1, 'sensibilidad').toBeGreaterThanOrEqual(G9_SENSIBILIDAD);
    expect(cumpleG9(m)).toBe(true);
  });

  it('por defecto no entra ningún reservado', () => {
    expect(seleccionarCasos(CASOS_PUERTA, { casos: null, reservados: false }).some((c) => c.reservado)).toBe(false);
    expect(seleccionarCasos(CASOS_PUERTA, { casos: null, reservados: true }).every((c) => c.reservado)).toBe(true);
  });
});

describe('el selector del banco', () => {
  it('una selección vacía no cumple G9 y los ids que no entran se avisan', () => {
    const vacio = medir([]);
    expect(cumpleG9(vacio)).toBe(false);
    const elegidos = seleccionarCasos(CASOS_PUERTA, { casos: ['real-001', 'no-existe'], reservados: false });
    expect(idsNoSeleccionados(elegidos, ['real-001', 'no-existe'])).toEqual(['no-existe']);
    expect(idsNoSeleccionados(elegidos, null)).toEqual([]);
  });
});
