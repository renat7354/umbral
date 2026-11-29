/**
 * La puerta de salida (F9): comprueba cada frase del Narrador antes de mostrarla.
 *
 * - **R1, la voluntad:** el Narrador no decide por el protagonista lo que este no
 *   escribió. Se mira la narración por cláusulas (las réplicas de otros no se
 *   juzgan) y la réplica que se le atribuye a «tú».
 * - **R2, los nombres:** nadie se nombra antes de presentarse, y la presentación
 *   solo vale dentro de una réplica.
 *
 * Cada detector devuelve el estado que deja (ids confirmados, resultado contado)
 * también al rechazar, para que el modo medida pueda seguir con el pasaje.
 */

import { rescatarCita } from '../memoria/validar-hechos.js';
import {
  indiceDeFormas,
  segmentosDeReplica,
  tramosDeNombres,
  type IndiceDeFormas,
  type PersonajeNombrable,
} from '../nombres.js';
import {
  HABLA_SEGUNDA,
  SEGUNDA_A_LEMA,
  SEPARADORES_DE_CLAUSULA,
  PALABRAS_VACIAS,
  PASADO_SEGUNDA,
  esDeHabla,
  lemasConFamilia,
  palabras,
  palabrasConPosicion,
  palabrasDeContenido,
  type Lema,
} from './lexico.js';

export interface EstadoPuerta {
  entrada: string; // lo que escribió el jugador
  acto: string | null; // el acto de la tirada (TiradaGuardada.acto)
  plantillaResultado: string | null; // textoDeResultado de la tirada
  nombrables: PersonajeNombrable[]; // todos los del mundo y de la partida
  conocidos: string[]; // ids ya presentados al protagonista
  presenta: string[]; // ids que el Director propone presentar
  confirmadas: string[]; // presentaciones ya confirmadas en este pasaje
  resultadoContado: boolean;
}

export interface FraseEnContexto {
  texto: string;
  parrafo: string;
  inicioEnParrafo: number;
}

export type ResultadoPuerta =
  | { ok: true; confirmadas: string[]; resultadoContado: boolean }
  | { ok: false; regla: 'R1' | 'R2'; motivo: string; confirmadas: string[]; resultadoContado: boolean };

export type Detector = (frase: FraseEnContexto, estado: EstadoPuerta) => ResultadoPuerta;

// ───────────────────────── R2: los nombres ─────────────────────────

const cacheDeIndices = new WeakMap<PersonajeNombrable[], Map<string, IndiceDeFormas>>();

/** El índice de formas de los no conocidos: una vez por lista de nombrables y de conocidos, no por frase. */
function indiceDeNoConocidos(e: EstadoPuerta): IndiceDeFormas {
  const clave = [...e.conocidos].sort().join('|');
  let porClave = cacheDeIndices.get(e.nombrables);
  if (!porClave) {
    porClave = new Map();
    cacheDeIndices.set(e.nombrables, porClave);
  }
  let indice = porClave.get(clave);
  if (!indice) {
    const conocidos = new Set(e.conocidos);
    indice = indiceDeFormas(e.nombrables.filter((p) => !conocidos.has(p.id)));
    porClave.set(clave, indice);
  }
  return indice;
}

const r2: Detector = (f, e) => {
  const fin = f.inicioEnParrafo + f.texto.length;
  const tramos = tramosDeNombres(f.parrafo, indiceDeNoConocidos(e)).filter(
    (t) => t.inicio >= f.inicioEnParrafo && t.fin <= fin,
  );
  const replicas = segmentosDeReplica(f.parrafo);
  const confirmadas = [...e.confirmadas];
  for (const t of tramos) {
    const nombre = f.parrafo.slice(t.inicio, t.fin);
    if (!e.presenta.includes(t.id)) {
      return { ok: false, regla: 'R2', motivo: `nombra a quien no se ha presentado: «${nombre}»`, confirmadas, resultadoContado: e.resultadoContado };
    }
    if (confirmadas.includes(t.id)) continue;
    if (replicas.some((s) => t.inicio >= s.inicio && t.fin <= s.fin)) {
      confirmadas.push(t.id);
    } else {
      return { ok: false, regla: 'R2', motivo: `nombra a «${nombre}» fuera de una réplica, antes de que se presente`, confirmadas, resultadoContado: e.resultadoContado };
    }
  }
  return { ok: true, confirmadas, resultadoContado: e.resultadoContado };
};

