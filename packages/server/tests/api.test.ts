import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import type { EcoVisible, FichaPersonaje, FijosPersonaje, HistoriaCompleta, MundoResumen } from '@umbral/shared';
import { guardarFecha } from '../src/db/repos/fecha.js';
import { guardarEco } from '../src/db/repos/eco.js';
import { guardarHecho } from '../src/db/repos/memoria.js';
import { crearCabeceraSiFalta } from '../src/db/repos/registro.js';
import { crearServidor } from '../src/index.js';
import { cargarMundosDeDisco } from '../src/worlds/loader.js';
import { aliasOpaco } from '../src/engine/conocidos.js';
import { presentar } from '../src/db/repos/conocidos.js';
import { ProveedorSimulado } from '../src/llm/simulado.js';
import { jsonDeDemostracion } from '../src/llm/demo.js';
import type { Contexto } from '../src/contexto.js';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { carpetaDe, escribirManifiesto } from '../src/engine/retratos/almacen.js';
import { guardarRetratos } from '../src/db/repos/retrato.js';
import { guardarPersonaje } from '../src/db/repos/personaje.js';
import { conocidosDe, nombrablesDe } from '../src/db/repos/conocidos.js';
import { esVisible } from '../src/engine/conocidos.js';
import { fijosDePrueba, personajeDePrueba } from './ayuda.js';

let app: FastifyInstance;
let ctx: Contexto;
let cookie = '';
/** Raíz falsa: las carpetas de retratos de esta suite viven aquí, nunca en el repo. */
let raiz = '';

beforeAll(async () => {
  raiz = await mkdtemp(join(tmpdir(), 'api-retratos-'));
  // Base de datos en memoria y proveedor simulado, forzados aquí además de en
  // vitest.config.ts: esta suite nunca debe llamar a la API de verdad.
  ({ app, ctx } = await crearServidor({
    rutaPglite: '',
    claveAcceso: 'prueba',
    proveedorModelo: 'simulado',
    anthropicApiKey: '',
  }, { raiz }));
  await cargarMundosDeDisco(ctx.db);
  await app.ready();

  const entrada = await app.inject({
    method: 'POST',
    url: '/api/entrar',
    payload: { clave: 'prueba' },
  });
  cookie = entrada.headers['set-cookie'] as string;
});

afterAll(async () => {
  await app.close();
  await ctx.db.cerrar();
  await rm(raiz, { recursive: true, force: true });
});

const auth = () => ({ cookie });

/** Recorre los eventos de un stream SSE ya completo. */
function eventosDe(payload: string): Record<string, unknown>[] {
  return payload
    .split('\n\n')
    .filter((b) => b.startsWith('data: '))
    .map((b) => JSON.parse(b.slice(6)) as Record<string, unknown>);
}

async function crearHistoriaDePrueba(): Promise<string> {
  const respuesta = await app.inject({
    method: 'POST',
    url: '/api/historias',
    headers: auth(),
    payload: {
      mundoId: 'el-ultimo-tren',
      nombreJugador: 'Nadie',
      descripcionJugador: 'Un pasajero con un billete sin destino.',
      protagonistaAdulto: true,
    },
  });
  return (respuesta.json() as { id: string }).id;
}

// ---------------------------------------------------------------------------

describe('acceso', () => {
  it('rechaza las peticiones sin sesión', async () => {
    const r = await app.inject({ method: 'GET', url: '/api/mundos' });
    expect(r.statusCode).toBe(401);
  });

  it('rechaza una clave incorrecta', async () => {
    const r = await app.inject({
      method: 'POST',
      url: '/api/entrar',
      payload: { clave: 'no es esta' },
    });
    expect(r.statusCode).toBe(401);
  });

  it('la ruta de salud es pública y dice si el narrador es real', async () => {
    const r = await app.inject({ method: 'GET', url: '/api/salud' });
    expect(r.statusCode).toBe(200);
    expect(r.json()).toMatchObject({ ok: true, narradorReal: false });
    expect(r.json().aviso).toContain('simulado');
  });
});

