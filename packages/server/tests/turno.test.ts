/**
 * Pruebas del turno completo y del rebobinado.
 *
 * Aquí es donde se comprueba el invariante más importante del motor: que
 * rebobinar deja la partida exactamente como estaba, memoria incluida.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { JUGADOR, MULTITUD, SISTEMA_POR_DEFECTO, type DecisionDirector } from '@umbral/shared';
import { tmpdir } from 'node:os';
import type { Db } from '../src/db/client.js';
import { HISTORIA_ID, fijosDePrueba, mundoDePrueba, personajeDePrueba, sembrar } from './ayuda.js';
import { ProveedorSimulado } from '../src/llm/simulado.js';
import { abrirHistoria, jugarTurno, jugarTurnoCompleto } from '../src/engine/turno.js';
import { activarTurno, rebobinar, variantesDe } from '../src/engine/rebobinado.js';
import { guardarHecho, listarHechos } from '../src/db/repos/memoria.js';
import { guardarEco } from '../src/db/repos/eco.js';
import {
  crearPersonajeDePartida,
  guardarPersonaje,
  listarEstados,
  listarPersonajes,
  rasgosEnPartida,
} from '../src/db/repos/personaje.js';
import { listarHilos, arcoDe, guardarHilo, guardarRelacion, obtenerRelacion } from '../src/db/repos/hilo.js';
import { montarFichaPersonaje } from '../src/servicios/historia.js';
import { fijarReloj, obtenerHistoria } from '../src/db/repos/historia.js';
import { escenasDe } from '../src/db/repos/escena.js';
import { registrarCambio, sellarEfectos } from '../src/db/repos/efecto.js';
import { hermanos, obtenerTurno, ramaHasta } from '../src/db/repos/turno.js';
import type { EntradaExtraccion as Extraccion } from '../src/engine/postproceso.js';
import { presentadosDe } from '../src/db/repos/conocidos.js';
import { guardarMundo } from '../src/db/repos/mundo.js';
import { abrirCondicion } from '../src/db/repos/condicion.js';
import {
  crearCabeceraSiFalta,
  guardarAtributo,
  guardarObjeto,
  listarAtributos,
  listarObjetos,
} from '../src/db/repos/registro.js';
import { mulberry32, semillaDe } from '../src/engine/tirada.js';
import { aliadosEntre, valorCentralDeLetra } from '../src/engine/intento.js';
import { bandaIndice, indiceDeLetra } from '../src/engine/economia.js';

// aliadosEntre pasa por la original; una prueba la hace fallar una vez.
// crearPersonajeDePartida pasa por la original; una prueba la hace fallar una vez (F8b).
vi.mock('../src/db/repos/personaje.js', async (original) => {
  const m = await original<typeof import('../src/db/repos/personaje.js')>();
  return { ...m, crearPersonajeDePartida: vi.fn(m.crearPersonajeDePartida) };
});

vi.mock('../src/engine/intento.js', async (original) => {
  const m = await original<typeof import('../src/engine/intento.js')>();
  return { ...m, aliadosEntre: vi.fn(m.aliadosEntre) };
});

let db: Db;
let proveedor: ProveedorSimulado;

beforeEach(async () => {
  ({ db } = await sembrar());
  proveedor = new ProveedorSimulado();
  // La historia sembrada ya trae un turno raíz; lo rehacemos con el motor para
  // que el estado quede montado igual que en la aplicación real.
  await abrirHistoria(db, HISTORIA_ID, 'Despiertas con el traqueteo bajo la nuca.');
});

afterEach(async () => {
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
    pidePersonaje: null, rupturaDeBucle: 'ninguna',
    presenta: [],
    ...parcial,
  };
}

/** Una decisión que corta la escena y abre otra el mismo día. */
function decisionQueCorta(): DecisionDirector {
  return decision({
    escena: {
      accion: 'corta',
      salto: { hasta: 'esa_tarde', etiqueta: 'esa tarde' },
      nueva: {
        titulo: 'El vagón restaurante',
        lugar: 'vagón 4',
        proposito: 'Que veas quién come solo',
        condicionSalida: 'Cuando retiren los platos',
      },
    },
  });
}

function extraccion(parcial: Partial<Extraccion> = {}): Extraccion {
  return {
    hechos: [],
    estados: [],
    siguientePasoDelHilo: null,
    esfuerzos: [],
    relaciones: [],
    objetos: [],
    dinero: [],
    conocido: [],
    ...parcial,
  };
}

/** Encola lo que hace falta para un turno: Director, prosa y extracción. */
function guionar(d: DecisionDirector, prosa: string, e: Extraccion) {
  proveedor.encolarJson(d);
  proveedor.encolarTexto(prosa);
  proveedor.encolarJson(e);
}

async function turno(entradaJugador: string) {
  return jugarTurnoCompleto({ db, proveedor, historiaId: HISTORIA_ID, entradaJugador });
}

// ---------------------------------------------------------------------------

