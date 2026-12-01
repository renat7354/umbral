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
 *
 * El juez (pendientes de E2): una llamada barata que mira solo las frases que
 * R1 rechazó por léxico, nunca las de R2. En corte, la puerta lo espera antes de
 * seguir: si confirma (`'decide'`), corta como siempre; si absuelve
 * (`'ejecuta'`) o falla (`'fallo'`), la frase se acepta y el estado avanza como
 * si hubiera pasado. Ante un fallo la frase pasa: un juez caído no puede dejar al
 * jugador sin pasaje. En medida, el texto sale al instante y los juicios corren
 * por detrás; `cerrar()` los espera para que el registro lleve cada veredicto.
 * Los rechazos absueltos o con fallo siguen en `rechazos`, para medir, pero no
 * cuentan como corte.
 */

import {
  avanzarEstado,
  validarPasaje,
  type EstadoPuerta,
  type FraseEnContexto,
} from './validar-pasaje.js';
import { BuferDeFrases, type Frase } from './frases.js';
import type { CasoJuez, JuezPuerta } from './juez.js';

export type ModoPuerta = 'medida' | 'corte';
export const MODO_PUERTA: ModoPuerta = 'corte';

/** Un primer corte con menos palabras que estas deja un pasaje demasiado corto: en corte, se pide una continuación. */
export const M_PALABRAS = 120;

export interface CortePuerta {
  regla: 'R1' | 'R2';
  motivo: string;
  frase: string;
  palabrasAntes: number;
  antesDelResultado: boolean;
  /** El veredicto del juez: null si no hubo juez o la regla es R2; 'fallo' si el juez no respondió. */
  juez: 'decide' | 'ejecuta' | 'fallo' | null;
}

export interface RegistroPuerta {
  modo: ModoPuerta;
  /** Lo que se cortaría (medida) o lo que se cortó (corte): el primer rechazo que cuenta (sin juez o confirmado). */
  corte: CortePuerta | null;
  /** Todos los rechazos del pasaje (en medida sigue validando tras el primero), también los absueltos. */
  rechazos: CortePuerta[];
  /** La prosa cruda, solo si se cortó de verdad. */
  cruda: string | null;
  confirmadas: string[];
  /** Si la puerta falló y dejó pasar el texto sin ella. */
  error?: string | null;
  /** La continuación pedida porque el corte dejó el pasaje corto: sus palabras soltadas, si también se cortó y por qué. */
  continuacion?: { palabras: number; cortada: boolean; corte: CortePuerta | null } | null;
  /** Si, tras el corte y la continuación, no quedó texto que mostrar. */
  vacio?: boolean;
}

export interface SalidaPuerta {
  soltar: string;
  cortar: boolean;
}

export const contarPalabras = (t: string): number => t.split(/\s+/).filter(Boolean).length;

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
  /** En medida: los juicios lanzados sin esperar; `cerrar()` los espera todos. */
  private readonly pendientes: Promise<void>[] = [];

  constructor(
    private readonly modo: ModoPuerta,
    estado: EstadoPuerta,
    private readonly juez?: JuezPuerta,
    /** Lo soltado antes de esta puerta (en una continuación): el juez lo ve como contexto. */
    private readonly previo = '',
  ) {
    this.estado = estado;
  }

  /**
   * Devuelve lo que se puede soltar ya y si hay que cortar. En medida suelta todo al momento.
   * Cada llamada se espera antes de la siguiente: el búfer y la posición soltada no admiten dos a la vez.
   */
  async añadir(texto: string): Promise<SalidaPuerta> {
    if (this.cortado) return { soltar: '', cortar: true };
    if (this.error !== null) return this.pasar(texto);
    if (this.modo === 'medida') this.soltado += texto;
    try {
      const frases = this.bufer.añadir(texto);
      if (this.modo === 'medida') {
        for (const f of frases) await this.juzgar(f);
        return { soltar: texto, cortar: false };
      }
      return await this.soltarLoAceptado(frases, false);
    } catch (e) {
      return this.averiar(e, texto);
    }
  }

  /** Al acabar el stream: valida el resto y, en medida, espera los juicios pendientes. */
  async cerrar(): Promise<SalidaPuerta> {
    await Promise.all(this.pendientes);
    if (this.cortado) return { soltar: '', cortar: true };
    if (this.error !== null) return { soltar: '', cortar: false };
    try {
      const frases = this.bufer.cerrar();
      if (this.modo === 'medida') {
        for (const f of frases) await this.juzgar(f);
        // Las frases del cierre también pueden haber lanzado juicios.
        await Promise.all(this.pendientes);
        return { soltar: '', cortar: false };
      }
      return await this.soltarLoAceptado(frases, true);
    } catch (e) {
      return this.averiar(e, '');
    }
  }

  /**
   * Una puerta nueva del mismo modo y con el mismo juez, que parte del estado actual
   * (confirmadas, resultado contado…) y del texto ya soltado, para que el juez vea
   * una pregunta directa hecha antes del corte.
   */
  paraContinuar(): PuertaDeSalida {
    const previo = this.previo + this.soltado;
    return new PuertaDeSalida(this.modo, { ...this.estado }, this.juez, previo ? `${previo}\n\n` : '');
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
      corte: this.rechazos.find((r) => r.juez === null || r.juez === 'decide') ?? null,
      rechazos: [...this.rechazos],
      cruda: this.cortado ? prosaCompleta : null,
      confirmadas: [...this.estado.confirmadas],
      error: this.error,
      continuacion: null,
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
  private async soltarLoAceptado(frases: Frase[], final: boolean): Promise<SalidaPuerta> {
    const todo = this.bufer.texto;
    let hasta = this.posSoltada;
    for (const f of frases) {
      if (!(await this.juzgar(f))) {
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

  /** Valida una frase y avanza el estado. Devuelve si pasó (en corte, también si el juez la absolvió o falló). */
  private async juzgar(f: Frase): Promise<boolean> {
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
    const rechazo: CortePuerta = {
      regla: r.regla,
      motivo: r.motivo,
      frase: f.texto,
      palabrasAntes: contarPalabras(todo.slice(0, f.inicio)),
      antesDelResultado: antes.plantillaResultado !== null && !antes.resultadoContado,
      juez: null,
    };
    this.rechazos.push(rechazo);
    // R2 corta siempre: el juez solo mira lo que R1 rechazó por léxico.
    if (r.regla !== 'R1' || !this.juez) return false;
    const caso: CasoJuez = {
      entrada: antes.entrada,
      acto: antes.acto,
      frase: f.texto,
      contexto: (this.previo + todo.slice(0, f.inicio)).slice(-800),
      motivo: r.motivo,
    };
    // Un juez que lanza cuenta como uno que falla: la frase pasa.
    // También si el juez lanza antes de devolver la promesa: un fallo suyo nunca avería la puerta.
    const juez = this.juez;
    const juicio = Promise.resolve()
      .then(() => juez(caso))
      .catch(() => null);
    if (this.modo === 'medida') {
      // En medida el estado ya avanzó arriba; el veredicto se anota cuando llegue.
      this.pendientes.push(
        juicio.then((v) => {
          rechazo.juez = v ?? 'fallo';
        }),
      );
      return false;
    }
    rechazo.juez = (await juicio) ?? 'fallo';
    if (rechazo.juez === 'decide') return false;
    // Absuelta, o sin juez que responda: la frase se acepta y sus efectos cuentan.
    this.estado = avanzarEstado(antes, r);
    return true;
  }
}
