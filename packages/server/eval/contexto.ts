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
import { FijosEsquema } from '../src/worlds/loader.js';
import { nombrableDe } from '../src/db/repos/conocidos.js';
import type { PersonajeDelReparto } from '../src/engine/memoria/validar-hechos.js';
import type { PersonajeNombrable } from '../src/engine/nombres.js';
import type { CasoExtractor } from './tipos.js';

export const NOMBRE_JUGADOR = 'Tomás Arrieta';

const DIR_MUNDOS = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', 'worlds');

export const MUNDO_POR_DEFECTO = 'la-septima-invocacion';

export interface MundoDelBanco {
  id: string;
  nombre: string;
  premisa: string;
  tono: string;
  reglasNarrativas: string[];
  elenco: ResenaEnContexto[];
  ejes: { clave: string; nombre: string }[];
  /** Todo el reparto con sus datos fijos, como lo ve el post-proceso. */
  reparto: Map<string, PersonajeDelReparto>;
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
    fijos: unknown;
  }[];
  return {
    id: mundoId,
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
    // Mismo esquema que el cargador: los campos que faltan en el JSON toman su valor por defecto.
    reparto: new Map(personajes.map((p) => [p.id, { ...FijosEsquema.parse(p.fijos), nombre: p.nombre }])),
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

/** Los nombrables del mundo (con epíteto), como los carga producción. */
export function nombrablesDelMundo(mundo: MundoDelBanco): PersonajeNombrable[] {
  return [...mundo.reparto.entries()].map(([id, p]) => nombrableDe(id, p.nombre, p));
}

export function contextoDeCaso(caso: CasoExtractor, mundo: MundoDelBanco): ContextoExtractor {
  const entrada: EntradaDirector = {
    mundo: {
      id: mundo.id,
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
    fechas: [],
    memoriasCandidatas: [],
    entradaJugador: caso.entradaJugador,
    notaDelJugador: null,
    saltoPedido: null,
    fichas: [],
    vinculos: [],
    ecos: [],
    menores: [],
    papelPendiente: null,
    turnosSinAvance: 0,
    respiroPendiente: null,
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
    reparto: mundo.reparto,
    // Sin `conocidos` en el caso, todos los del reparto lo son (los casos anteriores a F7);
    // con `conocidos: []` nadie está presentado y se vela a todos.
    conocidos: {
      nombrables: nombrablesDelMundo(mundo),
      conocidos: new Set(caso.conocidos ?? mundo.reparto.keys()),
      // El alias opaco de los ocultos sale del id del caso; `pasarCaso` lo deshace con el mismo.
      historiaId: caso.id,
    },
  };
}
