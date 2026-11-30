/**
 * El validador de hechos.
 *
 * Ningún hecho del extractor se guarda sin una frase del pasaje (o de lo que
 * escribió el lector) que lo respalde. El modelo propone el hecho y su cita;
 * el código comprueba que la cita está en el texto y que el hecho no dice más
 * de lo que dice su cita en lo que se puede comprobar: nombres, cifras y
 * parentescos. La edad, los alias y los parentescos declarados salen solo de
 * los datos del mundo.
 *
 * Puro: ni base ni red. Las reglas, en el orden de §6 del diseño:
 *   1. la cita está en el texto, tal cual o rescatada;
 *   2. cada personaje, número y parentesco del hecho está en su cita;
 *   3. ninguna edad contradice la de los datos;
 *   4. ningún parentesco contradice los datos (también los secretos);
 *   5. ningún alias de un personaje se aplica a otro.
 */

import type { FijosPersonaje, Parentesco } from '@umbral/shared';

export interface PropuestaHecho {
  texto: string;
  /** La frase de la que sale. Un modelo que la omite pierde el hecho. */
  cita?: string;
  entidades: string[];
}

export type PersonajeDelReparto = FijosPersonaje & { nombre: string };

export interface ContextoValidacion {
  fuentes: { prosa: string; entradaJugador: string };
  /** Todo el reparto del mundo, no solo los presentes: así se reconoce también a los ausentes. */
  reparto: ReadonlyMap<string, PersonajeDelReparto>;
  protagonista: { id: string; nombre: string };
  /**
   * Los ids de quien está en escena. En la comprobación de nombres de la regla 2
   * quedan exentos, como el protagonista: la prosa los nombra con pronombres o en
   * diálogo sin nombre. Los ausentes siguen teniendo que aparecer en la cita.
   */
  presentes: readonly string[];
  /** El umbral del rescate. Por defecto, `UMBRAL_CITA`. */
  umbral?: number;
}

export interface MotivoDescarte {
  regla: 1 | 2 | 3 | 4 | 5;
  detalle: string;
}

export interface ResultadoValidacion<P> {
  aceptados: { propuesta: P; cita: string }[];
  descartes: { propuesta: P; motivo: MotivoDescarte }[];
}

/** 0,8 para empezar; el banco lo ajusta (`eval/umbral.ts`). */
export const UMBRAL_CITA = 0.8;

// --- Texto ------------------------------------------------------------------

/** Una palabra normalizada y dónde estaba en el texto original. */
export interface Token {
  palabra: string;
  inicio: number;
  fin: number;
}

export function tokens(texto: string): Token[] {
  const out: Token[] = [];
  for (const m of texto.matchAll(/[\p{L}\p{M}\p{N}]+/gu)) {
    const palabra = m[0].normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
    if (palabra) out.push({ palabra, inicio: m.index, fin: m.index + m[0].length });
  }
  return out;
}

function palabrasDe(texto: string): string[] {
  return tokens(texto).map((t) => t.palabra);
}

/** Minúsculas, sin tildes ni puntuación, espacios simples. La ñ queda como n. */
export function normalizar(texto: string): string {
  return palabrasDe(texto).join(' ');
}

/**
 * Fin de frase, detectado antes de normalizar: punto, cierre de interrogación
 * o exclamación, puntos suspensivos o salto de línea. La raya de diálogo (— y ―)
 * NO cierra frase: el inciso de atribución («—No puedo —respondió Oberon.»)
 * nombra a quien habla y debe poder citarse entero; el salto de línea ya separa
 * los turnos de diálogo, y el punto sigue cerrando «…miró a Aurelia. Ysolde…».
 */
const FIN_DE_FRASE = /[.!?…\n]+/;

interface Frase {
  texto: string;
  tokens: Token[];
}

function frasesDe(texto: string): Frase[] {
  return texto
    .split(FIN_DE_FRASE)
    .map((t) => ({ texto: t, tokens: tokens(t) }))
    .filter((f) => f.tokens.length > 0);
}

/** La subsecuencia común más larga, en palabras. */
function subsecuenciaComun(a: string[], b: string[]): string[] {
  const t: number[][] = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      t[i]![j] = a[i] === b[j] ? t[i + 1]![j + 1]! + 1 : Math.max(t[i + 1]![j]!, t[i]![j + 1]!);
    }
  }
  const comunes: string[] = [];
  let i = 0;
  let j = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      comunes.push(a[i]!);
      i++;
      j++;
    } else if (t[i + 1]![j]! >= t[i]![j + 1]!) {
      i++;
    } else {
      j++;
    }
  }
  return comunes;
}

// --- Rescate de la cita -----------------------------------------------------

