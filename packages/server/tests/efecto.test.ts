/**
 * El invariante del rebobinado.
 *
 * Si estas pruebas fallan, rebobinar deja la partida arrastrando consecuencias
 * de escenas que el jugador descartó. Es el peor fallo posible del motor,
 * porque no se ve: la historia simplemente empieza a no tener sentido.
 */

import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '../src/db/client.js';
import { HISTORIA_ID, TURNO_RAIZ, sembrar } from './ayuda.js';
import {
  contarEfectos,
  deshacerEfectos,
  rehacerEfectos,
  registrarCambio,
  sellarEfectos,
} from '../src/db/repos/efecto.js';
import { guardarHecho, listarHechos } from '../src/db/repos/memoria.js';
import {
  despertar,
  guardarEstado,
  listarPersonajes,
  obtenerEstado,
  obtenerPersonaje,
} from '../src/db/repos/personaje.js';
import {
  guardarHilo,
  guardarRelacion,
  listarHilos,
  obtenerHilo,
  obtenerRelacion,
} from '../src/db/repos/hilo.js';
import { fijarReloj, obtenerHistoria } from '../src/db/repos/historia.js';
import { guardarTurno } from '../src/db/repos/turno.js';

let db: Db;
const TURNO = 'turno-que-se-deshace';

beforeEach(async () => {
  ({ db } = await sembrar());
  await guardarTurno(db, {
    id: TURNO,
    historiaId: HISTORIA_ID,
    padreId: TURNO_RAIZ,
    indice: 1,
    entradaJugador: 'Abres la puerta del vagón.',
    prosa: 'La puerta cede.',
    decisionDirector: null,
    notaDelJugador: null,
    coste: null,
    escenaId: null,
    sugerencias: [],
    memoria: 'ok', lugarFinal: null, creadoEn: new Date().toISOString(),
  });
});

afterEach(async () => {
  await db.cerrar();
});

/** Fotografía del estado que el rebobinado debe dejar como estaba. */
async function fotografia() {
  const hechos = await listarHechos(db, HISTORIA_ID);
  const hilos = await listarHilos(db, HISTORIA_ID);
  const personajes = await listarPersonajes(db, 'mundo-prueba', null);
  const estado = await obtenerEstado(db, HISTORIA_ID, 'kaede');
  return {
    hechos: hechos.map((h) => `${h.id}:${h.texto}:${h.anclado}`).sort(),
    hilos: hilos.map((h) => `${h.id}:${h.urgencia}:${h.siguientePaso}`).sort(),
    personajes: personajes.map((p) => `${p.id}:${p.situacion}:${JSON.stringify(p.rasgos)}`).sort(),
    estado: estado ? `${estado.ubicacion}:${estado.ultimaAparicion}` : null,
  };
}

describe('inserciones', () => {
  it('un hecho creado en el turno desaparece al deshacerlo', async () => {
    const antes = await fotografia();

    await registrarCambio(db, TURNO, 'hecho', ['h-nuevo']);
    await guardarHecho(db, {
      id: 'h-nuevo',
      historiaId: HISTORIA_ID,
      turnoOrigenId: TURNO,
      texto: 'Kaede te vio forzar la cerradura',
      cita: null,
      importancia: 4,
      anclado: false,
      superadoPor: null,
      entidades: ['kaede'],
      testigos: ['kaede'],
      alcance: null,
      ecosRevisado: false,
      creadoEn: new Date().toISOString(),
    });

    expect(await listarHechos(db, HISTORIA_ID)).toHaveLength(1);
    await deshacerEfectos(db, TURNO);
    expect(await fotografia()).toEqual(antes);
  });

  it('borra también los testigos del hecho deshecho', async () => {
    await registrarCambio(db, TURNO, 'hecho', ['h-nuevo']);
    await guardarHecho(db, {
      id: 'h-nuevo',
      historiaId: HISTORIA_ID,
      turnoOrigenId: TURNO,
      texto: 'algo',
      cita: null,
      importancia: 3,
      anclado: false,
      superadoPor: null,
      entidades: [],
      testigos: ['kaede', 'orso'],
      alcance: null,
      ecosRevisado: false,
      creadoEn: new Date().toISOString(),
    });
    await deshacerEfectos(db, TURNO);

    const { rows } = await db.query(`SELECT * FROM hecho_testigo`);
    expect(rows).toHaveLength(0);
  });
});

