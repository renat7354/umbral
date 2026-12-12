import type {
  CrearHistoriaPeticion,
  FichaPersonaje,
  HistoriaCompleta,
  HistoriaResumen,
  MundoResumen,
  EcoVisible,
  RegistroVisible,
  RespuestaMemoria,
  ResumenCoste,
} from '@umbral/shared';
import type { EventoMotor } from './eventos.js';

/**
 * Código para "no hay nadie al otro lado".
 *
 * No es un estado HTTP porque no hubo respuesta: `fetch` ni siquiera llegó a
 * conectar. Merece número propio porque es el error MÁS probable de esta
 * aplicación —el motor se arranca a mano, en un portátil— y porque el lector
 * tiene que poder distinguirlo para enseñar qué hacer en vez de un fallo genérico.
 */
export const SIN_SERVIDOR = 0;

const MENSAJE_SIN_SERVIDOR =
  'No hay servidor. El lector está en pie pero no encuentra al motor.';

/**
 * Los estados con los que un intermediario dice "no alcanzo al de atrás".
 *
 * En desarrollo la web la sirve Vite, que hace de proxy hacia el motor, y con
 * el motor caído NO falla la conexión: responde 502 con el cuerpo vacío. Es
 * decir, un `fetch` que "funciona" significa exactamente lo mismo que uno que
 * no conecta, y hay que tratarlo igual. Lo mismo valdrá el día que haya un
 * nginx o un Vercel delante.
 *
 * Un 500 NO entra aquí: ese lo manda el motor, que está vivo y se ha roto por
 * dentro. Decirle al jugador que arranque el servidor sería mandarlo a mirar
 * al sitio equivocado.
 */
const ESTADOS_SIN_MOTOR = new Set([502, 503, 504]);

/** La ruta de la imagen. La sesión viaja por cookie, así que vale un `<img src>`. */
export function urlRetrato(historiaId: string, alias: string, variante: string): string {
  return `/api/historias/${historiaId}/retratos/${alias}/${variante}`;
}

export class ErrorApi extends Error {
  constructor(
    mensaje: string,
    readonly codigo: number,
  ) {
    super(mensaje);
  }

  /** ¿Es que el motor no está, en vez de que haya respondido mal? */
  get sinServidor(): boolean {
    return this.codigo === SIN_SERVIDOR;
  }
}

/**
 * `fetch` rechaza con un TypeError cuando no puede conectar, y su mensaje es
 * "Failed to fetch": jerga del navegador, en inglés, delante de un jugador.
 */
async function conectar(ruta: string, opciones: RequestInit): Promise<Response> {
  try {
    return await fetch(ruta, opciones);
  } catch {
    throw new ErrorApi(MENSAJE_SIN_SERVIDOR, SIN_SERVIDOR);
  }
}

async function pedir<T>(ruta: string, opciones: RequestInit = {}): Promise<T> {
  const respuesta = await conectar(ruta, {
    credentials: 'include',
    headers: opciones.body ? { 'content-type': 'application/json' } : {},
    ...opciones,
  });

  if (!respuesta.ok) {
    if (ESTADOS_SIN_MOTOR.has(respuesta.status)) {
      throw new ErrorApi(MENSAJE_SIN_SERVIDOR, SIN_SERVIDOR);
    }
    const cuerpo = (await respuesta.json().catch(() => ({}))) as { error?: string };
    throw new ErrorApi(cuerpo.error ?? 'Algo ha fallado', respuesta.status);
  }
  return respuesta.status === 204 ? (undefined as T) : ((await respuesta.json()) as T);
}

export interface Salud {
  ok: boolean;
  proveedor: string;
  narradorReal: boolean;
  aviso: string | null;
  embeddings: string;
}

