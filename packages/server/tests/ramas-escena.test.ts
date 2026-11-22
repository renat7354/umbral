/**
 * El árbol de la historia y las escenas.
 *
 * Rebobinar, regenerar y hojear variantes existían antes que las escenas y el
 * reloj, y ahora mueven las dos cosas. Este fichero se ocupa de lo que pasa
 * cuando una rama abrió una escena y la otra no — que es donde un motor de
 * este tipo se estropea sin dejar rastro visible.
 */

import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { DecisionDirector } from '@umbral/shared';
import type { Db } from '../src/db/client.js';
import { HISTORIA_ID, sembrar } from './ayuda.js';
import { ProveedorSimulado } from '../src/llm/simulado.js';
import { abrirHistoria, jugarTurnoCompleto } from '../src/engine/turno.js';
import { activarTurno, rebobinar } from '../src/engine/rebobinado.js';
import { escenasDe } from '../src/db/repos/escena.js';
import { obtenerHistoria } from '../src/db/repos/historia.js';
import { hermanos } from '../src/db/repos/turno.js';
import type { EntradaExtraccion as Extraccion } from '../src/engine/postproceso.js';

let db: Db;
let proveedor: ProveedorSimulado;

beforeEach(async () => {
  ({ db } = await sembrar());
  proveedor = new ProveedorSimulado();
  await abrirHistoria(db, HISTORIA_ID, 'Despiertas con el traqueteo bajo la nuca.', {
    lugar: 'vagón 3',
    proposito: 'Que descubras que el tren no para.',
    condicionSalida: 'Cuando salgas del vagón 3.',
  });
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
    personajeNuevoNecesario: null,
    notaParaNarrador: 'Breve y tensa.',
    escena: { accion: 'continua', salto: null, nueva: null },
    avance: 'breve',
    clima: null,
    ofertaDeSalto: null,
    ecoAlJugador: null,
    presenta: [],
    ...parcial,
  };
}

/** Una decisión que corta y salta lejos: 'largo' dentro del mismo día. */
function decisionQueCorta(titulo = 'El vagón restaurante'): DecisionDirector {
  return decision({
    escena: {
      accion: 'corta',
      salto: { hasta: 'esa_tarde', etiqueta: 'esa tarde' },
      nueva: {
        titulo,
        lugar: 'vagón 4',
        proposito: 'Que veas quién come solo',
        condicionSalida: 'Cuando retiren los platos',
      },
    },
  });
}

const extraccion = (): Extraccion => ({ hechos: [], estados: [], siguientePasoDelHilo: null });

function guionar(d: DecisionDirector, prosa: string) {
  proveedor.encolarJson(d);
  proveedor.encolarTexto(prosa);
  proveedor.encolarJson(extraccion());
}

const jugar = (entradaJugador: string, padreForzado?: string) =>
  jugarTurnoCompleto({
    db,
    proveedor,
    historiaId: HISTORIA_ID,
    entradaJugador,
    ...(padreForzado ? { padreForzado } : {}),
  });

const reloj = async () => (await obtenerHistoria(db, HISTORIA_ID))!.relojMinuto;

/** Deja la escena lo bastante madura como para que el suelo permita cortar. */
async function madurarEscena() {
  guionar(decision(), 'Uno.');
  await jugar('a');
  guionar(decision(), 'Dos.');
  return jugar('b');
}

describe('regenerar un turno que abrió una escena', () => {
  it('la escena descartada desaparece y la anterior vuelve a estar abierta', async () => {
    const previo = await madurarEscena();

    guionar(decisionQueCorta(), 'Corto aquí.');
    const cortante = await jugar('c');

    expect(await escenasDe(db, HISTORIA_ID)).toHaveLength(2);

    // "Otra vez": rebobina al padre y vuelve a jugar el mismo momento.
    await rebobinar(db, HISTORIA_ID, cortante.id);

    const trasRebobinar = await escenasDe(db, HISTORIA_ID);
    expect(trasRebobinar).toHaveLength(1);
    expect(trasRebobinar[0]!.estado).toBe('abierta');
    expect(trasRebobinar[0]!.minutoFin).toBeNull();

    guionar(decision(), 'Esta vez no corto.');
    const nuevo = await jugar('c otra vez', previo.id);

    // El turno nuevo cuelga de la escena de siempre, no de una huérfana.
    expect(nuevo.escenaId).toBe(trasRebobinar[0]!.id);
    expect(await escenasDe(db, HISTORIA_ID)).toHaveLength(1);
  });

  it('el reloj vuelve al minuto de antes del corte', async () => {
    const previo = await madurarEscena();
    const antes = await reloj();

    guionar(decisionQueCorta(), 'Corto.');
    const cortante = await jugar('c');
    expect(await reloj()).toBeGreaterThan(antes + 60);

    await rebobinar(db, HISTORIA_ID, cortante.id);
    expect(await reloj()).toBe(antes);

    guionar(decision(), 'Sin cortar.');
    await jugar('c otra vez', previo.id);
    // Un turno normal avanza minutos, no horas.
    expect(await reloj()).toBeLessThan(antes + 30);
  });
});

