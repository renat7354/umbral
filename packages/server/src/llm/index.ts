import type { Config } from '../config.js';
import { ProveedorAnthropic } from './anthropic.js';
import { ProveedorSimulado, type OpcionesSimulado } from './simulado.js';
import {
  ErrorDeModelo,
  type FragmentoStream,
  type OpcionesJson,
  type OpcionesStream,
  type ProveedorModelo,
  type ResultadoJson,
} from './provider.js';

export * from './provider.js';
export { ProveedorAnthropic } from './anthropic.js';
export { ProveedorSimulado } from './simulado.js';

/**
 * Reintenta la generación de JSON.
 *
 * El Director devuelve una estructura, y una estructura puede salir mal: el
 * modelo se corta, o inventa un campo. Un reintento arregla casi todos esos
 * casos. Lo que NO hace este envoltorio es reintentar el stream de prosa: si el
 * Narrador falla a mitad de escena, el jugador ya está leyendo y reintentar
 * produciría un texto duplicado.
 */
export class ConReintentos implements ProveedorModelo {
  readonly nombre: string;
  readonly esReal: boolean;

  constructor(
    private readonly interno: ProveedorModelo,
    private readonly intentos = 2,
  ) {
    this.nombre = interno.nombre;
    this.esReal = interno.esReal;
  }

  async generarJson<T>(opciones: OpcionesJson<T>): Promise<ResultadoJson<T>> {
    let ultimoError: unknown;
    for (let intento = 0; intento < this.intentos; intento++) {
      try {
        const resultado = await this.interno.generarJson(opciones);
        return { ...resultado, reintentos: intento };
      } catch (error) {
        ultimoError = error;
      }
    }
    throw new ErrorDeModelo(
      `El modelo no devolvió una estructura válida tras ${this.intentos} intentos`,
      ultimoError,
    );
  }

  generarStream(opciones: OpcionesStream): AsyncIterable<FragmentoStream> {
    return this.interno.generarStream(opciones);
  }
}

export function crearProveedor(
  config: Config,
  opcionesSimulado?: OpcionesSimulado,
): ProveedorModelo {
  if (config.proveedorModelo === 'anthropic') {
    return new ConReintentos(
      new ProveedorAnthropic({
        apiKey: config.anthropicApiKey,
        modeloNarrador: config.modeloNarrador,
        modeloDirector: config.modeloDirector,
      }),
    );
  }
  return new ConReintentos(new ProveedorSimulado(opcionesSimulado));
}
