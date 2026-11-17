/**
 * Lo que se dice de ti, tal y como puede verlo el jugador.
 *
 * El filtro vive aquí: solo salen los ecos que ya te han llegado
 * (`al_jugador_en` no nulo). Un rumor pendiente no viaja por la red. Y de
 * cada uno solo se enseña cómo te llegó (`al_jugador_medio`, `al_jugador_quien`),
 * no de quién salió.
 */

import type { EcoVisible } from '@umbral/shared';
import type { Db } from '../db/client.js';
import { ecosAlJugador } from '../db/repos/eco.js';
import { obtenerHistoria } from '../db/repos/historia.js';
import { obtenerMundo } from '../db/repos/mundo.js';
import { obtenerPersonaje } from '../db/repos/personaje.js';
import { ramaHasta } from '../db/repos/turno.js';
import { momentoDe } from '../engine/reloj.js';

export async function listarEcosVisibles(db: Db, historiaId: string): Promise<EcoVisible[]> {
  const historia = await obtenerHistoria(db, historiaId);
  if (!historia) return [];
  const mundo = await obtenerMundo(db, historia.mundoId);
  if (!mundo) return [];

  const rama = historia.turnoActualId ? await ramaHasta(db, historia.turnoActualId) : [];
  const turnoPorIndice = new Map(rama.map((t) => [t.indice, t]));

  const ecos = await ecosAlJugador(db, historiaId);
  const visibles: EcoVisible[] = [];
  for (const e of ecos) {
    if (e.alJugadorEn === null) continue;
    // Un eco de otra rama (rebobinado) no tiene turno aquí: no se enseña.
    const turno = turnoPorIndice.get(e.alJugadorEn);
    if (!turno) continue;
    if (e.turnoOrigenId !== null && !rama.some((t) => t.id === e.turnoOrigenId)) continue;
    const m = turno.minuto !== null && turno.minuto !== undefined
      ? momentoDe(mundo.calendario, turno.minuto)
      : null;
    visibles.push({
      id: e.id,
      // Cómo te llegó a ti, nunca la cadena: quién lo soltó no es algo que tu personaje sepa.
      medio: e.alJugadorMedio ?? e.medio,
      quien: e.alJugadorQuien ? ((await obtenerPersonaje(db, e.alJugadorQuien))?.nombre ?? null) : null,
      version: e.version,
      falsa: !e.fiel,
      cuando: m
        ? `D${m.dia} · ${String(m.hora).padStart(2, '0')}:${String(m.minuto).padStart(2, '0')}`
        : `Turno ${turno.indice}`,
    });
  }
  return visibles;
}
