/**
 * El árbol de turnos.
 *
 * Nada de lo que hay aquí borra un turno. Rebobinar mueve la hoja activa y
 * abre ramas hermanas; lo descartado se queda donde está por si el jugador se
 * arrepiente.
 */

import {
  DecisionGuardadaEsquema,
  type CosteTurno,
  type DecisionTurno,
  type SenalAvance,
  type Turno,
} from '@umbral/shared';
import type { Db } from '../client.js';

interface FilaTurno {
  id: string;
  historia_id: string;
  padre_id: string | null;
  indice: number;
  entrada_jugador: string;
  prosa: string;
  decision_director: DecisionTurno | null;
  nota_del_jugador: string | null;
  coste: CosteTurno | null;
  escena_id: string | null;
  sugerencias: string[] | null;
  minuto: number | null;
  memoria: 'ok' | 'perdida' | null;
  lugar_final: string | null;
  creado_en: Date | string;
}

/**
 * Las decisiones guardadas se leen con su propio esquema: las de antes de E1
 * reciben 'otro' en el tipo de sus relaciones del hilo. Si una decisión muy
 * vieja no valida por otra cosa, se devuelve tal cual, como antes.
 */
function leerDecision(cruda: DecisionTurno | null): DecisionTurno | null {
  if (!cruda) return null;
  const leida = DecisionGuardadaEsquema.safeParse(cruda);
  return leida.success ? leida.data : cruda;
}

function aTurno(fila: FilaTurno): Turno {
  return {
    id: fila.id,
    historiaId: fila.historia_id,
    padreId: fila.padre_id,
    indice: fila.indice,
    entradaJugador: fila.entrada_jugador,
    prosa: fila.prosa,
    decisionDirector: leerDecision(fila.decision_director),
    notaDelJugador: fila.nota_del_jugador,
    coste: fila.coste,
    escenaId: fila.escena_id,
    sugerencias: fila.sugerencias ?? [],
    minuto: fila.minuto ?? null,
    memoria: fila.memoria ?? null,
    lugarFinal: fila.lugar_final ?? null,
    creadoEn: new Date(fila.creado_en).toISOString(),
  };
}

export async function guardarTurno(db: Db, turno: Turno): Promise<void> {
  await db.query(
    `INSERT INTO turno (id, historia_id, padre_id, indice, entrada_jugador, prosa,
                        decision_director, nota_del_jugador, coste, escena_id, sugerencias,
                        minuto, memoria)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
     ON CONFLICT (id) DO UPDATE SET
       prosa = EXCLUDED.prosa,
       decision_director = EXCLUDED.decision_director,
       coste = EXCLUDED.coste,
       escena_id = EXCLUDED.escena_id,
       sugerencias = EXCLUDED.sugerencias,
       minuto = EXCLUDED.minuto`,
    [
      turno.id,
      turno.historiaId,
      turno.padreId,
      turno.indice,
      turno.entradaJugador,
      turno.prosa,
      turno.decisionDirector ? JSON.stringify(turno.decisionDirector) : null,
      turno.notaDelJugador,
      turno.coste ? JSON.stringify(turno.coste) : null,
      turno.escenaId,
      JSON.stringify(turno.sugerencias),
      turno.minuto ?? null,
      turno.memoria,
    ],
  );
}

/** Lo llama el post-proceso al terminar la extracción. No es un efecto del turno. */
export async function fijarMemoria(
  db: Db,
  turnoId: string,
  estado: 'ok' | 'perdida',
): Promise<void> {
  await db.query(`UPDATE turno SET memoria = $2 WHERE id = $1`, [turnoId, estado]);
}

/**
 * Lo que anotó la puerta de salida (F9). Dato del propio turno, como el lugar final:
 * no es un efecto que rebobinar deba deshacer, y `aTurno` no lo lee: no sale de aquí.
 */
export async function guardarPuerta(db: Db, turnoId: string, registro: unknown): Promise<void> {
  await db.query(`UPDATE turno SET puerta = $2 WHERE id = $1`, [turnoId, JSON.stringify(registro)]);
}

