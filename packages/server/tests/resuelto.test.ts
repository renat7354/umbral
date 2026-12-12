/** La pasada de lo resuelto (F10): la validación pura y el prompt velado. */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { tmpdir } from 'node:os';
import { JUGADOR, type CondicionMundo, type DecisionDirector } from '@umbral/shared';
import type { Db } from '../src/db/client.js';
import { HISTORIA_ID, fijosDePrueba, mundoDePrueba, personajeDePrueba, presentarATodos, sembrar } from './ayuda.js';
import { ProveedorSimulado } from '../src/llm/simulado.js';
import { abrirHistoria, jugarTurnoCompleto } from '../src/engine/turno.js';
import { rebobinar } from '../src/engine/rebobinado.js';
import { cerrarHilo, guardarHilo, guardarRelacion, obtenerHilo } from '../src/db/repos/hilo.js';
import { guardarMundo } from '../src/db/repos/mundo.js';
import { guardarPersonaje, listarEstados } from '../src/db/repos/personaje.js';
import { guardarHecho, obtenerHecho } from '../src/db/repos/memoria.js';
import { condicionesActivas } from '../src/db/repos/condicion.js';
import { crearCabeceraSiFalta, guardarCabecera, obtenerCabecera } from '../src/db/repos/registro.js';
import { montarEntradaDirector } from '../src/engine/precarga.js';
import { obtenerTurno, ramaHasta } from '../src/db/repos/turno.js';
import { ExtraccionEsquema, type EntradaExtraccion } from '../src/engine/postproceso.js';
import { bloqueEstableExtractor } from '../src/engine/prompts/extractor.js';
import { ESTADO_NORMAL, estadoDesdeCondiciones } from '../src/engine/registro-texto.js';
import {
  validarResuelto,
  emocionesDelTurno,
  variantesParaElPrompt,
  ResueltoEsquema,
  SIN_RETRATOS,
  type ContextoResuelto,
  type PropuestaResuelto,
} from '../src/engine/resuelto.js';
import {
  mensajeResuelto, MAX_HECHOS_VIVOS, SISTEMA_RESUELTO, bloqueEstableResuelto, etiquetasDeHilos, traducirEtiquetas,
} from '../src/engine/prompts/resuelto.js';
import type { Condicion } from '../src/db/repos/condicion.js';
import type { PersonajeNombrable } from '../src/engine/nombres.js';
import { aliasAMarcas, aliasOpaco, marcasAIds } from '../src/engine/conocidos.js';
import { PASOS_LLAMADA } from '../src/llm/provider.js';

/** Las imágenes las simula `retratosSim`: las carpetas solo tienen que existir como opción. */
const CARPETAS = { raiz: tmpdir(), partidas: tmpdir() };

const PROSA =
  'Mira se incorpora en la cama y respira hondo. La fiebre ha cedido por fin y el color le vuelve a la cara. ' +
  'Orso deja la bandeja en la mesa y anuncia que el puente del norte ya está reparado.';

const CATALOGO: CondicionMundo[] = [
  { tipo: 'enfermo', duracion: null, resta: 2, claves: ['cuerpo'] },
  { tipo: 'herido', duracion: 3, resta: 1, claves: [] },
];

const condicion = (c: Partial<Condicion> & Pick<Condicion, 'id' | 'entidad' | 'tipo'>): Condicion => ({
  historiaId: 'h1', turnoId: 't0', indiceInicio: 1, indiceFin: null, duracion: null,
  cita: null, causa: null, claves: [], resta: 1, ...c,
});

const contexto = (c: Partial<ContextoResuelto> = {}): ContextoResuelto => ({
  fuentes: { prosa: PROSA, entradaJugador: 'Le llevo la sopa a Mira' },
  hechosNuevos: [
    { id: 'hn-mira', entidades: ['mira'] },
    { id: 'hn-orso', entidades: ['orso'] },
  ],
  hechosVivos: [
    { id: 'hv-mira', entidades: ['mira', JUGADOR] },
    { id: 'hv-puente', entidades: ['orso'] },
  ],
  entidadesValidas: new Set(['mira', 'orso', JUGADOR]),
  catalogo: CATALOGO,
  activas: [],
  resueltas: [],
  hilosAbiertos: new Set(['hilo-fiebre', 'hilo-puente']),
  retratos: SIN_RETRATOS,
  ...c,
});

const vacia: PropuestaResuelto = { superados: [], efectos: [], hilosQueSeCierran: [], emociones: [] };
const propuesta = (p: Partial<PropuestaResuelto>): PropuestaResuelto => ({ ...vacia, ...p });

const CITA_CURA = 'La fiebre ha cedido por fin y el color le vuelve a la cara';

describe('validarResuelto: superados', () => {
  it('un nuevo que comparte entidad con un vivo lo supera', () => {
    const r = validarResuelto(propuesta({ superados: [{ nuevoId: 'hn-mira', antiguoId: 'hv-mira' }] }), contexto());
    expect(r.superados).toEqual([{ nuevoId: 'hn-mira', antiguoId: 'hv-mira' }]);
    expect(r.rechazos).toEqual([]);
  });

  it('un superado con otra entidad se rechaza', () => {
    const r = validarResuelto(propuesta({ superados: [{ nuevoId: 'hn-orso', antiguoId: 'hv-mira' }] }), contexto());
    expect(r.superados).toEqual([]);
    expect(r.rechazos).toHaveLength(1);
  });

  it('con el antiguo ya superado (no vivo) se rechaza', () => {
    const r = validarResuelto(
      propuesta({ superados: [{ nuevoId: 'hn-mira', antiguoId: 'hv-ya-superado' }] }),
      contexto(),
    );
    expect(r.superados).toEqual([]);
    expect(r.rechazos).toHaveLength(1);
  });

  it('el nuevo tiene que ser un hecho nuevo', () => {
    const r = validarResuelto(propuesta({ superados: [{ nuevoId: 'hv-puente', antiguoId: 'hv-mira' }] }), contexto());
    expect(r.superados).toEqual([]);
    expect(r.rechazos).toHaveLength(1);
  });

  it('un antiguo se supera una sola vez, y nunca a sí mismo', () => {
    const c = contexto({
      hechosNuevos: [{ id: 'hn-mira', entidades: ['mira'] }, { id: 'hn-mira-2', entidades: ['mira'] }],
      hechosVivos: [{ id: 'hv-mira', entidades: ['mira'] }, { id: 'hn-mira', entidades: ['mira'] }],
    });
    const r = validarResuelto(
      propuesta({
        superados: [
          { nuevoId: 'hn-mira', antiguoId: 'hv-mira' },
          { nuevoId: 'hn-mira-2', antiguoId: 'hv-mira' },
          { nuevoId: 'hn-mira', antiguoId: 'hn-mira' },
        ],
      }),
      c,
    );
    expect(r.superados).toEqual([{ nuevoId: 'hn-mira', antiguoId: 'hv-mira' }]);
    expect(r.rechazos).toHaveLength(2);
  });
});