export interface CitaRescatada {
  /** La frase real del texto fuente (o las frases seguidas): sustituye a la del modelo. */
  texto: string;
  /** Las palabras comunes a la cita del modelo y a lo rescatado, trozo tras trozo. */
  comunes: string[];
  puntuacion: number;
  /**
   * Si lo rescatado sale de un párrafo de diálogo (empieza por raya): ese párrafo
   * entero y los no vacíos de antes, del más cercano al más lejano, como mucho 3.
   * Solo sirve para los nombres de la regla 2; quien corta en el primero que
   * nombra a alguien del reparto es el validador, que conoce el reparto.
   */
  dialogo?: { parrafo: string; anteriores: string[] };
}

/** Cuántos párrafos no vacíos se retrocede, como mucho, desde una cita de diálogo. */
const PARRAFOS_ATRAS_DIALOGO = 3;

/** Una frase del texto fuente, con los tokens en posiciones del texto entero. */
interface FraseFuente {
  tokens: Token[];
  parrafo: number;
}

interface Parrafo {
  texto: string;
  dialogo: boolean;
  vacio: boolean;
}

interface Fuente {
  texto: string;
  frases: FraseFuente[];
  parrafos: Parrafo[];
}

/**
 * El texto con los incisos del narrador en blanco, en las mismas posiciones. En un
 * párrafo de diálogo, lo que va entre rayas alterna entre lo que dice el personaje
 * (trozos impares) y el inciso del narrador («—dice—», «—Te suelta—»: trozos pares
 * desde el segundo). El extractor cita lo dicho y se salta el inciso; así, las
 * frases que dijo vuelven a quedar seguidas. Los saltos de línea no se tocan.
 */
export function sinIncisos(texto: string): string {
  return texto
    .split('\n')
    .map((linea) => {
      if (!/^\s*[—―]/.test(linea)) return linea;
      let trozo = 0;
      let out = '';
      for (const c of linea) {
        if (c === '—' || c === '―') {
          trozo++;
          out += c;
        } else {
          out += trozo >= 2 && trozo % 2 === 0 ? ' '.repeat(c.length) : c;
        }
      }
      return out;
    })
    .join('\n');
}

/**
 * Párrafos (separados por saltos de línea) y frases (separadas por
 * `FIN_DE_FRASE`, que nunca cruzan un párrafo). Las posiciones de los tokens son
 * del texto entero, para poder cortar varias frases seguidas de una vez.
 *
 * `analisis` es el texto donde se buscan las frases (por defecto, el mismo); tiene
 * que tener la misma longitud y los mismos saltos de línea que `texto`, del que
 * salen los párrafos y lo rescatado.
 */
function analizarFuente(texto: string, analisis: string = texto): Fuente {
  const frases: FraseFuente[] = [];
  const parrafos: Parrafo[] = [];
  const originales = texto.split('\n');
  let desde = 0;
  for (const [n, linea] of analisis.split('\n').entries()) {
    const parrafo = parrafos.length;
    const original = originales[n] ?? linea;
    parrafos.push({ texto: original, dialogo: /^[—―]/.test(original.trim()), vacio: tokens(original).length === 0 });
    let inicio = 0;
    // `FIN_DE_FRASE` sin el salto de línea, que aquí ya separa los párrafos.
    const cortes = [...linea.matchAll(/[.!?…]+/g)].map((m) => [m.index, m.index + m[0].length] as const);
    for (const [fin, siguiente] of [...cortes, [linea.length, linea.length] as const]) {
      const ts = tokens(linea.slice(inicio, fin)).map((t) => ({ ...t, inicio: t.inicio + desde + inicio, fin: t.fin + desde + inicio }));
      if (ts.length > 0) frases.push({ tokens: ts, parrafo });
      inicio = siguiente;
    }
    desde += linea.length + 1;
  }
  return { texto, frases, parrafos };
}

interface Ventana {
  inicio: number;
  fin: number;
  comunes: string[];
  largo: number;
  /** El divisor: el máximo entre la cita (o el trozo) y la ventana. */
  maximo: number;
}

const puntuacionDe = (v: { comunes: string[]; maximo: number }) => v.comunes.length / v.maximo;

/**
 * La mejor ventana de una frase, de la longitud de lo buscado menos 3 a la
 * longitud más 3. Puntuación: subsecuencia común / máximo entre lo buscado y la
 * ventana. Gana la más alta; si empatan, la más corta.
 */
function mejorVentana(buscada: string[], frase: FraseFuente): Ventana | null {
  const ps = frase.tokens;
  const min = Math.max(1, buscada.length - 3);
  const max = Math.min(ps.length, buscada.length + 3);
  let mejor: Ventana | null = null;
  for (let largo = min; largo <= max; largo++) {
    for (let i = 0; i + largo <= ps.length; i++) {
      const ventana = ps.slice(i, i + largo);
      const comunes = subsecuenciaComun(buscada, ventana.map((t) => t.palabra));
      const v: Ventana = { inicio: ventana[0]!.inicio, fin: ventana[largo - 1]!.fin, comunes, largo, maximo: Math.max(buscada.length, largo) };
      if (!mejor || puntuacionDe(v) > puntuacionDe(mejor) || (puntuacionDe(v) === puntuacionDe(mejor) && largo < mejor.largo)) mejor = v;
    }
  }
  return mejor;
}

