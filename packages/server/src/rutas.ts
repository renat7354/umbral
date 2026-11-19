/**
 * La API.
 *
 * Solo HTTP: validar, llamar al motor, serializar. Cualquier regla de negocio
 * que aparezca aquí está en el sitio equivocado.
 */

import { timingSafeEqual } from 'node:crypto';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { JUGADOR, fijosPublicos } from '@umbral/shared';
import type { Contexto } from './contexto.js';
import type { EventoMotor } from './engine/turno.js';
import { avisoDeProveedor } from './config.js';
import { nuevoId } from './util/id.js';
import { firmaDeSesion } from './util/sesion.js';
import { resumenPorPaso } from './db/repos/llamada.js';
import { listarMundos, obtenerMundo } from './db/repos/mundo.js';
import {
  crearHistoria,
  listarHistorias,
  obtenerHistoria,
  borrarHistoria,
} from './db/repos/historia.js';
import { listarPersonajes } from './db/repos/personaje.js';
import {
  anclarHecho,
  borrarHecho,
  editarHecho,
  listarHechos,
} from './db/repos/memoria.js';
import { obtenerTurno } from './db/repos/turno.js';
import { abrirHistoria, esperarPostproceso, jugarTurno } from './engine/turno.js';
import { activarTurno, rebobinar } from './engine/rebobinado.js';
import { montarFichaPersonaje, montarHistoriaCompleta } from './servicios/historia.js';
import { montarRegistro } from './servicios/registro.js';
import { listarEcosVisibles } from './servicios/ecos.js';
import { asegurarFicha } from './engine/fichas.js';
import {
  hilosInicialesDe,
  sembrarHilosIniciales,
  sembrarVinculosIniciales,
  vinculosInicialesDe,
} from './worlds/loader.js';

const COOKIE = 'umbral_sesion';

function firmaValida(recibida: string, esperada: string): boolean {
  const a = Buffer.from(recibida);
  const b = Buffer.from(esperada);
  // Comparación en tiempo constante; timingSafeEqual exige la misma longitud.
  return a.length === b.length && timingSafeEqual(a, b);
}

function leerCookie(peticion: FastifyRequest): string | null {
  const cabecera = peticion.headers.cookie;
  if (!cabecera) return null;
  for (const parte of cabecera.split(';')) {
    const [nombre, ...resto] = parte.trim().split('=');
    if (nombre === COOKIE) return resto.join('=');
  }
  return null;
}

