/** Un caso del banco de la puerta de salida (punto 42 del diseño de E2). */

export interface CasoPuerta {
  id: string;
  mundo: string;
  /** La frase tal como la escribiría el Narrador. */
  frase: string;
  /** Lo que escribió el jugador en ese turno. */
  entrada: string;
  /** La cita del acto de la tirada, si la hubo. Antes de E2 no hay: null en los reales. */
  acto: string | null;
  /** Ids presentados al protagonista en ese momento. */
  conocidos: string[];
  /** Ids que el Director propone presentar en ese turno. */
  presenta: string[];
  resultadoYaContado: boolean;
  etiqueta: 'bloquear' | 'permitir';
  motivo: string;
  /** `real`: sale de una partida; `sintetico`: escrito a mano para un caso que aún no existe. */
  origen: 'real' | 'sintetico';
  /** Solo se pasa al cerrar F9. */
  reservado: boolean;
}
