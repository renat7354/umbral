/**
 * Los tipos del banco de pruebas del extractor.
 *
 * Todo lo esperado es opcional: cada caso declara solo lo que pone a prueba, y
 * solo eso se puntúa. Un caso que no dice nada del alcance no gana ni pierde
 * puntos de alcance.
 */

import type { AlcanceHecho, Reaccion } from '@umbral/shared';

export type AlcanceConNinguno = AlcanceHecho | 'ninguno';

export interface RelacionEsperada {
  personajeId: string;
  direccion?: 'sube' | 'baja';
  peso?: 'normal' | 'grave';
}

export interface EntreEllosEsperado {
  deId: string;
  aId: string;
  direccion?: 'sube' | 'baja';
  /**
   * Vale también al revés (aId → deId). Para escenas en las que la prosa
   * enseña que algo cambió entre dos personas sin dejar claro quién siente qué.
   */
  ambosSentidos?: boolean;
}

export interface Esperado {
  /**
   * Sobre el conjunto de alcances de los hechos extraídos ('ninguno' no cuenta
   * como alcance). `principal` es el alcance que debería llevar lo que hizo el
   * protagonista; solo alimenta la matriz de confusión, no suma puntos.
   */
  alcance?: {
    requeridos: AlcanceHecho[];
    prohibidos: AlcanceHecho[];
    principal?: AlcanceConNinguno;
  };
  /** Relaciones con el protagonista que DEBEN aparecer. */
  relaciones?: RelacionEsperada[];
  /** Personajes que NO deben tener ninguna relación movida. */
  sinRelacion?: string[];
  /** Personajes que, si tienen relación movida, no puede ser 'grave'. */
  sinGrave?: string[];
  /** Movimientos entre personajes que deben aparecer. */
  entreEllos?: EntreEllosEsperado[];
  /** No debe haber ningún movimiento entre personajes. */
  entreEllosProhibido?: boolean;
}

export interface CasoExtractor {
  id: string;
  /** Qué pone a prueba y por qué las etiquetas son las que son. */
  nota: string;
  /** De qué partida y turno sale la prosa: '<fichero>#<turno>'. */
  fuente: string;
  /** Vacío en los saltos de tiempo: así llega al extractor en la partida real. */
  entradaJugador: string;
  prosa: string;
  enEscena: string[];
  /** El momento antes del pasaje, tal como lo vería el extractor. */
  momento: string;
  /** Las reacciones que planeó el Director en la partida real. */
  reacciones?: Reaccion[];
  esperado: Esperado;
}

export type TipoCriterio =
  | 'alcance'
  | 'peso'
  | 'direccion'
  | 'relacion-presente'
  | 'relacion-ausente'
  | 'entre-ellos';

export const TIPOS_CRITERIO: TipoCriterio[] = [
  'alcance',
  'peso',
  'direccion',
  'relacion-presente',
  'relacion-ausente',
  'entre-ellos',
];

export interface Criterio {
  tipo: TipoCriterio;
  /** Identificador estable dentro del caso, para comparar entre ejecuciones. */
  clave: string;
  descripcion: string;
  acierto: boolean;
  /** Lo que se encontró, cuando falla. */
  detalle?: string;
}
