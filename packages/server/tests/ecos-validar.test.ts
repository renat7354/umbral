import { describe, expect, it } from 'vitest';
import type { Eco } from '@umbral/shared';
import { JUGADOR, MULTITUD } from '@umbral/shared';
import {
  MAX_ECOS_POR_PASADA,
  validarEcos,
  type ContextoValidacion,
  type PropuestaEco,
} from '../src/engine/ecos/validar.js';

function ctx(over: Partial<ContextoValidacion> = {}): ContextoValidacion {
  return {
    minutoActual: 1000,
    hechos: new Map([
      ['hp', { texto: 'Rompió el cristal ante todos', alcance: 'publico', testigos: ['orso', '__jugador__', MULTITUD], importancia: 4, lugar: 'vagón 3', entidades: [] }],
      ['hr', { texto: 'Dejó marcado a Orso en privado', alcance: 'reservado', testigos: ['kaede', '__jugador__'], importancia: 3, lugar: 'vagón 3', entidades: [] }],
      ['hi', { texto: 'Confesó su secreto a Kaede', alcance: 'intimo', testigos: ['kaede', '__jugador__'], importancia: 5, lugar: 'vagón 3', entidades: [] }],
    ]),
    existentes: [],
    vinculos: new Map([
      ['kaede→mira', 70],
      ['kaede→teodor', 20],
      ['orso→mira', 70],
      [`${MULTITUD}→mira`, 70],
    ]),
    // kaede está a Recelo hacia el protagonista; orso aprecia
    relacionConJugador: new Map([['kaede', 30], ['orso', 62]]),
    afiliaciones: new Map(),
    ubicaciones: new Map([
      ['mira', 'vagón 3'],
      ['teodor', 'vagón 9'],
    ]),
    validos: new Set(['kaede', 'orso', 'mira', 'teodor']),
    menores: new Set(),
    ...over,
  };
}

function p(over: Partial<PropuestaEco> = {}): PropuestaEco {
  return {
    hechoId: 'hr',
    desde: 'kaede',
    hacia: 'mira',
    salto: 1,
    version: 'Dejó marcado a Orso en privado',
    fiel: true,
    motivo: 'le preocupa que lo castiguen',
    tipoMotivo: 'preocupacion',
    medio: 'una nota',
    reaccion: 'baja',
    naturaleza: 'lo cuenta en voz baja',
    romantico: false,
    minutosDeViaje: 60,
    ...over,
  };
}

function ecoGuardado(over: Partial<Eco> = {}): Eco {
  return {
    id: 'e-1',
    historiaId: 'h',
    hechoId: 'hr',
    turnoOrigenId: null,
    desde: 'kaede',
    hacia: 'mira',
    salto: 1,
    version: 'x',
    fiel: true,
    motivo: 'le preocupa que lo castiguen',
    tipoMotivo: 'preocupacion',
    medio: 'una nota',
    reaccion: 'baja',
    naturaleza: 'lo cuenta',
    llegaEn: 900,
    aplicado: false,
    alJugadorEn: null, alJugadorMedio: null, alJugadorQuien: null,
    ...over,
  };
}

