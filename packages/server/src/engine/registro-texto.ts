/**
 * El registro dicho en voz alta, para quien lo lee dentro del motor.
 *
 * Dos lectores, dos formatos, y la diferencia es una regla del diseño:
 * el Director ve cifras, porque tiene que montar escenas coherentes con la
 * escala de poder; el Narrador ve prosa, porque una cifra en su prompt acaba
 * tarde o temprano escrita en la novela.
 */

import type { FichaCompleta, Relacion, SistemaMundo } from '@umbral/shared';
import { letraDe, rangoDe } from './economia.js';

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
    estado && estado !== 'entero' && estado !== 'entera' ? estado : null,
    relacion ? `contigo: ${relacion.intensidad}, ${relacion.naturaleza}` : null,
  ].filter((x): x is string => Boolean(x));

  return partes.join(' · ');
}
