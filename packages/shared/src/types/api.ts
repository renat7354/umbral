/** Contratos de la API entre el servidor y el lector. */

import type { DecisionDelJugador } from './director.js';
import type { Hecho, Hilo } from './memoria.js';
import type { Escena, Historia, TurnoDelJugador } from './historia.js';
import type { EstiloVisual, Personaje, ProtagonistaMenorDelMundo, Rasgo } from './mundo.js';

/** Lo que muestra la biblioteca de portada. */
export interface MundoResumen {
  id: string;
  nombre: string;
  premisa: string;
  tono: string;
  estiloVisual: EstiloVisual;
  ejemploJugador: { nombre: string; descripcion: string };
  /** Con 'libre', el formulario pregunta si el personaje es mayor de edad. */
  protagonista: { menor: ProtagonistaMenorDelMundo };
  totalPersonajes: number;
  historiasAbiertas: number;
}

export interface HistoriaResumen {
  id: string;
  mundoId: string;
  mundoNombre: string;
  titulo: string;
  nombreJugador: string;
  relojMinuto: number;
  clima: string;
  /** La cabecera ya formateada, para la tarjeta: "D3 · Jueves 9 de abril · 15:20". */
  momento: string;
  totalTurnos: number;
  ultimoFragmento: string;
  creadaEn: string;
}

export interface CrearHistoriaPeticion {
  mundoId: string;
  titulo?: string;
  nombreJugador: string;
  descripcionJugador: string;
  /**
   * La respuesta a «¿Tu personaje es mayor de edad?». Solo cuenta si el mundo
   * es 'libre'; en los demás manda el mundo. El servidor la invierte.
   */
  protagonistaAdulto?: boolean;
}

/** Un personaje tal y como lo pinta el panel de escena. */
export interface PersonajeEnEscena {
  id: string;
  nombre: string;
  resena: string;
  ubicacion: string | null;
  situacionActual: string;
  /** Por qué está aquí, según el Director. Alimenta la pantalla del "porqué". */
  motivo: string;
  retrato: RetratoEnLector | null;
}

/**
 * El retrato que se pinta: la variante vigente y si hay imagen (la variante o
 * la base). Null: sin retratos (el mundo no tiene, es menor o no se puede servir).
 */
export interface RetratoEnLector {
  variante: string;
  hay: boolean;
}

/** El estado completo que necesita el lector para pintarse. */
export interface HistoriaCompleta {
  historia: Historia;
  mundo: { id: string; nombre: string; premisa: string; estiloVisual: EstiloVisual };
  /** La rama activa, de la raíz a la hoja. */
  rama: TurnoDelJugador[];
  enEscena: PersonajeEnEscena[];
  hilos: Hilo[];
  /**
   * Las variantes hermanas de cada turno, para poder hojearlas.
   *
   * Hacen falta los identificadores, no solo el recuento: con un "2 de 2" el
   * lector sabe que existe otra versión y no tiene forma de ir a ella.
   */
  variantes: Record<string, { total: number; posicion: number; ids: string[] }>;
  /** Las escenas de la partida, en orden. La última abierta es la actual. */
  escenas: Escena[];
  /**
   * La cabecera ya formateada de cada turno, indexada por su id.
   *
   * Se calcula en el servidor y no en el lector porque el formateo necesita el
   * calendario del mundo, y mandarlo entero al navegador para que repita la
   * aritmética es duplicar la única fuente de verdad del reloj.
   */
  momentos: Record<string, string>;
  /**
   * La línea de cada pasaje: cuándo empieza (día, fecha y hora, sin clima),
   * dónde, y las fechas conocidas de hoy o mañana (solo al abrir escena o al
   * empezar un día). Falta en los turnos sin minuto conocido.
   */
  cabeceras: Record<string, { momento: string; lugar: string; avisos: string[] }>;
  /**
   * Las fechas que el jugador conoce: las públicas del mundo y las de su
   * partida. Las secretas no viajan nunca.
   */
  calendario: {
    id: string;
    titulo: string;
    cuando: string;
    origen: 'mundo' | 'partida';
    pasada: boolean;
  }[];
  /**
   * El reloj vivo, ahora mismo.
   *
   * No es lo mismo que `momentos` del último turno: esos son el minuto en que
   * empezó cada escena, que es lo que la cabecera necesita. Dentro de una
   * escena la cabecera no vuelve a salir, así que la hora que corre tiene que
   * verse en alguna parte, y esa parte es el panel.
   */
  momentoActual: string;
  /** Algo tuyo cambió en el último turno: enciende el punto de la pestaña. */
  registroNovedad: boolean;
  /** Te llegó un eco en el último turno: enciende el punto de la pestaña. */
  ecosNovedad: boolean;
  /** Cómo llama este mundo a los rumores: título de la pestaña. */
  tituloEcos: string;
  /**
   * De id (o alias `px-…`, si no está presentado) a lo que el jugador puede
   * leer: su nombre, o su epíteto. Lo añade el servidor al velar la respuesta.
   */
  etiquetas?: Record<string, string>;
}

/** Un eco que ya te ha llegado, tal y como lo ve el jugador. */
export interface EcoVisible {
  id: string;
  medio: string;
  /** Nombre de quien lo cuenta, o null si es "se comenta". */
  quien: string | null;
  version: string;
  /** El jugador sabe lo que hizo: si la versión no es fiel, se marca. */
  falsa: boolean;
  /** "D3 · 15:20" del turno en que te llegó. */
  cuando: string;
}

