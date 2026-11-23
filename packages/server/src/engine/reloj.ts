/**
 * La aritmética del tiempo. Pura, determinista y sin base de datos.
 *
 * La regla que gobierna este fichero es la misma que la del registro: **el
 * modelo dice QUÉ pasó, el motor calcula CUÁNTO**. El Director elige una banda
 * semántica —un instante, un rato, una clase entera— y aquí se convierte en
 * minutos. Si el modelo escribiera las horas, se desincronizarían solas.
 */

import type { BandaAvance, Calendario, DestinoSalto, Momento } from '@umbral/shared';

export const MESES_ES = [
  'enero',
  'febrero',
  'marzo',
  'abril',
  'mayo',
  'junio',
  'julio',
  'agosto',
  'septiembre',
  'octubre',
  'noviembre',
  'diciembre',
];

export const DIAS_ES = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];

/** Para mundos que no declaran calendario y para las pruebas. */
export const CALENDARIO_POR_DEFECTO: Calendario = {
  inicio: '2026-04-07T08:20',
  etiquetaAno: null,
  meses: null,
  diasSemana: null,
};

const MINUTOS_POR_DIA = 24 * 60;

/**
 * Se construye la fecha en UTC a propósito.
 *
 * Usar la zona local metería el horario de verano en el reloj de la ficción:
 * una partida jugada en marzo se saltaría una hora dentro de la novela sin que
 * nadie hubiera saltado nada.
 */
function fechaInicial(calendario: Calendario): Date {
  const fecha = new Date(`${calendario.inicio}:00.000Z`);
  if (Number.isNaN(fecha.getTime())) {
    throw new Error(`Calendario con inicio inválido: ${calendario.inicio}`);
  }
  return fecha;
}

export function momentoDe(calendario: Calendario, minutos: number): Momento {
  const inicio = fechaInicial(calendario);
  const ahora = new Date(inicio.getTime() + minutos * 60_000);

  // El día de la partida cuenta medianoches cruzadas, no bloques de 24 horas:
  // empezar a las 08:20 y avanzar 16 horas es el día 2, no todavía el 1.
  const medianocheInicial = Date.UTC(
    inicio.getUTCFullYear(),
    inicio.getUTCMonth(),
    inicio.getUTCDate(),
  );
  const medianocheActual = Date.UTC(
    ahora.getUTCFullYear(),
    ahora.getUTCMonth(),
    ahora.getUTCDate(),
  );
  const dia =
    Math.round((medianocheActual - medianocheInicial) / (MINUTOS_POR_DIA * 60_000)) + 1;

  return {
    dia,
    ano: ahora.getUTCFullYear(),
    mes: ahora.getUTCMonth() + 1,
    diaDelMes: ahora.getUTCDate(),
    diaSemana: ahora.getUTCDay(),
    hora: ahora.getUTCHours(),
    minuto: ahora.getUTCMinutes(),
  };
}

const dosCifras = (n: number) => String(n).padStart(2, '0');

/** "15:20". La hora sola, para la línea pequeña de cada pasaje. */
export function formatearHora(calendario: Calendario, minutos: number): string {
  const m = momentoDe(calendario, minutos);
  return `${dosCifras(m.hora)}:${dosCifras(m.minuto)}`;
}

/** "D3 · Jueves 9 de abril · 15:20 · despejado" */
export function formatearMomento(
  calendario: Calendario,
  minutos: number,
  clima: string,
): string {
  const m = momentoDe(calendario, minutos);

  const nombreDia = (calendario.diasSemana ?? DIAS_ES)[m.diaSemana] ?? '';
  const nombreMes = (calendario.meses ?? MESES_ES)[m.mes - 1] ?? '';

  // El año solo aparece cuando el mundo le ha puesto etiqueta. En un mundo
  // contemporáneo, escribir "2026" en cada cabecera es ruido.
  const fecha = calendario.etiquetaAno
    ? `${nombreDia} ${m.diaDelMes} de ${nombreMes}, ${calendario.etiquetaAno} ${m.ano}`
    : `${nombreDia} ${m.diaDelMes} de ${nombreMes}`;

  const partes = [
    `D${m.dia}`,
    fecha,
    `${dosCifras(m.hora)}:${dosCifras(m.minuto)}`,
    clima.trim(),
  ].filter(Boolean);

  return partes.join(' · ');
}

/**
 * Las bandas.
 *
 * `instante` empieza en 1 y no en 0 a propósito: con cero, diez turnos de
 * pelea podían sumar tres minutos, que es exactamente la queja que este
 * trabajo viene a resolver.
 */
