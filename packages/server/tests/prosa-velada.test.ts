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
    expect(corteSeguro('te mira el bil')).toBe('te mira '.length); // «el» también se retiene: puede ir delante de un nombre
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

describe('títulos y artículos del tren', () => {
  it('cortando «Hablas con el señor Pell y con el doctor Bosc.» en cualquier sitio, sale lo mismo que de una vez', async () => {
    const { readFileSync } = await import('node:fs');
    const { nombrableDe } = await import('../src/db/repos/conocidos.js');
    const crudos = JSON.parse(
      readFileSync(new URL('../../../worlds/el-ultimo-tren/personajes.json', import.meta.url), 'utf8'),
    ) as { id: string; nombre: string; fijos: Parameters<typeof nombrableDe>[2] }[];
    const delTren = crudos.map((p) => nombrableDe(p.id, p.nombre, { ...p.fijos, alias: p.fijos.alias ?? [] }));
    const velarTren = (t: string) => velarNombres(t, delTren);
    const texto = 'Hablas con el señor Pell y con el doctor Bosc.';
    const entero = velarTren(texto);
    expect(entero).not.toMatch(/Pell|Bosc/);
    for (let i = 1; i < texto.length; i++) {
      const prosa = new ProsaVelada();
      const out = prosa.añadir(texto.slice(0, i), velarTren) + prosa.añadir(texto.slice(i), velarTren) + prosa.vaciar(velarTren);
      expect(out, `corte en ${i}`).toBe(entero);
    }
    // Y palabra a palabra.
    const prosa = new ProsaVelada();
    let out = '';
    for (const t of texto.match(/\S+\s*/g)!) out += prosa.añadir(t, velarTren);
    expect(out + prosa.vaciar(velarTren)).toBe(entero);
  });

  it('corteSeguro se para antes de un título o un artículo', () => {
    expect(corteSeguro('hablas con el señor ')).toBe('hablas con '.length);
    expect(corteSeguro('y con el doctor ')).toBe('y con '.length);
  });
});

describe('contexto de blancos', () => {
  it('si los 40 caracteres anteriores son blancos, el contexto empieza en la palabra de antes', () => {
    const texto = `la puerta se cierra${' '.repeat(60)}de Orso sale un suspiro.`;
    const corte = texto.indexOf('de Orso');
    const prosa = new ProsaVelada();
    const out = prosa.añadir(texto.slice(0, corte), velar) + prosa.añadir(texto.slice(corte), velar) + prosa.vaciar(velar);
    expect(out).toBe(velar(texto));
    expect(out).toContain('del revisor sale');
  });
});
