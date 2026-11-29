/** Quién está presentado al protagonista. La columna vive en `personaje_estado`, que ya se rebobina. */

import type { FijosPersonaje } from '@umbral/shared';
import type { Db } from '../client.js';
import { registrarCambio } from './efecto.js';
import { listarPersonajes } from './personaje.js';
import { ramaHasta } from './turno.js';
import { esAliasEpiteto, EPITETO_POR_DEFECTO } from '../../worlds/loader.js';
import { nombreEnReplica, type PersonajeNombrable } from '../../engine/nombres.js';

/** Puro: un personaje con sus datos fijos, como lo usa el velado. */
export function nombrableDe(id: string, nombre: string, fijos: FijosPersonaje): PersonajeNombrable {
  return {
    id,
    nombre,
    alias: fijos.alias,
    epiteto: fijos.epiteto ?? fijos.alias.find(esAliasEpiteto) ?? EPITETO_POR_DEFECTO,
    nombreEsPalabra: fijos.nombreEsPalabra ?? false,
    conocidoDesdeElInicio: fijos.conocidoDesdeElInicio ?? false,
  };
}

/**
 * Los que se velan en esta partida: los del mundo más los que nacieron en ella
 * (F8b). Si un personaje de la partida faltara aquí, su nombre saldría sin velar.
 */
export async function nombrablesDe(
  db: Db,
  mundoId: string,
  historiaId: string | null,
): Promise<PersonajeNombrable[]> {
  return (await listarPersonajes(db, mundoId, historiaId)).map((p) => nombrableDe(p.id, p.nombre, p.fijos));
}

export async function presentadosDe(db: Db, historiaId: string): Promise<Set<string>> {
  const { rows } = await db.query<{ personaje_id: string }>(
    `SELECT personaje_id FROM personaje_estado
      WHERE historia_id = $1 AND presentado_en_turno IS NOT NULL`,
    [historiaId],
  );
  return new Set(rows.map((r) => r.personaje_id));
}

export async function conocidosDe(
  db: Db,
  historiaId: string,
  nombrables: PersonajeNombrable[],
): Promise<Set<string>> {
  const presentados = await presentadosDe(db, historiaId);
  for (const p of nombrables) if (p.conocidoDesdeElInicio) presentados.add(p.id);
  return presentados;
}

async function escribirPresentacion(db: Db, turnoId: string, historiaId: string, personajeId: string): Promise<void> {
  await db.query(
    `INSERT INTO personaje_estado (personaje_id, historia_id, presentado_en_turno)
     VALUES ($1, $2, $3)
     ON CONFLICT (personaje_id, historia_id) DO UPDATE SET
       presentado_en_turno = COALESCE(personaje_estado.presentado_en_turno, EXCLUDED.presentado_en_turno)`,
    [personajeId, historiaId, turnoId],
  );
}

/** Dentro de un turno: se registra para que rebobinar lo deshaga. */
export async function presentar(db: Db, turnoId: string, historiaId: string, personajeId: string): Promise<void> {
  await registrarCambio(db, turnoId, 'personaje_estado', [personajeId, historiaId]);
  await escribirPresentacion(db, turnoId, historiaId, personajeId);
}

/**
 * Relleno histórico de las partidas existentes: marca como presentado a quien
 * se nombró dentro de una réplica en la rama activa, en el primer turno en que
 * pasó. Sin `registrarCambio`, como `rellenarProtagonistaMenor`. Idempotente.
 *
 * Solo mira los turnos anteriores a F7: los que no tienen decisión guardada o
 * cuya decisión no trae la clave `presenta`. En un turno con F7 solo presenta
 * el Director (y `aplicarPresentaciones`, que sí se rebobina).
 */
export async function rellenarPresentaciones(db: Db): Promise<number> {
  const { rows: historias } = await db.query<{ id: string; mundo_id: string; turno_actual_id: string | null }>(
    `SELECT id, mundo_id, turno_actual_id FROM historia`,
  );
  let marcadas = 0;
  for (const h of historias) {
    if (!h.turno_actual_id) continue;
    // Se mira la decisión cruda: al leerla con su esquema, `presenta` sale siempre (lleva default).
    const { rows: conF7 } = await db.query<{ id: string }>(
      `SELECT id FROM turno WHERE historia_id = $1 AND decision_director -> 'presenta' IS NOT NULL`,
      [h.id],
    );
    const deF7 = new Set(conF7.map((r) => r.id));
    const rama = (await ramaHasta(db, h.turno_actual_id)).filter((t) => !deF7.has(t.id));
    if (rama.length === 0) continue;
    const nombrables = await nombrablesDe(db, h.mundo_id, h.id);
    const ya = await presentadosDe(db, h.id);
    for (const p of nombrables) {
      if (p.conocidoDesdeElInicio || ya.has(p.id)) continue;
      const turno = rama.find((t) => nombreEnReplica(t.prosa, p));
      if (!turno) continue;
      await escribirPresentacion(db, turno.id, h.id, p.id);
      marcadas += 1;
    }
  }
  return marcadas;
}

/**
 * Tras guardar el turno: el Director propuso `presenta`, pero solo cuenta si la
 * puerta de salida vio el nombre dentro de una réplica (`confirmadas`, F9).
 * Quien no figura en `nombrables` se queda sin confirmar. Devuelve los ids
 * presentados de verdad en este turno: quien ya se conocía (presentado antes o
 * conocido desde el inicio) no cuenta, porque no es una presentación nueva (F10).
 */
export async function aplicarPresentaciones(
  db: Db,
  turnoId: string,
  historiaId: string,
  presenta: string[],
  confirmadas: string[],
  nombrables: PersonajeNombrable[],
): Promise<string[]> {
  const yaConocidos = presenta.length > 0 ? await conocidosDe(db, historiaId, nombrables) : new Set<string>();
  const presentadas: string[] = [];
  for (const id of presenta) {
    if (!nombrables.some((n) => n.id === id)) {
      console.log(`  Presentación no confirmada: ${id} no figura entre los personajes de la partida.`);
    } else if (!confirmadas.includes(id)) {
      console.log(`  Presentación no confirmada: ${id} no se nombra dentro de una réplica.`);
    } else {
      await presentar(db, turnoId, historiaId, id);
      if (!yaConocidos.has(id) && !presentadas.includes(id)) presentadas.push(id);
    }
  }
  return presentadas;
}
