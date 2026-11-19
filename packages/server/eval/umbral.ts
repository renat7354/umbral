/**
 * Barre el umbral del rescate de citas sobre un JSON de resultados del banco,
 * sin llamar a ningún modelo. Uso:
 *
 *   npx tsx packages/server/eval/umbral.ts packages/server/eval/resultados/<fichero>.json
 *
 * Elige el umbral que dé 0 inventados guardados con menos falsos positivos
 * (Open Question del diseño). El conjunto reservado lo comprueba al cierre.
 */

import { readFileSync } from 'node:fs';
import { CASOS } from './casos-extractor.js';
import { cargadorDeMundos } from './contexto.js';
import type { Ejecucion } from './informe.js';
import { barrerUmbrales, contarBarridas } from './pasar.js';

const ruta = process.argv[2];
if (!ruta) {
  console.error('  Falta el fichero: npx tsx packages/server/eval/umbral.ts <resultados.json>');
  process.exit(1);
}
const ejecucion = JSON.parse(readFileSync(ruta, 'utf8')) as Ejecucion;
const casoDe = (id: string) => CASOS.find((c) => c.id === id);
const { barridas, saltadas } = contarBarridas(ejecucion.respuestas, casoDe);
const filas = barrerUmbrales(
  ejecucion.respuestas,
  casoDe,
  cargadorDeMundos(),
  [0.6, 0.65, 0.7, 0.75, 0.8, 0.85, 0.9, 0.95],
);
console.log(`\n  ${ejecucion.modelo} · ${ejecucion.fecha} · ${ejecucion.respuestas.length} respuestas (${barridas} barridas, ${saltadas} saltadas: con error o sin caso, p. ej. reservados)\n`);
console.log('  | umbral | inventados guardados | falsos positivos | descartes |');
console.log('  | --- | --- | --- | --- |');
for (const f of filas) {
  console.log(`  | ${f.umbral.toFixed(2)} | ${f.inventadosGuardados} | ${f.falsosPositivos} | ${f.descartes} |`);
}
console.log('');
