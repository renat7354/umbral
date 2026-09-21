/**
 * El tiempo diegético.
 *
 * El reloj de una partida es UN entero: los minutos transcurridos desde que
 * empezó. Todo lo demás —día, fecha, día de la semana, hora— se deriva de él y
 * del calendario del mundo.
 *
 * Esa decisión no es de comodidad. Si el modelo escribiera las horas, a los
 * veinte turnos serían las 15:20 y luego las 14:50; y rebobinar tendría que
 * restaurar una cadena de texto en vez de un número, que es justo la clase de
 * cosa que se desincroniza sin dejar rastro.
 */

/** Cuánto tiempo cubre un turno. El modelo elige banda; el motor, los minutos. */
export type BandaAvance = 'instante' | 'breve' | 'escena' | 'largo';

/** A dónde salta un corte de escena. Semántico, nunca una hora. */
export type DestinoSalto =
  | 'mas_tarde'
  | 'esa_tarde'
  | 'esa_noche'
  | 'dia_siguiente'
  | 'dias_despues'
  | 'semana_despues';

/**
 * El calendario de un mundo.
 *
 * Por dentro siempre es aritmética gregoriana. Lo que el mundo puede cambiar
 * son los nombres, que es lo que cubre la mayoría de calendarios de fantasía
 * sin escribir un motor de calendarios inventados.
 */
export interface Calendario {
  /** Momento de apertura, ISO local sin zona: "2026-04-07T08:20". */
  inicio: string;
  /** "Año 412" en vez del número gregoriano. `null` usa el año real. */
  etiquetaAno: string | null;
  /** Doce nombres de mes, o `null` para los castellanos. */
  meses: string[] | null;
  /** Siete nombres de día empezando en domingo, o `null` para los castellanos. */
  diasSemana: string[] | null;
}

/** El reloj ya descompuesto, listo para formatear. */
export interface Momento {
  /** D1, D2, D3... El primer día de la partida es 1. */
  dia: number;
  ano: number;
  /** 1-12. */
  mes: number;
  diaDelMes: number;
  /** 0 = domingo. */
  diaSemana: number;
  hora: number;
  minuto: number;
}
