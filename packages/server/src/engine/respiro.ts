/**
 * Respiros (E3): cuando se cierra un conflicto importante, el Director recibe
 * durante unos turnos la sugerencia de respirar.
 *
 * Es una función de la rama, como `turnosSinAvance`: rebobinar la devuelve sola.
 */

import type { RespiroPendiente, Turno } from '@umbral/shared';
import { elencoTrasDecision } from './escena.js';

/** Cuántos turnos seguidos se repite el aviso. */
export const VENTANA_RESPIRO = 3;

/** La oposición del combate del turno, o null. La misma regla que `hayCombate` en el post-proceso. */
function oposicionEnCombate(t: Turno | undefined): string | null {
  const d = t?.decisionDirector;
  const oposicion = d?.tirada?.oposicion;
  return d && oposicion && elencoTrasDecision(d).includes(oposicion) ? oposicion : null;
}

/** La causa del cierre en el turno `i`, o null. Si coinciden, gana el hilo. */
function cierreEn(
  rama: Turno[],
  i: number,
  hilosCerrados: { titulo: string; turnoId: string }[],
  nombreDe: (personajeId: string) => string,
): string | null {
  const hilo = hilosCerrados.find((h) => h.turnoId === rama[i]!.id);
  if (hilo) return `«${hilo.titulo}»`;
  const antes = oposicionEnCombate(rama[i - 1]);
  return antes && !oposicionEnCombate(rama[i]) ? `el enfrentamiento con ${nombreDe(antes)}` : null;
}

/**
 * Busca el último cierre (hilo cerrado o fin de combate) de la rama. Hay aviso
 * si no hubo combate en ese turno ni después, ningún turno desde entonces fue
 * un `respiro` y no han pasado más de `VENTANA_RESPIRO` turnos.
 */
export function respiroPendiente(
  rama: Turno[],
  hilosCerrados: { titulo: string; turnoId: string }[],
  nombreDe: (personajeId: string) => string,
): RespiroPendiente | null {
  for (let k = rama.length - 1; k >= 0; k--) {
    const causa = cierreEn(rama, k, hilosCerrados, nombreDe);
    if (!causa) continue;
    const desde = rama.slice(k);
    if (desde.some((t) => t.decisionDirector?.compas === 'respiro' || oposicionEnCombate(t))) return null;
    const turnosDesde = rama.length - k;
    return turnosDesde <= VENTANA_RESPIRO ? { causa, turnosDesde } : null;
  }
  return null;
}
