/**
 * El mundo y su gente.
 *
 * La decisión con más consecuencias del diseño vive aquí: cada personaje tiene
 * una `resena` de una línea y un `expediente` largo. La reseña de TODOS los
 * personajes viaja siempre en el contexto del Director, para que nunca sea
 * ciego a nadie. El expediente solo se carga para quien va a actuar.
 */

import type { Calendario } from './tiempo.js';
import type { SistemaMundo } from './registro.js';
import type { FormatoEcos } from './ecos.js';

/** Estilo visual del mundo, usado en la fase 4 al generar ilustraciones. */
export interface EstiloVisual {
  /** p. ej. "acuarela desaturada, luz de invierno, grano de película" */
  descripcion: string;
  /** Referencias de paleta, en lenguaje natural. */
  paleta: string;
}

/**
 * Una fecha fija del mundo: un festival, un acto, un suceso.
 *
 * `cuando` va en ISO local `AAAA-MM-DDTHH:MM`, con el mismo formato que
 * `calendario.inicio`. Una fecha no pública solo la conoce el Director, y solo
 * el día en que ocurre: nunca viaja al jugador ni al Narrador.
 */
export interface FechaDelMundo {
  id: string;
  titulo: string;
  cuando: string;
  /** Solo importa el día: la hora de `cuando` es de relleno. */
  sinHora: boolean;
  publica: boolean;
  descripcion: string;
}

/** Una variante de retrato que añade el mundo al catálogo común. */
export interface VariantePropiaMundo {
  id: string;
  /** Texto en inglés de la pose y la expresión. */
  prompt: string;
  /** Archivo de retratos/_referencias/pose/. */
  pose: string | null;
  fondo: 'dia' | 'noche';
  soloEnCombate: boolean;
}

/** Los retratos por emoción del mundo. Un mundo sin este bloque no tiene retratos. */
export interface RetratosMundo {
  /** Fondo de las variantes de día, en lenguaje natural. */
  fondoDia: string;
  fondoNoche: string;
  variantesPropias: VariantePropiaMundo[];
}

export interface Mundo {
  id: string;
  nombre: string;
  /** Una o dos frases: el gancho. Se muestra en la biblioteca. */
  premisa: string;
  /** La biblia completa en markdown: geografía, facciones, reglas, historia. */
  biblia: string;
  /** El registro narrativo: "novela adulta, melancólica, con humor seco". */
  tono: string;
  estiloVisual: EstiloVisual;
  /** El pasaje con el que arranca toda partida en este mundo. */
  escenaInicial: string;
  /**
   * Ejemplo de protagonista para el formulario de creación.
   *
   * Tiene que venir del mundo: un ejemplo escrito a mano en la interfaz
   * sugiere el personaje equivocado en cuanto hay más de un mundo —proponía un
   * pasajero de tren a quien iba a entrar en un instituto de héroes—.
   */
  ejemploJugador: { nombre: string; descripcion: string };
  /** Quién está presente en esa primera escena. Ids de personaje. */
  elencoInicial: string[];
  /** Dónde ocurre la apertura. */
  lugarInicial: string;
  /**
   * Para qué sirve la escena de apertura, y qué la cierra.
   *
   * Lo declara el mundo porque el Director solo pone propósito a las escenas
   * que ABRE él, y la primera no la abre: sin esto, los primeros turnos de
   * toda partida corrían sin objetivo, que es justo lo que el propósito venía
   * a arreglar.
   */
  propositoInicial: string;
  condicionSalidaInicial: string;
  /** Reglas duras que el Narrador no puede violar en este mundo concreto. */
  reglasNarrativas: string[];
  /**
   * Cuándo empieza una partida en este mundo y cómo se llaman sus meses.
   *
   * Vive en el mundo y no en el motor porque U.A. arranca en abril —cuando
   * empieza el curso japonés— y un mundo de fantasía necesita poder decir
   * "Año 412 / 1 de marzo" sin que el motor sepa nada de su cosmología.
   */
  calendario: Calendario;
  /** Ejes, bandas, rangos y moneda de este mundo. Ver `SistemaMundo`. */
  sistema: SistemaMundo;
  /** Cómo se llaman y por dónde llegan los rumores sobre el jugador. */
  ecos: FormatoEcos;
  /** Si el protagonista es menor en este mundo. Un mundo sin declaración es 'libre'. */
  protagonista: { menor: ProtagonistaMenorDelMundo };
  /** Fechas fijas del mundo (festivales, actos, sucesos). Vacío si no declara ninguna. */
  fechas: FechaDelMundo[];
  /** Retratos por emoción. Nulo o ausente: el mundo no tiene retratos. */
  retratos?: RetratosMundo | null;
}

/**
 * - `dormido`:   tiene reseña pero no expediente. Existe, el Director lo ve,
 *                pero todavía no ha costado escribirlo.
 * - `despierto`: tiene expediente completo. Ha entrado en escena al menos una vez.
 * - `retirado`:  muerto o fuera de la historia. El Director nunca lo reparte.
 */
export type SituacionPersonaje = 'dormido' | 'despierto' | 'retirado';

/**
 * Un rasgo es el instrumento con el que medimos el cambio de un personaje.
 *
 * IMPORTANTE: estos números son fontanería. Nunca se muestran al jugador ni se
 * envían al Narrador. Lo que el Narrador recibe es prosa derivada de ellos.
 */
