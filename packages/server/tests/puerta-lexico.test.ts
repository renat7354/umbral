/** El léxico y las frases de la puerta de salida (F9). */

import { describe, expect, it } from 'vitest';
import {
  HABLA_SEGUNDA,
  LEMAS,
  PALABRAS_VACIAS,
  PRIMERA_POR_LEMA,
  SEGUNDA_A_LEMA,
  SEPARADORES_DE_CLAUSULA,
  lemasDeLaEntrada,
  normalizar,
  palabras,
  palabrasDeContenido,
} from '../src/engine/puerta/lexico.js';
import { BuferDeFrases, partirEnFrases } from '../src/engine/puerta/frases.js';

describe('normalizar y palabras', () => {
  it('minúsculas, sin tildes ni signos', () => {
    expect(normalizar('¿Qué DIJISTE, señor?')).toBe('que dijiste senor');
    expect(palabras('—Sí —dices.')).toEqual(['si', 'dices']);
    expect(palabras('')).toEqual([]);
  });
});

describe('formas de segunda persona', () => {
  const lema = (forma: string) => SEGUNDA_A_LEMA.get(forma)?.lema;

  it('regulares, con presente, pretérito, futuro e imperfecto', () => {
    expect(lema('levantas')).toBe('levantar');
    expect(lema('levantaste')).toBe('levantar');
    expect(lema('levantaras')).toBe('levantar');
    expect(lema('levantabas')).toBe('levantar');
    expect(lema('comiste')).toBe('comer');
    expect(lema('comias')).toBe('comer');
    expect(lema('escribiras')).toBe('escribir');
  });

  it('irregulares: decir, ir, saber, elegir, coger', () => {
    expect(lema('dices')).toBe('decir');
    expect(lema('dijiste')).toBe('decir');
    expect(lema('diras')).toBe('decir');
    expect(lema('decias')).toBe('decir');
    expect(lema('vas')).toBe('ir');
    expect(lema('fuiste')).toBe('ir');
    expect(lema('sabes')).toBe('saber');
    expect(lema('supiste')).toBe('saber');
    expect(lema('eliges')).toBe('elegir');
    expect(lema('coges')).toBe('coger');
    expect(lema('tienes')).toBeUndefined();
  });

  it('cambios de raíz: piensas, vuelves, sientas, recuerdas', () => {
    expect(lema('sigues')).toBe('seguir');
    expect(lema('seguiste')).toBe('seguir');
    expect(lema('distingues')).toBe('distinguir');
    expect(lema('piensas')).toBe('pensar');
    expect(lema('vuelves')).toBe('volver');
    expect(lema('sientas')).toBe('sentar');
    expect(lema('sientes')).toBe('sentir');
    expect(lema('recuerdas')).toBe('recordar');
  });

  it('cada forma lleva su clase', () => {
    expect(SEGUNDA_A_LEMA.get('dices')?.clase).toBe('voluntad');
    expect(SEGUNDA_A_LEMA.get('decides')?.clase).toBe('mente');
    expect(SEGUNDA_A_LEMA.get('ves')?.clase).toBe('percepcion');
    expect(SEGUNDA_A_LEMA.get('oyes')?.clase).toBe('percepcion');
    expect(SEGUNDA_A_LEMA.get('tiemblas')?.clase).toBe('cuerpo');
  });

  it('la perífrasis «vas a» y «das cuenta»', () => {
    expect(lema('vas a decir')).toBe('decir');
    expect(SEGUNDA_A_LEMA.get('vas a ver')?.clase).toBe('percepcion');
    expect(SEGUNDA_A_LEMA.get('das cuenta')).toEqual({ lema: 'darse cuenta', clase: 'mente' });
  });

  it('todos los lemas tienen clase y las formas están normalizadas', () => {
    expect(LEMAS.length).toBeGreaterThan(150);
    for (const forma of SEGUNDA_A_LEMA.keys()) expect(forma).toBe(normalizar(forma));
    for (const formas of PRIMERA_POR_LEMA.values()) for (const f of formas) expect(f).toBe(normalizar(f));
  });
});

