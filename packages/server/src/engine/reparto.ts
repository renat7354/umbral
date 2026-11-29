/**
 * El reparto (F8b).
 *
 * Cuando el Director pide un personaje con un papel, esta llamada elige a
 * alguien del elenco que encaje (`existenteId`) o inventa uno dentro de la
 * biblia (`nuevo`). El modelo propone QUÉ; el motor comprueba lo que importa:
 * `elegirExistente` y `validarPersonajeNuevo` son puras y no se fían de nada.
 */

import { randomBytes } from 'node:crypto';
import { z } from 'zod';
import { JUGADOR, type Personaje, type Rasgo, type SituacionPersonaje } from '@umbral/shared';
import { USO_CERO, type EtiquetaLlamada, type ProveedorModelo, type Uso } from '../llm/provider.js';
import { normalizar, tokens } from './memoria/validar-hechos.js';
import { naturalezaRomantica } from './menores.js';
import { formasDelNombre, type PersonajeNombrable } from './nombres.js';
import { INSTRUCCIONES_REPARTO, SISTEMA_REPARTO, mensajeReparto } from './prompts/reparto.js';

/*
 * Todos los campos obligatorios dentro de cada objeto: un campo opcional, el
 * modelo lo omite casi siempre. Es la forma medida que cabe en la gramática.
 */
export const RepartoEsquema = z.object({
  eleccion: z.object({
    existenteId: z.string().nullable(),
    nuevo: z
      .object({
        nombre: z.string(),
        epiteto: z.string(),
        edad: z.number().int().nullable(),
        papel: z.string(),
        resena: z.string(),
        expediente: z.string(),
        rasgos: z.array(z.string()),
        anclaVisual: z.string(),
        afiliacion: z.string(),
      })
      .nullable(),
    motivo: z.string(),
    /**
     * Si el papel implica romance, cortejo o deseo. El muro estructural de
     * menores: con `true`, el elegido tiene que ser mayor de edad seguro,
     * igual que la marca `romantico` de los rumores. La red de palabras va aparte.
     */
    papelRomantico: z.boolean(),
  }),
});

export type EleccionReparto = z.infer<typeof RepartoEsquema>['eleccion'];
export type PersonajeNuevoPropuesto = NonNullable<EleccionReparto['nuevo']>;

export interface ContextoReparto {
  /** La biblia nunca viaja al jugador: solo a esta llamada. */
  mundo: { nombre: string; premisa: string; biblia: string; tono: string };
  papel: string;
  motivo: 'escena' | 'mundo' | 'jugador';
  escena: { titulo: string; lugar: string; proposito: string };
  /** Reseñas, nunca expedientes. */
  elenco: { id: string; nombre: string; resena: string; situacion: SituacionPersonaje; enEscena: boolean }[];
  /** Una línea con la regla de menores del mundo. */
  menoresDelMundo: string;
  /** Los epítetos del mundo y de la partida: el nuevo tiene que ser distinto. */
  epitetosOcupados: string[];
}

/** Nunca lanza: si el reparto falla, el turno sigue sin personaje nuevo. */
export async function repartir(
  proveedor: ProveedorModelo,
  contexto: ContextoReparto,
  etiqueta: EtiquetaLlamada,
): Promise<{ eleccion: EleccionReparto | null; uso: Uso }> {
  try {
    const { valor, uso } = await proveedor.generarJson({
      sistema: SISTEMA_REPARTO,
      usuario: mensajeReparto(contexto),
      esquema: RepartoEsquema,
      bloqueCacheado: INSTRUCCIONES_REPARTO,
      maxTokens: 3000,
      etiqueta: { ...etiqueta, paso: 'reparto' },
    });
    return { eleccion: valor.eleccion, uso };
  } catch (error) {
    console.error('[reparto] falló y el turno sigue sin personaje:', error instanceof Error ? error.message : error);
    return { eleccion: null, uso: USO_CERO };
  }
}

/** El id elegido si es del elenco, no está en escena y no está retirado; si no, null. */
export function elegirExistente(existenteId: string | null, elenco: ContextoReparto['elenco']): string | null {
  if (existenteId === null) return null;
  const p = elenco.find((e) => e.id === existenteId);
  if (!p || p.enEscena || p.situacion === 'retirado') return null;
  return p.id;
}

