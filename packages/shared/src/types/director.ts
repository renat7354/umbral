/**
 * EL CONTRATO CENTRAL DEL MOTOR.
 *
 * El Director no escribe ni una palabra de la novela. Lee el estado de la
 * partida y devuelve esta estructura: quién está en escena, qué se recuerda,
 * qué avanza. El Narrador recibe exactamente eso y nada más.
 *
 * Que esta decisión se guarde con cada turno es lo que permite depurar el motor
 * cuando hace algo raro, en vez de adivinar.
 */

import { z } from 'zod';
import type { Hecho, Hilo } from './memoria.js';
import type { SituacionPersonaje } from './mundo.js';

/** El tipo de escena que pide el momento. Gobierna el tamaño del reparto. */
export const CompasEsquema = z.enum([
  'respiro',
  'tension',
  'revelacion',
  'accion',
  'transicion',
]);
export type Compas = z.infer<typeof CompasEsquema>;

export const DecisionDirectorEsquema = z.object({
  /** Quién sigue en escena y por qué. */
  enEscena: z.array(
    z.object({
      personajeId: z.string().min(1),
      motivo: z.string().min(1),
    }),
  ),

  /**
   * Quién se incorpora. `motivoDiegetico` es obligatorio y no puede estar
   * vacío: nadie entra porque le tocaba turno, entra porque el mundo lo
   * justifica. En cuanto se nota la rotación, se acabó la ilusión.
   */
  entran: z.array(
    z.object({
      personajeId: z.string().min(1),
      motivoDiegetico: z.string().min(1),
    }),
  ),

  salen: z.array(
    z.object({
      personajeId: z.string().min(1),
      motivo: z.string().min(1),
    }),
  ),

  /** Ids de hechos, elegidos de entre los candidatos que se le ofrecieron. */
  memoriasUsadas: z.array(z.string()),

  /** Qué hilo da un paso este turno. Casi siempre, fuera de cámara. */
  hiloQueAvanza: z
    .object({
      hiloId: z.string().min(1),
      paso: z.string().min(1),
    })
    .nullable(),

  compas: CompasEsquema,

  /**
   * Sucesos que marcan a alguien. Debe ser RARO: la mayoría de las escenas no
   * cambian a nadie, igual que en la vida.
   */
  formativo: z.array(
    z.object({
      personajeId: z.string().min(1),
      suceso: z.string().min(1),
      rasgo: z.string().min(1),
      direccion: z.enum(['sube', 'baja']),
    }),
  ),

  /**
   * Solo si hace falta un papel que NADIE del elenco puede cubrir. El motor
   * comprueba primero si algún personaje dormido sirve: antes de inventar,
   * se busca en el elenco.
   */
  personajeNuevoNecesario: z
    .object({
      papel: z.string().min(1),
      justificacion: z.string().min(1),
    })
    .nullable(),

  /** Indicación breve de intención para el Narrador. No es prosa. */
  notaParaNarrador: z.string(),
});

export type DecisionDirector = z.infer<typeof DecisionDirectorEsquema>;

/** Un personaje tal y como el Director lo ve: solo la reseña, nunca el expediente. */
export interface ResenaEnContexto {
  personajeId: string;
  nombre: string;
  resena: string;
  situacion: SituacionPersonaje;
  /** Cuántos turnos lleva sin aparecer. Sube su prioridad; no la garantiza. */
  turnosAusente: number;
  ubicacion: string | null;
}

/** Todo lo que el Director recibe. Lo monta `precarga`, sin llamar a ninguna IA. */
export interface EntradaDirector {
  mundo: {
    nombre: string;
    premisa: string;
    biblia: string;
    tono: string;
    reglasNarrativas: string[];
  };
  historia: {
    nombreJugador: string;
    descripcionJugador: string;
    relojNarrativo: string;
  };
  /** TODOS los personajes del mundo, en reseña. Nunca un subconjunto. */
  elenco: ResenaEnContexto[];
  enEscenaAhora: string[];
  hilos: Hilo[];
  /** Los últimos turnos, literales. La escena en curso jamás se resume. */
  ultimosTurnos: { entradaJugador: string; prosa: string }[];
  /** Candidatos de memoria. Generosos a propósito: filtrar es tarea del Director. */
  memoriasCandidatas: Hecho[];
  entradaJugador: string;
  /** La nota del "así no", cuando el jugador rebobina dirigiendo. */
  notaDelJugador: string | null;
}

/**
 * Decisión mínima válida, para cuando el modelo devuelve basura dos veces
 * seguidas. Degradar con dignidad: seguimos con quien ya estaba en escena.
 */
export function decisionDeEmergencia(enEscenaAhora: string[]): DecisionDirector {
  return {
    enEscena: enEscenaAhora.map((personajeId) => ({
      personajeId,
      motivo: 'continúa en la escena',
    })),
    entran: [],
    salen: [],
    memoriasUsadas: [],
    hiloQueAvanza: null,
    compas: 'transicion',
    formativo: [],
    personajeNuevoNecesario: null,
    notaParaNarrador: 'Continúa la escena con naturalidad, sin introducir elementos nuevos.',
  };
}