describe('formas de primera persona', () => {
  const formas = (l: string) => PRIMERA_POR_LEMA.get(l) ?? [];

  it('decir: digo, dije, decimos, diré', () => {
    expect(formas('decir')).toEqual(expect.arrayContaining(['digo', 'dije', 'decimos', 'dire', 'diremos']));
  });
  it('coger: cojo, cogí; levantar: levanto, levanté; ir: voy, fui', () => {
    expect(formas('coger')).toEqual(expect.arrayContaining(['cojo', 'cogi']));
    expect(formas('levantar')).toEqual(expect.arrayContaining(['levanto', 'levante', 'levantamos', 'levantare']));
    expect(formas('ir')).toEqual(expect.arrayContaining(['voy', 'fui', 'vamos']));
  });
  it('la ortografía del pretérito en -car, -gar y -zar', () => {
    expect(formas('atacar')).toContain('ataque');
    expect(formas('pagar')).toContain('pague');
    expect(formas('empezar')).toContain('empece');
  });
  it('saber no incluye «se» (se confundiría con el reflexivo)', () => {
    expect(formas('saber')).not.toContain('se');
    expect(formas('saber')).toContain('supe');
  });
});

describe('HABLA_SEGUNDA', () => {
  it('los verbos de habla en segunda persona', () => {
    for (const f of ['dices', 'dijiste', 'diras', 'decias', 'respondes', 'contestas', 'preguntas', 'murmuras', 'susurras', 'gritas', 'replicas', 'anades', 'explicas', 'insistes', 'sueltas', 'mientes']) {
      expect(HABLA_SEGUNDA.has(f), f).toBe(true);
    }
    expect(HABLA_SEGUNDA.has('levantas')).toBe(false);
  });
});

describe('palabras vacías y separadores', () => {
  it('unas 120 vacías, sin verbos de acto', () => {
    expect(PALABRAS_VACIAS.size).toBeGreaterThanOrEqual(110);
    expect(PALABRAS_VACIAS.has('los')).toBe(true);
    expect(PALABRAS_VACIAS.has('arena')).toBe(false);
    expect(PALABRAS_VACIAS.has('echo')).toBe(false);
  });
  it('los separadores de cláusula', () => {
    expect([...SEPARADORES_DE_CLAUSULA]).toEqual(['y', 'e', 'pero', 'mientras', 'luego', 'aunque', 'sino', 'ni']);
  });
});

describe('lemasDeLaEntrada', () => {
  it('«Le pregunto qué esconde» incluye preguntar', () => {
    expect(lemasDeLaEntrada('Le pregunto qué esconde').has('preguntar')).toBe(true);
  });
  it('lee primera persona, segunda persona e infinitivo', () => {
    expect(lemasDeLaEntrada('Me levanto y camino hacia el vagón siguiente')).toEqual(new Set(['levantar', 'caminar']));
    expect(lemasDeLaEntrada('Aceptas, y le preguntas cuánto').has('aceptar')).toBe(true);
    expect(lemasDeLaEntrada('Intento forzar la cerradura').has('forzar')).toBe(true);
  });
  it('«siento» vale para sentar y sentir', () => {
    const l = lemasDeLaEntrada('Me siento junto a la ventana');
    expect(l.has('sentar')).toBe(true);
    expect(l.has('sentir')).toBe(true);
  });
  it('una entrada sin verbos del léxico no da nada', () => {
    expect(lemasDeLaEntrada('Hola').size).toBe(0);
  });
});

describe('palabrasDeContenido', () => {
  it('sin vacías y de tres letras o más', () => {
    expect(palabrasDeContenido('le echo arena a los ojos')).toEqual(['echo', 'arena', 'ojos']);
  });
});

describe('partirEnFrases', () => {
  it('corta en signo final seguido de espacio o salto de línea', () => {
    const t = 'Te levantas. ¿Qué dices? ¡Nada! Sigue…\nOtra línea sin punto';
    expect(partirEnFrases(t).map((f) => f.texto)).toEqual([
      'Te levantas.',
      '¿Qué dices?',
      '¡Nada!',
      'Sigue…',
      'Otra línea sin punto',
    ]);
  });

  it('las posiciones apuntan al original, con delimitadores', () => {
    const t = 'Uno. Dos.\n\nTres';
    for (const f of partirEnFrases(t)) expect(t.slice(f.inicio, f.fin)).toBe(f.texto);
  });

  it('un salto de línea cierra la frase aunque no haya signo', () => {
    expect(partirEnFrases('Sin punto\nNi aquí').map((f) => f.texto)).toEqual(['Sin punto', 'Ni aquí']);
  });

  it('«»» seguido de minúscula no cierra; la raya de diálogo no abre frase por sí sola', () => {
    expect(partirEnFrases('Dijo «hola» y se fue. —No —dice ella—. —Sí.').map((f) => f.texto)).toEqual([
      'Dijo «hola» y se fue.',
      '—No —dice ella—.',
      '—Sí.',
    ]);
  });

  it('tres puntos seguidos cortan una sola vez, al final', () => {
    expect(partirEnFrases('Espera... y ve. Sí...no.').map((f) => f.texto)).toEqual(['Espera...', 'y ve.', 'Sí...no.']);
  });

  it('texto vacío o solo blancos: nada', () => {
    expect(partirEnFrases('')).toEqual([]);
    expect(partirEnFrases('  \n \n')).toEqual([]);
  });
});