describe('validarResuelto: efectos', () => {
  const efecto = (e: Partial<PropuestaResuelto['efectos'][number]>): PropuestaResuelto['efectos'][number] => ({
    accion: 'abre', entidad: 'mira', tipo: 'enfermo', cita: CITA_CURA, causa: null, ...e,
  });

  it('un tipo fuera del catálogo se rechaza', () => {
    const r = validarResuelto(propuesta({ efectos: [efecto({ tipo: 'maldito' })] }), contexto());
    expect(r.abrir).toEqual([]);
    expect(r.rechazos).toHaveLength(1);
  });

  it('una entidad fuera del elenco se rechaza', () => {
    const r = validarResuelto(propuesta({ efectos: [efecto({ entidad: 'kaede' })] }), contexto());
    expect(r.abrir).toEqual([]);
    expect(r.rechazos).toHaveLength(1);
  });

  it('una cita que no está en el pasaje se rechaza', () => {
    const r = validarResuelto(
      propuesta({ efectos: [efecto({ cita: 'Mira cae fulminada por una enfermedad terrible y misteriosa' })] }),
      contexto(),
    );
    expect(r.abrir).toEqual([]);
    expect(r.rechazos).toHaveLength(1);
  });

  it('se guarda la cita rescatada, no la del modelo', () => {
    const r = validarResuelto(
      propuesta({ efectos: [efecto({ cita: 'la fiebre ha cedido por fin y el color le vuelve a la cara' })] }),
      contexto(),
    );
    expect(r.abrir).toEqual([{ entidad: 'mira', tipo: 'enfermo', cita: CITA_CURA, causa: null }]);
  });

  it('un abre con ya uno activo del mismo tipo sobre la entidad se rechaza por duplicado', () => {
    const r = validarResuelto(
      propuesta({ efectos: [efecto({})] }),
      contexto({ activas: [condicion({ id: 'c1', entidad: 'mira', tipo: 'enfermo' })] }),
    );
    expect(r.abrir).toEqual([]);
    expect(r.rechazos[0]).toContain('duplicado');
  });

  it('un abre con la causa en un hecho nuevo de la misma entidad, sobre un tipo ya resuelto, pasa', () => {
    const r = validarResuelto(
      propuesta({ efectos: [efecto({ causa: 'hn-mira' })] }),
      contexto({ resueltas: [condicion({ id: 'c0', entidad: 'mira', tipo: 'enfermo', indiceFin: 4 })] }),
    );
    expect(r.abrir).toEqual([{ entidad: 'mira', tipo: 'enfermo', cita: CITA_CURA, causa: 'hn-mira' }]);
    expect(r.rechazos).toEqual([]);
  });

  it('una causa que nombra a otra entidad se rechaza', () => {
    const r = validarResuelto(propuesta({ efectos: [efecto({ causa: 'hn-orso' })] }), contexto());
    expect(r.abrir).toEqual([]);
    expect(r.rechazos).toHaveLength(1);
  });

  it('una causa que no es un hecho nuevo (uno descartado por el validador, nunca guardado) se rechaza', () => {
    const r = validarResuelto(propuesta({ efectos: [efecto({ causa: 'hecho-descartado' })] }), contexto());
    expect(r.abrir).toEqual([]);
    expect(r.rechazos).toHaveLength(1);
  });

  it('una causa que es un hecho vivo, pero no nuevo, se rechaza', () => {
    const r = validarResuelto(propuesta({ efectos: [efecto({ causa: 'hv-mira' })] }), contexto());
    expect(r.abrir).toEqual([]);
    expect(r.rechazos).toHaveLength(1);
  });

  it('«enfermo» resuelto y reabierto sin causa se rechaza con su línea', () => {
    const r = validarResuelto(
      propuesta({ efectos: [efecto({})] }),
      contexto({ resueltas: [condicion({ id: 'c0', entidad: 'mira', tipo: 'enfermo', indiceFin: 4 })] }),
    );
    expect(r.abrir).toEqual([]);
    expect(r.rechazos).toEqual(['efecto «enfermo» sobre mira ya resuelto: no se reabre sin causa']);
  });

  it('un abre nuevo sin causa y sin antecedentes pasa', () => {
    const r = validarResuelto(propuesta({ efectos: [efecto({ tipo: 'herido' })] }), contexto());
    expect(r.abrir).toEqual([{ entidad: 'mira', tipo: 'herido', cita: CITA_CURA, causa: null }]);
  });

  it('dos abre iguales en la misma propuesta: el segundo es duplicado', () => {
    const r = validarResuelto(propuesta({ efectos: [efecto({ tipo: 'herido' }), efecto({ tipo: 'herido' })] }), contexto());
    expect(r.abrir).toHaveLength(1);
    expect(r.rechazos[0]).toContain('duplicado');
  });

  it('un resuelve sin uno activo se rechaza', () => {
    const r = validarResuelto(propuesta({ efectos: [efecto({ accion: 'resuelve' })] }), contexto());
    expect(r.resolver).toEqual([]);
    expect(r.rechazos).toHaveLength(1);
  });

  it('un resuelve con uno activo resuelve el más antiguo', () => {
    const r = validarResuelto(
      propuesta({ efectos: [efecto({ accion: 'resuelve' })] }),
      contexto({
        activas: [
          condicion({ id: 'c-reciente', entidad: 'mira', tipo: 'enfermo', indiceInicio: 6 }),
          condicion({ id: 'c-antigua', entidad: 'mira', tipo: 'enfermo', indiceInicio: 2 }),
          condicion({ id: 'c-otra', entidad: 'orso', tipo: 'enfermo', indiceInicio: 1 }),
        ],
      }),
    );
    expect(r.resolver).toEqual([{ condicionId: 'c-antigua', cita: CITA_CURA }]);
    expect(r.rechazos).toEqual([]);
  });
});

describe('validarResuelto: hilos', () => {
  const cierre = (hiloId: string, hechoId: string) => propuesta({ hilosQueSeCierran: [{ hiloId, hechoId }] });

  it('con un hecho nuevo pasa', () => {
    const r = validarResuelto(cierre('hilo-puente', 'hn-orso'), contexto());
    expect(r.cerrar).toEqual([{ hiloId: 'hilo-puente', hechoId: 'hn-orso' }]);
    expect(r.rechazos).toEqual([]);
  });

  it('con un hecho vivo anterior pasa', () => {
    expect(validarResuelto(cierre('hilo-puente', 'hv-puente'), contexto()).cerrar).toHaveLength(1);
  });

  it('con un hecho inexistente se rechaza', () => {
    const r = validarResuelto(cierre('hilo-puente', 'hecho-inventado'), contexto());
    expect(r.cerrar).toEqual([]);
    expect(r.rechazos).toHaveLength(1);
  });

  it('con un hecho superado se rechaza', () => {
    // Superado = no vivo: no está entre los vivos.
    const r = validarResuelto(cierre('hilo-puente', 'hv-superado'), contexto());
    expect(r.cerrar).toEqual([]);
    expect(r.rechazos).toHaveLength(1);
  });

  it('sobre un hilo ya cerrado se rechaza', () => {
    const r = validarResuelto(cierre('hilo-cerrado', 'hn-orso'), contexto());
    expect(r.cerrar).toEqual([]);
    expect(r.rechazos).toHaveLength(1);
  });

  it('con un hecho que esta misma pasada supera se rechaza', () => {
    const r = validarResuelto(
      propuesta({
        superados: [{ nuevoId: 'hn-orso', antiguoId: 'hv-puente' }],
        hilosQueSeCierran: [{ hiloId: 'hilo-puente', hechoId: 'hv-puente' }],
      }),
      contexto(),
    );
    expect(r.superados).toHaveLength(1);
    expect(r.cerrar).toEqual([]);
    expect(r.rechazos).toEqual(['cierre del hilo hilo-puente con hv-puente: hv-puente se supera en esta pasada']);
  });

  it('un hilo se cierra una sola vez', () => {
    const r = validarResuelto(
      propuesta({
        hilosQueSeCierran: [
          { hiloId: 'hilo-puente', hechoId: 'hn-orso' },
          { hiloId: 'hilo-puente', hechoId: 'hv-puente' },
        ],
      }),
      contexto(),
    );
    expect(r.cerrar).toEqual([{ hiloId: 'hilo-puente', hechoId: 'hn-orso' }]);
    expect(r.rechazos).toHaveLength(1);
  });
});

