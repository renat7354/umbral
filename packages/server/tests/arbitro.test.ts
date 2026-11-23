import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '../src/db/client.js';
import { listarLlamadas } from '../src/db/repos/llamada.js';
import {
  arbitrar,
  sanearIntento,
  type ContextoArbitro,
  type ContextoSaneado,
  type IntentoPropuesto,
} from '../src/engine/arbitro.js';
import { ConRegistro } from '../src/llm/con-registro.js';
import { mensajeArbitro } from '../src/engine/prompts/arbitro.js';
import { ProveedorSimulado } from '../src/llm/simulado.js';
import type { ProveedorModelo } from '../src/llm/provider.js';
import { sembrar } from './ayuda.js';

const ENTRADA = 'Fuerzo la puerta con el hombro mientras Gorm da la espalda.';

function ctx(extra: Partial<ContextoSaneado> = {}): ContextoSaneado {
  return {
    ejes: ['cuerpo', 'destreza'],
    presentes: ['gorm', 'luz'],
    conBandas: new Set(['gorm']),
    obstaculos: new Set(['puerta-vieja']),
    entradaJugador: ENTRADA,
    hechosVivos: new Map([
      ['h-gorm', ['gorm']],
      ['h-otro', ['luz']],
    ]),
    aliadosPresentes: 0,
    ...extra,
  };
}

function intento(extra: Partial<IntentoPropuesto> = {}): IntentoPropuesto {
  return { clave: 'cuerpo', oposicion: 'gorm', acto: 'Fuerzo la puerta con el hombro', factores: [], ...extra };
}

const factor = (
  tipo: IntentoPropuesto['factores'][number]['tipo'],
  apoyo: { hechoId: string | null; cita: string | null },
  a_favor = true,
) => ({ tipo, a_favor, apoyo });

