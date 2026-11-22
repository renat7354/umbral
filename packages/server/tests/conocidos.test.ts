/** El velado de nombres, los alias opacos y las marcas (F7). Puras. */

import { describe, expect, it } from 'vitest';
import {
  aliasOpaco,
  epitetosANombres,
  nombreVisible,
  ocultosDe,
  resolverMarcas,
  resolverMarcasEn,
  velarJson,
  velarNombres,
} from '../src/engine/conocidos.js';
import type { PersonajeNombrable } from '../src/engine/nombres.js';

const p = (id: string, nombre: string, epiteto: string, extra: Partial<PersonajeNombrable> = {}): PersonajeNombrable => ({
  id,
  nombre,
  alias: [],
  epiteto,
  nombreEsPalabra: false,
  conocidoDesdeElInicio: false,
  ...extra,
});
const orso = p('orso', 'Orso Vainbrecht', 'el revisor del chaleco gris');
const ysolde = p('ysolde', 'Ysolde Marr', 'la archimaga', { alias: ['la archimaga'] });

describe('velarNombres', () => {
  it('cambia el nombre por el epíteto, con mayúscula a principio de frase', () => {
    expect(velarNombres('Orso te pide el billete.', [orso])).toBe('El revisor del chaleco gris te pide el billete.');
    expect(velarNombres('Le das el billete a Orso.', [orso])).toBe('Le das el billete al revisor del chaleco gris.');
    expect(velarNombres('La mano de Orso tiembla.', [orso])).toBe(
      'La mano del revisor del chaleco gris tiembla.',
    );
  });

  it('no toca las marcas {p:id} ni a quien no está oculto', () => {
    expect(velarNombres('{p:orso} habla con Ysolde.', [orso])).toBe('{p:orso} habla con Ysolde.');
  });

  it('vela el nombre de pila y el completo', () => {
    expect(velarNombres('Ysolde Marr llega. Ysolde calla.', [ysolde])).toBe('La archimaga llega. La archimaga calla.');
  });
});

describe('conocidos y nombre visible', () => {
  it('un conocido o un conocido desde el inicio se ve con su nombre; el resto, con el epíteto', () => {
    const viejo = p('viejo', 'Pell', 'el señor del bastón', { conocidoDesdeElInicio: true });
    const conocidos = new Set(['ysolde']);
    expect(nombreVisible(ysolde, conocidos)).toBe('Ysolde Marr');
    expect(nombreVisible(orso, conocidos)).toBe('el revisor del chaleco gris');
    expect(nombreVisible(viejo, conocidos)).toBe('Pell');
    expect(ocultosDe([ysolde, orso, viejo], conocidos).map((x) => x.id)).toEqual(['orso']);
  });
});

describe('alias opaco', () => {
  it('es estable, distinto por historia y no contiene el id', () => {
    const a = aliasOpaco('ysolde', 'h1');
    expect(a).toMatch(/^px-[0-9a-f]{6}$/);
    expect(aliasOpaco('ysolde', 'h1')).toBe(a);
    expect(aliasOpaco('ysolde', 'h2')).not.toBe(a);
  });
});

describe('marcas', () => {
  it('resuelve {p:id} al nombre canónico, y una marca desconocida a «alguien»', () => {
    expect(resolverMarcas('{p:orso} pidió el billete a {p:nadie}.', [orso])).toBe(
      'Orso Vainbrecht pidió el billete a alguien.',
    );
  });

  it('resuelve las marcas en todo un objeto', () => {
    expect(resolverMarcasEn({ hechos: [{ texto: '{p:orso} llega', n: 1 }] }, [orso])).toEqual({
      hechos: [{ texto: 'Orso Vainbrecht llega', n: 1 }],
    });
  });

  it('vuelve un texto con epítetos a nombres, con las contracciones', () => {
    expect(epitetosANombres('El revisor del chaleco gris pidió el billete al revisor del chaleco gris.', [orso])).toBe(
      'Orso Vainbrecht pidió el billete a Orso Vainbrecht.',
    );
  });
});

describe('velarJson', () => {
  it('vela los campos de texto de la lista blanca y cambia los ids exactos por su alias', () => {
    const cuerpo = {
      prosa: 'Orso entra.',
      motivo: 'Orso quiere el billete',
      personajeId: 'orso',
      presentes: ['orso', 'ysolde'],
      otraCosa: 'Orso',
      url: '/api/historias/h1/personajes/orso',
    };
    const velado = velarJson(cuerpo, [orso], 'h1');
    expect(velado.prosa).toBe('El revisor del chaleco gris entra.');
    expect(velado.motivo).toBe('El revisor del chaleco gris quiere el billete');
    expect(velado.personajeId).toBe(aliasOpaco('orso', 'h1'));
    expect(velado.presentes).toEqual([aliasOpaco('orso', 'h1'), 'ysolde']);
    expect(velado.otraCosa).toBe('Orso'); // no es un id exacto ni un campo de texto
    expect(velado.url).toBe('/api/historias/h1/personajes/orso'); // las URL no se tocan
  });
});