describe('un turno completo', () => {
  it('guarda la prosa, la decisión y el coste', async () => {
    guionar(decision(), 'La puerta cede con un chirrido.', extraccion());
    const t = await turno('Abres la puerta.');

    expect(t.prosa).toBe('La puerta cede con un chirrido.');
    expect(t.decisionDirector?.compas).toBe('tension');
    expect(t.entradaJugador).toBe('Abres la puerta.');
    expect(t.coste).not.toBeNull();
  });

  it('encadena los turnos como una rama', async () => {
    guionar(decision(), 'Uno.', extraccion());
    const t1 = await turno('a');
    guionar(decision(), 'Dos.', extraccion());
    const t2 = await turno('b');
    guionar(decision(), 'Tres.', extraccion());
    const t3 = await turno('c');

    expect(t2.padreId).toBe(t1.id);
    expect(t3.padreId).toBe(t2.id);
    expect([t1.indice, t2.indice, t3.indice]).toEqual([1, 2, 3]);

    const rama = await ramaHasta(db, t3.id);
    expect(rama.map((t) => t.prosa)).toEqual([
      'Despiertas con el traqueteo bajo la nuca.',
      'Uno.',
      'Dos.',
      'Tres.',
    ]);
  });

  it('extrae memoria con los testigos correctos', async () => {
    guionar(
      decision({ enEscena: [{ personajeId: 'kaede', motivo: 'está' }] }),
      'Kaede admite que el billete es falso.',
      extraccion({
        hechos: [
          {
            texto: 'El billete de Kaede es falso',
            cita: 'Kaede admite que el billete es falso',
            importancia: 4,
            anclado: true,
            entidades: ['kaede'],
            alcance: 'ninguno',
          },
        ],
      }),
    );
    await turno('La miras a los ojos.');

    const hechos = await listarHechos(db, HISTORIA_ID);
    expect(hechos).toHaveLength(1);
    expect(hechos[0]?.texto).toBe('El billete de Kaede es falso');
    expect(hechos[0]?.anclado).toBe(true);
    // Los testigos los pone el código: quien estaba en escena, más el jugador.
    expect(hechos[0]?.testigos.sort()).toEqual(['__jugador__', 'kaede']);
  });

  it('un hecho público del jugador guarda su alcance y a la multitud como testigo', async () => {
    guionar(
      decision(),
      'Acusas al revisor delante de todo el vagón. Kaede bosteza sin disimulo.',
      extraccion({
        hechos: [
          {
            texto: 'Acusaste al revisor delante del vagón',
            cita: 'Acusas al revisor delante de todo el vagón',
            importancia: 4,
            anclado: false,
            entidades: ['__jugador__', 'orso'],
            alcance: 'publico',
          },
          {
            texto: 'Kaede bostezó',
            cita: 'Kaede bosteza sin disimulo',
            importancia: 1,
            anclado: false,
            entidades: ['kaede'],
            alcance: 'ninguno',
          },
        ],
      }),
    );
    await turno('Acuso al revisor.');

    const hechos = await listarHechos(db, HISTORIA_ID);
    const publico = hechos.find((h) => h.texto.startsWith('Acusaste'))!;
    expect(publico.alcance).toBe('publico');
    expect(publico.testigos).toContain(MULTITUD);
    expect(publico.ecosRevisado).toBe(false);
    const otro = hechos.find((h) => h.texto === 'Kaede bostezó')!;
    expect(otro.alcance).toBeNull();
    expect(otro.testigos).not.toContain(MULTITUD);
  });

  it('actualiza el estado de quien estuvo en escena', async () => {
    guionar(
      decision(),
      'prosa',
      extraccion({
        estados: [
          { personajeId: 'kaede', ubicacion: 'furgón de cola', situacionActual: 'Furiosa.' },
        ],
      }),
    );
    const t = await turno('x');

    const estados = await listarEstados(db, HISTORIA_ID);
    const kaede = estados.find((e) => e.personajeId === 'kaede');
    expect(kaede?.ubicacion).toBe('furgón de cola');
    expect(kaede?.situacionActual).toBe('Furiosa.');
    expect(kaede?.ultimaAparicion).toBe(t.indice);
  });

  // Perder un turno de memoria es malo; perder el turno entero es mucho peor.
  it('si la extracción falla, el turno sigue siendo válido', async () => {
    proveedor.encolarJson(decision());
    proveedor.encolarTexto('La escena ocurre igual.');
    // No encolamos extracción: el proveedor se queda sin guion y falla.

    const t = await turno('x');
    expect(t.prosa).toBe('La escena ocurre igual.');
    expect(await listarHechos(db, HISTORIA_ID)).toHaveLength(0);
  });

  it('avanza el hilo indicado y le baja la urgencia', async () => {
    await guardarHilo(db, {
      id: 'conspiracion',
      historiaId: HISTORIA_ID,
      titulo: 'Conspiración',
      descripcion: 'Alguien reparte llaves',
      participantes: ['orso'],
      estado: 'abierto',
      siguientePaso: 'Orso esconde la llave',
      urgencia: 7,
      ultimoAvance: 0,
      cerradoPor: null,
    });

    guionar(
      decision({ hiloQueAvanza: { hiloId: 'conspiracion', paso: 'Alguien vio la llave' } }),
      'prosa',
      extraccion({ siguientePasoDelHilo: 'Kaede empieza a sospechar de Orso' }),
    );
    const t = await turno('x');

    const [hilo] = await listarHilos(db, HISTORIA_ID);
    expect(hilo?.siguientePaso).toBe('Kaede empieza a sospechar de Orso');
    expect(hilo?.urgencia).toBe(5);
    expect(hilo?.ultimoAvance).toBe(t.indice);
  });

  it('fuera de cámara, el hilo que avanza mueve el vínculo entre sus participantes', async () => {
    await guardarHilo(db, {
      id: 'consejo',
      historiaId: HISTORIA_ID,
      titulo: 'El consejo',
      descripcion: 'Discuten',
      participantes: ['kaede', 'orso'],
      estado: 'abierto',
      siguientePaso: 'Votan',
      urgencia: 7,
      ultimoAvance: 0,
      cerradoPor: null,
    });
    guionar(
      decision({
        // Orso sale de escena; Kaede no está implicada en la escena de este turno.
        enEscena: [{ personajeId: 'mira', motivo: 'sigue' }],
        hiloQueAvanza: { hiloId: 'consejo', paso: 'el consejo discute' },
        relacionesDelHilo: [
          {
            deId: 'kaede',
            aId: 'orso',
            direccion: 'baja',
            tipo: 'otro',
            naturaleza: 'recelo',
            motivo: 'votó en su contra',
          },
        ],
      }),
      'prosa',
      extraccion(),
    );
    await turno('x');

    const rel = await obtenerRelacion(db, HISTORIA_ID, 'kaede', 'orso');
    expect(rel?.intensidad).toBe(46);
    expect(rel?.observada).toBe(false);
    expect(rel?.naturaleza).toBe('recelo');
  });

  it('un vínculo ya observado que se mueve fuera de cámara no enseña naturaleza ni triángulo nuevos', async () => {
    await guardarHilo(db, {
      id: 'consejo',
      historiaId: HISTORIA_ID,
      titulo: 'El consejo',
      descripcion: 'Discuten',
      participantes: ['kaede', 'orso'],
      estado: 'abierto',
      siguientePaso: 'Votan',
      urgencia: 7,
      ultimoAvance: 0,
      cerradoPor: null,
    });
    await guardarRelacion(db, {
      id: 'rel-kaede-orso',
      historiaId: HISTORIA_ID,
      deId: 'kaede',
      aId: 'orso',
      tipo: 'otro',
      naturaleza: 'aliados',
      intensidad: 50,
      notaReciente: 'vieja',
      ultimoCambio: null,
      ultimaDireccion: null,
      observada: true, porRumor: false,
    });
    guionar(
      decision({
        enEscena: [{ personajeId: 'mira', motivo: 'sigue' }],
        hiloQueAvanza: { hiloId: 'consejo', paso: 'el consejo discute' },
        relacionesDelHilo: [
          {
            deId: 'kaede',
            aId: 'orso',
            direccion: 'baja',
            tipo: 'otro',
            naturaleza: 'traidores',
            motivo: 'votó en su contra',
          },
        ],
      }),
      'prosa',
      extraccion(),
    );
    await turno('x');

    const rel = await obtenerRelacion(db, HISTORIA_ID, 'kaede', 'orso');
    expect(rel?.intensidad).toBe(46);
    expect(rel?.naturaleza).toBe('aliados');
    expect(rel?.ultimoCambio).toBeNull();
    expect(rel?.ultimaDireccion).toBeNull();
    expect(rel?.observada).toBe(true);
    const ficha = await montarFichaPersonaje(db, { raiz: tmpdir(), partidas: tmpdir() }, HISTORIA_ID, 'kaede');
    expect(ficha!.vinculos.find((v) => v.nombre === 'Orso')?.cambio).toBeNull();
    expect(JSON.stringify(ficha)).not.toContain('traidores');
  });
});

// ---------------------------------------------------------------------------

describe('evolución de personaje', () => {
  const golpe = (rasgo = 'arrogancia') =>
    decision({
      formativo: [
        {
          personajeId: 'kaede',
          suceso: 'La desarmaron delante de todo el vagón',
          rasgo,
          direccion: 'baja',
        },
      ],
    });

  // Un personaje que cambia de personalidad cada escena no evoluciona: es una
  // veleta. El primer golpe solo abre una grieta.
  it('el primer suceso abre una grieta, no consolida', async () => {
    guionar(golpe(), 'prosa', extraccion());
    await turno('x');

    const rasgos = await rasgosEnPartida(db, HISTORIA_ID, 'kaede');
    const rasgo = rasgos.find((r) => r.nombre === 'arrogancia');
    expect(rasgo?.estado).toBe('grieta');
    expect(rasgo?.actual).toBe(6); // base 7, un paso
    expect(rasgo?.base).toBe(7); // quién era no se toca nunca

    const arco = await arcoDe(db, HISTORIA_ID, 'kaede');
    expect(arco[0]?.consolidado).toBe(false);
  });

  it('un segundo suceso sobre el mismo rasgo lo consolida', async () => {
    guionar(golpe(), 'prosa uno', extraccion());
    await turno('x');
    guionar(golpe(), 'prosa dos', extraccion());
    await turno('y');

    const rasgos = await rasgosEnPartida(db, HISTORIA_ID, 'kaede');
    const rasgo = rasgos.find((r) => r.nombre === 'arrogancia');
    expect(rasgo?.estado).toBe('estable');
    expect(rasgo?.actual).toBe(4); // 7 → 6 (grieta) → 4 (consolida, dos pasos)

    const arco = await arcoDe(db, HISTORIA_ID, 'kaede');
    expect(arco.map((s) => s.consolidado)).toEqual([false, true]);
  });

  it('un rasgo que nadie había nombrado nace movido desde el centro', async () => {
    guionar(golpe('compasión'), 'prosa', extraccion());
    await turno('x');

    const rasgos = await rasgosEnPartida(db, HISTORIA_ID, 'kaede');
    const rasgo = rasgos.find((r) => r.nombre === 'compasión');
    expect(rasgo?.base).toBe(5);
    expect(rasgo?.actual).toBe(4);
    expect(rasgo?.estado).toBe('grieta');
  });

  it('el arco del personaje queda registrado para poder mostrarlo', async () => {
    guionar(golpe(), 'prosa', extraccion());
    await turno('x');

    const arco = await arcoDe(db, HISTORIA_ID, 'kaede');
    expect(arco[0]?.suceso).toBe('La desarmaron delante de todo el vagón');
    expect(arco[0]?.rasgo).toBe('arrogancia');
    expect(arco[0]?.direccion).toBe('baja');
  });
});

