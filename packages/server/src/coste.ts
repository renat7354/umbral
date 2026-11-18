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
import { formatearResumen, leerArgumentos } from './coste-texto.js';
import type { ResumenCoste } from '@umbral/shared';

const args = leerArgumentos(process.argv.slice(2));
const config = cargarConfig();

async function delServidor(): Promise<ResumenCoste | null> {
  const q = new URLSearchParams();
  if (args.ultimosTurnos) q.set('ultimosTurnos', String(args.ultimosTurnos));
  if (args.historiaId) q.set('historiaId', args.historiaId);
  if (args.desde) q.set('desde', args.desde);
  if (args.hasta) q.set('hasta', args.hasta);
  try {
    const r = await fetch(`http://localhost:${config.puerto}/api/coste?${q}`, {
      headers: { cookie: `umbral_sesion=${firmaDeSesion(config.claveAcceso)}` },
    });
    if (!r.ok) {
      console.error(`El servidor respondió ${r.status} a /api/coste.`);
      return null;
    }
    return (await r.json()) as ResumenCoste;
  } catch {
    return null; // no hay servidor
  }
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

const resumen = (await delServidor()) ?? (await deLaBase());
if (resumen) console.log(formatearResumen(resumen));
else process.exitCode = 1;
