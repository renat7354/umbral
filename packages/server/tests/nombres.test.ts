/** Buscar nombres con posiciones y saber si se dijeron dentro de una réplica (F7). */

import { describe, expect, it } from 'vitest';
import {
  inicioDeFrase,
  nombreEnReplica,
  segmentosDeReplica,
  tramosDeNombres,
  type PersonajeNombrable,
} from '../src/engine/nombres.js';

const ysolde: PersonajeNombrable = {
  id: 'ysolde',
  nombre: 'Ysolde Marr',
  alias: ['la archimaga'],
  epiteto: 'la archimaga',
  nombreEsPalabra: false,
  conocidoDesdeElInicio: false,
};
const mira: PersonajeNombrable = {
  id: 'mira',
  nombre: 'Mira Tallon',
  alias: [],
  epiteto: 'la mujer del abrigo gris',
  nombreEsPalabra: true,
  conocidoDesdeElInicio: false,
};
const allmight: PersonajeNombrable = {
  id: 'allmight',
  nombre: 'Toshinori Yagi',
  alias: ['All Might'],
  epiteto: 'el profesor del traje de rayas',
  nombreEsPalabra: false,
  conocidoDesdeElInicio: false,
};

describe('tramosDeNombres', () => {
  it('encuentra el nombre completo, el de pila y los alias que son nombres, con sus posiciones', () => {
    const texto = 'Ysolde Marr te mira. Luego Ysolde sonríe y All Might tose.';
    const t = tramosDeNombres(texto, [ysolde, allmight]);
    expect(t.map((x) => texto.slice(x.inicio, x.fin))).toEqual(['Ysolde Marr', 'Ysolde', 'All Might']);
  });

  it('no toma un alias epíteto como nombre', () => {
    expect(tramosDeNombres('La archimaga calla.', [ysolde])).toEqual([]);
  });

  it('un nombre que es palabra solo cuenta con mayúscula y fuera del inicio de frase', () => {
    expect(tramosDeNombres('Mira, ahí viene. Te mira.', [mira])).toEqual([]);
    const texto = 'Saludas a Mira Tallon y luego a Mira.';
    expect(tramosDeNombres(texto, [mira]).map((x) => texto.slice(x.inicio, x.fin))).toEqual([
      'Mira Tallon',
      'Mira',
    ]);
  });

  it('solo la forma igual al id es palabra común: las demás se buscan siempre, también a principio de frase', () => {
    const sero: PersonajeNombrable = {
      id: 'sero',
      nombre: 'Hanta Sero',
      alias: [],
      epiteto: 'el chico de los codos',
      nombreEsPalabra: true,
      conocidoDesdeElInicio: false,
    };
    const texto = 'Hanta dice que sí. Hanta Sero calla. Sero, ven.';
    expect(tramosDeNombres(texto, [sero]).map((x) => texto.slice(x.inicio, x.fin))).toEqual(['Hanta', 'Hanta Sero']);
    // «Mira Tallon» a principio de frase es el nombre entero: se vela.
    const t2 = 'Mira Tallon subió. Mira, ahí viene.';
    expect(tramosDeNombres(t2, [mira]).map((x) => t2.slice(x.inicio, x.fin))).toEqual(['Mira Tallon']);
  });
});

describe('el apellido suelto', () => {
  const base = { alias: [], epiteto: 'x', nombreEsPalabra: false, conocidoDesdeElInicio: false };
  const hallados = (texto: string, nombre: string, alias: string[] = []) =>
    tramosDeNombres(texto, [{ id: 'p', nombre, ...base, alias }]).map((x) => texto.slice(x.inicio, x.fin));

  it('«Midoriya» suelto es una forma de «Izuku Midoriya»', () => {
    expect(hallados('Midoriya te mira.', 'Izuku Midoriya')).toEqual(['Midoriya']);
  });

  it('tras un título, la palabra siguiente es una forma', () => {
    expect(hallados('Bosc llega.', 'Doctor Bosc')).toEqual(['Bosc']);
    expect(hallados('Pell calla.', 'El señor Pell')).toEqual(['Pell']);
  });

  it('con paréntesis, solo cuenta el nombre de fuera', () => {
    expect(hallados('Yagi tose.', 'Toshinori Yagi (All Might)')).toEqual(['Yagi']);
    expect(hallados('Might tose.', 'Toshinori Yagi (All Might)')).toEqual([]);
  });

  it('un nombre que es descripción («El …») no aporta nada suelto', () => {
    expect(hallados('Sombra calla.', 'El Hombre Sin Sombra')).toEqual([]);
    expect(hallados('Vuelve la sombra.', 'El Hombre Sin Sombra')).toEqual([]);
    expect(hallados('Llega El Afinador.', 'El Afinador')).toEqual(['El Afinador']);
  });
});

