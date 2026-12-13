import { describe, expect, it } from 'vitest';
import type { RetratosMundo } from '@umbral/shared';
import { VARIANTES_COMUNES } from '../src/engine/retratos/catalogo.js';
import { promptBase, promptVariante, type DatosRetrato } from '../src/engine/retratos/prompts.js';

const retratos: RetratosMundo = {
  fondoDia: 'a blurred palace under a bright sky',
  fondoNoche: 'a blurred palace hall at night, deep blue',
  variantesPropias: [],
};
const datos = (edad: number | null): DatosRetrato => ({
  anclaVisual: 'Valentina, brown skin, black ponytail, blue scrubs',
  edad,
  rasgosFijados: 'a small scar on the left eyebrow',
  retratos,
});
const variante = (id: string) => VARIANTES_COMUNES.find((v) => v.id === id)!;
const todos = (d: DatosRetrato) => [promptBase(d), ...VARIANTES_COMUNES.map((v) => promptVariante(v, d))];

describe('prompts de retrato', () => {
  it('la base lleva el ancla, el fondo de día, los rasgos y los ojos', () => {
    const p = promptBase(datos(27));
    expect(p).toContain('Valentina, brown skin');
    expect(p).toContain(retratos.fondoDia);
    expect(p).toContain('a small scar on the left eyebrow');
    expect(p).toContain('SAME large glossy anime eyes');
  });

  it('con edad 27 dice 27 y adult; con edad null dice adult sin cifra', () => {
    const p = promptBase(datos(27));
    expect(p).toContain('27');
    expect(p).toContain('adult');
    const sin = promptBase({ ...datos(null), anclaVisual: 'una mujer', rasgosFijados: '' });
    expect(sin).toContain('adult');
    expect(sin).not.toMatch(/\d/);
  });

  it('una emoción redibuja la primera imagen', () => {
    expect(promptVariante(variante('enfado'), datos(27)).startsWith('Redraw the FIRST attached image')).toBe(true);
  });

  it('una acción usa solo la pose y el fondo de noche', () => {
    const p = promptVariante(variante('combate'), datos(27));
    expect(p).toContain('STYLE AND POSE references only');
    expect(p).toContain(retratos.fondoNoche);
    expect(p).not.toContain(retratos.fondoDia);
  });

  it('la magia propia sustituye a la de por defecto, y solo sale si la pose la pide', () => {
    const sin = promptVariante(variante('enfado'), { ...datos(27), rasgosFijados: '' });
    expect(sin).toContain('Magic: soft glowing light');
    expect(sin).toContain('Show magic effects ONLY if the pose text above asks for magic');
    const con = promptVariante(variante('enfado'), { ...datos(27), rasgosFijados: 'Magic: silver rings.' });
    expect(con).toContain('Magic: silver rings.');
    expect(con).not.toContain('Magic: soft glowing light');
  });

  it('pensativo fuerza la noche sin ciudad', () => {
    const p = promptVariante(variante('pensativo'), datos(27));
    expect(p).toContain('at night, dark blue sky, no daylight, no modern buildings');
  });

  it('todos llevan las prohibiciones fijas y nunca la palabra expediente', () => {
    for (const p of todos(datos(27))) {
      for (const f of ['no guns', 'no modern buildings', 'five fingers', 'no extra jacket',
        'exactly one person, a single head and body', 'same clothing colors as the identity image',
        'Exactly two arms and two hands in total', 'Every carried object appears only once']) {
        expect(p).toContain(f);
      }
      expect(p.toLowerCase()).not.toContain('expediente');
    }
  });
});