describe('actualizaciones', () => {
  it('restaura la urgencia y el paso previsto de un hilo', async () => {
    await guardarHilo(db, {
      id: 'conspiracion',
      historiaId: HISTORIA_ID,
      titulo: 'La conspiración del vagón 7',
      descripcion: 'Alguien reparte llaves que no debería tener.',
      participantes: ['orso'],
      estado: 'abierto',
      siguientePaso: 'Orso esconde la llave bajo el asiento',
      urgencia: 3,
      ultimoAvance: 0,
      cerradoPor: null,
    });
    const antes = await fotografia();

    await registrarCambio(db, TURNO, 'hilo', ['conspiracion']);
    await guardarHilo(db, {
      id: 'conspiracion',
      historiaId: HISTORIA_ID,
      titulo: 'La conspiración del vagón 7',
      descripcion: 'Alguien reparte llaves que no debería tener.',
      participantes: ['orso', 'kaede'],
      estado: 'abierto',
      siguientePaso: 'Kaede descubre a Orso',
      urgencia: 8,
      ultimoAvance: 1,
      cerradoPor: null,
    });
    expect((await obtenerHilo(db, 'conspiracion'))?.urgencia).toBe(8);

    await deshacerEfectos(db, TURNO);
    const restaurado = await obtenerHilo(db, 'conspiracion');
    expect(restaurado?.urgencia).toBe(3);
    expect(restaurado?.siguientePaso).toBe('Orso esconde la llave bajo el asiento');
    expect(restaurado?.participantes).toEqual(['orso']);
    expect(await fotografia()).toEqual(antes);
  });

  it('restaura una clave compuesta (el estado de un personaje)', async () => {
    await guardarEstado(db, {
      personajeId: 'kaede',
      historiaId: HISTORIA_ID,
      ubicacion: 'vagón 3',
      situacionActual: 'Ilesa.',
      ultimaAparicion: 0,
    });
    const antes = await fotografia();

    await registrarCambio(db, TURNO, 'personaje_estado', ['kaede', HISTORIA_ID]);
    await guardarEstado(db, {
      personajeId: 'kaede',
      historiaId: HISTORIA_ID,
      ubicacion: 'furgón de cola',
      situacionActual: 'Con el hombro dislocado.',
      ultimaAparicion: 1,
    });

    await deshacerEfectos(db, TURNO);
    const estado = await obtenerEstado(db, HISTORIA_ID, 'kaede');
    expect(estado?.ubicacion).toBe('vagón 3');
    expect(estado?.situacionActual).toBe('Ilesa.');
    expect(await fotografia()).toEqual(antes);
  });

  // Los rasgos van en una columna jsonb: si el restaurado no maneja bien los
  // tipos compuestos, la evolución de personaje quedaría corrupta al rebobinar.
  it('restaura los rasgos de un personaje, que viven en jsonb', async () => {
    const antes = await fotografia();

    await registrarCambio(db, TURNO, 'personaje', ['kaede']);
    await db.query(`UPDATE personaje SET rasgos = $2 WHERE id = $1`, [
      'kaede',
      JSON.stringify([
        { nombre: 'arrogancia', base: 7, actual: 4, estado: 'grieta', nota: 'la desarmaron' },
      ]),
    ]);

    await deshacerEfectos(db, TURNO);
    const [kaede] = (await listarPersonajes(db, 'mundo-prueba', null)).filter((p) => p.id === 'kaede');
    expect(kaede?.rasgos[0]?.actual).toBe(7);
    expect(kaede?.rasgos[0]?.estado).toBe('estable');
    expect(await fotografia()).toEqual(antes);
  });

  it('restaura el despertar de un personaje dormido', async () => {
    const antes = await fotografia();

    await registrarCambio(db, TURNO, 'personaje', ['mira']);
    await db.query(
      `UPDATE personaje SET expediente = 'largo', situacion = 'despierto' WHERE id = 'mira'`,
    );

    await deshacerEfectos(db, TURNO);
    const [mira] = (await listarPersonajes(db, 'mundo-prueba', null)).filter((p) => p.id === 'mira');
    expect(mira?.situacion).toBe('dormido');
    expect(mira?.expediente).toBeNull();
    expect(await fotografia()).toEqual(antes);
  });
});

