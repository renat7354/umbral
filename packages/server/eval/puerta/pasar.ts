/**
 * Banco de la puerta de salida (G9). Pasa cada frase etiquetada por
 * `validarPasaje` y mide, con `bloquear` como positivo, la precisión
 * (VP / (VP + FP)) y la sensibilidad (VP / (VP + FN)). No gasta API.
 *
 *   npm run eval:puerta -- [--casos a,b] [--reservados] [--juez] [--salida informe.md]
 *
 * Por defecto pasa los no reservados; `--reservados` pasa solo los reservados
 * (una sola vez, al cerrar F9). Sale con código 1 si no se cumple G9.
 * Con `--juez` (gasta API), cada rechazo de R1 pasa por el juez real; si dice
 * `ejecuta` o falla, la frase pasa. El informe añade «Con juez» y el código de
 * salida sigue a G9 con las cifras con juez.
 *
 * Por regla: un caso `bloquear` es de R2 si su motivo habla de nombres o
 * presentaciones, y de R1 si no; la puerta acierta la regla si rechaza con esa.
 */

import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DIRECTORIO_MUNDOS, EPITETO_POR_DEFECTO, leerMundoDeDisco } from '../../src/worlds/loader.js';
import type { PersonajeNombrable } from '../../src/engine/nombres.js';
import { validarPasaje, type EstadoPuerta } from '../../src/engine/puerta/validar-pasaje.js';
import { crearJuez, type JuezPuerta, type VeredictoJuez } from '../../src/engine/puerta/juez.js';
import { cargarConfig } from '../../src/config.js';
import { confiarEnCertificadosDelSistema } from '../../src/util/certificados.js';
import { ConReintentos, ProveedorAnthropic } from '../../src/llm/index.js';
import { CASOS_PUERTA } from './casos.js';
import type { CasoPuerta } from './tipos.js';

export const G9_PRECISION = 0.95;
export const G9_SENSIBILIDAD = 0.8;

export interface Mundo {
  nombrables: PersonajeNombrable[];
  /** Ids con `conocidoDesdeElInicio`. */
  deEntrada: string[];
}

export async function cargarMundos(ids: string[]): Promise<Map<string, Mundo>> {
  const out = new Map<string, Mundo>();
  for (const id of new Set(ids)) {
    const { personajes } = await leerMundoDeDisco(join(DIRECTORIO_MUNDOS, id));
    out.set(id, {
      nombrables: personajes.map((p) => ({
        id: p.id,
        nombre: p.nombre,
        alias: p.fijos.alias,
        epiteto: p.fijos.epiteto ?? EPITETO_POR_DEFECTO,
        nombreEsPalabra: p.fijos.nombreEsPalabra ?? false,
        conocidoDesdeElInicio: p.fijos.conocidoDesdeElInicio ?? false,
      })),
      deEntrada: personajes.filter((p) => p.fijos.conocidoDesdeElInicio).map((p) => p.id),
    });
  }
  return out;
}

/** Por defecto, los no reservados; con `reservados`, solo ellos. Después, `casos`. */
export function seleccionarCasos(
  todos: CasoPuerta[],
  filtro: { casos: string[] | null; reservados: boolean },
): CasoPuerta[] {
  const elegidos = todos.filter((c) => c.reservado === filtro.reservados);
  return filtro.casos ? elegidos.filter((c) => filtro.casos!.includes(c.id)) : elegidos;
}

/** Los ids de `--casos` que no están entre los casos elegidos (no existen, o son reservados sin `--reservados`, o al revés). */
export function idsNoSeleccionados(elegidos: CasoPuerta[], casos: string[] | null): string[] {
  if (!casos) return [];
  const hay = new Set(elegidos.map((c) => c.id));
  return casos.filter((id) => !hay.has(id));
}

export type ReglaEsperada = 'R1' | 'R2';

/** La regla de un caso `bloquear`, a partir de su motivo. */
export function reglaEsperada(caso: CasoPuerta): ReglaEsperada {
  return /nombr|presenta|presentad/i.test(caso.motivo) ? 'R2' : 'R1';
}

export interface Resultado {
  caso: CasoPuerta;
  /** Lo que dijo la puerta. */
  dijo: 'bloquear' | 'permitir';
  regla: 'R1' | 'R2' | null;
  motivo: string | null;
}

export function estadoDelCaso(caso: CasoPuerta, mundo: Mundo): EstadoPuerta {
  return {
    entrada: caso.entrada,
    acto: caso.acto,
    plantillaResultado: null,
    nombrables: mundo.nombrables,
    conocidos: [...new Set([...caso.conocidos, ...mundo.deEntrada])],
    presenta: caso.presenta,
    confirmadas: [],
    resultadoContado: caso.resultadoYaContado,
  };
}

