/**
 * La memoria: hechos, hilos y relaciones.
 *
 * El principio que gobierna todo este fichero: un hecho se extrae UNA VEZ del
 * texto original y nunca vuelve a comprimirse. Resumir un resumen es lo que
 * hace que estas aplicaciones olviden; aquí no se hace.
 */

/** Lo que se hace delante de gente ajena, entre pocos, o a solas con alguien. */
export type AlcanceHecho = 'publico' | 'reservado' | 'intimo';

/** Testigo sin nombre de un hecho público: la gente que estaba en la sala. */
export const MULTITUD = '__multitud__';

/**
 * Unidad atómica de memoria. Extraída del texto original, no de un resumen.
 */
export interface Hecho {
  id: string;
  historiaId: string;
  /** El turno del que se extrajo. Permite deshacerlo al rebobinar. */
  turnoOrigenId: string | null;
  /** "Kaede sabe que fuiste tú quien rompió la ventana." */
  texto: string;
  /**
   * La frase del pasaje, o de lo que escribió el lector, de la que sale el
   * hecho, tal como la rescató el validador. Null es «sin verificar»: los
   * hechos anteriores a F3 y los que el motor escribe solo (los objetos).
   */
  cita: string | null;
  /** 1-5. Sube si la historia demuestra que importaba. */
  importancia: number;
  /**
   * Los hechos anclados entran SIEMPRE en el contexto, sin pasar por ninguna
   * búsqueda: revelaciones capitales, promesas, muertes. Esto es lo que impide
   * que un detalle crucial se pierda porque una búsqueda tuvo mala suerte.
   */
  anclado: boolean;
  /**
   * Si un hecho posterior lo contradice, se apunta aquí en lugar de borrarlo.
   * Consolidar no es comprimir: nada se pierde por ser viejo.
   */
  superadoPor: string | null;
  /** Ids de personajes y lugares a los que se refiere. */
  entidades: string[];
  /**
   * Quién lo presenció. Un personaje no sabe lo que pasó donde no estaba,
   * por mucho que el motor lo tenga en memoria.
   */
  testigos: string[];
  /** Hasta dónde puede viajar. Solo hechos del jugador; nulo en los demás. */
  alcance: AlcanceHecho | null;
  /** La pasada de ecos ya lo miró. */
  ecosRevisado: boolean;
  creadoEn: string;
}

/** Una trama abierta. Es el mecanismo por el que el mundo avanza sin el jugador. */
export interface Hilo {
  id: string;
  historiaId: string;
  titulo: string;
  descripcion: string;
  /** Ids de los personajes implicados. */
  participantes: string[];
  /**
   * `abierto`: activo y empujando.
   * `latente`: existe pero no reclama espacio todavía.
   * `cerrado`: resuelto.
   */
  estado: 'abierto' | 'latente' | 'cerrado';
  /** Qué pasaría a continuación si nadie lo impide. */
  siguientePaso: string;
  /**
   * 0-10. Crece sola con el tiempo narrativo: un hilo ignorado se vuelve más
   * insistente, hasta que reclama la escena.
   */
  urgencia: number;
  /** Índice del turno en que avanzó por última vez. */
  ultimoAvance: number;
  /** Id del hecho que lo cerró (F10), o null si no se cerró por un hecho. */
  cerradoPor: string | null;
}

/**
 * La clase de un vínculo. Es el muro de la guardia de menores: 'romantico' con
 * un menor implicado se rechaza en código (engine/menores.ts). El CHECK de
 * `relacion.tipo` en schema.sql repite esta lista, y una prueba lo comprueba.
 */
export const TIPOS_VINCULO = ['amistad', 'rivalidad', 'familia', 'profesional', 'romantico', 'otro'] as const;
export type TipoVinculo = (typeof TIPOS_VINCULO)[number];

/** El vínculo entre dos personajes, o entre un personaje y el jugador. */
export interface Relacion {
  id: string;
  historiaId: string;
  deId: string;
  /** Id de personaje, o la constante `JUGADOR`. */
  aId: string;
  /**
   * Qué clase de vínculo es. Lo dice el modelo, o el mundo en los sembrados.
   * El motor rechaza 'romantico' si hay un menor implicado (engine/menores.ts).
   */
  tipo: TipoVinculo;
  /** "rivalidad respetuosa", "deuda no saldada", "afecto que ninguno admite" */
  naturaleza: string;
  /** 0-100: cuánto te aprecia o pesa este vínculo. */
  intensidad: number;
  /** Qué ha pasado últimamente entre ellos. */
  notaReciente: string;
  /** Índice del turno del último movimiento. Pinta el triángulo de la ficha. */
  ultimoCambio: number | null;
  ultimaDireccion: 'sube' | 'baja' | null;
  /**
   * Si el jugador ha podido verlo: se movió en una escena con él delante.
   * Solo cuenta para vínculos entre personajes; en la relación contigo da igual.
   */
  observada: boolean;
  /**
   * La fila la creó solo un rumor: quien la tiene nunca ha tratado con el
   * protagonista en escena. La ficha propia no la enseña hasta que algo en
   * escena la toca.
   */
  porRumor: boolean;
}

/** Marcador del jugador en las relaciones y en las listas de testigos. */
export const JUGADOR = '__jugador__';

/**
 * Un suceso que marcó a un personaje.
 *
 * `consolidado: false` es una grieta: el personaje duda y se contradice, pero
 * el cambio aún no ha cuajado. Solo un suceso posterior sobre el mismo rasgo lo
 * consolida. Un personaje que cambia de personalidad cada escena no evoluciona,
 * es una veleta.
 */
export interface SucesoFormativo {
  id: string;
  personajeId: string;
  historiaId: string;
  turnoId: string;
  /** Qué pasó, desde fuera. */
  suceso: string;
  /** Cómo le afectó, por dentro. */
  efectoInterno: string;
  /** Qué rasgo tocó. */
  rasgo: string;
  direccion: 'sube' | 'baja';
  consolidado: boolean;
  creadoEn: string;
}