describe('biblioteca', () => {
  it('lista los mundos con su recuento de personajes', async () => {
    const r = await app.inject({ method: 'GET', url: '/api/mundos', headers: auth() });
    const mundos = r.json() as MundoResumen[];
    const tren = mundos.find((m) => m.id === 'el-ultimo-tren');
    expect(tren?.nombre).toBe('El último tren');
    expect(tren?.totalPersonajes).toBeGreaterThanOrEqual(12);
  });

  it('crea una historia con su escena de apertura y sus hilos', async () => {
    const id = await crearHistoriaDePrueba();

    const r = await app.inject({ method: 'GET', url: `/api/historias/${id}`, headers: auth() });
    const completa = r.json() as HistoriaCompleta;

    expect(completa.rama).toHaveLength(1);
    expect(completa.rama[0]?.prosa).toContain('traqueteo');
    expect(completa.hilos.length).toBeGreaterThanOrEqual(3);
    // Orso no está presentado: el lector recibe su alias, no su id.
    expect(completa.enEscena.map((p) => p.id)).toEqual([aliasOpaco('orso', id)]);
    // Ni dentro del id de un hilo («…__billete-de-mira») viaja el id de quien no conoces.
    const hilo = completa.hilos.find((h) => h.id.includes('billete-de-'));
    expect(hilo?.id).toBe(`${id}__billete-de-${aliasOpaco('mira', id)}`);
  });

  it('la respuesta de la historia no lleva el registro de la puerta de salida (F9)', async () => {
    const id = await crearHistoriaDePrueba();
    await ctx.db.query(`UPDATE turno SET puerta = $2 WHERE historia_id = $1`, [
      id,
      JSON.stringify({ modo: 'medida', corte: { regla: 'R1', motivo: 'm', frase: 'f', palabrasAntes: 1, antesDelResultado: false }, rechazos: [], cruda: null, confirmadas: [] }),
    ]);
    const { rows } = await ctx.db.query<{ puerta: unknown }>(`SELECT puerta FROM turno WHERE historia_id = $1`, [id]);
    expect(rows[0]!.puerta).not.toBeNull();

    const r = await app.inject({ method: 'GET', url: `/api/historias/${id}`, headers: auth() });
    expect(r.payload).not.toContain('"puerta"');
    expect(r.payload).not.toContain('palabrasAntes');
  });

  it('la historia completa trae sus escenas y el momento de cada turno', async () => {
    const id = await crearHistoriaDePrueba();

    const r = await app.inject({ method: 'GET', url: `/api/historias/${id}`, headers: auth() });
    const completa = r.json() as HistoriaCompleta;

    expect(completa.escenas).toHaveLength(1);
    expect(completa.escenas[0]?.estado).toBe('abierta');

    const primero = completa.rama[0]!;
    expect(completa.momentos[primero.id]).toMatch(/^D1 · /);
    // El tren arranca a las 23:40 de una noche de noviembre.
    expect(completa.momentos[primero.id]).toContain('23:40');
    expect(completa.momentoActual).toContain('23:40');
  });

  describe('la cabecera y el calendario (F7b)', () => {
    const FECHA = (id: string, titulo: string, cuando: string, publica: boolean) => ({
      id, titulo, cuando, sinHora: false, publica, descripcion: 'x',
    });

    async function ponerFechasDelMundo(fechas: unknown[]) {
      await ctx.db.query(`UPDATE mundo SET fechas = $1 WHERE id = 'el-ultimo-tren'`, [JSON.stringify(fechas)]);
    }
    async function leer(id: string): Promise<HistoriaCompleta> {
      const r = await app.inject({ method: 'GET', url: `/api/historias/${id}`, headers: auth() });
      return r.json() as HistoriaCompleta;
    }
    async function jugar(id: string) {
      await app.inject({
        method: 'POST', url: `/api/historias/${id}/turnos`, headers: auth(),
        payload: { entradaJugador: 'Miro por la ventanilla' },
      });
    }

    afterEach(async () => {
      await ponerFechasDelMundo([]);
    });

    it('el segundo pasaje empieza cuando acabó el primero', async () => {
      const id = await crearHistoriaDePrueba();
      await jugar(id);
      const completa = await leer(id);
      const [apertura, segundo] = completa.rama;
      expect(completa.cabeceras[apertura!.id]?.momento).toContain('23:40');
      expect(completa.cabeceras[apertura!.id]?.momento).not.toMatch(/lluvia|niebla|despejado/i);
      expect(completa.cabeceras[segundo!.id]?.momento).toMatch(/^D1 · /);
      expect(completa.cabeceras[segundo!.id]?.momento).toContain('23:40');
    });

    it('el lugar final del turno anterior manda si no es el de la escena', async () => {
      const id = await crearHistoriaDePrueba();
      await jugar(id);
      const antes = await leer(id);
      const [apertura, segundo] = antes.rama;
      expect(antes.cabeceras[segundo!.id]?.lugar).toBe(antes.escenas[0]!.lugar);
      await ctx.db.query(`UPDATE turno SET lugar_final = 'Cocinas' WHERE id = $1`, [apertura!.id]);
      const despues = await leer(id);
      expect(despues.cabeceras[segundo!.id]?.lugar).toBe('Cocinas');
    });

    it('una fecha secreta del mundo no sale ni en el calendario ni en los avisos', async () => {
      await ponerFechasDelMundo([FECHA('trampa', 'Emboscada del revisor', '2026-11-15T10:00', false)]);
      const id = await crearHistoriaDePrueba();
      const r = await app.inject({ method: 'GET', url: `/api/historias/${id}`, headers: auth() });
      expect(r.payload).not.toContain('Emboscada');
      const completa = r.json() as HistoriaCompleta;
      expect(completa.calendario).toEqual([]);
    });

    it('una fecha pública de mañana sale como aviso en el turno que abre escena y en el calendario', async () => {
      await ponerFechasDelMundo([FECHA('llegada', 'Llegada a la estación', '2026-11-15T10:00', true)]);
      const id = await crearHistoriaDePrueba();
      await jugar(id);
      const completa = await leer(id);
      const [apertura, segundo] = completa.rama;
      expect(completa.cabeceras[apertura!.id]?.avisos).toEqual(['Mañana: Llegada a la estación (10:00)']);
      // Dentro de la escena y sin día nuevo, no se repite.
      expect(completa.cabeceras[segundo!.id]?.avisos).toEqual([]);
      expect(completa.calendario).toMatchObject([
        { id: 'llegada', titulo: 'Llegada a la estación', origen: 'mundo', pasada: false },
      ]);
      // El avance del reloj varía: según cruce o no la medianoche, es «hoy» o «mañana».
      expect(completa.calendario[0]!.cuando).toMatch(/^(hoy|mañana) a las 10:00$/);
    });

    it('un pasaje que empieza después de medianoche recibe los avisos de su día y el anterior no', async () => {
      await ponerFechasDelMundo([FECHA('cena', 'Cena del tren', '2026-11-16T10:00', true)]);
      const id = await crearHistoriaDePrueba();
      await jugar(id);
      const antes = await leer(id);
      const [apertura, segundo] = antes.rama;
      // 23:40 + 25 min = las 00:05 del día siguiente.
      await ctx.db.query(`UPDATE turno SET minuto = 25 WHERE id = $1`, [apertura!.id]);
      const completa = await leer(id);
      expect(completa.cabeceras[apertura!.id]?.avisos).toEqual([]);
      expect(completa.cabeceras[segundo!.id]?.avisos).toEqual(['Mañana: Cena del tren (10:00)']);
    });

    it('un turno que abre escena tras un salto empieza donde aterriza la escena', async () => {
      await ponerFechasDelMundo([FECHA('cita', 'Cita en el andén', '2026-11-15T10:00', true)]);
      const id = await crearHistoriaDePrueba();
      await jugar(id);
      const antes = await leer(id);
      const [apertura, segundo] = antes.rama;
      // D1 23:00 al cerrar la apertura; la escena nueva aterriza el D2 a las 07:00.
      await ctx.db.query(`UPDATE turno SET minuto = -40 WHERE id = $1`, [apertura!.id]);
      await ctx.db.query(
        `INSERT INTO escena (id, historia_id, indice, titulo, lugar, minuto_inicio, estado)
         VALUES ('esc-salto', $1, 9, 'Amanecer', 'Andén', 440, 'abierta')`,
        [id],
      );
      await ctx.db.query(`UPDATE turno SET escena_id = 'esc-salto' WHERE id = $1`, [segundo!.id]);
      const completa = await leer(id);
      const cab = completa.cabeceras[segundo!.id]!;
      expect(cab.momento).toContain('07:00');
      expect(cab.momento).toMatch(/^D2 · /);
      expect(cab.avisos).toEqual(['Hoy: Cita en el andén (10:00)']);
    });

    it('el título de una fecha de la partida que nombra a un oculto llega velado', async () => {
      const id = await crearHistoriaDePrueba();
      await jugar(id);
      const { rows } = await ctx.db.query<{ id: string }>(
        `SELECT id FROM turno WHERE historia_id = $1 ORDER BY indice`, [id]);
      await guardarFecha(ctx.db, rows[0]!.id, {
        historiaId: id, titulo: 'Cita con Orso', minuto: 600, sinHora: false, quienes: [], cita: 'x',
      });
      const r = await app.inject({ method: 'GET', url: `/api/historias/${id}`, headers: auth() });
      expect(r.payload).not.toContain('Orso');
      const completa = r.json() as HistoriaCompleta;
      expect(completa.calendario[0]?.titulo).toBe('Cita con el revisor');
    });

    it('el lugar final de cada turno de la rama llega velado (C1)', async () => {
      const id = await crearHistoriaDePrueba();
      await jugar(id);
      const antes = await leer(id);
      await ctx.db.query(`UPDATE turno SET lugar_final = 'Vagón de Orso' WHERE id = $1`, [antes.rama[0]!.id]);
      const r = await app.inject({ method: 'GET', url: `/api/historias/${id}`, headers: auth() });
      expect(r.payload).not.toContain('Orso');
      const completa = r.json() as HistoriaCompleta;
      expect(completa.rama[0]?.lugarFinal).toBe('Vagón del revisor');
    });

    it('el lugar del protagonista dura toda la escena, aunque un turno intermedio no lo diga (I1)', async () => {
      const id = await crearHistoriaDePrueba();
      await jugar(id);
      await jugar(id);
      const antes = await leer(id);
      const [t1, t2, t3] = antes.rama;
      await ctx.db.query(`UPDATE turno SET lugar_final = 'Cocinas' WHERE id = $1`, [t1!.id]);
      await ctx.db.query(`UPDATE turno SET lugar_final = NULL WHERE id = $1`, [t2!.id]);
      const completa = await leer(id);
      expect(completa.cabeceras[t2!.id]?.lugar).toBe('Cocinas');
      expect(completa.cabeceras[t3!.id]?.lugar).toBe('Cocinas');
    });

    it('un aviso con el título de una fecha que nombra a un oculto llega velado', async () => {
      const id = await crearHistoriaDePrueba();
      await jugar(id);
      const antes = await leer(id);
      const [apertura, segundo] = antes.rama;
      // La fecha nace en el primer turno; el segundo pasaje empieza ya el día siguiente.
      await guardarFecha(ctx.db, apertura!.id, {
        historiaId: id, titulo: 'Cita con Orso', minuto: 600, sinHora: false, quienes: [], cita: 'x',
      });
      await ctx.db.query(`UPDATE turno SET minuto = 25 WHERE id = $1`, [apertura!.id]);
      const r = await app.inject({ method: 'GET', url: `/api/historias/${id}`, headers: auth() });
      expect(r.payload).not.toContain('Orso');
      const completa = r.json() as HistoriaCompleta;
      const avisos = completa.cabeceras[segundo!.id]?.avisos ?? [];
      expect(avisos).toHaveLength(1);
      expect(avisos[0]).toContain('Cita con el revisor');
    });

    it('un pasaje no anuncia la fecha que él mismo revela', async () => {
      const id = await crearHistoriaDePrueba();
      const { rows } = await ctx.db.query<{ id: string }>(`SELECT id FROM turno WHERE historia_id = $1`, [id]);
      // Nace en el primer turno y cae esta misma noche: el primer pasaje no la anuncia.
      await guardarFecha(ctx.db, rows[0]!.id, {
        historiaId: id, titulo: 'Plazo del revisor', minuto: 30, sinHora: false, quienes: [], cita: 'x',
      });
      const completa = await leer(id);
      expect(completa.cabeceras[rows[0]!.id]?.avisos).toEqual([]);
      expect(completa.calendario).toHaveLength(1);
    });
  });

  it('se puede pedir un turno que solo salta, sin escribir nada', async () => {
    const id = await crearHistoriaDePrueba();

    const r = await app.inject({
      method: 'POST',
      url: `/api/historias/${id}/turnos`,
      headers: auth(),
      payload: { salto: 'dia_siguiente' },
    });

    expect(r.statusCode).toBe(200);
  });

  it('un turno sin entrada y sin salto se rechaza', async () => {
    const id = await crearHistoriaDePrueba();

    const r = await app.inject({
      method: 'POST',
      url: `/api/historias/${id}/turnos`,
      headers: auth(),
      payload: {},
    });

    expect(r.statusCode).toBe(400);
  });

  it('borra una historia aunque el DELETE traiga content-type json y cuerpo vacío', async () => {
    /*
     * Fastify rechaza de serie un cuerpo vacío con content-type json, y eso es
     * lo que manda medio cliente HTTP en un DELETE. El lector no cae porque
     * solo pone la cabecera cuando hay cuerpo, pero depender de eso es frágil:
     * el fallo llega como un 400 que no se parece en nada a su causa.
     */
    const id = await crearHistoriaDePrueba();

    const r = await app.inject({
      method: 'DELETE',
      url: `/api/historias/${id}`,
      headers: { ...auth(), 'content-type': 'application/json' },
    });

    expect(r.statusCode).toBe(200);

    const lista = await app.inject({ method: 'GET', url: '/api/historias', headers: auth() });
    expect((lista.json() as { id: string }[]).some((h) => h.id === id)).toBe(false);
  });

  it('un cuerpo json mal formado sigue siendo un error', async () => {
    const r = await app.inject({
      method: 'POST',
      url: '/api/historias',
      headers: { ...auth(), 'content-type': 'application/json' },
      payload: '{ esto no es json',
    });
    // 400 y no 500: lo manda el cliente. El analizador de serie lo marcaba
    // así y el nuestro tiene que hacer lo mismo.
    expect(r.statusCode).toBe(400);
  });

  it('rechaza crear una historia en un mundo que no existe', async () => {
    const r = await app.inject({
      method: 'POST',
      url: '/api/historias',
      headers: auth(),
      payload: { mundoId: 'inventado', nombreJugador: 'x', descripcionJugador: 'y' },
    });
    expect(r.statusCode).toBe(404);
  });

  it('devuelve 404 para una historia que no existe', async () => {
    const r = await app.inject({
      method: 'GET',
      url: '/api/historias/no-existe',
      headers: auth(),
    });
    expect(r.statusCode).toBe(404);
  });
});

describe('jugar un turno por SSE', () => {
  it('emite fases, decisión, fragmentos y el turno final', async () => {
    const id = await crearHistoriaDePrueba();

    const r = await app.inject({
      method: 'POST',
      url: `/api/historias/${id}/turnos`,
      headers: auth(),
      payload: { entradaJugador: 'Te incorporas y miras el billete a contraluz.' },
    });

    expect(r.statusCode).toBe(200);
    expect(r.headers['content-type']).toContain('text/event-stream');

    const eventos = eventosDe(r.payload);
    const tipos = eventos.map((e) => e.tipo);

    expect(tipos).toContain('pensando');
    expect(tipos).toContain('decision');
    expect(tipos).toContain('fragmento');
    expect(tipos).toContain('fin');

    const fin = eventos.find((e) => e.tipo === 'fin') as { turno: { prosa: string } };
    expect(fin.turno.prosa.length).toBeGreaterThan(50);

    const fragmentos = eventos
      .filter((e) => e.tipo === 'fragmento')
      .map((e) => e.texto as string)
      .join('');
    expect(fragmentos).toBe(fin.turno.prosa);
  });

  it('el turno queda guardado en la rama', async () => {
    const id = await crearHistoriaDePrueba();
    await app.inject({
      method: 'POST',
      url: `/api/historias/${id}/turnos`,
      headers: auth(),
      payload: { entradaJugador: 'Preguntas por el vagón nueve.' },
    });

    const r = await app.inject({ method: 'GET', url: `/api/historias/${id}`, headers: auth() });
    const completa = r.json() as HistoriaCompleta;
    expect(completa.rama).toHaveLength(2);
    expect(completa.rama[1]?.entradaJugador).toBe('Preguntas por el vagón nueve.');
    expect(completa.rama[1]?.decisionDirector).not.toBeNull();
  });

  it('rechaza un turno vacío', async () => {
    const id = await crearHistoriaDePrueba();
    const r = await app.inject({
      method: 'POST',
      url: `/api/historias/${id}/turnos`,
      headers: auth(),
      payload: { entradaJugador: '' },
    });
    expect(r.statusCode).toBe(400);
  });
});

