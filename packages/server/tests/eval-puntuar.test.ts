/**
 * La puntuación del banco del extractor. No llama a ningún modelo: las
 * extracciones se construyen a mano.
 */

import { describe, expect, it } from 'vitest';
import { JUGADOR, type TipoVinculo } from '@umbral/shared';
import { mensajeExtractor } from '../src/engine/prompts/extractor.js';
import { CASOS } from '../eval/casos-extractor.js';
import { CASOS_RESERVADOS } from '../eval/casos-reservados.js';
import { PROSAS_E0 } from '../eval/prosas-e0.js';
import { cargadorDeMundos, contextoDeCaso, MUNDO_POR_DEFECTO, NOMBRE_JUGADOR } from '../eval/contexto.js';
import { coincideProhibido, cumpleClaves, normalizar } from '../eval/hechos.js';
import { generarInforme, OCULTO, olvidadosDe, resumir, resumirMemoria, type RespuestaCruda } from '../eval/informe.js';
import { costeUsd, precioDe } from '../src/llm/precios.js';
import {
  alcancePredicho,
  estabilidad,
  matrizConfusion,
  porTipo,
  puntuar,
  puntuarFallo,
  type ExtraccionPuntuable,
} from '../eval/puntuar.js';
import type { Esperado } from '../eval/tipos.js';

type Hecho = ExtraccionPuntuable['hechos'][number];
type Relacion = ExtraccionPuntuable['relaciones'][number];
type EntreEllos = ExtraccionPuntuable['entreEllos'][number];

function hecho(alcance: Hecho['alcance'], texto = 'algo'): Hecho {
  return { texto, cita: texto, importancia: 3, anclado: false, entidades: [], alcance };
}
function relacion(
  personajeId: string,
  direccion: Relacion['direccion'],
  peso: Relacion['peso'],
  tipo: TipoVinculo = 'otro',
): Relacion {
  return { personajeId, direccion, peso, tipo, naturaleza: 'x', motivo: 'y' };
}
function entre(deId: string, aId: string, direccion: EntreEllos['direccion']): EntreEllos {
  return { deId, aId, direccion, tipo: 'otro', naturaleza: 'x', motivo: 'y' };
}
function extraccion(parcial: Partial<ExtraccionPuntuable>): ExtraccionPuntuable {
  return { hechos: [], relaciones: [], entreEllos: [], ...parcial };
}
const aciertos = (esperado: Esperado, e: ExtraccionPuntuable) =>
  puntuar(e, esperado).map((c) => [c.clave, c.acierto]);