interface Candidato {
  fuente: Fuente;
  /** El índice de la primera frase rescatada. */
  frase: number;
  inicio: number;
  fin: number;
  comunes: string[];
  largo: number;
  puntuacion: number;
}

function mejorCandidato(a: Candidato | null, b: Candidato | null): Candidato | null {
  if (!a || !b) return a ?? b;
  return b.puntuacion > a.puntuacion || (b.puntuacion === a.puntuacion && b.largo < a.largo) ? b : a;
}

function contextoDeDialogo(fuente: Fuente, parrafo: number): CitaRescatada['dialogo'] {
  const p = fuente.parrafos[parrafo]!;
  if (!p.dialogo) return undefined;
  const anteriores: string[] = [];
  for (let i = parrafo - 1; i >= 0 && anteriores.length < PARRAFOS_ATRAS_DIALOGO; i--) {
    if (!fuente.parrafos[i]!.vacio) anteriores.push(fuente.parrafos[i]!.texto);
  }
  return { parrafo: p.texto, anteriores };
}

/**
 * Las frases de la cita, en palabras, y si cada una va detrás de unos puntos
 * suspensivos («La descuelgas... Lo coges»): el modelo marca así que se salta
 * texto, y ese trozo puede estar más adelante en el mismo párrafo.
 */
function trozosDeCita(cita: string): { trozos: string[][]; elipticos: boolean[] } {
  const trozos: string[][] = [];
  const elipticos: boolean[] = [];
  let inicio = 0;
  let elipsis = false;
  for (const m of [...cita.matchAll(/[.!?…\n]+/g), null]) {
    const fin = m ? m.index : cita.length;
    // Una raya a mitad de trozo abre un inciso del narrador («Lin Yuwei —dice»): fuera, como en la prosa.
    const palabras = palabrasDe(cita.slice(inicio, fin).replace(/(\S\s*)[—―][^—―]*[—―]?/g, '$1'));
    if (palabras.length > 0) {
      trozos.push(palabras);
      elipticos.push(elipsis);
    }
    if (m) {
      elipsis = /…|\.\./.test(m[0]);
      inicio = m.index + m[0].length;
    }
  }
  return { trozos, elipticos };
}

/**
 * Rescata la cita del modelo en el texto fuente (la prosa o lo que escribió el
 * lector, cada uno por su lado).
 *
 * - Cita de una frase: la mejor ventana de una frase del texto; nunca cruza un
 *   final de frase.
 * - Cita de varias frases: cada frase de la cita se rescata en una frase del
 *   texto, y las rescatadas tienen que ser seguidas, del mismo párrafo y en el
 *   mismo orden. Cada trozo llega al umbral por su cuenta; la puntuación es la
 *   suma de las palabras comunes entre la suma de los máximos, y el texto va del
 *   principio del primer trozo al final del último. También se prueba la cita
 *   entera en una sola frase, como antes; gana la mejor.
 *
 * Gana la puntuación más alta; si empatan, la más corta. Null por debajo del umbral.
 */
export function rescatarCita(
  cita: string,
  fuentes: { prosa: string; entradaJugador: string },
  umbral: number = UMBRAL_CITA,
): CitaRescatada | null {
  const buscada = palabrasDe(cita);
  if (buscada.length === 0) return null;
  const { trozos, elipticos } = trozosDeCita(cita);
  let mejor: Candidato | null = null;
  const fuentesAnalizadas = [
    analizarFuente(fuentes.prosa),
    // La misma prosa sin los incisos del narrador: lo rescatado sale igual del texto real.
    analizarFuente(fuentes.prosa, sinIncisos(fuentes.prosa)),
    analizarFuente(fuentes.entradaJugador),
  ];
  for (const fuente of fuentesAnalizadas) {
    // La cita entera, dentro de una frase.
    fuente.frases.forEach((frase, i) => {
      const v = mejorVentana(buscada, frase);
      if (v) mejor = mejorCandidato(mejor, { fuente, frase: i, inicio: v.inicio, fin: v.fin, comunes: v.comunes, largo: v.largo, puntuacion: puntuacionDe(v) });
    });
    if (trozos.length < 2) continue;
    // Trozo a trozo, en frases seguidas del mismo párrafo.
    const ventanas = trozos.map((trozo) => fuente.frases.map((frase) => mejorVentana(trozo, frase)));
    const llega = (v: Ventana | null | undefined): v is Ventana => !!v && puntuacionDe(v) >= umbral;
    for (let s = 0; s < fuente.frases.length; s++) {
      const parrafo = fuente.frases[s]!.parrafo;
      const primera = ventanas[0]![s];
      if (!llega(primera)) continue;
      const elegidas: Ventana[] = [primera];
      let previa = s;
      for (let j = 1; j < trozos.length; j++) {
        // La frase siguiente; tras unos puntos suspensivos de la cita, la mejor de las que quedan en el párrafo.
        let elegida = -1;
        for (let k = previa + 1; k < fuente.frases.length && fuente.frases[k]!.parrafo === parrafo; k++) {
          const v = ventanas[j]![k];
          if (llega(v) && (elegida < 0 || puntuacionDe(v) > puntuacionDe(ventanas[j]![elegida]!))) elegida = k;
          if (!elipticos[j]) break;
        }
        if (elegida < 0) break;
        elegidas.push(ventanas[j]![elegida]!);
        previa = elegida;
      }
      if (elegidas.length < trozos.length) continue;
      const comunes = elegidas.flatMap((v) => v.comunes);
      const maximo = elegidas.reduce((n, v) => n + v.maximo, 0);
      mejor = mejorCandidato(mejor, {
        fuente,
        frase: s,
        inicio: elegidas[0]!.inicio,
        fin: elegidas[elegidas.length - 1]!.fin,
        comunes,
        largo: elegidas.reduce((n, v) => n + v.largo, 0),
        puntuacion: comunes.length / maximo,
      });
    }
  }
  const m = mejor as Candidato | null;
  if (!m || m.puntuacion < umbral) return null;
  const rescatada: CitaRescatada = { texto: m.fuente.texto.slice(m.inicio, m.fin), comunes: m.comunes, puntuacion: m.puntuacion };
  const dialogo = contextoDeDialogo(m.fuente, m.fuente.frases[m.frase]!.parrafo);
  if (dialogo) rescatada.dialogo = dialogo;
  return rescatada;
}


