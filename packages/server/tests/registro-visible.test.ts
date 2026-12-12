/**
 * Lo que la ficha enseña. Conocer a alguien es un progreso más: con poco
 * conocimiento ves una impresión; con mucho, la letra exacta y la prueba.
 */

import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { JUGADOR } from '@umbral/shared';
import { tmpdir } from 'node:os';
import type { Db } from '../src/db/client.js';
import { HISTORIA_ID, sembrar } from './ayuda.js';
import { ProveedorSimulado } from '../src/llm/simulado.js';
import { asegurarFichas } from '../src/engine/fichas.js';
import { guardarCabecera, obtenerCabecera } from '../src/db/repos/registro.js';
import { hayNovedadEnRegistro, montarRegistro } from '../src/servicios/registro.js';
import { montarFichaPersonaje } from '../src/servicios/historia.js';
import { guardarRelacion } from '../src/db/repos/hilo.js';

let db: Db;

beforeEach(async () => {
  ({ db } = await sembrar());
  const proveedor = new ProveedorSimulado({
    alGenerarFicha: (o) => ({
      titulo: 'Alguien',
      afiliacion: '',
      estado: 'entero',
      talentos: [{ clave: 'mente', valor: 7 }],
      atributos: o.usuario.includes('el protagonista')
        ? [
            { clave: 'cuerpo', valor: 18, evidencia: '' },
            { clave: 'mente', valor: 31, evidencia: '' },
          ]
        : [
            { clave: 'cuerpo', valor: 73, evidencia: 'lo viste levantar el vagón' },
            { clave: 'mente', valor: 60, evidencia: '' },
            { clave: 'temple', valor: 55, evidencia: '' },
            { clave: 'trato', valor: 50, evidencia: '' },
          ],
      habilidades: [],
      objetos: [],
      dinero: 340,
      relacionContigo: { intensidad: 31, naturaleza: 'amable' },
    }),
  });
  await asegurarFichas({ db, proveedor, historiaId: HISTORIA_ID, etiqueta: { paso: 'fichas' } }, [JUGADOR, 'kaede', 'orso']);
});

afterEach(async () => {
  await db.cerrar();
});

async function conConocimiento(id: string, conocimiento: number) {
  const c = (await obtenerCabecera(db, HISTORIA_ID, id))!;
  await guardarCabecera(db, { ...c, conocimiento });
}

describe('la ficha propia', () => {
  it('es exacta: letra, cifra y talentos', async () => {
    const r = (await montarRegistro(db, HISTORIA_ID, JUGADOR))!;
    expect(r.propio).toBe(true);
    expect(r.atributos?.find((a) => a.nombre === 'Mente')).toMatchObject({
      letra: 'E+',
      valor: 31,
      aproximada: false,
    });
    expect(r.talentos?.find((t) => t.nombre === 'Mente')?.valor).toBe(7);
    expect(r.llevas).toContain('340 monedas');
  });

  it('lista cómo te ven los demás', async () => {
    const r = (await montarRegistro(db, HISTORIA_ID, JUGADOR))!;
    expect(r.relaciones.map((x) => x.personajeId).sort()).toEqual(['kaede', 'orso']);
    expect(r.relaciones[0]).toMatchObject({ intensidad: 31, nivel: 'Recelo', naturaleza: 'amable' });
  });

  it('dice cuántos te superan en lo tuyo mejor colocado', async () => {
    const r = (await montarRegistro(db, HISTORIA_ID, JUGADOR))!;
    expect(r.ranking).toMatch(/te superan|te supera|nadie te supera/);
  });
});

