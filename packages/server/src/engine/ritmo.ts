/**
 * Qué le pasa al reloj y a la escena en este turno.
 *
 * Partido en dos mitades a propósito:
 *
 * - `resolverRitmo` es **puro**: recibe el estado ya leído y devuelve qué
 *   debería pasar. Se puede probar entero sin base de datos.
 * - `aplicarRitmo` **escribe**, y lo hace registrando cada cambio para que el
 *   rebobinado siga siendo exacto.
 *
 * La separación no es estética. La decisión se necesita ANTES de narrar —el
 * Narrador tiene que saber el propósito de la escena y si su pasaje abre
 * después de un salto—, pero no se puede escribir hasta DESPUÉS, porque los
 * efectos cuelgan de un turno que en ese momento todavía no existe.
 */

import type {
  Calendario,
  DecisionDirector,
  DestinoSalto,
  Escena,
  Turno,
} from '@umbral/shared';
import type { Db } from '../db/client.js';
import { nuevoId } from '../util/id.js';
import { registrarCambio } from '../db/repos/efecto.js';
import { abrirEscena, cerrarEscena, obtenerEscena } from '../db/repos/escena.js';
import { fijarReloj } from '../db/repos/historia.js';
import {
  bandaEfectiva,
  cruzaDeDia,
  minutoDeSalto,
  minutosDeBanda,
  mismoDiaCalendario,
} from './reloj.js';

export interface OpcionesRitmo {
  decision: DecisionDirector;
  calendario: Calendario;
  relojActual: number;
  climaActual: string;
  escenaAbierta: Escena | null;
  siguienteIndice: number;
  /** Cuántos `instante` seguidos lleva la rama. Lo cuenta `instantesSeguidosEn`. */
  instantesSeguidos: number;
  /** Cuántos turnos lleva la escena abierta. Gobierna el suelo del corte. */
  turnosEnEscena: number;
  /** El jugador pidió este salto: no hay nada que ofrecerle, ya dijo que sí. */
  saltoDelJugador?: boolean;
  nuevoIdEscena?: () => string;
  aleatorio?: () => number;
}

export interface ResolucionRitmo {
  minutoNuevo: number;
  minutosTranscurridos: number;
  clima: string;
  /** La escena a la que pertenece este turno. */
  escenaId: string;
  /** La escena que hay que crear, si el turno abre una. */
  escenaNueva: Escena | null;
  /** El id de la escena que hay que cerrar, si el turno corta. */
  escenaACerrar: string | null;
  /**
   * La escena abierta a la que hay que ponerle nombre y propósito.
   *
   * Una escena puede nacer sin propósito: el respaldo cuando el jugador salta
   * y el Director no declaró dónde aterriza, o el relleno de una partida
   * anterior a las escenas. Sin esto se quedaban huérfanas para siempre, y el
   * propósito es justo lo que evita que el Narrador decore.
   */
  escenaABautizar: { id: string; titulo: string; lugar: string; proposito: string; condicionSalida: string } | null;
  /**
   * El salto que NO se ha ejecutado porque cruza de día.
   *
   * Viaja dentro de la decisión del turno y el lector lo ofrece al jugador. Es
   * la mitad del trato que le devuelve el control del ritmo: el Director cierra
   * escenas dentro del día por su cuenta, pero cruzar una noche se pregunta.
   */
  ofertaDeSalto: { hasta: DestinoSalto; etiqueta: string } | null;
  /** Si este turno abre tras un salto, cuánto tiempo hay que barrer. */
  minutosDelSalto: number;
}

/**
 * Turnos que una escena debe tener antes de poder cortarse.
 *
 * Cuenta el turno de apertura, así que tres son la apertura más dos jugadas.
 */
const TURNOS_MINIMOS_DE_ESCENA = 3;

