/** La prosa del stream, velada a trozos sin partir ni repetir un nombre (F7). */

import { describe, expect, it } from 'vitest';
import { corteSeguro, ProsaVelada } from '../src/engine/prosa-velada.js';
import { velarNombres } from '../src/engine/conocidos.js';
import type { PersonajeNombrable } from '../src/engine/nombres.js';

const orso: PersonajeNombrable = {
  id: 'orso',
  nombre: 'Orso Vainbrecht',
  alias: [],
  epiteto: 'el revisor',
  nombreEsPalabra: false,
  conocidoDesdeElInicio: false,
};
const mira: PersonajeNombrable = {
  id: 'mira',
  nombre: 'Mira Tallon',
  alias: [],
  epiteto: 'la mujer de la chaqueta de exterior',
  nombreEsPalabra: true,
  conocidoDesdeElInicio: false,
};
const ocultos = [orso, mira];
const velar = (t: string) => velarNombres(t, ocultos);

/** Pasa los trozos por la prosa velada y devuelve lo que se habría mandado, junto. */
function transmitir(trozos: string[]): string {
  const prosa = new ProsaVelada();
  let out = '';
  for (const t of trozos) out += prosa.añadir(t, velar);
  return out + prosa.vaciar(velar);
}

describe('corteSeguro', () => {
  it('no corta una palabra a medias', () => {
    expect(corteSeguro('te mira el bil')).toBe('te mira el '.length);
  });
  it('se para antes de las palabras con mayúscula y de una preposición', () => {
    expect(corteSeguro('habla con el jefe de Orso ')).toBe('habla con el jefe '.length);
  });
});

describe('ProsaVelada', () => {
  it('un nombre partido a media palabra se vela una vez', () => {
    const texto = 'Te giras. Orso Vainbrecht te mira el billete.';
    expect(transmitir(['Te giras. Or', 'so Vain', 'brecht te mira el billete.'])).toBe(velar(texto));
    expect(velar(texto)).toBe('Te giras. El revisor te mira el billete.');
  });

  it('«de » y el nombre en dos trozos se contraen igual que de una vez', () => {
    const texto = 'Es la carpeta de Orso, la de siempre.';
    expect(transmitir(['Es la carpeta de ', 'Orso', ', la de siempre.'])).toBe(velar(texto));
    expect(velar(texto)).toContain('del revisor');
  });

  it('palabra a palabra, una prosa larga sale igual que velada de una vez', () => {
    const parrafo =
      'Orso Vainbrecht se ajusta la gorra. Detrás, Mira Tallon se levanta sin prisa. ' +
      '—Me temo que es una irregularidad —dice Orso, y mira a Mira de reojo. ' +
      'Nadie contesta. El tren sigue, y la carpeta de Orso pesa más que antes.\n\n';
    const texto = parrafo.repeat(20);
    const trozos = texto.match(/\S+\s*/g)!;
    expect(transmitir(trozos)).toBe(velar(texto));
  });

  it('trozos de tamaño fijo, que cortan donde caigan, también', () => {
    const texto = 'Al fondo, Orso Vainbrecht saluda a Mira. Mira no contesta a Orso.\n\n'.repeat(10);
    const trozos: string[] = [];
    for (let i = 0; i < texto.length; i += 7) trozos.push(texto.slice(i, i + 7));
    expect(transmitir(trozos)).toBe(velar(texto));
  });
});