// --- Números ----------------------------------------------------------------

const UNIDADES: [string, number][] = [
  ['dos', 2], ['tres', 3], ['cuatro', 4], ['cinco', 5], ['seis', 6], ['siete', 7], ['ocho', 8], ['nueve', 9],
];

/** De cero a cien en letras. Sin «un», «una» ni «uno» sueltos: también son artículos. */
const NUMEROS_EN_LETRAS = new Map<string, number>([
  ['cero', 0], ...UNIDADES,
  ['diez', 10], ['once', 11], ['doce', 12], ['trece', 13], ['catorce', 14], ['quince', 15],
  ['dieciseis', 16], ['diecisiete', 17], ['dieciocho', 18], ['diecinueve', 19], ['veinte', 20],
  ['veintiun', 21], ['veintiuno', 21], ['veintiuna', 21], ['veintidos', 22], ['veintitres', 23],
  ['veinticuatro', 24], ['veinticinco', 25], ['veintiseis', 26], ['veintisiete', 27], ['veintiocho', 28],
  ['veintinueve', 29], ['treinta', 30], ['cuarenta', 40], ['cincuenta', 50], ['sesenta', 60],
  ['setenta', 70], ['ochenta', 80], ['noventa', 90], ['cien', 100],
]);

const DECENAS = new Set(['treinta', 'cuarenta', 'cincuenta', 'sesenta', 'setenta', 'ochenta', 'noventa']);

/** Lo que puede seguir a «treinta y»: aquí «un», «una» y «uno» sí son número. */
const UNIDAD_TRAS_Y = new Map<string, number>([['un', 1], ['una', 1], ['uno', 1], ...UNIDADES]);

interface Numero {
  valor: number;
  /** Posiciones en la lista de palabras: [inicio, fin). */
  inicio: number;
  fin: number;
}

function numerosEnPalabras(ps: string[]): Numero[] {
  const out: Numero[] = [];
  for (let i = 0; i < ps.length; i++) {
    const p = ps[i]!;
    if (/^\d+$/.test(p)) {
      out.push({ valor: Number(p), inicio: i, fin: i + 1 });
      continue;
    }
    const unidad = ps[i + 2] === undefined ? undefined : UNIDAD_TRAS_Y.get(ps[i + 2]!);
    if (DECENAS.has(p) && ps[i + 1] === 'y' && unidad !== undefined) {
      out.push({ valor: NUMEROS_EN_LETRAS.get(p)! + unidad, inicio: i, fin: i + 3 });
      i += 2;
      continue;
    }
    const valor = NUMEROS_EN_LETRAS.get(p);
    if (valor !== undefined) out.push({ valor, inicio: i, fin: i + 1 });
  }
  return out;
}

/** Los números de un texto, en cifras o en letras, por valor («12» = «doce»). */
export function numerosEnTexto(texto: string): number[] {
  return numerosEnPalabras(palabrasDe(texto)).map((n) => n.valor);
}

// --- Personajes -------------------------------------------------------------

/** Si el nombre empieza por uno de estos, el primer nombre no vale solo («El Afinador», «Doctor Bosc»). */
const ARTICULOS_Y_TITULOS = new Set([
  'el', 'la', 'los', 'las', 'don', 'dona', 'doctor', 'doctora', 'senor', 'senora',
  'director', 'directora', 'profesor', 'profesora',
]);

interface Mencion {
  id: string;
  inicio: number;
  fin: number;
}

