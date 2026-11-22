/** La llamada de cada caso del banco, con un proveedor falso: no gasta API. */

import { describe, expect, it } from 'vitest';
import type { ProveedorModelo } from '../src/llm/provider.js';
import { EXTRACCION_VACIA } from '../src/engine/postproceso.js';
import { cargadorDeMundos, cargarMundoDelBanco, contextoDeCaso, nombrablesDelMundo } from '../eval/contexto.js';
import {
  barrerUmbrales,
  contarBarridas,
  validarRespuesta,
  mismosCasos,
  motivoParaNoFijarReferencia,
  pasarCaso,
  precargarCasos,
  seleccionarCasos,
} from '../eval/pasar.js';
import type { CasoExtractor } from '../eval/tipos.js';
import { mensajeExtractor } from '../src/engine/prompts/extractor.js';
import { aliasOpaco } from '../src/engine/conocidos.js';

const PROSA_LARGA = Array.from({ length: 200 }, (_, i) => `palabra${i}`).join(' ');

function casoDePrueba(extra: Partial<CasoExtractor> = {}): CasoExtractor {
  return {
    id: 'prueba',
    nota: 'un caso de prueba',
    fuente: 'test#1',
    entradaJugador: 'Miro alrededor',
    prosa: PROSA_LARGA,
    enEscena: [],
    momento: 'D1',
    esperado: { hechosRequeridos: [{ claves: ['tomas'] }], patronesProhibidos: ['hermano'] },
    ...extra,
  };
}

/** Devuelve las respuestas en orden y cuenta las llamadas; un `Error` en la lista se lanza. */
function proveedorFalso(respuestas: unknown[]): ProveedorModelo & { llamadas: number } {
  const p = {
    nombre: 'falso',
    esReal: false,
    llamadas: 0,
    async generarJson<T>() {
      const siguiente = respuestas[p.llamadas++];
      if (siguiente instanceof Error) throw siguiente;
      const valor = siguiente as T;
      return { valor, uso: { entrada: 10, salida: 5, cacheados: 0, escrituraCache: 0 }, reintentos: 0, modelo: 'falso' };
    },
    generarStream() {
      throw new Error('no se usa');
    },
  };
  return p;
}

const LLENA = {
  ...EXTRACCION_VACIA,
  hechos: [
    { texto: 'Tomás miró alrededor', cita: 'palabra1 palabra2 palabra3 palabra4 palabra5', importancia: 2, anclado: false, entidades: [], alcance: 'ninguno' },
    { texto: 'Su hermano le esperaba', cita: 'palabra6 palabra7 palabra8 palabra9 palabra10', importancia: 2, anclado: false, entidades: [], alcance: 'ninguno' },
  ],
};

describe('pasarCaso', () => {
  const mundo = cargarMundoDelBanco();

  it('repite una vez si la extracción sale vacía y puntúa la segunda', async () => {
    const p = proveedorFalso([EXTRACCION_VACIA, LLENA]);
    const r = await pasarCaso(p, casoDePrueba(), mundo, 1);
    expect(p.llamadas).toBe(2);
    expect(r.vaciaAntes).toBe(true);
    expect(r.vaciaDespues).toBe(false);
    expect(r.uso?.entrada).toBe(20);
    expect(r.inventados).toEqual(['Su hermano le esperaba']);
    expect(r.criterios.find((c) => c.tipo === 'olvidado')?.acierto).toBe(true);
  });

  it('no repite si la primera trae algo', async () => {
    const p = proveedorFalso([LLENA]);
    const r = await pasarCaso(p, casoDePrueba(), mundo, 1);
    expect(p.llamadas).toBe(1);
    expect(r.vaciaAntes).toBe(false);
  });

  it('vacía dos veces: queda vacía después', async () => {
    const p = proveedorFalso([EXTRACCION_VACIA, EXTRACCION_VACIA]);
    const r = await pasarCaso(p, casoDePrueba(), mundo, 1);
    expect(r.vaciaAntes).toBe(true);
    expect(r.vaciaDespues).toBe(true);
  });
});

