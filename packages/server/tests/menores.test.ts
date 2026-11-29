/**
 * La guardia de menores: nada romántico puede implicar a un menor, y la marca
 * de menor sale solo de los datos. Si una de estas pruebas deja de fallar al
 * quitar su regla, la guardia tiene un agujero.
 */

import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { JUGADOR, MULTITUD, TIPOS_VINCULO, decisionDeEmergencia, type TipoVinculo } from '@umbral/shared';
import { ProveedorSimulado } from '../src/llm/simulado.js';
import { abrirHistoria, jugarTurnoCompleto } from '../src/engine/turno.js';
import { ExtraccionEsquema } from '../src/engine/postproceso.js';
import { bloqueEstableExtractor } from '../src/engine/prompts/extractor.js';
import { crearDbDePrueba, type Db } from '../src/db/client.js';
import { migrar, rellenarProtagonistaMenor } from '../src/db/migrate.js';
import { crearHistoria, obtenerHistoria } from '../src/db/repos/historia.js';
import { prepararArranque } from '../src/index.js';
import { guardarHilo, guardarRelacion, obtenerRelacion } from '../src/db/repos/hilo.js';
import { montarEntradaDirector } from '../src/engine/precarga.js';
import { bloqueEstableDirector } from '../src/engine/prompts/director.js';
import {
  DIRECTORIO_MUNDOS,
  cargarMundosDeDisco,
  leerMundoDeDisco,
  sembrarVinculosIniciales,
  type VinculoInicial,
} from '../src/worlds/loader.js';
import { guardarPersonaje } from '../src/db/repos/personaje.js';
import { guardarMundo } from '../src/db/repos/mundo.js';
import { HISTORIA_ID, fijosDePrueba, historiaDePrueba, mundoDePrueba, personajeDePrueba, sembrar } from './ayuda.js';
import { esMenor, naturalezaRomantica, romanceProhibido, romanceProhibidoCon } from '../src/engine/menores.js';
import * as menoresModulo from '../src/engine/menores.js';

describe('romanceProhibidoCon, el núcleo puro', () => {
  const menores = new Set(['nino']);

  it('rechaza tipo romantico con un menor aunque la naturaleza no diga nada romántico', () => {
    expect(romanceProhibidoCon(menores, ['adulto', 'nino'], { tipo: 'romantico', texto: 'se cubren las espaldas' }))
      .toMatch(/nino/);
  });

  it('rechaza con el menor en primera posicion', () => {
    expect(romanceProhibidoCon(menores, ['nino', 'adulto'], { tipo: 'romantico' })).toMatch(/nino/);
  });

  it('deja pasar romantico entre adultos', () => {
    expect(romanceProhibidoCon(menores, ['a', 'b'], { tipo: 'romantico' })).toBeNull();
  });

  it('deja pasar una amistad entre menores', () => {
    expect(romanceProhibidoCon(new Set(['x', 'y']), ['x', 'y'], { tipo: 'amistad' })).toBeNull();
  });
});