describe('la tirada que llega al jugador (F8)', () => {
  const ENTRADA = 'Fuerzo la cerradura del compartimento.';
  const CRUDAS = ['"dados"', '"modificador"', '"factores"', '"oposicion"', '"acto"'];

  /** Un turno con tirada contra «normal», jugado por SSE. Devuelve el stream. */
  async function jugarConTiradaPorSse(id: string): Promise<string> {
    const original = ctx.proveedor;
    ctx.proveedor = new ProveedorSimulado({
      alGenerarJson: (o) => jsonDeDemostracion(o),
      alArbitrar: () => ({
        intento: { clave: 'mana', oposicion: 'normal', acto: 'Fuerzo la cerradura del compartimento', factores: [] },
      }),
    });
    try {
      const r = await app.inject({
        method: 'POST',
        url: `/api/historias/${id}/turnos`,
        headers: auth(),
        payload: { entradaJugador: ENTRADA },
      });
      expect(r.statusCode).toBe(200);
      return r.payload;
    } finally {
      ctx.proveedor = original;
    }
  }

  it('el SSE lleva la clave, el resultado y el coste, y nada más de la tirada', async () => {
    const id = await crearHistoriaDePrueba();
    const payload = await jugarConTiradaPorSse(id);
    // La base sí la guarda entera: el turno tuvo tirada de verdad.
    const { rows } = await ctx.db.query<{ tirada: Record<string, unknown> | null }>(
      `SELECT decision_director->'tirada' AS tirada FROM turno WHERE historia_id = $1 ORDER BY indice DESC LIMIT 1`,
      [id],
    );
    expect(rows[0]!.tirada).toHaveProperty('modificador');

    const eventos = eventosDe(payload);
    const decision = eventos.find((e) => e.tipo === 'decision') as { decision: { tirada: unknown } };
    const fin = eventos.find((e) => e.tipo === 'fin') as { turno: { decisionDirector: { tirada: unknown } } };
    for (const tirada of [decision.decision.tirada, fin.turno.decisionDirector.tirada]) {
      expect(Object.keys(tirada as object).sort()).toEqual(['clave', 'coste', 'lineaMotor', 'resultado']);
      expect(tirada).toMatchObject({ clave: 'mana' });
    }
    for (const cruda of CRUDAS) expect(payload).not.toContain(cruda);
  });

  it('GET /api/historias/:id no lleva los dados, el modificador ni los factores', async () => {
    const id = await crearHistoriaDePrueba();
    await jugarConTiradaPorSse(id);
    const r = await app.inject({ method: 'GET', url: `/api/historias/${id}`, headers: auth() });
    expect(r.statusCode).toBe(200);
    const completa = r.json() as HistoriaCompleta;
    const tirada = completa.rama[completa.rama.length - 1]!.decisionDirector!.tirada;
    expect(Object.keys(tirada!).sort()).toEqual(['clave', 'coste', 'lineaMotor', 'resultado']);
    for (const cruda of CRUDAS) expect(r.payload).not.toContain(cruda);
  });
});

describe('lo del motor no llega al jugador (F10)', () => {
  const DEL_MOTOR = ['"rupturaDeBucle"', '"senales"'];

  it('ni el SSE ni la respuesta de la historia traen rupturaDeBucle ni senales', async () => {
    const id = await crearHistoriaDePrueba();
    const r = await app.inject({
      method: 'POST',
      url: `/api/historias/${id}/turnos`,
      headers: auth(),
      payload: { entradaJugador: 'Preguntas por el vagón nueve.' },
    });
    expect(r.statusCode).toBe(200);
    // La base sí lo guarda: el motor escribe sus señales y la ruptura sale de la decisión.
    await ctx.db.query(
      `UPDATE turno SET decision_director = jsonb_set(decision_director, '{senales}', '["hilo"]'::jsonb)
        WHERE historia_id = $1 AND indice = 1`,
      [id],
    );
    const { rows } = await ctx.db.query<{ d: Record<string, unknown> }>(
      `SELECT decision_director AS d FROM turno WHERE historia_id = $1 AND indice = 1`,
      [id],
    );
    expect(rows[0]!.d).toHaveProperty('rupturaDeBucle');
    expect(rows[0]!.d).toHaveProperty('senales');

    const eventos = eventosDe(r.payload);
    const decision = eventos.find((e) => e.tipo === 'decision') as { decision: object };
    const fin = eventos.find((e) => e.tipo === 'fin') as { turno: { decisionDirector: object } };
    for (const d of [decision.decision, fin.turno.decisionDirector]) {
      expect(d).not.toHaveProperty('rupturaDeBucle');
      expect(d).not.toHaveProperty('senales');
    }
    for (const clave of DEL_MOTOR) expect(r.payload).not.toContain(clave);

    const g = await app.inject({ method: 'GET', url: `/api/historias/${id}`, headers: auth() });
    for (const clave of DEL_MOTOR) expect(g.payload).not.toContain(clave);
  });
});

describe('rebobinar por la API', () => {
  it('retrocede y deja la rama con un turno menos', async () => {
    const id = await crearHistoriaDePrueba();
    await app.inject({
      method: 'POST',
      url: `/api/historias/${id}/turnos`,
      headers: auth(),
      payload: { entradaJugador: 'Le enseñas el billete.' },
    });

    let completa = (
      await app.inject({ method: 'GET', url: `/api/historias/${id}`, headers: auth() })
    ).json() as HistoriaCompleta;
    const turnoId = completa.rama[1]!.id;

    const r = await app.inject({
      method: 'POST',
      url: `/api/turnos/${turnoId}/rebobinar`,
      headers: auth(),
    });
    expect(r.statusCode).toBe(200);

    completa = (
      await app.inject({ method: 'GET', url: `/api/historias/${id}`, headers: auth() })
    ).json() as HistoriaCompleta;
    expect(completa.rama).toHaveLength(1);
  });

  it('no deja rebobinar la escena de apertura', async () => {
    const id = await crearHistoriaDePrueba();
    const completa = (
      await app.inject({ method: 'GET', url: `/api/historias/${id}`, headers: auth() })
    ).json() as HistoriaCompleta;

    const r = await app.inject({
      method: 'POST',
      url: `/api/turnos/${completa.rama[0]!.id}/rebobinar`,
      headers: auth(),
    });
    expect(r.statusCode).toBe(400);
  });

  it('regenerar crea una variante hermana y la marca como hojeable', async () => {
    const id = await crearHistoriaDePrueba();
    await app.inject({
      method: 'POST',
      url: `/api/historias/${id}/turnos`,
      headers: auth(),
      payload: { entradaJugador: 'Miras por la ventana.' },
    });

    let completa = (
      await app.inject({ method: 'GET', url: `/api/historias/${id}`, headers: auth() })
    ).json() as HistoriaCompleta;
    const original = completa.rama[1]!.id;

    const r = await app.inject({
      method: 'POST',
      url: `/api/turnos/${original}/regenerar`,
      headers: auth(),
      payload: { nota: 'Menos descripción, más incomodidad.' },
    });
    expect(r.statusCode).toBe(200);

    completa = (
      await app.inject({ method: 'GET', url: `/api/historias/${id}`, headers: auth() })
    ).json() as HistoriaCompleta;

    expect(completa.rama).toHaveLength(2);
    expect(completa.rama[1]?.id).not.toBe(original);
    expect(completa.rama[1]?.notaDelJugador).toBe('Menos descripción, más incomodidad.');
    // La variante descartada sigue ahí, y la interfaz puede ofrecer hojearla.
    const info = completa.variantes[completa.rama[1]!.id];
    expect(info?.total).toBe(2);

    // Hacen falta los IDENTIFICADORES, no solo el recuento: con un "2 de 2" el
    // lector sabe que existe otra version y no tiene forma de ir a ella. Fue
    // exactamente el fallo: el hojeo estaba construido en el servidor y la
    // interfaz nunca lo exponia.
    expect(info?.ids).toHaveLength(2);
    expect(info?.ids).toContain(original);
    expect(info?.ids).toContain(completa.rama[1]!.id);
    expect(info?.ids[info.posicion]).toBe(completa.rama[1]!.id);
  });
});

describe('memoria', () => {
  it('se puede consultar, anclar y borrar un hecho', async () => {
    const id = await crearHistoriaDePrueba();
    await app.inject({
      method: 'POST',
      url: `/api/historias/${id}/turnos`,
      headers: auth(),
      payload: { entradaJugador: 'Le dices a Orso que no recuerdas haber subido.' },
    });

    const memoria = (
      await app.inject({ method: 'GET', url: `/api/historias/${id}/memoria`, headers: auth() })
    ).json() as { hechos: { id: string; anclado: boolean }[] };
    expect(memoria.hechos.length).toBeGreaterThan(0);

    const hechoId = memoria.hechos[0]!.id;

    await app.inject({
      method: 'PATCH',
      url: `/api/hechos/${hechoId}`,
      headers: auth(),
      payload: { anclado: true },
    });
    let tras = (
      await app.inject({ method: 'GET', url: `/api/historias/${id}/memoria`, headers: auth() })
    ).json() as { hechos: { id: string; anclado: boolean }[] };
    expect(tras.hechos.find((h) => h.id === hechoId)?.anclado).toBe(true);

    await app.inject({ method: 'DELETE', url: `/api/hechos/${hechoId}`, headers: auth() });
    tras = (
      await app.inject({ method: 'GET', url: `/api/historias/${id}/memoria`, headers: auth() })
    ).json() as { hechos: { id: string; anclado: boolean }[] };
    expect(tras.hechos.find((h) => h.id === hechoId)).toBeUndefined();
  });
});

