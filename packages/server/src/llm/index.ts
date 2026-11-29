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
export { ConRegistro } from './con-registro.js';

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
    // Un `intento` ya dado (la repetición del Director lleva 2) se respeta: se cuenta desde ahí.
    const base = opciones.etiqueta?.intento ?? 1;
    for (let intento = 0; intento < this.intentos; intento++) {
      try {
        const resultado = await this.interno.generarJson({
          ...opciones,
          etiqueta: { paso: 'otro', ...opciones.etiqueta, intento: base + intento },
        });
        return { ...resultado, reintentos: intento };
      } catch (error) {
        ultimoError = error;
      }
    }
    const ultimo = ultimoError instanceof ErrorDeModelo ? ultimoError : null;
    throw new ErrorDeModelo(
      `El modelo no devolvió una estructura válida tras ${this.intentos} intentos`,
      ultimoError,
      { ...(ultimo?.uso ? { uso: ultimo.uso } : {}), ...(ultimo?.modelo ? { modelo: ultimo.modelo } : {}) },
    );
  }

  generarStream(opciones: OpcionesStream): AsyncIterable<FragmentoStream> {
    return this.interno.generarStream(opciones);
  }
}