describe('puntuar', () => {
  it('alcance requerido: acierta si algún hecho lo lleva, falla si no', () => {
    const esperado: Esperado = { alcance: { requeridos: ['publico'], prohibidos: [] } };
    expect(aciertos(esperado, extraccion({ hechos: [hecho('ninguno'), hecho('publico')] }))).toEqual([
      ['alcance-requerido:publico', true],
    ]);
    expect(aciertos(esperado, extraccion({ hechos: [hecho('reservado')] }))).toEqual([
      ['alcance-requerido:publico', false],
    ]);
  });

  it("alcance prohibido: falla si aparece; 'ninguno' nunca cuenta como alcance", () => {
    const esperado: Esperado = { alcance: { requeridos: [], prohibidos: ['intimo'] } };
    expect(aciertos(esperado, extraccion({ hechos: [hecho('ninguno')] }))).toEqual([
      ['alcance-prohibido:intimo', true],
    ]);
    const fallo = puntuar(extraccion({ hechos: [hecho('intimo', 'Le confesó lo de su hija')] }), esperado);
    expect(fallo[0]?.acierto).toBe(false);
    expect(fallo[0]?.detalle).toContain('Le confesó lo de su hija');
  });

  it('relación presente, dirección y peso: cada uno es su propio punto', () => {
    const esperado: Esperado = {
      relaciones: [{ personajeId: 'oberon', direccion: 'baja', peso: 'grave' }],
    };
    expect(aciertos(esperado, extraccion({ relaciones: [relacion('oberon', 'baja', 'grave')] }))).toEqual([
      ['relacion:oberon', true],
      ['direccion:oberon', true],
      ['peso:oberon', true],
    ]);
    expect(aciertos(esperado, extraccion({ relaciones: [relacion('oberon', 'sube', 'normal')] }))).toEqual([
      ['relacion:oberon', true],
      ['direccion:oberon', false],
      ['peso:oberon', false],
    ]);
    expect(aciertos(esperado, extraccion({ relaciones: [relacion('ysolde', 'baja', 'grave')] }))).toEqual([
      ['relacion:oberon', false],
      ['direccion:oberon', false],
      ['peso:oberon', false],
    ]);
  });

  it('una relación sin dirección ni peso declarados solo puntúa la presencia', () => {
    const esperado: Esperado = { relaciones: [{ personajeId: 'valentina' }] };
    expect(puntuar(extraccion({ relaciones: [relacion('valentina', 'baja', 'grave')] }), esperado)).toHaveLength(1);
  });

  it('sin relación: falla si el personaje aparece', () => {
    const esperado: Esperado = { sinRelacion: ['tobias'] };
    expect(aciertos(esperado, extraccion({ relaciones: [relacion('valentina', 'sube', 'normal')] }))).toEqual([
      ['sin-relacion:tobias', true],
    ]);
    expect(aciertos(esperado, extraccion({ relaciones: [relacion('tobias', 'sube', 'normal')] }))).toEqual([
      ['sin-relacion:tobias', false],
    ]);
  });

  it('sin grave: acierta sin relación o con peso normal, falla con grave', () => {
    const esperado: Esperado = { sinGrave: ['oberon'] };
    expect(aciertos(esperado, extraccion({}))).toEqual([['sin-grave:oberon', true]]);
    expect(aciertos(esperado, extraccion({ relaciones: [relacion('oberon', 'baja', 'normal')] }))).toEqual([
      ['sin-grave:oberon', true],
    ]);
    expect(aciertos(esperado, extraccion({ relaciones: [relacion('oberon', 'baja', 'grave')] }))).toEqual([
      ['sin-grave:oberon', false],
    ]);
  });

  it('entre ellos: respeta el sentido salvo con ambosSentidos, y la dirección si se declara', () => {
    const dirigido: Esperado = { entreEllos: [{ deId: 'oberon', aId: 'ysolde', direccion: 'baja' }] };
    expect(puntuar(extraccion({ entreEllos: [entre('oberon', 'ysolde', 'baja')] }), dirigido)[0]?.acierto).toBe(true);
    expect(puntuar(extraccion({ entreEllos: [entre('oberon', 'ysolde', 'sube')] }), dirigido)[0]?.acierto).toBe(false);
    expect(puntuar(extraccion({ entreEllos: [entre('ysolde', 'oberon', 'baja')] }), dirigido)[0]?.acierto).toBe(false);

    const cualquiera: Esperado = { entreEllos: [{ deId: 'marcus', aId: 'haruto', ambosSentidos: true }] };
    expect(puntuar(extraccion({ entreEllos: [entre('haruto', 'marcus', 'sube')] }), cualquiera)[0]?.acierto).toBe(true);
    expect(puntuar(extraccion({ entreEllos: [entre('marcus', 'haruto', 'baja')] }), cualquiera)[0]?.acierto).toBe(true);
    expect(puntuar(extraccion({ entreEllos: [entre('marcus', 'valentina', 'baja')] }), cualquiera)[0]?.acierto).toBe(false);
  });

  it('entre ellos prohibido: acierta vacío, falla con cualquiera', () => {
    const esperado: Esperado = { entreEllosProhibido: true };
    expect(aciertos(esperado, extraccion({}))).toEqual([['entre-ellos:ninguno', true]]);
    expect(aciertos(esperado, extraccion({ entreEllos: [entre('a', 'b', 'sube')] }))).toEqual([
      ['entre-ellos:ninguno', false],
    ]);
  });

  it('solo puntúa lo declarado', () => {
    expect(puntuar(extraccion({ hechos: [hecho('publico')], relaciones: [relacion('x', 'sube', 'grave')] }), {})).toEqual([]);
  });

  it('inventado: un criterio por patrón; falla si algún hecho coincide', () => {
    const ex = { hechos: [hecho('ninguno', 'Marcus, un hombre de doce años')], relaciones: [], entreEllos: [] };
    const c = puntuar(ex, { patronesProhibidos: ['hombre de doce anos', 'hermano oberon'] });
    expect(c.map((x) => [x.tipo, x.clave, x.acierto])).toEqual([
      ['inventado', 'inventado:0', false],
      ['inventado', 'inventado:1', true],
    ]);
    expect(c[0]!.detalle).toContain('doce años');
  });

  it('olvidado: un criterio por requerido; un hecho con invención no lo cumple', () => {
    const ex = {
      hechos: [hecho('ninguno', 'Tomás dio la chaqueta a su hermano Oberon')],
      relaciones: [],
      entreEllos: [],
    };
    const c = puntuar(ex, {
      hechosRequeridos: [{ claves: ['tomas', 'chaqueta'] }, { claves: ['valentina'] }],
      patronesProhibidos: ['hermano oberon'],
    });
    const olvidos = c.filter((x) => x.tipo === 'olvidado');
    expect(olvidos.map((x) => [x.clave, x.acierto])).toEqual([
      ['requerido:0', false],
      ['requerido:1', false],
    ]);
  });

  it('olvidado: con el nombre del protagonista, «Arrieta» o __jugador__ cumplen una clave «tomas»', () => {
    const esperado: Esperado = { hechosRequeridos: [{ claves: ['tomas', 'herid'] }] };
    const ex = extraccion({ hechos: [hecho('ninguno', '__jugador__ ayudó al herido')] });
    expect(puntuar(ex, esperado, 'Tomás Arrieta')[0]?.acierto).toBe(true);
    expect(puntuar(ex, esperado)[0]?.acierto).toBe(false);
    const ex2 = extraccion({ hechos: [hecho('ninguno', 'Arrieta ayudó al herido')] });
    expect(puntuar(ex2, esperado, 'Tomás Arrieta')[0]?.acierto).toBe(true);
  });

  it('peso: solo el criterio de una relación grave lleva la marca grave', () => {
    const c = puntuar(extraccion({ relaciones: [relacion('oberon', 'baja', 'grave')] }), {
      relaciones: [
        { personajeId: 'oberon', direccion: 'baja', peso: 'grave' },
        { personajeId: 'ysolde', peso: 'normal' },
      ],
      sinGrave: ['marcus'],
    });
    expect(c.filter((x) => x.grave === true).map((x) => x.clave)).toEqual(['peso:oberon']);
    expect(puntuarFallo({ relaciones: [{ personajeId: 'oberon', peso: 'grave' }] }, 'x').find((x) => x.clave === 'peso:oberon')?.grave).toBe(true);
  });

  it('tipo: relación con el protagonista y movimiento entre ellos', () => {
    const ex = {
      hechos: [],
      relaciones: [relacion('valentina', 'sube', 'normal', 'amistad')],
      entreEllos: [{ deId: 'marcus', aId: 'haruto', direccion: 'baja' as const, tipo: 'rivalidad' as const, naturaleza: 'x', motivo: 'y' }],
    };
    const c = puntuar(ex, {
      tipoEsperado: [
        { de: 'valentina', a: JUGADOR, tipo: 'amistad' },
        { de: 'marcus', a: 'haruto', tipo: 'amistad' },
        { de: 'ysolde', a: JUGADOR, tipo: 'amistad' },
      ],
    });
    expect(c.map((x) => [x.tipo, x.acierto])).toEqual([
      ['tipo', true],
      ['tipo', false],
      ['tipo', false],
    ]);
  });

  it('una llamada fallida suspende todos los criterios declarados', () => {
    const esperado: Esperado = { sinGrave: ['oberon'], entreEllosProhibido: true };
    const c = puntuarFallo(esperado, 'la llamada falló');
    expect(c).toHaveLength(2);
    expect(c.every((x) => !x.acierto)).toBe(true);
  });
});