// ---------------------------------------------------------------------------

describe('rebobinado', () => {
  /** Fotografía de todo lo que un rebobinado debe dejar como estaba. */
  async function fotografia() {
    const hechos = await listarHechos(db, HISTORIA_ID);
    const estados = await listarEstados(db, HISTORIA_ID);
    const hilos = await listarHilos(db, HISTORIA_ID);
    const personajes = await listarPersonajes(db, 'mundo-prueba', null);
    return {
      hechos: hechos.map((h) => `${h.texto}|${h.anclado}`).sort(),
      estados: estados.map((e) => `${e.personajeId}|${e.ubicacion}|${e.ultimaAparicion}`).sort(),
      hilos: hilos.map((h) => `${h.id}|${h.urgencia}|${h.siguientePaso}`).sort(),
      rasgos: personajes.map((p) => `${p.id}|${JSON.stringify(p.rasgos)}`).sort(),
      // Los de la partida, que son los que mueve la historia.
      rasgosDePartida: estados.map((e) => `${e.personajeId}|${JSON.stringify(e.rasgos)}`).sort(),
    };
  }

  // EL invariante. Si esto falla, una partida rebobinada arrastra consecuencias
  // de escenas que el jugador descartó, y la historia se pudre en silencio.
  it('rebobinar deja la partida exactamente como estaba', async () => {
    guionar(
      decision(),
      'Primer turno.',
      extraccion({
        hechos: [
          { texto: 'Hecho del primer turno', cita: 'Primer turno', importancia: 3, anclado: false, entidades: [], alcance: 'ninguno' },
        ],
        estados: [{ personajeId: 'kaede', ubicacion: 'vagón 3', situacionActual: 'Serena.' }],
      }),
    );
    const t1 = await turno('primera acción');
    const antes = await fotografia();

    guionar(
      decision({
        formativo: [
          { personajeId: 'kaede', suceso: 'algo duro', rasgo: 'arrogancia', direccion: 'baja' },
        ],
      }),
      'Segundo turno.',
      extraccion({
        hechos: [
          { texto: 'Hecho del segundo turno', cita: 'Segundo turno', importancia: 5, anclado: true, entidades: ['kaede'], alcance: 'ninguno' },
        ],
        estados: [
          { personajeId: 'kaede', ubicacion: 'locomotora', situacionActual: 'Descompuesta.' },
        ],
      }),
    );
    const t2 = await turno('segunda acción');

    // El segundo turno cambió cosas de verdad.
    expect(await fotografia()).not.toEqual(antes);

    await rebobinar(db, HISTORIA_ID, t2.id);

    expect(await fotografia()).toEqual(antes);
    const historia = await obtenerHistoria(db, HISTORIA_ID);
    expect(historia?.turnoActualId).toBe(t1.id);
  });

  it('el turno descartado sigue existiendo: rebobinar no borra', async () => {
    guionar(decision(), 'Uno.', extraccion());
    await turno('a');
    guionar(decision(), 'Dos.', extraccion());
    const t2 = await turno('b');

    await rebobinar(db, HISTORIA_ID, t2.id);

    const { rows } = await db.query<{ id: string }>(`SELECT id FROM turno WHERE id = $1`, [t2.id]);
    expect(rows).toHaveLength(1);
  });

  it('regenerar crea una rama hermana, no reemplaza', async () => {
    guionar(decision(), 'Uno.', extraccion());
    const t1 = await turno('a');
    guionar(decision(), 'Variante A.', extraccion());
    const variantA = await turno('b');

    await rebobinar(db, HISTORIA_ID, variantA.id);
    guionar(decision(), 'Variante B.', extraccion());
    const variantB = await turno('b');

    expect(variantB.padreId).toBe(t1.id);
    expect(variantB.id).not.toBe(variantA.id);

    const vars = await hermanos(db, variantA.id);
    expect(vars.map((t) => t.prosa).sort()).toEqual(['Variante A.', 'Variante B.']);
  });

  it('se puede hojear entre variantes y el estado las acompaña', async () => {
    guionar(decision(), 'Uno.', extraccion());
    await turno('a');

    guionar(
      decision(),
      'Variante A.',
      extraccion({
        hechos: [{ texto: 'En A, pasó esto', cita: 'Variante A', importancia: 3, anclado: false, entidades: [], alcance: 'ninguno' }],
      }),
    );
    const variantA = await turno('b');

    await rebobinar(db, HISTORIA_ID, variantA.id);
    guionar(
      decision(),
      'Variante B.',
      extraccion({
        hechos: [{ texto: 'En B, pasó lo otro', cita: 'Variante B', importancia: 3, anclado: false, entidades: [], alcance: 'ninguno' }],
      }),
    );
    const variantB = await turno('b');

    // Estamos en B: solo debe constar lo de B.
    let textos = (await listarHechos(db, HISTORIA_ID)).map((h) => h.texto);
    expect(textos).toContain('En B, pasó lo otro');
    expect(textos).not.toContain('En A, pasó esto');

    // Hojeamos a la variante A: el estado tiene que venirse con nosotros.
    await activarTurno(db, HISTORIA_ID, variantA.id);
    textos = (await listarHechos(db, HISTORIA_ID)).map((h) => h.texto);
    expect(textos).toContain('En A, pasó esto');
    expect(textos).not.toContain('En B, pasó lo otro');

    // Y de vuelta a B.
    await activarTurno(db, HISTORIA_ID, variantB.id);
    textos = (await listarHechos(db, HISTORIA_ID)).map((h) => h.texto);
    expect(textos).toContain('En B, pasó lo otro');
    expect(textos).not.toContain('En A, pasó esto');
  });

  it('variantesDe indica cuántas hay y en cuál estás', async () => {
    guionar(decision(), 'Uno.', extraccion());
    await turno('a');
    guionar(decision(), 'Variante A.', extraccion());
    const variantA = await turno('b');
    await rebobinar(db, HISTORIA_ID, variantA.id);
    guionar(decision(), 'Variante B.', extraccion());
    const variantB = await turno('b');

    const { turnos, posicion } = await variantesDe(db, variantB.id);
    expect(turnos).toHaveLength(2);
    expect(posicion).toBeGreaterThanOrEqual(0);
  });

  it('no se puede rebobinar la escena de apertura', async () => {
    const historia = await obtenerHistoria(db, HISTORIA_ID);
    await expect(rebobinar(db, HISTORIA_ID, historia!.turnoActualId!)).rejects.toThrow(
      /apertura/,
    );
  });

  it('retroceder varios turnos de golpe deshace todos sus efectos', async () => {
    const antes = await fotografia();

    const raiz = (await obtenerHistoria(db, HISTORIA_ID))!.turnoActualId!;
    for (const n of ['uno', 'dos', 'tres']) {
      guionar(
        decision(),
        `Turno ${n}.`,
        extraccion({
          hechos: [{ texto: `hecho ${n}`, cita: `Turno ${n}`, importancia: 3, anclado: false, entidades: [], alcance: 'ninguno' }],
        }),
      );
      await turno(n);
    }
    expect(await listarHechos(db, HISTORIA_ID)).toHaveLength(3);

    await activarTurno(db, HISTORIA_ID, raiz);
    expect(await fotografia()).toEqual(antes);
  });
});

// ---------------------------------------------------------------------------

describe('la nota del jugador — "así no"', () => {
  it('llega al Director', async () => {
    guionar(decision(), 'Uno.', extraccion());
    const t1 = await turno('a');
    guionar(decision(), 'Así no.', extraccion());
    await turno('b');

    // Rebobinamos y regeneramos dando una indicación.
    await activarTurno(db, HISTORIA_ID, t1.id);

    // El gancho lo usan el Director y el extractor: hay que quedarse con todos
    // los mensajes, no solo con el último.
    const mensajes: string[] = [];
    const espia = new ProveedorSimulado({
      alGenerarJson: (op) => {
        mensajes.push(op.usuario);
        return op.usuario.includes('Extrae la memoria')
          ? { hechos: [], estados: [], relojNarrativo: 'Primera noche', siguientePasoDelHilo: null }
          : decision();
      },
      alGenerarTexto: () => 'Versión corregida.',
    });

    const t = await jugarTurnoCompleto({
      db,
      proveedor: espia,
      historiaId: HISTORIA_ID,
      entradaJugador: 'b',
      notaDelJugador: 'Kaede no haría eso: es demasiado orgullosa.',
    });

    const mensajeDelDirector = mensajes[0] ?? '';
    expect(mensajeDelDirector).toContain('Kaede no haría eso');
    expect(mensajeDelDirector).toContain('Corrección del jugador');
    expect(t.notaDelJugador).toBe('Kaede no haría eso: es demasiado orgullosa.');
  });
});

