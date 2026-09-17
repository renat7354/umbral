/**
 * Aplicación del esquema. Idempotente: se puede llamar en cada arranque.
 */

import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import type { Db } from './client.js';

const RUTA_ESQUEMA = fileURLToPath(new URL('./schema.sql', import.meta.url));

export async function migrar(db: Db): Promise<void> {
  const sql = await readFile(RUTA_ESQUEMA, 'utf8');
  await db.exec(sql);
}

/** Las tablas que el esquema debe haber creado. Usado por las pruebas. */
export const TABLAS_ESPERADAS = [
  'mundo',
  'personaje',
  'historia',
  'turno',
  'personaje_estado',
  'hecho',
  'hecho_testigo',
  'hilo',
  'relacion',
  'suceso_formativo',
  'efecto_turno',
] as const;
