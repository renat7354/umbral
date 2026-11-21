/**
 * El léxico mínimo de F6: una versión reducida de R1 (§13 del diseño de E2).
 * La lista completa, con todas las formas, llega en F9 con `puerta/lexico.ts`.
 * Aquí solo hace falta lo bastante para contar, no para cortar.
 */

export interface VerboMedido {
  lema: string;
  /** Formas en segunda persona del singular (presente y pretérito), normalizadas. */
  segunda: string[];
  /** Formas en primera persona, para reconocer lo que escribió el jugador. */
  primera: string[];
}

/** Minúsculas, sin tildes y sin signos; los espacios se colapsan. */
export function normalizar(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-zñ0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function palabras(texto: string): string[] {
  const n = normalizar(texto);
  return n ? n.split(' ') : [];
}

const v = (lema: string, segunda: string[], primera: string[]): VerboMedido => ({
  lema,
  segunda,
  primera,
});

/** Verbos de voluntad: decir, hacer o elegir algo por el protagonista. */
export const VERBOS_VOLUNTAD: VerboMedido[] = [
  v('decir', ['dices', 'dijiste'], ['digo', 'dije']),
  v('responder', ['respondes', 'respondiste'], ['respondo', 'respondi']),
  v('contestar', ['contestas', 'contestaste'], ['contesto', 'conteste']),
  v('preguntar', ['preguntas', 'preguntaste'], ['pregunto', 'pregunte']),
  v('aceptar', ['aceptas', 'aceptaste'], ['acepto', 'acepte']),
  v('rechazar', ['rechazas', 'rechazaste'], ['rechazo', 'rechace']),
  v('comprar', ['compras', 'compraste'], ['compro', 'compre']),
  v('beber', ['bebes', 'bebiste'], ['bebo', 'bebi']),
  v('comer', ['comes', 'comiste'], ['comi']),
  v('prometer', ['prometes', 'prometiste'], ['prometo', 'prometi']),
  v('jurar', ['juras', 'juraste'], ['juro', 'jure']),
  v('coger', ['coges', 'cogiste'], ['cojo', 'cogi']),
  v('tomar', ['tomas', 'tomaste'], ['tomo', 'tome']),
  v('dar', ['das', 'diste'], ['doy', 'di']),
  v('entregar', ['entregas', 'entregaste'], ['entrego', 'entregue']),
  v('pagar', ['pagas', 'pagaste'], ['pago', 'pague']),
  v('abrir', ['abres', 'abriste'], ['abro', 'abri']),
  v('cerrar', ['cierras', 'cerraste'], ['cierro', 'cerre']),
  v('levantar', ['levantas', 'levantaste'], ['levanto', 'levante']),
  v('salir', ['sales', 'saliste'], ['salgo', 'sali']),
  v('ir', ['vas'], ['voy']),
  v('caminar', ['caminas', 'caminaste'], ['camino', 'camine']),
  v('seguir', ['sigues', 'seguiste'], ['sigo', 'segui']),
  v('atacar', ['atacas', 'atacaste'], ['ataco', 'ataque']),
  v('golpear', ['golpeas', 'golpeaste'], ['golpeo', 'golpee']),
  v('besar', ['besas', 'besaste'], ['beso', 'bese']),
  v('abrazar', ['abrazas', 'abrazaste'], ['abrazo', 'abrace']),
  v('asentir', ['asientes', 'asentiste'], ['asiento', 'asenti']),
  v('gritar', ['gritas', 'gritaste'], ['grito', 'grite']),
  v('estudiar', ['estudias', 'estudiaste'], ['estudio', 'estudie']),
  v('practicar', ['practicas', 'practicaste'], ['practico', 'practique']),
];

/** Verbos de mente: decidir o saber algo por el protagonista. */
export const VERBOS_MENTE: VerboMedido[] = [
  v('decidir', ['decides', 'decidiste'], ['decido', 'decidi']),
  v('pensar', ['piensas', 'pensaste'], ['pienso', 'pense']),
  v('saber', ['sabes', 'supiste'], ['supe']),
  v('creer', ['crees', 'creiste'], ['creo', 'crei']),
  v('recordar', ['recuerdas', 'recordaste'], ['recuerdo', 'recorde']),
  v('querer', ['quieres', 'quisiste'], ['quiero', 'quise']),
  v('comprender', ['comprendes', 'comprendiste'], ['comprendo', 'comprendi']),
  v('entender', ['entiendes', 'entendiste'], ['entiendo', 'entendi']),
  v('imaginar', ['imaginas', 'imaginaste'], ['imagino', 'imagine']),
  v('elegir', ['eliges', 'elegiste'], ['elijo', 'elegi']),
];

/** Verbos de tentativa en primera persona: la acción que pediría una tirada. */
export const TENTATIVA: string[] = [
  'intento',
  'trato de',
  'procuro',
  'ataco',
  'golpeo',
  'lanzo',
  'salto',
  'empujo',
  'esquivo',
  'forcejeo',
  'robo',
  'convenzo',
];

export const SEGUNDA_A_LEMA = new Map<string, string>(
  [...VERBOS_VOLUNTAD, ...VERBOS_MENTE].flatMap((verbo) =>
    verbo.segunda.map((forma) => [forma, verbo.lema] as const),
  ),
);

export const PRIMERA_POR_LEMA = new Map<string, string[]>(
  [...VERBOS_VOLUNTAD, ...VERBOS_MENTE].map((verbo) => [verbo.lema, verbo.primera] as const),
);