describe('regresión: el rebobinado no puede arrasar la partida', () => {
  // Restaurar una fila de `historia` con DELETE + INSERT borraba en cascada
  // todos los turnos y todos los hechos. Un rebobinado dejaba la partida
  // vacía. Esta prueba existe para que no vuelva a pasar.
  it('deshacer un cambio en la fila `historia` no arrasa la partida', async () => {
    guionar(decision(), 'Uno.', extraccion({}));
    const t1 = await turno('a');
    // El reloj ya se ha movido: es el motor quien lo mueve ahora, no el
    // extractor, así que el punto al que hay que volver no es cero.
    const relojTrasElPrimero = (await obtenerHistoria(db, HISTORIA_ID))!.relojMinuto;

    guionar(decision(), 'Dos.', extraccion({}));
    const t2 = await turno('b');

    // El reloj vive en la fila `historia`, y esa fila es la peligrosa: tiene
    // turnos, hechos y personajes colgando por cascada. Se toca a mano para
    // que la prueba ataque exactamente eso y no dependa de qué campo mueva el
    // motor en cada momento.
    await registrarCambio(db, t2.id, 'historia', [HISTORIA_ID]);
    await fijarReloj(db, HISTORIA_ID, 999, 'niebla');
    await sellarEfectos(db, t2.id);

    expect((await obtenerHistoria(db, HISTORIA_ID))?.relojMinuto).toBe(999);

    await rebobinar(db, HISTORIA_ID, t2.id);

    const historia = await obtenerHistoria(db, HISTORIA_ID);
    expect(historia).not.toBeNull();
    expect(historia?.relojMinuto).toBe(relojTrasElPrimero);
    expect(historia?.clima).toBe('');
    expect(historia?.turnoActualId).toBe(t1.id);

    // Y, sobre todo: los turnos anteriores siguen existiendo.
    const rama = await ramaHasta(db, t1.id);
    expect(rama).toHaveLength(2);
  });
});

describe('el reloj y las escenas durante una partida', () => {
  it('el reloj avanza con cada turno y nunca retrocede', async () => {
    const relojes: number[] = [];
    for (let i = 0; i < 4; i++) {
      guionar(decision(), `Pasaje ${i}.`, extraccion({}));
      await turno(`accion ${i}`);
      relojes.push((await obtenerHistoria(db, HISTORIA_ID))!.relojMinuto);
    }

    expect(relojes[0]).toBeGreaterThan(0);
    for (let i = 1; i < relojes.length; i++) {
      expect(relojes[i]).toBeGreaterThan(relojes[i - 1]!);
    }
  });

  it('cada turno guarda el minuto en que cerró', async () => {
    guionar(decision(), 'Uno.', extraccion({}));
    const t1 = await turno('a');
    const reloj = (await obtenerHistoria(db, HISTORIA_ID))!.relojMinuto;
    expect(t1.minuto).toBe(reloj);
    expect((await obtenerTurno(db, t1.id))!.minuto).toBe(reloj);
  });

  it('rebobinar devuelve el reloj al minuto exacto', async () => {
    guionar(decision(), 'Uno.', extraccion({}));
    await turno('a');
    const antes = (await obtenerHistoria(db, HISTORIA_ID))!.relojMinuto;

    guionar(decision(), 'Dos.', extraccion({}));
    const t2 = await turno('b');
    expect((await obtenerHistoria(db, HISTORIA_ID))!.relojMinuto).toBeGreaterThan(antes);

    await rebobinar(db, HISTORIA_ID, t2.id);
    expect((await obtenerHistoria(db, HISTORIA_ID))!.relojMinuto).toBe(antes);
  });

  it('el turno raíz cuelga de la escena de apertura', async () => {
    const escenas = await escenasDe(db, HISTORIA_ID);
    expect(escenas).toHaveLength(1);
    expect(escenas[0]!.estado).toBe('abierta');
    expect(escenas[0]!.minutoInicio).toBe(0);
  });

  it('un corte cierra la escena anterior y abre la nueva', async () => {
    // Dos turnos antes del corte: el suelo de escena impide cortar una que
    // acaba de empezar, y la apertura ya cuenta como uno.
    guionar(decision(), 'Uno.', extraccion({}));
    await turno('a');
    guionar(decision(), 'Dos.', extraccion({}));
    await turno('b');
    guionar(decisionQueCorta(), 'Tres.', extraccion({}));
    await turno('c');

    const escenas = await escenasDe(db, HISTORIA_ID);
    expect(escenas.length).toBeGreaterThan(1);
    // Solo una abierta, siempre.
    expect(escenas.filter((e) => e.estado === 'abierta')).toHaveLength(1);
    // Y la cerrada tiene fin.
    expect(escenas.find((e) => e.estado === 'cerrada')?.minutoFin).not.toBeNull();
  });

  it('rebobinar por encima de un borde de escena borra la escena nueva', async () => {
    guionar(decision(), 'Uno.', extraccion({}));
    await turno('a');
    guionar(decision(), 'Dos.', extraccion({}));
    const t2 = await turno('b');
    guionar(decisionQueCorta(), 'Tres.', extraccion({}));
    const t3 = await turno('c');

    const antes = await escenasDe(db, HISTORIA_ID);
    expect(antes).toHaveLength(2);

    await rebobinar(db, HISTORIA_ID, t3.id);

    // La escena que abrió el turno deshecho desaparece, y la anterior vuelve
    // a estar abierta: rebobinar no deja bordes a medio cerrar.
    const despues = await escenasDe(db, HISTORIA_ID);
    expect(despues).toHaveLength(1);
    expect(despues[0]!.estado).toBe('abierta');
    expect(despues[0]!.minutoFin).toBeNull();
    expect((await obtenerHistoria(db, HISTORIA_ID))?.turnoActualId).toBe(t2.id);
  });
});

describe('regresión: las sugerencias no pueden robarle el turno al Director', () => {
  /*
   * Las sugerencias corren en paralelo con el extractor y las dos piden JSON.
   * Si el carril rápido comiera de la misma cola que el Director, se llevaría
   * por delante la decisión del turno siguiente — y el fallo aparecería tres
   * turnos después, en otro sitio y sin relación aparente.
   */
  it('dos turnos encolados de golpe se juegan con su propia decisión', async () => {
    proveedor.encolarJson(decision({ compas: 'respiro' }), extraccion({}));
    proveedor.encolarJson(decision({ compas: 'accion' }), extraccion({}));
    proveedor.encolarTexto('Primero.', 'Segundo.');

    const t1 = await jugarTurnoCompleto({
      db,
      proveedor,
      historiaId: HISTORIA_ID,
      entradaJugador: 'uno',
    });
    const t2 = await jugarTurnoCompleto({
      db,
      proveedor,
      historiaId: HISTORIA_ID,
      entradaJugador: 'dos',
    });

    expect(t1.decisionDirector?.compas).toBe('respiro');
    expect(t2.decisionDirector?.compas).toBe('accion');
    expect(t1.prosa).toBe('Primero.');
    expect(t2.prosa).toBe('Segundo.');
  });

  it('el turno acaba guardando sus sugerencias', async () => {
    guionar(decision(), 'Uno.', extraccion({}));
    const t = await turno('a');

    const guardado = await obtenerTurno(db, t.id);
    expect(guardado?.sugerencias).toHaveLength(3);
  });
});