describe('sanearIntento', () => {
  it('un intento válido pasa tal cual', () => {
    const { intento: i, descartes } = sanearIntento(intento(), ctx());
    expect(i).toEqual({ clave: 'cuerpo', oposicion: 'gorm', acto: 'Fuerzo la puerta con el hombro', factores: [] });
    expect(descartes).toEqual([]);
  });

  it('una clave que no es un eje devuelve null con su descarte', () => {
    const r = sanearIntento(intento({ clave: 'carisma' }), ctx());
    expect(r.intento).toBeNull();
    expect(r.descartes[0]).toMatch(/carisma/);
  });

  it('una oposición ausente o sin bandas pasa a normal', () => {
    for (const oposicion of ['luz', 'nadie']) {
      const r = sanearIntento(intento({ oposicion }), ctx());
      expect(r.intento?.oposicion).toBe('normal');
      expect(r.descartes).toHaveLength(1);
    }
  });

  it('un obstáculo y normal se aceptan', () => {
    expect(sanearIntento(intento({ oposicion: 'puerta-vieja' }), ctx()).intento?.oposicion).toBe('puerta-vieja');
    expect(sanearIntento(intento({ oposicion: 'normal' }), ctx()).intento?.oposicion).toBe('normal');
  });

  it('un presente con bandas que no está presente pasa a normal', () => {
    const r = sanearIntento(intento(), ctx({ presentes: ['luz'] }));
    expect(r.intento?.oposicion).toBe('normal');
  });

  it('un acto que no está en la entrada devuelve null', () => {
    const r = sanearIntento(intento({ acto: 'Derribo la puerta a patadas' }), ctx());
    expect(r.intento).toBeNull();
    expect(r.descartes[0]).toMatch(/acto/);
  });

  it('el acto se compara normalizado: sin tildes ni mayúsculas', () => {
    const r = sanearIntento(intento({ acto: 'FUERZO LA PUERTA, con el hombro' }), ctx());
    expect(r.intento).not.toBeNull();
  });

  it('un acto que es un trozo de una palabra no cuenta', () => {
    expect(sanearIntento(intento({ acto: 'puert' }), ctx()).intento).toBeNull();
  });

  it('un hecho de apoyo muerto descarta el factor', () => {
    const r = sanearIntento(intento({ factores: [factor('preparacion', { hechoId: 'h-muerto', cita: null })] }), ctx());
    expect(r.intento?.factores).toEqual([]);
    expect(r.descartes[0]).toMatch(/h-muerto/);
  });

  it('un hecho vivo apoya un factor que no anula', () => {
    const r = sanearIntento(intento({ factores: [factor('terreno', { hechoId: 'h-otro', cita: null }, false)] }), ctx());
    expect(r.intento?.factores).toEqual([{ tipo: 'terreno', aFavor: false, anula: false }]);
  });

  it('un factor que anula con un hecho que no trata del oponente se descarta', () => {
    const r = sanearIntento(
      intento({ factores: [factor('debilidad_conocida', { hechoId: 'h-otro', cita: null })] }),
      ctx(),
    );
    expect(r.intento?.factores).toEqual([]);
  });

  it('un factor que anula con un hecho del oponente anula', () => {
    const r = sanearIntento(
      intento({
        factores: [
          factor('debilidad_conocida', { hechoId: 'h-gorm', cita: null }),
          factor('fortaleza_anulada', { hechoId: 'h-gorm', cita: null }),
        ],
      }),
      ctx(),
    );
    expect(r.intento?.factores.map((f) => f.anula)).toEqual([true, true]);
  });

  it('un factor en contra no anula, aunque su hecho trate del oponente', () => {
    const r = sanearIntento(
      intento({ factores: [factor('debilidad_conocida', { hechoId: 'h-gorm', cita: null }, false)] }),
      ctx(),
    );
    expect(r.intento?.factores).toEqual([{ tipo: 'debilidad_conocida', aFavor: false, anula: false }]);
  });

  it('un factor que anula no vale si la oposición pasó a normal', () => {
    const r = sanearIntento(
      intento({ oposicion: 'luz', factores: [factor('fortaleza_anulada', { hechoId: 'h-otro', cita: null })] }),
      ctx(),
    );
    expect(r.intento?.oposicion).toBe('normal');
    expect(r.intento?.factores).toEqual([]);
  });

  it('un factor que anula apoyado solo en una cita se descarta', () => {
    const r = sanearIntento(
      intento({ factores: [factor('debilidad_conocida', { hechoId: null, cita: 'da la espalda' })] }),
      ctx(),
    );
    expect(r.intento?.factores).toEqual([]);
  });

  it('un factor por cita exige que la cita esté en la entrada', () => {
    const r = sanearIntento(intento({ factores: [factor('sorpresa', { hechoId: null, cita: 'sin que nadie mire' })] }), ctx());
    expect(r.intento?.factores).toEqual([]);
  });

  it('solo se queda el primer factor apoyado en una cita', () => {
    const r = sanearIntento(
      intento({
        factores: [
          factor('sorpresa', { hechoId: null, cita: 'da la espalda' }),
          factor('terreno', { hechoId: null, cita: 'con el hombro' }),
          factor('preparacion', { hechoId: 'h-otro', cita: null }),
        ],
      }),
      ctx(),
    );
    expect(r.intento?.factores.map((f) => f.tipo)).toEqual(['sorpresa', 'preparacion']);
    expect(r.descartes).toHaveLength(1);
  });

  it('un factor por cita descartado no gasta el cupo', () => {
    const r = sanearIntento(
      intento({
        factores: [
          factor('sorpresa', { hechoId: null, cita: 'inventada del todo' }),
          factor('terreno', { hechoId: null, cita: 'con el hombro' }),
        ],
      }),
      ctx(),
    );
    expect(r.intento?.factores.map((f) => f.tipo)).toEqual(['terreno']);
  });

  it('numero sin dos aliados se descarta, con dos se queda', () => {
    const f = [factor('numero', { hechoId: 'h-otro', cita: null })];
    expect(sanearIntento(intento({ factores: f }), ctx({ aliadosPresentes: 1 })).intento?.factores).toEqual([]);
    expect(sanearIntento(intento({ factores: f }), ctx({ aliadosPresentes: 2 })).intento?.factores).toHaveLength(1);
  });

  it('un factor numero descartado por falta de aliados no gasta el cupo de cita', () => {
    const r = sanearIntento(
      intento({
        factores: [
          factor('numero', { hechoId: null, cita: 'da la espalda' }),
          factor('sorpresa', { hechoId: null, cita: 'con el hombro' }),
        ],
      }),
      ctx({ aliadosPresentes: 0 }),
    );
    expect(r.intento?.factores.map((f) => f.tipo)).toEqual(['sorpresa']);
  });
});

