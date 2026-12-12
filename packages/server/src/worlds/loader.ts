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
  TIRADA_POR_DEFECTO,
  type SistemaMundo,
  type Mundo,
  type Personaje,
  type TipoVinculo,
} from '@umbral/shared';
import type { Db } from '../db/client.js';
import { romanceProhibidoCon } from '../engine/menores.js';
import { minutoDeIso } from '../engine/calendario.js';
import { VARIANTES_COMUNES } from '../engine/retratos/catalogo.js';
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
export const FijosEsquema = z.object({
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
  epiteto: z.string().min(1).optional(),
  nombreEsPalabra: z.boolean().default(false),
  conocidoDesdeElInicio: z.boolean().default(false),
  /** Clave del mundo → letra con signo opcional («B+»). Se valida contra el sistema al cargar. */
  bandas: z.record(z.string().min(1), z.string().min(1)).optional(),
});

/** Un alias en minúscula o que empieza por artículo es un epíteto («el doctor»); si no, es un nombre («All Might»). */
export function esAliasEpiteto(alias: string): boolean {
  const t = alias.trim();
  return /^(el|la|los|las|un|una)\s/i.test(t) || t === t.toLowerCase();
}

export const EPITETO_POR_DEFECTO = 'una persona desconocida';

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

const ClaseObstaculoEsquema = z.enum(['facil', 'normal', 'dificil', 'extremo']);

const CosteCondicionEsquema = z.object({
  tipo: z.string().min(1),
  turnos: z.number().int().min(1),
  claves: z.array(z.string().min(1)).min(1),
  resta: z.number().int().min(1),
});

const TiradaEsquema = z.object({
  cortes: z
    .object({
      exito: z.number().int().default(TIRADA_POR_DEFECTO.cortes.exito),
      exitoConCoste: z.number().int().default(TIRADA_POR_DEFECTO.cortes.exitoConCoste),
    })
    .default(TIRADA_POR_DEFECTO.cortes),
  margen: z.number().int().min(0).default(TIRADA_POR_DEFECTO.margen),
  topeFactores: z.number().int().min(0).default(TIRADA_POR_DEFECTO.topeFactores),
  sueloAnula: z.number().int().max(0).default(TIRADA_POR_DEFECTO.sueloAnula),
  clases: z
    .object({
      facil: z.string().min(1).default(TIRADA_POR_DEFECTO.clases.facil),
      normal: z.string().min(1).default(TIRADA_POR_DEFECTO.clases.normal),
      dificil: z.string().min(1).default(TIRADA_POR_DEFECTO.clases.dificil),
      extremo: z.string().min(1).default(TIRADA_POR_DEFECTO.clases.extremo),
    })
    .default(TIRADA_POR_DEFECTO.clases),
  clavesSociales: z.array(z.string().min(1)).default([]),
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
  tirada: TiradaEsquema.default(TIRADA_POR_DEFECTO),
  costesPorClave: z
    .record(z.string().min(1), z.object({ exitoConCoste: CosteCondicionEsquema, fallo: CosteCondicionEsquema }))
    .default({}),
  obstaculos: z
    .array(
      z.object({
        id: z.string().regex(/^[a-z0-9-]+$/),
        nombre: z.string().min(1),
        lugar: z.string().min(1),
        clase: ClaseObstaculoEsquema,
      }),
    )
    .default([]),
  condiciones: z
    .array(
      z.object({
        tipo: z.string().min(1),
        duracion: z.number().int().min(1).nullable(),
        resta: z.number().int().min(1),
        claves: z.array(z.string().min(1)).default([]),
      }),
    )
    .default([]),
});

const FechaDelMundoEsquema = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  titulo: z.string().min(1),
  cuando: z.string(),
  sinHora: z.boolean().default(false),
  /** false: solo la conoce el Director, y solo el día en que ocurre. */
  publica: z.boolean().default(true),
  descripcion: z.string().default(''),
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
  fechas: z.array(FechaDelMundoEsquema).default([]),
  retratos: z
    .object({
      fondoDia: z.string().min(1),
      fondoNoche: z.string().min(1),
      variantesPropias: z
        .array(
          z.object({
            id: z.string().regex(/^[a-z][a-z0-9-]*$/),
            prompt: z.string().min(1),
            pose: z.string().min(1).nullable(),
            fondo: z.enum(['dia', 'noche']),
            soloEnCombate: z.boolean(),
          }),
        )
        .default([]),
    })
    .nullable()
    .default(null),
});

/** La letra de una banda sin su signo: «B+» → «B», «SS» → «SS». */
function letraSinSigno(banda: string): string {
  return banda.replace(/[+-]$/, '');
}

/**
 * Los datos de la tirada apuntan a ejes y letras que existen en este mundo.
 * Un error aquí es fatal y nombra el mundo: un coste sobre un eje que no
 * existe se descubriría a mitad de una partida.
 */
