/** El post-proceso pasa cada hecho por el validador; el mensaje del extractor no imprime secretos. */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { DecisionDirector } from '@umbral/shared';
import type { Db } from '../src/db/client.js';
import { HISTORIA_ID, fijosDePrueba, personajeDePrueba, sembrar } from './ayuda.js';
import { guardarPersonaje } from '../src/db/repos/personaje.js';
import { ProveedorSimulado } from '../src/llm/simulado.js';
import { ConReintentos } from '../src/llm/index.js';
import { ConRegistro } from '../src/llm/con-registro.js';
import { abrirHistoria, jugarTurnoCompleto } from '../src/engine/turno.js';
import { listarHechos } from '../src/db/repos/memoria.js';
import { obtenerTurno } from '../src/db/repos/turno.js';
import { EXTRACCION_VACIA } from '../src/engine/postproceso.js';
import { mensajeExtractor } from '../src/engine/prompts/extractor.js';
import { aliasOpaco } from '../src/engine/conocidos.js';
import { cargarMundoDelBanco, contextoDeCaso } from '../eval/contexto.js';
import type { CasoExtractor } from '../eval/tipos.js';

const decision = (): DecisionDirector => ({
  enEscena: [{ personajeId: 'kaede', motivo: 'sigue' }], entran: [], salen: [], memoriasUsadas: [],
  hiloQueAvanza: null, compas: 'tension', reacciones: [], relacionesDelHilo: [], formativo: [],
  notaParaNarrador: 'Breve.',
  escena: { accion: 'continua', salto: null, nueva: null }, avance: 'breve', clima: null,
  ecoAlJugador: null, presenta: [], pidePersonaje: null, rupturaDeBucle: 'ninguna',
});

const PROSA = 'Kaede esconde la carta bajo el abrigo. Luego mira por la ventanilla sin decir nada.';

const EXTRACCION = {
  ...EXTRACCION_VACIA,
  hechos: [
    { texto: 'Kaede esconde la carta', cita: 'Kaede esconde la carta bajo el abrigo', importancia: 3, anclado: false, entidades: ['kaede'], alcance: 'ninguno' },
    { texto: 'Kaede quema la carta', cita: 'Kaede quema la carta en la estufa del vagón', importancia: 3, anclado: false, entidades: ['kaede'], alcance: 'ninguno' },
  ],
};

describe('el post-proceso valida los hechos', () => {
  let db: Db;
  beforeEach(async () => {
    ({ db } = await sembrar());
    await abrirHistoria(db, HISTORIA_ID, 'Despiertas.');
  });
  afterEach(async () => {
    vi.restoreAllMocks();
    await db.cerrar();
  });

  it('guarda el hecho citado con su frase real y descarta el otro con una línea en el log', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const p = new ConReintentos(new ConRegistro(new ProveedorSimulado({ guionJson: [decision(), EXTRACCION], guionTexto: [PROSA] }), db));
    await jugarTurnoCompleto({ db, proveedor: p, historiaId: HISTORIA_ID, entradaJugador: 'Miro' });
    const hechos = (await listarHechos(db, HISTORIA_ID)).filter((h) => h.texto.startsWith('Kaede'));
    expect(hechos.map((h) => [h.texto, h.cita])).toEqual([['Kaede esconde la carta', 'Kaede esconde la carta bajo el abrigo']]);
    expect(error.mock.calls.some((c) => String(c[0]).includes('validador') && String(c[0]).includes('Kaede quema la carta'))).toBe(true);
  });
});

describe('el mensaje del extractor y los datos fijos', () => {
  const caso: CasoExtractor = {
    id: 'prueba', nota: '', fuente: 'test#1', entradaJugador: 'Miro', prosa: 'p',
    enEscena: ['aurelia', 'ysolde'], momento: 'D1', esperado: {},
  };

  it('lista alias, rasgos, edad y parentescos públicos de los presentes, nunca los secretos', () => {
    const contexto = contextoDeCaso(caso, cargarMundoDelBanco());
    const reparto = new Map(contexto.reparto);
    reparto.set('aurelia', { ...reparto.get('aurelia')!, parentescos: [{ con: 'ysolde', relacion: 'primo', secreto: true }] });
    const texto = mensajeExtractor({ ...contexto, reparto });
    expect(texto).toContain('{p:aurelia} Aurelia Vantrel — también «la princesa»');
    expect(texto).toContain('28 años');
    expect(texto).toContain('sin parentesco con {p:oberon}');
    expect(texto).toContain('se le reconoce por el bastón');
    expect(texto).not.toContain('primo');
  });
});

