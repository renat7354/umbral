/**
 * Carga de mundos desde disco.
 *
 * Un mundo es una carpeta en `/worlds`:
 *
 *   mundo.json       metadatos, escena de apertura, hilos iniciales
 *   biblia.md        la biblia del mundo, en markdown
 *   personajes.json  el elenco: reseña siempre, expediente solo los despiertos
 *
 * Se recargan en cada arranque, así que editar un fichero y reiniciar es todo
 * el ciclo de trabajo de contenido que hace falta.
 */

import { readFile, readdir, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import {
  FORMATO_ECOS_POR_DEFECTO,
  PARENTESCOS,
  SISTEMA_POR_DEFECTO,
  TIPOS_VINCULO,
  type Mundo,
  type Personaje,
  type TipoVinculo,
} from '@umbral/shared';
import type { Db } from '../db/client.js';
import { guardarMundo } from '../db/repos/mundo.js';
import { guardarPersonaje } from '../db/repos/personaje.js';
import { guardarHilo } from '../db/repos/hilo.js';

/** `/worlds` en la raíz del repositorio. */
export const DIRECTORIO_MUNDOS = fileURLToPath(new URL('../../../../worlds', import.meta.url));

const RasgoEsquema = z.object({
  nombre: z.string(),
  base: z.number().int().min(0).max(10),
});

const VinculoEsquema = z.object({
  con: z.string().min(1),
  intensidad: z.number().int().min(0).max(100),
  naturaleza: z.string().min(1),
  /** Obligatorio: lo escribe el autor del mundo. */
  tipo: z.enum(TIPOS_VINCULO),
});

/** `menor` es obligatorio: sin él el mundo no carga. El resto tiene defecto. */
const FijosEsquema = z.object({
  menor: z.boolean(),
  edad: z.number().int().min(0).nullable().default(null),
  alias: z.array(z.string().min(1)).default([]),
  rasgos: z.array(z.string().min(1)).default([]),
  parentescos: z
    .array(z.object({ con: z.string().min(1), relacion: z.enum(PARENTESCOS), secreto: z.boolean().default(false) }))
    .default([]),
  sinParentesco: z
    .array(z.object({ con: z.string().min(1), secreto: z.boolean().default(false) }))
    .default([]),
});

const PersonajeEsquema = z.object({
  id: z.string().min(1),
  nombre: z.string().min(1),
  resena: z.string().min(1),
  expediente: z.string().nullable().optional(),
  situacion: z.enum(['dormido', 'despierto', 'retirado']).default('dormido'),
  rasgos: z.array(RasgoEsquema).default([]),
  anclaVisual: z.string().nullable().optional(),
  fijos: FijosEsquema,
  vinculos: z.array(VinculoEsquema).default([]),
});

const HiloInicialEsquema = z.object({
  id: z.string().min(1),
  titulo: z.string().min(1),
  descripcion: z.string().min(1),
  participantes: z.array(z.string()).default([]),
  estado: z.enum(['abierto', 'latente', 'cerrado']).default('abierto'),
  siguientePaso: z.string().min(1),
  urgencia: z.number().int().min(0).max(10).default(3),
});

/**
 * El calendario del fichero.
 *
 * `inicio` es ISO local sin zona a propósito: es un momento de la ficción, no
 * un instante real, y adjuntarle una zona horaria invita a que alguien lo
 * convierta y desplace el arranque de la novela una hora.
 */
const CalendarioEsquema = z.object({
  inicio: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, 'Formato esperado: 2026-04-07T08:20'),
  etiquetaAno: z.string().nullable().default(null),
  meses: z.array(z.string()).length(12).nullable().default(null),
  diasSemana: z.array(z.string()).length(7).nullable().default(null),
});

const SistemaEsquema = z.object({
  atributos: z
    .array(z.object({ clave: z.string().min(1), nombre: z.string().min(1), descripcion: z.string() }))
    .min(1),
  bandas: z
    .array(z.object({ letra: z.string().min(1), hasta: z.number().int().min(0).max(100) }))
    .min(1),
  rangos: z.object({
    base: z.enum(['media', 'maximo']),
    escalones: z
      .array(z.object({ nombre: z.string().min(1), umbral: z.number().int().min(0).max(100) }))
      .min(1),
  }),
  moneda: z.object({ nombre: z.string(), simbolo: z.string() }),
  guiaDeEscala: z.string().min(1),
  nivelesRelacion: z
    .array(
      z.object({
        hasta: z.number().int().min(0).max(100),
        nombre: z.string().min(1),
        trato: z.string().min(1),
      }),
    )
    .min(2)
    .optional(),
});