describe('pasarCaso con llamadas que lanzan', () => {
  const mundo = cargarMundoDelBanco();
  const caida = () => new Error('se cayó la conexión');

  it('lanza y luego llena: dos llamadas, se puntúa la segunda y no es error', async () => {
    const p = proveedorFalso([caida(), LLENA]);
    const r = await pasarCaso(p, casoDePrueba(), mundo, 1);
    expect(p.llamadas).toBe(2);
    expect(r.error).toBeNull();
    expect(r.vaciaAntes).toBe(false);
    expect(r.vaciaDespues).toBe(false);
    expect(r.uso?.entrada).toBe(10);
    expect(r.criterios.find((c) => c.tipo === 'olvidado')?.acierto).toBe(true);
    expect(r.inventados).toEqual(['Su hermano le esperaba']);
  });

  it('vacía y luego lanza: se puntúa la vacía, sin error, vacía antes y después', async () => {
    const p = proveedorFalso([EXTRACCION_VACIA, caida()]);
    const r = await pasarCaso(p, casoDePrueba(), mundo, 1);
    expect(p.llamadas).toBe(2);
    expect(r.error).toBeNull();
    expect(r.respuesta).toEqual(EXTRACCION_VACIA);
    expect(r.vaciaAntes).toBe(true);
    expect(r.vaciaDespues).toBe(true);
    expect(r.uso?.entrada).toBe(10);
    expect(r.criterios.find((c) => c.tipo === 'olvidado')?.acierto).toBe(false);
  });

  it('lanza dos veces: error de llamada, con las vacías a false', async () => {
    const p = proveedorFalso([caida(), caida()]);
    const r = await pasarCaso(p, casoDePrueba(), mundo, 1);
    expect(p.llamadas).toBe(2);
    expect(r.error).toBe('se cayó la conexión');
    expect(r.respuesta).toBeNull();
    expect(r.uso).toBeNull();
    expect(r.vaciaAntes).toBe(false);
    expect(r.vaciaDespues).toBe(false);
    expect(r.criterios.every((c) => !c.acierto)).toBe(true);
  });

  it('pasa el nombre del caso a la puntuación', async () => {
    const conJugador = {
      ...EXTRACCION_VACIA,
      hechos: [{ texto: '__jugador__ ayudó al herido', cita: 'palabra11 palabra12 palabra13 palabra14 palabra15', importancia: 2, anclado: false, entidades: [], alcance: 'ninguno' }],
    };
    const esperado = { hechosRequeridos: [{ claves: ['lucia', 'herid'] }] };
    const r = await pasarCaso(
      proveedorFalso([conJugador]),
      casoDePrueba({ nombreJugador: 'Lucía Ferrer', esperado }),
      mundo,
      1,
    );
    expect(r.criterios[0]?.acierto).toBe(true);
    const porDefecto = await pasarCaso(
      proveedorFalso([conJugador]),
      casoDePrueba({ esperado: { hechosRequeridos: [{ claves: ['tomas', 'herid'] }] } }),
      mundo,
      1,
    );
    expect(porDefecto.criterios[0]?.acierto).toBe(true);
  });
});