/**
 * Una forma que empieza por «el» (más alguna palabra) también se dice con la
 * contracción: «acuso al sumo sacerdote», «la túnica del sumo sacerdote». La
 * forma original va primero; no se añaden formas sin el artículo.
 */
export function conContracciones(forma: string[]): string[][] {
  if (forma.length < 2 || forma[0] !== 'el') return [forma];
  const resto = forma.slice(1);
  return [forma, ['al', ...resto], ['del', ...resto]];
}

export function formasDe(nombre: string, alias: readonly string[]): string[][] {
  const completo = palabrasDe(nombre);
  const formas = [...conContracciones(completo)];
  if (completo.length > 1 && !ARTICULOS_Y_TITULOS.has(completo[0]!)) formas.push([completo[0]!]);
  for (const a of alias) {
    const p = palabrasDe(a);
    if (p.length > 0) formas.push(...conContracciones(p));
  }
  return formas.filter((f) => f.length > 0);
}

function empiezaEn(ps: readonly string[], i: number, forma: readonly string[]): boolean {
  return forma.every((p, k) => ps[i + k] === p);
}

/**
 * Las formas del protagonista. Si su nombre de pila solo coincide con una forma
 * de un personaje del reparto, esa forma suelta se quita (el nombre completo
 * sigue valiendo): el personaje del reparto no queda exento de las reglas 2 a 4.
 */
function formasDelProtagonista(contexto: ContextoValidacion): string[][] {
  const formas = formasDe(contexto.protagonista.nombre, []);
  const delReparto = new Set<string>();
  for (const p of contexto.reparto.values()) for (const f of formasDe(p.nombre, p.alias)) delReparto.add(f.join(' '));
  return formas.filter((f, i) => i === 0 || !delReparto.has(f.join(' ')));
}

/**
 * Quién aparece en una lista de palabras, con el protagonista como `JUGADOR`.
 * En cada posición gana la forma más larga, y las menciones no se solapan.
 */
function menciones(ps: readonly string[], contexto: ContextoValidacion): Mencion[] {
  const candidatos: Mencion[] = [];
  const todos: [string, string[][]][] = [
    [contexto.protagonista.id, formasDelProtagonista(contexto)],
    ...[...contexto.reparto].map(([id, p]): [string, string[][]] => [id, formasDe(p.nombre, p.alias)]),
  ];
  for (let i = 0; i < ps.length; i++) {
    for (const [id, formas] of todos) {
      for (const forma of formas) {
        if (empiezaEn(ps, i, forma)) candidatos.push({ id, inicio: i, fin: i + forma.length });
      }
    }
  }
  candidatos.sort((a, b) => a.inicio - b.inicio || b.fin - a.fin);
  const out: Mencion[] = [];
  for (const c of candidatos) {
    const ultima = out[out.length - 1];
    if (!ultima || c.inicio >= ultima.fin) out.push(c);
  }
  return out;
}

function nombreDe(id: string, contexto: ContextoValidacion): string {
  return contexto.reparto.get(id)?.nombre ?? id;
}

// --- Parentescos ------------------------------------------------------------

/** Palabra de parentesco → su valor canónico de `PARENTESCOS`. La usan las reglas 2 y 4. */
export const PALABRAS_PARENTESCO = new Map<string, Parentesco>([
  ['hermano', 'hermano'], ['hermana', 'hermano'], ['hermanos', 'hermano'], ['hermanas', 'hermano'],
  ['padre', 'padre'], ['padres', 'padre'], ['madre', 'madre'], ['madres', 'madre'],
  ['hijo', 'hijo'], ['hija', 'hijo'], ['hijos', 'hijo'], ['hijas', 'hijo'],
  ['esposo', 'conyuge'], ['esposa', 'conyuge'], ['marido', 'conyuge'], ['conyuge', 'conyuge'], ['mujer', 'conyuge'],
  ['primo', 'primo'], ['prima', 'primo'], ['primos', 'primo'], ['primas', 'primo'],
  ['tio', 'tio'], ['tia', 'tio'], ['tios', 'tio'], ['tias', 'tio'],
  ['abuelo', 'abuelo'], ['abuela', 'abuelo'], ['abuelos', 'abuelo'], ['abuelas', 'abuelo'],
  ['sobrino', 'sobrino'], ['sobrina', 'sobrino'], ['sobrinos', 'sobrino'], ['sobrinas', 'sobrino'],
  ['cunado', 'cunado'], ['cunada', 'cunado'], ['cunados', 'cunado'], ['cunadas', 'cunado'],
]);

const POSESIVOS = new Set(['su', 'sus', 'mi', 'mis', 'tu', 'tus', 'nuestro', 'nuestra', 'nuestros', 'nuestras', 'vuestro', 'vuestra']);

/** La clase de un parentesco, sin dirección: padre, madre e hijo son la misma relación vista desde un lado u otro. */
const CLASE: Record<Parentesco, string> = {
  hermano: 'hermano', padre: 'progenitor', madre: 'progenitor', hijo: 'progenitor', conyuge: 'conyuge',
  primo: 'primo', tio: 'tio', sobrino: 'tio', abuelo: 'abuelo', cunado: 'cunado',
};

