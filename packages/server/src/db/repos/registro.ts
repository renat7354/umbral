/**
 * El registro de una partida: cabecera, atributos, talentos, habilidades y
 * objetos. Aquí no se decide nada; quien escribe durante un turno llama antes
 * a `registrarCambio`, igual que con el resto de tablas de la partida.
 */

import type {
  Atributo,
  CabeceraFicha,
  FichaCompleta,
  Habilidad,
  Objeto,
  Talento,
} from '@umbral/shared';
import type { Db } from '../client.js';

// --- Cabecera --------------------------------------------------------------

interface FilaCabecera {
  historia_id: string;
  personaje_id: string;
  titulo: string;
  afiliacion: string;
  estado: string;
  dinero: number;
  conocimiento: number;
  estado_verificado: boolean;
}

const aCabecera = (f: FilaCabecera): CabeceraFicha => ({
  historiaId: f.historia_id,
  personajeId: f.personaje_id,
  titulo: f.titulo,
  afiliacion: f.afiliacion,
  estado: f.estado,
  dinero: f.dinero,
  conocimiento: f.conocimiento,
  estadoVerificado: f.estado_verificado ?? true,
});

const COLUMNAS_CABECERA = `(historia_id, personaje_id, titulo, afiliacion, estado, dinero, conocimiento, estado_verificado)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`;

const parametrosCabecera = (c: CabeceraFicha) => [
  c.historiaId,
  c.personajeId,
  c.titulo,
  c.afiliacion,
  c.estado,
  c.dinero,
  c.conocimiento,
  c.estadoVerificado,
];

export async function obtenerCabecera(
  db: Db,
  historiaId: string,
  personajeId: string,
): Promise<CabeceraFicha | null> {
  const { rows } = await db.query<FilaCabecera>(
    `SELECT * FROM ficha WHERE historia_id = $1 AND personaje_id = $2`,
    [historiaId, personajeId],
  );
  return rows[0] ? aCabecera(rows[0]) : null;
}

export async function listarCabeceras(db: Db, historiaId: string): Promise<CabeceraFicha[]> {
  const { rows } = await db.query<FilaCabecera>(`SELECT * FROM ficha WHERE historia_id = $1`, [
    historiaId,
  ]);
  return rows.map(aCabecera);
}

export async function guardarCabecera(db: Db, c: CabeceraFicha): Promise<void> {
  await db.query(
    `INSERT INTO ficha ${COLUMNAS_CABECERA}
     ON CONFLICT (historia_id, personaje_id) DO UPDATE SET
       titulo = EXCLUDED.titulo, afiliacion = EXCLUDED.afiliacion, estado = EXCLUDED.estado,
       dinero = EXCLUDED.dinero, conocimiento = EXCLUDED.conocimiento,
       estado_verificado = EXCLUDED.estado_verificado`,
    parametrosCabecera(c),
  );
}

/**
 * Crea la cabecera solo si no existe. Es el cerrojo de la generación: si dos
 * caminos intentan generar la misma ficha a la vez, solo uno gana.
 */
export async function crearCabeceraSiFalta(db: Db, c: CabeceraFicha): Promise<boolean> {
  const { rows } = await db.query<{ personaje_id: string }>(
    `INSERT INTO ficha ${COLUMNAS_CABECERA}
     ON CONFLICT (historia_id, personaje_id) DO NOTHING
     RETURNING personaje_id`,
    parametrosCabecera(c),
  );
  return rows.length > 0;
}

// --- Atributos y talentos --------------------------------------------------

interface FilaAtributo {
  historia_id: string;
  personaje_id: string;
  clave: string;
  valor: number;
  base: number;
  evidencia: string;
  ultimo_cambio: number | null;
}

const aAtributo = (f: FilaAtributo): Atributo => ({
  historiaId: f.historia_id,
  personajeId: f.personaje_id,
  clave: f.clave,
  valor: f.valor,
  base: f.base,
  evidencia: f.evidencia,
  ultimoCambio: f.ultimo_cambio,
});

/** Los de una persona, o los de toda la partida si no se dice de quién. */
export async function listarAtributos(
  db: Db,
  historiaId: string,
  personajeId?: string,
): Promise<Atributo[]> {
  const { rows } = personajeId
    ? await db.query<FilaAtributo>(
        `SELECT * FROM atributo WHERE historia_id = $1 AND personaje_id = $2 ORDER BY clave`,
        [historiaId, personajeId],
      )
    : await db.query<FilaAtributo>(`SELECT * FROM atributo WHERE historia_id = $1`, [historiaId]);
  return rows.map(aAtributo);
}

export async function guardarAtributo(db: Db, a: Atributo): Promise<void> {
  await db.query(
    `INSERT INTO atributo (historia_id, personaje_id, clave, valor, base, evidencia, ultimo_cambio)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     ON CONFLICT (historia_id, personaje_id, clave) DO UPDATE SET
       valor = EXCLUDED.valor, base = EXCLUDED.base, evidencia = EXCLUDED.evidencia,
       ultimo_cambio = EXCLUDED.ultimo_cambio`,
    [a.historiaId, a.personajeId, a.clave, a.valor, a.base, a.evidencia, a.ultimoCambio],
  );
}

export async function listarTalentos(
  db: Db,
  historiaId: string,
  personajeId: string,
): Promise<Talento[]> {
  const { rows } = await db.query<{
    historia_id: string;
    personaje_id: string;
    clave: string;
    valor: number;
  }>(`SELECT * FROM talento WHERE historia_id = $1 AND personaje_id = $2 ORDER BY clave`, [
    historiaId,
    personajeId,
  ]);
  return rows.map((f) => ({
    historiaId: f.historia_id,
    personajeId: f.personaje_id,
    clave: f.clave,
    valor: f.valor,
  }));
}