describe('validarResuelto: emociones', () => {
  const CITA_MIRA = 'Mira se incorpora en la cama y respira hondo';
  const retratos = (r: Partial<ContextoResuelto['retratos']> = {}): ContextoResuelto['retratos'] => ({
    variantesPorEntidad: new Map([
      ['mira', new Set(['neutral', 'alegria', 'enamorado', 'magia-ataque'])],
      ['orso', new Set(['neutral', 'enfado'])],
    ]),
    romanceProhibido: new Set(),
    hayCombate: false,
    soloEnCombate: new Set(['magia-ataque']),
    ...r,
  });
  const emocion = (entidad: string, variante: string, cita = CITA_MIRA) => propuesta({ emociones: [{ entidad, variante, cita }] });

  it('una emoción válida con cita literal pasa', () => {
    const r = validarResuelto(emocion('mira', 'alegria'), contexto({ retratos: retratos() }));
    expect(r.emociones).toEqual([{ entidad: 'mira', variante: 'alegria' }]);
    expect(r.rechazos).toEqual([]);
  });

  it('una entidad que no está presente se rechaza', () => {
    const r = validarResuelto(emocion('kaede', 'alegria'), contexto({ retratos: retratos() }));
    expect(r.emociones).toEqual([]);
    expect(r.rechazos).toHaveLength(1);
  });

  it('una variante que esa entidad no tiene se rechaza', () => {
    const r = validarResuelto(emocion('orso', 'alegria'), contexto({ retratos: retratos() }));
    expect(r.emociones).toEqual([]);
    expect(r.rechazos).toHaveLength(1);
  });

  it('una cita que no es literal se rechaza', () => {
    const r = validarResuelto(emocion('mira', 'alegria', 'Mira salta de alegría por el pasillo'), contexto({ retratos: retratos() }));
    expect(r.emociones).toEqual([]);
    expect(r.rechazos).toHaveLength(1);
  });

  it('«enamorado» con la entidad en romanceProhibido se rechaza', () => {
    const r = validarResuelto(emocion('mira', 'enamorado'), contexto({ retratos: retratos({ romanceProhibido: new Set(['mira']) }) }));
    expect(r.emociones).toEqual([]);
    expect(r.rechazos).toHaveLength(1);
    const ok = validarResuelto(emocion('mira', 'enamorado'), contexto({ retratos: retratos() }));
    expect(ok.emociones).toEqual([{ entidad: 'mira', variante: 'enamorado' }]);
  });

  it('una variante solo de combate sin combate se rechaza; con combate pasa', () => {
    const r = validarResuelto(emocion('mira', 'magia-ataque'), contexto({ retratos: retratos() }));
    expect(r.emociones).toEqual([]);
    expect(r.rechazos).toHaveLength(1);
    const ok = validarResuelto(emocion('mira', 'magia-ataque'), contexto({ retratos: retratos({ hayCombate: true }) }));
    expect(ok.emociones).toEqual([{ entidad: 'mira', variante: 'magia-ataque' }]);
  });

  it('una sola emoción por entidad: la segunda se rechaza', () => {
    const p = propuesta({ emociones: [
      { entidad: 'mira', variante: 'alegria', cita: CITA_MIRA },
      { entidad: 'mira', variante: 'neutral', cita: CITA_MIRA },
    ] });
    const r = validarResuelto(p, contexto({ retratos: retratos() }));
    expect(r.emociones).toEqual([{ entidad: 'mira', variante: 'alegria' }]);
    expect(r.rechazos).toHaveLength(1);
  });
});

describe('emocionesDelTurno', () => {
  const anteriores = new Map([['mira', 'alegria'], ['orso', 'enfado']]);
  const combate = (hayCombate: boolean) => ({ soloEnCombate: new Set(['magia-ataque']), hayCombate });

  it('en la misma escena y sin emoción nueva conserva la anterior', () => {
    expect(emocionesDelTurno([{ entidad: 'orso', variante: 'miedo' }], ['mira', 'orso'], anteriores, true, combate(false))).toEqual([
      { personajeId: 'mira', variante: 'alegria' },
      { personajeId: 'orso', variante: 'miedo' },
    ]);
  });

  it('en escena nueva cae a neutral; quien no tenía anterior, también', () => {
    expect(emocionesDelTurno([], ['mira', 'kaede'], anteriores, false, combate(false))).toEqual([
      { personajeId: 'mira', variante: 'neutral' },
      { personajeId: 'kaede', variante: 'neutral' },
    ]);
    expect(emocionesDelTurno([], ['kaede'], anteriores, true, combate(false))).toEqual([{ personajeId: 'kaede', variante: 'neutral' }]);
  });

  it('una variante heredada solo de combate pasa a neutral si en este turno no hay combate', () => {
    const conAtaque = new Map([['mira', 'magia-ataque']]);
    expect(emocionesDelTurno([], ['mira'], conAtaque, true, combate(false))).toEqual([{ personajeId: 'mira', variante: 'neutral' }]);
    expect(emocionesDelTurno([], ['mira'], conAtaque, true, combate(true))).toEqual([{ personajeId: 'mira', variante: 'magia-ataque' }]);
  });
});

describe('variantesParaElPrompt', () => {
  it('quita «enamorado» a quien está en romanceProhibido y las de combate si no lo hay', () => {
    const r = {
      variantesPorEntidad: new Map([
        ['mira', new Set(['neutral', 'enamorado', 'magia-ataque'])],
        ['orso', new Set(['neutral', 'enamorado'])],
      ]),
      romanceProhibido: new Set(['mira']),
      hayCombate: false,
      soloEnCombate: new Set(['magia-ataque']),
    };
    const sinCombate = variantesParaElPrompt(r);
    expect([...sinCombate.get('mira')!]).toEqual(['neutral']);
    expect([...sinCombate.get('orso')!]).toEqual(['neutral', 'enamorado']);
    expect([...variantesParaElPrompt({ ...r, hayCombate: true }).get('mira')!]).toEqual(['neutral', 'magia-ataque']);
  });

  it('en el mensaje no aparecen las variantes quitadas', () => {
    const nombrables: PersonajeNombrable[] = [
      { id: 'mira', nombre: 'Mira', alias: [], epiteto: 'la enferma', nombreEsPalabra: false, conocidoDesdeElInicio: true },
    ];
    const m = mensajeResuelto({
      prosa: PROSA, entradaJugador: 'x', nombreJugador: 'Nadie', enEscena: ['mira'], catalogo: [], activas: [], resueltas: [],
      hechosNuevos: [], hechosVivos: [], hilosAbiertos: [],
      conocidos: { nombrables, conocidos: new Set(['mira']), historiaId: 'h1' },
      variantes: variantesParaElPrompt({
        variantesPorEntidad: new Map([['mira', new Set(['neutral', 'enamorado', 'magia-ataque'])]]),
        romanceProhibido: new Set(['mira']), hayCombate: false, soloEnCombate: new Set(['magia-ataque']),
      }),
    });
    const seccion = m.split('## Emociones\n\n')[1]!.split('\n\n## ')[0]!;
    expect(seccion).toContain('neutral');
    expect(seccion).not.toContain('enamorado');
    expect(seccion).not.toContain('magia-ataque');
  });
});

describe('ResueltoEsquema', () => {
  it('valida la propuesta vacía y exige la causa (aunque sea null)', () => {
    expect(ResueltoEsquema.parse(vacia)).toEqual(vacia);
    const sinCausa = { ...vacia, efectos: [{ accion: 'abre', entidad: 'mira', tipo: 'enfermo', cita: 'x' }] };
    expect(ResueltoEsquema.safeParse(sinCausa).success).toBe(false);
  });

  it('sin «emociones» (una respuesta de antes) valida con la lista vacía', () => {
    expect(ResueltoEsquema.parse({ superados: [], efectos: [], hilosQueSeCierran: [] }).emociones).toEqual([]);
  });

  it("'resuelto' es un paso de llamada", () => {
    expect(PASOS_LLAMADA).toContain('resuelto');
  });

  it('a la vuelta, la marca de un oculto en «entidad» vuelve a su id', () => {
    const nombrables: PersonajeNombrable[] = [
      { id: 'orso', nombre: 'Orso Vell', alias: [], epiteto: 'el revisor', nombreEsPalabra: false, conocidoDesdeElInicio: false },
    ];
    const alias = aliasOpaco('orso', 'h1');
    const valor = propuesta({
      efectos: [{ accion: 'abre', entidad: `{p:${alias}}`, tipo: 'herido', cita: 'x', causa: null }],
    });
    const vuelta = marcasAIds(aliasAMarcas(valor, nombrables, 'h1'));
    expect(vuelta.efectos[0]!.entidad).toBe('orso');
  });
});

