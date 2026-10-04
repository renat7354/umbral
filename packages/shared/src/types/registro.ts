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
};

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
