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
 *
 * E3: también propone la emoción visible de cada presente con retrato; el código
 * comprueba la variante, la cita, el romance y el combate (`emociones`).
 */

import { z } from 'zod';
import { JUGADOR, type CondicionMundo } from '@umbral/shared';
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
  /** La emoción visible de cada presente con retrato (E3): id del catálogo y cita literal. */
  emociones: z.array(z.object({ entidad: z.string(), variante: z.string(), cita: z.string() })).default([]),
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
  retratos: {
    /** Solo los presentes con alguna variante servible, y solo esas variantes. */
    variantesPorEntidad: ReadonlyMap<string, ReadonlySet<string>>;
    /** Con quién no vale 'enamorado': sin vínculo romántico con el protagonista, o con un menor implicado. */
    romanceProhibido: ReadonlySet<string>;
    /** El árbitro tiró contra un presente en este turno. */
    hayCombate: boolean;
    /** Ids de variante que solo valen en combate. */
    soloEnCombate: ReadonlySet<string>;
  };
}

/** Un mundo sin retratos, o nadie en escena con uno servible: no se acepta ninguna emoción. */
export const SIN_RETRATOS: ContextoResuelto['retratos'] = {
  variantesPorEntidad: new Map(),
  romanceProhibido: new Set(),
  hayCombate: false,
  soloEnCombate: new Set(),
};

export interface ResueltoValidado {
  superados: { nuevoId: string; antiguoId: string }[];
  abrir: { entidad: string; tipo: string; cita: string; causa: string | null }[];
  resolver: { condicionId: string; cita: string }[];
  cerrar: { hiloId: string; hechoId: string }[];
  emociones: { entidad: string; variante: string }[];
  rechazos: string[]; // una línea de log por rechazo, en español
}

/**
 * Puro. La fila de `retrato_estado` de cada presente con retrato: la emoción
 * validada; sin ella, la anterior si sigue en la misma escena; si no, 'neutral'.
 * `anteriores` es la del turno anterior: quien acaba de entrar no la tiene.
 * Una heredada que solo vale en combate pasa a 'neutral' si ya no lo hay.
 */
export function emocionesDelTurno(
  validadas: { entidad: string; variante: string }[],
  presentes: string[],
  anteriores: ReadonlyMap<string, string>,
  mismaEscena: boolean,
  combate: Pick<ContextoResuelto['retratos'], 'soloEnCombate' | 'hayCombate'>,
): { personajeId: string; variante: string }[] {
  const nuevas = new Map(validadas.map((e) => [e.entidad, e.variante]));
  const heredada = (id: string) => {
    const v = mismaEscena ? anteriores.get(id) : undefined;
    return v && combate.soloEnCombate.has(v) && !combate.hayCombate ? undefined : v;
  };
  return presentes.map((id) => ({ personajeId: id, variante: nuevas.get(id) ?? heredada(id) ?? 'neutral' }));
}

/**
 * Puro. Las variantes que se ofrecen al modelo: sin 'enamorado' para quien está
 * en `romanceProhibido` y sin las de combate si no lo hay. `validarResuelto`
 * lo vuelve a comprobar: esto solo evita pedirle lo que se va a rechazar.
 */
export function variantesParaElPrompt(r: ContextoResuelto['retratos']): Map<string, ReadonlySet<string>> {
  return new Map([...r.variantesPorEntidad].map(([id, vs]) => [
    id,
    new Set([...vs].filter((v) =>
      !(v === 'enamorado' && r.romanceProhibido.has(id)) && !(r.soloEnCombate.has(v) && !r.hayCombate))),
  ]));
}

export function validarResuelto(p: PropuestaResuelto, c: ContextoResuelto): ResueltoValidado {
  const out: ResueltoValidado = { superados: [], abrir: [], resolver: [], cerrar: [], emociones: [], rechazos: [] };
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

  // --- Emociones ---
  const { variantesPorEntidad, romanceProhibido, hayCombate, soloEnCombate } = c.retratos;
  for (const e of p.emociones) {
    const motivo =
      !c.entidadesValidas.has(e.entidad) || e.entidad === JUGADOR ? 'no está en escena'
      : !variantesPorEntidad.get(e.entidad)?.has(e.variante) ? 'no tiene esa variante con imagen'
      : out.emociones.some((x) => x.entidad === e.entidad) ? 'ya tiene emoción en esta pasada'
      : e.variante === 'enamorado' && romanceProhibido.has(e.entidad) ? 'sin vínculo romántico válido'
      : soloEnCombate.has(e.variante) && !hayCombate ? 'solo vale en combate y no lo hay'
      : !rescatarCita(e.cita, c.fuentes) ? 'la cita no está en el pasaje'
      : null;
    if (motivo) {
      out.rechazos.push(`emoción «${e.variante}» de ${e.entidad}: ${motivo}`);
      continue;
    }
    out.emociones.push({ entidad: e.entidad, variante: e.variante });
  }

  return out;
}
