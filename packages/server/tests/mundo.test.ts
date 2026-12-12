/**
 * Pruebas de contenido.
 *
 * La segunda mitad de este fichero es un revisor de mundos: corre sobre TODO
 * lo que haya en /worlds, así que cualquier mundo nuevo queda validado sin
 * escribir una línea de prueba. Los fallos que caza —un id de personaje mal
 * escrito en un hilo, un dormido al que se le coló expediente— son justo los
 * que en ejecución se manifiestan como rarezas silenciosas del Director.
 */

import { describe, expect, it } from 'vitest';
import { mkdtemp, readdir, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { crearDbDePrueba } from '../src/db/client.js';
import { migrar } from '../src/db/migrate.js';
import {
  DIRECTORIO_MUNDOS,
  EPITETO_POR_DEFECTO,
  cargarMundosDeDisco,
  esAliasEpiteto,
  guardarMundoEnDb,
  leerMundoDeDisco,
  sembrarVinculosIniciales,
  type MundoEnDisco,
} from '../src/worlds/loader.js';
import { guardarRelacion, obtenerRelacion } from '../src/db/repos/hilo.js';
import { listarPersonajes, obtenerPersonaje } from '../src/db/repos/personaje.js';
import { guardarMundo, listarMundos, obtenerMundo } from '../src/db/repos/mundo.js';
import { crearHistoria, obtenerHistoria } from '../src/db/repos/historia.js';
import { CALENDARIO_POR_DEFECTO } from '../src/engine/reloj.js';
import { HISTORIA_ID, MUNDO_ID, historiaDePrueba, mundoDePrueba, sembrar } from './ayuda.js';
import { FORMATO_ECOS_POR_DEFECTO, PARENTESCOS, fijosPublicos, TIPOS_VINCULO, type EntradaDirector } from '@umbral/shared';
import { bloqueEstableNarrador } from '../src/engine/prompts/narrador.js';
import { normalizar, tokens } from '../src/engine/memoria/validar-hechos.js';
import { formasDelNombre, inicioDeFrase, tramosDeNombres, type PersonajeNombrable } from '../src/engine/nombres.js';
import { velarNombres } from '../src/engine/conocidos.js';
import { minutoDeIso } from '../src/engine/calendario.js';

const EL_TREN = join(DIRECTORIO_MUNDOS, 'el-ultimo-tren');

/** Todas las carpetas de /worlds, leídas una vez. */
const carpetas = (await readdir(DIRECTORIO_MUNDOS, { withFileTypes: true }))
  .filter((e) => e.isDirectory())
  .map((e) => e.name);

const mundos: [string, MundoEnDisco][] = await Promise.all(
  carpetas.map(async (c) => [c, await leerMundoDeDisco(join(DIRECTORIO_MUNDOS, c))] as const),
);

describe('el mundo de pruebas', () => {
  it('se lee de disco sin pérdidas', async () => {
    const { mundo, hilos } = await leerMundoDeDisco(EL_TREN);
    expect(mundo.id).toBe('el-ultimo-tren');
    expect(mundo.biblia.length).toBeGreaterThan(500);
    expect(hilos.length).toBeGreaterThanOrEqual(3);
  });

  it('se guarda y se recupera de la base de datos', async () => {
    const db = await crearDbDePrueba();
    await migrar(db);
    await guardarMundoEnDb(db, await leerMundoDeDisco(EL_TREN));

    const mundo = await obtenerMundo(db, 'el-ultimo-tren');
    expect(mundo?.nombre).toBe('El último tren');
    expect(mundo?.elencoInicial).toEqual(['orso']);

    const personajes = await listarPersonajes(db, 'el-ultimo-tren', null);
    expect(personajes.length).toBeGreaterThanOrEqual(12);

    await db.cerrar();
  });

  it('el bloque retratos se conserva; sin bloque da null', async () => {
    const db = await crearDbDePrueba();
    await migrar(db);
    const septima = await leerMundoDeDisco(join(DIRECTORIO_MUNDOS, 'la-septima-invocacion'));
    await guardarMundoEnDb(db, septima);
    await guardarMundoEnDb(db, await leerMundoDeDisco(EL_TREN));
    expect((await obtenerMundo(db, 'la-septima-invocacion'))?.retratos?.variantesPropias).toHaveLength(2);
    expect((await obtenerMundo(db, 'el-ultimo-tren'))?.retratos).toBeNull();
    await db.cerrar();
  });

  it('cargarMundosDeDisco encuentra todos los mundos', async () => {
    const db = await crearDbDePrueba();
    await migrar(db);
    const cargados = await cargarMundosDeDisco(db);
    expect(cargados).toContain('El último tren');
    expect(cargados).toHaveLength(carpetas.length);
    await db.cerrar();
  });
});

describe('revisor de mundos', () => {
  it('hay al menos un mundo en /worlds', () => {
    expect(mundos.length).toBeGreaterThan(0);
  });

  describe.each(mundos)('%s', (_carpeta, { mundo, personajes, hilos }) => {
    // Sin elenco suficiente, el reparto no es un problema y el motor no se
    // pone a prueba de verdad.
    it('declara al menos doce personajes', () => {
      expect(personajes.length).toBeGreaterThanOrEqual(12);
    });

    it('mezcla personajes despiertos y dormidos', () => {
      const despiertos = personajes.filter((p) => p.situacion === 'despierto');
      const dormidos = personajes.filter((p) => p.situacion === 'dormido');
      expect(despiertos.length).toBeGreaterThanOrEqual(3);
      expect(dormidos.length).toBeGreaterThanOrEqual(6);
    });

    it('los dormidos tienen reseña y no expediente', () => {
      for (const p of personajes.filter((x) => x.situacion === 'dormido')) {
        expect(p.expediente, `${p.nombre} está dormido pero trae expediente`).toBeNull();
        expect(p.resena.length, `la reseña de ${p.nombre} es demasiado corta`).toBeGreaterThan(20);
      }
    });

    it('los despiertos tienen expediente de verdad', () => {
      for (const p of personajes.filter((x) => x.situacion === 'despierto')) {
        expect(
          p.expediente?.length ?? 0,
          `el expediente de ${p.nombre} es demasiado corto para sostener una voz`,
        ).toBeGreaterThan(400);
      }
    });

    it('todos los personajes tienen rasgos con los que evolucionar', () => {
      for (const p of personajes) {
        expect(p.rasgos.length, `${p.nombre} no tiene rasgos`).toBeGreaterThan(0);
        for (const r of p.rasgos) {
          expect(r.actual).toBe(r.base);
          expect(r.estado).toBe('estable');
        }
      }
    });

    it('no hay identificadores de personaje repetidos', () => {
      const ids = personajes.map((p) => p.id);
      expect(new Set(ids).size, `hay ids duplicados en ${mundo.nombre}`).toBe(ids.length);
    });

    // Un id mal escrito aquí no rompe nada visiblemente: el Director
    // simplemente descarta al personaje y la escena sale rara sin explicación.
    it('el elenco inicial existe y no está retirado', () => {
      const porId = new Map(personajes.map((p) => [p.id, p]));
      expect(mundo.elencoInicial.length).toBeGreaterThan(0);
      for (const id of mundo.elencoInicial) {
        const p = porId.get(id);
        expect(p, `el elenco inicial menciona a "${id}", que no existe`).toBeDefined();
        expect(p?.situacion, `${id} abre la historia pero está retirado`).not.toBe('retirado');
      }
    });

    it('los participantes de los hilos existen', () => {
      const ids = new Set(personajes.map((p) => p.id));
      for (const hilo of hilos) {
        for (const id of hilo.participantes) {
          expect(ids, `el hilo "${hilo.id}" menciona a "${id}", que no existe`).toContain(id);
        }
      }
    });

    it('tiene hilos abiertos con los que arrancar', () => {
      expect(hilos.length).toBeGreaterThanOrEqual(3);
      expect(hilos.some((h) => h.estado === 'abierto')).toBe(true);
    });

    // El formulario de creacion usa este ejemplo. Sin el, sugiere el
    // personaje de OTRO mundo, que fue exactamente el primer fallo que
    // aparecio al jugar como usuario nuevo.
    it('trae un ejemplo de protagonista para el formulario', () => {
      expect(mundo.ejemploJugador.nombre.length).toBeGreaterThan(2);
      expect(mundo.ejemploJugador.descripcion.length).toBeGreaterThan(40);
    });

    it('tiene biblia, reglas y escena de apertura', () => {
      expect(mundo.biblia.length).toBeGreaterThan(500);
      expect(mundo.reglasNarrativas.length).toBeGreaterThan(0);
      expect(mundo.escenaInicial.length).toBeGreaterThan(200);
      expect(mundo.lugarInicial.length).toBeGreaterThan(0);
    });

    // Las reseñas viajan TODAS en cada turno: si se van de largo, el coste por
    // turno sube en cada escena de la partida.
    it('las reseñas se mantienen breves', () => {
      for (const p of personajes) {
        expect(
          p.resena.length,
          `la reseña de ${p.nombre} es larga; van todas en cada turno`,
        ).toBeLessThan(220);
      }
    });
  });
});

describe('el calendario del mundo', () => {
  it('se guarda y se vuelve a leer', async () => {
    const db = await crearDbDePrueba();
    await migrar(db);
    await guardarMundo(db, {
      ...mundoDePrueba(),
      calendario: {
        inicio: '2026-04-07T08:20',
        etiquetaAno: null,
        meses: null,
        diasSemana: null,
      },
    });

    const leido = await obtenerMundo(db, MUNDO_ID);
    expect(leido?.calendario.inicio).toBe('2026-04-07T08:20');
  });

  it('una fila anterior a esta columna recibe el calendario por defecto', async () => {
    const db = await crearDbDePrueba();
    await migrar(db);
    await guardarMundo(db, mundoDePrueba());
    // Simula una fila vieja, de antes de que existiera la columna.
    await db.query(`UPDATE mundo SET calendario = NULL WHERE id = $1`, [MUNDO_ID]);

    const leido = await obtenerMundo(db, MUNDO_ID);
    expect(leido?.calendario).toEqual(CALENDARIO_POR_DEFECTO);
  });

  it('todos los mundos de /worlds declaran un inicio válido', () => {
    for (const [nombre, { mundo }] of mundos) {
      expect(mundo.calendario.inicio, nombre).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/);
    }
  });

  it('todos los mundos declaran para qué sirve su escena de apertura', () => {
    // El Director solo pone propósito a las escenas que abre él, y la primera
    // no la abre: sin esto, los primeros turnos corren sin objetivo.
    for (const [nombre, { mundo }] of mundos) {
      expect(mundo.propositoInicial.length, nombre).toBeGreaterThan(20);
      expect(mundo.condicionSalidaInicial.length, nombre).toBeGreaterThan(20);
    }
  });

  it('el lugar inicial de cada mundo es un sitio, no dos', () => {
    // Una escena ocurre en un sitio: el lugar se pinta como cabecera de
    // capítulo y "A / B" queda feo y además miente.
    for (const [nombre, { mundo }] of mundos) {
      expect(mundo.lugarInicial, nombre).not.toContain('/');
    }
  });
});

