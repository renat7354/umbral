import 'dotenv/config';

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
  proveedorEmbeddings: 'ninguno' | 'openai' | 'voyage';
  openaiApiKey: string;
  voyageApiKey: string;
  tipoBd: 'pglite' | 'postgres';
  rutaPglite: string;
  databaseUrl: string;
  puerto: number;
  claveAcceso: string;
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
    modeloNarrador: texto('MODELO_NARRADOR', 'claude-opus-5'),
    modeloDirector: texto('MODELO_DIRECTOR', 'claude-sonnet-5'),
    proveedorEmbeddings: texto('PROVEEDOR_EMBEDDINGS', 'ninguno') as Config['proveedorEmbeddings'],
    openaiApiKey: texto('OPENAI_API_KEY', ''),
    voyageApiKey: texto('VOYAGE_API_KEY', ''),
    tipoBd: texto('TIPO_BD', 'pglite') as Config['tipoBd'],
    rutaPglite: texto('RUTA_PGLITE', './datos/umbral'),
    databaseUrl: texto('DATABASE_URL', ''),
    puerto: numero('PUERTO', 8787),
    claveAcceso: texto('CLAVE_ACCESO', 'umbral'),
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
