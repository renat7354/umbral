/**
 * Del caso al mensaje del extractor.
 *
 * Monta el `EntradaDirector` y la `DecisionDirector` mínimos que necesita
 * `mensajeExtractor`, con el elenco y los ejes reales del mundo. El mensaje
 * sale de la misma función que usa el post-proceso: aquí no se reescribe ni
 * una línea de prompt.
 */

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  decisionDeEmergencia,
  type DecisionDirector,
  type EntradaDirector,
  type ResenaEnContexto,
} from '@umbral/shared';
import type { ContextoExtractor } from '../src/engine/prompts/extractor.js';
import type { CasoExtractor } from './tipos.js';

export const NOMBRE_JUGADOR = 'Tomás Arrieta';

const DIR_MUNDOS = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', 'worlds');

export const MUNDO_POR_DEFECTO = 'la-septima-invocacion';

export interface MundoDelBanco {
  nombre: string;
  premisa: string;
  tono: string;
  reglasNarrativas: string[];
  elenco: ResenaEnContexto[];
  ejes: { clave: string; nombre: string }[];
}

export function cargarMundoDelBanco(mundoId: string = MUNDO_POR_DEFECTO): MundoDelBanco {
  const dir = join(DIR_MUNDOS, mundoId);
  const mundo = JSON.parse(readFileSync(join(dir, 'mundo.json'), 'utf8')) as {
    nombre: string;
    premisa: string;
    tono: string;
    reglasNarrativas?: string[];
    sistema?: { atributos?: { clave: string; nombre: string }[] };
  };
  const personajes = JSON.parse(readFileSync(join(dir, 'personajes.json'), 'utf8')) as {
    id: string;
    nombre: string;
    resena: string;
    situacion: ResenaEnContexto['situacion'];
  }[];
  return {
    nombre: mundo.nombre,
    premisa: mundo.premisa,
    tono: mundo.tono,
    reglasNarrativas: mundo.reglasNarrativas ?? [],
    elenco: personajes.map((p) => ({
      personajeId: p.id,
      nombre: p.nombre,
      resena: p.resena,
      situacion: p.situacion,
      turnosAusente: 0,
      ubicacion: null,
    })),
    ejes: (mundo.sistema?.atributos ?? []).map(({ clave, nombre }) => ({ clave, nombre })),
  };
}

/** Carga cada mundo la primera vez que un caso lo pide y lo guarda. */
export function cargadorDeMundos(
  cargar: (mundoId: string) => MundoDelBanco = cargarMundoDelBanco,
): (mundoId: string) => MundoDelBanco {
  const cache = new Map<string, MundoDelBanco>();
  return (mundoId) => {
    let mundo = cache.get(mundoId);
    if (!mundo) {
      mundo = cargar(mundoId);
      cache.set(mundoId, mundo);
    }
    return mundo;
  };
}

export function contextoDeCaso(caso: CasoExtractor, mundo: MundoDelBanco): ContextoExtractor {
  const entrada: EntradaDirector = {
    mundo: {
      nombre: mundo.nombre,
      premisa: mundo.premisa,
      biblia: '',
      tono: mundo.tono,
      reglasNarrativas: mundo.reglasNarrativas,
    },
    historia: {
      nombreJugador: caso.nombreJugador ?? NOMBRE_JUGADOR,
      descripcionJugador: '',
      momento: caso.momento,
      relojMinuto: 0,
    },
    escenaActual: null,
    elenco: mundo.elenco,
    enEscenaAhora: caso.enEscena,
    hilos: [],
    ultimosTurnos: [],
    compasesRecientes: [],
    memoriasCandidatas: [],
    entradaJugador: caso.entradaJugador,
    notaDelJugador: null,
    saltoPedido: null,
    fichas: [],
    vinculos: [],
    ecos: [],
  };
  const decision: DecisionDirector = {
    ...decisionDeEmergencia(caso.enEscena),
    reacciones: caso.reacciones ?? [],
  };
  return {
    entrada,
    decision,
    prosa: caso.prosa,
    enEscena: caso.enEscena,
    ejes: mundo.ejes,
    saben: [],
  };
}
