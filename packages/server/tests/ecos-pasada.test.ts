import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { JUGADOR, decisionDeEmergencia } from '@umbral/shared';
import type { Db } from '../src/db/client.js';
import { HISTORIA_ID, TURNO_RAIZ, sembrar } from './ayuda.js';
import { ProveedorSimulado } from '../src/llm/simulado.js';
import { abrirHistoria, jugarTurnoCompleto } from '../src/engine/turno.js';
import { rebobinar } from '../src/engine/rebobinado.js';
import { pasadaDeEcos } from '../src/engine/ecos/pasada.js';
import type { OpcionesPostproceso } from '../src/engine/postproceso.js';
import { guardarHecho, listarHechos } from '../src/db/repos/memoria.js';
import { listarEcos } from '../src/db/repos/eco.js';
import { guardarTurno } from '../src/db/repos/turno.js';
import { guardarRelacion } from '../src/db/repos/hilo.js';
import { guardarCabecera } from '../src/db/repos/registro.js';

let db: Db;

beforeEach(async () => {
  ({ db } = await sembrar());
});
afterEach(async () => {
  await db.cerrar();
});

const propuestaBuena = {
  hechoId: 'h1', desde: 'kaede', hacia: 'orso', salto: 1, version: 'Lo que vio',
  fiel: true, motivo: 'Le preocupa lo que vio', tipoMotivo: 'preocupacion', medio: 'habladurías',
  reaccion: 'baja', naturaleza: 'recelo', minutosDeViaje: 0,
};
const propuestaMala = { ...propuestaBuena, desde: 'mira' };

async function sembrarHecho() {
  await guardarTurno(db, {
    id: 't-origen', historiaId: HISTORIA_ID, padreId: TURNO_RAIZ, indice: 1, entradaJugador: '',
    prosa: '', decisionDirector: null, notaDelJugador: null, coste: null, escenaId: null,
    sugerencias: [], creadoEn: new Date().toISOString(),
  });
  await vinculoCercano();
  await guardarHecho(db, {
    id: 'h1', historiaId: HISTORIA_ID, turnoOrigenId: 't-origen', texto: 'Dejó marcado a Orso',
    importancia: 3, anclado: false, superadoPor: null, entidades: [],
    testigos: ['kaede', JUGADOR], alcance: 'reservado', ecosRevisado: false,
    creadoEn: new Date().toISOString(),
  });
}

function opciones(proveedor: ProveedorSimulado, extra: Partial<OpcionesPostproceso> = {}): OpcionesPostproceso {
  return {
    db, proveedor, historiaId: HISTORIA_ID, turnoId: 't-actual', indice: 2,
    entrada: {} as never, decision: {} as never, prosa: '', minutosTranscurridos: 5,
    proposito: '', escenaCerrada: 'esc', minutoActual: 100, turnosEnEscena: 1, ...extra,
  };
}

async function vinculoCercano() {
  for (const id of ['kaede', 'orso']) {
    await guardarCabecera(db, {
      historiaId: HISTORIA_ID, personajeId: id, titulo: '', afiliacion: '', estado: 'entero',
      dinero: 0, conocimiento: 0,
    });
  }
  await guardarRelacion(db, {
    id: 'rel-ko', historiaId: HISTORIA_ID, deId: 'kaede', aId: 'orso', naturaleza: 'amistad',
    intensidad: 70, notaReciente: '', ultimoCambio: null, ultimaDireccion: null, observada: false,
  });
}

async function turnoActual() {
  await guardarTurno(db, {
    id: 't-actual', historiaId: HISTORIA_ID, padreId: TURNO_RAIZ, indice: 2, entradaJugador: '',
    prosa: '', decisionDirector: null, notaDelJugador: null, coste: null, escenaId: null,
    sugerencias: [], creadoEn: new Date().toISOString(),
  });
}