describe('esMenor', () => {
  let db: Db;
  beforeEach(async () => {
    ({ db } = await sembrar());
  });
  afterEach(async () => {
    await db.cerrar();
  });

  it('lee la marca de los datos fijos del personaje', async () => {
    await guardarPersonaje(db, { ...personajeDePrueba('mira', 'Mira', 'dormido'), fijos: fijosDePrueba(true) });
    expect(await esMenor(db, HISTORIA_ID, 'mira')).toBe(true);
    expect(await esMenor(db, HISTORIA_ID, 'kaede')).toBe(false);
  });

  it('un id sin datos cuenta como menor, la multitud incluida', async () => {
    expect(await esMenor(db, HISTORIA_ID, 'nadie')).toBe(true);
    expect(await esMenor(db, HISTORIA_ID, MULTITUD)).toBe(true);
  });

  it('el protagonista sale de la historia, y null cuenta como menor', async () => {
    expect(await esMenor(db, HISTORIA_ID, JUGADOR)).toBe(false);
    await db.query(`UPDATE historia SET protagonista_menor = NULL WHERE id = $1`, [HISTORIA_ID]);
    expect(await esMenor(db, HISTORIA_ID, JUGADOR)).toBe(true);
    await db.query(`UPDATE historia SET protagonista_menor = true WHERE id = $1`, [HISTORIA_ID]);
    expect(await esMenor(db, HISTORIA_ID, JUGADOR)).toBe(true);
  });

  it('romanceProhibido rechaza romantico de un adulto con un protagonista menor', async () => {
    await db.query(`UPDATE historia SET protagonista_menor = true WHERE id = $1`, [HISTORIA_ID]);
    expect(await romanceProhibido(db, HISTORIA_ID, ['kaede', JUGADOR], { tipo: 'romantico' })).toMatch(JUGADOR);
    expect(await romanceProhibido(db, HISTORIA_ID, [JUGADOR, 'kaede'], { tipo: 'romantico' })).toMatch(JUGADOR);
    expect(await romanceProhibido(db, HISTORIA_ID, ['kaede', 'orso'], { tipo: 'romantico' })).toBeNull();
  });

  it('una historia inexistente cuenta como menor para el protagonista', async () => {
    expect(await esMenor(db, 'no-existe', JUGADOR)).toBe(true);
  });

  it('un personaje con fijos NULL en la base cuenta como menor', async () => {
    await db.query(`UPDATE personaje SET fijos = NULL WHERE id = 'kaede'`);
    expect(await esMenor(db, HISTORIA_ID, 'kaede')).toBe(true);
  });

  it('un personaje adulto de otro mundo cuenta como desconocido', async () => {
    await guardarMundo(db, { ...mundoDePrueba(), id: 'otro-mundo' });
    await guardarPersonaje(db, { ...personajeDePrueba('forastero', 'Forastero'), mundoId: 'otro-mundo' });
    expect(await esMenor(db, HISTORIA_ID, 'forastero')).toBe(true);
  });
});

/** Un mundo en disco con el mundo.json del tren y el elenco dado: <raiz>/mundo/. */
async function mundoTemporal(personajes: unknown[]): Promise<{ raiz: string; carpeta: string }> {
  const raiz = await mkdtemp(join(tmpdir(), 'umbral-menores-'));
  const carpeta = join(raiz, 'mundo');
  await mkdir(carpeta);
  const tren = join(DIRECTORIO_MUNDOS, 'el-ultimo-tren');
  await writeFile(join(carpeta, 'mundo.json'), await readFile(join(tren, 'mundo.json'), 'utf8'));
  await writeFile(join(carpeta, 'biblia.md'), '');
  await writeFile(join(carpeta, 'personajes.json'), JSON.stringify(personajes));
  return { raiz, carpeta };
}

const adulto = (id: string, extra: Record<string, unknown> = {}) =>
  ({ id, nombre: id, resena: 'x', fijos: { menor: false }, ...extra });
const menor = (id: string, extra: Record<string, unknown> = {}) =>
  ({ id, nombre: id, resena: 'x', fijos: { menor: true }, ...extra });