export async function registrarRutas(app: FastifyInstance, ctx: Contexto): Promise<void> {
  // --- Acceso -------------------------------------------------------------

  const publicas = new Set(['/api/entrar', '/api/salud']);

  app.addHook('preHandler', async (peticion, respuesta) => {
    if (!peticion.url.startsWith('/api/') || publicas.has(peticion.url.split('?')[0]!)) return;
    const token = leerCookie(peticion);
    if (!token || !firmaValida(token, firmaDeSesion(ctx.config.claveAcceso))) {
      return respuesta.code(401).send({ error: 'Necesitas entrar' });
    }
  });

  app.get('/api/salud', async () => ({
    ok: true,
    proveedor: ctx.proveedor.nombre,
    narradorReal: ctx.proveedor.esReal,
    aviso: avisoDeProveedor(ctx.config),
    embeddings: ctx.embeddings.nombre,
  }));

  app.post('/api/entrar', async (peticion, respuesta) => {
    const cuerpo = z.object({ clave: z.string() }).safeParse(peticion.body);
    if (!cuerpo.success || cuerpo.data.clave !== ctx.config.claveAcceso) {
      return respuesta.code(401).send({ error: 'Clave incorrecta' });
    }
    const token = firmaDeSesion(ctx.config.claveAcceso);
    return respuesta
      .header(
        'set-cookie',
        `${COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${60 * 60 * 24 * 365}`,
      )
      .send({ ok: true });
  });

  app.post('/api/salir', async (_peticion, respuesta) => {
    return respuesta.header('set-cookie', `${COOKIE}=; Path=/; Max-Age=0`).send({ ok: true });
  });

  // --- Biblioteca ---------------------------------------------------------

  app.get('/api/mundos', async () => listarMundos(ctx.db));

  app.get('/api/mundos/:id/personajes', async (peticion) => {
    const { id } = peticion.params as { id: string };
    // El expediente guarda secretos que el jugador no debe ver: se recorta aquí.
    return (await listarPersonajes(ctx.db, id)).map((p) => ({
      ...p,
      expediente: null,
      fijos: fijosPublicos(p.fijos),
    }));
  });

  app.get('/api/historias', async () => listarHistorias(ctx.db));

  app.get('/api/coste', async (peticion, respuesta) => {
    const q = z
      .object({
        ultimosTurnos: z.coerce.number().int().positive().optional(),
        historiaId: z.string().optional(),
        desde: z.string().datetime({ offset: true }).optional(),
        hasta: z.string().datetime({ offset: true }).optional(),
      })
      .safeParse(peticion.query);
    if (!q.success) return respuesta.code(400).send({ error: 'Parámetros de coste no válidos' });
    return resumenPorPaso(ctx.db, q.data);
  });

  app.post('/api/historias', async (peticion, respuesta) => {
    const cuerpo = z
      .object({
        mundoId: z.string().min(1),
        titulo: z.string().optional(),
        nombreJugador: z.string().min(1),
        descripcionJugador: z.string().min(1),
        protagonistaAdulto: z.boolean().optional(),
      })
      .safeParse(peticion.body);

    if (!cuerpo.success) {
      return respuesta.code(400).send({ error: 'Faltan datos de la historia' });
    }

    const mundo = await obtenerMundo(ctx.db, cuerpo.data.mundoId);
    if (!mundo) return respuesta.code(404).send({ error: 'Ese mundo no existe' });

    // El mundo pone el límite; si lo deja libre, decide la pregunta del formulario.
    let protagonistaMenor: boolean;
    if (mundo.protagonista.menor === 'si') protagonistaMenor = true;
    else if (mundo.protagonista.menor === 'no') protagonistaMenor = false;
    else if (cuerpo.data.protagonistaAdulto === undefined) {
      return respuesta.code(400).send({ error: 'Falta saber si tu personaje es mayor de edad' });
    } else protagonistaMenor = !cuerpo.data.protagonistaAdulto;

    const id = nuevoId('hist');
    await crearHistoria(ctx.db, {
      id,
      mundoId: mundo.id,
      titulo: cuerpo.data.titulo?.trim() || mundo.nombre,
      nombreJugador: cuerpo.data.nombreJugador,
      descripcionJugador: cuerpo.data.descripcionJugador,
      turnoActualId: null,
      relojMinuto: 0,
    clima: '',
      protagonistaMenor,
      creadaEn: new Date().toISOString(),
    });
    // La escena de apertura se llama "Apertura" y no como el mundo: el nombre
    // del mundo ya está en la barra de arriba, y repetirlo en el panel no dice
    // nada. El Director pondrá títulos de verdad a partir de la segunda.
    await abrirHistoria(ctx.db, id, mundo.escenaInicial, {
      lugar: mundo.lugarInicial,
      proposito: mundo.propositoInicial,
      condicionSalida: mundo.condicionSalidaInicial,
    });
    // Los hilos son por partida: cada historia arranca con los suyos, y a
    // partir de ahí evolucionan por su cuenta.
    await sembrarHilosIniciales(ctx.db, id, await hilosInicialesDe(mundo.id));
    await sembrarVinculosIniciales(ctx.db, id, await vinculosInicialesDe(mundo.id));

    return respuesta.code(201).send({ id });
  });

  app.get('/api/historias/:id', async (peticion, respuesta) => {
    const { id } = peticion.params as { id: string };
    const completa = await montarHistoriaCompleta(ctx.db, id);
    if (!completa) return respuesta.code(404).send({ error: 'No existe esa historia' });
    return completa;
  });

  app.delete('/api/historias/:id', async (peticion) => {
    const { id } = peticion.params as { id: string };
    await esperarPostproceso(id);
    await borrarHistoria(ctx.db, id);
    return { ok: true };
  });

  // --- Jugar --------------------------------------------------------------

  app.post('/api/historias/:id/turnos', async (peticion, respuesta) => {
    const { id } = peticion.params as { id: string };
    const cuerpo = z
      .object({
        entradaJugador: z.string().default(''),
        notaDelJugador: z.string().optional(),
        padreForzado: z.string().optional(),
        /**
         * Un salto pedido por el jugador: acepta la oferta del Director, o
         * corta por su cuenta desde el control de la caja de escribir.
         */
        salto: z
          .enum([
            'mas_tarde',
            'esa_tarde',
            'esa_noche',
            'dia_siguiente',
            'dias_despues',
            'semana_despues',
          ])
          .optional(),
      })
      // Un turno necesita una de las dos cosas: algo que hacer, o un salto.
      .refine((c) => c.entradaJugador.trim().length > 0 || c.salto !== undefined)
      .safeParse(peticion.body);

    if (!cuerpo.success) {
      return respuesta.code(400).send({ error: 'Falta lo que quieres hacer' });
    }
    if (!(await obtenerHistoria(ctx.db, id))) {
      return respuesta.code(404).send({ error: 'No existe esa historia' });
    }

    return transmitirTurno(respuesta, () =>
      jugarTurno({
        db: ctx.db,
        proveedor: ctx.proveedor,
        embeddings: ctx.embeddings,
        historiaId: id,
        entradaJugador: cuerpo.data.entradaJugador,
        notaDelJugador: cuerpo.data.notaDelJugador ?? null,
        padreForzado: cuerpo.data.padreForzado ?? null,
        saltoPedido: cuerpo.data.salto ?? null,
      }),
    );
  });

  // --- Rebobinar ----------------------------------------------------------

  app.post('/api/turnos/:id/rebobinar', async (peticion, respuesta) => {
    const { id } = peticion.params as { id: string };
    const turno = await obtenerTurno(ctx.db, id);
    if (!turno) return respuesta.code(404).send({ error: 'No existe ese turno' });

    await esperarPostproceso(turno.historiaId);
    try {
      const resultado = await rebobinar(ctx.db, turno.historiaId, id);
      return { ok: true, turnoActualId: resultado.turnoActual.id };
    } catch (error) {
      return respuesta
        .code(400)
        .send({ error: error instanceof Error ? error.message : 'No se pudo rebobinar' });
    }
  });

  /** Hojear a otra variante, o volver a un punto anterior de la historia. */
  app.post('/api/turnos/:id/activar', async (peticion, respuesta) => {
    const { id } = peticion.params as { id: string };
    const turno = await obtenerTurno(ctx.db, id);
    if (!turno) return respuesta.code(404).send({ error: 'No existe ese turno' });

    await esperarPostproceso(turno.historiaId);
    const resultado = await activarTurno(ctx.db, turno.historiaId, id);
    return { ok: true, turnoActualId: resultado.turnoActual.id };
  });

  /**
   * "Otra vez" y "así no": retrocede y vuelve a generar el mismo momento.
   * Con nota, el jugador no está volviendo a tirar el dado: está dirigiendo.
   */
  app.post('/api/turnos/:id/regenerar', async (peticion, respuesta) => {
    const { id } = peticion.params as { id: string };
    const cuerpo = z.object({ nota: z.string().optional() }).safeParse(peticion.body ?? {});
    const turno = await obtenerTurno(ctx.db, id);

    if (!turno) return respuesta.code(404).send({ error: 'No existe ese turno' });
    if (!turno.padreId) {
      return respuesta.code(400).send({ error: 'La escena de apertura no se puede regenerar' });
    }

    await esperarPostproceso(turno.historiaId);
    await rebobinar(ctx.db, turno.historiaId, id);

    return transmitirTurno(respuesta, () =>
      jugarTurno({
        db: ctx.db,
        proveedor: ctx.proveedor,
        embeddings: ctx.embeddings,
        historiaId: turno.historiaId,
        entradaJugador: turno.entradaJugador,
        notaDelJugador: cuerpo.success ? (cuerpo.data.nota ?? null) : null,
      }),
    );
  });

  // --- Memoria ------------------------------------------------------------

  app.get('/api/historias/:id/memoria', async (peticion) => {
    const { id } = peticion.params as { id: string };
    const hechos = await listarHechos(ctx.db, id);
    return { hechos, total: hechos.length };
  });

  app.patch('/api/hechos/:id', async (peticion, respuesta) => {
    const { id } = peticion.params as { id: string };
    const cuerpo = z
      .object({ anclado: z.boolean().optional(), texto: z.string().min(1).optional() })
      .safeParse(peticion.body);

    if (!cuerpo.success) return respuesta.code(400).send({ error: 'Nada que cambiar' });
    if (cuerpo.data.anclado !== undefined) await anclarHecho(ctx.db, id, cuerpo.data.anclado);
    if (cuerpo.data.texto !== undefined) await editarHecho(ctx.db, id, cuerpo.data.texto);
    return { ok: true };
  });

  app.delete('/api/hechos/:id', async (peticion) => {
    const { id } = peticion.params as { id: string };
    await borrarHecho(ctx.db, id);
    return { ok: true };
  });

  // --- Personajes ---------------------------------------------------------

  app.get('/api/historias/:id/personajes/:personajeId', async (peticion, respuesta) => {
    const { id, personajeId } = peticion.params as { id: string; personajeId: string };
    const ficha = await montarFichaPersonaje(ctx.db, id, personajeId);
    if (!ficha) return respuesta.code(404).send({ error: 'No existe ese personaje' });
    return ficha;
  });

  app.get('/api/historias/:id/ecos', async (peticion) => {
    const { id } = peticion.params as { id: string };
    return listarEcosVisibles(ctx.db, id);
  });

  app.get('/api/historias/:id/registro', async (peticion, respuesta) => {
    const { id } = peticion.params as { id: string };
    /*
     * La ficha propia se genera aquí si todavía no existe: una partida recién
     * creada, o una de antes del registro, no tiene por qué esperar a jugar un
     * turno para que el jugador vea quién es.
     */
    try {
      await asegurarFicha({
        db: ctx.db,
        proveedor: ctx.proveedor,
        historiaId: id,
        personajeId: JUGADOR,
        etiqueta: { paso: 'fichas', historiaId: id },
      });
    } catch (error) {
      console.warn('  registro sin generar:', error instanceof Error ? error.message : error);
    }
    const registro = await montarRegistro(ctx.db, id, JUGADOR);
    if (!registro) return respuesta.code(404).send({ error: 'Todavía no hay registro' });
    return registro;
  });
}

// ---------------------------------------------------------------------------

/**
 * Transmite un turno por SSE.
 *
 * Importante: el generador se sigue consumiendo hasta el final aunque el
 * cliente se desconecte, porque el post-proceso va después del evento 'fin'.
 * Cortarlo dejaría la partida sin memoria de ese turno.
 */
async function transmitirTurno(
  respuesta: FastifyReply,
  abrir: () => AsyncGenerator<EventoMotor, void, void>,
): Promise<void> {
  respuesta.hijack();
  respuesta.raw.writeHead(200, {
    'content-type': 'text/event-stream; charset=utf-8',
    'cache-control': 'no-cache, no-transform',
    connection: 'keep-alive',
    'x-accel-buffering': 'no',
  });

  const enviar = (evento: unknown) => {
    respuesta.raw.write(`data: ${JSON.stringify(evento)}\n\n`);
  };

  try {
    for await (const evento of abrir()) {
      enviar(evento);
    }
  } catch (error) {
    enviar({
      tipo: 'error',
      mensaje: error instanceof Error ? error.message : 'Algo salió mal generando el turno',
    });
  } finally {
    respuesta.raw.end();
  }
}