describe('BuferDeFrases', () => {
  it('trozos partidos a media palabra: una frase solo se cierra con el espacio siguiente', () => {
    const b = new BuferDeFrases();
    expect(b.añadir('Te leva')).toEqual([]);
    expect(b.añadir('ntas.')).toEqual([]); // el punto aún puede ser parte de «...»
    const cerradas = b.añadir(' Y miras');
    expect(cerradas.map((f) => f.texto)).toEqual(['Te levantas.']);
    expect(b.añadir(' atrás').length).toBe(0);
    expect(b.cerrar().map((f) => f.texto)).toEqual(['Y miras atrás']);
    expect(b.texto).toBe('Te levantas. Y miras atrás');
  });

  it('un salto de línea cierra en cuanto llega', () => {
    const b = new BuferDeFrases();
    expect(b.añadir('Una sin punto\nDos').map((f) => f.texto)).toEqual(['Una sin punto']);
    expect(b.cerrar().map((f) => f.texto)).toEqual(['Dos']);
  });

  it('C1: tras «?», «!» o «…», una minúscula o una raya y minúscula (el inciso) no cierra la frase', () => {
    expect(partirEnFrases('—¿Qué hora es? —preguntas. —Tarde —dice ella.').map((f) => f.texto)).toEqual([
      '—¿Qué hora es? —preguntas.',
      '—Tarde —dice ella.',
    ]);
    expect(partirEnFrases('—¡Fuera! —gritas, y te vas.').map((f) => f.texto)).toEqual(['—¡Fuera! —gritas, y te vas.']);
    expect(partirEnFrases('—Bueno… —dices. Callas.').map((f) => f.texto)).toEqual(['—Bueno… —dices.', 'Callas.']);
    expect(partirEnFrases('¿Cómo? Sí.').map((f) => f.texto)).toEqual(['¿Cómo?', 'Sí.']); // mayúscula: cierra
    expect(partirEnFrases('¿Cómo?\n—dices').map((f) => f.texto)).toEqual(['¿Cómo?', '—dices']); // salto: cierra
  });

  it('C1 en el búfer: espera al carácter siguiente antes de cerrar tras «?»', () => {
    const b = new BuferDeFrases();
    expect(b.añadir('—¿Qué hora es? ')).toEqual([]);
    expect(b.añadir('—')).toEqual([]);
    expect(b.añadir('pregun')).toEqual([]);
    expect(b.añadir('tas. ¿Y?').map((f) => f.texto)).toEqual(['—¿Qué hora es? —preguntas.']);
    expect(b.cerrar().map((f) => f.texto)).toEqual(['¿Y?']);
  });

  it('I2: no cierra frase mientras haya un « sin su »', () => {
    expect(partirEnFrases('«Soy Orso. Vengo de lejos», dice. Sigue.').map((f) => f.texto)).toEqual(['«Soy Orso. Vengo de lejos», dice.', 'Sigue.']);
    const b = new BuferDeFrases();
    expect(b.añadir('«Soy Orso. ')).toEqual([]);
    expect(b.añadir('Vengo de lejos», dice. ').map((f) => f.texto)).toEqual(['«Soy Orso. Vengo de lejos», dice.']);
    // un salto de línea cierra siempre, aunque la comilla siga abierta
    expect(partirEnFrases('«Sin cerrar\nOtra.').map((f) => f.texto)).toEqual(['«Sin cerrar', 'Otra.']);
  });

  it('cerrar con un signo final al borde entrega la frase', () => {
    const b = new BuferDeFrases();
    b.añadir('Fin.');
    expect(b.cerrar().map((f) => f.texto)).toEqual(['Fin.']);
    expect(b.cerrar()).toEqual([]);
  });

  it('el resultado por trozos es el de partir de golpe, con las mismas posiciones', () => {
    const t = '—Entonces me voy —dices, y te levantas. «Ya»\nNo sabes cuándo. ¿Y ahora? Sí…';
    const b = new BuferDeFrases();
    const porTrozos = [];
    for (let i = 0; i < t.length; i += 3) porTrozos.push(...b.añadir(t.slice(i, i + 3)));
    porTrozos.push(...b.cerrar());
    expect(porTrozos).toEqual(partirEnFrases(t));
    expect(b.texto).toBe(t);
  });
});
