import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { crearDbDePrueba, type Db } from '../src/db/client.js';
import { migrar, TABLAS_ESPERADAS } from '../src/db/migrate.js';

let db: Db;

beforeEach(async () => {
  db = await crearDbDePrueba();
});

afterEach(async () => {
  await db.cerrar();
});

describe('esquema', () => {
  it('crea todas las tablas esperadas', async () => {
    await migrar(db);
    const { rows } = await db.query<{ table_name: string }>(
      `SELECT table_name FROM information_schema.tables WHERE table_schema = 'public'`,
    );
    const encontradas = rows.map((r) => r.table_name);
    for (const tabla of TABLAS_ESPERADAS) {
      expect(encontradas, `falta la tabla ${tabla}`).toContain(tabla);
    }
  });

  it('es idempotente: migrar dos veces no falla', async () => {
    await migrar(db);
    await expect(migrar(db)).resolves.not.toThrow();
  });

  it('una base creada antes de F8 acepta el paso arbitro tras migrar', async () => {
    await migrar(db);
    // Se deja la restricción como estaba antes del cambio.
    await db.query(`ALTER TABLE llamada_modelo DROP CONSTRAINT llamada_modelo_paso_check`);
    await db.query(
      `ALTER TABLE llamada_modelo ADD CONSTRAINT llamada_modelo_paso_check CHECK (paso IN
        ('director','narrador','extractor','sugerencias','fichas','rumores','otro'))`,
    );
    const insertar = () =>
      db.query(`INSERT INTO llamada_modelo (id, paso, modelo, ok) VALUES ('l-arb', 'arbitro', 'm', true)`);
    await expect(insertar()).rejects.toThrow();
    await migrar(db);
    await expect(insertar()).resolves.not.toThrow();
  });

  it('activa la extensión de vectores', async () => {
    await migrar(db);
    const { rows } = await db.query<{ extname: string }>(
      `SELECT extname FROM pg_extension WHERE extname = 'vector'`,
    );
    expect(rows).toHaveLength(1);
  });
});

describe('búsqueda vectorial', () => {
  // La cuarta fuente de recuperación de memoria. Las otras tres funcionan sin
  // ella, pero si esto se rompe conviene enterarse aquí y no en producción.
  it('devuelve el hecho semánticamente más próximo', async () => {
    await migrar(db);
    await db.query(
      `INSERT INTO mundo (id, nombre, premisa, biblia, tono, escena_inicial)
       VALUES ('m', 'M', 'p', 'b', 't', 'e')`,
    );
    await db.query(
      `INSERT INTO historia (id, mundo_id, titulo, nombre_jugador, descripcion_jugador)
       VALUES ('h', 'm', 'H', 'Tú', 'alguien')`,
    );

    const vectorDe = (n: number[]) => `[${n.join(',')}${',0'.repeat(1536 - n.length)}]`;
    await db.query(
      `INSERT INTO hecho (id, historia_id, texto, embedding) VALUES
         ('f1', 'h', 'Kaede sabe que rompiste la ventana', $1),
         ('f2', 'h', 'El puente del norte está en ruinas', $2),
         ('f3', 'h', 'Kaede te vio en la azotea', $3)`,
      [vectorDe([1, 0, 0]), vectorDe([0, 1, 0]), vectorDe([0.9, 0.1, 0])],
    );

    const { rows } = await db.query<{ id: string }>(
      `SELECT id FROM hecho WHERE historia_id = 'h' ORDER BY embedding <=> $1 LIMIT 2`,
      [vectorDe([1, 0, 0])],
    );
    expect(rows.map((r) => r.id)).toEqual(['f1', 'f3']);
  });
});

describe('árbol de turnos', () => {
  async function mundoConHistoria() {
    await migrar(db);
    await db.query(
      `INSERT INTO mundo (id, nombre, premisa, biblia, tono, escena_inicial)
       VALUES ('m', 'M', 'p', 'b', 't', 'e')`,
    );
    await db.query(
      `INSERT INTO historia (id, mundo_id, titulo, nombre_jugador, descripcion_jugador)
       VALUES ('h', 'm', 'H', 'Tú', 'alguien')`,
    );
  }

  it('reconstruye la rama desde una hoja hasta la raíz', async () => {
    await mundoConHistoria();
    // t1 → t2 → t3, y t2 → t4 como rama hermana de t3.
    await db.query(
      `INSERT INTO turno (id, historia_id, padre_id, indice, prosa) VALUES
         ('t1', 'h', NULL, 0, 'apertura'),
         ('t2', 'h', 't1',  1, 'segundo'),
         ('t3', 'h', 't2',  2, 'tercero'),
         ('t4', 'h', 't2',  2, 'tercero alternativo')`,
    );

    const { rows } = await db.query<{ id: string; profundidad: number }>(
      `WITH RECURSIVE rama AS (
         SELECT id, padre_id, 1 AS profundidad FROM turno WHERE id = $1
         UNION ALL
         SELECT t.id, t.padre_id, r.profundidad + 1
           FROM turno t JOIN rama r ON t.id = r.padre_id
       )
       SELECT id, profundidad FROM rama ORDER BY profundidad DESC`,
      ['t3'],
    );
    expect(rows.map((r) => r.id)).toEqual(['t1', 't2', 't3']);
  });

  it('las ramas hermanas coexisten: rebobinar no borra', async () => {
    await mundoConHistoria();
    await db.query(
      `INSERT INTO turno (id, historia_id, padre_id, indice, prosa) VALUES
         ('t1', 'h', NULL, 0, 'apertura'),
         ('t2', 'h', 't1',  1, 'variante A'),
         ('t3', 'h', 't1',  1, 'variante B')`,
    );
    const { rows } = await db.query<{ id: string }>(
      `SELECT id FROM turno WHERE padre_id = 't1' ORDER BY id`,
    );
    expect(rows.map((r) => r.id)).toEqual(['t2', 't3']);
  });
});

describe('transacciones', () => {
  it('deshace todo si algo falla dentro', async () => {
    await migrar(db);
    await expect(
      db.transaction(async (tx) => {
        await tx.query(
          `INSERT INTO mundo (id, nombre, premisa, biblia, tono, escena_inicial)
           VALUES ('m', 'M', 'p', 'b', 't', 'e')`,
        );
        throw new Error('algo va mal');
      }),
    ).rejects.toThrow('algo va mal');

    const { rows } = await db.query(`SELECT id FROM mundo`);
    expect(rows).toHaveLength(0);
  });

  it('confirma los cambios si todo va bien', async () => {
    await migrar(db);
    await db.transaction(async (tx) => {
      await tx.query(
        `INSERT INTO mundo (id, nombre, premisa, biblia, tono, escena_inicial)
         VALUES ('m', 'M', 'p', 'b', 't', 'e')`,
      );
    });
    const { rows } = await db.query(`SELECT id FROM mundo`);
    expect(rows).toHaveLength(1);
  });
});
