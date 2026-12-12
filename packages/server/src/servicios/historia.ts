/**
 * Ensamblado de lo que el lector necesita para pintarse.
 *
 * Vive aparte de las rutas para que las rutas sean HTTP y nada más.
 */

import {
  JUGADOR,
  fijosPublicos,
  type DecisionDelJugador,
  type DecisionTurno,
  type FichaPersonaje,
  type HistoriaCompleta,
  type PersonajeEnEscena,
  type RetratoEnLector,
  type Turno,
  type TurnoDelJugador,
} from '@umbral/shared';
import type { Db } from '../db/client.js';
import { obtenerHistoria } from '../db/repos/historia.js';
import { obtenerMundo } from '../db/repos/mundo.js';
import { hermanos, ramaHasta } from '../db/repos/turno.js';
import {
  listarEstados,
  obtenerExpedientes,
  obtenerPersonaje,
  esDeLaPartida,
  rasgosEnPartida,
} from '../db/repos/personaje.js';
import { arcoDe, listarHilos, listarVinculosEntre } from '../db/repos/hilo.js';
import { escenasDe } from '../db/repos/escena.js';
import { fechasDeLaRama } from '../db/repos/fecha.js';
import { describirCuando, diasEntre, minutoDeIso } from '../engine/calendario.js';
import { mismoLugar } from '../engine/lugar.js';
import { formatearHora, formatearMomento } from '../engine/reloj.js';
import { elencoTrasDecision, motivosDeEscena } from '../engine/escena.js';
import { nivelDeRelacion } from '../engine/economia.js';
import { ecosAlJugador } from '../db/repos/eco.js';
import { obtenerFicha } from '../db/repos/registro.js';
import { haEstadoEnEscena, retratosVigentes } from '../db/repos/retrato.js';
import { conocidosDe, nombrablesDe } from '../db/repos/conocidos.js';
import { aliasOpaco, esVisible } from '../engine/conocidos.js';
import { carpetaServible } from '../engine/retratos/servibles.js';
import { rutaImagen, type CarpetasRetratos } from '../engine/retratos/almacen.js';
import { esIdVariante } from '../engine/retratos/catalogo.js';
import {
  TURNOS_DE_NOVEDAD,
  hayNovedadEnRegistro,
  indiceDeTurno,
  montarRegistro,
} from './registro.js';

/**
 * La decisión tal y como sale hacia el jugador: la tirada se queda en la
 * clave, el resultado y el coste. Los dados, el modificador, los factores, la
 * oposición y el acto no salen del servidor: con el modificador y su propio
 * valor, el jugador despejaría la letra de quien no conoce. La base y el motor
 * siguen teniendo la tirada entera. Tampoco salen `rupturaDeBucle` ni `senales` (F10).
 */
export function decisionParaElJugador(decision: DecisionTurno): DecisionDelJugador {
  // `rupturaDeBucle` y `senales` son del motor y no salen: no se mandan, para que no se puedan pintar por error.
  const { rupturaDeBucle: _ruptura, senales: _senales, ...visible } = decision;
  const t = decision.tirada;
  return { ...visible, tirada: t ? { clave: t.clave, resultado: t.resultado, coste: t.coste, lineaMotor: t.lineaMotor } : null };
}

/** El turno tal y como sale hacia el jugador. Ver `decisionParaElJugador`. */
export function turnoParaElJugador(turno: Turno): TurnoDelJugador {
  return {
    ...turno,
    decisionDirector: turno.decisionDirector ? decisionParaElJugador(turno.decisionDirector) : null,
  };
}

/** Quién está en escena ahora: tras la última decisión del Director o, en la apertura, el reparto del mundo. */
function idsEnEscenaDe(rama: Turno[], elencoInicial: string[]): string[] {
  const ultimo = rama[rama.length - 1];
  // En la escena de apertura no hay decisión del Director todavía: el reparto
  // lo declara el mundo. Misma regla que aplica la pre-carga.
  return ultimo?.decisionDirector ? elencoTrasDecision(ultimo.decisionDirector) : elencoInicial;
}

