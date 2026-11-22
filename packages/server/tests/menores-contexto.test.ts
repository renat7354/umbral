import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { JUGADOR, decisionDeEmergencia } from '@umbral/shared';
import type { Db } from '../src/db/client.js';
import { lineasDeMenores } from '../src/engine/prompts/menores.js';
import { bloqueEstableDirector, mensajeVolatilDirector } from '../src/engine/prompts/director.js';
import { mensajeVolatilNarrador, type ContextoNarrador } from '../src/engine/prompts/narrador.js';
import { montarEntradaDirector } from '../src/engine/precarga.js';
import { guardarPersonaje } from '../src/db/repos/personaje.js';
import { HISTORIA_ID, personajeDePrueba, sembrar } from './ayuda.js';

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