export interface Rasgo {
  /** p. ej. "arrogancia", "lealtad", "miedo al abandono" */
  nombre: string;
  /** 0-10. Quién era al empezar. Inmutable. */
  base: number;
  /** 0-10. Quién es ahora. */
  actual: number;
  /**
   * `estable`: el rasgo está asentado.
   * `grieta`:  algo lo golpeó una vez. El personaje duda y se contradice, pero
   *            el cambio aún no ha consolidado. Si nada lo refuerza, puede
   *            volver a su base.
   */
  estado: 'estable' | 'grieta';
  /** Por qué se movió: "en retroceso desde el duelo en el puente". */
  nota: string | null;
  /**
   * En qué turno se abrió la grieta. Si pasan muchos turnos sin que nada la
   * refuerce, se cierra y el personaje recae en quien era — que también es una
   * historia honesta.
   */
  turnoGrieta: number | null;
}

/** Los parentescos que pueden declarar los datos del mundo, en forma canónica. */
export const PARENTESCOS = [
  'hermano', 'padre', 'madre', 'hijo', 'conyuge', 'primo', 'tio', 'abuelo', 'sobrino', 'cunado',
] as const;
export type Parentesco = (typeof PARENTESCOS)[number];

/**
 * Lo que el mundo fija de un personaje y ningún modelo puede cambiar.
 *
 * Es la única fuente de la edad, la marca de menor, los alias y los
 * parentescos de quien no es el protagonista. Del protagonista, la marca sale
 * de `Historia.protagonistaMenor`.
 */
export interface FijosPersonaje {
  /** Obligatorio en el mundo. Si falta en la base, cuenta como menor. */
  menor: boolean;
  /** Null si el texto no da una edad exacta ("treinta y tantos"). */
  edad: number | null;
  /** Epítetos que el texto del mundo usa por el nombre ("el exmilitar"). */
  alias: string[];
  /** Rasgos físicos que lo identifican ("el bastón"). No son alias. */
  rasgos: string[];
  /**
   * `con` es el id de otro personaje del mismo mundo. `secreto: true` si el
   * dato sale del expediente: entonces solo lo usa el código, nunca un prompt,
   * y nunca viaja al jugador ni al Narrador.
   */
  parentescos: { con: string; relacion: Parentesco; secreto: boolean }[];
  /** Personajes con los que el texto deja claro que no hay parentesco. */
  sinParentesco: { con: string; secreto: boolean }[];
  /**
   * Cómo lo nombra el protagonista hasta que se presenta («el revisor del
   * chaleco gris»). El cargador siempre lo rellena; en la base puede faltar en
   * personajes antiguos.
   */
  epiteto?: string;
  /** Su nombre es también una palabra común («Mira»): solo cuenta con mayúscula fuera del inicio de frase. */
  nombreEsPalabra?: boolean;
  /** El protagonista lo conoce por la premisa del mundo: nunca se vela. */
  conocidoDesdeElInicio?: boolean;
  /**
   * Cuánto vale en cada clave del mundo, en letra («B+»). Solo lo usa el motor
   * cuando este personaje se opone a una tirada; nunca viaja al jugador ni al
   * Narrador. Sin banda en una clave, el motor usa la letra de la clase del obstáculo.
   */
  bandas?: Record<string, string>;
}

/**
 * Los fijos sin las entradas secretas. Es lo único que puede salir del
 * servidor hacia el jugador: lo que no se manda no se puede pintar por error.
 */
export function fijosPublicos(fijos: FijosPersonaje): FijosPersonaje {
  // Las bandas son del motor: ni el jugador ni un prompt las necesitan.
  const { bandas: _bandas, ...visibles } = fijos;
  return {
    ...visibles,
    parentescos: fijos.parentescos.filter((p) => !p.secreto),
    sinParentesco: fijos.sinParentesco.filter((p) => !p.secreto),
  };
}

/** Si el protagonista de un mundo es menor; con 'libre', se pregunta al crear la partida. */
export type ProtagonistaMenorDelMundo = 'si' | 'no' | 'libre';

export interface Personaje {
  id: string;
  mundoId: string;
  /** Null si es del mundo; el id de la partida si nació jugando en ella (F8b). */
  historiaId: string | null;
  nombre: string;
  /** Una línea, ~20 palabras. SIEMPRE presente en el contexto del Director. */
  resena: string;
  /** 500-1000 palabras. `null` mientras el personaje esté dormido. */
  expediente: string | null;
  situacion: SituacionPersonaje;
  rasgos: Rasgo[];
  /** Ancla visual para que su cara no cambie entre ilustraciones (fase 4). */
  anclaVisual: string | null;
  /** Lo que el mundo fija y ningún modelo cambia. Ver `FijosPersonaje`. */
  fijos: FijosPersonaje;
}

/**
 * Lo que le ha pasado al personaje dentro de la partida, separado de quién era.
 * La ficha es quién es; el estado es en quién se ha convertido.
 */
export interface EstadoPersonaje {
  personajeId: string;
  historiaId: string;
  ubicacion: string | null;
  /** Prosa corta: heridas, humor, qué trae entre manos. */
  situacionActual: string;
  /** Índice del último turno en que apareció. -1 si nunca. */
  ultimaAparicion: number;
  /**
   * Los rasgos tal y como van EN ESTA PARTIDA. Nulo mientras nada los haya
   * movido: entonces valen los del mundo.
   */
  rasgos: Rasgo[] | null;
}
