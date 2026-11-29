/**
 * Partir la prosa en frases completas, también mientras llega en trozos.
 * Una frase acaba en «.», «?», «!», «…» o «»» seguidos de un espacio o un salto
 * de línea; un salto de línea cierra siempre. La raya de diálogo no abre frase
 * nueva por sí sola: basta con el corte por signo final y espacio.
 */

export interface Frase {
  /** El texto exacto, con su signo final y sin los blancos de alrededor. */
  texto: string;
  /** Posiciones en el texto entero: `texto === original.slice(inicio, fin)`. */
  inicio: number;
  fin: number;
}

const SIGNOS_FINALES = new Set(['.', '?', '!', '…', '»']);
const esBlanco = (c: string): boolean => /\s/.test(c);

export class BuferDeFrases {
  private acumulado = '';
  /** Dónde empieza lo que aún no se ha entregado como frase. */
  private pendiente = 0;

  /** Añade un trozo y devuelve las frases que se han cerrado con él. */
  añadir(t: string): Frase[] {
    this.acumulado += t;
    return this.cortar(false);
  }

  /** El final del texto: devuelve lo que quedaba sin cerrar, si hay algo. */
  cerrar(): Frase[] {
    return this.cortar(true);
  }

  get texto(): string {
    return this.acumulado;
  }

  private cortar(final: boolean): Frase[] {
    const t = this.acumulado;
    const out: Frase[] = [];
    let inicio = this.saltarBlancos(this.pendiente);
    for (let i = inicio; i < t.length; i++) {
      const c = t[i]!;
      if (c === '\n') {
        this.emitir(out, inicio, i);
        inicio = this.saltarBlancos(i + 1);
        this.pendiente = inicio;
        i = inicio - 1;
      } else if (SIGNOS_FINALES.has(c) && i + 1 < t.length && esBlanco(t[i + 1]!) && !this.comillaAbierta(inicio, i)) {
        if (c !== '.') {
          const sigue = this.continuaElInciso(i + 1, final);
          if (sigue === null) break; // aún no se sabe: falta texto
          if (sigue) continue;
        }
        this.emitir(out, inicio, i + 1);
        inicio = this.saltarBlancos(i + 1);
        this.pendiente = inicio;
        i = inicio - 1;
      }
    }
    if (final) {
      this.emitir(out, inicio, t.length);
      this.pendiente = t.length;
    } else {
      this.pendiente = Math.min(inicio, t.length);
    }
    return out;
  }

  /** Si entre el inicio de la frase y `hasta` hay un « sin su ». Un salto de línea siempre cierra. */
  private comillaAbierta(desde: number, hasta: number): boolean {
    let abiertas = 0;
    for (let k = desde; k <= hasta; k++) {
      const c = this.acumulado[k];
      if (c === '«') abiertas++;
      else if (c === '»') abiertas = Math.max(0, abiertas - 1);
    }
    return abiertas > 0;
  }

  /**
   * Tras «?», «!», «…» o «»»: si lo que sigue es una minúscula, o una raya y una
   * minúscula (el inciso «—preguntas»), la frase continúa. Null si falta texto
   * para decidirlo. Un salto de línea siempre cierra.
   */
  private continuaElInciso(desde: number, final: boolean): boolean | null {
    const t = this.acumulado;
    let j = desde;
    while (j < t.length && esBlanco(t[j]!)) {
      if (t[j] === '\n') return false;
      j++;
    }
    if (/^[—―]/.test(t.slice(j, j + 1))) {
      j++;
      while (j < t.length && t[j] === ' ') j++;
    }
    if (j >= t.length) return final ? false : null;
    return /\p{Ll}/u.test(t[j]!);
  }

  private saltarBlancos(desde: number): number {
    let i = desde;
    while (i < this.acumulado.length && esBlanco(this.acumulado[i]!)) i++;
    return i;
  }

  private emitir(out: Frase[], inicio: number, fin: number): void {
    let f = fin;
    while (f > inicio && esBlanco(this.acumulado[f - 1]!)) f--;
    if (f > inicio) out.push({ texto: this.acumulado.slice(inicio, f), inicio, fin: f });
  }
}

/** Frases completas del texto; lo último, aunque no lleve signo final, también cuenta. */
export function partirEnFrases(texto: string): Frase[] {
  const b = new BuferDeFrases();
  return [...b.añadir(texto), ...b.cerrar()];
}
