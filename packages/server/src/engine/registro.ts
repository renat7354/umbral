/**
 * Lo que el extractor encontró en la prosa, convertido en movimientos del
 * registro.
 *
 * Aquí se aplica la regla que impide la inflación: el extractor dice QUÉ se
 * movió y por qué; la cantidad la calcula `economia.ts`. Y se filtra lo que
 * el modelo pueda haber inventado: nadie que no estuviera en escena se mueve,
 * ningún eje que el mundo no tenga existe, y cada persona cuenta como mucho
 * un esfuerzo por turno —escribir «entreno» no es entrenar—.
 *
 * Antes de cada escritura, `registrarCambio`: es lo que hace que rebobinar
 * devuelva también las subidas, los objetos y las relaciones.
 */

import { JUGADOR, type TipoVinculo } from '@umbral/shared';
import type { Db } from '../db/client.js';
import { romanceProhibido } from './menores.js';
import { nuevoId } from '../util/id.js';
import { registrarCambio } from '../db/repos/efecto.js';
import { guardarHecho } from '../db/repos/memoria.js';
import { guardarRelacion, obtenerRelacion } from '../db/repos/hilo.js';
import { obtenerHistoria } from '../db/repos/historia.js';
import { obtenerMundo } from '../db/repos/mundo.js';
import {
  guardarAtributo,
  guardarCabecera,
  guardarHabilidad,
  guardarObjeto,
  listarAtributos,
  listarHabilidades,
  listarObjetos,
  listarTalentos,
  obtenerCabecera,
  obtenerObjeto,
} from '../db/repos/registro.js';
import {
  acotar100,
  cambioRelacion,
  subidaAtributo,
  subidaConocimiento,
  type PesoMomento,
} from './economia.js';
import type { Extraccion, OpcionesPostproceso } from './postproceso.js';

const TALENTO_NEUTRO = 5;
/*
 * Un desconocido está en el centro de la escala, no abajo. La fórmula de las
 * relaciones mide la distancia al extremo hacia el que se mueve, así que con
 * el desconocido en 10 cada gesto amable sumaba +1 y hacían falta veinte
 * turnos para notar nada. En 50, ganarse a alguien neutral es rápido y
 * ganarse a quien te detesta, lento: lo que el diseño pedía.
 */
export const RELACION_DESCONOCIDO = 50;

export interface ResultadoRegistro {
  esfuerzos: number;
  relaciones: number;
  /** De esas relaciones, las de peso 'grave' que se escribieron (tras la guardia de menores). */
  relacionesGraves: number;
  entreEllos: number;
  objetos: number;
}

export async function aplicarRegistro(
  o: OpcionesPostproceso,
  extraccion: Extraccion,
  enEscena: string[],
): Promise<ResultadoRegistro> {
  const { db, historiaId } = o;
  const resultado: ResultadoRegistro = { esfuerzos: 0, relaciones: 0, relacionesGraves: 0, entreEllos: 0, objetos: 0 };

  const historia = await obtenerHistoria(db, historiaId);
  const mundo = historia ? await obtenerMundo(db, historia.mundoId) : null;
  if (!mundo) return resultado;

  const presentes = new Set([...enEscena, JUGADOR]);
  const ejes = new Set(mundo.sistema.atributos.map((a) => a.clave));

  resultado.esfuerzos = await aplicarEsfuerzos(o, extraccion, presentes, ejes);
  const relaciones = await relacionesDelExtractor(o, extraccion, enEscena);
  resultado.relaciones = relaciones.total;
  resultado.relacionesGraves = relaciones.graves;
  resultado.entreEllos = await aplicarEntreEllos(o, extraccion, enEscena);
  resultado.objetos = await objetosDelExtractor(o, extraccion, presentes, enEscena);
  await aplicarCabeceras(o, extraccion, presentes);

  return resultado;
}

/**
 * Uno por persona y turno, sobre un eje del mundo o una habilidad que ya tiene.
 * Si el turno tuvo tirada, la progresión del protagonista la puso `aplicarIntento`:
 * aquí no se le sube nada más (§12).
 */
