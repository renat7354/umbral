/**
 * La prosa del stream, velada a trozos. Puro: no sabe de personajes, recibe la
 * función que vela.
 *
 * El Narrador escribe palabra a palabra, y un nombre puede llegar partido
 * entre dos fragmentos («Or» + «so»). Se retiene lo que todavía puede ser parte
 * de un nombre y se vela solo lo nuevo, con un poco de contexto a la izquierda
 * para la mayúscula de inicio de frase y la contracción «de» + «el» = «del».
 */

import { ARTICULOS, TITULOS } from './nombres.js';

/** El contexto que se le da al tramo nuevo: basta para mirar atrás una frase corta. */
const CONTEXTO = 40;


const esBlanco = (c: string) => /\s/.test(c);

const PREPOSICIONES: ReadonlySet<string> = new Set(['a', 'al', 'de', 'del', 'y', 'e']);

/**
 * Lo que puede ir delante de un nombre y formar parte de lo que se vela: una
 * preposición que se contrae con el epíteto, un artículo o un título («el
 * doctor» + «Bosc», «el señor» + «Pell»). Cortar ahí dejaría el título fuera
 * del tramo y saldría «el doctor El doctor».
 */
function puedeIrDelanteDeUnNombre(palabra: string): boolean {
  const normal = palabra.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  return PREPOSICIONES.has(normal) || ARTICULOS.has(normal) || TITULOS.has(normal);
}

/**
 * Dónde se puede partir la prosa sin cortar un nombre: antes de la última
 * palabra si está a medias, y antes de las palabras finales que puedan ser
 * parte de un nombre (con mayúscula) o una preposición que se contrae con el
 * epíteto. Solo mira hacia atrás desde el final.
 */
export function corteSeguro(texto: string): number {
  let fin = texto.length;
  // La última palabra puede estar a medias.
  while (fin > 0 && !esBlanco(texto[fin - 1]!)) fin -= 1;
  for (;;) {
    let finPalabra = fin;
    while (finPalabra > 0 && esBlanco(texto[finPalabra - 1]!)) finPalabra -= 1;
    let inicio = finPalabra;
    while (inicio > 0 && !esBlanco(texto[inicio - 1]!)) inicio -= 1;
    if (inicio === finPalabra) return fin;
    const palabra = texto.slice(inicio, finPalabra).replace(/^[^\p{L}]+|[^\p{L}]+$/gu, '');
    if (/^\p{Lu}/u.test(palabra) || puedeIrDelanteDeUnNombre(palabra)) fin = inicio;
    else return fin;
  }
}

/**
 * Lo que se va mandando. Cada tramo nuevo, de corte seguro a corte seguro, se
 * vela con unos caracteres de contexto delante, y luego el contexto velado se
 * quita: velar hasta un corte seguro da siempre el principio de velar algo
 * más largo. Así cuesta lo mismo el primer fragmento que el último.
 */
export class ProsaVelada {
  private crudo = '';
  private corte = 0;

  añadir(texto: string, velarTexto: (t: string) => string): string {
    this.crudo += texto;
    const corte = corteSeguro(this.crudo);
    return corte > this.corte ? this.avanzar(corte, velarTexto) : '';
  }

  /** Al terminar la prosa, o antes de cualquier otro evento: lo que quedaba retenido. */
  vaciar(velarTexto: (t: string) => string): string {
    return this.crudo.length > this.corte ? this.avanzar(this.crudo.length, velarTexto) : '';
  }

  private avanzar(corte: number, velarTexto: (t: string) => string): string {
    const desde = this.inicioDelContexto();
    const contexto = this.crudo.slice(desde, this.corte);
    const tramo = this.crudo.slice(this.corte, corte);
    this.corte = corte;
    if (!contexto) return velarTexto(tramo);
    const contextoVelado = velarTexto(contexto);
    const velado = velarTexto(contexto + tramo);
    // No debería pasar; si pasa, mejor un tramo sin contexto que uno repetido.
    return velado.startsWith(contextoVelado) ? velado.slice(contextoVelado.length) : velarTexto(tramo);
  }

  /**
   * Unos caracteres antes del corte, empezando al principio de una palabra
   * (no a media palabra). Si solo hay blancos, se mira más atrás hasta la
   * palabra anterior: si no, el tramo parecería empezar el texto y llevaría
   * mayúscula.
   */
  private inicioDelContexto(): number {
    if (this.corte === 0) return 0;
    let desde = Math.max(0, this.corte - CONTEXTO);
    if (this.crudo.slice(desde, this.corte).trim() === '') {
      // Todo blancos: se salta hacia atrás hasta el final de la palabra anterior.
      while (desde > 0 && esBlanco(this.crudo[desde - 1]!)) desde -= 1;
    }
    // Y se retrocede al principio de esa palabra.
    while (desde > 0 && !esBlanco(this.crudo[desde - 1]!)) desde -= 1;
    return desde;
  }
}