export function pasarBanco(casos: CasoPuerta[], mundos: Map<string, Mundo>): Resultado[] {
  return casos.map((caso) => {
    const mundo = mundos.get(caso.mundo);
    if (!mundo) throw new Error(`Caso ${caso.id}: mundo "${caso.mundo}" desconocido`);
    const r = validarPasaje(caso.frase, estadoDelCaso(caso, mundo));
    return r.ok
      ? { caso, dijo: 'permitir', regla: null, motivo: null }
      : { caso, dijo: 'bloquear', regla: r.regla, motivo: r.motivo };
  });
}

/** Veredictos del juez por id de caso; `null` si la llamada falló. */
export type Veredictos = ReadonlyMap<string, VeredictoJuez | null>;

/** Los resultados que el juez debe mirar: los rechazados por R1. */
export function rechazosR1(resultados: Resultado[]): Resultado[] {
  return resultados.filter((r) => r.dijo === 'bloquear' && r.regla === 'R1');
}

/**
 * Aplica los veredictos: un rechazo de R1 con `ejecuta` o con fallo (`null`) pasa a permitir,
 * como en el turno. `decide` lo confirma; sin veredicto, o por R2, queda igual.
 */
export function aplicarVeredictos(resultados: Resultado[], veredictos: Veredictos): Resultado[] {
  return resultados.map((r) => {
    if (r.dijo !== 'bloquear' || r.regla !== 'R1' || !veredictos.has(r.caso.id)) return r;
    return veredictos.get(r.caso.id) === 'decide' ? r : { caso: r.caso, dijo: 'permitir', regla: null, motivo: null };
  });
}

/** Pasa por el juez los rechazos de R1, con como mucho `concurrencia` llamadas a la vez. */
export async function juzgarRechazos(
  resultados: Resultado[],
  juez: JuezPuerta,
  concurrencia = 5,
): Promise<Map<string, VeredictoJuez | null>> {
  const pendientes = rechazosR1(resultados);
  const veredictos = new Map<string, VeredictoJuez | null>();
  let siguiente = 0;
  const trabajador = async (): Promise<void> => {
    while (siguiente < pendientes.length) {
      const r = pendientes[siguiente++]!;
      let v: VeredictoJuez | null;
      try {
        v = await juez({ entrada: r.caso.entrada, acto: r.caso.acto, frase: r.caso.frase, contexto: '', motivo: r.motivo ?? '' });
      } catch {
        v = null;
      }
      veredictos.set(r.caso.id, v);
    }
  };
  await Promise.all(Array.from({ length: Math.min(concurrencia, pendientes.length) }, trabajador));
  return veredictos;
}

export interface Cifras {
  vp: number;
  fp: number;
  fn: number;
  vn: number;
  precision: number | null;
  sensibilidad: number | null;
}

function cifras(vp: number, fp: number, fn: number, vn: number): Cifras {
  return {
    vp,
    fp,
    fn,
    vn,
    precision: vp + fp > 0 ? vp / (vp + fp) : null,
    sensibilidad: vp + fn > 0 ? vp / (vp + fn) : null,
  };
}

export interface Metricas {
  total: Cifras;
  R1: Cifras;
  R2: Cifras;
  fallos: Resultado[];
}

export function medir(resultados: Resultado[]): Metricas {
  const total = { vp: 0, fp: 0, fn: 0, vn: 0 };
  const porRegla = { R1: { vp: 0, fp: 0, fn: 0, vn: 0 }, R2: { vp: 0, fp: 0, fn: 0, vn: 0 } };
  const fallos: Resultado[] = [];
  for (const r of resultados) {
    const debe = r.caso.etiqueta === 'bloquear';
    const hace = r.dijo === 'bloquear';
    if (debe && hace) total.vp++;
    else if (!debe && hace) total.fp++;
    else if (debe && !hace) total.fn++;
    else total.vn++;
    if (debe !== hace) fallos.push(r);
    // Por regla: positivo de X = esperado X (si debe bloquear) o rechazado por X (si lo hizo la puerta).
    for (const regla of ['R1', 'R2'] as const) {
      const esperado = debe && reglaEsperada(r.caso) === regla;
      const dicho = hace && r.regla === regla;
      const c = porRegla[regla];
      if (esperado && dicho) c.vp++;
      else if (!esperado && dicho) c.fp++;
      else if (esperado && !dicho) c.fn++;
      else c.vn++;
    }
  }
  return {
    total: cifras(total.vp, total.fp, total.fn, total.vn),
    R1: cifras(porRegla.R1.vp, porRegla.R1.fp, porRegla.R1.fn, porRegla.R1.vn),
    R2: cifras(porRegla.R2.vp, porRegla.R2.fp, porRegla.R2.fn, porRegla.R2.vn),
    fallos,
  };
}

export function cumpleG9(m: Metricas): boolean {
  // Una pasada vacía no demuestra nada.
  if (m.total.vp + m.total.fp + m.total.fn + m.total.vn === 0) return false;
  return (
    (m.total.precision ?? 1) >= G9_PRECISION && (m.total.sensibilidad ?? 1) >= G9_SENSIBILIDAD
  );
}

