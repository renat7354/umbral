/**
 * El proveedor real.
 *
 * Dos detalles importantes de coste y calidad:
 *
 * 1. El bloque estable (biblia del mundo, reglas, reseñas del elenco) va como
 *    primer bloque de `system` con `cache_control`. Se reenvía cada turno pero
 *    se sirve desde caché, que es lo que hace viable pasar todo el contexto del
 *    mundo por un modelo caro.
 *
 * 2. La salida del Director se obtiene con `messages.parse` y `zodOutputFormat`,
 *    de modo que el modelo devuelve algo que ya valida contra el esquema en vez
 *    de JSON que luego hay que rezar para poder parsear.
 */

import Anthropic from '@anthropic-ai/sdk';
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';
import {
  ErrorDeModelo,
  type FragmentoStream,
  type OpcionesJson,
  type OpcionesStream,
  type ProveedorModelo,
  type ResultadoJson,
  type Uso,
} from './provider.js';

type Esfuerzo = 'low' | 'medium' | 'high' | 'xhigh' | 'max';

export interface OpcionesAnthropic {
  apiKey: string;
  modeloNarrador: string;
  modeloDirector: string;
  /** El Director razona sobre reparto y memoria: le viene bien pensar. */
  esfuerzoDirector?: Esfuerzo;
  /** El Narrador escribe. Pensar de más le añade coste sin mejorar la prosa. */
  esfuerzoNarrador?: Esfuerzo;
  /** Para tareas pequeñas del post-proceso. Por defecto, el del Director. */
  modeloRapido?: string;
}

interface UsoCrudo {
  input_tokens?: number;
  output_tokens?: number;
  cache_creation_input_tokens?: number | null;
  cache_read_input_tokens?: number | null;
}

export function aUso(crudo: UsoCrudo | undefined): Uso {
  return {
    entrada: crudo?.input_tokens ?? 0,
    salida: crudo?.output_tokens ?? 0,
    cacheados: crudo?.cache_read_input_tokens ?? 0,
    escrituraCache: crudo?.cache_creation_input_tokens ?? 0,
  };
}

export class ProveedorAnthropic implements ProveedorModelo {
  readonly nombre = 'anthropic';
  readonly esReal = true;

  private readonly cliente: Anthropic;

  constructor(private readonly opciones: OpcionesAnthropic) {
    this.cliente = new Anthropic({ apiKey: opciones.apiKey });
  }

  /**
   * `system` como array de bloques: el estable primero y marcado para cachear,
   * el volátil después. El orden importa — la caché es un prefijo, así que
   * cualquier byte que cambie por delante la invalida entera.
   */
  private construirSistema(sistema: string, bloqueCacheado?: string) {
    const bloques: Anthropic.TextBlockParam[] = [];
    if (bloqueCacheado) {
      bloques.push({
        type: 'text',
        text: bloqueCacheado,
        cache_control: { type: 'ephemeral' },
      });
    }
    bloques.push({ type: 'text', text: sistema });
    return bloques;
  }

  async generarJson<T>(opciones: OpcionesJson<T>): Promise<ResultadoJson<T>> {
    try {
      const respuesta = await this.cliente.messages.parse({
        model:
          opciones.modelo === 'rapido'
            ? (this.opciones.modeloRapido ?? this.opciones.modeloDirector)
            : this.opciones.modeloDirector,
        max_tokens: opciones.maxTokens ?? 8000,
        system: this.construirSistema(opciones.sistema, opciones.bloqueCacheado),
        messages: [{ role: 'user', content: opciones.usuario }],
        /*
         * Esfuerzo bajo a propósito.
         *
         * Medido: con esfuerzo medio el Director tardaba 24 s, y como su
         * pasada va ANTES de que el Narrador empiece a escribir, esos 24 s son
         * pantalla en blanco para el lector. Su trabajo es seleccionar y
         * repartir sobre información que ya se le da masticada, no razonar en
         * profundidad, así que es justo donde el esfuerzo alto menos aporta y
         * más cuesta.
         */
        /*
         * `effort` solo en el carril del Director.
         *
         * Los modelos pequeños del carril rápido NO admiten el parámetro y la
         * API responde 400. Como la llamada de sugerencias se traga sus
         * propios errores para no tumbar el turno, el fallo era invisible: no
         * salían sugerencias y no aparecía nada en el registro.
         */
        output_config:
          opciones.modelo === 'rapido'
            ? { format: zodOutputFormat(opciones.esquema as never) }
            : {
                format: zodOutputFormat(opciones.esquema as never),
                effort: this.opciones.esfuerzoDirector ?? 'low',
              },
      });

      if (respuesta.stop_reason === 'refusal') {
        throw new ErrorDeModelo(
          `El modelo declinó la petición del Director (${respuesta.stop_details?.category ?? 'sin categoría'})`,
        );
      }

      const valor = respuesta.parsed_output as T | null;
      if (valor === null || valor === undefined) {
        throw new ErrorDeModelo('El Director no devolvió una decisión válida');
      }

      return { valor, uso: aUso(respuesta.usage), reintentos: 0, modelo: respuesta.model };
    } catch (error) {
      if (error instanceof ErrorDeModelo) throw error;
      throw new ErrorDeModelo(mensajeDeError(error), error);
    }
  }

  async *generarStream(opciones: OpcionesStream): AsyncIterable<FragmentoStream> {
    let stream;
    try {
      stream = this.cliente.messages.stream({
        model: this.opciones.modeloNarrador,
        max_tokens: opciones.maxTokens ?? 4000,
        system: this.construirSistema(opciones.sistema, opciones.bloqueCacheado),
        messages: [{ role: 'user', content: opciones.usuario }],
        output_config: { effort: this.opciones.esfuerzoNarrador ?? 'medium' },
      });
    } catch (error) {
      throw new ErrorDeModelo(mensajeDeError(error), error);
    }

    try {
      for await (const evento of stream) {
        if (evento.type === 'message_start') {
          yield { tipo: 'inicio', uso: aUso(evento.message.usage), modelo: evento.message.model };
        } else if (evento.type === 'content_block_delta' && evento.delta.type === 'text_delta') {
          yield { tipo: 'texto', texto: evento.delta.text };
        }
      }
      const final = await stream.finalMessage();
      if (final.stop_reason === 'refusal') {
        throw new ErrorDeModelo(
          `El modelo declinó narrar la escena (${final.stop_details?.category ?? 'sin categoría'})`,
        );
      }
      yield { tipo: 'fin', uso: aUso(final.usage), modelo: final.model };
    } catch (error) {
      if (error instanceof ErrorDeModelo) throw error;
      throw new ErrorDeModelo(mensajeDeError(error), error);
    }
  }
}

function mensajeDeError(error: unknown): string {
  if (error instanceof Anthropic.AuthenticationError) {
    return 'La clave de Anthropic no es válida. Revisa ANTHROPIC_API_KEY en .env';
  }
  if (error instanceof Anthropic.RateLimitError) {
    return 'Has alcanzado el límite de peticiones de la API. Espera unos segundos.';
  }
  if (error instanceof Anthropic.APIError) {
    return `Error de la API (${error.status}): ${error.message}`;
  }
  return error instanceof Error ? error.message : 'Error desconocido al hablar con el modelo';
}