describe('inicioDeFrase', () => {
  it('reconoce el inicio de texto, de frase, de párrafo y de réplica', () => {
    const t = 'Hola. Adiós\n—Ven';
    expect(inicioDeFrase(t, 0)).toBe(true);
    expect(inicioDeFrase(t, 6)).toBe(true);
    expect(inicioDeFrase(t, 13)).toBe(true);
    expect(inicioDeFrase('dijo Ysolde', 5)).toBe(false);
    expect(inicioDeFrase('Dijo: Ysolde', 6)).toBe(false); // tras dos puntos no se pone mayúscula
    expect(inicioDeFrase('Dijo “Ysolde', 6)).toBe(true); // comilla tipográfica de apertura
  });
});

describe('segmentosDeReplica', () => {
  it('separa lo que dice el personaje del inciso del narrador', () => {
    const p = '—Gracias, Ysolde —dice el guardia—. Ahora vete.';
    expect(segmentosDeReplica(p).map((s) => p.slice(s.inicio, s.fin).trim())).toEqual([
      'Gracias, Ysolde',
      '. Ahora vete.',
    ]);
  });

  it('incluye lo que va entre comillas angulares', () => {
    const p = 'Lees en la puerta: «Aquí vive Ysolde».';
    expect(segmentosDeReplica(p).map((s) => p.slice(s.inicio, s.fin))).toEqual(['Aquí vive Ysolde']);
  });

  it('un párrafo de narración no tiene réplicas', () => {
    expect(segmentosDeReplica('Ysolde te mira.')).toEqual([]);
  });
});

describe('nombreEnReplica', () => {
  it('el nombre dicho dentro de una réplica cuenta', () => {
    expect(nombreEnReplica('El guardia se aparta.\n—Gracias, Ysolde —dice.', ysolde)).toBe(true);
  });

  it('el nombre en el inciso o en la narración no cuenta', () => {
    expect(nombreEnReplica('—Pasa —dice Ysolde.', ysolde)).toBe(false);
    expect(nombreEnReplica('Ysolde te cierra el paso.', ysolde)).toBe(false);
  });
});

describe('el coste de buscar nombres', () => {
  it('velar ~3.400 caracteres con 31 ocultos de U.A. tarda menos de 50 ms', async () => {
    const { readFileSync } = await import('node:fs');
    const { nombrableDe } = await import('../src/db/repos/conocidos.js');
    const { velarNombres } = await import('../src/engine/conocidos.js');
    const crudos = JSON.parse(
      readFileSync(new URL('../../../worlds/ua-el-asiento-vacio/personajes.json', import.meta.url), 'utf8'),
    ) as { id: string; nombre: string; fijos: Parameters<typeof nombrableDe>[2] }[];
    // El JSON del mundo no trae todos los campos: el cargador los rellena; aquí basta con los alias.
    const ocultos = crudos.map((p) => nombrableDe(p.id, p.nombre, { ...p.fijos, alias: p.fijos.alias ?? [] }));
    expect(ocultos.length).toBeGreaterThanOrEqual(30);
    const frase = 'Aizawa te mira desde la puerta y Shinso baja la vista. —Siéntate —dice el profesor. ';
    const texto = frase.repeat(Math.ceil(3400 / frase.length)).slice(0, 3400);
    velarNombres(texto, ocultos); // calienta
    const inicio = performance.now();
    velarNombres(texto, ocultos);
    const ms = performance.now() - inicio;
    expect(ms).toBeLessThan(50);
  });

  it('velarJson calcula el índice de formas una vez por velado, no una por cadena', async () => {
    const { readFileSync } = await import('node:fs');
    const { nombrableDe } = await import('../src/db/repos/conocidos.js');
    const { velarJson } = await import('../src/engine/conocidos.js');
    const nombres = await import('../src/engine/nombres.js');
    const crudos = JSON.parse(
      readFileSync(new URL('../../../worlds/ua-el-asiento-vacio/personajes.json', import.meta.url), 'utf8'),
    ) as { id: string; nombre: string; fijos: Parameters<typeof nombrableDe>[2] }[];
    const ocultos = crudos.map((p) => nombrableDe(p.id, p.nombre, { ...p.fijos, alias: p.fijos.alias ?? [] }));
    const cuerpo = { hechos: Array.from({ length: 300 }, (_, i) => ({ texto: `Aizawa calla ${i}.`, cita: 'Shinso mira.' })) };
    const antes = nombres.contadorDeIndices();
    const velado = velarJson(cuerpo, ocultos, 'h1');
    expect(nombres.contadorDeIndices() - antes).toBe(1);
    expect(velado.hechos[0]!.texto).not.toContain('Aizawa');
  });
});