const MundoEsquema = z.object({
  id: z.string().min(1),
  nombre: z.string().min(1),
  premisa: z.string().min(1),
  tono: z.string().min(1),
  estiloVisual: z.object({ descripcion: z.string(), paleta: z.string() }),
  escenaInicial: z.string().min(1),
  ejemploJugador: z
    .object({ nombre: z.string().min(1), descripcion: z.string().min(1) })
    .default({ nombre: '', descripcion: '' }),
  elencoInicial: z.array(z.string()).default([]),
  lugarInicial: z.string().default(''),
  propositoInicial: z.string().default(''),
  condicionSalidaInicial: z.string().default(''),
  reglasNarrativas: z.array(z.string()).default([]),
  calendario: CalendarioEsquema.default({
    inicio: '2026-04-07T08:20',
    etiquetaAno: null,
    meses: null,
    diasSemana: null,
  }),
  hilosIniciales: z.array(HiloInicialEsquema).default([]),
  sistema: SistemaEsquema.default(SISTEMA_POR_DEFECTO),
  ecos: z
    .object({ titulo: z.string().min(1), medios: z.array(z.string().min(1)).min(1) })
    .default(FORMATO_ECOS_POR_DEFECTO),
  protagonista: z.object({ menor: z.enum(['si', 'no', 'libre']) }).default({ menor: 'libre' }),
});

export interface VinculoInicial {
  deId: string;
  aId: string;
  intensidad: number;
  naturaleza: string;
  tipo: TipoVinculo;
}

export interface MundoEnDisco {
  mundo: Mundo;
  personajes: Personaje[];
  hilos: z.infer<typeof HiloInicialEsquema>[];
  vinculos: VinculoInicial[];
}

export async function leerMundoDeDisco(carpeta: string): Promise<MundoEnDisco> {
  const meta = MundoEsquema.parse(JSON.parse(await readFile(join(carpeta, 'mundo.json'), 'utf8')));
  const biblia = await readFile(join(carpeta, 'biblia.md'), 'utf8');
  const crudos = z
    .array(PersonajeEsquema)
    .parse(JSON.parse(await readFile(join(carpeta, 'personajes.json'), 'utf8')));

  const personajes: Personaje[] = crudos.map((p) => ({
    id: p.id,
    mundoId: meta.id,
    nombre: p.nombre,
    resena: p.resena,
    // Un dormido nunca lleva expediente, aunque el fichero traiga uno: es lo
    // que hace que un elenco grande siga siendo barato.
    expediente: p.situacion === 'dormido' ? null : (p.expediente ?? null),
    situacion: p.situacion,
    rasgos: p.rasgos.map((r) => ({
      nombre: r.nombre,
      base: r.base,
      actual: r.base,
      estado: 'estable' as const,
      nota: null,
      turnoGrieta: null,
    })),
    anclaVisual: p.anclaVisual ?? null,
    fijos: p.fijos,
  }));

  const { hilosIniciales, ...resto } = meta;
  const ids = new Set(crudos.map((p) => p.id));
  const vinculos: VinculoInicial[] = crudos.flatMap((p) =>
    p.vinculos
      .filter((v) => v.con !== p.id && ids.has(v.con))
      .map((v) => ({ deId: p.id, aId: v.con, intensidad: v.intensidad, naturaleza: v.naturaleza, tipo: v.tipo })),
  );
  return { mundo: { ...resto, biblia }, personajes, hilos: hilosIniciales, vinculos };
}

export async function guardarMundoEnDb(db: Db, enDisco: MundoEnDisco): Promise<void> {
  await guardarMundo(db, enDisco.mundo);
  for (const personaje of enDisco.personajes) {
    await guardarPersonaje(db, personaje);
  }
}

/**
 * Los hilos iniciales son por partida, no por mundo: se siembran al crear una
 * historia. Esta función los deja listos para una historia concreta.
 */
