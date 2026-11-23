/** Utilidades compartidas por las pruebas: una partida mínima ya sembrada. */

import {
  FORMATO_ECOS_POR_DEFECTO,
  SISTEMA_POR_DEFECTO,
  type FijosPersonaje,
  type Historia,
  type Mundo,
  type Personaje,
} from '@umbral/shared';
import { crearDbDePrueba, type Db } from '../src/db/client.js';
import { migrar } from '../src/db/migrate.js';
import { guardarMundo } from '../src/db/repos/mundo.js';
import { guardarPersonaje } from '../src/db/repos/personaje.js';
import { crearHistoria } from '../src/db/repos/historia.js';
import { guardarTurno } from '../src/db/repos/turno.js';

export const MUNDO_ID = 'mundo-prueba';
export const HISTORIA_ID = 'historia-prueba';
export const TURNO_RAIZ = 'turno-raiz';

export function mundoDePrueba(): Mundo {
  return {
    id: MUNDO_ID,
    nombre: 'El vagón de pruebas',
    premisa: 'Un tren que no para.',
    biblia: '# El tren\n\nNo se detiene nunca.',
    tono: 'novela adulta, melancólica',
    estiloVisual: { descripcion: 'acuarela desaturada', paleta: 'ocres y grises' },
    escenaInicial: 'Despiertas con el traqueteo bajo la nuca.',
    ejemploJugador: { nombre: 'Ingrid Sala', descripcion: 'Un pasajero sin billete.' },
    elencoInicial: ['kaede'],
    lugarInicial: 'vagón 3',
    propositoInicial: 'Que descubras que el tren no para.',
    condicionSalidaInicial: 'Cuando salgas del vagón 3.',
    reglasNarrativas: ['El tren nunca se detiene.'],
    calendario: {
      inicio: '2026-04-07T08:20',
      etiquetaAno: null,
      meses: null,
      diasSemana: null,
    },
    sistema: SISTEMA_POR_DEFECTO,
    ecos: FORMATO_ECOS_POR_DEFECTO,
    protagonista: { menor: 'no' },
    fechas: [],
  };
}

/** Datos fijos de prueba: adulto salvo que se pida otra cosa. */
export function fijosDePrueba(menor = false): FijosPersonaje {
  return { menor, edad: null, alias: [], rasgos: [], parentescos: [], sinParentesco: [] };
}

export function personajeDePrueba(
  id: string,
  nombre: string,
  situacion: Personaje['situacion'] = 'despierto',
): Personaje {
  return {
    id,
    mundoId: MUNDO_ID,
    historiaId: null,
    nombre,
    resena: `${nombre} — alguien que viaja en el tren.`,
    expediente: situacion === 'dormido' ? null : `Expediente largo de ${nombre}.`,
    situacion,
    rasgos: [
      { nombre: 'arrogancia', base: 7, actual: 7, estado: 'estable', nota: null, turnoGrieta: null },
    ],
    anclaVisual: null,
    fijos: fijosDePrueba(),
  };
}

export function historiaDePrueba(): Historia {
  return {
    id: HISTORIA_ID,
    mundoId: MUNDO_ID,
    titulo: 'Partida de pruebas',
    nombreJugador: 'Nadie',
    descripcionJugador: 'Un pasajero sin billete.',
    turnoActualId: null,
    relojMinuto: 0,
    clima: '',
    protagonistaMenor: false,
    creadaEn: new Date().toISOString(),
  };
}

/**
 * Base de datos con un mundo, cuatro personajes (dos despiertos, dos dormidos),
 * una historia y su turno de apertura.
 */
export async function sembrar(): Promise<{ db: Db; historiaId: string; turnoRaizId: string }> {
  const db = await crearDbDePrueba();
  await migrar(db);
  await guardarMundo(db, mundoDePrueba());

  await guardarPersonaje(db, personajeDePrueba('kaede', 'Kaede'));
  await guardarPersonaje(db, personajeDePrueba('orso', 'Orso'));
  await guardarPersonaje(db, personajeDePrueba('mira', 'Mira', 'dormido'));
  await guardarPersonaje(db, personajeDePrueba('teodor', 'Teodor', 'dormido'));

  await crearHistoria(db, historiaDePrueba());
  await guardarTurno(db, {
    id: TURNO_RAIZ,
    historiaId: HISTORIA_ID,
    padreId: null,
    indice: 0,
    entradaJugador: '',
    prosa: 'Despiertas con el traqueteo bajo la nuca.',
    decisionDirector: null,
    notaDelJugador: null,
    coste: null,
    escenaId: null,
    sugerencias: [],
    memoria: 'ok', lugarFinal: null, creadoEn: new Date().toISOString(),
  });
  await db.query(`UPDATE historia SET turno_actual_id = $1 WHERE id = $2`, [
    TURNO_RAIZ,
    HISTORIA_ID,
  ]);

  return { db, historiaId: HISTORIA_ID, turnoRaizId: TURNO_RAIZ };
}

/**
 * Da por presentados a todos los personajes sembrados (F7), para las pruebas
 * que miran otra cosa y esperan ver los nombres en el mensaje del Narrador.
 */
export async function presentarATodos(db: Db): Promise<void> {
  await db.query(
    `INSERT INTO personaje_estado (personaje_id, historia_id, presentado_en_turno)
     SELECT id, $1, $2 FROM personaje WHERE mundo_id = $3
     ON CONFLICT (personaje_id, historia_id) DO UPDATE SET presentado_en_turno = EXCLUDED.presentado_en_turno`,
    [HISTORIA_ID, TURNO_RAIZ, MUNDO_ID],
  );
}