describe('el sistema de cada mundo', () => {
  it('U.A. declara sus ejes, su moneda y sus rangos', async () => {
    const { mundo } = await leerMundoDeDisco(join(DIRECTORIO_MUNDOS, 'ua-el-asiento-vacio'));
    expect(mundo.sistema.atributos.map((a) => a.clave)).toEqual([
      'potencia', 'control', 'aguante', 'instinto',
    ]);
    expect(mundo.sistema.moneda.simbolo).toBe('¥');
    expect(mundo.sistema.rangos.escalones[0]?.nombre).toBe('Sin licencia');
  });

  it('el tren tiene ejes propios, no los de U.A.', async () => {
    const { mundo } = await leerMundoDeDisco(join(DIRECTORIO_MUNDOS, 'el-ultimo-tren'));
    expect(mundo.sistema.atributos.map((a) => a.clave)).toEqual([
      'nervio', 'mana', 'labia', 'resistencia',
    ]);
  });

  it('un mundo sin sistema recibe el de por defecto al guardarse y leerse', async () => {
    const { db } = await sembrar();
    const leido = await obtenerMundo(db, MUNDO_ID);
    expect(leido?.sistema.atributos.length).toBeGreaterThan(0);
    expect(leido?.sistema.bandas.at(-1)).toEqual({ letra: 'SS', hasta: 100 });
    await db.cerrar();
  });
});