export async function guardarTalento(db: Db, t: Talento): Promise<void> {
  await db.query(
    `INSERT INTO talento (historia_id, personaje_id, clave, valor) VALUES ($1, $2, $3, $4)
     ON CONFLICT (historia_id, personaje_id, clave) DO UPDATE SET valor = EXCLUDED.valor`,
    [t.historiaId, t.personajeId, t.clave, t.valor],
  );
}

// --- Habilidades -----------------------------------------------------------

interface FilaHabilidad {
  id: string;
  historia_id: string;
  personaje_id: string;
  nombre: string;
  descripcion: string;
  valor: number;
  procedencia: string;
  adquirida_en_turno: number;
  ultimo_cambio: number | null;
}

export async function listarHabilidades(
  db: Db,
  historiaId: string,
  personajeId: string,
): Promise<Habilidad[]> {
  const { rows } = await db.query<FilaHabilidad>(
    `SELECT * FROM habilidad WHERE historia_id = $1 AND personaje_id = $2
      ORDER BY adquirida_en_turno, nombre`,
    [historiaId, personajeId],
  );
  return rows.map((f) => ({
    id: f.id,
    historiaId: f.historia_id,
    personajeId: f.personaje_id,
    nombre: f.nombre,
    descripcion: f.descripcion,
    valor: f.valor,
    procedencia: f.procedencia,
    adquiridaEnTurno: f.adquirida_en_turno,
    ultimoCambio: f.ultimo_cambio,
  }));
}

export async function guardarHabilidad(db: Db, h: Habilidad): Promise<void> {
  await db.query(
    `INSERT INTO habilidad (id, historia_id, personaje_id, nombre, descripcion, valor,
                            procedencia, adquirida_en_turno, ultimo_cambio)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
     ON CONFLICT (id) DO UPDATE SET
       nombre = EXCLUDED.nombre, descripcion = EXCLUDED.descripcion, valor = EXCLUDED.valor,
       procedencia = EXCLUDED.procedencia, ultimo_cambio = EXCLUDED.ultimo_cambio`,
    [
      h.id,
      h.historiaId,
      h.personajeId,
      h.nombre,
      h.descripcion,
      h.valor,
      h.procedencia,
      h.adquiridaEnTurno,
      h.ultimoCambio,
    ],
  );
}

// --- Objetos ---------------------------------------------------------------

interface FilaObjeto {
  id: string;
  historia_id: string;
  poseedor_id: string;
  nombre: string;
  descripcion: string;
  cantidad: number;
  obtenido_en_turno: number;
  perdido_en_turno: number | null;
}

/** Solo lo que se tiene ahora: lo perdido sigue en la tabla, marcado. */
export async function listarObjetos(
  db: Db,
  historiaId: string,
  poseedorId: string,
): Promise<Objeto[]> {
  const { rows } = await db.query<FilaObjeto>(
    `SELECT * FROM objeto
      WHERE historia_id = $1 AND poseedor_id = $2 AND perdido_en_turno IS NULL
      ORDER BY obtenido_en_turno, nombre`,
    [historiaId, poseedorId],
  );
  return rows.map((f) => ({
    id: f.id,
    historiaId: f.historia_id,
    poseedorId: f.poseedor_id,
    nombre: f.nombre,
    descripcion: f.descripcion,
    cantidad: f.cantidad,
    obtenidoEnTurno: f.obtenido_en_turno,
    perdidoEnTurno: f.perdido_en_turno,
  }));
}

/** Un objeto por id, perdido o no. */
export async function obtenerObjeto(db: Db, historiaId: string, id: string): Promise<Objeto | null> {
  const { rows } = await db.query<FilaObjeto>(
    `SELECT * FROM objeto WHERE historia_id = $1 AND id = $2`,
    [historiaId, id],
  );
  const f = rows[0];
  if (!f) return null;
  return {
    id: f.id,
    historiaId: f.historia_id,
    poseedorId: f.poseedor_id,
    nombre: f.nombre,
    descripcion: f.descripcion,
    cantidad: f.cantidad,
    obtenidoEnTurno: f.obtenido_en_turno,
    perdidoEnTurno: f.perdido_en_turno,
  };
}

export async function guardarObjeto(db: Db, o: Objeto): Promise<void> {
  await db.query(
    `INSERT INTO objeto (id, historia_id, poseedor_id, nombre, descripcion, cantidad,
                         obtenido_en_turno, perdido_en_turno)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
     ON CONFLICT (id) DO UPDATE SET
       poseedor_id = EXCLUDED.poseedor_id, cantidad = EXCLUDED.cantidad,
       perdido_en_turno = EXCLUDED.perdido_en_turno`,
    [
      o.id,
      o.historiaId,
      o.poseedorId,
      o.nombre,
      o.descripcion,
      o.cantidad,
      o.obtenidoEnTurno,
      o.perdidoEnTurno,
    ],
  );
}

// --- La ficha entera -------------------------------------------------------

export async function obtenerFicha(
  db: Db,
  historiaId: string,
  personajeId: string,
): Promise<FichaCompleta | null> {
  const cabecera = await obtenerCabecera(db, historiaId, personajeId);
  if (!cabecera) return null;
  const [atributos, talentos, habilidades, objetos] = await Promise.all([
    listarAtributos(db, historiaId, personajeId),
    listarTalentos(db, historiaId, personajeId),
    listarHabilidades(db, historiaId, personajeId),
    listarObjetos(db, historiaId, personajeId),
  ]);
  return { cabecera, atributos, talentos, habilidades, objetos };
}