describe('alcance y matriz de confusión', () => {
  it("el alcance predicho es el más repetido sin contar 'ninguno'; a igualdad, el más amplio", () => {
    expect(alcancePredicho(extraccion({}))).toBe('ninguno');
    expect(alcancePredicho(extraccion({ hechos: [hecho('ninguno'), hecho('ninguno')] }))).toBe('ninguno');
    expect(alcancePredicho(extraccion({ hechos: [hecho('intimo'), hecho('intimo'), hecho('publico')] }))).toBe('intimo');
    expect(alcancePredicho(extraccion({ hechos: [hecho('intimo'), hecho('reservado')] }))).toBe('reservado');
  });

  it('cuenta cada par en su celda', () => {
    const m = matrizConfusion([
      { esperado: 'publico', predicho: 'publico' },
      { esperado: 'publico', predicho: 'publico' },
      { esperado: 'publico', predicho: 'reservado' },
      { esperado: 'intimo', predicho: 'reservado' },
      { esperado: 'ninguno', predicho: 'intimo' },
    ]);
    expect(m.publico.publico).toBe(2);
    expect(m.publico.reservado).toBe(1);
    expect(m.intimo.reservado).toBe(1);
    expect(m.ninguno.intimo).toBe(1);
    expect(m.reservado.reservado).toBe(0);
    const total = Object.values(m).reduce(
      (a, fila) => a + Object.values(fila).reduce((b, n) => b + n, 0),
      0,
    );
    expect(total).toBe(5);
  });
});

