/**
 * Un turno mueve el registro, y rebobinar lo deshace sin dejar rastro.
 */

import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { JUGADOR, decisionDeEmergencia } from '@umbral/shared';
import type { Db } from '../src/db/client.js';
import { HISTORIA_ID, TURNO_RAIZ, sembrar } from './ayuda.js';
import { ProveedorSimulado } from '../src/llm/simulado.js';
import { abrirHistoria, jugarTurnoCompleto } from '../src/engine/turno.js';
import { rebobinar } from '../src/engine/rebobinado.js';
import { obtenerFicha } from '../src/db/repos/registro.js';
import { obtenerRelacion } from '../src/db/repos/hilo.js';
import { guardarHecho, listarHechos } from '../src/db/repos/memoria.js';
import { guardarEco, listarEcos } from '../src/db/repos/eco.js';
import { montarRegistro } from '../src/servicios/registro.js';

let db: Db;
let proveedor: ProveedorSimulado;

const fichaNeutra = {
  titulo: '',
  afiliacion: '',
  estado: 'entero',
  talentos: [],
  atributos: [],
  habilidades: [],
  objetos: [],
  dinero: 100,
  relacionContigo: { intensidad: 20, naturaleza: 'cordial' },
};

beforeEach(async () => {
  ({ db } = await sembrar());
  proveedor = new ProveedorSimulado({ alGenerarFicha: () => fichaNeutra });
  await abrirHistoria(db, HISTORIA_ID, 'Despiertas.');
});

afterEach(async () => {
  await db.cerrar();
});

const extraccionBase = { hechos: [], estados: [], siguientePasoDelHilo: null };

async function turno(extra: Record<string, unknown>, reparto: string[] = ['kaede']) {
  proveedor.encolarJson(decisionDeEmergencia(reparto));
  proveedor.encolarTexto('Kaede sostiene la puerta mientras tú empujas.');
  proveedor.encolarJson({ ...extraccionBase, ...extra });
  return jugarTurnoCompleto({
    db,
    proveedor,
    historiaId: HISTORIA_ID,
    entradaJugador: 'Empujo la puerta',
  });
}

const atributo = async (personajeId: string, clave: string) =>
  (await obtenerFicha(db, HISTORIA_ID, personajeId))!.atributos.find((a) => a.clave === clave)!;

