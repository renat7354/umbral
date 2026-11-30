/**
 * El proveedor simulado.
 *
 * Sirve para dos cosas distintas y ambas importantes:
 *
 * - **Pruebas**: se le guionan respuestas exactas, así que el motor entero se
 *   puede probar de punta a punta sin red, sin coste y de forma determinista.
 * - **Demo sin clave**: si nadie le guiona nada, tira de los ganchos que le
 *   pasa el servidor para producir una decisión de Director razonable y prosa
 *   de relleno. La mecánica (reparto, memoria, rebobinado) se puede explorar
 *   entera; lo único que falta es la buena escritura.
 */

import type { ZodType } from 'zod';
import {
  ErrorDeModelo,
  type FragmentoStream,
  type OpcionesJson,
  type OpcionesStream,
  type ProveedorModelo,
  type ResultadoJson,
  type Uso,
  USO_CERO,
} from './provider.js';

export interface OpcionesSimulado {
  /** Cola de respuestas JSON. Se consumen en orden. */
  guionJson?: unknown[];
  /** Cola de textos. Se consumen en orden. */
  guionTexto?: string[];
  /** Qué devolver cuando la cola de JSON se agota. */
  alGenerarJson?: (opciones: OpcionesJson<unknown>) => unknown;
  /** Qué narrar cuando la cola de textos se agota. */
  alGenerarTexto?: (opciones: OpcionesStream) => string;
  /**
   * Qué devolver cuando se pide una ficha de personaje. Tiene carril propio,
   * fuera de la cola, por lo mismo que las sugerencias: la generación corre en
   * paralelo con el extractor y se llevaría por delante lo que la prueba
   * encoló para él.
   */
  alGenerarFicha?: (opciones: OpcionesJson<unknown>) => unknown;
  /** Qué proponer en la pasada de ecos. También fuera de la cola. */
  alProponerEcos?: (opciones: OpcionesJson<unknown>) => unknown;
  /** Qué proponer en el árbitro (F8). Sin esto: `{ intento: null }`. */
  alArbitrar?: (opciones: OpcionesJson<unknown>) => unknown;
  /** El juez de la puerta: por defecto confirma el rechazo ('decide'), como la puerta sin juez. */
  alJuzgarPuerta?: (opciones: OpcionesJson<unknown>) => unknown;
  /** Qué elegir en el reparto (F8b). Sin esto: nadie del elenco y nadie nuevo. */
  alRepartir?: (opciones: OpcionesJson<unknown>) => unknown;
  /** Qué juzgar en la pasada de lo resuelto (F10). Sin esto: las tres listas vacías. */
  alResolver?: (opciones: OpcionesJson<unknown>) => unknown;
  /** Caracteres de un fragmento `pensamiento` que se emite antes del texto (F9). */
  pensamientoSimulado?: number;
}

/** Una ficha sin nada: el generador la rellena con valores neutros. */
const FICHA_NEUTRA = {
  titulo: '',
  afiliacion: '',
  estado: 'sin heridas',
  talentos: [],
  atributos: [],
  habilidades: [],
  objetos: [],
  dinero: 0,
  relacionContigo: null,
};

/** Uso ficticio, proporcional al tamaño real, para que los contadores no mientan del todo. */
function usoEstimado(entrada: string, salida: string): Uso {
  return {
    entrada: Math.ceil(entrada.length / 4),
    salida: Math.ceil(salida.length / 4),
    cacheados: 0,
    escrituraCache: 0,
  };
}

export class ProveedorSimulado implements ProveedorModelo {
  readonly nombre = 'simulado';
  readonly esReal = false;

  private colaJson: unknown[];
  private colaTexto: string[];

  /** Cuántos fragmentos del stream se han entregado. Para comprobar que un corte detiene el flujo. */
  fragmentosPedidos = 0;

  constructor(private readonly opciones: OpcionesSimulado = {}) {
    this.colaJson = [...(opciones.guionJson ?? [])];
    this.colaTexto = [...(opciones.guionTexto ?? [])];
  }

  /** Para que una prueba pueda encolar la siguiente respuesta a mitad de camino. */
  encolarJson(...valores: unknown[]): void {
    this.colaJson.push(...valores);
  }

  encolarTexto(...textos: string[]): void {
    this.colaTexto.push(...textos);
  }

