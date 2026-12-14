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
import { TIPOS_VINCULO, type Hecho, type Hilo, type TipoVinculo } from './memoria.js';
import type { SituacionPersonaje } from './mundo.js';
import type { BandaAvance, DestinoSalto } from './tiempo.js';

export type { BandaAvance, DestinoSalto };

export const BandaAvanceEsquema = z.enum(['instante', 'breve', 'escena', 'largo']);

export const DestinoSaltoEsquema = z.enum([
  'mas_tarde',
  'esa_tarde',
  'esa_noche',
  'dia_siguiente',
  'dias_despues',
  'semana_despues',
]);

const EscenaNuevaEsquema = z.object({
  titulo: z.string().min(1),
  lugar: z.string().min(1),
  proposito: z.string().min(1),
  condicionSalida: z.string().min(1),
});

/** El tipo de escena que pide el momento. Gobierna el tamaño del reparto. */
export const CompasEsquema = z.enum([
  'respiro',
  'tension',
  'revelacion',
  'accion',
  'transicion',
]);
export type Compas = z.infer<typeof CompasEsquema>;

/**
 * Alguien de la escena reacciona a lo que acaba de hacer el jugador.
 *
 * Es lo que hace que una acción deje huella a la vista. El Director decide el
 * movimiento —hacia dónde se mueve esa persona y desde qué interés suyo—; el
 * gesto concreto lo pone el Narrador, porque es prosa.
 */
export const ReaccionEsquema = z.object({
  personajeId: z.string().min(1),
  /** A qué de lo que hizo el jugador. "Tu propuesta de votar la película". */
  aQue: z.string().min(1),
  /** Desde qué interés o herida propia. Es lo que impide que todos reaccionen igual. */
  desde: z.string().min(1),
  hacia: z.enum(['se_acerca', 'se_aleja', 'se_queda']),
});
export type Reaccion = z.infer<typeof ReaccionEsquema>;

/** Más de tres reacciones por turno ya no es un reparto: es un coro. */
export const MAX_REACCIONES = 3;

/** Más de dos vínculos movidos por un solo paso de hilo es ruido. */
export const MAX_RELACIONES_DEL_HILO = 2;

/** Cómo cambia lo que siente un participante del hilo por otro. */
const RelacionDelHiloEsquema = z.object({
  deId: z.string().min(1),
  aId: z.string().min(1),
  direccion: z.enum(['sube', 'baja']),
  naturaleza: z.string().min(1),
  motivo: z.string().min(1),
  /** La clase de vínculo. Obligatorio: el motor rechaza 'romantico' con un menor. */
  tipo: z.enum(TIPOS_VINCULO),
});

/** Un conflicto importante acaba de cerrarse y el Director debería respirar (E3). Lo calcula el motor. */
export interface RespiroPendiente {
  /** En palabras: «título del hilo» o «el enfrentamiento con …». */
  causa: string;
  /** 1 en el turno siguiente al cierre; como mucho la ventana (3). */
  turnosDesde: number;
}

/** Lo que el motor cuenta como avance de la partida (F10). Lo calcula el motor, no el modelo. */
export const SENALES_AVANCE = ['hilo', 'tirada', 'efecto', 'relacion_grave', 'escena', 'presentacion'] as const;
export type SenalAvance = (typeof SENALES_AVANCE)[number];

/** Con qué rompe el Director un bucle: un personaje, un hilo o una decisión. */
export const RupturaDeBucleEsquema = z.enum(['ninguna', 'pnj', 'hilo', 'decision']);
export type RupturaDeBucle = z.infer<typeof RupturaDeBucleEsquema>;

