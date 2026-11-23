/**
 * La tirada de 2d6 de una acción incierta (F8).
 *
 * El árbitro propone clave, oposición, acto y factores; esto calcula el
 * modificador, los dados, el resultado y el coste. Todo es puro: la misma
 * semilla da siempre los mismos dados, y rebobinar no cambia el resultado.
 * El Narrador recibe `textoDeResultado`, nunca una cifra.
 */

import { createHash } from 'node:crypto';
import type { BandaLetra, SistemaMundo, TipoFactor } from '@umbral/shared';
import { bandaIndice } from './economia.js';
import { normalizar } from './memoria/validar-hechos.js';

export interface IntentoSaneado {
  clave: string;
  oposicion: string;
  acto: string;
  factores: { tipo: TipoFactor; aFavor: boolean; anula: boolean }[];
}

export type Resultado = 'exito' | 'exito_con_coste' | 'fallo';

export type Coste =
  | { tipo: 'condicion'; condicion: string; turnos: number; claves: string[]; resta: number }
  | { tipo: 'relacion'; con: string }
  | { tipo: 'objeto'; objetoId: string; nombre: string };

export interface ResultadoTirada {
  resultado: Resultado;
  modificador: number;
  dados: [number, number] | null;
  costes: Coste[];
}

export interface ConfigTirada {
  tirada: SistemaMundo['tirada'];
  costesPorClave: SistemaMundo['costesPorClave'];
}

export interface ContextoTirada {
  oposicionEsPersonaje: boolean;
  inventario: { objetoId: string; nombre: string }[];
}

/** Lo que cuesta una tirada a medias o fallida si el mundo no dice otra cosa para esa clave. */
const COSTE_POR_DEFECTO = {
  exitoConCoste: { tipo: 'cansado', turnos: 2, resta: -1 },
  fallo: { tipo: 'herido', turnos: 3, resta: -1 },
} as const;

/** Los primeros 4 bytes de sha256(turnoId + clave), como uint32. */
export function semillaDe(turnoId: string, clave: string): number {
  return createHash('sha256').update(turnoId + clave).digest().readUInt32BE(0);
}

export function mulberry32(semilla: number): () => number {
  let a = semilla >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function costeDeCondicion(
  clave: string,
  config: ConfigTirada,
  cual: 'exitoConCoste' | 'fallo',
): Extract<Coste, { tipo: 'condicion' }> {
  const de = config.costesPorClave[clave]?.[cual];
  if (de) {
    return { tipo: 'condicion', condicion: de.tipo, turnos: de.turnos, claves: [...de.claves], resta: de.resta };
  }
  const d = COSTE_POR_DEFECTO[cual];
  return { tipo: 'condicion', condicion: d.tipo, turnos: d.turnos, claves: [clave], resta: d.resta };
}

export function resolverIntento(
  intento: IntentoSaneado,
  valorProtagonista: number,
  indiceDificultad: number,
  restaCondiciones: number,
  config: ConfigTirada,
  contexto: ContextoTirada,
  semilla: number,
  bandas: BandaLetra[],
): ResultadoTirada {
  const { cortes, margen, topeFactores, sueloAnula, clavesSociales } = config.tirada;

  let base = bandaIndice(valorProtagonista, bandas) - indiceDificultad;
  if (intento.factores.some((f) => f.anula)) base = Math.max(base, sueloAnula);
  const suma = intento.factores.reduce((n, f) => n + (f.aFavor ? 1 : -1), 0);
  const factores = Math.max(-topeFactores, Math.min(topeFactores, suma));
  const modificador = base + factores - restaCondiciones;

  let resultado: Resultado;
  let dados: [number, number] | null = null;
  if (modificador >= margen) resultado = 'exito';
  else if (modificador <= -margen) resultado = 'fallo';
  else {
    const r = mulberry32(semilla);
    dados = [1 + Math.floor(r() * 6), 1 + Math.floor(r() * 6)];
    const total = dados[0] + dados[1] + modificador;
    resultado = total >= cortes.exito ? 'exito' : total >= cortes.exitoConCoste ? 'exito_con_coste' : 'fallo';
  }

  const costes: Coste[] = [];
  if (resultado === 'exito_con_coste') costes.push(costeDeCondicion(intento.clave, config, 'exitoConCoste'));
  if (resultado === 'fallo') {
    const acto = ` ${normalizar(intento.acto)} `;
    const objeto = contexto.inventario.find((o) => {
      const nombre = normalizar(o.nombre);
      return nombre !== '' && acto.includes(` ${nombre} `);
    });
    costes.push(
      objeto
        ? { tipo: 'objeto', objetoId: objeto.objetoId, nombre: objeto.nombre }
        : costeDeCondicion(intento.clave, config, 'fallo'),
    );
    if (contexto.oposicionEsPersonaje && clavesSociales.includes(intento.clave)) {
      costes.push({ tipo: 'relacion', con: intento.oposicion });
    }
  }
  return { resultado, modificador, dados, costes };
}

/** El resultado en palabras para el Narrador: sin dados, sin modificador, sin letras. */
export function textoDeResultado(r: ResultadoTirada): string {
  if (r.resultado === 'exito') return 'Lo consigues.';
  const condicion = r.costes.find((c) => c.tipo === 'condicion');
  const objeto = r.costes.find((c) => c.tipo === 'objeto');
  const relacion = r.costes.some((c) => c.tipo === 'relacion');
  const partes: string[] = [];
  if (objeto) partes.push(`pierdes ${objeto.nombre}`);
  else if (condicion) partes.push(`quedas ${condicion.condicion}`);
  if (relacion) partes.push('la relación con quien se te opone se resiente');
  if (r.resultado === 'exito_con_coste') {
    return `Lo consigues, pero te cuesta${partes.length ? `: ${partes.join(', y ')}` : ''}.`;
  }
  return `No lo consigues${partes.length ? `, y ${partes.join(', y ')}` : ''}.`;
}
