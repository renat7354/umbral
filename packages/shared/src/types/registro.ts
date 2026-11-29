/**
 * El registro: la ficha de cada personaje dentro de una partida.
 *
 * Tres capas con tres velocidades: el TALENTO (1-10) es fijo; los ATRIBUTOS
 * (0-100) suben con esfuerzo; el RANGO no se guarda, se deriva. Todo vive por
 * partida: dos historias en el mismo mundo no comparten nada de esto.
 */

/** Un eje de atributo. Los define cada mundo: U.A. no se mide como un tren. */
export interface EjeAtributo {
  clave: string;
  nombre: string;
  descripcion: string;
}

/** Una letra y el valor máximo que cubre. Cada tramo se parte en -, nada y +. */
export interface BandaLetra {
  letra: string;
  hasta: number;
}

/**
 * Un nivel de relación: cómo te trata alguien según cuánto le importas.
 *
 * Miden cercanía, NUNCA romance. El romance vive en la `naturaleza` libre de
 * la relación y solo donde el mundo lo permite: si un nivel lo implicara,
 * entraría por la puerta de atrás en mundos donde está prohibido.
 */
export interface NivelRelacion {
  /** Valor máximo que cubre, 0-100. */
  hasta: number;
  nombre: string;
  /** Cómo se comporta contigo en este nivel. Lo lee el Narrador. */
  trato: string;
}

export const NIVELES_RELACION_POR_DEFECTO: NivelRelacion[] = [
  { hasta: 14, nombre: 'Enemistad', trato: 'Te desea mal. Si puede perjudicarte, lo hará; si no, te evita o te provoca.' },
  { hasta: 34, nombre: 'Recelo', trato: 'Desconfía de ti: respuestas cortas, guarda las distancias, se fija en lo que haces mal.' },
  { hasta: 54, nombre: 'Cordial', trato: 'Te trata con normalidad y educación, sin interés especial. No se abre.' },
  { hasta: 69, nombre: 'Simpatía', trato: 'Le caes bien: te busca la conversación, se ríe contigo, te da el beneficio de la duda.' },
  { hasta: 84, nombre: 'Confianza', trato: 'Te cuenta cosas que no cuenta a todos, te pide opinión y te defiende cuando no estás.' },
  { hasta: 100, nombre: 'Vínculo', trato: 'Eres de las personas que más le importan: arriesgaría algo por ti y tu opinión le pesa como pocas.' },
];

/** La clase de un obstáculo: de ella sale su letra con `sistema.tirada.clases`. */
export type ClaseObstaculo = 'facil' | 'normal' | 'dificil' | 'extremo';
export const CLASES_OBSTACULO: readonly ClaseObstaculo[] = ['facil', 'normal', 'dificil', 'extremo'];

/** Los números de la tirada de 2d6. Los pone el mundo; el motor los aplica. */
export interface TiradaMundo {
  /** Con `exito` o más, éxito; de `exitoConCoste` a `exito - 1`, éxito con coste; por debajo, fallo. */
  cortes: { exito: number; exitoConCoste: number };
  /** Cuánto pesa la diferencia de letras entre la clave y la oposición. */
  margen: number;
  /** Máximo de los factores que propone el árbitro, en valor absoluto. */
  topeFactores: number;
  /** Suelo del modificador de una táctica que anula la oposición. */
  sueloAnula: number;
  /** La letra de cada clase de obstáculo. */
  clases: Record<ClaseObstaculo, string>;
  /** Claves cuyo fallo contra un personaje daña la relación con él. */
  clavesSociales: string[];
}

/** Lo que deja una tirada que sale con coste: una condición sobre una o varias claves. */
export interface CosteCondicion {
  /** Una condición del catálogo (`sistema.condiciones`). */
  tipo: string;
  turnos: number;
  /** Las claves a las que resta mientras dura. */
  claves: string[];
  resta: number;
}

/** Una cosa del mundo que se resiste a ser abierta, cruzada o forzada. */
export interface ObstaculoMundo {
  id: string;
  nombre: string;
  lugar: string;
  clase: ClaseObstaculo;
}

/** Una condición del catálogo. `duracion` null: dura hasta que algo la quite. */
export interface CondicionMundo {
  tipo: string;
  duracion: number | null;
  resta: number;
  /** Los ejes a los que resta mientras dura (vacío: no resta a ninguno). */
  claves: string[];
}

export const TIRADA_POR_DEFECTO: TiradaMundo = {
  cortes: { exito: 10, exitoConCoste: 7 },
  margen: 5,
  topeFactores: 3,
  sueloAnula: -2,
  clases: { facil: 'E', normal: 'D', dificil: 'C', extremo: 'B' },
  clavesSociales: [],
};

