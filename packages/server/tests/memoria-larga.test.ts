/**
 * EL CRITERIO DE ACEPTACIÓN DE LA FASE 1.
 *
 * Una partida larga donde lo que se estableció al principio sigue estando al
 * final. Es la prueba que valida el objetivo número uno del proyecto —que la
 * aplicación no olvide— y la única que distingue este motor de los que
 * resumen resúmenes hasta que no queda nada.
 *
 * Corre con el proveedor simulado: valida la mecánica de la memoria de forma
 * determinista y sin gastar un céntimo. La calidad de la prosa es otra
 * pregunta y necesita clave de API.
 */

import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '../src/db/client.js';
import { crearDbDePrueba } from '../src/db/client.js';
import { migrar } from '../src/db/migrate.js';
import { ProveedorSimulado } from '../src/llm/simulado.js';
import { cargarMundosDeDisco, hilosInicialesDe, sembrarHilosIniciales } from '../src/worlds/loader.js';
import { crearHistoria } from '../src/db/repos/historia.js';
import { abrirHistoria, jugarTurnoCompleto } from '../src/engine/turno.js';
import { montarEntradaDirector } from '../src/engine/precarga.js';
import { listarHechos } from '../src/db/repos/memoria.js';
import { obtenerMundo } from '../src/db/repos/mundo.js';
import type { EntradaExtraccion as Extraccion } from '../src/engine/postproceso.js';

const HISTORIA = 'partida-larga';
const TURNOS = 55;

/** Lo que el jugador establece en el turno 5 y no puede perderse jamás. */
const PROMESA = 'Prometiste a Hanne que la acompañarías en la próxima hora lenta';
/** Un detalle concreto, sin anclar: el que estas aplicaciones suelen triturar. */
const DETALLE = 'El billete de Ingrid tiene una quemadura de cigarrillo en la esquina';

let db: Db;

beforeEach(async () => {
  db = await crearDbDePrueba();
  await migrar(db);
  await cargarMundosDeDisco(db);

  await crearHistoria(db, {
    id: HISTORIA,
    mundoId: 'el-ultimo-tren',
    titulo: 'Partida larga',
    nombreJugador: 'Ingrid Sala',
    descripcionJugador: 'Una pasajera con un billete sin destino.',
    turnoActualId: null,
    relojMinuto: 0,
    clima: '',
    protagonistaMenor: false,
    creadaEn: new Date().toISOString(),
  });

  const mundo = await obtenerMundo(db, 'el-ultimo-tren');
  await abrirHistoria(db, HISTORIA, mundo!.escenaInicial);
  await sembrarHilosIniciales(db, HISTORIA, await hilosInicialesDe('el-ultimo-tren'));
});

afterEach(async () => {
  await db.cerrar();
});

/**
 * Un proveedor que juega una partida entera solo.
 *
 * En el turno 5 planta los dos hechos que la prueba vigila. En el resto genera
 * ruido: exactamente lo que en una partida real acaba enterrando los detalles.
 */
function proveedorDePartidaLarga() {
  let turno = 0;

  return new ProveedorSimulado({
    alGenerarJson: (opciones) => {
      const esExtraccion = opciones.usuario.includes('Extrae la memoria');

      if (!esExtraccion) {
        turno++;
        // El reparto va rotando entre los despiertos para que el estado de los
        // personajes se mueva de verdad a lo largo de la partida.
        const enEscena = turno % 3 === 0 ? 'orso' : turno % 3 === 1 ? 'mira' : 'bosc';
        return {
          enEscena: [{ personajeId: enEscena, motivo: 'está en el vagón' }],
          entran: [],
          salen: [],
          memoriasUsadas: [],
          hiloQueAvanza: null,
          compas: 'tension',
          formativo: [],
          personajeNuevoNecesario: null,
          notaParaNarrador: `Turno ${turno}.`,
        };
      }

      const extraccion: Extraccion = {
        hechos:
          turno === 5
            ? [
                { texto: PROMESA, cita: 'Prometiste a Hanne que la acompañarías en la próxima hora lenta', importancia: 5, anclado: true, entidades: ['hanne'], alcance: 'ninguno' },
                { texto: DETALLE, cita: 'El billete de Ingrid tiene una quemadura de cigarrillo en la esquina', importancia: 4, anclado: false, entidades: ['__jugador__'], alcance: 'ninguno' },
              ]
            : [
                {
                  texto: `Ruido intrascendente del turno ${turno}: alguien tosió en el pasillo`,
                  cita: `Ruido intrascendente del turno ${turno}: alguien tosió en el pasillo`,
                  importancia: 1,
                  anclado: false,
                  entidades: [],
                  alcance: 'ninguno',
                },
              ],
        estados: [],
        siguientePasoDelHilo: null,
      };
      return extraccion;
    },
    // La prosa contiene las frases que citan los hechos de ese turno.
    alGenerarTexto: () =>
      turno === 5
        ? `${PROMESA}. ${DETALLE}.`
        : `El tren sigue. Ruido intrascendente del turno ${turno}: alguien tosió en el pasillo.`,
  });
}