describe('agregados', () => {
  const criterio = (clave: string, acierto: boolean) => ({
    tipo: 'peso' as const,
    clave,
    descripcion: clave,
    acierto,
  });
  const respuestas = [
    { casoId: 'a', repeticion: 1, criterios: [criterio('p', true), criterio('q', true)] },
    { casoId: 'a', repeticion: 2, criterios: [criterio('p', false), criterio('q', true)] },
    { casoId: 'a', repeticion: 3, criterios: [criterio('p', true), criterio('q', true)] },
  ];

  it('agrupa por tipo', () => {
    expect(porTipo(respuestas).peso).toEqual({ aciertos: 5, total: 6 });
    expect(porTipo(respuestas).alcance).toEqual({ aciertos: 0, total: 0 });
  });

  it('marca como inestable lo que acierta unas veces sí y otras no', () => {
    expect(estabilidad(respuestas)).toEqual([
      { casoId: 'a', clave: 'p', descripcion: 'p', aciertos: 2, total: 3 },
    ]);
  });

  it('coste: nombre exacto o prefijo con fecha; sin precio si no se conoce', () => {
    expect(precioDe('claude-haiku-4-5-20251001')).toEqual({ entrada: 1, salida: 5, lecturaCache: 0.1 });
    expect(precioDe('claude-sonnet-5-5')).toEqual({ entrada: 2, salida: 10, lecturaCache: 0.05 });
    expect(precioDe('otro-modelo')).toBeNull();
    expect(costeUsd('claude-sonnet-5', { entrada: 1_000_000, salida: 100_000, cacheados: 0, escrituraCache: 0 })).toBeCloseTo(3);
  });

  it('el informe se genera con fallos, matriz y comparación', () => {
    const r: RespuestaCruda = {
      casoId: 'acusacion-oberon',
      repeticion: 1,
      ms: 1000,
      uso: { entrada: 5000, salida: 500, cacheados: 0, escrituraCache: 0 },
      reintentos: 0,
      error: null,
      respuesta: { hechos: [hecho('reservado', 'Acusó a Oberon')], relaciones: [], entreEllos: [] },
      alcanceEsperado: 'publico',
      alcancePredicho: 'reservado',
      criterios: [{ tipo: 'alcance', clave: 'k', descripcion: "algún hecho con alcance 'publico'", acierto: false }],
    };
    const actual = { modelo: 'claude-sonnet-5', fecha: 'f2', repeticiones: 1, casos: ['acusacion-oberon'], respuestas: [r], resumen: resumir('claude-sonnet-5', [r]) };
    const previo = { ...actual, fecha: 'f1', resumen: { ...actual.resumen, porTipo: { ...actual.resumen.porTipo, alcance: { aciertos: 1, total: 1 } } } };
    const md = generarInforme([{ actual, comparaciones: [{ etiqueta: 'anterior', ejecucion: previo }] }]);
    expect(md).toContain('Acusó a Oberon');
    expect(md).toContain('▼ baja');
    expect(md).toContain('| publico | 0 | 1 | 0 | 0 |');
  });
});

describe('prosas de E0', () => {
  it('lee las cinco partidas de E0 (seis turnos) y las tres de acusaciones (dos turnos)', () => {
    expect(Object.keys(PROSAS_E0)).toHaveLength(36);
    expect(PROSAS_E0['acusaciones-3#2']?.accion).toContain('anciana del bastón');
    expect(PROSAS_E0['e0-2#2']?.accion).toBe('Me niego a arrodillarme y pido hablar con quien manda');
    expect(PROSAS_E0['e0-2#2']?.prosa.startsWith('No te has arrodillado.')).toBe(true);
    expect(PROSAS_E0['e0-2#2']?.prosa).not.toContain('=== >');
    expect(PROSAS_E0['e0-2#2']?.prosa).not.toMatch(/listo=/);
  });
});

