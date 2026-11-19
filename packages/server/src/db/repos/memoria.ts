import type { AlcanceHecho, Hecho } from '@umbral/shared';
import type { Db } from '../client.js';

interface FilaHecho {
  id: string;
  historia_id: string;
  turno_origen_id: string | null;
  texto: string;
  cita?: string | null;
  importancia: number;
  anclado: boolean;
  superado_por: string | null;
  entidades: string[];
  alcance?: AlcanceHecho | null;
  ecos_revisado?: boolean | null;
  creado_en: Date | string;
  testigos?: string[] | null;
}

function aHecho(fila: FilaHecho): Hecho {
  return {
    id: fila.id,
    historiaId: fila.historia_id,
    turnoOrigenId: fila.turno_origen_id,
    texto: fila.texto,
    cita: fila.cita ?? null,
    importancia: fila.importancia,
    anclado: fila.anclado,
    superadoPor: fila.superado_por,
    entidades: fila.entidades ?? [],
    testigos: (fila.testigos ?? []).filter((t): t is string => t !== null),
    alcance: fila.alcance ?? null,
    ecosRevisado: fila.ecos_revisado ?? false,
    creadoEn: new Date(fila.creado_en).toISOString(),
  };
}

/** `SELECT` base que trae los testigos agregados en un array. */
const SELECT_HECHO = `
  SELECT h.*,
         COALESCE(
           (SELECT array_agg(ht.personaje_id) FROM hecho_testigo ht WHERE ht.hecho_id = h.id),
           ARRAY[]::text[]
         ) AS testigos
    FROM hecho h`;

export async function guardarHecho(
  db: Db,
  hecho: Hecho,
  embedding?: number[] | null,
): Promise<void> {
  await db.query(
    `INSERT INTO hecho (id, historia_id, turno_origen_id, texto, importancia,
                        anclado, superado_por, entidades, embedding,
                        alcance, ecos_revisado, cita)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
     ON CONFLICT (id) DO UPDATE SET
       texto = EXCLUDED.texto,
       importancia = EXCLUDED.importancia,
       anclado = EXCLUDED.anclado,
       superado_por = EXCLUDED.superado_por,
       entidades = EXCLUDED.entidades,
       alcance = EXCLUDED.alcance,
       ecos_revisado = EXCLUDED.ecos_revisado,
       cita = EXCLUDED.cita`,
    [
      hecho.id,
      hecho.historiaId,
      hecho.turnoOrigenId,
      hecho.texto,
      hecho.importancia,
      hecho.anclado,
      hecho.superadoPor,
      JSON.stringify(hecho.entidades),
      embedding && embedding.length > 0 ? `[${embedding.join(',')}]` : null,
      hecho.alcance,
      hecho.ecosRevisado,
      hecho.cita,
    ],
  );

  // Los testigos son la razón de que un personaje no sepa lo que pasó donde
  // no estaba. Se reescriben enteros: la lista es pequeña y así es idempotente.
  await db.query(`DELETE FROM hecho_testigo WHERE hecho_id = $1`, [hecho.id]);
  for (const personajeId of hecho.testigos) {
    await db.query(
      `INSERT INTO hecho_testigo (hecho_id, personaje_id) VALUES ($1, $2)
       ON CONFLICT DO NOTHING`,
      [hecho.id, personajeId],
    );
  }
}

export async function obtenerHecho(db: Db, id: string): Promise<Hecho | null> {
  const { rows } = await db.query<FilaHecho>(`${SELECT_HECHO} WHERE h.id = $1`, [id]);
  return rows[0] ? aHecho(rows[0]) : null;
}

export async function listarHechos(db: Db, historiaId: string): Promise<Hecho[]> {
  const { rows } = await db.query<FilaHecho>(
    `${SELECT_HECHO} WHERE h.historia_id = $1 ORDER BY h.creado_en DESC`,
    [historiaId],
  );
  return rows.map(aHecho);
}

/**
 * Los anclados. Entran SIEMPRE en el contexto, sin pasar por ninguna búsqueda.
 * Esto es lo que impide que una revelación capital se pierda porque la
 * recuperación semántica tuvo mala suerte.
 */
export async function hechosAnclados(db: Db, historiaId: string): Promise<Hecho[]> {
  const { rows } = await db.query<FilaHecho>(
    `${SELECT_HECHO}
      WHERE h.historia_id = $1 AND h.anclado = true AND h.superado_por IS NULL
      ORDER BY h.creado_en`,
    [historiaId],
  );
  return rows.map(aHecho);
}

export async function hechosRecientes(
  db: Db,
  historiaId: string,
  limite: number,
): Promise<Hecho[]> {
  const { rows } = await db.query<FilaHecho>(
    `${SELECT_HECHO}
      WHERE h.historia_id = $1 AND h.superado_por IS NULL
      ORDER BY h.creado_en DESC LIMIT $2`,
    [historiaId, limite],
  );
  return rows.map(aHecho);
}