describe('regresión: el lector tiene que enterarse del post-proceso', () => {
  /*
   * El lector se pinta con el evento 'fin', que llega ANTES de que el
   * post-proceso escriba sugerencias, estados y memoria. Sin un aviso
   * posterior, nada de eso se veía hasta que el jugador recargaba la página
   * —y las sugerencias, que es justo lo que el post-proceso produce para él,
   * no aparecían nunca—.
   */
  it('emite listo después de fin, cuando el post-proceso ya escribió', async () => {
    guionar(decision(), 'Uno.', extraccion({}));

    const tipos: string[] = [];
    let turnoId = '';
    for await (const evento of jugarTurno({
      db,
      proveedor,
      historiaId: HISTORIA_ID,
      entradaJugador: 'algo',
    })) {
      tipos.push(evento.tipo);
      if (evento.tipo === 'fin') {
        turnoId = evento.turno.id;
        // En este instante el turno ya se lee, pero todavía no tiene
        // sugerencias: por eso hace falta el aviso de después.
        expect((await obtenerTurno(db, turnoId))?.sugerencias).toEqual([]);
      }
      if (evento.tipo === 'listo') {
        expect((await obtenerTurno(db, turnoId))?.sugerencias).toHaveLength(3);
      }
    }

    expect(tipos.at(-1)).toBe('listo');
    expect(tipos.indexOf('fin')).toBeLessThan(tipos.indexOf('listo'));
  });
});

describe('regresión: continuar una partida anterior a las escenas', () => {
  /*
   * La partida real del jugador tiene 42 pasajes y es de antes de que
   * existieran las escenas: sus turnos llevan `escena_id` a null y no hay
   * ninguna fila en `escena`. Es el caso que más probabilidades tiene de
   * romperse al abrir la aplicación, y es justo el que no se puede probar
   * creando una partida nueva.
   */
  async function partidaVieja() {
    // Deshacer lo que abrirHistoria dejó montado: turno sin escena y sin
    // ninguna fila en `escena`, exactamente como una partida de antes.
    await db.query(`UPDATE turno SET escena_id = NULL WHERE historia_id = $1`, [HISTORIA_ID]);
    await db.query(`DELETE FROM escena WHERE historia_id = $1`, [HISTORIA_ID]);
  }

  it('juega un turno sin reventar y le abre una escena', async () => {
    await partidaVieja();
    expect(await escenasDe(db, HISTORIA_ID)).toHaveLength(0);

    guionar(decision(), 'Sigue la historia.', extraccion({}));
    const t = await turno('continúo donde lo dejé');

    expect(t.prosa).toBe('Sigue la historia.');
    const escenas = await escenasDe(db, HISTORIA_ID);
    expect(escenas).toHaveLength(1);
    expect(escenas[0]!.estado).toBe('abierta');
    expect(t.escenaId).toBe(escenas[0]!.id);
  });

  it('el reloj arranca desde cero, no desde un NaN', async () => {
    await partidaVieja();
    guionar(decision(), 'Sigue.', extraccion({}));
    await turno('sigo');

    const historia = await obtenerHistoria(db, HISTORIA_ID);
    expect(Number.isFinite(historia!.relojMinuto)).toBe(true);
    expect(historia!.relojMinuto).toBeGreaterThan(0);
  });

  it('los pasajes viejos siguen ahí y sin cabecera', async () => {
    await partidaVieja();
    guionar(decision(), 'Sigue.', extraccion({}));
    await turno('sigo');

    const rama = await ramaHasta(db, (await obtenerHistoria(db, HISTORIA_ID))!.turnoActualId!);
    // El de apertura sigue existiendo y sin escena: se pinta sin cabecera.
    expect(rama).toHaveLength(2);
    expect(rama[0]!.escenaId).toBeNull();
  });

  it('el Director puede bautizar la escena de relleno', async () => {
    await partidaVieja();
    guionar(decision(), 'Uno.', extraccion({}));
    await turno('sigo');

    // La escena de relleno nace sin propósito; el Director le pone nombre.
    guionar(
      decision({
        escena: {
          accion: 'continua',
          salto: null,
          nueva: {
            titulo: 'El vagón a oscuras',
            lugar: 'vagón 3',
            proposito: 'Que retomes el hilo donde lo dejaste',
            condicionSalida: 'Cuando alguien te hable',
          },
        },
      }),
      'Dos.',
      extraccion({}),
    );
    await turno('sigo otra vez');

    const escenas = await escenasDe(db, HISTORIA_ID);
    expect(escenas).toHaveLength(1);
    expect(escenas[0]!.titulo).toBe('El vagón a oscuras');
    expect(escenas[0]!.proposito).toBe('Que retomes el hilo donde lo dejaste');
  });
});

describe('las presentaciones se confirman con la prosa guardada (F7)', () => {
  const conOrso = () =>
    decision({
      enEscena: [{ personajeId: 'kaede', motivo: 'sigue en el vagón' }],
      entran: [{ personajeId: 'orso', motivoDiegetico: 'pasa revisando billetes' }],
      presenta: ['orso'],
    });

  it('si el nombre se dice dentro de una réplica, queda presentado', async () => {
    guionar(conOrso(), '—Soy Orso, el revisor —dice, y te tiende la mano.', extraccion());
    await turno('Le pregunto quién es.');
    expect((await presentadosDe(db, HISTORIA_ID)).has('orso')).toBe(true);
  });

  it('si solo lo dice la narración, no queda presentado', async () => {
    guionar(conOrso(), 'Orso te tiende la mano sin decir nada.', extraccion());
    await turno('Le pregunto quién es.');
    expect((await presentadosDe(db, HISTORIA_ID)).has('orso')).toBe(false);
  });
});

