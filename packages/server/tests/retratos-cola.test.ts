import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { access, mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import type { RetratosMundo } from '@umbral/shared';
import type { Config } from '../src/config.js';
import type { Db } from '../src/db/client.js';
import { guardarMundo } from '../src/db/repos/mundo.js';
import { guardarPersonaje } from '../src/db/repos/personaje.js';
import { gastoDePasoDesde, registrarLlamada } from '../src/db/repos/llamada.js';
import { carpetaDe, type CarpetasRetratos } from '../src/engine/retratos/almacen.js';
import { variantesDe } from '../src/engine/retratos/catalogo.js';
import { crearColaRetratos } from '../src/engine/retratos/cola.js';
import type { Generador } from '../src/engine/retratos/generar.js';
import { crearServidor } from '../src/index.js';
import { fijosDePrueba, MUNDO_ID, mundoDePrueba, personajeDePrueba, sembrar } from './ayuda.js';

const retratos: RetratosMundo = {
  fondoDia: 'dia', fondoNoche: 'noche',
  variantesPropias: [{ id: 'magia', prompt: 'm', pose: 'a-13.jpg', fondo: 'noche', soloEnCombate: false }],
};
const TOTAL = variantesDe(retratos).length;
const existe = (ruta: string) => access(ruta).then(() => true, () => false);

let db: Db, historiaId: string, raiz: string, carpetas: CarpetasRetratos, imagen: Buffer;
const cfg = { topeRetratosUsd: 0.1 } as Config;

beforeEach(async () => {
  cfg.topeRetratosUsd = 0.1;
  ({ db, historiaId } = await sembrar());
  await guardarMundo(db, { ...mundoDePrueba(), retratos });
  raiz = await mkdtemp(join(tmpdir(), 'retratos-cola-'));
  carpetas = { raiz, partidas: join(raiz, 'partidas') };
  imagen = await sharp({ create: { width: 300, height: 200, channels: 3, background: '#789' } }).png().toBuffer();
  const refs = join(raiz, 'retratos', '_referencias');
  await mkdir(join(refs, 'estilo'), { recursive: true });
  await mkdir(join(refs, 'pose'), { recursive: true });
  for (const f of ['a-02.jpg', 'a-03.jpg', 'd-02.webp']) await writeFile(join(refs, 'estilo', f), 'x');
  for (const v of variantesDe(retratos)) if (v.pose) await writeFile(join(refs, 'pose', v.pose), 'x');
});
afterEach(async () => {
  vi.restoreAllMocks();
  await rm(raiz, { recursive: true, force: true });
});

/** Un generador que cuesta lo que una imagen real (1290 tokens a 50 USD/M = 0,0645 USD). */
function falso(falla: (texto: string) => boolean = () => false) {
  const estado = { llamadas: 0 };
  const gen: Generador = async (texto) => {
    estado.llamadas++;
    if (falla(texto)) throw new Error('Gemini: caído');
    await registrarLlamada(db, {
      historiaId: null, turnoId: null, paso: 'retrato', modelo: 'gemini-3.1-flash-image', intento: 1,
      repeticion: false, ok: true, motivoError: null, entrada: 0, salida: 1290, cacheLectura: 0, cacheEscritura: 0, ms: 1,
    });
    return imagen;
  };
  return { gen, estado };
}

async function nacido(id: string, o: { menor?: boolean; edad?: number | null; ancla?: string } = {}) {
  await guardarPersonaje(db, {
    ...personajeDePrueba(id, id), historiaId, anclaVisual: o.ancla ?? 'pelo negro',
    fijos: { ...fijosDePrueba(o.menor ?? false), edad: o.edad === undefined ? 30 : o.edad },
  });
}

describe('gastoDePasoDesde', () => {
  it('suma solo el paso pedido y desde la fecha', async () => {
    const { gen } = falso();
    await gen('x', []);
    await gen('x', []);
    expect(await gastoDePasoDesde(db, 'retrato', '2000-01-01T00:00:00.000Z')).toBeCloseTo(0.129, 3);
    expect(await gastoDePasoDesde(db, 'director', '2000-01-01T00:00:00.000Z')).toBe(0);
    expect(await gastoDePasoDesde(db, 'retrato', '2999-01-01T00:00:00.000Z')).toBe(0);
  });
});

describe('cola de retratos', () => {
  it('un adulto: genera la base y las variantes hasta pasar el tope, y se para', async () => {
    await nacido('nueva');
    const { gen, estado } = falso();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const cola = crearColaRetratos(db, cfg, carpetas, gen);
    cola.encolar(historiaId, 'nueva');
    await cola.vaciar();
    // base (0,0645) -> queda tope -> una variante (0,129) -> ya no.
    expect(estado.llamadas).toBe(2);
    const carpeta = carpetaDe(carpetas, MUNDO_ID, 'nueva', historiaId);
    expect(await existe(join(carpeta, 'neutral.png'))).toBe(true);
    expect(await existe(join(carpeta, 'cara.png'))).toBe(true);
  });

  it('la base se genera aunque el tope ya esté pasado, y las variantes no', async () => {
    await nacido('nueva');
    const { gen, estado } = falso();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    await gen('gasto previo', []);
    await gen('gasto previo', []);
    estado.llamadas = 0;
    const cola = crearColaRetratos(db, cfg, carpetas, gen);
    cola.encolar(historiaId, 'nueva');
    await cola.vaciar();
    expect(estado.llamadas).toBe(1);
  });

  it('un menor, y quien no consta como adulto, no llaman al generador', async () => {
    await nacido('menor', { menor: true, edad: 15 });
    await nacido('sinedad', { menor: true, edad: null });
    const { gen, estado } = falso();
    const cola = crearColaRetratos(db, cfg, carpetas, gen);
    cola.encolar(historiaId, 'menor');
    cola.encolar(historiaId, 'sinedad');
    cola.encolar(historiaId, 'no-existe');
    await cola.vaciar();
    expect(estado.llamadas).toBe(0);
  });

  it('un adulto sin edad conocida pero marcado como no menor sí tiene retrato', async () => {
    await nacido('adulto', { menor: false, edad: null });
    const { gen, estado } = falso();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const cola = crearColaRetratos(db, cfg, carpetas, gen);
    cola.encolar(historiaId, 'adulto');
    await cola.vaciar();
    expect(estado.llamadas).toBeGreaterThan(0);
  });

  it('un personaje del mundo (no nacido en partida) no se genera', async () => {
    const { gen, estado } = falso();
    const cola = crearColaRetratos(db, cfg, carpetas, gen);
    cola.encolar(historiaId, 'kaede');
    await cola.vaciar();
    expect(estado.llamadas).toBe(0);
  });

  it('un mundo sin retratos no genera nada', async () => {
    await guardarMundo(db, { ...mundoDePrueba(), retratos: null });
    await nacido('nueva');
    const { gen, estado } = falso();
    const cola = crearColaRetratos(db, cfg, carpetas, gen);
    cola.encolar(historiaId, 'nueva');
    await cola.vaciar();
    expect(estado.llamadas).toBe(0);
  });

  it('encolar dos veces no duplica', async () => {
    await nacido('nueva');
    const { gen, estado } = falso();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const cola = crearColaRetratos(db, cfg, carpetas, gen);
    cola.encolar(historiaId, 'nueva');
    cola.encolar(historiaId, 'nueva');
    await cola.vaciar();
    expect(estado.llamadas).toBe(2);
  });

  it('reanudar termina las variantes que faltan cuando se sube el tope', async () => {
    await nacido('nueva');
    const { gen, estado } = falso();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const cola = crearColaRetratos(db, cfg, carpetas, gen);
    cola.encolar(historiaId, 'nueva');
    await cola.vaciar();
    expect(estado.llamadas).toBe(2);
    cfg.topeRetratosUsd = 100;
    await cola.reanudar();
    await cola.vaciar();
    expect(estado.llamadas).toBe(TOTAL);
    // Y una vez completo, otra reanudación no hace nada.
    await cola.reanudar();
    await cola.vaciar();
    expect(estado.llamadas).toBe(TOTAL);
  });

  it('reanudar no empieza a nadie: un nacido sin carpeta no se genera; uno con base y sin variantes, sí', async () => {
    await nacido('antiguo');
    await nacido('empezado');
    const empezado = carpetaDe(carpetas, MUNDO_ID, 'empezado', historiaId);
    await mkdir(empezado, { recursive: true });
    for (const f of ['neutral.png', 'cara.png']) await writeFile(join(empezado, f), imagen);
    await writeFile(join(empezado, 'manifiesto.json'), JSON.stringify({ personajeId: 'empezado', rasgosFijados: '', hashAncla: 'x', modelo: 'm', aprobado: false, creadoEn: 'x' }));
    cfg.topeRetratosUsd = 100;
    const { gen, estado } = falso();
    const cola = crearColaRetratos(db, cfg, carpetas, gen);
    await cola.reanudar();
    await cola.vaciar();
    expect(estado.llamadas).toBe(TOTAL - 1);
    expect(await existe(carpetaDe(carpetas, MUNDO_ID, 'antiguo', historiaId))).toBe(false);
  });

  it('un generador que lanza no rompe la cola: el siguiente se procesa', async () => {
    await nacido('roto', { ancla: 'ancla-rota' });
    await nacido('sano', { ancla: 'pelo rojo' });
    const { gen } = falso((t) => t.includes('ancla-rota'));
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const cola = crearColaRetratos(db, cfg, carpetas, gen);
    cola.encolar(historiaId, 'roto');
    cola.encolar(historiaId, 'sano');
    await expect(cola.vaciar()).resolves.toBeUndefined();
    expect(error).toHaveBeenCalled();
    expect(await existe(join(carpetaDe(carpetas, MUNDO_ID, 'sano', historiaId), 'neutral.png'))).toBe(true);
    expect(await existe(join(carpetaDe(carpetas, MUNDO_ID, 'roto', historiaId), 'neutral.png'))).toBe(false);
  });
});

describe('DELETE /api/historias/:id borra sus retratos', () => {
  async function servidor(raizPrueba: string) {
    const { app, ctx } = await crearServidor(
      { rutaPglite: '', claveAcceso: 'prueba', proveedorModelo: 'simulado', anthropicApiKey: '', geminiApiKey: '' },
      { raiz: raizPrueba },
    );
    await app.ready();
    const entrada = await app.inject({ method: 'POST', url: '/api/entrar', payload: { clave: 'prueba' } });
    return { app, ctx, cookie: entrada.headers['set-cookie'] as string };
  }

  it('borra la carpeta de la historia y deja las demás', async () => {
    const { app, ctx, cookie } = await servidor(raiz);
    try {
      const { guardarMundo: g } = await import('../src/db/repos/mundo.js');
      await g(ctx.db, mundoDePrueba());
      const crear = await app.inject({
        method: 'POST', url: '/api/historias', headers: { cookie },
        payload: { mundoId: MUNDO_ID, nombreJugador: 'Nadie', descripcionJugador: 'Un pasajero.', protagonistaAdulto: true },
      });
      const id = (crear.json() as { id: string }).id;
      const suya = carpetaDe(ctx.carpetas, MUNDO_ID, 'x', id);
      const ajena = carpetaDe(ctx.carpetas, MUNDO_ID, 'x', 'otra_historia');
      for (const c of [suya, ajena]) { await mkdir(c, { recursive: true }); await writeFile(join(c, 'neutral.png'), 'png'); }
      const r = await app.inject({ method: 'DELETE', url: `/api/historias/${id}`, headers: { cookie } });
      expect(r.statusCode).toBe(200);
      expect(await existe(suya)).toBe(false);
      expect(await existe(ajena)).toBe(true);
    } finally {
      await app.close();
      await ctx.db.cerrar();
    }
  });

  it('un id con «..» no se sale de la carpeta de retratos', async () => {
    const { app, ctx, cookie } = await servidor(raiz);
    try {
      const fuera = join(raiz, 'packages', 'server', 'datos', 'intocable');
      await mkdir(fuera, { recursive: true });
      await writeFile(join(fuera, 'a.txt'), 'a');
      const r = await app.inject({
        method: 'DELETE', url: `/api/historias/${encodeURIComponent('../intocable')}`, headers: { cookie },
      });
      expect(r.statusCode).toBe(200);
      expect(await existe(join(fuera, 'a.txt'))).toBe(true);
    } finally {
      await app.close();
      await ctx.db.cerrar();
    }
  });
});
