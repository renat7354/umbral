import { z } from 'zod';
import type { ResumenCoste } from '@umbral/shared';

const usd = (n: number | null) =>
  n === null ? '—' : `${n.toLocaleString('es', { minimumFractionDigits: 2, maximumFractionDigits: 4 })} USD`;
const num = (n: number) => n.toLocaleString('es');

/** Un argumento de la línea de órdenes mal escrito: el mensaje es para el usuario. */
export class ErrorDeArgumentos extends Error {}

const EJEMPLO_FECHA = '2026-11-18T10:00:00Z';
const fechaIso = z.string().datetime({ offset: true });

export function leerArgumentos(argv: string[]) {
  const valor = (nombre: string) => {
    const i = argv.indexOf(nombre);
    return i >= 0 ? argv[i + 1] : undefined;
  };
  const fecha = (nombre: string): string | undefined => {
    const v = valor(nombre);
    if (v === undefined) return undefined;
    if (!fechaIso.safeParse(v).success) {
      throw new ErrorDeArgumentos(
        `${nombre} tiene que ser una fecha con hora y zona, por ejemplo ${EJEMPLO_FECHA} (recibí «${v}»).`,
      );
    }
    return v;
  };
  const turnos = valor('--turnos');
  if (turnos !== undefined && !/^[1-9]\d*$/.test(turnos)) {
    throw new ErrorDeArgumentos(`--turnos tiene que ser un entero positivo, por ejemplo 30 (recibí «${turnos}»).`);
  }
  const historiaId = valor('--historia');
  const desde = fecha('--desde');
  const hasta = fecha('--hasta');
  return {
    ...(turnos ? { ultimosTurnos: Number(turnos) } : {}),
    ...(historiaId ? { historiaId } : {}),
    ...(desde ? { desde } : {}),
    ...(hasta ? { hasta } : {}),
  };
}

export function formatearResumen(r: ResumenCoste): string {
  const l: string[] = [];
  l.push(`Turnos medidos: ${r.turnos}${r.alcance.ultimosTurnos ? ` (los últimos ${r.alcance.ultimosTurnos})` : ''}`);
  l.push(`Media por turno: ${usd(r.mediaPorTurnoUsd)} · total del alcance: ${usd(r.totalUsd)}`);
  l.push('');
  l.push('Por paso (llamadas · reintentos · repeticiones · entrada · salida · caché leída · caché escrita · USD):');
  for (const p of r.porPaso) {
    l.push(
      `  ${p.paso.padEnd(12)} ${num(p.llamadas)} · ${num(p.reintentos)} · ${num(p.repeticiones)} · ` +
        `${num(p.entrada)} · ${num(p.salida)} · ${num(p.cacheLectura)} · ${num(p.cacheEscritura)} · ${usd(p.usd)}`,
    );
    if (p.reintentos || p.repeticiones) {
      l.push(`  ${''.padEnd(12)} Reintentos: ${usd(p.usdReintentos)} · repeticiones: ${usd(p.usdRepeticiones)}`);
    }
  }
  if (r.ventana) {
    l.push('');
    l.push(`Total registrado entre ${r.ventana.desde} y ${r.ventana.hasta}: ${usd(r.ventana.usd)} en ${num(r.ventana.llamadas)} llamadas`);
  }
  l.push('');
  l.push(`Hoy: ${usd(r.hoyUsd)} · este mes: ${usd(r.mesUsd)}`);
  l.push(`Turnos diarios que caben en 50 USD/mes a este ritmo: ${r.turnosDiariosCon50 ?? '—'}`);
  l.push(`Turnos con memoria perdida: ${r.memoriaPerdida.n} (${r.memoriaPerdida.pct} %) · sin terminar: ${r.sinTerminar.n} (${r.sinTerminar.pct} %)`);
  if (r.modelosSinPrecio.length) {
    l.push(`Aviso: modelos sin precio (cuentan 0 USD): ${r.modelosSinPrecio.join(', ')}`);
  }
  return l.join('\n');
}
