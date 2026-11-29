import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { JUGADOR, type DecisionDirector } from '@umbral/shared';
import { asegurarFichas } from '../src/engine/fichas.js';
import type { Db } from '../src/db/client.js';
import { HISTORIA_ID, MUNDO_ID, TURNO_RAIZ, presentarATodos, sembrar } from './ayuda.js';
import { montarEntradaDirector } from '../src/engine/precarga.js';
import type { ResolucionRitmo } from '../src/engine/ritmo.js';
import { dirigir, sanearDecision } from '../src/engine/director.js';
import { montarContextoNarracion, narrar } from '../src/engine/narrador.js';
import { mensajeVolatilNarrador, bloqueEstableNarrador } from '../src/engine/prompts/narrador.js';
import { bloqueEstableDirector, mensajeVolatilDirector } from '../src/engine/prompts/director.js';
import { ProveedorSimulado } from '../src/llm/simulado.js';
import { ConReintentos } from '../src/llm/index.js';
import { USO_CERO, type ProveedorModelo } from '../src/llm/provider.js';
import { guardarTurno } from '../src/db/repos/turno.js';
import { guardarEstado } from '../src/db/repos/personaje.js';
import { guardarHecho } from '../src/db/repos/memoria.js';
import { guardarEco } from '../src/db/repos/eco.js';
import { ecoEnPalabras, palabraDeTipo } from '../src/engine/registro-texto.js';
import { guardarHilo, guardarRelacion } from '../src/db/repos/hilo.js';
import { elencoTrasDecision } from '../src/engine/escena.js';
import { presentar } from '../src/db/repos/conocidos.js';

/** Ritmo neutro: estas pruebas miran el reparto y la memoria, no el reloj. */
const SIN_RITMO: { resolucion: ResolucionRitmo; escenaEnCurso: null; momento: string; momentoAnterior: string } = {
  resolucion: {
    minutoNuevo: 0,
    minutosTranscurridos: 0,
    clima: '',
    escenaId: 'esc-x',
    escenaNueva: null,
    escenaACerrar: null,
    escenaABautizar: null,
    ofertaDeSalto: null,
    minutosDelSalto: 0,
  },
  escenaEnCurso: null,
  momento: 'D1 · Martes 7 de abril · 08:20',
  momentoAnterior: 'D1 · Martes 7 de abril · 08:20',
};

let db: Db;

beforeEach(async () => {
  ({ db } = await sembrar());
  await presentarATodos(db);
});

afterEach(async () => {
  await db.cerrar();
});

function decision(parcial: Partial<DecisionDirector> = {}): DecisionDirector {
  return {
    enEscena: [{ personajeId: 'kaede', motivo: 'sigue aquí' }],
    entran: [],
    salen: [],
    memoriasUsadas: [],
    hiloQueAvanza: null,
    compas: 'tension',
    reacciones: [],
    relacionesDelHilo: [],
    formativo: [],
    notaParaNarrador: 'Escena breve.',
    escena: { accion: 'continua' as const, salto: null, nueva: null },
    avance: 'breve' as const,
    clima: null,
    ecoAlJugador: null,
    pidePersonaje: null, rupturaDeBucle: 'ninguna',
    presenta: [],
    ...parcial,
  };
}

// ---------------------------------------------------------------------------

