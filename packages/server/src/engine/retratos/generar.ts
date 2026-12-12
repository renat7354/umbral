/**
 * Generación de los retratos de un personaje del mundo: la base (neutral + cara),
 * las variantes y la aprobación. No toca la API: recibe un `Generador`.
 */

import { access, readFile, writeFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
import type { RetratosMundo } from '@umbral/shared';
import { variantesDe } from './catalogo.js';
import { promptBase, promptVariante, type DatosRetrato } from './prompts.js';
import { escribirManifiesto, hashAncla, leerManifiesto, recortarCara } from './almacen.js';

type Imagen = { mime: string; datos: Buffer };
export interface Generador { (texto: string, imagenes: Imagen[]): Promise<Buffer> }

export interface PersonajeParaRetrato {
  id: string;
  anclaVisual: string;
  edad: number | null;
  /** true si es menor o no se sabe: se construye con la misma regla que `esMenor` (`fijos.menor !== false`). */
  menor: boolean;
  retratos: RetratosMundo;
}

/** Referencias de estilo de la base: retratos/_referencias/estilo/. */
const ESTILO_BASE = ['a-02.jpg', 'a-03.jpg', 'd-02.webp'];
const MODELO_MANIFIESTO = 'gemini-3.1-flash-image';
const MIME: Record<string, string> = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.png': 'image/png' };

/** Adulto conocido (`menor === false`, como decide `esMenor`) y con ancla visual. */
export function puedeTenerRetrato(p: Pick<PersonajeParaRetrato, 'edad' | 'menor' | 'anclaVisual'>): boolean {
  return p.menor === false && p.anclaVisual.trim() !== '';
}

async function leerImagen(ruta: string): Promise<Imagen> {
  try {
    return { mime: MIME[extname(ruta).toLowerCase()] ?? 'image/png', datos: await readFile(ruta) };
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') throw new Error(`Falta la referencia: ${ruta}`);
    throw error;
  }
}

const datosDe = (p: PersonajeParaRetrato, rasgosFijados: string): DatosRetrato =>
  ({ anclaVisual: p.anclaVisual, edad: p.edad, rasgosFijados, retratos: p.retratos });

/**
 * Escribe neutral.png, cara.png y el manifiesto (sin aprobar). El autor puede
 * editar `rasgosFijados` antes de las variantes; al rehacer la base, se conserva.
 */
export async function generarBase(p: PersonajeParaRetrato, carpeta: string, refs: string, gen: Generador): Promise<void> {
  if (!puedeTenerRetrato(p)) throw new Error(`«${p.id}» no puede tener retrato (menor o sin ancla visual)`);
  const previo = await leerManifiesto(carpeta);
  const rasgosFijados = previo ? previo.rasgosFijados : /ojos|eyes/i.test(p.anclaVisual) ? '' : 'dark brown eyes';
  const estilo = await Promise.all(ESTILO_BASE.map((f) => leerImagen(join(refs, 'estilo', f))));
  const png = await gen(promptBase(datosDe(p, rasgosFijados)), estilo);
  await escribirManifiesto(carpeta, {
    personajeId: p.id, rasgosFijados, hashAncla: hashAncla(p.anclaVisual), modelo: MODELO_MANIFIESTO,
    aprobado: false, creadoEn: new Date().toISOString(),
  });
  await writeFile(join(carpeta, 'neutral.png'), png);
  await writeFile(join(carpeta, 'cara.png'), await recortarCara(png));
}

const existe = (ruta: string) => access(ruta).then(() => true, () => false);

/**
 * A quién procesa el comando del autor sin `personajeId`: los que pueden tener
 * retrato y no están aprobados. En el paso base, además, salta a quien ya tiene
 * neutral.png: rehacerla se pide a mano (`rehacer neutral`), nunca en lote.
 */
export async function objetivosPorDefecto(
  todos: PersonajeParaRetrato[], carpetaDe: (p: PersonajeParaRetrato) => string, paso: string,
): Promise<PersonajeParaRetrato[]> {
  const out: PersonajeParaRetrato[] = [];
  for (const p of todos) {
    if (!puedeTenerRetrato(p) || (await leerManifiesto(carpetaDe(p)))?.aprobado) continue;
    if (paso === 'base' && (await existe(join(carpetaDe(p), 'neutral.png')))) continue;
    out.push(p);
  }
  return out;
}

/** Salta las que ya existen salvo las de `solo`. Un fallo se anota y sigue con las demás. */
export async function generarVariantes(
  p: PersonajeParaRetrato, carpeta: string, refs: string, gen: Generador, solo?: string[],
): Promise<{ hechas: string[]; fallidas: string[] }> {
  if (!puedeTenerRetrato(p)) throw new Error(`«${p.id}» no puede tener retrato (menor o sin ancla visual)`);
  const m = await leerManifiesto(carpeta);
  if (!m) throw new Error(`Falta la base de «${p.id}»: genera antes el paso base (${carpeta})`);
  const cara = await leerImagen(join(carpeta, 'cara.png'));
  const neutral = await leerImagen(join(carpeta, 'neutral.png'));
  const hechas: string[] = [];
  const fallidas: string[] = [];
  for (const v of variantesDe(p.retratos)) {
    if (v.tipo === 'base' || !v.pose) continue;
    const archivo = join(carpeta, `${v.id}.png`);
    if (!solo?.includes(v.id) && (await existe(archivo))) continue;
    try {
      const pose = await leerImagen(join(refs, 'pose', v.pose));
      const png = await gen(promptVariante(v, datosDe(p, m.rasgosFijados)), [pose, v.tipo === 'emocion' ? cara : neutral]);
      await writeFile(archivo, png);
      hechas.push(v.id);
    } catch (error) {
      console.error(`  ${v.id}: ${error instanceof Error ? error.message : String(error)}`);
      fallidas.push(v.id);
    }
  }
  return { hechas, fallidas };
}

/** Aprueba si están todas; si no, devuelve los ids que faltan y no toca el manifiesto. */
export async function aprobar(p: PersonajeParaRetrato, carpeta: string): Promise<string[]> {
  const m = await leerManifiesto(carpeta);
  if (!m) return variantesDe(p.retratos).map((v) => v.id);
  const faltan: string[] = [];
  for (const v of variantesDe(p.retratos)) if (!(await existe(join(carpeta, `${v.id}.png`)))) faltan.push(v.id);
  if (faltan.length === 0) await escribirManifiesto(carpeta, { ...m, aprobado: true });
  return faltan;
}
