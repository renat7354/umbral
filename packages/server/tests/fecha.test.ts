/** Las fechas que nacen jugando: guardado, rebobinado, validación y post-proceso. */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { DecisionDirector } from '@umbral/shared';
import type { Db } from '../src/db/client.js';
import { HISTORIA_ID, TURNO_RAIZ, sembrar } from './ayuda.js';
import { fechasDeLaRama, guardarFecha } from '../src/db/repos/fecha.js';
import * as repoFecha from '../src/db/repos/fecha.js';
import { deshacerEfectos, sellarEfectos } from '../src/db/repos/efecto.js';
import { guardarTurno, obtenerTurno } from '../src/db/repos/turno.js';
import { obtenerHistoria } from '../src/db/repos/historia.js';
import { obtenerMundo } from '../src/db/repos/mundo.js';
import { minutoRelativo } from '../src/engine/calendario.js';
import { EXTRACCION_VACIA, validarFechas } from '../src/engine/postproceso.js';
import { ProveedorSimulado } from '../src/llm/simulado.js';
import { ConReintentos } from '../src/llm/index.js';
import { ConRegistro } from '../src/llm/con-registro.js';
import { abrirHistoria, jugarTurnoCompleto } from '../src/engine/turno.js';

let db: Db;

async function turno(id: string, padreId: string, indice: number) {
  await guardarTurno(db, {
    id, historiaId: HISTORIA_ID, padreId, indice, entradaJugador: 'x', prosa: 'y',
    decisionDirector: null, notaDelJugador: null, coste: null, escenaId: null,
    sugerencias: [], memoria: 'ok', lugarFinal: null, creadoEn: new Date().toISOString(),
  });
}

const fecha = (titulo: string, minuto: number) => ({
  historiaId: HISTORIA_ID, titulo, minuto, sinHora: false, quienes: ['kaede'], cita: 'mañana',
});

describe('el repositorio de fechas', () => {
  beforeEach(async () => {
    ({ db } = await sembrar());
  });
  afterEach(async () => {
    await db.cerrar();
  });

  it('rebobinar el turno deja la tabla sin esa fecha', async () => {
    await turno('t1', TURNO_RAIZ, 1);
    await guardarFecha(db, 't1', fecha('Cena', 500));
    await sellarEfectos(db, 't1');
    expect(await fechasDeLaRama(db, HISTORIA_ID, ['t1'])).toHaveLength(1);
    await deshacerEfectos(db, 't1');
    const { rows } = await db.query(`SELECT id FROM fecha`);
    expect(rows).toEqual([]);
  });

  it('fechasDeLaRama no devuelve una fecha nacida en otra rama y ordena por minuto', async () => {
    await turno('a', TURNO_RAIZ, 1);
    await turno('b', TURNO_RAIZ, 1);
    await turno('a2', 'a', 2);
    await guardarFecha(db, 'a', fecha('Tarde', 900));
    await guardarFecha(db, 'a2', fecha('Pronto', 100));
    await guardarFecha(db, 'b', fecha('Otra rama', 50));
    const de = await fechasDeLaRama(db, HISTORIA_ID, [TURNO_RAIZ, 'a', 'a2']);
    expect(de.map((f) => f.titulo)).toEqual(['Pronto', 'Tarde']);
    expect(de[0]!.quienes).toEqual(['kaede']);
  });
});

