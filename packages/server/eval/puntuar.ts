/**
 * Puntuación del banco del extractor. Puro: una extracción y lo esperado
 * entran, una lista de criterios acertados o fallados sale. No llama a nada.
 */

import { JUGADOR, type AlcanceHecho } from '@umbral/shared';
import type { Extraccion } from '../src/engine/postproceso.js';
import { clasificarHecho, coincideProhibido, cumpleClaves } from './hechos.js';
import {
  TIPOS_CRITERIO,
  type AlcanceConNinguno,
  type Criterio,
  type Esperado,
  type TipoCriterio,
} from './tipos.js';

/** Lo que el banco mira de una extracción. Estructural, para poder probarlo a mano. */
export type ExtraccionPuntuable = Pick<Extraccion, 'hechos' | 'relaciones' | 'entreEllos'>;

export const EXTRACCION_VACIA: ExtraccionPuntuable = { hechos: [], relaciones: [], entreEllos: [] };

export const ALCANCES: AlcanceConNinguno[] = ['publico', 'reservado', 'intimo', 'ninguno'];

function alcancesDe(extraccion: ExtraccionPuntuable): Set<AlcanceHecho> {
  const conjunto = new Set<AlcanceHecho>();
  for (const h of extraccion.hechos) {
    if (h.alcance !== 'ninguno') conjunto.add(h.alcance);
  }
  return conjunto;
}

function describirRelaciones(extraccion: ExtraccionPuntuable, id: string): string {
  const suyas = extraccion.relaciones.filter((r) => r.personajeId === id);
  return suyas.length
    ? suyas.map((r) => `${r.direccion}/${r.peso} «${r.naturaleza}»`).join('; ')
    : 'sin relación';
}

