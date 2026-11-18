import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { DecisionDirector } from '@umbral/shared';
import type { Db } from '../src/db/client.js';
import { HISTORIA_ID, sembrar } from './ayuda.js';
import { ProveedorSimulado } from '../src/llm/simulado.js';
import { ConReintentos } from '../src/llm/index.js';
import { ConRegistro } from '../src/llm/con-registro.js';
import { abrirHistoria, jugarTurnoCompleto } from '../src/engine/turno.js';
import { obtenerTurno } from '../src/db/repos/turno.js';
import { listarHechos } from '../src/db/repos/memoria.js';
import { listarLlamadas } from '../src/db/repos/llamada.js';
import { EXTRACCION_VACIA, esExtraccionVacia } from '../src/engine/postproceso.js';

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
  ofertaDeSalto: null, ecoAlJugador: null,
});
const conHecho = (texto: string) => ({
  ...EXTRACCION_VACIA,
  hechos: [{ texto, importancia: 3, anclado: false, entidades: ['kaede'], alcance: 'ninguno' }],
});
const MALA = { hechos: 'esto no valida' };

function proveedor(guion: unknown[]) {
  return new ConReintentos(new ConRegistro(new ProveedorSimulado({ guionJson: guion }), db));
}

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
          guionTexto: ['palabra '.repeat(200)],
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