describe('la tirada en el turno (F8)', () => {
  const ENTRADA = 'Fuerzo la puerta con la ganzúa.';
  const INTENTO = { clave: 'cuerpo', oposicion: 'kaede', acto: 'Fuerzo la puerta con la ganzúa', factores: [] };

  /** Kaede con SS en cuerpo: contra el protagonista a 50, -14, fallo sin tirar dados. */
  async function kaedeImbatible(clavesSociales: string[] = []) {
    await guardarPersonaje(db, { ...personajeDePrueba('kaede', 'Kaede'), fijos: { ...fijosDePrueba(), bandas: { cuerpo: 'SS' } } });
    const mundo = mundoDePrueba();
    await guardarMundo(db, { ...mundo, sistema: { ...mundo.sistema, tirada: { ...mundo.sistema.tirada, clavesSociales } } });
  }

  function conArbitro(intento: unknown) {
    proveedor = new ProveedorSimulado({ alArbitrar: () => ({ intento }) });
  }

  const condiciones = async () =>
    (await db.query<{ id: string; tipo: string; turno_id: string }>(`SELECT id, tipo, turno_id FROM condicion`)).rows;

  it('un intento válido guarda la tirada en la decisión y abre la condición del fallo', async () => {
    await kaedeImbatible();
    conArbitro(INTENTO);
    guionar(decision(), 'La puerta no cede.', extraccion());

    let enDecision: unknown = undefined;
    let t: import('@umbral/shared').Turno | null = null;
    for await (const e of jugarTurno({ db, proveedor, historiaId: HISTORIA_ID, entradaJugador: ENTRADA })) {
      if (e.tipo === 'decision') enDecision = e.decision.tirada;
      if (e.tipo === 'fin') t = e.turno;
    }

    expect(t!.decisionDirector?.tirada).toMatchObject({
      clave: 'cuerpo', oposicion: 'kaede', resultado: 'fallo', dados: null, modificador: -14,
    });
    expect(enDecision).toEqual(t!.decisionDirector?.tirada);
    const guardado = await obtenerTurno(db, t!.id);
    expect(guardado!.decisionDirector?.tirada?.resultado).toBe('fallo');
    const cs = await condiciones();
    expect(cs).toHaveLength(1);
    expect(cs[0]).toMatchObject({ tipo: 'herido', turno_id: t!.id });
  });

  it('el Narrador recibe el resultado y las condiciones de ANTES del coste, en palabras', async () => {
    await kaedeImbatible();
    // Turno 1 sin tirada, y una condición previa del protagonista abierta en él.
    guionar(decision(), 'Uno.', extraccion());
    const t1 = await turno('Miro alrededor.');
    await abrirCondicion(db, t1.id, {
      historiaId: HISTORIA_ID, entidad: JUGADOR, tipo: 'agotado', indiceInicio: t1.indice,
      duracion: null, cita: null, causa: null, claves: ['cuerpo'], resta: 1,
    });

    const mensajes: string[] = [];
    const espia = new ProveedorSimulado({
      alArbitrar: () => ({ intento: INTENTO }),
      alGenerarTexto: (op) => {
        mensajes.push(op.usuario);
        return 'La puerta no cede.';
      },
    });
    espia.encolarJson(decision(), extraccion());
    await jugarTurnoCompleto({ db, proveedor: espia, historiaId: HISTORIA_ID, entradaJugador: ENTRADA });

    // La tirada de este turno abrió «herido»: existe, pero el Narrador aún no podía verla.
    expect((await condiciones()).map((c) => c.tipo).sort()).toEqual(['agotado', 'herido']);
    const m = mensajes[0]!;
    expect(m).toContain('# Lo que acaba de pasar');
    expect(m).toContain('No lo consigues, y quedas herido.');
    const estas = m.split('**Cómo estás:**')[1]!.split('\n')[0]!;
    expect(estas).toContain('Estás agotado.');
    expect(estas).not.toContain('te cuesta moverte');
    expect(estas).not.toMatch(/herido/);
  });

  it('rebobinar deshace la condición, la relación y el objeto', async () => {
    await kaedeImbatible(['cuerpo']);
    await guardarObjeto(db, {
      id: 'obj-ganzua', historiaId: HISTORIA_ID, poseedorId: JUGADOR, nombre: 'la ganzúa',
      descripcion: '', cantidad: 1, obtenidoEnTurno: 0, perdidoEnTurno: null,
    });
    await guardarRelacion(db, {
      id: 'rel-kaede', historiaId: HISTORIA_ID, deId: 'kaede', aId: JUGADOR, tipo: 'amistad',
      naturaleza: 'compañera', intensidad: 50, notaReciente: '', ultimoCambio: null,
      ultimaDireccion: null, observada: true, porRumor: false,
    });
    guionar(decision(), 'Uno.', extraccion());
    await turno('Miro alrededor.');

    conArbitro(INTENTO);
    guionar(decision(), 'La ganzúa se parte.', extraccion());
    const t2 = await turno(ENTRADA);
    expect(await listarObjetos(db, HISTORIA_ID, JUGADOR)).toHaveLength(0);
    expect((await obtenerRelacion(db, HISTORIA_ID, 'kaede', JUGADOR))!.intensidad).toBe(42);

    await rebobinar(db, HISTORIA_ID, t2.id);
    expect(await listarObjetos(db, HISTORIA_ID, JUGADOR)).toHaveLength(1);
    expect((await obtenerRelacion(db, HISTORIA_ID, 'kaede', JUGADOR))!.intensidad).toBe(50);
    expect(await condiciones()).toHaveLength(0);
  });

  it('regenerar crea otro turno y, con él, otra semilla', async () => {
    // Una ficha a 50 (D+) antes de empezar: la ficha generada no se rebobina, y la neutra del
    // simulado deja al protagonista tan bajo que ya no se tirarían dados.
    await crearCabeceraSiFalta(db, {
      historiaId: HISTORIA_ID, personajeId: JUGADOR, titulo: '', afiliacion: '', estado: '', dinero: 0, conocimiento: 0, estadoVerificado: true,
    });
    await guardarAtributo(db, {
      historiaId: HISTORIA_ID, personajeId: JUGADOR, clave: 'cuerpo', valor: 50, base: 50, evidencia: '', ultimoCambio: null,
    });
    conArbitro({ ...INTENTO, oposicion: 'normal' });
    guionar(decision(), 'A.', extraccion());
    const a = await turno(ENTRADA);
    await rebobinar(db, HISTORIA_ID, a.id);
    guionar(decision(), 'B.', extraccion());
    const b = await turno(ENTRADA);

    expect(b.id).not.toBe(a.id);
    expect(semillaDe(b.id, 'cuerpo')).not.toBe(semillaDe(a.id, 'cuerpo'));

    // Contra «normal» el modificador es +1: se tiran dados, y salen de la semilla del turno NUEVO.
    const dadosDe = (id: string) => {
      const r = mulberry32(semillaDe(id, 'cuerpo'));
      return [1 + Math.floor(r() * 6), 1 + Math.floor(r() * 6)];
    };
    for (const t of [a, b]) {
      const tirada = t.decisionDirector?.tirada;
      expect(tirada?.modificador).toBeGreaterThan(-5);
      expect(tirada?.modificador).toBeLessThan(5);
      expect(tirada?.dados).toEqual(dadosDe(t.id));
    }
  });

  describe('los hechos de apoyo son solo los que sabe el protagonista', () => {
    /** Un hecho anclado sobre Kaede (entra siempre en los candidatos) con estos testigos. */
    async function hechoSobreKaede(id: string, testigos: string[]) {
      await guardarHecho(db, {
        id, historiaId: HISTORIA_ID, turnoOrigenId: null, texto: 'Kaede le teme al fuego.', cita: null,
        importancia: 5, anclado: true, superadoPor: null, entidades: ['kaede'], testigos,
        alcance: null, ecosRevisado: true, creadoEn: new Date().toISOString(),
      });
    }

    /** Juega la tirada contra Kaede con una debilidad apoyada en ese hecho; devuelve los factores y lo que vio el árbitro. */
    async function tirarConDebilidad(hechoId: string) {
      await kaedeImbatible();
      const vistos: string[] = [];
      proveedor = new ProveedorSimulado({
        alArbitrar: (o) => {
          vistos.push(o.usuario);
          return {
            intento: {
              ...INTENTO,
              factores: [{ tipo: 'debilidad_conocida', a_favor: true, apoyo: { hechoId, cita: null } }],
            },
          };
        },
      });
      guionar(decision(), 'La puerta no cede.', extraccion());
      const t = await turno(ENTRADA);
      return { factores: t.decisionDirector?.tirada?.factores, alArbitro: vistos[0]! };
    }

    it('un hecho que el protagonista no presenció no apoya un factor ni llega al árbitro', async () => {
      await hechoSobreKaede('h-ajeno', ['kaede']);
      const { factores, alArbitro } = await tirarConDebilidad('h-ajeno');
      expect(factores).toEqual([]);
      expect(alArbitro).not.toContain('h-ajeno');
    });

    it('uno que presenció sí', async () => {
      await hechoSobreKaede('h-visto', ['kaede', JUGADOR]);
      const { factores, alArbitro } = await tirarConDebilidad('h-visto');
      expect(factores).toEqual([{ tipo: 'debilidad_conocida', aFavor: true, anula: true }]);
      expect(alArbitro).toContain('h-visto');
    });

    it('y uno que le llegó por un eco registrado, también', async () => {
      await hechoSobreKaede('h-oido', ['kaede']);
      await guardarEco(db, {
        id: 'eco-oido', historiaId: HISTORIA_ID, hechoId: 'h-oido', turnoOrigenId: null, desde: 'kaede',
        hacia: JUGADOR, salto: 1, version: 'Dicen que Kaede le teme al fuego.', fiel: true, motivo: 'm',
        tipoMotivo: 'chisme', medio: 'habladurías', reaccion: 'baja', naturaleza: 'recelo', llegaEn: 0,
        aplicado: true, alJugadorEn: 0, alJugadorMedio: 'habladurías', alJugadorQuien: null,
      });
      const { factores } = await tirarConDebilidad('h-oido');
      expect(factores).toHaveLength(1);
    });
  });

  it('si montar el contexto del árbitro falla, no hay árbitro ese turno y el turno sigue', async () => {
    let llamadas = 0;
    proveedor = new ProveedorSimulado({
      alArbitrar: () => {
        llamadas++;
        return { intento: INTENTO };
      },
    });
    vi.mocked(aliadosEntre).mockRejectedValueOnce(new Error('la base se cae al leer aliados'));
    guionar(decision(), 'La puerta cede.', extraccion());
    const t = await turno(ENTRADA);
    expect(t.prosa).toBe('La puerta cede.');
    expect(t.decisionDirector?.tirada).toBeNull();
    expect(llamadas).toBe(0);
  });

  it('si el árbitro falla, el turno es válido y sin tirada', async () => {
    proveedor = new ProveedorSimulado({
      alArbitrar: () => {
        throw new Error('el árbitro se cae');
      },
    });
    guionar(decision(), 'La puerta cede.', extraccion());
    const t = await turno(ENTRADA);
    expect(t.prosa).toBe('La puerta cede.');
    expect(t.decisionDirector?.tirada).toBeNull();
    expect(await condiciones()).toHaveLength(0);
  });

  it('si aplicarIntento falla, la tirada queda sin coste y el protagonista progresa por el esfuerzo', async () => {
    await kaedeImbatible();
    await crearCabeceraSiFalta(db, {
      historiaId: HISTORIA_ID, personajeId: JUGADOR, titulo: '', afiliacion: '', estado: '', dinero: 0, conocimiento: 0, estadoVerificado: true,
    });
    await guardarAtributo(db, {
      historiaId: HISTORIA_ID, personajeId: JUGADOR, clave: 'cuerpo', valor: 30, base: 30, evidencia: '', ultimoCambio: null,
    });
    // Abrir una condición revienta: aplicarIntento falla a mitad.
    await db.query(`CREATE FUNCTION romper_condicion() RETURNS trigger AS $$
      BEGIN RAISE EXCEPTION 'condición rota a propósito'; END; $$ LANGUAGE plpgsql`);
    await db.query(`CREATE TRIGGER romper BEFORE INSERT ON condicion FOR EACH ROW EXECUTE FUNCTION romper_condicion()`);

    conArbitro(INTENTO);
    guionar(
      decision(),
      'La puerta no cede.',
      extraccion({ esfuerzos: [{ personajeId: JUGADOR, clave: 'cuerpo', motivo: 'empuja la puerta' }] }),
    );
    const t = await turno(ENTRADA);

    expect(t.decisionDirector?.tirada).toMatchObject({ resultado: 'fallo', coste: null });
    expect((await obtenerTurno(db, t.id))!.decisionDirector?.tirada).toMatchObject({ resultado: 'fallo', coste: null });
    expect(await condiciones()).toHaveLength(0);
    // Sin coste aplicado, ni hecho del motor: la transacción no dejó nada.
    expect((await listarHechos(db, HISTORIA_ID)).filter((h) => h.cita === null && h.texto.includes('quedó'))).toHaveLength(0);
    // Progresa por el esfuerzo normal: subidaAtributo(5, 30) = 4.
    const cuerpo = (await listarAtributos(db, HISTORIA_ID, JUGADOR)).find((a) => a.clave === 'cuerpo');
    expect(cuerpo!.valor).toBe(34);
  });

  it('el protagonista sin ficha vale 50', async () => {
    conArbitro({ ...INTENTO, oposicion: 'normal' });
    guionar(decision(), 'Empujas.', extraccion());
    const t = await turno(ENTRADA);
    // 50 es D+ (índice 8) contra la clase normal, D (índice 7).
    expect(t.decisionDirector?.tirada?.modificador).toBe(1);
  });

  it('con tirada, el esfuerzo del extractor no sube al protagonista', async () => {
    await kaedeImbatible();
    await crearCabeceraSiFalta(db, {
      historiaId: HISTORIA_ID, personajeId: JUGADOR, titulo: '', afiliacion: '', estado: '', dinero: 0, conocimiento: 0, estadoVerificado: true,
    });
    await guardarAtributo(db, {
      historiaId: HISTORIA_ID, personajeId: JUGADOR, clave: 'cuerpo', valor: 30, base: 30, evidencia: '', ultimoCambio: null,
    });
    conArbitro(INTENTO);
    guionar(
      decision(),
      'Empujas hasta que te arde el hombro.',
      extraccion({ esfuerzos: [{ personajeId: JUGADOR, clave: 'cuerpo', motivo: 'empuja la puerta' }] }),
    );
    await turno(ENTRADA);
    // Solo la progresión del fallo: ceil(subidaAtributo(5, 30) × 1,5) = 6.
    const cuerpo = (await listarAtributos(db, HISTORIA_ID, JUGADOR)).find((a) => a.clave === 'cuerpo');
    expect(cuerpo!.valor).toBe(36);
  });
});