function validarTirada(mundoId: string, sistema: SistemaMundo, personajes: Personaje[]): void {
  const ejes = new Set(sistema.atributos.map((a) => a.clave));
  const letras = new Set(sistema.bandas.map((b) => b.letra));
  const quePasa = (donde: string, detalle: string) => new Error(`Mundo "${mundoId}", ${donde}: ${detalle}`);

  const { cortes } = sistema.tirada;
  if (cortes.exitoConCoste >= cortes.exito) {
    throw quePasa('tirada.cortes', `exitoConCoste (${cortes.exitoConCoste}) tiene que ser menor que exito (${cortes.exito})`);
  }
  for (const [clase, banda] of Object.entries(sistema.tirada.clases)) {
    if (!letras.has(letraSinSigno(banda))) {
      throw quePasa(`tirada.clases.${clase}`, `la letra «${banda}» no existe en sistema.bandas`);
    }
  }
  for (const clave of sistema.tirada.clavesSociales) {
    if (!ejes.has(clave)) throw quePasa('tirada.clavesSociales', `«${clave}» no es un eje del mundo`);
  }
  for (const [clave, coste] of Object.entries(sistema.costesPorClave)) {
    if (!ejes.has(clave)) throw quePasa('costesPorClave', `«${clave}» no es un eje del mundo`);
    for (const [cual, c] of Object.entries(coste)) {
      for (const k of c.claves) {
        if (!ejes.has(k)) throw quePasa(`costesPorClave.${clave}.${cual}.claves`, `«${k}» no es un eje del mundo`);
      }
    }
  }
  const idsDeObstaculo = new Set<string>();
  for (const o of sistema.obstaculos) {
    if (idsDeObstaculo.has(o.id)) throw quePasa('obstaculos', `id repetido: «${o.id}»`);
    idsDeObstaculo.add(o.id);
  }
  const tipos = new Set<string>();
  for (const c of sistema.condiciones) {
    if (tipos.has(c.tipo)) throw quePasa('condiciones', `tipo repetido: «${c.tipo}»`);
    tipos.add(c.tipo);
    for (const k of c.claves) {
      if (!ejes.has(k)) throw quePasa(`condiciones.${c.tipo}.claves`, `«${k}» no es un eje del mundo`);
    }
  }
  for (const p of personajes) {
    for (const [clave, banda] of Object.entries(p.fijos.bandas ?? {})) {
      if (!ejes.has(clave)) throw quePasa(`personaje "${p.id}", fijos.bandas`, `«${clave}» no es un eje del mundo`);
      if (!letras.has(letraSinSigno(banda))) {
        throw quePasa(`personaje "${p.id}", fijos.bandas.${clave}`, `la letra «${banda}» no existe en sistema.bandas`);
      }
    }
  }
}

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
  const sinValidar: unknown = JSON.parse(await readFile(join(carpeta, 'personajes.json'), 'utf8'));
  if (!Array.isArray(sinValidar)) throw new Error(`Mundo "${meta.id}": personajes.json no es una lista`);
  // Uno a uno, para que el error diga QUÉ personaje está mal.
  const crudos = sinValidar.map((c: unknown, i) => {
    const r = PersonajeEsquema.safeParse(c);
    if (r.success) return r.data;
    const id = (c as { id?: unknown } | null)?.id;
    throw new Error(
      `Mundo "${meta.id}", personaje "${typeof id === 'string' ? id : `#${i}`}": ${z.prettifyError(r.error)}`,
    );
  });

  const personajes: Personaje[] = crudos.map((p) => ({
    id: p.id,
    mundoId: meta.id,
    historiaId: null,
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

  // Todo personaje lleva epíteto: el suyo, el primer alias que lo sea o el de por defecto.
  for (const p of personajes) {
    p.fijos.epiteto ??= p.fijos.alias.find(esAliasEpiteto) ?? EPITETO_POR_DEFECTO;
  }
  // Dos personajes no comparten epíteto (salvo el de por defecto, que aún nadie ha escrito).
  const dueños = new Map<string, string>();
  for (const p of personajes) {
    const e = p.fijos.epiteto!;
    if (e === EPITETO_POR_DEFECTO) continue;
    const clave = e.toLowerCase().trim();
    const otro = dueños.get(clave);
    if (otro !== undefined) throw new Error(`epíteto repetido en ${meta.id}: «${e}» (${otro}, ${p.id})`);
    dueños.set(clave, p.id);
  }

  // Las fechas caen en un formato válido, no antes del inicio y sin ids repetidos.
  const idsDeFecha = new Set<string>();
  for (const f of meta.fechas) {
    let minuto: number;
    try {
      minuto = minutoDeIso(meta.calendario, f.cuando);
    } catch {
      throw new Error(`Mundo "${meta.id}", fecha "${f.id}": «${f.cuando}» no tiene el formato AAAA-MM-DDTHH:MM`);
    }
    if (minuto < 0) {
      throw new Error(
        `Mundo "${meta.id}", fecha "${f.id}": «${f.cuando}» es anterior al inicio del calendario (${meta.calendario.inicio})`,
      );
    }
    if (idsDeFecha.has(f.id)) throw new Error(`Mundo "${meta.id}": id de fecha repetido: «${f.id}»`);
    idsDeFecha.add(f.id);
  }

  validarTirada(meta.id, meta.sistema, personajes);

  // Una variante propia se genera desde su pose, y su id no puede pisar uno común.
  for (const v of meta.retratos?.variantesPropias ?? []) {
    if (!v.pose) throw new Error(`Mundo "${meta.id}": la variante propia «${v.id}» necesita una pose`);
    if (VARIANTES_COMUNES.some((c) => c.id === v.id)) {
      throw new Error(`Mundo "${meta.id}": la variante propia «${v.id}» repite el id de una variante común`);
    }
  }

  const { hilosIniciales, ...resto } = meta;
  const ids = new Set(crudos.map((p) => p.id));
  const vinculos: VinculoInicial[] = crudos.flatMap((p) =>
    p.vinculos
      .filter((v) => v.con !== p.id && ids.has(v.con))
      .map((v) => ({ deId: p.id, aId: v.con, intensidad: v.intensidad, naturaleza: v.naturaleza, tipo: v.tipo })),
  );
  // Un vínculo sembrado nunca es romántico con un menor: si lo es, el mundo no carga.
  const menores = new Set(personajes.filter((p) => p.fijos.menor).map((p) => p.id));
  for (const v of vinculos) {
    const motivo = romanceProhibidoCon(menores, [v.deId, v.aId], { tipo: v.tipo });
    if (motivo) {
      throw new Error(`Mundo "${meta.id}": el vínculo ${v.deId} → ${v.aId} no puede ser romántico: ${motivo}`);
    }
  }
  // Los parentescos apuntan a otro personaje de este mundo.
  for (const p of personajes) {
    for (const e of [...p.fijos.parentescos, ...p.fijos.sinParentesco]) {
      if (e.con === p.id || !ids.has(e.con)) {
        throw new Error(
          `Mundo "${meta.id}", personaje "${p.id}": el parentesco con "${e.con}" no apunta a otro personaje del mundo`,
        );
      }
    }
  }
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
      cerradoPor: null,
    });
  }
}

