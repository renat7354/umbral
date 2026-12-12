import Fastify from 'fastify';
import cors from '@fastify/cors';
import { crearContexto } from './contexto.js';
import { registrarRutas } from './rutas.js';
import { avisoDeProveedor, type Config } from './config.js';
import { cargarMundosDeDisco, sembrarVinculosEnPartidasExistentes } from './worlds/loader.js';
import { BaseDeDatosOcupada } from './db/cerrojo.js';
import type { Db } from './db/client.js';
import { rellenarProtagonistaMenor } from './db/migrate.js';
import { rellenarPresentaciones } from './db/repos/conocidos.js';

export async function crearServidor(configParcial?: Partial<Config>, opciones: { raiz?: string } = {}) {
  const ctx = await crearContexto(configParcial, opciones);

  const app = Fastify({
    logger: { level: 'warn' },
    // Los pasajes largos y las biblias de mundo no caben en el límite de serie.
    bodyLimit: 4 * 1024 * 1024,
  });

  /*
   * Un cuerpo vacío con `content-type: application/json` es válido.
   *
   * Fastify lo rechaza de serie con un 400, y un DELETE sin cuerpo que lleva
   * esa cabecera es lo que manda medio cliente HTTP del mundo —incluido el mío
   * mientras probaba, que se pasó diez minutos "borrando" partidas que seguían
   * ahí—. El lector no cae en ello porque solo pone la cabecera cuando hay
   * cuerpo, pero depender de eso es frágil y el fallo no se parece en nada a
   * su causa.
   */
  app.addContentTypeParser(
    'application/json',
    { parseAs: 'string' },
    (_peticion, cuerpo, hecho) => {
      const texto = (cuerpo as string).trim();
      if (texto === '') return hecho(null, {});
      try {
        hecho(null, JSON.parse(texto));
      } catch (error) {
        // Un JSON roto lo manda el cliente, así que es un 400 y no un 500. El
        // analizador de serie lo marcaba y el nuestro tiene que hacerlo igual.
        const fallo = error as Error & { statusCode?: number };
        fallo.statusCode = 400;
        hecho(fallo, undefined);
      }
    },
  );

  await app.register(cors, {
    origin: (origen, cb) => cb(null, true),
    credentials: true,
  });

  await registrarRutas(app, ctx);
  return { app, ctx };
}

/**
 * Lo que hace el arranque con la base ya migrada. Cargar los mundos va
 * primero y, si un mundo falla, el servidor no arranca. Sembrar los vínculos
 * (con su tipo) y rellenar si el protagonista es menor son extras: si fallan,
 * queda en el log y el servidor arranca igual; un null cuenta como menor, que
 * es el lado seguro. Devuelve los nombres de los mundos cargados.
 */
export async function prepararArranque(db: Db): Promise<string[]> {
  const cargados = await cargarMundosDeDisco(db);
  try {
    await sembrarVinculosEnPartidasExistentes(db);
  } catch (err) {
    console.error('No se pudieron sembrar los vínculos en partidas existentes:', err);
  }
  try {
    const rellenadas = await rellenarProtagonistaMenor(db);
    if (rellenadas > 0) console.log(`  Partidas con la edad del protagonista rellenada: ${rellenadas}`);
  } catch (err) {
    console.error('No se pudo rellenar si el protagonista es menor:', err);
  }
  try {
    const presentadas = await rellenarPresentaciones(db);
    if (presentadas > 0) console.log(`  Presentaciones rellenadas en partidas existentes: ${presentadas}`);
  } catch (err) {
    console.error('No se pudieron rellenar las presentaciones:', err);
  }
  return cargados;
}

async function arrancar() {
  const { app, ctx } = await crearServidor();

  // Los mundos de /worlds se cargan en cada arranque: así editar un mundo a
  // mano y reiniciar es todo el ciclo de trabajo de contenido que hace falta.
  const cargados = await prepararArranque(ctx.db);

  await app.listen({ port: ctx.config.puerto, host: '0.0.0.0' });
  // Sin esperar: los retratos que faltan se generan de fondo.
  void ctx.retratos?.reanudar();

  const aviso = avisoDeProveedor(ctx.config);
  console.log(`\n  Umbral escuchando en http://localhost:${ctx.config.puerto}`);
  console.log(`  Mundos cargados: ${cargados.length ? cargados.join(', ') : 'ninguno'}`);
  console.log(`  Narrador: ${ctx.proveedor.esReal ? 'Claude' : 'simulado'}`);
  if (aviso) console.log(`\n  ⚠  ${aviso}`);
  console.log('');
}

// Solo arranca si se ejecuta directamente, no al importarlo desde las pruebas.
if (process.argv[1]?.includes('index.ts') || process.argv[1]?.includes('index.js')) {
  arrancar().catch((error) => {
    // Este caso tiene explicación y solución: no hace falta una traza.
    if (error instanceof BaseDeDatosOcupada) {
      console.error(`\n  ${error.message}\n`);
      process.exit(1);
    }
    console.error('No se pudo arrancar:', error);
    process.exit(1);
  });
}