// ───────────────────────── R1: la voluntad ─────────────────────────

interface Trozo {
  texto: string;
  /** Posición dentro de la frase. */
  inicio: number;
  /** Cómo abre una cláusula: el principio de la narración, «;» o «:» (`fuerte`), o «y», «,»… (`coordina`). */
  abre?: 'inicio' | 'fuerte' | 'coordina';
}

/** Los primeros caracteres de una palabra: «arena» y «arenas» son lo mismo para comparar. */
const raiz = (p: string): string => p.slice(0, 5);

/** Lo que sigue a «seguir» cuando es aspecto: «sin» + infinitivo, un gerundio o un estado («de pie», «ahí», «quieto»). */
const SEGUIR_ASPECTO = /^(sin|de|ahi|alli|aqui|quiet[oa]s?|inmovil|igual|siendo|.+(ando|iendo|yendo))$/;
/** «Te quedas quieta», «te quedas en silencio», «te quedas mirando»: un estado, no un acto (partida real de F9). */
const QUEDAR_ESTADO = /^(quiet[oa]s?|inmovil(es)?|callad[oa]s?|en|sin|ahi|alli|aqui|de|.+(ando|iendo|yendo))$/;
/** Las palabras que `textoDeResultado` pone siempre («Lo consigues, pero te cuesta», «quedas», «se te opone»): no son el resultado. */
const TEXTO_FIJO_DE_LA_PLANTILLA: ReadonlySet<string> = new Set([
  'consigues', 'cuesta', 'pierdes', 'quedas', 'relacion', 'quien', 'opone', 'resiente',
]);
const SUBORDINANTES: ReadonlySet<string> =new Set(['que', 'donde', 'como', 'cuanto', 'quien', 'quienes', 'cual', 'cuando']);
/** Pronombres de objeto que pueden ir pegados al verbo: «la guardas». */
const PRONOMBRES_OBJETO: ReadonlySet<string> = new Set(['la', 'las', 'los']);
const GESTOS: ReadonlySet<string> = new Set(['levantar', 'alzar', 'bajar', 'volver', 'mover', 'apartar', 'girar', 'inclinar']);
/** Un gesto reflexivo de postura («te giras en el asiento»): sin objeto, solo con un lugar. */
const POSTURAS: ReadonlySet<string> = new Set(['girar', 'inclinar']);
const PREPOSICIONES: ReadonlySet<string> = new Set(['en', 'sobre', 'hacia', 'hasta', 'ante', 'a', 'contra', 'sobre']);
/** Lo que se sabe o se recuerda sin decidirlo: «lo sabes» retoma algo ya dicho; «lo decides» no. */
const ESTADOS_DE_LA_MENTE: ReadonlySet<string> = new Set(['saber', 'recordar', 'creer', 'entender', 'comprender', 'reconocer']);
const PARTES_DEL_GESTO: ReadonlySet<string> = new Set(['vista', 'mirada', 'ojos', 'cabeza', 'rostro', 'cara', 'barbilla', 'hombros', 'hombro']);
const NEGACIONES: ReadonlySet<string> = new Set(['no', 'nunca', 'jamas', 'tampoco', 'nadie']);
/** Determinantes que no son pronombres: detrás va un sustantivo, nunca un verbo en 2.ª persona. («las», «los» y «la» pueden ser pronombres y no están.) */
const DETERMINANTES: ReadonlySet<string> = new Set([
  'unas', 'unos', 'tus', 'sus', 'mis', 'nuestras', 'nuestros', 'esas', 'esos', 'estas', 'estos', 'aquellas', 'aquellos',
  'otras', 'otros', 'todas', 'todos', 'algunas', 'algunos', 'varias', 'varios', 'muchas', 'muchos', 'pocas', 'pocos', 'dos', 'tres',
]);
/** Formas de 2.ª persona que son también un sustantivo plural corriente: solo cuentan como verbo con una señal verbal. */
const NOMINALES: ReadonlySet<string> = new Set([
  'llamas', 'guardas', 'pruebas', 'dudas', 'lanzas', 'sueltas', 'cuentas', 'notas', 'firmas', 'tomas', 'bajas', 'tiras',
  'esperas', 'sospechas', 'muestras', 'sales', 'giras', 'entregas', 'preguntas', 'practicas', 'pagas', 'ofreces',
  'marchas', 'tumbas', 'cargas', 'pegas', 'ayudas', 'salvas', 'curas', 'vendas', 'marcas', 'anotas',
]);
/** Lo que, delante de una forma ambigua, la hace verbo: un clítico o un adverbio de verbo («te llamas», «no guardas»). */
const SENAL_VERBAL: ReadonlySet<string> = new Set([
  'te', 'le', 'les', 'se', 'me', 'nos', 'lo', 'no', 'ya', 'luego', 'entonces', 'tambien', 'siempre', 'nunca', 'aun', 'ahora',
]);
/** Cuántas palabras alrededor de la réplica se miran para atribuirla («—dice ella», «le dices:»). */
const PALABRAS_DE_ATRIBUCION = 3;

