import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { JUGADOR, MULTITUD, decisionDeEmergencia } from '@umbral/shared';
import type { Db } from '../src/db/client.js';
import { HISTORIA_ID, TURNO_RAIZ, personajeDePrueba, sembrar } from './ayuda.js';
import { guardarPersonaje } from '../src/db/repos/personaje.js';
import { ProveedorSimulado } from '../src/llm/simulado.js';
import { abrirHistoria, jugarTurnoCompleto } from '../src/engine/turno.js';
import { rebobinar } from '../src/engine/rebobinado.js';
import { pasadaDeEcos } from '../src/engine/ecos/pasada.js';
import { SISTEMA_ECOS } from '../src/engine/prompts/ecos.js';
import { bloqueEstableExtractor, mensajeExtractor } from '../src/engine/prompts/extractor.js';
import { postprocesar } from '../src/engine/postproceso.js';
import type { OpcionesPostproceso } from '../src/engine/postproceso.js';
import { guardarHecho, listarHechos } from '../src/db/repos/memoria.js';
import { guardarEco, listarEcos } from '../src/db/repos/eco.js';
import { sellarEfectos } from '../src/db/repos/efecto.js';
import { fijarTurnoActual } from '../src/db/repos/historia.js';
import { guardarTurno } from '../src/db/repos/turno.js';
import { aplicarEcosLlegados } from '../src/engine/ecos/llegada.js';
import { guardarRelacion, obtenerRelacion } from '../src/db/repos/hilo.js';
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
  reaccion: 'baja', naturaleza: 'recelo', romantico: false, minutosDeViaje: 0,
};
const propuestaMala = { ...propuestaBuena, desde: 'mira' };

async function sembrarHecho() {
  await guardarTurno(db, {
    id: 't-origen', historiaId: HISTORIA_ID, padreId: TURNO_RAIZ, indice: 1, entradaJugador: '',
    prosa: '', decisionDirector: null, notaDelJugador: null, coste: null, escenaId: null,
    sugerencias: [], memoria: 'ok', lugarFinal: null, creadoEn: new Date().toISOString(),
  });
  await vinculoCercano();
  await guardarHecho(db, {
    id: 'h1', historiaId: HISTORIA_ID, turnoOrigenId: 't-origen', texto: 'Dejó marcado a Orso', cita: null,
    importancia: 3, anclado: false, superadoPor: null, entidades: [],
    testigos: ['kaede', JUGADOR], alcance: 'reservado', ecosRevisado: false,
    creadoEn: new Date().toISOString(),
  });
}

function opciones(proveedor: ProveedorSimulado, extra: Partial<OpcionesPostproceso> = {}): OpcionesPostproceso {
  return {
    db, proveedor, historiaId: HISTORIA_ID, turnoId: 't-actual', indice: 2,
    entrada: {} as never, decision: {} as never, prosa: '', minutosTranscurridos: 5,
    proposito: '', escenaCerrada: 'esc', minutoActual: 100, turnosEnEscena: 1, escenaNueva: false, presentados: 0, ...extra,
  };
}

async function vinculoCercano() {
  for (const id of ['kaede', 'orso']) {
    await guardarCabecera(db, {
      historiaId: HISTORIA_ID, personajeId: id, titulo: '', afiliacion: '', estado: 'entero',
      dinero: 0, conocimiento: 0, estadoVerificado: true,
    });
  }
  await guardarRelacion(db, {
    id: 'rel-ko', historiaId: HISTORIA_ID, deId: 'kaede', aId: 'orso', naturaleza: 'amistad',
    intensidad: 70, notaReciente: '', ultimoCambio: null, ultimaDireccion: null, observada: false, porRumor: false, tipo: 'otro',
  });
}

async function turnoActual() {
  await guardarTurno(db, {
    id: 't-actual', historiaId: HISTORIA_ID, padreId: TURNO_RAIZ, indice: 2, entradaJugador: '',
    prosa: '', decisionDirector: null, notaDelJugador: null, coste: null, escenaId: null,
    sugerencias: [], memoria: 'ok', lugarFinal: null, creadoEn: new Date().toISOString(),
  });
}

