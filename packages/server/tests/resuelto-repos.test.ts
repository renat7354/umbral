/** F10, tarea 1: los datos y repositorios de lo resuelto (hilos cerrados, condiciones resueltas, señales). */

import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cp, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  DecisionDirectorEsquema,
  DecisionGuardadaEsquema,
  RupturaDeBucleEsquema,
  SENALES_AVANCE,
  decisionDeEmergencia,
} from '@umbral/shared';
import { crearDbDePrueba, type Db } from '../src/db/client.js';
import { aplicarUnaVez, migrar } from '../src/db/migrate.js';
import { HISTORIA_ID, TURNO_RAIZ, historiaDePrueba, mundoDePrueba, sembrar } from './ayuda.js';
import { cerrarHilo, guardarHilo, obtenerHilo } from '../src/db/repos/hilo.js';
import {
  abrirCondicion,
  condicionesActivas,
  condicionesResueltas,
  resolverCondicion,
} from '../src/db/repos/condicion.js';
import { deshacerEfectos, sellarEfectos } from '../src/db/repos/efecto.js';
import { guardarResultadoMotor, guardarTurno, obtenerTurno } from '../src/db/repos/turno.js';
import { crearCabeceraSiFalta, obtenerCabecera } from '../src/db/repos/registro.js';
import { guardarMundo } from '../src/db/repos/mundo.js';
import { crearHistoria } from '../src/db/repos/historia.js';
import { DIRECTORIO_MUNDOS, leerMundoDeDisco } from '../src/worlds/loader.js';

let db: Db;

async function turno(id: string, padreId: string, indice: number, decision: unknown = null) {
  await guardarTurno(db, {
    id, historiaId: HISTORIA_ID, padreId, indice, entradaJugador: 'x', prosa: 'y',
    decisionDirector: decision as never, notaDelJugador: null, coste: null, escenaId: null,
    sugerencias: [], memoria: 'ok', lugarFinal: null, creadoEn: new Date().toISOString(),
  });
}

const hilo = {
  id: 'h1', historiaId: HISTORIA_ID, titulo: 'La deuda', descripcion: 'Alguien debe algo.',
  participantes: ['kaede'], estado: 'abierto' as const, siguientePaso: 'Cobrar.', urgencia: 3,
  ultimoAvance: 0, cerradoPor: null,
};

const base = {
  historiaId: HISTORIA_ID, entidad: '__jugador__', tipo: 'herido', indiceInicio: 5,
  duracion: null as number | null, cita: null, causa: null, claves: ['cuerpo'], resta: 1,
};

