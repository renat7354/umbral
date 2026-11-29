/** La pasada de lo resuelto (F10): la validación pura y el prompt velado. */

import { describe, expect, it } from 'vitest';
import { JUGADOR, type CondicionMundo } from '@umbral/shared';
import {
  validarResuelto,
  ResueltoEsquema,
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
  ...c,
});

const vacia: PropuestaResuelto = { superados: [], efectos: [], hilosQueSeCierran: [] };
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

describe('ResueltoEsquema', () => {
  it('valida la propuesta vacía y exige la causa (aunque sea null)', () => {
    expect(ResueltoEsquema.parse(vacia)).toEqual(vacia);
    const sinCausa = { ...vacia, efectos: [{ accion: 'abre', entidad: 'mira', tipo: 'enfermo', cita: 'x' }] };
    expect(ResueltoEsquema.safeParse(sinCausa).success).toBe(false);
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
