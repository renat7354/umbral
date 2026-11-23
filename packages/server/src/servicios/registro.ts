/**
 * Lo que la ficha enseña, y a quién.
 *
 * La propia, siempre exacta, con su cifra sobre cien. La ajena, según lo que
 * el jugador sepa de esa persona: de 0 a 25 una impresión, de 26 a 60 letras
 * aproximadas, de 61 en adelante la letra exacta y la prueba. La cifra ajena
 * no viaja nunca: lo que no se manda no se puede pintar por error.
 */

import {
  JUGADOR,
  type Cambio,
  type ClaseObstaculo,
  type LineaRegistro,
  type Mundo,
  type RegistroVisible,
  type SistemaMundo,
  type TiradaVisible,
} from '@umbral/shared';
import type { Db } from '../db/client.js';
import { obtenerHistoria } from '../db/repos/historia.js';
import { obtenerMundo } from '../db/repos/mundo.js';
import { ramaHasta } from '../db/repos/turno.js';
import { letraDeDificultad, valorCentralDeLetra } from '../engine/intento.js';
import { formatearMomento } from '../engine/reloj.js';
import { listarPersonajes } from '../db/repos/personaje.js';
import { listarRelaciones, obtenerRelacion } from '../db/repos/hilo.js';
import { listarAtributos, obtenerFicha } from '../db/repos/registro.js';
import { letraAproximada, letraDe, nivelDeRelacion, rangoDe } from '../engine/economia.js';

/** Cuántos turnos dura el triángulo de un cambio. */
export const TURNOS_DE_NOVEDAD = 3;

/** Los tres umbrales de lo que se ve de alguien. */
const SOLO_IMPRESION = 25;
const LETRAS_APROXIMADAS = 60;

/**
 * Lo que se ve de las letras de alguien según cuánto lo conoces: nada (solo
 * la impresión), la letra sin signo o la letra entera. La propia, entera.
 * Es la regla de la ficha ajena; la pestaña de tiradas la usa igual, para que
 * no sea una puerta lateral a la letra de quien no conoces.
 */
function visibilidadDeLetras(conocimiento: number, propio: boolean): 'nada' | 'aproximada' | 'entera' {
  if (propio) return 'entera';
  if (conocimiento <= SOLO_IMPRESION) return 'nada';
  return conocimiento <= LETRAS_APROXIMADAS ? 'aproximada' : 'entera';
}

