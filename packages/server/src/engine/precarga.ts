/**
 * Monta todo lo que el Director necesita ver. **Sin llamar a ninguna IA.**
 *
 * Es código aburrido a propósito: la inteligencia está en decidir, no en
 * reunir. Y como es determinista, se puede probar con exactitud.
 *
 * La propiedad que este fichero garantiza y que sostiene el diseño entero:
 * el elenco que sale de aquí son TODOS los personajes del mundo, en reseña.
 * Nunca un subconjunto.
 */

import {
  JUGADOR,
  type Calendario,
  type DestinoSalto,
  type EntradaDirector,
  type Escena,
  type Hecho,
  type Hilo,
  type ResenaEnContexto,
  type SistemaMundo,
  type Turno,
} from '@umbral/shared';
import type { Db } from '../db/client.js';
import type { ProveedorEmbeddings } from '../embeddings/index.js';
import { obtenerHistoria } from '../db/repos/historia.js';
import { obtenerMundo } from '../db/repos/mundo.js';
import { fechasDeLaRama } from '../db/repos/fecha.js';
import { fechasParaDirector } from './calendario.js';
import { listarEstados, listarPersonajes } from '../db/repos/personaje.js';
import { listarHilos, listarVinculosEntre } from '../db/repos/hilo.js';
import { escenaAbierta, turnosEnEscena } from '../db/repos/escena.js';
import { formatearMomento } from './reloj.js';
import { obtenerTurno, ramaHasta } from '../db/repos/turno.js';
import { turnosSinAvance } from './bucles.js';
import { respiroPendiente } from './respiro.js';
import { obtenerHecho } from '../db/repos/memoria.js';
import { elencoTrasDecision } from './escena.js';
import { recuperarCandidatos } from './recuperacion.js';
import { obtenerFicha } from '../db/repos/registro.js';
import { obtenerRelacion } from '../db/repos/hilo.js';
import { nivelDeRelacion } from './economia.js';
import { listarEcos } from '../db/repos/eco.js';
import { resumirFicha } from './registro-texto.js';
import { estadoVigente } from './estado-ficha.js';
import { esMenor } from './menores.js';
import type { ContextoArbitro } from './arbitro.js';
import { aliadosEntre } from './intento.js';
import { hechosQueSabeElJugador } from './conocidos.js';
import { nombrableDe } from '../db/repos/conocidos.js';
import type { PersonajeNombrable } from './nombres.js';
import type { ContextoReparto, ContextoValidacion } from './reparto.js';

/** Más rumores que esto en el prompt del Director es ruido. */
const MAX_ECOS_AL_DIRECTOR = 10;

export interface OpcionesPrecarga {
  historiaId: string;
  entradaJugador: string;
  notaDelJugador?: string | null;
  saltoPedido?: { hasta: DestinoSalto; etiqueta: string } | null;
  embeddings?: ProveedorEmbeddings;
  /** Cuántos turnos van en literal. La escena en curso jamás se resume. */
  ventanaTurnos?: number;
}

export interface ResultadoPrecarga {
  entrada: EntradaDirector;
  /** El turno del que colgará el nuevo. */
  turnoPadre: Turno | null;
  /** De dónde salió cada candidato de memoria. */
  procedencia: Record<string, string[]>;
  candidatos: Hecho[];
  /** El calendario del mundo, para que el motor no lo vuelva a leer. */
  calendario: Calendario;
  /** La escena en curso, si la hay. */
  escenaEnCurso: Escena | null;
  /** La rama activa completa, para contar instantes seguidos. */
  rama: Turno[];
  /** El sistema del mundo: la tirada lo necesita para la dificultad y el coste. */
  sistema: SistemaMundo;
  /** Las bandas fijas de cada personaje que las tiene. Solo para el motor. */
  bandas: Map<string, Record<string, string>>;
  /** Lo que ve el árbitro (F8), montado de la misma entrada que el Director. Null si no se pudo montar: ese turno no hay árbitro. */
  contextoArbitro: ContextoArbitro | null;
  /**
   * Lo que necesita el reparto (F8b) si el Director pide a alguien. El papel,
   * el motivo, la escena y quién está dentro dependen de la decisión: los pone
   * el turno. Null si no se pudo montar: ese turno no llega nadie nuevo.
   */
  baseReparto: BaseReparto | null;
}