/** Lo que el motor da por bueno: listo para `crearPersonajeDePartida`. */
export type PersonajeNuevoValido = Omit<Personaje, 'historiaId'> & {
  situacion: 'despierto';
  expediente: string;
  papel: string;
  afiliacion: string;
};

export interface ContextoValidacion {
  /** Todos los que ya tienen nombre en la partida: los del mundo y los de esta partida. */
  nombrables: PersonajeNombrable[];
  /** Los epítetos del mundo y de la partida. */
  epitetos: string[];
  mundoId: string;
  /**
   * La biblia, la premisa y las reseñas: una palabra que aparece aquí en
   * minúscula es palabra común, y un nombre así se velaría en toda la prosa.
   */
  textoComun: string;
  /** Solo para las pruebas: ocho caracteres hexadecimales. */
  hex?: () => string;
}

/** La mayoría de edad. Ningún mundo declara otra en sus datos ni en `menores.ts`. */
export const MAYORIA_DE_EDAD = 18;

/**
 * Mundos donde un estudiante es menor siempre, diga lo que diga el modelo
 * de su edad (CLAUDE.md: en U.A. los estudiantes son menores).
 */
export const MUNDOS_ESTUDIANTES_MENORES: ReadonlySet<string> = new Set(['ua-el-asiento-vacio']);
const PALABRAS_DE_ESTUDIANTE: ReadonlySet<string> = new Set([
  'estudiante', 'estudiantes', 'alumno', 'alumna', 'alumnos', 'alumnas',
  // «compañero/compañera de clase» queda cubierto por «clase».
  'clase', 'clases', 'curso', 'cursos',
]);

/**
 * Palabras de papel romántico que la red de `menores.ts` no tiene. Solo para
 * los papeles del reparto: no toca `RED_ROMANTICA`, que usan los rumores y los
 * vínculos. Normalizadas, como las palabras de `tokens`.
 */
const PALABRAS_DE_PAPEL_ROMANTICO: ReadonlySet<string> = new Set([
  'pretendiente', 'pretendientes',
  'cortejar', 'corteja', 'cortejan', 'cortejaba', 'cortejando', 'cortejado', 'cortejada', 'cortejo', 'cortejos',
  'seducir', 'seduce', 'seducen', 'seducia', 'seduciendo', 'seducido', 'seducida', 'seduccion',
  'seductor', 'seductora', 'seductores', 'seductoras',
  'ligue', 'ligues', 'amante', 'amantes',
  'galan', 'galanes', 'flirteo', 'flirtear', 'flirtea', 'coqueteo', 'coquetear', 'coquetea',
  'amor', 'amores', 'amado', 'amada', 'amados', 'amadas',
  'esposo', 'esposa', 'esposos', 'esposas', 'marido', 'maridos',
  'novias', 'novios', 'prometidos', 'prometidas',
]);

/**
 * Expresiones de papel romántico, sobre el texto normalizado (minúsculas, sin
 * tildes, palabras separadas por un espacio). «Prometido» solo cuenta como
 * pareja; «enamorar» y sus formas, «le gusta» y «le atrae» van por frase para
 * no cazar «ha prometido vengar…» ni «atrae la atención».
 */
const EXPRESIONES_DE_PAPEL_ROMANTICO: readonly RegExp[] = [
  /\benamor[a-z]*/,
  /\ble gustan?\b/,
  /\b(?:le atrae|le atraiga)\b/,
  /\buna cita\b/,
  /\bcita romantica\b/,
  /\bsu prometid[oa]\b/,
  /\bel prometido de\b/,
  /\bla prometida de\b/,
];

/** La red de `menores.ts` o la lista de papeles: la palabra que hace romántico un papel, o null. */
export function romanceEnPapel(texto: string): string | null {
  const enLaRed = naturalezaRomantica(texto);
  if (enLaRed !== null) return enLaRed;
  const palabra = tokens(texto).find((t) => PALABRAS_DE_PAPEL_ROMANTICO.has(t.palabra))?.palabra;
  if (palabra) return palabra;
  const normal = normalizar(texto);
  for (const re of EXPRESIONES_DE_PAPEL_ROMANTICO) {
    const m = re.exec(normal);
    if (m) return m[0];
  }
  return null;
}

