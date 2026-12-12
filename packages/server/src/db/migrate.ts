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
      WHERE pe.personaje_id = p.id AND pe.rasgos IS NULL
        AND (p.historia_id IS NULL OR p.historia_id = pe.historia_id);`,
  );

  /*
   * Los turnos de antes de E0 no tienen estado de memoria. Se marcan una sola
   * vez como 'ok' para que `npm run coste` no los cuente como sin terminar.
   * Corre en el primer arranque, cuando no hay ningún turno en curso.
   */
  await aplicarUnaVez(db, 'turno-memoria-ok', `UPDATE turno SET memoria = 'ok' WHERE memoria IS NULL`);

  /*
   * F10: el estado de una ficha anterior no se escribió con cita ni se verificó
   * contra el texto. Se marcan una sola vez como sin verificar; en una base
   * nueva no hay filas y esto no toca nada. Las fichas creadas después nacen
   * con `estado_verificado = true` (valor por defecto de la columna).
   */
  await aplicarUnaVez(db, 'estado-sin-verificar', `UPDATE ficha SET estado_verificado = false`);
}

/**
 * Rellena `historia.protagonista_menor` donde sigue en null, desde lo que
 * declara su mundo: 'si' → true, 'no' → false. Corre en cada arranque DESPUÉS
 * de cargar los mundos (`migrar` corre antes y aún no los tiene). Es
 * idempotente sin `aplicarUnaVez`: solo toca filas en null.
 *
 * El último tren es 'libre' y tenía una sola partida, la de Teo Marén: el
 * autor decidió el 2026-11-18 que es adulto. Cualquier otra partida de un
 * mundo 'libre' sin valor se queda en null, que cuenta como menor.
 *
 * Devuelve cuántas partidas ha rellenado.
 */
export async function rellenarProtagonistaMenor(db: Db): Promise<number> {
  const { rows: porMundo } = await db.query<{ id: string }>(
    `UPDATE historia h
        SET protagonista_menor = (m.protagonista->>'menor' = 'si')
       FROM mundo m
      WHERE h.mundo_id = m.id
        AND h.protagonista_menor IS NULL
        AND m.protagonista->>'menor' IN ('si', 'no')
      RETURNING h.id`,
  );
  const { rows: teo } = await db.query<{ id: string }>(
    `UPDATE historia
        SET protagonista_menor = false
      WHERE protagonista_menor IS NULL
        AND mundo_id = 'el-ultimo-tren'
        AND nombre_jugador = 'Teo Marén'
      RETURNING id`,
  );
  return porMundo.length + teo.length;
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
  'fecha',
  'condicion',
  'retrato_estado',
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
