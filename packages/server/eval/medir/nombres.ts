/**
 * Medida 2 de G7. La "primera presentación aparente" es el primer turno en que
 * el nombre sale en un párrafo de diálogo (empieza por raya). Es una heurística
 * más floja que la de F7 (que separa la réplica del inciso): sirve para contar.
 */

import { normalizar } from './lexico.js';

export interface PersonajeMedido {
  id: string;
  nombre: string;
  alias: string[];
}

export interface NombreAdelantado {
  personajeId: string;
  nombre: string;
  /** Índice del turno de la primera presentación aparente, o null si no la hubo. */
  turnoPresentacion: number | null;
  /** Veces que el nombre aparece antes de presentarse. */
  apariciones: number;
  turnosConAparicion: number;
}

/** Nombre completo, nombre de pila (3 letras o más) y alias que son nombres (con mayúscula). */
export function formasDelNombre(nombre: string, alias: string[]): string[] {
  const completo = normalizar(nombre);
  const pila = completo.split(' ')[0] ?? '';
  const formas = [completo];
  if (pila.length >= 3 && pila !== completo) formas.push(pila);
  for (const a of alias) {
    if (/^[A-ZÁÉÍÓÚÑ]/.test(a.trim())) formas.push(normalizar(a));
  }
  return [...new Set(formas)];
}

function contar(texto: string, formas: string[]): number {
  const n = ` ${normalizar(texto)} `;
  // Las formas largas primero, para no contar dos veces "ysolde marr" y "ysolde".
  const ordenadas = [...formas].sort((a, b) => b.length - a.length);
  let resto = n;
  let total = 0;
  for (const forma of ordenadas) {
    const partes = resto.split(` ${forma} `);
    total += partes.length - 1;
    resto = partes.join(' · ');
  }
  return total;
}

function esDialogo(parrafo: string): boolean {
  return /^\s*[—―]/.test(parrafo);
}

export function nombresAntesDePresentar(
  turnos: { indice: number; prosa: string }[],
  personajes: PersonajeMedido[],
  nombreJugador: string,
): NombreAdelantado[] {
  const jugador = formasDelNombre(nombreJugador, []);
  const resultado: NombreAdelantado[] = [];
  for (const p of personajes) {
    const formas = formasDelNombre(p.nombre, p.alias).filter((f) => !jugador.includes(f));
    if (formas.length === 0) continue;

    let turnoPresentacion: number | null = null;
    let apariciones = 0;
    let turnosConAparicion = 0;
    for (const t of turnos) {
      const parrafos = t.prosa.split(/\n+/);
      const enDialogo = parrafos.some((par) => esDialogo(par) && contar(par, formas) > 0);
      if (enDialogo) {
        turnoPresentacion = t.indice;
        break;
      }
      const n = contar(t.prosa, formas);
      apariciones += n;
      if (n > 0) turnosConAparicion += 1;
    }
    if (apariciones > 0) {
      resultado.push({
        personajeId: p.id,
        nombre: p.nombre,
        turnoPresentacion,
        apariciones,
        turnosConAparicion,
      });
    }
  }
  return resultado;
}
