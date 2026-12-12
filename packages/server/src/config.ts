import { config as cargarDotenv } from 'dotenv';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * Busca el `.env` subiendo desde este fichero hasta la raíz del repositorio.
 *
 * No basta con `import 'dotenv/config'`: eso mira en el directorio desde el
 * que se lanzó el proceso, y el servidor arranca desde `packages/server/`.
 * El resultado era silencioso y desconcertante — la configuración de la raíz
 * se ignoraba entera y todo corría con los valores por defecto del código,
 * que casualmente se parecían a los del ejemplo.
 */
export function buscarEnv(
  desde: string,
  existe: (ruta: string) => boolean = existsSync,
): string | null {
  let directorio = desde;

  for (let subida = 0; subida < 8; subida++) {
    const candidato = join(directorio, '.env');
    if (existe(candidato)) return candidato;

    const padre = dirname(directorio);
    if (padre === directorio) break;
    directorio = padre;
  }
  return null;
}

function cargarEntorno(): void {
  const encontrado = buscarEnv(dirname(fileURLToPath(import.meta.url)));
  // Sin fichero se sigue con los valores por defecto y con lo que haya en el
  // entorno del proceso, que es lo correcto en producción.
  cargarDotenv(encontrado ? { path: encontrado } : {});
}

cargarEntorno();

function texto(clave: string, pordefecto: string): string {
  const valor = process.env[clave];
  return valor === undefined || valor === '' ? pordefecto : valor;
}

function numero(clave: string, pordefecto: number): number {
  const valor = Number(process.env[clave]);
  return Number.isFinite(valor) && valor > 0 ? valor : pordefecto;
}

export interface Config {
  proveedorModelo: 'anthropic' | 'simulado';
  anthropicApiKey: string;
  modeloNarrador: string;
  modeloDirector: string;
  /** Para las tareas pequeñas del post-proceso. */
  modeloRapido: string;
  proveedorEmbeddings: 'ninguno' | 'openai' | 'voyage';
  openaiApiKey: string;
  voyageApiKey: string;
  tipoBd: 'pglite' | 'postgres';
  rutaPglite: string;
  databaseUrl: string;
  puerto: number;
  claveAcceso: string;
  /** Sin clave no hay retratos y nada falla. */
  geminiApiKey: string;
  modeloRetrato: string;
  /** Gasto diario máximo de la generación automática de retratos, en USD. */
  topeRetratosUsd: number;
}

export function cargarConfig(): Config {
  const proveedorPedido = texto('PROVEEDOR_MODELO', 'simulado');
  const clave = texto('ANTHROPIC_API_KEY', '');

  // Si se pide Anthropic sin clave, degradamos al simulado en vez de reventar
  // al arrancar: así la aplicación siempre abre y el aviso se ve en pantalla.
  const proveedorModelo: Config['proveedorModelo'] =
    proveedorPedido === 'anthropic' && clave !== '' ? 'anthropic' : 'simulado';

  return {
    proveedorModelo,
    anthropicApiKey: clave,
    modeloNarrador: texto('MODELO_NARRADOR', 'claude-opus-5-5'),
    modeloDirector: texto('MODELO_DIRECTOR', 'claude-sonnet-5'),
    modeloRapido: texto('MODELO_RAPIDO', 'claude-haiku-5-5'),
    proveedorEmbeddings: texto('PROVEEDOR_EMBEDDINGS', 'ninguno') as Config['proveedorEmbeddings'],
    openaiApiKey: texto('OPENAI_API_KEY', ''),
    voyageApiKey: texto('VOYAGE_API_KEY', ''),
    tipoBd: texto('TIPO_BD', 'pglite') as Config['tipoBd'],
    rutaPglite: texto('RUTA_PGLITE', './datos/umbral'),
    databaseUrl: texto('DATABASE_URL', ''),
    puerto: numero('PUERTO', 8787),
    claveAcceso: texto('CLAVE_ACCESO', 'umbral'),
    geminiApiKey: texto('GEMINI_API_KEY', ''),
    modeloRetrato: texto('MODELO_RETRATO', 'gemini-3.1-flash-image'),
    topeRetratosUsd: numero('TOPE_RETRATOS_USD', 5),
  };
}

/** Para que la interfaz pueda avisar de que está jugando sin modelo real. */
export function avisoDeProveedor(config: Config): string | null {
  if (config.proveedorModelo === 'anthropic') return null;
  if (texto('PROVEEDOR_MODELO', 'simulado') === 'anthropic') {
    return 'Pediste el modelo real pero falta ANTHROPIC_API_KEY: se está usando el narrador simulado.';
  }
  return 'Narrador simulado: la mecánica funciona entera, pero la prosa es de relleno. Pon tu clave en .env para jugar de verdad.';
}
