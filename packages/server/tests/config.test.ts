/**
 * El .env tiene que encontrarse aunque el proceso arranque desde otro sitio.
 *
 * Esto existe por un fallo real y muy desagradable: `import 'dotenv/config'`
 * busca el fichero en el directorio desde el que se lanzó el proceso, y el
 * servidor arranca desde `packages/server/`. El `.env` de la raíz se ignoraba
 * entero, en silencio, y todo corría con los valores por defecto del código.
 *
 * Como esos valores por defecto se parecen a los del `.env.example`, nada
 * fallaba a la vista: la aplicación arrancaba, la clave de acceso funcionaba,
 * el puerto era el correcto. Lo único que no pasaba era leer la clave de la
 * API — y el síntoma era que el narrador seguía siendo el simulado sin
 * explicación.
 */

import { afterEach, describe, expect, it, vi } from 'vitest';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buscarEnv, cargarConfig } from '../src/config.js';

const RAIZ_SERVIDOR = fileURLToPath(new URL('..', import.meta.url));
const RAIZ_REPO = fileURLToPath(new URL('../../..', import.meta.url));

describe('buscarEnv', () => {
  it('encuentra un .env subiendo desde un subdirectorio', () => {
    const ficticio = new Set(['/proyecto/.env']);
    const encontrado = buscarEnv('/proyecto/packages/server/src', (ruta) =>
      ficticio.has(ruta.replace(/\\/g, '/')),
    );
    expect(encontrado?.replace(/\\/g, '/')).toBe('/proyecto/.env');
  });

  it('prefiere el más cercano si hay varios', () => {
    const ficticio = new Set(['/proyecto/.env', '/proyecto/packages/server/.env']);
    const encontrado = buscarEnv('/proyecto/packages/server/src', (ruta) =>
      ficticio.has(ruta.replace(/\\/g, '/')),
    );
    expect(encontrado?.replace(/\\/g, '/')).toBe('/proyecto/packages/server/.env');
  });

  it('devuelve null si no hay ninguno, en vez de subir sin fin', () => {
    expect(buscarEnv('/proyecto/packages/server/src', () => false)).toBeNull();
  });

  it('para al llegar a la raíz del sistema de ficheros', () => {
    let consultas = 0;
    buscarEnv('/', () => {
      consultas++;
      return false;
    });
    expect(consultas).toBe(1);
  });

  // La que de verdad importa: desde donde arranca el servidor, ¿llega al
  // fichero de configuración del proyecto?
  it('desde el paquete del servidor alcanza la configuración del proyecto', () => {
    const encontrado = buscarEnv(join(RAIZ_SERVIDOR, 'src'), (ruta) =>
      // En un clon recién hecho no hay .env todavía, pero sí .env.example:
      // comprobamos que la búsqueda llega a la raíz correcta.
      existsSync(ruta) || existsSync(`${ruta}.example`),
    );
    expect(encontrado).not.toBeNull();
    expect(encontrado?.replace(/\\/g, '/')).toBe(
      join(RAIZ_REPO, '.env').replace(/\\/g, '/'),
    );
  });
});

describe('cargarConfig', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('las sugerencias usan Haiku 5.5 por defecto', () => {
    // Con MODELO_RAPIDO vacío (texto() lo trata como no definido), así no
    // depende de lo que haya en el .env local del usuario.
    vi.stubEnv('MODELO_RAPIDO', '');
    expect(cargarConfig().modeloRapido).toBe('claude-haiku-5-5');
  });

  it('el tope diario de retratos vale 5 por defecto', () => {
    vi.stubEnv('TOPE_RETRATOS_USD', '');
    expect(cargarConfig().topeRetratosUsd).toBe(5);
  });

  it('el narrador usa Opus 5.5 por defecto', () => {
    vi.stubEnv('MODELO_NARRADOR', '');
    expect(cargarConfig().modeloNarrador).toBe('claude-opus-5-5');
  });
});