const RASGO_BASE = 5;
const MAX_RASGOS = 4;
const TIENE_CIFRAS = /\p{Nd}/u;

function edadValida(edad: number | null): number | null {
  if (edad === null || !Number.isInteger(edad) || edad < 0 || edad > 150) return null;
  return edad;
}

/** Nombres de clase como «1-A» o «2 B». */
const NOMBRE_DE_CLASE = /(?<![\p{L}\p{N}])\d\s*-?\s*[A-Za-z](?![\p{L}\p{N}])/u;

function esEstudiante(nuevo: PersonajeNuevoPropuesto): boolean {
  const texto = `${nuevo.papel} ${nuevo.resena} ${nuevo.epiteto} ${nuevo.afiliacion} ${nuevo.expediente}`;
  return tokens(texto).some((t) => PALABRAS_DE_ESTUDIANTE.has(t.palabra)) || NOMBRE_DE_CLASE.test(texto);
}

function contieneForma(texto: string, forma: string[]): boolean {
  const ps = tokens(texto).map((t) => t.palabra);
  for (let i = 0; i + forma.length <= ps.length; i++) {
    if (forma.every((w, k) => ps[i + k] === w)) return true;
  }
  return false;
}

/**
 * Nombres que también son palabras corrientes en español. Mientras el
 * personaje no se presenta, el velo cambiaría cada «clara» o «luz» de la prosa
 * por su epíteto. En forma normalizada, como las palabras de `tokens`.
 */
const NOMBRES_QUE_SON_PALABRAS: ReadonlySet<string> = new Set([
  'clara', 'luz', 'rosa', 'paz', 'blanca', 'amparo', 'dolores', 'esperanza', 'victoria',
  'mar', 'sol', 'sierra', 'monte', 'leal',
]);

/** Las palabras que el texto usa en minúscula: palabras comunes, no nombres. */
function palabrasEnMinuscula(texto: string): Set<string> {
  const out = new Set<string>();
  for (const t of tokens(texto)) {
    const primera = texto[t.inicio] ?? '';
    if (primera !== primera.toUpperCase() && primera === primera.toLowerCase()) out.add(t.palabra);
  }
  return out;
}

const INTENTOS_DE_ID = 20;

function nuevoId(ocupados: ReadonlySet<string>, hex: () => string): string {
  for (let i = 0; i < INTENTOS_DE_ID; i++) {
    const id = `pp-${hex()}`;
    if (!ocupados.has(id)) return id;
  }
  throw new Error(`No se encontró un id libre para el personaje nuevo tras ${INTENTOS_DE_ID} intentos`);
}

/**
 * Las reglas del motor sobre el personaje que propone el modelo: nombre y
 * epíteto únicos, la edad (lo desconocido cuenta como menor), sin cifras en
 * lo público y un id opaco que nunca deja ver el nombre.
 */
