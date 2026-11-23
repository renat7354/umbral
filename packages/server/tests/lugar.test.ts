/** Dos nombres de lugar son el mismo aunque cambien artículo, mayúsculas o tildes. */

import { describe, expect, it } from 'vitest';
import { mismoLugar } from '../src/engine/lugar.js';

describe('mismoLugar', () => {
  it('ignora artículo inicial y mayúsculas', () => {
    expect(mismoLugar('Cocinas del palacio', 'las cocinas del Palacio')).toBe(true);
  });

  it('ignora tildes y espacios de más', () => {
    expect(mismoLugar('La Capilla  alta', 'capilla alta')).toBe(true);
    expect(mismoLugar('Sótano', 'el sotano')).toBe(true);
  });

  it('distingue lugares distintos', () => {
    expect(mismoLugar('Cocinas', 'Capilla alta')).toBe(false);
  });

  it('un lugar vacío no coincide con nada', () => {
    expect(mismoLugar('', 'Pasillo')).toBe(false);
    expect(mismoLugar('', '')).toBe(false);
  });
});
