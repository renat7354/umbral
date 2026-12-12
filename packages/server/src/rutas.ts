/**
 * La API.
 *
 * Solo HTTP: validar, llamar al motor, serializar. Cualquier regla de negocio
 * que aparezca aquí está en el sitio equivocado.
 */

import { timingSafeEqual } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { JUGADOR, fijosPublicos } from '@umbral/shared';
import type { Contexto } from './contexto.js';
import type { EventoMotor } from './engine/turno.js';
import { avisoDeProveedor } from './config.js';
import { nuevoId } from './util/id.js';
import { borrarRetratosDe } from './engine/retratos/almacen.js';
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
import {
  archivoDeRetrato,
  decisionParaElJugador,
  montarFichaPersonaje,
  montarHistoriaCompleta,
  turnoParaElJugador,
} from './servicios/historia.js';
import { montarRegistro } from './servicios/registro.js';
import { listarEcosVisibles } from './servicios/ecos.js';
import { asegurarFicha } from './engine/fichas.js';
import {
  esAliasEpiteto,
  hilosInicialesDe,
  sembrarHilosIniciales,
  sembrarVinculosIniciales,
  vinculosInicialesDe,
} from './worlds/loader.js';
import type { Db } from './db/client.js';
import { conocidosDe, nombrableDe, nombrablesDe } from './db/repos/conocidos.js';
import { obtenerHecho } from './db/repos/memoria.js';
import {
  aliasOpaco,
  epitetosANombres,
  esVisible,
  nombreVisible,
  ocultosDe,
  velarJson,
  velarNombres,
} from './engine/conocidos.js';
import type { PersonajeNombrable } from './engine/nombres.js';
import { corteSeguro, ProsaVelada } from './engine/prosa-velada.js';

const COOKIE = 'umbral_sesion';

/** Lo que enseña de la última prosa la tarjeta de la biblioteca. */
const LARGO_TARJETA = 220;

// --- Lo que el protagonista conoce, en la frontera --------------------------

/** Lo necesario para velar una respuesta de una historia. */
interface Velo {
  historiaId: string;
  nombrables: PersonajeNombrable[];
  ocultos: PersonajeNombrable[];
  visibles: PersonajeNombrable[];
  conocidos: ReadonlySet<string>;
}

async function veloDe(
  db: Db,
  historiaId: string,
  nombrables?: PersonajeNombrable[],
): Promise<Velo | null> {
  let lista = nombrables;
  if (!lista) {
    const historia = await obtenerHistoria(db, historiaId);
    if (!historia) return null;
    lista = await nombrablesDe(db, historia.mundoId, historiaId);
  }
  const conocidos = await conocidosDe(db, historiaId, lista);
  return {
    historiaId,
    nombrables: lista,
    ocultos: ocultosDe(lista, conocidos),
    visibles: lista.filter((p) => esVisible(p, conocidos)),
    conocidos,
  };
}

function velar<T>(valor: T, velo: Velo): T {
  return velarJson(valor, velo.ocultos, velo.historiaId, velo.visibles);
}

/** De alias (o id, si es visible) a lo que el jugador puede leer: el nombre o el epíteto. */
function etiquetasDe(velo: Velo): Record<string, string> {
  return Object.fromEntries(
    velo.nombrables.map((p) => [
      esVisible(p, velo.conocidos) ? p.id : aliasOpaco(p.id, velo.historiaId),
      nombreVisible(p, velo.conocidos),
    ]),
  );
}