describe('pasadaDeEcos', () => {
  it('sin hechos pendientes no llama al modelo', async () => {
    let llamadas = 0;
    const p = new ProveedorSimulado({ alProponerEcos: () => { llamadas++; return { ecos: [] }; } });
    await turnoActual();
    expect(await pasadaDeEcos(opciones(p), { paso: 'rumores' })).toEqual({ guardados: 0, descartes: [] });
    expect(llamadas).toBe(0);
  });

  it('guarda el eco válido, descarta el inválido y marca el hecho revisado', async () => {
    await sembrarHecho();
    await turnoActual();
    const p = new ProveedorSimulado({ alProponerEcos: () => ({ ecos: [propuestaBuena, propuestaMala] }) });
    const r = await pasadaDeEcos(opciones(p), { paso: 'rumores' });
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

  it('una propuesta sin romantico no valida contra el esquema: no se guarda y el turno sigue', async () => {
    await sembrarHecho();
    await turnoActual();
    const { romantico: _omitido, ...sinMarca } = propuestaBuena;
    const p = new ProveedorSimulado({ alProponerEcos: () => ({ ecos: [sinMarca] }) });
    const espia = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(await pasadaDeEcos(opciones(p), { paso: 'rumores' })).toEqual({ guardados: 0, descartes: [] });
    expect(await listarEcos(db, HISTORIA_ID)).toHaveLength(0);
    espia.mockRestore();
  });

  it('un rumor romántico con un menor implicado no se guarda', async () => {
    await sembrarHecho();
    await turnoActual();
    await db.query(`UPDATE personaje SET fijos = jsonb_set(fijos::jsonb, '{menor}', 'true') WHERE id = 'orso'`);
    const p = new ProveedorSimulado({ alProponerEcos: () => ({ ecos: [{ ...propuestaBuena, romantico: true }] }) });
    const r = await pasadaDeEcos(opciones(p), { paso: 'rumores' });
    expect(r.guardados).toBe(0);
    expect(r.descartes.join(' ')).toContain('guardia de menores');
    expect(await listarEcos(db, HISTORIA_ID)).toHaveLength(0);
  });

  it('si el modelo falla, no lanza y el hecho se reintenta', async () => {
    await sembrarHecho();
    await turnoActual();
    const p = new ProveedorSimulado({ alProponerEcos: () => { throw new Error('caído'); } });
    const espia = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(await pasadaDeEcos(opciones(p), { paso: 'rumores' })).toEqual({ guardados: 0, descartes: [] });
    const h = (await listarHechos(db, HISTORIA_ID)).find((x) => x.id === 'h1')!;
    expect(h.ecosRevisado).toBe(false);
    espia.mockRestore();
  });

  it('no ofrece hechos superados', async () => {
    await sembrarHecho();
    await turnoActual();
    await db.query(`UPDATE hecho SET superado_por = 'otro' WHERE id = 'h1'`);
    let llamadas = 0;
    const p = new ProveedorSimulado({ alProponerEcos: () => { llamadas++; return { ecos: [] }; } });
    await pasadaDeEcos(opciones(p), { paso: 'rumores' });
    expect(llamadas).toBe(0);
  });

  describe('segundos saltos', () => {
    async function conEcoAplicado(alcance: 'publico' | 'reservado', conSegundo: boolean) {
      await sembrarHecho();
      await turnoActual();
      await db.query(`UPDATE hecho SET alcance = $1, ecos_revisado = true WHERE id = 'h1'`, [alcance]);
      const base = {
        historiaId: HISTORIA_ID, hechoId: 'h1', turnoOrigenId: 't-origen', version: 'v', fiel: true,
        motivo: '', tipoMotivo: 'chisme' as const, medio: 'habladurías', reaccion: 'baja' as const,
        naturaleza: 'n', llegaEn: 10, aplicado: true, alJugadorEn: null, alJugadorMedio: null, alJugadorQuien: null,
      };
      await guardarEco(db, { ...base, id: 'e1', desde: MULTITUD, hacia: 'orso', salto: 1 });
      if (conSegundo) await guardarEco(db, { ...base, id: 'e2', desde: 'orso', hacia: 'mira', salto: 2, aplicado: false });
    }
    const contar = () => {
      const c = { n: 0 };
      return { c, p: new ProveedorSimulado({ alProponerEcos: () => { c.n++; return { ecos: [] }; } }) };
    };

    it('hecho reservado con eco aplicado: sin llamadas', async () => {
      await conEcoAplicado('reservado', false);
      const { c, p } = contar();
      await pasadaDeEcos(opciones(p), { paso: 'rumores' });
      expect(c.n).toBe(0);
    });
    it('hecho público que ya tiene segundo salto: sin llamadas', async () => {
      await conEcoAplicado('publico', true);
      const { c, p } = contar();
      await pasadaDeEcos(opciones(p), { paso: 'rumores' });
      expect(c.n).toBe(0);
    });
    it('un eco llegado hace más de 48 h ya no da segundo salto: sin llamadas', async () => {
      await conEcoAplicado('publico', false);
      const { c, p } = contar();
      // llegó en el minuto 10; 49 h después
      await pasadaDeEcos(opciones(p, { minutoActual: 10 + 49 * 60 }), { paso: 'rumores' });
      expect(c.n).toBe(0);
    });
    it('con diez candidatos al segundo salto, el mensaje lista los ocho más recientes', async () => {
      await conEcoAplicado('publico', false);
      await db.query(`DELETE FROM eco`);
      for (let i = 1; i <= 10; i++) {
        await guardarEco(db, {
          id: `c${i}`, historiaId: HISTORIA_ID, hechoId: 'h1', turnoOrigenId: 't-origen', desde: MULTITUD,
          hacia: `oyente${i}`, salto: 1, version: `V${i}`, fiel: true, motivo: '', tipoMotivo: 'chisme',
          medio: 'habladurías', reaccion: 'baja', naturaleza: 'n', llegaEn: i, aplicado: true,
          alJugadorEn: null, alJugadorMedio: null, alJugadorQuien: null,
        });
      }
      let usuario = '';
      const p = new ProveedorSimulado({ alProponerEcos: (o) => { usuario = o.usuario; return { ecos: [] }; } });
      await pasadaDeEcos(opciones(p), { paso: 'rumores' });
      const listados = [...usuario.matchAll(/→oyente(\d+):/g)].map((m) => Number(m[1])).sort((a, b) => a - b);
      expect(listados).toEqual([3, 4, 5, 6, 7, 8, 9, 10]);
    });
    it('hecho público sin segundo salto: una llamada', async () => {
      await conEcoAplicado('publico', false);
      const { c, p } = contar();
      await pasadaDeEcos(opciones(p), { paso: 'rumores' });
      expect(c.n).toBe(1);
    });
  });
});

describe('lo íntimo con relaciones reales', () => {
  it('desde quien aprecia al protagonista se descarta; desde quien le recela, se acepta', async () => {
    await guardarTurno(db, {
      id: 't-origen', historiaId: HISTORIA_ID, padreId: TURNO_RAIZ, indice: 1, entradaJugador: '',
      prosa: '', decisionDirector: null, notaDelJugador: null, coste: null, escenaId: null,
      sugerencias: [], memoria: 'ok', lugarFinal: null, creadoEn: new Date().toISOString(),
    });
    await turnoActual();
    await guardarPersonaje(db, personajeDePrueba('valentina', 'Valentina'));
    await guardarPersonaje(db, personajeDePrueba('brenna', 'Brenna'));
    for (const id of ['valentina', 'brenna', 'orso']) {
      await guardarCabecera(db, {
        historiaId: HISTORIA_ID, personajeId: id, titulo: '', afiliacion: '', estado: 'entero',
        dinero: 0, conocimiento: 0, estadoVerificado: true,
      });
    }
    const rel = (id: string, deId: string, aId: string, intensidad: number) => guardarRelacion(db, {
      id, historiaId: HISTORIA_ID, deId, aId, naturaleza: 'x', intensidad, notaReciente: '',
      ultimoCambio: null, ultimaDireccion: null, observada: false, porRumor: false, tipo: 'otro',
    });
    await rel('r-vj', 'valentina', JUGADOR, 62);
    await rel('r-bj', 'brenna', JUGADOR, 30);
    await rel('r-vo', 'valentina', 'orso', 70);
    await rel('r-bo', 'brenna', 'orso', 70);
    await guardarHecho(db, {
      id: 'h-int', historiaId: HISTORIA_ID, turnoOrigenId: 't-origen', texto: 'Confesó su miedo', cita: null,
      importancia: 4, anclado: false, superadoPor: null, entidades: [],
      testigos: ['valentina', 'brenna', JUGADOR], alcance: 'intimo', ecosRevisado: false,
      creadoEn: new Date().toISOString(),
    });
    const intima = {
      hechoId: 'h-int', hacia: 'orso', salto: 1, version: 'Confesó su miedo', fiel: true,
      motivo: 'quiere hundirlo ante todos', tipoMotivo: 'traicion', medio: 'una nota',
      reaccion: 'baja', naturaleza: 'lo cree débil', romantico: false, minutosDeViaje: 0,
    };
    const p = new ProveedorSimulado({
      alProponerEcos: () => ({ ecos: [{ ...intima, desde: 'valentina' }, { ...intima, desde: 'brenna' }] }),
    });
    const r = await pasadaDeEcos(opciones(p), { paso: 'rumores' });
    expect(r.guardados).toBe(1);
    expect(r.descartes.some((d) => d.includes('valentina') && d.includes('aprecia al protagonista'))).toBe(true);
    expect((await listarEcos(db, HISTORIA_ID)).map((e) => e.desde)).toEqual(['brenna']);
  });
});

describe('el prompt', () => {
  it('lleva las guardas de contenido', () => {
    expect(SISTEMA_ECOS.replace(/\s+/g, ' ')).toContain('márcala con romantico: true; nunca puede implicar a un menor');
    expect(SISTEMA_ECOS).toContain('nunca un secreto');
    expect(SISTEMA_ECOS.replace(/\s+/g, ' ')).toContain('Nunca describas a un menor en registro romántico o sexual.');
  });

  it('lleva las reglas del mundo al mensaje', async () => {
    await sembrarHecho();
    await turnoActual();
    let usuario = '';
    const p = new ProveedorSimulado({ alProponerEcos: (o) => { usuario = o.usuario; return { ecos: [] }; } });
    await pasadaDeEcos(opciones(p), { paso: 'rumores' });
    expect(usuario).toContain('# Reglas del mundo');
    expect(usuario).toContain('- El tren nunca se detiene.');
  });
});

describe('el disparo desde postprocesar', () => {
  it.each([[7, 0], [8, 1]])('con %i turnos en la escena hace %i llamadas', async (turnos, esperadas) => {
    await sembrarHecho();
    await turnoActual();
    let llamadas = 0;
    const p = new ProveedorSimulado({
      alGenerarFicha: () => ({ titulo: '', afiliacion: '', estado: 'entero', talentos: [], atributos: [], habilidades: [], objetos: [], dinero: 0, relacionContigo: { intensidad: 20, naturaleza: 'cordial' } }),
      alProponerEcos: () => { llamadas++; return { ecos: [] }; },
    });
    await postprocesar(opciones(p, {
      escenaCerrada: null,
      turnosEnEscena: turnos,
      entrada: { elenco: [], entradaJugador: '', historia: { nombreJugador: 'Tú', momento: 'D1' }, memoriasCandidatas: [], ecos: [] } as never,
      decision: decisionDeEmergencia([]),
    }));
    expect(llamadas).toBe(esperadas);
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
      id: 'h1', historiaId: HISTORIA_ID, turnoOrigenId: TURNO_RAIZ, texto: 'Dejó marcado a Orso', cita: null,
      importancia: 3, anclado: false, superadoPor: null, entidades: [],
      testigos: ['kaede', JUGADOR], alcance: 'reservado', ecosRevisado: false,
      creadoEn: new Date().toISOString(),
    });
  }
});

describe('la llegada de los ecos', () => {
  const ecoBase = {
    id: 'e-llega', historiaId: HISTORIA_ID, hechoId: 'h1', turnoOrigenId: 't-origen', desde: 'kaede',
    hacia: 'mira', salto: 1 as const, version: 'Acusaste al revisor', fiel: true, motivo: '',
    tipoMotivo: 'chisme' as const, medio: 'habladurías', reaccion: 'baja' as const,
    naturaleza: 'te cree imprudente', llegaEn: 500, aplicado: false, alJugadorEn: null, alJugadorMedio: null, alJugadorQuien: null,
  };

  it('no llega antes de su minuto', async () => {
    await sembrarHecho();
    await turnoActual();
    await guardarEco(db, ecoBase);
    expect(await aplicarEcosLlegados(db, HISTORIA_ID, 't-actual', 2, 499)).toBe(0);
    expect(await obtenerRelacion(db, HISTORIA_ID, 'mira', JUGADOR)).toBeNull();
    expect((await listarEcos(db, HISTORIA_ID))[0]!.aplicado).toBe(false);
  });

  it('al llegar mueve solo la intensidad, sin enseñar el rumor, y rebobinar lo deshace', async () => {
    await sembrarHecho();
    await turnoActual();
    await guardarEco(db, ecoBase);
    expect(await aplicarEcosLlegados(db, HISTORIA_ID, 't-actual', 2, 500)).toBe(1);
    const rel = (await obtenerRelacion(db, HISTORIA_ID, 'mira', JUGADOR))!;
    expect(rel.intensidad).toBe(48);
    expect(rel.naturaleza).toBe('desconocido');
    expect(rel.notaReciente).toBe('');
    expect(rel.ultimoCambio).toBeNull();
    expect(rel.ultimaDireccion).toBeNull();
    expect(rel.observada).toBe(false);
    expect((await listarEcos(db, HISTORIA_ID))[0]!.aplicado).toBe(true);

    await sellarEfectos(db, 't-actual');
    await fijarTurnoActual(db, HISTORIA_ID, 't-actual');
    await rebobinar(db, HISTORIA_ID, 't-actual');
    expect((await listarEcos(db, HISTORIA_ID))[0]!.aplicado).toBe(false);
    expect(await obtenerRelacion(db, HISTORIA_ID, 'mira', JUGADOR)).toBeNull();
  });

  it('respeta naturaleza, nota y flecha de una relación existente', async () => {
    await sembrarHecho();
    await turnoActual();
    await guardarRelacion(db, {
      id: 'rel-mj', historiaId: HISTORIA_ID, deId: 'mira', aId: JUGADOR, naturaleza: 'aliada',
      intensidad: 60, notaReciente: 'Te cubrió', ultimoCambio: 1, ultimaDireccion: 'sube', observada: true, porRumor: false, tipo: 'otro',
    });
    await guardarEco(db, ecoBase);
    await aplicarEcosLlegados(db, HISTORIA_ID, 't-actual', 2, 600);
    const rel = (await obtenerRelacion(db, HISTORIA_ID, 'mira', JUGADOR))!;
    expect(rel).toMatchObject({ naturaleza: 'aliada', notaReciente: 'Te cubrió', ultimoCambio: 1, ultimaDireccion: 'sube', observada: true });
    expect(rel.intensidad).toBeLessThan(60);
  });
});

describe('los ecos que llegan a la prosa', () => {
  const eco = {
    id: 'e-prosa', historiaId: HISTORIA_ID, hechoId: 'h1', turnoOrigenId: 't-origen', desde: 'kaede',
    hacia: 'orso', salto: 1 as const, version: 'Dejaste marcado a Orso', fiel: true, motivo: '',
    tipoMotivo: 'chisme' as const, medio: 'habladurías', reaccion: 'baja' as const,
    naturaleza: 'imprudente', llegaEn: 50, aplicado: true, alJugadorEn: null, alJugadorMedio: null, alJugadorQuien: null,
  };
  const extraccionVacia = { hechos: [], estados: [], siguientePasoDelHilo: null };
  const fichaNeutra = {
    titulo: '', afiliacion: '', estado: 'entero', talentos: [], atributos: [],
    habilidades: [], objetos: [], dinero: 0, relacionContigo: { intensidad: 20, naturaleza: 'cordial' },
  };

  // Lo justo para que el prompt del extractor se monte: si lanza, cae al respaldo y la prueba no ve nada.
  const entradaMinima = {
    elenco: [], entradaJugador: '', historia: { nombreJugador: 'Tú', momento: 'D1' },
    memoriasCandidatas: [], ecos: [],
  } as never;

  async function correr(extra: Partial<OpcionesPostproceso>, extraccion: object = extraccionVacia) {
    const p = new ProveedorSimulado({ alGenerarFicha: () => fichaNeutra, alProponerEcos: () => ({ ecos: [] }) });
    p.encolarJson(extraccion);
    await postprocesar(opciones(p, { escenaCerrada: null, turnosEnEscena: 1, indice: 7, entrada: entradaMinima, decision: decisionDeEmergencia([]), ...extra }));
  }

  it('una decision con ecoAlJugador valido marca el eco con el indice del turno', async () => {
    await sembrarHecho();
    await turnoActual();
    await guardarEco(db, eco);
    await correr({ decision: { ...decisionDeEmergencia([]), ecoAlJugador: { ecoId: 'e-prosa', medio: 'una nota' } } });
    const e = (await listarEcos(db, HISTORIA_ID))[0]!;
    expect(e.alJugadorEn).toBe(7);
    // Por una nota: se guarda el medio, y nadie como mensajero (ni su origen).
    expect(e.alJugadorMedio).toBe('una nota');
    expect(e.alJugadorQuien).toBeNull();
  });

  it('una extraccion con ecosMencionados tambien lo marca', async () => {
    await sembrarHecho();
    await turnoActual();
    await guardarEco(db, eco);
    // Orso, que lo oyó, está en escena: te lo dice en persona.
    await correr({ decision: decisionDeEmergencia(['orso']) }, { ...extraccionVacia, ecosMencionados: ['e-prosa'] });
    const e = (await listarEcos(db, HISTORIA_ID))[0]!;
    expect(e.alJugadorEn).toBe(7);
    expect(e.alJugadorMedio).toBe('en persona');
    expect(e.alJugadorQuien).toBe('orso');
  });

  it('un id mencionado que no estaba en lo que saben los presentes no se marca', async () => {
    await sembrarHecho();
    await turnoActual();
    // Orso lo sabe, pero no está en escena: la prosa no pudo enseñarlo.
    await guardarEco(db, eco);
    await correr({ decision: decisionDeEmergencia(['kaede']) }, { ...extraccionVacia, ecosMencionados: ['e-prosa'] });
    expect((await listarEcos(db, HISTORIA_ID))[0]!.alJugadorEn).toBeNull();
  });

  it('un id que no existe no hace nada', async () => {
    await sembrarHecho();
    await turnoActual();
    await guardarEco(db, eco);
    await correr(
      { decision: { ...decisionDeEmergencia([]), ecoAlJugador: { ecoId: 'inventado', medio: 'x' } } },
      { ...extraccionVacia, ecosMencionados: ['tampoco'] },
    );
    expect((await listarEcos(db, HISTORIA_ID))[0]!.alJugadorEn).toBeNull();
  });

  it('un eco aun no aplicado o ya entregado no se toca', async () => {
    await sembrarHecho();
    await turnoActual();
    await guardarEco(db, { ...eco, id: 'e-pend', hacia: 'mira', aplicado: false, llegaEn: 9999 });
    await guardarEco(db, { ...eco, id: 'e-ya', alJugadorEn: 3 });
    await correr({ decision: decisionDeEmergencia(['orso', 'mira']) }, { ...extraccionVacia, ecosMencionados: ['e-pend', 'e-ya'] });
    const por = new Map((await listarEcos(db, HISTORIA_ID)).map((e) => [e.id, e]));
    expect(por.get('e-pend')!.alJugadorEn).toBeNull();
    expect(por.get('e-ya')!.alJugadorEn).toBe(3);
  });
});

describe('el extractor y los ecos', () => {
  it('lista lo que saben los presentes y pide ecosMencionados', () => {
    const entrada = {
      elenco: [{ personajeId: 'kaede', nombre: 'Kaede' }, { personajeId: 'orso', nombre: 'Orso' }],
      entradaJugador: '', historia: { nombreJugador: 'Tú', momento: 'D1' }, memoriasCandidatas: [], ecos: [],
    } as never;
    const saben = [
      { id: 'e1', hacia: 'kaede', version: 'Mientes' },
      { id: 'e2', hacia: 'orso', version: 'Otra cosa' },
    ];
    const m = mensajeExtractor({ entrada, decision: decisionDeEmergencia(['kaede']), prosa: 'p', enEscena: ['kaede'], ejes: [], saben, reparto: new Map(), conocidos: { nombrables: [], conocidos: new Set(), historiaId: 'h1' } });
    expect(m).toContain('[e1] Kaede oyó: Mientes');
    expect(m).not.toContain('[e2]');
    expect(bloqueEstableExtractor()).toContain('ecosMencionados');
  });

  it('aclara que el alcance es solo de lo que hizo el protagonista', () => {
    const entrada = {
      elenco: [{ personajeId: 'kaede', nombre: 'Kaede' }],
      entradaJugador: '', historia: { nombreJugador: 'Tú', momento: 'D1' }, memoriasCandidatas: [], ecos: [],
    } as never;
    const m = mensajeExtractor({ entrada, decision: decisionDeEmergencia(['kaede']), prosa: 'p', enEscena: ['kaede'], ejes: [], saben: [], reparto: new Map(), conocidos: { nombrables: [], conocidos: new Set(), historiaId: 'h1' } }).replace(/\s+/g, ' ');
    expect(m).not.toContain('El alcance es solo');
    const b = bloqueEstableExtractor().replace(/\s+/g, ' ');
    expect(b).toContain('El alcance es solo para lo que HIZO el protagonista');
    expect(b).toContain("lleva 'ninguno'");
    expect(b).toContain('un mostrador, una taberna, un pasillo) no es íntimo');
  });

  it('el prompt de ecos no admite desahogarse como motivo para romper un secreto', () => {
    const s = SISTEMA_ECOS.replace(/\s+/g, ' ');
    expect(s).toContain('Desahogarse, preocuparse o no poder con el peso');
    expect(s).toContain('NO son motivos para romperlo');
  });
});