export interface SistemaMundo {
  /** Los ejes. Cada personaje tiene un talento y un atributo por eje. */
  atributos: EjeAtributo[];
  bandas: BandaLetra[];
  /** El rango sale de la media de atributos, o del máximo si el mundo premia destacar. */
  rangos: { base: 'media' | 'maximo'; escalones: { nombre: string; umbral: number }[] };
  moneda: { nombre: string; simbolo: string };
  /**
   * Qué significa cada letra EN ESTE MUNDO. Lo lee el generador de fichas para
   * que un alumno de primero no salga con potencia de héroe profesional.
   */
  guiaDeEscala: string;
  /** Los niveles de relación, si el mundo los renombra. Si no, los de por defecto. */
  nivelesRelacion?: NivelRelacion[];
  /** La tirada de 2d6 (F8). El cargador y la lectura de la base rellenan lo que falte. */
  tirada: TiradaMundo;
  /** Qué cuesta un éxito con coste y un fallo, según la clave. Vacío: el motor usa el coste genérico. */
  costesPorClave: Record<string, { exitoConCoste: CosteCondicion; fallo: CosteCondicion }>;
  obstaculos: ObstaculoMundo[];
  /** El catálogo de condiciones que existen en el mundo. */
  condiciones: CondicionMundo[];
}

export const SISTEMA_POR_DEFECTO: SistemaMundo = {
  atributos: [
    { clave: 'cuerpo', nombre: 'Cuerpo', descripcion: 'Fuerza, aguante, salud.' },
    { clave: 'mente', nombre: 'Mente', descripcion: 'Conocimiento, cálculo, memoria.' },
    { clave: 'temple', nombre: 'Temple', descripcion: 'Sangre fría, voluntad.' },
    { clave: 'trato', nombre: 'Trato', descripcion: 'Leer y mover a la gente.' },
  ],
  bandas: [
    { letra: 'F', hasta: 20 },
    { letra: 'E', hasta: 35 },
    { letra: 'D', hasta: 50 },
    { letra: 'C', hasta: 65 },
    { letra: 'B', hasta: 78 },
    { letra: 'A', hasta: 89 },
    { letra: 'S', hasta: 97 },
    { letra: 'SS', hasta: 100 },
  ],
  rangos: {
    base: 'media',
    escalones: [
      { nombre: 'Novato', umbral: 0 },
      { nombre: 'Curtido', umbral: 35 },
      { nombre: 'Experto', umbral: 65 },
    ],
  },
  moneda: { nombre: 'monedas', simbolo: '' },
  guiaDeEscala:
    'F-E: alguien corriente o que empieza. D-C: un profesional competente. ' +
    'B-A: de los mejores en lo suyo. S-SS: leyendas.',
  tirada: TIRADA_POR_DEFECTO,
  costesPorClave: {},
  obstaculos: [],
  condiciones: [],
};

/** Un sistema guardado antes de F8 no trae los campos de la tirada: se le dan los de por defecto. */
export function conTiradaPorDefecto(sistema: SistemaMundo): SistemaMundo {
  return {
    ...sistema,
    tirada: { ...TIRADA_POR_DEFECTO, ...sistema.tirada },
    costesPorClave: sistema.costesPorClave ?? {},
    obstaculos: sistema.obstaculos ?? [],
    condiciones: sistema.condiciones ?? [],
  };
}

export interface CabeceraFicha {
  historiaId: string;
  personajeId: string;
  titulo: string;
  afiliacion: string;
  /** Etiqueta corta: entera, herida, agotada. */
  estado: string;
  dinero: number;
  /** 0-100: cuánto sabe el jugador de esta persona. */
  conocimiento: number;
  /** false: el estado es de antes de F10 y nadie lo ha verificado contra el texto. */
  estadoVerificado: boolean;
}

export interface Atributo {
  historiaId: string;
  personajeId: string;
  clave: string;
  valor: number;
  base: number;
  /** El último motivo por el que se movió, o cómo lo sabe el jugador. */
  evidencia: string;
  /** Índice del turno del último cambio; null si nunca se ha movido. */
  ultimoCambio: number | null;
}

export interface Talento {
  historiaId: string;
  personajeId: string;
  clave: string;
  valor: number;
}

export interface Habilidad {
  id: string;
  historiaId: string;
  personajeId: string;
  nombre: string;
  descripcion: string;
  valor: number;
  /** "cuatro años de kendo" */
  procedencia: string;
  adquiridaEnTurno: number;
  ultimoCambio: number | null;
}

export interface Objeto {
  id: string;
  historiaId: string;
  poseedorId: string;
  nombre: string;
  descripcion: string;
  cantidad: number;
  obtenidoEnTurno: number;
  /** Nulo mientras se tenga. */
  perdidoEnTurno: number | null;
}

export interface FichaCompleta {
  cabecera: CabeceraFicha;
  atributos: Atributo[];
  talentos: Talento[];
  habilidades: Habilidad[];
  /** Solo los que se tienen ahora. */
  objetos: Objeto[];
}