describe('el prompt de lo resuelto', () => {
  const nombrable = (id: string, nombre: string, epiteto: string, conocido = false): PersonajeNombrable => ({
    id, nombre, alias: [], epiteto, nombreEsPalabra: false, conocidoDesdeElInicio: conocido,
  });
  const orso = nombrable('orso', 'Orso Vell', 'el revisor del chaleco gris');
  const mira = nombrable('mira', 'Mira Daal', 'la chica de la fiebre');
  const ORSO = `{p:${aliasOpaco('orso', 'h1')}}`;

  const mensaje = () =>
    mensajeResuelto({
      prosa: PROSA,
      entradaJugador: 'Le llevo la sopa a Mira y saludo a Orso',
      nombreJugador: 'Tú',
      enEscena: ['orso', 'mira'],
      catalogo: CATALOGO,
      activas: [condicion({ id: 'c1', entidad: 'orso', tipo: 'herido' })],
      resueltas: [condicion({ id: 'c0', entidad: 'mira', tipo: 'enfermo', indiceFin: 4 })],
      hechosNuevos: [{ id: 'hn-orso', texto: 'Orso Vell anuncia que el puente del norte está reparado', entidades: ['orso'] }],
      hechosVivos: [
        { id: 'hv-orso', texto: 'Orso Vell vigila el puente del norte', entidades: ['orso'] },
        { id: 'hv-lejos', texto: 'Kaede guarda la llave', entidades: ['kaede'] },
      ],
      hilosAbiertos: [
        { id: 'h1__billete-de-orso', titulo: 'El puente de Orso', descripcion: 'Orso Vell quiere reparar el puente', siguientePaso: 'Orso pide ayuda' },
      ],
      conocidos: { nombrables: [orso, mira], conocidos: new Set(['mira']), historiaId: 'h1' },
    });
  const sinLiterales = (m: string) => m.slice(0, m.indexOf('# Lo que hizo el protagonista'));

  it('el mensaje no contiene el nombre de un no presentado fuera de la entrada y el pasaje', () => {
    const m = mensaje();
    expect(sinLiterales(m)).not.toContain('Orso');
    expect(m).not.toContain('{p:orso}');
    expect(m).toContain(ORSO);
    expect(m).toContain('el revisor del chaleco gris');
  });

  it('el velado no toca los ids de hecho', () => {
    expect(mensaje()).toContain('- [hn-orso] El revisor del chaleco gris anuncia');
  });

  it('un hilo cuyo id nombra a un oculto va con su etiqueta, y el cierre vuelve al id real', () => {
    const m = mensaje();
    expect(m).toContain('- [hilo-1] El puente del revisor del chaleco gris:');
    expect(m).not.toContain('billete-de-orso');
    expect(sinLiterales(m)).not.toContain('Orso');

    const etiquetas = etiquetasDeHilos([{ id: 'h1__billete-de-orso' }]);
    const p = traducirEtiquetas(
      propuesta({
        hilosQueSeCierran: [
          { hiloId: 'hilo-1', hechoId: 'hn-orso' },
          { hiloId: 'hilo-9', hechoId: 'hn-orso' },
        ],
      }),
      etiquetas,
    );
    expect(p.hilosQueSeCierran.map((h) => h.hiloId)).toEqual(['h1__billete-de-orso', 'hilo-9']);
    const r = validarResuelto(p, contexto({ hilosAbiertos: new Set(['h1__billete-de-orso']) }));
    expect(r.cerrar).toEqual([{ hiloId: 'h1__billete-de-orso', hechoId: 'hn-orso' }]);
    expect(r.rechazos).toEqual(['cierre del hilo hilo-9 con hn-orso: el hilo no está abierto']);
  });

  it('el pasaje y la entrada van literales', () => {
    const m = mensaje();
    expect(m).toContain('# Lo que hizo el protagonista\n\nLe llevo la sopa a Mira y saludo a Orso\n');
    expect(m).toContain(`# El pasaje\n\n${PROSA}\n`);
  });

  it('lleva el catálogo, los efectos, los hechos con id y los hilos', () => {
    const m = mensaje();
    expect(m).toContain("'enfermo'");
    expect(m).toContain("'herido'");
    expect(m).toContain(`${ORSO}: herido`);
    expect(m).toContain('{p:mira}: enfermo');
    expect(m).toContain('[hn-orso]');
    expect(m).toContain('[hv-orso]');
    expect(m).toContain('[hilo-1]');
    expect(m).toContain('Siguiente paso');
  });

  it('sin retratos no hay sección de emociones', () => {
    expect(mensaje()).not.toContain('## Emociones');
  });

  it('con retratos, cada presente con su marca, sin el nombre de un oculto, y sus variantes', () => {
    const m = mensajeResuelto({
      prosa: PROSA, entradaJugador: '', nombreJugador: 'Tú', enEscena: ['orso', 'mira'], catalogo: CATALOGO,
      activas: [], resueltas: [], hechosNuevos: [], hechosVivos: [], hilosAbiertos: [],
      conocidos: { nombrables: [orso, mira], conocidos: new Set(['mira']), historiaId: 'h1' },
      variantes: new Map([['orso', new Set(['neutral', 'enfado'])], ['mira', new Set(['neutral', 'alegria'])]]),
    });
    const seccion = m.split('## Emociones\n\n')[1]!.split('\n\n## ')[0]!;
    expect(seccion).toContain(`- ${ORSO} el revisor del chaleco gris: neutral, enfado`);
    expect(seccion).toContain('- {p:mira} Mira Daal: neutral, alegria');
    expect(seccion).toContain('literal');
    expect(sinLiterales(m)).not.toContain('Orso');
  });

  it('los hechos vivos son solo los de los presentes y el protagonista, como mucho 40', () => {
    expect(mensaje()).not.toContain('[hv-lejos]');
    const muchos = Array.from({ length: 50 }, (_, i) => ({ id: `hv-${i}`, texto: `Hecho ${i}`, entidades: [JUGADOR] }));
    const m = mensajeResuelto({
      prosa: PROSA, entradaJugador: '', nombreJugador: 'Tú', enEscena: [], catalogo: CATALOGO,
      activas: [], resueltas: [], hechosNuevos: [], hechosVivos: muchos, hilosAbiertos: [],
      conocidos: { nombrables: [], conocidos: new Set(), historiaId: 'h1' },
    });
    expect(MAX_HECHOS_VIVOS).toBe(40);
    expect(m).not.toContain('[hv-9]');
    expect(m).toContain('[hv-10]');
    expect(m).toContain('[hv-49]');
  });

  it('el sistema dice lo que importa', () => {
    const t = `${SISTEMA_RESUELTO} ${bloqueEstableResuelto()}`.replace(/\s+/g, ' ');
    expect(t).toContain('No se reabre');
    expect(t).toContain('casi siempre');
    expect(t).toContain('literal');
  });
});

// ---------------------------------------------------------------------------
// La pasada en el post-proceso (tarea 4): turnos enteros con el simulado.
// ---------------------------------------------------------------------------

// cerrarHilo pasa por la original; una prueba la hace fallar una vez a mitad de las escrituras.
// `lanzar`: para probar la guardia de los retratos, obtenerRelacion y retratosVigentes lanzan cuando la prueba lo pide.
const lanzar = vi.hoisted(() => ({ vigentes: false, relacion: false }));
vi.mock('../src/db/repos/hilo.js', async (original) => {
  const m = await original<typeof import('../src/db/repos/hilo.js')>();
  return {
    ...m,
    cerrarHilo: vi.fn(m.cerrarHilo),
    obtenerRelacion: async (...a: Parameters<typeof m.obtenerRelacion>) => {
      // Una sola vez: el Narrador también la usa, y solo interesa la llamada de los retratos.
      if (lanzar.relacion) {
        lanzar.relacion = false;
        throw new Error('obtenerRelacion caído');
      }
      return m.obtenerRelacion(...a);
    },
  };
});

// Las imágenes viven en disco: las pruebas dicen qué variantes tiene cada uno, o lanzan.
const retratosSim = vi.hoisted(() => ({ servibles: null as null | ((id: string) => Set<string>), llamadas: 0 }));
vi.mock('../src/engine/retratos/servibles.js', async (original) => {
  const m = await original<typeof import('../src/engine/retratos/servibles.js')>();
  return {
    ...m,
    variantesServibles: async (...a: Parameters<typeof m.variantesServibles>) => {
      retratosSim.llamadas++;
      return retratosSim.servibles ? retratosSim.servibles(a[3]) : m.variantesServibles(...a);
    },
  };
});

vi.mock('../src/db/repos/retrato.js', async (original) => {
  const m = await original<typeof import('../src/db/repos/retrato.js')>();
  return {
    ...m,
    retratosVigentes: async (...a: Parameters<typeof m.retratosVigentes>) => {
      if (lanzar.vigentes) throw new Error('retratosVigentes caído');
      return m.retratosVigentes(...a);
    },
  };
});

const CATALOGO_PP: CondicionMundo[] = [
  { tipo: 'enfermo', duracion: null, resta: 2, claves: ['cuerpo'] },
  { tipo: 'herido', duracion: 3, resta: 1, claves: [] },
];