describe('el registro durante un turno', () => {
  it('asegura la ficha del jugador y de quien está en escena', async () => {
    await turno({});
    expect(await obtenerFicha(db, HISTORIA_ID, JUGADOR)).not.toBeNull();
    expect(await obtenerFicha(db, HISTORIA_ID, 'kaede')).not.toBeNull();
  });

  it('un esfuerzo sube el atributo lo que dice la fórmula, con su motivo', async () => {
    await turno({
      esfuerzos: [{ personajeId: JUGADOR, clave: 'cuerpo', motivo: 'empujaste la puerta atascada' }],
    });
    const cuerpo = await atributo(JUGADOR, 'cuerpo');
    // Talento neutro 5 desde 10: 6 × 1 × 0,9^1,5 = 5,1 → 5.
    expect(cuerpo.valor).toBe(15);
    expect(cuerpo.evidencia).toBe('empujaste la puerta atascada');
    expect(cuerpo.ultimoCambio).toBe(1);
  });

  it('dos esfuerzos de la misma persona en un turno cuentan como uno', async () => {
    await turno({
      esfuerzos: [
        { personajeId: JUGADOR, clave: 'cuerpo', motivo: 'a' },
        { personajeId: JUGADOR, clave: 'mente', motivo: 'b' },
      ],
    });
    const f = (await obtenerFicha(db, HISTORIA_ID, JUGADOR))!;
    expect(f.atributos.filter((a) => a.ultimoCambio === 1)).toHaveLength(1);
  });

  it('nadie fuera de escena se mueve, ni un eje que el mundo no tiene', async () => {
    await turno({
      esfuerzos: [
        { personajeId: 'orso', clave: 'cuerpo', motivo: 'x' },
        { personajeId: JUGADOR, clave: 'vuelo', motivo: 'x' },
      ],
    });
    expect(await obtenerFicha(db, HISTORIA_ID, 'orso')).toBeNull();
    const f = (await obtenerFicha(db, HISTORIA_ID, JUGADOR))!;
    expect(f.atributos.every((a) => a.ultimoCambio === null)).toBe(true);
  });

  it('la relación se mueve con la fórmula y guarda dirección y motivo', async () => {
    await turno({
      relaciones: [
        { personajeId: 'kaede', direccion: 'sube', peso: 'normal', tipo: 'otro', naturaleza: 'te respeta', motivo: 'no la dejaste sola' },
      ],
    });
    const rel = await obtenerRelacion(db, HISTORIA_ID, 'kaede', JUGADOR);
    // Desde 20 subiendo: 4 × 4 × 0,2 × 0,8 = 2,56 → 3.
    expect(rel).toMatchObject({
      intensidad: 23,
      naturaleza: 'te respeta',
      ultimaDireccion: 'sube',
      ultimoCambio: 1,
      notaReciente: 'no la dejaste sola',
    });
  });

  it('un momento grave mueve la relación el doble', async () => {
    await turno({
      relaciones: [
        { personajeId: 'kaede', direccion: 'baja', peso: 'grave', tipo: 'otro', naturaleza: 'humillada', motivo: 'la acusaste delante de todos' },
      ],
    });
    const rel = await obtenerRelacion(db, HISTORIA_ID, 'kaede', JUGADOR);
    // Desde 20 bajando: 3 por la curva, doble por grave → 14.
    expect(rel?.intensidad).toBe(14);
  });

  it('un objeto ganado entra en la ficha y deja un hecho anclado', async () => {
    await turno({
      objetos: [
        { poseedorId: JUGADOR, nombre: 'Llave del vagón once', descripcion: 'oxidada', cantidad: 1, accion: 'gana' },
      ],
    });
    const f = (await obtenerFicha(db, HISTORIA_ID, JUGADOR))!;
    expect(f.objetos.map((o) => o.nombre)).toContain('Llave del vagón once');
    const hechos = await listarHechos(db, HISTORIA_ID);
    expect(hechos.some((h) => h.anclado && h.texto.includes('Llave del vagón once'))).toBe(true);
  });

  it('perder un objeto lo marca, no lo borra', async () => {
    await turno({
      objetos: [{ poseedorId: JUGADOR, nombre: 'Llave', descripcion: '', cantidad: 1, accion: 'gana' }],
    });
    await turno({
      objetos: [{ poseedorId: JUGADOR, nombre: 'llave', descripcion: '', cantidad: 1, accion: 'pierde' }],
    });
    expect((await obtenerFicha(db, HISTORIA_ID, JUGADOR))!.objetos).toHaveLength(0);
    const { rows } = await db.query(`SELECT * FROM objeto WHERE nombre = 'Llave'`);
    expect(rows).toHaveLength(1);
  });

  it('el dinero nunca baja de cero', async () => {
    await turno({ dinero: [{ personajeId: JUGADOR, cambio: -500, motivo: 'pagaste la multa' }] });
    expect((await obtenerFicha(db, HISTORIA_ID, JUGADOR))!.cabecera.dinero).toBe(0);
  });

  it('ver actuar a alguien sube lo que sabes de él', async () => {
    await turno({ conocido: [{ personajeId: 'kaede', motivo: 'la viste sostener la puerta' }] });
    expect((await obtenerFicha(db, HISTORIA_ID, 'kaede'))!.cabecera.conocimiento).toBeGreaterThan(0);
  });

  it('rebobinar deshace atributo, objeto, relación, dinero y conocimiento', async () => {
    await turno({});
    const antes = await obtenerFicha(db, HISTORIA_ID, JUGADOR);
    const relAntes = await obtenerRelacion(db, HISTORIA_ID, 'kaede', JUGADOR);
    const kaedeAntes = await obtenerFicha(db, HISTORIA_ID, 'kaede');

    const t = await turno({
      esfuerzos: [{ personajeId: JUGADOR, clave: 'cuerpo', motivo: 'empujaste' }],
      relaciones: [{ personajeId: 'kaede', direccion: 'baja', peso: 'normal', tipo: 'otro', naturaleza: 'molesta', motivo: 'la empujaste' }],
      objetos: [{ poseedorId: JUGADOR, nombre: 'Llave', descripcion: '', cantidad: 1, accion: 'gana' }],
      dinero: [{ personajeId: JUGADOR, cambio: -30, motivo: 'pagaste' }],
      conocido: [{ personajeId: 'kaede', motivo: 'la viste' }],
    });
    await rebobinar(db, HISTORIA_ID, t.id);

    expect(await obtenerFicha(db, HISTORIA_ID, JUGADOR)).toEqual(antes);
    expect(await obtenerRelacion(db, HISTORIA_ID, 'kaede', JUGADOR)).toEqual(relAntes);
    expect(await obtenerFicha(db, HISTORIA_ID, 'kaede')).toEqual(kaedeAntes);
  });
});

