import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '../src/db/client.js';
import { HISTORIA_ID, MUNDO_ID, TURNO_RAIZ, personajeDePrueba, sembrar } from './ayuda.js';
import {
  despertar,
  guardarEstado,
  guardarPersonaje,
  listarPersonajes,
  obtenerExpedientes,
} from '../src/db/repos/personaje.js';
import { listarMundos, obtenerMundo } from '../src/db/repos/mundo.js';
import { listarHistorias } from '../src/db/repos/historia.js';
import { guardarTurno, hermanos, hojaDesde, obtenerTurno, ramaHasta } from '../src/db/repos/turno.js';
import {
  guardarHecho,
  hechosAnclados,
  hechosConocidosPor,
  hechosDeEntidades,
  listarHechos,
} from '../src/db/repos/memoria.js';
import {
  guardarHilo,
  guardarRelacion,
  listarHilos,
  listarVinculosEntre,
  obtenerRelacion,
  subirUrgenciaDeIgnorados,
} from '../src/db/repos/hilo.js';
import { JUGADOR, decisionDeEmergencia, type DecisionTurno, type Eco } from '@umbral/shared';
import {
  ecosAlJugador,
  ecosLlegadosA,
  ecosPendientesDeLlegar,
  guardarEco,
  listarEcos,
} from '../src/db/repos/eco.js';

let db: Db;

beforeEach(async () => {
  ({ db } = await sembrar());
});

afterEach(async () => {
  await db.cerrar();
});

describe('repositorio de personajes', () => {
  // LA prueba que protege el diseño. Si alguien filtra por `despierto` aquí,
  // el Director deja de ver a media plantilla y el mundo se encoge a los
  // cuatro de siempre — exactamente el defecto que este proyecto existe para
  // evitar.
  it('lista TODOS los personajes del mundo, dormidos incluidos', async () => {
    const todos = await listarPersonajes(db, MUNDO_ID, null);
    expect(todos).toHaveLength(4);
    expect(todos.filter((p) => p.situacion === 'dormido')).toHaveLength(2);
  });

  it('los dormidos tienen reseña pero no expediente', async () => {
    const todos = await listarPersonajes(db, MUNDO_ID, null);
    const dormidos = todos.filter((p) => p.situacion === 'dormido');
    for (const p of dormidos) {
      expect(p.resena.length).toBeGreaterThan(0);
      expect(p.expediente).toBeNull();
    }
  });

  it('despertar a un dormido le da expediente y cambia su situación', async () => {
    await despertar(db, 'mira', 'Mira lleva veinte años en el tren y no lo admite.');
    const [mira] = await obtenerExpedientes(db, ['mira']);
    expect(mira?.situacion).toBe('despierto');
    expect(mira?.expediente).toContain('veinte años');
  });

  it('obtenerExpedientes devuelve solo los pedidos', async () => {
    const algunos = await obtenerExpedientes(db, ['kaede', 'orso']);
    expect(algunos.map((p) => p.id).sort()).toEqual(['kaede', 'orso']);
  });

  it('obtenerExpedientes con lista vacía no consulta y devuelve vacío', async () => {
    expect(await obtenerExpedientes(db, [])).toEqual([]);
  });

  it('guarda y recupera el estado de un personaje dentro de la partida', async () => {
    await guardarEstado(db, {
      personajeId: 'kaede',
      historiaId: HISTORIA_ID,
      ubicacion: 'vagón restaurante',
      situacionActual: 'Tiene el hombro vendado.',
      ultimaAparicion: 3,
    });
    const { rows } = await db.query<{ ubicacion: string }>(
      `SELECT ubicacion FROM personaje_estado WHERE personaje_id = 'kaede'`,
    );
    expect(rows[0]?.ubicacion).toBe('vagón restaurante');
  });
});

describe('repositorio de mundos', () => {
  it('recupera el mundo con su estilo visual y sus reglas', async () => {
    const mundo = await obtenerMundo(db, MUNDO_ID);
    expect(mundo?.estiloVisual.descripcion).toBe('acuarela desaturada');
    expect(mundo?.reglasNarrativas).toEqual(['El tren nunca se detiene.']);
  });

  it('el resumen para la biblioteca cuenta personajes e historias', async () => {
    const [resumen] = await listarMundos(db);
    expect(resumen?.totalPersonajes).toBe(4);
    expect(resumen?.historiasAbiertas).toBe(1);
  });
});