/** Lo que hace falta de la rama activa para decidir los retratos. */
interface RamaDeRetratos {
  rama: Turno[];
  elencoInicial: string[];
  vigentes: Map<string, string>;
}

async function ramaDeRetratos(db: Db, turnoActualId: string | null, elencoInicial: string[]): Promise<RamaDeRetratos> {
  const rama = turnoActualId ? await ramaHasta(db, turnoActualId) : [];
  return { rama, elencoInicial, vigentes: await retratosVigentes(db, rama.map((t) => t.id)) };
}

/**
 * R8: ha estado en escena quien tiene fila en `retrato_estado` en la rama
 * activa o está en escena ahora (el reparto de apertura incluido). La única
 * regla para la ruta, el panel y la ficha.
 */
async function haEstadoEnEscenaAhora(db: Db, r: RamaDeRetratos, personajeId: string): Promise<boolean> {
  return (
    idsEnEscenaDe(r.rama, r.elencoInicial).includes(personajeId) ||
    (await haEstadoEnEscena(db, r.rama.map((t) => t.id), personajeId))
  );
}

/**
 * El retrato de un personaje para el lector: la variante vigente en la rama
 * (`neutral` si no tiene fila) y si hay imagen. Null si no ha estado en escena
 * (R8) o no se puede servir. Un retrato roto (un manifiesto corrupto) deja al
 * personaje sin retrato y no tumba la respuesta.
 */
async function retratoDe(
  db: Db,
  carpetas: CarpetasRetratos,
  historiaId: string,
  personajeId: string,
  r: RamaDeRetratos,
): Promise<RetratoEnLector | null> {
  try {
    if (!(await haEstadoEnEscenaAhora(db, r, personajeId))) return null;
    const carpeta = await carpetaServible(db, carpetas, historiaId, personajeId);
    if (!carpeta) return null;
    const variante = r.vigentes.get(personajeId) ?? 'neutral';
    return { variante, hay: (await rutaImagen(carpeta, variante)) !== null };
  } catch (error) {
    console.warn(`  retratos: sin retrato de ${personajeId} —`, error instanceof Error ? error.message : error);
    return null;
  }
}

/**
 * El archivo de un retrato pedido por el lector, o null (404, sin pistas).
 * `clave` es lo que el lector tiene del personaje: su id si lo conoce, su alias
 * opaco si no. Solo se sirve a quien ha estado en escena en la rama activa,
 * con un id del catálogo del mundo y un retrato servible.
 */
export async function archivoDeRetrato(
  db: Db,
  carpetas: CarpetasRetratos,
  historiaId: string,
  clave: string,
  variante: string,
): Promise<string | null> {
  try {
    const historia = await obtenerHistoria(db, historiaId);
    const mundo = historia ? await obtenerMundo(db, historia.mundoId) : null;
    if (!historia || !mundo?.retratos || !esIdVariante(variante, mundo.retratos)) return null;
    const nombrables = await nombrablesDe(db, historia.mundoId, historiaId);
    const conocidos = await conocidosDe(db, historiaId, nombrables);
    const personajeId = nombrables.find(
      (p) => (esVisible(p, conocidos) ? p.id : aliasOpaco(p.id, historiaId)) === clave,
    )?.id;
    if (!personajeId) return null;
    const r = await ramaDeRetratos(db, historia.turnoActualId, mundo.elencoInicial);
    if (!(await haEstadoEnEscenaAhora(db, r, personajeId))) return null;
    const carpeta = await carpetaServible(db, carpetas, historiaId, personajeId);
    return carpeta ? await rutaImagen(carpeta, variante) : null;
  } catch (error) {
    console.warn('  retratos: no se pudo servir un retrato —', error instanceof Error ? error.message : error);
    return null;
  }
}

