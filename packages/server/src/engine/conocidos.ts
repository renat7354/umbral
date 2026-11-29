/**
 * Lo que el protagonista conoce, aplicado a los textos. Puro: recibe los
 * personajes y quién está presentado, y devuelve textos y objetos velados.
 * Se usa en las fronteras (mensajes a los modelos que escriben texto visible,
 * respuestas de la API y eventos del stream); dentro del motor todo usa el
 * nombre canónico.
 */

import { createHash } from 'node:crypto';
import { JUGADOR } from '@umbral/shared';
import { indiceDeFormas, inicioDeFrase, tramosDeNombres, type PersonajeNombrable } from './nombres.js';

export function esVisible(p: PersonajeNombrable, conocidos: ReadonlySet<string>): boolean {
  return p.conocidoDesdeElInicio || conocidos.has(p.id);
}

export function nombreVisible(p: PersonajeNombrable, conocidos: ReadonlySet<string>): string {
  return esVisible(p, conocidos) ? p.nombre : p.epiteto;
}

export function ocultosDe(personajes: PersonajeNombrable[], conocidos: ReadonlySet<string>): PersonajeNombrable[] {
  return personajes.filter((p) => !esVisible(p, conocidos));
}

const MARCA = /\{p:([a-z0-9_-]+)\}/g;

function mayuscula(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/**
 * Sustituye `texto.slice(inicio, fin)` por `epiteto`, con «a el» → «al» y
 * «de el» → «del», y mayúscula si empieza frase.
 */
function sustituir(texto: string, inicio: number, fin: number, epiteto: string): string {
  let desde = inicio;
  let reemplazo = epiteto;
  const previa = /(^|[^\p{L}])(a|de)[ \t]+$/iu.exec(texto.slice(0, inicio));
  if (previa && /^el\s/i.test(epiteto)) {
    desde = inicio - previa[0].length + previa[1]!.length;
    const prep = previa[2]!;
    const contraida = prep.toLowerCase() === 'a' ? 'al' : 'del';
    const conCaso = prep[0] === prep[0]!.toUpperCase() ? mayuscula(contraida) : contraida;
    reemplazo = `${conCaso}${epiteto.slice(2)}`;
  } else if (inicioDeFrase(texto, inicio)) {
    reemplazo = mayuscula(epiteto);
  }
  return texto.slice(0, desde) + reemplazo + texto.slice(fin);
}

/**
 * Cambia los nombres de los ocultos por su epíteto. Los `visibles` solo sirven
 * para que un nombre más largo suyo («Ana Gómez») gane a uno corto de un oculto
 * («Ana»): sus tramos se calculan juntos y no se tocan.
 */
export function velarNombres(
  texto: string,
  ocultos: PersonajeNombrable[],
  visibles: PersonajeNombrable[] = [],
): string {
  if (ocultos.length === 0) return texto;
  return velador(ocultos, visibles)(texto);
}

/** Prepara el velado una vez (el índice de formas incluido) para aplicarlo a muchos textos. */
function velador(ocultos: PersonajeNombrable[], visibles: PersonajeNombrable[]): (texto: string) => string {
  const porId = new Map(ocultos.map((p) => [p.id, p]));
  const indice = indiceDeFormas([...ocultos, ...visibles.filter((v) => !porId.has(v.id))]);
  return (texto) => {
    const marcas = [...texto.matchAll(MARCA)].map((m) => [m.index, m.index + m[0].length] as const);
    const dentroDeMarca = (i: number) => marcas.some(([a, b]) => i >= a && i < b);
    const tramos = tramosDeNombres(texto, indice).filter((t) => porId.has(t.id) && !dentroDeMarca(t.inicio));
    let out = texto;
    for (const t of [...tramos].reverse()) out = sustituir(out, t.inicio, t.fin, porId.get(t.id)!.epiteto);
    return out;
  };
}

export function aliasOpaco(id: string, historiaId: string): string {
  return `px-${createHash('sha256').update(`${historiaId}:${id}`).digest('hex').slice(0, 6)}`;
}

/**
 * Resuelve `{p:id}` al nombre canónico. `{p:__jugador__}` es el protagonista:
 * se resuelve a `nombreJugador`. Una marca desconocida, a «alguien».
 */
export function resolverMarcas(texto: string, personajes: PersonajeNombrable[], nombreJugador?: string): string {
  const porId = new Map(personajes.map((p) => [p.id, p]));
  return texto.replace(MARCA, (_, id: string) =>
    id === JUGADOR && nombreJugador ? nombreJugador : (porId.get(id)?.nombre ?? 'alguien'),
  );
}

/** Como `resolverMarcas`, pero con lo que vería el jugador: el nombre si conoce al personaje, su epíteto si no. */
export function resolverMarcasVisibles(
  texto: string,
  personajes: PersonajeNombrable[],
  conocidos: ReadonlySet<string>,
  nombreJugador?: string,
): string {
  const porId = new Map(personajes.map((p) => [p.id, p]));
  return texto.replace(MARCA, (_, id: string) => {
    if (id === JUGADOR && nombreJugador) return nombreJugador;
    const p = porId.get(id);
    return p ? nombreVisible(p, conocidos) : 'alguien';
  });
}

export function resolverMarcasVisiblesEn<T>(
  valor: T,
  personajes: PersonajeNombrable[],
  conocidos: ReadonlySet<string>,
  nombreJugador?: string,
): T {
  if (typeof valor === 'string') return resolverMarcasVisibles(valor, personajes, conocidos, nombreJugador) as T;
  if (Array.isArray(valor)) {
    return valor.map((v) => resolverMarcasVisiblesEn(v, personajes, conocidos, nombreJugador)) as T;
  }
  if (valor && typeof valor === 'object') {
    return Object.fromEntries(
      Object.entries(valor).map(([k, v]) => [k, resolverMarcasVisiblesEn(v, personajes, conocidos, nombreJugador)]),
    ) as T;
  }
  return valor;
}

const MARCA_SOLA = /^\{p:([a-z0-9_-]+)\}$/;

/** Los campos de id de la extracción y de lo resuelto: los que acaban en `Id`, la entidad de un efecto, las entidades, los ecos mencionados y los implicados de una fecha. */
function esCampoDeId(clave: string): boolean {
  return clave.endsWith('Id') || clave === 'entidad' || clave === 'entidades' || clave === 'ecosMencionados' || clave === 'quienes';
}

/**
 * Antes de `resolverMarcasEn`: en un campo de id, una marca sola («{p:orso}»)
 * vuelve a ser el id. Si no, se resolvería a un nombre y el motor la tiraría
 * por no ser un id válido. Los campos de texto no se tocan.
 */
export function marcasAIds<T>(valor: T): T {
  const andar = (v: unknown, enId: boolean): unknown => {
    if (typeof v === 'string') return enId ? (MARCA_SOLA.exec(v.trim())?.[1] ?? v) : v;
    if (Array.isArray(v)) return v.map((x) => andar(x, enId));
    if (v && typeof v === 'object') {
      return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, andar(x, esCampoDeId(k))]));
    }
    return v;
  };
  return andar(valor, false) as T;
}

