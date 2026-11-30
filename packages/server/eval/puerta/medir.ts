/**
 * El informe de la puerta (F9) sobre una COPIA de los datos. Solo lee: no migra,
 * no escribe filas y no llama a ningún modelo.
 *
 * Por mundo: turnos de las ramas activas, turnos con `puerta`, rechazos por
 * regla, pasajes cuyo primer corte dejaría menos de M_palabras palabras, cortes
 * antes del resultado de la tirada y una muestra de rechazos con su frase.
 *
 *   npm run medir:puerta -- --datos <copia>/umbral [--salida informe.md]
 */

import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { crearDb, type Db } from '../../src/db/client.js';
import { ramaHasta } from '../../src/db/repos/turno.js';
import { M_PALABRAS } from '../../src/engine/puerta/puerta.js';
import type { CortePuerta, RegistroPuerta } from '../../src/engine/puerta/puerta.js';

/**
 * Si la ruta cae dentro de los datos del usuario (`packages/server/datos`), con
 * barras normales o invertidas: en Windows `resolve` devuelve barras invertidas.
 */
export function esRutaDelUsuario(ruta: string): boolean {
  return /packages[\\/]server[\\/]datos/i.test(resolve(ruta));
}

/** Un primer corte con menos palabras que estas dejaría un pasaje demasiado corto. Vive en la puerta. */
export { M_PALABRAS };
export const MUESTRA = 20;

export interface TurnoMedido {
  mundoId: string;
  turnoId: string;
  puerta: RegistroPuerta | null;
}

export interface MedidaMundo {
  mundoId: string;
  turnos: number;
  conPuerta: number;
  rechazosPorRegla: Record<string, number>;
  primerCorteCorto: number;
  antesDelResultado: number;
  /** Rechazos de R1 que el juez absolvió: no cuentan en lo demás. */
  absueltas: number;
}

export interface Rechazo {
  mundoId: string;
  turnoId: string;
  regla: string;
  frase: string;
  motivo: string;
}

/**
 * Los rechazos que cuentan: todos menos los que el juez absolvió. Un fallo del
 * juez cuenta (no se sabe si la frase era buena), y los registros de antes del
 * juez no traen el campo, así que cuentan todos.
 */
const queCuentan = (p: RegistroPuerta): CortePuerta[] => (p.rechazos ?? []).filter((r) => r.juez !== 'ejecuta');

/** Los turnos con rechazos que cuentan (modo medida) o con corte. Un registro sin ellos no cuenta. */
const tieneRechazos = (p: RegistroPuerta | null): p is RegistroPuerta => p !== null && queCuentan(p).length > 0;

const absueltas = (p: RegistroPuerta | null): number =>
  p === null ? 0 : (p.rechazos ?? []).filter((r) => r.juez === 'ejecuta').length;

export function medirMundos(turnos: TurnoMedido[], m: number = M_PALABRAS): MedidaMundo[] {
  const porMundo = new Map<string, MedidaMundo>();
  for (const t of turnos) {
    const med =
      porMundo.get(t.mundoId) ??
      {
        mundoId: t.mundoId,
        turnos: 0,
        conPuerta: 0,
        rechazosPorRegla: {},
        primerCorteCorto: 0,
        antesDelResultado: 0,
        absueltas: 0,
      };
    porMundo.set(t.mundoId, med);
    med.turnos++;
    med.absueltas += absueltas(t.puerta);
    if (!tieneRechazos(t.puerta)) continue;
    const cuentan = queCuentan(t.puerta);
    med.conPuerta++;
    for (const r of cuentan) med.rechazosPorRegla[r.regla] = (med.rechazosPorRegla[r.regla] ?? 0) + 1;
    const primero = t.puerta.corte ?? cuentan[0]!;
    if (primero.palabrasAntes < m) med.primerCorteCorto++;
    if (cuentan.some((r) => r.antesDelResultado)) med.antesDelResultado++;
  }
  return [...porMundo.values()].sort((a, b) => a.mundoId.localeCompare(b.mundoId));
}

/** Muestra repartida (paso fijo) de los rechazos, para que no salgan todos del mismo turno. */
export function muestraDeRechazos(turnos: TurnoMedido[], n: number = MUESTRA): Rechazo[] {
  const todos: Rechazo[] = turnos.flatMap((t) =>
    tieneRechazos(t.puerta)
      ? queCuentan(t.puerta).map((r) => ({
          mundoId: t.mundoId,
          turnoId: t.turnoId,
          regla: r.regla,
          frase: r.frase,
          motivo: r.motivo,
        }))
      : [],
  );
  if (todos.length <= n) return todos;
  return Array.from({ length: n }, (_, i) => todos[Math.floor((i * todos.length) / n)]!);
}

