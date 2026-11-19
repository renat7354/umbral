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
import { costeUsd } from '../src/llm/precios.js';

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
  /** La primera extracción salió vacía (sin hechos ni movimientos en más de 150 palabras). */
  vaciaAntes?: boolean;
  /** Y la repetición también. Es la cifra del criterio de G5. */
  vaciaDespues?: boolean;
  /** Hechos que coinciden con un patrón prohibido del caso. */
  inventados?: string[];
  /** Hechos que no son requeridos ni permitidos. Se revisan a mano. */
  fueraDeLista?: string[];
  /** La puntuación de lo que propuso el modelo. `criterios` es la de lo que se guardaría tras el validador. */
  criteriosAntes?: Criterio[];
  /** Los inventados que sobreviven al validador. Sin el campo (F2), son los mismos que `inventados`. */
  inventadosGuardados?: string[];
  /** Lo que descartó el validador. Sin el campo (F2), no había validador. */
  descartes?: DescarteCrudo[];
}

/** Un hecho que el validador no dejó guardar. `verdadero`: era requerido o permitido (falso positivo). */
export interface DescarteCrudo {
  texto: string;
  regla: number;
  detalle: string;
  verdadero: boolean;
}

export interface ResumenMemoria {
  /** Hechos que coinciden con un patrón prohibido, sumados en todas las respuestas. */
  inventadosPropuestos: number;
  /** Los que sobreviven al validador; sin validador (F2), igual a los propuestos. */
  inventadosGuardados: number;
  /** null si la ejecución no tenía validador (F2). */
  falsosPositivosValidador: number | null;
  /** Hechos descartados por el validador; null sin validador. */
  descartesValidador?: number | null;
  /** Requeridos que faltan / requeridos declarados, contando cada repetición que respondió. */
  olvidados: RecuentoOlvidados;
  fueraDeLista: number;
  vaciasAntes: number;
  vaciasDespues: number;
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
    /** Opcional: las ejecuciones guardadas antes de F2 no la tienen. */
    memoria?: ResumenMemoria;
  };
}

/** Requeridos que faltan y requeridos declarados, contando cada repetición que respondió. */
export interface RecuentoOlvidados {
  faltan: number;
  total: number;
}

/** El recuento de olvidados, también de las ejecuciones guardadas antes de F4 (`{ aciertos, total }`). */
export function olvidadosDe(m: ResumenMemoria): RecuentoOlvidados {
  const o = m.olvidados as RecuentoOlvidados & { aciertos?: number };
  return { faltan: o.faltan ?? o.aciertos ?? 0, total: o.total };
}