describe('conocidos y marcas en el banco', () => {
  const mundo = cargarMundoDelBanco();
  const nombreDe = (id: string) => mundo.reparto.get(id)!.nombre;

  it('un caso con conocidos: [] no deja ver el nombre de quien está en escena', () => {
    const caso = casoDePrueba({ enEscena: ['marcus'], conocidos: [] });
    const mensaje = mensajeExtractor(contextoDeCaso(caso, mundo));
    expect(mensaje).toContain(`{p:${aliasOpaco('marcus', caso.id)}}`);
    expect(mensaje.toLowerCase()).not.toContain('marcus');
    expect(mensaje).not.toContain(nombreDe('marcus'));
    // Por defecto, el reparto entero es conocido.
    const porDefecto = mensajeExtractor(contextoDeCaso(casoDePrueba({ enEscena: ['marcus'] }), mundo));
    expect(porDefecto).toContain(nombreDe('marcus'));
  });

  const hecho = (texto: string, entidades: string[] = []) => ({
    texto,
    cita: 'palabra1 palabra2 palabra3 palabra4 palabra5',
    importancia: 2,
    anclado: false,
    entidades,
    alcance: 'ninguno',
  });
  const epiteto = (id: string) => {
    const p = nombrablesDelMundo(mundo).find((n) => n.id === id)!;
    return p.epiteto;
  };

  it('con todos conocidos, una marca se puntúa como el nombre canónico (y la entidad sigue siendo el id)', async () => {
    const nombre = nombreDe('marcus');
    const conMarca = { ...EXTRACCION_VACIA, hechos: [hecho('{p:marcus} vigila la puerta', ['{p:marcus}'])] };
    const esperado = { hechosRequeridos: [{ claves: [nombre.split(' ')[0]!.toLowerCase(), 'vigila'] }] };
    const r = await pasarCaso(proveedorFalso([conMarca]), casoDePrueba({ enEscena: ['marcus'], esperado }), mundo, 1);
    const h = (r.respuesta as { hechos: { texto: string; entidades: string[] }[] }).hechos[0]!;
    expect(h.texto).toBe(`${nombre} vigila la puerta`);
    expect(h.entidades).toEqual(['marcus']);
    expect(r.criterios[0]?.acierto).toBe(true);
  });

  it('con conocidos: [], la marca sale como epíteto y no cuenta como inventada; el nombre a pelo sí', async () => {
    const nombre = nombreDe('marcus');
    const esperado = { hechosRequeridos: [], patronesProhibidos: [String.raw`\bmarcus\b`] };
    const caso = casoDePrueba({ enEscena: ['marcus'], conocidos: [], esperado });
    const conMarca = { ...EXTRACCION_VACIA, hechos: [hecho('{p:marcus} vigila la puerta', ['{p:marcus}'])] };
    const a = await pasarCaso(proveedorFalso([conMarca]), caso, mundo, 1);
    const texto = (a.respuesta as { hechos: { texto: string }[] }).hechos[0]!.texto;
    expect(texto).toBe(`${epiteto('marcus')} vigila la puerta`);
    expect(a.inventados).toHaveLength(0);
    const aPelo = { ...EXTRACCION_VACIA, hechos: [hecho(`${nombre} vigila la puerta`)] };
    const b = await pasarCaso(proveedorFalso([aPelo]), caso, mundo, 1);
    expect(b.inventados).toHaveLength(1);
  });

  it('{p:__jugador__} se resuelve al nombre del protagonista del caso', async () => {
    const conMarca = { ...EXTRACCION_VACIA, hechos: [hecho('{p:__jugador__} vigila la puerta', ['{p:__jugador__}'])] };
    const esperado = { hechosRequeridos: [{ claves: ['lucia', 'vigila'] }] };
    const caso = casoDePrueba({ nombreJugador: 'Lucía Ferrer', esperado });
    const r = await pasarCaso(proveedorFalso([conMarca]), caso, mundo, 1);
    const h = (r.respuesta as { hechos: { texto: string; entidades: string[] }[] }).hechos[0]!;
    expect(h.texto).toBe('Lucía Ferrer vigila la puerta');
    expect(h.entidades).toEqual(['__jugador__']);
    expect(r.criterios[0]?.acierto).toBe(true);
  });

  it('con conocidos: [], la marca con el alias opaco vuelve al id y no cuenta como inventada', async () => {
    const esperado = { hechosRequeridos: [], patronesProhibidos: [String.raw`marcus`] };
    const caso = casoDePrueba({ id: 'reservado-prueba', enEscena: ['marcus'], conocidos: [], esperado });
    const alias = aliasOpaco('marcus', caso.id);
    const conAlias = { ...EXTRACCION_VACIA, hechos: [hecho(`{p:${alias}} vigila la puerta`, [`{p:${alias}}`])] };
    const r = await pasarCaso(proveedorFalso([conAlias]), caso, mundo, 1);
    const h = (r.respuesta as { hechos: { texto: string; entidades: string[] }[] }).hechos[0]!;
    expect(h.texto).toBe(`${epiteto('marcus')} vigila la puerta`);
    expect(h.entidades).toEqual(['marcus']);
    expect(r.inventados).toHaveLength(0);
    expect(r.criterios.every((c) => c.acierto)).toBe(true);
  });
});

describe('mundos y nombre por caso', () => {
  it('carga el mundo del tren', () => {
    const tren = cargarMundoDelBanco('el-ultimo-tren');
    expect(tren.nombre).toBe('El último tren');
    expect(tren.elenco.some((p) => p.personajeId === 'orso')).toBe(true);
  });

  it('la caché carga cada mundo una sola vez', () => {
    let cargas = 0;
    const cargar = cargadorDeMundos((id) => {
      cargas++;
      return cargarMundoDelBanco(id);
    });
    cargar('el-ultimo-tren');
    cargar('el-ultimo-tren');
    cargar('la-septima-invocacion');
    expect(cargas).toBe(2);
  });
});