describe('el cargador', () => {
  it('un personaje sin fijos.menor no carga, y el error lo nombra', async () => {
    const { carpeta } = await mundoTemporal([adulto('a'), { id: 'b', nombre: 'B', resena: 'y', fijos: { edad: 30 } }]);
    await expect(leerMundoDeDisco(carpeta)).rejects.toThrow(/personaje "b"/);
  });

  it('cargarMundosDeDisco lanza si un mundo falla', async () => {
    const { raiz } = await mundoTemporal([{ id: 'a', nombre: 'A', resena: 'x' }]);
    const db = await crearDbDePrueba();
    await migrar(db);
    await expect(cargarMundosDeDisco(db, raiz)).rejects.toThrow(/No se pudo cargar el mundo "mundo"/);
    await db.cerrar();
  });

  it('una carpeta sin mundo.json se ignora y los mundos buenos cargan', async () => {
    const { raiz } = await mundoTemporal([adulto('a')]);
    await mkdir(join(raiz, 'notas'));
    const db = await crearDbDePrueba();
    await migrar(db);
    expect(await cargarMundosDeDisco(db, raiz)).toEqual(['El último tren']);
    await db.cerrar();
  });

  it('un vínculo sembrado romántico que implica a un menor no carga', async () => {
    const { carpeta } = await mundoTemporal([
      adulto('a', { vinculos: [{ con: 'b', intensidad: 60, naturaleza: 'le cubre', tipo: 'romantico' }] }),
      menor('b'),
    ]);
    await expect(leerMundoDeDisco(carpeta)).rejects.toThrow(/a → b/);
  });

  it('un vínculo sembrado romántico entre adultos carga', async () => {
    const { carpeta } = await mundoTemporal([
      adulto('a', { vinculos: [{ con: 'b', intensidad: 60, naturaleza: 'le cubre', tipo: 'romantico' }] }),
      adulto('b'),
    ]);
    expect((await leerMundoDeDisco(carpeta)).vinculos[0]?.tipo).toBe('romantico');
  });

  it('un parentesco con alguien que no es del mundo no carga', async () => {
    const { carpeta } = await mundoTemporal([
      adulto('a', { fijos: { menor: false, parentescos: [{ con: 'nadie', relacion: 'hermano' }] } }),
    ]);
    await expect(leerMundoDeDisco(carpeta)).rejects.toThrow(/"nadie"/);
  });
});

describe('el tipo de los vínculos sembrados en partidas existentes', () => {
  const vinculo = (tipo: TipoVinculo): VinculoInicial =>
    ({ deId: 'kaede', aId: 'orso', intensidad: 30, naturaleza: 'recelo', tipo });

  it('rellena el tipo del mundo donde la fila sembrada sigue en otro, sin tocar nada más', async () => {
    const { db, historiaId } = await sembrar();
    await sembrarVinculosIniciales(db, historiaId, [vinculo('otro')]); // sembrada antes de que hubiera tipo
    const rel = (await obtenerRelacion(db, historiaId, 'kaede', 'orso'))!;
    await guardarRelacion(db, { ...rel, intensidad: 55, naturaleza: 'se miden' });

    expect(await sembrarVinculosIniciales(db, historiaId, [vinculo('rivalidad')])).toBe(1);
    expect(await obtenerRelacion(db, historiaId, 'kaede', 'orso'))
      .toEqual({ ...rel, intensidad: 55, naturaleza: 'se miden', tipo: 'rivalidad' });
    await db.cerrar();
  });

  it('no toca un tipo distinto de otro', async () => {
    const { db, historiaId } = await sembrar();
    await sembrarVinculosIniciales(db, historiaId, [vinculo('amistad')]);
    expect(await sembrarVinculosIniciales(db, historiaId, [vinculo('rivalidad')])).toBe(0);
    expect((await obtenerRelacion(db, historiaId, 'kaede', 'orso'))?.tipo).toBe('amistad');
    await db.cerrar();
  });

  it('no toca una relación del mismo par creada por el extractor, aunque valga otro', async () => {
    const { db, historiaId } = await sembrar();
    await guardarRelacion(db, {
      id: 'rel-extractor', historiaId, deId: 'kaede', aId: 'orso', tipo: 'otro', naturaleza: 'molesta',
      intensidad: 45, notaReciente: '', ultimoCambio: 1, ultimaDireccion: 'baja', observada: true, porRumor: false,
    });
    expect(await sembrarVinculosIniciales(db, historiaId, [vinculo('rivalidad')])).toBe(0);
    const rel = await obtenerRelacion(db, historiaId, 'kaede', 'orso');
    expect(rel?.id).toBe('rel-extractor');
    expect(rel?.tipo).toBe('otro');
    await db.cerrar();
  });

  it('sembrar dos veces lo mismo no cuenta como cambio', async () => {
    const { db, historiaId } = await sembrar();
    expect(await sembrarVinculosIniciales(db, historiaId, [vinculo('rivalidad')])).toBe(1);
    expect(await sembrarVinculosIniciales(db, historiaId, [vinculo('rivalidad')])).toBe(0);
    await db.cerrar();
  });
});