describe('pre-carga', () => {
  // La propiedad de la que cuelga todo el diseño.
  it('incluye la reseña de TODOS los personajes del mundo', async () => {
    const { entrada } = await montarEntradaDirector(db, {
      historiaId: HISTORIA_ID,
      entradaJugador: 'Miras por la ventana.',
    });
    expect(entrada.elenco).toHaveLength(4);
    expect(entrada.elenco.map((p) => p.personajeId).sort()).toEqual([
      'kaede',
      'mira',
      'orso',
      'teodor',
    ]);
  });

  it('no incluye el expediente de ninguno', async () => {
    const { entrada } = await montarEntradaDirector(db, {
      historiaId: HISTORIA_ID,
      entradaJugador: 'x',
    });
    const serializado = JSON.stringify(entrada.elenco);
    expect(serializado).not.toContain('Expediente largo');
  });

  it('incluye los últimos turnos en literal y en orden', async () => {
    await guardarTurno(db, {
      id: 't1',
      historiaId: HISTORIA_ID,
      padreId: TURNO_RAIZ,
      indice: 1,
      entradaJugador: 'Te levantas.',
      prosa: 'El vagón cabecea.',
      decisionDirector: { ...decision(), ofertaDeSalto: null, tirada: null, llegada: null, senales: null },
      notaDelJugador: null,
      coste: null,
      escenaId: null,
      sugerencias: [],
      memoria: 'ok', lugarFinal: null, creadoEn: new Date().toISOString(),
    });
    await db.query(`UPDATE historia SET turno_actual_id = 't1' WHERE id = $1`, [HISTORIA_ID]);

    const { entrada } = await montarEntradaDirector(db, {
      historiaId: HISTORIA_ID,
      entradaJugador: 'Sigues andando.',
    });
    expect(entrada.ultimosTurnos.map((t) => t.prosa)).toEqual([
      'Despiertas con el traqueteo bajo la nuca.',
      'El vagón cabecea.',
    ]);
  });

  it('respeta la ventana de turnos literales', async () => {
    let padre = TURNO_RAIZ;
    for (let i = 1; i <= 10; i++) {
      const id = `t${i}`;
      await guardarTurno(db, {
        id,
        historiaId: HISTORIA_ID,
        padreId: padre,
        indice: i,
        entradaJugador: `acción ${i}`,
        prosa: `prosa ${i}`,
        decisionDirector: { ...decision(), ofertaDeSalto: null, tirada: null, llegada: null, senales: null },
        notaDelJugador: null,
        coste: null,
        escenaId: null,
        sugerencias: [],
        memoria: 'ok', lugarFinal: null, creadoEn: new Date().toISOString(),
      });
      padre = id;
    }
    await db.query(`UPDATE historia SET turno_actual_id = $1 WHERE id = $2`, [padre, HISTORIA_ID]);

    const { entrada } = await montarEntradaDirector(db, {
      historiaId: HISTORIA_ID,
      entradaJugador: 'x',
      ventanaTurnos: 3,
    });
    expect(entrada.ultimosTurnos).toHaveLength(3);
    expect(entrada.ultimosTurnos[2]?.prosa).toBe('prosa 10');
  });

  // Lo que permite al Director saber a quién lleva demasiado tiempo sin sacar.
  it('cuenta cuántos turnos lleva ausente cada personaje', async () => {
    await guardarTurno(db, {
      id: 't5',
      historiaId: HISTORIA_ID,
      padreId: TURNO_RAIZ,
      indice: 5,
      entradaJugador: 'x',
      prosa: 'y',
      decisionDirector: { ...decision(), ofertaDeSalto: null, tirada: null, llegada: null, senales: null },
      notaDelJugador: null,
      coste: null,
      escenaId: null,
      sugerencias: [],
      memoria: 'ok', lugarFinal: null, creadoEn: new Date().toISOString(),
    });
    await db.query(`UPDATE historia SET turno_actual_id = 't5' WHERE id = $1`, [HISTORIA_ID]);
    await guardarEstado(db, {
      personajeId: 'kaede',
      historiaId: HISTORIA_ID,
      ubicacion: 'vagón 3',
      situacionActual: '',
      ultimaAparicion: 4,
    });

    const { entrada } = await montarEntradaDirector(db, {
      historiaId: HISTORIA_ID,
      entradaJugador: 'x',
    });
    const kaede = entrada.elenco.find((p) => p.personajeId === 'kaede');
    const mira = entrada.elenco.find((p) => p.personajeId === 'mira');

    expect(kaede?.turnosAusente).toBe(1); // salió en el turno 4, vamos por el 5
    expect(mira?.turnosAusente).toBe(6); // no ha salido nunca
  });

  it('en el primer turno la escena la puebla el elenco inicial del mundo', async () => {
    const { entrada } = await montarEntradaDirector(db, {
      historiaId: HISTORIA_ID,
      entradaJugador: 'x',
    });
    expect(entrada.enEscenaAhora).toEqual(['kaede']);
  });

  it('pasa la nota del jugador cuando rebobina dirigiendo', async () => {
    const { entrada } = await montarEntradaDirector(db, {
      historiaId: HISTORIA_ID,
      entradaJugador: 'x',
      notaDelJugador: 'Kaede no haría eso.',
    });
    expect(entrada.notaDelJugador).toBe('Kaede no haría eso.');
    expect(mensajeVolatilDirector(entrada)).toContain('Kaede no haría eso.');
  });
});

// ---------------------------------------------------------------------------

