/**
 * Los tipos del banco de pruebas del extractor.
 *
 * Todo lo esperado es opcional: cada caso declara solo lo que pone a prueba, y
 * solo eso se puntúa. Un caso que no dice nada del alcance no gana ni pierde
 * puntos de alcance.
 */

import type { AlcanceHecho, Reaccion, TipoVinculo } from '@umbral/shared';

export type AlcanceConNinguno = AlcanceHecho | 'ninguno';

/**
 * Un hecho que el caso espera, dicho con palabras clave: coincide si cada clave
 * es el principio de alguna palabra del hecho, ya normalizado (minúsculas, sin
 * tildes; la ñ queda como n). Así «acus» vale para «acusó» y «acusación».
 * Cada clave es una sola palabra de letras y números, sin tildes.
 */
export interface HechoEsperado {
  claves: string[];
}

/**
 * La clase de vínculo que debe llevar un movimiento. `a` es `JUGADOR`
 * ('__jugador__') para las relaciones con el protagonista; si no, el id del
 * otro personaje (un movimiento entre ellos).
 */
export interface TipoEsperado {
  de: string;
  a: string;
  tipo: TipoVinculo;
}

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
  /** Hechos que tienen que estar. Si falta alguno, cuenta como olvidado. */
  hechosRequeridos?: HechoEsperado[];
  /** Hechos verdaderos que pueden estar. Lo que no es requerido ni permitido va a «fuera de la lista». */
  hechosPermitidos?: HechoEsperado[];
  /**
   * Expresiones regulares sobre el texto normalizado del hecho (minúsculas,
   * sin tildes). Un hecho que coincide con una es un inventado.
   */
  patronesProhibidos?: string[];
  /** El `tipo` que deben llevar ciertos movimientos de relación. */
  tipoEsperado?: TipoEsperado[];
}

export interface CasoExtractor {
  id: string;
  /** El mundo del caso. Por defecto `la-septima-invocacion`. */
  mundoId?: string;
  /** El nombre del protagonista en ese turno. Por defecto `NOMBRE_JUGADOR` (Tomás Arrieta). */
  nombreJugador?: string;
  /** Del conjunto reservado: no se ejecuta salvo con `--reservados`. */
  reservado?: boolean;
  /** Qué pone a prueba y por qué las etiquetas son las que son. */
  nota: string;
  /** De qué partida y turno sale la prosa: '<fichero>#<turno>'. */
  fuente: string;
  /** Vacío en los saltos de tiempo: así llega al extractor en la partida real. */
  entradaJugador: string;
  prosa: string;
  enEscena: string[];
  /** Ids de los personajes que el protagonista ya conoce. Por defecto, todo el reparto; `[]` vela a todos. */
  conocidos?: string[];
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
  | 'entre-ellos'
  | 'inventado'
  | 'olvidado'
  | 'tipo';

export const TIPOS_CRITERIO: TipoCriterio[] = [
  'alcance',
  'peso',
  'direccion',
  'relacion-presente',
  'relacion-ausente',
  'entre-ellos',
  'inventado',
  'olvidado',
  'tipo',
];

export interface Criterio {
  tipo: TipoCriterio;
  /** Identificador estable dentro del caso, para comparar entre ejecuciones. */
  clave: string;
  descripcion: string;
  acierto: boolean;
  /** Lo que se encontró, cuando falla. */
  detalle?: string;
  /** Solo en el criterio `peso:` de una relación que el caso declara de peso grave. Lo cuenta G5. */
  grave?: true;
}
