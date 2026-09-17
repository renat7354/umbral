import { describe, expect, it } from 'vitest';
import { join } from 'node:path';
import { crearDbDePrueba } from '../src/db/client.js';
import { migrar } from '../src/db/migrate.js';
import {
  DIRECTORIO_MUNDOS,
  cargarMundosDeDisco,
  guardarMundoEnDb,
  leerMundoDeDisco,
} from '../src/worlds/loader.js';
import { listarPersonajes } from '../src/db/repos/personaje.js';
import { obtenerMundo } from '../src/db/repos/mundo.js';

const EL_TREN = join(DIRECTORIO_MUNDOS, 'el-ultimo-tren');

describe('el mundo de pruebas', () => {
  it('se lee de disco sin pérdidas', async () => {
    const { mundo, personajes, hilos } = await leerMundoDeDisco(EL_TREN);
    expect(mundo.id).toBe('el-ultimo-tren');
    expect(mundo.biblia.length).toBeGreaterThan(500);
    expect(mundo.reglasNarrativas.length).toBeGreaterThan(0);
    expect(hilos.length).toBeGreaterThanOrEqual(3);
  });

  // El banco de pruebas necesita elenco suficiente para que el reparto sea un
  // problema real y no un trámite.
  it('declara al menos doce personajes', async () => {
    const { personajes } = await leerMundoDeDisco(EL_TREN);
    expect(personajes.length).toBeGreaterThanOrEqual(12);
  });

  it('tiene personajes dormidos y despiertos', async () => {
    const { personajes } = await leerMundoDeDisco(EL_TREN);
    const despiertos = personajes.filter((p) => p.situacion === 'despierto');
    const dormidos = personajes.filter((p) => p.situacion === 'dormido');
    expect(despiertos.length).toBeGreaterThanOrEqual(3);
    expect(dormidos.length).toBeGreaterThanOrEqual(6);
  });

  it('los dormidos no traen expediente, por barato que salga tenerlos', async () => {
    const { personajes } = await leerMundoDeDisco(EL_TREN);
    for (const p of personajes.filter((x) => x.situacion === 'dormido')) {
      expect(p.expediente).toBeNull();
      expect(p.resena.length).toBeGreaterThan(20);
    }
  });

  it('todos los despiertos traen expediente de verdad', async () => {
    const { personajes } = await leerMundoDeDisco(EL_TREN);
    for (const p of personajes.filter((x) => x.situacion === 'despierto')) {
      expect(p.expediente?.length ?? 0).toBeGreaterThan(400);
    }
  });

  it('el elenco inicial y los participantes de los hilos existen', async () => {
    const { mundo, personajes, hilos } = await leerMundoDeDisco(EL_TREN);
    const ids = new Set(personajes.map((p) => p.id));

    for (const id of mundo.elencoInicial) {
      expect(ids, `el elenco inicial menciona a "${id}", que no existe`).toContain(id);
    }
    for (const hilo of hilos) {
      for (const id of hilo.participantes) {
        expect(ids, `el hilo "${hilo.id}" menciona a "${id}", que no existe`).toContain(id);
      }
    }
  });

  it('todos los personajes tienen rasgos con los que poder evolucionar', async () => {
    const { personajes } = await leerMundoDeDisco(EL_TREN);
    for (const p of personajes) {
      expect(p.rasgos.length, `${p.nombre} no tiene rasgos`).toBeGreaterThan(0);
      for (const r of p.rasgos) {
        expect(r.actual).toBe(r.base);
        expect(r.estado).toBe('estable');
      }
    }
  });

  it('se guarda y se recupera de la base de datos', async () => {
    const db = await crearDbDePrueba();
    await migrar(db);
    await guardarMundoEnDb(db, await leerMundoDeDisco(EL_TREN));

    const mundo = await obtenerMundo(db, 'el-ultimo-tren');
    expect(mundo?.nombre).toBe('El último tren');
    expect(mundo?.elencoInicial).toEqual(['orso']);

    const personajes = await listarPersonajes(db, 'el-ultimo-tren');
    expect(personajes.length).toBeGreaterThanOrEqual(12);

    await db.cerrar();
  });

  it('cargarMundosDeDisco encuentra el mundo', async () => {
    const db = await crearDbDePrueba();
    await migrar(db);
    const cargados = await cargarMundosDeDisco(db);
    expect(cargados).toContain('El último tren');
    await db.cerrar();
  });
});