describe('saneado de la decisión del Director', () => {
  async function entradaBase() {
    await guardarHecho(db, {
      id: 'h1',
      historiaId: HISTORIA_ID,
      turnoOrigenId: TURNO_RAIZ,
      texto: 'algo pasó',
      cita: null,
      importancia: 3,
      anclado: false,
      superadoPor: null,
      entidades: [],
      testigos: [],
      alcance: null,
      ecosRevisado: false,
      creadoEn: new Date().toISOString(),
    });
    await guardarHilo(db, {
      id: 'hilo-real',
      historiaId: HISTORIA_ID,
      titulo: 'Un hilo',
      descripcion: 'x',
      participantes: [],
      estado: 'abierto',
      siguientePaso: 'algo',
      urgencia: 3,
      ultimoAvance: 0,
      cerradoPor: null,
    });
    const { entrada } = await montarEntradaDirector(db, {
      historiaId: HISTORIA_ID,
      entradaJugador: 'x',
    });
    return entrada;
  }

  it('descarta personajes que no existen', async () => {
    const entrada = await entradaBase();
    const { decision: limpia, descartes } = sanearDecision(
      decision({ entran: [{ personajeId: 'fantasma', motivoDiegetico: 'aparece' }] }),
      entrada,
    );
    expect(limpia.entran).toHaveLength(0);
    expect(descartes.join(' ')).toContain('fantasma');
  });

  // Un personaje muerto no vuelve. Nunca.
  it('un personaje retirado nunca entra en escena', async () => {
    await db.query(`UPDATE personaje SET situacion = 'retirado' WHERE id = 'orso'`);
    const entrada = await entradaBase();
    const { decision: limpia, descartes } = sanearDecision(
      decision({ entran: [{ personajeId: 'orso', motivoDiegetico: 'vuelve de la tumba' }] }),
      entrada,
    );
    expect(limpia.entran).toHaveLength(0);
    expect(descartes.join(' ')).toMatch(/fuera de la historia/);
  });

  it('solo reacciona quien está delante, una vez y como mucho tres', async () => {
    const entrada = await entradaBase();
    const r = (personajeId: string) => ({
      personajeId,
      aQue: 'tu propuesta',
      desde: 'lo suyo',
      hacia: 'se_acerca' as const,
    });
    const { decision: limpia, descartes } = sanearDecision(
      decision({
        enEscena: [
          { personajeId: 'kaede', motivo: 'a' },
          { personajeId: 'orso', motivo: 'b' },
          { personajeId: 'teodor', motivo: 'c' },
        ],
        entran: [{ personajeId: 'mira', motivoDiegetico: 'd' }],
        // Kaede repetida; Mira, que entra, sí cuenta; la cuarta sobra.
        reacciones: [r('kaede'), r('kaede'), r('mira'), r('orso'), r('teodor'), r('fantasma')],
      }),
      entrada,
    );
    expect(limpia.reacciones.map((x) => x.personajeId)).toEqual(['kaede', 'mira', 'orso']);
    expect(descartes.join(' ')).toMatch(/ya reaccionaba/);
    expect(descartes.join(' ')).toMatch(/coro/);
  });

  it('relacionesDelHilo solo entre participantes del hilo que avanza, y como mucho dos', async () => {
    const entrada = await entradaBase();
    entrada.hilos = [{ ...entrada.hilos[0]!, id: 'h1', participantes: ['kaede', 'orso'] }];
    const rel = (deId: string, aId: string, n: string) => ({
      deId,
      aId,
      direccion: 'baja' as const,
      tipo: 'otro' as const,
      naturaleza: n,
      motivo: n,
    });
    const { decision: limpia, descartes } = sanearDecision(
      decision({
        hiloQueAvanza: { hiloId: 'h1', paso: 'el consejo discute' },
        relacionesDelHilo: [
          rel('kaede', 'orso', 'a'),
          rel('kaede', 'mira', 'b'), // mira no participa
          rel('orso', 'kaede', 'c'),
          rel('orso', 'kaede', 'd'), // par repetido
          rel('kaede', 'kaede', 'e'),
        ],
      }),
      entrada,
    );
    expect(limpia.relacionesDelHilo.map((r) => r.naturaleza)).toEqual(['a', 'c']);
    expect(descartes.join(' ')).toMatch(/vínculo de hilo/);
  });

  it('relacionesDelHilo nunca incluye al protagonista, aunque figure como participante', async () => {
    const entrada = await entradaBase();
    entrada.hilos = [{ ...entrada.hilos[0]!, id: 'h1', participantes: ['kaede', JUGADOR] }];
    const { decision: limpia } = sanearDecision(
      decision({
        hiloQueAvanza: { hiloId: 'h1', paso: 'x' },
        relacionesDelHilo: [
          { deId: 'kaede', aId: JUGADOR, direccion: 'baja', tipo: 'otro', naturaleza: 'a', motivo: 'a' },
          { deId: JUGADOR, aId: 'kaede', direccion: 'baja', tipo: 'otro', naturaleza: 'b', motivo: 'b' },
        ],
      }),
      entrada,
    );
    expect(limpia.relacionesDelHilo).toEqual([]);
  });

  it('sin hilo que avance no hay relacionesDelHilo', async () => {
    const entrada = await entradaBase();
    const { decision: limpia } = sanearDecision(
      decision({
        hiloQueAvanza: null,
        relacionesDelHilo: [
          { deId: 'kaede', aId: 'orso', direccion: 'baja', tipo: 'otro', naturaleza: 'a', motivo: 'a' },
        ],
      }),
      entrada,
    );
    expect(limpia.relacionesDelHilo).toEqual([]);
  });

  it('descarta la reacción de quien no está en escena', async () => {
    const entrada = await entradaBase();
    const { decision: limpia, descartes } = sanearDecision(
      decision({
        reacciones: [{ personajeId: 'orso', aQue: 'a', desde: 'b', hacia: 'se_aleja' }],
      }),
      entrada,
    );
    expect(limpia.reacciones).toEqual([]);
    expect(descartes.join(' ')).toMatch(/no está en escena/);
  });

  it('descarta memorias que no estaban entre los candidatos', async () => {
    const entrada = await entradaBase();
    const { decision: limpia, descartes } = sanearDecision(
      decision({ memoriasUsadas: ['h1', 'inventada'] }),
      entrada,
    );
    expect(limpia.memoriasUsadas).toEqual(['h1']);
    expect(descartes.join(' ')).toContain('inventada');
  });

  it('descarta un hilo que no existe', async () => {
    const entrada = await entradaBase();
    const { decision: limpia } = sanearDecision(
      decision({ hiloQueAvanza: { hiloId: 'no-existe', paso: 'x' } }),
      entrada,
    );
    expect(limpia.hiloQueAvanza).toBeNull();
  });

  it('conserva un hilo que sí existe', async () => {
    const entrada = await entradaBase();
    const { decision: limpia } = sanearDecision(
      decision({ hiloQueAvanza: { hiloId: 'hilo-real', paso: 'avanza' } }),
      entrada,
    );
    expect(limpia.hiloQueAvanza?.hiloId).toBe('hilo-real');
  });

  it('no deja que alguien entre si ya estaba en escena', async () => {
    const entrada = await entradaBase();
    const { decision: limpia, descartes } = sanearDecision(
      decision({
        enEscena: [{ personajeId: 'kaede', motivo: 'sigue' }],
        entran: [{ personajeId: 'kaede', motivoDiegetico: 'entra otra vez' }],
      }),
      entrada,
    );
    expect(limpia.entran).toHaveLength(0);
    expect(descartes.join(' ')).toContain('ya estaba en escena');
  });
});

