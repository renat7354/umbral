/** El velado de nombres, los alias opacos y las marcas (F7). Puras. */

import { describe, expect, it } from 'vitest';
import {
  resolverMarcasVisibles,
  resolverMarcasVisiblesEn,
  aliasOpaco,
  aliasAMarcas,
  epitetosANombres,
  marcasAIds,
  nombreVisible,
  ocultosDe,
  resolverMarcas,
  resolverMarcasEn,
  velarJson,
  velarNombres,
} from '../src/engine/conocidos.js';
import type { PersonajeNombrable } from '../src/engine/nombres.js';
import { decisionDeEmergencia } from '@umbral/shared';
import { mensajeVolatilNarrador, type ContextoNarrador } from '../src/engine/prompts/narrador.js';
import { montarEntradaDirector } from '../src/engine/precarga.js';
import { HISTORIA_ID, personajeDePrueba, sembrar } from './ayuda.js';

const p = (id: string, nombre: string, epiteto: string, extra: Partial<PersonajeNombrable> = {}): PersonajeNombrable => ({
  id,
  nombre,
  alias: [],
  epiteto,
  nombreEsPalabra: false,
  conocidoDesdeElInicio: false,
  ...extra,
});
const orso = p('orso', 'Orso Vainbrecht', 'el revisor del chaleco gris');
const ysolde = p('ysolde', 'Ysolde Marr', 'la archimaga', { alias: ['la archimaga'] });

describe('velarNombres', () => {
  it('cambia el nombre por el epíteto, con mayúscula a principio de frase', () => {
    expect(velarNombres('Orso te pide el billete.', [orso])).toBe('El revisor del chaleco gris te pide el billete.');
    expect(velarNombres('Le das el billete a Orso.', [orso])).toBe('Le das el billete al revisor del chaleco gris.');
    expect(velarNombres('La mano de Orso tiembla.', [orso])).toBe(
      'La mano del revisor del chaleco gris tiembla.',
    );
  });

  it('no toca las marcas {p:id} ni a quien no está oculto', () => {
    expect(velarNombres('{p:orso} habla con Ysolde.', [orso])).toBe('{p:orso} habla con Ysolde.');
  });

  it('vela el nombre de pila y el completo', () => {
    expect(velarNombres('Ysolde Marr llega. Ysolde calla.', [ysolde])).toBe('La archimaga llega. La archimaga calla.');
  });
});

describe('conocidos y nombre visible', () => {
  it('un conocido o un conocido desde el inicio se ve con su nombre; el resto, con el epíteto', () => {
    const viejo = p('viejo', 'Pell', 'el señor del bastón', { conocidoDesdeElInicio: true });
    const conocidos = new Set(['ysolde']);
    expect(nombreVisible(ysolde, conocidos)).toBe('Ysolde Marr');
    expect(nombreVisible(orso, conocidos)).toBe('el revisor del chaleco gris');
    expect(nombreVisible(viejo, conocidos)).toBe('Pell');
    expect(ocultosDe([ysolde, orso, viejo], conocidos).map((x) => x.id)).toEqual(['orso']);
  });
});

describe('alias opaco', () => {
  it('es estable, distinto por historia y no contiene el id', () => {
    const a = aliasOpaco('ysolde', 'h1');
    expect(a).toMatch(/^px-[0-9a-f]{6}$/);
    expect(aliasOpaco('ysolde', 'h1')).toBe(a);
    expect(aliasOpaco('ysolde', 'h2')).not.toBe(a);
  });
});