/**
 * OJO, PRESUPUESTO DE GRAMÁTICA. La API compila este esquema a una gramática de
 * salida estricta y rechaza las demasiado grandes con un 400 («The compiled
 * grammar is too large»). Medido el 2026-11-22: este esquema está justo en el
 * borde; un campo más de cualquier tipo, o un campo dentro de un elemento de
 * array, ya no cabe, y el Director cae SIEMPRE en la decisión de emergencia
 * sin que ninguna prueba lo note (el proveedor simulado no compila nada).
 * Para meter `presenta` (F7) se quitó `personajeNuevoNecesario`, que el motor
 * no leía. Antes de añadir un campo: probarlo contra la API y quitar otro.
 * Medido el 2026-11-23: `pidePersonaje` (F8b), un objeto `{ papel, motivo }`
 * anulable con `motivo` en enum, SÍ cabe. El margen que queda es poco: el
 * siguiente campo, o una clave más dentro de `pidePersonaje`, hay que medirlo
 * y compensarlo quitando otro.
 *
 * Medido el 2026-11-29: `rupturaDeBucle` como enum SÍ cabe; ningún objeto más
 * cabe (ni `hiloQueSeCierra`). La descripción de la ruptura va en `notaParaNarrador`.
 *
 * `ofertaDeSalto` (y la `tirada` de F8) salieron de esta gramática: las escribe
 * el motor, no el modelo, y viven en `DecisionTurnoEsquema`, la decisión que
 * se guarda con el turno.
 */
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

  /**
   * Cómo cambia lo que sienten entre sí los participantes del hilo que avanza.
   * Es lo que hace que el mundo cambie sin el jugador delante.
   */
  relacionesDelHilo: z
    .array(RelacionDelHiloEsquema)
    .default([]),

  compas: CompasEsquema,

  /**
   * Quién reacciona a la acción del jugador, y hacia dónde.
   *
   * Con default para que las decisiones guardadas antes de que existiera
   * sigan validando al releerlas.
   */
  reacciones: z.array(ReaccionEsquema).default([]),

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

  /** Indicación breve de intención para el Narrador. No es prosa. */
  notaParaNarrador: z.string(),

  /**
   * Continuar la escena o cortarla.
   *
   * No existe «cerrar» a secas: un corte siempre aterriza en algún sitio,
   * porque una escena nunca se cierra hacia la nada.
   *
   * Esa coherencia —que un corte traiga destino y escena— la comprueba el
   * MOTOR, no el esquema. Aquí había un `.refine()` y era un error: un refine
   * no se puede expresar en JSON Schema, así que la API no lo impone y la
   * validación falla en el cliente, ya con la respuesta pagada. Y al fallar se
   * tira la decisión ENTERA y el motor cae en la de emergencia, perdiendo el
   * reparto, la memoria elegida y el hilo por un solo campo mal puesto. Un
   * corte incompleto simplemente no corta, que es mucho más barato.
   */
  escena: z.object({
    accion: z.enum(['continua', 'corta']),
    salto: z.object({ hasta: DestinoSaltoEsquema, etiqueta: z.string().min(1) }).nullable(),
    nueva: EscenaNuevaEsquema.nullable(),
    /**
     * El corte lo provoca el jugador: se va, propone ir a otro sitio, acepta
     * que lo lleven. Exime del suelo de escena, que está para frenar los
     * cortes prematuros del Director y no los movimientos del jugador.
     */
    laPideElJugador: z.boolean().optional(),
  }),

  /**
   * Cuánto tiempo cubre este turno. Nunca una hora: el motor hace la cuenta.
   * Se ignora cuando la acción es 'corta' — ahí manda el salto.
   */
  avance: BandaAvanceEsquema,

  /** Solo si el tiempo cambia de verdad. `null` deja el que había. */
  clima: z.string().nullable(),

  /**
   * Un rumor que alcanza al protagonista en esta escena (una nota, un
   * cuchicheo). El id sale de `entrada.ecos`; el saneado lo anula si no existe.
   * Con default para que las decisiones guardadas antes sigan validando.
   */
  ecoAlJugador: z
    .object({
      ecoId: z.string().min(1),
      medio: z.string().min(1),
    })
    .nullable()
    .default(null),

  /**
   * Ids de presentes que en este turno dicen su nombre delante del protagonista,
   * o a los que alguien presente va a nombrar delante de él. Vacío si nadie se
   * presenta. Con default para que las decisiones guardadas antes sigan validando.
   */
  presenta: z.array(z.string()).default([]),

  /**
   * Pide un personaje nuevo con un papel («un rival», «alguien que viene a
   * evaluar») y por qué: lo pide la escena, el mundo o lo que hace el
   * jugador. Casi siempre null. Quién es de verdad lo decide otro paso (el
   * reparto), no este.
   */
  pidePersonaje: z
    .object({
      papel: z.string(),
      motivo: z.enum(['escena', 'mundo', 'jugador']),
    })
    .nullable(),

  /**
   * Cómo rompe el bucle, cuando el motor avisa de que la partida lleva
   * `N_BUCLE` turnos sin avanzar (F10): con un personaje, con un hilo o con una
   * decisión que se le plantea al jugador. 'ninguna' si no hace falta. La
   * descripción de la ruptura va en `notaParaNarrador`. Obligatorio: un campo
   * opcional, el modelo lo omite casi siempre.
   */
  rupturaDeBucle: RupturaDeBucleEsquema,
});

