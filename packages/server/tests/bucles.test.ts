/** F10: el contador de bucles, la ruptura obligatoria y el prompt que la pide. */

import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import {
  decisionDeEmergencia,
  type DecisionDirector,
  type DecisionTurno,
  type EntradaDirector,
  type Hilo,
  type SenalAvance,
  type Turno,
} from '@umbral/shared';
import { ProveedorSimulado } from '../src/llm/simulado.js';
import { ConReintentos } from '../src/llm/index.js';
import { N_BUCLE, rupturaObligatoria, turnosSinAvance } from '../src/engine/bucles.js';
import { dirigir, sanearDecision } from '../src/engine/director.js';
import { bloqueEstableDirector, mensajeVolatilDirector } from '../src/engine/prompts/director.js';
import { HISTORIA_ID, sembrar } from './ayuda.js';
import { montarEntradaDirector } from '../src/engine/precarga.js';

type Senales = SenalAvance[] | 'desconocido' | null;

function turno(i: number, senales: Senales | 'sin-decision'): Turno {
  const decisionDirector =
    senales === 'sin-decision'
      ? null
      : ({ ...decisionDeEmergencia([]), senales } as unknown as DecisionTurno);
  return {
    id: `t${i}`,
    historiaId: 'h',
    padreId: i === 0 ? null : `t${i - 1}`,
    indice: i,
    entradaJugador: '',
    prosa: '',
    decisionDirector,
    notaDelJugador: null,
    coste: null,
    escenaId: null,
    sugerencias: [],
    memoria: null,
    lugarFinal: null,
    creadoEn: '2026-01-01T00:00:00Z',
  };
}

const rama = (...s: (Senales | 'sin-decision')[]): Turno[] => s.map((x, i) => turno(i, x));

describe('turnosSinAvance', () => {
  it('N_BUCLE es 4 y la ruptura solo es obligatoria por encima', () => {
    expect(N_BUCLE).toBe(4);
    expect(rupturaObligatoria(4)).toBe(false);
    expect(rupturaObligatoria(5)).toBe(true);
  });

  it('cuatro turnos vacíos dan 4; una señal en medio corta la cuenta', () => {
    expect(turnosSinAvance(rama([], [], [], []))).toBe(4);
    expect(turnosSinAvance(rama([], [], ['tirada'], [], []))).toBe(2);
  });

  it('un turno desconocido ni cuenta ni corta', () => {
    expect(turnosSinAvance(rama([], 'desconocido', [], []))).toBe(3);
  });

  it('una rama anterior a E2 da 0; con dos turnos E2 vacíos al final da 2', () => {
    expect(turnosSinAvance(rama(null, null, null))).toBe(0);
    expect(turnosSinAvance(rama(null, null, [], []))).toBe(2);
    expect(turnosSinAvance(rama('sin-decision', []))).toBe(1);
    expect(turnosSinAvance(rama([], 'sin-decision', []))).toBe(1);
  });

  it('entrenar con tiradas no es bucle', () => {
    expect(turnosSinAvance(rama(['tirada'], ['tirada'], ['tirada']))).toBe(0);
  });

  it('rebobinar devuelve el contador solo', () => {
    const r = rama([], [], [], []);
    expect(turnosSinAvance(r)).toBe(4);
    expect(turnosSinAvance(r.slice(0, -1))).toBe(3);
  });
});

async function entradaConBucle(n: number): Promise<EntradaDirector> {
  const { db } = await sembrar();
  const { entrada } = await montarEntradaDirector(db, {
    historiaId: HISTORIA_ID,
    entradaJugador: 'Miro por la ventana',
  });
  return { ...entrada, turnosSinAvance: n };
}

const conRuptura = (r: DecisionDirector['rupturaDeBucle']): DecisionDirector => ({
  ...decisionDeEmergencia(['kaede']),
  rupturaDeBucle: r,
});

/** Envuelve generarJson para ver las etiquetas con que se llamó. */
function espiar(interno: ProveedorModelo_): unknown[] {
  const etiquetas: unknown[] = [];
  const original = interno.generarJson.bind(interno);
  interno.generarJson = (async (o: Parameters<typeof original>[0]) => {
    etiquetas.push(o.etiqueta);
    return original(o);
  }) as typeof interno.generarJson;
  return etiquetas;
}
type ProveedorModelo_ = ProveedorSimulado;

describe('dirigir y la ruptura obligatoria', () => {
  it('con 5 sin avance y sin ruptura repite la llamada con intento 2 y se queda con la segunda', async () => {
    const entrada = await entradaConBucle(5);
    const interno = new ProveedorSimulado({ guionJson: [conRuptura('ninguna'), conRuptura('pnj')] });
    const etiquetas = espiar(interno);
    const r = await dirigir(new ConReintentos(interno), entrada, { paso: 'director' });
    expect(r.decision.rupturaDeBucle).toBe('pnj');
    expect(r.degradado).toBe(false);
    expect(etiquetas).toHaveLength(2);
    expect(etiquetas[1]).toMatchObject({ paso: 'director', intento: 2 });
    expect(r.descartes.join('|')).not.toContain('faltó la ruptura');
  });

  it('si la segunda tampoco trae ruptura, se queda con ella y lo anota', async () => {
    const entrada = await entradaConBucle(5);
    const interno = new ProveedorSimulado({ guionJson: [conRuptura('ninguna'), conRuptura('ninguna')] });
    const r = await dirigir(interno, entrada, { paso: 'director' });
    expect(r.decision.rupturaDeBucle).toBe('ninguna');
    expect(r.descartes).toContain('faltó la ruptura de bucle obligatoria');
  });

  it('si la repetición lanza, se queda la primera con el descarte', async () => {
    const entrada = await entradaConBucle(6);
    const interno = new ProveedorSimulado({ guionJson: [conRuptura('ninguna')] });
    const r = await dirigir(interno, entrada, { paso: 'director' });
    expect(r.degradado).toBe(false);
    expect(r.descartes).toContain('faltó la ruptura de bucle obligatoria');
  });

  it('con 4 no hay reintento', async () => {
    const entrada = await entradaConBucle(4);
    let llamadas = 0;
    const interno = new ProveedorSimulado({
      alGenerarJson: () => {
        llamadas++;
        return conRuptura('ninguna');
      },
    });
    const r = await dirigir(interno, entrada, { paso: 'director' });
    expect(llamadas).toBe(1);
    expect(r.descartes.join('|')).not.toContain('faltó la ruptura');
  });
});