export function validarPersonajeNuevo(
  nuevo: PersonajeNuevoPropuesto,
  ctx: ContextoValidacion,
): { personaje: PersonajeNuevoValido | null; descartes: string[] } {
  const descartes: string[] = [];
  const descartar = (motivo: string) => ({ personaje: null, descartes: [...descartes, motivo] });

  const nombre = nuevo.nombre.trim();
  if (normalizar(nombre) === '') return descartar('Personaje nuevo descartado: sin nombre');

  const propio: PersonajeNombrable = {
    id: '', nombre, alias: [], epiteto: '', nombreEsPalabra: false, conocidoDesdeElInicio: false,
  };
  const formas = formasDelNombre(propio);
  const claves = new Set(formas.map((f) => f.join(' ')));
  for (const otro of ctx.nombrables) {
    const choque = formasDelNombre(otro).find((f) => claves.has(f.join(' ')));
    if (choque) {
      return descartar(`Personaje nuevo descartado: el nombre «${nombre}» choca con «${otro.nombre}» («${choque.join(' ')}»)`);
    }
  }
  // Ninguna forma de una sola palabra puede ser palabra común.
  const comunes = palabrasEnMinuscula(ctx.textoComun);
  const comun = formas.find((f) => f.length === 1 && (NOMBRES_QUE_SON_PALABRAS.has(f[0]!) || comunes.has(f[0]!)));
  if (comun) {
    return descartar(`Personaje nuevo descartado: «${comun[0]}», del nombre «${nombre}», es una palabra común`);
  }

  const epiteto = nuevo.epiteto.trim();
  const epitetoNormal = normalizar(epiteto);
  if (epitetoNormal === '') return descartar(`Personaje nuevo descartado: «${nombre}» sin epíteto`);
  if (ctx.epitetos.some((e) => normalizar(e) === epitetoNormal)) {
    return descartar(`Personaje nuevo descartado: el epíteto «${epiteto}» ya es de otro`);
  }
  if (formas.some((f) => contieneForma(epiteto, f))) {
    return descartar(`Personaje nuevo descartado: el epíteto «${epiteto}» contiene su nombre`);
  }

  const resena = nuevo.resena.trim();
  if (resena === '') return descartar(`Personaje nuevo descartado: «${nombre}» sin reseña`);
  const expediente = nuevo.expediente.trim();
  if (expediente === '') return descartar(`Personaje nuevo descartado: «${nombre}» sin expediente`);

  const rasgos: Rasgo[] = [];
  for (const r of nuevo.rasgos) {
    const n = r.trim();
    if (n === '') continue;
    if (TIENE_CIFRAS.test(n)) {
      descartes.push(`Rasgo «${n}» descartado: lleva cifras`);
      continue;
    }
    if (rasgos.length >= MAX_RASGOS || rasgos.some((x) => normalizar(x.nombre) === normalizar(n))) continue;
    rasgos.push({ nombre: n, base: RASGO_BASE, actual: RASGO_BASE, estado: 'estable', nota: null, turnoGrieta: null });
  }

  // Lo desconocido cuenta como menor; en U.A., un estudiante es menor siempre.
  const edad = edadValida(nuevo.edad);
  const menor =
    edad === null ||
    edad < MAYORIA_DE_EDAD ||
    (MUNDOS_ESTUDIANTES_MENORES.has(ctx.mundoId) && esEstudiante(nuevo));

  // Nada romántico con un menor: la misma red de palabras de `menores.ts`.
  if (menor) {
    // Los rasgos y el ancla también: todo lo que el modelo escribió de él.
    const enLaRed = romanceEnPapel(
      `${nuevo.papel} ${resena} ${epiteto} ${expediente} ${nuevo.rasgos.join(' ')} ${nuevo.anclaVisual}`,
    );
    if (enLaRed) {
      return descartar(`Personaje nuevo descartado: «${nombre}» es menor y su papel es romántico («${enLaRed}»)`);
    }
  }

  const ocupados = new Set(ctx.nombrables.map((p) => p.id));
  const id = nuevoId(ocupados, ctx.hex ?? (() => randomBytes(4).toString('hex')));

  return {
    personaje: {
      id,
      mundoId: ctx.mundoId,
      nombre,
      resena,
      expediente,
      situacion: 'despierto',
      rasgos,
      anclaVisual: nuevo.anclaVisual.trim() || null,
      fijos: {
        menor,
        edad,
        alias: [],
        rasgos: [],
        parentescos: [],
        sinParentesco: [],
        epiteto,
        nombreEsPalabra: false,
        conocidoDesdeElInicio: false,
      },
      papel: nuevo.papel.trim(),
      afiliacion: nuevo.afiliacion.trim(),
    },
    descartes,
  };
}

/** Lo que necesita la guardia de menores para un existente. */
export interface GuardiaReparto {
  /** El papel que pidió el Director. */
  papel: string;
  /**
   * Los ids del elenco que son menores, con la regla de `menores.ts`
   * (`esMenor`: lo desconocido cuenta como menor). Lo calcula quien llama.
   */
  menores: ReadonlySet<string>;
}

/**
 * Por qué el papel del Director es romántico: la palabra de la red o la marca
 * `papelRomantico` del reparto. Null si no lo es.
 */
function romanceDelPapel(eleccion: EleccionReparto, guardia: GuardiaReparto): string | null {
  return romanceEnPapel(guardia.papel) ?? (eleccion.papelRomantico ? 'marca papelRomantico' : null);
}

/**
 * Por qué un texto romántico apunta a un menor: el protagonista es menor
 * (entonces todo romance le roza) o el texto nombra a un menor con alguna
 * forma de su nombre. Null si no apunta a ninguno.
 */
