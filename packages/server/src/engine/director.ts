/**
 * La primera pasada: quién está, qué se recuerda, qué avanza.
 *
 * Además de llamar al modelo, este módulo **sanea** la decisión. El esquema
 * garantiza la forma, no la verdad: un modelo puede inventarse un identificador
 * de personaje o elegir una memoria que no le ofrecimos. Depurar eso aquí, una
 * vez, es mucho más barato que descubrirlo tres capas más abajo cuando el
 * Narrador escriba sobre alguien que no existe.
 */

import {
  DecisionDirectorEsquema,
  JUGADOR,
  MAX_REACCIONES,
  MAX_RELACIONES_DEL_HILO,
  decisionDeEmergencia,
  type DecisionDirector,
  type EntradaDirector,
} from '@umbral/shared';
import { USO_CERO, type EtiquetaLlamada, type ProveedorModelo, type Uso } from '../llm/provider.js';
import {
  SISTEMA_DIRECTOR,
  bloqueEstableDirector,
  mensajeVolatilDirector,
} from './prompts/director.js';
import { rupturaObligatoria } from './bucles.js';
import { MUNDOS_ESTUDIANTES_MENORES, romanceEnPapel } from './reparto.js';

export interface ResultadoDirector {
  decision: DecisionDirector;
  uso: Uso;
  /** true si hubo que caer en la decisión de emergencia. */
  degradado: boolean;
  /** Lo que el saneado tuvo que descartar. Visible en la pantalla del porqué. */
  descartes: string[];
}

export async function dirigir(
  proveedor: ProveedorModelo,
  entrada: EntradaDirector,
  etiqueta: EtiquetaLlamada,
): Promise<ResultadoDirector> {
  try {
    const llamar = (et: EtiquetaLlamada) =>
      proveedor.generarJson({
        sistema: SISTEMA_DIRECTOR,
        usuario: mensajeVolatilDirector(entrada),
        esquema: DecisionDirectorEsquema,
        bloqueCacheado: bloqueEstableDirector(entrada),
        maxTokens: 8000,
        etiqueta: et,
      });

    const primera = await llamar(etiqueta);
    let { decision, descartes } = sanearDecision(primera.valor, entrada);
    let uso = primera.uso;

    /*
     * La ruptura de bucle obligatoria (F10, §15).
     *
     * Con más de N_BUCLE turnos sin avanzar el Director tiene que romper el
     * bucle. Si no lo hizo, se le repite la llamada una vez (intento 2). Si la
     * repetición falla, se queda la primera decisión: el turno sigue siendo válido.
     */
    if (rupturaObligatoria(entrada.turnosSinAvance) && decision.rupturaDeBucle === 'ninguna') {
      try {
        const segunda = await llamar({ ...etiqueta, intento: 2 });
        uso = sumarUsos(uso, segunda.uso);
        ({ decision, descartes } = sanearDecision(segunda.valor, entrada));
      } catch {
        // Se queda la primera decisión; el descarte de abajo lo deja dicho.
      }
      if (decision.rupturaDeBucle === 'ninguna') {
        descartes = [...descartes, 'faltó la ruptura de bucle obligatoria'];
      }
    }

    return { decision, uso, degradado: false, descartes };
  } catch (error) {
    // Degradar con dignidad: seguimos con quien ya estaba en escena. Una escena
    // sosa es infinitamente mejor que un turno perdido a mitad de partida.
    return {
      decision: decisionDeEmergencia(entrada.enEscenaAhora),
      uso: USO_CERO,
      degradado: true,
      descartes: [
        `El Director falló y se usó una decisión de emergencia: ${
          error instanceof Error ? error.message : 'error desconocido'
        }`,
      ],
    };
  }
}

function sumarUsos(a: Uso, b: Uso): Uso {
  return {
    entrada: a.entrada + b.entrada,
    salida: a.salida + b.salida,
    cacheados: a.cacheados + b.cacheados,
    escrituraCache: a.escrituraCache + b.escrituraCache,
  };
}

/**
 * Recorta la decisión a lo que de verdad existe.
 *
 * Todo lo que se descarta se explica, porque cuando el motor haga algo raro
 * esta lista va a ser el primer sitio donde mirar.
 */