/** Un mundo temporal en disco: el mundo del tren con el elenco que se le pase. */
async function carpetaDeMundoDePrueba(opciones: { personajes: unknown[] }): Promise<string> {
  const carpeta = await mkdtemp(join(tmpdir(), 'umbral-mundo-'));
  await writeFile(join(carpeta, 'mundo.json'), await readFile(join(EL_TREN, 'mundo.json'), 'utf8'));
  await writeFile(join(carpeta, 'biblia.md'), '');
  await writeFile(join(carpeta, 'personajes.json'), JSON.stringify(opciones.personajes));
  return carpeta;
}

/** Subcarpetas de /worlds que contienen un mundo (tienen mundo.json). */
async function carpetasDeMundosReales(): Promise<string[]> {
  const hallados: string[] = [];
  for (const c of carpetas) {
    const ruta = join(DIRECTORIO_MUNDOS, c);
    if ((await readdir(ruta)).includes('mundo.json')) hallados.push(ruta);
  }
  return hallados;
}

describe('vínculos entre personajes', () => {
  it('lee los vínculos de personajes.json y descarta los que apuntan a nadie', async () => {
    const carpeta = await carpetaDeMundoDePrueba({
      personajes: [
        { id: 'a', nombre: 'A', resena: 'x', fijos: { menor: false }, vinculos: [
          { con: 'b', intensidad: 30, naturaleza: 'le debe el puesto', tipo: 'profesional' },
          { con: 'nadie', intensidad: 80, naturaleza: 'x', tipo: 'otro' },
          { con: 'a', intensidad: 80, naturaleza: 'a sí mismo', tipo: 'otro' },
        ] },
        { id: 'b', nombre: 'B', resena: 'y', fijos: { menor: false } },
      ],
    });
    const enDisco = await leerMundoDeDisco(carpeta);
    expect(enDisco.vinculos).toEqual([
      { deId: 'a', aId: 'b', intensidad: 30, naturaleza: 'le debe el puesto', tipo: 'profesional' },
    ]);
  });

  it('sembrar no pisa un vínculo que ya se movió en la partida', async () => {
    const { db, historiaId } = await sembrar();
    const vinculos = [{ deId: 'kaede', aId: 'orso', intensidad: 30, naturaleza: 'recelo', tipo: 'rivalidad' as const }];
    expect(await sembrarVinculosIniciales(db, historiaId, vinculos)).toBe(1);
    const rel = (await obtenerRelacion(db, historiaId, 'kaede', 'orso'))!;
    await guardarRelacion(db, { ...rel, intensidad: 55 });
    expect(await sembrarVinculosIniciales(db, historiaId, vinculos)).toBe(0);
    expect((await obtenerRelacion(db, historiaId, 'kaede', 'orso'))!.intensidad).toBe(55);
    await db.cerrar();
  });

  it('los mundos de verdad traen vínculos coherentes', async () => {
    for (const carpeta of await carpetasDeMundosReales()) {
      const enDisco = await leerMundoDeDisco(carpeta);
      expect(enDisco.vinculos.length, carpeta).toBeGreaterThanOrEqual(enDisco.personajes.length);
      const crudos = JSON.parse(await readFile(join(carpeta, 'personajes.json'), 'utf8'));
      // Nada se descartó por apuntar a un id inexistente.
      const declarados = crudos.reduce(
        (n: number, p: { vinculos?: unknown[] }) => n + (p.vinculos?.length ?? 0),
        0,
      );
      expect(enDisco.vinculos.length, carpeta).toBe(declarados);
      // JSON.parse se queda con la última clave repetida: se cuenta en el texto crudo.
      const crudo = await readFile(join(carpeta, 'personajes.json'), 'utf8');
      const conArray = crudos.filter((p: { vinculos?: unknown[] }) => p.vinculos !== undefined).length;
      expect(crudo.match(/"vinculos"\s*:/g)?.length ?? 0, `${carpeta}: clave vinculos repetida`).toBe(conArray);
    }
  });
});

describe('las variantes propias de retratos', () => {
  async function conVariante(variante: Record<string, unknown>): Promise<string> {
    const carpeta = await carpetaDeMundoDePrueba({ personajes: [] });
    const crudo = JSON.parse(await readFile(join(carpeta, 'mundo.json'), 'utf8'));
    crudo.retratos = {
      fondoDia: 'un vagón de día', fondoNoche: 'un vagón de noche',
      variantesPropias: [{ id: 'magia', prompt: 'm', pose: 'a-13.jpg', fondo: 'noche', soloEnCombate: false, ...variante }],
    };
    await writeFile(join(carpeta, 'mundo.json'), JSON.stringify(crudo));
    return carpeta;
  }

  it('con pose y un id propio, carga', async () => {
    const { mundo } = await leerMundoDeDisco(await conVariante({}));
    expect(mundo.retratos?.variantesPropias.map((v) => v.id)).toEqual(['magia']);
  });

  it('sin pose no carga', async () => {
    await expect(leerMundoDeDisco(await conVariante({ pose: null }))).rejects.toThrow(/variante propia «magia».*pose/);
  });

  it('con el id de una variante común no carga', async () => {
    await expect(leerMundoDeDisco(await conVariante({ id: 'enfado' }))).rejects.toThrow(/variante propia «enfado».*común/);
  });
});

describe('el formato de ecos de cada mundo', () => {
  it('un mundo sin bloque ecos carga con el formato por defecto', async () => {
    const carpeta = await carpetaDeMundoDePrueba({ personajes: [] });
    const crudo = JSON.parse(await readFile(join(carpeta, 'mundo.json'), 'utf8'));
    delete crudo.ecos;
    await writeFile(join(carpeta, 'mundo.json'), JSON.stringify(crudo));
    const { mundo } = await leerMundoDeDisco(carpeta);
    expect(mundo.ecos).toEqual(FORMATO_ECOS_POR_DEFECTO);
  });

  it('se guarda y se vuelve a leer de la base de datos', async () => {
    const { db } = await sembrar();
    const leido = await obtenerMundo(db, MUNDO_ID);
    expect(leido?.ecos).toEqual(FORMATO_ECOS_POR_DEFECTO);
    await db.cerrar();
  });

  it.each(mundos)('%s declara cómo llama a sus ecos y por dónde llegan', (_c, { mundo }) => {
    expect(mundo.ecos.titulo.length).toBeGreaterThan(0);
    expect(mundo.ecos.medios.length).toBeGreaterThanOrEqual(2);
  });
});

