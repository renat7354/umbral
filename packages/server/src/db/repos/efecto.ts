/**
 * El registro que hace exacto al rebobinado.
 *
 * Sin esto, rebobinar borraría el texto del turno pero la partida seguiría
 * arrastrando sus consecuencias: hechos que ya no ocurrieron, relaciones que se
 * enfriaron por una escena que el jugador descartó, hilos movidos. Es un fallo
 * que envenena una partida sin dejar rastro visible, y es donde fallan casi
 * todas las aplicaciones de este tipo.
 *
 * El protocolo es de una sola regla: **antes de tocar una fila, llamar a
 * `registrarCambio`**. Él decide solo si lo que viene es una inserción o una
 * actualización, y guarda el estado anterior completo.
 */

import type { Db } from '../client.js';
import { nuevoId } from '../../util/id.js';

/**
 * Tablas cuyos cambios se pueden deshacer, y su clave primaria.
 *
 * Es una lista blanca a propósito: el nombre de tabla se interpola en el SQL,
 * así que solo pueden entrar nombres de aquí.
 *
 * `hecho_testigo` no está porque cae por cascada con su `hecho`, y siempre se
 * reescribe entera junto a él.
 */
const CLAVES_POR_TABLA: Record<string, string[]> = {
  hecho: ['id'],
  personaje: ['id'],
  personaje_estado: ['personaje_id', 'historia_id'],
  hilo: ['id'],
  relacion: ['id'],
  suceso_formativo: ['id'],
  historia: ['id'],
};

function validarTabla(tabla: string): string[] {
  const claves = CLAVES_POR_TABLA[tabla];
  if (!claves) {
    throw new Error(`Tabla no registrable para rebobinado: ${tabla}`);
  }
  return claves;
}

function predicado(claves: string[]): string {
  return claves.map((c, i) => `${c} = $${i + 1}`).join(' AND ');
}

/**
 * Se llama ANTES de insertar o actualizar. Lee el estado actual de la fila:
 * si existe, lo guarda para poder restaurarlo; si no, anota que la fila nació
 * en este turno y habrá que borrarla.
 */
export async function registrarCambio(
  db: Db,
  turnoId: string,
  tabla: string,
  valoresClave: string[],
): Promise<void> {
  const claves = validarTabla(tabla);
  if (valoresClave.length !== claves.length) {
    throw new Error(
      `${tabla} necesita ${claves.length} valores de clave, recibió ${valoresClave.length}`,
    );
  }

  const { rows } = await db.query<{ fila: Record<string, unknown> }>(
    `SELECT to_jsonb(t) AS fila FROM ${tabla} t WHERE ${predicado(claves)}`,
    valoresClave,
  );
  const anterior = rows[0]?.fila ?? null;

  await db.query(
    `INSERT INTO efecto_turno (id, turno_id, tabla, fila_id, operacion, valor_anterior)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [
      nuevoId('efec'),
      turnoId,
      tabla,
      valoresClave.join(''),
      anterior ? 'actualizacion' : 'insercion',
      anterior ? JSON.stringify(anterior) : null,
    ],
  );
}

interface FilaEfecto {
  id: string;
  tabla: string;
  fila_id: string;
  operacion: 'insercion' | 'actualizacion';
  valor_anterior: Record<string, unknown> | null;
}

/**
 * Deshace, en orden inverso, todo lo que un turno escribió.
 *
 * Restaurar una actualización se hace borrando la fila y reinsertándola desde
 * el JSON guardado, con `jsonb_populate_record`: así Postgres se encarga de
 * convertir cada columna a su tipo, incluidos los `jsonb` y los `vector`, sin
 * que tengamos que conocer el esquema aquí.
 */
export async function deshacerEfectos(db: Db, turnoId: string): Promise<number> {
  const { rows } = await db.query<FilaEfecto>(
    `SELECT id, tabla, fila_id, operacion, valor_anterior
       FROM efecto_turno WHERE turno_id = $1 ORDER BY orden DESC`,
    [turnoId],
  );

  for (const efecto of rows) {
    const claves = validarTabla(efecto.tabla);
    const valores = efecto.fila_id.split('');

    await db.query(`DELETE FROM ${efecto.tabla} WHERE ${predicado(claves)}`, valores);

    if (efecto.operacion === 'actualizacion' && efecto.valor_anterior) {
      await db.query(
        `INSERT INTO ${efecto.tabla}
         SELECT * FROM jsonb_populate_record(NULL::${efecto.tabla}, $1::jsonb)`,
        [JSON.stringify(efecto.valor_anterior)],
      );
    }
  }

  await db.query(`DELETE FROM efecto_turno WHERE turno_id = $1`, [turnoId]);
  return rows.length;
}

export async function contarEfectos(db: Db, turnoId: string): Promise<number> {
  const { rows } = await db.query<{ n: string }>(
    `SELECT count(*) AS n FROM efecto_turno WHERE turno_id = $1`,
    [turnoId],
  );
  return Number(rows[0]?.n ?? 0);
}
