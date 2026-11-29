import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '../src/db/client.js';
import { listarLlamadas } from '../src/db/repos/llamada.js';
import { ConRegistro } from '../src/llm/con-registro.js';
import { ProveedorSimulado } from '../src/llm/simulado.js';
import type { FragmentoStream, OpcionesStream } from '../src/llm/provider.js';
import { sembrar } from './ayuda.js';

let db: Db;
beforeEach(async () => {
  ({ db } = await sembrar());
});
afterEach(async () => {
  await db.cerrar();
});

const opciones: OpcionesStream = {
  sistema: 's',
  usuario: 'u'.repeat(40),
  etiqueta: { paso: 'narrador' },
};

describe('stream cortable', () => {
  it('cortar con break detiene el simulado y deja la fila estimada', async () => {
    const simulado = new ProveedorSimulado({
      guionTexto: ['uno dos tres cuatro cinco seis siete ocho'],
      pensamientoSimulado: 40,
    });
    const proveedor = new ConRegistro(simulado, db);

    const recibidos: FragmentoStream[] = [];
    for await (const f of proveedor.generarStream(opciones)) {
      recibidos.push(f);
      if (recibidos.length === 3) break;
    }

    expect(recibidos.map((f) => f.tipo)).toEqual(['inicio', 'pensamiento', 'texto']);
    expect(simulado.fragmentosPedidos).toBe(3);

    const [fila] = await listarLlamadas(db);
    expect(fila).toBeDefined();
    expect(fila!.ok).toBe(false);
    expect(fila!.estimado).toBe(true);
    expect(fila!.motivoError).toBe('cortado por la puerta');
    const texto = recibidos.find((f) => f.tipo === 'texto');
    const caracteres = 40 + (texto && texto.tipo === 'texto' ? texto.texto.length : 0);
    expect(fila!.salida).toBe(Math.ceil(caracteres / 4));
    expect(fila!.entrada).toBe(Math.ceil(opciones.usuario.length / 4));
  });

  it('un stream completo no queda estimado', async () => {
    const proveedor = new ConRegistro(new ProveedorSimulado({ guionTexto: ['hola mundo'] }), db);
    for await (const _ of proveedor.generarStream(opciones)) {
      // consumir todo
    }
    const [fila] = await listarLlamadas(db);
    expect(fila!.ok).toBe(true);
    expect(fila!.estimado).toBe(false);
  });
});