type Pasada = (usuario: string) => unknown;
const SIN_NADA = { superados: [], efectos: [], hilosQueSeCierran: [] };
const HILO_FIEBRE = `${HISTORIA_ID}__fiebre-de-kaede`;

function decisionPP(parcial: Partial<DecisionDirector> = {}): DecisionDirector {
  return {
    enEscena: [{ personajeId: 'kaede', motivo: 'sigue en el vagón' }],
    entran: [], salen: [], memoriasUsadas: [], hiloQueAvanza: null, compas: 'tension', reacciones: [],
    relacionesDelHilo: [], formativo: [], notaParaNarrador: 'Breve.',
    escena: { accion: 'continua' as const, salto: null, nueva: null },
    avance: 'breve' as const, clima: null, ecoAlJugador: null, pidePersonaje: null, rupturaDeBucle: 'ninguna', presenta: [],
    ...parcial,
  };
}

function extraccionPP(parcial: Partial<EntradaExtraccion> = {}): EntradaExtraccion {
  return {
    hechos: [], estados: [], siguientePasoDelHilo: null, esfuerzos: [], relaciones: [], objetos: [], dinero: [], conocido: [],
    ...parcial,
  };
}

const hechoPP = (texto: string, cita: string, entidades = ['kaede']) => ({
  texto, cita, importancia: 3, anclado: false, entidades, alcance: 'ninguno' as const,
});

/** Los hechos de una sección del mensaje de la pasada: `- [id] texto — de …`. */
function hechosDe(usuario: string, seccion: 'Hechos nuevos de este pasaje' | 'Hechos anteriores') {
  const bloque = usuario.split(`## ${seccion}\n\n`)[1]?.split('\n\n')[0] ?? '';
  return [...bloque.matchAll(/^- \[([^\]]+)\] (.*?) — de /gm)].map((m) => ({ id: m[1]!, texto: m[2]! }));
}