describe('ConReintentos respeta un intento ya dado', () => {
  it('parte del intento de la etiqueta', async () => {
    const interno = new ProveedorSimulado({ alGenerarJson: () => 1 });
    const vistos = espiar(interno);
    await new ConReintentos(interno).generarJson({
      sistema: '', usuario: '', esquema: z.number(), etiqueta: { paso: 'director', intento: 2 },
    });
    expect(vistos).toEqual([{ paso: 'director', intento: 2 }]);
  });
});

describe('ConReintentos y la numeración del intento', () => {
  const fallaUnaVez = (vistos: unknown[]): ProveedorSimulado => {
    const interno = new ProveedorSimulado({ alGenerarJson: () => 1 });
    const original = interno.generarJson.bind(interno);
    interno.generarJson = (async (o: Parameters<typeof original>[0]) => {
      vistos.push(o.etiqueta?.intento);
      if (vistos.length === 1) throw new Error('mal');
      return original(o);
    }) as typeof interno.generarJson;
    return interno;
  };

  it('sin intento dado registra 1 y 2', async () => {
    const vistos: unknown[] = [];
    await new ConReintentos(fallaUnaVez(vistos)).generarJson({
      sistema: '', usuario: '', esquema: z.number(), etiqueta: { paso: 'director' },
    });
    expect(vistos).toEqual([1, 2]);
  });

  it('con intento 2 dado y un fallo interno registra 2 y 3', async () => {
    const vistos: unknown[] = [];
    await new ConReintentos(fallaUnaVez(vistos)).generarJson({
      sistema: '', usuario: '', esquema: z.number(), etiqueta: { paso: 'director', intento: 2 },
    });
    expect(vistos).toEqual([2, 3]);
  });
});

describe('sanearDecision y los hilos cerrados', () => {
  it('una ruptura de hilo sin hilo que avance baja a ninguna', async () => {
    const entrada = await entradaConBucle(0);
    const cruda: DecisionDirector = { ...conRuptura('hilo'), hiloQueAvanza: { hiloId: 'no-existe', paso: 'x' } };
    const { decision, descartes } = sanearDecision(cruda, entrada);
    expect(decision.rupturaDeBucle).toBe('ninguna');
    expect(descartes).toContain('ruptura de tipo hilo sin hilo que avance');
    expect(sanearDecision(conRuptura('hilo'), entrada).decision.rupturaDeBucle).toBe('ninguna');
  });

  it('con una ruptura de hilo anulada y 5 sin avance, dirigir repite la llamada', async () => {
    const entrada = await entradaConBucle(5);
    const sinHilo = conRuptura('hilo');
    const interno = new ProveedorSimulado({ guionJson: [sinHilo, conRuptura('pnj')] });
    const r = await dirigir(interno, entrada, { paso: 'director' });
    expect(r.decision.rupturaDeBucle).toBe('pnj');
  });

  it('anula hiloQueAvanza sobre un hilo cerrado', async () => {
    const base = await entradaConBucle(0);
    const hilo = {
      id: 'h1', historiaId: 'h', titulo: 'T', descripcion: '', participantes: [],
      estado: 'cerrado', siguientePaso: '', urgencia: 0, ultimoAvance: 0,
    } as unknown as Hilo;
    const entrada = { ...base, hilos: [hilo] };
    const cruda: DecisionDirector = {
      ...decisionDeEmergencia([]),
      hiloQueAvanza: { hiloId: 'h1', paso: 'algo' },
    };
    const { decision, descartes } = sanearDecision(cruda, entrada);
    expect(decision.hiloQueAvanza).toBeNull();
    expect(descartes.join('|')).toContain('el hilo está cerrado');
  });
});

describe('el prompt y el bucle', () => {
  it('con 4 avisa; con 5 obliga; con 0 calla', async () => {
    const con4 = mensajeVolatilDirector(await entradaConBucle(4));
    expect(con4).toContain('La historia lleva 4 turnos sin avanzar');
    expect(con4).not.toContain('tienes que romper el bucle');
    const con5 = mensajeVolatilDirector(await entradaConBucle(5));
    expect(con5).toContain('La historia lleva 5 turnos sin avanzar');
    expect(con5).toContain('tienes que romper el bucle');
    const con0 = mensajeVolatilDirector(await entradaConBucle(0));
    expect(con0).not.toContain('sin avanzar');
  });

  it('el sistema explica la ruptura', async () => {
    const bloque = bloqueEstableDirector(await entradaConBucle(0));
    expect(bloque).toContain('# Cuando la historia se atasca');
    expect(bloque).toContain('rupturaDeBucle');
    expect(bloque).toContain('notaParaNarrador');
  });
});