describe('marcas', () => {
  it('resuelve {p:id} al nombre canónico, y una marca desconocida a «alguien»', () => {
    expect(resolverMarcas('{p:orso} pidió el billete a {p:nadie}.', [orso])).toBe(
      'Orso Vainbrecht pidió el billete a alguien.',
    );
  });

  it('{p:__jugador__} se resuelve al nombre del protagonista, no a «alguien»', () => {
    const txt = '{p:__jugador__} le da la carta a {p:orso}.';
    expect(resolverMarcas(txt, [orso], 'Ingrid Sala')).toBe('Ingrid Sala le da la carta a Orso Vainbrecht.');
    expect(resolverMarcasEn({ hechos: [{ texto: txt }] }, [orso], 'Ingrid Sala')).toEqual({
      hechos: [{ texto: 'Ingrid Sala le da la carta a Orso Vainbrecht.' }],
    });
    expect(resolverMarcasVisibles(txt, [orso], new Set(), 'Ingrid Sala')).toBe(
      'Ingrid Sala le da la carta a el revisor del chaleco gris.',
    );
    expect(resolverMarcasVisiblesEn([txt], [orso], new Set(), 'Ingrid Sala')).toEqual([
      'Ingrid Sala le da la carta a el revisor del chaleco gris.',
    ]);
  });

  it('resuelve las marcas en todo un objeto', () => {
    expect(resolverMarcasEn({ hechos: [{ texto: '{p:orso} llega', n: 1 }] }, [orso])).toEqual({
      hechos: [{ texto: 'Orso Vainbrecht llega', n: 1 }],
    });
  });

  it('vuelve un texto con epítetos a nombres, con las contracciones', () => {
    expect(epitetosANombres('El revisor del chaleco gris pidió el billete al revisor del chaleco gris.', [orso])).toBe(
      'Orso Vainbrecht pidió el billete a Orso Vainbrecht.',
    );
  });
});

describe('velarJson', () => {
  it('vela los campos de texto de la lista blanca y cambia los ids exactos por su alias', () => {
    const cuerpo = {
      prosa: 'Orso entra.',
      motivo: 'Orso quiere el billete',
      personajeId: 'orso',
      presentes: ['orso', 'ysolde'],
      otraCosa: 'Orso',
      url: '/api/historias/h1/personajes/orso',
    };
    const velado = velarJson(cuerpo, [orso], 'h1');
    expect(velado.prosa).toBe('El revisor del chaleco gris entra.');
    expect(velado.motivo).toBe('El revisor del chaleco gris quiere el billete');
    expect(velado.personajeId).toBe(aliasOpaco('orso', 'h1'));
    expect(velado.presentes).toEqual([aliasOpaco('orso', 'h1'), 'ysolde']);
    expect(velado.otraCosa).toBe('Orso'); // no es un id exacto ni un campo de texto
    expect(velado.url).toBe('/api/historias/h1/personajes/orso'); // las URL no se tocan
  });

  it.each(['cita', 'anclaVisual', 'lugar', 'ubicacion', 'evidencia', 'medio'])(
    'vela también el texto de «%s»',
    (clave) => {
      const velado = velarJson({ [clave]: 'Junto a Orso Vainbrecht.' }, [orso], 'h1') as Record<string, string>;
      expect(velado[clave]).toBe('Junto al revisor del chaleco gris.');
    },
  );

  it('vela los alias, que son una lista de textos', () => {
    const conAlias = p('aizawa', 'Shota Aizawa', 'el profesor de la bufanda', { alias: ['Eraser Head'] });
    const velado = velarJson({ alias: ['Eraser Head', 'el profesor de la bufanda'] }, [conAlias], 'h1');
    expect(velado.alias).toEqual(['El profesor de la bufanda', 'el profesor de la bufanda']);
  });
});

