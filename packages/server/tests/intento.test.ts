/**
 * Pruebas de `engine/intento.ts`: la dificultad sale de los datos, y el coste
 * de una tirada (condición, relación, objeto, progresión y hecho del motor) se
 * escribe con `registrarCambio`, así que rebobinar lo deshace.
 */

import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { JUGADOR, SISTEMA_POR_DEFECTO, type SistemaMundo } from '@umbral/shared';
import type { Db } from '../src/db/client.js';
import { HISTORIA_ID, TURNO_RAIZ, fijosDePrueba, personajeDePrueba, sembrar } from './ayuda.js';
import { aplicarIntento, dificultadDe, valorCentralDeLetra } from '../src/engine/intento.js';
import { indiceDeLetra, bandaIndice } from '../src/engine/economia.js';
import { condicionesActivas } from '../src/db/repos/condicion.js';
import { deshacerEfectos } from '../src/db/repos/efecto.js';
import { guardarRelacion, obtenerRelacion } from '../src/db/repos/hilo.js';
import {
  crearCabeceraSiFalta,
  guardarAtributo,
  guardarObjeto,
  listarAtributos,
  listarObjetos,
} from '../src/db/repos/registro.js';
import { listarHechos } from '../src/db/repos/memoria.js';
import { guardarPersonaje } from '../src/db/repos/personaje.js';
import type { IntentoSaneado, ResultadoTirada } from '../src/engine/tirada.js';

let db: Db;

beforeEach(async () => {
  ({ db } = await sembrar());
});

afterEach(async () => {
  await db.cerrar();
});

const BANDAS = SISTEMA_POR_DEFECTO.bandas;

const sistema: SistemaMundo = {
  ...SISTEMA_POR_DEFECTO,
  obstaculos: [{ id: 'puerta-blindada', nombre: 'La puerta blindada', lugar: 'vagón 3', clase: 'dificil' }],
};

const intento = (parcial: Partial<IntentoSaneado> = {}): IntentoSaneado => ({
  clave: 'cuerpo',
  oposicion: 'kaede',
  acto: 'Fuerzo la puerta con la ganzúa',
  factores: [],
  ...parcial,
});

const BASE = {
  turnoId: TURNO_RAIZ,
  historiaId: HISTORIA_ID,
  indice: 1,
  presentes: ['kaede'],
  nombreJugador: 'Nadie',
};

describe('dificultadDe', () => {
  const presentes = [{ id: 'kaede', bandas: { cuerpo: 'B+' } }, { id: 'orso' }];

  it('toma la banda del oponente en esa clave', () => {
    expect(dificultadDe('kaede', presentes, sistema, 'cuerpo')).toBe(indiceDeLetra('B+', BANDAS));
  });

  it('sin banda del oponente en esa clave, la de la clase normal', () => {
    expect(dificultadDe('kaede', presentes, sistema, 'mente')).toBe(indiceDeLetra('D', BANDAS));
    expect(dificultadDe('orso', presentes, sistema, 'cuerpo')).toBe(indiceDeLetra('D', BANDAS));
  });

  it('un obstáculo, la letra de su clase', () => {
    expect(dificultadDe('puerta-blindada', presentes, sistema, 'cuerpo')).toBe(indiceDeLetra('C', BANDAS));
  });

  it('sin oponente ni obstáculo, la clase normal', () => {
    expect(dificultadDe('normal', presentes, sistema, 'cuerpo')).toBe(indiceDeLetra('D', BANDAS));
  });
});

describe('valorCentralDeLetra', () => {
  it('cae en el tercio de la letra, en su centro', () => {
    for (const letra of ['F-', 'E', 'D+', 'B-', 'SS+']) {
      const v = valorCentralDeLetra(letra, BANDAS);
      expect(bandaIndice(v, BANDAS)).toBe(indiceDeLetra(letra, BANDAS));
    }
    // D cubre 36-50; su tercio central es 41-45.
    expect(valorCentralDeLetra('D', BANDAS)).toBe(43);
  });
});