describe('el post-proceso resuelve las marcas del extractor (F7)', () => {
  let db: Db;
  beforeEach(async () => {
    ({ db } = await sembrar());
    await guardarPersonaje(db, {
      ...personajeDePrueba('orso', 'Orso Vainbrecht'),
      fijos: { ...fijosDePrueba(), epiteto: 'el revisor del chaleco gris' },
    });
    await abrirHistoria(db, HISTORIA_ID, 'Despiertas.');
  });
  afterEach(async () => {
    vi.restoreAllMocks();
    await db.cerrar();
  });

  /** Juega un turno con Orso en escena (sin presentar) y devuelve los hechos, los mensajes del extractor y el log. */
  async function jugar(hechos: unknown[], prosa: string) {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const conOrso: DecisionDirector = { ...decision(), enEscena: [{ personajeId: 'orso', motivo: 'revisa' }] };
    const sim = new ProveedorSimulado({ guionJson: [conOrso, { ...EXTRACCION_VACIA, hechos }], guionTexto: [prosa] });
    const mensajes: string[] = [];
    const original = sim.generarJson.bind(sim);
    sim.generarJson = (async (o: Parameters<typeof original>[0]) => {
      if (o.etiqueta?.paso === 'extractor') mensajes.push(o.usuario);
      return original(o);
    }) as typeof sim.generarJson;
    const p = new ConReintentos(new ConRegistro(sim, db));
    await jugarTurnoCompleto({ db, proveedor: p, historiaId: HISTORIA_ID, entradaJugador: 'Espero' });
    const guardados = (await listarHechos(db, HISTORIA_ID)).filter((h) => h.texto.includes('Orso'));
    const validador = error.mock.calls.filter((c) => String(c[0]).includes('validador'));
    return { guardados, mensajes, validador };
  }

  it('un hecho con {p:orso} se guarda con el nombre canónico y la regla 2 no lo descarta', async () => {
    const { guardados, mensajes, validador } = await jugar(
      [{
        texto: '{p:orso} pidió el billete', cita: 'El revisor del chaleco gris te pide el billete',
        importancia: 3, anclado: false, entidades: ['orso'], alcance: 'ninguno',
      }],
      'El revisor del chaleco gris te pide el billete. Esperas sin moverte.',
    );
    expect(guardados.map((h) => h.texto)).toEqual(['Orso Vainbrecht pidió el billete']);
    expect(validador).toEqual([]);
    expect(mensajes.length).toBeGreaterThan(0);
    expect(mensajes.every((m) => !m.includes('Orso'))).toBe(true);
  });

  it('el pasaje llega literal: un hecho cuya cita es «Soy Orso» se guarda', async () => {
    const prosa = '—Soy Orso —dice el revisor del chaleco gris, y te tiende la mano.';
    const { guardados, mensajes, validador } = await jugar(
      [{
        texto: '{p:orso} se presentó al protagonista', cita: 'Soy Orso',
        importancia: 3, anclado: false, entidades: ['orso'], alcance: 'ninguno',
      }],
      prosa,
    );
    expect(mensajes[0]).toContain(prosa);
    expect(validador).toEqual([]);
    expect(guardados.map((h) => [h.texto, h.cita])).toEqual([['Orso Vainbrecht se presentó al protagonista', 'Soy Orso']]);
  });

  it('{p:__jugador__} se guarda con el nombre del protagonista, no como «alguien»', async () => {
    const { guardados } = await jugar(
      [{
        texto: '{p:__jugador__} le dio el billete a {p:orso}', cita: 'Le das el billete al revisor del chaleco gris',
        importancia: 3, anclado: false, entidades: ['{p:__jugador__}', 'orso'], alcance: 'ninguno',
      }],
      'Le das el billete al revisor del chaleco gris. Lo mira sin prisa.',
    );
    expect(guardados.map((h) => h.texto)).toEqual(['Nadie le dio el billete a Orso Vainbrecht']);
  });

  it('una marca escrita en un campo de id se queda en el id, no se pierde', async () => {
    const { guardados } = await jugar(
      [{
        texto: '{p:orso} pidió el billete', cita: 'El revisor del chaleco gris te pide el billete',
        importancia: 3, anclado: false, entidades: ['{p:orso}'], alcance: 'ninguno',
      }],
      'El revisor del chaleco gris te pide el billete. Esperas sin moverte.',
    );
    expect(guardados.map((h) => h.entidades)).toEqual([['orso']]);
  });

  it('el extractor ve el alias opaco del oculto y lo que escribe con él vuelve al nombre y al id', async () => {
    const alias = aliasOpaco('orso', HISTORIA_ID);
    const { guardados, mensajes, validador } = await jugar(
      [{
        texto: `{p:${alias}} pidió el billete`, cita: 'El revisor del chaleco gris te pide el billete',
        importancia: 3, anclado: false, entidades: [`{p:${alias}}`], alcance: 'ninguno',
      }],
      'El revisor del chaleco gris te pide el billete. Esperas sin moverte.',
    );
    expect(mensajes[0]).toContain(`{p:${alias}} el revisor del chaleco gris`);
    expect(mensajes.every((m) => !m.toLowerCase().includes('orso'))).toBe(true);
    expect(validador).toEqual([]);
    expect(guardados.map((h) => [h.texto, h.entidades])).toEqual([['Orso Vainbrecht pidió el billete', ['orso']]]);
  });
});

