import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { JUGADOR, decisionDeEmergencia } from '@umbral/shared';
import type { Db } from '../src/db/client.js';
import { lineasDeMenores } from '../src/engine/prompts/menores.js';
import { bloqueEstableDirector, mensajeVolatilDirector } from '../src/engine/prompts/director.js';
import { mensajeVolatilNarrador, type ContextoNarrador } from '../src/engine/prompts/narrador.js';
import { montarEntradaDirector } from '../src/engine/precarga.js';
import { guardarPersonaje, obtenerPersonaje } from '../src/db/repos/personaje.js';
import { guardarMundo } from '../src/db/repos/mundo.js';
import { crearHistoria } from '../src/db/repos/historia.js';
import { ProveedorSimulado } from '../src/llm/simulado.js';
import { abrirHistoria, jugarTurnoCompleto } from '../src/engine/turno.js';
import { esMenor, romanceProhibido } from '../src/engine/menores.js';
import { HISTORIA_ID, historiaDePrueba, mundoDePrueba, personajeDePrueba, sembrar } from './ayuda.js';

describe('las líneas fijas de menores', () => {
  const nombres: Record<string, string> = { menor_a: 'Ana Prueba', [JUGADOR]: 'Leo Prueba' };
  const nombreDe = (id: string) => nombres[id] ?? id;

  it('una línea por menor, con id y nombre', () => {
    const texto = lineasDeMenores(['menor_a', JUGADOR], nombreDe);
    expect(texto).toContain('[menor_a] Ana Prueba es menor: nada romántico ni sexual que lo implique');
    expect(texto).toContain(`[${JUGADOR}] Leo Prueba es menor: nada romántico ni sexual que lo implique`);
  });

  it('sin menores, nada', () => {
    expect(lineasDeMenores([], nombreDe)).toBe('');
  });
});

describe('las líneas de menores en los prompts y en la precarga', () => {
  let db: Db;
  beforeEach(async () => {
    ({ db } = await sembrar());
  });
  afterEach(async () => {
    await db.cerrar();
  });

  async function entrada() {
    return (await montarEntradaDirector(db, { historiaId: HISTORIA_ID, entradaJugador: 'x' })).entrada;
  }

  it('el mensaje volátil del Director lleva la línea de Kaede y el bloque estable no', async () => {
    const e = { ...(await entrada()), menores: ['kaede'] };
    expect(mensajeVolatilDirector(e)).toContain('[kaede] Kaede es menor: nada romántico ni sexual que lo implique');
    expect(bloqueEstableDirector(e)).not.toContain('es menor: nada romántico');
  });

  it('sin menores, el Director no trae la sección', async () => {
    const e = { ...(await entrada()), menores: [] };
    expect(mensajeVolatilDirector(e)).not.toContain('## Menores');
  });

  it('el Narrador solo trae los menores presentes', async () => {
    const base = await entrada();
    const e = { ...base, menores: ['kaede', 'orso'] };
    const contexto = {
      ritmo: { proposito: '', lugar: '', minutosDelSalto: 0, etiquetaSalto: '', momento: 'D1', momentoAnterior: '' },
      entrada: e,
      decision: decisionDeEmergencia(['kaede']),
      expedientes: [],
      memorias: [],
      estados: {},
      conocidos: { nombrables: [], conocidos: new Set<string>() },
    } as ContextoNarrador;
    const m = mensajeVolatilNarrador(contexto);
    expect(m).toContain('# Menores en escena');
    expect(m).toContain('- Kaede es menor');
    expect(m).not.toContain('[kaede]');
    expect(m).not.toContain('Orso es menor');
  });

  it('el Narrador trae la línea de un menor que solo sale este turno', async () => {
    const e = { ...(await entrada()), menores: ['orso'] };
    const contexto = {
      ritmo: { proposito: '', lugar: '', minutosDelSalto: 0, etiquetaSalto: '', momento: 'D1', momentoAnterior: '' },
      entrada: e,
      decision: { ...decisionDeEmergencia(['kaede']), salen: [{ personajeId: 'orso', motivo: 'se va' }] },
      expedientes: [],
      memorias: [],
      estados: {},
      conocidos: { nombrables: [], conocidos: new Set<string>() },
    } as ContextoNarrador;
    expect(mensajeVolatilNarrador(contexto)).toContain('- Orso es menor');
  });

  it('el Narrador no trae la sección si ningún menor está presente', async () => {
    const e = { ...(await entrada()), menores: ['orso'] };
    const contexto = {
      ritmo: { proposito: '', lugar: '', minutosDelSalto: 0, etiquetaSalto: '', momento: 'D1', momentoAnterior: '' },
      entrada: e,
      decision: decisionDeEmergencia(['kaede']),
      expedientes: [],
      memorias: [],
      estados: {},
      conocidos: { nombrables: [], conocidos: new Set<string>() },
    } as ContextoNarrador;
    expect(mensajeVolatilNarrador(contexto)).not.toContain('# Menores en escena');
  });

  it('la precarga rellena menores: un adulto no, el protagonista según su marca', async () => {
    expect((await entrada()).menores).toEqual([]);
    await db.query(`UPDATE historia SET protagonista_menor = true WHERE id = $1`, [HISTORIA_ID]);
    expect((await entrada()).menores).toEqual([JUGADOR]);
    await db.query(`UPDATE historia SET protagonista_menor = NULL WHERE id = $1`, [HISTORIA_ID]);
    expect((await entrada()).menores).toEqual([JUGADOR]);
  });

  it('un personaje sin datos fijos cuenta como menor', async () => {
    await guardarPersonaje(db, personajeDePrueba('sin_datos', 'Sin Datos'));
    await db.query(`UPDATE personaje SET fijos = NULL WHERE id = 'sin_datos'`);
    expect((await entrada()).menores).toEqual(['sin_datos']);
  });
});