describe('el invariante completo', () => {
  // La prueba que resume toda la tabla efecto_turno: un turno que toca de todo,
  // deshecho, tiene que dejar la partida exactamente como estaba.
  it('un turno que lo toca todo se deshace sin dejar rastro', async () => {
    await guardarHilo(db, {
      id: 'conspiracion',
      historiaId: HISTORIA_ID,
      titulo: 'Conspiración',
      descripcion: 'x',
      participantes: [],
      estado: 'abierto',
      siguientePaso: 'paso original',
      urgencia: 2,
      ultimoAvance: 0,
      cerradoPor: null,
    });
    await guardarEstado(db, {
      personajeId: 'orso',
      historiaId: HISTORIA_ID,
      ubicacion: 'locomotora',
      situacionActual: 'Tranquilo.',
      ultimaAparicion: 0,
    });
    const antes = await fotografia();

    // Un turno completo: crea dos hechos, mueve un hilo, cambia un estado,
    // despierta a un dormido y le abre una grieta a otro.
    await registrarCambio(db, TURNO, 'hecho', ['n1']);
    await guardarHecho(db, {
      id: 'n1',
      historiaId: HISTORIA_ID,
      turnoOrigenId: TURNO,
      texto: 'uno',
      cita: null,
      importancia: 3,
      anclado: false,
      superadoPor: null,
      entidades: ['kaede'],
      testigos: ['kaede'],
      alcance: null,
      ecosRevisado: false,
      creadoEn: new Date().toISOString(),
    });
    await registrarCambio(db, TURNO, 'hecho', ['n2']);
    await guardarHecho(db, {
      id: 'n2',
      historiaId: HISTORIA_ID,
      turnoOrigenId: TURNO,
      texto: 'dos',
      cita: null,
      importancia: 5,
      anclado: true,
      superadoPor: null,
      entidades: [],
      testigos: [],
      alcance: null,
      ecosRevisado: false,
      creadoEn: new Date().toISOString(),
    });
    await registrarCambio(db, TURNO, 'hilo', ['conspiracion']);
    await db.query(
      `UPDATE hilo SET urgencia = 9, siguiente_paso = 'paso nuevo' WHERE id = 'conspiracion'`,
    );
    await registrarCambio(db, TURNO, 'personaje_estado', ['orso', HISTORIA_ID]);
    await db.query(
      `UPDATE personaje_estado SET ubicacion = 'vagón 9' WHERE personaje_id = 'orso'`,
    );
    await registrarCambio(db, TURNO, 'personaje', ['teodor']);
    await db.query(
      `UPDATE personaje SET situacion = 'despierto', expediente = 'x' WHERE id = 'teodor'`,
    );

    expect(await contarEfectos(db, TURNO)).toBe(5);

    const deshechos = await deshacerEfectos(db, TURNO);
    expect(deshechos).toBe(5);
    expect(await fotografia()).toEqual(antes);
    // El registro se conserva: deshacer tiene que poder rehacerse para que el
    // jugador pueda volver a entrar en una rama que abandonó.
    expect(await contarEfectos(db, TURNO)).toBe(5);
  });

  it('deshacer un turno sin efectos no hace nada y no falla', async () => {
    const antes = await fotografia();
    expect(await deshacerEfectos(db, TURNO)).toBe(0);
    expect(await fotografia()).toEqual(antes);
  });
});

describe('protección de la lista blanca', () => {
  it('rechaza registrar cambios sobre una tabla desconocida', async () => {
    await expect(registrarCambio(db, TURNO, 'tabla_inventada', ['x'])).rejects.toThrow(
      /no registrable/i,
    );
  });

  it('rechaza un número de claves que no cuadra con la tabla', async () => {
    await expect(registrarCambio(db, TURNO, 'personaje_estado', ['solo-una'])).rejects.toThrow(
      /necesita 2 valores/,
    );
  });
});

