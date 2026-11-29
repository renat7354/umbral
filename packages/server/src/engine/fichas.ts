/**
 * La ficha de partida de un personaje: se genera la primera vez que hace
 * falta, a partir de cómo está escrito, y a partir de ahí solo la mueve la
 * historia.
 *
 * Perezosa a propósito. Escribir treinta fichas completas al crear una
 * partida rompería lo que hace barato tener elencos grandes, y las partidas
 * que ya estaban en curso se migran solas así.
 *
 * No se registra como efecto de turno: es estado derivado, no consecuencia de
 * la escena. Rebobinar no la borra para volver a tirarla con otros números.
 */

import { z } from 'zod';
import { JUGADOR } from '@umbral/shared';
import type { Db } from '../db/client.js';
import type { EtiquetaLlamada, ProveedorModelo } from '../llm/provider.js';
import { nuevoId } from '../util/id.js';
import { obtenerHistoria } from '../db/repos/historia.js';
import { obtenerMundo } from '../db/repos/mundo.js';
import { esDeLaPartida, obtenerPersonaje } from '../db/repos/personaje.js';
import { guardarRelacion, obtenerRelacion } from '../db/repos/hilo.js';
import {
  crearCabeceraSiFalta,
  guardarAtributo,
  guardarHabilidad,
  guardarObjeto,
  guardarTalento,
  obtenerCabecera,
} from '../db/repos/registro.js';
import { acotar100 } from './economia.js';
import { romanceProhibido } from './menores.js';
import { ESTADO_NORMAL, estadoNotable } from './registro-texto.js';
import { SISTEMA_FICHAS, mensajeFicha } from './prompts/fichas.js';

export const HERRAMIENTA_FICHA = 'generar_ficha';

/*
 * Sin rangos en el esquema a propósito: un talento de 14 se acota a 10 aquí,
 * en el motor. Con el rango en el esquema, un solo número fuera de sitio
 * tiraría la ficha entera.
 */
export const FichaGeneradaEsquema = z.object({
  titulo: z.string(),
  afiliacion: z.string(),
  estado: z.string(),
  talentos: z.array(z.object({ clave: z.string(), valor: z.number() })),
  atributos: z.array(z.object({ clave: z.string(), valor: z.number(), evidencia: z.string() })),
  habilidades: z.array(
    z.object({
      nombre: z.string().min(1),
      descripcion: z.string(),
      valor: z.number(),
      procedencia: z.string(),
    }),
  ),
  objetos: z.array(
    z.object({ nombre: z.string().min(1), descripcion: z.string(), cantidad: z.number() }),
  ),
  dinero: z.number(),
  relacionContigo: z
    .object({ intensidad: z.number(), naturaleza: z.string().min(1) })
    .nullable(),
});

export type FichaGenerada = z.infer<typeof FichaGeneradaEsquema>;

/** Valores neutros para lo que el modelo no devuelva. */
const TALENTO_NEUTRO = 5;
const ATRIBUTO_NEUTRO = 10;
/*
 * Un desconocido está en el centro de la escala, no abajo. La fórmula de las
 * relaciones mide la distancia al extremo hacia el que se mueve, así que con
 * el desconocido en 10 cada gesto amable sumaba +1 y hacían falta veinte
 * turnos para notar nada. En 50, ganarse a alguien neutral es rápido y
 * ganarse a quien te detesta, lento: lo que el diseño pedía.
 */
const RELACION_DESCONOCIDO = 50;

/** Cuántos hechos sobre la persona viajan al generador. */
const HECHOS_PARA_GENERAR = 20;

interface OpcionesFicha {
  db: Db;
  proveedor: ProveedorModelo;
  historiaId: string;
  personajeId: string;
  etiqueta: EtiquetaLlamada;
}

