/** El banco de la puerta (no reservados) debe cumplir G9: una regresión del léxico falla en la suite. */

import { describe, expect, it } from 'vitest';
import { CASOS_PUERTA } from '../eval/puerta/casos.js';
import {
  G9_PRECISION,
  G9_SENSIBILIDAD,
  aplicarVeredictos,
  cargarMundos,
  cumpleG9,
  idsNoSeleccionados,
  juzgarRechazos,
  medir,
  pasarBanco,
  resumenJuez,
  seleccionarCasos,
  type Resultado,
} from '../eval/puerta/pasar.js';
import type { CasoPuerta } from '../eval/puerta/tipos.js';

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

describe('el juez en el banco', () => {
  const caso = (id: string): CasoPuerta =>
    ({ id, etiqueta: 'bloquear', entrada: 'x', acto: null, frase: 'f', motivo: 'm', mundo: 'w' }) as unknown as CasoPuerta;
  const rechazo = (id: string, regla: 'R1' | 'R2'): Resultado => ({ caso: caso(id), dijo: 'bloquear', regla, motivo: 'mot' });
  type V = 'decide' | 'ejecuta' | null;

  it('absuelve R1 con ejecuta o con fallo, confirma con decide y no toca R2', () => {
    const rs = [rechazo('a', 'R1'), rechazo('b', 'R1'), rechazo('c', 'R1'), rechazo('d', 'R2'), rechazo('e', 'R1')];
    const v = new Map<string, V>([['a', 'ejecuta'], ['b', 'decide'], ['c', null], ['d', 'ejecuta']]);
    const out = aplicarVeredictos(rs, v);
    expect(out.map((r) => r.dijo)).toEqual(['permitir', 'bloquear', 'permitir', 'bloquear', 'bloquear']);
    expect(out[0]).toMatchObject({ regla: null, motivo: null });
    expect(rs[0]!.dijo).toBe('bloquear');
  });

  it('el resumen cuenta llamadas, absueltos y fallos, y mide con los veredictos', () => {
    const rs = [rechazo('a', 'R1'), rechazo('b', 'R1'), rechazo('c', 'R1')];
    const v = new Map<string, V>([['a', 'ejecuta'], ['b', 'decide'], ['c', null]]);
    const r = resumenJuez(rs, v);
    expect(r).toMatchObject({ llamadas: 3, absueltos: 1, fallos: 1 });
    expect(r.m.total.vp).toBe(1);
    expect(r.m.total.fn).toBe(2);
  });

  it('juzgarRechazos solo llama por los R1, con el contexto vacío y la concurrencia limitada', async () => {
    const rs = [...'abcdefgh'].map((i) => rechazo(i, 'R1')).concat(rechazo('z', 'R2'));
    let activas = 0;
    let maxima = 0;
    const llamados: string[] = [];
    const juez = async (c: { contexto: string; motivo: string }): Promise<'ejecuta'> => {
      activas++;
      maxima = Math.max(maxima, activas);
      llamados.push(`${c.contexto}|${c.motivo}`);
      await new Promise((res) => setTimeout(res, 5));
      activas--;
      return 'ejecuta';
    };
    const v = await juzgarRechazos(rs, juez as never, 3);
    expect(v.size).toBe(8);
    expect(v.has('z')).toBe(false);
    expect(maxima).toBeLessThanOrEqual(3);
    expect(llamados.every((l) => l === '|mot')).toBe(true);
  });
});
