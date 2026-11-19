/**
 * La guardia de menores: nada romántico puede implicar a un menor, y la marca
 * de menor sale solo de los datos. Si una de estas pruebas deja de fallar al
 * quitar su regla, la guardia tiene un agujero.
 */

import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { JUGADOR, MULTITUD } from '@umbral/shared';
import type { Db } from '../src/db/client.js';
import { guardarPersonaje } from '../src/db/repos/personaje.js';
import { guardarMundo } from '../src/db/repos/mundo.js';
import { HISTORIA_ID, fijosDePrueba, mundoDePrueba, personajeDePrueba, sembrar } from './ayuda.js';
import { esMenor, romanceProhibido, romanceProhibidoCon } from '../src/engine/menores.js';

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