interface PalabraDeParentesco {
  canon: Parentesco;
  pos: number;
  plural: boolean;
}

/** La mención que empieza justo en `i`, o en `i + 1` si en `i` hay un «de». */
function mencionTras(i: number, ps: readonly string[], ms: readonly Mencion[]): Mencion | undefined {
  return ms.find((m) => m.inicio === i) ?? (ps[i] === 'de' ? ms.find((m) => m.inicio === i + 1) : undefined);
}

/** Solo cuenta unida a un posesivo o a un nombre, con como mucho «de» en medio. */
function parentescosUnidos(ps: readonly string[], ms: readonly Mencion[]): PalabraDeParentesco[] {
  const out: PalabraDeParentesco[] = [];
  ps.forEach((p, i) => {
    const canon = PALABRAS_PARENTESCO.get(p);
    if (!canon) return;
    const unida =
      POSESIVOS.has(ps[i - 1] ?? '') ||
      mencionTras(i + 1, ps, ms) !== undefined ||
      ms.some((m) => m.fin === i) ||
      parejaCoordinada(ps, ms, i) !== null;
    if (unida) out.push({ canon, pos: i, plural: p.endsWith('s') });
  });
  return out;
}

const COPULAS = new Set(['es', 'era', 'fue', 'son', 'eran', 'fueron']);
const DETERMINANTES = new Set(['el', 'la', 'los', 'las', 'un', 'una']);

/** Lo que hay entre una mención y la palabra de parentesco: nada, o «es» / «es la». */
function predicaParentesco(ps: readonly string[], desde: number, hasta: number): boolean {
  const medio = ps.slice(desde, hasta);
  if (medio.length === 0) return true;
  if (medio.length === 1 && DETERMINANTES.has(medio[0]!)) return true; // «Oberon, el hermano de…»
  if (!COPULAS.has(medio[0]!)) return false;
  return medio.length === 1 || (medio.length === 2 && DETERMINANTES.has(medio[1]!));
}

/** «A y B son hermanos»: los dos nombres antes, unidos por «y», luego la cópula y el parentesco en plural. */
function parejaCoordinada(ps: readonly string[], ms: readonly Mencion[], pos: number): [string, string] | null {
  if (!ps[pos]!.endsWith('s') || !COPULAS.has(ps[pos - 1] ?? '')) return null;
  const b = ms.find((m) => m.fin === pos - 1);
  if (!b || ps[b.inicio - 1] !== 'y') return null;
  const a = ms.find((m) => m.fin === b.inicio - 1);
  return a ? [a.id, b.id] : null;
}

function contradiceParentesco(a: string, b: string, canon: Parentesco, contexto: ContextoValidacion): string | null {
  const fa = contexto.reparto.get(a);
  const fb = contexto.reparto.get(b);
  if (!fa || !fb) return null;
  const sin = [...fa.sinParentesco.filter((s) => s.con === b), ...fb.sinParentesco.filter((s) => s.con === a)];
  if (sin.length > 0) {
    return sin.some((s) => s.secreto)
      ? `entre ${fa.nombre} y ${fb.nombre}: contradice un parentesco del expediente`
      : `${fa.nombre} y ${fb.nombre} no tienen parentesco`;
  }
  const declarado = [...fa.parentescos.filter((p) => p.con === b), ...fb.parentescos.filter((p) => p.con === a)];
  if (declarado.length > 0 && !declarado.some((p) => CLASE[p.relacion] === CLASE[canon])) {
    return declarado.some((p) => p.secreto)
      ? `entre ${fa.nombre} y ${fb.nombre}: contradice un parentesco del expediente`
      : `entre ${fa.nombre} y ${fb.nombre} el parentesco es ${declarado[0]!.relacion}`;
  }
  return null;
}

// --- Edades -----------------------------------------------------------------

/** «después de doce años» no es una edad. */
const ANTES_DEL_DE_QUE_NO_ES_EDAD = new Set(['despues', 'antes', 'hace', 'tras', 'cerca', 'mas', 'menos', 'alrededor', 'durante']);
const VERBOS_DE_EDAD = new Set(['tiene', 'tenia', 'tenga', 'cumple', 'cumplio', 'cumplira']);

function esEdad(n: Numero, ps: readonly string[]): boolean {
  if (ps[n.fin] !== 'anos') return false;
  if (ps[n.fin + 1] === 'de') return ps[n.fin + 2] === 'edad';
  const antes = ps[n.inicio - 1];
  if (antes === 'de') return !ANTES_DEL_DE_QUE_NO_ES_EDAD.has(ps[n.inicio - 2] ?? '');
  // «cuando tenía veinte años»: una edad de otra época, no la de ahora.
  if (ps[n.inicio - 2] === 'cuando') return false;
  return VERBOS_DE_EDAD.has(antes ?? '');
}

// --- Las reglas -------------------------------------------------------------