describe('pasadaDeEcos', () => {
  it('sin hechos pendientes no llama al modelo', async () => {
    let llamadas = 0;
    const p = new ProveedorSimulado({ alProponerEcos: () => { llamadas++; return { ecos: [] }; } });
    await turnoActual();
    expect(await pasadaDeEcos(opciones(p))).toEqual({ guardados: 0, descartes: [] });
    expect(llamadas).toBe(0);
  });

  it('guarda el eco válido, descarta el inválido y marca el hecho revisado', async () => {
    await sembrarHecho();
    await turnoActual();
    const p = new ProveedorSimulado({ alProponerEcos: () => ({ ecos: [propuestaBuena, propuestaMala] }) });
    const r = await pasadaDeEcos(opciones(p));
    expect(r.guardados).toBe(1);
    expect(r.descartes).toHaveLength(1);
    const ecos = await listarEcos(db, HISTORIA_ID);
    expect(ecos).toHaveLength(1);
    expect(ecos[0]!.llegaEn).toBeGreaterThanOrEqual(130);
    expect(ecos[0]!.aplicado).toBe(false);
    expect(ecos[0]!.alJugadorEn).toBeNull();
    const h = (await listarHechos(db, HISTORIA_ID)).find((x) => x.id === 'h1')!;
    expect(h.ecosRevisado).toBe(true);
  });

  it('si el modelo falla, no lanza y el hecho se reintenta', async () => {
    await sembrarHecho();
    await turnoActual();
    const p = new ProveedorSimulado({ alProponerEcos: () => { throw new Error('caído'); } });
    expect(await pasadaDeEcos(opciones(p))).toEqual({ guardados: 0, descartes: [] });
    const h = (await listarHechos(db, HISTORIA_ID)).find((x) => x.id === 'h1')!;
    expect(h.ecosRevisado).toBe(false);
  });
});

describe('la pasada desde el turno', () => {
  const fichaNeutra = {
    titulo: '', afiliacion: '', estado: 'entero', talentos: [], atributos: [],
    habilidades: [], objetos: [], dinero: 100, relacionContigo: { intensidad: 20, naturaleza: 'cordial' },
  };
  const extraccion = { hechos: [], estados: [], siguientePasoDelHilo: null };

  async function jugar(p: ProveedorSimulado, cierra: boolean) {
    const decision = decisionDeEmergencia(['kaede']);
    p.encolarJson(cierra
      ? { ...decision, escena: { accion: 'corta', laPideElJugador: true, salto: { hasta: 'mas_tarde', etiqueta: 'Más tarde' }, nueva: { titulo: 'Otra', lugar: 'vagón 4', proposito: 'p', condicionSalida: 'c' } } }
      : decision);
    p.encolarTexto('Kaede sostiene la puerta.');
    p.encolarJson(extraccion);
    return jugarTurnoCompleto({ db, proveedor: p, historiaId: HISTORIA_ID, entradaJugador: 'Empujo' });
  }

  it('solo se dispara al cerrar escena, y rebobinar lo deshace', async () => {
    let llamadas = 0;
    const p = new ProveedorSimulado({
      alGenerarFicha: () => fichaNeutra,
      alProponerEcos: () => { llamadas++; return { ecos: [{ ...propuestaBuena, hechoId: 'h1' }] }; },
    });
    await abrirHistoria(db, HISTORIA_ID, 'Despiertas.');
    await sembrarHechoEnRaiz();
    await vinculoCercano();

    await jugar(p, false);
    expect(llamadas).toBe(0);

    const t2 = await jugar(p, true);
    expect(llamadas).toBe(1);
    expect(await listarEcos(db, HISTORIA_ID)).toHaveLength(1);
    expect((await listarHechos(db, HISTORIA_ID)).find((x) => x.id === 'h1')!.ecosRevisado).toBe(true);

    await rebobinar(db, HISTORIA_ID, t2.id);
    expect(await listarEcos(db, HISTORIA_ID)).toHaveLength(0);
    expect((await listarHechos(db, HISTORIA_ID)).find((x) => x.id === 'h1')!.ecosRevisado).toBe(false);
  });

  async function sembrarHechoEnRaiz() {
    await guardarHecho(db, {
      id: 'h1', historiaId: HISTORIA_ID, turnoOrigenId: TURNO_RAIZ, texto: 'Dejó marcado a Orso',
      importancia: 3, anclado: false, superadoPor: null, entidades: [],
      testigos: ['kaede', JUGADOR], alcance: 'reservado', ecosRevisado: false,
      creadoEn: new Date().toISOString(),
    });
  }
});