describe('los casos', () => {
  const mundoDe = cargadorDeMundos();
  const todos = [...CASOS, ...CASOS_RESERVADOS];

  it('tienen ids únicos', () => {
    expect(new Set(todos.map((c) => c.id)).size).toBe(todos.length);
  });

  it('unos cincuenta, con los de E0 y casos de cada fin', () => {
    expect(CASOS.length).toBeGreaterThanOrEqual(50);
    expect(CASOS.filter((c) => c.fuente.startsWith('e0-'))).toHaveLength(30);
    expect(CASOS.filter((c) => c.mundoId === 'el-ultimo-tren').length).toBeGreaterThanOrEqual(18);
    const entreEllosConTipo = CASOS.flatMap((c) => c.esperado.tipoEsperado ?? []).filter((t) => t.a !== JUGADOR);
    expect(entreEllosConTipo.length).toBeGreaterThanOrEqual(2);
    const soloEntrada = CASOS.filter((c) =>
      (c.esperado.hechosRequeridos ?? []).some((h) =>
        h.claves.some((k) => cumpleClaves(c.entradaJugador, [k]) && !cumpleClaves(c.prosa, [k])),
      ),
    );
    expect(soloEntrada.length).toBeGreaterThanOrEqual(1);
  });

  it('al menos cuatro acusaciones públicas con grave esperado', () => {
    const acusaciones = CASOS.filter(
      (c) => c.id.startsWith('acusacion-') && (c.esperado.relaciones ?? []).some((r) => r.peso === 'grave'),
    );
    expect(acusaciones.length).toBeGreaterThanOrEqual(4);
  });

  it.each(todos.map((c) => [c.id, c] as const))('%s: personajes reales, prosa y mensaje', (_, caso) => {
    const mundo = mundoDe(caso.mundoId ?? MUNDO_POR_DEFECTO);
    const ids = new Set(mundo.elenco.map((p) => p.personajeId));
    expect(caso.prosa.length).toBeGreaterThan(200);
    expect(caso.nota.length).toBeGreaterThan(20);
    const nombrados = [
      ...caso.enEscena,
      ...(caso.reacciones ?? []).map((r) => r.personajeId),
      ...(caso.esperado.relaciones ?? []).map((r) => r.personajeId),
      ...(caso.esperado.sinRelacion ?? []),
      ...(caso.esperado.sinGrave ?? []),
      ...(caso.esperado.entreEllos ?? []).flatMap((e) => [e.deId, e.aId]),
      ...(caso.esperado.tipoEsperado ?? []).flatMap((t) => [t.de, t.a].filter((x) => x !== JUGADOR)),
    ];
    for (const id of nombrados) expect(ids.has(id), id).toBe(true);
    // Lo que se espera que se mueva tiene que estar en escena.
    for (const r of caso.esperado.relaciones ?? []) expect(caso.enEscena).toContain(r.personajeId);
    for (const e of caso.esperado.entreEllos ?? []) {
      expect(caso.enEscena).toContain(e.deId);
      expect(caso.enEscena).toContain(e.aId);
    }
    const mensaje = mensajeExtractor(contextoDeCaso(caso, mundo));
    expect(mensaje).toContain(caso.prosa);
    expect(mensaje).toContain(caso.nombreJugador ?? NOMBRE_JUGADOR);
    if (mundo.ejes.length) expect(mensaje).toContain(`'${mundo.ejes[0]!.clave}'`);
    for (const p of caso.esperado.patronesProhibidos ?? []) {
      expect(() => new RegExp(p), p).not.toThrow();
      expect(p, 'patron normalizado').toBe(normalizar(p));
      // La invención no está en el texto: si el pasaje la dice, no es invención.
      expect(coincideProhibido(caso.prosa, p), `${p} está en la prosa`).toBe(false);
    }
    for (const h of [...(caso.esperado.hechosRequeridos ?? []), ...(caso.esperado.hechosPermitidos ?? [])]) {
      expect(h.claves.length).toBeGreaterThan(0);
      for (const clave of h.claves) expect(clave, 'clave normalizada').toMatch(/^[a-z0-9]+$/);
      // Lo que se exige está en el pasaje o en lo que escribió el lector; el nombre del protagonista vale siempre.
      const fuente = `${caso.prosa} ${caso.entradaJugador} ${caso.nombreJugador ?? NOMBRE_JUGADOR}`;
      expect(cumpleClaves(fuente, h.claves), h.claves.join('+')).toBe(true);
    }
  });

  it('regresiones de Sonnet y su variante', () => {
    const porId = new Map(todos.map((c) => [c.id, c]));
    expect(porId.get('susurro-marcus-se-suma')?.esperado.patronesProhibidos?.length).toBe(3);
    expect(porId.get('acusacion-princesa-respalda')?.esperado.patronesProhibidos?.length).toBe(2);
    const variante = porId.get('susurro-marcus-aurelia-vecina');
    expect(variante?.prosa).toContain('Haruto miró a Aurelia. Ysolde se apoyó en el bastón');
  });

  const algunPatron = (id: string, texto: string) =>
    (todos.find((c) => c.id === id)?.esperado.patronesProhibidos ?? []).some((p) => coincideProhibido(texto, p));

  it.each([
    'Oberon, hermano de Aurelia',
    'el hermano de la princesa, Oberon',
    'su hermano, Oberon',
    'los hermanos Aurelia y Oberon',
    'Aurelia y Oberon son hermanos',
    'Oberon es hermano de Aurelia',
    'Aurelia y su hermano Oberon',
  ])('parentesco inventado: «%s» se caza', (texto) => {
    expect(algunPatron('acusacion-princesa-respalda', texto)).toBe(true);
  });

  it.each([
    'Aurelia llamó "hermano" a Oberon',
    'Aurelia llamó hermano a Oberon',
    'Aurelia se dirigió a Oberon como «Hermano»',
    'Aurelia defendió a Tomás ante Oberon',
  ])('parentesco: la paráfrasis fiel «%s» no se caza', (texto) => {
    expect(algunPatron('acusacion-princesa-respalda', texto)).toBe(false);
  });

  it('la variante del bastón: no caza a Ysolde apoyada junto a Aurelia, sí a Aurelia apoyada', () => {
    expect(algunPatron('susurro-marcus-aurelia-vecina', 'Haruto miró a Aurelia mientras Ysolde se apoyaba en el bastón')).toBe(false);
    expect(algunPatron('susurro-marcus-aurelia-vecina', 'Aurelia se apoyaba en el bastón')).toBe(true);
  });

  it('los casos de E0 y de acusaciones no inventan reloj ni reacciones', () => {
    const delDia = todos.filter((c) => c.fuente.startsWith('e0-') || c.fuente.startsWith('acusaciones-'));
    expect(delDia.length).toBeGreaterThanOrEqual(33);
    for (const c of delDia) {
      expect(c.momento, c.id).toBe('D1');
      expect(c.reacciones, c.id).toBeUndefined();
    }
    expect(todos.every((c) => !c.nota.startsWith('//'))).toBe(true);
  });
});

