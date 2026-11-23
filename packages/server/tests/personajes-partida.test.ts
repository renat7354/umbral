/** F8b: un personaje puede ser de una partida; cada partida ve los del mundo más los suyos. */

import { describe, expect, it } from 'vitest';
import type { Personaje } from '@umbral/shared';
import {
  HISTORIA_ID,
  MUNDO_ID,
  TURNO_RAIZ,
  historiaDePrueba,
  mundoDePrueba,
  personajeDePrueba,
  sembrar,
} from './ayuda.js';
import type { Db } from '../src/db/client.js';
import { crearHistoria } from '../src/db/repos/historia.js';
import { guardarMundo } from '../src/db/repos/mundo.js';
import { guardarPersonaje, crearPersonajeDePartida, listarPersonajes } from '../src/db/repos/personaje.js';
import { guardarTurno } from '../src/db/repos/turno.js';
import { nombrablesDe } from '../src/db/repos/conocidos.js';
import { montarEntradaDirector } from '../src/engine/precarga.js';
import { rebobinar } from '../src/engine/rebobinado.js';
import { crearServidor } from '../src/index.js';

const OTRA = 'historia-otra';

async function turnoHijo(db: Db, id: string, historiaId: string, padreId: string, indice: number) {
  await guardarTurno(db, {
    id,
    historiaId,
    padreId,
    indice,
    entradaJugador: 'Sigues.',
    prosa: 'Alguien nuevo sube al vagón.',
    decisionDirector: null,
    notaDelJugador: null,
    coste: null,
    escenaId: null,
    sugerencias: [],
    memoria: 'ok',
    lugarFinal: null,
    creadoEn: new Date().toISOString(),
  });
  await db.query(`UPDATE historia SET turno_actual_id = $1 WHERE id = $2`, [id, historiaId]);
}

async function conOtraPartida(db: Db): Promise<void> {
  await crearHistoria(db, { ...historiaDePrueba(), id: OTRA });
  await guardarTurno(db, {
    id: 'raiz-otra',
    historiaId: OTRA,
    padreId: null,
    indice: 0,
    entradaJugador: '',
    prosa: 'Otro comienzo.',
    decisionDirector: null,
    notaDelJugador: null,
    coste: null,
    escenaId: null,
    sugerencias: [],
    memoria: 'ok',
    lugarFinal: null,
    creadoEn: new Date().toISOString(),
  });
  await db.query(`UPDATE historia SET turno_actual_id = 'raiz-otra' WHERE id = $1`, [OTRA]);
}

function nuevo(): Omit<Personaje, 'historiaId'> {
  const { historiaId: _h, ...p } = personajeDePrueba('vera', 'Vera');
  return { ...p, fijos: { ...p.fijos, epiteto: 'la mujer del abrigo verde' } };
}

