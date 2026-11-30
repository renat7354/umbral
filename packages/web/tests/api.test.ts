/**
 * El cliente de la API, y sobre todo qué dice cuando no hay nadie al otro lado.
 *
 * Esto existe por un fallo concreto: el motor murió a mitad de partida y el
 * lector se quedó "sin cargar", con un `Failed to fetch` en inglés que no le
 * dice a nadie qué hacer. Un servidor caído es el estado de error más probable
 * de esta aplicación —se arranca a mano, en un portátil— y merece un mensaje
 * propio, no el que le toque por defecto al navegador.
 */

import { afterEach, describe, expect, it, vi } from 'vitest';
import { ErrorApi, SIN_SERVIDOR, api, jugarTurno } from '../src/lib/api.js';
import { lineaDelMotor } from '../src/lib/eventos.js';
import type { TurnoDelJugador } from '@umbral/shared';

afterEach(() => {
  vi.unstubAllGlobals();
});

/** Un `fetch` que falla como falla de verdad cuando no hay servidor. */
function fetchCaido() {
  return vi.fn(() => Promise.reject(new TypeError('Failed to fetch')));
}

function fetchQueResponde(estado: number, cuerpo: unknown) {
  return vi.fn(() =>
    Promise.resolve(
      new Response(JSON.stringify(cuerpo), {
        status: estado,
        headers: { 'content-type': 'application/json' },
      }),
    ),
  );
}

describe('cuando no hay servidor', () => {
  it('una petición normal lo dice en castellano y con código propio', async () => {
    vi.stubGlobal('fetch', fetchCaido());

    const error = await api.historias().catch((e: unknown) => e);

    expect(error).toBeInstanceOf(ErrorApi);
    expect((error as ErrorApi).codigo).toBe(SIN_SERVIDOR);
    expect((error as ErrorApi).message).toMatch(/servidor/i);
    // Nada de jerga del navegador: el mensaje se le enseña al jugador.
    expect((error as ErrorApi).message).not.toMatch(/fetch/i);
  });

  it('jugar un turno falla igual de claro', async () => {
    vi.stubGlobal('fetch', fetchCaido());

    const consumir = async () => {
      for await (const _ of jugarTurno('/api/historias/x/turnos', {})) void _;
    };
    const error = await consumir().catch((e: unknown) => e);

    expect(error).toBeInstanceOf(ErrorApi);
    expect((error as ErrorApi).codigo).toBe(SIN_SERVIDOR);
    expect((error as ErrorApi).message).toMatch(/servidor/i);
  });
});

describe('cuando el motor está muerto detrás del proxy', () => {
  /*
   * En desarrollo la web la sirve Vite, que hace de proxy hacia el motor. Con
   * el motor caído, Vite NO falla la conexión: responde 502 con el cuerpo
   * vacío. Así que un fetch que "funciona" puede significar exactamente lo
   * mismo que uno que no conecta, y el lector tiene que tratarlo igual.
   *
   * Esto lo descubrí reproduciendo el fallo: mi primer arreglo solo cubría el
   * rechazo de red y en desarrollo no se activaba nunca.
   */
  for (const estado of [502, 503, 504]) {
    it(`un ${estado} del proxy se lee como "no hay servidor"`, async () => {
      vi.stubGlobal(
        'fetch',
        vi.fn(() => Promise.resolve(new Response('', { status: estado }))),
      );

      const error = await api.historias().catch((e: unknown) => e);

      expect(error).toBeInstanceOf(ErrorApi);
      expect((error as ErrorApi).codigo).toBe(SIN_SERVIDOR);
      expect((error as ErrorApi).message).toMatch(/servidor/i);
    });
  }

  it('jugar un turno contra un 502 dice lo mismo', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.resolve(new Response('', { status: 502 }))),
    );

    const consumir = async () => {
      for await (const _ of jugarTurno('/api/historias/x/turnos', {})) void _;
    };
    const error = await consumir().catch((e: unknown) => e);

    expect((error as ErrorApi).codigo).toBe(SIN_SERVIDOR);
    expect((error as ErrorApi).message).toMatch(/servidor/i);
  });

  it('un 500 del propio motor NO es "no hay servidor"', async () => {
    // El motor contestó: está vivo y algo se le rompió dentro. Enseñar
    // "arranca el servidor" mandaría a mirar al sitio equivocado.
    vi.stubGlobal('fetch', fetchQueResponde(500, { error: 'Algo reventó dentro' }));

    const error = await api.historias().catch((e: unknown) => e);

    expect((error as ErrorApi).codigo).toBe(500);
    expect((error as ErrorApi).message).toBe('Algo reventó dentro');
  });
});