function haciaUnMenor(texto: string, ctx: ContextoValidacion, menores: ReadonlySet<string>): string | null {
  if (menores.has(JUGADOR)) return 'el protagonista es menor';
  for (const p of ctx.nombrables) {
    if (p.id === JUGADOR || !menores.has(p.id)) continue;
    const forma = formasDelNombre(p).find((f) => contieneForma(texto, f));
    if (forma) return `nombra a un menor («${forma.join(' ')}», ${p.id})`;
    // El epíteto entero también señala al menor («la chica del pupitre»).
    const epiteto = normalizar(p.epiteto);
    if (epiteto !== '' && contieneForma(texto, epiteto.split(' '))) {
      return `nombra a un menor (por su epíteto «${epiteto}», ${p.id})`;
    }
  }
  return null;
}

/**
 * La elección del modelo, resuelta por el motor. Un `existenteId` válido gana
 * y se ignora `nuevo`; si no vale, se valida `nuevo`; si nada vale, los dos null.
 * Con un papel romántico (por la red o por la marca), el elegido tiene que ser
 * mayor de edad seguro: un existente menor se descarta y se intenta `nuevo`; un
 * nuevo que no es mayor seguro (`menor !== false`) se descarta también.
 * Y un papel romántico hacia un menor (el protagonista menor, o un menor
 * nombrado en el papel) no se reparte a nadie, ni a un adulto.
 */
export function resolverEleccion(
  eleccion: EleccionReparto,
  elenco: ContextoReparto['elenco'],
  ctx: ContextoValidacion,
  guardia: GuardiaReparto,
): { existenteId: string | null; personaje: PersonajeNuevoValido | null; descartes: string[] } {
  const descartes: string[] = [];
  const romance = romanceDelPapel(eleccion, guardia);
  const menorDelPapel = romance !== null ? haciaUnMenor(guardia.papel, ctx, guardia.menores) : null;
  if (menorDelPapel !== null) {
    return {
      existenteId: null,
      personaje: null,
      descartes: [`Papel descartado: es romántico («${romance}») y ${menorDelPapel}`],
    };
  }
  const existenteId = elegirExistente(eleccion.existenteId, elenco);
  const existenteMenor = existenteId !== null && guardia.menores.has(existenteId);
  if (existenteId !== null && !(existenteMenor && romance !== null)) return { existenteId, personaje: null, descartes };
  if (existenteId !== null) {
    descartes.push(`Existente «${existenteId}» descartado: es menor y el papel es romántico («${romance}»)`);
  } else if (eleccion.existenteId !== null) {
    descartes.push(`Existente «${eleccion.existenteId}» descartado: no está en el elenco, ya está en escena o está retirado`);
  }
  if (eleccion.nuevo === null) return { existenteId: null, personaje: null, descartes };
  const r = validarPersonajeNuevo(eleccion.nuevo, ctx);
  // Lo desconocido cuenta como menor: solo un mayor seguro se lleva un papel romántico.
  if (r.personaje && romance !== null && r.personaje.fijos.menor !== false) {
    return {
      existenteId: null,
      personaje: null,
      descartes: [
        ...descartes,
        ...r.descartes,
        `Personaje nuevo descartado: «${r.personaje.nombre}» cuenta como menor (sin edad o menor de edad) y el papel es romántico («${romance}»)`,
      ],
    };
  }
  // Lo que el reparto escribió del nuevo tampoco puede ser romance hacia un menor.
  if (r.personaje) {
    const propio =
      `${r.personaje.papel} ${r.personaje.resena} ${r.personaje.expediente} ${r.personaje.fijos.epiteto} ` +
      `${r.personaje.rasgos.map((x) => x.nombre).join(' ')} ${r.personaje.anclaVisual ?? ''}`;
    const enLaRed = romanceEnPapel(propio);
    const hacia = enLaRed !== null ? haciaUnMenor(propio, ctx, guardia.menores) : null;
    if (hacia !== null) {
      return {
        existenteId: null,
        personaje: null,
        descartes: [
          ...descartes,
          ...r.descartes,
          `Personaje nuevo descartado: «${r.personaje.nombre}» tiene un papel romántico («${enLaRed}») y ${hacia}`,
        ],
      };
    }
  }
  return { existenteId: null, personaje: r.personaje, descartes: [...descartes, ...r.descartes] };
}