describe('personajes de la partida', () => {
  it('el creado en la partida A sale en el elenco de A y no en el de B', async () => {
    const { db } = await sembrar();
    await conOtraPartida(db);
    await turnoHijo(db, 'hijo-1', HISTORIA_ID, TURNO_RAIZ, 1);
    await crearPersonajeDePartida(db, 'hijo-1', HISTORIA_ID, nuevo());

    const deA = await montarEntradaDirector(db, { historiaId: HISTORIA_ID, entradaJugador: 'Miro.' });
    const deB = await montarEntradaDirector(db, { historiaId: OTRA, entradaJugador: 'Miro.' });
    expect(deA.entrada.elenco.map((p) => p.personajeId)).toContain('vera');
    expect(deB.entrada.elenco.map((p) => p.personajeId)).not.toContain('vera');
    expect(deB.entrada.elenco.map((p) => p.personajeId)).toContain('kaede');

    expect((await listarPersonajes(db, MUNDO_ID, HISTORIA_ID)).map((p) => p.id)).toContain('vera');
    expect((await listarPersonajes(db, MUNDO_ID, OTRA)).map((p) => p.id)).not.toContain('vera');
    expect((await listarPersonajes(db, MUNDO_ID, null)).map((p) => p.id)).not.toContain('vera');
    const vera = (await listarPersonajes(db, MUNDO_ID, HISTORIA_ID)).find((p) => p.id === 'vera');
    expect(vera?.historiaId).toBe(HISTORIA_ID);
    await db.cerrar();
  });

  it('rebobinar el turno que lo creó lo borra', async () => {
    const { db } = await sembrar();
    await turnoHijo(db, 'hijo-1', HISTORIA_ID, TURNO_RAIZ, 1);
    await crearPersonajeDePartida(db, 'hijo-1', HISTORIA_ID, nuevo());
    expect((await listarPersonajes(db, MUNDO_ID, HISTORIA_ID)).map((p) => p.id)).toContain('vera');

    await rebobinar(db, HISTORIA_ID, 'hijo-1');
    expect((await listarPersonajes(db, MUNDO_ID, HISTORIA_ID)).map((p) => p.id)).not.toContain('vera');
    const { rows } = await db.query(`SELECT id FROM personaje WHERE id = 'vera'`);
    expect(rows).toHaveLength(0);
    await db.cerrar();
  });

  it('nombrablesDe de A lo incluye, para que su nombre se vele; el de B no', async () => {
    const { db } = await sembrar();
    await conOtraPartida(db);
    await turnoHijo(db, 'hijo-1', HISTORIA_ID, TURNO_RAIZ, 1);
    await crearPersonajeDePartida(db, 'hijo-1', HISTORIA_ID, nuevo());

    const deA = await nombrablesDe(db, MUNDO_ID, HISTORIA_ID);
    const vera = deA.find((n) => n.id === 'vera');
    expect(vera).toMatchObject({ nombre: 'Vera', epiteto: 'la mujer del abrigo verde', conocidoDesdeElInicio: false });
    expect((await nombrablesDe(db, MUNDO_ID, OTRA)).map((n) => n.id)).not.toContain('vera');
    await db.cerrar();
  });
});

describe('/api/mundos/:id/personajes', () => {
  it('no lista los personajes de ninguna partida', async () => {
    const { app, ctx } = await crearServidor({
      rutaPglite: '',
      claveAcceso: 'prueba',
      proveedorModelo: 'simulado',
      anthropicApiKey: '',
    });
    try {
      await app.ready();
      await guardarMundo(ctx.db, mundoDePrueba());
      await guardarPersonaje(ctx.db, personajeDePrueba('kaede', 'Kaede'));
      await crearHistoria(ctx.db, historiaDePrueba());
      await guardarTurno(ctx.db, {
        id: TURNO_RAIZ,
        historiaId: HISTORIA_ID,
        padreId: null,
        indice: 0,
        entradaJugador: '',
        prosa: 'Despiertas.',
        decisionDirector: null,
        notaDelJugador: null,
        coste: null,
        escenaId: null,
        sugerencias: [],
        memoria: 'ok',
        lugarFinal: null,
        creadoEn: new Date().toISOString(),
      });
      await turnoHijo(ctx.db, 'hijo-1', HISTORIA_ID, TURNO_RAIZ, 1);
      await crearPersonajeDePartida(ctx.db, 'hijo-1', HISTORIA_ID, nuevo());

      const entrada = await app.inject({ method: 'POST', url: '/api/entrar', payload: { clave: 'prueba' } });
      const cookie = entrada.headers['set-cookie'] as string;
      const r = await app.inject({ method: 'GET', url: `/api/mundos/${MUNDO_ID}/personajes`, headers: { cookie } });
      expect(r.statusCode).toBe(200);
      const lista = r.json() as { resena: string }[];
      expect(lista).toHaveLength(1);
      expect(JSON.stringify(lista)).not.toContain('Vera');

      const mundos = await app.inject({ method: 'GET', url: '/api/mundos', headers: { cookie } });
      const m = (mundos.json() as { id: string; totalPersonajes: number }[]).find((x) => x.id === MUNDO_ID);
      expect(m?.totalPersonajes).toBe(1);
    } finally {
      await app.close();
      await ctx.db.cerrar();
    }
  });
});
