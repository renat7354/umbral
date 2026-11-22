/**
 * Dónde aparece un nombre en un texto, con sus posiciones en el original, y si
 * se dijo dentro de una réplica. Reutiliza el buscador del validador de hechos
 * (`tokens`, `formasDe`) para que no haya dos maneras de reconocer un nombre.
 */

import { formasDe, tokens } from './memoria/validar-hechos.js';
import { esAliasEpiteto } from '../worlds/loader.js';

export interface PersonajeNombrable {
  id: string;
  nombre: string;
  alias: string[];
  epiteto: string;
  /** Si la forma suelta igual al id («mira», «sero») es también una palabra común. Las demás formas no se ven afectadas. */
  nombreEsPalabra: boolean;
  conocidoDesdeElInicio: boolean;
}

export interface Tramo {
  id: string;
  inicio: number;
  fin: number;
}

/** En forma normalizada (minúsculas, sin tildes), como las palabras de `tokens`. */
export const ARTICULOS: ReadonlySet<string> = new Set(['el', 'la', 'los', 'las']);
export const TITULOS: ReadonlySet<string> = new Set(['doctor', 'doctora', 'senor', 'senora', 'don', 'dona', 'director', 'directora', 'profesor', 'profesora']);

/** El apellido suelto: la última palabra («Midoriya»), o la que sigue al título («Bosc»). Un nombre que es descripción («El Afinador») no da nada. */
function apellidoSuelto(nombre: string): string[] | null {
  const ps = tokens(nombre).map((t) => t.palabra);
  const i = ARTICULOS.has(ps[0] ?? '') ? 1 : 0;
  if (TITULOS.has(ps[i] ?? '')) {
    const siguiente = ps[i + 1];
    return siguiente && siguiente.length >= 3 ? [siguiente] : null;
  }
  if (i === 1 || ps.length < 2) return null;
  const ultima = ps[ps.length - 1]!;
  return ultima.length >= 3 ? [ultima] : null;
}

