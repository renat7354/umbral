/**
 * La pasada de lo resuelto (F10).
 *
 * Después del extractor, una llamada aparte (con `modeloDirector`) dice qué
 * hecho nuevo deja viejo a uno anterior (`superados`), qué efecto del catálogo
 * empieza o termina en el pasaje (`efectos`) y qué hilo queda resuelto
 * (`hilosQueSeCierran`). Existe porque nada de esto cabe en la gramática del
 * extractor ni en la del Director (medido el 2026-11-29).
 *
 * Es LA pasada de desbordamiento del extractor: cualquier campo futuro que no
 * quepa en la gramática del extractor va aquí, no a una llamada nueva.
 *
 * El modelo dice QUÉ; `validarResuelto` comprueba en código que sea posible:
 * hechos nuevos y vivos, entidades compartidas, tipos del catálogo, citas
 * literales del pasaje, que no se reabra lo resuelto sin causa, y que un hilo
 * abierto se cierre una sola vez. Puro: ni base ni red. Lo conecta con el
 * post-proceso la tarea 4.
 */

import { z } from 'zod';
import type { CondicionMundo } from '@umbral/shared';
import type { Condicion } from '../db/repos/condicion.js';
import { rescatarCita } from './memoria/validar-hechos.js';

export const ResueltoEsquema = z.object({
  superados: z.array(z.object({ nuevoId: z.string(), antiguoId: z.string() })),
  efectos: z.array(z.object({
    accion: z.enum(['abre', 'resuelve']),
    entidad: z.string(),
    tipo: z.string(),
    cita: z.string(),
    /** Id de un hecho NUEVO de este turno que causa el efecto, o null. */
    causa: z.string().nullable(),
  })),
  hilosQueSeCierran: z.array(z.object({ hiloId: z.string(), hechoId: z.string() })),
});
export type PropuestaResuelto = z.infer<typeof ResueltoEsquema>;

export interface ContextoResuelto {
  fuentes: { prosa: string; entradaJugador: string };
  hechosNuevos: { id: string; entidades: string[] }[];
  /** Vivos (superadoPor null) y anteriores a este turno. */
  hechosVivos: { id: string; entidades: string[] }[];
  entidadesValidas: ReadonlySet<string>; // elenco + JUGADOR
  catalogo: CondicionMundo[];
  /** Activas en este índice, de la rama, de las entidades que se nombran. */
  activas: Condicion[];
  /** Resueltas en la rama (indiceFin no null). */
  resueltas: Condicion[];
  hilosAbiertos: ReadonlySet<string>; // estado !== 'cerrado'
}

export interface ResueltoValidado {
  superados: { nuevoId: string; antiguoId: string }[];
  abrir: { entidad: string; tipo: string; cita: string; causa: string | null }[];
  resolver: { condicionId: string; cita: string }[];
  cerrar: { hiloId: string; hechoId: string }[];
  rechazos: string[]; // una línea de log por rechazo, en español
}