describe('cuando el servidor sí contesta', () => {
  it('un error suyo conserva su código y su mensaje', async () => {
    vi.stubGlobal('fetch', fetchQueResponde(404, { error: 'No existe esa historia' }));

    const error = await api.historia('x').catch((e: unknown) => e);

    expect(error).toBeInstanceOf(ErrorApi);
    expect((error as ErrorApi).codigo).toBe(404);
    expect((error as ErrorApi).message).toBe('No existe esa historia');
  });

  it('una respuesta correcta se devuelve tal cual', async () => {
    vi.stubGlobal('fetch', fetchQueResponde(200, [{ id: 'hist_1' }]));
    await expect(api.historias()).resolves.toEqual([{ id: 'hist_1' }]);
  });
});

describe('crear una historia', () => {
  it('manda la respuesta a «¿Tu personaje es mayor de edad?»', async () => {
    const simulado = fetchQueResponde(201, { id: 'h1' });
    vi.stubGlobal('fetch', simulado);
    await api.crearHistoria({
      mundoId: 'el-ultimo-tren', nombreJugador: 'Ingrid', descripcionJugador: 'Un abrigo que no es suyo.',
      protagonistaAdulto: true,
    });
    const [, init] = simulado.mock.calls[0] as unknown as [string, RequestInit];
    expect(JSON.parse(init.body as string)).toMatchObject({ protagonistaAdulto: true });
  });
});

describe('la línea del motor (F9)', () => {
  const turnoCon = (tirada: unknown) =>
    ({ decisionDirector: tirada === undefined ? null : { tirada } }) as unknown as TurnoDelJugador;

  it('sale de la tirada guardada al recargar', () => {
    expect(lineaDelMotor(turnoCon({ clave: 'x', resultado: 'fallo', coste: null, lineaMotor: 'No lo consigues.' }))).toBe(
      'No lo consigues.',
    );
  });

  it('en modo medida (sin línea, sin tirada o sin decisión) no hay nada que pintar', () => {
    expect(lineaDelMotor(turnoCon({ clave: 'x', resultado: 'exito', coste: null, lineaMotor: null }))).toBeNull();
    expect(lineaDelMotor(turnoCon({ clave: 'x', resultado: 'exito', coste: null, lineaMotor: '  ' }))).toBeNull();
    expect(lineaDelMotor(turnoCon(null))).toBeNull();
    expect(lineaDelMotor(turnoCon(undefined))).toBeNull();
  });

  it('el evento aviso_motor llega por el stream con su texto', async () => {
    const sse = 'data: {"tipo":"aviso_motor","texto":"No lo consigues."}\n\n';
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(new Response(sse, { status: 200 }))));
    const vistos: unknown[] = [];
    for await (const e of jugarTurno('/api/historias/x/turnos', {})) vistos.push(e);
    expect(vistos).toEqual([{ tipo: 'aviso_motor', texto: 'No lo consigues.' }]);
  });
});

describe('el coste', () => {
  it('pide /api/coste con credenciales y devuelve el cuerpo', async () => {
    const resumen = { hoyUsd: 2.03, mesUsd: 10.13, porPaso: [] };
    const f = fetchQueResponde(200, resumen);
    vi.stubGlobal('fetch', f);

    const r = await api.coste();

    expect(r).toEqual(resumen);
    const [ruta, opciones] = (f.mock.calls[0] as unknown) as [string, RequestInit];
    expect(ruta).toBe('/api/coste?ultimosTurnos=1');
    expect(opciones.credentials).toBe('include');
  });
});