describe('F10: repositorios de lo resuelto', () => {
  beforeEach(async () => {
    ({ db } = await sembrar());
    await turno('t5', TURNO_RAIZ, 5);
  });
  afterEach(async () => {
    await db.cerrar();
  });

  it('cerrarHilo deja el hilo cerrado por un hecho; rebobinar lo devuelve a abierto sin cerradoPor', async () => {
    await guardarHilo(db, hilo);
    await cerrarHilo(db, 't5', 'h1', 'hecho-9');
    expect(await obtenerHilo(db, 'h1')).toMatchObject({ estado: 'cerrado', cerradoPor: 'hecho-9' });
    await sellarEfectos(db, 't5');
    await deshacerEfectos(db, 't5');
    expect(await obtenerHilo(db, 'h1')).toMatchObject({ estado: 'abierto', cerradoPor: null });
  });

  it('guardarHilo no pisa cerradoPor al actualizar un hilo ya cerrado', async () => {
    await guardarHilo(db, hilo);
    await cerrarHilo(db, 't5', 'h1', 'hecho-9');
    await guardarHilo(db, { ...hilo, urgencia: 7, estado: 'cerrado', cerradoPor: null });
    expect(await obtenerHilo(db, 'h1')).toMatchObject({ urgencia: 7, cerradoPor: 'hecho-9' });
  });

  it('resolverCondicion pone indiceFin: deja de estar activa y pasa a resueltas; rebobinar la reactiva', async () => {
    const c = await abrirCondicion(db, 't5', base);
    await sellarEfectos(db, 't5');
    await turno('t6', 't5', 6);
    await resolverCondicion(db, 't6', c.id, 6);
    expect(await condicionesActivas(db, HISTORIA_ID, '__jugador__', 6, ['t5', 't6'])).toEqual([]);
    const resueltas = await condicionesResueltas(db, HISTORIA_ID, '__jugador__', ['t5', 't6']);
    expect(resueltas).toHaveLength(1);
    expect(resueltas[0]).toMatchObject({ id: c.id, indiceFin: 6 });
    await sellarEfectos(db, 't6');
    await deshacerEfectos(db, 't6');
    expect(await condicionesActivas(db, HISTORIA_ID, '__jugador__', 6, ['t5'])).toHaveLength(1);
    expect(await condicionesResueltas(db, HISTORIA_ID, '__jugador__', ['t5'])).toEqual([]);
  });

  it('condicionesResueltas no devuelve las de turnos fuera de la rama', async () => {
    await turno('b5', TURNO_RAIZ, 5);
    const c = await abrirCondicion(db, 'b5', base);
    await resolverCondicion(db, 'b5', c.id, 6);
    expect(await condicionesResueltas(db, HISTORIA_ID, '__jugador__', ['t5'])).toEqual([]);
    expect(await condicionesResueltas(db, HISTORIA_ID, '__jugador__', [])).toEqual([]);
    expect(await condicionesResueltas(db, HISTORIA_ID, '__jugador__', ['b5'])).toHaveLength(1);
  });

  it('guardarResultadoMotor escribe solo las señales dentro de la decisión', async () => {
    const decision = { ...decisionDeEmergencia(['kaede']), ofertaDeSalto: null, tirada: null };
    await turno('t6', 't5', 6, decision);
    const antes = (await obtenerTurno(db, 't6'))!.decisionDirector!;
    expect(antes.senales).toBeNull();
    await guardarResultadoMotor(db, 't6', ['hilo', 'tirada']);
    const despues = (await obtenerTurno(db, 't6'))!.decisionDirector!;
    expect(despues.senales).toEqual(['hilo', 'tirada']);
    expect({ ...despues, senales: null }).toEqual(antes);
    await guardarResultadoMotor(db, 't6', 'desconocido');
    expect((await obtenerTurno(db, 't6'))!.decisionDirector!.senales).toBe('desconocido');
  });

  it('guardarResultadoMotor no rompe un turno sin decisión', async () => {
    await guardarResultadoMotor(db, 't5', []);
    expect((await obtenerTurno(db, 't5'))!.decisionDirector).toBeNull();
  });
});

describe('F10: la decisión', () => {
  it('una decisión guardada sin senales ni rupturaDeBucle se lee con null y «ninguna»', () => {
    const { rupturaDeBucle: _r, ...sinRuptura } = decisionDeEmergencia(['kaede']);
    const leida = DecisionGuardadaEsquema.parse({ ...sinRuptura });
    expect(leida.senales).toBeNull();
    expect(leida.rupturaDeBucle).toBe('ninguna');
  });

  it('DecisionDirectorEsquema rechaza una decisión sin rupturaDeBucle', () => {
    const { rupturaDeBucle: _r, ...sinRuptura } = decisionDeEmergencia(['kaede']);
    expect(DecisionDirectorEsquema.safeParse(sinRuptura).success).toBe(false);
    expect(DecisionDirectorEsquema.safeParse({ ...sinRuptura, rupturaDeBucle: 'pnj' }).success).toBe(true);
    expect(DecisionDirectorEsquema.safeParse({ ...sinRuptura, rupturaDeBucle: 'otra' }).success).toBe(false);
  });

  it('las constantes tienen los valores del diseño', () => {
    expect([...SENALES_AVANCE]).toEqual(['hilo', 'tirada', 'efecto', 'relacion_grave', 'escena', 'presentacion']);
    expect(RupturaDeBucleEsquema.options).toEqual(['ninguna', 'pnj', 'hilo', 'decision']);
    expect(decisionDeEmergencia([]).rupturaDeBucle).toBe('ninguna');
  });
});

