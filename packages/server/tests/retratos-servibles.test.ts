import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { RetratosMundo } from '@umbral/shared';
import type { Db } from '../src/db/client.js';
import { guardarMundo } from '../src/db/repos/mundo.js';
import { crearHistoria } from '../src/db/repos/historia.js';
import { guardarPersonaje } from '../src/db/repos/personaje.js';
import { carpetaDe, escribirManifiesto, hashAncla, type CarpetasRetratos } from '../src/engine/retratos/almacen.js';
import { carpetaServible, variantesServibles } from '../src/engine/retratos/servibles.js';
import { fijosDePrueba, historiaDePrueba, MUNDO_ID, mundoDePrueba, personajeDePrueba, sembrar } from './ayuda.js';

const retratos: RetratosMundo = {
  fondoDia: 'dia', fondoNoche: 'noche',
  variantesPropias: [{ id: 'magia', prompt: 'm', pose: 'a-13.jpg', fondo: 'noche', soloEnCombate: false }],
};

let db: Db, historiaId: string, raiz: string, carpetas: CarpetasRetratos;
beforeEach(async () => {
  ({ db, historiaId } = await sembrar());
  raiz = await mkdtemp(join(tmpdir(), 'retratos-serv-'));
  carpetas = { raiz, partidas: join(raiz, 'partidas') };
  await guardarMundo(db, { ...mundoDePrueba(), retratos });
});
afterEach(async () => { await rm(raiz, { recursive: true, force: true }); });

async function manifiesto(carpeta: string, personajeId: string, aprobado: boolean, ids: string[] = []) {
  await escribirManifiesto(carpeta, {
    personajeId, rasgosFijados: '', hashAncla: hashAncla('x'), modelo: 'm', aprobado, creadoEn: '2026-12-12',
  });
  for (const id of ids) await writeFile(join(carpeta, `${id}.png`), 'png');
}

describe('carpetaServible', () => {
  it('personaje del mundo aprobado: da la carpeta y sus variantes con archivo', async () => {
    const c = carpetaDe(carpetas, MUNDO_ID, 'kaede', null);
    await manifiesto(c, 'kaede', true, ['neutral', 'alegria', 'magia']);
    await writeFile(join(c, 'suelto.png'), 'png'); // fuera del catálogo
    expect(await carpetaServible(db, carpetas, historiaId, 'kaede')).toBe(c);
    expect([...await variantesServibles(db, carpetas, historiaId, 'kaede')].sort()).toEqual(['alegria', 'magia', 'neutral']);
  });

  it('manifiesto del mundo sin aprobar: null y sin variantes', async () => {
    await manifiesto(carpetaDe(carpetas, MUNDO_ID, 'kaede', null), 'kaede', false, ['neutral']);
    expect(await carpetaServible(db, carpetas, historiaId, 'kaede')).toBeNull();
    expect((await variantesServibles(db, carpetas, historiaId, 'kaede')).size).toBe(0);
  });

  it('sin manifiesto: null', async () => {
    expect(await carpetaServible(db, carpetas, historiaId, 'kaede')).toBeNull();
  });

  it('menor: null aunque esté aprobado', async () => {
    await guardarPersonaje(db, { ...personajeDePrueba('nino', 'Niño'), fijos: fijosDePrueba(true) });
    await manifiesto(carpetaDe(carpetas, MUNDO_ID, 'nino', null), 'nino', true, ['neutral']);
    expect(await carpetaServible(db, carpetas, historiaId, 'nino')).toBeNull();
  });

  it('mundo sin retratos: null', async () => {
    await guardarMundo(db, { ...mundoDePrueba(), retratos: null });
    await manifiesto(carpetaDe(carpetas, MUNDO_ID, 'kaede', null), 'kaede', true, ['neutral']);
    expect(await carpetaServible(db, carpetas, historiaId, 'kaede')).toBeNull();
  });

  it('personaje inexistente: null', async () => {
    expect(await carpetaServible(db, carpetas, historiaId, 'nadie')).toBeNull();
  });

  it('nacido en partida con manifiesto sin aprobar: da la carpeta de la partida', async () => {
    await guardarPersonaje(db, { ...personajeDePrueba('nacido', 'Nacido'), historiaId });
    const c = carpetaDe(carpetas, MUNDO_ID, 'nacido', historiaId);
    await manifiesto(c, 'nacido', false, ['neutral']);
    expect(await carpetaServible(db, carpetas, historiaId, 'nacido')).toBe(c);
  });

  it('nacido en otra historia: null', async () => {
    await crearHistoria(db, { ...historiaDePrueba(), id: 'otra' });
    await guardarPersonaje(db, { ...personajeDePrueba('ajeno', 'Ajeno'), historiaId: 'otra' });
    await manifiesto(carpetaDe(carpetas, MUNDO_ID, 'ajeno', 'otra'), 'ajeno', true, ['neutral']);
    expect(await carpetaServible(db, carpetas, historiaId, 'ajeno')).toBeNull();
  });
});
