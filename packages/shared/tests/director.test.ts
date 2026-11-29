import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import {
  DecisionDirectorEsquema,
  DecisionGuardadaEsquema,
  DecisionTurnoEsquema,
  TiradaGuardadaEsquema,
  TIPOS_FACTOR,
  decisionDeEmergencia,
  type DecisionDirector,
} from '../src/types/director.js';

/** Una decisión válida mínima, sobre la que van variando los casos. */
function decisionValida(): DecisionDirector {
  return {
    enEscena: [{ personajeId: 'kaede', motivo: 'no se ha movido del vagón' }],
    entran: [{ personajeId: 'orso', motivoDiegetico: 'hace la ronda de billetes' }],
    salen: [],
    memoriasUsadas: ['hecho-1'],
    hiloQueAvanza: { hiloId: 'hilo-1', paso: 'el revisor descubre el compartimento sellado' },
    compas: 'tension',
    reacciones: [],
    relacionesDelHilo: [],
    formativo: [],
    notaParaNarrador: 'Cierra la escena con la puerta abriéndose.',
    escena: { accion: 'continua' as const, salto: null, nueva: null },
    avance: 'breve' as const,
    clima: null,
    ecoAlJugador: null,
    presenta: [],
    pidePersonaje: null, rupturaDeBucle: 'ninguna',
  };
}

describe('DecisionDirectorEsquema', () => {
  it('acepta una decisión bien formada', () => {
    const resultado = DecisionDirectorEsquema.safeParse(decisionValida());
    expect(resultado.success).toBe(true);
  });

  it('rechaza un compás que no existe', () => {
    const resultado = DecisionDirectorEsquema.safeParse({
      ...decisionValida(),
      compas: 'epico',
    });
    expect(resultado.success).toBe(false);
  });

  // La regla de oro del casting: nadie entra sin un motivo del mundo.
  // Si esta prueba deja de fallar, el motor puede meter gente porque le tocaba
  // turno, y eso es exactamente lo que rompe la ilusión.
  it('rechaza una entrada en escena sin motivo diegético', () => {
    const resultado = DecisionDirectorEsquema.safeParse({
      ...decisionValida(),
      entran: [{ personajeId: 'orso', motivoDiegetico: '' }],
    });
    expect(resultado.success).toBe(false);
  });

  it('rechaza una entrada en escena a la que le falta el campo del motivo', () => {
    const resultado = DecisionDirectorEsquema.safeParse({
      ...decisionValida(),
      entran: [{ personajeId: 'orso' }],
    });
    expect(resultado.success).toBe(false);
  });

  it('acepta que no avance ningún hilo', () => {
    const resultado = DecisionDirectorEsquema.safeParse({
      ...decisionValida(),
      hiloQueAvanza: null,
    });
    expect(resultado.success).toBe(true);
  });

  it('exige rasgo y dirección en un suceso formativo', () => {
    const resultado = DecisionDirectorEsquema.safeParse({
      ...decisionValida(),
      formativo: [{ personajeId: 'kaede', suceso: 'la humillaron en público' }],
    });
    expect(resultado.success).toBe(false);
  });

  it('acepta un suceso formativo completo', () => {
    const resultado = DecisionDirectorEsquema.safeParse({
      ...decisionValida(),
      formativo: [
        {
          personajeId: 'kaede',
          suceso: 'la desarmaron delante de todo el vagón y nadie se rió',
          rasgo: 'arrogancia',
          direccion: 'baja',
        },
      ],
    });
    expect(resultado.success).toBe(true);
  });
});