describe('la pasada de lo resuelto en el post-proceso', () => {
  let db: Db;
  let pasadas: Pasada[];
  let prosas: string[];
  let narrados: string[];
  let arbitro: unknown;
  let proveedor: ProveedorSimulado;

  beforeEach(async () => {
    ({ db } = await sembrar());
    pasadas = [];
    prosas = [];
    narrados = [];
    arbitro = null;
    retratosSim.servibles = null;
    retratosSim.llamadas = 0;
    lanzar.vigentes = false;
    lanzar.relacion = false;
    proveedor = new ProveedorSimulado({
      alArbitrar: () => ({ intento: arbitro }),
      alResolver: (op) => (pasadas.shift() ?? (() => SIN_NADA))(op.usuario),
      alGenerarTexto: (op) => {
        narrados.push(op.usuario);
        return prosas.shift() ?? 'Nada.';
      },
    });
    const mundo = mundoDePrueba();
    await guardarMundo(db, { ...mundo, sistema: { ...mundo.sistema, condiciones: CATALOGO_PP } });
    await abrirHistoria(db, HISTORIA_ID, 'Despiertas con el traqueteo bajo la nuca.');
    await presentarATodos(db);
    await guardarHilo(db, {
      id: HILO_FIEBRE, historiaId: HISTORIA_ID, titulo: 'La fiebre de Kaede',
      descripcion: 'Kaede está enferma y nadie sabe de qué.', participantes: ['kaede'], estado: 'abierto',
      siguientePaso: 'Que alguien la cuide.', urgencia: 5, ultimoAvance: 0, cerradoPor: null,
    });
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    await db.cerrar();
  });

  async function jugar(prosa: string, e: EntradaExtraccion, pasada: Pasada = () => SIN_NADA, d = decisionPP(), entrada = 'Miro a Kaede.') {
    prosas.push(prosa);
    pasadas.push(pasada);
    proveedor.encolarJson(d, e);
    return jugarTurnoCompleto({ db, proveedor, historiaId: HISTORIA_ID, entradaJugador: entrada, carpetas: CARPETAS });
  }

  const activasDe = async (entidad: string, hojaId: string, indice: number) =>
    (await condicionesActivas(db, HISTORIA_ID, entidad, indice, (await ramaHasta(db, hojaId)).map((t) => t.id))).map((c) => c.tipo);

  const nuevosDe = (u: string) => hechosDe(u, 'Hechos nuevos de este pasaje');

  /** El caso de Elena (CUJ 4): enferma en A, curada en B, una recaída sin causa en C. */
  async function casoElena() {
    const ids = { enferma: '', curada: '' };
    const A = await jugar(
      'Kaede tose y arde de fiebre en el asiento.',
      extraccionPP({
        hechos: [hechoPP('Kaede está enferma', 'Kaede tose y arde de fiebre')],
        estados: [{ personajeId: 'kaede', ubicacion: 'vagón 3', situacionActual: 'Con fiebre.' }],
      }),
      (u) => {
        ids.enferma = nuevosDe(u)[0]!.id;
        return {
          superados: [], hilosQueSeCierran: [],
          efectos: [{ accion: 'abre', entidad: 'kaede', tipo: 'enfermo', cita: 'Kaede tose y arde de fiebre', causa: ids.enferma }],
        };
      },
    );
    const trasA = { estado: (await obtenerCabecera(db, HISTORIA_ID, 'kaede'))!.estado, activas: await activasDe('kaede', A.id, A.indice + 1) };

    const B = await jugar(
      'La fiebre de Kaede ha cedido por fin y sonríe.',
      extraccionPP({
        hechos: [hechoPP('Kaede está curada', 'La fiebre de Kaede ha cedido por fin')],
        estados: [{ personajeId: 'kaede', ubicacion: 'vagón 3', situacionActual: 'Sonriente.' }],
      }),
      (u) => {
        ids.curada = nuevosDe(u)[0]!.id;
        const antiguo = hechosDe(u, 'Hechos anteriores').find((h) => h.texto.includes('enferma'))!.id;
        return {
          superados: [{ nuevoId: ids.curada, antiguoId: antiguo }],
          efectos: [{ accion: 'resuelve', entidad: 'kaede', tipo: 'enfermo', cita: 'La fiebre de Kaede ha cedido por fin', causa: ids.curada }],
          hilosQueSeCierran: [{ hiloId: 'hilo-1', hechoId: ids.curada }],
        };
      },
    );
    const trasB = { estado: (await obtenerCabecera(db, HISTORIA_ID, 'kaede'))!.estado };

    const errores = vi.spyOn(console, 'error');
    const C = await jugar(
      'Kaede vuelve a toser junto a la ventanilla.',
      extraccionPP(),
      () => ({
        superados: [], hilosQueSeCierran: [],
        efectos: [{ accion: 'abre', entidad: 'kaede', tipo: 'enfermo', cita: 'Kaede vuelve a toser junto a la ventanilla', causa: null }],
      }),
    );
    const lineas = errores.mock.calls.map((c) => c.map(String).join(' '));
    return { A, B, C, ids, trasA, trasB, lineas };
  }

  describe('el caso de Elena', () => {
    it('el efecto: A abre «enfermo», B lo resuelve y supera el hecho, C no lo reabre sin causa', async () => {
      const { A, B, C, ids, trasA, lineas } = await casoElena();
      expect(trasA.activas).toEqual(['enfermo']);
      expect((await obtenerHecho(db, ids.enferma))!.superadoPor).toBe(ids.curada);
      expect(await activasDe('kaede', B.id, B.indice + 1)).toEqual([]);
      expect(await activasDe('kaede', C.id, C.indice + 1)).toEqual([]);
      expect(lineas.some((l) => l.includes(C.id) && l.includes('efecto «enfermo» sobre kaede ya resuelto: no se reabre sin causa'))).toBe(true);
      const { rows } = await db.query<{ turno_id: string; indice_fin: number | null }>(`SELECT turno_id, indice_fin FROM condicion`);
      expect(rows).toEqual([{ turno_id: A.id, indice_fin: B.indice }]);
      expect((await obtenerTurno(db, C.id))!.decisionDirector!.senales).toEqual([]);
    });

    it('la situación: en C nadie la renueva y queda vacía, sin arrastrar «con fiebre»', async () => {
      await casoElena();
      const kaede = (await listarEstados(db, HISTORIA_ID)).find((e) => e.personajeId === 'kaede')!;
      expect(kaede.situacionActual).toBe('');
    });

    it('lo que ve el Narrador: «enfermo» en B, que viene de A; nada en C', async () => {
      await casoElena();
      expect(narrados[1]).toContain('**Estado:** enfermo');
      expect(narrados[2]).not.toContain('enfermo');
    });

    it('el hilo lo cierra la pasada, con el hecho que lo resuelve', async () => {
      const { ids } = await casoElena();
      const hilo = (await obtenerHilo(db, HILO_FIEBRE))!;
      expect(hilo.estado).toBe('cerrado');
      expect(hilo.cerradoPor).toBe(ids.curada);
    });

    it('rebobinar B deja el efecto activo, el hecho antiguo vivo y el hilo abierto', async () => {
      const { A, B, ids } = await casoElena();
      const { turnoActual } = await rebobinar(db, HISTORIA_ID, B.id);
      expect(turnoActual.id).toBe(A.id);
      expect(await activasDe('kaede', A.id, A.indice + 1)).toEqual(['enfermo']);
      expect((await obtenerHecho(db, ids.enferma))!.superadoPor).toBeNull();
      expect(await obtenerHecho(db, ids.curada)).toBeNull();
      const hilo = (await obtenerHilo(db, HILO_FIEBRE))!;
      expect(hilo.estado).toBe('abierto');
      expect(hilo.cerradoPor).toBeNull();
      expect((await obtenerCabecera(db, HISTORIA_ID, 'kaede'))!.estado).toBe('enfermo');
    });

    it('la ficha verificada dice «enfermo» tras abrirse y «sin heridas» tras resolverse', async () => {
      const { trasA, trasB } = await casoElena();
      expect(trasA.estado).toBe('enfermo');
      expect(trasB.estado).toBe(ESTADO_NORMAL);
    });
  });

  describe('las emociones', () => {
    const conRetratos = async () => {
      const mundo = mundoDePrueba();
      await guardarMundo(db, {
        ...mundo, sistema: { ...mundo.sistema, condiciones: CATALOGO_PP },
        retratos: { fondoDia: 'un vagón de día', fondoNoche: 'un vagón de noche', variantesPropias: [] },
      });
    };
    const filas = async () =>
      (await db.query<{ turno_id: string; personaje_id: string; variante: string }>(
        `SELECT turno_id, personaje_id, variante FROM retrato_estado ORDER BY personaje_id`,
      )).rows;
    const alegre = (u: string) => {
      expect(u).toContain('## Emociones');
      return { ...SIN_NADA, emociones: [{ entidad: 'kaede', variante: 'alegria', cita: 'Kaede sonríe de oreja a oreja' }] };
    };

    it('guarda la emoción válida en retrato_estado y, sin emoción nueva en la misma escena, conserva la anterior', async () => {
      await conRetratos();
      retratosSim.servibles = (id) => new Set(id === 'kaede' ? ['neutral', 'alegria'] : []);
      const A = await jugar('Kaede sonríe de oreja a oreja.', extraccionPP(), alegre);
      expect(await filas()).toEqual([{ turno_id: A.id, personaje_id: 'kaede', variante: 'alegria' }]);
      const B = await jugar('Kaede mira por la ventanilla.', extraccionPP());
      expect((await filas()).filter((f) => f.turno_id === B.id)).toEqual([{ turno_id: B.id, personaje_id: 'kaede', variante: 'alegria' }]);
    });

    it('una emoción rechazada no se guarda: queda la anterior o neutral, y el rechazo va al log', async () => {
      await conRetratos();
      retratosSim.servibles = () => new Set(['neutral', 'alegria']);
      const errores = vi.spyOn(console, 'error');
      const A = await jugar('Kaede mira por la ventanilla.', extraccionPP(), alegre);
      expect(await filas()).toEqual([{ turno_id: A.id, personaje_id: 'kaede', variante: 'neutral' }]);
      expect(errores.mock.calls.some((c) => c.map(String).join(' ').includes('emoción «alegria» de kaede'))).toBe(true);
    });

    it('con el mundo sin retratos no hay sección, no se miran las imágenes y no se guarda nada', async () => {
      let usuario = '';
      await jugar('Kaede sonríe de oreja a oreja.', extraccionPP(), (u) => {
        usuario = u;
        return { ...SIN_NADA, emociones: [{ entidad: 'kaede', variante: 'alegria', cita: 'Kaede sonríe de oreja a oreja' }] };
      });
      expect(usuario).not.toContain('## Emociones');
      expect(retratosSim.llamadas).toBe(0);
      expect(await filas()).toEqual([]);
    });

    it('un retrato roto no tumba la pasada: ese personaje se queda sin retrato y lo demás se aplica', async () => {
      await conRetratos();
      retratosSim.servibles = () => { throw new Error('manifiesto corrupto'); };
      const errores = vi.spyOn(console, 'error');
      const A = await jugar('Kaede tose y arde de fiebre en el asiento.', extraccionPP(), () => ({
        ...SIN_NADA,
        efectos: [{ accion: 'abre', entidad: 'kaede', tipo: 'enfermo', cita: 'Kaede tose y arde de fiebre', causa: null }],
      }));
      expect(await filas()).toEqual([]);
      expect(await activasDe('kaede', A.id, A.indice + 1)).toEqual(['enfermo']);
      expect(errores.mock.calls.some((c) => c.map(String).join(' ').includes('manifiesto corrupto'))).toBe(true);
    });

    const enfermaYEnamorada = () => ({
      ...SIN_NADA,
      efectos: [{ accion: 'abre', entidad: 'kaede', tipo: 'enfermo', cita: 'Kaede tose y arde de fiebre', causa: null }],
      emociones: [{ entidad: 'kaede', variante: 'enamorado', cita: 'Kaede tose y arde de fiebre' }],
    });

    it('si falla el cálculo de los retratos, no hay retratos y los efectos del turno se aplican', async () => {
      await conRetratos();
      // Se arma al mirar las imágenes, justo antes de la comprobación de 'enamorado'.
      retratosSim.servibles = () => {
        lanzar.relacion = true;
        return new Set(['neutral', 'enamorado']);
      };
      const errores = vi.spyOn(console, 'error');
      const A = await jugar('Kaede tose y arde de fiebre en el asiento.', extraccionPP(), enfermaYEnamorada);
      expect(await activasDe('kaede', A.id, A.indice + 1)).toEqual(['enfermo']);
      expect(await filas()).toEqual([]);
      expect(errores.mock.calls.some((c) => c.map(String).join(' ').includes('obtenerRelacion caído'))).toBe(true);
    });

    it('si fallan las filas de retrato, no se guarda ninguna y los efectos del turno se aplican', async () => {
      await conRetratos();
      retratosSim.servibles = () => new Set(['neutral', 'alegria']);
      lanzar.vigentes = true;
      const errores = vi.spyOn(console, 'error');
      const A = await jugar('Kaede tose y arde de fiebre en el asiento.', extraccionPP(), enfermaYEnamorada);
      expect(await activasDe('kaede', A.id, A.indice + 1)).toEqual(['enfermo']);
      expect(await filas()).toEqual([]);
      expect(errores.mock.calls.some((c) => c.map(String).join(' ').includes('retratosVigentes caído'))).toBe(true);
    });

    describe('«enamorado», calculado en código (sin simular romanceProhibido)', () => {
      const romantica = () => guardarRelacion(db, {
        id: 'rel-kj', historiaId: HISTORIA_ID, deId: 'kaede', aId: JUGADOR, tipo: 'romantico',
        naturaleza: 'la quiere', intensidad: 70, notaReciente: '', ultimoCambio: null, ultimaDireccion: null,
        observada: false, porRumor: false,
      });
      const smitten = (u: string) => {
        usuarios.push(u);
        return { ...SIN_NADA, emociones: [{ entidad: 'kaede', variante: 'enamorado', cita: 'Kaede se sonroja' }] };
      };
      let usuarios: string[];
      const lineaDeKaede = () => usuarios[0]!.split('## Emociones\n\n')[1]!.split('\n').find((l) => l.includes(': '))!;
      const rechazado = (errores: { mock: { calls: unknown[][] } }) =>
        errores.mock.calls.some((c) => c.map(String).join(' ').includes('emoción «enamorado» de kaede'));

      beforeEach(async () => {
        usuarios = [];
        await conRetratos();
        retratosSim.servibles = () => new Set(['neutral', 'enamorado']);
      });

      it('(a) presente adulto sin vínculo romántico: se rechaza, va al log y no se ofrece en el prompt', async () => {
        const errores = vi.spyOn(console, 'error');
        const A = await jugar('Kaede se sonroja.', extraccionPP(), smitten);
        expect(await filas()).toEqual([{ turno_id: A.id, personaje_id: 'kaede', variante: 'neutral' }]);
        expect(rechazado(errores)).toBe(true);
        expect(lineaDeKaede()).not.toContain('enamorado');
      });

      it('(b) con un vínculo romántico entre adultos: se acepta', async () => {
        await romantica();
        const A = await jugar('Kaede se sonroja.', extraccionPP(), smitten);
        expect(await filas()).toEqual([{ turno_id: A.id, personaje_id: 'kaede', variante: 'enamorado' }]);
        expect(lineaDeKaede()).toContain('enamorado');
      });

      it('(c) protagonista menor, o un presente que los datos tratan como menor: se rechaza', async () => {
        await romantica();
        await db.query(`UPDATE historia SET protagonista_menor = true WHERE id = $1`, [HISTORIA_ID]);
        let errores = vi.spyOn(console, 'error');
        const A = await jugar('Kaede se sonroja.', extraccionPP(), smitten);
        expect((await filas()).filter((f) => f.turno_id === A.id)).toEqual([{ turno_id: A.id, personaje_id: 'kaede', variante: 'neutral' }]);
        expect(rechazado(errores)).toBe(true);

        await db.query(`UPDATE historia SET protagonista_menor = false WHERE id = $1`, [HISTORIA_ID]);
        await guardarPersonaje(db, { ...personajeDePrueba('kaede', 'Kaede'), fijos: { ...fijosDePrueba(true), edad: null } });
        errores.mockClear();
        errores = vi.spyOn(console, 'error');
        const B = await jugar('Kaede se sonroja.', extraccionPP(), smitten);
        expect((await filas()).filter((f) => f.turno_id === B.id)).toEqual([{ turno_id: B.id, personaje_id: 'kaede', variante: 'neutral' }]);
        expect(rechazado(errores)).toBe(true);
      });
    });
  });

  it('un hecho con superadoPor no entra en los vivos: ni en el mensaje ni para el validador', async () => {
    const t0 = await jugar('Kaede sube al tren.', extraccionPP());
    const base = {
      historiaId: HISTORIA_ID, turnoOrigenId: t0.id, cita: null, importancia: 3, anclado: false,
      entidades: ['kaede'], testigos: [JUGADOR, 'kaede'], alcance: null, ecosRevisado: false, creadoEn: new Date().toISOString(),
    };
    await guardarHecho(db, { ...base, id: 'hecho_vivo', texto: 'Kaede lleva un billete', superadoPor: null }, null);
    await guardarHecho(db, { ...base, id: 'hecho_viejo', texto: 'Kaede lleva un sombrero', superadoPor: 'hecho_vivo' }, null);
    let anteriores: string[] = [];
    const errores = vi.spyOn(console, 'error');
    await jugar('Kaede saluda.', extraccionPP({ hechos: [hechoPP('Kaede saluda', 'Kaede saluda')] }), (u) => {
      anteriores = hechosDe(u, 'Hechos anteriores').map((h) => h.id);
      return { ...SIN_NADA, superados: [{ nuevoId: nuevosDe(u)[0]!.id, antiguoId: 'hecho_viejo' }] };
    });
    expect(anteriores).toContain('hecho_vivo');
    expect(anteriores).not.toContain('hecho_viejo');
    expect(errores.mock.calls.some((c) => c.map(String).join(' ').includes('hecho_viejo no es un hecho vivo'))).toBe(true);
    expect((await obtenerHecho(db, 'hecho_viejo'))!.superadoPor).toBe('hecho_vivo');
  });

  it('superar un hecho queda registrado: rebobinar lo devuelve a vivo', async () => {
    let tose = '';
    await jugar('Kaede tose sin parar.', extraccionPP({ hechos: [hechoPP('Kaede tose', 'Kaede tose sin parar')] }), (u) => {
      tose = nuevosDe(u)[0]!.id;
      return SIN_NADA;
    });
    const B = await jugar('Kaede ya no tose.', extraccionPP({ hechos: [hechoPP('Kaede ya no tose', 'Kaede ya no tose')] }), (u) => ({
      ...SIN_NADA, superados: [{ nuevoId: nuevosDe(u)[0]!.id, antiguoId: tose }],
    }));
    const { rows } = await db.query(`SELECT 1 FROM efecto_turno WHERE turno_id = $1 AND tabla = 'hecho' AND fila_id = $2`, [B.id, tose]);
    expect(rows).toHaveLength(1);
    expect((await obtenerHecho(db, tose))!.superadoPor).not.toBeNull();
    await rebobinar(db, HISTORIA_ID, B.id);
    expect((await obtenerHecho(db, tose))!.superadoPor).toBeNull();
  });

  it('una herida de una tirada después de una curada se abre igual: la tirada está exenta', async () => {
    await jugar('Te cortas la mano con el cristal.', extraccionPP(), () => ({
      ...SIN_NADA, efectos: [{ accion: 'abre', entidad: JUGADOR, tipo: 'herido', cita: 'Te cortas la mano con el cristal', causa: null }],
    }));
    await jugar('La herida de la mano se ha cerrado.', extraccionPP(), () => ({
      ...SIN_NADA, efectos: [{ accion: 'resuelve', entidad: JUGADOR, tipo: 'herido', cita: 'La herida de la mano se ha cerrado', causa: null }],
    }));
    await guardarPersonaje(db, { ...personajeDePrueba('kaede', 'Kaede'), fijos: { ...fijosDePrueba(), bandas: { cuerpo: 'SS' } } });
    arbitro = { clave: 'cuerpo', oposicion: 'kaede', acto: 'Fuerzo la puerta con la ganzúa', factores: [] };
    const t3 = await jugar('La puerta no cede.', extraccionPP(), undefined, decisionPP(), 'Fuerzo la puerta con la ganzúa.');
    expect(t3.decisionDirector?.tirada?.resultado).toBe('fallo');
    expect(await activasDe(JUGADOR, t3.id, t3.indice)).toEqual(['herido']);
    expect((await obtenerCabecera(db, HISTORIA_ID, JUGADOR))!.estado).toBe('herido');
  });

  it('si el modelo de la pasada lanza, el turno sigue, hay señales y no se guarda ningún efecto', async () => {
    const t = await jugar('Kaede tose y arde de fiebre.', extraccionPP(), () => {
      throw new Error('la pasada revienta');
    });
    expect(t.prosa).toBe('Kaede tose y arde de fiebre.');
    expect((await obtenerTurno(db, t.id))!.decisionDirector!.senales).toEqual([]);
    expect((await db.query(`SELECT 1 FROM condicion`)).rows).toHaveLength(0);
  });

  it('si una escritura de la pasada lanza, no queda ningún efecto a medias', async () => {
    vi.mocked(cerrarHilo).mockRejectedValueOnce(new Error('disco lleno'));
    const t = await jugar('Kaede tose y arde de fiebre.', extraccionPP({ hechos: [hechoPP('Kaede está enferma', 'Kaede tose y arde de fiebre')] }), (u) => {
      const nuevo = nuevosDe(u)[0]!.id;
      return {
        superados: [],
        efectos: [{ accion: 'abre', entidad: 'kaede', tipo: 'enfermo', cita: 'Kaede tose y arde de fiebre', causa: nuevo }],
        hilosQueSeCierran: [{ hiloId: 'hilo-1', hechoId: nuevo }],
      };
    });
    expect((await db.query(`SELECT 1 FROM condicion`)).rows).toHaveLength(0);
    expect((await obtenerHilo(db, HILO_FIEBRE))!.estado).toBe('abierto');
    expect((await obtenerTurno(db, t.id))!.decisionDirector!.senales).toEqual([]);
    expect((await obtenerCabecera(db, HISTORIA_ID, 'kaede'))!.estado).toBe(ESTADO_NORMAL);
  });

  it('con el catálogo vacío la pasada se lanza igual, por los superados y los hilos, sin sección de efectos', async () => {
    const mundo = mundoDePrueba();
    await guardarMundo(db, { ...mundo, sistema: { ...mundo.sistema, condiciones: [] } });
    let mensaje = '';
    await jugar('Kaede saluda.', extraccionPP(), (u) => {
      mensaje = u;
      return SIN_NADA;
    });
    expect(mensaje).toContain('[hilo-1]');
    expect(mensaje).toContain('este mundo no tiene efectos');
  });

  it('I1: un ausente del elenco con un efecto ya resuelto no se puede reabrir: no es entidad válida', async () => {
    const conOrso = decisionPP({
      enEscena: [
        { personajeId: 'kaede', motivo: 'sigue' },
        { personajeId: 'orso', motivo: 'sigue' },
      ],
    });
    await jugar('Orso tose y arde de fiebre.', extraccionPP(), () => ({
      ...SIN_NADA, efectos: [{ accion: 'abre', entidad: 'orso', tipo: 'enfermo', cita: 'Orso tose y arde de fiebre', causa: null }],
    }), conOrso);
    const B = await jugar('La fiebre de Orso ha cedido.', extraccionPP(), () => ({
      ...SIN_NADA, efectos: [{ accion: 'resuelve', entidad: 'orso', tipo: 'enfermo', cita: 'La fiebre de Orso ha cedido', causa: null }],
    }), conOrso);
    expect(await activasDe('orso', B.id, B.indice + 1)).toEqual([]);

    const errores = vi.spyOn(console, 'error');
    // Orso ya no está en escena: el pasaje solo habla de él.
    const C = await jugar('Dicen que Orso vuelve a toser en el otro vagón.', extraccionPP(), () => ({
      ...SIN_NADA, efectos: [{ accion: 'abre', entidad: 'orso', tipo: 'enfermo', cita: 'Orso vuelve a toser en el otro vagón', causa: null }],
    }));
    expect(await activasDe('orso', C.id, C.indice + 1)).toEqual([]);
    expect((await db.query(`SELECT 1 FROM condicion WHERE turno_id = $1`, [C.id])).rows).toHaveLength(0);
    expect(errores.mock.calls.some((c) => c.map(String).join(' ').includes('la entidad no es del elenco'))).toBe(true);
  });

  it('I2: un PNJ que vuelve cuando su efecto con duración ya caducó llega al Narrador sin él', async () => {
    const [soloOrso, conKaede] = [
      decisionPP({ enEscena: [{ personajeId: 'orso', motivo: 'sigue' }] }),
      decisionPP(),
    ];
    const A = await jugar('Kaede se hace una herida en la mano.', extraccionPP(), () => ({
      ...SIN_NADA, efectos: [{ accion: 'abre', entidad: 'kaede', tipo: 'herido', cita: 'Kaede se hace una herida en la mano', causa: null }],
    }));
    expect((await obtenerCabecera(db, HISTORIA_ID, 'kaede'))!.estado).toBe('herido');
    await jugar('Orso espera junto a la puerta.', extraccionPP(), undefined, soloOrso);
    await jugar('Orso sigue esperando.', extraccionPP(), undefined, soloOrso);
    // Kaede estuvo fuera: nadie recalculó su ficha, que sigue diciendo «herido».
    expect((await obtenerCabecera(db, HISTORIA_ID, 'kaede'))!.estado).toBe('herido');
    const D = await jugar('Kaede vuelve al vagón.', extraccionPP(), undefined, conKaede);
    expect(D.indice).toBe(A.indice + 3);
    expect(narrados[0]).not.toContain('**Estado:**');
    expect(narrados[1]).not.toContain('herido');
    expect(narrados[3]).not.toContain('herido');
  });

  it('I2: el Director ve el estado calculado, también el de una ficha sin verificar (sale de los efectos)', async () => {
    await jugar('Kaede mira por la ventanilla.', extraccionPP());
    const cab = (await obtenerCabecera(db, HISTORIA_ID, 'kaede'))!;
    const resumenDeKaede = async () => {
      const { entrada } = await montarEntradaDirector(db, { historiaId: HISTORIA_ID, entradaJugador: 'x' });
      return entrada.fichas.find((f) => f.personajeId === 'kaede')!.resumen;
    };
    // Un estado guardado que ningún efecto respalda.
    await guardarCabecera(db, { ...cab, estado: 'herido', estadoVerificado: true });
    expect(await resumenDeKaede()).not.toContain('herido');
    // Una de antes de F10: en escena ya no arrastra el estado viejo.
    await guardarCabecera(db, { ...cab, estado: 'herida', estadoVerificado: false });
    expect(await resumenDeKaede()).not.toContain('herida');
  });

  describe('la ficha', () => {
    it('una ficha sin verificar que sale en escena sin efectos pasa a «sin heridas» y queda verificada; rebobinar lo deshace', async () => {
      await crearCabeceraSiFalta(db, {
        historiaId: HISTORIA_ID, personajeId: 'kaede', titulo: '', afiliacion: '', estado: 'herida',
        dinero: 0, conocimiento: 0, estadoVerificado: false,
      });
      const A = await jugar('Kaede mira por la ventanilla.', extraccionPP());
      const tras = (await obtenerCabecera(db, HISTORIA_ID, 'kaede'))!;
      expect([tras.estado, tras.estadoVerificado]).toEqual([ESTADO_NORMAL, true]);
      await rebobinar(db, HISTORIA_ID, A.id);
      const deshecho = (await obtenerCabecera(db, HISTORIA_ID, 'kaede'))!;
      expect([deshecho.estado, deshecho.estadoVerificado]).toEqual(['herida', false]);
    });

    it('una ficha sin verificar con un efecto en el turno queda verificada con ese efecto', async () => {
      await crearCabeceraSiFalta(db, {
        historiaId: HISTORIA_ID, personajeId: 'kaede', titulo: '', afiliacion: '', estado: 'herida',
        dinero: 0, conocimiento: 0, estadoVerificado: false,
      });
      await jugar('Kaede tose y arde de fiebre.', extraccionPP(), () => ({
        ...SIN_NADA, efectos: [{ accion: 'abre', entidad: 'kaede', tipo: 'enfermo', cita: 'Kaede tose y arde de fiebre', causa: null }],
      }));
      const despues = (await obtenerCabecera(db, HISTORIA_ID, 'kaede'))!;
      expect([despues.estado, despues.estadoVerificado]).toEqual(['enfermo', true]);
    });

    it('aplicarCabeceras ya no escribe el estado, aunque el modelo lo mande', async () => {
      await crearCabeceraSiFalta(db, {
        historiaId: HISTORIA_ID, personajeId: 'kaede', titulo: '', afiliacion: '', estado: 'entera',
        dinero: 10, conocimiento: 0, estadoVerificado: false,
      });
      const e = extraccionPP({
        estados: [{ personajeId: 'kaede', ubicacion: 'vagón 3', situacionActual: 'Tranquila.', estado: 'herida' } as never],
        dinero: [{ personajeId: 'kaede', cambio: 5, motivo: 'le pagas' }],
      });
      await jugar('Le das cinco monedas a Kaede.', e);
      const c = (await obtenerCabecera(db, HISTORIA_ID, 'kaede'))!;
      expect(c.dinero).toBe(15);
      // El estado sale de los efectos (ninguno), no del modelo.
      expect(c.estado).toBe(ESTADO_NORMAL);
    });

    it('estadoDesdeCondiciones: tipos únicos unidos con coma, o el estado normal', () => {
      expect(estadoDesdeCondiciones([])).toBe(ESTADO_NORMAL);
      expect(estadoDesdeCondiciones([{ tipo: 'herido' }, { tipo: 'enfermo' }, { tipo: 'herido' }])).toBe('herido, enfermo');
    });
  });

  describe('el extractor ya no trae estados físicos', () => {
    it('el esquema de estados no tiene «estado»', () => {
      expect(Object.keys(ExtraccionEsquema.shape.estados.element.shape).sort()).toEqual(['personajeId', 'situacionActual', 'ubicacion']);
    });

    it('el prompt dice que la situación actual no describe estados físicos', () => {
      const t = bloqueEstableExtractor().replace(/\s+/g, ' ');
      expect(t).toContain('nunca estados físicos (heridas, fiebre, cansancio): esos son efectos y los lleva el motor');
      expect(t).not.toContain("'estado' es una o dos palabras");
    });
  });
});
