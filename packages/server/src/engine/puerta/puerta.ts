/**
 * La puerta de salida en el turno (F9).
 *
 * Mira la prosa del Narrador frase a frase con `validarPasaje`. Tiene dos modos:
 *
 * - **medida** (el de por defecto): suelta el texto al instante y solo observa.
 *   Anota qué se habría cortado, para saber cuánto cortaría la puerta antes de
 *   dejarla cortar.
 * - **corte**: retiene el texto hasta el final de cada frase, la valida y solo
 *   entonces la suelta. Con el primer rechazo pide cortar el stream; lo que no
 *   se soltó no llega ni al jugador ni al extractor.
 */

import {
  avanzarEstado,
  validarPasaje,
  type EstadoPuerta,
  type FraseEnContexto,
} from './validar-pasaje.js';
import { BuferDeFrases, type Frase } from './frases.js';

export type ModoPuerta = 'medida' | 'corte';
export const MODO_PUERTA: ModoPuerta = 'medida';

export interface CortePuerta {
  regla: 'R1' | 'R2';
  motivo: string;
  frase: string;
  palabrasAntes: number;
  antesDelResultado: boolean;
}

export interface RegistroPuerta {
  modo: ModoPuerta;
  /** Lo que se cortaría (medida) o lo que se cortó (corte): el primer rechazo. */
  corte: CortePuerta | null;
  /** Todos los rechazos del pasaje (en medida sigue validando tras el primero). */
  rechazos: CortePuerta[];
  /** La prosa cruda, solo si se cortó de verdad. */
  cruda: string | null;
  confirmadas: string[];
  /** Si la puerta falló y dejó pasar el texto sin ella. */
  error?: string | null;
}

export interface SalidaPuerta {
  soltar: string;
  cortar: boolean;
}

const contarPalabras = (t: string): number => t.split(/\s+/).filter(Boolean).length;

export class PuertaDeSalida {
  private readonly bufer = new BuferDeFrases();
  private estado: EstadoPuerta;
  private soltado = '';
  /** Hasta dónde del texto recibido se ha soltado (solo cuenta en modo corte). */
  private posSoltada = 0;
  private cortado = false;
  private readonly rechazos: CortePuerta[] = [];
  /** Si la puerta falló: el texto pasa tal cual y ya no se juzga nada. */
  private error: string | null = null;
  private libre = '';

  constructor(
    private readonly modo: ModoPuerta,
    estado: EstadoPuerta,
  ) {
    this.estado = estado;
  }

  /** Devuelve lo que se puede soltar ya y si hay que cortar. En medida suelta todo al momento. */
  añadir(texto: string): SalidaPuerta {
    if (this.cortado) return { soltar: '', cortar: true };
    if (this.error !== null) return this.pasar(texto);
    if (this.modo === 'medida') this.soltado += texto;
    try {
      const frases = this.bufer.añadir(texto);
      if (this.modo === 'medida') {
        for (const f of frases) this.juzgar(f);
        return { soltar: texto, cortar: false };
      }
      return this.soltarLoAceptado(frases, false);
    } catch (e) {
      return this.averiar(e, texto);
    }
  }

  /** Al acabar el stream: valida el resto. */
  cerrar(): SalidaPuerta {
    if (this.cortado) return { soltar: '', cortar: true };
    if (this.error !== null) return { soltar: '', cortar: false };
    try {
      const frases = this.bufer.cerrar();
      if (this.modo === 'medida') {
        for (const f of frases) this.juzgar(f);
        return { soltar: '', cortar: false };
      }
      return this.soltarLoAceptado(frases, true);
    } catch (e) {
      return this.averiar(e, '');
    }
  }

  /** Tras un fallo de la puerta, el texto pasa tal cual y no se corta nunca. */
  private pasar(texto: string): SalidaPuerta {
    this.libre += texto;
    this.soltado += texto;
    return { soltar: texto, cortar: false };
  }