async function aplicarEsfuerzos(
  o: OpcionesPostproceso,
  extraccion: Extraccion,
  presentes: Set<string>,
  ejes: Set<string>,
): Promise<number> {
  const { db, historiaId, turnoId, indice } = o;
  const yaSeEsforzo = new Set<string>();
  let aplicados = 0;

  for (const e of extraccion.esfuerzos) {
    if (!presentes.has(e.personajeId) || yaSeEsforzo.has(e.personajeId)) continue;
    if (e.personajeId === JUGADOR && o.tirada) continue;

    if (ejes.has(e.clave)) {
      const atributo = (await listarAtributos(db, historiaId, e.personajeId)).find(
        (a) => a.clave === e.clave,
      );
      if (!atributo) continue;
      yaSeEsforzo.add(e.personajeId);

      const talento =
        (await listarTalentos(db, historiaId, e.personajeId)).find((t) => t.clave === e.clave)
          ?.valor ?? TALENTO_NEUTRO;
      const subida = subidaAtributo(talento, atributo.valor);
      // Llegar a 0 es deliberado: ha tocado su techo por ese camino.
      if (subida === 0) continue;

      await registrarCambio(db, turnoId, 'atributo', [historiaId, e.personajeId, e.clave]);
      await guardarAtributo(db, {
        ...atributo,
        valor: acotar100(atributo.valor + subida),
        evidencia: e.motivo,
        ultimoCambio: indice,
      });
      aplicados++;
      continue;
    }

    const habilidad = (await listarHabilidades(db, historiaId, e.personajeId)).find(
      (h) => h.nombre.toLowerCase() === e.clave.toLowerCase(),
    );
    if (!habilidad) continue;
    yaSeEsforzo.add(e.personajeId);

    const subida = subidaAtributo(TALENTO_NEUTRO, habilidad.valor);
    if (subida === 0) continue;
    await registrarCambio(db, turnoId, 'habilidad', [habilidad.id]);
    await guardarHabilidad(db, {
      ...habilidad,
      valor: acotar100(habilidad.valor + subida),
      ultimoCambio: indice,
    });
    aplicados++;
  }

  return aplicados;
}

/** Más de tres vínculos movidos por turno ya no es una escena, es un culebrón. */
export const MAX_ENTRE_ELLOS = 3;

/**
 * El tipo que queda tras un cambio. 'otro' es «no sé»: no borra un tipo que ya
 * se conocía. Cualquier otro valor sustituye al anterior.
 */
export function tipoResultante(propuesto: TipoVinculo, actual: TipoVinculo | undefined): TipoVinculo {
  return propuesto === 'otro' ? (actual ?? 'otro') : propuesto;
}

/**
 * La guardia de menores. Si falla o rechaza, la escritura se salta: nunca se
 * permite por un error tragado.
 */
export async function rechazoDeMenores(
  db: Db,
  historiaId: string,
  ids: string[],
  tipo: TipoVinculo,
  texto: string,
  que: string,
): Promise<boolean> {
  try {
    const prohibido = await romanceProhibido(db, historiaId, ids, { tipo, texto });
    if (!prohibido) return false;
    console.error(`  guardia de menores: no se guarda ${que}: ${prohibido}`);
  } catch (e) {
    console.error(`  guardia de menores: falló al comprobar ${que}; no se guarda:`, e);
  }
  return true;
}

/** Entre dos presentes, nunca con el jugador. El jugador lo ha visto: queda observado. */
async function aplicarEntreEllos(
  o: OpcionesPostproceso,
  extraccion: Extraccion,
  enEscena: string[],
): Promise<number> {
  const { db, historiaId, turnoId, indice } = o;
  const presentes = new Set(enEscena);
  const yaMovido = new Set<string>();
  let aplicados = 0;

  for (const r of extraccion.entreEllos) {
    if (aplicados >= MAX_ENTRE_ELLOS) break;
    if (r.deId === r.aId || r.deId === JUGADOR || r.aId === JUGADOR) continue;
    if (!presentes.has(r.deId) || !presentes.has(r.aId)) continue;
    const par = `${r.deId}→${r.aId}`;
    if (yaMovido.has(par)) continue;
    yaMovido.add(par);

    const actual = await obtenerRelacion(db, historiaId, r.deId, r.aId);
    const tipo = tipoResultante(r.tipo, actual?.tipo);
    if (await rechazoDeMenores(db, historiaId, [r.deId, r.aId], tipo, `${r.naturaleza} ${r.motivo}`, `el vínculo ${r.deId}→${r.aId}`)) {
      continue;
    }
    const id = actual?.id ?? nuevoId('rel');
    const desde = actual?.intensidad ?? RELACION_DESCONOCIDO;
    await registrarCambio(db, turnoId, 'relacion', [id]);
    await guardarRelacion(db, {
      id,
      historiaId,
      deId: r.deId,
      aId: r.aId,
      tipo,
      naturaleza: r.naturaleza.trim() || actual?.naturaleza || 'desconocido',
      intensidad: acotar100(desde + cambioRelacion(desde, r.direccion)),
      notaReciente: r.motivo,
      ultimoCambio: indice,
      ultimaDireccion: r.direccion,
      observada: true,
      porRumor: false,
    });
    aplicados++;
  }
  return aplicados;
}