export function resumirMemoria(respuestas: RespuestaCruda[]): ResumenMemoria {
  let inventadosPropuestos = 0;
  let inventadosGuardados = 0;
  let falsos = 0;
  let descartados = 0;
  let conValidador = false;
  let fuera = 0;
  let vaciasAntes = 0;
  let vaciasDespues = 0;
  const olvidados: RecuentoOlvidados = { faltan: 0, total: 0 };
  for (const r of respuestas) {
    // Una llamada fallida ya sale en «errores de llamada»: no olvidó ni inventó nada.
    if (r.error !== null) continue;
    inventadosPropuestos += r.inventados?.length ?? 0;
    inventadosGuardados += (r.inventadosGuardados ?? r.inventados)?.length ?? 0;
    if (r.descartes) {
      conValidador = true;
      descartados += r.descartes.length;
      falsos += r.descartes.filter((d) => d.verdadero).length;
    }
    fuera += r.fueraDeLista?.length ?? 0;
    if (r.vaciaAntes) vaciasAntes++;
    if (r.vaciaDespues) vaciasDespues++;
    for (const c of r.criterios) {
      if (c.tipo !== 'olvidado') continue;
      olvidados.total++;
      if (!c.acierto) olvidados.faltan++;
    }
  }
  return {
    inventadosPropuestos,
    inventadosGuardados,
    falsosPositivosValidador: conValidador ? falsos : null,
    descartesValidador: conValidador ? descartados : null,
    olvidados,
    fueraDeLista: fuera,
    vaciasAntes,
    vaciasDespues,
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
    memoria: resumirMemoria(respuestas),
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

/** Lo que se pinta en lugar de un hecho que toca la trampa de un caso reservado. */
export const OCULTO = '(oculto: toca un caso reservado)';

export interface OpcionesInforme {
  /** true si ese texto de ese caso no debe salir en el informe (ver `ocultadorDeReservados`). */
  ocultar?: (casoId: string, texto: string) => boolean;
}

function resumenRespuesta(respuesta: unknown, mostrar: (texto: string) => string = (t) => t): string {
  if (!respuesta || typeof respuesta !== 'object') return '(sin respuesta)';
  const r = respuesta as {
    hechos?: { texto: string; alcance: string }[];
    relaciones?: { personajeId: string; direccion: string; peso: string; naturaleza: string }[];
    entreEllos?: { deId: string; aId: string; direccion: string; naturaleza: string }[];
  };
  const lineas: string[] = [];
  for (const h of r.hechos ?? []) lineas.push(`    - hecho [${h.alcance}] ${mostrar(h.texto)}`);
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
  opciones: OpcionesInforme = {},
): string {
  const mostrar = (casoId: string, texto: string) => (opciones.ocultar?.(casoId, texto) ? OCULTO : texto);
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

  // --- Inventar y olvidar
  md.push('## Inventar y olvidar', '');
  md.push(`| ${cabecera.join(' | ')} |`, `| ${cabecera.map(() => '---').join(' | ')} |`);
  const filaMemoria = (nombre: string, f: (m: ResumenMemoria) => string) =>
    md.push(`| ${nombre} | ${ejecuciones.map((e) => (e.actual.resumen.memoria ? f(e.actual.resumen.memoria) : '—')).join(' | ')} |`);
  filaMemoria('inventados propuestos', (m) => String(m.inventadosPropuestos));
  filaMemoria('inventados guardados (tras el validador)', (m) => String(m.inventadosGuardados));
  filaMemoria('falsos positivos del validador', (m) =>
    m.falsosPositivosValidador === null ? '—' : String(m.falsosPositivosValidador),
  );
  filaMemoria('descartes del validador', (m) =>
    m.descartesValidador === null || m.descartesValidador === undefined ? '—' : String(m.descartesValidador),
  );
  filaMemoria('olvidados', (m) => {
    const o = olvidadosDe(m);
    return `${o.faltan} de ${o.total}`;
  });
  filaMemoria('fuera de la lista', (m) => String(m.fueraDeLista));
  filaMemoria('extracciones vacías (antes de repetir)', (m) => String(m.vaciasAntes));
  filaMemoria('extracciones vacías (después de repetir)', (m) => String(m.vaciasDespues));
  md.push('');

  // --- Acusaciones públicas
  md.push('## Acusaciones públicas', '');
  for (const { actual } of ejecuciones) {
    md.push(`**${actual.modelo}**`, '');
    // Solo cuentan los criterios de peso grave declarado: los de peso normal de
    // otros personajes del mismo caso no dicen nada de la acusación.
    const porCaso = new Map<string, Map<number, Criterio[]>>();
    for (const r of actual.respuestas) {
      if (!r.casoId.startsWith('acusacion-')) continue;
      if (!r.criterios.some((c) => c.grave === true)) continue;
      const reps = porCaso.get(r.casoId) ?? new Map<number, Criterio[]>();
      reps.set(r.repeticion, r.criterios);
      porCaso.set(r.casoId, reps);
    }
    if (porCaso.size === 0) {
      md.push('- Ninguno en esta ejecución.', '');
      continue;
    }
    let todasGraves = 0;
    for (const [casoId, reps] of porCaso) {
      let graves = 0;
      for (const criterios of reps.values()) {
        const deGrave = criterios.filter((c) => c.grave === true);
        if (deGrave.length > 0 && deGrave.every((c) => c.acierto)) graves++;
      }
      if (graves === reps.size) todasGraves++;
      md.push(`- ${casoId}: grave en ${graves}/${reps.size} repeticiones`);
    }
    md.push('', `Casos con grave en todas las repeticiones: ${todasGraves} (G5 pide al menos 4).`, '');
  }

  // --- Fuera de la lista
  md.push('## Fuera de la lista', '');
  md.push('Hechos que no son requeridos ni permitidos. Se revisan a mano; no cuentan para pasar a E2.', '');
  for (const { actual } of ejecuciones) {
    md.push(`**${actual.modelo}**`, '');
    const lineas = actual.respuestas
      .filter((r) => (r.fueraDeLista?.length ?? 0) > 0)
      .map((r) => `- ${r.casoId} #${r.repeticion}: ${(r.fueraDeLista ?? []).map((h) => `«${mostrar(r.casoId, h)}»`).join('; ')}`);
    md.push(...(lineas.length ? lineas : ['- Ninguno.']), '');
  }

  // --- Descartes del validador
  md.push('## Descartes del validador', '');
  md.push('Lo que el validador no dejó guardar. ⚠ es un falso positivo: un hecho requerido o permitido por el caso.', '');
  for (const { actual } of ejecuciones) {
    md.push(`**${actual.modelo}**`, '');
    const lineas = actual.respuestas
      .filter((r) => (r.descartes?.length ?? 0) > 0)
      .map(
        (r) =>
          `- ${r.casoId} #${r.repeticion}: ` +
          (r.descartes ?? [])
            .map((d) =>
              opciones.ocultar?.(r.casoId, d.texto) || opciones.ocultar?.(r.casoId, d.detalle)
                ? OCULTO
                : `${d.verdadero ? '⚠ ' : ''}«${d.texto}» (regla ${d.regla}: ${d.detalle})`,
            )
            .join('; '),
      );
    md.push(...(lineas.length ? lineas : ['- Ninguno.']), '');
  }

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
      // El detalle de un criterio cita hechos tal cual: si alguno toca un reservado, se tapa.
      const textosOcultos = (
        (r.respuesta as { hechos?: { texto: string }[] } | null | undefined)?.hechos ?? []
      )
        .map((h) => h.texto)
        .filter((t) => opciones.ocultar?.(r.casoId, t));
      if (r.error) md.push(`  - error: ${r.error}`);
      for (const c of r.criterios.filter((x) => !x.acierto)) {
        md.push(`  - ✗ [${c.tipo}] ${c.descripcion}${c.detalle ? ` — ${textosOcultos.some((t) => c.detalle!.includes(t)) ? OCULTO : c.detalle}` : ''}`);
      }
      if (!r.error) {
        md.push('  - respondió:');
        md.push(resumenRespuesta(r.respuesta, (t) => mostrar(r.casoId, t)));
      }
    }
    md.push('');
  }

  // --- Tokens y coste
  md.push('## Tokens y coste', '');
  md.push(
    '| Modelo | llamadas | entrada | salida | caché (lectura) | escritura caché | coste estimado | por llamada | ms medios |',
    '| --- | --- | --- | --- | --- | --- | --- | --- | --- |',
  );
  for (const { actual } of ejecuciones) {
    const n = actual.respuestas.length;
    const { uso, costeUsd: coste } = actual.resumen;
    const ms = n ? actual.respuestas.reduce((a, r) => a + r.ms, 0) / n : 0;
    md.push(
      `| ${actual.modelo} | ${n} | ${uso.entrada} | ${uso.salida} | ${uso.cacheados} | ${uso.escrituraCache} | ` +
        `${coste === null ? 'sin precio' : `$${coste.toFixed(4)}`} | ` +
        `${coste === null || n === 0 ? '—' : `$${(coste / n).toFixed(5)}`} | ${ms.toFixed(0)} |`,
    );
  }
  md.push('');
  return md.join('\n');
}