interface FijosCrudos {
  menor?: unknown;
  edad?: unknown;
  alias?: string[];
  rasgos?: string[];
  parentescos?: { con: string; relacion: string; secreto?: boolean }[];
  sinParentesco?: { con: string; secreto?: boolean }[];
}
interface PersonajeCrudo {
  id: string;
  fijos?: FijosCrudos;
  vinculos?: { con: string; tipo?: unknown }[];
}

const personajesCrudos = async (carpeta: string): Promise<PersonajeCrudo[]> =>
  JSON.parse(await readFile(join(DIRECTORIO_MUNDOS, carpeta, 'personajes.json'), 'utf8'));
const fijosDe = async (carpeta: string) =>
  new Map((await personajesCrudos(carpeta)).map((p) => [p.id, p.fijos]));

describe('los datos fijos de los mundos', () => {
  it.each(carpetas)('%s: cada personaje declara si es menor y cada vínculo su tipo', async (carpeta) => {
    for (const p of await personajesCrudos(carpeta)) {
      expect(typeof p.fijos?.menor, `${p.id} no declara fijos.menor`).toBe('boolean');
      const edad = p.fijos?.edad;
      expect(edad === null || (typeof edad === 'number' && Number.isInteger(edad)), `${p.id}: edad`).toBe(true);
      for (const x of p.fijos?.parentescos ?? []) {
        expect(PARENTESCOS as readonly string[], `${p.id}: parentesco`).toContain(x.relacion);
      }
      for (const v of p.vinculos ?? []) {
        expect(TIPOS_VINCULO as readonly unknown[], `${p.id} → ${v.con}`).toContain(v.tipo);
      }
    }
  });

  it('ningún vínculo sembrado es romántico', async () => {
    for (const carpeta of carpetas) {
      for (const p of await personajesCrudos(carpeta)) {
        for (const v of p.vinculos ?? []) expect(v.tipo, `${carpeta}: ${p.id} → ${v.con}`).not.toBe('romantico');
      }
    }
  });

  it('U.A.: los alumnos son menores; el claustro y la periodista, no', async () => {
    const adultos = ['aizawa', 'allmight', 'nezu', 'recovery', 'presentmic', 'midnight', 'hanae'];
    for (const [id, f] of await fijosDe('ua-el-asiento-vacio')) {
      expect(f?.menor, id).toBe(!adultos.includes(id));
    }
  });

  it('La Séptima Invocación: todos adultos, y los casos conocidos del banco', async () => {
    const f = await fijosDe('la-septima-invocacion');
    for (const [id, x] of f) expect(x?.menor, id).toBe(false);
    expect(f.get('marcus')).toMatchObject({ menor: false, edad: 41, alias: ['el exmilitar'] });
    expect(f.get('ysolde')?.rasgos).toEqual(['el bastón']);
    expect(f.get('ysolde')?.alias ?? []).not.toContain('el bastón');
    expect(f.get('aurelia')?.sinParentesco?.map((x) => x.con)).toEqual(['oberon']);
    expect(f.get('oberon')?.sinParentesco?.map((x) => x.con)).toEqual(['aurelia']);
  });

  it('cada mundo declara si el protagonista es menor', async () => {
    const esperado: Record<string, string> = {
      'ua-el-asiento-vacio': 'si',
      'la-septima-invocacion': 'no',
      'el-ultimo-tren': 'libre',
    };
    for (const [carpeta, menor] of Object.entries(esperado)) {
      const m = JSON.parse(await readFile(join(DIRECTORIO_MUNDOS, carpeta, 'mundo.json'), 'utf8'));
      expect(m.protagonista, carpeta).toEqual({ menor });
    }
  });
});

describe('los datos fijos en el cargador y en la base', () => {
  it('los mundos reales cargan con fijos.menor en todos los personajes y su protagonista', () => {
    for (const [carpeta, { mundo, personajes }] of mundos) {
      for (const p of personajes) expect(typeof p.fijos.menor, `${carpeta}/${p.id}`).toBe('boolean');
      expect(['si', 'no', 'libre'], carpeta).toContain(mundo.protagonista.menor);
    }
  });

  it('los vínculos leídos de disco traen su tipo', () => {
    const tren = mundos.find(([c]) => c === 'el-ultimo-tren')![1];
    expect(tren.vinculos.find((v) => v.deId === 'orso' && v.aId === 'nuno')?.tipo).toBe('rivalidad');
  });

  it('fijos y protagonista se guardan y se vuelven a leer', async () => {
    const db = await crearDbDePrueba();
    await migrar(db);
    await guardarMundoEnDb(db, await leerMundoDeDisco(join(DIRECTORIO_MUNDOS, 'la-septima-invocacion')));
    const marcus = (await listarPersonajes(db, 'la-septima-invocacion', null)).find((p) => p.id === 'marcus');
    expect(marcus?.fijos).toEqual({
      menor: false, edad: 41, alias: ['el exmilitar'], rasgos: [], parentescos: [], sinParentesco: [],
      epiteto: 'el exmilitar', nombreEsPalabra: false, conocidoDesdeElInicio: false,
    });
    expect((await obtenerMundo(db, 'la-septima-invocacion'))?.protagonista).toEqual({ menor: 'no' });
    expect((await listarMundos(db)).find((m) => m.id === 'la-septima-invocacion')?.protagonista)
      .toEqual({ menor: 'no' });
    await db.cerrar();
  });

  it('un personaje sin fijos en la base cuenta como menor', async () => {
    const { db } = await sembrar();
    await db.query(`UPDATE personaje SET fijos = NULL WHERE id = 'kaede'`);
    expect((await obtenerPersonaje(db, 'kaede'))?.fijos).toEqual({
      menor: true, edad: null, alias: [], rasgos: [], parentescos: [], sinParentesco: [],
    });
    await db.cerrar();
  });

  it('un mundo sin protagonista en la base se lee como libre', async () => {
    const { db } = await sembrar();
    await db.query(`UPDATE mundo SET protagonista = NULL WHERE id = $1`, [MUNDO_ID]);
    expect((await obtenerMundo(db, MUNDO_ID))?.protagonista).toEqual({ menor: 'libre' });
    await db.cerrar();
  });

  it('la historia guarda si el protagonista es menor, null incluido', async () => {
    const { db } = await sembrar();
    expect((await obtenerHistoria(db, HISTORIA_ID))?.protagonistaMenor).toBe(false);
    await crearHistoria(db, { ...historiaDePrueba(), id: 'otra', protagonistaMenor: null });
    expect((await obtenerHistoria(db, 'otra'))?.protagonistaMenor).toBeNull();
    await db.cerrar();
  });
});

