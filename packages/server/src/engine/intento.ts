/**
 * La tirada dentro del turno (F8): de dónde sale la dificultad y quién escribe
 * el coste.
 *
 * `dificultadDe` es pura y solo mira datos fijos (las bandas del personaje, la
 * clase del obstáculo); nunca una ficha generada por un modelo. `aplicarIntento`
 * corre después de `guardarTurno` y escribe todo con `registrarCambio`, así que
 * rebobinar deshace la condición, la relación, el objeto, la subida y el hecho.
 */

import { JUGADOR, type BandaLetra, type SistemaMundo } from '@umbral/shared';
import type { Db } from '../db/client.js';
import { nuevoId } from '../util/id.js';
import { registrarCambio } from '../db/repos/efecto.js';
import { guardarHecho } from '../db/repos/memoria.js';
import { obtenerRelacion } from '../db/repos/hilo.js';
import { abrirCondicion } from '../db/repos/condicion.js';
import { guardarAtributo, listarAtributos, listarTalentos } from '../db/repos/registro.js';
import { acotar100, bandaIndice, indiceDeLetra, subidaAtributo } from './economia.js';
import { aplicarObjetos, aplicarRelaciones } from './registro.js';
import type { Coste, IntentoSaneado, ResultadoTirada } from './tirada.js';

const TALENTO_NEUTRO = 5;
/** La progresión de un fallo: se aprende más de lo que sale mal (S19). */
const PROGRESION_FALLO = 1.5;
/** Un vínculo de amistad o familia desde aquí cuenta como aliado para `numero`. */
const UMBRAL_ALIADO = 55;

/**
 * El índice de dificultad de una tirada: la banda fija del oponente en esa
 * clave; si no la tiene, la letra de la clase del obstáculo; si no hay ninguno
 * de los dos, la de `clases.normal`.
 */
export function dificultadDe(
  oposicion: string,
  presentes: { id: string; bandas?: Record<string, string> }[],
  sistema: SistemaMundo,
  clave: string,
): number {
  return indiceDeLetra(letraDeDificultad(oposicion, presentes, sistema, clave), sistema.bandas);
}

/** La letra de la dificultad, antes de pasarla a índice. Es lo que el jugador puede ver. */
export function letraDeDificultad(
  oposicion: string,
  presentes: { id: string; bandas?: Record<string, string> }[],
  sistema: SistemaMundo,
  clave: string,
): string {
  return (
    presentes.find((p) => p.id === oposicion)?.bandas?.[clave] ??
    (() => {
      const obstaculo = sistema.obstaculos.find((o) => o.id === oposicion);
      return obstaculo ? sistema.tirada.clases[obstaculo.clase] : undefined;
    })() ??
    sistema.tirada.clases.normal
  );
}

/**
 * El valor central del tercio de una letra («D+» → el centro de los valores
 * que `letraDe` pinta como «D+»). Es lo que el post-proceso escribe en los ejes
 * con banda fija, para que el Director vea la misma letra con la que se tira.
 */
export function valorCentralDeLetra(letra: string, bandas: BandaLetra[]): number {
  const objetivo = indiceDeLetra(letra, bandas);
  const valores: number[] = [];
  for (let v = 0; v <= 100; v++) if (bandaIndice(v, bandas) === objetivo) valores.push(v);
  if (valores.length === 0) throw new Error(`La letra «${letra}» no cubre ningún valor.`);
  return Math.floor((valores[0]! + valores[valores.length - 1]!) / 2);
}

/** Los presentes con amistad o familia >= 55 hacia el protagonista. */
export async function aliadosEntre(db: Db, historiaId: string, ids: string[]): Promise<string[]> {
  const aliados: string[] = [];
  for (const id of ids) {
    if (id === JUGADOR) continue;
    const r = await obtenerRelacion(db, historiaId, id, JUGADOR);
    if (r && (r.tipo === 'amistad' || r.tipo === 'familia') && r.intensidad >= UMBRAL_ALIADO) aliados.push(id);
  }
  return aliados;
}

