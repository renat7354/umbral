import { JUGADOR } from '@umbral/shared';
import type { Hilo, Relacion, SucesoFormativo, TipoVinculo } from '@umbral/shared';
import type { Db } from '../client.js';
import { registrarCambio } from './efecto.js';

// --- Hilos ----------------------------------------------------------------

interface FilaHilo {
  id: string;
  historia_id: string;
  titulo: string;
  descripcion: string;
  participantes: string[];
  estado: Hilo['estado'];
  siguiente_paso: string;
  urgencia: number;
  ultimo_avance: number;
  cerrado_por: string | null;
}

function aHilo(f: FilaHilo): Hilo {
  return {
    id: f.id,
    historiaId: f.historia_id,
    titulo: f.titulo,
    descripcion: f.descripcion,
    participantes: f.participantes ?? [],
    estado: f.estado,
    siguientePaso: f.siguiente_paso,
    urgencia: f.urgencia,
    ultimoAvance: f.ultimo_avance,
    cerradoPor: f.cerrado_por ?? null,
  };
}

export async function guardarHilo(db: Db, hilo: Hilo): Promise<void> {
  await db.query(
    `INSERT INTO hilo (id, historia_id, titulo, descripcion, participantes,
                       estado, siguiente_paso, urgencia, ultimo_avance)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
     ON CONFLICT (id) DO UPDATE SET
       titulo = EXCLUDED.titulo,
       descripcion = EXCLUDED.descripcion,
       participantes = EXCLUDED.participantes,
       estado = EXCLUDED.estado,
       siguiente_paso = EXCLUDED.siguiente_paso,
       urgencia = EXCLUDED.urgencia,
       ultimo_avance = EXCLUDED.ultimo_avance`,
    [
      hilo.id,
      hilo.historiaId,
      hilo.titulo,
      hilo.descripcion,
      JSON.stringify(hilo.participantes),
      hilo.estado,
      hilo.siguientePaso,
      hilo.urgencia,
      hilo.ultimoAvance,
    ],
  );
}

/**
 * Cierra un hilo porque un hecho lo resolvió (F10). Deja registrado el cambio
 * para que rebobinar lo devuelva a como estaba.
 */
export async function cerrarHilo(db: Db, turnoId: string, hiloId: string, hechoId: string): Promise<void> {
  await registrarCambio(db, turnoId, 'hilo', [hiloId]);
  await db.query(`UPDATE hilo SET estado = 'cerrado', cerrado_por = $2 WHERE id = $1`, [hiloId, hechoId]);
}

export async function listarHilos(db: Db, historiaId: string): Promise<Hilo[]> {
  const { rows } = await db.query<FilaHilo>(
    `SELECT * FROM hilo WHERE historia_id = $1 ORDER BY urgencia DESC, titulo`,
    [historiaId],
  );
  return rows.map(aHilo);
}

export async function obtenerHilo(db: Db, id: string): Promise<Hilo | null> {
  const { rows } = await db.query<FilaHilo>(`SELECT * FROM hilo WHERE id = $1`, [id]);
  return rows[0] ? aHilo(rows[0]) : null;
}

/**
 * La urgencia de un hilo ignorado crece sola: así el mundo acaba reclamando la
 * escena en lugar de esperar educadamente a que el jugador se acuerde.
 */
export async function subirUrgenciaDeIgnorados(
  db: Db,
  historiaId: string,
  indiceActual: number,
): Promise<void> {
  await db.query(
    `UPDATE hilo
        SET urgencia = LEAST(10, urgencia + 1)
      WHERE historia_id = $1
        AND estado = 'abierto'
        AND $2 - ultimo_avance >= 4
        AND urgencia < 10`,
    [historiaId, indiceActual],
  );
}

/** Cada cuántos minutos de ficción un hilo abierto gana un punto de urgencia. */
const MINUTOS_POR_PUNTO = 240;
/** Tope por turno: ni el salto más largo dispara todos los hilos a la vez. */
const SUBIDA_MAXIMA = 3;

/**
 * El mundo se mueve mientras el jugador no mira.
 *
 * Antes la urgencia subía por número de turnos, lo que hacía que tres minutos
 * y tres días pesaran igual. Atarla al tiempo transcurrido es lo que convierte
 * un salto nocturno en algo que se nota: al abrir la escena siguiente, las
 * tramas han tenido una noche entera para moverse.
 */
export async function subirUrgenciaPorTiempo(
  db: Db,
  historiaId: string,
  minutos: number,
): Promise<boolean> {
  const subida = Math.min(SUBIDA_MAXIMA, Math.floor(minutos / MINUTOS_POR_PUNTO));
  if (subida <= 0) return false;

  await db.query(
    `UPDATE hilo
        SET urgencia = LEAST(10, urgencia + $2)
      WHERE historia_id = $1 AND estado = 'abierto' AND urgencia < 10`,
    [historiaId, subida],
  );
  return true;
}

// --- Relaciones -----------------------------------------------------------

interface FilaRelacion {
  id: string;
  historia_id: string;
  de_id: string;
  a_id: string;
  naturaleza: string;
  intensidad: number;
  nota_reciente: string;
  ultimo_cambio: number | null;
  ultima_direccion: 'sube' | 'baja' | null;
  observada: boolean;
  por_rumor: boolean;
  tipo: TipoVinculo;
}