// ---------------------------------------------------------------------------

describe('el Director', () => {
  it('devuelve la decisión saneada del modelo', async () => {
    const { entrada } = await montarEntradaDirector(db, {
      historiaId: HISTORIA_ID,
      entradaJugador: 'Abres la puerta.',
    });
    const proveedor = new ProveedorSimulado({
      guionJson: [
        decision({ entran: [{ personajeId: 'orso', motivoDiegetico: 'hace la ronda' }] }),
      ],
    });

    const { decision: resultado, degradado } = await dirigir(proveedor, entrada, { paso: 'director' });
    expect(degradado).toBe(false);
    expect(resultado.entran[0]?.personajeId).toBe('orso');
  });

  // Degradar con dignidad: una escena sosa es mejor que un turno perdido.
  it('cae en la decisión de emergencia si el modelo falla', async () => {
    const { entrada } = await montarEntradaDirector(db, {
      historiaId: HISTORIA_ID,
      entradaJugador: 'x',
    });
    const proveedor = new ConReintentos(
      new ProveedorSimulado({ guionJson: [{ basura: true }, { mas: 'basura' }] }),
      2,
    );

    const { decision: resultado, degradado, descartes } = await dirigir(proveedor, entrada, { paso: 'director' });
    expect(degradado).toBe(true);
    expect(resultado.enEscena.map((e) => e.personajeId)).toEqual(['kaede']);
    expect(descartes[0]).toMatch(/emergencia/);
  });

  it('reintenta y sale adelante si el segundo intento es válido', async () => {
    const { entrada } = await montarEntradaDirector(db, {
      historiaId: HISTORIA_ID,
      entradaJugador: 'x',
    });
    const proveedor = new ConReintentos(
      new ProveedorSimulado({ guionJson: [{ basura: true }, decision({ compas: 'revelacion' })] }),
      2,
    );
    const { decision: resultado, degradado } = await dirigir(proveedor, entrada, { paso: 'director' });
    expect(degradado).toBe(false);
    expect(resultado.compas).toBe('revelacion');
  });
});

// ---------------------------------------------------------------------------

describe('el elenco de la escena', () => {
  it('suma los que siguen y los que entran, y resta los que salen', () => {
    const d = decision({
      enEscena: [
        { personajeId: 'kaede', motivo: 'a' },
        { personajeId: 'orso', motivo: 'b' },
      ],
      entran: [{ personajeId: 'mira', motivoDiegetico: 'c' }],
      salen: [{ personajeId: 'orso', motivo: 'se marcha' }],
    });
    expect(elencoTrasDecision(d)).toEqual(['kaede', 'mira']);
  });

  it('una escena sin decisión está vacía', () => {
    expect(elencoTrasDecision(null)).toEqual([]);
  });
});

// ---------------------------------------------------------------------------