describe('validarEcos', () => {
  it('acepta una propuesta válida', () => {
    const r = validarEcos([p()], ctx());
    expect(r.aceptados).toHaveLength(1);
    expect(r.descartes).toHaveLength(0);
  });

  it('rechaza un eco cuyo origen no es testigo', () => {
    // orso es cercano a mira y hay motivo: solo la regla del testigo puede rechazarlo
    const r = validarEcos([p({ desde: 'orso' })], ctx());
    expect(r.aceptados).toHaveLength(0);
    expect(r.descartes).toHaveLength(1);
    expect(r.descartes[0]).toContain('el origen no es testigo');
  });

  it('la multitud solo cuenta lo público', () => {
    const r = validarEcos([p({ desde: MULTITUD })], ctx());
    expect(r.aceptados).toHaveLength(0);
    expect(r.descartes[0]).toContain('el origen no es testigo');
    expect(validarEcos([p({ hechoId: 'hp', desde: MULTITUD, hacia: 'teodor', tipoMotivo: 'chisme', motivo: '' })], ctx()).aceptados).toHaveLength(1);
  });

  it('nadie se entera de lo que ya presenció ni dos veces de lo mismo', () => {
    // orso presenció hr y es cercano a kaede: solo "ya lo presenció" puede rechazarlo
    const base = ctx();
    const hechos = new Map(base.hechos);
    hechos.set('hr', { ...base.hechos.get('hr')!, testigos: ['kaede', 'orso', '__jugador__'] });
    const vinculos = new Map(base.vinculos).set('orso→kaede', 70);
    const r = validarEcos([p({ desde: 'orso', hacia: 'kaede' })], ctx({ hechos, vinculos }));
    expect(r.aceptados).toHaveLength(0);
    expect(r.descartes[0]).toContain('ya lo presenció');
    const yaSabe = ctx({ existentes: [ecoGuardado({ hechoId: 'hr', hacia: 'mira' })] });
    expect(validarEcos([p()], yaSabe).aceptados).toHaveLength(0);
  });

  it('lo reservado no da un segundo salto', () => {
    const previo = ecoGuardado({ hechoId: 'hr', desde: 'kaede', hacia: 'mira', salto: 1, aplicado: true });
    // mira→teodor es cercano: solo el tope de saltos puede rechazarlo
    const vinculos = new Map(ctx().vinculos).set('mira→teodor', 70);
    const r = validarEcos([p({ desde: 'mira', hacia: 'teodor', salto: 2 })], ctx({ existentes: [previo], vinculos }));
    expect(r.aceptados).toHaveLength(0);
    expect(r.descartes[0]).toContain('no da salto 2');
  });

  it('lo íntimo no da un segundo salto', () => {
    const previo = ecoGuardado({ hechoId: 'hi', desde: 'kaede', hacia: 'mira', salto: 1, aplicado: true });
    const vinculos = new Map(ctx().vinculos).set('mira→teodor', 70);
    const r = validarEcos(
      [p({ hechoId: 'hi', desde: 'mira', hacia: 'teodor', salto: 2, tipoMotivo: 'miedo', motivo: 'teme que la culpen a ella' })],
      ctx({ existentes: [previo], vinculos }),
    );
    expect(r.aceptados).toHaveLength(0);
    expect(r.descartes[0]).toContain('no da salto 2');
  });

  it('el protagonista nunca es origen de un rumor', () => {
    // el protagonista es testigo de hr y se le da un vínculo cercano con mira: solo la regla del origen puede rechazarlo
    const vinculos = new Map(ctx().vinculos).set(`${JUGADOR}→mira`, 70);
    const r = validarEcos([p({ desde: JUGADOR })], ctx({ vinculos }));
    expect(r.aceptados).toHaveLength(0);
    expect(r.descartes[0]).toContain('origen no válido');
  });

  it('el origen debe ser un personaje con ficha o la multitud', () => {
    // 'fantasma' es testigo y cercano a mira, pero no está entre los válidos
    const base = ctx();
    const hechos = new Map(base.hechos);
    hechos.set('hr', { ...base.hechos.get('hr')!, testigos: ['kaede', 'fantasma', '__jugador__'] });
    const vinculos = new Map(base.vinculos).set('fantasma→mira', 70);
    const r = validarEcos([p({ desde: 'fantasma' })], ctx({ hechos, vinculos }));
    expect(r.aceptados).toHaveLength(0);
    expect(r.descartes[0]).toContain('origen no válido');
  });

  it('el segundo salto exige que el primero ya haya llegado', () => {
    const pendiente = ecoGuardado({ hechoId: 'hp', desde: 'orso', hacia: 'mira', salto: 1, aplicado: false });
    const r = validarEcos(
      [p({ hechoId: 'hp', desde: 'mira', hacia: 'teodor', salto: 2, tipoMotivo: 'chisme' })],
      ctx({ existentes: [pendiente] }),
    );
    expect(r.aceptados).toHaveLength(0);
    expect(r.descartes[0]).toContain('el segundo salto no sale de quien recibió el primero');
  });

  it('el segundo salto sale de quien recibió el primero, solo en lo público', () => {
    const previo = ecoGuardado({ hechoId: 'hp', desde: 'orso', hacia: 'mira', salto: 1, aplicado: true });
    const ok = validarEcos([p({ hechoId: 'hp', desde: 'mira', hacia: 'teodor', salto: 2, fiel: false, version: 'dicen que le escupió' })], ctx({ existentes: [previo] }));
    expect(ok.aceptados).toHaveLength(1);
    // el segundo salto sí admite deformación: se conserva
    expect(ok.aceptados[0]!.propuesta).toMatchObject({ fiel: false, version: 'dicen que le escupió' });
    expect(ok.aceptados[0]!.llegaEn).toBe(1720);
    expect(validarEcos([p({ hechoId: 'hp', desde: 'kaede', hacia: 'teodor', salto: 2 })], ctx({ existentes: [previo] })).aceptados).toHaveLength(0);
  });

  it('lo reservado solo va a alguien cercano', () => {
    expect(validarEcos([p({ hacia: 'teodor' })], ctx()).aceptados).toHaveLength(0);
  });

  it('a un enemigo solo por interés o traición, nunca a un desconocido', () => {
    expect(validarEcos([p({ hacia: 'teodor', tipoMotivo: 'interes', motivo: 'quiere perjudicar a Orso' })], ctx()).aceptados).toHaveLength(1);
    expect(validarEcos([p({ hacia: 'orso', tipoMotivo: 'interes', motivo: 'quiere perjudicar a alguien' })], ctx()).aceptados).toHaveLength(0);
  });

  it('lo reservado también va a quien comparte afiliación, sin vínculo', () => {
    const vinculos = new Map<string, number>();
    const mismos = ctx({ vinculos, afiliaciones: new Map([['kaede', 'consejo'], ['teodor', 'consejo']]) });
    expect(validarEcos([p({ hacia: 'teodor' })], mismos).aceptados).toHaveLength(1);
    const distintos = ctx({ vinculos, afiliaciones: new Map([['kaede', 'consejo'], ['teodor', 'gremio']]) });
    expect(validarEcos([p({ hacia: 'teodor' })], distintos).aceptados).toHaveLength(0);
    // sin afiliación en ninguno de los dos lados no cuenta como misma
    expect(validarEcos([p({ hacia: 'teodor' })], ctx({ vinculos })).aceptados).toHaveLength(0);
  });

  it('a un enemigo también por traición', () => {
    expect(validarEcos([p({ hacia: 'teodor', tipoMotivo: 'traicion', motivo: 'quiere hundir a Orso' })], ctx()).aceptados).toHaveLength(1);
    expect(validarEcos([p({ hacia: 'teodor', tipoMotivo: 'chisme', motivo: 'quiere hundir a Orso' })], ctx()).aceptados).toHaveLength(0);
  });

  it('sin motivo, lo no público no viaja', () => {
    expect(validarEcos([p({ motivo: 'porque sí' })], ctx()).aceptados).toHaveLength(0);
  });

  it('lo íntimo solo sale por ruptura de confianza, y una sola vez', () => {
    expect(validarEcos([p({ hechoId: 'hi', tipoMotivo: 'preocupacion' })], ctx()).aceptados).toHaveLength(0);
    expect(validarEcos([p({ hechoId: 'hi', tipoMotivo: 'miedo', motivo: 'teme que la culpen a ella' })], ctx()).aceptados).toHaveLength(1);
    const ya = ecoGuardado({ hechoId: 'hi', hacia: 'teodor' });
    expect(validarEcos([p({ hechoId: 'hi', tipoMotivo: 'miedo', motivo: 'teme que la culpen a ella' })], ctx({ existentes: [ya] })).aceptados).toHaveLength(0);
  });

  it('quien aprecia al protagonista guarda su secreto íntimo, aunque alegue deber', () => {
    const hechos = new Map(ctx().hechos);
    hechos.set('hi', { ...ctx().hechos.get('hi')!, testigos: ['orso', '__jugador__'] });
    const vinculos = new Map(ctx().vinculos);
    // orso→mira 70 ya es cercano: solo la relación con el jugador puede rechazarlo
    const deber = p({ hechoId: 'hi', desde: 'orso', tipoMotivo: 'deber', motivo: 'no soporta cargar sola con ese peso' });
    const r = validarEcos([deber], ctx({ hechos, vinculos }));
    expect(r.aceptados).toHaveLength(0);
    expect(r.descartes[0]).toContain('aprecia al protagonista');
  });

  it('lo íntimo sale de quien está a Recelo o peor, con traición', () => {
    const r = validarEcos([p({ hechoId: 'hi', desde: 'kaede', tipoMotivo: 'traicion', motivo: 'quiere hundirlo ante el consejo' })], ctx());
    expect(r.aceptados).toHaveLength(1);
  });

  it('sin relación conocida con el protagonista, lo íntimo no sale', () => {
    const r = validarEcos(
      [p({ hechoId: 'hi', desde: 'kaede', tipoMotivo: 'traicion', motivo: 'quiere hundirlo ante el consejo' })],
      ctx({ relacionConJugador: new Map() }),
    );
    expect(r.aceptados).toHaveLength(0);
    expect(r.descartes[0]).toContain('aprecia al protagonista');
  });

  it('el primer salto cuenta lo que pasó: una versión deformada se corrige', () => {
    const r = validarEcos([p({ fiel: false, version: 'dicen que le pegó' })], ctx());
    expect(r.aceptados[0]!.propuesta).toMatchObject({ fiel: true, version: ctx().hechos.get('hr')!.texto });
  });

  it('un rumor no llega antes de tiempo', () => {
    expect(validarEcos([p({ minutosDeViaje: 5 })], ctx()).aceptados[0]!.llegaEn).toBe(1030);
    expect(validarEcos([p({ hechoId: 'hp', desde: 'orso', hacia: 'teodor', tipoMotivo: 'chisme', minutosDeViaje: 5 })], ctx()).aceptados[0]!.llegaEn).toBe(1180);
  });

  it('una ubicación vacía o desconocida cuenta como otro lugar', () => {
    const base = ctx();
    const hechos = new Map(base.hechos);
    hechos.set('hr', { ...base.hechos.get('hr')!, lugar: '' });
    const vacias = ctx({ hechos, ubicaciones: new Map([['mira', '']]) });
    expect(validarEcos([p({ minutosDeViaje: 5 })], vacias).aceptados[0]!.llegaEn).toBe(1180);
    const nulas = ctx({ hechos, ubicaciones: new Map([['mira', null]]) });
    expect(validarEcos([p({ minutosDeViaje: 5 })], nulas).aceptados[0]!.llegaEn).toBe(1180);
  });

  it('si el viaje propuesto supera el mínimo, manda el propuesto', () => {
    expect(validarEcos([p({ minutosDeViaje: 500 })], ctx()).aceptados[0]!.llegaEn).toBe(1500);
  });

  it('un tiempo de viaje no finito usa el mínimo', () => {
    expect(validarEcos([p({ minutosDeViaje: NaN })], ctx()).aceptados[0]!.llegaEn).toBe(1030);
    expect(validarEcos([p({ minutosDeViaje: Infinity })], ctx()).aceptados[0]!.llegaEn).toBe(1030);
  });

  it('como mucho cuatro, los de hechos más importantes', () => {
    const base = ctx();
    const hechos = new Map(base.hechos);
    const validos = new Set(base.validos);
    const propuestas: PropuestaEco[] = [];
    for (let i = 1; i <= 6; i++) {
      hechos.set(`q${i}`, { texto: `hecho ${i}`, alcance: 'publico', testigos: [MULTITUD], importancia: i, lugar: 'vagón 3', entidades: [] });
      validos.add(`a${i}`);
      propuestas.push(p({ hechoId: `q${i}`, desde: MULTITUD, hacia: `a${i}`, tipoMotivo: 'chisme', motivo: '' }));
    }
    const r = validarEcos(propuestas, ctx({ hechos, validos }));
    expect(r.aceptados).toHaveLength(MAX_ECOS_POR_PASADA);
    expect(r.aceptados.map((a) => a.propuesta.hechoId).sort()).toEqual(['q3', 'q4', 'q5', 'q6']);
    expect(r.descartes).toHaveLength(2);
    expect(r.descartes.some((d) => d.startsWith('q1 '))).toBe(true);
    expect(r.descartes.some((d) => d.startsWith('q2 '))).toBe(true);
  });
});