export function resolverRitmo(opciones: OpcionesRitmo): ResolucionRitmo {
  const {
    decision,
    calendario,
    relojActual,
    climaActual,
    escenaAbierta,
    siguienteIndice,
    instantesSeguidos,
  } = opciones;

  const nuevoIdEscena = opciones.nuevoIdEscena ?? (() => nuevoId('esc'));
  const aleatorio = opciones.aleatorio ?? Math.random;
  const clima = decision.clima ?? climaActual;

  const salto = decision.escena.salto;
  const nueva = decision.escena.nueva;

  /*
   * Suelo de escena: ninguna se corta antes de tres turnos.
   *
   * El prompt ya pide "entre tres y seis turnos", pero eso es una sugerencia y
   * el Director llegó a cortar la escena de apertura después de UN turno del
   * jugador, con su propósito sin cumplir. Igual que con las bandas de avance,
   * lo que el modelo tiende a hacer mal lo arregla el motor.
   *
   * El salto que pide el jugador está exento: el ritmo es suyo. Y también el
   * corte que provoca el jugador moviéndose: sin eso, proponer "subamos a la
   * azotea" dejaba tres pasajes más en el aula preguntando "¿subimos?".
   */
  const bastanteMadura = opciones.turnosEnEscena >= TURNOS_MINIMOS_DE_ESCENA;
  const laPideElJugador = Boolean(decision.escena.laPideElJugador);
  const puedeCortar =
    decision.escena.accion === 'corta' &&
    nueva !== null &&
    (bastanteMadura || Boolean(opciones.saltoDelJugador) || laPideElJugador);
  const corta = puedeCortar && salto !== null;
  /*
   * Cambiar de sitio sin que pase el tiempo: «sigo la voz hasta las cocinas».
   * Antes un corte sin salto no cortaba, y la escena se quedaba en el sitio
   * viejo mientras la prosa ya estaba en otro (partida del 2026-11-22).
   */
  const cambioDeSitio = puedeCortar && salto === null;

  /*
   * Cruzar de día se decide por el minuto CALCULADO, no por el nombre del
   * destino.
   *
   * 'mas_tarde' es nominalmente del mismo día, pero a las 23:57 el motor lo
   * degrada a la mañana siguiente por dentro. Comprobando solo el nombre, ese
   * salto se ejecutaba sin preguntar: el jugador se iba a dormir sábado por la
   * noche y despertaba el domingo sin que nadie le hubiera ofrecido nada.
   */
  const minutoDestino =
    corta && salto ? minutoDeSalto(calendario, relojActual, salto.hasta, aleatorio).minuto : null;
  const cruzaDeVerdad =
    minutoDestino !== null && !mismoDiaCalendario(calendario, relojActual, minutoDestino);

  /*
   * El jugador se mueve de noche y el Director lo marca 'mas_tarde' (o otro
   * destino del mismo día) que, por la hora, ya caería mañana. Quien se mueve
   * no está pidiendo dormir: es un paso seguido, no una oferta que nadie
   * acepta. Los destinos que cruzan de día por su nombre se siguen ofreciendo.
   */
  const pasoSeguidoDeNoche =
    corta && cruzaDeVerdad && laPideElJugador && !opciones.saltoDelJugador && !cruzaDeDia(salto!.hasta);

  // --- Cambio de sitio en el mismo rato -------------------------------------
  if (cambioDeSitio || pasoSeguidoDeNoche) {
    const minutos = minutosDeBanda(
      bandaEfectiva(decision.avance, instantesSeguidos),
      aleatorio,
    );
    const minuto = relojActual + minutos;
    const escena: Escena = {
      id: nuevoIdEscena(),
      historiaId: escenaAbierta?.historiaId ?? '',
      indice: siguienteIndice,
      titulo: nueva!.titulo,
      lugar: nueva!.lugar,
      proposito: nueva!.proposito,
      condicionSalida: nueva!.condicionSalida,
      minutoInicio: minuto,
      minutoFin: null,
      estado: 'abierta',
    };
    return {
      minutoNuevo: minuto,
      minutosTranscurridos: minutos,
      clima,
      escenaId: escena.id,
      escenaNueva: escena,
      escenaACerrar: escenaAbierta?.id ?? null,
      escenaABautizar: null,
      ofertaDeSalto: null,
      // Sin salto: el Narrador no tiene que cubrir ningún hueco.
      minutosDelSalto: 0,
    };
  }

  // --- El corte que cruza de día: se ofrece, no se ejecuta ------------------
  if (corta && cruzaDeVerdad && !opciones.saltoDelJugador) {
    const minutos = minutosDeBanda(
      bandaEfectiva(decision.avance, instantesSeguidos),
      aleatorio,
    );
    const deRelleno = escenaAbierta
      ? null
      : escenaDeRelleno(opciones, nuevoIdEscena, relojActual);

    return {
      minutoNuevo: relojActual + minutos,
      minutosTranscurridos: minutos,
      clima,
      escenaId: escenaAbierta?.id ?? deRelleno!.id,
      escenaNueva: deRelleno,
      escenaACerrar: null,
      escenaABautizar: null,
      ofertaDeSalto: { hasta: salto.hasta, etiqueta: salto.etiqueta },
      minutosDelSalto: 0,
    };
  }

  // --- El corte que se ejecuta ---------------------------------------------
  if (corta) {
    const minuto = minutoDestino!;
    const escena: Escena = {
      id: nuevoIdEscena(),
      historiaId: escenaAbierta?.historiaId ?? '',
      indice: siguienteIndice,
      titulo: nueva.titulo,
      lugar: nueva.lugar,
      proposito: nueva.proposito,
      condicionSalida: nueva.condicionSalida,
      minutoInicio: minuto,
      minutoFin: null,
      estado: 'abierta',
    };

    return {
      minutoNuevo: minuto,
      minutosTranscurridos: minuto - relojActual,
      clima,
      escenaId: escena.id,
      escenaNueva: escena,
      escenaACerrar: escenaAbierta?.id ?? null,
      escenaABautizar: null,
      ofertaDeSalto: null,
      minutosDelSalto: minuto - relojActual,
    };
  }

  // --- Continuar -----------------------------------------------------------
  const minutos = minutosDeBanda(
    bandaEfectiva(decision.avance, instantesSeguidos),
    aleatorio,
  );
  const deRelleno = escenaAbierta
    ? null
    : escenaDeRelleno(opciones, nuevoIdEscena, relojActual);

  return {
    minutoNuevo: relojActual + minutos,
    minutosTranscurridos: minutos,
    clima,
    escenaId: escenaAbierta?.id ?? deRelleno!.id,
    escenaNueva: deRelleno,
    escenaACerrar: null,
    /*
     * Continuar y declarar a la vez: si la escena abierta no tiene propósito y
     * el Director ha rellenado `nueva`, no está abriendo una escena — le está
     * poniendo nombre a la que ya hay.
     */
    escenaABautizar:
      escenaAbierta && !escenaAbierta.proposito && nueva
        ? {
            id: escenaAbierta.id,
            titulo: nueva.titulo,
            lugar: nueva.lugar,
            proposito: nueva.proposito,
            condicionSalida: nueva.condicionSalida,
          }
        : null,
    ofertaDeSalto: null,
    minutosDelSalto: 0,
  };
}

