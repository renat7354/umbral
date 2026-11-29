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
