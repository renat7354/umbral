import type { Historia, HistoriaResumen } from '@umbral/shared';
import type { Db } from '../client.js';

interface FilaHistoria {
  id: string;
  mundo_id: string;
  titulo: string;
  nombre_jugador: string;
  descripcion_jugador: string;
  turno_actual_id: string | null;
  reloj_narrativo: string;
  creada_en: Date | string;
}

function aHistoria(fila: FilaHistoria): Historia {
  return {
    id: fila.id,
    mundoId: fila.mundo_id,
    titulo: fila.titulo,
    nombreJugador: fila.nombre_jugador,
    descripcionJugador: fila.descripcion_jugador,
    turnoActualId: fila.turno_actual_id,
    relojNarrativo: fila.reloj_narrativo,
    creadaEn: new Date(fila.creada_en).toISOString(),
  };
}

export async function crearHistoria(db: Db, historia: Historia): Promise<void> {
  await db.query(
    `INSERT INTO historia (id, mundo_id, titulo, nombre_jugador, descripcion_jugador,
                           turno_actual_id, reloj_narrativo)
     VALUES ($1, $2, $3, $4, $5, $6, $7)`,
    [
      historia.id,
      historia.mundoId,
      historia.titulo,
      historia.nombreJugador,
      historia.descripcionJugador,
      historia.turnoActualId,
      historia.relojNarrativo,
    ],
  );
}

export async function obtenerHistoria(db: Db, id: string): Promise<Historia | null> {
  const { rows } = await db.query<FilaHistoria>(`SELECT * FROM historia WHERE id = $1`, [id]);
  return rows[0] ? aHistoria(rows[0]) : null;
}

/** Mueve la hoja de la rama activa. Es lo que hace efectivo un rebobinado. */
export async function fijarTurnoActual(db: Db, historiaId: string, turnoId: string): Promise<void> {
  await db.query(`UPDATE historia SET turno_actual_id = $2 WHERE id = $1`, [historiaId, turnoId]);
}

export async function fijarRelojNarrativo(
  db: Db,
  historiaId: string,
  reloj: string,
): Promise<void> {
  await db.query(`UPDATE historia SET reloj_narrativo = $2 WHERE id = $1`, [historiaId, reloj]);
}

export async function listarHistorias(db: Db): Promise<HistoriaResumen[]> {
  const { rows } = await db.query<
    FilaHistoria & { mundo_nombre: string; total_turnos: string; ultimo_fragmento: string | null }
  >(
    `SELECT h.*,
            m.nombre AS mundo_nombre,
            -- La longitud de la rama ACTIVA, no del árbol entero: contar los
            -- turnos incluiría las variantes descartadas, y tras rebobinar la
            -- tarjeta prometía siete pasajes donde solo se pueden leer tres.
            (SELECT t.indice + 1 FROM turno t WHERE t.id = h.turno_actual_id) AS total_turnos,
            (SELECT t.prosa FROM turno t WHERE t.id = h.turno_actual_id) AS ultimo_fragmento
       FROM historia h
       JOIN mundo m ON m.id = h.mundo_id
      ORDER BY h.creada_en DESC`,
  );
  return rows.map((fila) => ({
    id: fila.id,
    mundoId: fila.mundo_id,
    mundoNombre: fila.mundo_nombre,
    titulo: fila.titulo,
    nombreJugador: fila.nombre_jugador,
    relojNarrativo: fila.reloj_narrativo,
    totalTurnos: Number(fila.total_turnos),
    ultimoFragmento: (fila.ultimo_fragmento ?? '').slice(0, 220),
    creadaEn: new Date(fila.creada_en).toISOString(),
  }));
}

export async function borrarHistoria(db: Db, id: string): Promise<void> {
  await db.query(`UPDATE historia SET turno_actual_id = NULL WHERE id = $1`, [id]);
  await db.query(`DELETE FROM historia WHERE id = $1`, [id]);
}