describe('arreglos de la revisión', () => {
  const barista = p('barista', 'Ismael Roca', 'el barista del café');

  it('epitetosANombres con un epíteto que acaba en vocal acentuada', () => {
    expect(epitetosANombres('Vas al barista del café.', [barista])).toBe('Vas a Ismael Roca.');
    expect(epitetosANombres('La taza del barista del café.', [barista])).toBe('La taza de Ismael Roca.');
    expect(epitetosANombres('El barista del café sonríe.', [barista])).toBe('Ismael Roca sonríe.');
  });

  it('epitetosANombres no interpreta un $ del nombre', () => {
    const raro = p('raro', 'Cash $& Co', 'el cobrador');
    expect(epitetosANombres('Ves al cobrador y al cobrador.', [raro])).toBe('Ves a Cash $& Co y a Cash $& Co.');
  });

  it('velarNombres no destroza a un visible que comparte nombre de pila con un oculto', () => {
    const ruiz = p('ruiz', 'Ana Ruiz', 'la médica');
    const gomez = p('gomez', 'Ana Gómez', 'la vecina');
    expect(velarNombres('Ana Gómez y Ana Ruiz hablan.', [ruiz], [gomez])).toBe('Ana Gómez y la médica hablan.');
  });

  it('velarJson acepta visibles y vela también las claves de objeto que son ids ocultos', () => {
    const ruiz = p('ruiz', 'Ana Ruiz', 'la médica');
    const gomez = p('gomez', 'Ana Gómez', 'la vecina');
    const v = velarJson({ fichas: { orso: { texto: 'x' }, ysolde: { texto: 'y' } }, texto: 'Ana Gómez y Ana Ruiz' }, [orso, ruiz], 'h1', [gomez]);
    expect(Object.keys(v.fichas)).toEqual([aliasOpaco('orso', 'h1'), 'ysolde']);
    expect(v.texto).toBe('Ana Gómez y la médica');
  });

  it('en una cadena con forma de id, cada id oculto como token completo pasa a su alias', () => {
    const mira = p('mira', 'Mira Tallon', 'la mujer de la chaqueta', { nombreEsPalabra: true });
    const v = velarJson(
      {
        hilos: [{ id: 'hist_1a2b__billete-de-mira', titulo: 'x' }, { id: 'hist_1a2b__vagon-sellado' }],
        relacion: 'hist_1a2b__orso__mira',
        miradas: 'admirado', // «mira» dentro de otra palabra no es un token
        [`hist_1a2b__mira`]: 1,
      },
      [orso, mira],
      'h1',
    );
    const am = aliasOpaco('mira', 'h1');
    const ao = aliasOpaco('orso', 'h1');
    expect(v.hilos[0]!.id).toBe(`hist_1a2b__billete-de-${am}`);
    expect(v.hilos[1]!.id).toBe('hist_1a2b__vagon-sellado');
    expect(v.relacion).toBe(`hist_1a2b__${ao}__${am}`);
    expect(v.miradas).toBe('admirado');
    expect(Object.keys(v)).toContain(`hist_1a2b__${am}`);
  });

  it('en los descartes, que escribe el motor, el id en minúscula de un oculto pasa a su alias', () => {
    const mina = p('mina', 'Mina Ashido', 'la chica del pelo rosa', { nombreEsPalabra: true });
    const v = velarJson(
      { descartes: ['vínculo de hilo: mina→orso no es entre participantes del hilo', 'hilo: "billete-de-mina" no existe'] },
      [orso, mina],
      'h1',
    );
    const am = aliasOpaco('mina', 'h1');
    const ao = aliasOpaco('orso', 'h1');
    expect(v.descartes).toEqual([
      `vínculo de hilo: ${am}→${ao} no es entre participantes del hilo`,
      `hilo: "billete-de-${am}" no existe`,
    ]);
  });

  it('un nombre-palabra en minúscula en la prosa no se toca (es el verbo)', () => {
    const mira = p('mira', 'Mira Tallon', 'la mujer de la chaqueta', { nombreEsPalabra: true });
    expect(velarJson({ prosa: 'Te mira.' }, [mira], 'h1').prosa).toBe('Te mira.');
  });

  it('una preposición en la línea anterior no se contrae con el epíteto', () => {
    expect(velarNombres('Hablas de\nOrso.', [orso])).toBe('Hablas de\nEl revisor del chaleco gris.');
  });
});