describe('ficha de personaje', () => {
  it('devuelve al personaje con sus rasgos y su arco', async () => {
    const id = await crearHistoriaDePrueba();
    const r = await app.inject({
      method: 'GET',
      url: `/api/historias/${id}/personajes/orso`,
      headers: auth(),
    });
    expect(r.statusCode).toBe(200);
    const ficha = r.json() as { personaje: { nombre: string }; rasgos: unknown[]; arco: unknown[] };
    // Sin presentar, la ficha lleva su epíteto.
    expect(ficha.personaje.nombre).toBe('El revisor');
    expect(ficha.rasgos.length).toBeGreaterThan(0);
    expect(ficha.arco).toEqual([]);
  });

  // El expediente contiene los secretos que el personaje aun no ha contado.
  // Enseñarlos reventaria los misterios del mundo en el primer turno, asi que
  // no pueden ni salir del servidor: quitarlos solo de la pantalla los dejaba
  // viajando por la red.
  it('NUNCA envía el expediente al cliente', async () => {
    const id = await crearHistoriaDePrueba();
    const r = await app.inject({
      method: 'GET',
      url: `/api/historias/${id}/personajes/orso`,
      headers: auth(),
    });
    const ficha = r.json() as { personaje: { expediente: string | null } };
    expect(ficha.personaje.expediente).toBeNull();
    // Y el secreto concreto no aparece por ningun lado del cuerpo. Se busca la
    // frase y no la palabra: "registro" es también el nombre de un campo.
    expect(r.payload).not.toContain('Orso lleva el registro');
    expect(r.payload).not.toContain('tapas de piel');
  });

  it('en su lugar manda lo que el jugador ha presenciado', async () => {
    const id = await crearHistoriaDePrueba();
    const r = await app.inject({
      method: 'GET',
      url: `/api/historias/${id}/personajes/orso`,
      headers: auth(),
    });
    const ficha = r.json() as { loQueSabes: unknown[] };
    expect(Array.isArray(ficha.loQueSabes)).toBe(true);
  });

  it('un personaje dormido también tiene ficha, con su reseña', async () => {
    const id = await crearHistoriaDePrueba();
    const r = await app.inject({
      method: 'GET',
      url: `/api/historias/${id}/personajes/hanne`,
      headers: auth(),
    });
    const ficha = r.json() as { personaje: { expediente: string | null; resena: string } };
    expect(ficha.personaje.expediente).toBeNull();
    expect(ficha.personaje.resena.length).toBeGreaterThan(20);
  });
});

describe('la sesión sobrevive a un reinicio del servidor', () => {
  // Las sesiones vivían en memoria, así que cada reinicio cerraba la sesión y
  // en desarrollo —donde el servidor se reinicia con cada cambio— acababas
  // metiendo la clave cada dos minutos.
  it('una cookie emitida por otro proceso sigue valiendo', async () => {
    const otro = await crearServidor({
      rutaPglite: '',
      claveAcceso: 'prueba',
      proveedorModelo: 'simulado',
      anthropicApiKey: '',
    });
    await otro.app.ready();

    const entrada = await otro.app.inject({
      method: 'POST',
      url: '/api/entrar',
      payload: { clave: 'prueba' },
    });
    const cookieAjena = entrada.headers['set-cookie'] as string;

    // Esa cookie, en el servidor original, tiene que valer igual.
    const r = await app.inject({
      method: 'GET',
      url: '/api/mundos',
      headers: { cookie: cookieAjena },
    });
    expect(r.statusCode).toBe(200);

    await otro.app.close();
    await otro.ctx.db.cerrar();
  });

  it('una cookie firmada con otra clave no vale', async () => {
    const otro = await crearServidor({
      rutaPglite: '',
      claveAcceso: 'otra-clave-distinta',
      proveedorModelo: 'simulado',
      anthropicApiKey: '',
    });
    await otro.app.ready();

    const entrada = await otro.app.inject({
      method: 'POST',
      url: '/api/entrar',
      payload: { clave: 'otra-clave-distinta' },
    });

    const r = await app.inject({
      method: 'GET',
      url: '/api/mundos',
      headers: { cookie: entrada.headers['set-cookie'] as string },
    });
    expect(r.statusCode).toBe(401);

    await otro.app.close();
    await otro.ctx.db.cerrar();
  });
});

describe('el registro por la API', () => {
  it('el registro del jugador se genera la primera vez que se pide', async () => {
    const id = await crearHistoriaDePrueba();
    const r = await app.inject({
      method: 'GET',
      url: `/api/historias/${id}/registro`,
      headers: auth(),
    });
    expect(r.statusCode).toBe(200);
    expect((r.json() as { propio: boolean }).propio).toBe(true);

    const completa = (
      await app.inject({ method: 'GET', url: `/api/historias/${id}`, headers: auth() })
    ).json() as HistoriaCompleta;
    expect(completa.registroNovedad).toBe(false);
  });

  describe('las tiradas del registro (F8)', () => {
    const TIRADA = {
      clave: 'mana',
      oposicion: 'orso',
      acto: 'Intentas apagar la lámpara con un conjuro',
      factores: [],
      modificador: 2,
      dados: [4, 6],
      resultado: 'exito_con_coste',
      coste: 'quedas agotado',
    };

    async function jugarConTirada(id: string, tirada: unknown): Promise<string> {
      await app.inject({
        method: 'POST',
        url: `/api/historias/${id}/turnos`,
        headers: auth(),
        payload: { entradaJugador: 'Miro por la ventanilla' },
      });
      const { rows } = await ctx.db.query<{ id: string }>(
        `SELECT id FROM turno WHERE historia_id = $1 ORDER BY indice DESC LIMIT 1`,
        [id],
      );
      await ctx.db.query(
        `UPDATE turno SET decision_director = jsonb_set(decision_director, '{tirada}', $2::jsonb) WHERE id = $1`,
        [rows[0]!.id, JSON.stringify(tirada)],
      );
      return rows[0]!.id;
    }

    async function registro(id: string) {
      const r = await app.inject({ method: 'GET', url: `/api/historias/${id}/registro`, headers: auth() });
      return r;
    }

    it('la letra del oponente sigue la regla de la ficha ajena: nada hasta 25, sin signo hasta 60, entera después', async () => {
      const id = await crearHistoriaDePrueba();
      await ctx.db.query(
        `UPDATE personaje SET fijos = jsonb_set(fijos, '{bandas}', '{"mana":"B+"}') WHERE id = 'orso'`,
      );
      await jugarConTirada(id, TIRADA);
      await crearCabeceraSiFalta(ctx.db, {
        historiaId: id, personajeId: 'orso', titulo: '', afiliacion: '', estado: '', dinero: 0, conocimiento: 0, estadoVerificado: true,
      });
      const contraCon = async (conocimiento: number) => {
        await ctx.db.query(
          `UPDATE ficha SET conocimiento = $3 WHERE historia_id = $1 AND personaje_id = $2`,
          [id, 'orso', conocimiento],
        );
        return ((await registro(id)).json() as { tiradas: { contra: string }[] }).tiradas[0]!.contra;
      };
      expect(await contraCon(25)).toBe('El revisor');
      expect(await contraCon(26)).toBe('El revisor (B)');
      expect(await contraCon(60)).toBe('El revisor (B)');
      expect(await contraCon(61)).toBe('El revisor (B+)');
    });

    it('trae una línea por tirada: clave, contra quién, resultado y coste, sin dados', async () => {
      const id = await crearHistoriaDePrueba();
      await ctx.db.query(
        `UPDATE personaje SET fijos = jsonb_set(fijos, '{bandas}', '{"mana":"B"}') WHERE id = 'orso'`,
      );
      const turnoId = await jugarConTirada(id, TIRADA);
      const r = await registro(id);
      expect(r.statusCode).toBe(200);
      const { tiradas } = r.json() as {
        tiradas: { turnoId: string; momento: string; clave: string; contra: string; resultado: string; coste: string | null }[];
      };
      expect(tiradas).toHaveLength(1);
      expect(tiradas[0]).toMatchObject({
        turnoId,
        clave: 'Maña',
        contra: 'El revisor',
        resultado: 'éxito con coste',
        coste: 'quedas agotado',
      });
      expect(tiradas[0]!.momento).not.toBe('');
      // Nunca los dados, el modificador ni el valor.
      expect(JSON.stringify(tiradas)).not.toMatch(/dados|modificador|"valor"|\[4,6\]/);
      // El nombre de un oponente no presentado llega como su epíteto.
      expect(r.payload).not.toContain('Orso');
    });

    it('un obstáculo llega con su dificultad en palabras, y un fallo sin coste lleva coste null', async () => {
      const id = await crearHistoriaDePrueba();
      await ctx.db.query(
        `UPDATE mundo SET sistema = jsonb_set(
           COALESCE(sistema, '{}'::jsonb), '{obstaculos}',
           '[{"id":"puerta-archivo","nombre":"la puerta del archivo","lugar":"Archivo","clase":"dificil"}]'
         ) WHERE id = 'el-ultimo-tren'`,
      );
      await jugarConTirada(id, {
        ...TIRADA,
        clave: 'nervio',
        oposicion: 'puerta-archivo',
        resultado: 'fallo',
        coste: null,
      });
      const { tiradas } = (await registro(id)).json() as {
        tiradas: { clave: string; contra: string; resultado: string; coste: string | null }[];
      };
      expect(tiradas[0]).toMatchObject({ contra: 'la puerta del archivo (difícil)', resultado: 'fallo', coste: null });
    });

    it('sin tirada, la lista va vacía; y el registro de otro personaje no la lleva', async () => {
      const id = await crearHistoriaDePrueba();
      expect(((await registro(id)).json() as { tiradas: unknown[] }).tiradas).toEqual([]);
      await jugarConTirada(id, TIRADA);
      const ficha = await app.inject({
        method: 'GET',
        url: `/api/historias/${id}/personajes/orso`,
        headers: auth(),
      });
      const registroAjeno = (ficha.json() as { registro: { tiradas: unknown[] } | null }).registro;
      expect(registroAjeno).not.toBeNull();
      expect(registroAjeno!.tiradas).toEqual([]);
    });
  });
});

