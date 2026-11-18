/**
 * El informe del banco: de las ejecuciones crudas a un `informe.md` legible.
 * Puro: no lee ni escribe ficheros.
 */

import type { Uso } from '../src/llm/provider.js';
import {
  ALCANCES,
  estabilidad,
  matrizConfusion,
  porTipo,
  type Recuento,
} from './puntuar.js';
import { TIPOS_CRITERIO, type AlcanceConNinguno, type Criterio, type TipoCriterio } from './tipos.js';

/** Precios por millón de tokens, en dólares: [entrada, salida]. */
export const PRECIOS: Record<string, [number, number]> = {
  'claude-sonnet-5': [2, 10],
  'claude-sonnet-5-5': [2, 10],
  'claude-haiku-5-5': [0.1, 0.5],
  'claude-haiku-4-5': [1, 5],
  'claude-opus-5-5': [4, 20],
};

/** El precio de un modelo: nombre exacto, o el prefijo más largo (ids con fecha). */
export function precioDe(modelo: string): [number, number] | null {
  if (PRECIOS[modelo]) return PRECIOS[modelo];
  const prefijo = Object.keys(PRECIOS)
    .filter((k) => modelo.startsWith(`${k}-`))
    .sort((a, b) => b.length - a.length)[0];
  return prefijo ? (PRECIOS[prefijo] ?? null) : null;
}

/** Coste en dólares. Los tokens servidos de caché se cobran al 10 % de la entrada. */
export function costeUsd(modelo: string, uso: Uso): number | null {
  const precio = precioDe(modelo);
  if (!precio) return null;
  const [entrada, salida] = precio;
  return (uso.entrada * entrada + uso.cacheados * entrada * 0.1 + uso.salida * salida) / 1_000_000;
}

export interface RespuestaCruda {
  casoId: string;
  repeticion: number;
  ms: number;
  uso: Uso | null;
  reintentos: number;
  error: string | null;
  /** La extracción tal cual la devolvió el modelo (null si falló). */
  respuesta: unknown;
  /** Solo si el caso declara `principal`. */
  alcanceEsperado: AlcanceConNinguno | null;
  alcancePredicho: AlcanceConNinguno | null;
  criterios: Criterio[];
}

export interface Ejecucion {
  modelo: string;
  fecha: string;
  repeticiones: number;
  casos: string[];
  respuestas: RespuestaCruda[];
  resumen: {
    porTipo: Record<TipoCriterio, Recuento>;
    total: Recuento;
    uso: Uso;
    costeUsd: number | null;
    errores: number;
  };
}

export function resumir(modelo: string, respuestas: RespuestaCruda[]): Ejecucion['resumen'] {
  const tipos = porTipo(respuestas);
  const total = Object.values(tipos).reduce(
    (acc, r) => ({ aciertos: acc.aciertos + r.aciertos, total: acc.total + r.total }),
    { aciertos: 0, total: 0 },
  );
  const uso = respuestas.reduce<Uso>(
    (acc, r) => ({
      entrada: acc.entrada + (r.uso?.entrada ?? 0),
      salida: acc.salida + (r.uso?.salida ?? 0),
      cacheados: acc.cacheados + (r.uso?.cacheados ?? 0),
      escrituraCache: acc.escrituraCache + (r.uso?.escrituraCache ?? 0),
    }),
    { entrada: 0, salida: 0, cacheados: 0, escrituraCache: 0 },
  );
  return {
    porTipo: tipos,
    total,
    uso,
    costeUsd: costeUsd(modelo, uso),
    errores: respuestas.filter((r) => r.error !== null).length,
  };
}

function pct(r: Recuento | undefined): number | null {
  return r && r.total > 0 ? (100 * r.aciertos) / r.total : null;
}

function celda(r: Recuento | undefined): string {
  const p = pct(r);
  return p === null || !r ? '—' : `${p.toFixed(0)} % (${r.aciertos}/${r.total})`;
}

function variacion(actual: Recuento | undefined, previo: Recuento | undefined): string {
  const a = pct(actual);
  const b = pct(previo);
  if (a === null || b === null) return '—';
  const d = a - b;
  if (Math.abs(d) < 0.5) return '=';
  return `${d > 0 ? '▲ sube' : '▼ baja'} ${d > 0 ? '+' : ''}${d.toFixed(0)}`;
}

function resumenRespuesta(respuesta: unknown): string {
  if (!respuesta || typeof respuesta !== 'object') return '(sin respuesta)';
  const r = respuesta as {
    hechos?: { texto: string; alcance: string }[];
    relaciones?: { personajeId: string; direccion: string; peso: string; naturaleza: string }[];
    entreEllos?: { deId: string; aId: string; direccion: string; naturaleza: string }[];
  };
  const lineas: string[] = [];
  for (const h of r.hechos ?? []) lineas.push(`    - hecho [${h.alcance}] ${h.texto}`);
  for (const x of r.relaciones ?? [])
    lineas.push(`    - relación ${x.personajeId} ${x.direccion}/${x.peso} «${x.naturaleza}»`);
  for (const x of r.entreEllos ?? [])
    lineas.push(`    - entre ellos ${x.deId}→${x.aId} ${x.direccion} «${x.naturaleza}»`);
  return lineas.length ? lineas.join('\n') : '    - (extracción vacía)';
}

export interface Comparacion {
  etiqueta: string;
  ejecucion: Ejecucion;
}