describe('validarFechas', () => {
  const idsValidos = new Set(['kaede', 'orso']);
  const base = { titulo: 'Cena con la regente', cuando: 'manana' as const, dias: 0, franja: 'noche' as const, quienes: ['kaede'], cita: 'Mañana, al caer la noche' };
  const contexto = { prosa: 'La regente dice: —Mañana, al caer la noche, cenaremos juntas.', entrada: 'Acepto.', idsValidos };

  it('acepta una cita literal (normalizada) en la prosa o en la entrada', () => {
    expect(validarFechas([base], contexto).aceptadas).toHaveLength(1);
    const deEntrada = { ...base, cita: 'ACEPTO' };
    expect(validarFechas([deEntrada], contexto).aceptadas).toHaveLength(1);
  });

  it('descarta una cita inventada o vacía, con el motivo', () => {
    const r = validarFechas([{ ...base, cita: 'En tres lunas' }, { ...base, cita: '  ' }], contexto);
    expect(r.aceptadas).toEqual([]);
    expect(r.descartes).toHaveLength(2);
    expect(r.descartes[0]).toContain('cita');
  });

  it('descarta un título vacío', () => {
    const r = validarFechas([{ ...base, titulo: '  ' }], contexto);
    expect(r.aceptadas).toEqual([]);
    expect(r.descartes[0]).toContain('título');
  });

  it('quita de quienes lo que no es un id válido; __jugador__ sí lo es', () => {
    const r = validarFechas([{ ...base, quienes: ['kaede', 'fantasma', '__jugador__'] }], contexto);
    expect(r.aceptadas[0]!.quienes).toEqual(['kaede', '__jugador__']);
  });
});

describe('el post-proceso guarda las fechas', () => {
  const decision: DecisionDirector = {
    enEscena: [{ personajeId: 'kaede', motivo: 'sigue' }], entran: [], salen: [], memoriasUsadas: [],
    hiloQueAvanza: null, compas: 'tension', reacciones: [], relacionesDelHilo: [], formativo: [],
    notaParaNarrador: 'Breve.',
    escena: { accion: 'continua', salto: null, nueva: null }, avance: 'breve', clima: null,
    ecoAlJugador: null, presenta: [], pidePersonaje: null, rupturaDeBucle: 'ninguna',
  };
  const PROSA = 'Kaede asiente despacio. —Mañana, cuando anochezca, te espero en el andén.';
  const FECHA = { titulo: 'Cita en el andén', cuando: 'manana', dias: 0, franja: 'noche', quienes: ['{p:kaede}', '{p:__jugador__}'], cita: 'Mañana, cuando anochezca' };

  beforeEach(async () => {
    ({ db } = await sembrar());
    await abrirHistoria(db, HISTORIA_ID, 'Despiertas.');
  });
  afterEach(async () => {
    vi.restoreAllMocks();
    await db.cerrar();
  });

  async function jugar() {
    const p = new ConReintentos(new ConRegistro(
      new ProveedorSimulado({ guionJson: [decision, { ...EXTRACCION_VACIA, fechas: [FECHA] }], guionTexto: [PROSA] }), db));
    return jugarTurnoCompleto({ db, proveedor: p, historiaId: HISTORIA_ID, entradaJugador: 'Espero.' });
  }

  it('calcula el minuto contra el reloj del turno y resuelve quienes a ids', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    await jugar();
    const historia = (await obtenerHistoria(db, HISTORIA_ID))!;
    const mundo = (await obtenerMundo(db, historia.mundoId))!;
    const { rows } = await db.query<{ minuto: number; sin_hora: boolean; quienes: string[]; titulo: string }>(`SELECT * FROM fecha`);
    expect(rows).toHaveLength(1);
    const esperado = minutoRelativo(mundo.calendario, historia.relojMinuto, 'manana', 0, 'noche');
    expect(rows[0]!.minuto).toBe(esperado.minuto);
    expect(rows[0]!.sin_hora).toBe(false);
    expect(rows[0]!.quienes).toEqual(['kaede', '__jugador__']);
  });

  it('si guardarFecha lanza, el turno sigue siendo válido', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(repoFecha, 'guardarFecha').mockRejectedValue(new Error('boom'));
    const r = await jugar();
    expect(error.mock.calls.some((c) => String(c[0]).includes('fechas'))).toBe(true);
    const historia = (await obtenerHistoria(db, HISTORIA_ID))!;
    const t = await obtenerTurno(db, historia.turnoActualId!);
    expect(t?.memoria).toBe('ok');
    expect(r).toBeTruthy();
  });
});
