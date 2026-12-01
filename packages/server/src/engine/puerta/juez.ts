/**
 * El juez de la puerta (pendientes de E2, decisión del autor). Una llamada barata
 * (modelo rápido, paso 'puerta') solo en las frases que R1 rechazó por léxico.
 * Absuelve o confirma; nunca crea un rechazo. Si falla, devuelve null y la frase pasa.
 */
import { z } from 'zod';
import type { EtiquetaLlamada, ProveedorModelo } from '../../llm/provider.js';
import { SISTEMA_JUEZ_PUERTA, mensajeJuezPuerta } from '../prompts/juez-puerta.js';

export interface CasoJuez {
  entrada: string;
  acto: string | null;
  frase: string;
  /** Lo anterior del pasaje (unos 800 caracteres), para ver si hubo una pregunta directa. */
  contexto: string;
  motivo: string;
}

export type VeredictoJuez = 'decide' | 'ejecuta';
export type JuezPuerta = (caso: CasoJuez) => Promise<VeredictoJuez | null>;

export const JuezEsquema = z.object({
  razon: z.string(),
  veredicto: z.enum(['ejecuta', 'decide']),
});

/**
 * En corte, la frase marcada se retiene mientras el juez piensa: un juez lento deja
 * al lector sin texto. Pasado el tope, cuenta como fallo y la frase pasa.
 */
export const TOPE_JUEZ_MS = 5000;

export function crearJuez(
  proveedor: ProveedorModelo,
  etiqueta: EtiquetaLlamada,
  topeMs: number = TOPE_JUEZ_MS,
): JuezPuerta {
  return async (caso) => {
    let reloj: ReturnType<typeof setTimeout> | undefined;
    const tope = new Promise<null>((resolver) => {
      reloj = setTimeout(() => {
        console.error(`  [puerta] el juez no respondió en ${topeMs} ms; la frase pasa`);
        resolver(null);
      }, topeMs);
    });
    try {
      return await Promise.race([preguntar(proveedor, etiqueta, caso), tope]);
    } finally {
      clearTimeout(reloj);
    }
  };
}

async function preguntar(
  proveedor: ProveedorModelo,
  etiqueta: EtiquetaLlamada,
  caso: CasoJuez,
): Promise<VeredictoJuez | null> {
  try {
    const { valor } = await proveedor.generarJson({
      sistema: SISTEMA_JUEZ_PUERTA,
      usuario: mensajeJuezPuerta(caso),
      esquema: JuezEsquema,
      modelo: 'rapido',
      maxTokens: 300,
      etiqueta: { ...etiqueta, paso: 'puerta' },
    });
    return valor.veredicto;
  } catch (error) {
    console.error('  [puerta] el juez falló; la frase pasa —', error instanceof Error ? error.message : error);
    return null;
  }
}