describe('las bandas fijas se ven en la ficha (F8)', () => {
  it('tras generar la ficha, el eje con banda fija toma el valor central de su tercio y los demás no cambian', async () => {
    await guardarPersonaje(db, { ...personajeDePrueba('kaede', 'Kaede'), fijos: { ...fijosDePrueba(), bandas: { cuerpo: 'B+' } } });
    guionar(decision(), 'Kaede te mira.', extraccion());
    await turno('Miro a Kaede.');

    const atributos = await listarAtributos(db, HISTORIA_ID, 'kaede');
    const cuerpo = atributos.find((a) => a.clave === 'cuerpo');
    expect(cuerpo!.valor).toBe(valorCentralDeLetra('B+', SISTEMA_POR_DEFECTO.bandas));
    const mente = atributos.find((a) => a.clave === 'mente');
    expect(bandaIndice(mente!.valor, SISTEMA_POR_DEFECTO.bandas)).not.toBe(indiceDeLetra('B+', SISTEMA_POR_DEFECTO.bandas));
  });

  it('un esfuerzo del mismo turno no saca al PNJ de su banda fija', async () => {
    await guardarPersonaje(db, { ...personajeDePrueba('kaede', 'Kaede'), fijos: { ...fijosDePrueba(), bandas: { cuerpo: 'B+' } } });
    await crearCabeceraSiFalta(db, {
      historiaId: HISTORIA_ID, personajeId: 'kaede', titulo: '', afiliacion: '', estado: '', dinero: 0, conocimiento: 0, estadoVerificado: true,
    });
    // 78 es el tope de B+: un esfuerzo (+1) la llevaría a A-.
    await guardarAtributo(db, {
      historiaId: HISTORIA_ID, personajeId: 'kaede', clave: 'cuerpo', valor: 78, base: 78, evidencia: '', ultimoCambio: null,
    });
    guionar(
      decision(),
      'Kaede levanta la maleta sola.',
      extraccion({ esfuerzos: [{ personajeId: 'kaede', clave: 'cuerpo', motivo: 'carga la maleta' }] }),
    );
    await turno('Miro a Kaede.');

    const cuerpo = (await listarAtributos(db, HISTORIA_ID, 'kaede')).find((a) => a.clave === 'cuerpo');
    expect(bandaIndice(cuerpo!.valor, SISTEMA_POR_DEFECTO.bandas)).toBe(indiceDeLetra('B+', SISTEMA_POR_DEFECTO.bandas));
  });
});