/** Lo que el reparto sabe antes de que decida el Director. */
export interface BaseReparto {
  mundo: ContextoReparto['mundo'];
  menoresDelMundo: string;
  epitetosOcupados: string[];
  /** Reseñas, nunca expedientes. Si está en escena lo decide el turno. */
  elenco: Omit<ContextoReparto['elenco'][number], 'enEscena'>[];
  /** Los nombres ocupados: el mundo, la partida y el protagonista. */
  validacion: ContextoValidacion;
  /** Los ids menores, con `esMenor`: lo desconocido cuenta como menor. */
  menores: ReadonlySet<string>;
}

/** Si el mundo no dice nada de los menores, la regla de siempre. */
const REGLA_DE_MENORES =
  'Un menor nunca tiene un papel romántico ni sexual. Si no se sabe la edad de alguien, cuenta como menor.';

export async function montarEntradaDirector(
  db: Db,
  opciones: OpcionesPrecarga,
): Promise<ResultadoPrecarga> {
  const ventana = opciones.ventanaTurnos ?? 6;

  const historia = await obtenerHistoria(db, opciones.historiaId);
  if (!historia) throw new Error(`No existe la historia ${opciones.historiaId}`);

  const mundo = await obtenerMundo(db, historia.mundoId);
  if (!mundo) throw new Error(`No existe el mundo ${historia.mundoId}`);

  const turnoPadre = historia.turnoActualId
    ? await obtenerTurno(db, historia.turnoActualId)
    : null;

  // La rama activa, no el árbol entero: lo que el jugador ha leído de verdad.
  const rama = turnoPadre ? await ramaHasta(db, turnoPadre.id) : [];
  const ultimosTurnos = rama.slice(-ventana).map((t) => ({
    entradaJugador: t.entradaJugador,
    prosa: t.prosa,
  }));

  // El turno raíz no tiene decisión: el elenco de partida lo declara el mundo.
  const enEscenaAhora = turnoPadre?.decisionDirector
    ? elencoTrasDecision(turnoPadre.decisionDirector)
    : mundo.elencoInicial;

  const indiceActual = turnoPadre ? turnoPadre.indice : -1;

  const [personajes, estados, hilos] = await Promise.all([
    listarPersonajes(db, mundo.id, historia.id),
    listarEstados(db, historia.id),
    listarHilos(db, historia.id),
  ]);

  const enCurso = await escenaAbierta(db, historia.id);
  const turnosDeEscena = enCurso ? await turnosEnEscena(db, enCurso.id) : 0;

  const estadoPorId = new Map(estados.map((e) => [e.personajeId, e]));

  const elenco: ResenaEnContexto[] = personajes.map((p) => {
    const estado = estadoPorId.get(p.id);
    const ultima = estado?.ultimaAparicion ?? -1;
    return {
      personajeId: p.id,
      nombre: p.nombre,
      resena: p.resena,
      situacion: p.situacion,
      // Nunca ha salido → la ausencia se mide desde el principio de la partida.
      turnosAusente: ultima < 0 ? indiceActual + 1 : indiceActual - ultima,
      ubicacion: estado?.ubicacion ?? null,
    };
  });

  // Los menores salen de los datos (esMenor): lo desconocido cuenta como menor.
  const menores: string[] = [];
  for (const id of [...elenco.map((p) => p.personajeId), JUGADOR]) {
    if (await esMenor(db, historia.id, id)) menores.push(id);
  }

  const textoDeConsulta = [
    opciones.entradaJugador,
    turnoPadre?.prosa?.slice(-600) ?? '',
  ]
    .filter(Boolean)
    .join('\n');

  const { candidatos, procedencia } = await recuperarCandidatos(db, {
    historiaId: historia.id,
    entidadesEnEscena: enEscenaAhora,
    textoDeConsulta,
    ...(opciones.embeddings ? { embeddings: opciones.embeddings } : {}),
  });

  // Las fichas de quien está delante, y la tuya. Las de quien entra este
  // turno no: el Director aún no ha decidido quién entra.
  const fichas: EntradaDirector['fichas'] = [];
  for (const id of [JUGADOR, ...enEscenaAhora]) {
    const ficha = await obtenerFicha(db, historia.id, id);
    if (!ficha) continue;
    const relacion = id === JUGADOR ? null : await obtenerRelacion(db, historia.id, id, JUGADOR);
    // El estado, al leer: el turno que se va a jugar es el siguiente al actual.
    const estado = await estadoVigente(db, historia.id, id, indiceActual + 1, rama.map((t) => t.id));
    fichas.push({
      personajeId: id,
      nombre:
        id === JUGADOR
          ? historia.nombreJugador
          : (personajes.find((p) => p.id === id)?.nombre ?? id),
      resumen: resumirFicha({ ...ficha, cabecera: { ...ficha.cabecera, estado } }, mundo.sistema, relacion),
    });
  }

  const vinculos = (await listarVinculosEntre(db, historia.id, enEscenaAhora))
    .sort((a, b) => Math.abs(b.intensidad - 50) - Math.abs(a.intensidad - 50))
    .slice(0, 20)
    .map((r) => ({
      deId: r.deId,
      aId: r.aId,
      intensidad: r.intensidad,
      nivel: nivelDeRelacion(r.intensidad, mundo.sistema).nombre.toLowerCase(),
      naturaleza: r.naturaleza,
      tipo: r.tipo,
    }));

  // Los rumores que ya sabe alguien del elenco y que aún no han llegado al jugador.
  const idsElenco = new Set(personajes.map((p) => p.id));
  const todosLosEcos = await listarEcos(db, historia.id);
  const ecos = todosLosEcos
    .filter((e) => e.aplicado && e.alJugadorEn === null && idsElenco.has(e.hacia))
    .sort((a, b) => b.llegaEn - a.llegaEn || a.id.localeCompare(b.id))
    .slice(0, MAX_ECOS_AL_DIRECTOR)
    .map((e) => ({
      id: e.id,
      hacia: e.hacia,
      desde: e.desde,
      version: e.version,
      fiel: e.fiel,
      medio: e.medio,
    }));

  const fechas = fechasParaDirector(
    mundo.calendario,
    historia.relojMinuto,
    mundo.fechas,
    await fechasDeLaRama(db, historia.id, rama.map((t) => t.id)),
  );

  const entrada: EntradaDirector = {
    mundo: {
      id: mundo.id,
      nombre: mundo.nombre,
      premisa: mundo.premisa,
      biblia: mundo.biblia,
      tono: mundo.tono,
      reglasNarrativas: mundo.reglasNarrativas,
    },
    historia: {
      nombreJugador: historia.nombreJugador,
      descripcionJugador: historia.descripcionJugador,
      momento: formatearMomento(mundo.calendario, historia.relojMinuto, historia.clima),
      relojMinuto: historia.relojMinuto,
    },
    escenaActual: enCurso
      ? {
          titulo: enCurso.titulo,
          lugar: enCurso.lugar,
          proposito: enCurso.proposito,
          condicionSalida: enCurso.condicionSalida,
          turnos: turnosDeEscena,
          minutos: historia.relojMinuto - enCurso.minutoInicio,
          // El último lugar dicho por un pasaje de esta escena; tras un corte, el de la nueva.
          lugarDelJugador: lugarDelJugador(rama, enCurso.id),
        }
      : null,
    elenco,
    enEscenaAhora,
    hilos,
    ultimosTurnos,
    compasesRecientes: rama
      .slice(-6)
      .map((t) => t.decisionDirector?.compas)
      .filter((c): c is NonNullable<typeof c> => Boolean(c)),
    fechas,
    memoriasCandidatas: candidatos,
    entradaJugador: opciones.entradaJugador,
    notaDelJugador: opciones.notaDelJugador ?? null,
    saltoPedido: opciones.saltoPedido ?? null,
    fichas,
    vinculos,
    ecos,
    menores,
    // Lo pidió el último turno de la rama y el reparto no dio a nadie.
    papelPendiente:
      turnoPadre?.decisionDirector?.pidePersonaje && !turnoPadre.decisionDirector.llegada
        ? turnoPadre.decisionDirector.pidePersonaje.papel
        : null,
    // F10: una función de la rama; rebobinar lo devuelve solo.
    turnosSinAvance: turnosSinAvance(rama),
    // E3: también de la rama, con los hilos cerrados y el turno del hecho que los cerró.
    respiroPendiente: respiroPendiente(rama, await hilosCerradosEnTurnos(db, hilos), (id) =>
      elenco.find((p) => p.personajeId === id)?.nombre ?? 'alguien'),
  };

  // Las bandas son del motor: el árbitro solo sabe si alguien las tiene.
  const bandas = new Map<string, Record<string, string>>();
  for (const p of personajes) {
    if (p.fijos.bandas && Object.keys(p.fijos.bandas).length > 0) bandas.set(p.id, p.fijos.bandas);
  }
  // Si montar lo del árbitro falla, ese turno no hay árbitro: el turno sigue, como si el árbitro fallara.
  let contextoArbitro: ContextoArbitro | null = null;
  try {
    const aliados = new Set(await aliadosEntre(db, historia.id, enEscenaAhora));
    contextoArbitro = {
      entradaJugador: opciones.entradaJugador,
      ejes: mundo.sistema.atributos.map((a) => ({ clave: a.clave, nombre: a.nombre, descripcion: a.descripcion })),
      presentes: elenco
        .filter((p) => enEscenaAhora.includes(p.personajeId))
        .map((p) => ({ id: p.personajeId, nombre: p.nombre, resena: p.resena, conBandas: bandas.has(p.personajeId) })),
      obstaculos: mundo.sistema.obstaculos,
      // Solo lo que sabe el protagonista: un factor no puede apoyarse en lo que su personaje no vio ni oyó.
      hechos: hechosQueSabeElJugador(candidatos, todosLosEcos).map((h) => ({
        id: h.id,
        texto: h.texto,
        entidades: h.entidades,
      })),
      aliados: elenco.filter((p) => aliados.has(p.personajeId)).map((p) => p.nombre),
    };
  } catch (error) {
    console.error('[arbitro] no se pudo montar su contexto; este turno va sin tirada:', error instanceof Error ? error.message : error);
  }

  // Sin consultas nuevas: sale de los personajes y los menores ya leídos.
  let baseReparto: BaseReparto | null = null;
  try {
    const nombrables = personajes.map((p) => nombrableDe(p.id, p.nombre, p.fijos));
    // El nuevo tampoco puede llamarse como el protagonista.
    const protagonista: PersonajeNombrable[] = historia.nombreJugador.trim()
      ? [{
          id: JUGADOR, nombre: historia.nombreJugador, alias: [], epiteto: '',
          nombreEsPalabra: false, conocidoDesdeElInicio: true,
        }]
      : [];
    const epitetos = [...new Set(nombrables.map((n) => n.epiteto.trim()).filter(Boolean))];
    const reglas = mundo.reglasNarrativas.filter((r) => /\bmenor/i.test(r));
    baseReparto = {
      mundo: { nombre: mundo.nombre, premisa: mundo.premisa, biblia: mundo.biblia, tono: mundo.tono },
      menoresDelMundo: [...reglas, REGLA_DE_MENORES].join(' '),
      epitetosOcupados: epitetos,
      elenco: personajes.map((p) => ({ id: p.id, nombre: p.nombre, resena: p.resena, situacion: p.situacion })),
      validacion: {
        nombrables: [...nombrables, ...protagonista],
        epitetos,
        mundoId: mundo.id,
        // Lo que usa en minúscula el texto del mundo es palabra común, no nombre.
        textoComun: [mundo.biblia, mundo.premisa, ...personajes.map((p) => p.resena)].join('\n'),
      },
      menores: new Set(menores),
    };
  } catch (error) {
    console.error('[reparto] no se pudo montar su contexto; este turno no llega nadie:', error instanceof Error ? error.message : error);
  }

  return {
    entrada,
    turnoPadre,
    procedencia,
    candidatos,
    calendario: mundo.calendario,
    escenaEnCurso: enCurso,
    rama,
    sistema: mundo.sistema,
    bandas,
    contextoArbitro,
    baseReparto,
  };
}

/** El último `lugarFinal` no vacío de los pasajes de la escena en curso, de atrás adelante. */
/** Los hilos cerrados por un hecho, con el turno de ese hecho. */
async function hilosCerradosEnTurnos(db: Db, hilos: Hilo[]): Promise<{ titulo: string; turnoId: string }[]> {
  const cerrados: { titulo: string; turnoId: string }[] = [];
  for (const h of hilos) {
    if (h.estado !== 'cerrado' || !h.cerradoPor) continue;
    const turnoId = (await obtenerHecho(db, h.cerradoPor))?.turnoOrigenId;
    if (turnoId) cerrados.push({ titulo: h.titulo, turnoId });
  }
  return cerrados;
}

function lugarDelJugador(rama: Turno[], escenaId: string): string | null {
  for (let i = rama.length - 1; i >= 0; i--) {
    const t = rama[i]!;
    if (t.escenaId !== escenaId) return null;
    if (t.lugarFinal) return t.lugarFinal;
  }
  return null;
}