const BANDAS: Record<BandaAvance, [number, number]> = {
  instante: [1, 2],
  breve: [3, 6],
  escena: [12, 25],
  largo: [45, 90],
};

/**
 * Minutos concretos de una banda.
 *
 * La variación dentro de la banda no es adorno: sin ella todas las escenas
 * duran cifras redondas y se ve la maquinaria por debajo.
 */
export function minutosDeBanda(
  banda: BandaAvance,
  aleatorio: () => number = Math.random,
): number {
  const [min, max] = BANDAS[banda];
  return min + Math.floor(aleatorio() * (max - min + 1));
}

/** Cuántos `instante` seguidos se toleran antes de forzar el avance. */
const INSTANTES_SEGUIDOS_TOLERADOS = 3;

/**
 * El motor corrige al modelo cuando se atasca.
 *
 * Un modelo que narra momento a momento tiende a pedir `instante` sin parar, y
 * el reloj deja de avanzar aunque el jugador lleve media hora leyendo.
 */
export function bandaEfectiva(banda: BandaAvance, instantesSeguidos: number): BandaAvance {
  return banda === 'instante' && instantesSeguidos >= INSTANTES_SEGUIDOS_TOLERADOS
    ? 'breve'
    : banda;
}

export function mismoDiaCalendario(calendario: Calendario, a: number, b: number): boolean {
  const ma = momentoDe(calendario, a);
  const mb = momentoDe(calendario, b);
  return ma.dia === mb.dia;
}

// --- Los saltos -----------------------------------------------------------

/** Los tres destinos que se quedan dentro del día. */
const SALTOS_MISMO_DIA: DestinoSalto[] = ['mas_tarde', 'esa_tarde', 'esa_noche'];

export function cruzaDeDia(destino: DestinoSalto): boolean {
  return !SALTOS_MISMO_DIA.includes(destino);
}

/** Hora de aterrizaje de cada destino, en minutos desde medianoche. */
const FRANJAS: Record<DestinoSalto, [number, number] | null> = {
  mas_tarde: null, // relativo: +2 a +4 horas
  esa_tarde: [15 * 60, 17 * 60],
  esa_noche: [20 * 60, 22 * 60],
  dia_siguiente: [7 * 60 + 30, 9 * 60],
  dias_despues: [8 * 60, 10 * 60],
  semana_despues: [8 * 60, 10 * 60],
};

const DIAS_ADELANTE: Record<DestinoSalto, [number, number]> = {
  mas_tarde: [0, 0],
  esa_tarde: [0, 0],
  esa_noche: [0, 0],
  dia_siguiente: [1, 1],
  dias_despues: [2, 4],
  semana_despues: [7, 9],
};

const entre = (min: number, max: number, aleatorio: () => number) =>
  min + Math.floor(aleatorio() * (max - min + 1));

/**
 * Convierte un destino semántico en un minuto concreto.
 *
 * Devuelve también el destino **efectivo**: 'mas_tarde' desde las once de la
 * noche cruzaría medianoche, y entonces deja de ser un salto del mismo día y
 * pasa a ser uno que hay que ofrecer al jugador. Quien llama necesita saberlo.
 */
export function minutoDeSalto(
  calendario: Calendario,
  ahora: number,
  destino: DestinoSalto,
  aleatorio: () => number = Math.random,
): { minuto: number; destinoEfectivo: DestinoSalto } {
  const m = momentoDe(calendario, ahora);
  const minutoDelDia = m.hora * 60 + m.minuto;

  if (destino === 'mas_tarde') {
    const salto = entre(120, 240, aleatorio);
    return minutoDelDia + salto >= MINUTOS_POR_DIA
      ? minutoDeSalto(calendario, ahora, 'dia_siguiente', aleatorio)
      : { minuto: ahora + salto, destinoEfectivo: 'mas_tarde' };
  }

  const franja = FRANJAS[destino]!;
  const [diasMin, diasMax] = DIAS_ADELANTE[destino];
  const dias = entre(diasMin, diasMax, aleatorio);
  const horaObjetivo = entre(franja[0], franja[1], aleatorio);

  let minuto = ahora - minutoDelDia + dias * MINUTOS_POR_DIA + horaObjetivo;

  // Un salto siempre avanza. Pedir 'esa tarde' a las seis de la tarde empuja
  // al día siguiente en vez de retroceder el reloj.
  if (minuto <= ahora) minuto += MINUTOS_POR_DIA;

  const destinoEfectivo = cruzaDeDia(destino)
    ? destino
    : mismoDiaCalendario(calendario, ahora, minuto)
      ? destino
      : 'dia_siguiente';

  return { minuto, destinoEfectivo };
}