describe('el mensaje volátil del Narrador vela a quien no conoces', () => {
  async function contextoCon(conocidos: Set<string>, presenta: string[] = []): Promise<ContextoNarrador> {
    const { db } = await sembrar();
    const { entrada: base } = await montarEntradaDirector(db, { historiaId: HISTORIA_ID, entradaJugador: 'x' });
    await db.cerrar();
    const entrada = {
      ...base,
      ultimosTurnos: [{ entradaJugador: '', prosa: 'Orso te pide el billete. Ysolde mira por la ventana.' }],
    };
    return {
      ritmo: { proposito: '', lugar: '', minutosDelSalto: 0, etiquetaSalto: '', momento: 'D1', momentoAnterior: '' },
      entrada,
      decision: { ...decisionDeEmergencia(['orso', 'ysolde']), presenta },
      expedientes: [personajeDePrueba('orso', 'Orso Vainbrecht'), personajeDePrueba('ysolde', 'Ysolde Marr')],
      memorias: [],
      estados: {},
      conocidos: { nombrables: [orso, ysolde], conocidos },
    };
  }

  it('con Orso presente y no presentado, no aparece su nombre sino su epíteto', async () => {
    const m = mensajeVolatilNarrador(await contextoCon(new Set()));
    expect(m).not.toContain('Orso');
    expect(m).toMatch(/[Ee]l revisor del chaleco gris/);
  });

  it('si el Director lo presenta, la última línea da el nombre para decirlo en una réplica', async () => {
    const m = mensajeVolatilNarrador(await contextoCon(new Set(), ['orso']));
    const ultima = m.trimEnd().split('\n').at(-1)!;
    expect(ultima).toContain('Orso Vainbrecht');
    expect(ultima).toContain('réplica');
  });

  it('la línea de presentación no lleva el paréntesis del nombre', async () => {
    const contexto = await contextoCon(new Set(), ['orso']);
    const conParentesis = { ...orso, nombre: 'Orso Vainbrecht (el Viejo)' };
    const m = mensajeVolatilNarrador({ ...contexto, conocidos: { nombrables: [conParentesis, ysolde], conocidos: new Set() } });
    const ultima = m.trimEnd().split('\n').at(-1)!;
    expect(ultima).toContain('se llama Orso Vainbrecht.');
    expect(ultima).not.toContain('(');
  });

  it('con Ysolde presentada, aparece su nombre y «Conocido antes como» la archimaga', async () => {
    const m = mensajeVolatilNarrador(await contextoCon(new Set(['ysolde'])));
    expect(m).toContain('Ysolde');
    const linea = m.split('\n').find((l) => l.includes('Conocido antes como'));
    expect(linea).toBeDefined();
    expect(linea).toContain('la archimaga');
  });
});

describe('las líneas de menores del Narrador no llevan ids', () => {
  it('un menor oculto con nombreEsPalabra: ni su id ni su nombre, solo su epíteto', async () => {
    const sero = p('sero', 'Sero', 'el chico de los codos', { nombreEsPalabra: true });
    const { db } = await sembrar();
    const { entrada: base } = await montarEntradaDirector(db, { historiaId: HISTORIA_ID, entradaJugador: 'x' });
    await db.cerrar();
    const entrada = {
      ...base,
      elenco: [...base.elenco, { ...base.elenco[0]!, personajeId: 'sero', nombre: 'Sero' }],
      menores: ['sero'],
    };
    const contexto: ContextoNarrador = {
      ritmo: { proposito: '', lugar: '', minutosDelSalto: 0, etiquetaSalto: '', momento: 'D1', momentoAnterior: '' },
      entrada,
      decision: decisionDeEmergencia(['sero']),
      expedientes: [],
      memorias: [],
      estados: {},
      conocidos: { nombrables: [sero], conocidos: new Set() },
    };
    const m = mensajeVolatilNarrador(contexto);
    expect(m).toContain('# Menores en escena');
    expect(m).not.toMatch(/(^|[^\p{L}])sero(?![\p{L}])/iu);
    expect(m).toMatch(/[Ee]l chico de los codos es menor/);
  });
});

describe('marcasAIds', () => {
  it('en los campos de id, una marca sola vuelve a ser el id; los textos no se tocan', () => {
    const v = {
      hechos: [{ texto: '{p:orso}', entidades: ['{p:orso}', 'kaede'] }],
      estados: [{ personajeId: '{p:mira}', situacionActual: '{p:mira} duerme' }],
      entreEllos: [{ deId: '{p:orso}', aId: 'mira', naturaleza: '{p:orso}' }],
      objetos: [{ poseedorId: '{p:kaede}' }],
    };
    expect(marcasAIds(v)).toEqual({
      hechos: [{ texto: '{p:orso}', entidades: ['orso', 'kaede'] }],
      estados: [{ personajeId: 'mira', situacionActual: '{p:mira} duerme' }],
      entreEllos: [{ deId: 'orso', aId: 'mira', naturaleza: '{p:orso}' }],
      objetos: [{ poseedorId: 'kaede' }],
    });
  });
});

