/**
 * Adaptador de base de datos.
 *
 * En desarrollo y en pruebas usamos PGlite: un Postgres real compilado a WASM
 * que corre dentro del proceso, sin instalar nada. En producción, Postgres
 * gestionado (Neon). El SQL es el mismo en ambos casos, que es justo la razón
 * de haber elegido PGlite en vez de SQLite.
 */

import { mkdir } from 'node:fs/promises';
import { dirname } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { vector } from '@electric-sql/pglite-pgvector';
import pg from 'pg';
import { tomarCerrojo, type Cerrojo } from './cerrojo.js';

export interface Db {
  query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<{ rows: T[] }>;
  /** Para SQL con varias sentencias (migraciones). No admite parámetros. */
  exec(sql: string): Promise<void>;
  /** Todo lo de dentro ocurre o no ocurre nada. */
  transaction<T>(fn: (tx: Db) => Promise<T>): Promise<T>;
  cerrar(): Promise<void>;
}

export interface ConfigBd {
  tipo: 'pglite' | 'postgres';
  /** Ruta en disco para PGlite. Si se omite, la base de datos vive en memoria. */
  ruta?: string;
  /** Cadena de conexión para Postgres. */
  url?: string;
}

// --- PGlite ---------------------------------------------------------------

function envolverPglite(cliente: PGliteCompatible): Db {
  return {
    async query<T = Record<string, unknown>>(sql: string, params?: unknown[]) {
      const res = await cliente.query(sql, params as unknown[] | undefined);
      return { rows: (res.rows ?? []) as T[] };
    },
    async exec(sql: string) {
      await cliente.exec(sql);
    },
    async transaction<T>(fn: (tx: Db) => Promise<T>): Promise<T> {
      if (!('transaction' in cliente) || typeof cliente.transaction !== 'function') {
        // Ya estamos dentro de una transacción: PGlite no anida. Reutilizamos.
        return fn(envolverPglite(cliente));
      }
      return cliente.transaction(async (tx: PGliteCompatible) => fn(envolverPglite(tx)));
    },
    async cerrar() {
      if ('close' in cliente && typeof cliente.close === 'function') {
        await cliente.close();
      }
    },
  };
}

interface PGliteCompatible {
  query(sql: string, params?: unknown[]): Promise<{ rows: unknown[] }>;
  exec(sql: string): Promise<unknown>;
  transaction?<T>(fn: (tx: PGliteCompatible) => Promise<T>): Promise<T>;
  close?(): Promise<void>;
}

// --- Postgres -------------------------------------------------------------

function envolverPg(pool: pg.Pool): Db {
  return {
    async query<T = Record<string, unknown>>(sql: string, params?: unknown[]) {
      const res = await pool.query(sql, params as unknown[] | undefined);
      return { rows: res.rows as T[] };
    },
    async exec(sql: string) {
      await pool.query(sql);
    },
    async transaction<T>(fn: (tx: Db) => Promise<T>): Promise<T> {
      const cliente = await pool.connect();
      try {
        await cliente.query('BEGIN');
        const dbTx: Db = {
          async query<U = Record<string, unknown>>(sql: string, params?: unknown[]) {
            const res = await cliente.query(sql, params as unknown[] | undefined);
            return { rows: res.rows as U[] };
          },
          async exec(sql: string) {
            await cliente.query(sql);
          },
          async transaction<U>(anidada: (tx: Db) => Promise<U>) {
            return anidada(dbTx);
          },
          async cerrar() {
            /* la conexión la libera el bloque exterior */
          },
        };
        const resultado = await fn(dbTx);
        await cliente.query('COMMIT');
        return resultado;
      } catch (error) {
        await cliente.query('ROLLBACK');
        throw error;
      } finally {
        cliente.release();
      }
    },
    async cerrar() {
      await pool.end();
    },
  };
}

// --- Fábrica --------------------------------------------------------------

export async function crearDb(config: ConfigBd): Promise<Db> {
  if (config.tipo === 'postgres') {
    if (!config.url) {
      throw new Error('TIPO_BD=postgres requiere DATABASE_URL');
    }
    const pool = new pg.Pool({ connectionString: config.url });
    return envolverPg(pool);
  }

  let cerrojo: Cerrojo | null = null;

  if (config.ruta) {
    // PGlite no crea el directorio padre, solo el suyo: sin esto, un arranque
    // limpio falla con ENOENT.
    await mkdir(dirname(config.ruta), { recursive: true });

    // Antes de abrir nada: dos procesos sobre el mismo directorio corrompen la
    // base de datos sin previo aviso.
    cerrojo = tomarCerrojo(config.ruta);
  }

  const cliente = config.ruta
    ? new PGlite(config.ruta, { extensions: { vector } })
    : new PGlite({ extensions: { vector } });
  await cliente.waitReady;

  const db = envolverPglite(cliente as unknown as PGliteCompatible);
  if (!cerrojo) return db;

  const soltar = cerrojo.soltar;
  return {
    ...db,
    async cerrar() {
      await db.cerrar();
      soltar();
    },
  };
}

/** Base de datos efímera en memoria, para pruebas. */
export async function crearDbDePrueba(): Promise<Db> {
  return crearDb({ tipo: 'pglite' });
}
