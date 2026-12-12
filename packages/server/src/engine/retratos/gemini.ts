/** Cliente de la API REST de Gemini para generar retratos (sigue `generar()` del piloto). */

import type { Config } from '../../config.js';
import type { Db } from '../../db/client.js';
import { registrarLlamada } from '../../db/repos/llamada.js';
import type { Generador } from './generar.js';

export interface ImagenGenerada { png: Buffer; tokensSalida: number; ms: number }
type Imagenes = { mime: string; datos: Buffer }[];

const API = 'https://generativelanguage.googleapis.com/v1beta';

export async function generarImagen(
  cfg: Pick<Config, 'geminiApiKey' | 'modeloRetrato'>,
  texto: string,
  imagenes: Imagenes,
): Promise<ImagenGenerada> {
  const cuerpo = {
    contents: [{ parts: [{ text: texto }, ...imagenes.map((i) => ({ inline_data: { mime_type: i.mime, data: i.datos.toString('base64') } }))] }],
    generationConfig: { responseModalities: ['IMAGE'], imageConfig: { aspectRatio: '3:2' } },
  };
  const inicio = Date.now();
  const res = await fetch(`${API}/models/${cfg.modeloRetrato}:generateContent`, {
    method: 'POST',
    headers: { 'x-goog-api-key': cfg.geminiApiKey, 'content-type': 'application/json' },
    body: JSON.stringify(cuerpo),
  });
  const r = (await res.json()) as {
    error?: { status?: string; message?: string };
    candidates?: { finishReason?: string; content?: { parts?: { inlineData?: { data: string }; inline_data?: { data: string } }[] } }[];
    usageMetadata?: { candidatesTokenCount?: number; thoughtsTokenCount?: number };
  };
  if (r.error) throw new Error(`Gemini: ${r.error.status ?? 'error'} ${r.error.message ?? ''}`.trim());
  const parte = r.candidates?.[0]?.content?.parts?.find((p) => p.inlineData || p.inline_data);
  const datos = (parte?.inlineData ?? parte?.inline_data)?.data;
  if (!datos) throw new Error(`Gemini: sin imagen en la respuesta (${r.candidates?.[0]?.finishReason ?? 'sin candidato'})`);
  // El pensamiento se factura como salida.
  const tokensSalida = (r.usageMetadata?.candidatesTokenCount ?? 0) + (r.usageMetadata?.thoughtsTokenCount ?? 0);
  return { png: Buffer.from(datos, 'base64'), tokensSalida, ms: Date.now() - inicio };
}

/** El `Generador` de verdad: Gemini, registrado en `llamada_modelo` sin historia (el gasto es del día, no de una partida). */
export const generadorGemini = (db: Db, cfg: Config): Generador =>
  (texto, imagenes) => generarYRegistrar(db, cfg, texto, imagenes, { historiaId: null });

/** Genera y registra la llamada en `llamada_modelo`, con éxito o sin él; el fallo se relanza. */
export async function generarYRegistrar(
  db: Db,
  cfg: Config,
  texto: string,
  imagenes: Imagenes,
  etiqueta: { historiaId: string | null },
): Promise<Buffer> {
  const inicio = Date.now();
  const fila = { historiaId: etiqueta.historiaId, turnoId: null, paso: 'retrato' as const, modelo: cfg.modeloRetrato, intento: 1, repeticion: false, entrada: 0, cacheLectura: 0, cacheEscritura: 0 };
  try {
    const r = await generarImagen(cfg, texto, imagenes);
    await registrarLlamada(db, { ...fila, ok: true, motivoError: null, salida: r.tokensSalida, ms: r.ms });
    return r.png;
  } catch (error) {
    const motivo = error instanceof Error ? error.message : String(error);
    await registrarLlamada(db, { ...fila, ok: false, motivoError: motivo, salida: 0, ms: Date.now() - inicio });
    throw error;
  }
}