/** Un cambio de lo que alguien siente hacia el protagonista. Lo que falta conserva lo que ya había. */
export interface CambioRelacionJugador {
  con: string;
  direccion: 'sube' | 'baja';
  peso: PesoMomento;
  /** La clase de vínculo propuesta; 'otro' (por defecto) conserva la que ya tenía. */
  tipo?: TipoVinculo;
  naturaleza?: string;
  motivo?: string;
}

/**
 * De alguien hacia el protagonista, y solo en esa dirección (S16). Cada cambio
 * pasa por la guardia de menores; devuelve cuántos se escribieron.
 */
export async function aplicarRelaciones(
  db: Db,
  turnoId: string,
  historiaId: string,
  cambios: CambioRelacionJugador[],
  indice: number,
): Promise<number> {
  let aplicadas = 0;
  for (const c of cambios) {
    if (c.con === JUGADOR) continue;
    const actual = await obtenerRelacion(db, historiaId, c.con, JUGADOR);
    const tipo = tipoResultante(c.tipo ?? 'otro', actual?.tipo);
    const naturaleza = c.naturaleza?.trim() || actual?.naturaleza || 'desconocido';
    const motivo = c.motivo ?? '';
    if (
      await rechazoDeMenores(db, historiaId, [c.con, JUGADOR], tipo, `${naturaleza} ${motivo}`, `la relación ${c.con}→protagonista`)
    ) {
      continue;
    }
    const id = actual?.id ?? nuevoId('rel');
    const desde = actual?.intensidad ?? RELACION_DESCONOCIDO;

    await registrarCambio(db, turnoId, 'relacion', [id]);
    await guardarRelacion(db, {
      id,
      historiaId,
      deId: c.con,
      aId: JUGADOR,
      tipo,
      naturaleza,
      intensidad: acotar100(desde + cambioRelacion(desde, c.direccion, c.peso)),
      notaReciente: motivo || actual?.notaReciente || '',
      ultimoCambio: indice,
      ultimaDireccion: c.direccion,
      observada: actual?.observada ?? false,
      // Se ha movido en escena: ya no es solo un rumor, la ficha propia lo enseña.
      porRumor: false,
    });
    aplicadas++;
  }
  return aplicadas;
}

/**
 * Lo que el extractor vio: alguien de la escena, uno por persona y turno.
 * Devuelve cuántas se escribieron y cuántas de ellas eran graves: una grave
 * aplicada es una señal de avance (F10).
 */
async function relacionesDelExtractor(
  o: OpcionesPostproceso,
  extraccion: Extraccion,
  enEscena: string[],
): Promise<{ total: number; graves: number }> {
  const yaMovida = new Set<string>();
  const cambios: CambioRelacionJugador[] = [];
  for (const r of extraccion.relaciones) {
    if (r.personajeId === JUGADOR || !enEscena.includes(r.personajeId)) continue;
    if (yaMovida.has(r.personajeId)) continue;
    yaMovida.add(r.personajeId);
    cambios.push({
      con: r.personajeId,
      direccion: r.direccion,
      peso: r.peso,
      tipo: r.tipo,
      naturaleza: r.naturaleza,
      motivo: r.motivo,
    });
  }
  // Por separado, para saber cuántas graves pasaron la guardia: cada persona va en una sola.
  const graves = await aplicarRelaciones(o.db, o.turnoId, o.historiaId, cambios.filter((c) => c.peso === 'grave'), o.indice);
  const normales = await aplicarRelaciones(o.db, o.turnoId, o.historiaId, cambios.filter((c) => c.peso !== 'grave'), o.indice);
  return { total: graves + normales, graves };
}

/**
 * Marca como perdidos los objetos indicados por id (S16). Nunca borra: rebobinar
 * los devuelve. Un id que no existe o ya está perdido se salta.
 */