  /** Una excepción de la puerta no tumba el turno: se anota, se suelta lo retenido y el texto sigue sin ella. */
  private averiar(e: unknown, texto: string): SalidaPuerta {
    this.error = e instanceof Error ? e.message : String(e);
    console.error('  La puerta de salida falló; el texto sigue sin ella:', this.error);
    this.cortado = false;
    if (this.modo === 'medida') return { soltar: texto, cortar: false }; // el texto de este trozo aún no había salido
    const todo = this.bufer.texto;
    // En corte: lo retenido sale, y si la excepción llegó antes de guardar el trozo, también.
    const soltar = todo.slice(this.posSoltada) + (todo.endsWith(texto) ? '' : texto);
    this.posSoltada = todo.length;
    this.soltado += soltar;
    return { soltar, cortar: false };
  }

  registro(prosaCompleta: string): RegistroPuerta {
    return {
      modo: this.modo,
      corte: this.rechazos[0] ?? null,
      rechazos: [...this.rechazos],
      cruda: this.cortado ? prosaCompleta : null,
      confirmadas: [...this.estado.confirmadas],
      error: this.error,
    };
  }

  /** Lo que se ha soltado: en medida, todo lo recibido; en corte, hasta la última frase aceptada. */
  get textoSoltado(): string {
    return this.soltado;
  }

  /** Todo lo que ha llegado del Narrador, se haya soltado o no. */
  get textoRecibido(): string {
    return this.bufer.texto + this.libre;
  }

  get fueCortado(): boolean {
    return this.cortado;
  }

  get confirmadas(): string[] {
    return [...this.estado.confirmadas];
  }

  get resultadoContado(): boolean {
    return this.estado.resultadoContado;
  }

  /** Modo corte: suelta las frases aceptadas y se detiene en la primera rechazada. */
  private soltarLoAceptado(frases: Frase[], final: boolean): SalidaPuerta {
    const todo = this.bufer.texto;
    let hasta = this.posSoltada;
    for (const f of frases) {
      if (!this.juzgar(f)) {
        this.cortado = true;
        break;
      }
      // Una réplica de raya que sigue abierta se retiene entera: la atribución a «tú» llega con el inciso.
      if (!this.replicaAbierta(f, todo)) hasta = f.fin;
    }
    // Al final del stream, si nada se rechazó, también sale el blanco que cierra el texto.
    if (final && !this.cortado) hasta = todo.length;
    const soltar = todo.slice(this.posSoltada, hasta);
    this.posSoltada = hasta;
    this.soltado += soltar;
    return { soltar, cortar: this.cortado };
  }

  /** Si, tras esta frase, el párrafo es de diálogo y su última raya abre una réplica que aún no se cierra. */
  private replicaAbierta(f: Frase, todo: string): boolean {
    const inicioParrafo = todo.lastIndexOf('\n', f.inicio - 1) + 1;
    const hastaAqui = todo.slice(inicioParrafo, f.fin);
    if (!/^\s*[—―]/.test(hastaAqui)) return false;
    // Si el párrafo ya terminó (hay un salto de línea justo después), la réplica se cierra con él.
    if (/^[^\S\n]*\n/.test(todo.slice(f.fin))) return false;
    return (hastaAqui.match(/[—―]/g) ?? []).length % 2 === 1;
  }

  /** Valida una frase y avanza el estado. Devuelve si pasó. */
  private juzgar(f: Frase): boolean {
    const todo = this.bufer.texto;
    const inicioParrafo = todo.lastIndexOf('\n', f.inicio - 1) + 1;
    const enContexto: FraseEnContexto = {
      texto: f.texto,
      parrafo: todo.slice(inicioParrafo, f.fin),
      inicioEnParrafo: f.inicio - inicioParrafo,
    };
    const antes = this.estado;
    const r = validarPasaje(enContexto, antes);
    // En corte, la frase rechazada no llega a nadie: sus efectos (presentaciones, resultado contado) tampoco.
    if (r.ok || this.modo === 'medida') this.estado = avanzarEstado(antes, r);
    if (r.ok) return true;
    this.rechazos.push({
      regla: r.regla,
      motivo: r.motivo,
      frase: f.texto,
      palabrasAntes: contarPalabras(todo.slice(0, f.inicio)),
      antesDelResultado: antes.plantillaResultado !== null && !antes.resultadoContado,
    });
    return false;
  }
}