export async function montarHistoriaCompleta(
  db: Db,
  carpetas: CarpetasRetratos,
  historiaId: string,
): Promise<HistoriaCompleta | null> {
  const historia = await obtenerHistoria(db, historiaId);
  if (!historia) return null;

  const mundo = await obtenerMundo(db, historia.mundoId);
  if (!mundo) return null;

  const deRetratos = await ramaDeRetratos(db, historia.turnoActualId, mundo.elencoInicial);
  const { rama } = deRetratos;
  const ultimo = rama[rama.length - 1];

  const idsEnEscena = idsEnEscenaDe(rama, mundo.elencoInicial);
  const motivos = motivosDeEscena(ultimo?.decisionDirector ?? null);

  const [personajes, estados, hilos] = await Promise.all([
    obtenerExpedientes(db, idsEnEscena),
    listarEstados(db, historiaId),
    listarHilos(db, historiaId),
  ]);
  const estadoPorId = new Map(estados.map((e) => [e.personajeId, e]));

  const enEscena: PersonajeEnEscena[] = await Promise.all(
    personajes.map(async (p) => ({
      id: p.id,
      nombre: p.nombre,
      resena: p.resena,
      ubicacion: estadoPorId.get(p.id)?.ubicacion ?? null,
      situacionActual: estadoPorId.get(p.id)?.situacionActual ?? '',
      motivo: motivos[p.id] ?? '',
      retrato: await retratoDe(db, carpetas, historiaId, p.id, deRetratos),
    })),
  );

  // Cuántas variantes tiene cada turno, para que el lector pueda hojearlas.
  const variantes: HistoriaCompleta['variantes'] = {};
  for (const turno of rama) {
    if (!turno.padreId) continue;
    const hermanas = await hermanos(db, turno.id);
    if (hermanas.length > 1) {
      variantes[turno.id] = {
        total: hermanas.length,
        posicion: hermanas.findIndex((h) => h.id === turno.id),
        ids: hermanas.map((h) => h.id),
      };
    }
  }

  const escenas = await escenasDe(db, historiaId);
  const porEscena = new Map(escenas.map((e) => [e.id, e]));

  /*
   * El momento de cada turno.
   *
   * El reloj se guarda como estado actual de la historia, no como histórico:
   * es un número que se mueve. Para los pasajes anteriores se usa el minuto en
   * que empezó su escena, que es exactamente lo que la cabecera necesita,
   * porque la cabecera solo aparece cuando la escena cambia.
   */
  const momentos: Record<string, string> = {};
  for (const turno of rama) {
    const escena = turno.escenaId ? porEscena.get(turno.escenaId) : undefined;
    if (!escena) continue;
    momentos[turno.id] = formatearMomento(
      mundo.calendario,
      escena.minutoInicio,
      historia.clima,
    );
  }

  /*
   * La cabecera de cada pasaje: cuándo empieza, dónde está y qué fechas
   * tocan. Todo sale de datos guardados, nunca del modelo.
   */
  const delMundo = mundo.fechas.filter((f) => f.publica);
  const deLaPartida = await fechasDeLaRama(db, historiaId, rama.map((t) => t.id));
  const posicion = new Map(rama.map((t, i) => [t.id, i]));
  const conocidas = (hasta: number) => [
    ...delMundo.map((f) => ({
      id: f.id, titulo: f.titulo, minuto: minutoDeIso(mundo.calendario, f.cuando), sinHora: f.sinHora,
      origen: 'mundo' as const,
    })),
    ...deLaPartida
      .filter((f) => (posicion.get(f.turnoId) ?? Infinity) <= hasta)
      .map((f) => ({
        id: f.id, titulo: f.titulo, minuto: f.minuto, sinHora: f.sinHora, origen: 'partida' as const,
      })),
  ];

  // Cuándo EMPIEZA cada pasaje: el cierre del anterior, salvo que abra una
  // escena que no es la primera, que aterriza donde dice su `minutoInicio`
  // (un salto de tiempo no es el cierre del pasaje anterior).
  const inicios = rama.map((turno, i) => {
    const anterior = rama[i - 1];
    const escena = turno.escenaId ? porEscena.get(turno.escenaId) : undefined;
    const abre = turno.escenaId !== anterior?.escenaId;
    if (abre && escena) return escena.minutoInicio;
    return anterior?.minuto ?? escena?.minutoInicio ?? null;
  });

  const cabeceras: HistoriaCompleta['cabeceras'] = {};
  // El último lugar dicho por un pasaje de la escena en curso: dura hasta que
  // otro pasaje lo cambie o se abra otra escena.
  let lugarVigente = '';
  rama.forEach((turno, i) => {
    const anterior = rama[i - 1];
    const escena = turno.escenaId ? porEscena.get(turno.escenaId) : undefined;
    const abreEscena = turno.escenaId !== anterior?.escenaId;
    if (abreEscena) lugarVigente = '';
    const lugarDicho = lugarVigente;
    if (turno.lugarFinal) lugarVigente = turno.lugarFinal;

    const inicio = inicios[i];
    if (inicio === null || inicio === undefined) return;

    let lugar = escena?.lugar ?? '';
    if (!abreEscena && lugarDicho && !mismoLugar(lugarDicho, lugar)) {
      lugar = lugarDicho;
    }

    const inicioAnterior = inicios[i - 1];
    const diaNuevo =
      inicioAnterior !== null && inicioAnterior !== undefined
        ? diasEntre(mundo.calendario, inicioAnterior, inicio) > 0
        : false;
    const avisos: string[] = [];
    if (abreEscena || diaNuevo) {
      const proximas = conocidas(i - 1)
        .map((f) => ({ f, dias: diasEntre(mundo.calendario, inicio, f.minuto) }))
        .filter((x) => x.dias === 0 || x.dias === 1)
        .sort((a, b) => a.f.minuto - b.f.minuto)
        .slice(0, 2);
      for (const { f, dias } of proximas) {
        const hora = f.sinHora ? '' : ` (${formatearHora(mundo.calendario, f.minuto)})`;
        avisos.push(`${dias === 0 ? 'Hoy' : 'Mañana'}: ${f.titulo}${hora}`);
      }
    }

    cabeceras[turno.id] = {
      momento: formatearMomento(mundo.calendario, inicio, ''),
      lugar,
      avisos,
    };
  });

  const calendario: HistoriaCompleta['calendario'] = conocidas(rama.length)
    .sort((a, b) => a.minuto - b.minuto)
    .map((f) => ({
      id: f.id,
      titulo: f.titulo,
      cuando: describirCuando(mundo.calendario, historia.relojMinuto, f.minuto, f.sinHora),
      origen: f.origen,
      pasada: f.minuto < historia.relojMinuto,
    }));

  return {
    historia,
    escenas,
    momentos,
    cabeceras,
    calendario,
    registroNovedad: await hayNovedadEnRegistro(db, historiaId, ultimo?.indice ?? 0),
    ecosNovedad: ultimo
      ? (await ecosAlJugador(db, historiaId)).some(
          (e) =>
            e.alJugadorEn === ultimo.indice &&
            (e.turnoOrigenId === null || rama.some((t) => t.id === e.turnoOrigenId)),
        )
      : false,
    tituloEcos: mundo.ecos.titulo,
    momentoActual: formatearMomento(mundo.calendario, historia.relojMinuto, historia.clima),
    mundo: {
      id: mundo.id,
      nombre: mundo.nombre,
      premisa: mundo.premisa,
      estiloVisual: mundo.estiloVisual,
    },
    rama: rama.map(turnoParaElJugador),
    enEscena,
    hilos: hilos.filter((h) => h.estado !== 'cerrado'),
    variantes,
  };
}