/**
 * Lo que el motor concluyó de un turno (F10): las señales de avance. Solo
 * escribe `senales` dentro de `decision_director`; el resto de la decisión
 * queda como estaba. Dato del propio turno, como el lugar final.
 */
export async function guardarResultadoMotor(
  db: Db,
  turnoId: string,
  senales: SenalAvance[] | 'desconocido',
): Promise<void> {
  await db.query(
    `UPDATE turno
        SET decision_director = jsonb_set(decision_director, '{senales}', $2::jsonb, true)
      WHERE id = $1 AND decision_director IS NOT NULL`,
    [turnoId, JSON.stringify(senales)],
  );
}

/** Dónde acaba el protagonista el pasaje. Dato del propio turno: rebobinar no necesita deshacerlo. */
export async function fijarLugarFinal(db: Db, turnoId: string, lugar: string): Promise<void> {
  await db.query(`UPDATE turno SET lugar_final = $2 WHERE id = $1`, [turnoId, lugar]);
}

export async function obtenerTurno(db: Db, id: string): Promise<Turno | null> {
  const { rows } = await db.query<FilaTurno>(`SELECT * FROM turno WHERE id = $1`, [id]);
  return rows[0] ? aTurno(rows[0]) : null;
}

/**
 * La rama activa completa, de la raíz a la hoja indicada.
 *
 * Es lo que el lector pinta como "la novela": solo el camino que el jugador ha
 * recorrido, no las variantes que descartó.
 */
export async function ramaHasta(db: Db, hojaId: string): Promise<Turno[]> {
  const { rows } = await db.query<FilaTurno & { profundidad: number }>(
    `WITH RECURSIVE rama AS (
       SELECT t.*, 1 AS profundidad FROM turno t WHERE t.id = $1
       UNION ALL
       SELECT t.*, r.profundidad + 1
         FROM turno t JOIN rama r ON t.id = r.padre_id
     )
     SELECT * FROM rama ORDER BY profundidad DESC`,
    [hojaId],
  );
  return rows.map(aTurno);
}

/** Las variantes de un mismo momento: mismo padre, distinta tirada. */
export async function hermanos(db: Db, turnoId: string): Promise<Turno[]> {
  const { rows } = await db.query<FilaTurno>(
    `SELECT h.* FROM turno t
       JOIN turno h ON (h.padre_id IS NOT DISTINCT FROM t.padre_id)
      WHERE t.id = $1 AND h.historia_id = t.historia_id
      ORDER BY h.creado_en, h.id`,
    [turnoId],
  );
  return rows.map(aTurno);
}

/** Desciende desde un turno por la rama más reciente hasta llegar a una hoja. */
export async function hojaDesde(db: Db, turnoId: string): Promise<string> {
  let actual = turnoId;
  for (;;) {
    const { rows } = await db.query<{ id: string }>(
      `SELECT id FROM turno WHERE padre_id = $1 ORDER BY creado_en DESC, id DESC LIMIT 1`,
      [actual],
    );
    const siguiente = rows[0]?.id;
    if (!siguiente) return actual;
    actual = siguiente;
  }
}

export async function contarTurnos(db: Db, historiaId: string): Promise<number> {
  const { rows } = await db.query<{ n: string }>(
    `SELECT count(*) AS n FROM turno WHERE historia_id = $1`,
    [historiaId],
  );
  return Number(rows[0]?.n ?? 0);
}

/**
 * Guarda las sugerencias de un turno ya escrito.
 *
 * Van por su cuenta porque llegan del post-proceso, segundos después de que el
 * jugador ya esté leyendo. No se registran como efecto del turno: son una
 * comodidad de la interfaz, no un hecho de la ficción.
 */
export async function guardarSugerencias(
  db: Db,
  turnoId: string,
  sugerencias: string[],
): Promise<void> {
  await db.query(`UPDATE turno SET sugerencias = $2 WHERE id = $1`, [
    turnoId,
    JSON.stringify(sugerencias),
  ]);
}