describe('epítetos (F7)', () => {
  it('un alias en minúscula o con artículo es un epíteto; uno con mayúscula, un nombre', () => {
    expect(esAliasEpiteto('el doctor')).toBe(true);
    expect(esAliasEpiteto('la archimaga')).toBe(true);
    expect(esAliasEpiteto('All Might')).toBe(false);
    expect(esAliasEpiteto('Eraser Head')).toBe(false);
  });

  it('el cargador pone como epíteto el primer alias que lo es si falta', async () => {
    const carpeta = await carpetaDeMundoDePrueba({
      personajes: [
        { id: 'y', nombre: 'Ysolde Marr', resena: 'x', fijos: { menor: false, alias: ['Ysolde', 'la archimaga'] } },
      ],
    });
    const { personajes } = await leerMundoDeDisco(carpeta);
    expect(personajes[0]!.fijos.epiteto).toBe('la archimaga');
  });

  it('el cargador da error si dos epítetos de un mundo coinciden', async () => {
    const carpeta = await carpetaDeMundoDePrueba({
      personajes: [
        { id: 'a', nombre: 'A', resena: 'x', fijos: { menor: false, epiteto: 'el revisor' } },
        { id: 'b', nombre: 'B', resena: 'y', fijos: { menor: false, epiteto: 'el revisor' } },
      ],
    });
    const error = await leerMundoDeDisco(carpeta).then(() => null, (e: Error) => e);
    expect(error).toBeInstanceOf(Error);
    expect(error!.message).toContain('epíteto repetido');
    expect(error!.message).toContain('a');
    expect(error!.message).toContain('b');
  });

  it('un personaje sin epíteto ni alias epíteto recibe EPITETO_POR_DEFECTO', async () => {
    const carpeta = await carpetaDeMundoDePrueba({
      personajes: [
        { id: 'a', nombre: 'A', resena: 'x', fijos: { menor: false, alias: ['All Might'] } },
        { id: 'b', nombre: 'B', resena: 'y', fijos: { menor: false } },
      ],
    });
    const { personajes } = await leerMundoDeDisco(carpeta);
    expect(personajes.map((p) => p.fijos.epiteto)).toEqual([EPITETO_POR_DEFECTO, EPITETO_POR_DEFECTO]);
    expect(EPITETO_POR_DEFECTO).toBe('una persona desconocida');
  });
});