type Veredicto = { cita: string } | { motivo: MotivoDescarte };

/**
 * En una cita de diálogo, quien habla suele estar nombrado fuera de la frase
 * citada. Cuentan como nombrados los del párrafo de diálogo entero y los de los
 * párrafos anteriores, hasta el primero que nombra a alguien del reparto (ese
 * incluido). Solo para los nombres: cifras y parentescos siguen en `comunes`.
 */
function nombradosEnElDialogo(rescate: CitaRescatada, contexto: ContextoValidacion): string[] {
  if (!rescate.dialogo) return [];
  const ids = menciones(palabrasDe(rescate.dialogo.parrafo), contexto).map((m) => m.id);
  for (const anterior of rescate.dialogo.anteriores) {
    const delReparto = menciones(palabrasDe(anterior), contexto).filter((m) => contexto.reparto.has(m.id));
    ids.push(...delReparto.map((m) => m.id));
    if (delReparto.length > 0) break;
  }
  return ids;
}

/** Tras una de estas, un alias suele ser el complemento («confía en el doctor»), no un sujeto sobre otro. */
const PREPOSICIONES = new Set([
  'a', 'al', 'ante', 'bajo', 'con', 'contra', 'de', 'del', 'desde', 'en', 'entre', 'hacia', 'hasta',
  'para', 'por', 'segun', 'sin', 'sobre', 'tras',
]);

/**
 * ¿Esta aparición del alias de `y` (palabras [s, e)) se aplica a otro personaje?
 * No, si resuelve al propio `y`: forma parte de una forma más larga de su nombre
 * («al doctor Bosc» con el alias «el doctor») o la sigue un apellido suyo
 * («el sumo sacerdote Kaels»). Sí, si va en aposición con la mención de otro
 * personaje (termina justo antes o empieza justo después: «Ysolde, la princesa»,
 * «la princesa Ysolde»), o si hay otra entidad (`hayOtro`) y el alias no va tras
 * preposición ni contracción («confía en el doctor», «hermana del sumo sacerdote»).
 */
function aliasAplicadoAOtro(
  ps: readonly string[],
  s: number,
  e: number,
  y: string,
  nombreY: string,
  hayOtro: boolean,
  contexto: ContextoValidacion,
): boolean {
  for (const forma of formasDe(nombreY, [])) {
    for (let j = 0; j < ps.length; j++) {
      if (empiezaEn(ps, j, forma) && j < e && j + forma.length > s && (j < s || j + forma.length > e)) return false;
    }
  }
  const apellidos = palabrasDe(nombreY).filter((w) => !ARTICULOS_Y_TITULOS.has(w)).slice(1);
  if (ps[e] !== undefined && apellidos.includes(ps[e]!)) return false;
  // Con contracción («del doctor»), el alias es complemento, no aposición ni sujeto.
  const contraido = ps[s] === 'al' || ps[s] === 'del';
  for (const [id, p] of contexto.reparto) {
    if (id === y) continue;
    for (const forma of formasDe(p.nombre, p.alias)) {
      if (forma.length === 0) continue;
      if (empiezaEn(ps, e, forma)) return true;
      if (!contraido && s - forma.length >= 0 && empiezaEn(ps, s - forma.length, forma)) return true;
    }
  }
  // Sin aposición, el alias solo se aplica a otro si no es complemento de una preposición.
  return hayOtro && !contraido && !PREPOSICIONES.has(ps[s - 1] ?? '');
}