const CONTEXTO: ContextoArbitro = {
  entradaJugador: ENTRADA,
  ejes: [{ clave: 'cuerpo', nombre: 'Cuerpo', descripcion: 'Fuerza.' }],
  presentes: [{ id: 'gorm', nombre: 'Gorm', resena: 'Un guardia.', conBandas: true }],
  obstaculos: [],
  hechos: [],
  aliados: [],
};

describe('arbitrar', () => {
  let errores: ReturnType<typeof vi.spyOn>;
  beforeEach(() => {
    errores = vi.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => errores.mockRestore());

  it('con un proveedor que lanza, devuelve null y registra el error', async () => {
    const proveedor = {
      nombre: 'roto', esReal: true,
      generarJson: async () => { throw new Error('caído'); },
      generarStream: () => (async function* () {})(),
    } as unknown as ProveedorModelo;
    const r = await arbitrar(proveedor, CONTEXTO, { paso: 'arbitro' });
    expect(r.intento).toBeNull();
    expect(errores).toHaveBeenCalled();
  });

  it('devuelve el intento que propone el modelo', async () => {
    const propuesto = intento();
    const proveedor = new ProveedorSimulado({ alArbitrar: () => ({ intento: propuesto }) });
    expect((await arbitrar(proveedor, CONTEXTO, { paso: 'arbitro' })).intento).toEqual(propuesto);
  });

  it('por defecto el simulado no propone ninguna tirada', async () => {
    expect((await arbitrar(new ProveedorSimulado({}), CONTEXTO, { paso: 'arbitro' })).intento).toBeNull();
  });

  it('el prompt lleva la entrada y los ejes', async () => {
    let usuario = '';
    const proveedor = new ProveedorSimulado({ alArbitrar: (o) => { usuario = o.usuario; return { intento: null }; } });
    await arbitrar(proveedor, CONTEXTO, { paso: 'arbitro' });
    expect(usuario).toContain(ENTRADA);
    expect(usuario).toContain('cuerpo');
    expect(usuario).toContain('[gorm]');
  });

  it('el mensaje nunca lleva cifras, letras de banda ni la clase del obstáculo', () => {
    const mensaje = mensajeArbitro({
      ...CONTEXTO,
      presentes: [{ id: 'gorm', nombre: 'Gorm', resena: 'Un guardia fuerte.', conBandas: true }],
      obstaculos: [{ id: 'puerta-vieja', nombre: 'Puerta vieja', lugar: 'el sótano', clase: 'extremo' }],
    });
    expect(mensaje).toContain('puerta-vieja');
    expect(mensaje).not.toMatch(/\d/);
    expect(mensaje).not.toMatch(/(?<![\p{L}\d])[A-E][+-]?(?![\p{L}\d])/u);
    expect(mensaje).not.toMatch(/extremo|dificil|facil/i);
  });

  it('el mensaje dice quién va con el protagonista, o que nadie', () => {
    expect(mensajeArbitro({ ...CONTEXTO, aliados: ['Kaede', 'Orso'] })).toContain('Van contigo: Kaede, Orso.');
    expect(mensajeArbitro({ ...CONTEXTO, aliados: [] })).toContain('Nadie va contigo.');
  });
});

describe('el paso arbitro', () => {
  let db: Db;
  beforeEach(async () => {
    ({ db } = await sembrar());
  });
  afterEach(async () => {
    await db.cerrar();
  });

  it('queda en llamada_modelo', async () => {
    const proveedor = new ConRegistro(new ProveedorSimulado({}), db);
    await arbitrar(proveedor, CONTEXTO, { paso: 'arbitro', historiaId: 'h', turnoId: 't' });
    const filas = await listarLlamadas(db);
    expect(filas.map((f) => [f.paso, f.ok, f.historiaId, f.turnoId])).toEqual([['arbitro', true, 'h', 't']]);
  });
});
