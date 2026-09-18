/**
 * Node no mira el almacén de certificados del sistema.
 *
 * En cualquier máquina con antivirus que inspeccione HTTPS o detrás de un
 * proxy corporativo, eso rompe TODAS las llamadas a la API con un
 * "unable to verify the first certificate" que no dice nada sobre la causa —y
 * que aquí llegaba al jugador como un "Error de la API: Connection error".
 *
 * Detalle que costó una vuelta: Node **normaliza el PEM** al guardar los
 * certificados, así que comparar cadenas antes y después no funciona, y el
 * recuento de vuelta es menor que el de la unión porque deduplica. Estas
 * pruebas comprueban propiedades, no igualdad de texto.
 */

import { describe, expect, it } from 'vitest';
import tls from 'node:tls';
import { confiarEnCertificadosDelSistema } from '../src/util/certificados.js';

describe('certificados del sistema', () => {
  it('se aplica y encuentra certificados del sistema operativo', () => {
    const resultado = confiarEnCertificadosDelSistema();
    expect(resultado.aplicado).toBe(true);
    expect(resultado.delSistema).toBeGreaterThan(0);
  });

  // Lo que de verdad importa: esto no puede dejar la máquina con menos
  // confianza de la que tenía. Restar raíces rompería conexiones que antes
  // funcionaban, y sería un fallo mucho peor que el que viene a arreglar.
  it('nunca reduce el conjunto de confianza por debajo del del sistema', () => {
    confiarEnCertificadosDelSistema();
    const resultantes = tls.getCACertificates('default').length;
    const delSistema = tls.getCACertificates('system').length;
    const delPaquete = tls.getCACertificates('bundled').length;

    expect(resultantes).toBeGreaterThanOrEqual(delSistema);
    expect(resultantes).toBeGreaterThanOrEqual(delPaquete);
  });

  it('es idempotente: llamarla dos veces no cambia nada', () => {
    confiarEnCertificadosDelSistema();
    const primera = tls.getCACertificates('default').length;
    confiarEnCertificadosDelSistema();
    expect(tls.getCACertificates('default').length).toBe(primera);
  });

  it('describe lo que hizo, para que el diagnóstico pueda enseñarlo', () => {
    const resultado = confiarEnCertificadosDelSistema();
    expect(resultado.detalle).toMatch(/certificados de confianza/);
    expect(resultado.detalle).toMatch(/del sistema/);
  });
});
