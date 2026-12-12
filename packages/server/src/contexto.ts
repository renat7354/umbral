import { dirname } from 'node:path';
import { cargarConfig, type Config } from './config.js';
import { crearDb, type Db } from './db/client.js';
import { migrar } from './db/migrate.js';
import { crearEmbeddings, type ProveedorEmbeddings } from './embeddings/index.js';
import { ConRegistro, ConReintentos, ProveedorAnthropic, ProveedorSimulado } from './llm/index.js';
import type { ProveedorModelo } from './llm/provider.js';
import { jsonDeDemostracion, textoDeDemostracion } from './llm/demo.js';
import { confiarEnCertificadosDelSistema } from './util/certificados.js';
import { DIRECTORIO_MUNDOS } from './worlds/loader.js';
import { crearColaRetratos, type ColaRetratos } from './engine/retratos/cola.js';
import { generadorGemini } from './engine/retratos/gemini.js';
import { carpetasRetratos, type CarpetasRetratos } from './engine/retratos/almacen.js';

export interface Contexto {
  config: Config;
  db: Db;
  proveedor: ProveedorModelo;
  embeddings: ProveedorEmbeddings;
  /** La única fuente de las carpetas de retratos del servidor: la raíz del proyecto y la de las partidas. */
  carpetas: CarpetasRetratos;
  /** Sin `GEMINI_API_KEY` no hay cola y nada genera retratos. */
  retratos: ColaRetratos | null;
}

export async function crearContexto(
  configParcial?: Partial<Config>,
  opciones: { raiz?: string } = {},
): Promise<Contexto> {
  const config = { ...cargarConfig(), ...configParcial };

  // Antes de crear el proveedor, porque si no la primera llamada a la API
  // fallaría con un error de certificado en cualquier máquina con antivirus
  // que inspeccione HTTPS o detrás de un proxy corporativo.
  confiarEnCertificadosDelSistema();

  const db = await crearDb({
    tipo: config.tipoBd,
    ...(config.tipoBd === 'pglite' ? { ruta: config.rutaPglite } : { url: config.databaseUrl }),
  });
  await migrar(db);

  const proveedor =
    config.proveedorModelo === 'anthropic'
      ? new ConReintentos(
          new ConRegistro(
            new ProveedorAnthropic({
              apiKey: config.anthropicApiKey,
              modeloNarrador: config.modeloNarrador,
              modeloDirector: config.modeloDirector,
              modeloRapido: config.modeloRapido,
            }),
            db,
          ),
        )
      : // Sin clave, el proveedor simulado tira de los ganchos de demostración:
        // el motor funciona entero, solo la prosa es de relleno.
        new ConReintentos(
          new ConRegistro(
            new ProveedorSimulado({
              alGenerarJson: jsonDeDemostracion,
              alGenerarTexto: textoDeDemostracion,
            }),
            db,
          ),
        );

  const carpetas = carpetasRetratos(opciones.raiz ?? dirname(DIRECTORIO_MUNDOS), config);
  const retratos = config.geminiApiKey ? crearColaRetratos(db, config, carpetas, generadorGemini(db, config)) : null;
  return { config, db, proveedor, embeddings: crearEmbeddings(config), carpetas, retratos };
}