describe('presupuesto de gramática del Director', () => {
  it('no crece sin medirlo contra la API (ver el comentario del esquema)', () => {
    // Si esto falla porque has añadido un campo: comprueba que la API compila
    // el esquema (400 «compiled grammar is too large») y quita otro antes.
    expect(Object.keys(DecisionDirectorEsquema.shape)).toHaveLength(17);
    expect(Object.keys(DecisionDirectorEsquema.shape.enEscena.element.shape)).toHaveLength(2);
  });

  it('las claves de todos los objetos anidados son exactamente estas', () => {
    // Cada ruta de clave del esquema tal como lo compila la API (JSON Schema), a cualquier profundidad.
    // Una clave nueva en `escena.nueva`, `reacciones[]` o `relacionesDelHilo[]` también cuenta.
    const rutas: string[] = [];
    const andar = (s: unknown, ruta: string): void => {
      if (!s || typeof s !== 'object') return;
      const nodo = s as Record<string, unknown>;
      if (nodo.properties && typeof nodo.properties === 'object') {
        for (const [k, v] of Object.entries(nodo.properties)) {
          rutas.push(`${ruta}${k}`);
          andar(v, `${ruta}${k}.`);
        }
      }
      if (nodo.items) andar(nodo.items, `${ruta.replace(/\.$/, '')}[].`);
      for (const k of ['anyOf', 'oneOf', 'allOf']) {
        if (Array.isArray(nodo[k])) for (const x of nodo[k]) andar(x, ruta);
      }
    };
    andar(z.toJSONSchema(DecisionDirectorEsquema), '');
    // Si esto falla, mide el esquema contra la API antes de cambiar la lista (ver el comentario del esquema).
    expect(rutas).toEqual([
      'enEscena', 'enEscena[].personajeId', 'enEscena[].motivo',
      'entran', 'entran[].personajeId', 'entran[].motivoDiegetico',
      'salen', 'salen[].personajeId', 'salen[].motivo',
      'memoriasUsadas',
      'hiloQueAvanza', 'hiloQueAvanza.hiloId', 'hiloQueAvanza.paso',
      'relacionesDelHilo', 'relacionesDelHilo[].deId', 'relacionesDelHilo[].aId', 'relacionesDelHilo[].direccion',
      'relacionesDelHilo[].naturaleza', 'relacionesDelHilo[].motivo', 'relacionesDelHilo[].tipo',
      'compas',
      'reacciones', 'reacciones[].personajeId', 'reacciones[].aQue', 'reacciones[].desde', 'reacciones[].hacia',
      'formativo', 'formativo[].personajeId', 'formativo[].suceso', 'formativo[].rasgo', 'formativo[].direccion',
      'notaParaNarrador',
      'escena', 'escena.accion', 'escena.salto', 'escena.salto.hasta', 'escena.salto.etiqueta',
      'escena.nueva', 'escena.nueva.titulo', 'escena.nueva.lugar', 'escena.nueva.proposito',
      'escena.nueva.condicionSalida', 'escena.laPideElJugador',
      'avance',
      'clima',
      'ecoAlJugador', 'ecoAlJugador.ecoId', 'ecoAlJugador.medio',
      'presenta',
      'pidePersonaje', 'pidePersonaje.papel', 'pidePersonaje.motivo',
      'rupturaDeBucle',
    ]);
  });
});

describe('pidePersonaje (F8b)', () => {
  it('acepta un papel con su motivo', () => {
    const r = DecisionDirectorEsquema.safeParse({
      ...decisionValida(),
      pidePersonaje: { papel: 'una inspectora que viene a evaluar', motivo: 'escena' },
    });
    expect(r.success).toBe(true);
  });

  it('rechaza un motivo que no existe', () => {
    const r = DecisionDirectorEsquema.safeParse({
      ...decisionValida(),
      pidePersonaje: { papel: 'un rival', motivo: 'capricho' },
    });
    expect(r.success).toBe(false);
  });

  it('es obligatorio para el modelo, pero las decisiones guardadas sin él validan con null', () => {
    const { pidePersonaje: _p, ...vieja } = decisionValida();
    expect(DecisionDirectorEsquema.safeParse(vieja).success).toBe(false);
    for (const esquema of [DecisionTurnoEsquema, DecisionGuardadaEsquema]) {
      const r = esquema.safeParse(vieja);
      expect(r.success).toBe(true);
      if (r.success) expect(r.data.pidePersonaje).toBeNull();
    }
  });

  it('la decisión de emergencia no pide a nadie', () => {
    expect(decisionDeEmergencia([]).pidePersonaje).toBeNull();
  });
});