describe('árbol de turnos', () => {
  async function turno(id: string, padreId: string | null, indice: number, prosa: string) {
    await guardarTurno(db, {
      id,
      historiaId: HISTORIA_ID,
      padreId,
      indice,
      entradaJugador: '',
      prosa,
      decisionDirector: null,
      notaDelJugador: null,
      coste: null,
      escenaId: null,
      sugerencias: [],
      memoria: 'ok', lugarFinal: null, creadoEn: new Date().toISOString(),
    });
  }

  it('la rama va de la raíz a la hoja, en orden de lectura', async () => {
    await turno('t1', TURNO_RAIZ, 1, 'uno');
    await turno('t2', 't1', 2, 'dos');
    const rama = await ramaHasta(db, 't2');
    expect(rama.map((t) => t.id)).toEqual([TURNO_RAIZ, 't1', 't2']);
  });

  it('las variantes de un mismo momento son hermanas', async () => {
    await turno('a', TURNO_RAIZ, 1, 'variante A');
    await turno('b', TURNO_RAIZ, 1, 'variante B');
    const vars = await hermanos(db, 'a');
    expect(vars.map((t) => t.id).sort()).toEqual(['a', 'b']);
  });

  it('hojaDesde desciende hasta el final de la rama más reciente', async () => {
    await turno('t1', TURNO_RAIZ, 1, 'uno');
    await turno('t2', 't1', 2, 'dos');
    expect(await hojaDesde(db, TURNO_RAIZ)).toBe('t2');
  });
  it('una decisión guardada sin tipo en relacionesDelHilo se lee con tipo otro', async () => {
    const vieja = {
      ...decisionDeEmergencia(['kaede']),
      relacionesDelHilo: [{ deId: 'kaede', aId: 'orso', direccion: 'baja', naturaleza: 'recelo', motivo: 'votó en contra' }],
    };
    await guardarTurno(db, {
      id: 't-viejo', historiaId: HISTORIA_ID, padreId: TURNO_RAIZ, indice: 1, entradaJugador: '', prosa: 'x',
      decisionDirector: vieja as unknown as DecisionTurno, notaDelJugador: null, coste: null, escenaId: null,
      sugerencias: [], memoria: 'ok', lugarFinal: null, creadoEn: new Date().toISOString(),
    });
    expect((await obtenerTurno(db, 't-viejo'))?.decisionDirector?.relacionesDelHilo[0]?.tipo).toBe('otro');
  });
});

describe('repositorio de memoria', () => {
  async function hecho(
    id: string,
    texto: string,
    opciones: Partial<{ anclado: boolean; entidades: string[]; testigos: string[] }> = {},
  ) {
    await guardarHecho(db, {
      id,
      historiaId: HISTORIA_ID,
      turnoOrigenId: TURNO_RAIZ,
      texto,
      cita: null,
      importancia: 3,
      anclado: opciones.anclado ?? false,
      superadoPor: null,
      entidades: opciones.entidades ?? [],
      testigos: opciones.testigos ?? [],
      alcance: null,
      ecosRevisado: false,
      creadoEn: new Date().toISOString(),
    });
  }

  it('guarda un hecho con sus testigos y los devuelve', async () => {
    await hecho('h1', 'Rompiste la ventana', { testigos: ['kaede'] });
    const [recuperado] = await listarHechos(db, HISTORIA_ID);
    expect(recuperado?.testigos).toEqual(['kaede']);
  });

  it('los anclados se pueden pedir aparte, sin búsqueda de por medio', async () => {
    await hecho('h1', 'Prometiste volver', { anclado: true });
    await hecho('h2', 'Llovía', { anclado: false });
    const anclados = await hechosAnclados(db, HISTORIA_ID);
    expect(anclados.map((h) => h.id)).toEqual(['h1']);
  });

  it('busca hechos por las entidades que mencionan', async () => {
    await hecho('h1', 'Kaede perdió el sable', { entidades: ['kaede'] });
    await hecho('h2', 'Orso bebió de más', { entidades: ['orso'] });
    const deKaede = await hechosDeEntidades(db, HISTORIA_ID, ['kaede'], 10);
    expect(deKaede.map((h) => h.id)).toEqual(['h1']);
  });

  // Un personaje no sabe lo que pasó donde no estaba. Esta es la consulta que
  // lo garantiza.
  it('un personaje solo conoce los hechos que presenció', async () => {
    await hecho('h1', 'Rompiste la ventana', { testigos: ['kaede'] });
    await hecho('h2', 'Hablaste con Orso a solas', { testigos: ['orso'] });

    const sabeKaede = await hechosConocidosPor(db, HISTORIA_ID, 'kaede');
    expect(sabeKaede.map((h) => h.id)).toEqual(['h1']);

    const sabeMira = await hechosConocidosPor(db, HISTORIA_ID, 'mira');
    expect(sabeMira).toHaveLength(0);
  });
});