export async function sembrarHilosIniciales(
  db: Db,
  historiaId: string,
  hilos: MundoEnDisco['hilos'],
): Promise<void> {
  for (const hilo of hilos) {
    await guardarHilo(db, {
      id: `${historiaId}__${hilo.id}`,
      historiaId,
      titulo: hilo.titulo,
      descripcion: hilo.descripcion,
      participantes: hilo.participantes,
      estado: hilo.estado,
      siguientePaso: hilo.siguientePaso,
      urgencia: hilo.urgencia,
      ultimoAvance: -1,
    });
  }
}

/** Carga todos los mundos de `/worlds`. Devuelve sus nombres. */
export async function cargarMundosDeDisco(db: Db): Promise<string[]> {
  let entradas: string[];
  try {
    entradas = await readdir(DIRECTORIO_MUNDOS);
  } catch {
    return [];
  }

  const cargados: string[] = [];
  for (const entrada of entradas) {
    const carpeta = join(DIRECTORIO_MUNDOS, entrada);
    try {
      if (!(await stat(carpeta)).isDirectory()) continue;
      const enDisco = await leerMundoDeDisco(carpeta);
      await guardarMundoEnDb(db, enDisco);
      cargados.push(enDisco.mundo.nombre);
    } catch (error) {
      console.error(`No se pudo cargar el mundo "${entrada}":`, error);
    }
  }
  return cargados;
}

/** Los hilos iniciales de un mundo, leídos de disco. */
export async function hilosInicialesDe(mundoId: string): Promise<MundoEnDisco['hilos']> {
  let entradas: string[];
  try {
    entradas = await readdir(DIRECTORIO_MUNDOS);
  } catch {
    return [];
  }
  for (const entrada of entradas) {
    try {
      const enDisco = await leerMundoDeDisco(join(DIRECTORIO_MUNDOS, entrada));
      if (enDisco.mundo.id === mundoId) return enDisco.hilos;
    } catch {
      /* se ignoran las carpetas que no son mundos */
    }
  }
  return [];
}

/** Los vínculos de partida. Nunca pisan uno que ya se movió: la partida manda. */
export async function sembrarVinculosIniciales(
  db: Db,
  historiaId: string,
  vinculos: VinculoInicial[],
): Promise<number> {
  let insertados = 0;
  for (const v of vinculos) {
    // El envoltorio de Db no expone las filas afectadas: RETURNING las cuenta.
    const { rows } = await db.query(
      `INSERT INTO relacion (id, historia_id, de_id, a_id, naturaleza, intensidad, nota_reciente,
                             ultimo_cambio, ultima_direccion, observada, tipo)
       VALUES ($1, $2, $3, $4, $5, $6, '', NULL, NULL, false, $7)
       ON CONFLICT (historia_id, de_id, a_id) DO NOTHING
       RETURNING id`,
      [`${historiaId}__${v.deId}__${v.aId}`, historiaId, v.deId, v.aId, v.naturaleza, v.intensidad, v.tipo],
    );
    insertados += rows.length;
  }
  return insertados;
}

/** Los vínculos iniciales de un mundo, leídos de disco. */
export async function vinculosInicialesDe(mundoId: string): Promise<VinculoInicial[]> {
  let entradas: string[];
  try {
    entradas = await readdir(DIRECTORIO_MUNDOS);
  } catch {
    return [];
  }
  for (const entrada of entradas) {
    try {
      const enDisco = await leerMundoDeDisco(join(DIRECTORIO_MUNDOS, entrada));
      if (enDisco.mundo.id === mundoId) return enDisco.vinculos;
    } catch {
      /* se ignoran las carpetas que no son mundos */
    }
  }
  return [];
}

/** Las partidas creadas antes de que existieran los vínculos también los reciben. */
export async function sembrarVinculosEnPartidasExistentes(db: Db): Promise<number> {
  const { rows } = await db.query<{ id: string; mundo_id: string }>(
    `SELECT id, mundo_id FROM historia`,
  );
  let total = 0;
  for (const h of rows) {
    total += await sembrarVinculosIniciales(db, h.id, await vinculosInicialesDe(h.mundo_id));
  }
  return total;
}
