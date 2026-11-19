/**
 * La prosa de las cinco partidas que jugó el controlador para medir E0
 * (2026-11-19), leída tal cual de `fuentes/e0-*.txt`. No se toca.
 *
 * Clave: 'e0-<n>#<turno>' (turno contado desde 1).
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
    .filter((f) => /^e0-\d+\.txt$/.test(f))
    .sort()
    .flatMap(leer),
);