describe('bloque estable neutro (F7)', () => {
  const MUNDOS_F7 = ['el-ultimo-tren', 'la-septima-invocacion', 'ua-el-asiento-vacio'];

  const nombrable = (p: MundoEnDisco['personajes'][number]): PersonajeNombrable => ({
    id: p.id,
    nombre: p.nombre,
    alias: p.fijos.alias ?? [],
    epiteto: p.fijos.epiteto ?? EPITETO_POR_DEFECTO,
    nombreEsPalabra: p.fijos.nombreEsPalabra ?? false,
    conocidoDesdeElInicio: p.fijos.conocidoDesdeElInicio ?? false,
  });

  /** Palabras de un nombre que pueden ir sueltas sin delatar a nadie: artículos, títulos y palabras comunes. */
  const PALABRAS_COMUNES = new Set([
    'el', 'la', 'los', 'las', 'del', 'de', 'sin', 'hombre', 'sombra', 'senor', 'senora', 'doctor', 'director',
  ]);

  it.each(MUNDOS_F7)('el bloque estable de %s no nombra a quien el protagonista no conoce', async (mundoId) => {
    const { mundo, personajes } = await leerMundoDeDisco(join(DIRECTORIO_MUNDOS, mundoId));
    const bloque = bloqueEstableNarrador({ mundo } as unknown as EntradaDirector);
    const texto = ` ${normalizar(bloque)} `;
    for (const p of personajes.map(nombrable).filter((x) => !x.conocidoDesdeElInicio)) {
      // Las formas del nombre, con la misma regla que usa el velado (nombreEsPalabra incluida).
      expect(formasDelNombre(p).length, p.id).toBeGreaterThan(0);
      const tramos = tramosDeNombres(bloque, [p]).map((t) => bloque.slice(t.inicio, t.fin));
      expect(tramos, `${mundoId}: el bloque estable nombra a ${p.id}`).toEqual([]);
      // Y cada palabra suelta del nombre (un apellido también delata), salvo las comunes.
      const palabras = normalizar([p.nombre, ...p.alias.filter((a) => !esAliasEpiteto(a))].join(' ')).split(' ');
      for (const w of palabras) {
        // De un nombre que es palabra, solo la forma igual al id puede salir suelta (como en el velado).
        if (PALABRAS_COMUNES.has(w) || (p.nombreEsPalabra && w === p.id)) continue;
        expect(texto.includes(` ${w} `), `${mundoId}: el bloque estable dice «${w}» (${p.id})`).toBe(false);
      }
    }
  });

  it('todos los personajes de los tres mundos tienen un epíteto escrito a mano', async () => {
    for (const mundoId of MUNDOS_F7) {
      const crudos = await personajesCrudos(mundoId);
      const { personajes } = await leerMundoDeDisco(join(DIRECTORIO_MUNDOS, mundoId));
      const todos = personajes.map(nombrable);
      for (const p of personajes) {
        const crudo = crudos.find((c) => c.id === p.id) as { fijos?: { epiteto?: unknown } } | undefined;
        expect(typeof crudo?.fijos?.epiteto, `${mundoId}/${p.id}: sin epíteto en personajes.json`).toBe('string');
        const e = p.fijos.epiteto!;
        expect(e, `${mundoId}/${p.id}`).not.toBe(EPITETO_POR_DEFECTO);
        expect(e, `${mundoId}/${p.id}: con artículo`).toMatch(/^(el|la|los|las) \S/);
        // En minúscula salvo los nombres de lugar o de institución que lleve dentro («la 1-B», «el Gremio»).
        expect(e.split(' ').slice(0, 2).join(' '), `${mundoId}/${p.id}: en minúscula`).toBe(e.split(' ').slice(0, 2).join(' ').toLowerCase());
        expect(tramosDeNombres(e, todos), `${mundoId}/${p.id}: el epíteto «${e}» dice un nombre`).toEqual([]);
      }
    }
  });

  it.each(carpetas)('ningún texto de %s empieza una frase con un nombre que es palabra (no se velaría)', async (mundoId) => {
    const enDisco = await leerMundoDeDisco(join(DIRECTORIO_MUNDOS, mundoId));
    const todos = enDisco.personajes.map(nombrable);
    const palabras = todos.filter((p) => p.nombreEsPalabra);
    if (palabras.length === 0) return;
    // Todos los textos del mundo (reseñas, expedientes, anclas, hilos, vínculos, escena inicial, biblia…), con su ruta.
    const textos: [string, string][] = [];
    const andar = (v: unknown, ruta: string): void => {
      if (typeof v === 'string') textos.push([ruta, v]);
      else if (Array.isArray(v)) v.forEach((x, i) => andar(x, `${ruta}[${i}]`));
      else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) andar(x, `${ruta}.${k}`);
    };
    andar(enDisco, mundoId);
    expect(textos.length).toBeGreaterThan(20);
    for (const [ruta, texto] of textos) {
      // Se vela como lo haría la frontera, con todos ocultos: lo que quede es lo que vería el jugador.
      const velado = velarNombres(texto, todos);
      for (const t of tokens(velado)) {
        const p = palabras.find((x) => x.id === t.palabra);
        const original = velado.slice(t.inicio, t.fin);
        if (!p || original === original.toLowerCase() || !inicioDeFrase(velado, t.inicio)) continue;
        throw new Error(`${ruta}: «${velado.slice(t.inicio, t.inicio + 40)}…» empieza frase con el nombre de ${p.id}`);
      }
    }
  });

  it('las marcas: el conjunto de nombreEsPalabra es el esperado; nadie conocido desde el inicio', async () => {
    const marcados: string[] = [];
    for (const mundoId of MUNDOS_F7) {
      const { personajes } = await leerMundoDeDisco(join(DIRECTORIO_MUNDOS, mundoId));
      for (const p of personajes) {
        expect(p.fijos.conocidoDesdeElInicio, `${mundoId}/${p.id}`).toBe(false);
        if (p.fijos.nombreEsPalabra) marcados.push(`${mundoId}/${p.id}`);
      }
    }
    expect(marcados.sort()).toEqual([
      'el-ultimo-tren/mira',
      'ua-el-asiento-vacio/kendo',
      'ua-el-asiento-vacio/mina',
      'ua-el-asiento-vacio/sero',
    ]);
  });
});

describe('ids de personaje frente a otros ids (velado de I2)', () => {
  // velarJson cambia por su alias cada token de id oculto en las cadenas con forma de id.
  // Si un personaje se llamara como un trozo de un id de mundo o de un valor fijo, ese id se rompería sin aviso.
  const MUNDOS_F7 = ['el-ultimo-tren', 'la-septima-invocacion', 'ua-el-asiento-vacio'];
  it('ningún id de personaje coincide con un token de un id de mundo ni de un valor de enumeración', async () => {
    const protegidos = new Set<string>();
    const anadir = (v: string) => v.split(/[-_]+/).filter(Boolean).forEach((t) => protegidos.add(t));
    for (const mundoId of MUNDOS_F7) anadir(mundoId);
    for (const v of [...TIPOS_VINCULO, ...PARENTESCOS]) anadir(String(v));
    for (const mundoId of MUNDOS_F7) {
      const { personajes } = await leerMundoDeDisco(join(DIRECTORIO_MUNDOS, mundoId));
      for (const p of personajes) expect(protegidos.has(p.id), `${mundoId}/${p.id}`).toBe(false);
    }
  });
});

