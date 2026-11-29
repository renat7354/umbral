/**
 * Cuántos turnos lleva la historia sin avanzar (F10, §15).
 *
 * Es una función de la rama, no un contador guardado: rebobinar devuelve la
 * cuenta sola, porque la rama sin su último turno ya da un valor menos.
 */

import type { Turno } from '@umbral/shared';

/** Con este número de turnos sin avanzar llega el aviso; por encima, la ruptura es obligatoria. */
export const N_BUCLE = 4;

/**
 * Recorre la rama del último turno al primero:
 *
 * - un turno sin decisión, o con `senales === null` (anterior a E2), para la cuenta;
 * - `'desconocido'` se salta: ni cuenta ni para;
 * - una lista vacía de señales suma 1;
 * - con alguna señal, para.
 */
export function turnosSinAvance(rama: Turno[]): number {
  let cuenta = 0;
  for (let i = rama.length - 1; i >= 0; i--) {
    const senales = rama[i]?.decisionDirector?.senales;
    if (senales === undefined || senales === null) break;
    if (senales === 'desconocido') continue;
    if (senales.length > 0) break;
    cuenta++;
  }
  return cuenta;
}

/** Con `N_BUCLE` llega el aviso; solo por encima la ruptura es obligatoria (racha máxima: N_BUCLE + 1). */
export function rupturaObligatoria(turnosSinAvance: number): boolean {
  return turnosSinAvance > N_BUCLE;
}