export type DecisionDirector = z.infer<typeof DecisionDirectorEsquema>;

/** Los factores que puede apuntar el árbitro de la tirada. */
export const TIPOS_FACTOR = [
  'preparacion',
  'debilidad_conocida',
  'fortaleza_anulada',
  'terreno',
  'sorpresa',
  'numero',
] as const;
export type TipoFactor = (typeof TIPOS_FACTOR)[number];

/** Un factor tal y como lo guarda el motor, ya saneado. */
export const FactorEsquema = z.object({
  tipo: z.enum(TIPOS_FACTOR),
  aFavor: z.boolean(),
  /** La táctica anula la ventaja del oponente (fortaleza_anulada, debilidad_conocida). */
  anula: z.boolean(),
});
export type Factor = z.infer<typeof FactorEsquema>;

/**
 * La tirada de un turno, tal y como la guarda el motor. Nada de esto sale del
 * modelo: el árbitro propone clave, oposición, acto y factores; el código
 * calcula el modificador, los dados, el resultado y el coste.
 */
export const TiradaGuardadaEsquema = z.object({
  clave: z.string().min(1),
  oposicion: z.string().min(1),
  acto: z.string().min(1),
  factores: z.array(FactorEsquema),
  modificador: z.number().int(),
  /** `null` cuando el resultado es determinista y no se tiran dados. */
  dados: z.tuple([z.number().int(), z.number().int()]).nullable(),
  resultado: z.enum(['exito', 'exito_con_coste', 'fallo']),
  /** El coste, en palabras. `null` si no lo hay. */
  coste: z.string().nullable(),
  /**
   * El resultado, en palabras, cuando la puerta de salida cortó la prosa antes
   * de que lo contara (F9). Lo dice el motor, no el Narrador. `null` si no hizo falta.
   */
  lineaMotor: z.string().nullable().default(null),
});
export type TiradaGuardada = z.infer<typeof TiradaGuardadaEsquema>;

/**
 * La decisión que se guarda con el turno y viaja en los eventos: lo que
 * devolvió el modelo más lo que escribe el motor. Nunca sale de un modelo.
 */
