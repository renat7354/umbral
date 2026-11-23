/**
 * La partida y su árbol de turnos.
 *
 * Una historia NO es una lista de turnos: es un árbol. Rebobinar no borra nada,
 * abre una rama hermana. `turnoActualId` apunta a la hoja de la rama activa.
 */

import type { DecisionDelJugador, DecisionTurno } from './director.js';

export interface Historia {
  id: string;
  mundoId: string;
  titulo: string;
  /** Cómo se llama el personaje del jugador dentro de la ficción. */
  nombreJugador: string;
  /** Quién es: dos o tres frases que el Narrador usa para describirte. */
  descripcionJugador: string;
  /** La hoja de la rama activa. `null` solo antes del primer turno. */
  turnoActualId: string | null;
  /** Minutos transcurridos desde que empezó la partida. El reloj entero. */
  relojMinuto: number;
  /** "despejado", "lluvia fina". Lo cambia el Director; nunca es aleatorio. */
  clima: string;
  /**
   * Si el protagonista es menor. Sale del mundo, o de la pregunta del
   * formulario si el mundo es 'libre'; una vez fijado no cambia. Null cuenta
   * como menor.
   */
  protagonistaMenor: boolean | null;
  creadaEn: string;
}

/**
 * Una escena: la unidad de ritmo de la novela.
 *
 * `proposito` y `condicionSalida` son notas de trabajo del Director, no prosa.
 * Son lo que permite cerrar una escena porque ha cumplido su función, en vez
 * de porque el jugador dejó de escribir.
 */
export interface Escena {
  id: string;
  historiaId: string;
  /** 1, 2, 3... dentro de la historia. Hace de número de capítulo. */
  indice: number;
  titulo: string;
  lugar: string;
  proposito: string;
  condicionSalida: string;
  minutoInicio: number;
  /** `null` mientras sigue abierta. */
  minutoFin: number | null;
  estado: 'abierta' | 'cerrada';
}

export interface Turno {
  id: string;
  historiaId: string;
  /** `null` en el turno raíz (la escena de apertura). */
  padreId: string | null;
  /** Profundidad en el árbol. La raíz es 0. */
  indice: number;
  /** Lo que escribió el jugador. Vacío en el turno raíz. */
  entradaJugador: string;
  /** El pasaje narrado. */
  prosa: string;
  /** Qué decidió el Director y por qué. Se guarda para poder depurar el motor. */
  decisionDirector: DecisionTurno | null;
  /** La nota del "así no", si este turno se generó dirigiendo al Director. */
  notaDelJugador: string | null;
  /** Coste en tokens, para vigilar el gasto por turno. */
  coste: CosteTurno | null;
  /** La escena a la que pertenece. `null` en turnos anteriores a las escenas. */
  escenaId: string | null;
  /** Tres aperturas sugeridas. Vacío si no se generaron o si falló la llamada. */
  sugerencias: string[];
  /**
   * El minuto del reloj al terminar este pasaje. Es lo que pinta la hora de
   * cada pasaje. Ausente o nulo en los turnos anteriores a guardarlo.
   */
  minuto?: number | null;
  /**
   * Si el post-proceso guardó la memoria de este turno: 'ok', 'perdida' (falló
   * la extracción y su repetición) o null (sin terminar).
   */
  memoria: 'ok' | 'perdida' | null;
  /** Dónde acaba el protagonista el pasaje, según la extracción. Null si no consta. */
  lugarFinal: string | null;
  creadoEn: string;
}

/** Un turno tal y como sale hacia el jugador: la tirada, sin sus números. */
export type TurnoDelJugador = Omit<Turno, 'decisionDirector'> & {
  decisionDirector: DecisionDelJugador | null;
};

export interface CosteTurno {
  tokensEntradaDirector: number;
  tokensSalidaDirector: number;
  tokensEntradaNarrador: number;
  tokensSalidaNarrador: number;
  tokensCacheados: number;
  /** Escritura de caché del Director y del Narrador. Ausente en turnos de antes de E0. */
  tokensEscrituraCache?: number;
}

/**
 * Registro de todo lo que un turno tocó, para poder deshacerlo con exactitud.
 *
 * Sin esto, rebobinar borraría el texto pero dejaría la partida arrastrando
 * consecuencias de algo que ya no ocurrió — un fallo que envenena una partida
 * sin dejar rastro visible.
 */
export interface EfectoTurno {
  id: string;
  turnoId: string;
  tabla: string;
  filaId: string;
  operacion: 'insercion' | 'actualizacion';
  /** Estado anterior de la fila. `null` si la operación fue una inserción. */
  valorAnterior: unknown | null;
}