describe('fechas del mundo (F7b)', () => {
  const FECHA = {
    id: 'audiencia',
    titulo: 'La audiencia',
    cuando: '2026-11-15T11:00',
    sinHora: false,
    publica: true,
    descripcion: 'Una audiencia.',
  };

  /** Un mundo de prueba (el del tren) con `fechas` puestas a mano en su mundo.json. */
  async function carpetaConFechas(fechas: unknown): Promise<string> {
    const carpeta = await carpetaDeMundoDePrueba({ personajes: [] });
    const meta = JSON.parse(await readFile(join(EL_TREN, 'mundo.json'), 'utf8'));
    if (fechas !== undefined) meta.fechas = fechas;
    await writeFile(join(carpeta, 'mundo.json'), JSON.stringify(meta));
    return carpeta;
  }

  it('un mundo con fechas válidas las conserva', async () => {
    const { mundo } = await leerMundoDeDisco(await carpetaConFechas([FECHA]));
    expect(mundo.fechas).toEqual([FECHA]);
  });

  it('un mundo sin fechas se carga con []', async () => {
    const { mundo } = await leerMundoDeDisco(await carpetaConFechas(undefined));
    expect(mundo.fechas).toEqual([]);
  });

  it('las fechas llegan a la base y vuelven', async () => {
    const db = await crearDbDePrueba();
    await migrar(db);
    const enDisco = await leerMundoDeDisco(await carpetaConFechas([FECHA]));
    await guardarMundoEnDb(db, enDisco);
    expect((await obtenerMundo(db, enDisco.mundo.id))!.fechas).toEqual([FECHA]);
  });

  it('se rechaza un cuando mal escrito', async () => {
    const carpeta = await carpetaConFechas([{ ...FECHA, cuando: '8 de abril' }]);
    await expect(leerMundoDeDisco(carpeta)).rejects.toThrow(/audiencia/);
  });

  it('se rechaza un cuando anterior al inicio del calendario', async () => {
    const carpeta = await carpetaConFechas([{ ...FECHA, cuando: '2026-11-14T23:39' }]);
    await expect(leerMundoDeDisco(carpeta)).rejects.toThrow(/anterior/);
  });

  it('se rechazan dos fechas con el mismo id', async () => {
    const carpeta = await carpetaConFechas([FECHA, { ...FECHA, cuando: '2026-11-16T11:00' }]);
    await expect(leerMundoDeDisco(carpeta)).rejects.toThrow(/repetid/);
  });

  it.each(carpetas)('las fechas de %s son válidas y las secretas no nombran a nadie', (mundoId) => {
    const enDisco = mundos.find(([c]) => c === mundoId)![1];
    const todos = enDisco.personajes.map((p) => ({
      id: p.id,
      nombre: p.nombre,
      alias: p.fijos.alias ?? [],
      epiteto: p.fijos.epiteto ?? EPITETO_POR_DEFECTO,
      nombreEsPalabra: p.fijos.nombreEsPalabra ?? false,
      conocidoDesdeElInicio: p.fijos.conocidoDesdeElInicio ?? false,
    }));
    for (const f of enDisco.mundo.fechas) {
      expect(minutoDeIso(enDisco.mundo.calendario, f.cuando), `${mundoId}/${f.id}`).toBeGreaterThanOrEqual(0);
      for (const texto of [f.titulo, f.descripcion]) {
        expect(velarNombres(texto, todos), `${mundoId}/${f.id}: nombra a un personaje`).toBe(texto);
      }
    }
  });

  it('La séptima invocación declara sus tres fechas', () => {
    const { mundo } = mundos.find(([c]) => c === 'la-septima-invocacion')![1];
    expect(mundo.fechas.map((f) => f.id)).toEqual(['audiencia-invocados', 'consejo-tutela', 'marea-pueblo']);
    expect(mundo.fechas.find((f) => f.id === 'marea-pueblo')!.publica).toBe(false);
  });
});

