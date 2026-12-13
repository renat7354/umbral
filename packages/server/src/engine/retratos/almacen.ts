/** Las imágenes de los retratos en disco: carpetas, manifiesto, recorte de la cara y lámina de revisión. */

import { createHash } from 'node:crypto';
import { access, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import sharp from 'sharp';
import type { Config } from '../../config.js';

export interface Manifiesto {
  personajeId: string;
  rasgosFijados: string;
  hashAncla: string;
  modelo: string;
  aprobado: boolean;
  creadoEn: string;
}

/** De dónde cuelgan los retratos: los del mundo, de la raíz del proyecto; los de partida, de `partidas`. */
export interface CarpetasRetratos {
  raiz: string;
  partidas: string;
}

/**
 * Los de partida van junto a la base de datos: si RUTA_PGLITE apunta al
 * scratchpad, sus retratos también. En memoria (ruta vacía), al temporal del
 * sistema: nunca junto a las partidas reales. Con Postgres, la de siempre.
 */
export function carpetasRetratos(raiz: string, cfg: Pick<Config, 'tipoBd' | 'rutaPglite'>): CarpetasRetratos {
  return {
    raiz,
    partidas: cfg.tipoBd !== 'pglite'
      ? join(raiz, 'packages', 'server', 'datos', 'retratos')
      : cfg.rutaPglite
        ? join(dirname(resolve(cfg.rutaPglite)), 'retratos')
        : join(tmpdir(), 'umbral-retratos'),
  };
}

/** Mundo: <raiz>/retratos/<mundo>/<pid>. Partida: <partidas>/<historia>/<pid>. */
export function carpetaDe(c: CarpetasRetratos, mundoId: string, personajeId: string, historiaId: string | null): string {
  return historiaId ? join(c.partidas, historiaId, personajeId) : join(c.raiz, 'retratos', mundoId, personajeId);
}

/** Las referencias de estilo y de pose: <raiz>/retratos/_referencias. */
export const carpetaReferencias = (raiz: string): string => join(raiz, 'retratos', '_referencias');

/**
 * Borra los retratos de una partida. El id viene de la URL: solo letras, cifras,
 * guion y guion bajo, para que un «..» nunca se salga de la carpeta de retratos.
 * Un fallo se registra y no se propaga: la partida ya está borrada.
 */
export async function borrarRetratosDe(c: CarpetasRetratos, historiaId: string): Promise<void> {
  if (!/^[\w-]+$/.test(historiaId)) return;
  try {
    await rm(join(c.partidas, historiaId), { recursive: true, force: true });
  } catch (error) {
    console.error(`  retratos: no se pudo borrar la carpeta de ${historiaId} —`, error instanceof Error ? error.message : error);
  }
}

export async function leerManifiesto(carpeta: string): Promise<Manifiesto | null> {
  try {
    return JSON.parse(await readFile(join(carpeta, 'manifiesto.json'), 'utf8')) as Manifiesto;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
    throw error;
  }
}

export async function escribirManifiesto(carpeta: string, m: Manifiesto): Promise<void> {
  await mkdir(carpeta, { recursive: true });
  await writeFile(join(carpeta, 'manifiesto.json'), JSON.stringify(m, null, 2));
}

export function hashAncla(anclaVisual: string): string {
  return createHash('sha256').update(anclaVisual).digest('hex').slice(0, 12);
}

/** La cara para la identidad: x 28 %-72 %, y 5 %-75 %. */
export async function recortarCara(png: Buffer): Promise<Buffer> {
  const { width: w, height: h } = await sharp(png).metadata();
  if (!w || !h) throw new Error('Imagen sin dimensiones');
  const left = Math.round(w * 0.28);
  const top = Math.round(h * 0.05);
  return sharp(png).extract({ left, top, width: Math.round(w * 0.72) - left, height: Math.round(h * 0.75) - top }).png().toBuffer();
}

/** Lámina jpg de 5 columnas, celdas de 600x400, cada una con su id; la que falta queda vacía. */
export async function montarLamina(carpeta: string, ids: string[]): Promise<Buffer> {
  const columnas = 5;
  const filas = Math.ceil(ids.length / columnas);
  const celdas = await Promise.all(ids.map(async (id, i) => {
    const etiqueta = Buffer.from(
      `<svg width="600" height="400" xmlns="http://www.w3.org/2000/svg"><text x="12" y="34" font-size="28" font-family="sans-serif" fill="white" stroke="black" stroke-width="3" paint-order="stroke">${id.replace(/[<&>]/g, '')}</text></svg>`,
    );
    let base: Buffer;
    try {
      base = await sharp(join(carpeta, `${id}.png`)).resize(600, 400, { fit: 'cover' }).toBuffer();
    } catch {
      base = await sharp({ create: { width: 600, height: 400, channels: 3, background: '#333' } }).png().toBuffer();
    }
    return { input: await sharp(base).composite([{ input: etiqueta }]).png().toBuffer(), left: (i % columnas) * 600, top: Math.floor(i / columnas) * 400 };
  }));
  return sharp({ create: { width: columnas * 600, height: filas * 400, channels: 3, background: '#000' } })
    .composite(celdas).jpeg({ quality: 85 }).toBuffer();
}

const existe = (ruta: string) => access(ruta).then(() => true, () => false);

/** La variante, o neutral.png, o null. Un id con barras o puntos no toca el disco. */
export async function rutaImagen(carpeta: string, variante: string): Promise<string | null> {
  if (!/^[\w-]+$/.test(variante)) return null;
  for (const nombre of [variante, 'neutral']) {
    const ruta = join(carpeta, `${nombre}.png`);
    if (await existe(ruta)) return ruta;
  }
  return null;
}
