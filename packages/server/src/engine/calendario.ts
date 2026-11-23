/**
 * El calendario de la partida: fechas que el modelo dice en palabras y el
 * motor convierte en minutos. Puro.
 *
 * El modelo nunca escribe una hora ni cuenta días: elige una expresión de una
 * lista cerrada («mañana», «por la tarde») y aquí se hace la cuenta, igual que
 * con las bandas de avance del reloj.
 */
import type { Calendario } from '@umbral/shared';
import { DIAS_ES, MESES_ES, formatearHora, momentoDe } from './reloj.js';

export type Cuando = 'hoy' | 'manana' | 'pasado_manana' | 'en_dias';
export type Franja = 'manana' | 'mediodia' | 'tarde' | 'noche' | 'sin_hora';

export const CUANDO: readonly Cuando[] = ['hoy', 'manana', 'pasado_manana', 'en_dias'];
export const FRANJAS: readonly Franja[] = ['manana', 'mediodia', 'tarde', 'noche', 'sin_hora'];

/** La hora de cada franja, en minutos desde medianoche. `sin_hora` cae a mediodía. */
const HORA_DE_FRANJA: Record<Franja, number> = {
  manana: 9 * 60,
  mediodia: 13 * 60,
  tarde: 17 * 60,
  noche: 21 * 60,
  sin_hora: 12 * 60,
};

const MIN_DIA = 24 * 60;

/** Minutos desde el inicio del calendario. Se lee en UTC, como el reloj. */
export function minutoDeIso(calendario: Calendario, iso: string): number {
  const inicio = Date.parse(`${calendario.inicio}:00.000Z`);
  const fecha = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(iso) ? Date.parse(`${iso}:00.000Z`) : NaN;
  if (Number.isNaN(inicio) || Number.isNaN(fecha)) throw new Error(`Fecha inválida: ${iso}`);
  return Math.round((fecha - inicio) / 60_000);
}

/** El minuto de la medianoche del día en que cae `minuto`. */
function medianocheDe(calendario: Calendario, minuto: number): number {
  const m = momentoDe(calendario, minuto);
  return minuto - (m.hora * 60 + m.minuto);
}

/** Cuántas medianoches hay entre a y b (negativo si b es antes). */
export function diasEntre(calendario: Calendario, a: number, b: number): number {
  return Math.round((medianocheDe(calendario, b) - medianocheDe(calendario, a)) / MIN_DIA);
}

export function minutoRelativo(
  calendario: Calendario,
  ahora: number,
  cuando: Cuando,
  dias: number,
  franja: Franja,
): { minuto: number; sinHora: boolean } {
  const adelante =
    cuando === 'hoy' ? 0 : cuando === 'manana' ? 1 : cuando === 'pasado_manana' ? 2 : Math.min(60, Math.max(3, Math.round(dias)));
  const minuto = medianocheDe(calendario, ahora) + adelante * MIN_DIA + HORA_DE_FRANJA[franja];
  // «Hoy por la noche» dicho a las 23:30: no puede quedar en el pasado.
  return { minuto: minuto < ahora ? ahora + 60 : minuto, sinHora: franja === 'sin_hora' };
}

function fechaCorta(calendario: Calendario, minuto: number): string {
  const m = momentoDe(calendario, minuto);
  const dia = (calendario.diasSemana ?? DIAS_ES)[m.diaSemana] ?? '';
  const mes = (calendario.meses ?? MESES_ES)[m.mes - 1] ?? '';
  return `${dia} ${m.diaDelMes} de ${mes}`;
}

/** «hoy a las 18:00», «mañana», «dentro de 5 días (Domingo 12 de abril)», «hace 2 días». */
export function describirCuando(calendario: Calendario, ahora: number, minuto: number, sinHora: boolean): string {
  const d = diasEntre(calendario, ahora, minuto);
  const hora = sinHora ? '' : ` a las ${formatearHora(calendario, minuto)}`;
  if (d === 0) return minuto >= ahora ? `hoy${hora}` : `hoy,${hora} (ya pasó la hora)`;
  if (d === 1) return `mañana${hora}`;
  if (d === 2) return `pasado mañana${hora}`;
  if (d > 2) return `dentro de ${d} días (${fechaCorta(calendario, minuto)})`;
  return d === -1 ? 'ayer' : `hace ${-d} días`;
}