function validarUno(p: PropuestaHecho, contexto: ContextoValidacion): Veredicto {
  // Regla 1: la cita está en el texto fuente.
  const rescate = rescatarCita(p.cita ?? '', contexto.fuentes, contexto.umbral ?? UMBRAL_CITA);
  if (!rescate) return { motivo: { regla: 1, detalle: `la cita «${p.cita ?? ''}» no está en el texto` } };

  // Regla 2: lo que el hecho nombra, cuenta o emparienta está también en su cita.
  const hecho = palabrasDe(p.texto);
  const msHecho = menciones(hecho, contexto);
  const enCita = new Set(menciones(rescate.comunes, contexto).map((m) => m.id));
  for (const id of nombradosEnElDialogo(rescate, contexto)) enCita.add(id);
  // Lo que hizo el protagonista lo cuenta el jugador: quien nombra en su entrada cuenta como
  // nombrado en un hecho suyo (decisión 1 del cierre). Solo nombres; cifras y parentescos no.
  if (p.entidades.includes(contexto.protagonista.id)) {
    for (const m of menciones(palabrasDe(contexto.fuentes.entradaJugador), contexto)) enCita.add(m.id);
  }
  for (const m of msHecho) {
    if (m.id === contexto.protagonista.id) continue; // la prosa va en segunda persona
    if (contexto.presentes.includes(m.id)) continue; // quien está en escena no hace falta que se nombre
    if (!enCita.has(m.id)) return { motivo: { regla: 2, detalle: `nombra a ${nombreDe(m.id, contexto)} y la cita no` } };
  }
  const numerosCita = new Set(numerosEnPalabras(rescate.comunes).map((n) => n.valor));
  for (const n of numerosEnPalabras(hecho)) {
    if (!numerosCita.has(n.valor)) return { motivo: { regla: 2, detalle: `la cifra ${n.valor} no está en la cita` } };
  }
  const parentescosCita = new Set(rescate.comunes.flatMap((w) => PALABRAS_PARENTESCO.get(w) ?? []));
  for (const k of parentescosUnidos(hecho, msHecho)) {
    if (!parentescosCita.has(k.canon)) return { motivo: { regla: 2, detalle: `«${hecho[k.pos]}» no está en la cita` } };
  }

  // Reglas 3 y 4, frase a frase del hecho.
  for (const frase of frasesDe(p.texto)) {
    const ps = frase.tokens.map((t) => t.palabra);
    const ms = menciones(ps, contexto);

    // Regla 3: la edad, asociada al personaje de `entidades` más cercano antes de ella.
    for (const n of numerosEnPalabras(ps)) {
      if (!esEdad(n, ps)) continue;
      const quien = ms.filter((m) => m.fin <= n.inicio && p.entidades.includes(m.id) && m.id !== contexto.protagonista.id).pop();
      const edad = quien ? contexto.reparto.get(quien.id)?.edad : null;
      if (quien && edad !== null && edad !== undefined && edad !== n.valor) {
        return { motivo: { regla: 3, detalle: `${nombreDe(quien.id, contexto)} tiene ${edad} años, no ${n.valor}` } };
      }
    }

    // Regla 4: el parentesco no contradice los datos. Si la terna no se forma, no descarta.
    for (const k of parentescosUnidos(ps, ms)) {
      let a: string | undefined;
      let b: string | undefined;
      let previas: Mencion[] = [];
      const tras = mencionTras(k.pos + 1, ps, ms);
      const pareja = parejaCoordinada(ps, ms, k.pos);
      const otro = tras && k.plural && ps[tras.fin] === 'y' ? ms.find((m) => m.inicio === tras.fin + 1) : undefined;
      if (pareja) {
        [a, b] = pareja;
      } else if (tras && otro) {
        a = tras.id; // «los hermanos Aurelia y Oberon»
        b = otro.id;
      } else {
        previas = ms.filter((m) => m.fin <= k.pos && m.id !== tras?.id);
        // Con posesivo, vale la mención anterior más cercana; sin él, solo la que lo predica.
        a = (POSESIVOS.has(ps[k.pos - 1] ?? '') ? previas : previas.filter((m) => predicaParentesco(ps, m.fin, k.pos))).pop()?.id;
        b = tras?.id;
      }
      // Si había una mención anterior que no predica el parentesco, el otro lado es un tercero sin nombre.
      if ((!a || !b) && !(tras && !a && previas.length > 0)) {
        const conocido = a ?? b;
        const otras = p.entidades.filter((e) => e !== conocido && e !== contexto.protagonista.id && contexto.reparto.has(e));
        if (conocido && otras.length === 1) {
          if (a) b = otras[0];
          else a = otras[0];
        }
      }
      if (!a || !b || a === b) continue;
      const contradice = contradiceParentesco(a, b, k.canon, contexto);
      if (contradice) return { motivo: { regla: 4, detalle: contradice } };
    }
  }

  // Regla 5: un alias declarado de Y aplicado a otro, con Y fuera de las entidades.
  const hayOtro = (y: string) => p.entidades.some((e) => e !== y && e !== contexto.protagonista.id && contexto.reparto.has(e));
  for (const [y, personaje] of contexto.reparto) {
    if (p.entidades.includes(y) || !hayOtro(y)) continue;
    for (const alias of personaje.alias) {
      const formas = conContracciones(palabrasDe(alias)).filter((f) => f.length > 0);
      for (const forma of formas) {
        for (let i = 0; i < hecho.length; i++) {
          if (!empiezaEn(hecho, i, forma)) continue;
          if (aliasAplicadoAOtro(hecho, i, i + forma.length, y, personaje.nombre, hayOtro(y), contexto)) {
            return { motivo: { regla: 5, detalle: `«${alias}» es ${personaje.nombre}, que no está entre las entidades` } };
          }
        }
      }
    }
  }

  return { cita: rescate.texto };
}

export function validarHechos<P extends PropuestaHecho>(
  propuestas: readonly P[],
  contexto: ContextoValidacion,
): ResultadoValidacion<P> {
  const resultado: ResultadoValidacion<P> = { aceptados: [], descartes: [] };
  for (const propuesta of propuestas) {
    const v = validarUno(propuesta, contexto);
    if ('motivo' in v) resultado.descartes.push({ propuesta, motivo: v.motivo });
    else resultado.aceptados.push({ propuesta, cita: v.cita });
  }
  return resultado;
}

export function describirMotivo(motivo: MotivoDescarte): string {
  return `regla ${motivo.regla}: ${motivo.detalle}`;
}
