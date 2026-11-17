import type { Eco } from '@umbral/shared';
import type { Db } from '../client.js';

interface FilaEco {
  id: string;
  historia_id: string;
  hecho_id: string;
  turno_origen_id: string | null;
  desde: string;
  hacia: string;
  salto: 1 | 2;
  version: string;
  fiel: boolean;
  motivo: string;
  tipo_motivo: Eco['tipoMotivo'];
  medio: string;
  reaccion: 'sube' | 'baja';
  naturaleza: string;
  llega_en: number;
  aplicado: boolean;
  al_jugador_en: number | null;
  al_jugador_medio: string | null;
  al_jugador_quien: string | null;
}

function aEco(f: FilaEco): Eco {
  return {
    id: f.id,
    historiaId: f.historia_id,
    hechoId: f.hecho_id,
    turnoOrigenId: f.turno_origen_id ?? null,
    desde: f.desde,
    hacia: f.hacia,
    salto: f.salto,
    version: f.version,
    fiel: f.fiel,
    motivo: f.motivo,
    tipoMotivo: f.tipo_motivo,
    medio: f.medio,
    reaccion: f.reaccion,
    naturaleza: f.naturaleza,
    llegaEn: f.llega_en,
    aplicado: f.aplicado,
    alJugadorEn: f.al_jugador_en ?? null,
    alJugadorMedio: f.al_jugador_medio ?? null,
    alJugadorQuien: f.al_jugador_quien ?? null,
  };
}

export async function guardarEco(db: Db, e: Eco): Promise<void> {
  await db.query(
    `INSERT INTO eco (id, historia_id, hecho_id, turno_origen_id, desde, hacia, salto,
                      version, fiel, motivo, tipo_motivo, medio, reaccion, naturaleza,
                      llega_en, aplicado, al_jugador_en, al_jugador_medio, al_jugador_quien)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19)
     ON CONFLICT (id) DO UPDATE SET
       historia_id = EXCLUDED.historia_id,
       hecho_id = EXCLUDED.hecho_id,
       turno_origen_id = EXCLUDED.turno_origen_id,
       desde = EXCLUDED.desde,
       hacia = EXCLUDED.hacia,
       salto = EXCLUDED.salto,
       version = EXCLUDED.version,
       fiel = EXCLUDED.fiel,
       motivo = EXCLUDED.motivo,
       tipo_motivo = EXCLUDED.tipo_motivo,
       medio = EXCLUDED.medio,
       reaccion = EXCLUDED.reaccion,
       naturaleza = EXCLUDED.naturaleza,
       llega_en = EXCLUDED.llega_en,
       aplicado = EXCLUDED.aplicado,
       al_jugador_en = EXCLUDED.al_jugador_en,
       al_jugador_medio = EXCLUDED.al_jugador_medio,
       al_jugador_quien = EXCLUDED.al_jugador_quien`,
    [
      e.id, e.historiaId, e.hechoId, e.turnoOrigenId, e.desde, e.hacia, e.salto,
      e.version, e.fiel, e.motivo, e.tipoMotivo, e.medio, e.reaccion, e.naturaleza,
      e.llegaEn, e.aplicado, e.alJugadorEn, e.alJugadorMedio, e.alJugadorQuien,
    ],
  );
}

export async function listarEcos(db: Db, historiaId: string): Promise<Eco[]> {
  const { rows } = await db.query<FilaEco>(
    `SELECT * FROM eco WHERE historia_id = $1 ORDER BY llega_en, id`,
    [historiaId],
  );
  return rows.map(aEco);
}

/** Los que ya deberían haber llegado a su destinatario y aún no se han aplicado. */
export async function ecosPendientesDeLlegar(
  db: Db,
  historiaId: string,
  minuto: number,
): Promise<Eco[]> {
  const { rows } = await db.query<FilaEco>(
    `SELECT * FROM eco
      WHERE historia_id = $1 AND aplicado = false AND llega_en <= $2
      ORDER BY llega_en, id`,
    [historiaId, minuto],
  );
  return rows.map(aEco);
}

/** Lo que ya ha oído cada uno de estos personajes. */
export async function ecosLlegadosA(
  db: Db,
  historiaId: string,
  personajeIds: string[],
): Promise<Eco[]> {
  if (personajeIds.length === 0) return [];
  const { rows } = await db.query<FilaEco>(
    `SELECT * FROM eco
      WHERE historia_id = $1 AND aplicado = true AND hacia = ANY($2::text[])
      ORDER BY llega_en, id`,
    [historiaId, personajeIds],
  );
  return rows.map(aEco);
}

/** Solo los que te han alcanzado, el más reciente primero. */
export async function ecosAlJugador(db: Db, historiaId: string): Promise<Eco[]> {
  const { rows } = await db.query<FilaEco>(
    `SELECT * FROM eco
      WHERE historia_id = $1 AND al_jugador_en IS NOT NULL
      ORDER BY al_jugador_en DESC, id`,
    [historiaId],
  );
  return rows.map(aEco);
}

/** Cuántos rumores lleva cada presente a una escena: lo más reciente pesa más. */
export const ECOS_POR_PRESENTE = 3;

/**
 * Lo que saben de ti los presentes: los ecos que ya les han llegado, de
 * hechos que siguen en pie, los más recientes de cada uno. Es la única lista
 * que ven el Narrador («Ha oído») y el extractor, y la única cuyos ids puede
 * marcar la prosa como mencionados.
 */
export async function ecosQueSabenLosPresentes(
  db: Db,
  historiaId: string,
  presentes: string[],
): Promise<Eco[]> {
  if (presentes.length === 0) return [];
  const { rows } = await db.query<FilaEco>(
    `SELECT * FROM (
       SELECT e.*, ROW_NUMBER() OVER (PARTITION BY e.hacia ORDER BY e.llega_en DESC, e.id) AS puesto
         FROM eco e
         JOIN hecho h ON h.id = e.hecho_id
        WHERE e.historia_id = $1 AND e.aplicado = true AND e.hacia = ANY($2::text[])
          AND h.superado_por IS NULL
     ) t
     WHERE t.puesto <= $3
     ORDER BY t.hacia, t.llega_en DESC, t.id`,
    [historiaId, presentes, ECOS_POR_PRESENTE],
  );
  return rows.map(aEco);
}
