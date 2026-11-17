/**
 * Ecos: lo que se dice del jugador cuando ya no está delante.
 *
 * Un eco es una versión de un hecho que viaja de boca en boca. El modelo
 * propone qué se cuenta; el motor decide cuándo llega y a quién.
 */

export type TipoMotivoEco = 'chisme' | 'preocupacion' | 'interes' | 'traicion' | 'miedo' | 'deber';

export interface Eco {
  id: string;
  historiaId: string;
  hechoId: string;
  turnoOrigenId: string | null;
  /** personajeId o MULTITUD */
  desde: string;
  hacia: string;
  salto: 1 | 2;
  version: string;
  fiel: boolean;
  motivo: string;
  tipoMotivo: TipoMotivoEco;
  medio: string;
  reaccion: 'sube' | 'baja';
  naturaleza: string;
  /** Minuto del reloj en que llega. */
  llegaEn: number;
  aplicado: boolean;
  /** Índice del turno en que te alcanzó; null si no te ha llegado. */
  alJugadorEn: number | null;
  /** Cómo te llegó a ti (no cómo viajó entre otros); null si no te ha llegado. */
  alJugadorMedio: string | null;
  /** Personaje que te lo contó en escena; null si fue una nota, un cuchicheo o nadie. */
  alJugadorQuien: string | null;
}

/** Cómo llama cada mundo a los rumores y por qué vías le llegan al jugador. */
export interface FormatoEcos {
  titulo: string;
  medios: string[];
}

export const FORMATO_ECOS_POR_DEFECTO: FormatoEcos = {
  titulo: 'Lo que se dice',
  medios: ['habladurías', 'una nota'],
};