describe('hojear entre dos variantes que avanzaron tiempos distintos', () => {
  it('el reloj y las escenas siguen a la variante activa', async () => {
    const previo = await madurarEscena();
    const antes = await reloj();

    // Variante A: corta y salta a la tarde.
    guionar(decisionQueCorta('La tarde'), 'Variante A.');
    const a = await jugar('probando A');
    const relojA = await reloj();
    expect(relojA).toBeGreaterThan(antes + 60);
    expect(await escenasDe(db, HISTORIA_ID)).toHaveLength(2);

    // Variante B: hermana de A, sin cortar.
    await rebobinar(db, HISTORIA_ID, a.id);
    guionar(decision(), 'Variante B.');
    const b = await jugar('probando B', previo.id);
    const relojB = await reloj();
    expect(relojB).toBeLessThan(relojA);
    expect(await escenasDe(db, HISTORIA_ID)).toHaveLength(1);

    // Son hermanas de verdad, hojeables desde el lector.
    expect((await hermanos(db, a.id)).map((t) => t.id).sort()).toEqual([a.id, b.id].sort());

    // Volver a A: se rehace su corte, con su reloj y su escena.
    await activarTurno(db, HISTORIA_ID, a.id);
    expect(await reloj()).toBe(relojA);
    expect(await escenasDe(db, HISTORIA_ID)).toHaveLength(2);

    // Y volver a B lo deshace otra vez.
    await activarTurno(db, HISTORIA_ID, b.id);
    expect(await reloj()).toBe(relojB);
    expect(await escenasDe(db, HISTORIA_ID)).toHaveLength(1);
  });

  it('ir y volver varias veces no deja escenas de más ni el reloj a la deriva', async () => {
    const previo = await madurarEscena();

    guionar(decisionQueCorta('Ida'), 'A.');
    const a = await jugar('A');
    const relojA = await reloj();

    await rebobinar(db, HISTORIA_ID, a.id);
    guionar(decision(), 'B.');
    const b = await jugar('B', previo.id);
    const relojB = await reloj();

    for (let i = 0; i < 3; i++) {
      await activarTurno(db, HISTORIA_ID, a.id);
      expect(await reloj(), `vuelta ${i} a A`).toBe(relojA);
      expect(await escenasDe(db, HISTORIA_ID), `vuelta ${i} a A`).toHaveLength(2);

      await activarTurno(db, HISTORIA_ID, b.id);
      expect(await reloj(), `vuelta ${i} a B`).toBe(relojB);
      expect(await escenasDe(db, HISTORIA_ID), `vuelta ${i} a B`).toHaveLength(1);
    }
  });

  it('nunca hay dos escenas abiertas a la vez, se hojee como se hojee', async () => {
    const previo = await madurarEscena();

    guionar(decisionQueCorta('Ida'), 'A.');
    const a = await jugar('A');
    await rebobinar(db, HISTORIA_ID, a.id);
    guionar(decisionQueCorta('Vuelta'), 'B.');
    const b = await jugar('B', previo.id);

    for (const destino of [a.id, b.id, a.id, b.id]) {
      await activarTurno(db, HISTORIA_ID, destino);
      const abiertas = (await escenasDe(db, HISTORIA_ID)).filter((e) => e.estado === 'abierta');
      expect(abiertas, `tras activar ${destino}`).toHaveLength(1);
    }
  });
});