describe('una partida de más de cincuenta turnos', () => {
  it('no olvida lo que se estableció en el turno 5', async () => {
    const proveedor = proveedorDePartidaLarga();

    for (let i = 1; i <= TURNOS; i++) {
      await jugarTurnoCompleto({
        db,
        proveedor,
        historiaId: HISTORIA,
        entradaJugador: `Acción del turno ${i}.`,
      });
    }

    // La partida ha generado ruido de sobra para enterrar cualquier detalle.
    const todos = await listarHechos(db, HISTORIA);
    expect(todos.length).toBeGreaterThan(50);

    // Lo primero: nada se ha borrado. Un hecho extraído se conserva.
    expect(todos.map((h) => h.texto)).toContain(PROMESA);
    expect(todos.map((h) => h.texto)).toContain(DETALLE);

    // Lo que de verdad importa: que la recuperación se los ofrezca al Director
    // en el turno 56, cincuenta turnos después de haberse establecido.
    const { entrada } = await montarEntradaDirector(db, {
      historiaId: HISTORIA,
      entradaJugador: 'Buscas a Hanne por los vagones de cola.',
    });

    const candidatos = entrada.memoriasCandidatas.map((h) => h.texto);

    // El anclado entra siempre, sin depender de ninguna búsqueda.
    expect(candidatos, 'la promesa anclada se ha perdido').toContain(PROMESA);

    // El no anclado sobrevive por importancia, que es la otra red de seguridad.
    expect(candidatos, 'el detalle concreto se ha perdido').toContain(DETALLE);
  }, 180_000);

  it('el elenco completo sigue estando presente al final de la partida', async () => {
    const proveedor = proveedorDePartidaLarga();

    for (let i = 1; i <= 20; i++) {
      await jugarTurnoCompleto({
        db,
        proveedor,
        historiaId: HISTORIA,
        entradaJugador: `Acción ${i}.`,
      });
    }

    const { entrada } = await montarEntradaDirector(db, {
      historiaId: HISTORIA,
      entradaJugador: 'x',
    });

    // Los doce siguen ahí. Ninguno se ha caído por no haber salido nunca.
    expect(entrada.elenco).toHaveLength(12);

    // Y el Director puede ver a quién lleva toda la partida sin sacar.
    const nuncaVistos = entrada.elenco.filter((p) => p.turnosAusente >= 20);
    expect(nuncaVistos.length).toBeGreaterThan(5);
  }, 120_000);

  it('el contexto del Director no crece sin control al alargarse la partida', async () => {
    const proveedor = proveedorDePartidaLarga();
    const medir = async () => {
      const { entrada } = await montarEntradaDirector(db, {
        historiaId: HISTORIA,
        entradaJugador: 'x',
      });
      return JSON.stringify(entrada).length;
    };

    for (let i = 1; i <= 5; i++) {
      await jugarTurnoCompleto({ db, proveedor, historiaId: HISTORIA, entradaJugador: `a${i}` });
    }
    const tempranp = await medir();

    for (let i = 6; i <= 40; i++) {
      await jugarTurnoCompleto({ db, proveedor, historiaId: HISTORIA, entradaJugador: `a${i}` });
    }
    const tardio = await medir();

    // Treinta y cinco turnos más de historia, pero el contexto está acotado:
    // la ventana de turnos literales es fija y los candidatos tienen tope.
    // Si esta prueba empieza a fallar, el coste por turno se está disparando.
    expect(tardio).toBeLessThan(tempranp * 2);
  }, 180_000);
});
