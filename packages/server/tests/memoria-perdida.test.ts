import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { DecisionDirector } from '@umbral/shared';
import type { Db } from '../src/db/client.js';
import { HISTORIA_ID, sembrar } from './ayuda.js';
import { ProveedorSimulado } from '../src/llm/simulado.js';
import { ConReintentos } from '../src/llm/index.js';
import { ConRegistro } from '../src/llm/con-registro.js';
import { abrirHistoria, esperarPostproceso, jugarTurno, jugarTurnoCompleto } from '../src/engine/turno.js';
import { activarTurno, rebobinar } from '../src/engine/rebobinado.js';
import { obtenerTurno } from '../src/db/repos/turno.js';
import { listarHechos } from '../src/db/repos/memoria.js';
import { listarLlamadas } from '../src/db/repos/llamada.js';
import { EXTRACCION_VACIA, esExtraccionVacia } from '../src/engine/postproceso.js';
import { bloqueEstableExtractor } from '../src/engine/prompts/extractor.js';
import type { OpcionesJson, ProveedorModelo } from '../src/llm/provider.js';

let db: Db;
beforeEach(async () => {
  ({ db } = await sembrar());
  await abrirHistoria(db, HISTORIA_ID, 'Despiertas.');
});
afterEach(async () => {
  await db.cerrar();
});

const decision = (): DecisionDirector => ({
  enEscena: [{ personajeId: 'kaede', motivo: 'sigue' }], entran: [], salen: [], memoriasUsadas: [],
  hiloQueAvanza: null, compas: 'tension', reacciones: [], relacionesDelHilo: [], formativo: [],
  personajeNuevoNecesario: null, notaParaNarrador: 'Breve.',
  escena: { accion: 'continua', salto: null, nueva: null }, avance: 'breve', clima: null,
  ofertaDeSalto: null, ecoAlJugador: null, presenta: [],
});
/** La prosa que narra el simulado: cada hecho guionado se cita con una de sus frases. */
const PROSA = 'Kaede esconde la carta. Kaede tose. Kaede ríe.';
const conHecho = (texto: string) => ({
  ...EXTRACCION_VACIA,
  hechos: [{ texto, cita: texto, importancia: 3, anclado: false, entidades: ['kaede'], alcance: 'ninguno' }],
});
const MALA = { hechos: 'esto no valida' };

function proveedor(guion: unknown[]) {
  return new ConReintentos(new ConRegistro(new ProveedorSimulado({ guionJson: guion, alGenerarTexto: () => PROSA }), db));
}

describe('la llamada del extractor', () => {
  it('lleva las instrucciones fijas en bloqueCacheado y no en el mensaje', async () => {
    const simulado = new ProveedorSimulado({ guionJson: [decision(), EXTRACCION_VACIA, EXTRACCION_VACIA] });
    const capturadas: OpcionesJson<unknown>[] = [];
    const espia: ProveedorModelo = {
      generarStream: (o) => simulado.generarStream(o),
      generarJson: (o) => {
        capturadas.push(o as OpcionesJson<unknown>);
        return simulado.generarJson(o);
      },
    } as ProveedorModelo;
    await jugarTurnoCompleto({ db, proveedor: espia, historiaId: HISTORIA_ID, entradaJugador: 'Miro' });
    const extractor = capturadas.filter((o) => o.etiqueta?.paso === 'extractor');
    expect(extractor.length).toBeGreaterThan(0);
    for (const o of extractor) {
      expect(o.bloqueCacheado).toBeTruthy();
      expect(o.bloqueCacheado).toBe(bloqueEstableExtractor());
      expect(o.usuario).not.toContain('# Tu trabajo');
    }
  });
});

describe('esExtraccionVacia', () => {
  const larga = 'palabra '.repeat(151);
  it('vacía en un pasaje de más de 150 palabras', () => {
    expect(esExtraccionVacia(EXTRACCION_VACIA, larga)).toBe(true);
  });
  it('no vacía en un pasaje corto', () => {
    expect(esExtraccionVacia(EXTRACCION_VACIA, 'palabra '.repeat(150))).toBe(false);
  });
  it('no vacía si trae un hecho o una relación', () => {
    expect(esExtraccionVacia(conHecho('x') as never, larga)).toBe(false);
  });
});