export const api = {
  salud: () => pedir<Salud>('/api/salud'),

  entrar: (clave: string) =>
    pedir<{ ok: true }>('/api/entrar', { method: 'POST', body: JSON.stringify({ clave }) }),

  salir: () => pedir<{ ok: true }>('/api/salir', { method: 'POST' }),

  mundos: () => pedir<MundoResumen[]>('/api/mundos'),

  /**
   * Gasto de hoy y del mes, para el aviso de gasto. `ultimosTurnos=1` acota el
   * resumen por paso (sin él recorre todas las partidas en cada turno);
   * `hoyUsd` y `mesUsd` salen por fecha y no dependen de ese parámetro.
   */
  coste: () => pedir<ResumenCoste>('/api/coste?ultimosTurnos=1'),

  historias: () => pedir<HistoriaResumen[]>('/api/historias'),

  historia: (id: string) => pedir<HistoriaCompleta>(`/api/historias/${id}`),

  crearHistoria: (datos: CrearHistoriaPeticion) =>
    pedir<{ id: string }>('/api/historias', { method: 'POST', body: JSON.stringify(datos) }),

  borrarHistoria: (id: string) =>
    pedir<{ ok: true }>(`/api/historias/${id}`, { method: 'DELETE' }),

  rebobinar: (turnoId: string) =>
    pedir<{ ok: true }>(`/api/turnos/${turnoId}/rebobinar`, { method: 'POST' }),

  activar: (turnoId: string) =>
    pedir<{ ok: true }>(`/api/turnos/${turnoId}/activar`, { method: 'POST' }),

  memoria: (historiaId: string) =>
    pedir<RespuestaMemoria>(`/api/historias/${historiaId}/memoria`),

  anclar: (hechoId: string, anclado: boolean) =>
    pedir<{ ok: true }>(`/api/hechos/${hechoId}`, {
      method: 'PATCH',
      body: JSON.stringify({ anclado }),
    }),

  borrarHecho: (hechoId: string) =>
    pedir<{ ok: true }>(`/api/hechos/${hechoId}`, { method: 'DELETE' }),

  personaje: (historiaId: string, personajeId: string) =>
    pedir<FichaPersonaje>(`/api/historias/${historiaId}/personajes/${personajeId}`),

  ecos: (historiaId: string) => pedir<EcoVisible[]>(`/api/historias/${historiaId}/ecos`),

  /** Tu ficha. La primera vez puede tardar unos segundos: se genera al pedirla. */
  registro: (historiaId: string) =>
    pedir<RegistroVisible>(`/api/historias/${historiaId}/registro`),
};

/**
 * Consume un turno por SSE.
 *
 * Se usa `fetch` en vez de `EventSource` porque hay que enviar un POST con
 * cuerpo. El servidor sigue trabajando aunque aquí se corte la lectura: el
 * post-proceso va detrás del evento 'fin'.
 */
export async function* jugarTurno(
  ruta: string,
  cuerpo: unknown,
): AsyncGenerator<EventoMotor, void, void> {
  const respuesta = await conectar(ruta, {
    method: 'POST',
    credentials: 'include',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(cuerpo),
  });

  if (!respuesta.ok || !respuesta.body) {
    if (ESTADOS_SIN_MOTOR.has(respuesta.status)) {
      throw new ErrorApi(MENSAJE_SIN_SERVIDOR, SIN_SERVIDOR);
    }
    const datos = (await respuesta.json().catch(() => ({}))) as { error?: string };
    throw new ErrorApi(datos.error ?? 'No se pudo generar el turno', respuesta.status);
  }

  const lector = respuesta.body.getReader();
  const decodificador = new TextDecoder();
  let pendiente = '';

  for (;;) {
    const { done, value } = await lector.read();
    if (done) break;

    pendiente += decodificador.decode(value, { stream: true });
    const bloques = pendiente.split('\n\n');
    pendiente = bloques.pop() ?? '';

    for (const bloque of bloques) {
      if (!bloque.startsWith('data: ')) continue;
      try {
        yield JSON.parse(bloque.slice(6)) as EventoMotor;
      } catch {
        /* un bloque a medias: llegará entero en la siguiente vuelta */
      }
    }
  }
}
