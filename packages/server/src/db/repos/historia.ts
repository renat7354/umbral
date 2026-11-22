import type { Calendario, Historia, HistoriaResumen } from '@umbral/shared';
import type { Db } from '../client.js';
import { CALENDARIO_POR_DEFECTO, formatearMomento } from '../../engine/reloj.js';

interface FilaHistoria {
  id: string;
  mundo_id: string;
  titulo: string;
  nombre_jugador: string;
  descripcion_jugador: string;
  turno_actual_id: string | null;
  reloj_minuto: string | number;
  clima: string;
  protagonista_menor: boolean | null;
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
    relojMinuto: Number(fila.reloj_minuto),
    clima: fila.clima ?? '',
    protagonistaMenor: fila.protagonista_menor ?? null,
    creadaEn: new Date(fila.creada_en).toISOString(),
  };
}

export async function crearHistoria(db: Db, historia: Historia): Promise<void> {
  await db.query(
    `INSERT INTO historia (id, mundo_id, titulo, nombre_jugador, descripcion_jugador,
                           turno_actual_id, reloj_minuto, clima, protagonista_menor)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
    [
      historia.id,
      historia.mundoId,
      historia.titulo,
      historia.nombreJugador,
      historia.descripcionJugador,
      historia.turnoActualId,
      historia.relojMinuto,
      historia.clima,
      historia.protagonistaMenor,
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

/** Mueve el reloj y el clima a la vez: siempre cambian en el mismo momento. */
export async function fijarReloj(
  db: Db,
  historiaId: string,
  minuto: number,
  clima: string,
): Promise<void> {
  await db.query(`UPDATE historia SET reloj_minuto = $2, clima = $3 WHERE id = $1`, [
    historiaId,
    minuto,
    clima,
  ]);
}

export async function listarHistorias(db: Db): Promise<HistoriaResumen[]> {
  const { rows } = await db.query<
    FilaHistoria & {
      mundo_nombre: string;
      calendario: Calendario | null;
      total_turnos: string;
      ultimo_fragmento: string | null;
    }
  >(
    `SELECT h.*,
            m.nombre AS mundo_nombre,
            m.calendario AS calendario,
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
    relojMinuto: Number(fila.reloj_minuto),
    clima: fila.clima ?? '',
    momento: formatearMomento(
      fila.calendario ?? CALENDARIO_POR_DEFECTO,
      Number(fila.reloj_minuto),
      fila.clima ?? '',
    ),
    totalTurnos: Number(fila.total_turnos),
    // Entera: la ruta la vela y luego la recorta, para no partir un nombre antes de velarlo.
    ultimoFragmento: fila.ultimo_fragmento ?? '',
    creadaEn: new Date(fila.creada_en).toISOString(),
  }));
}

export async function borrarHistoria(db: Db, id: string): Promise<void> {
  await db.query(`UPDATE historia SET turno_actual_id = NULL WHERE id = $1`, [id]);
  await db.query(`DELETE FROM historia WHERE id = $1`, [id]);
}