/** El texto hasta el primer cierre de frase (signo final y blanco, o salto de línea), con el signo. */
function hastaCierreDeFrase(texto: string): string {
  const m = /[.?!…»](?=\s|$)|\n/.exec(texto);
  return m ? texto.slice(0, m.index + (m[0] === '\n' ? 0 : 1)) : texto;
}

const SEPARADORES = new RegExp(
  `[,;:]|(?<![\\p{L}\\p{N}])(?:${SEPARADORES_DE_CLAUSULA.join('|')})(?![\\p{L}\\p{N}])`,
  'giu',
);

/** Solo las conjunciones y adverbios de cláusula, sin la coma: ««Vete», dices» sigue siendo un inciso. */
const CONJUNCIONES = new RegExp(
  `(?<![\\p{L}\\p{N}])(?:${SEPARADORES_DE_CLAUSULA.join('|')})(?![\\p{L}\\p{N}])`,
  'iu',
);

function fusionar(segmentos: { inicio: number; fin: number }[]): { inicio: number; fin: number }[] {
  const out: { inicio: number; fin: number }[] = [];
  for (const s of [...segmentos].sort((a, b) => a.inicio - b.inicio)) {
    const ultimo = out[out.length - 1];
    if (ultimo && s.inicio <= ultimo.fin) ultimo.fin = Math.max(ultimo.fin, s.fin);
    else out.push({ ...s });
  }
  return out;
}

function partirEnClausulas(trozo: Trozo): Trozo[] {
  const out: Trozo[] = [];
  let desde = 0;
  let abre: Trozo['abre'] = 'inicio';
  for (const m of trozo.texto.matchAll(SEPARADORES)) {
    out.push({ texto: trozo.texto.slice(desde, m.index), inicio: trozo.inicio + desde, abre });
    desde = m.index + m[0].length;
    abre = m[0] === ';' || m[0] === ':' ? 'fuerte' : 'coordina';
  }
  out.push({ texto: trozo.texto.slice(desde), inicio: trozo.inicio + desde, abre });
  return out;
}

function tieneHablaSegunda(texto: string): boolean {
  return palabras(texto).some((p) => HABLA_SEGUNDA.has(p));
}

/** Si la réplica casi coincide con lo que escribió el jugador. */
function replicaDelJugador(replica: string, entrada: string): boolean {
  if (rescatarCita(replica, { prosa: '', entradaJugador: entrada }) !== null) return true;
  const propias = palabrasDeContenido(replica);
  const delJugador = new Set(palabrasDeContenido(entrada).map(raiz));
  if (propias.length === 0) {
    // Solo palabras vacías («—Sí —dices»): se comparan todas.
    const todas = palabras(replica);
    if (todas.length === 0) return true;
    const entradaTodas = new Set(palabras(entrada).map(raiz));
    return todas.filter((p) => entradaTodas.has(raiz(p))).length / todas.length >= 0.6;
  }
  return propias.filter((p) => delJugador.has(raiz(p))).length / propias.length >= 0.6;
}

