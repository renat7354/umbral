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

export const USO_CERO: Uso = { entrada: 0, salida: 0, cacheados: 0, escrituraCache: 0 };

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
}

export interface OpcionesStream {
  sistema: string;
  usuario: string;
  bloqueCacheado?: string;
  maxTokens?: number;
  /** Arranca la respuesta del modelo con este texto, para fijar el registro. */
  prefijoRespuesta?: string;
}

export type FragmentoStream =
  | { tipo: 'texto'; texto: string }
  | { tipo: 'fin'; uso: Uso };

export interface ResultadoJson<T> {
  valor: T;
  uso: Uso;
  /** Cuántos reintentos hicieron falta. 0 significa que salió a la primera. */
  reintentos: number;
}

export interface ProveedorModelo {
  readonly nombre: string;
  /** ¿Escribe prosa de verdad, o es el de relleno? La interfaz lo avisa. */
  readonly esReal: boolean;
  generarJson<T>(opciones: OpcionesJson<T>): Promise<ResultadoJson<T>>;
  generarStream(opciones: OpcionesStream): AsyncIterable<FragmentoStream>;
}

export class ErrorDeModelo extends Error {
  constructor(
    mensaje: string,
    readonly causa?: unknown,
  ) {
    super(mensaje);
    this.name = 'ErrorDeModelo';
  }
}