describe('el lugar donde acaba el protagonista (F7b)', () => {
  let db: Db;
  beforeEach(async () => {
    ({ db } = await sembrar());
    await abrirHistoria(db, HISTORIA_ID, 'Despiertas.');
  });
  afterEach(async () => {
    vi.restoreAllMocks();
    await db.cerrar();
  });

  async function jugar(extraccion: Record<string, unknown>) {
    const p = new ConReintentos(new ConRegistro(new ProveedorSimulado({
      guionJson: [decision(), { ...EXTRACCION_VACIA, ...extraccion }], guionTexto: [PROSA],
    }), db));
    const turno = await jugarTurnoCompleto({ db, proveedor: p, historiaId: HISTORIA_ID, entradaJugador: 'Miro' });
    return (await obtenerTurno(db, turno.id))!;
  }

  it('lo guarda en el turno', async () => {
    const turno = await jugar({ lugarDelProtagonista: ' Cocinas del palacio ' });
    expect(turno.lugarFinal).toBe('Cocinas del palacio');
  });

  it('vacío, el turno queda sin lugar', async () => {
    const turno = await jugar({ lugarDelProtagonista: '' });
    expect(turno.lugarFinal).toBeNull();
  });

  it('si guardarlo falla, el resto del post-proceso sigue y el turno queda con memoria ok', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const original = db.query.bind(db) as (sql: string, params?: unknown[]) => Promise<unknown>;
    (db as { query: unknown }).query = async (sql: string, params?: unknown[]) => {
      if (/SET lugar_final/.test(sql)) throw new Error('fallo simulado');
      return original(sql, params);
    };
    const turno = await jugar({
      lugarDelProtagonista: 'Cocinas del palacio',
      hechos: EXTRACCION.hechos.slice(0, 1),
    });
    expect(turno.lugarFinal).toBeNull();
    expect(turno.memoria).toBe('ok');
    expect((await listarHechos(db, HISTORIA_ID)).some((h) => h.texto === 'Kaede esconde la carta')).toBe(true);
    expect(error.mock.calls.some((c) => String(c[0]).includes('lugar'))).toBe(true);
  });
});