/** El coste en palabras, para `TiradaGuardada.coste`. Sin cifras. */
export function costeEnPalabras(costes: Coste[]): string | null {
  const partes = costes.map((c) =>
    c.tipo === 'condicion'
      ? `quedas ${c.condicion}`
      : c.tipo === 'objeto'
        ? `pierdes ${c.nombre}`
        : 'la relación con quien se te opone se resiente',
  );
  return partes.length ? partes.join('; ') : null;
}

export interface OpcionesIntento {
  turnoId: string;
  historiaId: string;
  /** El índice del turno nuevo. */
  indice: number;
  intento: IntentoSaneado;
  resultado: ResultadoTirada;
  /** Los ids de los presentes (sin el protagonista): entidades y testigos del hecho. */
  presentes: string[];
  nombreJugador: string;
}

/**
 * Escribe lo que deja la tirada. Puede lanzar: quien la llama decide que el
 * turno sigue sin coste.
 */
export async function aplicarIntento(db: Db, o: OpcionesIntento): Promise<void> {
  const { turnoId, historiaId, indice, intento, resultado } = o;
  const presentes = [...new Set(o.presentes.filter((id) => id !== JUGADOR))];
  const implicados = [...presentes, JUGADOR];

  /** El hecho del motor: sin cita (exento del validador), con marcas y con los presentes de testigos. */
  const hechoDelMotor = async (texto: string): Promise<string> => {
    const id = nuevoId('hecho');
    await registrarCambio(db, turnoId, 'hecho', [id]);
    await guardarHecho(
      db,
      {
        id,
        historiaId,
        turnoOrigenId: turnoId,
        texto,
        cita: null,
        importancia: 3,
        anclado: false,
        superadoPor: null,
        entidades: implicados,
        testigos: implicados,
        alcance: null,
        ecosRevisado: false,
        creadoEn: new Date().toISOString(),
      },
      null,
    );
    return id;
  };

  for (const coste of resultado.costes) {
    if (coste.tipo === 'condicion') {
      const causa = await hechoDelMotor(`{p:${JUGADOR}} quedó ${coste.condicion}.`);
      // La duración la da el coste, no el catálogo. La resta es positiva (el cargador
      // lo exige): `restaEn` la suma y la tirada la resta.
      await abrirCondicion(db, turnoId, {
        historiaId,
        entidad: JUGADOR,
        tipo: coste.condicion,
        indiceInicio: indice,
        duracion: coste.turnos,
        cita: intento.acto,
        causa,
        claves: coste.claves,
        resta: coste.resta,
      });
    } else if (coste.tipo === 'relacion') {
      const movidas = await aplicarRelaciones(
        db,
        turnoId,
        historiaId,
        [{ con: coste.con, direccion: 'baja', peso: 'grave', motivo: `${o.nombreJugador} se le opuso y salió mal` }],
        indice,
      );
      if (movidas > 0) await hechoDelMotor(`{p:${coste.con}} se resintió con {p:${JUGADOR}}.`);
    } else {
      const perdidos = await aplicarObjetos(db, turnoId, historiaId, [{ objetoId: coste.objetoId }], indice);
      if (perdidos > 0) await hechoDelMotor(`{p:${JUGADOR}} perdió ${coste.nombre}.`);
    }
  }

  // La progresión: la tirada sustituye al esfuerzo del extractor para el protagonista.
  const atributo = (await listarAtributos(db, historiaId, JUGADOR)).find((a) => a.clave === intento.clave);
  if (!atributo) return;
  const talento =
    (await listarTalentos(db, historiaId, JUGADOR)).find((t) => t.clave === intento.clave)?.valor ??
    TALENTO_NEUTRO;
  const subida = subidaAtributo(talento, atributo.valor);
  const total = resultado.resultado === 'fallo' ? Math.ceil(subida * PROGRESION_FALLO) : subida;
  if (total === 0) return;
  await registrarCambio(db, turnoId, 'atributo', [historiaId, JUGADOR, intento.clave]);
  await guardarAtributo(db, {
    ...atributo,
    valor: acotar100(atributo.valor + total),
    evidencia: intento.acto,
    ultimoCambio: indice,
  });
}
