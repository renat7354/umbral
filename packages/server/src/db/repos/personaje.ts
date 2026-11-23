import type { EstadoPersonaje, FijosPersonaje, Personaje, Rasgo, SituacionPersonaje } from '@umbral/shared';
import type { Db } from '../client.js';
import { registrarCambio } from './efecto.js';

interface FilaPersonaje {
  id: string;
  mundo_id: string;
  historia_id: string | null;
  nombre: string;
  resena: string;
  expediente: string | null;
  situacion: SituacionPersonaje;
  rasgos: Rasgo[];
  ancla_visual: string | null;
  fijos: FijosPersonaje | null;
}

/** Sin datos fijos en la base cuenta como menor. Nunca `menor: false` por defecto. */
function fijosDesconocidos(): FijosPersonaje {
  return { menor: true, edad: null, alias: [], rasgos: [], parentescos: [], sinParentesco: [] };
}

function aPersonaje(fila: FilaPersonaje): Personaje {
  return {
    id: fila.id,
    mundoId: fila.mundo_id,
    historiaId: fila.historia_id ?? null,
    nombre: fila.nombre,
    resena: fila.resena,
    expediente: fila.expediente,
    situacion: fila.situacion,
    rasgos: fila.rasgos ?? [],
    anclaVisual: fila.ancla_visual,
    fijos: fila.fijos ?? fijosDesconocidos(),
  };
}

export async function guardarPersonaje(db: Db, p: Personaje): Promise<void> {
  await db.query(
    `INSERT INTO personaje (id, mundo_id, nombre, resena, expediente, situacion,
                            rasgos, ancla_visual, fijos, historia_id)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
     ON CONFLICT (id) DO UPDATE SET
       nombre = EXCLUDED.nombre,
       resena = EXCLUDED.resena,
       expediente = EXCLUDED.expediente,
       situacion = EXCLUDED.situacion,
       rasgos = EXCLUDED.rasgos,
       ancla_visual = EXCLUDED.ancla_visual,
       fijos = EXCLUDED.fijos`,
    [
      p.id,
      p.mundoId,
      p.nombre,
      p.resena,
      p.expediente,
      p.situacion,
      JSON.stringify(p.rasgos),
      p.anclaVisual,
      JSON.stringify(p.fijos),
      p.historiaId,
    ],
  );
}

/**
 * TODOS los personajes del mundo, dormidos incluidos, más los que nacieron en
 * esta partida (F8b). Con `historiaId` null, solo los del mundo. Nunca los de
 * otra partida: un personaje de una partida no existe en ninguna otra.
 *
 * Esta consulta es la que impide que el Director sea ciego a nadie. Si alguna
 * vez alguien le añade un `WHERE situacion = 'despierto'`, el motor vuelve a
 * tener el defecto de Character.ai: solo aparecen los de siempre.
 */
export async function listarPersonajes(
  db: Db,
  mundoId: string,
  historiaId: string | null,
): Promise<Personaje[]> {
  const { rows } = await db.query<FilaPersonaje>(
    `SELECT * FROM personaje
      WHERE mundo_id = $1 AND (historia_id IS NULL OR historia_id = $2)
      ORDER BY nombre`,
    [mundoId, historiaId],
  );
  return rows.map(aPersonaje);
}

/**
 * Un personaje que nace en esta partida (F8b). Se registra antes de escribir:
 * rebobinar el turno lo borra. El motor ya ha comprobado nombre, epíteto y edad.
 */
