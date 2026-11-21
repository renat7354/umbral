/**
 * Saca frases candidatas para el banco de la puerta de una COPIA de los datos.
 * Solo lee. Excluye U.A. Escribe un JSON con, por frase, el mundo, la entrada
 * del jugador y si la versión reducida de R1 la marca (para equilibrar el banco).
 *
 *   npm run puerta:candidatas -- --datos <copia>/umbral --salida <candidatas.json>
 */

import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { crearDb } from '../../src/db/client.js';
import { ramaHasta } from '../../src/db/repos/turno.js';
import { frasesDe, frasesQueSeApoderan } from '../medir/protagonista.js';
import { palabras } from '../medir/lexico.js';

const MUNDO_EXCLUIDO = 'ua-el-asiento-vacio';
/** Pronombres que señalan al protagonista en segunda persona (ya normalizados). */
const DE_TI = new Set(['te', 'tu', 'ti', 'contigo', 'tuyo', 'tuya']);

function fallar(mensaje: string): never {
  console.error(`\n  ✗ ${mensaje}\n`);
  process.exit(1);
}

async function main(): Promise<void> {
  const argv = process.argv.slice(2);
  const valor = (n: string) => {
    const i = argv.indexOf(n);
    return i >= 0 ? argv[i + 1] : undefined;
  };
  const datos = valor('--datos');
  const salida = valor('--salida');
  if (!datos || !salida) fallar('Uso: npm run puerta:candidatas -- --datos <copia> --salida <json>');
  if (/packages[\\/]server[\\/]datos/i.test(resolve(datos))) fallar('Usa una copia de los datos.');
  if (/packages[\\/]server[\\/]datos/i.test(resolve(salida))) {
    fallar('La salida no puede caer dentro de los datos del usuario.');
  }

  const db = await crearDb({ tipo: 'pglite', ruta: resolve(datos) });
  try {
    const { rows: historias } = await db.query<{
      id: string;
      mundo_id: string;
      turno_actual_id: string | null;
    }>(`SELECT id, mundo_id, turno_actual_id FROM historia WHERE mundo_id <> $1`, [MUNDO_EXCLUIDO]);

    const candidatas: { mundo: string; frase: string; entrada: string; marcada: boolean }[] = [];
    for (const h of historias) {
      if (!h.turno_actual_id) continue;
      for (const t of await ramaHasta(db, h.turno_actual_id)) {
        const marcadas = new Set(frasesQueSeApoderan(t.prosa, t.entradaJugador).map((m) => m.frase));
        for (const frase of frasesDe(t.prosa)) {
          // Solo frases que hablan del protagonista: las marcadas o las que lo nombran con un pronombre.
          if (!marcadas.has(frase) && !palabras(frase).some((p) => DE_TI.has(p))) continue;
          candidatas.push({ mundo: h.mundo_id, frase, entrada: t.entradaJugador, marcada: marcadas.has(frase) });
        }
      }
    }
    writeFileSync(resolve(salida), JSON.stringify(candidatas, null, 2), 'utf8');
    console.log(`\n  ${candidatas.length} candidatas en ${resolve(salida)}.\n`);
  } finally {
    await db.cerrar();
  }
}

main().catch((error: unknown) => fallar(error instanceof Error ? error.message : String(error)));