/**
 * Carga todos los mundos de `directorio` (por defecto, /worlds). Devuelve sus
 * nombres. Cualquier error de una carpeta con mundo.json para el arranque: un
 * mundo a medias haría pasar por adulto a un personaje sin `fijos.menor`. Las
 * carpetas sin mundo.json no son mundos y se ignoran.
 */
export async function cargarMundosDeDisco(db: Db, directorio: string = DIRECTORIO_MUNDOS): Promise<string[]> {
  let entradas: string[];
  try {
    entradas = await readdir(directorio);
  } catch {
    return [];
  }

  const cargados: string[] = [];
  for (const entrada of entradas) {
    const carpeta = join(directorio, entrada);
    if (!(await stat(carpeta)).isDirectory()) continue;
    if (!(await readdir(carpeta)).includes('mundo.json')) continue;
    try {
      const enDisco = await leerMundoDeDisco(carpeta);
      await guardarMundoEnDb(db, enDisco);
      cargados.push(enDisco.mundo.nombre);
    } catch (error) {
      throw new Error(
        `No se pudo cargar el mundo "${entrada}": ${error instanceof Error ? error.message : String(error)}`,
        { cause: error },
      );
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

/**
 * Los vínculos de partida. Nunca pisan uno que ya se movió: la partida manda.
 *
 * Única excepción, decidida por el autor: en una partida existente, la fila
 * SEMBRADA (su id es `${historiaId}__${de}__${a}`) que sigue en 'otro' recibe
 * el tipo del mundo. Solo esa columna. Una relación del mismo par creada por el
 * extractor tiene otro id y no se toca. Devuelve insertadas + actualizadas.
 */
export async function sembrarVinculosIniciales(
  db: Db,
  historiaId: string,
  vinculos: VinculoInicial[],
): Promise<number> {
  let cambiados = 0;
  for (const v of vinculos) {
    // El envoltorio de Db no expone las filas afectadas: RETURNING las cuenta.
    const { rows } = await db.query(
      `INSERT INTO relacion (id, historia_id, de_id, a_id, naturaleza, intensidad, nota_reciente,
                             ultimo_cambio, ultima_direccion, observada, tipo)
       VALUES ($1, $2, $3, $4, $5, $6, '', NULL, NULL, false, $7)
       ON CONFLICT (historia_id, de_id, a_id) DO UPDATE SET tipo = EXCLUDED.tipo
         WHERE relacion.tipo = 'otro' AND relacion.id = EXCLUDED.id AND EXCLUDED.tipo <> 'otro'
       RETURNING id`,
      [`${historiaId}__${v.deId}__${v.aId}`, historiaId, v.deId, v.aId, v.naturaleza, v.intensidad, v.tipo],
    );
    cambiados += rows.length;
  }
  return cambiados;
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

/**
 * Las partidas creadas antes de que existieran los vínculos también los reciben,
 * y sus vínculos sembrados en 'otro', el tipo del mundo.
 */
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