/** Hacia dónde se movió algo hace poco. Pinta el triángulo; null si nada. */
export type Cambio = 'sube' | 'baja' | null;

/** Una fila del registro tal y como la ve el jugador. */
export interface LineaRegistro {
  nombre: string;
  /** "C-" exacta, "C" aproximada. */
  letra: string;
  /** La cifra solo en la ficha propia. */
  valor: number | null;
  aproximada: boolean;
  /** Por qué se movió, o cómo lo sabe el jugador. */
  motivo: string | null;
  cambio: Cambio;
}

export interface RelacionVisible {
  personajeId: string;
  nombre: string;
  /** "Confianza". El nivel en que cae la intensidad. */
  nivel: string;
  intensidad: number;
  naturaleza: string;
  motivo: string | null;
  cambio: Cambio;
}

/**
 * Una tirada tal y como la ve el jugador: la clave, contra quién o qué (con la
 * letra o la dificultad en palabras), el resultado y el coste en palabras.
 * Nunca los dados, el modificador ni el valor.
 */
export interface TiradaVisible {
  turnoId: string;
  /** "D3 · 15:20" del turno en que se tiró. */
  momento: string;
  /** "Maná". */
  clave: string;
  /** "la archimaga (B)" o "la puerta de la cripta (difícil)". */
  contra: string;
  /** "éxito", "éxito con coste" o "fallo". */
  resultado: string;
  coste: string | null;
}

/**
 * El registro que ve el jugador.
 *
 * El propio, exacto. El ajeno, filtrado en el servidor según lo que sabe de
 * esa persona: lo que no se manda no se puede pintar por error.
 */
export interface RegistroVisible {
  propio: boolean;
  titulo: string;
  afiliacion: string;
  rango: string | null;
  estado: string;
  /** Para conocimiento bajo: "Claramente por encima de ti". */
  impresion: string | null;
  talentos: { nombre: string; valor: number }[] | null;
  atributos: LineaRegistro[] | null;
  /** "De los 6 con ficha, solo 2 te superan en Control." Solo en la propia. */
  ranking: string | null;
  habilidades: LineaRegistro[];
  llevas: string[];
  /** En la propia: cómo te ve cada uno. */
  relaciones: RelacionVisible[];
  /** En la ajena: cómo te ve esa persona, sin cifra. */
  contigo: { nivel: string; naturaleza: string; cambio: Cambio } | null;
  /** Las tiradas de la rama activa, de la más reciente a la más antigua. Solo en la propia. */
  tiradas: TiradaVisible[];
}

/**
 * Ficha de personaje con su arco: quién era, qué lo marcó, quién es.
 *
 * Ojo con lo que se manda aquí: el expediente completo contiene los secretos
 * que el personaje NO ha contado todavía, y enseñárselos al jugador revienta
 * los misterios del mundo en el primer turno. Solo viaja lo que el jugador
 * podría saber.
 */
export interface FichaPersonaje {
  personaje: Personaje;
  rasgos: Rasgo[];
  /** Hechos que el jugador presenció sobre esta persona. */
  loQueSabes: { texto: string; anclado: boolean }[];
  arco: {
    turnoIndice: number;
    suceso: string;
    efectoInterno: string;
    rasgo: string;
    consolidado: boolean;
  }[];
  apariciones: number;
  /** Lo que el jugador puede ver del registro de esta persona. Nulo si aún no tiene ficha. */
  registro: RegistroVisible | null;
  /**
   * Lo que sabes de sus vínculos con otros: solo lo que has visto, o lo que
   * sabría quien lo conoce bien. Sin cifras.
   */
  vinculos: { nombre: string; nivel: string; naturaleza: string; cambio: Cambio }[];
  retrato: RetratoEnLector | null;
}

export interface PeticionTurno {
  entradaJugador: string;
}

export interface PeticionRebobinar {
  /** La nota del "así no". Opcional: sin ella es un simple "otra vez". */
  nota?: string;
}

/** Eventos del stream SSE mientras se genera un turno. */
export type EventoTurno =
  | { tipo: 'pensando'; fase: 'director' | 'narrador' }
  | { tipo: 'decision'; decision: DecisionDelJugador }
  | { tipo: 'fragmento'; texto: string }
  | { tipo: 'aviso_motor'; texto: string }
  | { tipo: 'fin'; turno: TurnoDelJugador }
  | { tipo: 'listo' }
  | { tipo: 'error'; mensaje: string };

export interface RespuestaMemoria {
  hechos: Hecho[];
  total: number;
}

export interface ResumenCostePaso {
  paso: string;
  llamadas: number;
  reintentos: number;
  repeticiones: number;
  entrada: number;
  salida: number;
  cacheLectura: number;
  cacheEscritura: number;
  usd: number | null;
  /** Lo que costaron las llamadas con intento > 1. */
  usdReintentos: number;
  /** Lo que costaron las repeticiones deliberadas. */
  usdRepeticiones: number;
}

export interface ResumenCoste {
  alcance: { historiaId: string | null; ultimosTurnos: number | null };
  turnos: number;
  porPaso: ResumenCostePaso[];
  totalUsd: number;
  mediaPorTurnoUsd: number | null;
  ventana: { desde: string; hasta: string; usd: number; llamadas: number } | null;
  hoyUsd: number;
  mesUsd: number;
  turnosDiariosCon50: number | null;
  memoriaPerdida: { n: number; pct: number };
  sinTerminar: { n: number; pct: number };
  modelosSinPrecio: string[];
}
