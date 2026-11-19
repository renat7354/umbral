/**
 * `npm run coste`: cuánto cuesta jugar. Pregunta al servidor si está en marcha;
 * si no, abre la base directamente. Nunca imprime la clave ni la cookie.
 */

import { cargarConfig } from './config.js';
import { crearDb } from './db/client.js';
import { migrar } from './db/migrate.js';
import { BaseDeDatosOcupada } from './db/cerrojo.js';
import { resumenPorPaso } from './db/repos/llamada.js';
import { firmaDeSesion } from './util/sesion.js';
import { ErrorDeArgumentos, formatearResumen, leerArgumentos } from './coste-texto.js';
import type { ResumenCoste } from '@umbral/shared';

let args: ReturnType<typeof leerArgumentos>;
try {
  args = leerArgumentos(process.argv.slice(2));
} catch (error) {
  if (!(error instanceof ErrorDeArgumentos)) throw error;
  console.error(error.message);
  process.exit(1);
}
const config = cargarConfig();

/** El servidor respondió con un error: no se cae a la base, se cuenta y se sale. */
class ErrorDelServidor extends Error {}

/** `null` solo si no hay servidor (la conexión falla). */
async function delServidor(): Promise<ResumenCoste | null> {
  const q = new URLSearchParams();
  if (args.ultimosTurnos) q.set('ultimosTurnos', String(args.ultimosTurnos));
  if (args.historiaId) q.set('historiaId', args.historiaId);
  if (args.desde) q.set('desde', args.desde);
  if (args.hasta) q.set('hasta', args.hasta);
  let r: Response;
  try {
    r = await fetch(`http://localhost:${config.puerto}/api/coste?${q}`, {
      headers: { cookie: `umbral_sesion=${firmaDeSesion(config.claveAcceso)}` },
    });
  } catch {
    return null; // no hay servidor
  }
  if (!r.ok) {
    let detalle = '';
    try {
      const cuerpo = (await r.json()) as { error?: unknown };
      if (typeof cuerpo.error === 'string') detalle = `: ${cuerpo.error}`;
    } catch {
      /* sin cuerpo JSON */
    }
    throw new ErrorDelServidor(`El servidor respondió ${r.status} a /api/coste${detalle}`);
  }
  return (await r.json()) as ResumenCoste;
}

async function deLaBase(): Promise<ResumenCoste | null> {
  try {
    const db = await crearDb({ tipo: 'pglite', ruta: config.rutaPglite });
    try {
      await migrar(db);
      return await resumenPorPaso(db, args);
    } finally {
      await db.cerrar();
    }
  } catch (error) {
    if (error instanceof BaseDeDatosOcupada) {
      console.error('La base la tiene otro proceso y el servidor no respondió. Arranca el servidor o ciérralo.');
      return null;
    }
    throw error;
  }
}

let resumen: ResumenCoste | null;
try {
  resumen = (await delServidor()) ?? (await deLaBase());
} catch (error) {
  if (!(error instanceof ErrorDelServidor)) throw error;
  console.error(error.message);
  process.exit(1);
}
if (resumen) console.log(formatearResumen(resumen));
else process.exitCode = 1;