describe('repositorio de hilos', () => {
  async function hilo(id: string, urgencia: number, ultimoAvance: number) {
    await guardarHilo(db, {
      id,
      historiaId: HISTORIA_ID,
      titulo: `Hilo ${id}`,
      descripcion: 'algo se cuece',
      participantes: ['kaede'],
      estado: 'abierto',
      siguientePaso: 'alguien encuentra la llave',
      urgencia,
      ultimoAvance,
      cerradoPor: null,
    });
  }

  it('ordena los hilos por urgencia', async () => {
    await hilo('bajo', 2, 0);
    await hilo('alto', 8, 0);
    const hilos = await listarHilos(db, HISTORIA_ID);
    expect(hilos[0]?.id).toBe('alto');
  });

  // Un hilo ignorado se vuelve más insistente hasta que reclama la escena.
  it('sube la urgencia de los hilos que llevan tiempo parados', async () => {
    await hilo('olvidado', 3, 0);
    await hilo('reciente', 3, 9);
    await subirUrgenciaDeIgnorados(db, HISTORIA_ID, 10);

    const hilos = await listarHilos(db, HISTORIA_ID);
    const olvidado = hilos.find((h) => h.id === 'olvidado');
    const reciente = hilos.find((h) => h.id === 'reciente');
    expect(olvidado?.urgencia).toBe(4);
    expect(reciente?.urgencia).toBe(3);
  });

  it('la urgencia nunca pasa de 10', async () => {
    await hilo('al-limite', 10, 0);
    await subirUrgenciaDeIgnorados(db, HISTORIA_ID, 50);
    const [h] = await listarHilos(db, HISTORIA_ID);
    expect(h?.urgencia).toBe(10);
  });
});

describe('vínculos entre personajes', () => {
  it('guarda la marca de observada y lista solo vínculos entre personajes', async () => {
    await guardarRelacion(db, {
      id: 'rel_a', historiaId: HISTORIA_ID, deId: 'kaede', aId: 'orso',
      naturaleza: 'le debe una', intensidad: 62, notaReciente: '',
      ultimoCambio: null, ultimaDireccion: null, observada: true, porRumor: false, tipo: 'otro',
    });
    await guardarRelacion(db, {
      id: 'rel_b', historiaId: HISTORIA_ID, deId: 'kaede', aId: JUGADOR,
      naturaleza: 'cordial', intensidad: 50, notaReciente: '',
      ultimoCambio: null, ultimaDireccion: null, observada: false, porRumor: false, tipo: 'otro',
    });
    const vinculos = await listarVinculosEntre(db, HISTORIA_ID, ['kaede']);
    expect(vinculos).toHaveLength(1);
    expect(vinculos[0]).toMatchObject({ aId: 'orso', observada: true, intensidad: 62 });
  });
});

describe('personajes de otro mundo', () => {
  it('no se mezclan entre mundos', async () => {
    await db.query(
      `INSERT INTO mundo (id, nombre, premisa, biblia, tono, escena_inicial)
       VALUES ('otro', 'Otro', 'p', 'b', 't', 'e')`,
    );
    await guardarPersonaje(db, { ...personajeDePrueba('ajeno', 'Ajeno'), mundoId: 'otro' });
    const delTren = await listarPersonajes(db, MUNDO_ID, null);
    expect(delTren.map((p) => p.id)).not.toContain('ajeno');
  });
});

describe('el recuento de pasajes de la biblioteca', () => {
  // Contar los turnos del arbol incluia las variantes descartadas: tras
  // rebobinar, la tarjeta prometia siete pasajes donde solo se pueden leer
  // tres.
  it('cuenta la rama activa, no las variantes descartadas', async () => {
    const turno = async (id: string, padreId: string | null, indice: number) => {
      await guardarTurno(db, {
        id,
        historiaId: HISTORIA_ID,
        padreId,
        indice,
        entradaJugador: '',
        prosa: `prosa ${id}`,
        decisionDirector: null,
        notaDelJugador: null,
        coste: null,
        escenaId: null,
        sugerencias: [],
        memoria: 'ok', lugarFinal: null, creadoEn: new Date().toISOString(),
      });
    };

    await turno('t1', TURNO_RAIZ, 1);
    await turno('variante-a', 't1', 2);
    await turno('variante-b', 't1', 2);
    await turno('variante-c', 't1', 2);

    // Cuatro turnos en el árbol además de la raíz, pero la rama activa
    // termina en una de las variantes: son tres pasajes legibles.
    await db.query(`UPDATE historia SET turno_actual_id = 'variante-b' WHERE id = $1`, [
      HISTORIA_ID,
    ]);

    const [resumen] = await listarHistorias(db);
    expect(resumen?.totalTurnos).toBe(3);
  });
});