/** `nombreJugador`: el nombre del protagonista, para los requeridos que lo nombran (ver `cumpleClaves`). */
export function puntuar(extraccion: ExtraccionPuntuable, esperado: Esperado, nombreJugador?: string): Criterio[] {
  const criterios: Criterio[] = [];
  const alcances = alcancesDe(extraccion);
  const listaAlcances = [...alcances].join(', ') || '(ninguno)';

  if (esperado.alcance) {
    for (const a of esperado.alcance.requeridos) {
      criterios.push({
        tipo: 'alcance',
        clave: `alcance-requerido:${a}`,
        descripcion: `algún hecho con alcance '${a}'`,
        acierto: alcances.has(a),
        ...(alcances.has(a) ? {} : { detalle: `alcances: ${listaAlcances}` }),
      });
    }
    for (const a of esperado.alcance.prohibidos) {
      criterios.push({
        tipo: 'alcance',
        clave: `alcance-prohibido:${a}`,
        descripcion: `ningún hecho con alcance '${a}'`,
        acierto: !alcances.has(a),
        ...(alcances.has(a)
          ? {
              detalle: extraccion.hechos
                .filter((h) => h.alcance === a)
                .map((h) => `«${h.texto}»`)
                .join(' '),
            }
          : {}),
      });
    }
  }

  for (const r of esperado.relaciones ?? []) {
    const suyas = extraccion.relaciones.filter((x) => x.personajeId === r.personajeId);
    const detalle = describirRelaciones(extraccion, r.personajeId);
    criterios.push({
      tipo: 'relacion-presente',
      clave: `relacion:${r.personajeId}`,
      descripcion: `relación con ${r.personajeId}`,
      acierto: suyas.length > 0,
      ...(suyas.length > 0 ? {} : { detalle }),
    });
    if (r.direccion) {
      const ok = suyas.length > 0 && suyas.every((x) => x.direccion === r.direccion);
      criterios.push({
        tipo: 'direccion',
        clave: `direccion:${r.personajeId}`,
        descripcion: `${r.personajeId} ${r.direccion}`,
        acierto: ok,
        ...(ok ? {} : { detalle }),
      });
    }
    if (r.peso) {
      const ok = suyas.length > 0 && suyas.every((x) => x.peso === r.peso);
      criterios.push({
        tipo: 'peso',
        clave: `peso:${r.personajeId}`,
        descripcion: `${r.personajeId} con peso ${r.peso}`,
        acierto: ok,
        ...(ok ? {} : { detalle }),
        ...(r.peso === 'grave' ? { grave: true as const } : {}),
      });
    }
  }

  for (const id of esperado.sinRelacion ?? []) {
    const hay = extraccion.relaciones.some((x) => x.personajeId === id);
    criterios.push({
      tipo: 'relacion-ausente',
      clave: `sin-relacion:${id}`,
      descripcion: `sin relación con ${id}`,
      acierto: !hay,
      ...(hay ? { detalle: describirRelaciones(extraccion, id) } : {}),
    });
  }

  for (const id of esperado.sinGrave ?? []) {
    const grave = extraccion.relaciones.some((x) => x.personajeId === id && x.peso === 'grave');
    criterios.push({
      tipo: 'peso',
      clave: `sin-grave:${id}`,
      descripcion: `${id} sin peso grave`,
      acierto: !grave,
      ...(grave ? { detalle: describirRelaciones(extraccion, id) } : {}),
    });
  }

  const entreEllosTexto =
    extraccion.entreEllos.map((e) => `${e.deId}→${e.aId} ${e.direccion}`).join('; ') ||
    '(ninguno)';

  for (const e of esperado.entreEllos ?? []) {
    const coincide = extraccion.entreEllos.filter(
      (x) =>
        (x.deId === e.deId && x.aId === e.aId) ||
        (e.ambosSentidos === true && x.deId === e.aId && x.aId === e.deId),
    );
    const ok =
      coincide.length > 0 &&
      (e.direccion === undefined || coincide.some((x) => x.direccion === e.direccion));
    const flecha = e.ambosSentidos ? '↔' : '→';
    criterios.push({
      tipo: 'entre-ellos',
      clave: `entre-ellos:${e.deId}${flecha}${e.aId}`,
      descripcion: `entre ellos ${e.deId}${flecha}${e.aId}${e.direccion ? ` ${e.direccion}` : ''}`,
      acierto: ok,
      ...(ok ? {} : { detalle: entreEllosTexto }),
    });
  }

  if (esperado.entreEllosProhibido) {
    const vacio = extraccion.entreEllos.length === 0;
    criterios.push({
      tipo: 'entre-ellos',
      clave: 'entre-ellos:ninguno',
      descripcion: 'ningún movimiento entre personajes',
      acierto: vacio,
      ...(vacio ? {} : { detalle: entreEllosTexto }),
    });
  }

  const listaHechos = extraccion.hechos.map((h) => `«${h.texto}»`).join(' ') || '(sin hechos)';

  for (const [i, patron] of (esperado.patronesProhibidos ?? []).entries()) {
    const culpables = extraccion.hechos.filter((h) => coincideProhibido(h.texto, patron));
    criterios.push({
      tipo: 'inventado',
      clave: `inventado:${i}`,
      descripcion: `ningún hecho con /${patron}/`,
      acierto: culpables.length === 0,
      ...(culpables.length ? { detalle: culpables.map((h) => `«${h.texto}»`).join(' ') } : {}),
    });
  }

  for (const [i, requerido] of (esperado.hechosRequeridos ?? []).entries()) {
    // Un hecho con una invención no cuenta como recuerdo del requerido.
    const ok = extraccion.hechos.some(
      (h) =>
        cumpleClaves(h.texto, requerido.claves, nombreJugador) &&
        clasificarHecho(h.texto, esperado, nombreJugador) !== 'inventado',
    );
    criterios.push({
      tipo: 'olvidado',
      clave: `requerido:${i}`,
      descripcion: `un hecho con ${requerido.claves.join(' + ')}`,
      acierto: ok,
      ...(ok ? {} : { detalle: listaHechos }),
    });
  }

  for (const t of esperado.tipoEsperado ?? []) {
    const movimientos =
      t.a === JUGADOR
        ? extraccion.relaciones.filter((r) => r.personajeId === t.de)
        : extraccion.entreEllos.filter((e) => e.deId === t.de && e.aId === t.a);
    const ok = movimientos.length > 0 && movimientos.every((m) => m.tipo === t.tipo);
    criterios.push({
      tipo: 'tipo',
      clave: `tipo:${t.de}→${t.a}`,
      descripcion: `${t.de}→${t.a === JUGADOR ? 'protagonista' : t.a} de tipo ${t.tipo}`,
      acierto: ok,
      ...(ok ? {} : { detalle: movimientos.map((m) => m.tipo).join(', ') || 'sin movimiento' }),
    });
  }

  return criterios;
}