export function montarInforme(turnos: TurnoMedido[], m: number = M_PALABRAS): string {
  const medidas = medirMundos(turnos, m);
  const reglas = [...new Set(medidas.flatMap((x) => Object.keys(x.rechazosPorRegla)))].sort();
  const sumar = (f: (x: MedidaMundo) => number) => medidas.reduce((a, x) => a + f(x), 0);
  const L: string[] = ['# La puerta de salida: informe de medida', ''];
  L.push(`Primer corte corto = menos de ${m} palabras antes del rechazo.`, '');
  L.push(
    `| Mundo | Turnos | Con puerta | ${reglas.map((r) => `${r}`).join(' | ') || 'Rechazos'} | Primer corte corto | Antes del resultado |`,
  );
  L.push(`|---|---|---|${(reglas.length ? reglas : ['x']).map(() => '---').join('|')}|---|---|`);
  const fila = (nombre: string, x: MedidaMundo | null) => {
    const por = (r: string) =>
      x ? (x.rechazosPorRegla[r] ?? 0) : sumar((y) => y.rechazosPorRegla[r] ?? 0);
    const celdas = reglas.length ? reglas.map(por) : [0];
    return `| ${nombre} | ${x ? x.turnos : sumar((y) => y.turnos)} | ${x ? x.conPuerta : sumar((y) => y.conPuerta)} | ${celdas.join(' | ')} | ${x ? x.primerCorteCorto : sumar((y) => y.primerCorteCorto)} | ${x ? x.antesDelResultado : sumar((y) => y.antesDelResultado)} |`;
  };
  for (const x of medidas) L.push(fila(x.mundoId, x));
  L.push(fila('**Total**', null), '');
  L.push(`Absueltas por el juez: ${sumar((x) => x.absueltas)}`, '');
  const muestra = muestraDeRechazos(turnos);
  L.push(`## Muestra de rechazos (${muestra.length})`, '');
  if (muestra.length === 0) L.push('Ningún rechazo.');
  for (const r of muestra) {
    L.push(`- ${r.mundoId} · ${r.regla} · «${r.frase.replace(/\s+/g, ' ').trim()}» — ${r.motivo}`);
  }
  L.push('');
  return L.join('\n');
}

/** Lee `turno.puerta` por SQL (`aTurno` no la mapea) de las ramas activas. */
export async function leerTurnos(db: Db): Promise<TurnoMedido[]> {
  const { rows: historias } = await db.query<{
    id: string;
    mundo_id: string;
    turno_actual_id: string | null;
  }>(`SELECT id, mundo_id, turno_actual_id FROM historia ORDER BY creada_en`);
  const salida: TurnoMedido[] = [];
  for (const h of historias) {
    if (!h.turno_actual_id) continue;
    const rama = await ramaHasta(db, h.turno_actual_id);
    const { rows } = await db.query<{ id: string; puerta: RegistroPuerta | string | null }>(
      `SELECT id, puerta FROM turno WHERE id = ANY($1)`,
      [rama.map((t) => t.id)],
    );
    const puertas = new Map(
      rows.map((r) => [r.id, typeof r.puerta === 'string' ? (JSON.parse(r.puerta) as RegistroPuerta) : r.puerta]),
    );
    for (const t of rama) salida.push({ mundoId: h.mundo_id, turnoId: t.id, puerta: puertas.get(t.id) ?? null });
  }
  return salida;
}

function fallar(mensaje: string): never {
  console.error(`\n  ✗ ${mensaje}\n`);
  process.exit(1);
}

async function main(): Promise<void> {
  const argv = process.argv.slice(2);
  const valor = (n: string) => {
    const i = argv.indexOf(n);
    return i >= 0 ? argv[i + 1] : undefined;
  };
  const datos = valor('--datos');
  const salida = valor('--salida');
  if (!datos) fallar('Uso: npm run medir:puerta -- --datos <copia> [--salida <informe.md>]');
  if (esRutaDelUsuario(datos)) {
    fallar('Esa ruta es la de los datos del usuario. Usa una copia.');
  }
  if (salida && esRutaDelUsuario(salida)) {
    fallar('La salida no puede caer dentro de los datos del usuario.');
  }
  const db = await crearDb({ tipo: 'pglite', ruta: resolve(datos) });
  try {
    const informe = montarInforme(await leerTurnos(db));
    console.log(`\n${informe}`);
    if (salida) {
      writeFileSync(resolve(salida), informe, 'utf8');
      console.log(`  Informe escrito en ${resolve(salida)}.\n`);
    }
  } finally {
    await db.cerrar();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().catch((error: unknown) => fallar(error instanceof Error ? error.message : String(error)));
}