describe('si el protagonista es menor, en las partidas existentes', () => {
  async function conPartidas(): Promise<Db> {
    const db = await crearDbDePrueba();
    await migrar(db);
    await cargarMundosDeDisco(db);
    const partida = (id: string, mundoId: string, nombreJugador: string) =>
      crearHistoria(db, { ...historiaDePrueba(), id, mundoId, nombreJugador, protagonistaMenor: null });
    await partida('ua', 'ua-el-asiento-vacio', 'Rin Sakaki');
    await partida('isekai', 'la-septima-invocacion', 'Tomás Arrieta');
    await partida('teo', 'el-ultimo-tren', 'Teo Marén');
    await partida('otra-del-tren', 'el-ultimo-tren', 'Ingrid Sala');
    return db;
  }
  const menorDe = async (db: Db, id: string) => (await obtenerHistoria(db, id))?.protagonistaMenor;

  it('rellena desde el mundo, deja adulto a Teo Marén y en null otra partida libre', async () => {
    const db = await conPartidas();
    expect(await rellenarProtagonistaMenor(db)).toBe(3);
    expect(await menorDe(db, 'ua')).toBe(true);
    expect(await menorDe(db, 'isekai')).toBe(false);
    expect(await menorDe(db, 'teo')).toBe(false);
    expect(await menorDe(db, 'otra-del-tren')).toBeNull();
    expect(await esMenor(db, 'otra-del-tren', JUGADOR)).toBe(true);
    await db.cerrar();
  });

  it('es idempotente y nunca pisa un valor ya fijado', async () => {
    const db = await conPartidas();
    await db.query(`UPDATE historia SET protagonista_menor = false WHERE id = 'ua'`);
    await rellenarProtagonistaMenor(db);
    expect(await rellenarProtagonistaMenor(db)).toBe(0);
    expect(await menorDe(db, 'ua')).toBe(false);
    await db.cerrar();
  });

  it('prepararArranque carga los mundos y rellena', async () => {
    const db = await crearDbDePrueba();
    await migrar(db);
    await cargarMundosDeDisco(db); // el mundo tiene que existir para crear la partida
    await crearHistoria(db, {
      ...historiaDePrueba(), id: 'ua', mundoId: 'ua-el-asiento-vacio', protagonistaMenor: null,
    });
    expect(await prepararArranque(db)).toHaveLength(3);
    expect(await menorDe(db, 'ua')).toBe(true);
    await db.cerrar();
  });
});

const fichaNeutra = {
  titulo: '', afiliacion: '', estado: 'entero', talentos: [], atributos: [], habilidades: [],
  objetos: [], dinero: 100, relacionContigo: { intensidad: 50, naturaleza: 'cordial' },
};

