/**
 * F6: las cuatro medidas de G7 sobre una COPIA de los datos. Solo lee: no migra
 * ni escribe filas, y no llama a ningún modelo.
 *
 *   npm run medir:e2 -- --datos <copia>/umbral --salida <ruta del informe .md>
 */

import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { crearDb, type Db } from '../src/db/client.js';
import { ramaHasta } from '../src/db/repos/turno.js';
import { listarPersonajes } from '../src/db/repos/personaje.js';
import { frasesQueSeApoderan, tieneTentativa } from './medir/protagonista.js';
import { nombresAntesDePresentar } from './medir/nombres.js';
import { rachasSinAvance, senalesDelTurno, type FilaEfecto } from './medir/senales.js';
import { montarInforme, type MedidaHistoria } from './medir/informe.js';

const N_BUCLE = 4;

function fallar(mensaje: string): never {
  console.error(`\n  ✗ ${mensaje}\n`);
  process.exit(1);
}

function leerArgs(argv: string[]): { datos: string; salida: string } {
  const valor = (nombre: string) => {
    const i = argv.indexOf(nombre);
    return i >= 0 ? argv[i + 1] : undefined;
  };
  const datos = valor('--datos');
  const salida = valor('--salida');
  if (!datos || !salida) fallar('Uso: npm run medir:e2 -- --datos <copia> --salida <informe.md>');
  if (/packages[\\/]server[\\/]datos/i.test(resolve(datos))) {
    fallar('Esa ruta es la de los datos del usuario. Usa una copia.');
  }
  if (/packages[\\/]server[\\/]datos/i.test(resolve(salida))) {
    fallar('La salida no puede caer dentro de los datos del usuario.');
  }
  return { datos: resolve(datos), salida: resolve(salida) };
}

async function efectosDe(db: Db, turnoIds: string[]): Promise<Map<string, FilaEfecto[]>> {
  const porTurno = new Map<string, FilaEfecto[]>();
  if (turnoIds.length === 0) return porTurno;
  const { rows } = await db.query<{
    turno_id: string;
    tabla: string;
    operacion: 'insercion' | 'actualizacion';
    valor_anterior: Record<string, unknown> | null;
    valor_nuevo: Record<string, unknown> | null;
  }>(
    `SELECT turno_id, tabla, operacion, valor_anterior, valor_nuevo
       FROM efecto_turno WHERE turno_id = ANY($1)`,
    [turnoIds],
  );
  for (const r of rows) {
    const lista = porTurno.get(r.turno_id) ?? [];
    lista.push({
      turnoId: r.turno_id,
      tabla: r.tabla,
      operacion: r.operacion,
      valorAnterior: r.valor_anterior,
      valorNuevo: r.valor_nuevo,
    });
    porTurno.set(r.turno_id, lista);
  }
  return porTurno;
}

async function main(): Promise<void> {
  const args = leerArgs(process.argv.slice(2));
  const db = await crearDb({ tipo: 'pglite', ruta: args.datos });
  try {
    const { rows: historias } = await db.query<{
      id: string;
      mundo_id: string;
      nombre_jugador: string;
      turno_actual_id: string | null;
    }>(`SELECT id, mundo_id, nombre_jugador, turno_actual_id FROM historia ORDER BY creada_en`);

    const medidas: MedidaHistoria[] = [];
    for (const h of historias) {
      if (!h.turno_actual_id) continue;
      const rama = await ramaHasta(db, h.turno_actual_id);
      const personajes = await listarPersonajes(db, h.mundo_id, h.id);
      const efectos = await efectosDe(
        db,
        rama.map((t) => t.id),
      );
      const conEntrada = rama.filter((t) => t.entradaJugador.trim().length > 0);
      medidas.push({
        historiaId: h.id,
        mundoId: h.mundo_id,
        turnos: rama.length,
        frasesMarcadas: rama.flatMap((t) => frasesQueSeApoderan(t.prosa, t.entradaJugador)),
        entradasConTentativa: conEntrada.filter((t) => tieneTentativa(t.entradaJugador)).length,
        entradas: conEntrada.length,
        nombres: nombresAntesDePresentar(
          rama.map((t) => ({ indice: t.indice, prosa: t.prosa })),
          personajes.map((p) => ({ id: p.id, nombre: p.nombre, alias: p.fijos?.alias ?? [] })),
          h.nombre_jugador,
        ),
        racha: rachasSinAvance(
          rama.map((t) => senalesDelTurno(efectos.get(t.id) ?? []).length > 0),
        ),
      });
    }
    writeFileSync(args.salida, montarInforme(medidas, N_BUCLE), 'utf8');
    console.log(`\n  Informe escrito en ${args.salida} (${medidas.length} historias).\n`);
  } finally {
    await db.cerrar();
  }
}

main().catch((error: unknown) => fallar(error instanceof Error ? error.message : String(error)));
