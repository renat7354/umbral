/**
 * La partida y su árbol de turnos.
 *
 * Una historia NO es una lista de turnos: es un árbol. Rebobinar no borra nada,
 * abre una rama hermana. `turnoActualId` apunta a la hoja de la rama activa.
 */

import type { DecisionDirector } from './director.js';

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
  /** Tiempo narrativo, en palabras: "Tercera noche, antes del amanecer". */
  relojNarrativo: string;
  creadaEn: string;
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
  decisionDirector: DecisionDirector | null;
  /** La nota del "así no", si este turno se generó dirigiendo al Director. */
  notaDelJugador: string | null;
  /** Coste en tokens, para vigilar el gasto por turno. */
  coste: CosteTurno | null;
  creadoEn: string;
}

export interface CosteTurno {
  tokensEntradaDirector: number;
  tokensSalidaDirector: number;
  tokensEntradaNarrador: number;
  tokensSalidaNarrador: number;
  tokensCacheados: number;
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