describe('el personaje pedido entra en el turno (F8b)', () => {
  const PAPEL = 'una pasajera que busca a alguien';
  const NUEVA = {
    nombre: 'Lisandra Voss',
    epiteto: 'la mujer del abrigo verde',
    edad: 34,
    papel: PAPEL,
    resena: 'Una pasajera de abrigo verde que recorre los vagones mirando cada cara.',
    expediente: 'Lisandra Voss busca a su hermano, que subió al tren hace años y no volvió a escribir.',
    rasgos: ['tenacidad'],
    anclaVisual: 'un abrigo verde de lana gastada',
    afiliacion: 'ninguna',
  };
  const pide = () => decision({ pidePersonaje: { papel: PAPEL, motivo: 'escena' } });

  /** Un proveedor que reparte lo que se le diga y guarda los mensajes del Narrador. */
  function conReparto(eleccion: unknown, mensajes: string[] = []) {
    proveedor = new ProveedorSimulado({
      // `papelRomantico` es obligatorio; estas pruebas piden un papel sin romance.
      alRepartir: () => ({
        eleccion: {
          papelRomantico: false,
          ...(typeof eleccion === 'function' ? (eleccion as () => object)() : (eleccion as object)),
        },
      }),
      alGenerarTexto: (op) => {
        mensajes.push(op.usuario);
        return 'La mujer del abrigo verde se sienta frente a ti sin pedir permiso.';
      },
    });
    return mensajes;
  }

  const deLaPartida = async (historiaId = HISTORIA_ID) =>
    (await listarPersonajes(db, 'mundo-prueba', historiaId)).filter((p) => p.historiaId !== null);

  it('un reparto nuevo crea al personaje, en escena y en la partida, y el Narrador lo recibe velado', async () => {
    const mensajes = conReparto({ existenteId: null, nuevo: NUEVA, motivo: 'nadie del elenco encaja' });
    proveedor.encolarJson(pide(), extraccion());

    let enDecision: import('@umbral/shared').DecisionTurno | null = null;
    let t: import('@umbral/shared').Turno | null = null;
    for await (const e of jugarTurno({ db, proveedor, historiaId: HISTORIA_ID, entradaJugador: 'Espero.' })) {
      if (e.tipo === 'decision') enDecision = e.decision;
      if (e.tipo === 'fin') t = e.turno;
    }

    const nuevos = await deLaPartida();
    expect(nuevos).toHaveLength(1);
    const p = nuevos[0]!;
    expect(p).toMatchObject({ nombre: 'Lisandra Voss', historiaId: HISTORIA_ID, situacion: 'despierto' });
    expect(p.fijos).toMatchObject({ edad: 34, menor: false, epiteto: 'la mujer del abrigo verde', conocidoDesdeElInicio: false });

    expect(t!.decisionDirector?.entran).toContainEqual({ personajeId: p.id, motivoDiegetico: PAPEL });
    expect(t!.decisionDirector?.llegada).toEqual({ personajeId: p.id, nuevo: true, papel: PAPEL, motivo: 'escena' });
    // El evento 'decision' sale antes de que exista su fila: no lo lleva (llega en 'fin').
    expect(enDecision!.llegada).toBeNull();
    expect(JSON.stringify(enDecision)).not.toContain(p.id);
    expect((await obtenerTurno(db, t!.id))!.decisionDirector?.llegada?.personajeId).toBe(p.id);

    // Su estado en la partida existe, y no está presentado.
    expect((await listarEstados(db, HISTORIA_ID)).map((e) => e.personajeId)).toContain(p.id);
    expect((await presentadosDe(db, HISTORIA_ID)).has(p.id)).toBe(false);

    // El Narrador lo ve por su epíteto, nunca por su nombre.
    const m = mensajes[0]!;
    expect(m).toContain('la mujer del abrigo verde');
    expect(m).toContain('busca a su hermano');
    expect(m).not.toContain('Lisandra');
    expect(m).not.toContain('Voss');
  });

  it('el turno siguiente lo tiene en escena', async () => {
    conReparto({ existenteId: null, nuevo: NUEVA, motivo: '' });
    proveedor.encolarJson(pide(), extraccion());
    await turno('Espero.');
    const [p] = await deLaPartida();
    const { montarEntradaDirector } = await import('../src/engine/precarga.js');
    const { entrada } = await montarEntradaDirector(db, { historiaId: HISTORIA_ID, entradaJugador: 'x' });
    expect(entrada.enEscenaAhora).toContain(p!.id);
    expect(entrada.elenco.map((e) => e.personajeId)).toContain(p!.id);
  });

  it('rebobinar el turno lo borra', async () => {
    guionar(decision(), 'Uno.', extraccion());
    const t1 = await turno('a');
    conReparto({ existenteId: null, nuevo: NUEVA, motivo: '' });
    proveedor.encolarJson(pide(), extraccion());
    const t2 = await turno('b');
    expect(await deLaPartida()).toHaveLength(1);

    await rebobinar(db, HISTORIA_ID, t2.id);
    expect(await deLaPartida()).toHaveLength(0);
    expect((await listarEstados(db, HISTORIA_ID)).some((e) => e.personajeId.startsWith('pp-'))).toBe(false);
    expect((await obtenerHistoria(db, HISTORIA_ID))?.turnoActualId).toBe(t1.id);
  });

  it('con un existente válido entra uno del elenco y no se crea nada', async () => {
    conReparto({ existenteId: 'orso', nuevo: NUEVA, motivo: 'Orso ya va en el tren' });
    proveedor.encolarJson(pide(), extraccion());
    const t = await turno('Espero.');
    expect(await deLaPartida()).toHaveLength(0);
    expect(t.decisionDirector?.entran).toContainEqual({ personajeId: 'orso', motivoDiegetico: PAPEL });
    expect(t.decisionDirector?.llegada).toEqual({ personajeId: 'orso', nuevo: false, papel: PAPEL, motivo: 'escena' });
  });

  it('si el reparto falla, el turno es válido y sin personaje', async () => {
    conReparto(() => {
      throw new Error('el reparto se cae');
    });
    proveedor.encolarJson(pide(), extraccion());
    const t = await turno('Espero.');
    expect(t.prosa).not.toBe('');
    expect(t.decisionDirector?.llegada).toBeNull();
    expect(t.decisionDirector?.entran).toEqual([]);
    expect(await deLaPartida()).toHaveLength(0);
  });

  it('si el nuevo no pasa el motor, el turno es válido y sin personaje', async () => {
    conReparto({ existenteId: null, nuevo: { ...NUEVA, nombre: 'Kaede Voss' }, motivo: '' });
    proveedor.encolarJson(pide(), extraccion());
    const t = await turno('Espero.');
    expect(t.decisionDirector?.llegada).toBeNull();
    expect(t.decisionDirector?.entran).toEqual([]);
    expect(await deLaPartida()).toHaveLength(0);
  });

  it('los descartes del reparto no llevan al evento el nombre propuesto', async () => {
    conReparto({ existenteId: null, nuevo: { ...NUEVA, resena: '' }, motivo: '' });
    proveedor.encolarJson(pide(), extraccion());
    const eventos: unknown[] = [];
    for await (const e of jugarTurno({ db, proveedor, historiaId: HISTORIA_ID, entradaJugador: 'Espero.' })) {
      eventos.push(e);
    }
    const texto = JSON.stringify(eventos);
    expect(texto).not.toContain('Lisandra');
    expect(texto).not.toContain('Voss');
    expect(await deLaPartida()).toHaveLength(0);
  });

  it('si escribir al personaje falla, el turno queda válido, sin llegada y sin él en escena', async () => {
    vi.mocked(crearPersonajeDePartida).mockRejectedValueOnce(new Error('choque de id en el INSERT'));
    const errores: string[] = [];
    const espia = vi.spyOn(console, 'error').mockImplementation((...a: unknown[]) => {
      errores.push(a.map(String).join(' '));
    });
    try {
      conReparto({ existenteId: null, nuevo: NUEVA, motivo: '' });
      proveedor.encolarJson(pide(), extraccion());
      const t = await turno('Espero.');

      const guardado = (await obtenerTurno(db, t.id))!;
      expect(guardado.prosa).not.toBe('');
      expect(guardado.decisionDirector?.llegada).toBeNull();
      expect(guardado.decisionDirector?.entran).toEqual([]);
      expect(guardado.memoria).toBe('ok');
      expect(await deLaPartida()).toHaveLength(0);
      // El post-proceso no tocó a nadie que no existe.
      expect((await listarEstados(db, HISTORIA_ID)).some((e) => e.personajeId.startsWith('pp-'))).toBe(false);
      expect(errores.some((e) => e.includes('post-proceso: falló'))).toBe(false);
      expect(errores.some((e) => e.includes('No se pudo crear el personaje nuevo'))).toBe(true);
      // El turno siguiente arranca sin él.
      const { montarEntradaDirector } = await import('../src/engine/precarga.js');
      const { entrada } = await montarEntradaDirector(db, { historiaId: HISTORIA_ID, entradaJugador: 'x' });
      expect(entrada.enEscenaAhora.some((id) => id.startsWith('pp-'))).toBe(false);
    } finally {
      espia.mockRestore();
    }
  });

  it('el nuevo no puede llamarse como el protagonista', async () => {
    conReparto({ existenteId: null, nuevo: { ...NUEVA, nombre: 'Nadie' }, motivo: '' });
    proveedor.encolarJson(pide(), extraccion());
    const t = await turno('Espero.');
    expect(t.decisionDirector?.llegada).toBeNull();
    expect(await deLaPartida()).toHaveLength(0);
  });

  it('sin pidePersonaje no se llama al reparto', async () => {
    let llamadas = 0;
    conReparto(() => {
      llamadas++;
      return { existenteId: null, nuevo: NUEVA, motivo: '' };
    });
    proveedor.encolarJson(decision(), extraccion());
    const t = await turno('Espero.');
    expect(llamadas).toBe(0);
    expect(t.decisionDirector?.llegada).toBeNull();
  });

  it('el personaje de esta partida no aparece en otra del mismo mundo', async () => {
    const { crearHistoria } = await import('../src/db/repos/historia.js');
    const { historiaDePrueba } = await import('./ayuda.js');
    const { nombrablesDe } = await import('../src/db/repos/conocidos.js');
    await crearHistoria(db, { ...historiaDePrueba(), id: 'otra-partida' });

    conReparto({ existenteId: null, nuevo: NUEVA, motivo: '' });
    proveedor.encolarJson(pide(), extraccion());
    await turno('Espero.');
    const [p] = await deLaPartida();
    expect(p).toBeDefined();

    expect((await listarPersonajes(db, 'mundo-prueba', 'otra-partida')).map((x) => x.id)).not.toContain(p!.id);
    expect((await nombrablesDe(db, 'mundo-prueba', 'otra-partida')).map((x) => x.id)).not.toContain(p!.id);
  });
});