describe('vínculos entre personajes en escena', () => {
  it('lo que pasa entre dos presentes mueve su vínculo y queda observado', async () => {
    await turno({
      entreEllos: [{ deId: 'orso', aId: 'kaede', direccion: 'sube', tipo: 'otro', naturaleza: 'la respeta', motivo: 'le cubrió la espalda' }],
    }, ['kaede', 'orso']);
    const rel = await obtenerRelacion(db, HISTORIA_ID, 'orso', 'kaede');
    expect(rel).toMatchObject({ intensidad: 54, observada: true, ultimaDireccion: 'sube', notaReciente: 'le cubrió la espalda' });
  });

  it('ignora ausentes, al jugador, a uno mismo y lo que pasa de tres', async () => {
    await turno({
      entreEllos: [
        { deId: 'orso', aId: 'mira', direccion: 'baja', tipo: 'otro', naturaleza: 'x', motivo: 'x' },
        { deId: 'orso', aId: JUGADOR, direccion: 'baja', tipo: 'otro', naturaleza: 'x', motivo: 'x' },
        { deId: 'orso', aId: 'orso', direccion: 'baja', tipo: 'otro', naturaleza: 'x', motivo: 'x' },
        { deId: 'kaede', aId: 'orso', direccion: 'sube', tipo: 'otro', naturaleza: 'a', motivo: 'a' },
        { deId: 'kaede', aId: 'orso', direccion: 'baja', tipo: 'otro', naturaleza: 'b', motivo: 'b' },
      ],
    }, ['kaede', 'orso']);
    expect(await obtenerRelacion(db, HISTORIA_ID, 'orso', 'mira')).toBeNull();
    expect((await obtenerRelacion(db, HISTORIA_ID, 'kaede', 'orso'))!.naturaleza).toBe('a');
  });

  it('rebobinar deshace el vínculo', async () => {
    const t = await turno({
      entreEllos: [{ deId: 'orso', aId: 'kaede', direccion: 'baja', tipo: 'otro', naturaleza: 'molesto', motivo: 'le quitó el sitio' }],
    }, ['kaede', 'orso']);
    await rebobinar(db, HISTORIA_ID, t.id);
    expect(await obtenerRelacion(db, HISTORIA_ID, 'orso', 'kaede')).toBeNull();
  });
});

describe('relaciones nacidas de un rumor', () => {
  it('la ficha propia no enseña a quien solo te conoce de oídas, hasta que algo en escena lo toca', async () => {
    await turno({});
    await guardarHecho(db, {
      id: 'h-rumor', historiaId: HISTORIA_ID, turnoOrigenId: TURNO_RAIZ, texto: 'Empujaste la puerta', cita: null,
      importancia: 3, anclado: false, superadoPor: null, entidades: [], testigos: ['kaede', JUGADOR],
      alcance: 'publico', ecosRevisado: true, creadoEn: new Date().toISOString(),
    });
    await guardarEco(db, {
      id: 'e-rumor', historiaId: HISTORIA_ID, hechoId: 'h-rumor', turnoOrigenId: null, desde: 'kaede',
      hacia: 'orso', salto: 1, version: 'Empujaste la puerta', fiel: true, motivo: '', tipoMotivo: 'chisme',
      medio: 'habladurías', reaccion: 'baja', naturaleza: 'te cree brusco', llegaEn: 0, aplicado: false,
      alJugadorEn: null, alJugadorMedio: null, alJugadorQuien: null,
    });

    // Orso no está en escena: el rumor le llega y le crea una relación contigo.
    await turno({});
    expect((await listarEcos(db, HISTORIA_ID))[0]!.aplicado).toBe(true);
    const deOidas = (await obtenerRelacion(db, HISTORIA_ID, 'orso', JUGADOR))!;
    expect(deOidas.porRumor).toBe(true);
    const antes = (await montarRegistro(db, HISTORIA_ID, JUGADOR))!;
    expect(antes.relaciones.map((r) => r.personajeId)).toContain('kaede');
    expect(antes.relaciones.map((r) => r.personajeId)).not.toContain('orso');

    // En escena, Orso se mueve contigo: ya es trato, y la ficha lo enseña.
    await turno({
      relaciones: [{ personajeId: 'orso', direccion: 'sube', peso: 'normal', tipo: 'otro', naturaleza: 'curioso', motivo: 'le aguantaste la puerta' }],
    }, ['kaede', 'orso']);
    expect((await obtenerRelacion(db, HISTORIA_ID, 'orso', JUGADOR))!.porRumor).toBe(false);
    const despues = (await montarRegistro(db, HISTORIA_ID, JUGADOR))!;
    expect(despues.relaciones.map((r) => r.personajeId)).toContain('orso');
  });
});