export async function crearPersonajeDePartida(
  db: Db,
  turnoId: string,
  historiaId: string,
  p: Omit<Personaje, 'historiaId'>,
): Promise<void> {
  await registrarCambio(db, turnoId, 'personaje', [p.id]);
  await db.query(
    `INSERT INTO personaje (id, mundo_id, historia_id, nombre, resena, expediente,
                            situacion, rasgos, ancla_visual, fijos)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
    [
      p.id,
      p.mundoId,
      historiaId,
      p.nombre,
      p.resena,
      p.expediente,
      p.situacion,
      JSON.stringify(p.rasgos),
      p.anclaVisual,
      JSON.stringify(p.fijos),
    ],
  );
}

/** Si una partida puede ver a este personaje: es del mundo o nació en ella (F8b). */
export function esDeLaPartida(p: Pick<Personaje, 'historiaId'>, historiaId: string): boolean {
  return p.historiaId === null || p.historiaId === historiaId;
}

export async function obtenerPersonaje(db: Db, id: string): Promise<Personaje | null> {
  const { rows } = await db.query<FilaPersonaje>(`SELECT * FROM personaje WHERE id = $1`, [id]);
  return rows[0] ? aPersonaje(rows[0]) : null;
}

/** Los expedientes completos, solo de quien va a actuar. */
export async function obtenerExpedientes(db: Db, ids: string[]): Promise<Personaje[]> {
  if (ids.length === 0) return [];
  const { rows } = await db.query<FilaPersonaje>(
    `SELECT * FROM personaje WHERE id = ANY($1::text[])`,
    [ids],
  );
  return rows.map(aPersonaje);
}

/** Un personaje dormido al que le acabamos de escribir el expediente. */
export async function despertar(db: Db, id: string, expediente: string): Promise<void> {
  await db.query(
    `UPDATE personaje SET expediente = $2, situacion = 'despierto' WHERE id = $1`,
    [id, expediente],
  );
}

// --- Rasgos de la partida --------------------------------------------------
//
// Los rasgos de `personaje` son los del MUNDO: la base de cada partida, que el
// cargador reescribe desde disco en cada arranque. Lo que la historia mueve
// vive en `personaje_estado.rasgos`, por partida.

/** Los rasgos de este personaje EN ESTA PARTIDA; si nada los ha movido, los del mundo. */
export async function rasgosEnPartida(
  db: Db,
  historiaId: string,
  personajeId: string,
): Promise<Rasgo[]> {
  const estado = await obtenerEstado(db, historiaId, personajeId);
  if (estado?.rasgos) return estado.rasgos;
  return (await obtenerPersonaje(db, personajeId))?.rasgos ?? [];
}

export async function guardarRasgosEnPartida(
  db: Db,
  historiaId: string,
  personajeId: string,
  rasgos: Rasgo[],
): Promise<void> {
  await db.query(
    `INSERT INTO personaje_estado (personaje_id, historia_id, rasgos) VALUES ($1, $2, $3)
     ON CONFLICT (personaje_id, historia_id) DO UPDATE SET rasgos = EXCLUDED.rasgos`,
    [personajeId, historiaId, JSON.stringify(rasgos)],
  );
}

/** Copias de los personajes con los rasgos de la partida en lugar de los del mundo. */
export async function conRasgosDePartida(
  db: Db,
  historiaId: string,
  personajes: Personaje[],
): Promise<Personaje[]> {
  if (personajes.length === 0) return [];
  const estados = await listarEstados(db, historiaId);
  const porId = new Map(estados.map((e) => [e.personajeId, e.rasgos]));
  return personajes.map((p) => ({ ...p, rasgos: porId.get(p.id) ?? p.rasgos }));
}

// --- Estado del personaje dentro de una partida ---------------------------

interface FilaEstado {
  personaje_id: string;
  historia_id: string;
  ubicacion: string | null;
  situacion_actual: string;
  ultima_aparicion: number;
  rasgos: Rasgo[] | null;
}

function aEstado(fila: FilaEstado): EstadoPersonaje {
  return {
    personajeId: fila.personaje_id,
    historiaId: fila.historia_id,
    ubicacion: fila.ubicacion,
    situacionActual: fila.situacion_actual,
    ultimaAparicion: fila.ultima_aparicion,
    rasgos: fila.rasgos ?? null,
  };
}

export async function listarEstados(db: Db, historiaId: string): Promise<EstadoPersonaje[]> {
  const { rows } = await db.query<FilaEstado>(
    `SELECT * FROM personaje_estado WHERE historia_id = $1`,
    [historiaId],
  );
  return rows.map(aEstado);
}

export async function obtenerEstado(
  db: Db,
  historiaId: string,
  personajeId: string,
): Promise<EstadoPersonaje | null> {
  const { rows } = await db.query<FilaEstado>(
    `SELECT * FROM personaje_estado WHERE historia_id = $1 AND personaje_id = $2`,
    [historiaId, personajeId],
  );
  return rows[0] ? aEstado(rows[0]) : null;
}

/**
 * Dónde está y cómo queda alguien. No toca los rasgos: esos tienen su propia
 * escritura, y un estado que se guarda no debe pisar el arco de nadie.
 */
export async function guardarEstado(
  db: Db,
  estado: Omit<EstadoPersonaje, 'rasgos'>,
): Promise<void> {
  await db.query(
    `INSERT INTO personaje_estado (personaje_id, historia_id, ubicacion,
                                   situacion_actual, ultima_aparicion)
     VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (personaje_id, historia_id) DO UPDATE SET
       ubicacion = EXCLUDED.ubicacion,
       situacion_actual = EXCLUDED.situacion_actual,
       ultima_aparicion = EXCLUDED.ultima_aparicion`,
    [
      estado.personajeId,
      estado.historiaId,
      estado.ubicacion,
      estado.situacionActual,
      estado.ultimaAparicion,
    ],
  );
}