describe('el Narrador', () => {
  it('recibe los expedientes de quien actúa y de nadie más', async () => {
    const { entrada, candidatos } = await montarEntradaDirector(db, {
      historiaId: HISTORIA_ID,
      entradaJugador: 'x',
    });
    const d = decision({
      enEscena: [{ personajeId: 'kaede', motivo: 'sigue' }],
      entran: [{ personajeId: 'orso', motivoDiegetico: 'entra' }],
    });

    const contexto = await montarContextoNarracion(db, HISTORIA_ID, entrada, d, candidatos, SIN_RITMO);
    expect(contexto.expedientes.map((p) => p.id).sort()).toEqual(['kaede', 'orso']);

    const mensaje = mensajeVolatilNarrador(contexto);
    expect(mensaje).toContain('Kaede');
    expect(mensaje).toContain('Orso');
    // Mira y Teodor no pintan nada en esta escena.
    expect(mensaje).not.toContain('Mira');
    expect(mensaje).not.toContain('Teodor');
  });

  it('solo le llegan las memorias que el Director eligió', async () => {
    for (const id of ['h1', 'h2']) {
      await guardarHecho(db, {
        id,
        historiaId: HISTORIA_ID,
        turnoOrigenId: TURNO_RAIZ,
        texto: `hecho ${id}`,
        cita: null,
        importancia: 3,
        anclado: false,
        superadoPor: null,
        entidades: [],
        testigos: [],
        alcance: null,
        ecosRevisado: false,
        creadoEn: new Date().toISOString(),
      });
    }
    const { entrada, candidatos } = await montarEntradaDirector(db, {
      historiaId: HISTORIA_ID,
      entradaJugador: 'x',
    });
    const contexto = await montarContextoNarracion(
      db,
      HISTORIA_ID,
      entrada,
      decision({ memoriasUsadas: ['h1'] }),
      candidatos,
      SIN_RITMO,
    );

    expect(contexto.memorias.map((h) => h.id)).toEqual(['h1']);
    const mensaje = mensajeVolatilNarrador(contexto);
    expect(mensaje).toContain('hecho h1');
    expect(mensaje).not.toContain('hecho h2');
  });

  // Si esta prueba cae, el motor puede empezar a decidir por el jugador, que es
  // el fallo que más rompe la inmersión en segunda persona.
  it('sus instrucciones prohíben decidir por el jugador', async () => {
    const { entrada } = await montarEntradaDirector(db, {
      historiaId: HISTORIA_ID,
      entradaJugador: 'x',
    });
    const instrucciones = bloqueEstableNarrador(entrada);
    expect(instrucciones).toContain('Nunca decides lo que hace, siente, piensa o dice');
    expect(instrucciones).toContain('Decides confiar en ella');
    expect(instrucciones).toContain('segunda persona');
  });

  it('sus instrucciones limitan quién sabe lo que hizo el protagonista', async () => {
    const { entrada } = await montarEntradaDirector(db, {
      historiaId: HISTORIA_ID,
      entradaJugador: 'x',
    });
    const instrucciones = bloqueEstableNarrador(entrada).replace(/\s+/g, ' ');
    expect(instrucciones).toContain(
      'Solo saben lo que hizo el protagonista quienes lo presenciaron o quienes tienen "Ha oído" en su ficha.',
    );
    expect(instrucciones).toContain('Nadie más lo menciona ni actúa como si lo supiera.');
  });

  it('el stream entrega fragmentos y acaba con el uso', async () => {
    const { entrada, candidatos } = await montarEntradaDirector(db, {
      historiaId: HISTORIA_ID,
      entradaJugador: 'x',
    });
    const contexto = await montarContextoNarracion(
      db,
      HISTORIA_ID,
      entrada,
      decision(),
      candidatos,
      SIN_RITMO,
    );
    const proveedor = new ProveedorSimulado({
      guionTexto: ['La puerta cede con un chirrido largo.'],
    });

    let texto = '';
    let uso = null;
    for await (const f of narrar(proveedor, contexto, { paso: 'narrador' })) {
      if (f.tipo === 'texto') texto += f.texto;
      if (f.tipo === 'fin') uso = f.uso;
    }

    expect(texto).toBe('La puerta cede con un chirrido largo.');
    expect(uso).not.toBeNull();
  });

  it('narrar descarta el inicio del stream y emite un único fin', async () => {
    const { entrada, candidatos } = await montarEntradaDirector(db, {
      historiaId: HISTORIA_ID,
      entradaJugador: 'x',
    });
    const contexto = await montarContextoNarracion(
      db,
      HISTORIA_ID,
      entrada,
      decision(),
      candidatos,
      SIN_RITMO,
    );
    const proveedor = {
      nombre: 'falso',
      esReal: false,
      generarJson: async () => { throw new Error('no se usa'); },
      async *generarStream() {
        yield { tipo: 'inicio' as const, uso: USO_CERO, modelo: 'm' };
        yield { tipo: 'texto' as const, texto: 'Hola' };
        yield { tipo: 'fin' as const, uso: { ...USO_CERO, salida: 3 }, modelo: 'm' };
      },
    } as unknown as ProveedorModelo;
    const fines: unknown[] = [];
    for await (const f of narrar(proveedor, contexto, { paso: 'narrador' })) {
      if (f.tipo === 'fin') fines.push(f.uso);
    }
    expect(fines).toEqual([{ ...USO_CERO, salida: 3 }]);
  });
});

// ---------------------------------------------------------------------------

describe('el reparto entre bloque cacheado y volátil', () => {
  // Si algo volátil se cuela en el bloque estable, la caché se invalida cada
  // turno y la factura se multiplica sin que nada falle a la vista.
  it('el bloque estable no contiene contadores de ausencia', async () => {
    const { entrada } = await montarEntradaDirector(db, {
      historiaId: HISTORIA_ID,
      entradaJugador: 'x',
    });
    const estable = bloqueEstableDirector(entrada);
    expect(estable).not.toContain('turnos sin aparecer');
    expect(estable).not.toContain('Candidatos de memoria');
  });

  it('el bloque estable sí contiene el mundo y las reseñas del elenco', async () => {
    const { entrada } = await montarEntradaDirector(db, {
      historiaId: HISTORIA_ID,
      entradaJugador: 'x',
    });
    const estable = bloqueEstableDirector(entrada);
    expect(estable).toContain('El vagón de pruebas');
    expect(estable).toContain('[kaede]');
    expect(estable).toContain('[mira]');
  });

  it('el bloque estable es idéntico entre dos turnos distintos', async () => {
    const a = await montarEntradaDirector(db, {
      historiaId: HISTORIA_ID,
      entradaJugador: 'primera acción',
    });
    const b = await montarEntradaDirector(db, {
      historiaId: HISTORIA_ID,
      entradaJugador: 'segunda acción, muy distinta',
    });
    expect(bloqueEstableDirector(a.entrada)).toBe(bloqueEstableDirector(b.entrada));
  });
});