describe('las tablas del registro', () => {
  it('el rebobinado sabe registrarlas', async () => {
    const { db } = await sembrar();
    const casos: [string, string[]][] = [
      ['ficha', [HISTORIA_ID, '__jugador__']],
      ['atributo', [HISTORIA_ID, '__jugador__', 'control']],
      ['talento', [HISTORIA_ID, '__jugador__', 'control']],
      ['habilidad', ['hab-1']],
      ['objeto', ['obj-1']],
    ];
    for (const [tabla, claves] of casos) {
      await expect(registrarCambio(db, TURNO_RAIZ, tabla, claves)).resolves.not.toThrow();
    }
    await db.cerrar();
  });
});

describe('instantáneas anteriores a una columna nueva', () => {
  /** Simula una instantánea tomada antes de que existiera la columna. */
  const quitar = (columna: string, campo: 'valor_anterior' | 'valor_nuevo') =>
    db.query(`UPDATE efecto_turno SET ${campo} = ${campo} - $2 WHERE turno_id = $1`, [TURNO, columna]);

  it('deshacer y rehacer la creación de una relación sin tipo no falla y la deja en otro', async () => {
    await registrarCambio(db, TURNO, 'relacion', ['rel-nueva']);
    await guardarRelacion(db, {
      id: 'rel-nueva', historiaId: HISTORIA_ID, deId: 'kaede', aId: 'orso', tipo: 'rivalidad',
      naturaleza: 'recelo', intensidad: 40, notaReciente: '', ultimoCambio: null,
      ultimaDireccion: null, observada: false, porRumor: false,
    });
    await sellarEfectos(db, TURNO);
    await quitar('tipo', 'valor_nuevo');

    await deshacerEfectos(db, TURNO);
    expect(await obtenerRelacion(db, HISTORIA_ID, 'kaede', 'orso')).toBeNull();
    await rehacerEfectos(db, TURNO);
    expect((await obtenerRelacion(db, HISTORIA_ID, 'kaede', 'orso'))?.tipo).toBe('otro');
  });

  it('deshacer con una historia sin protagonista_menor en la instantánea conserva el valor actual', async () => {
    await db.query(`UPDATE historia SET protagonista_menor = false WHERE id = $1`, [HISTORIA_ID]);
    await registrarCambio(db, TURNO, 'historia', [HISTORIA_ID]);
    await fijarReloj(db, HISTORIA_ID, 90, 'lluvia fina');
    await quitar('protagonista_menor', 'valor_anterior');

    await deshacerEfectos(db, TURNO);
    const h = await obtenerHistoria(db, HISTORIA_ID);
    expect(h?.relojMinuto).toBe(0);
    expect(h?.protagonistaMenor).toBe(false);
  });

  it('deshacer con un personaje sin fijos en la instantánea conserva sus fijos', async () => {
    await registrarCambio(db, TURNO, 'personaje', ['mira']);
    await despertar(db, 'mira', 'Expediente nuevo de Mira.');
    await quitar('fijos', 'valor_anterior');

    await deshacerEfectos(db, TURNO);
    const mira = await obtenerPersonaje(db, 'mira');
    expect(mira?.situacion).toBe('dormido');
    expect(mira?.fijos.menor).toBe(false);
  });

  // Esta ya pasa hoy: protege que el cambio no deje de restaurar los null guardados.
  it('una instantánea nueva con un null explícito sigue restaurando null', async () => {
    await db.query(`UPDATE historia SET protagonista_menor = NULL WHERE id = $1`, [HISTORIA_ID]);
    await registrarCambio(db, TURNO, 'historia', [HISTORIA_ID]);
    await db.query(`UPDATE historia SET protagonista_menor = true WHERE id = $1`, [HISTORIA_ID]);

    await deshacerEfectos(db, TURNO);
    expect((await obtenerHistoria(db, HISTORIA_ID))?.protagonistaMenor).toBeNull();
  });
});
