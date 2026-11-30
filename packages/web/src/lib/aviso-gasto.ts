/**
 * El aviso de gasto: cuándo decirle al jugador que lleva gastado más de lo
 * previsto. La lógica es pura (sin DOM ni red) para poder probarla entera; el
 * lector solo la conecta con `GET /api/coste` y con `localStorage`.
 *
 * Avisa una vez por umbral cruzado en cada periodo y nunca bloquea nada.
 */

export interface Umbrales {
  diaUsd: number;
  mesUsd: number;
}

export const UMBRALES_POR_DEFECTO: Umbrales = { diaUsd: 2, mesUsd: 30 };

function positivo(valor: unknown, defecto: number): number {
  const n = typeof valor === 'number' ? valor : typeof valor === 'string' ? Number(valor) : NaN;
  return Number.isFinite(n) && n > 0 ? n : defecto;
}

/** Lee VITE_AVISO_DIA_USD / VITE_AVISO_MES_USD; si faltan o no son > 0, el valor por defecto. */
export function umbralesDe(entorno: Record<string, unknown>): Umbrales {
  return {
    diaUsd: positivo(entorno.VITE_AVISO_DIA_USD, UMBRALES_POR_DEFECTO.diaUsd),
    mesUsd: positivo(entorno.VITE_AVISO_MES_USD, UMBRALES_POR_DEFECTO.mesUsd),
  };
}

interface Visto {
  clave: string;
  usd: number;
  avisado: boolean;
}

/** Lo que ya se avisó, por periodo. Es lo que se guarda en localStorage. */
export interface AvisosVistos {
  dia: Visto | null;
  mes: Visto | null;
}

export const AVISOS_VACIOS: AvisosVistos = { dia: null, mes: null };

export interface Decision {
  mensaje: string | null;
  vistos: AvisosVistos;
}

/** «2,03 USD»: coma decimal, dos decimales. */
export function formatoUsd(usd: number): string {
  return `${usd.toFixed(2).replace('.', ',')} USD`;
}

const dos = (n: number) => String(n).padStart(2, '0');

/** Mira un periodo: devuelve lo que hay que guardar y si toca avisar ahora. */
function mirarPeriodo(
  gasto: number,
  umbral: number,
  clave: string,
  visto: Visto | null,
): { visto: Visto; avisar: boolean } {
  // Periodo nuevo: otra clave, o el gasto bajó (el servidor ya cambió de periodo).
  const nuevo = !visto || visto.clave !== clave || gasto < visto.usd - 0.0001;
  let avisado = nuevo ? false : visto.avisado;
  let avisar = false;
  if (gasto >= umbral && !avisado) {
    avisar = true;
    avisado = true;
  }
  return { visto: { clave, usd: gasto, avisado }, avisar };
}

/**
 * Pura. `ahora` da las claves de periodo (fecha local: AAAA-MM-DD y AAAA-MM).
 * Un periodo es nuevo si su clave cambió o si el gasto bajó respecto al visto.
 */
export function decidirAviso(
  gasto: { hoyUsd: number; mesUsd: number },
  vistos: AvisosVistos,
  umbrales: Umbrales,
  ahora: Date,
): Decision {
  const claveMes = `${ahora.getFullYear()}-${dos(ahora.getMonth() + 1)}`;
  const claveDia = `${claveMes}-${dos(ahora.getDate())}`;
  const dia = mirarPeriodo(gasto.hoyUsd, umbrales.diaUsd, claveDia, vistos.dia);
  const mes = mirarPeriodo(gasto.mesUsd, umbrales.mesUsd, claveMes, vistos.mes);

  let mensaje: string | null = null;
  if (dia.avisar && mes.avisar) {
    mensaje = `Hoy llevas ${formatoUsd(gasto.hoyUsd)} · este mes, ${formatoUsd(gasto.mesUsd)}`;
  } else if (dia.avisar) {
    mensaje = `Hoy llevas ${formatoUsd(gasto.hoyUsd)}`;
  } else if (mes.avisar) {
    mensaje = `Este mes llevas ${formatoUsd(gasto.mesUsd)}`;
  }
  return { mensaje, vistos: { dia: dia.visto, mes: mes.visto } };
}

export const CLAVE_ALMACEN = 'umbral.avisoGasto';

function esVisto(v: unknown): v is Visto | null {
  if (v === null) return true;
  if (typeof v !== 'object') return false;
  const o = v as Record<string, unknown>;
  return typeof o.clave === 'string' && typeof o.usd === 'number' && typeof o.avisado === 'boolean';
}

/** try/catch; con algo ilegible o sin almacén, AVISOS_VACIOS. */
export function leerVistos(almacen: Pick<Storage, 'getItem'> | null): AvisosVistos {
  if (!almacen) return AVISOS_VACIOS;
  try {
    const crudo = almacen.getItem(CLAVE_ALMACEN);
    if (!crudo) return AVISOS_VACIOS;
    const o = JSON.parse(crudo) as Record<string, unknown> | null;
    if (!o || typeof o !== 'object' || !('dia' in o) || !('mes' in o)) return AVISOS_VACIOS;
    if (!esVisto(o.dia) || !esVisto(o.mes)) return AVISOS_VACIOS;
    return { dia: o.dia, mes: o.mes };
  } catch {
    return AVISOS_VACIOS;
  }
}

/** try/catch; si falla, no hace nada. */
export function guardarVistos(almacen: Pick<Storage, 'setItem'> | null, v: AvisosVistos): void {
  if (!almacen) return;
  try {
    almacen.setItem(CLAVE_ALMACEN, JSON.stringify(v));
  } catch {
    // Sin almacén el lector funciona igual: como mucho se repite un aviso.
  }
}
