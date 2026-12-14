/** Respiros (E3): la ventana de respiro pendiente, el aviso al Director y la precarga. */

import { describe, expect, it } from 'vitest';
import { decisionDeEmergencia, type Compas, type DecisionTurno, type EntradaDirector, type Turno } from '@umbral/shared';
import type { Db } from '../src/db/client.js';
import { guardarTurno } from '../src/db/repos/turno.js';
import { guardarHecho } from '../src/db/repos/memoria.js';
import { cerrarHilo, guardarHilo } from '../src/db/repos/hilo.js';
import { montarEntradaDirector } from '../src/engine/precarga.js';
import { mensajeVolatilDirector } from '../src/engine/prompts/director.js';
import { HISTORIA_ID, TURNO_RAIZ, sembrar } from './ayuda.js';
import { VENTANA_RESPIRO, respiroPendiente } from '../src/engine/respiro.js';

interface Opciones {
  compas?: Compas;
  /** La oposición de la tirada del turno. */
  tirada?: string;
  enEscena?: string[];
}

function turno(i: number, o: Opciones | null = {}): Turno {
  const decisionDirector =
    o === null
      ? null
      : ({
          ...decisionDeEmergencia(o.enEscena ?? ['brenna']),
          compas: o.compas ?? 'tension',
          tirada: o.tirada ? { oposicion: o.tirada } : null,
        } as unknown as DecisionTurno);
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
  } as Turno;
}

const rama = (...o: (Opciones | null)[]): Turno[] => o.map((x, i) => turno(i, x));
const nombreDe = (id: string) => (id === 'brenna' ? 'Brenna Kessler' : id);
const deuda = (turnoId: string) => ({ titulo: 'La deuda del gremio', turnoId });

describe('respiroPendiente', () => {
  it('la ventana es de 3 turnos', () => {
    expect(VENTANA_RESPIRO).toBe(3);
  });

  it('una rama vacía no tiene respiro pendiente', () => {
    expect(respiroPendiente([], [], nombreDe)).toBeNull();
  });

  it('un hilo cerrado en el último turno abre la ventana', () => {
    expect(respiroPendiente(rama({}, {}, {}), [deuda('t2')], nombreDe)).toEqual({
      causa: '«La deuda del gremio»',
      turnosDesde: 1,
    });
  });

  it('el fin de un combate abre la ventana', () => {
    const r = rama({}, { tirada: 'brenna' }, { tirada: 'brenna' }, {});
    expect(respiroPendiente(r, [], nombreDe)).toEqual({
      causa: 'el enfrentamiento con Brenna Kessler',
      turnosDesde: 1,
    });
  });

  it('dura tres turnos y al cuarto se apaga', () => {
    expect(respiroPendiente(rama({}, {}, {}, {}, {}), [deuda('t2')], nombreDe)?.turnosDesde).toBe(3);
    expect(respiroPendiente(rama({}, {}, {}, {}, {}, {}), [deuda('t2')], nombreDe)).toBeNull();
  });

  it('un respiro después del cierre la apaga', () => {
    expect(respiroPendiente(rama({}, {}, {}, { compas: 'respiro' }), [deuda('t2')], nombreDe)).toBeNull();
  });

  it('si el turno del cierre ya es un respiro, no hay aviso', () => {
    expect(respiroPendiente(rama({}, {}, { compas: 'respiro' }), [deuda('t2')], nombreDe)).toBeNull();
  });

  it('un combate nuevo después del cierre la apaga', () => {
    expect(respiroPendiente(rama({}, {}, {}, { tirada: 'brenna' }), [deuda('t2')], nombreDe)).toBeNull();
  });

  it('un cierre a media pelea no da aviso', () => {
    expect(respiroPendiente(rama({}, { tirada: 'brenna' }, { tirada: 'brenna' }), [deuda('t2')], nombreDe)).toBeNull();
  });

  it('un cierre nuevo reinicia la ventana con la causa más reciente', () => {
    const r = rama({}, {}, {}, {});
    expect(respiroPendiente(r, [deuda('t1'), { titulo: 'El sello roto', turnoId: 't3' }], nombreDe)).toEqual({
      causa: '«El sello roto»',
      turnosDesde: 1,
    });
  });

  it('hilo y fin de combate en el mismo turno: gana el hilo', () => {
    const r = rama({}, { tirada: 'brenna' }, {});
    expect(respiroPendiente(r, [deuda('t2')], nombreDe)?.causa).toBe('«La deuda del gremio»');
  });

  it('un hilo cerrado fuera de la rama (rama abandonada) no cuenta', () => {
    expect(respiroPendiente(rama({}, {}, {}), [deuda('otro')], nombreDe)).toBeNull();
  });

  it('una tirada con la oposición fuera de escena no es combate', () => {
    const r = rama({}, { tirada: 'el ladrón' }, {});
    expect(respiroPendiente(r, [], nombreDe)).toBeNull();
  });

  it('un turno sin decisión en medio no rompe nada', () => {
    expect(respiroPendiente(rama({}, null, {}), [deuda('t0')], nombreDe)?.turnosDesde).toBe(3);
    expect(respiroPendiente(rama(null, null), [], nombreDe)).toBeNull();
  });
});

