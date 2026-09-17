/**
 * Embeddings para la búsqueda semántica de memoria.
 *
 * Son opcionales por diseño. La recuperación tiene cuatro fuentes y esta es
 * solo una: sin embeddings el motor sigue encontrando lo que importa por
 * entidad, recencia e importancia, y los hechos anclados entran igual. Es una
 * degradación notable pero no una avería.
 *
 * Anthropic no ofrece API de embeddings, así que esto requiere una segunda
 * clave, pequeña y barata.
 */

import type { Config } from '../config.js';

export interface ProveedorEmbeddings {
  readonly nombre: string;
  readonly activo: boolean;
  /** Vectores en el mismo orden que los textos. Vacío si no está activo. */
  generar(textos: string[]): Promise<number[][]>;
}

/** El de por defecto: no hace nada, y el motor lo tolera. */
export class SinEmbeddings implements ProveedorEmbeddings {
  readonly nombre = 'ninguno';
  readonly activo = false;
  async generar(): Promise<number[][]> {
    return [];
  }
}

export class EmbeddingsOpenAI implements ProveedorEmbeddings {
  readonly nombre = 'openai';
  readonly activo = true;
  /** Debe coincidir con la dimensión declarada en schema.sql. */
  static readonly DIMENSION = 1536;

  constructor(private readonly apiKey: string) {}

  async generar(textos: string[]): Promise<number[][]> {
    if (textos.length === 0) return [];
    const respuesta = await fetch('https://api.openai.com/v1/embeddings', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${this.apiKey}`,
      },
      body: JSON.stringify({ model: 'text-embedding-3-small', input: textos }),
    });
    if (!respuesta.ok) {
      throw new Error(`Embeddings de OpenAI: ${respuesta.status} ${await respuesta.text()}`);
    }
    const datos = (await respuesta.json()) as { data: { embedding: number[] }[] };
    return datos.data.map((d) => d.embedding);
  }
}

export class EmbeddingsVoyage implements ProveedorEmbeddings {
  readonly nombre = 'voyage';
  readonly activo = true;

  constructor(private readonly apiKey: string) {}

  async generar(textos: string[]): Promise<number[][]> {
    if (textos.length === 0) return [];
    const respuesta = await fetch('https://api.voyageai.com/v1/embeddings', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${this.apiKey}`,
      },
      // `output_dimension` fija el tamaño para que cuadre con schema.sql.
      body: JSON.stringify({ model: 'voyage-3.5', input: textos, output_dimension: 1536 }),
    });
    if (!respuesta.ok) {
      throw new Error(`Embeddings de Voyage: ${respuesta.status} ${await respuesta.text()}`);
    }
    const datos = (await respuesta.json()) as { data: { embedding: number[] }[] };
    return datos.data.map((d) => d.embedding);
  }
}

export function crearEmbeddings(config: Config): ProveedorEmbeddings {
  if (config.proveedorEmbeddings === 'openai' && config.openaiApiKey) {
    return new EmbeddingsOpenAI(config.openaiApiKey);
  }
  if (config.proveedorEmbeddings === 'voyage' && config.voyageApiKey) {
    return new EmbeddingsVoyage(config.voyageApiKey);
  }
  return new SinEmbeddings();
}