describe('la ficha ajena', () => {
  it('con poco conocimiento, solo una impresión', async () => {
    await conConocimiento('kaede', 10);
    const r = (await montarRegistro(db, HISTORIA_ID, 'kaede'))!;
    expect(r.atributos).toBeNull();
    expect(r.talentos).toBeNull();
    expect(r.impresion).toBe('Claramente por encima de ti');
    expect(r.ranking).toBeNull();
  });

  it('a medias, letras aproximadas sin cifra', async () => {
    await conConocimiento('kaede', 40);
    const r = (await montarRegistro(db, HISTORIA_ID, 'kaede'))!;
    expect(r.atributos?.find((a) => a.nombre === 'Cuerpo')).toMatchObject({
      letra: 'B',
      valor: null,
      aproximada: true,
      motivo: null,
    });
  });

  it('conociéndola bien, letra exacta y la prueba, pero nunca la cifra', async () => {
    await conConocimiento('kaede', 80);
    const r = (await montarRegistro(db, HISTORIA_ID, 'kaede'))!;
    // 73 cae en B (66-78): tercio central, sin signo.
    expect(r.atributos?.find((a) => a.nombre === 'Cuerpo')).toMatchObject({
      letra: 'B',
      valor: null,
      aproximada: false,
      motivo: 'lo viste levantar el vagón',
    });
  });

  it('dice cómo te ve, sin la cifra', async () => {
    const r = (await montarRegistro(db, HISTORIA_ID, 'kaede'))!;
    expect(r.contigo).toEqual({ nivel: 'Recelo', naturaleza: 'amable', cambio: null });
    expect(r.relaciones).toEqual([]);
  });

  it('sin ficha no hay registro', async () => {
    expect(await montarRegistro(db, HISTORIA_ID, 'mira')).toBeNull();
  });
});

describe('el punto de latón', () => {
  it('se enciende si algo tuyo cambió en ese turno', async () => {
    expect(await hayNovedadEnRegistro(db, HISTORIA_ID, 0)).toBe(false);
    await db.query(
      `UPDATE atributo SET ultimo_cambio = 3 WHERE personaje_id = $1 AND clave = 'mente'`,
      [JUGADOR],
    );
    expect(await hayNovedadEnRegistro(db, HISTORIA_ID, 3)).toBe(true);
    expect(await hayNovedadEnRegistro(db, HISTORIA_ID, 4)).toBe(false);
  });
});

function vinculo(deId: string, aId: string, intensidad: number, naturaleza: string) {
  return {
    id: `rel-${deId}-${aId}`,
    historiaId: HISTORIA_ID,
    deId,
    aId,
    tipo: 'otro' as const,
    naturaleza,
    intensidad,
    notaReciente: '',
    ultimoCambio: null,
    ultimaDireccion: null,
    observada: false, porRumor: false,
  };
}

describe('sus vínculos en la ficha', () => {
  it('enseña solo los vínculos observados, en palabras', async () => {
    await guardarRelacion(db, { ...vinculo('kaede', 'orso', 30, 'le debe una'), observada: true });
    await guardarRelacion(db, { ...vinculo('kaede', 'mira', 80, 'su secreto'), observada: false });
    const ficha = await montarFichaPersonaje(db, { raiz: tmpdir(), partidas: tmpdir() }, HISTORIA_ID, 'kaede');
    expect(ficha!.vinculos).toEqual([
      { nombre: 'Orso', nivel: 'Recelo', naturaleza: 'le debe una', cambio: null },
    ]);
    expect(JSON.stringify(ficha)).not.toContain('su secreto');
  });

  it('con conocimiento alto enseña también los sembrados', async () => {
    await guardarRelacion(db, { ...vinculo('kaede', 'mira', 80, 'su protegida'), observada: false });
    await conConocimiento('kaede', 70);
    const ficha = await montarFichaPersonaje(db, { raiz: tmpdir(), partidas: tmpdir() }, HISTORIA_ID, 'kaede');
    expect(ficha!.vinculos.map((v) => v.nombre)).toContain('Mira');
  });

  it('con conocimiento alto no enseña un vínculo no observado que se movió fuera de cámara', async () => {
    await guardarRelacion(db, {
      ...vinculo('kaede', 'mira', 80, 'traición secreta'),
      ultimoCambio: 2,
      ultimaDireccion: 'baja',
      observada: false, porRumor: false,
    });
    await conConocimiento('kaede', 70);
    const ficha = await montarFichaPersonaje(db, { raiz: tmpdir(), partidas: tmpdir() }, HISTORIA_ID, 'kaede');
    expect(ficha!.vinculos.map((v) => v.nombre)).not.toContain('Mira');
    expect(JSON.stringify(ficha)).not.toContain('traición secreta');
  });
});
