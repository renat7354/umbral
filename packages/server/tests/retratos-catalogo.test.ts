import { describe, expect, it } from 'vitest';
import { join } from 'node:path';
import { DIRECTORIO_MUNDOS, leerMundoDeDisco } from '../src/worlds/loader.js';
import { esIdVariante, variantesDe } from '../src/engine/retratos/catalogo.js';

const { mundo } = await leerMundoDeDisco(join(DIRECTORIO_MUNDOS, 'la-septima-invocacion'));
const retratos = mundo.retratos!;

describe('catálogo de retratos', () => {
  it('La Séptima tiene 13 variantes: neutral primero y magia-ataque último', () => {
    const ids = variantesDe(retratos).map((x) => x.id);
    expect(ids).toHaveLength(13);
    expect(ids[0]).toBe('neutral');
    expect(ids.at(-1)).toBe('magia-ataque');
  });

  it('solo acepta ids del catálogo', () => {
    expect(esIdVariante('magia', retratos)).toBe(true);
    expect(esIdVariante('../x', retratos)).toBe(false);
    expect(esIdVariante('desconocida', retratos)).toBe(false);
  });

  it('soloEnCombate es true únicamente en magia-ataque', () => {
    const ids = variantesDe(retratos).filter((x) => x.soloEnCombate).map((x) => x.id);
    expect(ids).toEqual(['magia-ataque']);
  });

  it('enamorado es solo para adultos y magia-ataque solo en combate', () => {
    const por = Object.fromEntries(variantesDe(retratos).map((x) => [x.id, x]));
    expect(por['enamorado']!.soloAdultos).toBe(true);
    expect(por['magia-ataque']!.soloEnCombate).toBe(true);
    expect(por['magia']!.soloEnCombate).toBe(false);
  });
});
