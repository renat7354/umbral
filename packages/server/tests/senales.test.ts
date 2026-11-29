/**
 * Las señales de avance (F10): qué cuenta el motor como que la historia se movió.
 *
 * Se juegan turnos enteros con el proveedor simulado y se relee la decisión
 * guardada: las señales las escribe el post-proceso con `guardarResultadoMotor`.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { DecisionDirector } from '@umbral/shared';
import type { Db } from '../src/db/client.js';
import { HISTORIA_ID, fijosDePrueba, mundoDePrueba, personajeDePrueba, sembrar } from './ayuda.js';
import { ProveedorSimulado } from '../src/llm/simulado.js';
import { abrirHistoria, jugarTurnoCompleto } from '../src/engine/turno.js';
import { rebobinar } from '../src/engine/rebobinado.js';
import { guardarHilo } from '../src/db/repos/hilo.js';
import { guardarMundo } from '../src/db/repos/mundo.js';
import { guardarPersonaje } from '../src/db/repos/personaje.js';
import { fijarMemoria, obtenerTurno, ramaHasta } from '../src/db/repos/turno.js';
import { turnosSinAvance } from '../src/engine/bucles.js';
import type { EntradaExtraccion as Extraccion } from '../src/engine/postproceso.js';

// fijarMemoria pasa por la original; una prueba la hace fallar una vez para que el post-proceso lance.
vi.mock('../src/db/repos/turno.js', async (original) => {
  const m = await original<typeof import('../src/db/repos/turno.js')>();
  return { ...m, fijarMemoria: vi.fn(m.fijarMemoria) };
});

const CATALOGO = [{ tipo: 'enfermo', duracion: null, resta: 2, claves: ['cuerpo'] }];

let db: Db;
let pasadas: ((usuario: string) => unknown)[];
let arbitro: unknown;
let proveedor: ProveedorSimulado;

beforeEach(async () => {
  ({ db } = await sembrar());
  pasadas = [];
  arbitro = null;
  proveedor = new ProveedorSimulado({
    alArbitrar: () => ({ intento: arbitro }),
    alResolver: (op) => (pasadas.shift() ?? (() => ({ superados: [], efectos: [], hilosQueSeCierran: [] })))(op.usuario),
  });
  const mundo = mundoDePrueba();
  await guardarMundo(db, { ...mundo, sistema: { ...mundo.sistema, condiciones: CATALOGO } });
  await abrirHistoria(db, HISTORIA_ID, 'Despiertas con el traqueteo bajo la nuca.');
});

afterEach(async () => {
  vi.restoreAllMocks();
  await db.cerrar();
});

function decision(parcial: Partial<DecisionDirector> = {}): DecisionDirector {
  return {
    enEscena: [{ personajeId: 'kaede', motivo: 'sigue en el vagón' }],
    entran: [],
    salen: [],
    memoriasUsadas: [],
    hiloQueAvanza: null,
    compas: 'tension',
    reacciones: [],
    relacionesDelHilo: [],
    formativo: [],
    notaParaNarrador: 'Breve y tensa.',
    escena: { accion: 'continua' as const, salto: null, nueva: null },
    avance: 'breve' as const,
    clima: null,
    ecoAlJugador: null,
    pidePersonaje: null,
    rupturaDeBucle: 'ninguna',
    presenta: [],
    ...parcial,
  };
}

/** Cambiar de sitio a petición del jugador: abre escena aunque la actual sea joven. */
const escenaNueva = {
  escena: {
    accion: 'corta' as const,
    salto: null,
    nueva: { titulo: 'El furgón', lugar: 'furgón de cola', proposito: 'Ver qué se esconde', condicionSalida: 'Al salir' },
    laPideElJugador: true,
  },
} as Partial<DecisionDirector>;

function extraccion(parcial: Partial<Extraccion> = {}): Extraccion {
  return {
    hechos: [], estados: [], siguientePasoDelHilo: null, esfuerzos: [], relaciones: [], objetos: [], dinero: [], conocido: [],
    ...parcial,
  };
}

async function jugar(d: DecisionDirector, prosa: string, e: Extraccion, entrada = 'Miro alrededor.') {
  proveedor.encolarJson(d);
  proveedor.encolarTexto(prosa);
  proveedor.encolarJson(e);
  return jugarTurnoCompleto({ db, proveedor, historiaId: HISTORIA_ID, entradaJugador: entrada });
}

async function senalesDe(turnoId: string) {
  return (await obtenerTurno(db, turnoId))!.decisionDirector!.senales;
}

/** Los ids de los hechos nuevos, tal como van en el mensaje de la pasada. */
function hechosNuevos(usuario: string): string[] {
  const bloque = usuario.split('## Hechos nuevos de este pasaje\n\n')[1]?.split('\n\n')[0] ?? '';
  return [...bloque.matchAll(/^- \[([^\]]+)\]/gm)].map((m) => m[1]!);
}