describe('la longitud se le dice al Narrador en cada pasaje', () => {
  /*
   * Estaba como tabla en el bloque cacheado y el Narrador la desbordaba: 454
   * palabras en una revelación con techo de 350. Una cifra concreta en el
   * mensaje de este pasaje pesa mucho más que una tabla leída mil turnos atrás.
   */
  it('una transición pide menos palabras que una revelación', async () => {
    const { db } = await sembrar();
    const { entrada, candidatos } = await montarEntradaDirector(db, {
      historiaId: HISTORIA_ID,
      entradaJugador: 'x',
    });

    const corto = mensajeVolatilNarrador(
      await montarContextoNarracion(
        db,
        HISTORIA_ID,
        entrada,
        decision({ compas: 'transicion' }),
        candidatos,
        SIN_RITMO,
      ),
    );
    const largo = mensajeVolatilNarrador(
      await montarContextoNarracion(
        db,
        HISTORIA_ID,
        entrada,
        decision({ compas: 'revelacion' }),
        candidatos,
        SIN_RITMO,
      ),
    );

    expect(corto).toContain('unas 160 palabras');
    expect(corto).toContain('no pases de 220');
    expect(largo).toContain('unas 420 palabras');
    expect(largo).toContain('no pases de 600');
  });
});

describe('el reparto reacciona a lo que hace el jugador', () => {
  async function mensajeCon(parcial: Partial<DecisionDirector>) {
    const { entrada, candidatos } = await montarEntradaDirector(db, {
      historiaId: HISTORIA_ID,
      entradaJugador: 'Propongo votar',
    });
    return mensajeVolatilNarrador(
      await montarContextoNarracion(db, HISTORIA_ID, entrada, decision(parcial), candidatos, SIN_RITMO),
    );
  }

  it('le dice al Narrador quién reacciona, a qué y hacia dónde, con nombre', async () => {
    const mensaje = await mensajeCon({
      reacciones: [
        { personajeId: 'kaede', aQue: 'tu propuesta de votar', desde: 'sus ganas de que alguien mande', hacia: 'se_acerca' },
      ],
    });
    expect(mensaje).toContain('Quién reacciona');
    expect(mensaje).toContain('**Kaede**, a tu propuesta de votar');
    expect(mensaje).toContain('se acerca a ti');
    // Las direcciones llegan en palabras: el Narrador no ve etiquetas de motor.
    expect(mensaje).not.toContain('se_acerca');
  });

  it('sin reacciones no inventa la sección', async () => {
    const mensaje = await mensajeCon({ reacciones: [] });
    expect(mensaje).not.toContain('Quién reacciona');
  });

  it('sin hilo que avance, prohíbe rematar con un misterio nuevo', async () => {
    const mensaje = await mensajeCon({ hiloQueAvanza: null });
    expect(mensaje).toContain('no remates con un misterio nuevo');
  });

  it('con un hilo avanzando, el anzuelo tiene que ser de ese hilo', async () => {
    const mensaje = await mensajeCon({ hiloQueAvanza: { hiloId: 'h', paso: 'Alguien pregunta por ti en portería' } });
    expect(mensaje).not.toContain('no remates con un misterio nuevo');
    expect(mensaje).toContain('que sea de este hilo');
  });
});

