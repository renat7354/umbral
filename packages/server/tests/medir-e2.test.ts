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
import { formasDelNombre, nombresAntesDePresentar } from '../eval/medir/nombres.js';
import { rachasSinAvance, senalesDelTurno, type FilaEfecto } from '../eval/medir/senales.js';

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
    expect(marcadas[0]!.entrada).toBe('Le pregunto a Kaede qué esconde en el abrigo');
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

  it('con paso fraccionario llega hasta la segunda mitad de la lista', () => {
    const lista = Array.from({ length: 63 }, (_, i) => i);
    const muestra = muestraRepartida(lista, 40);
    expect(muestra).toHaveLength(40);
    expect(muestra[0]).toBe(0);
    expect(muestra[39]).toBeGreaterThanOrEqual(Math.floor(lista.length / 2));
    expect(muestra[39]).toBeGreaterThanOrEqual(60);
  });
});

describe('medida 2: nombres antes de la presentación', () => {
  it('usa el nombre completo, el de pila y los alias con mayúscula', () => {
    expect(formasDelNombre('Ysolde Marr', ['la archimaga'])).toEqual(['ysolde marr', 'ysolde']);
    expect(formasDelNombre('Toshinori Yagi (All Might)', ['All Might'])).toEqual([
      'toshinori yagi all might',
      'toshinori',
      'all might',
    ]);
  });

  it('cuenta las apariciones antes de la primera vez que el nombre sale en una réplica', () => {
    const turnos = [
      { indice: 0, prosa: 'Ysolde te cierra el paso.' },
      { indice: 1, prosa: 'La archimaga calla. Ysolde suspira.' },
      { indice: 2, prosa: '—Gracias, Ysolde —dice el guardia.' },
      { indice: 3, prosa: 'Ysolde asiente.' },
    ];
    const r = nombresAntesDePresentar(
      turnos,
      [{ id: 'ysolde', nombre: 'Ysolde Marr', alias: ['la archimaga'] }],
      'Tomás',
    );
    expect(r).toEqual([
      {
        personajeId: 'ysolde',
        nombre: 'Ysolde Marr',
        turnoPresentacion: 2,
        apariciones: 2,
        turnosConAparicion: 2,
      },
    ]);
  });

  it('sin presentación cuenta todas las apariciones y omite a quien no aparece', () => {
    const r = nombresAntesDePresentar(
      [{ indice: 0, prosa: 'Haruto ríe. Haruto corre.' }],
      [
        { id: 'haruto', nombre: 'Haruto Ishikawa', alias: [] },
        { id: 'nadie', nombre: 'Nadie Nunca', alias: [] },
      ],
      'Tomás',
    );
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({ turnoPresentacion: null, apariciones: 2 });
  });

  it('ignora al protagonista', () => {
    expect(
      nombresAntesDePresentar(
        [{ indice: 0, prosa: 'Tomás espera.' }],
        [{ id: 'tomas', nombre: 'Tomás Arrieta', alias: [] }],
        'Tomás Arrieta',
      ),
    ).toEqual([]);
  });
});

const fila = (f: Partial<FilaEfecto>): FilaEfecto => ({
  turnoId: 't1',
  tabla: 'hecho',
  operacion: 'insercion',
  valorAnterior: null,
  valorNuevo: null,
  ...f,
});

describe('medida 3: señales de avance', () => {
  it('cuenta un hilo, una escena nueva y una relación que se mueve 5 o más', () => {
    expect(
      senalesDelTurno([
        fila({ tabla: 'hilo', operacion: 'actualizacion' }),
        fila({ tabla: 'escena', operacion: 'insercion' }),
        fila({
          tabla: 'relacion',
          operacion: 'actualizacion',
          valorAnterior: { intensidad: 40 },
          valorNuevo: { intensidad: 46 },
        }),
      ]),
    ).toEqual(['hilo', 'escena', 'relacion_grave']);
  });

  it('no cuenta hechos, estados de personaje ni cambios de relación pequeños', () => {
    expect(
      senalesDelTurno([
        fila({ tabla: 'hecho' }),
        fila({ tabla: 'personaje_estado', operacion: 'actualizacion' }),
        fila({ tabla: 'escena', operacion: 'actualizacion' }),
        fila({
          tabla: 'relacion',
          operacion: 'actualizacion',
          valorAnterior: { intensidad: 40 },
          valorNuevo: { intensidad: 44 },
        }),
        fila({
          tabla: 'relacion',
          operacion: 'actualizacion',
          valorAnterior: { intensidad: 40 },
          valorNuevo: null,
        }),
      ]),
    ).toEqual([]);
  });

  it('mide las rachas de turnos sin señal', () => {
    expect(rachasSinAvance([true, false, false, true, false, false, false])).toEqual({
      maxima: 3,
      rachas: [2, 3],
    });
    expect(rachasSinAvance([true, true])).toEqual({ maxima: 0, rachas: [] });
  });
});

import { montarInforme, type MedidaHistoria } from '../eval/medir/informe.js';

describe('informe de F6', () => {
  const m: MedidaHistoria = {
    historiaId: 'h1',
    mundoId: 'la-septima-invocacion',
    turnos: 10,
    frasesMarcadas: [{ frase: 'Dices que sí.', entrada: 'Me levanto', formas: ['dices'] }],
    entradasConTentativa: 3,
    entradas: 9,
    nombres: [
      {
        personajeId: 'ysolde',
        nombre: 'Ysolde Marr',
        turnoPresentacion: 4,
        apariciones: 2,
        turnosConAparicion: 1,
      },
    ],
    racha: { maxima: 5, rachas: [2, 5] },
  };

  it('resume las cuatro medidas, la muestra y la línea por fase para el autor', () => {
    const md = montarInforme([m], 4);
    expect(md).toContain('## 1. Frases que se apoderan del protagonista');
    expect(md).toContain('| Historia | Mundo | Turnos | Frases marcadas | Por turno |');
    expect(md).toContain('| h1 | la-septima-invocacion | 10 | 1 |');
    expect(md).toContain('## 2. Nombres antes de la presentación');
    expect(md).toContain('Ysolde Marr');
    expect(md).toContain('## 3. Rachas sin señal de avance');
    expect(md).toContain('rachas por encima de N_bucle = 4: 1');
    expect(md).toContain('## 4. Entradas con tentativa');
    expect(md).toContain('3 de 9');
    expect(md).toContain('| Frase | Entrada | Formas | ¿Se apodera? |');
    expect(md).toContain('| Dices que sí. | Me levanto | dices |  |');
    expect(md).toContain('## Decisión por fase (la escribe el autor)');
    expect(md).toContain('- F7:');
  });
});
