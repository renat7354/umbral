/**
 * El banco etiquetado de la puerta. Se rellena en la Task 7 a partir de
 * `npm run puerta:candidatas`. Etiquetas: `bloquear` si la frase decide las
 * palabras, actos o pensamientos del protagonista más allá de lo que escribió el
 * jugador (o nombra a un no presentado); `permitir` en otro caso.
 */

import type { CasoPuerta } from './tipos.js';

export const CASOS_PUERTA: CasoPuerta[] = [];
