import { cargarConfig, type Config } from './config.js';
import { crearDb, type Db } from './db/client.js';
import { migrar } from './db/migrate.js';
import { crearEmbeddings, type ProveedorEmbeddings } from './embeddings/index.js';
import { ConReintentos, ProveedorAnthropic, ProveedorSimulado } from './llm/index.js';
import type { ProveedorModelo } from './llm/provider.js';
import { jsonDeDemostracion, textoDeDemostracion } from './llm/demo.js';

export interface Contexto {
  config: Config;
  db: Db;
  proveedor: ProveedorModelo;
  embeddings: ProveedorEmbeddings;
}

export async function crearContexto(configParcial?: Partial<Config>): Promise<Contexto> {
  const config = { ...cargarConfig(), ...configParcial };

  const db = await crearDb({
    tipo: config.tipoBd,
    ...(config.tipoBd === 'pglite' ? { ruta: config.rutaPglite } : { url: config.databaseUrl }),
  });
  await migrar(db);

  const proveedor =
    config.proveedorModelo === 'anthropic'
      ? new ConReintentos(
          new ProveedorAnthropic({
            apiKey: config.anthropicApiKey,
            modeloNarrador: config.modeloNarrador,
            modeloDirector: config.modeloDirector,
          }),
        )
      : // Sin clave, el proveedor simulado tira de los ganchos de demostración:
        // el motor funciona entero, solo la prosa es de relleno.
        new ConReintentos(
          new ProveedorSimulado({
            alGenerarJson: jsonDeDemostracion,
            alGenerarTexto: textoDeDemostracion,
          }),
        );

  return { config, db, proveedor, embeddings: crearEmbeddings(config) };
}