export function validarResuelto(p: PropuestaResuelto, c: ContextoResuelto): ResueltoValidado {
  const out: ResueltoValidado = { superados: [], abrir: [], resolver: [], cerrar: [], rechazos: [] };
  const nuevos = new Map(c.hechosNuevos.map((h) => [h.id, h]));
  const vivos = new Map(c.hechosVivos.map((h) => [h.id, h]));
  const tipos = new Set(c.catalogo.map((t) => t.tipo));

  // --- Superados ---
  const yaSuperados = new Set<string>();
  for (const s of p.superados) {
    const nuevo = nuevos.get(s.nuevoId);
    const antiguo = vivos.get(s.antiguoId);
    const motivo =
      s.nuevoId === s.antiguoId ? 'un hecho no se supera a sí mismo'
      : !nuevo ? `${s.nuevoId} no es un hecho nuevo de este turno`
      : !antiguo ? `${s.antiguoId} no es un hecho vivo`
      : yaSuperados.has(s.antiguoId) ? `${s.antiguoId} ya se supera en esta pasada`
      : !nuevo.entidades.some((e) => antiguo.entidades.includes(e)) ? 'no comparten ninguna entidad'
      : null;
    if (motivo) {
      out.rechazos.push(`superado ${s.nuevoId} → ${s.antiguoId}: ${motivo}`);
      continue;
    }
    yaSuperados.add(s.antiguoId);
    out.superados.push({ nuevoId: s.nuevoId, antiguoId: s.antiguoId });
  }

  // --- Efectos ---
  const delMismo = (x: { entidad: string; tipo: string }, e: { entidad: string; tipo: string }) =>
    x.entidad === e.entidad && x.tipo === e.tipo;
  const yaResueltas = new Set<string>();
  for (const e of p.efectos) {
    const rechazar = (motivo: string) => out.rechazos.push(`efecto «${e.tipo}» sobre ${e.entidad} (${e.accion}): ${motivo}`);
    if (!tipos.has(e.tipo)) { rechazar('el tipo no está en el catálogo'); continue; }
    if (!c.entidadesValidas.has(e.entidad)) { rechazar('la entidad no es del elenco'); continue; }
    const rescate = rescatarCita(e.cita, c.fuentes);
    if (!rescate) { rechazar('la cita no está en el pasaje'); continue; }
    const cita = rescate.texto;

    if (e.accion === 'abre') {
      // Contra las activas de antes de la pasada, a propósito: «resuelve enfermo» y
      // luego «abre enfermo» en el mismo pasaje (cura y recaída) se rechaza. Es raro,
      // y rechazarlo es lo conservador.
      if (c.activas.some((x) => delMismo(x, e)) || out.abrir.some((x) => delMismo(x, e))) {
        rechazar('duplicado: ya hay uno activo');
        continue;
      }
      if (e.causa !== null) {
        const causa = nuevos.get(e.causa);
        if (!causa) { rechazar(`la causa ${e.causa} no es un hecho nuevo de este turno`); continue; }
        if (!causa.entidades.includes(e.entidad)) { rechazar(`la causa ${e.causa} no trata de ${e.entidad}`); continue; }
      } else if (c.resueltas.some((x) => delMismo(x, e))) {
        out.rechazos.push(`efecto «${e.tipo}» sobre ${e.entidad} ya resuelto: no se reabre sin causa`);
        continue;
      }
      out.abrir.push({ entidad: e.entidad, tipo: e.tipo, cita, causa: e.causa });
      continue;
    }

    // resuelve: el activo más antiguo del mismo tipo sobre la entidad.
    const activo = c.activas
      .filter((x) => delMismo(x, e) && !yaResueltas.has(x.id))
      .sort((a, b) => a.indiceInicio - b.indiceInicio)[0];
    if (!activo) { rechazar('no hay ninguno activo que resolver'); continue; }
    yaResueltas.add(activo.id);
    out.resolver.push({ condicionId: activo.id, cita });
  }

  // --- Hilos ---
  const yaCerrados = new Set<string>();
  for (const h of p.hilosQueSeCierran) {
    const motivo =
      !c.hilosAbiertos.has(h.hiloId) ? 'el hilo no está abierto'
      : yaCerrados.has(h.hiloId) ? 'el hilo ya se cierra en esta pasada'
      : !nuevos.has(h.hechoId) && !vivos.has(h.hechoId) ? `${h.hechoId} no es un hecho nuevo ni vivo`
      : yaSuperados.has(h.hechoId) ? `${h.hechoId} se supera en esta pasada`
      : null;
    if (motivo) {
      out.rechazos.push(`cierre del hilo ${h.hiloId} con ${h.hechoId}: ${motivo}`);
      continue;
    }
    yaCerrados.add(h.hiloId);
    out.cerrar.push({ hiloId: h.hiloId, hechoId: h.hechoId });
  }

  return out;
}