describe('la guardia de menores en los rumores (F5)', () => {
  it('rechaza romantico: true si el emisor es menor', () => {
    const r = validarEcos([p({ desde: 'orso', hechoId: 'hp', romantico: true })], ctx({ menores: new Set(['orso']) }));
    expect(r.aceptados).toHaveLength(0);
    expect(r.descartes.join(' ')).toMatch(/menor/);
  });

  it('rechaza romantico: true si el receptor es menor', () => {
    const r = validarEcos([p({ romantico: true })], ctx({ menores: new Set([p().hacia]) }));
    expect(r.aceptados).toHaveLength(0);
  });

  it('rechaza romantico: true si una entidad del hecho de origen es menor, aunque la versión no diga nada', () => {
    const base = ctx();
    const hechos = new Map(base.hechos);
    hechos.set('hr', { ...hechos.get('hr')!, entidades: ['menor_x'] });
    const r = validarEcos([p({ romantico: true, version: 'Se lo contó en el pasillo' })], ctx({ hechos, menores: new Set(['menor_x']) }));
    expect(r.aceptados).toHaveLength(0);
  });

  it('rechaza una versión que cae en la red con un menor implicado, aunque romantico sea false', () => {
    const r = validarEcos([p({ romantico: false, version: 'dicen que es su novio' })], ctx({ menores: new Set([p().hacia]) }));
    expect(r.aceptados).toHaveLength(0);
  });

  it('romantico: true entre adultos pasa', () => {
    expect(validarEcos([p({ romantico: true })], ctx()).aceptados).toHaveLength(1);
  });

  it('rechaza un primer salto infiel cuyo texto de origen cae en la red, que es el que se guardaría', () => {
    const base = ctx();
    const hechos = new Map(base.hechos);
    hechos.set('hr', { ...hechos.get('hr')!, texto: 'Le dio un beso en privado' });
    const r = validarEcos(
      [p({ fiel: false, version: 'Se lo contó en el pasillo', romantico: false })],
      ctx({ hechos, menores: new Set([p().hacia]) }),
    );
    expect(r.aceptados).toHaveLength(0);
    expect(r.descartes.join(' ')).toContain('guardia de menores');
  });

  it('rechaza un segundo salto por una entidad menor del hecho de origen', () => {
    const base = ctx();
    const hechos = new Map(base.hechos);
    hechos.set('hp', { ...hechos.get('hp')!, entidades: ['menor_x'] });
    const previo = ecoGuardado({ hechoId: 'hp', desde: 'orso', hacia: 'mira', salto: 1, aplicado: true });
    const r = validarEcos(
      [p({ hechoId: 'hp', desde: 'mira', hacia: 'teodor', salto: 2, fiel: false, version: 'dicen que fue por él', romantico: true })],
      ctx({ hechos, existentes: [previo], menores: new Set(['menor_x']) }),
    );
    expect(r.aceptados).toHaveLength(0);
    expect(r.descartes.join(' ')).toContain('guardia de menores');
  });

  it('rechaza romantico: true de la multitud, que cuenta como menor', () => {
    const r = validarEcos(
      [p({ hechoId: 'hp', desde: MULTITUD, hacia: 'teodor', tipoMotivo: 'chisme', motivo: '', romantico: true })],
      ctx({ menores: new Set([MULTITUD]) }),
    );
    expect(r.aceptados).toHaveLength(0);
  });
});
