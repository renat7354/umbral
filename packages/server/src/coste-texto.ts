import type { ResumenCoste } from '@umbral/shared';

const usd = (n: number | null) =>
  n === null ? '—' : `${n.toLocaleString('es', { minimumFractionDigits: 2, maximumFractionDigits: 4 })} USD`;
const num = (n: number) => n.toLocaleString('es');

export function leerArgumentos(argv: string[]) {
  const valor = (nombre: string) => {
    const i = argv.indexOf(nombre);
    return i >= 0 ? argv[i + 1] : undefined;
  };
  const turnos = valor('--turnos');
  const historiaId = valor('--historia');
  const desde = valor('--desde');
  const hasta = valor('--hasta');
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