/** Las formas de su nombre: el completo, el de pila, el apellido suelto y los alias que son nombres (nunca los epítetos). */
/** El nombre sin lo que va entre paréntesis: «Toshinori Yagi (All Might)» → «Toshinori Yagi». */
export function nombreSinParentesis(nombre: string): string {
  return nombre.replace(/\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim();
}

export function formasDelNombre(p: PersonajeNombrable): string[][] {
  const nombre = nombreSinParentesis(p.nombre);
  const formas = formasDe(
    nombre,
    p.alias.filter((a) => !esAliasEpiteto(a)),
  );
  const apellido = apellidoSuelto(nombre);
  if (apellido && !formas.some((f) => f.length === 1 && f[0] === apellido[0])) formas.push(apellido);
  return formas;
}

/** Si en `pos` empieza una frase: inicio de texto o de línea, tras un signo final, una raya o una comilla de apertura (no tras dos puntos).*/
export function inicioDeFrase(texto: string, pos: number): boolean {
  // Hacia atrás solo por los blancos: no se copia el texto anterior entero.
  let i = pos;
  while (i > 0 && /\s/.test(texto[i - 1]!)) {
    if (texto[i - 1] === '\n') return true;
    i -= 1;
  }
  if (i === 0) return true;
  return /[.!?…—―«“¿¡]/.test(texto[i - 1]!);
}

/** Las formas de los nombres, por su primera palabra. Se calcula una vez y vale para muchos textos. */
export interface IndiceDeFormas {
  porPrimera: Map<string, { p: PersonajeNombrable; forma: string[] }[]>;
}

let indicesCalculados = 0;

/** Cuántos índices se han calculado desde que arrancó el proceso (para las pruebas de coste). */
export function contadorDeIndices(): number {
  return indicesCalculados;
}

export function indiceDeFormas(personajes: PersonajeNombrable[]): IndiceDeFormas {
  indicesCalculados += 1;
  // Cada token solo mira las formas que empiezan por él.
  // Se indexan en el orden de `personajes`, así que los empates se resuelven igual que antes.
  const porPrimera = new Map<string, { p: PersonajeNombrable; forma: string[] }[]>();
  for (const p of personajes) {
    for (const forma of formasDelNombre(p)) {
      const primera = forma[0];
      if (primera === undefined) continue;
      const lista = porPrimera.get(primera);
      if (lista) lista.push({ p, forma });
      else porPrimera.set(primera, [{ p, forma }]);
    }
  }
  return { porPrimera };
}

export function tramosDeNombres(texto: string, personajes: PersonajeNombrable[] | IndiceDeFormas): Tramo[] {
  const { porPrimera } = Array.isArray(personajes) ? indiceDeFormas(personajes) : personajes;
  const ts = tokens(texto);
  const ps = ts.map((t) => t.palabra);
  const candidatos: (Tramo & { palabras: number })[] = [];
  for (let i = 0; i < ps.length; i++) {
    for (const { p, forma } of porPrimera.get(ps[i]!) ?? []) {
      if (!forma.every((w, k) => ps[i + k] === w)) continue;
      const inicio = ts[i]!.inicio;
      const fin = ts[i + forma.length - 1]!.fin;
      // Solo la forma que es el id («mira», «sero») puede ser una palabra común; las demás se buscan siempre.
      if (p.nombreEsPalabra && forma.length === 1 && forma[0] === p.id) {
        const primera = texto[inicio] ?? '';
        const conMayuscula = primera !== primera.toLowerCase();
        if (!conMayuscula || inicioDeFrase(texto, inicio)) continue;
      }
      candidatos.push({ id: p.id, inicio, fin, palabras: forma.length });
    }
  }
  candidatos.sort((a, b) => a.inicio - b.inicio || b.palabras - a.palabras);
  const out: Tramo[] = [];
  for (const c of candidatos) {
    const ultimo = out[out.length - 1];
    if (!ultimo || c.inicio >= ultimo.fin) out.push({ id: c.id, inicio: c.inicio, fin: c.fin });
  }
  return out;
}

/**
 * Los tramos de un párrafo que dice un personaje. En un párrafo de diálogo
 * (empieza por raya), las partes entre rayas alternan: la 1.ª, 3.ª… las dice el
 * personaje; la 2.ª, 4.ª… son incisos del narrador. Lo que va entre «» también
 * es una réplica, esté donde esté.
 */
export function segmentosDeReplica(parrafo: string): { inicio: number; fin: number }[] {
  const out: { inicio: number; fin: number }[] = [];
  const sangria = parrafo.length - parrafo.trimStart().length;
  if (/^[—―]/.test(parrafo.trimStart())) {
    const rayas = [...parrafo.matchAll(/[—―]/g)].map((m) => m.index);
    for (let k = 0; k < rayas.length; k += 2) {
      const inicio = rayas[k]! + 1;
      const fin = k + 1 < rayas.length ? rayas[k + 1]! : parrafo.length;
      if (inicio >= sangria && fin > inicio) out.push({ inicio, fin });
    }
  }
  for (const m of parrafo.matchAll(/«([^»]*)»/g)) {
    out.push({ inicio: m.index + 1, fin: m.index + 1 + m[1]!.length });
  }
  return out.sort((a, b) => a.inicio - b.inicio);
}

/** Si la prosa dice el nombre de `p` dentro de una réplica (nunca en un inciso ni en la narración). */
export function nombreEnReplica(prosa: string, p: PersonajeNombrable): boolean {
  for (const parrafo of prosa.split('\n')) {
    const segmentos = segmentosDeReplica(parrafo);
    if (segmentos.length === 0) continue;
    for (const t of tramosDeNombres(parrafo, [p])) {
      if (segmentos.some((s) => t.inicio >= s.inicio && t.fin <= s.fin)) return true;
    }
  }
  return false;
}
