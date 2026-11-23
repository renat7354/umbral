/**
 * Las tres aperturas sugeridas.
 *
 * Corre en el post-proceso, en paralelo con el extractor: para cuando termina,
 * el jugador lleva unos segundos leyendo el pasaje. Por eso no añade latencia
 * a la lectura, y por eso puede fallar sin consecuencias — si no hay
 * sugerencias, la caja de escribir sigue donde siempre.
 */

import { z } from 'zod';
import type { EtiquetaLlamada, ProveedorModelo } from '../llm/provider.js';
import {
  SISTEMA_SUGERENCIAS,
  mensajeSugerencias,
  type ContextoSugerencias,
} from './prompts/sugerencias.js';

export const SugerenciasEsquema = z.object({
  sugerencias: z.array(z.string()),
});

export async function generarSugerencias(
  proveedor: ProveedorModelo,
  contexto: ContextoSugerencias,
  etiqueta: EtiquetaLlamada,
): Promise<string[]> {
  try {
    const { valor } = await proveedor.generarJson({
      sistema: SISTEMA_SUGERENCIAS,
      usuario: mensajeSugerencias(contexto),
      esquema: SugerenciasEsquema,
      modelo: 'rapido',
      maxTokens: 1500,
      etiqueta,
    });

    // Se recorta en vez de validar con .length(3): un modelo que devuelve
    // cuatro sugerencias buenas es más útil que un turno sin ninguna.
    return valor.sugerencias
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 3);
  } catch (error) {
    /*
     * Se traga el error a propósito —un turno sin sugerencias es mejor que un
     * turno roto—, pero deja rastro: la primera versión callaba del todo y un
     * 400 de la API pasó desapercibido durante toda una partida.
     */
    console.warn(
      '  sugerencias: no se pudieron generar —',
      error instanceof Error ? error.message : error,
    );
    return [];
  }
}
