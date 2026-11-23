/**
 * El árbitro de la tirada (F8).
 *
 * Una llamada al modelo del Director, en paralelo con él, que propone si la
 * entrada del jugador contiene una acción incierta. Propone QUÉ; el motor
 * calcula CUÁNTO (`tirada.ts`). `sanearIntento` es pura: comprueba contra los
 * datos lo que el modelo no puede garantizar.
 */

import { z } from 'zod';
import { TIPOS_FACTOR } from '@umbral/shared';
import type { SistemaMundo } from '@umbral/shared';
import { USO_CERO, type EtiquetaLlamada, type ProveedorModelo, type Uso } from '../llm/provider.js';
import { normalizar } from './memoria/validar-hechos.js';
import { INSTRUCCIONES_ARBITRO, SISTEMA_ARBITRO, mensajeArbitro } from './prompts/arbitro.js';
import type { IntentoSaneado } from './tirada.js';

export const IntentoPropuestoEsquema = z.object({
  intento: z
    .object({
      clave: z.string(),
      oposicion: z.string(),
      acto: z.string(),
      factores: z.array(
        z.object({
          tipo: z.enum(TIPOS_FACTOR),
          a_favor: z.boolean(),
          apoyo: z.object({ hechoId: z.string().nullable(), cita: z.string().nullable() }),
        }),
      ),
    })
    .nullable(),
});

export type IntentoPropuesto = NonNullable<z.infer<typeof IntentoPropuestoEsquema>['intento']>;

export interface ContextoArbitro {
  entradaJugador: string;
  ejes: { clave: string; nombre: string; descripcion: string }[];
  presentes: { id: string; nombre: string; resena: string; conBandas: boolean }[];
  obstaculos: SistemaMundo['obstaculos'];
  hechos: { id: string; texto: string; entidades: string[] }[];
  /** Nombres de los presentes con amistad o familia >= 55 con el protagonista. Lo rellena quien monta el contexto. */
  aliados: string[];
}

/** Nunca lanza: si el árbitro falla, el turno sigue sin tirada. */
export async function arbitrar(
  proveedor: ProveedorModelo,
  contexto: ContextoArbitro,
  etiqueta: EtiquetaLlamada,
): Promise<{ intento: IntentoPropuesto | null; uso: Uso }> {
  try {
    const { valor, uso } = await proveedor.generarJson({
      sistema: SISTEMA_ARBITRO,
      usuario: mensajeArbitro(contexto),
      esquema: IntentoPropuestoEsquema,
      bloqueCacheado: INSTRUCCIONES_ARBITRO,
      maxTokens: 1500,
      etiqueta: { ...etiqueta, paso: 'arbitro' },
    });
    return { intento: valor.intento, uso };
  } catch (error) {
    console.error('[arbitro] falló y el turno sigue sin tirada:', error instanceof Error ? error.message : error);
    return { intento: null, uso: USO_CERO };
  }
}

export interface ContextoSaneado {
  ejes: string[];
  presentes: string[];
  conBandas: Set<string>;
  obstaculos: Set<string>;
  entradaJugador: string;
  /** Hechos vivos: id → entidades de las que trata. */
  hechosVivos: Map<string, string[]>;
  aliadosPresentes: number;
}

const ANULAN = new Set<string>(['fortaleza_anulada', 'debilidad_conocida']);

/** Lo que el modelo propone, recortado a lo que de verdad se puede comprobar. */
export function sanearIntento(
  propuesto: IntentoPropuesto,
  ctx: ContextoSaneado,
): { intento: IntentoSaneado | null; descartes: string[] } {
  const descartes: string[] = [];

  if (!ctx.ejes.includes(propuesto.clave)) {
    return { intento: null, descartes: [`Tirada descartada: «${propuesto.clave}» no es un eje del mundo`] };
  }

  const entrada = ` ${normalizar(ctx.entradaJugador)} `;
  const enEntrada = (texto: string): boolean => {
    const n = normalizar(texto);
    return n !== '' && entrada.includes(` ${n} `);
  };

  if (!enEntrada(propuesto.acto)) {
    return { intento: null, descartes: [`Tirada descartada: el acto «${propuesto.acto}» no está en la entrada`] };
  }

  let oposicion = propuesto.oposicion;
  const valida =
    oposicion === 'normal' ||
    ctx.obstaculos.has(oposicion) ||
    (ctx.presentes.includes(oposicion) && ctx.conBandas.has(oposicion));
  if (!valida) {
    descartes.push(`Oposición «${oposicion}» sin presente con bandas ni obstáculo: pasa a normal`);
    oposicion = 'normal';
  }

  const factores: IntentoSaneado['factores'] = [];
  let hayPorCita = false;
  for (const f of propuesto.factores) {
    const { hechoId, cita } = f.apoyo;
    let anula = false;
    let porCita = false;

    if (hechoId !== null) {
      const entidades = ctx.hechosVivos.get(hechoId);
      if (!entidades) {
        descartes.push(`Factor ${f.tipo} descartado: el hecho «${hechoId}» no está vivo`);
        continue;
      }
      if (ANULAN.has(f.tipo)) {
        if (!entidades.includes(oposicion)) {
          descartes.push(`Factor ${f.tipo} descartado: el hecho «${hechoId}» no trata del oponente`);
          continue;
        }
        // Solo la táctica a favor anula; en contra, el factor cuenta pero no sube el suelo.
        anula = f.a_favor;
      }
    } else {
      if (ANULAN.has(f.tipo)) {
        descartes.push(`Factor ${f.tipo} descartado: exige un hecho sobre el oponente`);
        continue;
      }
      if (cita === null || !enEntrada(cita)) {
        descartes.push(`Factor ${f.tipo} descartado: sin apoyo (la cita no está en la entrada)`);
        continue;
      }
      if (hayPorCita) {
        descartes.push(`Factor ${f.tipo} descartado: solo se admite un factor apoyado en una cita`);
        continue;
      }
      porCita = true;
    }

    if (f.tipo === 'numero' && ctx.aliadosPresentes < 2) {
      descartes.push('Factor numero descartado: hacen falta al menos dos aliados presentes');
      continue;
    }

    if (porCita) hayPorCita = true;
    factores.push({ tipo: f.tipo, aFavor: f.a_favor, anula });
  }

  return { intento: { clave: propuesto.clave, oposicion, acto: propuesto.acto, factores }, descartes };
}