export function generarInforme(
  ejecuciones: { actual: Ejecucion; comparaciones: Comparacion[] }[],
): string {
  const md: string[] = [];
  md.push('# Banco del extractor', '');
  md.push(
    `Ejecución del ${ejecuciones[0]?.actual.fecha ?? '?'}. ` +
      'Cada criterio declarado en un caso es un punto; los criterios se agrupan por tipo.',
    '',
  );

  // --- Aciertos por modelo y criterio
  md.push('## Aciertos por criterio', '');
  const cabecera = ['Criterio', ...ejecuciones.map((e) => e.actual.modelo)];
  md.push(`| ${cabecera.join(' | ')} |`, `| ${cabecera.map(() => '---').join(' | ')} |`);
  for (const tipo of TIPOS_CRITERIO) {
    md.push(`| ${tipo} | ${ejecuciones.map((e) => celda(e.actual.resumen.porTipo[tipo])).join(' | ')} |`);
  }
  md.push(`| **total** | ${ejecuciones.map((e) => `**${celda(e.actual.resumen.total)}**`).join(' | ')} |`);
  md.push(`| errores de llamada | ${ejecuciones.map((e) => String(e.actual.resumen.errores)).join(' | ')} |`, '');

  // --- Comparación con ejecuciones anteriores
  for (const { actual, comparaciones } of ejecuciones) {
    if (comparaciones.length === 0) continue;
    md.push(`## ${actual.modelo}: comparación`, '');
    const cab = ['Criterio', 'ahora', ...comparaciones.map((c) => `vs ${c.etiqueta}`)];
    md.push(`| ${cab.join(' | ')} |`, `| ${cab.map(() => '---').join(' | ')} |`);
    for (const tipo of [...TIPOS_CRITERIO, 'total' as const]) {
      const ahora = tipo === 'total' ? actual.resumen.total : actual.resumen.porTipo[tipo];
      const vs = comparaciones.map((c) =>
        variacion(ahora, tipo === 'total' ? c.ejecucion.resumen.total : c.ejecucion.resumen.porTipo[tipo]),
      );
      md.push(`| ${tipo} | ${celda(ahora)} | ${vs.join(' | ')} |`);
    }
    md.push('');
    for (const c of comparaciones) {
      md.push(`- ${c.etiqueta}: ${c.ejecucion.fecha}, ${c.ejecucion.repeticiones} repeticiones.`);
    }
    md.push('');
  }

  // --- Estabilidad
  md.push('## Estabilidad', '');
  md.push('Criterios que unas repeticiones aciertan y otras no.', '');
  for (const { actual } of ejecuciones) {
    const inestables = estabilidad(actual.respuestas);
    md.push(`### ${actual.modelo}`, '');
    if (inestables.length === 0) md.push('- Todos los criterios dieron lo mismo en cada repetición.');
    for (const i of inestables) {
      md.push(`- ${i.casoId} — ${i.descripcion}: ${i.aciertos}/${i.total}`);
    }
    md.push('');
  }

  // --- Matriz de confusión del alcance
  md.push('## Matriz de confusión del alcance', '');
  md.push(
    'Filas: el alcance que debía llevar lo que hizo el protagonista (casos con `principal`). ' +
      'Columnas: el que le dio el extractor (el más repetido entre sus hechos que no son ' +
      "'ninguno'; 'ninguno' si no hay).",
    '',
  );
  for (const { actual } of ejecuciones) {
    const pares = actual.respuestas.flatMap((r) =>
      r.alcanceEsperado && r.alcancePredicho
        ? [{ esperado: r.alcanceEsperado, predicho: r.alcancePredicho }]
        : [],
    );
    const m = matrizConfusion(pares);
    md.push(`### ${actual.modelo}`, '');
    md.push(`| esperado \\ dado | ${ALCANCES.join(' | ')} |`, `| --- | ${ALCANCES.map(() => '---').join(' | ')} |`);
    for (const fila of ALCANCES) {
      md.push(`| ${fila} | ${ALCANCES.map((col) => String(m[fila][col])).join(' | ')} |`);
    }
    md.push('');
  }

  // --- Fallos
  md.push('## Fallos', '');
  for (const { actual } of ejecuciones) {
    md.push(`### ${actual.modelo}`, '');
    const conFallos = actual.respuestas.filter((r) => r.criterios.some((c) => !c.acierto));
    if (conFallos.length === 0) md.push('- Ninguno.');
    for (const r of conFallos) {
      md.push(`- **${r.casoId}** (repetición ${r.repeticion})`);
      if (r.error) md.push(`  - error: ${r.error}`);
      for (const c of r.criterios.filter((x) => !x.acierto)) {
        md.push(`  - ✗ [${c.tipo}] ${c.descripcion}${c.detalle ? ` — ${c.detalle}` : ''}`);
      }
      if (!r.error) {
        md.push('  - respondió:');
        md.push(resumenRespuesta(r.respuesta));
      }
    }
    md.push('');
  }

  // --- Tokens y coste
  md.push('## Tokens y coste', '');
  md.push(
    '| Modelo | llamadas | entrada | salida | caché | coste estimado | por llamada | ms medios |',
    '| --- | --- | --- | --- | --- | --- | --- | --- |',
  );
  for (const { actual } of ejecuciones) {
    const n = actual.respuestas.length;
    const { uso, costeUsd: coste } = actual.resumen;
    const ms = n ? actual.respuestas.reduce((a, r) => a + r.ms, 0) / n : 0;
    md.push(
      `| ${actual.modelo} | ${n} | ${uso.entrada} | ${uso.salida} | ${uso.cacheados} | ` +
        `${coste === null ? 'sin precio' : `$${coste.toFixed(4)}`} | ` +
        `${coste === null || n === 0 ? '—' : `$${(coste / n).toFixed(5)}`} | ${ms.toFixed(0)} |`,
    );
  }
  md.push('');
  return md.join('\n');
}