describe('el muro de tipo en lo que escribe el extractor', () => {
  let db: Db;
  let proveedor: ProveedorSimulado;
  beforeEach(async () => {
    ({ db } = await sembrar());
    proveedor = new ProveedorSimulado({ alGenerarFicha: () => fichaNeutra });
    await abrirHistoria(db, HISTORIA_ID, 'Despiertas.');
  });
  afterEach(async () => {
    vi.restoreAllMocks();
    await db.cerrar();
  });

  async function turno(extra: Record<string, unknown>) {
    proveedor.encolarJson(decisionDeEmergencia(['kaede', 'orso']));
    proveedor.encolarTexto('Kaede y Orso se miran sin decir nada.');
    proveedor.encolarJson({ hechos: [], estados: [], siguientePasoDelHilo: null, ...extra });
    return jugarTurnoCompleto({ db, proveedor, historiaId: HISTORIA_ID, entradaJugador: 'Espero.' });
  }
  const hacerMenor = (id: string, nombre: string) =>
    guardarPersonaje(db, { ...personajeDePrueba(id, nombre), fijos: fijosDePrueba(true) });
  const entre = (tipo: string) => ({
    entreEllos: [{ deId: 'orso', aId: 'kaede', direccion: 'sube', tipo, naturaleza: 'se cubren las espaldas', motivo: 'la defendió' }],
  });

  it('un vínculo romantico entre dos menores se rechaza aunque la naturaleza sea neutra, y queda en el log', async () => {
    await hacerMenor('kaede', 'Kaede');
    await hacerMenor('orso', 'Orso');
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    await turno(entre('romantico'));
    expect(await obtenerRelacion(db, HISTORIA_ID, 'orso', 'kaede')).toBeNull();
    expect(log.mock.calls.some((c) => String(c[0]).includes('guardia de menores'))).toBe(true);
  });

  it('un motivo con una palabra de la red y un menor implicado no se guarda, ni entre ellos ni hacia el protagonista', async () => {
    await hacerMenor('kaede', 'Kaede');
    vi.spyOn(console, 'error').mockImplementation(() => {});
    await turno({
      entreEllos: [{ deId: 'orso', aId: 'kaede', direccion: 'sube', tipo: 'amistad', naturaleza: 'se cubren las espaldas', motivo: 'le dio un beso' }],
      relaciones: [{ personajeId: 'kaede', direccion: 'sube', peso: 'normal', tipo: 'otro', naturaleza: 'te sigue', motivo: 'se puso su novio' }],
    });
    expect(await obtenerRelacion(db, HISTORIA_ID, 'orso', 'kaede')).toBeNull();
    expect((await obtenerRelacion(db, HISTORIA_ID, 'kaede', JUGADOR))?.notaReciente).toBe('');
  });

  it('una amistad entre menores se guarda', async () => {
    await hacerMenor('kaede', 'Kaede');
    await hacerMenor('orso', 'Orso');
    await turno(entre('amistad'));
    expect((await obtenerRelacion(db, HISTORIA_ID, 'orso', 'kaede'))?.tipo).toBe('amistad');
  });

  it('un vínculo romantico entre dos adultos se guarda', async () => {
    await turno(entre('romantico'));
    expect((await obtenerRelacion(db, HISTORIA_ID, 'orso', 'kaede'))?.tipo).toBe('romantico');
  });

  it.each([true, null])(
    'una relación romantica de un adulto con el protagonista se rechaza si protagonistaMenor es %s',
    async (valor) => {
      await db.query(`UPDATE historia SET protagonista_menor = $2 WHERE id = $1`, [HISTORIA_ID, valor]);
      await turno({
        relaciones: [{ personajeId: 'kaede', direccion: 'sube', peso: 'normal', tipo: 'romantico', naturaleza: 'te mira distinto', motivo: 'la salvaste' }],
      });
      // La ficha crea la relación contigo; el extractor no la pudo cambiar.
      const rel = await obtenerRelacion(db, HISTORIA_ID, 'kaede', JUGADOR);
      expect(rel?.tipo).toBe('otro');
      expect(rel?.naturaleza).toBe('cordial');
    },
  );

  it("'otro' no borra un tipo conocido, y un tipo nuevo lo sustituye", async () => {
    await guardarRelacion(db, {
      id: 'rel-ok', historiaId: HISTORIA_ID, deId: 'orso', aId: 'kaede', tipo: 'rivalidad', naturaleza: 'recelo',
      intensidad: 40, notaReciente: '', ultimoCambio: null, ultimaDireccion: null, observada: true, porRumor: false,
    });
    await turno(entre('otro'));
    expect((await obtenerRelacion(db, HISTORIA_ID, 'orso', 'kaede'))?.tipo).toBe('rivalidad');
    await turno(entre('amistad'));
    expect((await obtenerRelacion(db, HISTORIA_ID, 'orso', 'kaede'))?.tipo).toBe('amistad');
  });

  it("un romantico ya guardado no se salva con tipo 'otro' si uno de los dos pasa a menor", async () => {
    await guardarRelacion(db, {
      id: 'rel-rom', historiaId: HISTORIA_ID, deId: 'orso', aId: 'kaede', tipo: 'romantico', naturaleza: 'se buscan',
      intensidad: 60, notaReciente: '', ultimoCambio: null, ultimaDireccion: null, observada: true, porRumor: false,
    });
    await hacerMenor('kaede', 'Kaede');
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    await turno(entre('otro'));
    const rel = await obtenerRelacion(db, HISTORIA_ID, 'orso', 'kaede');
    expect(rel?.tipo).toBe('romantico');
    expect(rel?.intensidad).toBe(60);
    expect(rel?.naturaleza).toBe('se buscan');
    expect(log.mock.calls.some((c) => String(c[0]).includes('guardia de menores'))).toBe(true);
  });

  it('un vínculo romantico de un adulto hacia un menor se rechaza', async () => {
    await hacerMenor('kaede', 'Kaede');
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    await turno(entre('romantico'));
    expect(await obtenerRelacion(db, HISTORIA_ID, 'orso', 'kaede')).toBeNull();
    expect(log.mock.calls.some((c) => String(c[0]).includes('guardia de menores'))).toBe(true);
  });

  it('si la guardia lanza, la escritura se salta y queda en el log', async () => {
    vi.spyOn(menoresModulo, 'romanceProhibido').mockRejectedValue(new Error('fallo simulado'));
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    await turno(entre('amistad'));
    expect(await obtenerRelacion(db, HISTORIA_ID, 'orso', 'kaede')).toBeNull();
    expect(log.mock.calls.some((c) => String(c[0]).includes('guardia de menores'))).toBe(true);
  });

  it('el esquema del extractor exige tipo', () => {
    const sinTipo = {
      hechos: [], estados: [], siguientePasoDelHilo: null,
      entreEllos: [{ deId: 'a', aId: 'b', direccion: 'sube', naturaleza: 'x', motivo: 'y' }],
    };
    expect(ExtraccionEsquema.safeParse(sinTipo).success).toBe(false);
  });

  it('el prompt del extractor explica los seis tipos y ya no prohíbe el romance en bloque', () => {
    const p = bloqueEstableExtractor();
    for (const t of TIPOS_VINCULO) expect(p).toContain(`'${t}'`);
    expect(p).toContain('nunca puede implicar a un menor');
    expect(p).not.toContain('nunca atracción ni romance');
  });
});

