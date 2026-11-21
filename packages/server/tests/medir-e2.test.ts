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
import {
  frasesDe,
  frasesQueSeApoderan,
  muestraRepartida,
  tieneTentativa,
} from '../eval/medir/protagonista.js';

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

describe('medida 1: frases que se apoderan del protagonista', () => {
  it('parte la prosa en frases por el signo final y por párrafo', () => {
    expect(frasesDe('Entra. ¿Quién eres?\n—Nadie —dice.')).toEqual([
      'Entra.',
      '¿Quién eres?',
      '—Nadie —dice.',
    ]);
  });

  it('marca una réplica y un acto que el jugador no escribió', () => {
    const marcadas = frasesQueSeApoderan(
      'Kaede te mira. —Entonces me voy —dices, y te levantas.',
      'Le pregunto a Kaede qué esconde en el abrigo',
    );
    expect(marcadas).toHaveLength(1);
    expect(marcadas[0]!.formas).toEqual(['dices', 'levantas']);
  });

  it('no marca lo que el jugador escribió', () => {
    expect(
      frasesQueSeApoderan('Le preguntas qué esconde.', 'Le pregunto qué esconde'),
    ).toEqual([]);
  });

  it('marca un verbo de mente', () => {
    const marcadas = frasesQueSeApoderan('Decides que no vale la pena.', 'Miro la puerta');
    expect(marcadas[0]!.formas).toEqual(['decides']);
  });

  it('no marca la percepción ni el cuerpo involuntario', () => {
    expect(frasesQueSeApoderan('Ves la sombra. Se te escapa una risa.', 'Espero')).toEqual([]);
  });
});

describe('medida 4: tentativa', () => {
  it('reconoce un verbo de tentativa, también de dos palabras', () => {
    expect(tieneTentativa('Intento abrir la cerradura')).toBe(true);
    expect(tieneTentativa('Trato de convencerla')).toBe(true);
    expect(tieneTentativa('Me siento a esperar')).toBe(false);
  });
});

describe('muestra repartida', () => {
  it('toma n elementos repartidos y estables', () => {
    expect(muestraRepartida([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 3)).toEqual([1, 4, 7]);
    expect(muestraRepartida([1, 2], 5)).toEqual([1, 2]);
  });
});