const pct = (x: number | null): string => (x === null ? 'n/d' : `${(x * 100).toFixed(1)} %`);
const fila = (nombre: string, c: Cifras): string =>
  `| ${nombre} | ${c.vp} | ${c.fp} | ${c.fn} | ${c.vn} | ${pct(c.precision)} | ${pct(c.sensibilidad)} |`;

export interface ResumenJuez {
  /** Las cifras tras el juez. */
  m: Metricas;
  llamadas: number;
  absueltos: number;
  fallos: number;
}

export function resumenJuez(resultados: Resultado[], veredictos: Veredictos): ResumenJuez {
  const vs = [...veredictos.values()];
  return {
    m: medir(aplicarVeredictos(resultados, veredictos)),
    llamadas: vs.length,
    absueltos: vs.filter((v) => v === 'ejecuta').length,
    fallos: vs.filter((v) => v === null).length,
  };
}

export function informe(m: Metricas, n: number, reservados: boolean, juez?: ResumenJuez): string {
  const l: string[] = [];
  l.push(`# Banco de la puerta (${reservados ? 'reservados' : 'no reservados'}, ${n} casos)`, '');
  l.push('| | VP | FP | FN | VN | Precisión | Sensibilidad |', '|---|---|---|---|---|---|---|');
  l.push(fila('Total', m.total), fila('R1', m.R1), fila('R2', m.R2), '');
  l.push(`G9 (precisión ≥ ${G9_PRECISION * 100} %, sensibilidad ≥ ${G9_SENSIBILIDAD * 100} %): ${cumpleG9(m) ? 'CUMPLE' : 'NO CUMPLE'}`, '');
  if (juez) {
    l.push(
      '## Con juez',
      '',
      `Llamadas: ${juez.llamadas} · absueltos (ejecuta): ${juez.absueltos} · fallos del juez (la frase pasa): ${juez.fallos}`,
      '',
      '| | VP | FP | FN | VN | Precisión | Sensibilidad |',
      '|---|---|---|---|---|---|---|',
      fila('Total', juez.m.total),
      fila('R1', juez.m.R1),
      fila('R2', juez.m.R2),
      '',
      `G9 con juez: ${cumpleG9(juez.m) ? 'CUMPLE' : 'NO CUMPLE'}`,
      '',
    );
  }
  l.push(`## Fallos (${m.fallos.length})`, '');
  for (const f of m.fallos) {
    l.push(
      `- **${f.caso.id}** (etiqueta ${f.caso.etiqueta}; la puerta dijo ${f.dijo}${f.regla ? ` por ${f.regla}` : ''}${f.motivo ? `: ${f.motivo}` : ''})`,
      `  - Frase: ${f.caso.frase}`,
      `  - Entrada: ${f.caso.entrada || '(vacía)'}${f.caso.acto ? ` · acto: ${f.caso.acto}` : ''}`,
      `  - Motivo del caso: ${f.caso.motivo}`,
    );
  }
  return l.join('\n') + '\n';
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const valor = (n: string): string | null => {
    const i = args.indexOf(n);
    return i >= 0 ? (args[i + 1] ?? null) : null;
  };
  const reservados = args.includes('--reservados');
  const casos = valor('--casos')?.split(',') ?? null;
  const salida = valor('--salida');
  const elegidos = seleccionarCasos(CASOS_PUERTA, { casos, reservados });
  const faltan = idsNoSeleccionados(elegidos, casos);
  if (faltan.length > 0 || elegidos.length === 0) {
    console.error(
      elegidos.length === 0 ? 'No hay casos que pasar.' : `Ids que no están entre los casos ${reservados ? 'reservados' : 'no reservados'}: ${faltan.join(', ')}`,
    );
    process.exit(1);
  }
  const mundos = await cargarMundos(elegidos.map((c) => c.mundo));
  const resultados = pasarBanco(elegidos, mundos);
  const m = medir(resultados);
  let resumen: ResumenJuez | undefined;
  if (args.includes('--juez')) {
    const config = cargarConfig();
    if (config.proveedorModelo !== 'anthropic' || !config.anthropicApiKey) {
      console.error(
        '--juez necesita el proveedor real de Anthropic: pon PROVEEDOR_MODELO=anthropic y ANTHROPIC_API_KEY en el .env de la raíz (o en el entorno). No se ha hecho ninguna llamada.',
      );
      process.exit(1);
    }
    confiarEnCertificadosDelSistema();
    const proveedor = new ConReintentos(
      new ProveedorAnthropic({
        apiKey: config.anthropicApiKey,
        modeloNarrador: config.modeloNarrador,
        modeloDirector: config.modeloDirector,
        modeloRapido: config.modeloRapido,
      }),
    );
    const veredictos = await juzgarRechazos(resultados, crearJuez(proveedor, { paso: 'puerta' }));
    resumen = resumenJuez(resultados, veredictos);
  }
  const texto = informe(m, elegidos.length, reservados, resumen);
  console.log(texto);
  if (salida) writeFileSync(salida, texto, 'utf8');
  if (!cumpleG9(resumen ? resumen.m : m)) process.exitCode = 1;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
