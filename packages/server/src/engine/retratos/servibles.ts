/** Qué retratos se pueden servir: la decisión vive aquí y no en la ruta ni en el contexto. */

import { access } from 'node:fs/promises';
import { join } from 'node:path';
import type { Db } from '../../db/client.js';
import { obtenerHistoria } from '../../db/repos/historia.js';
import { obtenerMundo } from '../../db/repos/mundo.js';
import { obtenerPersonaje } from '../../db/repos/personaje.js';
import { esMenor } from '../menores.js';
import { carpetaDe, leerManifiesto, type CarpetasRetratos } from './almacen.js';
import { variantesDe } from './catalogo.js';

/**
 * La carpeta del retrato, o null si no se puede servir: el mundo no tiene
 * retratos, el personaje es menor (o desconocido) o de otra historia, no hay
 * manifiesto, o es del mundo y el autor aún no lo ha aprobado. Los nacidos en
 * partida no necesitan aprobación.
 */
export async function carpetaServible(db: Db, carpetas: CarpetasRetratos, historiaId: string, personajeId: string): Promise<string | null> {
  if (await esMenor(db, historiaId, personajeId)) return null;
  const historia = await obtenerHistoria(db, historiaId);
  const personaje = await obtenerPersonaje(db, personajeId);
  const mundo = historia ? await obtenerMundo(db, historia.mundoId) : null;
  if (!personaje || !mundo?.retratos) return null;
  const carpeta = carpetaDe(carpetas, mundo.id, personajeId, personaje.historiaId);
  const manifiesto = await leerManifiesto(carpeta);
  if (!manifiesto || (personaje.historiaId === null && !manifiesto.aprobado)) return null;
  return carpeta;
}

/** Los ids del catálogo del mundo que tienen `<id>.png`; vacío si no se puede servir. */
export async function variantesServibles(db: Db, carpetas: CarpetasRetratos, historiaId: string, personajeId: string): Promise<Set<string>> {
  const carpeta = await carpetaServible(db, carpetas, historiaId, personajeId);
  const historia = carpeta ? await obtenerHistoria(db, historiaId) : null;
  const mundo = historia ? await obtenerMundo(db, historia.mundoId) : null;
  const con = new Set<string>();
  if (!carpeta || !mundo?.retratos) return con;
  for (const { id } of variantesDe(mundo.retratos)) {
    if (await access(join(carpeta, `${id}.png`)).then(() => true, () => false)) con.add(id);
  }
  return con;
}