describe('aplicarIntento', () => {
  it('abre la condición con la duración del coste y deja un hecho del motor con marcas', async () => {
    const resultado: ResultadoTirada = {
      resultado: 'fallo',
      modificador: -6,
      dados: null,
      costes: [{ tipo: 'condicion', condicion: 'herido', turnos: 4, claves: ['cuerpo'], resta: 1 }],
    };
    await aplicarIntento(db, { ...BASE, intento: intento(), resultado });

    const activas = await condicionesActivas(db, HISTORIA_ID, JUGADOR, 1, [TURNO_RAIZ]);
    expect(activas).toHaveLength(1);
    expect(activas[0]).toMatchObject({ tipo: 'herido', duracion: 4, resta: 1, claves: ['cuerpo'] });
    // Dura cuatro turnos, no lo que diga el catálogo.
    expect(await condicionesActivas(db, HISTORIA_ID, JUGADOR, 4, [TURNO_RAIZ])).toHaveLength(1);
    expect(await condicionesActivas(db, HISTORIA_ID, JUGADOR, 5, [TURNO_RAIZ])).toHaveLength(0);

    const hechos = await listarHechos(db, HISTORIA_ID);
    expect(hechos).toHaveLength(1);
    expect(hechos[0]!.texto).toBe('{p:__jugador__} quedó herido.');
    expect(hechos[0]!.cita).toBeNull();
    expect(hechos[0]!.importancia).toBe(3);
    expect(hechos[0]!.entidades.sort()).toEqual(['__jugador__', 'kaede']);
    expect(hechos[0]!.testigos.sort()).toEqual(['__jugador__', 'kaede']);
    expect(activas[0]!.causa).toBe(hechos[0]!.id);
  });

  it('la resta de la condición es la del coste', async () => {
    const resultado: ResultadoTirada = {
      resultado: 'exito_con_coste',
      modificador: 0,
      dados: [3, 4],
      costes: [{ tipo: 'condicion', condicion: 'cansado', turnos: 2, claves: ['cuerpo'], resta: 2 }],
    };
    await aplicarIntento(db, { ...BASE, intento: intento(), resultado });
    const [c] = await condicionesActivas(db, HISTORIA_ID, JUGADOR, 1, [TURNO_RAIZ]);
    expect(c!.resta).toBe(2);
  });

  it('pierde el objeto, baja la relación y rebobinar lo deshace todo', async () => {
    await guardarObjeto(db, {
      id: 'obj-ganzua', historiaId: HISTORIA_ID, poseedorId: JUGADOR, nombre: 'la ganzúa',
      descripcion: '', cantidad: 1, obtenidoEnTurno: 0, perdidoEnTurno: null,
    });
    await guardarRelacion(db, {
      id: 'rel-kaede', historiaId: HISTORIA_ID, deId: 'kaede', aId: JUGADOR, tipo: 'amistad',
      naturaleza: 'compañera de vagón', intensidad: 50, notaReciente: '', ultimoCambio: null,
      ultimaDireccion: null, observada: true, porRumor: false,
    });
    const resultado: ResultadoTirada = {
      resultado: 'fallo',
      modificador: -6,
      dados: null,
      costes: [
        { tipo: 'objeto', objetoId: 'obj-ganzua', nombre: 'la ganzúa' },
        { tipo: 'relacion', con: 'kaede' },
      ],
    };
    await aplicarIntento(db, { ...BASE, intento: intento(), resultado });

    expect(await listarObjetos(db, HISTORIA_ID, JUGADOR)).toHaveLength(0);
    const bajada = await obtenerRelacion(db, HISTORIA_ID, 'kaede', JUGADOR);
    // Grave: el doble de la bajada normal en la zona media (4 → 8).
    expect(bajada!.intensidad).toBe(42);
    expect(bajada!.tipo).toBe('amistad');
    const textos = (await listarHechos(db, HISTORIA_ID)).map((h) => h.texto).sort();
    expect(textos).toEqual(['{p:__jugador__} perdió la ganzúa.', '{p:kaede} se resintió con {p:__jugador__}.']);

    await deshacerEfectos(db, TURNO_RAIZ);
    expect(await listarObjetos(db, HISTORIA_ID, JUGADOR)).toHaveLength(1);
    expect((await obtenerRelacion(db, HISTORIA_ID, 'kaede', JUGADOR))!.intensidad).toBe(50);
    expect(await listarHechos(db, HISTORIA_ID)).toHaveLength(0);
  });

  it('la guardia de menores: un coste de relación con un menor no toca un vínculo prohibido', async () => {
    await guardarPersonaje(db, { ...personajeDePrueba('kaede', 'Kaede'), fijos: { ...fijosDePrueba(true), edad: 15 } });
    await guardarRelacion(db, {
      id: 'rel-kaede', historiaId: HISTORIA_ID, deId: 'kaede', aId: JUGADOR, tipo: 'romantico',
      naturaleza: 'desconocido', intensidad: 60, notaReciente: '', ultimoCambio: null,
      ultimaDireccion: null, observada: false, porRumor: false,
    });
    const resultado: ResultadoTirada = {
      resultado: 'fallo', modificador: -6, dados: null, costes: [{ tipo: 'relacion', con: 'kaede' }],
    };
    await aplicarIntento(db, { ...BASE, intento: intento({ clave: 'trato' }), resultado });

    expect((await obtenerRelacion(db, HISTORIA_ID, 'kaede', JUGADOR))!.intensidad).toBe(60);
    // Sin cambio, tampoco hecho que lo cuente.
    expect(await listarHechos(db, HISTORIA_ID)).toHaveLength(0);
  });

  describe('la progresión', () => {
    beforeEach(async () => {
      await crearCabeceraSiFalta(db, {
        historiaId: HISTORIA_ID, personajeId: JUGADOR, titulo: '', afiliacion: '', estado: '', dinero: 0, conocimiento: 0, estadoVerificado: true,
      });
      await guardarAtributo(db, {
        historiaId: HISTORIA_ID, personajeId: JUGADOR, clave: 'cuerpo', valor: 30, base: 30, evidencia: '', ultimoCambio: null,
      });
    });

    const valor = async () =>
      (await listarAtributos(db, HISTORIA_ID, JUGADOR)).find((a) => a.clave === 'cuerpo')!.valor;

    it('en un éxito sube lo que da subidaAtributo', async () => {
      await aplicarIntento(db, {
        ...BASE, intento: intento(), resultado: { resultado: 'exito', modificador: 5, dados: null, costes: [] },
      });
      // subidaAtributo(5, 30) = 4.
      expect(await valor()).toBe(34);
    });

    it('en un fallo, ×1,5 redondeado hacia arriba, y rebobinar lo devuelve', async () => {
      await aplicarIntento(db, {
        ...BASE, intento: intento(), resultado: { resultado: 'fallo', modificador: -5, dados: null, costes: [] },
      });
      expect(await valor()).toBe(36);
      await deshacerEfectos(db, TURNO_RAIZ);
      expect(await valor()).toBe(30);
    });
  });
});