function aRelacion(f: FilaRelacion): Relacion {
  return {
    id: f.id,
    historiaId: f.historia_id,
    deId: f.de_id,
    aId: f.a_id,
    naturaleza: f.naturaleza,
    intensidad: f.intensidad,
    notaReciente: f.nota_reciente,
    ultimoCambio: f.ultimo_cambio ?? null,
    ultimaDireccion: f.ultima_direccion ?? null,
    observada: f.observada ?? false,
    porRumor: f.por_rumor ?? false,
    tipo: f.tipo ?? 'otro',
  };
}

export async function guardarRelacion(db: Db, r: Relacion): Promise<void> {
  await db.query(
    `INSERT INTO relacion (id, historia_id, de_id, a_id, naturaleza, intensidad, nota_reciente,
                           ultimo_cambio, ultima_direccion, observada, por_rumor, tipo)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
     ON CONFLICT (historia_id, de_id, a_id) DO UPDATE SET
       naturaleza = EXCLUDED.naturaleza,
       intensidad = EXCLUDED.intensidad,
       nota_reciente = EXCLUDED.nota_reciente,
       ultimo_cambio = EXCLUDED.ultimo_cambio,
       ultima_direccion = EXCLUDED.ultima_direccion,
       observada = EXCLUDED.observada,
       por_rumor = EXCLUDED.por_rumor,
       tipo = EXCLUDED.tipo`,
    [r.id, r.historiaId, r.deId, r.aId, r.naturaleza, r.intensidad, r.notaReciente,
     r.ultimoCambio, r.ultimaDireccion, r.observada, r.porRumor, r.tipo],
  );
}

/** Lo que `deId` siente hacia `aId`. Tiene dirección: no es lo mismo al revés. */
export async function obtenerRelacion(
  db: Db,
  historiaId: string,
  deId: string,
  aId: string,
): Promise<Relacion | null> {
  const { rows } = await db.query<FilaRelacion>(
    `SELECT * FROM relacion WHERE historia_id = $1 AND de_id = $2 AND a_id = $3`,
    [historiaId, deId, aId],
  );
  return rows[0] ? aRelacion(rows[0]) : null;
}

export async function listarRelaciones(db: Db, historiaId: string): Promise<Relacion[]> {
  const { rows } = await db.query<FilaRelacion>(
    `SELECT * FROM relacion WHERE historia_id = $1`,
    [historiaId],
  );
  return rows.map(aRelacion);
}

/** Lo que sienten unos personajes por otros. Nunca la relación con el jugador. */
export async function listarVinculosEntre(
  db: Db,
  historiaId: string,
  deIds: string[],
): Promise<Relacion[]> {
  if (deIds.length === 0) return [];
  const { rows } = await db.query<FilaRelacion>(
    `SELECT * FROM relacion
      WHERE historia_id = $1 AND de_id = ANY($2::text[]) AND a_id <> $3
      ORDER BY de_id, a_id`,
    [historiaId, deIds, JUGADOR],
  );
  return rows.map(aRelacion);
}

// --- Sucesos formativos ---------------------------------------------------

interface FilaFormativo {
  id: string;
  personaje_id: string;
  historia_id: string;
  turno_id: string;
  suceso: string;
  efecto_interno: string;
  rasgo: string;
  direccion: 'sube' | 'baja';
  consolidado: boolean;
  creado_en: Date | string;
}

function aFormativo(f: FilaFormativo): SucesoFormativo {
  return {
    id: f.id,
    personajeId: f.personaje_id,
    historiaId: f.historia_id,
    turnoId: f.turno_id,
    suceso: f.suceso,
    efectoInterno: f.efecto_interno,
    rasgo: f.rasgo,
    direccion: f.direccion,
    consolidado: f.consolidado,
    creadoEn: new Date(f.creado_en).toISOString(),
  };
}

export async function guardarFormativo(db: Db, s: SucesoFormativo): Promise<void> {
  await db.query(
    `INSERT INTO suceso_formativo (id, personaje_id, historia_id, turno_id, suceso,
                                   efecto_interno, rasgo, direccion, consolidado)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
     ON CONFLICT (id) DO UPDATE SET consolidado = EXCLUDED.consolidado`,
    [
      s.id,
      s.personajeId,
      s.historiaId,
      s.turnoId,
      s.suceso,
      s.efectoInterno,
      s.rasgo,
      s.direccion,
      s.consolidado,
    ],
  );
}

/** El arco del personaje: qué lo marcó, en orden. */
export async function arcoDe(
  db: Db,
  historiaId: string,
  personajeId: string,
): Promise<SucesoFormativo[]> {
  const { rows } = await db.query<FilaFormativo>(
    `SELECT * FROM suceso_formativo
      WHERE historia_id = $1 AND personaje_id = $2
      ORDER BY creado_en`,
    [historiaId, personajeId],
  );
  return rows.map(aFormativo);
}

/**
 * Sucesos previos sobre el MISMO rasgo del MISMO personaje. Si existe alguno,
 * el golpe de ahora ya no abre una grieta: la consolida.
 */
export async function formativosPrevios(
  db: Db,
  historiaId: string,
  personajeId: string,
  rasgo: string,
): Promise<SucesoFormativo[]> {
  const { rows } = await db.query<FilaFormativo>(
    `SELECT * FROM suceso_formativo
      WHERE historia_id = $1 AND personaje_id = $2 AND rasgo = $3
      ORDER BY creado_en`,
    [historiaId, personajeId, rasgo],
  );
  return rows.map(aFormativo);
}