export function sanearDecision(
  cruda: DecisionDirector,
  entrada: EntradaDirector,
): { decision: DecisionDirector; descartes: string[] } {
  const descartes: string[] = [];

  const porId = new Map(entrada.elenco.map((p) => [p.personajeId, p]));
  const idsMemoria = new Set(entrada.memoriasCandidatas.map((h) => h.id));
  const idsHilo = new Set(entrada.hilos.map((h) => h.id));

  const personajeValido = (id: string, donde: string): boolean => {
    const p = porId.get(id);
    if (!p) {
      descartes.push(`${donde}: no existe ningún personaje con id "${id}"`);
      return false;
    }
    if (p.situacion === 'retirado') {
      descartes.push(`${donde}: ${p.nombre} está fuera de la historia y no puede volver`);
      return false;
    }
    return true;
  };

  const enEscena = cruda.enEscena.filter((e) => personajeValido(e.personajeId, 'en escena'));
  const entran = cruda.entran.filter((e) => personajeValido(e.personajeId, 'entra'));
  const salen = cruda.salen.filter((e) => personajeValido(e.personajeId, 'sale'));

  // Nadie puede entrar si ya estaba: sería un duplicado en el reparto.
  const yaDentro = new Set(enEscena.map((e) => e.personajeId));
  const entranLimpio = entran.filter((e) => {
    if (yaDentro.has(e.personajeId)) {
      descartes.push(`entra: ${porId.get(e.personajeId)?.nombre} ya estaba en escena`);
      return false;
    }
    yaDentro.add(e.personajeId);
    return true;
  });

  const memoriasUsadas = cruda.memoriasUsadas.filter((id) => {
    if (!idsMemoria.has(id)) {
      descartes.push(`memoria: "${id}" no estaba entre los candidatos ofrecidos`);
      return false;
    }
    return true;
  });

  let hiloQueAvanza = cruda.hiloQueAvanza;
  if (hiloQueAvanza && !idsHilo.has(hiloQueAvanza.hiloId)) {
    descartes.push(`hilo: "${hiloQueAvanza.hiloId}" no existe`);
    hiloQueAvanza = null;
  } else if (
    hiloQueAvanza &&
    entrada.hilos.find((h) => h.id === hiloQueAvanza!.hiloId)?.estado === 'cerrado'
  ) {
    descartes.push(`hilo: "${hiloQueAvanza.hiloId}": el hilo está cerrado`);
    hiloQueAvanza = null;
  }

  // Una ruptura de tipo hilo sin hilo que avance no rompe nada: cuenta como ninguna.
  let rupturaDeBucle = cruda.rupturaDeBucle;
  if (rupturaDeBucle === 'hilo' && !hiloQueAvanza) {
    descartes.push('ruptura de tipo hilo sin hilo que avance');
    rupturaDeBucle = 'ninguna';
  }

  const participantes = new Set(
    hiloQueAvanza
      ? (entrada.hilos.find((h) => h.id === hiloQueAvanza!.hiloId)?.participantes ?? [])
      : [],
  );
  const paresDeHilo = new Set<string>();
  const relacionesDelHilo = (cruda.relacionesDelHilo ?? [])
    .filter((r) => {
      const par = `${r.deId}→${r.aId}`;
      const vale =
        r.deId !== r.aId &&
        r.deId !== JUGADOR &&
        r.aId !== JUGADOR &&
        participantes.has(r.deId) &&
        participantes.has(r.aId) &&
        !paresDeHilo.has(par);
      if (!vale) descartes.push(`vínculo de hilo: ${par} no es entre participantes del hilo`);
      else paresDeHilo.add(par);
      return vale;
    })
    .slice(0, MAX_RELACIONES_DEL_HILO);

  const formativo = cruda.formativo.filter((f) =>
    personajeValido(f.personajeId, 'suceso formativo'),
  );

  /*
   * Solo reacciona quien está delante.
   *
   * Quien sale también cuenta: un portazo es una reacción. Quien no está en la
   * escena no puede hacer un gesto que el protagonista vea, y dejarlo pasar
   * sería pedirle al Narrador que meta en escena a alguien que no está.
   */
  const presentes = yaDentro;
  const reacciones: DecisionDirector['reacciones'] = [];
  for (const r of cruda.reacciones ?? []) {
    if (!presentes.has(r.personajeId)) {
      descartes.push(`reacción: ${porId.get(r.personajeId)?.nombre ?? r.personajeId} no está en escena`);
    } else if (reacciones.some((x) => x.personajeId === r.personajeId)) {
      descartes.push(`reacción: ${porId.get(r.personajeId)?.nombre} ya reaccionaba`);
    } else if (reacciones.length >= MAX_REACCIONES) {
      descartes.push(`reacción: más de ${MAX_REACCIONES} es un coro, sobra la de ${porId.get(r.personajeId)?.nombre}`);
    } else {
      reacciones.push(r);
    }
  }

  let ecoAlJugador = cruda.ecoAlJugador ?? null;
  if (ecoAlJugador && !entrada.ecos.some((e) => e.id === ecoAlJugador!.ecoId)) {
    descartes.push(`eco: "${ecoAlJugador.ecoId}" no estaba entre los rumores ofrecidos`);
    ecoAlJugador = null;
  }

  // Solo puede presentarse quien está delante: el mismo conjunto de presentes
  // que valida las reacciones (los que ya estaban y los que entran).
  const presenta: string[] = [];
  for (const id of cruda.presenta ?? []) {
    if (!presentes.has(id)) {
      descartes.push(`presenta: ${porId.get(id)?.nombre ?? id} no está en escena`);
    } else if (!presenta.includes(id)) {
      presenta.push(id);
    }
  }

  // Un papel vacío no se puede repartir: se anula con su descarte.
  let pidePersonaje = cruda.pidePersonaje ?? null;
  if (pidePersonaje) {
    const papel = pidePersonaje.papel.trim();
    // En U.A. los estudiantes son menores: ningún papel romántico se reparte.
    const enLaRed = romanceEnPapel(papel);
    if (papel === '') {
      descartes.push('pide personaje: el papel viene vacío');
      pidePersonaje = null;
    } else if (MUNDOS_ESTUDIANTES_MENORES.has(entrada.mundo.id) && enLaRed !== null) {
      descartes.push(`pide personaje: en este mundo no se reparte un papel romántico («${enLaRed}»)`);
      pidePersonaje = null;
    } else {
      pidePersonaje = { ...pidePersonaje, papel };
    }
  }

  return {
    decision: {
      ...cruda,
      ecoAlJugador,
      pidePersonaje,
      presenta,
      enEscena,
      entran: entranLimpio,
      salen,
      memoriasUsadas,
      hiloQueAvanza,
      rupturaDeBucle,
      reacciones,
      relacionesDelHilo,
      formativo,
    },
    descartes,
  };
}