describe('el Narrador y el registro', () => {
  async function contextoConFichas() {
    const proveedor = new ProveedorSimulado({
      alGenerarFicha: (o) =>
        o.usuario.includes('el protagonista')
          ? {
              titulo: '',
              afiliacion: '',
              estado: 'entero',
              talentos: [],
              atributos: [
                { clave: 'cuerpo', valor: 18, evidencia: '' },
                { clave: 'mente', valor: 40, evidencia: '' },
              ],
              habilidades: [],
              objetos: [{ nombre: 'un billete sin destino', descripcion: '', cantidad: 1 }],
              dinero: 340,
              relacionContigo: null,
            }
          : {
              titulo: '',
              afiliacion: '',
              estado: 'herida',
              talentos: [],
              atributos: [
                { clave: 'cuerpo', valor: 73, evidencia: '' },
                { clave: 'mente', valor: 41, evidencia: '' },
              ],
              habilidades: [],
              objetos: [],
              dinero: 0,
              relacionContigo: { intensidad: 37, naturaleza: 'amable' },
            },
    });
    await asegurarFichas({ db, proveedor, historiaId: HISTORIA_ID, etiqueta: { paso: 'fichas' } }, [JUGADOR, 'kaede']);
    const { entrada, candidatos } = await montarEntradaDirector(db, {
      historiaId: HISTORIA_ID,
      entradaJugador: 'x',
    });
    return montarContextoNarracion(db, HISTORIA_ID, entrada, decision(), candidatos, SIN_RITMO);
  }

  it('le dice en palabras dónde está cada uno frente al protagonista', async () => {
    const mensaje = mensajeVolatilNarrador(await contextoConFichas());
    expect(mensaje).toContain('En Cuerpo está muy por encima de ti');
    expect(mensaje).toContain('herida');
    expect(mensaje).toContain('un billete sin destino');
  });

  it('le dice lo que hay entre dos personajes en escena, en palabras y sin cifra', async () => {
    await guardarRelacion(db, {
      id: 'rel-ko',
      historiaId: HISTORIA_ID,
      deId: 'kaede',
      aId: 'orso',
      tipo: 'otro',
      naturaleza: 'le debe una',
      intensidad: 30,
      notaReciente: '',
      ultimoCambio: null,
      ultimaDireccion: null,
      observada: false, porRumor: false,
    });
    const { entrada, candidatos } = await montarEntradaDirector(db, {
      historiaId: HISTORIA_ID,
      entradaJugador: 'x',
    });
    const contexto = await montarContextoNarracion(
      db,
      HISTORIA_ID,
      entrada,
      decision({
        enEscena: [
          { personajeId: 'kaede', motivo: 'sigue aquí' },
          { personajeId: 'orso', motivo: 'sigue aquí' },
        ],
      }),
      candidatos,
      SIN_RITMO,
    );
    const mensaje = mensajeVolatilNarrador(contexto);
    expect(mensaje).toContain('Kaede con Orso: recelo, le debe una.');
    expect(mensaje).toContain('# Entre ellos');
    const linea = mensaje.split(String.fromCharCode(10)).find((l) => l.includes('Kaede con Orso')) ?? '';
    expect(linea).not.toContain('30');
  });

  it('el tipo del vínculo llega al Narrador como palabra', async () => {
    await guardarRelacion(db, {
      id: 'rel-ko', historiaId: HISTORIA_ID, deId: 'kaede', aId: 'orso', tipo: 'familia',
      naturaleza: 'le debe una', intensidad: 30, notaReciente: '', ultimoCambio: null,
      ultimaDireccion: null, observada: false, porRumor: false,
    });
    const { entrada, candidatos } = await montarEntradaDirector(db, { historiaId: HISTORIA_ID, entradaJugador: 'x' });
    const contexto = await montarContextoNarracion(
      db, HISTORIA_ID, entrada,
      decision({ enEscena: [{ personajeId: 'kaede', motivo: 'sigue aquí' }, { personajeId: 'orso', motivo: 'sigue aquí' }] }),
      candidatos, SIN_RITMO,
    );
    expect(mensajeVolatilNarrador(contexto)).toContain('Kaede con Orso: recelo, familia, le debe una.');
  });

  it('palabraDeTipo: romántico con tilde, y otro no se escribe', () => {
    expect(palabraDeTipo('romantico')).toBe('romántico');
    expect(palabraDeTipo('profesional')).toBe('profesional');
    expect(palabraDeTipo('otro')).toBeNull();
  });

  it('le dice cómo le trata cada uno según su nivel de relación, sin cifra', async () => {
    const mensaje = mensajeVolatilNarrador(await contextoConFichas());
    // Kaede está en 37: Cordial.
    expect(mensaje).toContain('**Cómo te trata:** Cordial (amable)');
    expect(mensaje).toContain('Te trata con normalidad');
  });

  // Si esta prueba cae, una cifra del registro puede acabar escrita en la novela.
  it('su prompt no contiene ningún número de atributo, talento ni relación', async () => {
    const mensaje = mensajeVolatilNarrador(await contextoConFichas());
    for (const cifra of ['73', '18', '40', '41', '37']) {
      expect(mensaje).not.toMatch(new RegExp(`\b${cifra}\b`));
    }
  });
});