export const DecisionTurnoEsquema = DecisionDirectorEsquema.extend({
  /**
   * El salto que el motor NO ejecutó porque cruzaba de día. Viaja dentro de la
   * decisión porque ya se guarda con el turno: la oferta sobrevive a recargar,
   * desaparece sola cuando se escribe el turno siguiente, y el rebobinado la
   * devuelve sin una sola columna nueva.
   */
  ofertaDeSalto: z
    .object({ hasta: DestinoSaltoEsquema, etiqueta: z.string().min(1) })
    .nullable()
    .default(null),
  /** La tirada del turno, si el jugador declaró una acción incierta. */
  tirada: TiradaGuardadaEsquema.nullable().default(null),
  /** Igual que en el Director, pero las decisiones guardadas antes de F8b no lo traen. */
  pidePersonaje: DecisionDirectorEsquema.shape.pidePersonaje.default(null),
  /** Igual que en el Director, pero las decisiones guardadas antes de F10 no lo traen. */
  rupturaDeBucle: RupturaDeBucleEsquema.default('ninguna'),
  /**
   * Lo que el motor contó como avance en este turno (F10). `'desconocido'`: la
   * pasada que lo calcula falló; `null`: aún no se ha calculado (o es anterior
   * a F10). Nunca viaja al jugador.
   */
  senales: z.union([z.array(z.enum(SENALES_AVANCE)), z.literal('desconocido')]).nullable().default(null),
  /**
   * Quién encarnó el papel que pidió el Director (F8b): uno del elenco
   * (`nuevo: false`) o uno nacido en esta partida. Lo escribe el motor tras el
   * reparto; `null` si no se pidió a nadie o el reparto no dio a nadie válido.
   */
  llegada: z
    .object({
      personajeId: z.string().min(1),
      nuevo: z.boolean(),
      papel: z.string(),
      motivo: z.enum(['escena', 'mundo', 'jugador']),
    })
    .nullable()
    .default(null),
});

export type LlegadaGuardada = NonNullable<z.infer<typeof DecisionTurnoEsquema>['llegada']>;

export type DecisionTurno = z.infer<typeof DecisionTurnoEsquema>;

/**
 * La tirada tal y como sale hacia el jugador: la clave, el resultado y el coste
 * en palabras. Los dados, el modificador, los factores, la oposición y el acto
 * se quedan en el servidor: con el modificador y su propio valor, el jugador
 * despejaría la letra de un oponente al que no conoce.
 */
export type TiradaDelJugador = Pick<TiradaGuardada, 'clave' | 'resultado' | 'coste' | 'lineaMotor'>;

/** La decisión del turno tal y como sale hacia el jugador (API y SSE). */
export type DecisionDelJugador = Omit<DecisionTurno, 'tirada' | 'rupturaDeBucle' | 'senales'> & {
  tirada: TiradaDelJugador | null;
};

/**
 * Para LEER decisiones ya guardadas, nunca para el modelo. Las anteriores a
 * E1 no traen `tipo` en relacionesDelHilo: se les pone 'otro' antes de validar.
 */