describe('lo que se dice por la API', () => {
  it('solo enseña los ecos que te han llegado y marca los falsos', async () => {
    const id = await crearHistoriaDePrueba();
    await app.inject({
      method: 'POST',
      url: `/api/historias/${id}/turnos`,
      headers: auth(),
      payload: { entradaJugador: 'Miro por la ventanilla' },
    });
    const antes = (
      await app.inject({ method: 'GET', url: `/api/historias/${id}`, headers: auth() })
    ).json() as HistoriaCompleta;
    expect(antes.ecosNovedad).toBe(false);

    await guardarHecho(ctx.db, {
      id: `${id}-h`,
      historiaId: id,
      turnoOrigenId: antes.rama[0]!.id,
      texto: 'Algo ocurrio en el vagon',
      cita: null,
      importancia: 3,
      anclado: false,
      superadoPor: null,
      entidades: [],
      testigos: ['orso'],
      alcance: 'publico',
      ecosRevisado: false,
      creadoEn: new Date().toISOString(),
    });
    const base = {
      historiaId: id,
      hechoId: `${id}-h`,
      turnoOrigenId: antes.rama[0]!.id,
      desde: 'orso',
      hacia: 'mira',
      salto: 1 as const,
      fiel: true,
      motivo: 'm',
      tipoMotivo: 'chisme' as const,
      medio: 'habladurias',
      reaccion: 'baja' as const,
      naturaleza: 'recelo',
      llegaEn: 100,
      aplicado: true,
    };
    await guardarEco(ctx.db, {
      ...base,
      id: `${id}-e1`,
      version: 'Dicen que robaste el billete.',
      fiel: false,
      alJugadorEn: 1, alJugadorMedio: null, alJugadorQuien: null,
    });
    await guardarEco(ctx.db, {
      ...base,
      id: `${id}-e2`,
      hacia: 'orso',
      version: 'VERSION-SECRETA-AUN-NO-LLEGADA',
      alJugadorEn: null, alJugadorMedio: null, alJugadorQuien: null,
    });

    const r = await app.inject({
      method: 'GET',
      url: `/api/historias/${id}/ecos`,
      headers: auth(),
    });
    expect(r.statusCode).toBe(200);
    const ecos = r.json() as EcoVisible[];
    expect(ecos).toHaveLength(1);
    expect(ecos[0]).toMatchObject({
      version: 'Dicen que robaste el billete.',
      falsa: true,
      medio: 'habladurias',
    });
    expect(ecos[0]!.cuando).toMatch(/^D\d+ · \d{2}:\d{2}$/);
    expect(r.payload).not.toContain('VERSION-SECRETA-AUN-NO-LLEGADA');

    const completa = (
      await app.inject({ method: 'GET', url: `/api/historias/${id}`, headers: auth() })
    ).json() as HistoriaCompleta;
    expect(completa.ecosNovedad).toBe(true);
    expect(completa.tituloEcos).toBe('Lo que se dice en el tren');
  });

  it('enseña cómo te llegó cada eco, nunca de quién salió', async () => {
    const id = await crearHistoriaDePrueba();
    await app.inject({
      method: 'POST',
      url: `/api/historias/${id}/turnos`,
      headers: auth(),
      payload: { entradaJugador: 'Miro por la ventanilla' },
    });
    const antes = (
      await app.inject({ method: 'GET', url: `/api/historias/${id}`, headers: auth() })
    ).json() as HistoriaCompleta;
    await guardarHecho(ctx.db, {
      id: `${id}-hc`, historiaId: id, turnoOrigenId: antes.rama[0]!.id, texto: 'Algo ocurrio', cita: null,
      importancia: 3, anclado: false, superadoPor: null, entidades: [], testigos: ['orso'],
      alcance: 'publico', ecosRevisado: true, creadoEn: new Date().toISOString(),
    });
    const base = {
      historiaId: id, hechoId: `${id}-hc`, turnoOrigenId: antes.rama[0]!.id, desde: 'orso',
      salto: 1 as const, fiel: true, motivo: 'm', tipoMotivo: 'chisme' as const, medio: 'habladurias',
      reaccion: 'baja' as const, naturaleza: 'recelo', llegaEn: 100, aplicado: true, alJugadorEn: 1,
    };
    // Por una nota: ni cara ni origen.
    await guardarEco(ctx.db, {
      ...base, id: `${id}-nota`, hacia: 'mira', version: 'POR-NOTA',
      alJugadorMedio: 'una nota', alJugadorQuien: null,
    });
    // Te lo dijo Bosc en escena: se ve a Bosc, no a Orso. Bosc ya se ha presentado.
    await presentar(ctx.db, antes.rama[0]!.id, id, 'bosc');
    await guardarEco(ctx.db, {
      ...base, id: `${id}-voz`, hacia: 'bosc', version: 'EN-PERSONA',
      alJugadorMedio: 'en persona', alJugadorQuien: 'bosc',
    });
    const ecos = (
      await app.inject({ method: 'GET', url: `/api/historias/${id}/ecos`, headers: auth() })
    ).json() as EcoVisible[];
    const nota = ecos.find((e) => e.version === 'POR-NOTA')!;
    const voz = ecos.find((e) => e.version === 'EN-PERSONA')!;
    expect(nota).toMatchObject({ medio: 'una nota', quien: null });
    expect(voz.medio).toBe('en persona');
    expect(voz.quien).toBe('Doctor Bosc');
    expect(JSON.stringify(ecos)).not.toMatch(/orso/i);
  });

  it('un eco cuyo origen no esta en la rama activa no se enseña ni enciende el punto', async () => {
    const id = await crearHistoriaDePrueba();
    const otra = await crearHistoriaDePrueba();
    await app.inject({
      method: 'POST',
      url: `/api/historias/${id}/turnos`,
      headers: auth(),
      payload: { entradaJugador: 'Miro por la ventanilla' },
    });
    const propia = (
      await app.inject({ method: 'GET', url: `/api/historias/${id}`, headers: auth() })
    ).json() as HistoriaCompleta;
    const ajena = (
      await app.inject({ method: 'GET', url: `/api/historias/${otra}`, headers: auth() })
    ).json() as HistoriaCompleta;
    await guardarHecho(ctx.db, {
      id: `${id}-hx`,
      historiaId: id,
      turnoOrigenId: propia.rama[0]!.id,
      texto: 'Algo en otra rama',
      cita: null,
      importancia: 3,
      anclado: false,
      superadoPor: null,
      entidades: [],
      testigos: ['orso'],
      alcance: 'publico',
      ecosRevisado: false,
      creadoEn: new Date().toISOString(),
    });
    await guardarEco(ctx.db, {
      id: `${id}-ex`,
      historiaId: id,
      hechoId: `${id}-hx`,
      turnoOrigenId: ajena.rama[0]!.id,
      desde: 'orso',
      hacia: 'mira',
      salto: 1,
      version: 'De una rama descartada',
      fiel: true,
      motivo: 'm',
      tipoMotivo: 'chisme',
      medio: 'habladurias',
      reaccion: 'baja',
      naturaleza: 'recelo',
      llegaEn: 100,
      aplicado: true,
      alJugadorEn: 1, alJugadorMedio: null, alJugadorQuien: null,
    });
    const r = await app.inject({ method: 'GET', url: `/api/historias/${id}/ecos`, headers: auth() });
    expect(r.json()).toEqual([]);
    const completa = (
      await app.inject({ method: 'GET', url: `/api/historias/${id}`, headers: auth() })
    ).json() as HistoriaCompleta;
    expect(completa.ecosNovedad).toBe(false);
  });
});

describe('coste', () => {
  it('GET /api/coste pide sesión y devuelve el resumen', async () => {
    expect((await app.inject({ method: 'GET', url: '/api/coste' })).statusCode).toBe(401);
    const r = await app.inject({ method: 'GET', url: '/api/coste?ultimosTurnos=30', headers: auth() });
    expect(r.statusCode).toBe(200);
    expect(r.json()).toMatchObject({ alcance: { ultimosTurnos: 30 }, porPaso: expect.any(Array) });
  });
});

