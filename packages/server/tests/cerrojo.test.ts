/**
 * El cerrojo que impide que dos procesos se coman la base de datos.
 *
 * Esto existe por un incidente real: dos `npm run dev` olvidados en dos
 * terminales escribieron a la vez sobre el mismo directorio de PGlite y la
 * base quedó irrecuperable, sin error ni aviso hasta el arranque siguiente.
 *
 * La regla que estas pruebas defienden: arrancar dos veces da un mensaje
 * claro. Nunca destruye datos.
 */

import { afterEach, describe, expect, it } from 'vitest';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { BaseDeDatosOcupada, tomarCerrojo } from '../src/db/cerrojo.js';

const temporales: string[] = [];

function directorioTemporal(): string {
  const d = mkdtempSync(join(tmpdir(), 'umbral-cerrojo-'));
  temporales.push(d);
  return join(d, 'base');
}

afterEach(() => {
  while (temporales.length) {
    const d = temporales.pop();
    if (d) rmSync(d, { recursive: true, force: true });
  }
});

describe('cerrojo de la base de datos', () => {
  it('lo toma y deja el fichero con el pid del proceso', () => {
    const ruta = directorioTemporal();
    const cerrojo = tomarCerrojo(ruta);

    expect(existsSync(cerrojo.ruta)).toBe(true);
    expect(readFileSync(cerrojo.ruta, 'utf8').trim()).toBe(String(process.pid));

    cerrojo.soltar();
  });

  it('al soltarlo desaparece el fichero', () => {
    const ruta = directorioTemporal();
    const cerrojo = tomarCerrojo(ruta);
    cerrojo.soltar();
    expect(existsSync(cerrojo.ruta)).toBe(false);
  });

  // LA prueba. Si esto deja de cumplirse, se pueden volver a perder partidas.
  it('rechaza un segundo intento mientras el dueño siga vivo', () => {
    const ruta = directorioTemporal();
    const primero = tomarCerrojo(ruta);

    // El dueño registrado es este mismo proceso, que evidentemente sigue vivo.
    expect(() => tomarCerrojo(ruta)).toThrow(BaseDeDatosOcupada);

    primero.soltar();
  });

  it('el mensaje de rechazo explica qué hacer', () => {
    const ruta = directorioTemporal();
    const primero = tomarCerrojo(ruta);

    try {
      tomarCerrojo(ruta);
      expect.unreachable('debería haber lanzado');
    } catch (error) {
      expect(error).toBeInstanceOf(BaseDeDatosOcupada);
      const mensaje = (error as Error).message;
      expect(mensaje).toMatch(/Ya hay otro Umbral/);
      expect(mensaje).toMatch(/corrompen/);
      expect(mensaje).toMatch(/Cierra el otro/);
      expect(mensaje).toContain(primero.ruta);
    }

    primero.soltar();
  });

  // Un corte de luz o un Ctrl+C brusco no puede dejar la aplicación inservible.
  it('se apropia de un cerrojo huérfano de un proceso que ya no existe', () => {
    const ruta = directorioTemporal();
    const primero = tomarCerrojo(ruta);
    const ficheroCerrojo = primero.ruta;

    // Simulamos el rastro de un proceso muerto: un pid que no existe.
    writeFileSync(ficheroCerrojo, '999999999');

    const segundo = tomarCerrojo(ruta);
    expect(readFileSync(segundo.ruta, 'utf8').trim()).toBe(String(process.pid));

    segundo.soltar();
  });

  it('un cerrojo con contenido ilegible no bloquea para siempre', () => {
    const ruta = directorioTemporal();
    const primero = tomarCerrojo(ruta);
    writeFileSync(primero.ruta, 'esto no es un pid');

    const segundo = tomarCerrojo(ruta);
    expect(existsSync(segundo.ruta)).toBe(true);
    segundo.soltar();
  });

  it('soltar no borra un cerrojo que ya es de otro', () => {
    const ruta = directorioTemporal();
    const cerrojo = tomarCerrojo(ruta);

    // Otro proceso se hizo con él mientras tanto.
    writeFileSync(cerrojo.ruta, '424242');
    cerrojo.soltar();

    expect(existsSync(cerrojo.ruta)).toBe(true);
    expect(readFileSync(cerrojo.ruta, 'utf8').trim()).toBe('424242');
  });
});