export async function montarRegistro(
  db: Db,
  historiaId: string,
  personajeId: string,
): Promise<RegistroVisible | null> {
  const historia = await obtenerHistoria(db, historiaId);
  const mundo = historia ? await obtenerMundo(db, historia.mundoId) : null;
  const ficha = await obtenerFicha(db, historiaId, personajeId);
  if (!historia || !mundo || !ficha) return null;

  const { sistema } = mundo;
  const propio = personajeId === JUGADOR;
  const indice = await indiceDeTurno(db, historia.turnoActualId);
  const cambio = (ultimo: number | null, direccion: Cambio = 'sube'): Cambio =>
    ultimo !== null && ultimo > indice - TURNOS_DE_NOVEDAD ? direccion : null;

  const visibilidad = visibilidadDeLetras(ficha.cabecera.conocimiento, propio);
  const nada = visibilidad === 'nada';
  const aproximada = visibilidad === 'aproximada';

  const letra = (valor: number) =>
    aproximada ? letraAproximada(valor, sistema.bandas) : letraDe(valor, sistema.bandas);

  const ordenados = sistema.atributos
    .map((eje) => ({ eje, a: ficha.atributos.find((x) => x.clave === eje.clave) }))
    .filter((x): x is { eje: (typeof x)['eje']; a: NonNullable<(typeof x)['a']> } => Boolean(x.a));

  const atributos: LineaRegistro[] | null = nada
    ? null
    : ordenados.map(({ eje, a }) => ({
        nombre: eje.nombre,
        letra: letra(a.valor),
        valor: propio ? a.valor : null,
        aproximada,
        // La prueba de cómo lo sabes solo se gana conociendo bien a alguien.
        motivo: (propio || !aproximada) && a.evidencia ? a.evidencia : null,
        cambio: propio ? cambio(a.ultimoCambio) : null,
      }));

  const propia = propio ? ficha : await obtenerFicha(db, historiaId, JUGADOR);

  const personajes = await listarPersonajes(db, historia.mundoId, historiaId);
  const nombreDe = (id: string) => personajes.find((p) => p.id === id)?.nombre ?? id;

  const relaciones = propio
    ? (await listarRelaciones(db, historiaId))
        // Una relación nacida solo de un rumor delataría que el rumor existe.
        .filter((r) => r.aId === JUGADOR && !r.porRumor)
        .sort((a, b) => b.intensidad - a.intensidad)
        .map((r) => ({
          personajeId: r.deId,
          nombre: nombreDe(r.deId),
          nivel: nivelDeRelacion(r.intensidad, sistema).nombre,
          intensidad: r.intensidad,
          naturaleza: r.naturaleza,
          motivo: r.notaReciente || null,
          cambio: cambio(r.ultimoCambio, r.ultimaDireccion),
        }))
    : [];

  const relSuya = propio ? null : await obtenerRelacion(db, historiaId, personajeId, JUGADOR);
  // Lo mismo en la ficha ajena: si solo la ha tocado un rumor, no se ve cómo te trata.
  const suya = relSuya && !relSuya.porRumor ? relSuya : null;

  const llevas = ficha.objetos.map((o) => (o.cantidad > 1 ? `${o.nombre} (${o.cantidad})` : o.nombre));
  if (ficha.cabecera.dinero > 0) {
    llevas.push(`${ficha.cabecera.dinero} ${sistema.moneda.simbolo || sistema.moneda.nombre}`);
  }

  return {
    propio,
    titulo: ficha.cabecera.titulo,
    afiliacion: ficha.cabecera.afiliacion,
    rango: nada ? null : rangoDe(ficha.atributos.map((a) => a.valor), sistema),
    estado: ficha.cabecera.estado,
    impresion: nada && propia ? impresionDe(ficha.atributos, propia.atributos) : null,
    talentos: propio
      ? sistema.atributos.map((e) => ({
          nombre: e.nombre,
          valor: ficha.talentos.find((t) => t.clave === e.clave)?.valor ?? 5,
        }))
      : null,
    atributos,
    ranking: propio ? await ranking(db, historiaId, ficha.atributos, sistema) : null,
    habilidades: nada
      ? []
      : ficha.habilidades.map((h) => ({
          nombre: h.nombre,
          letra: letra(h.valor),
          valor: propio ? h.valor : null,
          aproximada,
          motivo: h.procedencia || null,
          cambio: propio ? cambio(h.ultimoCambio) : null,
        })),
    // Lo que lleva otro solo se sabe conociéndolo bien.
    llevas: propio || !aproximada ? llevas : [],
    relaciones,
    contigo: suya
      ? {
          // El nivel sí se ve: es cómo te trata, y eso se nota desde fuera.
          nivel: nivelDeRelacion(suya.intensidad, sistema).nombre,
          naturaleza: suya.naturaleza,
          cambio: cambio(suya.ultimoCambio, suya.ultimaDireccion),
        }
      : null,
    tiradas: propio ? await tiradasDeLaRama(db, historiaId, historia.turnoActualId, mundo, personajes) : [],
  };
}

const PALABRA_DE_CLASE: Record<ClaseObstaculo, string> = {
  facil: 'fácil',
  normal: 'normal',
  dificil: 'difícil',
  extremo: 'extremo',
};

const RESULTADO_EN_PALABRAS = {
  exito: 'éxito',
  exito_con_coste: 'éxito con coste',
  fallo: 'fallo',
} as const;

/**
 * Las tiradas de la rama activa, de la más reciente a la más antigua.
 *
 * Al jugador le llega el resultado y contra quién o qué. La letra de un
 * personaje sigue la regla de la ficha ajena con lo que hoy sabe de él (nada,
 * sin signo o entera); un obstáculo o «normal» va siempre en palabras. Los
 * dados, el modificador y el valor no salen de aquí. El nombre del oponente va
 * tal cual: la ruta lo vela como a todo texto.
 */