/**
 * Antes de `marcasAIds`: el extractor marca a los ocultos con su alias opaco
 * (`{p:px-…}`), porque los ids son nombres de pila. Aquí vuelven a `{p:id}`, y un
 * valor que es exactamente un alias vuelve al id. Un alias desconocido se queda
 * como está (y se resolverá a «alguien»).
 */
export function aliasAMarcas<T>(valor: T, nombrables: PersonajeNombrable[], historiaId: string): T {
  const ids = new Map(nombrables.map((p) => [aliasOpaco(p.id, historiaId), p.id]));
  const andar = (v: unknown): unknown => {
    if (typeof v === 'string') {
      const solo = ids.get(v.trim());
      if (solo) return solo;
      return v.replace(MARCA, (marca, alias: string) => {
        const id = ids.get(alias);
        return id ? `{p:${id}}` : marca;
      });
    }
    if (Array.isArray(v)) return v.map(andar);
    if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, andar(x)]));
    return v;
  };
  return andar(valor) as T;
}

/** La marca con la que el extractor ve a un personaje: su id si es visible, su alias opaco si no. */
export function marcaPara(
  id: string,
  nombrables: PersonajeNombrable[],
  conocidos: ReadonlySet<string>,
  historiaId: string,
): string {
  const p = nombrables.find((n) => n.id === id);
  return `{p:${p && !esVisible(p, conocidos) ? aliasOpaco(id, historiaId) : id}}`;
}

export function resolverMarcasEn<T>(valor: T, personajes: PersonajeNombrable[], nombreJugador?: string): T {
  if (typeof valor === 'string') return resolverMarcas(valor, personajes, nombreJugador) as T;
  if (Array.isArray(valor)) return valor.map((v) => resolverMarcasEn(v, personajes, nombreJugador)) as T;
  if (valor && typeof valor === 'object') {
    return Object.fromEntries(
      Object.entries(valor).map(([k, v]) => [k, resolverMarcasEn(v, personajes, nombreJugador)]),
    ) as T;
  }
  return valor;
}