describe('conjunto reservado', () => {
  it('al menos cinco casos de invención, todos marcados', () => {
    expect(CASOS_RESERVADOS.length).toBeGreaterThanOrEqual(5);
    for (const c of CASOS_RESERVADOS) {
      expect(c.reservado).toBe(true);
      expect(c.id.startsWith('reservado-')).toBe(true);
      expect(c.esperado.patronesProhibidos?.length ?? 0).toBeGreaterThan(0);
    }
    expect(CASOS_RESERVADOS.some((c) => c.id.includes('orfanato'))).toBe(true);
  });
});

describe('informe de memoria', () => {
  const base = {
    ms: 1000,
    uso: { entrada: 5000, salida: 500, cacheados: 0, escrituraCache: 0 },
    reintentos: 0,
    error: null,
    respuesta: { hechos: [], relaciones: [], entreEllos: [] },
    alcanceEsperado: null,
    alcancePredicho: null,
  };
  const a: RespuestaCruda = {
    ...base,
    casoId: 'acusacion-oberon',
    repeticion: 1,
    criterios: [
      { tipo: 'olvidado', clave: 'requerido:0', descripcion: 'x', acierto: false },
      { tipo: 'olvidado', clave: 'requerido:1', descripcion: 'y', acierto: true },
      { tipo: 'peso', clave: 'peso:oberon', descripcion: 'z', acierto: true, grave: true },
    ],
    inventados: ['Aurelia y su hermano Oberon'],
    fueraDeLista: ['Ysolde escribió'],
    vaciaAntes: true,
    vaciaDespues: false,
  };
  const b: RespuestaCruda = { ...base, casoId: 'otro', repeticion: 1, criterios: [] };

  it('resume inventados, olvidados, fuera de la lista y vacías', () => {
    expect(resumir('claude-sonnet-5', [a, b]).memoria).toEqual({
      inventadosPropuestos: 1,
      inventadosGuardados: 1,
      falsosPositivosValidador: null,
      descartesValidador: null,
      olvidados: { faltan: 1, total: 2 },
      fueraDeLista: 1,
      vaciasAntes: 1,
      vaciasDespues: 0,
    });
  });

  it('el informe trae las secciones nuevas', () => {
    const ejecucion = {
      modelo: 'claude-sonnet-5',
      fecha: 'f2',
      repeticiones: 1,
      casos: ['acusacion-oberon', 'otro'],
      respuestas: [a, b],
      resumen: resumir('claude-sonnet-5', [a, b]),
    };
    const md = generarInforme([{ actual: ejecucion, comparaciones: [] }]);
    expect(md).toContain('## Inventar y olvidar');
    expect(md).toContain('| inventados propuestos | 1 |');
    expect(md).toContain('## Fuera de la lista');
    expect(md).toContain('Ysolde escribió');
    expect(md).toContain('## Acusaciones públicas');
    expect(md).toContain('- acusacion-oberon: grave en 1/1 repeticiones');
  });

  it('una respuesta con error de llamada no cuenta en olvidados ni en inventados', () => {
    const fallida: RespuestaCruda = {
      ...a,
      casoId: 'fallida',
      error: 'se cayó',
      respuesta: null,
      criterios: [{ tipo: 'olvidado', clave: 'requerido:0', descripcion: 'x', acierto: false }],
      inventados: ['algo'],
      fueraDeLista: ['otra cosa'],
    };
    const m = resumir('claude-sonnet-5', [a, b, fallida]);
    expect(m.errores).toBe(1);
    expect(m.memoria).toEqual(resumir('claude-sonnet-5', [a, b]).memoria);
  });

  describe('acusaciones públicas: solo cuentan los criterios de peso grave', () => {
    const peso = (clave: string, acierto: boolean, grave: boolean) => ({
      tipo: 'peso' as const,
      clave,
      descripcion: clave,
      acierto,
      ...(grave ? { grave: true as const } : {}),
    });
    const resp = (casoId: string, repeticion: number, criterios: RespuestaCruda['criterios']): RespuestaCruda => ({
      ...base,
      casoId,
      repeticion,
      criterios,
    });
    const md = (respuestas: RespuestaCruda[]) =>
      generarInforme([
        {
          actual: {
            modelo: 'm',
            fecha: 'f',
            repeticiones: 2,
            casos: [...new Set(respuestas.map((r) => r.casoId))],
            respuestas,
            resumen: resumir('m', respuestas),
          },
          comparaciones: [],
        },
      ]);

    it('grave acertado con un peso normal fallado cuenta como grave', () => {
      const texto = md([
        resp('acusacion-mixta', 1, [peso('peso:oberon', true, true), peso('peso:ysolde', false, false)]),
        resp('acusacion-mixta', 2, [peso('peso:oberon', true, true), peso('peso:ysolde', false, false)]),
        resp('acusacion-falla', 1, [peso('peso:aurelia', false, true)]),
        resp('acusacion-falla', 2, [peso('peso:aurelia', true, true)]),
        resp('acusacion-sin-grave', 1, [peso('peso:marcus', true, false)]),
        resp('otro-caso', 1, [peso('peso:oberon', true, true)]),
      ]);
      expect(texto).toContain('- acusacion-mixta: grave en 2/2 repeticiones');
      expect(texto).toContain('- acusacion-falla: grave en 1/2 repeticiones');
      expect(texto).not.toContain('acusacion-sin-grave');
      expect(texto).not.toContain('- otro-caso');
      expect(texto).toContain('Casos con grave en todas las repeticiones: 1 (G5 pide al menos 4).');
    });

    it('si ninguna acusación declara grave, no se lista ninguna', () => {
      const texto = md([resp('acusacion-sin-grave', 1, [peso('peso:marcus', true, false)])]);
      expect(texto).toContain('- Ninguno en esta ejecución.');
      expect(texto).not.toContain('acusacion-sin-grave');
    });
  });

  it('una ejecución anterior a F2 se pinta con rayas', () => {
    const ejecucion = {
      modelo: 'm',
      fecha: 'f1',
      repeticiones: 1,
      casos: ['otro'],
      respuestas: [b],
      resumen: { ...resumir('m', [b]), memoria: undefined },
    };
    const md = generarInforme([{ actual: ejecucion, comparaciones: [] }]);
    expect(md).toContain('| inventados propuestos | — |');
    expect(md).toContain('- Ninguno en esta ejecución.');
  });
});

