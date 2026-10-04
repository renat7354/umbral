/**
 * Rescate de una base de datos que no abre.
 *
 * PGlite es un Postgres de verdad, así que normalmente se recupera solo de un
 * cierre sucio. Cuando no lo hace —por ejemplo si dos procesos han escrito a
 * la vez sobre el mismo directorio— este script intenta abrirla, y si lo
 * consigue vuelca las historias a JSON para poder reconstruirlas.
 *
 *   npm run rescatar --workspace @umbral/server -- <ruta-de-la-base> [salida.json]
 */

import { writeFile } from 'node:fs/promises';
import { crearDb } from './db/client.js';

const ruta = process.argv[2];
const salida = process.argv[3] ?? 'rescate.json';

if (!ruta) {
  console.error('Uso: npm run rescatar --workspace @umbral/server -- <ruta-de-la-base> [salida.json]');
  process.exit(1);
}

console.log(`\n  Intentando abrir ${ruta}…`);

let db;
try {
  db = await crearDb({ tipo: 'pglite', ruta });
  console.log('  ✓ La base abre.');
} catch (error) {
  console.log('  ✗ No abre:', error instanceof Error ? error.message : error);
  console.log('\n  La base no es recuperable por esta vía. Si tienes una copia anterior,');
  console.log('  prueba con ella; si no, habrá que empezar de cero.\n');
  process.exit(2);
}

try {
  const cuenta = async (tabla: string) => {
    const { rows } = await db.query<{ n: string }>(`SELECT count(*) AS n FROM ${tabla}`);
    return Number(rows[0]?.n ?? 0);
  };

  for (const tabla of ['mundo', 'personaje', 'historia', 'turno', 'hecho', 'hilo']) {
    console.log(`  ${tabla.padEnd(12)} ${await cuenta(tabla)} filas`);
  }

  const volcado: Record<string, unknown[]> = {};
  for (const tabla of [
    'historia',
    'turno',
    'hecho',
    'hecho_testigo',
    'hilo',
    'relacion',
    'personaje_estado',
    'suceso_formativo',
    'escena',
    'ficha',
    'atributo',
    'talento',
    'habilidad',
    'objeto',
  ]) {
    const { rows } = await db.query(`SELECT * FROM ${tabla}`);
    volcado[tabla] = rows;
  }

  await writeFile(salida, JSON.stringify(volcado, null, 2), 'utf8');
  console.log(`\n  ✓ Volcado guardado en ${salida}\n`);
} catch (error) {
  console.log('  ✗ Falló al leer:', error instanceof Error ? error.message : error);
  process.exit(3);
} finally {
  await db.cerrar();
}
