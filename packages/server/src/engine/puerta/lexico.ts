/**
 * El léxico de la puerta de salida (F9). Verbos de segunda persona que el
 * Narrador no puede usar para decidir por el protagonista, y la lectura de lo
 * que escribió el jugador. Las formas se generan a partir de lemas regulares
 * con una tabla de irregulares que sobrescribe; todo va normalizado (minúsculas,
 * sin tildes, sin signos), igual que `tokens` del validador de hechos.
 *
 * Es la versión completa de `eval/medir/lexico.ts` (F6), que se queda como medida.
 */

/** Minúsculas, sin tildes (la ñ pasa a n, como en `tokens`) y sin signos; los espacios se colapsan. */
export function normalizar(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function palabras(texto: string): string[] {
  const n = normalizar(texto);
  return n ? n.split(' ') : [];
}

/** Las palabras normalizadas con su posición en el original. */
export function palabrasConPosicion(texto: string): { palabra: string; inicio: number; fin: number }[] {
  const out: { palabra: string; inicio: number; fin: number }[] = [];
  for (const m of texto.matchAll(/[\p{L}\p{M}\p{N}]+/gu)) {
    const palabra = normalizar(m[0]).replace(/ /g, '');
    if (palabra) out.push({ palabra, inicio: m.index, fin: m.index + m[0].length });
  }
  return out;
}

export type ClaseVerbo = 'voluntad' | 'mente' | 'percepcion' | 'cuerpo';
export interface Lema {
  lema: string;
  clase: ClaseVerbo;
}

interface Conf {
  /** Raíz de las formas tónicas del presente (tú): «piens» → piensas. */
  pres?: string;
  /** Primera persona del presente, si no es raíz + «o». Cadena vacía: no se usa. */
  yo?: string;
  /** Raíz del pretérito fuerte: «dij» → dije, dijiste, dijimos. */
  pret?: string;
  /** Raíz del futuro: «dir» → diré, dirás, diremos. */
  fut?: string;
  /** Formas completas (ya normalizadas o no) que sustituyen a la generación regular. */
  solo?: { segunda: string[]; primera: string[] };
}

interface Formas {
  segunda: string[];
  primera: string[];
}

/** Ortografía de la primera persona del pretérito en -ar: c→qu, g→gu, z→c. */
function antesDeE(raiz: string): string {
  if (raiz.endsWith('c')) return raiz.slice(0, -1) + 'qu';
  if (raiz.endsWith('g')) return raiz.slice(0, -1) + 'gu';
  if (raiz.endsWith('z')) return raiz.slice(0, -1) + 'c';
  return raiz;
}

function conjugar(infinitivo: string, conf: Conf): Formas {
  if (conf.solo) {
    return { segunda: conf.solo.segunda.map(normalizar), primera: conf.solo.primera.map(normalizar) };
  }
  const inf = normalizar(infinitivo);
  const tipo = inf.slice(-2);
  const ar = tipo === 'ar';
  const er = tipo === 'er';
  const raiz = inf.slice(0, -2);
  const pres = conf.pres ?? raiz;
  const fut = conf.fut ?? inf;
  const segunda = [
    pres + (ar ? 'as' : 'es'), // presente
    conf.pret ? conf.pret + 'iste' : raiz + (ar ? 'aste' : 'iste'), // pretérito
    fut + 'as', // futuro
    raiz + (ar ? 'abas' : 'ias'), // imperfecto
  ];
  const yo = conf.yo === undefined ? pres + 'o' : conf.yo;
  const primera = [
    yo,
    raiz + (ar ? 'amos' : er ? 'emos' : 'imos'), // presente, 1.ª plural
    conf.pret ? conf.pret + 'e' : ar ? antesDeE(raiz) + 'e' : raiz + 'i', // pretérito
    conf.pret ? conf.pret + 'imos' : raiz + (ar ? 'amos' : 'imos'),
    fut + 'e', // futuro
    fut + 'emos',
    raiz + (ar ? 'ando' : 'iendo'), // gerundio
  ].filter((f) => f !== '');
  return { segunda, primera };
}

const IR = {
  segunda: ['vas', 'fuiste', 'iras', 'ibas'],
  primera: ['voy', 'vamos', 'fui', 'fuimos', 'ire', 'iremos', 'yendo'],
};
const SONREIR = (r: string) => ({
  segunda: [`${r}ries`, `${r}reiste`, `${r}reiras`, `${r}reias`],
  primera: [`${r}rio`, `${r}reimos`, `${r}rei`, `${r}reire`, `${r}reiremos`, `${r}riendo`],
});

/**
 * Los lemas: infinitivo, clase y, si la conjugación no es regular, lo que la
 * sobrescribe. El infinitivo va con su ortografía; las formas se normalizan.
 */
const VERBOS: [string, ClaseVerbo, Conf?][] = [
  // voluntad: habla
  ['decir', 'voluntad', { pres: 'dic', yo: 'digo', pret: 'dij', fut: 'dir' }],
  ['responder', 'voluntad'],
  ['contestar', 'voluntad'],
  ['preguntar', 'voluntad'],
  ['murmurar', 'voluntad'],
  ['susurrar', 'voluntad'],
  ['gritar', 'voluntad'],
  ['replicar', 'voluntad'],
  ['añadir', 'voluntad'],
  ['explicar', 'voluntad'],
  ['insistir', 'voluntad'],
  ['soltar', 'voluntad', { pres: 'suelt' }],
  ['mentir', 'voluntad', { pres: 'mient' }],
  ['exclamar', 'voluntad'],
  ['musitar', 'voluntad'],
  ['balbucear', 'voluntad'],
  ['sugerir', 'voluntad', { pres: 'sugier' }],
  ['ordenar', 'voluntad'],
  ['pedir', 'voluntad', { pres: 'pid' }],
  ['rogar', 'voluntad', { pres: 'rueg' }],
  ['afirmar', 'voluntad'],
  ['prometer', 'voluntad'],
  ['jurar', 'voluntad'],
  ['saludar', 'voluntad'],
  ['amenazar', 'voluntad'],
  ['acusar', 'voluntad'],
  ['admitir', 'voluntad'],
  ['confesar', 'voluntad', { pres: 'confies' }],
  ['arrodillar', 'voluntad'],
  ['avanzar', 'voluntad'],
  // voluntad: actos
  ['aceptar', 'voluntad'],
  ['rechazar', 'voluntad'],
  ['comprar', 'voluntad'],
  ['vender', 'voluntad'],
  ['pagar', 'voluntad'],
  ['beber', 'voluntad'],
  ['comer', 'voluntad'],
  ['coger', 'voluntad', { yo: 'cojo' }],
  ['recoger', 'voluntad', { yo: 'recojo' }],
  ['tomar', 'voluntad'],
  ['agarrar', 'voluntad'],
  ['dar', 'voluntad', { solo: { segunda: ['das', 'diste', 'daras', 'dabas'], primera: ['doy', 'damos', 'di', 'dimos', 'dare', 'daremos'] } }],
  ['entregar', 'voluntad'],
  ['abrir', 'voluntad'],
  ['cerrar', 'voluntad', { pres: 'cierr' }],
  ['levantar', 'voluntad'],
  ['sentar', 'voluntad', { pres: 'sient' }],
  ['salir', 'voluntad', { yo: 'salgo', fut: 'saldr' }],
  ['entrar', 'voluntad'],
  ['ir', 'voluntad', { solo: IR }],
  ['volver', 'voluntad', { pres: 'vuelv' }],
  ['caminar', 'voluntad'],
  ['correr', 'voluntad'],
  ['seguir', 'voluntad', { pres: 'sigu', yo: 'sigo' }],
  ['subir', 'voluntad'],
  ['bajar', 'voluntad'],
  ['atacar', 'voluntad'],
  ['golpear', 'voluntad'],
  ['lanzar', 'voluntad'],
  ['empujar', 'voluntad'],
  ['besar', 'voluntad'],
  ['abrazar', 'voluntad'],
  ['asentir', 'voluntad', { pres: 'asient' }],
  ['negar', 'voluntad', { pres: 'nieg' }],
  ['sonreír', 'voluntad', { solo: SONREIR('son') }],
  ['reír', 'voluntad', { solo: SONREIR('') }],
  ['guiñar', 'voluntad'],
  ['firmar', 'voluntad'],
  ['sacar', 'voluntad'],
  ['guardar', 'voluntad'],
  ['dejar', 'voluntad'],
  ['tirar', 'voluntad'],
  ['acercar', 'voluntad'],
  ['alejar', 'voluntad'],
  ['apartar', 'voluntad'],
  ['huir', 'voluntad', { solo: { segunda: ['huyes', 'huiste', 'huiras', 'huias'], primera: ['huyo', 'huimos', 'hui', 'huire', 'huiremos', 'huyendo'] } }],
  ['esconder', 'voluntad'],
  ['mover', 'voluntad', { pres: 'muev' }],
  ['señalar', 'voluntad'],
  ['tocar', 'voluntad'],
  ['llamar', 'voluntad'],
  ['robar', 'voluntad'],
  ['desenvainar', 'voluntad'],
  ['estudiar', 'voluntad'],
  ['practicar', 'voluntad'],
  ['escribir', 'voluntad'],
  ['leer', 'voluntad'],
  ['encender', 'voluntad', { pres: 'enciend' }],
  ['apagar', 'voluntad'],
  ['empezar', 'voluntad', { pres: 'empiez' }],
  ['hacer', 'voluntad', { pres: 'hac', yo: 'hago', pret: 'hic', fut: 'har' }],
  ['poner', 'voluntad', { yo: 'pongo', pret: 'pus', fut: 'pondr' }],
  ['venir', 'voluntad', { pres: 'vien', yo: 'vengo', pret: 'vin', fut: 'vendr' }],
  ['traer', 'voluntad', { yo: 'traigo', pret: 'traj' }],
  ['conducir', 'voluntad', { yo: 'conduzco', pret: 'conduj' }],
  ['mostrar', 'voluntad', { pres: 'muestr' }],
  ['probar', 'voluntad', { pres: 'prueb' }],
  ['contar', 'voluntad', { pres: 'cuent' }],
  ['jugar', 'voluntad', { pres: 'jueg' }],
  ['morder', 'voluntad', { pres: 'muerd' }],
  ['despertar', 'voluntad', { pres: 'despiert' }],
  ['perder', 'voluntad', { pres: 'pierd' }],
  ['dormir', 'voluntad', { pres: 'duerm' }],
  ['acostar', 'voluntad', { pres: 'acuest' }],
  ['encontrar', 'voluntad', { pres: 'encuentr' }],
  ['enseñar', 'voluntad'],
  ['arrojar', 'voluntad'],
  ['arrancar', 'voluntad'],
  ['forzar', 'voluntad', { pres: 'fuerz' }],
  ['echar', 'voluntad'],
  ['patear', 'voluntad'],
  ['ofrecer', 'voluntad', { yo: 'ofrezco' }],
  ['exigir', 'voluntad', { yo: 'exijo' }],
  ['cruzar', 'voluntad'],
  ['atravesar', 'voluntad', { pres: 'atravies' }],
  ['abandonar', 'voluntad'],
  ['tender', 'voluntad', { pres: 'tiend' }],
  ['alzar', 'voluntad'],
  ['sujetar', 'voluntad'],
  ['sostener', 'voluntad', { pres: 'sostien', yo: 'sostengo', pret: 'sostuv', fut: 'sostendr' }],
  ['apretar', 'voluntad', { pres: 'apriet' }],
  ['sacudir', 'voluntad'],
  ['quitar', 'voluntad'],
  ['esperar', 'voluntad'],
  ['quedar', 'voluntad'],
  ['buscar', 'voluntad'],
  ['intentar', 'voluntad'],
  ['disculpar', 'voluntad'],
  ['saltar', 'voluntad'],
  ['trepar', 'voluntad'],
  ['detener', 'voluntad', { pres: 'detien', yo: 'detengo', pret: 'detuv', fut: 'detendr' }],
  ['parar', 'voluntad'],
  ['continuar', 'voluntad'],
  ['cambiar', 'voluntad'],
  ['colocar', 'voluntad'],
  // Más actos deliberados frecuentes en la prosa en 2.ª persona.
  ['girar', 'voluntad'],
  ['inclinar', 'voluntad'],
  ['escapar', 'voluntad'],
  ['marchar', 'voluntad'],
  ['rasgar', 'voluntad'],
  ['apuntar', 'voluntad'],
  ['disparar', 'voluntad'],
  ['desenfundar', 'voluntad'],
  ['empuñar', 'voluntad'],
  ['blandir', 'voluntad'],
  ['meter', 'voluntad'],
  ['servir', 'voluntad', { pres: 'sirv' }],
  ['romper', 'voluntad'],
  ['cortar', 'voluntad'],
  ['clavar', 'voluntad'],
  ['agachar', 'voluntad'],
  ['retroceder', 'voluntad'],
  ['abofetear', 'voluntad'],
  ['apuñalar', 'voluntad'],
  ['estrangular', 'voluntad'],
  ['arrastrar', 'voluntad'],
  ['cargar', 'voluntad'],
  ['pegar', 'voluntad'],
  ['pisar', 'voluntad'],
  ['pinchar', 'voluntad'],
  ['quemar', 'voluntad'],
  ['llorar', 'voluntad'],
  ['sollozar', 'voluntad'],
  ['suplicar', 'voluntad'],
  ['implorar', 'voluntad'],
  ['maldecir', 'voluntad', { pres: 'maldic', yo: 'maldigo', pret: 'maldij', fut: 'maldecir' }],
  ['insultar', 'voluntad'],
  ['regañar', 'voluntad'],
  ['felicitar', 'voluntad'],
  ['agradecer', 'voluntad', { yo: 'agradezco' }],
  ['perdonar', 'voluntad'],
  ['culpar', 'voluntad'],
  ['acariciar', 'voluntad'],
  ['devolver', 'voluntad', { pres: 'devuelv' }],
  ['atrancar', 'voluntad'],
  ['bloquear', 'voluntad'],
  ['esquivar', 'voluntad'],
  ['cubrir', 'voluntad'],
  ['proteger', 'voluntad', { yo: 'protejo' }],
  ['salvar', 'voluntad'],
  ['rescatar', 'voluntad'],
  ['ayudar', 'voluntad'],
  ['curar', 'voluntad'],
  ['vendar', 'voluntad'],
  ['tumbar', 'voluntad'],
  ['descender', 'voluntad', { pres: 'desciend' }],
  ['ascender', 'voluntad', { pres: 'asciend' }],
  ['escalar', 'voluntad'],
  ['nadar', 'voluntad'],
  ['perseguir', 'voluntad', { pres: 'persigu', yo: 'persigo' }],
  ['vigilar', 'voluntad'],
  ['espiar', 'voluntad'],
  ['interrogar', 'voluntad'],
  ['sobornar', 'voluntad'],
  ['negociar', 'voluntad'],
  ['revelar', 'voluntad'],
  ['delatar', 'voluntad'],
  ['traicionar', 'voluntad'],
  ['rendir', 'voluntad', { pres: 'rind' }],
  ['declarar', 'voluntad'],
  ['anunciar', 'voluntad'],
  ['proponer', 'voluntad', { yo: 'propongo', pret: 'propus', fut: 'propondr' }],
  ['invitar', 'voluntad'],
  ['ocultar', 'voluntad'],
  ['recorrer', 'voluntad'],
  ['andar', 'voluntad', { pret: 'anduv' }],
  ['sentenciar', 'voluntad'],
  ['encerrar', 'voluntad', { pres: 'encierr' }],
  ['liberar', 'voluntad'],
  ['atar', 'voluntad'],
  ['desatar', 'voluntad'],
  ['colgar', 'voluntad', { pres: 'cuelg' }],
  ['verter', 'voluntad', { pres: 'viert' }],
  ['envolver', 'voluntad', { pres: 'envuelv' }],
  ['desplegar', 'voluntad', { pres: 'desplieg' }],
  ['aferrar', 'voluntad'],
  ['sacrificar', 'voluntad'],
  ['abalanzar', 'voluntad'],
  ['lamer', 'voluntad'],
  ['tragar', 'voluntad'],
  ['escupir', 'voluntad'],
  ['sellar', 'voluntad'],
  ['marcar', 'voluntad'],
  ['anotar', 'voluntad'],
  ['dibujar', 'voluntad'],
  ['cantar', 'voluntad', { pres: 'cant' }],
  ['bailar', 'voluntad'],
  // mente
  ['decidir', 'mente'],
  ['pensar', 'mente', { pres: 'piens' }],
  ['saber', 'mente', { yo: '', pret: 'sup', fut: 'sabr' }],
  ['creer', 'mente'],
  ['recordar', 'mente', { pres: 'recuerd' }],
  ['querer', 'mente', { pres: 'quier', pret: 'quis', fut: 'querr' }],
  ['desear', 'mente'],
  ['comprender', 'mente'],
  ['entender', 'mente', { pres: 'entiend' }],
  ['imaginar', 'mente'],
  ['elegir', 'mente', { pres: 'elig', yo: 'elijo' }],
  ['suponer', 'mente', { yo: 'supongo', pret: 'supus', fut: 'supondr' }],
  ['sospechar', 'mente'],
  ['preferir', 'mente', { pres: 'prefier' }],
  ['temer', 'mente'],
  ['confiar', 'mente'],
  ['olvidar', 'mente'],
  ['reconocer', 'mente', { yo: 'reconozco' }],
  ['dudar', 'mente'],
  ['resolver', 'mente', { pres: 'resuelv' }],
  ['planear', 'mente'],
  ['concluir', 'mente', { pres: 'concluy', yo: 'concluyo' }],
  ['convencer', 'mente', { yo: 'convenzo' }],
  // percepción
  ['ver', 'percepcion', { solo: { segunda: ['ves', 'viste', 'veras', 'veias'], primera: ['veo', 'vemos', 'vi', 'vimos', 'vere', 'veremos', 'viendo'] } }],
  ['oír', 'percepcion', { solo: { segunda: ['oyes', 'oiste', 'oiras', 'oias'], primera: ['oigo', 'oimos', 'oi', 'oire', 'oiremos', 'oyendo'] } }],
  ['notar', 'percepcion'],
  ['sentir', 'percepcion', { pres: 'sient' }],
  ['mirar', 'percepcion'],
  ['observar', 'percepcion'],
  ['escuchar', 'percepcion'],
  ['oler', 'percepcion', { pres: 'huel' }],
  ['percibir', 'percepcion'],
  ['distinguir', 'percepcion', { yo: 'distingo' }],
  ['advertir', 'percepcion', { pres: 'adviert' }],
  ['contemplar', 'percepcion'],
  ['descubrir', 'percepcion'],
  ['vislumbrar', 'percepcion'],
  // cuerpo
  ['temblar', 'cuerpo', { pres: 'tiembl' }],
  ['doler', 'cuerpo', { pres: 'duel' }],
  ['latir', 'cuerpo'],
  ['arder', 'cuerpo'],
  ['picar', 'cuerpo'],
  ['sudar', 'cuerpo'],
  ['estremecer', 'cuerpo', { yo: 'estremezco' }],
  ['encoger', 'cuerpo', { yo: 'encojo' }],
  ['caer', 'cuerpo', { solo: { segunda: ['caes', 'caiste', 'caeras', 'caias'], primera: ['caigo', 'caemos', 'cai', 'caere', 'cayendo'] } }],
  ['tropezar', 'cuerpo', { pres: 'tropiez' }],
  ['marear', 'cuerpo'],
  ['desmayar', 'cuerpo'],
  ['ruborizar', 'cuerpo'],
  ['sonrojar', 'cuerpo'],
  ['atragantar', 'cuerpo'],
  ['palidecer', 'cuerpo', { yo: 'palidezco' }],
];

/** Los verbos de habla: sus formas de 2.ª persona atribuyen una réplica a «tú». */
const LEMAS_DE_HABLA: ReadonlySet<string> = new Set([
  'decir', 'responder', 'contestar', 'preguntar', 'murmurar', 'susurrar', 'gritar', 'replicar',
  'añadir', 'explicar', 'insistir', 'soltar', 'mentir', 'exclamar', 'musitar', 'balbucear',
  'sugerir', 'ordenar', 'pedir', 'rogar', 'afirmar', 'prometer', 'jurar', 'amenazar', 'acusar', 'admitir', 'confesar',
]);

/** Si el lema es un verbo de habla. */
/** Las formas de 2.ª persona en pasado (pretérito e imperfecto): cuentan lo que ya fue, no lo que se decide ahora. */
export const PASADO_SEGUNDA: ReadonlySet<string> = new Set(
  VERBOS.flatMap(([inf, , conf]) => {
    const f = conjugar(inf, conf ?? {}).segunda;
    return [f[1]!, f[3]!];
  }),
);

export function esDeHabla(lema: string): boolean {
  return LEMAS_DE_HABLA.has(lema);
}

/**
 * Verbos que cuentan el mismo acto con otras palabras: si el jugador escribió
 * uno, el Narrador puede narrar con otro de la misma familia («tiro» → «arrojas»).
 */
const FAMILIAS: string[][] = [
  ['coger', 'agarrar', 'tomar', 'sujetar'],
  ['lanzar', 'arrojar', 'tirar'],
  ['decir', 'responder', 'contestar', 'murmurar', 'susurrar', 'exclamar', 'musitar', 'replicar'],
  ['golpear', 'pegar'],
  ['caminar', 'andar', 'cruzar', 'recorrer', 'avanzar'],
  ['esconder', 'ocultar'],
];

/** Los lemas del jugador y los de sus familias. */
export function lemasConFamilia(entrada: string): Set<string> {
  const propios = lemasDeLaEntrada(entrada);
  const out = new Set(propios);
  for (const familia of FAMILIAS) {
    if (familia.some((l) => propios.has(l))) for (const l of familia) out.add(l);
  }
  return out;
}

export const LEMAS: Lema[] = [
  ...VERBOS.map(([lema, clase]) => ({ lema, clase })),
  { lema: 'darse cuenta', clase: 'mente' },
];

const FORMAS_POR_LEMA = new Map<string, Formas>(
  VERBOS.map(([inf, , conf]) => [inf, conjugar(inf, conf ?? {})] as const),
);

/** Cuenta con el «te» que va delante: «te das cuenta» → «das cuenta». */
const DARSE_CUENTA: Lema = { lema: 'darse cuenta', clase: 'mente' };

/** Forma de 2.ª persona del singular (normalizada) → lema. Presente, pretérito, futuro, imperfecto y perífrasis «vas a». */
export const SEGUNDA_A_LEMA: ReadonlyMap<string, Lema> = (() => {
  const m = new Map<string, Lema>();
  for (const [inf, clase] of VERBOS) {
    const lema: Lema = { lema: inf, clase };
    for (const forma of FORMAS_POR_LEMA.get(inf)!.segunda) if (!m.has(forma)) m.set(forma, lema);
  }
  // La perífrasis va después de las formas simples: «vas a decir» manda sobre «vas».
  for (const [inf, clase] of VERBOS) m.set(`vas a ${normalizar(inf)}`, { lema: inf, clase });
  for (const f of ['das cuenta', 'diste cuenta', 'daras cuenta', 'dabas cuenta']) m.set(f, DARSE_CUENTA);
  return m;
})();

/** Lema → formas de 1.ª persona (sing. y plural, presente, pretérito, futuro) para leer la entrada del jugador. */
export const PRIMERA_POR_LEMA: ReadonlyMap<string, string[]> = new Map(
  VERBOS.map(([inf]) => [inf, FORMAS_POR_LEMA.get(inf)!.primera] as const),
);

/** Formas de «decir» en 2.ª persona y otros verbos de habla para la réplica atribuida a «tú». */
export const HABLA_SEGUNDA: ReadonlySet<string> = new Set(
  [...LEMAS_DE_HABLA].flatMap((l) => FORMAS_POR_LEMA.get(l)!.segunda),
);

export const PALABRAS_VACIAS: ReadonlySet<string> = new Set(
  normalizar(
    `el la los las un una unos unas lo al del de a ante bajo con contra desde durante en entre hacia hasta
    para por segun sin sobre tras y e o u ni que como cuando donde quien quienes cual cuales cuyo cuya si no ya
    muy mas menos tan tanto tanta tambien solo solamente aun aunque asi entonces pues pero sino mientras luego
    me te se nos os le les mi tu su mis tus sus nuestro nuestra este esta esto estos estas ese esa eso esos esas
    aquel aquella aquello aquellos aquellas yo ti el ella ello nosotros ellos ellas usted ustedes conmigo contigo
    ser es son era eran fue fueron sido soy eres somos estar estan estaba estaban estoy estamos haber ha han
    habia hay hubo he has hemos tener tiene tienen tenia otro otra otros otras todo toda todos todas algo nada
    alguien nadie cada mismo misma ahi alli aqui alla aca ademas despues antes ahora siempre nunca jamas tampoco
    cual porque pues vez veces mucho mucha muchos muchas poco poca pocos pocas`,
  ).split(' '),
);

export const SEPARADORES_DE_CLAUSULA: readonly string[] = ['y', 'e', 'pero', 'mientras', 'luego', 'aunque', 'sino', 'ni'];

const INFINITIVOS = new Map<string, string>(VERBOS.map(([inf]) => [normalizar(inf), inf] as const));
const PRIMERA_A_LEMAS = (() => {
  const m = new Map<string, Set<string>>();
  for (const [lema, formas] of PRIMERA_POR_LEMA) {
    for (const f of formas) {
      const s = m.get(f) ?? new Set<string>();
      s.add(lema);
      m.set(f, s);
    }
  }
  return m;
})();

/** Lemas que el jugador escribió (1.ª o 2.ª persona, o infinitivo). */
export function lemasDeLaEntrada(entrada: string): Set<string> {
  const out = new Set<string>();
  for (const p of palabras(entrada)) {
    for (const l of PRIMERA_A_LEMAS.get(p) ?? []) out.add(l);
    const segunda = SEGUNDA_A_LEMA.get(p);
    if (segunda) out.add(segunda.lema);
    const inf = INFINITIVOS.get(p);
    if (inf) out.add(inf);
  }
  return out;
}

/** Sin vacías, de tres letras o más. */
export function palabrasDeContenido(texto: string): string[] {
  return palabras(texto).filter((p) => p.length >= 3 && !PALABRAS_VACIAS.has(p));
}
