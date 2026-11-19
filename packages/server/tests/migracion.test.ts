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
import { HISTORIA_ID, mundoDePrueba, sembrar } from './ayuda.js';

/** Columnas que se añadieron después del esquema inicial. */
const POSTERIORES: [string, string][] = [
  ['mundo', 'elenco_inicial'],
  ['mundo', 'lugar_inicial'],
  ['mundo', 'ejemplo_jugador'],
  ['efecto_turno', 'valor_nuevo'],
  ['turno', 'memoria'],
  ['relacion', 'tipo'],
  ['personaje', 'fijos'],
  ['mundo', 'protagonista'],
  ['historia', 'protagonista_menor'],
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

describe('el registro en el esquema', () => {
  it('crea las tablas del registro', async () => {
    const db = await crearDbDePrueba();
    await migrar(db);
    const { rows } = await db.query<{ table_name: string }>(
      `SELECT table_name FROM information_schema.tables WHERE table_schema = 'public'`,
    );
    const tablas = rows.map((r) => r.table_name);
    for (const t of ['ficha', 'atributo', 'talento', 'habilidad', 'objeto', 'migracion']) {
      expect(tablas).toContain(t);
    }
    await db.cerrar();
  });

  it('la intensidad de una relación ya admite 0-100', async () => {
    const { db } = await sembrar();
    await db.query(
      `INSERT INTO relacion (id, historia_id, de_id, a_id, naturaleza, intensidad)
       VALUES ('r1', $1, 'kaede', '__jugador__', 'cordial', 64)`,
      [HISTORIA_ID],
    );
    const { rows } = await db.query<{ intensidad: number }>(`SELECT intensidad FROM relacion`);
    expect(rows[0]?.intensidad).toBe(64);
    await db.cerrar();
  });

  it('las relaciones viejas se escalan por diez una sola vez', async () => {
    const { db } = await sembrar();
    // Simula una base anterior: sin la marca y con una relación en 0-10.
    await db.query(`DELETE FROM migracion WHERE nombre = 'relacion-intensidad-100'`);
    await db.query(`ALTER TABLE relacion DROP CONSTRAINT IF EXISTS relacion_intensidad_0_100`);
    await db.query(
      `INSERT INTO relacion (id, historia_id, de_id, a_id, naturaleza, intensidad)
       VALUES ('r1', $1, 'kaede', '__jugador__', 'cordial', 6)`,
      [HISTORIA_ID],
    );
    await migrar(db);
    await migrar(db); // dos arranques seguidos no multiplican dos veces
    const { rows } = await db.query<{ intensidad: number }>(`SELECT intensidad FROM relacion`);
    expect(rows[0]?.intensidad).toBe(60);
    await db.cerrar();
  });

  it('turno-memoria-ok marca los turnos viejos una sola vez', async () => {
    const { db } = await sembrar(); // ya migrada: el turno raíz es posterior a la migración
    await db.query(`UPDATE turno SET memoria = NULL`);
    await migrar(db); // segundo arranque: no vuelve a marcar
    const { rows } = await db.query<{ memoria: string | null }>(`SELECT memoria FROM turno`);
    expect(rows.every((r) => r.memoria === null)).toBe(true);
    await db.cerrar();
  });

  it('turno-memoria-ok pone en ok los turnos sin estado cuando aún no se aplicó', async () => {
    const { db } = await sembrar();
    // Base anterior a E0: sin la marca y con turnos sin estado de memoria.
    await db.query(`DELETE FROM migracion WHERE nombre = 'turno-memoria-ok'`);
    await db.query(`UPDATE turno SET memoria = NULL`);
    const antes = await db.query<{ id: string; prosa: string; indice: number }>(
      `SELECT id, prosa, indice FROM turno ORDER BY id`,
    );
    expect(antes.rows.length).toBeGreaterThan(0);

    await migrar(db);

    const { rows } = await db.query<{ id: string; prosa: string; indice: number; memoria: string | null }>(
      `SELECT id, prosa, indice, memoria FROM turno ORDER BY id`,
    );
    expect(rows.every((r) => r.memoria === 'ok')).toBe(true);
    expect(rows.map(({ id, prosa, indice }) => ({ id, prosa, indice }))).toEqual(antes.rows);
    await db.cerrar();
  });

  it('copia los rasgos del mundo a los estados de partida que no los tienen', async () => {
    const { db } = await sembrar();
    await db.query(`DELETE FROM migracion WHERE nombre = 'rasgos-por-partida'`);
    await db.query(
      `INSERT INTO personaje_estado (personaje_id, historia_id) VALUES ('kaede', $1)
       ON CONFLICT DO NOTHING`,
      [HISTORIA_ID],
    );
    await db.query(`UPDATE personaje_estado SET rasgos = NULL`);
    await migrar(db);
    const { rows } = await db.query<{ rasgos: { nombre: string }[] }>(
      `SELECT rasgos FROM personaje_estado WHERE personaje_id = 'kaede'`,
    );
    expect(rows[0]?.rasgos?.[0]?.nombre).toBe('arrogancia');
    await db.cerrar();
  });
});