describe('repositorio de ecos', () => {
  async function hechoDeEco(): Promise<void> {
    await guardarHecho(db, {
      id: 'h-eco',
      historiaId: HISTORIA_ID,
      turnoOrigenId: TURNO_RAIZ,
      texto: 'Rompiste la ventana',
      cita: null,
      importancia: 3,
      anclado: false,
      superadoPor: null,
      entidades: [],
      testigos: ['kaede'],
      alcance: 'publico',
      ecosRevisado: false,
      creadoEn: new Date().toISOString(),
    });
  }

  function eco(id: string, hacia: string, extra: Partial<Eco> = {}): Eco {
    return {
      id,
      historiaId: HISTORIA_ID,
      hechoId: 'h-eco',
      turnoOrigenId: TURNO_RAIZ,
      desde: 'kaede',
      hacia,
      salto: 1,
      version: 'Dicen que rompiste una ventana.',
      fiel: true,
      motivo: 'Le pareció digno de comentar.',
      tipoMotivo: 'chisme',
      medio: 'habladurías',
      reaccion: 'baja',
      naturaleza: 'recelo',
      llegaEn: 100,
      aplicado: false,
      alJugadorEn: null, alJugadorMedio: null, alJugadorQuien: null,
      ...extra,
    };
  }

  it('devuelve los pendientes solo cuando les toca llegar', async () => {
    await hechoDeEco();
    await guardarEco(db, eco('e1', 'orso', { aplicado: false, llegaEn: 100 }));
    await guardarEco(db, eco('e2', 'mira', { aplicado: true, alJugadorEn: 3 }));

    expect(await ecosPendientesDeLlegar(db, HISTORIA_ID, 99)).toEqual([]);
    const llegan = await ecosPendientesDeLlegar(db, HISTORIA_ID, 100);
    expect(llegan.map((e) => e.id)).toEqual(['e1']);
  });

  it('solo enseña al jugador los ecos que le han llegado', async () => {
    await hechoDeEco();
    await guardarEco(db, eco('e1', 'orso'));
    await guardarEco(db, eco('e2', 'mira', { aplicado: true, alJugadorEn: 3 }));

    const alJugador = await ecosAlJugador(db, HISTORIA_ID);
    expect(alJugador.map((e) => e.id)).toEqual(['e2']);
    expect(alJugador[0]?.alJugadorEn).toBe(3);
    expect((await ecosLlegadosA(db, HISTORIA_ID, ['mira', 'orso'])).map((e) => e.id)).toEqual(['e2']);
    expect(await listarEcos(db, HISTORIA_ID)).toHaveLength(2);
  });

  it('guardar el mismo id lo actualiza, para que el rebobinado pueda restaurar', async () => {
    await hechoDeEco();
    await guardarEco(db, eco('e1', 'orso'));
    await guardarEco(db, eco('e1', 'orso', { aplicado: true, alJugadorEn: 5 }));
    const todos = await listarEcos(db, HISTORIA_ID);
    expect(todos).toHaveLength(1);
    expect(todos[0]?.aplicado).toBe(true);
  });

  it('rechaza un segundo eco del mismo hecho hacia la misma persona', async () => {
    await hechoDeEco();
    await guardarEco(db, eco('e1', 'orso'));
    await expect(guardarEco(db, eco('e2', 'orso'))).rejects.toThrow();
  });
});

describe('el tipo de una relación', () => {
  it('se guarda, se lee y un tipo nuevo sustituye al anterior', async () => {
    const base = {
      id: 'rel-t', historiaId: HISTORIA_ID, deId: 'kaede', aId: 'orso', naturaleza: 'recelo',
      intensidad: 40, notaReciente: '', ultimoCambio: null, ultimaDireccion: null,
      observada: false, porRumor: false,
    };
    await guardarRelacion(db, { ...base, tipo: 'rivalidad' });
    expect((await obtenerRelacion(db, HISTORIA_ID, 'kaede', 'orso'))?.tipo).toBe('rivalidad');
    await guardarRelacion(db, { ...base, tipo: 'amistad' });
    expect((await obtenerRelacion(db, HISTORIA_ID, 'kaede', 'orso'))?.tipo).toBe('amistad');
  });
});