async function entradaReal(): Promise<{ db: Db; entrada: EntradaDirector }> {
  const { db } = await sembrar();
  const { entrada } = await montarEntradaDirector(db, { historiaId: HISTORIA_ID, entradaJugador: 'Miro por la ventana' });
  return { db, entrada };
}

describe('el aviso de respiro en el mensaje del Director', () => {
  it('con respiro pendiente, el aviso va arriba, antes de la escena', async () => {
    const { entrada } = await entradaReal();
    const m = mensajeVolatilDirector({
      ...entrada,
      respiroPendiente: { causa: 'el enfrentamiento con Brenna Kessler', turnosDesde: 1 },
    });
    expect(m).toContain('**Respiro pendiente.**');
    expect(m).toContain('el enfrentamiento con Brenna Kessler');
    expect(m).toContain("'respiro'");
    expect(m.indexOf('Respiro pendiente')).toBeLessThan(m.indexOf('## Esta escena'));
    expect(m).not.toContain('Lo aplazaste');
  });

  it('si ya se aplazó, lo dice', async () => {
    const { entrada } = await entradaReal();
    const m = mensajeVolatilDirector({ ...entrada, respiroPendiente: { causa: '«La deuda»', turnosDesde: 3 } });
    expect(m).toContain('Lo aplazaste 2 turnos.');
    const m2 = mensajeVolatilDirector({ ...entrada, respiroPendiente: { causa: '«La deuda»', turnosDesde: 2 } });
    expect(m2).toContain('Lo aplazaste 1 turno.');
  });

  it('sin respiro pendiente, no hay aviso', async () => {
    const { entrada } = await entradaReal();
    expect(mensajeVolatilDirector({ ...entrada, respiroPendiente: null })).not.toContain('Respiro pendiente');
  });
});

describe('montarEntradaDirector y el respiro', () => {
  it('un hilo cerrado por un hecho del último turno da respiro pendiente', async () => {
    const { db } = await sembrar();
    await guardarTurno(db, {
      ...turno(1, { enEscena: ['kaede'] }),
      id: 'turno_cierre',
      historiaId: HISTORIA_ID,
      padreId: TURNO_RAIZ,
    });
    await db.query(`UPDATE historia SET turno_actual_id = 'turno_cierre' WHERE id = $1`, [HISTORIA_ID]);
    await guardarHecho(db, {
      id: 'hecho_cierre', historiaId: HISTORIA_ID, turnoOrigenId: 'turno_cierre', texto: 'Kaede paga la deuda.',
      cita: null, importancia: 3, anclado: false, superadoPor: null, entidades: ['kaede'], testigos: [],
      alcance: null, ecosRevisado: true, creadoEn: new Date().toISOString(),
    });
    await guardarHilo(db, {
      id: 'hilo_deuda', historiaId: HISTORIA_ID, titulo: 'La deuda del gremio', descripcion: 'x',
      participantes: ['kaede'], estado: 'abierto', siguientePaso: 'x', urgencia: 5, ultimoAvance: 0, cerradoPor: null,
    });
    await cerrarHilo(db, 'turno_cierre', 'hilo_deuda', 'hecho_cierre');

    const { entrada } = await montarEntradaDirector(db, { historiaId: HISTORIA_ID, entradaJugador: 'Respiro hondo' });
    expect(entrada.respiroPendiente).toEqual({ causa: '«La deuda del gremio»', turnosDesde: 1 });
  });

  it('sin cierres, no hay respiro pendiente', async () => {
    const { entrada } = await entradaReal();
    expect(entrada.respiroPendiente).toBeNull();
  });
});