/**
 * Una escena mínima para cuando no hay ninguna abierta y el Director no la ha
 * declarado.
 *
 * Pasa en el primer turno de una partida anterior a las escenas: mejor una
 * escena sin propósito que un turno huérfano al que la interfaz no sabe
 * ponerle cabecera.
 */
function escenaDeRelleno(
  opciones: OpcionesRitmo,
  nuevoIdEscena: () => string,
  minuto: number,
): Escena {
  return {
    id: nuevoIdEscena(),
    historiaId: opciones.escenaAbierta?.historiaId ?? '',
    indice: opciones.siguienteIndice,
    titulo: 'La escena en curso',
    lugar: '',
    proposito: '',
    condicionSalida: '',
    minutoInicio: minuto,
    minutoFin: null,
    estado: 'abierta',
  };
}

/**
 * Corrige la banda a la vista de lo que el Narrador acabó escribiendo.
 *
 * La banda se elige ANTES de que exista la prosa, así que el Director está
 * apostando. Y apuesta mal en una dirección concreta: llegó a marcar
 * 'instante' —un minuto— en un pasaje de 370 palabras donde se abre un cajón,
 * se examinan dos objetos y dos personajes hablan cuatro veces.
 *
 * El motor sí ve la prosa cuando aplica el reloj, así que puede enmendarlo.
 * Un pasaje con conversación no dura un minuto, y punto.
 */
export function corregirPorProsa(
  resolucion: ResolucionRitmo,
  prosa: string,
  aleatorio: () => number = Math.random,
): ResolucionRitmo {
  // Un salto ya tiene su tiempo puesto por el destino: no se toca.
  if (resolucion.minutosDelSalto > 0) return resolucion;
  if (resolucion.minutosTranscurridos > 2) return resolucion;

  const replicas = (prosa.match(/^\s*[—–-]\s*\S/gm) ?? []).length;
  if (replicas < 2) return resolucion;

  const minutos = minutosDeBanda('breve', aleatorio);
  return {
    ...resolucion,
    minutosTranscurridos: minutos,
    minutoNuevo: resolucion.minutoNuevo - resolucion.minutosTranscurridos + minutos,
  };
}

/** Cuántos `instante` seguidos hay al final de la rama activa. */
export function instantesSeguidosEn(rama: Turno[]): number {
  let cuenta = 0;
  for (let i = rama.length - 1; i >= 0; i--) {
    if (rama[i]?.decisionDirector?.avance !== 'instante') break;
    cuenta++;
  }
  return cuenta;
}

/**
 * Escribe lo que `resolverRitmo` decidió.
 *
 * Se llama DESPUÉS de guardar el turno: cada cambio se registra contra él, y
 * `efecto_turno` tiene clave foránea al turno.
 */
export async function aplicarRitmo(
  db: Db,
  turnoId: string,
  historiaId: string,
  resolucion: ResolucionRitmo,
): Promise<void> {
  if (resolucion.escenaNueva) {
    await registrarCambio(db, turnoId, 'escena', [resolucion.escenaNueva.id]);
    await abrirEscena(db, { ...resolucion.escenaNueva, historiaId });
  }

  if (resolucion.escenaABautizar) {
    const b = resolucion.escenaABautizar;
    const actual = await obtenerEscena(db, b.id);
    if (actual) {
      await registrarCambio(db, turnoId, 'escena', [b.id]);
      await abrirEscena(db, {
        ...actual,
        titulo: b.titulo,
        lugar: b.lugar,
        proposito: b.proposito,
        condicionSalida: b.condicionSalida,
      });
    }
  }

  if (resolucion.escenaACerrar) {
    await registrarCambio(db, turnoId, 'escena', [resolucion.escenaACerrar]);
    // La escena anterior termina donde estaba el reloj antes del salto, no
    // donde aterriza: el hueco pertenece al blanco entre escenas.
    await cerrarEscena(
      db,
      resolucion.escenaACerrar,
      resolucion.minutoNuevo - resolucion.minutosDelSalto,
    );
  }

  await registrarCambio(db, turnoId, 'historia', [historiaId]);
  await fijarReloj(db, historiaId, resolucion.minutoNuevo, resolucion.clima);
}