describe('la edad del protagonista', () => {
  const crear = (mundoId: string, extra: Record<string, unknown> = {}) =>
    app.inject({
      method: 'POST',
      url: '/api/historias',
      headers: auth(),
      payload: { mundoId, nombreJugador: 'Nadie', descripcionJugador: 'Alguien que acaba de llegar.', ...extra },
    });
  const menorDe = async (id: string) =>
    ((await app.inject({ method: 'GET', url: `/api/historias/${id}`, headers: auth() })).json() as HistoriaCompleta)
      .historia.protagonistaMenor;
  const idDe = (r: { json: () => unknown }) => (r.json() as { id: string }).id;

  it('GET /api/mundos dice qué fija cada mundo', async () => {
    const mundos = (await app.inject({ method: 'GET', url: '/api/mundos', headers: auth() })).json() as MundoResumen[];
    const de = (id: string) => mundos.find((m) => m.id === id)?.protagonista;
    expect(de('ua-el-asiento-vacio')).toEqual({ menor: 'si' });
    expect(de('la-septima-invocacion')).toEqual({ menor: 'no' });
    expect(de('el-ultimo-tren')).toEqual({ menor: 'libre' });
  });

  it('U.A. fija al protagonista como menor aunque se envíe protagonistaAdulto', async () => {
    const r = await crear('ua-el-asiento-vacio', { protagonistaAdulto: true });
    expect(r.statusCode).toBe(201);
    expect(await menorDe(idDe(r))).toBe(true);
  });

  it('La Séptima Invocación lo fija como adulto', async () => {
    const r = await crear('la-septima-invocacion', { protagonistaAdulto: false });
    expect(await menorDe(idDe(r))).toBe(false);
  });

  it('en un mundo libre, sin respuesta no se crea la partida', async () => {
    expect((await crear('el-ultimo-tren')).statusCode).toBe(400);
  });

  it('en un mundo libre, decide la respuesta del formulario', async () => {
    expect(await menorDe(idDe(await crear('el-ultimo-tren', { protagonistaAdulto: true })))).toBe(false);
    expect(await menorDe(idDe(await crear('el-ultimo-tren', { protagonistaAdulto: false })))).toBe(true);
  });

  it('ni la ficha ni la lista de personajes llevan los parentescos secretos', async () => {
    const id = await crearHistoriaDePrueba();
    const conSecretos: FijosPersonaje = {
      menor: false, edad: null, alias: [], rasgos: [],
      parentescos: [
        { con: 'mira', relacion: 'hermano', secreto: true },
        { con: 'bosc', relacion: 'primo', secreto: false },
      ],
      sinParentesco: [{ con: 'sabel', secreto: true }],
    };
    await ctx.db.query(`UPDATE personaje SET fijos = $1 WHERE id = 'orso'`, [JSON.stringify(conSecretos)]);

    try {
      const ficha = (await app.inject({
        method: 'GET', url: `/api/historias/${id}/personajes/orso`, headers: auth(),
      })).json() as { personaje: { fijos: FijosPersonaje } };
      expect(ficha.personaje.fijos.parentescos).toEqual([
        { con: aliasOpaco('bosc', id), relacion: 'primo', secreto: false },
      ]);
      expect(ficha.personaje.fijos.sinParentesco).toEqual([]);

      const lista = (await app.inject({
        method: 'GET', url: '/api/mundos/el-ultimo-tren/personajes', headers: auth(),
      })).json() as { id: string; fijos: FijosPersonaje }[];
      expect(JSON.stringify(lista.find((p) => p.id === aliasOpaco('orso', 'el-ultimo-tren'))?.fijos)).not.toContain('"secreto":true');
    } finally {
      await cargarMundosDeDisco(ctx.db); // devuelve a Orso sus datos del mundo
    }
  });

  it('la lista de personajes de un mundo no envía ningún expediente', async () => {
    const { rows } = await ctx.db.query<{ n: string }>(
      `SELECT count(*) AS n FROM personaje WHERE mundo_id = 'el-ultimo-tren' AND expediente IS NOT NULL`,
    );
    expect(Number(rows[0]?.n)).toBeGreaterThan(0); // el mundo sí tiene expedientes

    const lista = (await app.inject({
      method: 'GET', url: '/api/mundos/el-ultimo-tren/personajes', headers: auth(),
    })).json() as { id: string; expediente: string | null }[];
    expect(lista.length).toBeGreaterThan(0);
    expect(lista.filter((p) => p.expediente !== null)).toEqual([]);
  });
});

describe('quien no está presentado no sale por la API', () => {
  const ORSO = 'Orso Vainbrecht';

  /** Añade a la apertura una frase con el nombre de Orso, que nadie ha presentado. */
  async function historiaConOrsoEnLaProsa(): Promise<string> {
    const id = await crearHistoriaDePrueba();
    await ctx.db.query(
      `UPDATE turno SET prosa = prosa || $2 WHERE historia_id = $1`,
      [id, `\n\n${ORSO} se detiene junto a tu asiento.`],
    );
    return id;
  }

  it('GET /api/historias/:id no lleva su nombre ni su id, y sí su alias', async () => {
    const id = await historiaConOrsoEnLaProsa();
    const r = await app.inject({ method: 'GET', url: `/api/historias/${id}`, headers: auth() });
    expect(r.statusCode).toBe(200);
    expect(r.payload).not.toContain('Orso');
    expect(r.payload).not.toContain('Vainbrecht');
    expect(r.payload).not.toContain('"orso"');
    expect(r.payload).toContain(aliasOpaco('orso', id));
    const completa = r.json() as HistoriaCompleta;
    expect(completa.etiquetas?.[aliasOpaco('orso', id)]).toBe('el revisor');
    expect(completa.rama[0]!.prosa).toContain('El revisor se detiene junto a tu asiento.');
  });

  it('una vez presentado, se ve su nombre y su id', async () => {
    const id = await historiaConOrsoEnLaProsa();
    const { rows } = await ctx.db.query<{ id: string }>(`SELECT id FROM turno WHERE historia_id = $1`, [id]);
    await presentar(ctx.db, rows[0]!.id, id, 'orso');
    const r = await app.inject({ method: 'GET', url: `/api/historias/${id}`, headers: auth() });
    expect(r.payload).toContain(ORSO);
    expect((r.json() as HistoriaCompleta).etiquetas?.orso).toBe(ORSO);
  });

  it('el stream de un turno no lleva su nombre ni su id', async () => {
    const id = await crearHistoriaDePrueba();
    const original = ctx.proveedor;
    ctx.proveedor = new ProveedorSimulado({
      alGenerarJson: (o) => {
        const v = jsonDeDemostracion(o) as Record<string, unknown>;
        if (!('enEscena' in v)) return v;
        return {
          ...v,
          salen: [{ personajeId: 'mira', motivo: 'Mira Tallon se va al vagón cuatro' }],
          reacciones: [
            { personajeId: 'orso', aQue: 'a tu billete', desde: `el reglamento de ${ORSO}`, hacia: 'se_queda' },
          ],
        };
      },
      alGenerarTexto: () =>
        `${ORSO} te mira el billete. Detrás, Mira Tallon se levanta.\n\n—Me temo que es una irregularidad —dice ${ORSO}.`,
    });
    let payload: string;
    try {
      const r = await app.inject({
        method: 'POST',
        url: `/api/historias/${id}/turnos`,
        headers: auth(),
        payload: { entradaJugador: 'Le enseño el billete.' },
      });
      expect(r.statusCode).toBe(200);
      payload = r.payload;
    } finally {
      ctx.proveedor = original;
    }
    for (const prohibido of ['Orso', 'Vainbrecht', 'Tallon', '"orso"', '"mira"']) {
      expect(payload).not.toContain(prohibido);
    }
    const eventos = eventosDe(payload);
    const decision = eventos.find((e) => e.tipo === 'decision') as {
      decision: { reacciones: { personajeId: string; desde: string }[] };
      etiquetas: Record<string, string>;
    };
    const alias = aliasOpaco('orso', id);
    expect(decision.etiquetas[alias]).toBe('el revisor');
    expect(decision.decision.reacciones[0]).toMatchObject({ personajeId: alias, desde: 'el reglamento del revisor' });

    const fin = eventos.find((e) => e.tipo === 'fin') as { turno: { prosa: string } };
    const fragmentos = eventos
      .filter((e) => e.tipo === 'fragmento')
      .map((e) => e.texto as string)
      .join('');
    expect(fragmentos).toBe(fin.turno.prosa);
    expect(fin.turno.prosa).toContain('El revisor te mira el billete.');
  });

  /**
   * Juega un turno en que el Director propone presentar a Orso y el Narrador
   * escribe `prosa`, con la puerta en `modo`. Devuelve los fragmentos unidos y
   * la prosa del turno que da GET /api/historias/:id.
   */
  async function turnoConPresentacion(prosa: string, modo: 'medida' | 'corte') {
    const id = await crearHistoriaDePrueba();
    const original = ctx.proveedor;
    const modoAntes = process.env.MODO_PUERTA_PRUEBAS;
    process.env.MODO_PUERTA_PRUEBAS = modo;
    ctx.proveedor = new ProveedorSimulado({
      alGenerarJson: (o) => {
        const v = jsonDeDemostracion(o) as Record<string, unknown>;
        if (!('enEscena' in v)) return v;
        return {
          ...v,
          reacciones: [{ personajeId: 'orso', aQue: 'a tu pregunta', desde: 'su oficio', hacia: 'se_queda' }],
          presenta: ['orso'],
        };
      },
      alGenerarTexto: () => prosa,
    });
    let payload: string;
    try {
      const r = await app.inject({
        method: 'POST',
        url: `/api/historias/${id}/turnos`,
        headers: auth(),
        payload: { entradaJugador: 'Le pregunto al revisor cómo se llama.' },
      });
      expect(r.statusCode).toBe(200);
      payload = r.payload;
    } finally {
      ctx.proveedor = original;
      if (modoAntes === undefined) delete process.env.MODO_PUERTA_PRUEBAS;
      else process.env.MODO_PUERTA_PRUEBAS = modoAntes;
    }
    const fragmentos = eventosDe(payload)
      .filter((e) => e.tipo === 'fragmento')
      .map((e) => e.texto as string)
      .join('');
    const completa = (await app.inject({ method: 'GET', url: `/api/historias/${id}`, headers: auth() })).json() as HistoriaCompleta;
    // Con Orso presentado, la historia rompería las pruebas que miran la lista entera.
    await app.inject({ method: 'DELETE', url: `/api/historias/${id}`, headers: auth() });
    return { payload, fragmentos, guardada: completa.rama.at(-1)!.prosa };
  }

  const PRESENTACION = `El revisor se detiene junto a tu asiento.\n\n—${ORSO} —dice, con una inclinación breve—. Revisor de este tren.\n\n${ORSO} espera con la mano abierta.`;

  it('una presentación aceptada por la puerta se ve en el stream igual que al recargar (corte)', async () => {
    const { fragmentos, guardada } = await turnoConPresentacion(PRESENTACION, 'corte');
    expect(guardada).toContain(`—${ORSO} —dice`);
    expect(fragmentos).toBe(guardada);
  });

  it('en medida, la réplica que presenta sale antes de que la puerta la acepte: velada; lo que sigue, con el nombre', async () => {
    // Medida suelta el texto antes de validar la frase: el nombre no puede salir antes de que se acepte.
    const { fragmentos, guardada } = await turnoConPresentacion(PRESENTACION, 'medida');
    expect(guardada).toBe(PRESENTACION);
    expect(fragmentos).toBe(PRESENTACION.replace(`—${ORSO} —dice`, '—El revisor —dice'));
  });

  for (const modo of ['medida', 'corte'] as const) {
    it(`sin réplica que lo presente, el nombre no sale ni en el stream ni al recargar (${modo})`, async () => {
      const { payload, guardada } = await turnoConPresentacion(
        `El revisor se detiene junto a tu asiento. ${ORSO} espera con la mano abierta.`,
        modo,
      );
      expect(payload).not.toContain('Orso');
      expect(payload).not.toContain('Vainbrecht');
      expect(guardada).not.toContain('Orso');
    });
  }

  it('GET /api/historias/:id/personajes/<alias> responde igual que con el id', async () => {
    const id = await crearHistoriaDePrueba();
    const conId = await app.inject({ method: 'GET', url: `/api/historias/${id}/personajes/orso`, headers: auth() });
    const conAlias = await app.inject({
      method: 'GET',
      url: `/api/historias/${id}/personajes/${aliasOpaco('orso', id)}`,
      headers: auth(),
    });
    expect(conAlias.statusCode).toBe(200);
    expect(conAlias.json()).toEqual(conId.json());
    expect(conAlias.payload).not.toContain('Vainbrecht');

    const inventado = await app.inject({
      method: 'GET',
      url: `/api/historias/${id}/personajes/px-000000`,
      headers: auth(),
    });
    expect(inventado.statusCode).toBe(404);
  });

  it('GET /api/mundos/:id/personajes no lleva el nombre de quien no se conoce desde el inicio', async () => {
    const r = await app.inject({ method: 'GET', url: '/api/mundos/el-ultimo-tren/personajes', headers: auth() });
    expect(r.statusCode).toBe(200);
    expect(r.payload).not.toContain('Vainbrecht');
    expect(r.payload).not.toContain('Orso');
    // Ni el id: sin partida, el alias se calcula con el mundo.
    expect(r.payload).not.toContain('"orso"');
    const lista = r.json() as { id: string; nombre: string; fijos: FijosPersonaje }[];
    const orso = lista.find((p) => p.id === aliasOpaco('orso', 'el-ultimo-tren'));
    expect(orso?.nombre).toBe('el revisor');
    // Los vínculos de parentesco tampoco llevan ids en claro.
    for (const p of lista) {
      for (const e of [...p.fijos.parentescos, ...p.fijos.sinParentesco]) expect(e.con).toMatch(/^px-/);
    }
  });

  it('G8 en U.A.: la ficha de Aizawa y la de Shinso no llevan el nombre de Aizawa', async () => {
    const creada = await app.inject({
      method: 'POST',
      url: '/api/historias',
      headers: auth(),
      payload: { mundoId: 'ua-el-asiento-vacio', nombreJugador: 'Nadie', descripcionJugador: 'Alguien que acaba de llegar.' },
    });
    const id = (creada.json() as { id: string }).id;
    for (const quien of ['aizawa', 'shinso']) {
      const r = await app.inject({
        method: 'GET',
        url: `/api/historias/${id}/personajes/${aliasOpaco(quien, id)}`,
        headers: auth(),
      });
      expect(r.statusCode).toBe(200);
      for (const prohibido of ['Aizawa', 'Shota', 'Eraser', 'Shinso', 'Hitoshi']) {
        expect(r.payload).not.toContain(prohibido);
      }
      // «Eraser Head» es un nombre, no un epíteto: de un oculto no se manda ni velado.
      if (quien === 'aizawa') expect((r.json() as FichaPersonaje).personaje.fijos.alias).toEqual([]);
    }
  });

  it('GET /api/historias vela antes de recortar el último fragmento', async () => {
    const id = await crearHistoriaDePrueba();
    // El nombre cae justo en el límite de 220 caracteres de la tarjeta.
    await ctx.db.query(`UPDATE turno SET prosa = $2 WHERE historia_id = $1`, [
      id,
      `${'Nada se mueve en el vagón. '.repeat(8).slice(0, 214)} ${ORSO} se detiene.`,
    ]);
    const r = await app.inject({ method: 'GET', url: '/api/historias', headers: auth() });
    const propia = (r.json() as { id: string; ultimoFragmento: string }[]).find((h) => h.id === id)!;
    expect(propia.ultimoFragmento).not.toMatch(/Ors|Vain/);
    expect(propia.ultimoFragmento.length).toBeLessThanOrEqual(220);
  });

  it('PATCH /api/hechos/:id vuelve el epíteto al nombre antes de guardar', async () => {
    const id = await crearHistoriaDePrueba();
    await ctx.db.query(
      `UPDATE personaje SET fijos = jsonb_set(fijos, '{epiteto}', '"el revisor del chaleco gris"') WHERE id = 'orso'`,
    );
    try {
      await guardarHecho(ctx.db, {
        id: `${id}-hp`, historiaId: id, turnoOrigenId: null, texto: 'Algo pasó.', cita: null,
        importancia: 3, anclado: false, superadoPor: null, entidades: [], testigos: [],
        alcance: 'publico', ecosRevisado: true, creadoEn: new Date().toISOString(),
      });
      const r = await app.inject({
        method: 'PATCH',
        url: `/api/hechos/${id}-hp`,
        headers: auth(),
        payload: { texto: 'El revisor del chaleco gris llegó.' },
      });
      expect(r.statusCode).toBe(200);
      const { rows } = await ctx.db.query<{ texto: string }>(`SELECT texto FROM hecho WHERE id = $1`, [`${id}-hp`]);
      expect(rows[0]?.texto).toBe('Orso Vainbrecht llegó.');
    } finally {
      await cargarMundosDeDisco(ctx.db);
    }
  });

  it('GET /api/historias no lleva su nombre en el último fragmento', async () => {
    const id = await crearHistoriaDePrueba();
    // Al principio: la tarjeta solo lleva los primeros caracteres de la prosa.
    await ctx.db.query(`UPDATE turno SET prosa = $2 || prosa WHERE historia_id = $1`, [
      id,
      `${ORSO} se detiene junto a tu asiento.\n\n`,
    ]);
    const r = await app.inject({ method: 'GET', url: '/api/historias', headers: auth() });
    expect(r.payload).not.toContain('Vainbrecht');
    const propia = (r.json() as { id: string; ultimoFragmento: string }[]).find((h) => h.id === id);
    expect(propia?.ultimoFragmento).toContain('El revisor se detiene');
  });
});