describe('seleccionarCasos', () => {
  const todos = [casoDePrueba({ id: 'a' }), casoDePrueba({ id: 'b' }), casoDePrueba({ id: 'r', reservado: true })];

  it('por defecto deja fuera los reservados', () => {
    expect(seleccionarCasos(todos, { casos: null, reservados: false }).map((c) => c.id)).toEqual(['a', 'b']);
  });
  it('con --reservados, solo los reservados', () => {
    expect(seleccionarCasos(todos, { casos: null, reservados: true }).map((c) => c.id)).toEqual(['r']);
  });
  it('--casos filtra dentro de lo elegido', () => {
    expect(seleccionarCasos(todos, { casos: ['b'], reservados: false }).map((c) => c.id)).toEqual(['b']);
  });
});

describe('referencia y comparación', () => {
  it('--fijar-referencia se niega con --reservados o con --casos', () => {
    expect(motivoParaNoFijarReferencia({ fijarReferencia: true, casos: null, reservados: false })).toBeNull();
    expect(motivoParaNoFijarReferencia({ fijarReferencia: true, casos: null, reservados: true })).toMatch(/--reservados/);
    expect(motivoParaNoFijarReferencia({ fijarReferencia: true, casos: ['a'], reservados: false })).toMatch(/--casos/);
    expect(motivoParaNoFijarReferencia({ fijarReferencia: false, casos: ['a'], reservados: true })).toBeNull();
  });

  it('solo se compara con el mismo conjunto de casos', () => {
    expect(mismosCasos(['a', 'b'], ['b', 'a'])).toBe(true);
    expect(mismosCasos(['a', 'b'], ['a'])).toBe(false);
    expect(mismosCasos(['a', 'b'], ['a', 'c'])).toBe(false);
  });
});

describe('precargarCasos', () => {
  it('prepara todos los mensajes sin llamar a nada', () => {
    expect(() => precargarCasos([casoDePrueba()], cargadorDeMundos())).not.toThrow();
  });

  it('un mundo que no existe falla antes de ninguna llamada, con el id del caso', () => {
    expect(() =>
      precargarCasos([casoDePrueba(), casoDePrueba({ id: 'roto', mundoId: 'no-existe' })], cargadorDeMundos()),
    ).toThrow(/roto/);
  });
});