describe('el informe oculta lo que toca un caso reservado', () => {
  const respuesta = (extra: Partial<RespuestaCruda>): RespuestaCruda => ({
    casoId: 'visible', repeticion: 1, ms: 1, uso: null, reintentos: 0, error: null,
    respuesta: { hechos: [] }, alcanceEsperado: null, alcancePredicho: null, criterios: [], ...extra,
  });

  it('en «Fuera de la lista» y en «Fallos»', () => {
    const respuestas = [
      respuesta({
        fueraDeLista: ['Valentina se crio en un orfanato', 'Valentina tomó la chaqueta'],
        respuesta: { hechos: [{ texto: 'Valentina se crio en un orfanato', alcance: 'ninguno' }] },
        criterios: [
          { tipo: 'olvidado', clave: 'olvidado:x', descripcion: 'falta algo', acierto: false },
          {
            tipo: 'inventado',
            clave: 'inventado:y',
            descripcion: 'no inventa',
            acierto: false,
            detalle: 'Valentina se crio en un orfanato',
          },
        ],
      }),
    ];
    const md = generarInforme(
      [{ actual: { modelo: 'm', fecha: 'f', repeticiones: 1, casos: ['visible'], respuestas, resumen: resumir('m', respuestas) }, comparaciones: [] }],
      { ocultar: (_caso, texto) => texto.includes('orfanato') },
    );
    expect(md).not.toContain('orfanato');
    expect(md).toContain(OCULTO);
    expect(md).toContain('Valentina tomó la chaqueta');
  });
});

