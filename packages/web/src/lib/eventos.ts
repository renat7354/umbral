import type { DecisionDirector, Turno } from '@umbral/shared';

/** Los eventos que el servidor emite mientras se genera un turno. */
export type EventoMotor =
  | { tipo: 'pensando'; fase: 'director' | 'narrador' }
  | { tipo: 'decision'; decision: DecisionDirector; descartes: string[] }
  | { tipo: 'fragmento'; texto: string }
  | { tipo: 'fin'; turno: Turno }
  | { tipo: 'error'; mensaje: string };