describe('aliasAMarcas', () => {
  const p = (id: string, nombre: string) => ({
    id, nombre, alias: [], epiteto: 'alguien', nombreEsPalabra: false, conocidoDesdeElInicio: false,
  });
  const lista = [p('haruto', 'Haruto Sato'), p('valentina', 'Valentina Ruiz')];
  const h = aliasOpaco('haruto', 'h1');

  it('vuelve {p:alias} a {p:id} en cualquier texto, y un alias solo en un campo de id al id', () => {
    const v = {
      hechos: [{ texto: `{p:${h}} le susurró a {p:valentina}`, entidades: [h, `{p:${h}}`, 'valentina'] }],
      estados: [{ personajeId: h, situacionActual: `{p:${h}} calla` }],
    };
    expect(aliasAMarcas(v, lista, 'h1')).toEqual({
      hechos: [{ texto: '{p:haruto} le susurró a {p:valentina}', entidades: ['haruto', '{p:haruto}', 'valentina'] }],
      estados: [{ personajeId: 'haruto', situacionActual: '{p:haruto} calla' }],
    });
  });

  it('un alias desconocido (u otra historia) se queda como está', () => {
    const ajeno = aliasOpaco('haruto', 'otra');
    expect(aliasAMarcas({ texto: `{p:${ajeno}}`, entidades: [ajeno] }, lista, 'h1')).toEqual({
      texto: `{p:${ajeno}}`, entidades: [ajeno],
    });
    expect(resolverMarcas(`{p:${ajeno}} calla`, lista)).toBe('alguien calla');
  });
});

describe('más campos de texto en la lista blanca', () => {
  it.each(['afiliacion', 'mensaje', 'etiqueta'])('vela el texto de «%s» (registro, error del stream, salto)', (clave) => {
    const velado = velarJson({ [clave]: 'Compañero de Orso Vainbrecht.' }, [orso], 'h1') as Record<string, string>;
    expect(velado[clave]).toBe('Compañero del revisor del chaleco gris.');
  });

  it('vela «llevas», la lista de objetos del registro', () => {
    const velado = velarJson({ llevas: ['la carta de Orso', 'un billete'] }, [orso], 'h1');
    expect(velado.llevas).toEqual(['la carta del revisor del chaleco gris', 'un billete']);
  });

  it.each(['proposito', 'condicionSalida'])('vela el texto de «%s»', (clave) => {
    const velado = velarJson({ [clave]: 'Hablar con Orso Vainbrecht.' }, [orso], 'h1') as Record<string, string>;
    expect(velado[clave]).toBe('Hablar con el revisor del chaleco gris.');
  });

  it('vela los rasgos, como textos sueltos y como objetos con nombre', () => {
    const velado = velarJson(
      { rasgos: ['miedo a Orso', 'calma'], otro: { rasgos: [{ nombre: 'lealtad a Orso', base: 6 }] } },
      [orso],
      'h1',
    );
    expect(velado.rasgos).toEqual(['miedo al revisor del chaleco gris', 'calma']);
    expect(velado.otro.rasgos[0]).toEqual({ nombre: 'lealtad al revisor del chaleco gris', base: 6 });
  });
});

describe('resolverMarcasVisibles', () => {
  const p = (id: string, nombre: string, epiteto: string) => ({
    id, nombre, alias: [], epiteto, nombreEsPalabra: false, conocidoDesdeElInicio: false,
  });
  const lista = [p('orso', 'Orso Vainbrecht', 'el revisor'), p('ana', 'Ana Gil', 'la mujer del abrigo')];
  it('nombre si se conoce, epíteto si no, «alguien» si el id no existe', () => {
    const txt = '{p:orso} habló con {p:ana} y {p:nadie}';
    expect(resolverMarcasVisibles(txt, lista, new Set(['ana']))).toBe('el revisor habló con Ana Gil y alguien');
    expect(resolverMarcasVisiblesEn({ a: [txt] }, lista, new Set(['orso', 'ana']))).toEqual({
      a: ['Orso Vainbrecht habló con Ana Gil y alguien'],
    });
  });
});
