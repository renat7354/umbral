import type { DecisionDelJugador, TurnoDelJugador } from '@umbral/shared';

/** Los eventos que el servidor emite mientras se genera un turno. */
export type EventoMotor =
  | { tipo: 'pensando'; fase: 'director' | 'narrador' }
  | {
      tipo: 'decision';
      decision: DecisionDelJugador;
      descartes: string[];
      /** De id o alias a lo que el jugador puede leer. */
      etiquetas?: Record<string, string>;
    }
  | { tipo: 'fragmento'; texto: string }
  | { tipo: 'aviso_motor'; texto: string }
  | { tipo: 'fin'; turno: TurnoDelJugador }
  | {
      /**
       * El post-proceso ha terminado.
       *
       * Llega segundos después de 'fin', con el stream todavía abierto. Sin
       * él, las sugerencias y los estados que el post-proceso escribe no se
       * veían hasta la siguiente recarga: el lector se pintaba en 'fin', que
       * es antes de que existieran.
       */
      tipo: 'listo';
    }
  | { tipo: 'error'; mensaje: string };

/**
 * La línea que el motor añadió al pasaje, si la hay (F9).
 *
 * Al recargar, el aviso en vivo ya no existe: sale de la tirada guardada. Es
 * una línea del motor, no del Narrador, y por eso se pinta aparte de la prosa.
 * En modo medida la puerta no corta nada, así que nunca hay línea.
 */
export function lineaDelMotor(turno: TurnoDelJugador): string | null {
  const linea = turno.decisionDirector?.tirada?.lineaMotor?.trim();
  return linea ? linea : null;
}
