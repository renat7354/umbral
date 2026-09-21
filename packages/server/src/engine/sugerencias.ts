/**
 * Las tres aperturas sugeridas.
 *
 * Corre en el post-proceso, en paralelo con el extractor: para cuando termina,
 * el jugador lleva unos segundos leyendo el pasaje. Por eso no añade latencia
 * a la lectura, y por eso puede fallar sin consecuencias — si no hay
 * sugerencias, la caja de escribir sigue donde siempre.
 */

import { z } from 'zod';
import type { ProveedorModelo } from '../llm/provider.js';
import {
  SISTEMA_SUGERENCIAS,
  mensajeSugerencias,
  type ContextoSugerencias,
} from './prompts/sugerencias.js';

const SugerenciasEsquema = z.object({
  sugerencias: z.array(z.string()),
});

export async function generarSugerencias(
  proveedor: ProveedorModelo,
  contexto: ContextoSugerencias,
): Promise<string[]> {
  try {
    const { valor } = await proveedor.generarJson({
      sistema: SISTEMA_SUGERENCIAS,
      usuario: mensajeSugerencias(contexto),
      esquema: SugerenciasEsquema,
      modelo: 'rapido',
      maxTokens: 400,
    });

    // Se recorta en vez de validar con .length(3): un modelo que devuelve
    // cuatro sugerencias buenas es más útil que un turno sin ninguna.
    return valor.sugerencias
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 3);
  } catch {
    return [];
  }
}