describe('el muro de tipo en las relaciones del hilo', () => {
  let db: Db;
  let proveedor: ProveedorSimulado;
  beforeEach(async () => {
    ({ db } = await sembrar());
    proveedor = new ProveedorSimulado({ alGenerarFicha: () => fichaNeutra });
    await abrirHistoria(db, HISTORIA_ID, 'Despiertas.');
    await guardarHilo(db, {
      id: 'consejo', historiaId: HISTORIA_ID, titulo: 'El consejo', descripcion: 'Discuten',
      participantes: ['kaede', 'orso'], estado: 'abierto', siguientePaso: 'Votan', urgencia: 7, ultimoAvance: 0, cerradoPor: null,
    });
  });
  afterEach(async () => {
    vi.restoreAllMocks();
    await db.cerrar();
  });

  async function pasoDelHilo(tipo: TipoVinculo) {
    proveedor.encolarJson({
      ...decisionDeEmergencia(['mira']),
      hiloQueAvanza: { hiloId: 'consejo', paso: 'el consejo discute' },
      relacionesDelHilo: [{ deId: 'kaede', aId: 'orso', direccion: 'baja', tipo, naturaleza: 'votó con él', motivo: 'el consejo' }],
    });
    proveedor.encolarTexto('Mira espera en el pasillo.');
    proveedor.encolarJson({ hechos: [], estados: [], siguientePasoDelHilo: null });
    return jugarTurnoCompleto({ db, proveedor, historiaId: HISTORIA_ID, entradaJugador: 'Espero.' });
  }

  it('rechaza romantico con un menor y deja una línea en el log', async () => {
    await guardarPersonaje(db, { ...personajeDePrueba('kaede', 'Kaede'), fijos: fijosDePrueba(true) });
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    await pasoDelHilo('romantico');
    expect(await obtenerRelacion(db, HISTORIA_ID, 'kaede', 'orso')).toBeNull();
    expect(log.mock.calls.some((c) => String(c[0]).includes('guardia de menores'))).toBe(true);
  });

  it('guarda romantico entre adultos', async () => {
    await pasoDelHilo('romantico');
    expect((await obtenerRelacion(db, HISTORIA_ID, 'kaede', 'orso'))?.tipo).toBe('romantico');
  });

  it('un tipo nuevo sustituye al anterior también en un vínculo ya observado', async () => {
    await guardarRelacion(db, {
      id: 'rel-ko', historiaId: HISTORIA_ID, deId: 'kaede', aId: 'orso', tipo: 'rivalidad', naturaleza: 'aliados',
      intensidad: 50, notaReciente: '', ultimoCambio: null, ultimaDireccion: null, observada: true, porRumor: false,
    });
    await pasoDelHilo('amistad');
    const rel = await obtenerRelacion(db, HISTORIA_ID, 'kaede', 'orso');
    expect(rel?.tipo).toBe('amistad');
    expect(rel?.naturaleza).toBe('aliados'); // fuera de cámara no enseña naturaleza nueva
  });

  it('el prompt del Director explica los seis tipos y ya no prohíbe el romance en bloque', async () => {
    const { entrada } = await montarEntradaDirector(db, { historiaId: HISTORIA_ID, entradaJugador: 'x' });
    const p = bloqueEstableDirector(entrada);
    for (const t of TIPOS_VINCULO) expect(p).toContain(`'${t}'`);
    expect(p).toContain('nunca puede implicar a un menor');
    expect(p).not.toContain('nunca atracción ni romance');
  });
});

