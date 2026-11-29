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
 * 2. La salida del Director se pide con `messages.create` y `zodOutputFormat`,
 *    y se valida aquí con el esquema: así una respuesta que no valida conserva
 *    su `usage` y el intento fallido se puede contar.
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

/** Haiku 4.5 y anteriores rechazan `effort`; del 5 en adelante lo admiten. */
export function admiteEsfuerzo(modelo: string): boolean {
  return !/haiku-(?:[1-3]|4)(?:-|$)/.test(modelo);
}

export type ClienteMensajes = Pick<Anthropic, 'messages'>;

export class ProveedorAnthropic implements ProveedorModelo {
  readonly nombre = 'anthropic';
  readonly esReal = true;

  private readonly cliente: ClienteMensajes;

  constructor(
    private readonly opciones: OpcionesAnthropic,
    cliente?: ClienteMensajes,
  ) {
    this.cliente = cliente ?? new Anthropic({ apiKey: opciones.apiKey });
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
    const modelo =
      opciones.modelo === 'rapido'
        ? (this.opciones.modeloRapido ?? this.opciones.modeloDirector)
        : this.opciones.modeloDirector;

    /*
     * `create` y no `parse`: con `parse`, una respuesta que no valida se pierde
     * con su `usage`, y el intento fallido no se podría contar. `zodOutputFormat`
     * se puede pasar tal cual a `create`; la validación la hacemos aquí.
     */
    let respuesta: Anthropic.Message;
    try {
      respuesta = await this.cliente.messages.create({
        model: modelo,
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
         * `effort` según el modelo.
         *
         * Haiku 4.5 NO admite el parámetro y la API responde 400; Haiku 5.5 sí
         * (y piensa por defecto, así que `low` evita que el razonamiento se
         * coma el `max_tokens`). Como la llamada de sugerencias se traga sus
         * propios errores, un 400 aquí era invisible: no salían sugerencias.
         */
        output_config:
          opciones.modelo === 'rapido' && !admiteEsfuerzo(modelo)
            ? { format: zodOutputFormat(opciones.esquema as never) }
            : {
                format: zodOutputFormat(opciones.esquema as never),
                effort:
                  opciones.modelo === 'rapido' ? 'low' : (this.opciones.esfuerzoDirector ?? 'low'),
              },
      });
    } catch (error) {
      throw new ErrorDeModelo(mensajeDeError(error), error, { modelo });
    }

    const uso = aUso(respuesta.usage);
    if (respuesta.stop_reason === 'refusal') {
      throw new ErrorDeModelo(
        `El modelo declinó la petición (${respuesta.stop_details?.category ?? 'sin categoría'})`,
        undefined,
        { uso, modelo },
      );
    }

    const texto = respuesta.content
      .map((b) => (b.type === 'text' ? b.text : ''))
      .join('');
    let crudo: unknown;
    try {
      crudo = JSON.parse(texto);
    } catch (error) {
      throw new ErrorDeModelo('El modelo no devolvió JSON', error, { uso, modelo });
    }
    const validado = opciones.esquema.safeParse(crudo);
    if (!validado.success) {
      throw new ErrorDeModelo(
        `La respuesta no valida contra el esquema: ${validado.error.message}`,
        undefined,
        { uso, modelo },
      );
    }
    return { valor: validado.data, uso, reintentos: 0, modelo };
  }

  async *generarStream(opciones: OpcionesStream): AsyncIterable<FragmentoStream> {
    const modelo = this.opciones.modeloNarrador;
    let stream;
    try {
      stream = this.cliente.messages.stream({
        model: modelo,
        max_tokens: opciones.maxTokens ?? 4000,
        system: this.construirSistema(opciones.sistema, opciones.bloqueCacheado),
        messages: [{ role: 'user', content: opciones.usuario }],
        output_config: { effort: this.opciones.esfuerzoNarrador ?? 'medium' },
      });
    } catch (error) {
      throw new ErrorDeModelo(mensajeDeError(error), error, { modelo });
    }

    // La entrada se conoce en message_start: si el stream se corta, es lo que se cobra seguro.
    let usoInicio: Uso | null = null;
    try {
      for await (const evento of stream) {
        if (evento.type === 'message_start') {
          usoInicio = aUso(evento.message.usage);
          yield { tipo: 'inicio', uso: usoInicio, modelo };
        } else if (evento.type === 'content_block_delta' && evento.delta.type === 'text_delta') {
          yield { tipo: 'texto', texto: evento.delta.text };
        } else if (evento.type === 'content_block_delta' && evento.delta.type === 'thinking_delta') {
          yield { tipo: 'pensamiento', caracteres: evento.delta.thinking.length };
        }
      }
      const final = await stream.finalMessage();
      const uso = aUso(final.usage);
      if (final.stop_reason === 'refusal') {
        throw new ErrorDeModelo(
          `El modelo declinó narrar la escena (${final.stop_details?.category ?? 'sin categoría'})`,
          undefined,
          { uso, modelo },
        );
      }
      yield { tipo: 'fin', uso, modelo };
    } catch (error) {
      if (error instanceof ErrorDeModelo) throw error;
      throw new ErrorDeModelo(mensajeDeError(error), error, {
        ...(usoInicio ? { uso: usoInicio } : {}),
        modelo,
      });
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
