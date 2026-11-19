/**
 * La prosa de las partidas que jugó el controlador (2026-11-19), leída tal
 * cual de `fuentes/`: las cinco de E0 (`e0-*.txt`) y las acusaciones públicas
 * de F2 (`acusaciones-*.txt`). No se toca.
 *
 * Clave: '<fichero>#<turno>', por ejemplo 'e0-2#3' o 'acusaciones-1#2'
 * (turno contado desde 1).
 */

import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const DIR = join(dirname(fileURLToPath(import.meta.url)), 'fuentes');

function leer(nombre: string): [string, { accion: string; prosa: string }][] {
  const texto = readFileSync(join(DIR, nombre), 'utf8').replace(/\r\n/g, '\n');
  const base = nombre.replace(/\.txt$/, '');
  return texto
    .split('\n=== > ')
    .slice(1)
    .map((bloque, i) => {
      const [accion, , ...resto] = bloque.split('\n');
      return [`${base}#${i + 1}`, { accion: accion!.trim(), prosa: resto.join('\n').trim() }];
    });
}

export const PROSAS_E0: Record<string, { accion: string; prosa: string }> = Object.fromEntries(
  readdirSync(DIR)
    .filter((f) => /^(e0-\d+|acusaciones-\d+)\.txt$/.test(f))
    .sort()
    .flatMap(leer),
);