describe('las señales de avance', () => {
  it('un hilo que avanza da hilo', async () => {
    await guardarHilo(db, {
      id: 'conspiracion', historiaId: HISTORIA_ID, titulo: 'Conspiración', descripcion: 'Alguien reparte llaves',
      participantes: ['kaede'], estado: 'abierto', siguientePaso: 'Kaede esconde la llave', urgencia: 7, ultimoAvance: 0, cerradoPor: null,
    });
    const t = await jugar(decision({ hiloQueAvanza: { hiloId: 'conspiracion', paso: 'Kaede esconde la llave' } }), 'Kaede guarda algo.', extraccion());
    expect(await senalesDe(t.id)).toEqual(['hilo']);
  });

  it('una tirada da tirada', async () => {
    await guardarPersonaje(db, { ...personajeDePrueba('kaede', 'Kaede'), fijos: { ...fijosDePrueba(), bandas: { cuerpo: 'SS' } } });
    arbitro = { clave: 'cuerpo', oposicion: 'kaede', acto: 'Fuerzo la puerta con la ganzúa', factores: [] };
    const t = await jugar(decision(), 'La puerta no cede.', extraccion(), 'Fuerzo la puerta con la ganzúa.');
    expect(t.decisionDirector?.tirada).not.toBeNull();
    expect(await senalesDe(t.id)).toEqual(['tirada']);
  });

  it('un efecto que abre la pasada da efecto', async () => {
    pasadas.push(() => ({
      superados: [],
      efectos: [{ accion: 'abre', entidad: 'kaede', tipo: 'enfermo', cita: 'Kaede tose y arde de fiebre', causa: null }],
      hilosQueSeCierran: [],
    }));
    const t = await jugar(decision(), 'Kaede tose y arde de fiebre.', extraccion());
    expect(await senalesDe(t.id)).toEqual(['efecto']);
  });

  it('un efecto que resuelve la pasada también da efecto', async () => {
    pasadas.push(() => ({
      superados: [],
      efectos: [{ accion: 'abre', entidad: 'kaede', tipo: 'enfermo', cita: 'Kaede tose y arde de fiebre', causa: null }],
      hilosQueSeCierran: [],
    }));
    await jugar(decision(), 'Kaede tose y arde de fiebre.', extraccion());
    pasadas.push(() => ({
      superados: [],
      efectos: [{ accion: 'resuelve', entidad: 'kaede', tipo: 'enfermo', cita: 'A Kaede se le ha pasado la fiebre', causa: null }],
      hilosQueSeCierran: [],
    }));
    const t = await jugar(decision(), 'A Kaede se le ha pasado la fiebre.', extraccion());
    expect(await senalesDe(t.id)).toEqual(['efecto']);
  });

  it('una relación grave aplicada da relacion_grave; una normal, nada', async () => {
    const grave = await jugar(decision(), 'Le salvas la vida a Kaede.', extraccion({
      relaciones: [{ personajeId: 'kaede', direccion: 'sube', peso: 'grave', tipo: 'amistad', naturaleza: 'te debe la vida', motivo: 'la salvaste' }],
    }));
    expect(await senalesDe(grave.id)).toEqual(['relacion_grave']);
    const normal = await jugar(decision(), 'Le das las gracias a Kaede.', extraccion({
      relaciones: [{ personajeId: 'kaede', direccion: 'sube', peso: 'normal', tipo: 'amistad', naturaleza: 'cordial', motivo: 'le diste las gracias' }],
    }));
    expect(await senalesDe(normal.id)).toEqual([]);
  });

  it('una escena nueva da escena', async () => {
    const t = await jugar(decision(escenaNueva), 'Sigues a Kaede hasta el furgón de cola.', extraccion());
    expect(await senalesDe(t.id)).toEqual(['escena']);
  });

  it('una presentación confirmada da presentacion', async () => {
    const t = await jugar(
      decision({ entran: [{ personajeId: 'orso', motivoDiegetico: 'pasa revisando billetes' }], presenta: ['orso'] }),
      '—Soy Orso, el revisor —dice, y te tiende la mano.',
      extraccion(),
      'Le pregunto quién es.',
    );
    expect(await senalesDe(t.id)).toEqual(['presentacion']);
  });

  it('volver a presentar a quien ya se presentó no cuenta', async () => {
    const conOrso = decision({ entran: [{ personajeId: 'orso', motivoDiegetico: 'pasa' }], presenta: ['orso'] });
    await jugar(conOrso, '—Soy Orso, el revisor —dice.', extraccion(), 'Le pregunto quién es.');
    const otra = await jugar(
      decision({ enEscena: [{ personajeId: 'kaede', motivo: 'está' }, { personajeId: 'orso', motivo: 'está' }], presenta: ['orso'] }),
      '—Ya te dije que soy Orso —repite.',
      extraccion(),
      'Le pregunto otra vez.',
    );
    expect(await senalesDe(otra.id)).toEqual([]);
  });

  it('un turno que solo escribe estados y hechos corrientes da []', async () => {
    const t = await jugar(decision(), 'Kaede mira por la ventanilla.', extraccion({
      hechos: [{ texto: 'Kaede mira por la ventanilla', cita: 'Kaede mira por la ventanilla', importancia: 2, anclado: false, entidades: ['kaede'], alcance: 'ninguno' }],
      estados: [{ personajeId: 'kaede', ubicacion: 'vagón 3', situacionActual: 'Junto a la ventanilla.' }],
    }));
    expect(await senalesDe(t.id)).toEqual([]);
  });

  it('una ruptura sin otra señal da [] y deja una línea en el log', async () => {
    const log = vi.spyOn(console, 'log');
    const t = await jugar(decision({ rupturaDeBucle: 'pnj' }), 'Nada cambia.', extraccion());
    expect(await senalesDe(t.id)).toEqual([]);
    expect(log.mock.calls.some((c) => String(c[0]).includes('ruptura de bucle sin otra señal de avance'))).toBe(true);
  });

  it('una ruptura con escena nueva da escena y el contador vuelve a 0', async () => {
    await jugar(decision(), 'Uno.', extraccion());
    await jugar(decision(), 'Dos.', extraccion());
    const t = await jugar(decision({ ...escenaNueva, rupturaDeBucle: 'decision' }), 'Sigues a Kaede al furgón.', extraccion());
    expect(await senalesDe(t.id)).toEqual(['escena']);
    expect(turnosSinAvance(await ramaHasta(db, t.id))).toBe(0);
  });

  it('las señales salen en el orden de SENALES_AVANCE', async () => {
    pasadas.push(() => ({
      superados: [],
      efectos: [{ accion: 'abre', entidad: 'kaede', tipo: 'enfermo', cita: 'Kaede tose y arde de fiebre', causa: null }],
      hilosQueSeCierran: [],
    }));
    const t = await jugar(decision(escenaNueva), 'Sigues a Kaede al furgón. Kaede tose y arde de fiebre.', extraccion());
    expect(await senalesDe(t.id)).toEqual(['efecto', 'escena']);
  });

  it('si el post-proceso lanza, el turno queda con desconocido y sellado', async () => {
    vi.mocked(fijarMemoria).mockRejectedValueOnce(new Error('disco lleno'));
    const t = await jugar(decision(), 'Kaede bosteza.', extraccion({
      estados: [{ personajeId: 'kaede', ubicacion: 'vagón 3', situacionActual: 'Con sueño.' }],
    }));
    expect(await senalesDe(t.id)).toBe('desconocido');
    const { rows } = await db.query<{ valor_nuevo: unknown }>(
      `SELECT valor_nuevo FROM efecto_turno WHERE turno_id = $1 AND tabla = 'personaje_estado'`,
      [t.id],
    );
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.every((r) => r.valor_nuevo !== null)).toBe(true);
  });

  it('si la pasada lanza, las señales se escriben igual', async () => {
    pasadas.push(() => {
      throw new Error('la pasada revienta');
    });
    const t = await jugar(decision(escenaNueva), 'Sigues a Kaede al furgón.', extraccion());
    expect(await senalesDe(t.id)).toEqual(['escena']);
  });

  it('turnosSinAvance sobre la rama real sube y baja con el rebobinado', async () => {
    await jugar(decision(), 'Uno.', extraccion());
    await jugar(decision(), 'Dos.', extraccion());
    const t3 = await jugar(decision(), 'Tres.', extraccion());
    expect(turnosSinAvance(await ramaHasta(db, t3.id))).toBe(3);
    const { turnoActual } = await rebobinar(db, HISTORIA_ID, t3.id);
    expect(turnosSinAvance(await ramaHasta(db, turnoActual.id))).toBe(2);
  });

  it('el mensaje de la pasada lleva los hechos nuevos del turno', async () => {
    let visto: string[] = [];
    pasadas.push((u) => {
      visto = hechosNuevos(u);
      return { superados: [], efectos: [], hilosQueSeCierran: [] };
    });
    await jugar(decision(), 'Kaede mira por la ventanilla.', extraccion({
      hechos: [{ texto: 'Kaede mira por la ventanilla', cita: 'Kaede mira por la ventanilla', importancia: 2, anclado: false, entidades: ['kaede'], alcance: 'ninguno' }],
    }));
    expect(visto).toHaveLength(1);
    expect(visto[0]).toMatch(/^hecho_/);
  });
});