describe('el personaje que llega en el turno, por la API (F8b)', () => {
  const NUEVA = {
    nombre: 'Lisandra Voss',
    epiteto: 'la mujer del abrigo verde de lana',
    edad: 34,
    papel: 'una pasajera que busca a alguien',
    resena: 'Una pasajera de abrigo verde que recorre los vagones mirando cada cara.',
    expediente: 'Lisandra Voss busca a su hermano, que subió al tren hace años.',
    rasgos: ['tenacidad'],
    anclaVisual: 'abrigo verde',
    afiliacion: 'ninguna',
  };

  /** Juega un turno por SSE con el reparto dado y devuelve el stream. */
  async function jugarConReparto(id: string, nuevo: typeof NUEVA): Promise<string> {
    const original = ctx.proveedor;
    ctx.proveedor = new ProveedorSimulado({
      alGenerarJson: (o) => {
        const v = jsonDeDemostracion(o) as Record<string, unknown>;
        if (!('enEscena' in v)) return v;
        return { ...v, pidePersonaje: { papel: nuevo.papel, motivo: 'escena' } };
      },
      alRepartir: () => ({ eleccion: { existenteId: null, nuevo, motivo: '', papelRomantico: false } }),
      alGenerarTexto: () => 'La mujer del abrigo verde de lana se sienta frente a ti.',
    });
    try {
      const r = await app.inject({
        method: 'POST',
        url: `/api/historias/${id}/turnos`,
        headers: auth(),
        payload: { entradaJugador: 'Espero.' },
      });
      expect(r.statusCode).toBe(200);
      return r.payload;
    } finally {
      ctx.proveedor = original;
    }
  }

  it('ningún evento del stream lleva un id pp- crudo', async () => {
    const id = await crearHistoriaDePrueba();
    const payload = await jugarConReparto(id, NUEVA);
    const { rows } = await ctx.db.query<{ id: string }>(`SELECT id FROM personaje WHERE historia_id = $1`, [id]);
    expect(rows).toHaveLength(1);
    expect(payload).not.toMatch(/pp-[0-9a-f]{8}/);
  });

  it('un nuevo descartado no deja su nombre en el stream ni en el GET', async () => {
    const id = await crearHistoriaDePrueba();
    const payload = await jugarConReparto(id, { ...NUEVA, resena: '' });
    const { rows } = await ctx.db.query<{ id: string }>(`SELECT id FROM personaje WHERE historia_id = $1`, [id]);
    expect(rows).toHaveLength(0);
    const g = await app.inject({ method: 'GET', url: `/api/historias/${id}`, headers: auth() });
    for (const texto of [payload, g.payload]) {
      expect(texto).not.toContain('Lisandra');
      expect(texto).not.toContain('Voss');
    }
  });

  it('el fin del stream y el GET no llevan su nombre ni su id', async () => {
    const id = await crearHistoriaDePrueba();
    const original = ctx.proveedor;
    ctx.proveedor = new ProveedorSimulado({
      alGenerarJson: (o) => {
        const v = jsonDeDemostracion(o) as Record<string, unknown>;
        if (!('enEscena' in v)) return v;
        return { ...v, pidePersonaje: { papel: 'una pasajera que busca a alguien', motivo: 'escena' } };
      },
      alRepartir: () => ({
        eleccion: {
          existenteId: null,
          nuevo: {
            nombre: 'Lisandra Voss',
            epiteto: 'la mujer del abrigo verde de lana',
            edad: 34,
            papel: 'una pasajera que busca a alguien',
            resena: 'Una pasajera de abrigo verde que recorre los vagones mirando cada cara.',
            expediente: 'Lisandra Voss busca a su hermano, que subió al tren hace años.',
            rasgos: ['tenacidad'],
            anclaVisual: 'abrigo verde',
            afiliacion: 'ninguna',
          },
          motivo: '',
          papelRomantico: false,
        },
      }),
      alGenerarTexto: () => 'La mujer del abrigo verde de lana se sienta frente a ti.',
    });
    let payload: string;
    try {
      const r = await app.inject({
        method: 'POST',
        url: `/api/historias/${id}/turnos`,
        headers: auth(),
        payload: { entradaJugador: 'Espero.' },
      });
      expect(r.statusCode).toBe(200);
      payload = r.payload;
    } finally {
      ctx.proveedor = original;
    }
    const { rows } = await ctx.db.query<{ id: string }>(`SELECT id FROM personaje WHERE historia_id = $1`, [id]);
    expect(rows).toHaveLength(1);
    const nuevoId = rows[0]!.id;

    const fin = eventosDe(payload).find((e) => e.tipo === 'fin');
    const textoFin = JSON.stringify(fin);
    expect(textoFin).toContain('llegada');
    for (const prohibido of ['Lisandra', 'Voss', nuevoId]) expect(textoFin).not.toContain(prohibido);

    const g = await app.inject({ method: 'GET', url: `/api/historias/${id}`, headers: auth() });
    for (const prohibido of ['Lisandra', 'Voss', 'busca a su hermano', nuevoId]) expect(g.payload).not.toContain(prohibido);
    expect(g.payload).toContain('la mujer del abrigo verde de lana');
  });
});