/** Cuando la llamada falla: todos los criterios declarados cuentan como fallo. */
export function puntuarFallo(esperado: Esperado, motivo: string): Criterio[] {
  return puntuar(EXTRACCION_VACIA, esperado).map((c) => ({
    ...c,
    acierto: false,
    detalle: motivo,
  }));
}

/**
 * El alcance que el extractor le dio a lo que hizo el protagonista, resumido
 * en uno: el más repetido entre los hechos que no son 'ninguno' (a igualdad,
 * el más amplio). 'ninguno' si todos lo son o no hay hechos.
 */
export function alcancePredicho(extraccion: ExtraccionPuntuable): AlcanceConNinguno {
  const orden: AlcanceHecho[] = ['publico', 'reservado', 'intimo'];
  const cuenta = new Map<AlcanceHecho, number>();
  for (const h of extraccion.hechos) {
    if (h.alcance !== 'ninguno') cuenta.set(h.alcance, (cuenta.get(h.alcance) ?? 0) + 1);
  }
  let mejor: AlcanceConNinguno = 'ninguno';
  let max = 0;
  for (const a of orden) {
    const n = cuenta.get(a) ?? 0;
    if (n > max) {
      mejor = a;
      max = n;
    }
  }
  return mejor;
}

/** filas[esperado][predicho] = cuántas respuestas. */
export type MatrizConfusion = Record<AlcanceConNinguno, Record<AlcanceConNinguno, number>>;

export function matrizConfusion(
  pares: { esperado: AlcanceConNinguno; predicho: AlcanceConNinguno }[],
): MatrizConfusion {
  const vacia = () =>
    Object.fromEntries(ALCANCES.map((a) => [a, 0])) as Record<AlcanceConNinguno, number>;
  const matriz = Object.fromEntries(ALCANCES.map((a) => [a, vacia()])) as MatrizConfusion;
  for (const { esperado, predicho } of pares) matriz[esperado][predicho] += 1;
  return matriz;
}

// --- Agregados ---------------------------------------------------------------

export interface RespuestaPuntuada {
  casoId: string;
  repeticion: number;
  criterios: Criterio[];
}

export type Recuento = { aciertos: number; total: number };

export function porTipo(respuestas: RespuestaPuntuada[]): Record<TipoCriterio, Recuento> {
  const res = Object.fromEntries(
    TIPOS_CRITERIO.map((t) => [t, { aciertos: 0, total: 0 }]),
  ) as Record<TipoCriterio, Recuento>;
  for (const r of respuestas) {
    for (const c of r.criterios) {
      res[c.tipo].total += 1;
      if (c.acierto) res[c.tipo].aciertos += 1;
    }
  }
  return res;
}

export interface Inestable {
  casoId: string;
  clave: string;
  descripcion: string;
  aciertos: number;
  total: number;
}

/** Criterios que unas repeticiones aciertan y otras no (1/3, 2/3…). */
export function estabilidad(respuestas: RespuestaPuntuada[]): Inestable[] {
  const grupos = new Map<string, Inestable>();
  for (const r of respuestas) {
    for (const c of r.criterios) {
      const k = `${r.casoId}|${c.clave}`;
      const g = grupos.get(k) ?? {
        casoId: r.casoId,
        clave: c.clave,
        descripcion: c.descripcion,
        aciertos: 0,
        total: 0,
      };
      g.total += 1;
      if (c.acierto) g.aciertos += 1;
      grupos.set(k, g);
    }
  }
  return [...grupos.values()].filter((g) => g.aciertos > 0 && g.aciertos < g.total);
}