describe('un personaje nuevo de U.A. (F8b)', () => {
  let db: Db;
  const UA = 'ua-el-asiento-vacio';
  const HID = 'partida-ua';

  beforeEach(async () => {
    ({ db } = await sembrar());
    await guardarMundo(db, { ...mundoDePrueba(), id: UA, elencoInicial: [] });
    await crearHistoria(db, { ...historiaDePrueba(), id: HID, mundoId: UA, protagonistaMenor: true });
    await abrirHistoria(db, HID, 'Llegas a la clase.');
  });
  afterEach(async () => {
    await db.cerrar();
  });

  it('con edad null queda como menor, el Narrador lo sabe y un romance con él se bloquea', async () => {
    const mensajes: string[] = [];
    const proveedor = new ProveedorSimulado({
      alRepartir: () => ({
        eleccion: {
          existenteId: null,
          nuevo: {
            nombre: 'Hikaru Tsune',
            epiteto: 'el chico de la bufanda roja',
            edad: null,
            papel: 'un alumno de otra clase',
            resena: 'Un chico de bufanda roja que se asoma a la puerta.',
            expediente: 'Hikaru Tsune quiere entrar en el curso de héroes.',
            rasgos: ['timidez'],
            anclaVisual: 'bufanda roja',
            afiliacion: 'U.A.',
          },
          motivo: '',
          papelRomantico: false,
        },
      }),
      alGenerarTexto: (op) => {
        mensajes.push(op.usuario);
        return 'El chico de la bufanda roja se asoma a la puerta.';
      },
    });
    proveedor.encolarJson(
      { ...decisionDeEmergencia([]), pidePersonaje: { papel: 'un alumno de otra clase', motivo: 'escena' } },
      { hechos: [], estados: [], siguientePasoDelHilo: null },
    );
    const t = await jugarTurnoCompleto({ db, proveedor, historiaId: HID, entradaJugador: 'Miro la puerta.' });

    const id = t.decisionDirector?.llegada?.personajeId;
    expect(id).toBeDefined();
    const p = await obtenerPersonaje(db, id!);
    expect(p?.fijos).toMatchObject({ edad: null, menor: true });
    expect(await esMenor(db, HID, id!)).toBe(true);
    expect(await romanceProhibido(db, HID, [id!, JUGADOR], { tipo: 'romantico' })).toContain('romantico');
    expect(await romanceProhibido(db, HID, [id!, JUGADOR], { tipo: 'otro', texto: 'se dan un beso' })).not.toBeNull();

    // El Narrador ya lo tiene entre los menores, por su epíteto.
    expect(mensajes[0]).toContain('# Menores en escena');
    expect(mensajes[0]).toContain('el chico de la bufanda roja es menor');
    expect(mensajes[0]).not.toContain('Hikaru');

    // Y el turno siguiente, el Director también.
    const { entrada } = await montarEntradaDirector(db, { historiaId: HID, entradaJugador: 'x' });
    expect(entrada.menores).toContain(id);
  });
});