  async generarJson<T>(opciones: OpcionesJson<T>): Promise<ResultadoJson<T>> {
    if (opciones.nombreHerramienta === 'generar_ficha') {
      const valor = this.opciones.alGenerarFicha
        ? this.opciones.alGenerarFicha(opciones as OpcionesJson<unknown>)
        : FICHA_NEUTRA;
      return {
        valor: (opciones.esquema as ZodType<T>).parse(valor),
        uso: usoEstimado(opciones.usuario, ''),
        reintentos: 0,
        modelo: 'simulado',
      };
    }

    // El árbitro (F8) no toca la cola: por defecto no propone ninguna tirada.
    if (opciones.etiqueta?.paso === 'arbitro') {
      const valor = this.opciones.alArbitrar
        ? this.opciones.alArbitrar(opciones as OpcionesJson<unknown>)
        : { intento: null };
      return {
        valor: (opciones.esquema as ZodType<T>).parse(valor),
        uso: usoEstimado(opciones.usuario, ''),
        reintentos: 0,
        modelo: 'simulado',
      };
    }

    // El juez de la puerta tampoco toca la cola: por defecto confirma el rechazo.
    if (opciones.etiqueta?.paso === 'puerta') {
      const valor = this.opciones.alJuzgarPuerta
        ? this.opciones.alJuzgarPuerta(opciones as OpcionesJson<unknown>)
        : { razon: '', veredicto: 'decide' };
      return {
        valor: (opciones.esquema as ZodType<T>).parse(valor),
        uso: usoEstimado(opciones.usuario, ''),
        reintentos: 0,
        modelo: 'simulado',
      };
    }

    // El reparto (F8b) tampoco toca la cola: por defecto no elige a nadie.
    if (opciones.etiqueta?.paso === 'reparto') {
      const valor = this.opciones.alRepartir
        ? this.opciones.alRepartir(opciones as OpcionesJson<unknown>)
        : { eleccion: { existenteId: null, nuevo: null, motivo: '', papelRomantico: false } };
      return {
        valor: (opciones.esquema as ZodType<T>).parse(valor),
        uso: usoEstimado(opciones.usuario, ''),
        reintentos: 0,
        modelo: 'simulado',
      };
    }

    // La pasada de lo resuelto (F10) tampoco toca la cola: por defecto no resuelve nada.
    if (opciones.etiqueta?.paso === 'resuelto') {
      const valor = this.opciones.alResolver
        ? this.opciones.alResolver(opciones as OpcionesJson<unknown>)
        : { superados: [], efectos: [], hilosQueSeCierran: [] };
      return {
        valor: (opciones.esquema as ZodType<T>).parse(valor),
        uso: usoEstimado(opciones.usuario, ''),
        reintentos: 0,
        modelo: 'simulado',
      };
    }

    if (opciones.nombreHerramienta === 'proponer_ecos') {
      const valor = this.opciones.alProponerEcos
        ? this.opciones.alProponerEcos(opciones as OpcionesJson<unknown>)
        : { ecos: [] };
      return {
        valor: (opciones.esquema as ZodType<T>).parse(valor),
        uso: usoEstimado(opciones.usuario, ''),
        reintentos: 0,
        modelo: 'simulado',
      };
    }

    /*
     * El carril rápido tiene su propia respuesta y NO toca la cola.
     *
     * Las sugerencias corren en paralelo con el extractor, así que si comieran
     * de la misma cola se llevarían por delante lo que la prueba encoló para
     * el turno siguiente —y el fallo aparecería tres turnos más tarde, en otro
     * sitio y sin relación aparente—.
     */
    if (opciones.modelo === 'rapido') {
      return {
        valor: (opciones.esquema as ZodType<T>).parse({
          sugerencias: ['Preguntar por lo que acaba de pasar', 'Callar y mirar', 'Marcharte'],
        }),
        uso: usoEstimado(opciones.usuario, ''),
        reintentos: 0,
        modelo: 'simulado',
      };
    }

    const crudo = this.colaJson.length > 0
      ? this.colaJson.shift()
      : this.opciones.alGenerarJson?.(opciones as OpcionesJson<unknown>);

    if (crudo === undefined) {
      throw new ErrorDeModelo(
        'El proveedor simulado se quedó sin respuestas guionadas y no tiene gancho de reserva',
      );
    }

    const validado = (opciones.esquema as ZodType<T>).safeParse(crudo);
    if (!validado.success) {
      throw new ErrorDeModelo(
        `La respuesta guionada no valida contra el esquema: ${validado.error.message}`,
      );
    }

    return {
      valor: validado.data,
      uso: usoEstimado(opciones.usuario, JSON.stringify(crudo)),
      reintentos: 0,
      modelo: 'simulado',
    };
  }

  async *generarStream(opciones: OpcionesStream): AsyncIterable<FragmentoStream> {
    const texto = this.colaTexto.length > 0
      ? (this.colaTexto.shift() as string)
      : (this.opciones.alGenerarTexto?.(opciones) ?? TEXTO_POR_DEFECTO);

    // Trocear por palabras imita el streaming real lo bastante como para que la
    // interfaz se pueda probar sin tener que inventar nada aparte.
    const trozos = texto.match(/\S+\s*/g) ?? [texto];
    this.fragmentosPedidos++;
    yield {
      tipo: 'inicio',
      uso: { ...USO_CERO, entrada: Math.ceil(opciones.usuario.length / 4) },
      modelo: 'simulado',
    };
    if (this.opciones.pensamientoSimulado) {
      this.fragmentosPedidos++;
      yield { tipo: 'pensamiento', caracteres: this.opciones.pensamientoSimulado };
    }
    for (const trozo of trozos) {
      this.fragmentosPedidos++;
      yield { tipo: 'texto', texto: trozo };
    }
    this.fragmentosPedidos++;
    yield { tipo: 'fin', uso: usoEstimado(opciones.usuario, texto), modelo: 'simulado' };
  }
}

const TEXTO_POR_DEFECTO =
  'El vagón se mueve bajo tus pies con ese vaivén que ya no distingues del pulso. ' +
  'Nadie dice nada, y el silencio tiene la textura de lo que se calla a propósito.';
