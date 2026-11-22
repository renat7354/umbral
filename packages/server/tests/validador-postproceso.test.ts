/** El post-proceso pasa cada hecho por el validador; el mensaje del extractor no imprime secretos. */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { DecisionDirector } from '@umbral/shared';
import type { Db } from '../src/db/client.js';
import { HISTORIA_ID, sembrar } from './ayuda.js';
import { ProveedorSimulado } from '../src/llm/simulado.js';
import { ConReintentos } from '../src/llm/index.js';
import { ConRegistro } from '../src/llm/con-registro.js';
import { abrirHistoria, jugarTurnoCompleto } from '../src/engine/turno.js';
import { listarHechos } from '../src/db/repos/memoria.js';
import { EXTRACCION_VACIA } from '../src/engine/postproceso.js';
import { mensajeExtractor } from '../src/engine/prompts/extractor.js';
import { cargarMundoDelBanco, contextoDeCaso } from '../eval/contexto.js';
import type { CasoExtractor } from '../eval/tipos.js';

const decision = (): DecisionDirector => ({
  enEscena: [{ personajeId: 'kaede', motivo: 'sigue' }], entran: [], salen: [], memoriasUsadas: [],
  hiloQueAvanza: null, compas: 'tension', reacciones: [], relacionesDelHilo: [], formativo: [],
  personajeNuevoNecesario: null, notaParaNarrador: 'Breve.',
  escena: { accion: 'continua', salto: null, nueva: null }, avance: 'breve', clima: null,
  ofertaDeSalto: null, ecoAlJugador: null, presenta: [],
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
    expect(texto).toContain('[aurelia] Aurelia Vantrel — también «la princesa»');
    expect(texto).toContain('28 años');
    expect(texto).toContain('sin parentesco con [oberon]');
    expect(texto).toContain('se le reconoce por el bastón');
    expect(texto).not.toContain('primo');
  });
});