describe('los ecos en el Narrador', () => {
  async function sembrarEco() {
    await guardarHecho(db, {
      id: 'h-eco', historiaId: HISTORIA_ID, turnoOrigenId: null, texto: 'Acusaste a Orso de mentir', cita: null,
      importancia: 3, anclado: false, superadoPor: null, entidades: [],
      testigos: ['orso', JUGADOR], alcance: 'reservado', ecosRevisado: true,
      creadoEn: new Date().toISOString(),
    });
    await guardarEco(db, {
      id: 'eco_x', historiaId: HISTORIA_ID, hechoId: 'h-eco', turnoOrigenId: null, desde: 'orso',
      hacia: 'kaede', salto: 2, version: 'le escupiste a Orso', fiel: false, motivo: '',
      tipoMotivo: 'chisme', medio: 'habladurías', reaccion: 'baja', naturaleza: 'imprudente',
      llegaEn: 10, aplicado: true, alJugadorEn: null, alJugadorMedio: null, alJugadorQuien: null,
    });
  }

  async function mensajeConEco(parcial: Partial<DecisionDirector> = {}) {
    const { entrada, candidatos } = await montarEntradaDirector(db, { historiaId: HISTORIA_ID, entradaJugador: 'x' });
    return mensajeVolatilNarrador(
      await montarContextoNarracion(db, HISTORIA_ID, entrada, decision(parcial), candidatos, SIN_RITMO),
    );
  }

  it('quien oyo un rumor llega sabiendolo, en palabras y sin cifra', async () => {
    await sembrarEco();
    const mensaje = await mensajeConEco();
    expect(mensaje).toContain('**Ha oído:** Ha oído, por Orso, que le escupiste a Orso');
    expect(mensaje).toContain('en realidad: Acusaste a Orso de mentir');
    expect(mensaje).toContain('Puede decirlo, insinuarlo o callárselo');
    const linea = mensaje.split(String.fromCharCode(10)).find((l) => l.includes('**Ha oído:**')) ?? '';
    expect(linea).not.toMatch(/[0-9]/);
  });

  it('con cinco ecos llegados a un presente, el Narrador recibe los tres más recientes', async () => {
    for (let i = 1; i <= 5; i++) {
      await guardarHecho(db, {
        id: `h-c${i}`, historiaId: HISTORIA_ID, turnoOrigenId: null, texto: `Hecho ${i}`, cita: null,
        importancia: 3, anclado: false, superadoPor: null, entidades: [],
        testigos: ['orso', JUGADOR], alcance: 'publico', ecosRevisado: true,
        creadoEn: new Date().toISOString(),
      });
      await guardarEco(db, {
        id: `eco_c${i}`, historiaId: HISTORIA_ID, hechoId: `h-c${i}`, turnoOrigenId: null, desde: 'orso',
        hacia: 'kaede', salto: 1, version: `RUMOR-${i}`, fiel: true, motivo: '',
        tipoMotivo: 'chisme', medio: 'habladurías', reaccion: 'baja', naturaleza: 'imprudente',
        llegaEn: i * 10, aplicado: true, alJugadorEn: null, alJugadorMedio: null, alJugadorQuien: null,
      });
    }
    const mensaje = await mensajeConEco();
    const vistos = [1, 2, 3, 4, 5].filter((i) => mensaje.includes(`RUMOR-${i}`));
    expect(vistos).toEqual([3, 4, 5]);
  });

  it('quien no esta en escena no lo trae', async () => {
    await sembrarEco();
    const mensaje = await mensajeConEco({ enEscena: [{ personajeId: 'orso', motivo: 'x' }] });
    expect(mensaje).not.toContain('**Ha oído:**');
  });

  it('si la decision trae ecoAlJugador, le llega un rumor dentro de la escena', async () => {
    await sembrarEco();
    const mensaje = await mensajeConEco({ ecoAlJugador: { ecoId: 'eco_x', medio: 'una nota' } });
    expect(mensaje).toContain('# Te llega un rumor');
    expect(mensaje).toContain('por una nota: «le escupiste a Orso»');
  });

  it('ecoEnPalabras: version fiel, deformada y de la multitud', () => {
    const base = {
      id: 'e', historiaId: 'h', hechoId: 'x', turnoOrigenId: null, desde: 'pip', hacia: 'kaede',
      salto: 1 as const, version: 'le escupiste al sumo sacerdote', fiel: false, motivo: '',
      tipoMotivo: 'chisme' as const, medio: 'x', reaccion: 'baja' as const, naturaleza: 'imprudente',
      llegaEn: 0, aplicado: true, alJugadorEn: null, alJugadorMedio: null, alJugadorQuien: null,
    };
    expect(ecoEnPalabras(base, 'Pip', 'Acusaste al sumo sacerdote de mentir')).toBe(
      'Ha oído, por Pip, que le escupiste al sumo sacerdote (versión exagerada; en realidad: Acusaste al sumo sacerdote de mentir). Te cree imprudente.',
    );
    expect(ecoEnPalabras({ ...base, fiel: true }, 'Pip', 'x')).toBe(
      'Ha oído, por Pip, que le escupiste al sumo sacerdote. Te cree imprudente.',
    );
    expect(ecoEnPalabras({ ...base, fiel: true, desde: '__multitud__' }, 'la gente', 'x')).toBe(
      'Ha oído comentar que le escupiste al sumo sacerdote. Te cree imprudente.',
    );
  });
});

describe('el Narrador vela a quien el protagonista no conoce (F7)', () => {
  it('montado desde la base, el nombre de un no presentado no llega; el de un presentado sí', async () => {
    const { db: propia } = await sembrar();
    await presentar(propia, TURNO_RAIZ, HISTORIA_ID, 'kaede');
    const { entrada, candidatos } = await montarEntradaDirector(propia, { historiaId: HISTORIA_ID, entradaJugador: 'x' });
    const d = decision({
      enEscena: [{ personajeId: 'kaede', motivo: 'sigue' }],
      entran: [{ personajeId: 'orso', motivoDiegetico: 'entra' }],
    });
    const contexto = await montarContextoNarracion(propia, HISTORIA_ID, entrada, d, candidatos, SIN_RITMO);
    const mensaje = mensajeVolatilNarrador(contexto);
    expect(mensaje).not.toContain('Orso');
    expect(mensaje).toMatch(/[Uu]na persona desconocida/);
    expect(mensaje).toContain('Kaede');
    await propia.cerrar();
  });
});