async function tiradasDeLaRama(
  db: Db,
  historiaId: string,
  hojaId: string | null,
  mundo: Mundo,
  personajes: { id: string; nombre: string; fijos: { bandas?: Record<string, string> } }[],
): Promise<TiradaVisible[]> {
  if (!hojaId) return [];
  const { sistema } = mundo;
  const lineas: TiradaVisible[] = [];
  /** La letra con la que se tiró, recortada a lo que el jugador sabe hoy de esa persona. */
  const letraVisibleDe = async (
    oponente: { id: string; fijos: { bandas?: Record<string, string> } },
    clave: string,
  ): Promise<string | null> => {
    const exacta = letraDeDificultad(oponente.id, [{ id: oponente.id, bandas: oponente.fijos.bandas }], sistema, clave);
    const conocimiento = (await obtenerFicha(db, historiaId, oponente.id))?.cabecera.conocimiento ?? 0;
    const visibilidad = visibilidadDeLetras(conocimiento, false);
    if (visibilidad === 'nada') return null;
    return visibilidad === 'aproximada'
      ? letraAproximada(valorCentralDeLetra(exacta, sistema.bandas), sistema.bandas)
      : exacta;
  };
  for (const turno of await ramaHasta(db, hojaId)) {
    const t = turno.decisionDirector?.tirada;
    if (!t) continue;
    const oponente = personajes.find((p) => p.id === t.oposicion);
    const obstaculo = oponente ? undefined : sistema.obstaculos.find((o) => o.id === t.oposicion);
    const letra = oponente ? await letraVisibleDe(oponente, t.clave) : null;
    const contra = oponente
      ? letra
        ? `${oponente.nombre} (${letra})`
        : oponente.nombre
      : obstaculo
        ? `${obstaculo.nombre} (${PALABRA_DE_CLASE[obstaculo.clase]})`
        : `lo que se te opone (${PALABRA_DE_CLASE.normal})`;
    lineas.push({
      turnoId: turno.id,
      momento: formatearMomento(mundo.calendario, turno.minuto ?? 0, ''),
      clave: sistema.atributos.find((e) => e.clave === t.clave)?.nombre ?? t.clave,
      contra,
      resultado: RESULTADO_EN_PALABRAS[t.resultado],
      coste: t.coste,
    });
  }
  return lineas.reverse();
}

/** "Claramente por encima de ti": lo único que se ve de un desconocido. */
function impresionDe(suyos: { valor: number }[], tuyos: { valor: number }[]): string {
  const media = (xs: { valor: number }[]) =>
    xs.length ? xs.reduce((a, b) => a + b.valor, 0) / xs.length : 0;
  const d = media(suyos) - media(tuyos);
  return d >= 12
    ? 'Claramente por encima de ti'
    : d <= -12
      ? 'Por debajo de ti'
      : 'Más o menos a tu altura';
}

/** "De los 6 con ficha, solo 2 te superan en Control." Lo tuyo mejor colocado. */
async function ranking(
  db: Db,
  historiaId: string,
  propios: { clave: string; valor: number }[],
  sistema: SistemaMundo,
): Promise<string | null> {
  const todos = await listarAtributos(db, historiaId);
  const otros = new Set(todos.filter((a) => a.personajeId !== JUGADOR).map((a) => a.personajeId));
  if (otros.size < 2 || propios.length === 0) return null;

  let mejor: { clave: string; superan: number } | null = null;
  for (const a of propios) {
    const superan = todos.filter(
      (x) => x.personajeId !== JUGADOR && x.clave === a.clave && x.valor > a.valor,
    ).length;
    if (!mejor || superan < mejor.superan) mejor = { clave: a.clave, superan };
  }
  if (!mejor) return null;

  const eje = sistema.atributos.find((e) => e.clave === mejor.clave)?.nombre ?? mejor.clave;
  const n = otros.size;
  if (mejor.superan === 0) return `De los ${n} con ficha, nadie te supera en ${eje}.`;
  const verbo = mejor.superan === 1 ? 'te supera' : 'te superan';
  // "Solo" únicamente cuando es poca gente: "solo 3 de 4" no consuela a nadie.
  return mejor.superan <= n / 3
    ? `De los ${n} con ficha, solo ${mejor.superan} ${verbo} en ${eje}.`
    : `${mejor.superan} de los ${n} con ficha ${verbo} en ${eje}. Es donde mejor vas.`;
}

export async function indiceDeTurno(db: Db, turnoId: string | null): Promise<number> {
  if (!turnoId) return 0;
  const { rows } = await db.query<{ indice: number }>(`SELECT indice FROM turno WHERE id = $1`, [
    turnoId,
  ]);
  return rows[0]?.indice ?? 0;
}

/** Algo del jugador —o de cómo lo ven— cambió justo en el turno `indice`. */
export async function hayNovedadEnRegistro(
  db: Db,
  historiaId: string,
  indice: number,
): Promise<boolean> {
  if (indice <= 0) return false;
  const { rows } = await db.query<{ n: number }>(
    `SELECT (
       (SELECT count(*) FROM atributo  WHERE historia_id = $1 AND personaje_id = $2 AND ultimo_cambio = $3) +
       (SELECT count(*) FROM habilidad WHERE historia_id = $1 AND personaje_id = $2 AND ultimo_cambio = $3) +
       (SELECT count(*) FROM objeto    WHERE historia_id = $1 AND poseedor_id  = $2 AND obtenido_en_turno = $3) +
       (SELECT count(*) FROM relacion  WHERE historia_id = $1 AND a_id         = $2 AND ultimo_cambio = $3)
     )::int AS n`,
    [historiaId, JUGADOR, indice],
  );
  return (rows[0]?.n ?? 0) > 0;
}
