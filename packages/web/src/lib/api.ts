import type {
  FichaPersonaje,
  HistoriaCompleta,
  HistoriaResumen,
  MundoResumen,
  RespuestaMemoria,
} from '@umbral/shared';
import type { EventoMotor } from './eventos.js';

export class ErrorApi extends Error {
  constructor(
    mensaje: string,
    readonly codigo: number,
  ) {
    super(mensaje);
  }
}

async function pedir<T>(ruta: string, opciones: RequestInit = {}): Promise<T> {
  const respuesta = await fetch(ruta, {
    credentials: 'include',
    headers: opciones.body ? { 'content-type': 'application/json' } : {},
    ...opciones,
  });

  if (!respuesta.ok) {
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

  historias: () => pedir<HistoriaResumen[]>('/api/historias'),

  historia: (id: string) => pedir<HistoriaCompleta>(`/api/historias/${id}`),

  crearHistoria: (datos: {
    mundoId: string;
    titulo?: string;
    nombreJugador: string;
    descripcionJugador: string;
  }) => pedir<{ id: string }>('/api/historias', { method: 'POST', body: JSON.stringify(datos) }),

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
  const respuesta = await fetch(ruta, {
    method: 'POST',
    credentials: 'include',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(cuerpo),
  });

  if (!respuesta.ok || !respuesta.body) {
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