export const DecisionGuardadaEsquema = DecisionTurnoEsquema.extend({
  relacionesDelHilo: z
    .array(
      z.preprocess(
        (r) => (r !== null && typeof r === 'object' && !('tipo' in r) ? { ...r, tipo: 'otro' } : r),
        RelacionDelHiloEsquema,
      ),
    )
    .default([]),
});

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
    /** Para las reglas que dependen del mundo (en U.A., ningún papel romántico). No va al prompt. */
    id: string;
    nombre: string;
    premisa: string;
    biblia: string;
    tono: string;
    reglasNarrativas: string[];
  };
  historia: {
    nombreJugador: string;
    descripcionJugador: string;
    /** Ya formateado: "D3 · Jueves 9 de abril · 15:20 · despejado". */
    momento: string;
    /** El reloj en crudo, para que el motor calcule sin reformatear. */
    relojMinuto: number;
  };
  /** La escena en curso y cuánto lleva durando. `null` antes de la primera. */
  escenaActual: {
    titulo: string;
    lugar: string;
    proposito: string;
    condicionSalida: string;
    turnos: number;
    minutos: number;
    /**
     * Dónde acaba el protagonista el último pasaje, si la extracción lo dijo y
     * el pasaje es de esta escena. Lo calcula el motor: no forma parte de lo
     * que devuelve el modelo.
     */
    lugarDelJugador: string | null;
  } | null;
  /** TODOS los personajes del mundo, en reseña. Nunca un subconjunto. */
  elenco: ResenaEnContexto[];
  enEscenaAhora: string[];
  hilos: Hilo[];
  /** Los últimos turnos, literales. La escena en curso jamás se resume. */
  ultimosTurnos: { entradaJugador: string; prosa: string }[];
  /**
   * Los compases recientes, del más antiguo al más nuevo.
   *
   * Sin verlos, el Director no tiene forma de saber que lleva ocho turnos
   * seguidos en 'tension' — y los elige de uno en uno, así que cada uno parece
   * razonable por separado mientras la lectura entera se vuelve agotadora.
   */
  compasesRecientes: Compas[];
  /**
   * Las fechas cercanas, ya en palabras («mañana a las 09:00»). Las secretas
   * del mundo solo llegan el día en que ocurren. El Director las hace ocurrir.
   */
  fechas: { titulo: string; cuando: string; origen: 'mundo' | 'partida'; secreta: boolean }[];
  /** Candidatos de memoria. Generosos a propósito: filtrar es tarea del Director. */
  memoriasCandidatas: Hecho[];
  entradaJugador: string;
  /** La nota del "así no", cuando el jugador rebobina dirigiendo. */
  notaDelJugador: string | null;
  /**
   * El jugador ha pedido saltar adelante en el tiempo.
   *
   * El Director tiene que saberlo ANTES de decidir. Si se entera después, la
   * escena que propuso la planeó para otro momento: pedir "mañana por la
   * mañana" abría un comedor a las 07:37 porque el Director había decidido
   * cortar a la hora de comer.
   */
  saltoPedido: { hasta: DestinoSalto; etiqueta: string } | null;
  /**
   * La ficha resumida de quien está en escena y del protagonista, con cifras.
   * Es lo que impide que un novato le gane a un maestro porque queda
   * dramático. Vacía hasta que las fichas existen.
   */
  fichas: { personajeId: string; nombre: string; resumen: string }[];
  /** Lo que sienten entre sí los que están en escena, con cifras (0-100, 50 neutral). */
  vinculos: { deId: string; aId: string; intensidad: number; nivel: string; naturaleza: string; tipo: TipoVinculo }[];
  /**
   * Rumores ya llegados a su destinatario y aún no al protagonista, los más
   * recientes primero (máximo 10). `desde` puede ser MULTITUD.
   */
  ecos: { id: string; hacia: string; desde: string; version: string; fiel: boolean; medio: string }[];
  /**
   * Ids de los menores del elenco que ve el Director, el protagonista incluido
   * (como `__jugador__`) si es menor o no se sabe. Sale de los datos, nunca de un modelo.
   */
  menores: string[];
  /**
   * El papel que el Director pidió en la última decisión de la rama y que no
   * cubrió nadie (`pidePersonaje` con `llegada: null`). Null si no queda
   * ninguno: el papel se queda pedido (§12b) y puede volver a pedirlo.
   */
  papelPendiente: string | null;
  /** Cuántos turnos seguidos de la rama no han avanzado nada (F10). 0 si el último avanzó. */
  turnosSinAvance: number;
  /** Si acaba de cerrarse un conflicto importante y aún no se ha respirado (E3). */
  respiroPendiente: RespiroPendiente | null;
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
    reacciones: [],
    relacionesDelHilo: [],
    formativo: [],
    notaParaNarrador: 'Continúa la escena con naturalidad, sin introducir elementos nuevos.',
    escena: { accion: 'continua', salto: null, nueva: null },
    avance: 'breve',
    clima: null,
    ecoAlJugador: null,
    presenta: [],
    pidePersonaje: null,
    rupturaDeBucle: 'ninguna',
  };
}