function escapar(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Para lo que edita el jugador: vuelve un texto con epítetos a los nombres canónicos. */
export function epitetosANombres(texto: string, personajes: PersonajeNombrable[]): string {
  let out = texto;
  const ordenados = [...personajes].sort((a, b) => b.epiteto.length - a.epiteto.length);
  for (const p of ordenados) {
    const e = p.epiteto.trim();
    if (/^el\s/i.test(e)) {
      const resto = escapar(e.slice(3));
      out = out.replace(
        new RegExp(`(^|[^\\p{L}])(a|A)l ${resto}(?![\\p{L}])`, 'gu'),
        (_, pre: string, l: string) => `${pre}${l} ${p.nombre}`,
      );
      out = out.replace(
        new RegExp(`(^|[^\\p{L}])(d|D)el ${resto}(?![\\p{L}])`, 'gu'),
        (_, pre: string, d: string) => `${pre}${d}e ${p.nombre}`,
      );
    }
    out = out.replace(
      new RegExp(`(^|[^\\p{L}])${escapar(e)}(?![\\p{L}])`, 'giu'),
      (_, pre: string) => `${pre}${p.nombre}`,
    );
  }
  return out;
}

/** Las claves cuyo texto libre se vela (precisión S8). Una clave nueva con texto se añade aquí y a su prueba. */
export const CAMPOS_DE_TEXTO: ReadonlySet<string> = new Set([
  'texto', 'prosa', 'ultimoFragmento', 'expediente', 'nombre', 'resena', 'impresion', 'naturaleza',
  'motivo', 'motivoDiegetico', 'paso', 'notaParaNarrador', 'aQue', 'desde', 'papel', 'justificacion',
  'rasgo', 'suceso', 'titulo', 'descripcion', 'siguientePaso', 'version', 'quien', 'efectoInterno',
  'sugerencias', 'descartes', 'situacionActual', 'estado',
  'cita', 'alias', 'anclaVisual', 'lugar', 'ubicacion', 'evidencia', 'medio',
  'proposito', 'condicionSalida', 'rasgos', 'lugarDelJugador',
  'afiliacion', 'llevas', 'mensaje', 'etiqueta', 'avisos', 'momento', 'cuando', 'lugarFinal',
  'contra',
]);

const FORMA_DE_ID = /^[a-z0-9_-]+$/;

export function velarJson<T>(
  valor: T,
  ocultos: PersonajeNombrable[],
  historiaId: string,
  visibles: PersonajeNombrable[] = [],
): T {
  if (ocultos.length === 0) return valor;
  const ids = new Map(ocultos.map((p) => [p.id, aliasOpaco(p.id, historiaId)]));
  // Un id oculto como token completo: entre separadores de id (`_`, `-`) o signos, nunca dentro de otra palabra.
  // Los más largos primero, para que «all-might» gane a «might».
  const alternativas = [...ids.keys()].sort((a, b) => b.length - a.length).map(escapar).join('|');
  const idComoToken = new RegExp(`(?<![\\p{L}\\p{N}])(?:${alternativas})(?![\\p{L}\\p{N}])`, 'gu');
  const idsAAlias = (s: string) => s.replace(idComoToken, (id) => ids.get(id) ?? id);
  /** Las cadenas con forma de id («hist_…__billete-de-mira») y los textos que escribe el motor llevan ids, no nombres. */
  const llevaIds = (s: string, k: string) => FORMA_DE_ID.test(s) || k === 'descartes';
  // El índice de formas, una vez para todo el JSON, no una por cadena.
  const velarTexto = velador(ocultos, visibles);
  const andar = (v: unknown, k: string): unknown => {
    if (typeof v === 'string') {
      const conAlias = llevaIds(v, k) ? idsAAlias(v) : v;
      return CAMPOS_DE_TEXTO.has(k) ? velarTexto(conAlias) : conAlias;
    }
    if (Array.isArray(v)) return v.map((x) => andar(x, k));
    if (v && typeof v === 'object') {
      // Las claves con forma de id también: un id oculto dentro pasa a su alias.
      return Object.fromEntries(
        Object.entries(v).map(([kk, x]) => [FORMA_DE_ID.test(kk) ? idsAAlias(kk) : kk, andar(x, kk)]),
      );
    }
    return v;
  };
  return andar(valor, '') as T;
}

/**
 * Los hechos que sabe el protagonista: los que presenció (`__jugador__` entre
 * los testigos) y los que le llegaron por un eco registrado. Nadie sabe lo que
 * hizo o le pasó a otro salvo quien lo vio o lo oyó, y el protagonista tampoco.
 */
export function hechosQueSabeElJugador<H extends { id: string; testigos: string[] }>(
  hechos: H[],
  ecos: { hechoId: string; alJugadorEn: number | null }[],
): H[] {
  const oidos = new Set(ecos.filter((e) => e.alJugadorEn !== null).map((e) => e.hechoId));
  return hechos.filter((h) => h.testigos.includes(JUGADOR) || oidos.has(h.id));
}
