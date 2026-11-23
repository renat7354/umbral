/**
 * Comparar el lugar de una escena con el sitio donde está el protagonista.
 *
 * Los nombres los escriben modelos distintos en momentos distintos, así que
 * «Cocinas del palacio» y «las cocinas del Palacio» son el mismo sitio. Es una
 * comparación barata: sin sinónimos ni parecidos, solo forma.
 */

import { normalizar } from './memoria/validar-hechos.js';

const ARTICULO_INICIAL = /^(?:el|la|los|las|un|una)\s+/;

function clave(lugar: string): string {
  return normalizar(lugar).replace(ARTICULO_INICIAL, '');
}

export function mismoLugar(a: string, b: string): boolean {
  const ka = clave(a);
  return ka !== '' && ka === clave(b);
}