describe('F10: la ficha y el mundo', () => {
  it('la migración estado-sin-verificar marca las fichas existentes; una nueva nace verificada', async () => {
    const dbm = await crearDbDePrueba();
    try {
      await migrar(dbm);
      await guardarMundo(dbm, mundoDePrueba());
      await crearHistoria(dbm, historiaDePrueba());
      const cab = {
        historiaId: HISTORIA_ID, personajeId: 'kaede', titulo: '', afiliacion: '', estado: 'herida',
        dinero: 0, conocimiento: 0, estadoVerificado: true,
      };
      await crearCabeceraSiFalta(dbm, cab);
      // Una ficha de antes de F10: la migración se aplica una sola vez, sobre lo que ya había.
      await dbm.query(`DELETE FROM migracion WHERE nombre = 'estado-sin-verificar'`);
      await migrar(dbm);
      expect((await obtenerCabecera(dbm, HISTORIA_ID, 'kaede'))!.estadoVerificado).toBe(false);
      await crearCabeceraSiFalta(dbm, { ...cab, personajeId: 'orso' });
      expect((await obtenerCabecera(dbm, HISTORIA_ID, 'orso'))!.estadoVerificado).toBe(true);
      // Una segunda pasada no la vuelve a tocar.
      expect(await aplicarUnaVez(dbm, 'estado-sin-verificar', 'UPDATE ficha SET estado_verificado = false')).toBe(false);
      expect((await obtenerCabecera(dbm, HISTORIA_ID, 'orso'))!.estadoVerificado).toBe(true);
    } finally {
      await dbm.cerrar();
    }
  });

  async function carpetaConCondiciones(condiciones: unknown): Promise<string> {
    const carpeta = await mkdtemp(join(tmpdir(), 'umbral-cond-'));
    await cp(join(DIRECTORIO_MUNDOS, 'el-ultimo-tren'), carpeta, { recursive: true });
    const meta = JSON.parse(await readFile(join(carpeta, 'mundo.json'), 'utf8'));
    meta.sistema = { ...meta.sistema, condiciones };
    await writeFile(join(carpeta, 'mundo.json'), JSON.stringify(meta));
    return carpeta;
  }

  it('el cargador acepta claves en las condiciones y pone [] si faltan', async () => {
    const eje = (await leerMundoDeDisco(join(DIRECTORIO_MUNDOS, 'el-ultimo-tren'))).mundo.sistema.atributos[0]!.clave;
    const { mundo } = await leerMundoDeDisco(
      await carpetaConCondiciones([
        { tipo: 'cansado', duracion: 2, resta: 1, claves: [eje] },
        { tipo: 'perdido', duracion: null, resta: 1 },
      ]),
    );
    expect(mundo.sistema.condiciones).toEqual([
      { tipo: 'cansado', duracion: 2, resta: 1, claves: [eje] },
      { tipo: 'perdido', duracion: null, resta: 1, claves: [] },
    ]);
  });

  it('el cargador rechaza una clave que no es un eje del mundo', async () => {
    await expect(
      leerMundoDeDisco(await carpetaConCondiciones([{ tipo: 'cansado', duracion: 2, resta: 1, claves: ['inventada'] }])),
    ).rejects.toThrow(/inventada/);
  });

  it('La séptima invocación declara siete condiciones con sus claves', async () => {
    const { mundo } = await leerMundoDeDisco(join(DIRECTORIO_MUNDOS, 'la-septima-invocacion'));
    expect(mundo.sistema.condiciones).toEqual([
      { tipo: 'cansado', duracion: 2, resta: 1, claves: ['cuerpo', 'destreza'] },
      { tipo: 'herido', duracion: 4, resta: 1, claves: ['cuerpo', 'destreza'] },
      { tipo: 'agotado', duracion: 3, resta: 1, claves: ['mana'] },
      { tipo: 'turbado', duracion: 3, resta: 1, claves: ['espiritu'] },
      { tipo: 'enfermo', duracion: null, resta: 1, claves: ['cuerpo'] },
      { tipo: 'desaparecido', duracion: null, resta: 1, claves: [] },
      { tipo: 'maldito', duracion: null, resta: 1, claves: ['espiritu'] },
    ]);
  });
});