describe('retratos por la API (E3)', () => {
  const SEPTIMA = 'la-septima-invocacion';
  let id = '';

  async function crearEnLaSeptima(): Promise<string> {
    const r = await app.inject({
      method: 'POST',
      url: '/api/historias',
      headers: auth(),
      payload: { mundoId: SEPTIMA, nombreJugador: 'Nadie', descripcionJugador: 'Una invocada sin nombre.' },
    });
    return (r.json() as { id: string }).id;
  }

  /** Un retrato en disco: el manifiesto y las imágenes dadas. */
  async function retrato(carpeta: string, personajeId: string, aprobado: boolean, ids: string[] = ['neutral']) {
    await escribirManifiesto(carpeta, {
      personajeId, rasgosFijados: '', hashAncla: 'x', modelo: 'm', aprobado, creadoEn: '2026-12-12',
    });
    for (const v of ids) await writeFile(join(carpeta, `${v}.png`), `png-${personajeId}-${v}`);
  }

  /** Lo que el lector tiene de ese personaje: su id si lo conoce, su alias si no. */
  async function claveDe(historiaId: string, personajeId: string): Promise<string> {
    const nombrables = await nombrablesDe(ctx.db, SEPTIMA, historiaId);
    const conocidos = await conocidosDe(ctx.db, historiaId, nombrables);
    const p = nombrables.find((n) => n.id === personajeId)!;
    return esVisible(p, conocidos) ? p.id : aliasOpaco(p.id, historiaId);
  }

  const pedir = async (historiaId: string, clave: string, variante = 'neutral') =>
    app.inject({ method: 'GET', url: `/api/historias/${historiaId}/retratos/${clave}/${variante}`, headers: auth() });

  beforeAll(async () => {
    id = await crearEnLaSeptima();
    const { rows } = await ctx.db.query<{ id: string }>(`SELECT id FROM turno WHERE historia_id = $1`, [id]);
    // Del mundo y aprobados: aurelia tiene fila; marcus, del reparto inicial, no; corvin y dmitri nunca están en escena.
    await retrato(carpetaDe(ctx.carpetas, SEPTIMA, 'aurelia', null), 'aurelia', true);
    await retrato(carpetaDe(ctx.carpetas, SEPTIMA, 'marcus', null), 'marcus', true);
    await retrato(carpetaDe(ctx.carpetas, SEPTIMA, 'corvin', null), 'corvin', true);
    await retrato(carpetaDe(ctx.carpetas, SEPTIMA, 'dmitri', null), 'dmitri', true);
    // Manifiesto corrupto.
    await retrato(carpetaDe(ctx.carpetas, SEPTIMA, 'lin', null), 'lin', true);
    await writeFile(join(carpetaDe(ctx.carpetas, SEPTIMA, 'lin', null), 'manifiesto.json'), '{ roto');
    // Nacidos en partida: una menor aprobada y un adulto sin aprobar (no lo necesita).
    await guardarPersonaje(ctx.db, {
      ...personajeDePrueba('nina-api', 'Nina Api'), mundoId: SEPTIMA, historiaId: id, fijos: fijosDePrueba(true),
    });
    await guardarPersonaje(ctx.db, {
      ...personajeDePrueba('nacido-api', 'Nacido Api'), mundoId: SEPTIMA, historiaId: id,
      fijos: { ...fijosDePrueba(false), edad: 30 },
    });
    await retrato(carpetaDe(ctx.carpetas, SEPTIMA, 'nina-api', id), 'nina-api', true);
    await retrato(carpetaDe(ctx.carpetas, SEPTIMA, 'nacido-api', id), 'nacido-api', false);
    await guardarRetratos(
      ctx.db, id, rows[0]!.id,
      ['aurelia', 'lin', 'nina-api', 'nacido-api'].map((personajeId) => ({ personajeId, variante: 'neutral' })),
    );
  });

  it('sirve el png de un presente aprobado, privado y con caché corta', async () => {
    const r = await pedir(id, await claveDe(id, 'aurelia'));
    expect(r.statusCode).toBe(200);
    expect(r.headers['content-type']).toBe('image/png');
    expect(r.headers['cache-control']).toBe('private, max-age=300');
    expect(r.payload).toBe('png-aurelia-neutral');
  });

  it('una variante del catálogo sin imagen sirve la base', async () => {
    const r = await pedir(id, await claveDe(id, 'aurelia'), 'alegria');
    expect(r.statusCode).toBe(200);
    expect(r.payload).toBe('png-aurelia-neutral');
  });

  it('pide sesión como el resto de la API', async () => {
    const r = await app.inject({ method: 'GET', url: `/api/historias/${id}/retratos/${await claveDe(id, 'aurelia')}/neutral` });
    expect(r.statusCode).toBe(401);
  });

  it('un nacido en partida con el manifiesto sin aprobar se sirve', async () => {
    const r = await pedir(id, await claveDe(id, 'nacido-api'));
    expect(r.statusCode).toBe(200);
    expect(r.payload).toBe('png-nacido-api-neutral');
  });

  it('404 vacío: nunca en escena, otra historia, menor, manifiesto corrupto, variante fuera del catálogo', async () => {
    const otra = await crearEnLaSeptima();
    const casos = [
      await pedir(id, await claveDe(id, 'corvin')),
      await pedir(id, aliasOpaco('aurelia', otra)),
      await pedir(otra, await claveDe(id, 'aurelia')),
      await pedir(id, await claveDe(id, 'nina-api')),
      await pedir(id, await claveDe(id, 'lin')),
      await pedir(id, await claveDe(id, 'aurelia'), '..%2Fmanifiesto.json'),
      await pedir(id, await claveDe(id, 'aurelia'), 'xyz'),
      await pedir(id, 'px-nadie'),
    ];
    for (const r of casos) {
      expect(r.statusCode).toBe(404);
      expect(r.payload).toBe('');
    }
  });

  it('el id crudo de quien no está presentado no sirve de llave', async () => {
    expect(await claveDe(id, 'nacido-api')).not.toBe('nacido-api');
    expect((await pedir(id, 'nacido-api')).statusCode).toBe(404);
  });

  it('tras rebobinar a antes de su primera aparición deja de servirse', async () => {
    const h = await crearEnLaSeptima();
    await app.inject({
      method: 'POST', url: `/api/historias/${h}/turnos`, headers: auth(), payload: { entradaJugador: 'Miras alrededor.' },
    });
    const rama = ((await app.inject({ method: 'GET', url: `/api/historias/${h}`, headers: auth() })).json() as HistoriaCompleta).rama;
    expect(rama).toHaveLength(2);
    await guardarRetratos(ctx.db, h, rama[1]!.id, [{ personajeId: 'dmitri', variante: 'neutral' }]);
    expect((await pedir(h, await claveDe(h, 'dmitri'))).statusCode).toBe(200);
    await app.inject({ method: 'POST', url: `/api/turnos/${rama[1]!.id}/rebobinar`, headers: auth() });
    // R8: tampoco está en escena ahora (el reparto de apertura no lo trae).
    const tras = (await app.inject({ method: 'GET', url: `/api/historias/${h}`, headers: auth() })).json() as HistoriaCompleta;
    expect(tras.enEscena.map((p) => p.id)).not.toContain(await claveDe(h, 'dmitri'));
    expect((await pedir(h, await claveDe(h, 'dmitri'))).statusCode).toBe(404);
  });

  it('R8: en una historia recién abierta, un presente del reparto inicial aprobado ya se sirve', async () => {
    const h = await crearEnLaSeptima();
    const r = await pedir(h, await claveDe(h, 'marcus'));
    expect(r.statusCode).toBe(200);
    expect(r.payload).toBe('png-marcus-neutral');
  });

  it('GET /api/historias/:id lleva el retrato de cada presente, sin el id crudo de los no presentados', async () => {
    const r = await app.inject({ method: 'GET', url: `/api/historias/${id}`, headers: auth() });
    const completa = r.json() as HistoriaCompleta;
    const claveAurelia = await claveDe(id, 'aurelia');
    expect(completa.enEscena.find((p) => p.id === claveAurelia)?.retrato).toEqual({ variante: 'neutral', hay: true });
    // Marcus también es del reparto inicial; los demás presentes no tienen manifiesto: sin retrato.
    const claveMarcus = await claveDe(id, 'marcus');
    expect(completa.enEscena.find((p) => p.id === claveMarcus)?.retrato).toEqual({ variante: 'neutral', hay: true });
    for (const p of completa.enEscena.filter((x) => x.id !== claveAurelia && x.id !== claveMarcus)) expect(p.retrato).toBeNull();
    const nombrables = await nombrablesDe(ctx.db, SEPTIMA, id);
    const conocidos = await conocidosDe(ctx.db, id, nombrables);
    const ocultos = nombrables.filter((n) => !esVisible(n, conocidos));
    expect(ocultos.length).toBeGreaterThan(0);
    for (const n of ocultos) expect(r.payload).not.toContain(`"${n.id}"`);
  });

  it('la ficha lleva el retrato igual, y null con el manifiesto corrupto o un menor', async () => {
    const ficha = async (pid: string) =>
      (await app.inject({ method: 'GET', url: `/api/historias/${id}/personajes/${await claveDe(id, pid)}`, headers: auth() })).json() as FichaPersonaje;
    expect((await ficha('aurelia')).retrato).toEqual({ variante: 'neutral', hay: true });
    expect((await ficha('lin')).retrato).toBeNull();
    expect((await ficha('nina-api')).retrato).toBeNull();
  });

  it('R8: la ficha de quien nunca estuvo en escena trae retrato null, aunque esté aprobado', async () => {
    const r = await app.inject({ method: 'GET', url: `/api/historias/${id}/personajes/${await claveDe(id, 'corvin')}`, headers: auth() });
    expect(r.statusCode).toBe(200);
    expect((r.json() as FichaPersonaje).retrato).toBeNull();
  });
});
