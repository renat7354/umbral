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
  escena: ['id'],
  ficha: ['historia_id', 'personaje_id'],
  atributo: ['historia_id', 'personaje_id', 'clave'],
  talento: ['historia_id', 'personaje_id', 'clave'],
  habilidad: ['id'],
  objeto: ['id'],
  eco: ['id'],
  fecha: ['id'],
  condicion: ['id'],
  retrato_estado: ['turno_id', 'personaje_id'],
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

/** Columnas de cada tabla, leídas del catálogo. El esquema no cambia en caliente. */
const columnasCache = new Map<string, string[]>();

async function columnasDe(db: Db, tabla: string): Promise<string[]> {
  const cacheadas = columnasCache.get(tabla);
  if (cacheadas) return cacheadas;

  const { rows } = await db.query<{ column_name: string }>(
    `SELECT column_name FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = $1
      ORDER BY ordinal_position`,
    [tabla],
  );
  const columnas = rows.map((r) => r.column_name);
  columnasCache.set(tabla, columnas);
  return columnas;
}

/**
 * Deja una fila exactamente en el estado que se le indica.
 *
 * Restaura con INSERT ... ON CONFLICT DO UPDATE, **nunca con DELETE + INSERT**.
 * La diferencia no es cosmética: borrar una fila de `historia` arrastra por
 * cascada los turnos, los hechos y todo lo demás. Restaurar el reloj narrativo
 * de una partida llegó a vaciarla entera antes de que el invariante lo cazara.
 *
 * `objetivo` a null significa que la fila no debe existir.
 */
async function ponerFilaEn(
  db: Db,
  tabla: string,
  claves: string[],
  valoresClave: string[],
  objetivo: Record<string, unknown> | null,
): Promise<void> {
  if (!objetivo) {
    await db.query(`DELETE FROM ${tabla} WHERE ${predicado(claves)}`, valoresClave);
    return;
  }

  const columnas = await columnasDe(db, tabla);
  /*
   * Solo las columnas que trae la instantánea. Una tomada antes de que
   * existiera una columna no la tiene: así esa columna toma su DEFAULT si la
   * fila se vuelve a crear (relacion.tipo = 'otro') y conserva su valor si la
   * fila existe (historia.protagonista_menor, personaje.fijos). `to_jsonb`
   * incluye las columnas que valen null, así que un null guardado se sigue
   * restaurando como null.
   */
  const presentes = columnas.filter((c) => Object.hasOwn(objetivo, c));
  const sinClave = claves.filter((c) => !presentes.includes(c));
  if (sinClave.length > 0) {
    throw new Error(
      `La instantánea de ${tabla} no trae la clave ${sinClave.join(', ')}: no se puede restaurar la fila`,
    );
  }
  const lista = presentes.join(', ');
  const asignaciones = presentes
    .filter((c) => !claves.includes(c))
    .map((c) => `${c} = EXCLUDED.${c}`)
    .join(', ');
  const alChocar = asignaciones ? `DO UPDATE SET ${asignaciones}` : 'DO NOTHING';

  await db.query(
    `INSERT INTO ${tabla} (${lista})
     SELECT ${lista} FROM jsonb_populate_record(NULL::${tabla}, $1::jsonb)
     ON CONFLICT (${claves.join(', ')}) ${alChocar}`,
    [JSON.stringify(objetivo)],
  );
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
  valor_nuevo: Record<string, unknown> | null;
}

/**
 * Se llama UNA VEZ al cerrar el turno, cuando ya no se va a tocar nada más.
 *
 * Lee el estado final de cada fila que el turno tocó y lo guarda. Eso convierte
 * el registro en reversible en los dos sentidos: deshacer para rebobinar,
 * rehacer para volver a entrar en una rama que se había abandonado.
 */
export async function sellarEfectos(db: Db, turnoId: string): Promise<void> {
  const { rows } = await db.query<FilaEfecto>(
    `SELECT id, tabla, fila_id FROM efecto_turno WHERE turno_id = $1`,
    [turnoId],
  );

  for (const efecto of rows) {
    const claves = validarTabla(efecto.tabla);
    const valores = efecto.fila_id.split('');
    const { rows: actuales } = await db.query<{ fila: Record<string, unknown> }>(
      `SELECT to_jsonb(t) AS fila FROM ${efecto.tabla} t WHERE ${predicado(claves)}`,
      valores,
    );
    await db.query(`UPDATE efecto_turno SET valor_nuevo = $2 WHERE id = $1`, [
      efecto.id,
      actuales[0]?.fila ? JSON.stringify(actuales[0].fila) : null,
    ]);
  }
}

/**
 * Vuelve a aplicar lo que un turno hizo. Es el reverso exacto de
 * `deshacerEfectos`, y solo sirve si el turno fue sellado.
 */
export async function rehacerEfectos(db: Db, turnoId: string): Promise<number> {
  const { rows } = await db.query<FilaEfecto>(
    `SELECT id, tabla, fila_id, operacion, valor_anterior, valor_nuevo
       FROM efecto_turno WHERE turno_id = $1 ORDER BY orden ASC`,
    [turnoId],
  );

  for (const efecto of rows) {
    const claves = validarTabla(efecto.tabla);
    const valores = efecto.fila_id.split('');
    await ponerFilaEn(db, efecto.tabla, claves, valores, efecto.valor_nuevo);
  }

  return rows.length;
}

/**
 * Deshace, en orden inverso, todo lo que un turno escribió.
 *
 * Una inserción se deshace borrando la fila. Una actualización se restaura con
 * INSERT ... ON CONFLICT DO UPDATE desde el JSON guardado, usando
 * `jsonb_populate_record` para que Postgres convierta cada columna a su tipo
 * (incluidos los `jsonb` y los `vector`). Solo se restauran las columnas que
 * trae la instantánea: las que no existían cuando se tomó conservan su valor
 * (o su DEFAULT si la fila hay que recrearla). Nunca se borra y reinserta una
 * fila existente, por las cascadas.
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
    // Una inserción se deshace borrando; una actualización, restaurando.
    await ponerFilaEn(db, efecto.tabla, claves, valores, efecto.valor_anterior);
  }

  // El registro NO se borra: deshacer tiene que ser reversible para poder
  // volver a entrar en una rama que se abandonó. Solo desaparece cuando
  // desaparece el turno, por cascada.
  return rows.length;
}

export async function contarEfectos(db: Db, turnoId: string): Promise<number> {
  const { rows } = await db.query<{ n: string }>(
    `SELECT count(*) AS n FROM efecto_turno WHERE turno_id = $1`,
    [turnoId],
  );
  return Number(rows[0]?.n ?? 0);
}