const r1: Detector = (f, e) => {
  const ini = f.inicioEnParrafo;
  const fin = ini + f.texto.length;
  const segmentos = fusionar(segmentosDeReplica(f.parrafo));

  // La narración: lo que queda fuera de las réplicas, incisos incluidos.
  const narracion: Trozo[] = [];
  let cursor = ini;
  for (const s of segmentos) {
    const a = Math.max(s.inicio, ini);
    const b = Math.min(s.fin, fin);
    if (b <= a) continue;
    if (a > cursor) narracion.push({ texto: f.parrafo.slice(cursor, a), inicio: cursor - ini });
    cursor = Math.max(cursor, b);
  }
  if (cursor < fin) narracion.push({ texto: f.parrafo.slice(cursor, fin), inicio: cursor - ini });
  const clausulas = narracion.flatMap(partirEnClausulas);

  // 4. El resultado, contado: una cláusula nombra algo del acto o de la plantilla.
  const delActo = new Set(palabrasDeContenido(e.acto ?? '').map(raiz));
  const delResultado = new Set([
    ...delActo,
    ...palabrasDeContenido(e.plantillaResultado ?? '')
      .filter((p) => !TEXTO_FIJO_DE_LA_PLANTILLA.has(p))
      .map(raiz),
  ]);
  const contenidoDe = (c: Trozo): string[] => palabrasDeContenido(c.texto).map(raiz);
  const resultadoContado =
    e.resultadoContado || clausulas.some((c) => contenidoDe(c).some((p) => delResultado.has(p)));
  const rechazo = (motivo: string): ResultadoPuerta => ({ ok: false, regla: 'R1', motivo, confirmadas: e.confirmadas, resultadoContado });

  // 2. Réplica atribuida a «tú»: un verbo de habla en 2.ª persona pegado a la réplica, en el inciso que la sigue
  //    (hasta el cierre de esa frase) o en las palabras que la preceden. La frase puede ser la de la réplica o la de su inciso.
  const exentos: { a: number; b: number }[] = [];
  let replicaAtribuida = false;
  for (let k = 0; k < segmentos.length; k++) {
    const s = segmentos[k]!;
    const siguiente = segmentos[k + 1]?.inicio ?? f.parrafo.length;
    // Con «», el cierre de la comilla no es el cierre de la frase: el inciso empieza después.
    const cierre = f.parrafo[s.fin] === '»' ? 1 : 0;
    let inciso = hastaCierreDeFrase(f.parrafo.slice(s.fin + cierre, siguiente));
    // Con «», el inciso acaba en el primer separador de cláusula: lo que sigue es otra oración.
    if (cierre) {
      const corte = inciso.search(CONJUNCIONES);
      if (corte >= 0) inciso = inciso.slice(0, corte);
    }
    const solapa = Math.min(s.fin, fin) > Math.max(s.inicio, ini);
    const enInciso = !solapa && s.fin <= ini && ini < s.fin + cierre + inciso.length;
    if (!solapa && !enInciso) continue;
    let atribuida = false;
    const despues = palabrasConPosicion(inciso).slice(0, PALABRAS_DE_ATRIBUCION);
    if (despues.some((p) => HABLA_SEGUNDA.has(p.palabra))) {
      atribuida = true;
      exentos.push({ a: s.fin, b: s.fin + cierre + despues[despues.length - 1]!.fin });
    }
    if (solapa) {
      const desde = Math.max(segmentos[k - 1]?.fin ?? 0, ini);
      const antes = palabrasConPosicion(f.parrafo.slice(desde, Math.max(desde, s.inicio))).slice(-PALABRAS_DE_ATRIBUCION);
      if (antes.some((p) => HABLA_SEGUNDA.has(p.palabra))) {
        atribuida = true;
        exentos.push({ a: desde + antes[0]!.inicio, b: s.inicio });
      }
    }
    if (!atribuida) continue;
    replicaAtribuida = true;
    // La réplica entera, aunque ocupe varias frases: se juzga cuando llega el inciso que la atribuye.
    const replica = f.parrafo.slice(s.inicio, s.fin);
    if (!replicaDelJugador(replica, e.entrada)) {
      return rechazo(`réplica atribuida al protagonista: «${replica.trim()}»`);
    }
  }

  // 3. Las cláusulas de la narración.
  const lemasDelJugador = lemasConFamilia(e.entrada);
  let verboAnterior = false;
  for (const c of clausulas) {
    const ts = palabrasConPosicion(c.texto);
    const previoConVerbo = verboAnterior;
    verboAnterior = false;
    let formaAntes = false;
    for (let i = 0; i < ts.length; i++) {
      let lema: Lema | undefined;
      let largo = 1;
      for (const n of [3, 2, 1]) {
        if (i + n > ts.length) continue;
        lema = SEGUNDA_A_LEMA.get(ts.slice(i, i + n).map((t) => t.palabra).join(' '));
        if (lema) {
          largo = n;
          break;
        }
      }
      if (!lema) continue;
      const primera = ts[i]!;
      const ultima = ts[i + largo - 1]!;
      const forma = c.texto.slice(primera.inicio, ultima.fin);
      const suelta = ts.slice(i, i + largo).map((t) => t.palabra).join(' ');
      if (largo === 1) {
        // «tus notas», «sus llamas»: un sustantivo.
        const previa = ts[i - 1]?.palabra ?? '';
        if (DETERMINANTES.has(previa)) continue;
        // «los guardas», «en llamas», «hay pruebas»: sin señal verbal, un homógrafo es un sustantivo.
        if (NOMINALES.has(suelta)) {
          // Al abrir la cláusula es verbo si abre la narración o viene tras «;» o «:»; tras «y» o «,» solo si la cláusula anterior ya llevaba un verbo en 2.ª persona.
          const verbo =
            i === 0
              ? c.abre !== 'coordina' || previoConVerbo
              : SENAL_VERBAL.has(previa) || (previoConVerbo && PRONOMBRES_OBJETO.has(previa));
          if (!verbo) continue;
        }
        // «vas a pasar»: una perífrasis de la que no hay lema, no un movimiento.
        if (suelta === 'vas' && ts[i + 1]?.palabra === 'a' && /(ar|er|ir)$/.test(ts[i + 2]?.palabra ?? '')) continue;
        // «sigues sin distinguir», «sigues de pie», «sigues mirando»: seguir como aspecto (un estado que dura), no como ir detrás.
        if (lema.lema === 'seguir' && SEGUIR_ASPECTO.test(ts[i + 1]?.palabra ?? '')) continue;
        if (lema.lema === 'quedar' && QUEDAR_ESTADO.test(ts[i + 1]?.palabra ?? '')) continue;
        // «te pones de pie» es levantarse: vale si el jugador se levantó.
        if (lema.lema === 'poner' && ts[i + 1]?.palabra === 'de' && ts[i + 2]?.palabra === 'pie' && lemasDelJugador.has('levantar')) continue;
        // El verbo de habla pegado a una réplica que el jugador sí dijo no decide nada más.
        const pos = ini + c.inicio + primera.inicio;
        if (replicaAtribuida && HABLA_SEGUNDA.has(suelta) && exentos.some((x) => pos >= x.a && pos < x.b)) continue;
      }
      const iForma = i;
      // «lo que esperabas», «donde lo dejaste», «desde que abriste»: una subordinada que cuenta lo que ya era así.
      // Si la rige otro verbo en 2.ª persona de la cláusula («notas que decides»), solo vale en pasado.
      const subordinada = ts.slice(Math.max(0, i - 3), i).some((t) => SUBORDINANTES.has(t.palabra));
      // «cuando» solo en pasado: «de cuando despertaste» es lo que ya fue; «cuando decides abrir» es un acto.
      const conCuando = ts.slice(Math.max(0, i - 3), i).some((t) => t.palabra === 'cuando');
      if (subordinada && (conCuando ? PASADO_SEGUNDA.has(suelta) : !formaAntes || PASADO_SEGUNDA.has(suelta))) continue;
      formaAntes = true;
      if (lema.clase === 'voluntad' || lema.clase === 'mente') verboAnterior = true; // «Ves humo, llamas»: tras percibir, lo coordinado es lo percibido
      i += largo - 1;

      if (lema.clase === 'percepcion' || lema.clase === 'cuerpo') continue;
      // Una pregunta no narra un acto: es la voz de alguien.
      const posicion = c.inicio + primera.inicio;
      const enPregunta = f.texto.lastIndexOf('¿', posicion) > f.texto.lastIndexOf('?', posicion);
      // Solo se exime la pregunta de la mente («¿sabes…?») y la frase que es entera una pregunta (un trozo de la voz de otro).
      if (enPregunta && (lema.clase === 'mente' || /^[\s—―«"]*¿/.test(f.texto))) continue;
      if (lemasDelJugador.has(lema.lema)) continue;
      // Contar el acto o el objeto que el jugador nombró, con otro verbo, es narrarlo (salvo hablar: lo dicho no se inventa).
      if (lema.clase === 'voluntad' && !esDeHabla(lema.lema)) {
        const formas = new Set(ts.slice(iForma, iForma + largo).map((t) => t.palabra));
        const otras = palabrasDeContenido(c.texto).filter((p) => !formas.has(p)).map(raiz);
        if (otras.some((p) => delActo.has(p))) continue;
      }
      // Un gesto de la cabeza o de la mirada («levantas la vista», «bajas la cabeza») es parte de mirar, no un acto aparte.
      if (GESTOS.has(lema.lema)) {
        const objeto = ts.slice(iForma + largo).map((t) => t.palabra).find((p) => p.length >= 3 && !PALABRAS_VACIAS.has(p) && !PREPOSICIONES.has(p));
        if (objeto !== undefined && PARTES_DEL_GESTO.has(objeto)) continue;
        const siguiente = ts[iForma + largo]?.palabra;
        if (POSTURAS.has(lema.lema) && ts[iForma - 1]?.palabra === 'te' && (siguiente === undefined || PREPOSICIONES.has(siguiente))) continue;
      }
      if (lema.clase === 'mente') {
        const antes = ts.slice(Math.max(0, iForma - 3), iForma).some((t) => NEGACIONES.has(t.palabra));
        if (antes) continue;
        // «Lo sabes», «lo recuerdas»: retoma algo que ya estaba dicho.
        if (ts[iForma - 1]?.palabra === 'lo' && ESTADOS_DE_LA_MENTE.has(lema.lema)) continue;
      }
      return rechazo(`decide por el protagonista: «${forma}»`);
    }
  }

  return { ok: true, confirmadas: e.confirmadas, resultadoContado };
};

export const DETECTORES: Detector[] = [r2, r1]; // E3 añadirá el de menores

export function validarPasaje(frase: FraseEnContexto | string, estado: EstadoPuerta): ResultadoPuerta {
  const f: FraseEnContexto = typeof frase === 'string' ? { texto: frase, parrafo: frase, inicioEnParrafo: 0 } : frase;
  let actual = estado;
  let primerRechazo: Extract<ResultadoPuerta, { ok: false }> | null = null;
  for (const detector of DETECTORES) {
    const r = detector(f, actual);
    actual = avanzarEstado(actual, r);
    if (!r.ok && !primerRechazo) primerRechazo = r;
  }
  if (primerRechazo) {
    return { ...primerRechazo, confirmadas: actual.confirmadas, resultadoContado: actual.resultadoContado };
  }
  return { ok: true, confirmadas: actual.confirmadas, resultadoContado: actual.resultadoContado };
}

/** El estado tras una frase: aplica confirmadas y resultadoContado devueltos (también en rechazo, para el modo medida). */
export function avanzarEstado(estado: EstadoPuerta, r: ResultadoPuerta): EstadoPuerta {
  return {
    ...estado,
    confirmadas: [...new Set([...estado.confirmadas, ...r.confirmadas])],
    resultadoContado: estado.resultadoContado || r.resultadoContado,
  };
}
