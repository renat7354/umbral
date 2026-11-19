import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '../src/db/client.js';
import { HISTORIA_ID, TURNO_RAIZ, sembrar } from './ayuda.js';
import { guardarHecho } from '../src/db/repos/memoria.js';
import { recuperarCandidatos } from '../src/engine/recuperacion.js';
import type { ProveedorEmbeddings } from '../src/embeddings/index.js';

let db: Db;

beforeEach(async () => {
  ({ db } = await sembrar());
});

afterEach(async () => {
  await db.cerrar();
});

async function hecho(
  id: string,
  texto: string,
  opciones: Partial<{
    anclado: boolean;
    importancia: number;
    entidades: string[];
    embedding: number[];
  }> = {},
) {
  await guardarHecho(
    db,
    {
      id,
      historiaId: HISTORIA_ID,
      turnoOrigenId: TURNO_RAIZ,
      texto,
      cita: null,
      importancia: opciones.importancia ?? 3,
      anclado: opciones.anclado ?? false,
      superadoPor: null,
      entidades: opciones.entidades ?? [],
      testigos: [],
      alcance: null,
      ecosRevisado: false,
      creadoEn: new Date().toISOString(),
    },
    opciones.embedding ?? null,
  );
}

const consulta = (entidades: string[] = [], texto = 'la escena actual') => ({
  historiaId: HISTORIA_ID,
  entidadesEnEscena: entidades,
  textoDeConsulta: texto,
});

describe('recuperación de candidatos', () => {
  // La garantía central contra el olvido: un hecho anclado no depende de que
  // ninguna búsqueda lo encuentre.
  it('un hecho anclado aparece aunque no case con nada de la escena', async () => {
    await hecho('promesa', 'Prometiste volver a por ella', { anclado: true });
    for (let i = 0; i < 60; i++) {
      await hecho(`ruido-${i}`, `Algo irrelevante número ${i}`);
    }

    const { candidatos } = await recuperarCandidatos(db, consulta(['kaede']));
    expect(candidatos.map((h) => h.id)).toContain('promesa');
  });

  it('los anclados van primero', async () => {
    await hecho('ruido', 'algo');
    await hecho('promesa', 'Prometiste volver', { anclado: true });
    const { candidatos } = await recuperarCandidatos(db, consulta());
    expect(candidatos[0]?.id).toBe('promesa');
  });

  it('el tope global no puede descartar un anclado', async () => {
    for (let i = 0; i < 10; i++) await hecho(`anc-${i}`, `anclado ${i}`, { anclado: true });
    for (let i = 0; i < 30; i++) await hecho(`ruido-${i}`, `ruido ${i}`);

    const { candidatos } = await recuperarCandidatos(db, consulta(), { maximo: 5 });
    const anclados = candidatos.filter((h) => h.anclado);
    expect(anclados).toHaveLength(10);
  });

  it('trae lo referido a quien está en escena', async () => {
    await hecho('de-kaede', 'Kaede perdió el sable', { entidades: ['kaede'] });
    await hecho('de-orso', 'Orso bebió de más', { entidades: ['orso'] });

    const { candidatos, procedencia } = await recuperarCandidatos(db, consulta(['kaede']));
    expect(candidatos.map((h) => h.id)).toContain('de-kaede');
    expect(procedencia['de-kaede']).toContain('en escena');
  });

  it('no devuelve duplicados aunque un hecho venga por varias fuentes', async () => {
    await hecho('multi', 'Kaede te salvó la vida', {
      anclado: true,
      importancia: 5,
      entidades: ['kaede'],
    });
    const { candidatos, procedencia } = await recuperarCandidatos(db, consulta(['kaede']));
    expect(candidatos.filter((h) => h.id === 'multi')).toHaveLength(1);
    // Aunque salga una sola vez, se registra que llegó por varios caminos.
    expect((procedencia['multi'] ?? []).length).toBeGreaterThan(1);
  });

  it('anota la procedencia de cada candidato', async () => {
    await hecho('importante', 'Algo grave', { importancia: 5 });
    const { procedencia } = await recuperarCandidatos(db, consulta());
    expect(procedencia['importante']).toBeDefined();
  });
});

describe('degradación sin embeddings', () => {
  // El motor tiene que funcionar sin la segunda clave de API. Peor, pero
  // funcionar.
  it('las otras tres fuentes siguen trayendo lo que importa', async () => {
    await hecho('anclado', 'capital', { anclado: true });
    await hecho('de-kaede', 'sobre Kaede', { entidades: ['kaede'] });
    await hecho('grave', 'muy importante', { importancia: 5 });

    const { candidatos } = await recuperarCandidatos(db, consulta(['kaede']));
    const ids = candidatos.map((h) => h.id);
    expect(ids).toContain('anclado');
    expect(ids).toContain('de-kaede');
    expect(ids).toContain('grave');
  });

  it('un proveedor de embeddings que falla no tumba el turno', async () => {
    await hecho('anclado', 'capital', { anclado: true });

    const roto: ProveedorEmbeddings = {
      nombre: 'roto',
      activo: true,
      async generar() {
        throw new Error('la API de embeddings está caída');
      },
    };

    const { candidatos } = await recuperarCandidatos(db, {
      ...consulta(['kaede']),
      embeddings: roto,
    });
    expect(candidatos.map((h) => h.id)).toContain('anclado');
  });
});

describe('búsqueda semántica cuando sí hay embeddings', () => {
  it('trae los hechos más próximos al texto de consulta', async () => {
    const v = (n: number[]) => [...n, ...Array(1536 - n.length).fill(0)];
    await hecho('cerca', 'La llave abre el vagón sellado', { embedding: v([1, 0, 0]) });
    await hecho('lejos', 'Llovía sobre los campos', { embedding: v([0, 1, 0]) });

    const fijo: ProveedorEmbeddings = {
      nombre: 'fijo',
      activo: true,
      async generar() {
        return [v([1, 0, 0])];
      },
    };

    const { candidatos, procedencia } = await recuperarCandidatos(db, {
      ...consulta([], 'la llave'),
      embeddings: fijo,
    });
    expect(candidatos.map((h) => h.id)).toContain('cerca');
    expect(procedencia['cerca']).toContain('semántica');
  });
});
