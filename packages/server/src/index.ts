import Fastify from 'fastify';
import cors from '@fastify/cors';
import { crearContexto } from './contexto.js';
import { registrarRutas } from './rutas.js';
import { avisoDeProveedor, type Config } from './config.js';
import { cargarMundosDeDisco } from './worlds/loader.js';
import { BaseDeDatosOcupada } from './db/cerrojo.js';

export async function crearServidor(configParcial?: Partial<Config>) {
  const ctx = await crearContexto(configParcial);

  const app = Fastify({
    logger: { level: 'warn' },
    // Los pasajes largos y las biblias de mundo no caben en el límite de serie.
    bodyLimit: 4 * 1024 * 1024,
  });

  await app.register(cors, {
    origin: (origen, cb) => cb(null, true),
    credentials: true,
  });

  await registrarRutas(app, ctx);
  return { app, ctx };
}

async function arrancar() {
  const { app, ctx } = await crearServidor();

  // Los mundos de /worlds se cargan en cada arranque: así editar un mundo a
  // mano y reiniciar es todo el ciclo de trabajo de contenido que hace falta.
  const cargados = await cargarMundosDeDisco(ctx.db);

  await app.listen({ port: ctx.config.puerto, host: '0.0.0.0' });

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