describe('memoria del turno', () => {
  it('falla la original y la repetición: perdida, con log y sin hechos', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const p = proveedor([decision(), MALA, MALA, MALA, MALA]);
    const turno = await jugarTurnoCompleto({ db, proveedor: p, historiaId: HISTORIA_ID, entradaJugador: 'Miro' });
    expect((await obtenerTurno(db, turno.id))!.memoria).toBe('perdida');
    expect(error).toHaveBeenCalled();
    expect(await listarHechos(db, HISTORIA_ID)).toHaveLength(0);
    const extractor = (await listarLlamadas(db)).filter((f) => f.paso === 'extractor');
    expect(extractor.map((f) => [f.repeticion, f.intento])).toEqual([
      [false, 1], [false, 2], [true, 1], [true, 2],
    ]);
    // Las sugerencias corren una sola vez.
    expect((await listarLlamadas(db)).filter((f) => f.paso === 'sugerencias')).toHaveLength(1);
    error.mockRestore();
  });

  it('falla la original y acierta la repetición: ok y los hechos una sola vez', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const p = proveedor([decision(), MALA, MALA, conHecho('Kaede esconde la carta')]);
    const turno = await jugarTurnoCompleto({ db, proveedor: p, historiaId: HISTORIA_ID, entradaJugador: 'Miro' });
    expect((await obtenerTurno(db, turno.id))!.memoria).toBe('ok');
    expect((await listarHechos(db, HISTORIA_ID)).filter((h) => h.texto === 'Kaede esconde la carta')).toHaveLength(1);
    vi.restoreAllMocks();
  });

  it('una extracción vacía en un pasaje largo se repite', async () => {
    const p = new ConReintentos(
      new ConRegistro(
        new ProveedorSimulado({
          guionJson: [decision(), EXTRACCION_VACIA, conHecho('Kaede tose')],
          guionTexto: [`${PROSA} ${'palabra '.repeat(200)}`],
        }),
        db,
      ),
    );
    const turno = await jugarTurnoCompleto({ db, proveedor: p, historiaId: HISTORIA_ID, entradaJugador: 'Miro' });
    expect((await obtenerTurno(db, turno.id))!.memoria).toBe('ok');
    expect((await listarLlamadas(db)).filter((f) => f.paso === 'extractor' && f.repeticion)).toHaveLength(1);
  });

  it('el turno de apertura queda en ok', async () => {
    const { rows } = await db.query<{ memoria: string }>(`SELECT memoria FROM turno WHERE indice = 0 ORDER BY creado_en DESC LIMIT 1`);
    expect(rows[0]!.memoria).toBe('ok');
  });

  it('rebobinar el turno perdido funciona y deja regenerarlo', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { rebobinar } = await import('../src/engine/rebobinado.js');
    const p = proveedor([decision(), MALA, MALA, MALA, MALA, decision(), conHecho('Kaede ríe')]);
    const perdido = await jugarTurnoCompleto({ db, proveedor: p, historiaId: HISTORIA_ID, entradaJugador: 'Miro' });
    await rebobinar(db, HISTORIA_ID, perdido.id);
    const nuevo = await jugarTurnoCompleto({ db, proveedor: p, historiaId: HISTORIA_ID, entradaJugador: 'Miro' });
    expect((await obtenerTurno(db, nuevo.id))!.memoria).toBe('ok');
    vi.restoreAllMocks();
  });
});

/**
 * Un proveedor cuyo primer extractor espera a `soltar`, y el segundo Director
 * anota cuántos hechos ve. Se cuenta por paso: las sugerencias y las fichas
 * también pasan por generarJson.
 */
function proveedorConExtractorBloqueado(guion: unknown[]) {
  let soltar!: () => void;
  const bloqueo = new Promise<void>((r) => (soltar = r));
  const vistoPorDirector: number[] = [];
  const sim = new ProveedorSimulado({ guionJson: guion, alGenerarTexto: () => PROSA });
  const original = sim.generarJson.bind(sim);
  let extracciones = 0;
  let directores = 0;
  sim.generarJson = (async (o: Parameters<typeof original>[0]) => {
    if (o.etiqueta?.paso === 'extractor' && ++extracciones === 1) await bloqueo;
    if (o.etiqueta?.paso === 'director' && ++directores === 2) {
      vistoPorDirector.push((await listarHechos(db, HISTORIA_ID)).length);
    }
    return original(o);
  }) as typeof sim.generarJson;
  return { sim, soltar: () => soltar(), vistoPorDirector };
}

/** Lee un turno hasta 'fin' y abandona el generador: el post-proceso sigue. */
async function turnoHastaFin(sim: ProveedorSimulado, entrada: string) {
  const gen = jugarTurno({ db, proveedor: sim, historiaId: HISTORIA_ID, entradaJugador: entrada });
  for await (const e of gen) if (e.tipo === 'fin') return e.turno;
  throw new Error('el turno terminó sin emitir fin');
}

describe('sin turnos solapados', () => {
  it('un turno que empieza durante el post-proceso del anterior espera a que termine', async () => {
    const { sim, soltar, vistoPorDirector } = proveedorConExtractorBloqueado([
      decision(), conHecho('Kaede esconde la carta'), decision(), EXTRACCION_VACIA,
    ]);
    await turnoHastaFin(sim, 'Uno');

    const segundo = jugarTurnoCompleto({ db, proveedor: sim, historiaId: HISTORIA_ID, entradaJugador: 'Dos' });
    const temporizador = setTimeout(soltar, 50);
    await segundo;
    clearTimeout(temporizador);
    expect(vistoPorDirector[0]).toBeGreaterThan(0);
  });

  it('esperarPostproceso de una historia sin post-proceso se resuelve enseguida', async () => {
    await expect(esperarPostproceso('nadie')).resolves.toBeUndefined();
  });

  it('rebobinar espera al post-proceso en curso y deshace también sus hechos', async () => {
    const { sim, soltar } = proveedorConExtractorBloqueado([decision(), conHecho('Kaede esconde la carta')]);
    const turno = await turnoHastaFin(sim, 'Uno');

    let rebobinado = false;
    const rebobinando = esperarPostproceso(HISTORIA_ID)
      .then(() => rebobinar(db, HISTORIA_ID, turno.id))
      .then(() => { rebobinado = true; });
    await new Promise((r) => setTimeout(r, 30));
    expect(rebobinado).toBe(false);

    soltar();
    await rebobinando;
    expect(await listarHechos(db, HISTORIA_ID)).toHaveLength(0);
  });

  it('activarTurno termina después del post-proceso', async () => {
    const { sim, soltar } = proveedorConExtractorBloqueado([decision(), conHecho('Kaede esconde la carta')]);
    const turno = await turnoHastaFin(sim, 'Uno');

    let activado = false;
    const activando = esperarPostproceso(HISTORIA_ID)
      .then(() => activarTurno(db, HISTORIA_ID, turno.padreId!))
      .then(() => { activado = true; });
    await new Promise((r) => setTimeout(r, 30));
    expect(activado).toBe(false);

    soltar();
    await activando;
    expect(activado).toBe(true);
    expect(await listarHechos(db, HISTORIA_ID)).toHaveLength(0);
  });
});
