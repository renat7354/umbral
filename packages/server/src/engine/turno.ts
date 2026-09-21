/**
 * La orquestación de un turno.
 *
 * El orden importa y no es negociable:
 *
 *   precarga (sin IA) → Director → Narrador (en streaming) → **responder** →
 *   post-proceso
 *
 * El post-proceso va detrás de la respuesta a propósito. Extraer memoria,
 * mover estados y empujar hilos cuesta varios segundos, y hacer esperar al
 * jugador por trabajo que no va a leer es la forma más tonta de arruinar el
 * ritmo de una lectura.
 */

import type { CosteTurno, DecisionDirector, Turno } from '@umbral/shared';
import type { Db } from '../db/client.js';
import type { ProveedorModelo, Uso } from '../llm/provider.js';
import type { ProveedorEmbeddings } from '../embeddings/index.js';
import { nuevoId } from '../util/id.js';
import { fijarTurnoActual, obtenerHistoria } from '../db/repos/historia.js';
import { guardarTurno } from '../db/repos/turno.js';
import { montarEntradaDirector } from './precarga.js';
import { dirigir } from './director.js';
import { montarContextoNarracion, narrar } from './narrador.js';
import { postprocesar } from './postproceso.js';

export interface OpcionesTurno {
  db: Db;
  proveedor: ProveedorModelo;
  embeddings?: ProveedorEmbeddings;
  historiaId: string;
  entradaJugador: string;
  /** La nota del "así no": rebobinar dirigiendo en vez de volver a tirar. */
  notaDelJugador?: string | null;
  /** Para regenerar: el turno del que debe colgar el nuevo. */
  padreForzado?: string | null;
}

export type EventoMotor =
  | { tipo: 'pensando'; fase: 'director' | 'narrador' }
  | { tipo: 'decision'; decision: DecisionDirector; descartes: string[] }
  | { tipo: 'fragmento'; texto: string }
  | { tipo: 'fin'; turno: Turno }
  | { tipo: 'error'; mensaje: string };

/**
 * Genera un turno y va emitiendo lo que ocurre.
 *
 * El consumidor recibe el evento 'fin' en cuanto el turno está guardado. El
 * post-proceso arranca justo después y se puede esperar con la promesa que
 * devuelve `postprocesoEnCurso`.
 */
export async function* jugarTurno(
  opciones: OpcionesTurno,
): AsyncGenerator<EventoMotor, void, void> {
  const { db, proveedor, historiaId } = opciones;

  // Cronómetro por fase. La latencia hasta la primera palabra es lo que decide
  // si el turno se siente vivo o colgado, y sin medirla solo se puede suponer.
  const cronometro = { inicio: Date.now(), precarga: 0, director: 0, narrador: 0 };
  const marcar = () => Date.now() - cronometro.inicio;

  yield { tipo: 'pensando', fase: 'director' };

  const { entrada, turnoPadre, candidatos } = await montarEntradaDirector(db, {
    historiaId,
    entradaJugador: opciones.entradaJugador,
    notaDelJugador: opciones.notaDelJugador ?? null,
    ...(opciones.embeddings ? { embeddings: opciones.embeddings } : {}),
  });

  const padre =
    opciones.padreForzado !== undefined && opciones.padreForzado !== null
      ? { id: opciones.padreForzado, indice: (turnoPadre?.indice ?? 0) }
      : turnoPadre;

  cronometro.precarga = marcar();

  const { decision, uso: usoDirector, descartes } = await dirigir(proveedor, entrada);
  cronometro.director = marcar();
  yield { tipo: 'decision', decision, descartes };

  yield { tipo: 'pensando', fase: 'narrador' };

  const contexto = await montarContextoNarracion(db, historiaId, entrada, decision, candidatos);

  let prosa = '';
  let usoNarrador: Uso = { entrada: 0, salida: 0, cacheados: 0 };

  let primeraPalabra = 0;

  for await (const fragmento of narrar(proveedor, contexto)) {
    if (fragmento.tipo === 'texto' && fragmento.texto) {
      if (!primeraPalabra) primeraPalabra = marcar();
      prosa += fragmento.texto;
      yield { tipo: 'fragmento', texto: fragmento.texto };
    } else if (fragmento.tipo === 'fin' && fragmento.uso) {
      usoNarrador = fragmento.uso;
    }
  }
  cronometro.narrador = marcar();

  const seg = (ms: number) => `${(ms / 1000).toFixed(1)}s`;
  console.log(
    `  turno ${indiceDelTurno(padre)}: precarga ${seg(cronometro.precarga)} · ` +
      `director ${seg(cronometro.director - cronometro.precarga)} · ` +
      `primera palabra ${seg(primeraPalabra)} · total ${seg(cronometro.narrador)}`,
  );

  const indice = (padre?.indice ?? -1) + 1;
  const turno: Turno = {
    id: nuevoId('turno'),
    historiaId,
    padreId: padre?.id ?? null,
    indice,
    entradaJugador: opciones.entradaJugador,
    prosa,
    decisionDirector: decision,
    notaDelJugador: opciones.notaDelJugador ?? null,
    coste: sumarCoste(usoDirector, usoNarrador),
    escenaId: null,
    sugerencias: [],
    creadoEn: new Date().toISOString(),
  };

  await guardarTurno(db, turno);
  await fijarTurnoActual(db, historiaId, turno.id);

  // El jugador ya puede leer. Todo lo que viene después es trabajo invisible.
  yield { tipo: 'fin', turno };

  await postprocesar({
    db,
    proveedor,
    ...(opciones.embeddings ? { embeddings: opciones.embeddings } : {}),
    historiaId,
    turnoId: turno.id,
    indice,
    entrada,
    decision,
    prosa,
  });
}

/**
 * Variante bloqueante, para pruebas y para el cargador de mundos: juega el
 * turno entero, post-proceso incluido, y devuelve el resultado.
 */
export async function jugarTurnoCompleto(opciones: OpcionesTurno): Promise<Turno> {
  let turno: Turno | null = null;
  for await (const evento of jugarTurno(opciones)) {
    if (evento.tipo === 'fin') turno = evento.turno;
    if (evento.tipo === 'error') throw new Error(evento.mensaje);
  }
  if (!turno) throw new Error('El turno no llegó a generarse');
  return turno;
}

/** Crea el turno raíz de una historia a partir de la escena inicial del mundo. */
export async function abrirHistoria(
  db: Db,
  historiaId: string,
  escenaInicial: string,
): Promise<Turno> {
  const historia = await obtenerHistoria(db, historiaId);
  if (!historia) throw new Error(`No existe la historia ${historiaId}`);

  const turno: Turno = {
    id: nuevoId('turno'),
    historiaId,
    padreId: null,
    indice: 0,
    entradaJugador: '',
    prosa: escenaInicial,
    decisionDirector: null,
    notaDelJugador: null,
    coste: null,
    escenaId: null,
    sugerencias: [],
    creadoEn: new Date().toISOString(),
  };

  await guardarTurno(db, turno);
  await fijarTurnoActual(db, historiaId, turno.id);
  return turno;
}

const indiceDelTurno = (padre: { indice: number } | null | undefined) =>
  (padre?.indice ?? -1) + 1;

function sumarCoste(director: Uso, narrador: Uso): CosteTurno {
  return {
    tokensEntradaDirector: director.entrada,
    tokensSalidaDirector: director.salida,
    tokensEntradaNarrador: narrador.entrada,
    tokensSalidaNarrador: narrador.salida,
    tokensCacheados: director.cacheados + narrador.cacheados,
  };
}
