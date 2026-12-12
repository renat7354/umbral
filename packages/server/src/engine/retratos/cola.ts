/**
 * La generación automática de los retratos de quien nace en partida.
 *
 * Una cola en memoria que procesa de uno en uno: la base (siempre, es una sola
 * imagen y evita la silueta) y, mientras quede tope diario, las variantes. Si el
 * tope se agota, se para hasta la próxima `reanudar` (al arrancar, y al encolar
 * después de haberse parado), que solo retoma a quien ya tiene la base empezada.
 * Nada de aquí llega al turno: los errores van a `console.error`.
 */

import { access } from 'node:fs/promises';
import { join } from 'node:path';
import type { Config } from '../../config.js';
import type { Db } from '../../db/client.js';
import { obtenerHistoria } from '../../db/repos/historia.js';
import { gastoDePasoDesde } from '../../db/repos/llamada.js';
import { obtenerMundo } from '../../db/repos/mundo.js';
import { obtenerPersonaje } from '../../db/repos/personaje.js';
import { esMenor } from '../menores.js';
import { carpetaDe, carpetaReferencias, type CarpetasRetratos } from './almacen.js';
import {
  generarBase, generarVariantes, puedeTenerRetrato, type Generador, type PersonajeParaRetrato,
} from './generar.js';

export interface ColaRetratos {
  /** Idempotente; ignora menores, sin ancla visual, mundos sin retratos y personajes que no nacieron en la partida. */
  encolar(historiaId: string, personajeId: string): void;
  /** Personajes de partida con la generación empezada (manifiesto o neutral.png) y algo sin hacer. */
  reanudar(): Promise<void>;
  /** Para los tests: espera a que acabe todo lo encolado. */
  vaciar(): Promise<void>;
}

const existe = (ruta: string) => access(ruta).then(() => true, () => false);

/** Medianoche local del servidor, en ISO: el día del tope. */
function inicioDelDiaLocal(): string {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d.toISOString();
}

/**
 * Encola a los presentes que nacieron en esta partida. Sin `await` en quien llama:
 * un fallo aquí no puede llegar al turno, así que se queda en el log.
 */
export async function encolarNacidos(db: Db, cola: ColaRetratos, historiaId: string, ids: readonly string[]): Promise<void> {
  try {
    for (const id of ids) {
      if ((await obtenerPersonaje(db, id))?.historiaId === historiaId) cola.encolar(historiaId, id);
    }
  } catch (error) {
    console.error('  retratos: no se pudo encolar —', error instanceof Error ? error.message : error);
  }
}

export function crearColaRetratos(db: Db, cfg: Config, carpetas: CarpetasRetratos, gen: Generador): ColaRetratos {
  const refs = carpetaReferencias(carpetas.raiz);
  const pendientes = new Set<string>();
  let cadena: Promise<void> = Promise.resolve();
  let parada = false;

  const sobreElTope = async () => (await gastoDePasoDesde(db, 'retrato', inicioDelDiaLocal())) >= cfg.topeRetratosUsd;

  async function procesar(historiaId: string, personajeId: string): Promise<void> {
    const historia = await obtenerHistoria(db, historiaId);
    const personaje = await obtenerPersonaje(db, personajeId);
    const mundo = historia ? await obtenerMundo(db, historia.mundoId) : null;
    if (!historia || !personaje || !mundo?.retratos || personaje.historiaId !== historiaId) return;
    const p: PersonajeParaRetrato = {
      id: personajeId,
      anclaVisual: personaje.anclaVisual ?? '',
      edad: personaje.fijos.edad ?? null,
      // Adulto es lo que dice `esMenor`: lo desconocido cuenta como menor.
      menor: await esMenor(db, historiaId, personajeId),
      retratos: mundo.retratos,
    };
    if (!puedeTenerRetrato(p)) return;
    const carpeta = carpetaDe(carpetas, mundo.id, personajeId, historiaId);
    // `cara.png` es lo último que escribe la base: sin ella, la base no está.
    if (!(await existe(join(carpeta, 'cara.png')))) await generarBase(p, carpeta, refs, gen);
    const conTope: Generador = async (texto, imagenes) => {
      if (await sobreElTope()) {
        parada = true;
        throw new Error('tope diario de retratos alcanzado');
      }
      return gen(texto, imagenes);
    };
    await generarVariantes(p, carpeta, refs, conTope);
  }

  function meter(historiaId: string, personajeId: string): void {
    const clave = `${historiaId}|${personajeId}`;
    if (pendientes.has(clave)) return;
    pendientes.add(clave);
    cadena = cadena.then(async () => {
      try {
        await procesar(historiaId, personajeId);
      } catch (error) {
        console.error(`  retratos: falló «${personajeId}» —`, error instanceof Error ? error.message : error);
      } finally {
        pendientes.delete(clave);
      }
    });
  }

  async function buscarYMeter(): Promise<void> {
    parada = false;
    const { rows } = await db.query<{ id: string; historia_id: string; mundo_id: string }>(
      `SELECT p.id, p.historia_id, p.mundo_id FROM personaje p JOIN mundo m ON m.id = p.mundo_id
        WHERE p.historia_id IS NOT NULL AND m.retratos IS NOT NULL`,
    );
    // Solo quien ya tiene la generación empezada: los demás (las partidas
    // antiguas) entran por `encolar` cuando vuelven a escena.
    for (const f of rows) {
      const carpeta = carpetaDe(carpetas, f.mundo_id, f.id, f.historia_id);
      if ((await existe(join(carpeta, 'manifiesto.json'))) || (await existe(join(carpeta, 'neutral.png')))) meter(f.historia_id, f.id);
    }
  }

  const reanudar = (): Promise<void> => {
    cadena = cadena.then(() =>
      buscarYMeter().catch((error) => {
        console.error('  retratos: no se pudo reanudar —', error instanceof Error ? error.message : error);
      }),
    );
    return cadena;
  };

  return {
    encolar(historiaId, personajeId) {
      meter(historiaId, personajeId);
      // Parada por el tope: puede que ya sea otro día o se haya subido el tope.
      if (parada) void reanudar();
    },
    reanudar,
    async vaciar() {
      let esperada: Promise<void>;
      do {
        esperada = cadena;
        await esperada;
      } while (esperada !== cadena);
    },
  };
}
