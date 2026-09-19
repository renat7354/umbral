/**
 * El esquema tiene que poder evolucionar sobre una base ya creada.
 *
 * `CREATE TABLE IF NOT EXISTS` no hace nada sobre una tabla que ya existe, así
 * que una columna añadida al esquema llega a las instalaciones nuevas y no a
 * las viejas. El fallo aparece después y en otro sitio —un INSERT quejándose
 * de una columna que en el fichero está a la vista— y es de los que cuesta
 * media hora entender.
 *
 * Estas pruebas simulan una base vieja y comprueban que migrar la pone al día.
 */

import { describe, expect, it } from 'vitest';
import { crearDbDePrueba } from '../src/db/client.js';
import { migrar } from '../src/db/migrate.js';
import { guardarMundo, obtenerMundo } from '../src/db/repos/mundo.js';
import { mundoDePrueba } from './ayuda.js';

/** Columnas que se añadieron después del esquema inicial. */
const POSTERIORES: [string, string][] = [
  ['mundo', 'elenco_inicial'],
  ['mundo', 'lugar_inicial'],
  ['mundo', 'ejemplo_jugador'],
  ['efecto_turno', 'valor_nuevo'],
];

async function columnaExiste(
  db: Awaited<ReturnType<typeof crearDbDePrueba>>,
  tabla: string,
  columna: string,
): Promise<boolean> {
  const { rows } = await db.query(
    `SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = $1 AND column_name = $2`,
    [tabla, columna],
  );
  return rows.length > 0;
}

describe('migración sobre una base existente', () => {
  it('migrar dos veces deja todas las columnas posteriores', async () => {
    const db = await crearDbDePrueba();
    await migrar(db);
    await migrar(db);

    for (const [tabla, columna] of POSTERIORES) {
      expect(await columnaExiste(db, tabla, columna), `falta ${tabla}.${columna}`).toBe(true);
    }
    await db.cerrar();
  });

  // La prueba que de verdad importa: una base creada con el esquema viejo.
  it('una base sin las columnas nuevas se pone al día al migrar', async () => {
    const db = await crearDbDePrueba();
    await migrar(db);

    // Retrocedemos a mano al esquema anterior.
    await db.exec(`
      ALTER TABLE mundo DROP COLUMN ejemplo_jugador;
      ALTER TABLE mundo DROP COLUMN lugar_inicial;
      ALTER TABLE efecto_turno DROP COLUMN valor_nuevo;
    `);
    expect(await columnaExiste(db, 'mundo', 'ejemplo_jugador')).toBe(false);

    await migrar(db);

    for (const [tabla, columna] of POSTERIORES) {
      expect(await columnaExiste(db, tabla, columna), `falta ${tabla}.${columna}`).toBe(true);
    }

    // Y la aplicación funciona encima: guardar y leer un mundo completo.
    await guardarMundo(db, mundoDePrueba());
    const recuperado = await obtenerMundo(db, mundoDePrueba().id);
    expect(recuperado?.ejemploJugador.nombre).toBe('Ingrid Sala');
    expect(recuperado?.lugarInicial).toBe('vagón 3');

    await db.cerrar();
  });
});