describe('decisionDeEmergencia', () => {
  it('produce una decisión que valida contra el esquema', () => {
    const decision = decisionDeEmergencia(['kaede', 'orso']);
    expect(DecisionDirectorEsquema.safeParse(decision).success).toBe(true);
  });

  it('mantiene en escena a quien ya estaba, y no mete a nadie', () => {
    const decision = decisionDeEmergencia(['kaede', 'orso']);
    expect(decision.enEscena.map((e) => e.personajeId)).toEqual(['kaede', 'orso']);
    expect(decision.entran).toHaveLength(0);
  });

  it('funciona con la escena vacía', () => {
    const decision = decisionDeEmergencia([]);
    expect(DecisionDirectorEsquema.safeParse(decision).success).toBe(true);
    expect(decision.enEscena).toHaveLength(0);
  });
});

describe('DecisionGuardadaEsquema', () => {
  const sinTipo = { deId: 'kaede', aId: 'orso', direccion: 'baja', naturaleza: 'recelo', motivo: 'votó en contra' };

  it('una decisión guardada sin tipo en relacionesDelHilo sigue validando y queda en otro', () => {
    const r = DecisionGuardadaEsquema.safeParse({ ...decisionValida(), relacionesDelHilo: [sinTipo] });
    expect(r.success).toBe(true);
    expect(r.data?.relacionesDelHilo[0]?.tipo).toBe('otro');
  });

  it('el esquema que ve el modelo exige tipo', () => {
    expect(DecisionDirectorEsquema.safeParse({ ...decisionValida(), relacionesDelHilo: [sinTipo] }).success).toBe(false);
  });

  it('un tipo que no existe no valida ni al leer', () => {
    expect(
      DecisionGuardadaEsquema.safeParse({ ...decisionValida(), relacionesDelHilo: [{ ...sinTipo, tipo: 'amoroso' }] }).success,
    ).toBe(false);
  });
});

describe('DecisionTurnoEsquema y lo que escribe el motor', () => {
  const oferta = { hasta: 'dia_siguiente', etiqueta: 'a la mañana siguiente' };

  it('el esquema del modelo no trae ofertaDeSalto ni tirada', () => {
    expect(Object.keys(DecisionDirectorEsquema.shape)).not.toContain('ofertaDeSalto');
    expect(Object.keys(DecisionDirectorEsquema.shape)).not.toContain('tirada');
  });

  it('una decisión antigua con ofertaDeSalto la conserva al leerla', () => {
    const r = DecisionGuardadaEsquema.parse({ ...decisionValida(), ofertaDeSalto: oferta });
    expect(r.ofertaDeSalto).toEqual(oferta);
    expect(r.tirada).toBeNull();
  });

  it('una decisión guardada sin ofertaDeSalto da null', () => {
    const r = DecisionGuardadaEsquema.parse(decisionValida());
    expect(r.ofertaDeSalto).toBeNull();
    expect(r.tirada).toBeNull();
  });

  it('DecisionTurnoEsquema guarda una tirada completa', () => {
    const tirada = {
      clave: 'sigilo', oposicion: 'normal', acto: 'cruzar el vagón sin ser visto',
      factores: [{ tipo: 'preparacion', aFavor: true, anula: false }],
      modificador: 2, dados: [3, 4], resultado: 'exito_con_coste', coste: 'te ve el revisor',
    };
    const r = DecisionTurnoEsquema.parse({ ...decisionValida(), tirada });
    expect(r.tirada?.resultado).toBe('exito_con_coste');
    expect(TIPOS_FACTOR).toContain('sorpresa');
    expect(TiradaGuardadaEsquema.safeParse({ ...tirada, dados: null, coste: null }).success).toBe(true);
    expect(TiradaGuardadaEsquema.safeParse({ ...tirada, factores: [{ tipo: 'suerte', aFavor: true, anula: false }] }).success).toBe(false);
  });
});