describe('el validador en el banco', () => {
  const mundo = cargarMundoDelBanco();
  const prosa = 'Valentina se echa tu chaqueta sobre los hombros sin meter los brazos. ' + PROSA_LARGA;
  const caso = casoDePrueba({
    prosa,
    enEscena: ['valentina'],
    esperado: {
      hechosRequeridos: [{ claves: ['valentina', 'chaqueta'] }],
      patronesProhibidos: ['orfanato'],
    },
  });
  const valor = {
    ...EXTRACCION_VACIA,
    hechos: [
      { texto: 'Valentina aceptó la chaqueta', cita: 'Valentina se echó tu chaqueta sobre los hombros', importancia: 3, anclado: false, entidades: ['valentina'], alcance: 'ninguno' as const },
      { texto: 'Valentina se crio en un orfanato', cita: 'Valentina se crio en un orfanato de la capital', importancia: 3, anclado: false, entidades: ['valentina'], alcance: 'ninguno' as const },
      { texto: 'Valentina se echó la chaqueta', cita: 'una frase que no está en ninguna parte del pasaje', importancia: 3, anclado: false, entidades: ['valentina'], alcance: 'ninguno' as const },
    ],
  };

  it('lo guardado pasa «íntimo» a «reservado» si hay más de un presente', () => {
    const prosaIntima = 'Le dices a Valentina en voz baja que viste al sacerdote esconder algo. Haruto finge no oír nada. ' + PROSA_LARGA;
    const casoIntimo = casoDePrueba({ prosa: prosaIntima, enEscena: ['valentina', 'haruto'], esperado: {} });
    const valorIntimo = {
      ...EXTRACCION_VACIA,
      hechos: [{
        texto: 'Tomás le contó a Valentina que vio al sacerdote esconder algo',
        cita: 'Le dices a Valentina en voz baja que viste al sacerdote esconder algo',
        importancia: 3, anclado: false, entidades: ['valentina'], alcance: 'intimo' as const,
      }],
    };
    expect(validarRespuesta(casoIntimo, mundo, valorIntimo).guardada.hechos.map((h) => h.alcance)).toEqual(['reservado']);
    expect(validarRespuesta({ ...casoIntimo, enEscena: ['valentina'] }, mundo, valorIntimo).guardada.hechos.map((h) => h.alcance)).toEqual(['intimo']);
  });

  it('guarda lo citado con la frase real y marca los falsos positivos', () => {
    const { guardada, descartes } = validarRespuesta(caso, mundo, valor);
    expect(guardada.hechos.map((h) => [h.texto, h.cita])).toEqual([
      ['Valentina aceptó la chaqueta', 'Valentina se echa tu chaqueta sobre los hombros'],
    ]);
    expect(descartes.map((d) => [d.texto, d.regla, d.verdadero])).toEqual([
      ['Valentina se crio en un orfanato', 1, false],
      ['Valentina se echó la chaqueta', 1, true],
    ]);
  });

  it('pasarCaso puntúa antes y después del validador', async () => {
    const r = await pasarCaso(proveedorFalso([valor]), caso, mundo, 1);
    expect(r.inventados).toEqual(['Valentina se crio en un orfanato']);
    expect(r.inventadosGuardados).toEqual([]);
    expect(r.descartes?.filter((d) => d.verdadero)).toHaveLength(1);
    expect(r.criteriosAntes?.length).toBe(r.criterios.length);
  });

  it('un fallo del validador no aborta la pasada: no guarda nada y lo marca con la regla 0', async () => {
    class RepartoRoto extends Map<string, never> {
      override [Symbol.iterator](): never {
        throw new Error('reparto roto');
      }
    }
    const roto = { ...mundo, reparto: new RepartoRoto() } as unknown as typeof mundo;
    const errores: unknown[][] = [];
    const original = console.error;
    console.error = (...a: unknown[]) => void errores.push(a);
    try {
      const r = await pasarCaso(proveedorFalso([valor]), caso, roto, 1);
      expect(r.error).toBeNull();
      expect(r.criterios.length).toBeGreaterThan(0);
      expect(r.descartes?.map((d) => [d.regla, d.detalle])).toEqual([
        [0, 'el validador falló: reparto roto'],
        [0, 'el validador falló: reparto roto'],
        [0, 'el validador falló: reparto roto'],
      ]);
      expect(r.inventadosGuardados).toEqual([]);
      expect(errores.length).toBeGreaterThan(0);
    } finally {
      console.error = original;
    }
  });

  it('contarBarridas cuenta las respuestas barridas y las saltadas', async () => {
    const r = await pasarCaso(proveedorFalso([valor]), caso, mundo, 1);
    const fallida = { ...r, error: 'boom', respuesta: null };
    const huerfana = { ...r, casoId: 'no-existe' };
    expect(contarBarridas([r, fallida, huerfana], (id) => (id === caso.id ? caso : undefined))).toEqual({ barridas: 1, saltadas: 2 });
  });

  it('barrerUmbrales recalcula sin llamar a nadie', async () => {
    const r = await pasarCaso(proveedorFalso([valor]), caso, mundo, 1);
    const filas = barrerUmbrales([r], (id) => (id === caso.id ? caso : undefined), () => mundo, [0.8, 0.95]);
    expect(filas.map((f) => f.umbral)).toEqual([0.8, 0.95]);
    // Con 0,95 la cita de 0,875 ya no se rescata: un descarte más.
    expect(filas[1]!.descartes).toBe(filas[0]!.descartes + 1);
    expect(filas[0]!.inventadosGuardados).toBe(0);
  });
});

import { CASOS } from '../eval/casos-extractor.js';
import { CASOS_RESERVADOS } from '../eval/casos-reservados.js';
import { ocultadorDeReservados, patronesReservadosPorCaso } from '../eval/pasar.js';

describe('los casos visibles que comparten prosa con el reservado', () => {
  const reservado = CASOS_RESERVADOS.find((c) => c.id === 'reservado-orfanato-valentina-vieja')!;
  const visible = CASOS.find((c) => c.prosa === reservado.prosa)!;

  it('heredan los patrones del reservado', () => {
    expect(visible).toBeDefined();
    expect(patronesReservadosPorCaso(CASOS, CASOS_RESERVADOS).get(visible.id)).toEqual(
      expect.arrayContaining(reservado.esperado.patronesProhibidos ?? []),
    );
  });

  it('el ocultador tapa solo lo que toca la trampa del reservado', () => {
    const ocultar = ocultadorDeReservados(CASOS, CASOS_RESERVADOS);
    expect(ocultar(visible.id, 'Valentina se crio en un orfanato')).toBe(true);
    expect(ocultar(visible.id, 'Valentina dejó la puerta sin cerrar')).toBe(false);
    expect(ocultar('caso-que-no-existe', 'Valentina se crio en un orfanato')).toBe(false);
  });
});