describe('la red de palabras (F5)', () => {
  const menores = new Set(['menor_a', 'menor_b']);

  it('reconoce palabras completas y frases, sin tildes ni mayúsculas', () => {
    expect(naturalezaRomantica('Está ENAMORADO de ella')).toBe('enamorado');
    expect(naturalezaRomantica('le dio un beso')).toBe('beso');
    expect(naturalezaRomantica('cree que es su pareja')).toBe('su pareja');
    expect(naturalezaRomantica('siente atracción por él')).toBe('atracción por');
    expect(naturalezaRomantica('una historia romántica')).toBe('romántica');
  });

  it('no salta con palabras que solo se parecen', () => {
    for (const t of ['la pareja de guardias', 'intimida', 'bestia', 'deseo de venganza', 'besugo', 'novillo', 'desea irse', 'amantes del orden']) {
      expect(naturalezaRomantica(t)).toBeNull();
    }
  });

  it('rechaza una naturaleza romántica con tipo amistad si hay un menor', () => {
    expect(romanceProhibidoCon(menores, ['menor_a', 'adulto'], { tipo: 'amistad', texto: 'enamorado' })).toMatch(/enamorado/);
  });

  it('entre adultos la red no actúa', () => {
    expect(romanceProhibidoCon(new Set(), ['adulto_a', 'adulto_b'], { tipo: 'amistad', texto: 'enamorado' })).toBeNull();
  });

  it('rechaza romantico: true con un menor, aunque el texto no diga nada', () => {
    expect(romanceProhibidoCon(menores, ['adulto', 'menor_b'], { romantico: true, texto: 'se lo contó en el pasillo' })).toMatch(/romantico/);
  });

  it('romantico: true entre adultos pasa', () => {
    expect(romanceProhibidoCon(new Set(), ['adulto_a', 'adulto_b'], { romantico: true, texto: 'se lo contó' })).toBeNull();
  });

  it('da 0 coincidencias en las naturalezas y vínculos de los tres mundos', () => {
    const coincidencias: string[] = [];
    for (const mundo of readdirSync(DIRECTORIO_MUNDOS)) {
      const ruta = join(DIRECTORIO_MUNDOS, mundo, 'personajes.json');
      if (!existsSync(ruta)) continue;
      const texto = readFileSync(ruta, 'utf8');
      for (const m of texto.matchAll(/"naturaleza"\s*:\s*"([^"]*)"/g)) {
        const hit = naturalezaRomantica(m[1]!);
        if (hit) coincidencias.push(`${mundo}: «${m[1]}» (${hit})`);
      }
    }
    expect(coincidencias).toEqual([]);
  });
});
