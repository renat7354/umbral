/**
 * Una fila en `llamada_modelo` por cada intento, bueno o malo.
 *
 * Va DENTRO de `ConReintentos`, para que cada intento deje su fila. Nunca rompe
 * una llamada: si la fila no se puede escribir, lo dice en consola y sigue.
 */

import type { Db } from '../db/client.js';
import { registrarLlamada } from '../db/repos/llamada.js';
import {
  ErrorDeModelo,
  USO_CERO,
  estimarSalida,
  type EtiquetaLlamada,
  type FragmentoStream,
  type OpcionesJson,
  type OpcionesStream,
  type ProveedorModelo,
  type ResultadoJson,
  type Uso,
} from './provider.js';

interface Resultado {
  modelo: string;
  ok: boolean;
  motivoError: string | null;
  uso: Uso;
  ms: number;
  estimado?: boolean;
}

const mensaje = (error: unknown) => (error instanceof Error ? error.message : String(error));

export class ConRegistro implements ProveedorModelo {
  readonly nombre: string;
  readonly esReal: boolean;

  constructor(
    private readonly interno: ProveedorModelo,
    private readonly db: Db,
  ) {
    this.nombre = interno.nombre;
    this.esReal = interno.esReal;
  }

  async generarJson<T>(opciones: OpcionesJson<T>): Promise<ResultadoJson<T>> {
    const inicio = Date.now();
    try {
      const r = await this.interno.generarJson(opciones);
      await this.registrar(opciones.etiqueta, {
        modelo: r.modelo, ok: true, motivoError: null, uso: r.uso, ms: Date.now() - inicio,
      });
      return r;
    } catch (error) {
      const e = error instanceof ErrorDeModelo ? error : null;
      await this.registrar(opciones.etiqueta, {
        modelo: e?.modelo ?? 'desconocido',
        ok: false,
        motivoError: mensaje(error),
        uso: e?.uso ?? USO_CERO,
        ms: Date.now() - inicio,
      });
      throw error;
    }
  }

  async *generarStream(opciones: OpcionesStream): AsyncIterable<FragmentoStream> {
    const inicio = Date.now();
    let modelo = 'desconocido';
    let uso: Uso = USO_CERO;
    let ok = false;
    let motivoError: string | null = 'el stream terminó sin fin';
    let huboError = false;
    let llegoFin = false;
    // Caracteres de texto y de pensamiento recibidos: con ellos se estima la salida si no hay uso final.
    let caracteres = 0;
    try {
      for await (const f of this.interno.generarStream(opciones)) {
        // Se cuenta ANTES de entregar: si el consumidor corta con break, el generador
        // se cierra en el yield y nada de lo de después se ejecuta.
        if (f.tipo === 'texto') caracteres += f.texto.length;
        else if (f.tipo === 'pensamiento') caracteres += f.caracteres;
        if (f.tipo === 'inicio') {
          modelo = f.modelo;
          uso = f.uso;
        } else if (f.tipo === 'fin') {
          modelo = f.modelo;
          uso = f.uso;
          ok = true;
          llegoFin = true;
          motivoError = null;
        }
        yield f;
      }
    } catch (error) {
      if (error instanceof ErrorDeModelo) {
        modelo = error.modelo ?? modelo;
        uso = error.uso ?? uso;
      }
      ok = false;
      huboError = true;
      motivoError = mensaje(error);
      throw error;
    } finally {
      let estimado = false;
      if (!llegoFin && !huboError) {
        // El consumidor cortó (break / return()): la puerta de salida.
        ok = false;
        motivoError = 'cortado por la puerta';
        estimado = true;
        uso = { ...uso, salida: estimarSalida(caracteres) };
      } else if (huboError && uso.salida === 0 && caracteres > 0) {
        estimado = true;
        uso = { ...uso, salida: estimarSalida(caracteres) };
      }
      await this.registrar(opciones.etiqueta, { modelo, ok, motivoError, uso, ms: Date.now() - inicio, estimado });
    }
  }

  private async registrar(etiqueta: EtiquetaLlamada | undefined, r: Resultado): Promise<void> {
    try {
      await registrarLlamada(this.db, {
        historiaId: etiqueta?.historiaId ?? null,
        turnoId: etiqueta?.turnoId ?? null,
        paso: etiqueta?.paso ?? 'otro',
        modelo: r.modelo,
        intento: etiqueta?.intento ?? 1,
        repeticion: etiqueta?.repeticion ?? false,
        ok: r.ok,
        motivoError: r.motivoError,
        entrada: r.uso.entrada,
        salida: r.uso.salida,
        cacheLectura: r.uso.cacheados,
        cacheEscritura: r.uso.escrituraCache,
        ms: r.ms,
        estimado: r.estimado ?? false,
      });
    } catch (error) {
      console.error('  llamada_modelo: no se pudo registrar —', mensaje(error));
    }
  }
}