/** Genera la ficha si no existe. Devuelve si la ha generado ahora. */
export async function asegurarFicha(o: OpcionesFicha): Promise<boolean> {
  const { db, historiaId, personajeId } = o;
  if (await obtenerCabecera(db, historiaId, personajeId)) return false;

  const historia = await obtenerHistoria(db, historiaId);
  if (!historia) return false;
  const mundo = await obtenerMundo(db, historia.mundoId);
  if (!mundo) return false;

  const esJugador = personajeId === JUGADOR;
  const personaje = esJugador ? null : await obtenerPersonaje(db, personajeId);
  // El de otra partida no existe en esta (F8b).
  if (!esJugador && (!personaje || !esDeLaPartida(personaje, historiaId))) return false;

  /*
   * Lo que ya pasó con esta persona. En una partida nueva no hay nada; en una
   * de antes del registro, es lo que hace que la ficha refleje cincuenta turnos
   * de historia y no solo la descripción con la que empezó.
   */
  const { rows: hechos } = await db.query<{ texto: string }>(
    `SELECT texto FROM hecho
      WHERE historia_id = $1 AND superado_por IS NULL
        AND EXISTS (SELECT 1 FROM jsonb_array_elements_text(entidades) e WHERE e.value = $2)
      ORDER BY anclado DESC, importancia DESC, creado_en DESC
      LIMIT ${HECHOS_PARA_GENERAR}`,
    [historiaId, personajeId],
  );

  // El modelo primero y la escritura después: si la llamada falla, no queda nada a medias.
  const { valor } = await o.proveedor.generarJson({
    sistema: SISTEMA_FICHAS,
    usuario: mensajeFicha({
      sistema: mundo.sistema,
      nombre: esJugador ? historia.nombreJugador : personaje!.nombre,
      descripcion: esJugador
        ? historia.descripcionJugador
        : `${personaje!.resena}\n\n${personaje!.expediente ?? ''}`.trim(),
      hechos: hechos.map((h) => h.texto),
      esJugador,
      protagonista: historia.nombreJugador,
    }),
    esquema: FichaGeneradaEsquema,
    nombreHerramienta: HERRAMIENTA_FICHA,
    descripcionHerramienta: 'La ficha de partida del personaje.',
    maxTokens: 2000,
    etiqueta: o.etiqueta,
  });

  // Lo que sabes de alguien al conocerlo: nada, salvo lo que ya has visto.
  const conocimiento = esJugador ? 100 : Math.min(60, 5 * hechos.length);

  // El cerrojo: si otro camino la generó mientras esperábamos al modelo, gana él.
  const creada = await crearCabeceraSiFalta(db, {
    historiaId,
    personajeId,
    titulo: valor.titulo.trim(),
    afiliacion: valor.afiliacion.trim(),
    estado: estadoNotable(valor.estado) ? valor.estado.trim() : ESTADO_NORMAL,
    dinero: Math.max(0, Math.round(valor.dinero)),
    conocimiento,
    estadoVerificado: true,
  });
  if (!creada) return false;

  for (const eje of mundo.sistema.atributos) {
    const t = valor.talentos.find((x) => x.clave === eje.clave);
    await guardarTalento(db, {
      historiaId,
      personajeId,
      clave: eje.clave,
      valor: Math.max(1, Math.min(10, Math.round(t?.valor ?? TALENTO_NEUTRO))),
    });

    const a = valor.atributos.find((x) => x.clave === eje.clave);
    const inicial = acotar100(a?.valor ?? ATRIBUTO_NEUTRO);
    await guardarAtributo(db, {
      historiaId,
      personajeId,
      clave: eje.clave,
      valor: inicial,
      base: inicial,
      evidencia: a?.evidencia ?? '',
      ultimoCambio: null,
    });
  }

  for (const h of valor.habilidades) {
    await guardarHabilidad(db, {
      id: nuevoId('hab'),
      historiaId,
      personajeId,
      nombre: h.nombre.trim(),
      descripcion: h.descripcion,
      valor: acotar100(h.valor),
      procedencia: h.procedencia,
      adquiridaEnTurno: 0,
      ultimoCambio: null,
    });
  }

  for (const obj of valor.objetos) {
    await guardarObjeto(db, {
      id: nuevoId('obj'),
      historiaId,
      poseedorId: personajeId,
      nombre: obj.nombre.trim(),
      descripcion: obj.descripcion,
      cantidad: Math.max(1, Math.round(obj.cantidad)),
      obtenidoEnTurno: 0,
      perdidoEnTurno: null,
    });
  }

  if (!esJugador && !(await obtenerRelacion(db, historiaId, personajeId, JUGADOR))) {
    const pedida = valor.relacionContigo?.naturaleza ?? 'desconocido';
    // La guardia de menores: una naturaleza romántica con un menor no se guarda.
    // Si no se puede comprobar, tampoco (decisión 3 del plan de F5).
    const prohibido = await romanceProhibido(db, historiaId, [personajeId, JUGADOR], { tipo: 'otro', texto: pedida }).catch(
      (e: unknown) => `no se pudo comprobar (${e instanceof Error ? e.message : String(e)})`,
    );
    if (prohibido) {
      console.error(`  guardia de menores: la ficha de ${personajeId} no guarda su naturaleza: ${prohibido}`);
    }
    await guardarRelacion(db, {
      id: nuevoId('rel'),
      historiaId,
      deId: personajeId,
      aId: JUGADOR,
      tipo: 'otro',
      naturaleza: prohibido ? 'desconocido' : pedida,
      intensidad: acotar100(valor.relacionContigo?.intensidad ?? RELACION_DESCONOCIDO),
      notaReciente: '',
      ultimoCambio: null,
      ultimaDireccion: null,
      observada: false,
      porRumor: false,
    });
  }

  return true;
}

/** Asegura varias en paralelo. Nunca lanza: una ficha que falla se intenta en el turno siguiente. */
export async function asegurarFichas(
  o: Omit<OpcionesFicha, 'personajeId'>,
  ids: string[],
): Promise<void> {
  await Promise.all(
    [...new Set(ids)].map(async (personajeId) => {
      try {
        await asegurarFicha({ ...o, personajeId });
      } catch (error) {
        console.warn(
          `  ficha de ${personajeId} sin generar:`,
          error instanceof Error ? error.message : error,
        );
      }
    }),
  );
}
