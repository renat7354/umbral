import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import sharp from 'sharp';
import {
  carpetaDe, carpetasRetratos, escribirManifiesto, hashAncla, leerManifiesto, montarLamina, recortarCara, rutaImagen,
  type Manifiesto,
} from '../src/engine/retratos/almacen.js';

let dir: string;
beforeEach(async () => { dir = await mkdtemp(join(tmpdir(), 'retratos-')); });
afterEach(async () => { await rm(dir, { recursive: true, force: true }); });

const png = (w: number, h: number, c: string) =>
  sharp({ create: { width: w, height: h, channels: 3, background: c } }).png().toBuffer();

describe('almacén de retratos', () => {
  it('el manifiesto se escribe y se lee igual; sin archivo da null', async () => {
    const m: Manifiesto = { personajeId: 'p1', rasgosFijados: 'x', hashAncla: hashAncla('a'), modelo: 'm', aprobado: true, creadoEn: '2026-12-12T00:00:00.000Z' };
    expect(await leerManifiesto(dir)).toBeNull();
    await escribirManifiesto(join(dir, 'sub'), m);
    expect(await leerManifiesto(join(dir, 'sub'))).toEqual(m);
  });

  it('hashAncla son 12 hex estables', () => {
    expect(hashAncla('a')).toMatch(/^[0-9a-f]{12}$/);
    expect(hashAncla('a')).toBe(hashAncla('a'));
    expect(hashAncla('a')).not.toBe(hashAncla('b'));
  });

  it('carpetaDe separa mundo y partida', () => {
    const c = { raiz: '/r', partidas: '/d/retratos' };
    expect(carpetaDe(c, 'm', 'p', null).replace(/\\/g, '/')).toBe('/r/retratos/m/p');
    expect(carpetaDe(c, 'm', 'p', 'h').replace(/\\/g, '/')).toBe('/d/retratos/h/p');
  });

  it('la carpeta de partida sigue a RUTA_PGLITE; en memoria o con Postgres, la de siempre', () => {
    const siempre = join('/r', 'packages', 'server', 'datos', 'retratos');
    expect(carpetasRetratos('/r', { tipoBd: 'pglite', rutaPglite: './datos/umbral' }).partidas)
      .toBe(join(dirname(resolve('./datos/umbral')), 'retratos'));
    expect(carpetasRetratos('/r', { tipoBd: 'pglite', rutaPglite: '/scratch/copia/umbral' }).partidas)
      .toBe(join(resolve('/scratch/copia'), 'retratos'));
    expect(carpetasRetratos('/r', { tipoBd: 'pglite', rutaPglite: '' }).partidas).toBe(join(tmpdir(), 'umbral-retratos'));
    expect(carpetasRetratos('/r', { tipoBd: 'postgres', rutaPglite: '/scratch/copia/umbral' }).partidas).toBe(siempre);
    expect(carpetasRetratos('/r', { tipoBd: 'pglite', rutaPglite: '' }).raiz).toBe('/r');
  });

  it('rutaImagen cae a neutral.png y da null si no hay nada ni id seguro', async () => {
    expect(await rutaImagen(dir, 'enfado')).toBeNull();
    await writeFile(join(dir, 'neutral.png'), await png(4, 4, '#fff'));
    expect(await rutaImagen(dir, 'enfado')).toBe(join(dir, 'neutral.png'));
    await writeFile(join(dir, 'enfado.png'), await png(4, 4, '#000'));
    expect(await rutaImagen(dir, 'enfado')).toBe(join(dir, 'enfado.png'));
    expect(await rutaImagen(dir, '../enfado')).toBeNull();
  });

  it('recortarCara de 1264x848 da 556x594', async () => {
    const m = await sharp(await recortarCara(await png(1264, 848, '#888'))).metadata();
    expect(Math.abs(m.width! - 556)).toBeLessThanOrEqual(2);
    expect(Math.abs(m.height! - 594)).toBeLessThanOrEqual(2);
  });

  it('montarLamina da un jpg de 5 columnas de 600x400', async () => {
    for (const id of ['a', 'b', 'c', 'd', 'e', 'f']) await writeFile(join(dir, `${id}.png`), await png(300, 200, '#468'));
    const m = await sharp(await montarLamina(dir, ['a', 'b', 'c', 'd', 'e', 'f'])).metadata();
    expect(m.format).toBe('jpeg');
    expect(m.width).toBe(3000);
    expect(m.height).toBe(800);
  });
});