export async function aplicarObjetos(
  db: Db,
  turnoId: string,
  historiaId: string,
  perdidas: { objetoId: string }[],
  indice: number,
): Promise<number> {
  let aplicados = 0;
  for (const { objetoId } of perdidas) {
    const tiene = await obtenerObjeto(db, historiaId, objetoId);
    if (!tiene || tiene.perdidoEnTurno !== null) continue;
    await registrarCambio(db, turnoId, 'objeto', [tiene.id]);
    await guardarObjeto(db, { ...tiene, perdidoEnTurno: indice });
    aplicados++;
  }
  return aplicados;
}

/** Se ganan con un hecho anclado al lado; se pierden marcándolos, nunca borrándolos. */
async function objetosDelExtractor(
  o: OpcionesPostproceso,
  extraccion: Extraccion,
  presentes: Set<string>,
  enEscena: string[],
): Promise<number> {
  const { db, historiaId, turnoId, indice } = o;
  let aplicados = 0;

  for (const obj of extraccion.objetos) {
    if (!presentes.has(obj.poseedorId)) continue;
    const nombre = obj.nombre.trim();

    if (obj.accion === 'pierde') {
      const tiene = (await listarObjetos(db, historiaId, obj.poseedorId)).find(
        (x) => x.nombre.toLowerCase() === nombre.toLowerCase(),
      );
      if (!tiene) continue;
      aplicados += await aplicarObjetos(db, turnoId, historiaId, [{ objetoId: tiene.id }], indice);
      continue;
    }

    const id = nuevoId('obj');
    await registrarCambio(db, turnoId, 'objeto', [id]);
    await guardarObjeto(db, {
      id,
      historiaId,
      poseedorId: obj.poseedorId,
      nombre,
      descripcion: obj.descripcion,
      cantidad: obj.cantidad,
      obtenidoEnTurno: indice,
      perdidoEnTurno: null,
    });

    /*
     * Cada objeto obtenido crea además un hecho anclado, así que la llave del
     * vagón once queda sostenida por dos sistemas a la vez: la ficha y la
     * memoria que el Narrador sí lee.
     */
    const hechoId = nuevoId('hecho');
    const quien =
      obj.poseedorId === JUGADOR
        ? o.entrada.historia.nombreJugador
        : (o.entrada.elenco.find((p) => p.personajeId === obj.poseedorId)?.nombre ??
          obj.poseedorId);
    await registrarCambio(db, turnoId, 'hecho', [hechoId]);
    await guardarHecho(
      db,
      {
        id: hechoId,
        historiaId,
        turnoOrigenId: turnoId,
        texto: `${quien} tiene ${nombre}${obj.descripcion ? ` (${obj.descripcion})` : ''}.`,
        // Lo escribe el motor a partir del objeto, no un modelo desde la prosa:
        // no tiene cita y no pasa por el validador (decisión del autor).
        cita: null,
        importancia: 3,
        anclado: true,
        superadoPor: null,
        entidades: [obj.poseedorId],
        testigos: [...enEscena, JUGADOR],
        alcance: null,
        ecosRevisado: false,
        creadoEn: new Date().toISOString(),
      },
      null,
    );
    aplicados++;
  }

  return aplicados;
}

/**
 * Dinero y conocimiento: lo que vive en la cabecera de la ficha. El estado ya
 * no lo toca el extractor (F10): sale de los efectos, en el post-proceso.
 */
async function aplicarCabeceras(
  o: OpcionesPostproceso,
  extraccion: Extraccion,
  presentes: Set<string>,
): Promise<void> {
  const { db, historiaId, turnoId } = o;

  const tocados = new Set([
    ...extraccion.dinero.map((d) => d.personajeId),
    ...extraccion.conocido.map((c) => c.personajeId),
  ]);

  for (const personajeId of tocados) {
    if (!presentes.has(personajeId)) continue;
    const cabecera = await obtenerCabecera(db, historiaId, personajeId);
    if (!cabecera) continue;

    const dinero = extraccion.dinero
      .filter((d) => d.personajeId === personajeId)
      .reduce((total, d) => total + d.cambio, cabecera.dinero);
    const conocido =
      personajeId !== JUGADOR && extraccion.conocido.some((c) => c.personajeId === personajeId);

    await registrarCambio(db, turnoId, 'ficha', [historiaId, personajeId]);
    await guardarCabecera(db, {
      ...cabecera,
      dinero: Math.max(0, dinero),
      conocimiento: conocido
        ? Math.min(100, cabecera.conocimiento + subidaConocimiento(cabecera.conocimiento))
        : cabecera.conocimiento,
    });
  }
}
