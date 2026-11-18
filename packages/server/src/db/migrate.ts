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

  /*
   * La intensidad de las relaciones pasa de 0-10 a 0-100.
   *
   * Con diez escalones no se aprecia el movimiento. Va en una migración única
   * porque multiplica datos: aplicada en cada arranque, una relación de 6
   * acabaría en 6000.
   */
  await aplicarUnaVez(
    db,
    'relacion-intensidad-100',
    `ALTER TABLE relacion DROP CONSTRAINT IF EXISTS relacion_intensidad_check;
     UPDATE relacion SET intensidad = intensidad * 10;
     ALTER TABLE relacion ADD CONSTRAINT relacion_intensidad_0_100
       CHECK (intensidad BETWEEN 0 AND 100);`,
  );

  /*
   * Los rasgos vivían en `personaje`, que es del mundo: dos partidas en el
   * mismo mundo compartían el arco de sus personajes. Se copian una vez a cada
   * estado de partida existente; a partir de ahí cada partida lleva los suyos.
   */
  await aplicarUnaVez(
    db,
    'rasgos-por-partida',
    `UPDATE personaje_estado pe SET rasgos = p.rasgos
       FROM personaje p
      WHERE pe.personaje_id = p.id AND pe.rasgos IS NULL;`,
  );

  /*
   * Los turnos de antes de E0 no tienen estado de memoria. Se marcan una sola
   * vez como 'ok' para que `npm run coste` no los cuente como sin terminar.
   * Corre en el primer arranque, cuando no hay ningún turno en curso.
   */
  await aplicarUnaVez(db, 'turno-memoria-ok', `UPDATE turno SET memoria = 'ok' WHERE memoria IS NULL`);
}

/**
 * Corre `sql` solo si la migración `nombre` no consta como aplicada.
 * Devuelve si la ha aplicado ahora.
 */
export async function aplicarUnaVez(db: Db, nombre: string, sql: string): Promise<boolean> {
  const { rows } = await db.query<{ nombre: string }>(
    `SELECT nombre FROM migracion WHERE nombre = $1`,
    [nombre],
  );
  if (rows.length > 0) return false;
  await db.exec(sql);
  await db.query(`INSERT INTO migracion (nombre) VALUES ($1)`, [nombre]);
  return true;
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
  'escena',
  'ficha',
  'atributo',
  'talento',
  'habilidad',
  'objeto',
  'eco',
  'llamada_modelo',
  'migracion',
] as const;