/** La ficha de un personaje con su arco: quién era, qué lo marcó, quién es. */
export async function montarFichaPersonaje(
  db: Db,
  carpetas: CarpetasRetratos,
  historiaId: string,
  personajeId: string,
): Promise<FichaPersonaje | null> {
  const personaje = await obtenerPersonaje(db, personajeId);
  // El de otra partida no existe en esta (F8b).
  if (!personaje || !esDeLaPartida(personaje, historiaId)) return null;

  const [sucesos, estados, rasgos] = await Promise.all([
    arcoDe(db, historiaId, personajeId),
    listarEstados(db, historiaId),
    rasgosEnPartida(db, historiaId, personajeId),
  ]);

  const { rows } = await db.query<{ indice: number; turno_id: string }>(
    `SELECT t.indice, t.id AS turno_id FROM turno t
      WHERE t.id = ANY($1::text[])`,
    [sucesos.map((s) => s.turnoId)],
  );
  const indicePorTurno = new Map(rows.map((r) => [r.turno_id, r.indice]));

  const estado = estados.find((e) => e.personajeId === personajeId);

  // Lo que el jugador ha presenciado de esta persona. Es lo único que puede
  // enseñarse: el expediente contiene secretos que el personaje aún no ha
  // contado, y mostrarlos reventaría los misterios del mundo.
  const { rows: sabidos } = await db.query<{ texto: string; anclado: boolean }>(
    `SELECT h.texto, h.anclado
       FROM hecho h
      WHERE h.historia_id = $1
        AND h.superado_por IS NULL
        AND EXISTS (
          SELECT 1 FROM jsonb_array_elements_text(h.entidades) e WHERE e.value = $2
        )
        AND EXISTS (
          SELECT 1 FROM hecho_testigo t
           WHERE t.hecho_id = h.id AND t.personaje_id = $3
        )
      ORDER BY h.anclado DESC, h.creado_en DESC
      LIMIT 40`,
    [historiaId, personajeId, JUGADOR],
  );

  // Los vínculos con otros: solo los que el jugador ha visto, o los que sabría
  // quien conoce muy bien a esta persona. Los demás no salen del servidor.
  const historia = await obtenerHistoria(db, historiaId);
  const mundo = historia ? await obtenerMundo(db, historia.mundoId) : null;
  const fichaRegistro = await obtenerFicha(db, historiaId, personajeId);
  const conocimiento = fichaRegistro?.cabecera.conocimiento ?? 0;
  const indiceActual = await indiceDeTurno(db, historia?.turnoActualId ?? null);
  const vinculos = mundo
    ? await Promise.all(
        (await listarVinculosEntre(db, historiaId, [personajeId]))
          // Quien conoce muy bien a esta persona sabe de sus vínculos sembrados,
          // no de los que nacieron o se movieron fuera de cámara.
          .filter((r) => r.observada || (conocimiento > 60 && r.ultimoCambio === null))
          .map(async (r) => ({
            nombre: (await obtenerPersonaje(db, r.aId))?.nombre ?? r.aId,
            nivel: nivelDeRelacion(r.intensidad, mundo.sistema).nombre,
            naturaleza: r.naturaleza,
            cambio:
              r.ultimoCambio !== null && r.observada && r.ultimoCambio > indiceActual - TURNOS_DE_NOVEDAD
                ? r.ultimaDireccion
                : null,
          })),
      )
    : [];
  const deRetratos = await ramaDeRetratos(db, historia?.turnoActualId ?? null, mundo?.elencoInicial ?? []);

  return {
    // El expediente se recorta AQUÍ, no en la interfaz. Quitarlo solo de la
    // pantalla lo dejaba viajando por la red, a la vista de cualquiera que
    // abriera las herramientas del navegador y listo para que un cambio
    // posterior de interfaz lo volviera a pintar sin que nadie se diera cuenta.
    personaje: { ...personaje, rasgos, expediente: null, fijos: fijosPublicos(personaje.fijos) },
    rasgos,
    loQueSabes: sabidos,
    arco: sucesos.map((s) => ({
      turnoIndice: indicePorTurno.get(s.turnoId) ?? 0,
      suceso: s.suceso,
      efectoInterno: s.efectoInterno,
      rasgo: s.rasgo,
      consolidado: s.consolidado,
    })),
    apariciones: estado && estado.ultimaAparicion >= 0 ? 1 : 0,
    registro: await montarRegistro(db, historiaId, personajeId),
    vinculos,
    retrato: await retratoDe(db, carpetas, historiaId, personajeId, deRetratos),
  };
}
