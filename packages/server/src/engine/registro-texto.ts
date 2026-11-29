/**
 * El registro dicho en voz alta, para quien lo lee dentro del motor.
 *
 * Dos lectores, dos formatos, y la diferencia es una regla del diseño:
 * el Director ve cifras, porque tiene que montar escenas coherentes con la
 * escala de poder; el Narrador ve prosa, porque una cifra en su prompt acaba
 * tarde o temprano escrita en la novela.
 */

import { MULTITUD, type Eco, type FichaCompleta, type Relacion, type SistemaMundo, type TipoVinculo } from '@umbral/shared';
import { letraDe, nivelDeRelacion, rangoDe } from './economia.js';

/** El estado de quien no tiene nada que contar. "Entero" no vale: tiene género. */
export const ESTADO_NORMAL = 'sin heridas';

/**
 * El estado de la ficha sale de los efectos activos (F10): los tipos, sin
 * repetir y en orden, unidos con coma. Sin ninguno, `ESTADO_NORMAL`.
 */
export function estadoDesdeCondiciones(activas: { tipo: string }[]): string {
  const tipos = [...new Set(activas.map((c) => c.tipo))];
  return tipos.length ? tipos.join(', ') : ESTADO_NORMAL;
}

/** Si el estado merece mencionarse: herida, agotada... y no "sin heridas". */
export function estadoNotable(estado: string): boolean {
  const e = estado.trim().toLowerCase();
  return e !== '' && e !== ESTADO_NORMAL && e !== 'entero' && e !== 'entera';
}

/**
 * Cómo te trata alguien, en palabras: el nivel, la naturaleza y el trato.
 * "Confianza (te respeta). Te cuenta cosas que no cuenta a todos..."
 * Sin cifra: es para el Narrador.
 */
export function relacionEnPalabras(relacion: Relacion, sistema: SistemaMundo): string {
  const nivel = nivelDeRelacion(relacion.intensidad, sistema);
  const naturaleza = relacion.naturaleza.trim();
  const etiqueta =
    naturaleza && naturaleza.toLowerCase() !== 'desconocido'
      ? `${nivel.nombre} (${naturaleza})`
      : nivel.nombre;
  return `${etiqueta}. ${nivel.trato}`;
}

const PALABRA_DE_TIPO: Record<TipoVinculo, string | null> = {
  amistad: 'amistad',
  rivalidad: 'rivalidad',
  familia: 'familia',
  profesional: 'profesional',
  romantico: 'romántico',
  otro: null,
};

/** El tipo de un vínculo como palabra, para los prompts. 'otro' no se escribe. */
export function palabraDeTipo(tipo: TipoVinculo): string | null {
  return PALABRA_DE_TIPO[tipo];
}

/** Un vínculo entre dos personajes, para el Narrador: nivel y porqué, nunca la cifra. */
export function vinculoEnPalabras(
  nombreDe: string,
  nombreA: string,
  r: Relacion,
  sistema: SistemaMundo,
): string {
  const nivel = nivelDeRelacion(r.intensidad, sistema).nombre.toLowerCase();
  const porque = r.naturaleza.trim();
  const motivo = porque && porque.toLowerCase() !== 'desconocido' ? `, ${porque}` : '';
  const tipo = palabraDeTipo(r.tipo);
  return `${nombreDe} con ${nombreA}: ${nivel}${tipo ? `, ${tipo}` : ''}${motivo}.`;
}

/**
 * Un rumor que alguien ha oído, para el Narrador: de quién, qué versión, y si
 * se deformó, la verdad al lado. Sin cifras; la naturaleza dice lo que cree.
 */
export function ecoEnPalabras(eco: Eco, nombreDesde: string, verdad: string): string {
  const version = eco.version.trim().replace(/[.\s]+$/, '');
  const origen = eco.desde === MULTITUD ? 'Ha oído comentar que' : `Ha oído, por ${nombreDesde}, que`;
  const deformada = eco.fiel ? '' : ` (versión exagerada; en realidad: ${verdad.trim().replace(/[.\s]+$/, '')})`;
  const naturaleza = eco.naturaleza.trim();
  const cree =
    naturaleza && naturaleza.toLowerCase() !== 'desconocido'
      ? /^te\s/i.test(naturaleza)
        ? ` ${naturaleza.charAt(0).toUpperCase()}${naturaleza.slice(1)}.`
        : ` Te cree ${naturaleza}.`
      : '';
  return `${origen} ${version}${deformada}.${cree}`;
}

/** "Provisional · Potencia D+ 47 · Control C 58 · herida · contigo: 31, amable" */
export function resumirFicha(
  ficha: FichaCompleta,
  sistema: SistemaMundo,
  relacion: Relacion | null,
): string {
  const atributos = sistema.atributos
    .map((eje) => {
      const a = ficha.atributos.find((x) => x.clave === eje.clave);
      return a ? `${eje.nombre} ${letraDe(a.valor, sistema.bandas)} ${a.valor}` : null;
    })
    .filter((x): x is string => Boolean(x));

  const estado = ficha.cabecera.estado;
  const partes = [
    rangoDe(
      ficha.atributos.map((a) => a.valor),
      sistema,
    ),
    ...atributos,
    estadoNotable(estado) ? estado : null,
    relacion
      ? `contigo: ${relacion.intensidad} (${nivelDeRelacion(relacion.intensidad, sistema).nombre.toLowerCase()}), ${relacion.naturaleza}`
      : null,
  ].filter((x): x is string => Boolean(x));

  return partes.join(' · ');
}

/**
 * Dónde está alguien frente al protagonista, eje a eje, en palabras.
 * Solo lo que se nota: a menos de doce puntos, "a tu altura" no se dice.
 */
export function escalaFrenteA(
  ajena: FichaCompleta,
  propia: FichaCompleta,
  sistema: SistemaMundo,
): string {
  const grupos = new Map<string, string[]>();
  for (const eje of sistema.atributos) {
    const suyo = ajena.atributos.find((a) => a.clave === eje.clave)?.valor;
    const tuyo = propia.atributos.find((a) => a.clave === eje.clave)?.valor;
    if (suyo === undefined || tuyo === undefined) continue;
    const d = suyo - tuyo;
    const frase =
      d >= 25
        ? 'está muy por encima de ti'
        : d >= 12
          ? 'está por encima de ti'
          : d <= -25
            ? 'está muy por debajo de ti'
            : d <= -12
              ? 'está por debajo de ti'
              : null;
    if (!frase) continue;
    grupos.set(frase, [...(grupos.get(frase) ?? []), eje.nombre]);
  }
  const frases = [...grupos.entries()].map(([frase, ejes]) => `En ${unir(ejes)} ${frase}`);
  return frases.length ? `${frases.join('; ')}.` : '';
}

/** Lo que lleva el protagonista. El dinero sí va en cifra: es un hecho, no una stat. */
export function llevasEnPalabras(propia: FichaCompleta, sistema: SistemaMundo): string {
  const cosas = propia.objetos.map((o) => (o.cantidad > 1 ? `${o.nombre} (${o.cantidad})` : o.nombre));
  if (propia.cabecera.dinero > 0) {
    cosas.push(`${propia.cabecera.dinero} ${sistema.moneda.simbolo || sistema.moneda.nombre}`);
  }
  return cosas.join(', ');
}

function unir(xs: string[]): string {
  return xs.length <= 1 ? (xs[0] ?? '') : `${xs.slice(0, -1).join(', ')} y ${xs.at(-1)}`;
}