describe('los datos de la tirada (F8)', () => {
  const COSTE = { tipo: 'cansado', turnos: 2, claves: ['nervio'], resta: 1 };
  const TIRADA_DEFECTO = {
    cortes: { exito: 10, exitoConCoste: 7 },
    margen: 5,
    topeFactores: 3,
    sueloAnula: -2,
    clases: { facil: 'E', normal: 'D', dificil: 'C', extremo: 'B' },
    clavesSociales: [],
  };

  /** El mundo del tren con campos de `sistema` puestos a mano y, si se pide, un personaje con `fijos.bandas`. */
  async function carpetaConTirada(
    sistema: Record<string, unknown>,
    bandasDelPersonaje?: Record<string, string>,
  ): Promise<string> {
    const personajes =
      bandasDelPersonaje === undefined
        ? []
        : [{ id: 'rival', nombre: 'Rival', resena: 'Un rival.', fijos: { menor: false, edad: 30, bandas: bandasDelPersonaje } }];
    const carpeta = await carpetaDeMundoDePrueba({ personajes });
    const meta = JSON.parse(await readFile(join(EL_TREN, 'mundo.json'), 'utf8'));
    meta.sistema = { ...meta.sistema, ...sistema };
    await writeFile(join(carpeta, 'mundo.json'), JSON.stringify(meta));
    return carpeta;
  }

  it('un mundo sin estos campos carga con los defaults', async () => {
    const { mundo } = await leerMundoDeDisco(await carpetaConTirada({}));
    expect(mundo.sistema.tirada).toEqual(TIRADA_DEFECTO);
    expect(mundo.sistema.costesPorClave).toEqual({});
    expect(mundo.sistema.obstaculos).toEqual([]);
    expect(mundo.sistema.condiciones).toEqual([]);
  });

  it('una tirada parcial conserva lo declarado y rellena lo demás', async () => {
    const { mundo } = await leerMundoDeDisco(await carpetaConTirada({ tirada: { margen: 4, clavesSociales: ['labia'] } }));
    expect(mundo.sistema.tirada).toEqual({ ...TIRADA_DEFECTO, margen: 4, clavesSociales: ['labia'] });
  });

  it('los datos de la tirada llegan a la base y vuelven; una fila antigua recibe los defaults', async () => {
    const db = await crearDbDePrueba();
    await migrar(db);
    const sistema = {
      costesPorClave: { nervio: { exitoConCoste: COSTE, fallo: { ...COSTE, tipo: 'herido', turnos: 4 } } },
      obstaculos: [{ id: 'puerta', nombre: 'La puerta', lugar: 'Vagón 3', clase: 'dificil' }],
      condiciones: [{ tipo: 'cansado', duracion: 2, resta: 1, claves: ['nervio'] }],
    };
    const enDisco = await leerMundoDeDisco(await carpetaConTirada(sistema, { nervio: 'C+' }));
    await guardarMundoEnDb(db, enDisco);
    const leido = (await obtenerMundo(db, enDisco.mundo.id))!;
    expect(leido.sistema.costesPorClave).toEqual(sistema.costesPorClave);
    expect(leido.sistema.obstaculos).toEqual(sistema.obstaculos);
    expect(leido.sistema.condiciones).toEqual(sistema.condiciones);
    expect((await obtenerPersonaje(db, 'rival'))!.fijos.bandas).toEqual({ nervio: 'C+' });
    // Una fila guardada antes de F8: el sistema no trae los campos nuevos.
    const antiguo: Record<string, unknown> = { ...leido.sistema };
    for (const k of ['tirada', 'costesPorClave', 'obstaculos', 'condiciones']) delete antiguo[k];
    await db.query(`UPDATE mundo SET sistema = $2 WHERE id = $1`, [enDisco.mundo.id, JSON.stringify(antiguo)]);
    const viejo = (await obtenerMundo(db, enDisco.mundo.id))!;
    expect(viejo.sistema.tirada).toEqual(TIRADA_DEFECTO);
    expect(viejo.sistema.costesPorClave).toEqual({});
    expect(viejo.sistema.obstaculos).toEqual([]);
    expect(viejo.sistema.condiciones).toEqual([]);
  });

  it('las bandas nunca salen en los fijos públicos', () => {
    const base = { menor: false, edad: 30, alias: [], rasgos: [], parentescos: [], sinParentesco: [] };
    const publicos = fijosPublicos({ ...base, bandas: { nervio: 'C+' } });
    expect('bandas' in publicos).toBe(false);
    expect(publicos).toEqual(base);
  });

  it('se acepta una banda con signo cuya letra existe', async () => {
    const { personajes } = await leerMundoDeDisco(await carpetaConTirada({}, { nervio: 'B+', mana: 'F-' }));
    expect(personajes[0]!.fijos.bandas).toEqual({ nervio: 'B+', mana: 'F-' });
  });

  it('se rechaza una letra de fijos.bandas que no existe en sistema.bandas', async () => {
    const carpeta = await carpetaConTirada({}, { nervio: 'Z+' });
    await expect(leerMundoDeDisco(carpeta)).rejects.toThrow(/rival.*Z\+/);
  });

  it('se rechaza una clave de fijos.bandas que no es un eje', async () => {
    const carpeta = await carpetaConTirada({}, { fuerza: 'C' });
    await expect(leerMundoDeDisco(carpeta)).rejects.toThrow(/rival.*fuerza/);
  });

  it('se rechaza una letra de tirada.clases que no existe en sistema.bandas', async () => {
    const carpeta = await carpetaConTirada({ tirada: { clases: { facil: 'E', normal: 'D', dificil: 'C', extremo: 'Q' } } });
    await expect(leerMundoDeDisco(carpeta)).rejects.toThrow(/clases.*Q/);
  });

  it('se rechaza una clave de costesPorClave que no es un eje', async () => {
    const carpeta = await carpetaConTirada({ costesPorClave: { fuerza: { exitoConCoste: COSTE, fallo: COSTE } } });
    await expect(leerMundoDeDisco(carpeta)).rejects.toThrow(/costesPorClave.*fuerza/);
  });

  it('se rechaza un costesPorClave[...].claves con claves que no son ejes', async () => {
    const carpeta = await carpetaConTirada({
      costesPorClave: { nervio: { exitoConCoste: COSTE, fallo: { ...COSTE, claves: ['nervio', 'fuerza'] } } },
    });
    await expect(leerMundoDeDisco(carpeta)).rejects.toThrow(/costesPorClave.*nervio.*fuerza/);
  });

  it('se rechaza una clave social que no es un eje', async () => {
    const carpeta = await carpetaConTirada({ tirada: { clavesSociales: ['carisma'] } });
    await expect(leerMundoDeDisco(carpeta)).rejects.toThrow(/clavesSociales.*carisma/);
  });

  it('se rechaza una condición con duración 0 y un obstáculo repetido', async () => {
    await expect(
      leerMundoDeDisco(await carpetaConTirada({ condiciones: [{ tipo: 'cansado', duracion: 0, resta: 1 }] })),
    ).rejects.toThrow();
    const o = { id: 'puerta', nombre: 'La puerta', lugar: 'Vagón 3', clase: 'normal' };
    await expect(leerMundoDeDisco(await carpetaConTirada({ obstaculos: [o, o] }))).rejects.toThrow(/puerta/);
  });

  it('La séptima invocación: costes de §12 para sus cuatro claves, siete condiciones, obstáculos y bandas', () => {
    const { mundo, personajes } = mundos.find(([c]) => c === 'la-septima-invocacion')![1];
    const s = mundo.sistema;
    expect(s.costesPorClave).toEqual({
      cuerpo: {
        exitoConCoste: { tipo: 'cansado', turnos: 2, claves: ['cuerpo'], resta: 1 },
        fallo: { tipo: 'herido', turnos: 4, claves: ['cuerpo', 'destreza'], resta: 1 },
      },
      destreza: {
        exitoConCoste: { tipo: 'cansado', turnos: 2, claves: ['destreza'], resta: 1 },
        fallo: { tipo: 'herido', turnos: 3, claves: ['destreza'], resta: 1 },
      },
      mana: {
        exitoConCoste: { tipo: 'agotado', turnos: 2, claves: ['mana'], resta: 1 },
        fallo: { tipo: 'agotado', turnos: 4, claves: ['mana'], resta: 2 },
      },
      espiritu: {
        exitoConCoste: { tipo: 'turbado', turnos: 2, claves: ['espiritu'], resta: 1 },
        fallo: { tipo: 'turbado', turnos: 4, claves: ['espiritu', 'mana'], resta: 1 },
      },
    });
    expect(s.condiciones).toEqual([
      { tipo: 'cansado', duracion: 2, resta: 1, claves: ['cuerpo', 'destreza'] },
      { tipo: 'herido', duracion: 4, resta: 1, claves: ['cuerpo', 'destreza'] },
      { tipo: 'agotado', duracion: 3, resta: 1, claves: ['mana'] },
      { tipo: 'turbado', duracion: 3, resta: 1, claves: ['espiritu'] },
      { tipo: 'enfermo', duracion: null, resta: 1, claves: ['cuerpo'] },
      { tipo: 'desaparecido', duracion: null, resta: 1, claves: [] },
      { tipo: 'maldito', duracion: null, resta: 1, claves: ['espiritu'] },
    ]);
    expect(s.obstaculos.length).toBeGreaterThanOrEqual(2);
    expect(s.tirada).toEqual(TIRADA_DEFECTO);
    const conBandas = personajes.filter((p) => Object.keys(p.fijos.bandas ?? {}).length > 0);
    expect(conBandas.length).toBeGreaterThanOrEqual(3);
  });

  it.each(carpetas)('%s: toda condición de los costes existe en el catálogo y los obstáculos tienen lugar', (mundoId) => {
    const { mundo } = mundos.find(([c]) => c === mundoId)![1];
    const s = mundo.sistema;
    if (Object.keys(s.costesPorClave).length === 0) return;
    const tipos = new Set(s.condiciones.map((c) => c.tipo));
    for (const [clave, c] of Object.entries(s.costesPorClave)) {
      expect(tipos.has(c.exitoConCoste.tipo), `${mundoId}/${clave}`).toBe(true);
      expect(tipos.has(c.fallo.tipo), `${mundoId}/${clave}`).toBe(true);
    }
    for (const o of s.obstaculos) expect(o.lugar.length, `${mundoId}/${o.id}`).toBeGreaterThan(0);
  });
});