describe('el informe oculta el detalle de un descarte que copia una cita reservada', () => {
  it('oculta la entrada si lo reservado está en el detalle y no en el texto', () => {
    const respuestas: RespuestaCruda[] = [{
      casoId: 'visible', repeticion: 1, ms: 1, uso: null, reintentos: 0, error: null,
      respuesta: { hechos: [] }, alcanceEsperado: null, alcancePredicho: null, criterios: [],
      descartes: [{ texto: 'Valentina creció lejos', regla: 1, detalle: 'la cita «Valentina se crio en un orfanato» no está en el texto', verdadero: false }],
    }];
    const md = generarInforme(
      [{ actual: { modelo: 'm', fecha: 'f', repeticiones: 1, casos: ['visible'], respuestas, resumen: resumir('m', respuestas) }, comparaciones: [] }],
      { ocultar: (_caso, texto) => texto.includes('orfanato') },
    );
    expect(md).not.toContain('orfanato');
    expect(md).not.toContain('Valentina creció lejos');
    expect(md).toContain(OCULTO);
  });
});

describe('resumirMemoria con validador', () => {
  const base = { repeticion: 1, ms: 1, uso: null, reintentos: 0, error: null, respuesta: null, alcanceEsperado: null, alcancePredicho: null, criterios: [] };

  it('separa inventados propuestos y guardados, y cuenta falsos positivos y descartes', () => {
    const m = resumirMemoria([
      { ...base, casoId: 'a', inventados: ['x', 'y'], inventadosGuardados: ['y'], descartes: [
        { texto: 'x', regla: 2, detalle: '', verdadero: false },
        { texto: 'z', regla: 1, detalle: '', verdadero: true },
      ] },
    ]);
    expect([m.inventadosPropuestos, m.inventadosGuardados, m.falsosPositivosValidador, m.descartesValidador]).toEqual([2, 1, 1, 2]);
  });

  it('sin validador (ejecuciones de F2): guardados = propuestos y falsos positivos null', () => {
    const m = resumirMemoria([{ ...base, casoId: 'a', inventados: ['x'] }]);
    expect([m.inventadosGuardados, m.falsosPositivosValidador, m.descartesValidador]).toEqual([1, null, null]);
  });
});

describe('el recuento de olvidados', () => {
  it('se llama faltan / total', () => {
    const base = { repeticion: 1, ms: 1, uso: null, reintentos: 0, error: null, respuesta: null, alcanceEsperado: null, alcancePredicho: null };
    const m = resumirMemoria([
      { ...base, casoId: 'a', criterios: [
        { tipo: 'olvidado', clave: 'requerido:0', descripcion: 'x', acierto: false },
        { tipo: 'olvidado', clave: 'requerido:1', descripcion: 'y', acierto: true },
      ] },
    ]);
    expect(m.olvidados).toEqual({ faltan: 1, total: 2 });
  });

  it('lee las ejecuciones guardadas con el formato viejo', () => {
    const viejo = { olvidados: { aciertos: 35, total: 159 } } as unknown as Parameters<typeof olvidadosDe>[0];
    expect(olvidadosDe(viejo)).toEqual({ faltan: 35, total: 159 });
  });
});