export async function hechosImportantes(
  db: Db,
  historiaId: string,
  limite: number,
): Promise<Hecho[]> {
  const { rows } = await db.query<FilaHecho>(
    `${SELECT_HECHO}
      WHERE h.historia_id = $1 AND h.superado_por IS NULL
      ORDER BY h.importancia DESC, h.creado_en DESC LIMIT $2`,
    [historiaId, limite],
  );
  return rows.map(aHecho);
}

/** Todo lo referido a los personajes que están ahora mismo en escena. */
export async function hechosDeEntidades(
  db: Db,
  historiaId: string,
  entidades: string[],
  limite: number,
): Promise<Hecho[]> {
  if (entidades.length === 0) return [];
  const { rows } = await db.query<FilaHecho>(
    `${SELECT_HECHO}
      WHERE h.historia_id = $1
        AND h.superado_por IS NULL
        AND EXISTS (
          SELECT 1 FROM jsonb_array_elements_text(h.entidades) e
           WHERE e.value = ANY($2::text[])
        )
      ORDER BY h.importancia DESC, h.creado_en DESC LIMIT $3`,
    [historiaId, entidades, limite],
  );
  return rows.map(aHecho);
}

/** La cuarta fuente: similitud semántica. Vacía si no hay embeddings. */
export async function hechosSemejantes(
  db: Db,
  historiaId: string,
  embedding: number[],
  limite: number,
): Promise<Hecho[]> {
  if (embedding.length === 0) return [];
  const { rows } = await db.query<FilaHecho>(
    `${SELECT_HECHO}
      WHERE h.historia_id = $1 AND h.superado_por IS NULL AND h.embedding IS NOT NULL
      ORDER BY h.embedding <=> $2 LIMIT $3`,
    [historiaId, `[${embedding.join(',')}]`, limite],
  );
  return rows.map(aHecho);
}

export async function anclarHecho(db: Db, id: string, anclado: boolean): Promise<void> {
  await db.query(`UPDATE hecho SET anclado = $2 WHERE id = $1`, [id, anclado]);
}

export async function editarHecho(db: Db, id: string, texto: string): Promise<void> {
  await db.query(`UPDATE hecho SET texto = $2 WHERE id = $1`, [id, texto]);
}

/** Consolidar no es comprimir: lo viejo se marca como superado, no se borra. */
export async function marcarSuperado(db: Db, id: string, porId: string): Promise<void> {
  await db.query(`UPDATE hecho SET superado_por = $2 WHERE id = $1`, [id, porId]);
}

export async function borrarHecho(db: Db, id: string): Promise<void> {
  await db.query(`DELETE FROM hecho WHERE id = $1`, [id]);
}

/** Los hechos que un personaje concreto puede saber: solo los que presenció. */
export async function hechosConocidosPor(
  db: Db,
  historiaId: string,
  personajeId: string,
): Promise<Hecho[]> {
  const { rows } = await db.query<FilaHecho>(
    `${SELECT_HECHO}
      WHERE h.historia_id = $1
        AND h.superado_por IS NULL
        AND EXISTS (
          SELECT 1 FROM hecho_testigo ht
           WHERE ht.hecho_id = h.id AND ht.personaje_id = $2
        )
      ORDER BY h.creado_en`,
    [historiaId, personajeId],
  );
  return rows.map(aHecho);
}

/**
 * Los hechos del protagonista con alcance que la pasada de ecos aún no ha
 * revisado, sin los del turno en curso, con el lugar de la escena donde ocurrieron.
 */
export async function hechosParaEcos(
  db: Db,
  historiaId: string,
  excluirTurnoId: string,
): Promise<(Hecho & { lugar: string })[]> {
  const { rows } = await db.query<FilaHecho & { lugar: string | null }>(
    `SELECT h.*,
            COALESCE(
              (SELECT array_agg(ht.personaje_id) FROM hecho_testigo ht WHERE ht.hecho_id = h.id),
              ARRAY[]::text[]
            ) AS testigos,
            COALESCE(e.lugar, '') AS lugar
       FROM hecho h
       LEFT JOIN turno t ON t.id = h.turno_origen_id
       LEFT JOIN escena e ON e.id = t.escena_id
      WHERE h.historia_id = $1
        AND h.alcance IS NOT NULL
        AND h.ecos_revisado = false
        AND h.superado_por IS NULL
        AND (h.turno_origen_id IS NULL OR h.turno_origen_id <> $2)
      ORDER BY h.creado_en`,
    [historiaId, excluirTurnoId],
  );
  return rows.map((f) => ({ ...aHecho(f), lugar: f.lugar ?? '' }));
}

/** Marca hechos como ya revisados por la pasada. Llamar tras `registrarCambio`. */
export async function marcarEcosRevisados(db: Db, ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  await db.query(`UPDATE hecho SET ecos_revisado = true WHERE id = ANY($1::text[])`, [ids]);
}