/** Un `px-…` de la ruta vuelve a su id; uno que no es de nadie da null. */
function resolverAlias(valor: string, historiaId: string, nombrables: PersonajeNombrable[]): string | null {
  if (!valor.startsWith('px-')) return valor;
  return nombrables.find((p) => aliasOpaco(p.id, historiaId) === valor)?.id ?? null;
}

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

  /** La historia de la que habla una petición, si la ruta es de una historia o de un turno. */
  async function historiaDeLaPeticion(peticion: FastifyRequest): Promise<string | null> {
    const ruta = peticion.routeOptions.url ?? '';
    const { id } = (peticion.params ?? {}) as { id?: string };
    if (!id) return null;
    if (ruta.startsWith('/api/historias/:id')) return id;
    if (ruta.startsWith('/api/turnos/:id')) return (await obtenerTurno(ctx.db, id))?.historiaId ?? null;
    return null;
  }

  /*
   * Ningún nombre ni id de quien el protagonista no conoce sale por la API.
   * Los errores no se tocan: también los ve quien no ha entrado, y no deben
   * llevar etiquetas. El stream no pasa por aquí (se secuestra la respuesta):
   * lo vela `transmitirTurno`.
   */
  app.addHook('onSend', async (peticion, respuesta, payload) => {
    if (typeof payload !== 'string' || respuesta.statusCode >= 400) return payload;
    if (!String(respuesta.getHeader('content-type') ?? '').includes('application/json')) return payload;
    const historiaId = await historiaDeLaPeticion(peticion);
    if (!historiaId) return payload;
    const velo = await veloDe(ctx.db, historiaId);
    if (!velo) return payload;
    let cuerpo: unknown;
    try {
      cuerpo = JSON.parse(payload);
    } catch {
      return payload;
    }
    const velado = velar(cuerpo, velo);
    if (velado && typeof velado === 'object' && !Array.isArray(velado)) {
      return JSON.stringify({ ...velado, etiquetas: etiquetasDe(velo) });
    }
    return JSON.stringify(velado);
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
    // Sin partida no hay presentaciones: solo se nombra a quien se conoce desde el inicio.
    // Solo los del mundo: los que nacen en una partida no salen de ella (F8b).
    const personajes = await listarPersonajes(ctx.db, id, null);
    const nombrables = personajes.map((p) => nombrableDe(p.id, p.nombre, p.fijos));
    const ocultos = nombrables.filter((n) => !n.conocidoDesdeElInicio);
    const visibles = nombrables.filter((n) => n.conocidoDesdeElInicio);
    const velarTexto = (t: string) => velarNombres(t, ocultos, visibles);
    // Tampoco su id: sin historia, el alias opaco se calcula con el mundo.
    const idsOcultos = new Set(ocultos.map((n) => n.id));
    const idVisible = (pid: string) => (idsOcultos.has(pid) ? aliasOpaco(pid, id) : pid);
    return personajes.map((p, i) => {
      const n = nombrables[i]!;
      const fijos = fijosPublicos(p.fijos);
      return {
        ...p,
        id: idVisible(p.id),
        nombre: n.conocidoDesdeElInicio ? p.nombre : n.epiteto,
        resena: velarTexto(p.resena),
        anclaVisual: p.anclaVisual === null ? null : velarTexto(p.anclaVisual),
        expediente: null,
        fijos: {
          ...fijos,
          alias: n.conocidoDesdeElInicio ? fijos.alias : fijos.alias.filter(esAliasEpiteto),
          parentescos: fijos.parentescos.map((e) => ({ ...e, con: idVisible(e.con) })),
          sinParentesco: fijos.sinParentesco.map((e) => ({ ...e, con: idVisible(e.con) })),
        },
      };
    });
  });

  // Sin `:id` el gancho no la vela: cada tarjeta se vela con los conocidos de su historia.
  app.get('/api/historias', async () => {
    const historias = await listarHistorias(ctx.db);
    return Promise.all(
      historias.map(async (h) => {
        // Por partida y no por mundo: cada una vela también a los suyos (F8b).
        const nombrables = await nombrablesDe(ctx.db, h.mundoId, h.id);
        // Se vela antes de recortar: un nombre partido en el límite no se reconocería.
        // Basta un trozo algo mayor que la tarjeta, cortado donde no parte un nombre.
        const largo = LARGO_TARJETA + 80;
        const corte = h.ultimoFragmento.length > largo ? corteSeguro(h.ultimoFragmento.slice(0, largo)) : 0;
        const trozo = corte > 0 ? h.ultimoFragmento.slice(0, corte) : h.ultimoFragmento;
        const velada = velar({ ...h, ultimoFragmento: trozo }, (await veloDe(ctx.db, h.id, nombrables))!);
        return { ...velada, ultimoFragmento: velada.ultimoFragmento.slice(0, LARGO_TARJETA) };
      }),
    );
  });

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
    const completa = await montarHistoriaCompleta(ctx.db, ctx.carpetas, id);
    if (!completa) return respuesta.code(404).send({ error: 'No existe esa historia' });
    return completa;
  });

  app.delete('/api/historias/:id', async (peticion) => {
    const { id } = peticion.params as { id: string };
    await esperarPostproceso(id);
    await borrarHistoria(ctx.db, id);
    await borrarRetratosDe(ctx.carpetas, id);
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

    return transmitirTurno(respuesta, ctx.db, id, () =>
      jugarTurno({
        db: ctx.db,
        proveedor: ctx.proveedor,
        embeddings: ctx.embeddings,
        historiaId: id,
        entradaJugador: cuerpo.data.entradaJugador,
        notaDelJugador: cuerpo.data.notaDelJugador ?? null,
        padreForzado: cuerpo.data.padreForzado ?? null,
        saltoPedido: cuerpo.data.salto ?? null,
        retratos: ctx.retratos,
        carpetas: ctx.carpetas,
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

    return transmitirTurno(respuesta, ctx.db, turno.historiaId, () =>
      jugarTurno({
        db: ctx.db,
        proveedor: ctx.proveedor,
        embeddings: ctx.embeddings,
        historiaId: turno.historiaId,
        entradaJugador: turno.entradaJugador,
        notaDelJugador: cuerpo.success ? (cuerpo.data.nota ?? null) : null,
        retratos: ctx.retratos,
        carpetas: ctx.carpetas,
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
    if (cuerpo.data.texto !== undefined) {
      // El jugador edita lo que ve, con epítetos; en la base se guarda con nombres.
      const hecho = await obtenerHecho(ctx.db, id);
      const historia = hecho ? await obtenerHistoria(ctx.db, hecho.historiaId) : null;
      const nombrables = historia ? await nombrablesDe(ctx.db, historia.mundoId, historia.id) : [];
      await editarHecho(ctx.db, id, epitetosANombres(cuerpo.data.texto, nombrables));
    }
    return { ok: true };
  });

  app.delete('/api/hechos/:id', async (peticion) => {
    const { id } = peticion.params as { id: string };
    await borrarHecho(ctx.db, id);
    return { ok: true };
  });

  // --- Personajes ---------------------------------------------------------

  app.get('/api/historias/:id/personajes/:personajeId', async (peticion, respuesta) => {
    const { id, personajeId: valor } = peticion.params as { id: string; personajeId: string };
    // El lector solo conoce el alias de quien no está presentado.
    const historia = valor.startsWith('px-') ? await obtenerHistoria(ctx.db, id) : null;
    const personajeId = historia
      ? resolverAlias(valor, id, await nombrablesDe(ctx.db, historia.mundoId, id))
      : valor.startsWith('px-') ? null : valor;
    if (!personajeId) return respuesta.code(404).send({ error: 'No existe ese personaje' });
    const ficha = await montarFichaPersonaje(ctx.db, ctx.carpetas, id, personajeId);
    if (!ficha) return respuesta.code(404).send({ error: 'No existe ese personaje' });
    // De quien no está presentado solo se mandan los alias que son epítetos, como en la lista del mundo.
    const velo = await veloDe(ctx.db, id);
    if (velo?.ocultos.some((p) => p.id === personajeId)) {
      const fijos = ficha.personaje.fijos;
      return { ...ficha, personaje: { ...ficha.personaje, fijos: { ...fijos, alias: fijos.alias.filter(esAliasEpiteto) } } };
    }
    return ficha;
  });

  /** La imagen de un retrato. Cualquier fallo es un 404 vacío: ni la causa ni si el personaje existe. */
  app.get('/api/historias/:id/retratos/:alias/:variante', async (peticion, respuesta) => {
    const { id, alias, variante } = peticion.params as { id: string; alias: string; variante: string };
    const archivo = await archivoDeRetrato(ctx.db, ctx.carpetas, id, alias, variante);
    const imagen = archivo ? await readFile(archivo).catch(() => null) : null;
    if (!imagen) return respuesta.code(404).send();
    return respuesta.header('cache-control', 'private, max-age=300').type('image/png').send(imagen);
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
  db: Db,
  historiaId: string,
  abrir: () => AsyncGenerator<EventoMotor, void, void>,
): Promise<void> {
  const historia = await obtenerHistoria(db, historiaId);
  let nombrables = historia ? await nombrablesDe(db, historia.mundoId, historiaId) : [];
  const prosa = new ProsaVelada();
  let velo: Velo | null = null;
  respuesta.hijack();
  respuesta.raw.writeHead(200, {
    'content-type': 'text/event-stream; charset=utf-8',
    'cache-control': 'no-cache, no-transform',
    connection: 'keep-alive',
    'x-accel-buffering': 'no',
  });

  const escribir = (evento: unknown) => {
    respuesta.raw.write(`data: ${JSON.stringify(evento)}\n\n`);
  };

  /*
   * Todo evento sale velado con los conocidos de ese momento: una consulta
   * corta por evento. Los fragmentos reutilizan la del último evento: una
   * consulta por palabra no aporta nada.
   *
   * La presentación del turno no está en la base hasta guardarlo, pero la prosa
   * tiene que salir ya como se leerá al recargar (una sola versión del texto).
   * Cada fragmento trae los ids que la puerta de salida ya aceptó como
   * presentación (`presentados`); la prosa se vela dándolos por conocidos desde
   * ese fragmento. Antes no se nombran: la puerta no suelta un nombre sin
   * presentar fuera de la réplica que lo presenta. Los demás eventos se velan
   * solo con la base, y tras guardar el turno ya los incluye.
   *
   * Los nombrables se releen en cada evento que no es fragmento: un personaje
   * que nace en el turno (F8b) se escribe al guardarlo, antes de 'fin', y sin
   * releer su id saldría sin velar.
   */
  let presentadosDelTurno = new Set<string>();
  let veloDeLaProsa: Velo | null = null;
  const conPresentados = (v: Velo): Velo => {
    if ([...presentadosDelTurno].every((id) => v.conocidos.has(id))) return v;
    const conocidos = new Set([...v.conocidos, ...presentadosDelTurno]);
    return {
      ...v,
      conocidos,
      ocultos: ocultosDe(v.nombrables, conocidos),
      visibles: v.nombrables.filter((p) => esVisible(p, conocidos)),
    };
  };
  const enviar = async (evento: EventoMotor) => {
    if (evento.tipo === 'fragmento') {
      if (evento.presentados.some((id) => !presentadosDelTurno.has(id))) {
        presentadosDelTurno = new Set([...presentadosDelTurno, ...evento.presentados]);
        veloDeLaProsa = null;
      }
      velo ??= await veloDe(db, historiaId, nombrables);
      const v = (veloDeLaProsa ??= conPresentados(velo!));
      // Los ids de `presentados` no salen: al jugador solo le llega el texto.
      const texto = prosa.añadir(evento.texto, (t) => velarNombres(t, v.ocultos, v.visibles));
      if (texto) escribir({ tipo: 'fragmento', texto });
      return;
    }
    if (historia) nombrables = await nombrablesDe(db, historia.mundoId, historiaId);
    velo = await veloDe(db, historiaId, nombrables);
    const v = velo!;
    veloDeLaProsa = conPresentados(v);
    const vp = veloDeLaProsa;
    const resto = prosa.vaciar((t) => velarNombres(t, vp.ocultos, vp.visibles));
    if (resto) escribir({ tipo: 'fragmento', texto: resto });
    // La tirada sale sin sus números, igual que en GET /api/historias/:id.
    const paraElJugador =
      evento.tipo === 'decision'
        ? { ...evento, decision: decisionParaElJugador(evento.decision) }
        : evento.tipo === 'fin'
          ? { ...evento, turno: turnoParaElJugador(evento.turno) }
          : evento;
    const velado = velar(paraElJugador, v);
    escribir(evento.tipo === 'decision' ? { ...velado, etiquetas: etiquetasDe(v) } : velado);
  };

  try {
    for await (const evento of abrir()) {
      await enviar(evento);
    }
  } catch (error) {
    await enviar({
      tipo: 'error',
      mensaje: error instanceof Error ? error.message : 'Algo salió mal generando el turno',
    }).catch((fallo: unknown) => {
      // Sin velo no se manda el mensaje original: podría llevar un nombre. Se avisa en el log.
      console.warn('  no se pudo velar el error del turno:', fallo instanceof Error ? fallo.message : fallo);
      try {
        escribir({ tipo: 'error', mensaje: 'Algo salió mal generando el turno' });
      } catch (errorDeEscritura) {
        // El cliente ya se fue: no hay a quién avisar, y no debe salir de aquí.
        console.warn('  no se pudo escribir el error del turno:', errorDeEscritura instanceof Error ? errorDeEscritura.message : errorDeEscritura);
      }
    });
  } finally {
    respuesta.raw.end();
  }
}
