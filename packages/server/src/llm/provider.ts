/**
 * La frontera con el modelo.
 *
 * Todo el motor habla con el modelo únicamente a través de esta interfaz. Es lo
 * que permite (a) probar el motor entero sin clave y de forma determinista, y
 * (b) cambiar de proveedor escribiendo una implementación nueva en vez de tocar
 * el Director y el Narrador.
 */

import type { ZodType } from 'zod';

export interface Uso {
  entrada: number;
  salida: number;
  /** Tokens servidos desde la caché de prompts: la palanca principal de coste. */
  cacheados: number;
  /** Tokens escritos en la caché. Se cobran al 125 % de la entrada. */
  escrituraCache: number;
}

/** Tokens de salida estimados a partir de los caracteres (cuando el stream se corta y no llega el uso final). */
export function estimarSalida(caracteres: number): number {
  return Math.ceil(caracteres / 4);
}

export const USO_CERO: Uso = { entrada: 0, salida: 0, cacheados: 0, escrituraCache: 0 };

export const PASOS_LLAMADA = [
  'director', 'narrador', 'extractor', 'sugerencias', 'fichas', 'rumores', 'arbitro', 'reparto', 'resuelto', 'puerta', 'retrato', 'otro',
] as const;
export type PasoLlamada = (typeof PASOS_LLAMADA)[number];

export interface EtiquetaLlamada {
  paso: PasoLlamada;
  historiaId?: string;
  turnoId?: string;
  /** true en las llamadas de la repetición de la extracción. */
  repeticion?: boolean;
  /** Lo rellena `ConReintentos`: 1 en el primer intento. */
  intento?: number;
}

export interface OpcionesJson<T> {
  sistema: string;
  usuario: string;
  esquema: ZodType<T>;
  /**
   * Contenido estable del prompt (biblia del mundo, reglas, reseñas del
   * elenco). Va marcado para cachear: se reenvía cada turno pero apenas cuesta.
   */
  bloqueCacheado?: string;
  /** Nombre de la herramienta que el modelo debe rellenar. Ayuda a guiarlo. */
  nombreHerramienta?: string;
  descripcionHerramienta?: string;
  maxTokens?: number;
  /**
   * Qué modelo usar. 'director' es el de razonar; 'rapido' es para tareas
   * pequeñas del post-proceso —las sugerencias— donde pagar el modelo grande
   * no compra nada.
   */
  modelo?: 'director' | 'rapido';
  etiqueta?: EtiquetaLlamada;
}

export interface OpcionesStream {
  sistema: string;
  usuario: string;
  bloqueCacheado?: string;
  maxTokens?: number;
  /** Arranca la respuesta del modelo con este texto, para fijar el registro. */
  prefijoRespuesta?: string;
  etiqueta?: EtiquetaLlamada;
}

export type FragmentoStream =
  | { tipo: 'inicio'; uso: Uso; modelo: string }
  | { tipo: 'texto'; texto: string }
  /** Un trozo de razonamiento: no se muestra, pero cuenta para el coste. */
  | { tipo: 'pensamiento'; caracteres: number }
  | { tipo: 'fin'; uso: Uso; modelo: string };

export interface ResultadoJson<T> {
  valor: T;
  uso: Uso;
  /** Cuántos reintentos hicieron falta. 0 significa que salió a la primera. */
  reintentos: number;
  /** El modelo que respondió, para el registro de llamadas. */
  modelo: string;
}

export interface ProveedorModelo {
  readonly nombre: string;
  /** ¿Escribe prosa de verdad, o es el de relleno? La interfaz lo avisa. */
  readonly esReal: boolean;
  generarJson<T>(opciones: OpcionesJson<T>): Promise<ResultadoJson<T>>;
  generarStream(opciones: OpcionesStream): AsyncIterable<FragmentoStream>;
}

export class ErrorDeModelo extends Error {
  readonly uso?: Uso;
  readonly modelo?: string;
  constructor(
    mensaje: string,
    readonly causa?: unknown,
    extra: { uso?: Uso; modelo?: string } = {},
  ) {
    super(mensaje);
    this.name = 'ErrorDeModelo';
    if (extra.uso) this.uso = extra.uso;
    if (extra.modelo) this.modelo = extra.modelo;
  }
}
