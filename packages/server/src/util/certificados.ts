/**
 * Confiar también en los certificados del sistema operativo.
 *
 * Node trae su propia lista de autoridades certificadoras y NO mira la del
 * sistema. En cualquier máquina con antivirus que inspeccione HTTPS (Kaspersky,
 * ESET, Avast, Bitdefender...) o detrás de un proxy corporativo, el tráfico va
 * firmado por un certificado raíz que está instalado en Windows o macOS pero
 * que Node desconoce. El resultado es:
 *
 *     unable to verify the first certificate
 *
 * ...que no dice absolutamente nada sobre la causa real, y que en esta
 * aplicación se manifestaba como un críptico "Error de la API: Connection
 * error" justo al intentar jugar el primer turno de verdad.
 *
 * Es lo mismo que hace el flag `--use-system-ca`, pero sin depender de que
 * alguien se acuerde de ponerlo al arrancar.
 */

import tls from 'node:tls';

export interface ResultadoCertificados {
  aplicado: boolean;
  delSistema: number;
  detalle: string;
}

export function confiarEnCertificadosDelSistema(): ResultadoCertificados {
  // Disponibles a partir de Node 22.15 / 24. En versiones anteriores queda la
  // salida de emergencia de NODE_OPTIONS=--use-system-ca.
  if (
    typeof tls.getCACertificates !== 'function' ||
    typeof tls.setDefaultCACertificates !== 'function'
  ) {
    return {
      aplicado: false,
      delSistema: 0,
      detalle: 'esta versión de Node no permite leer los certificados del sistema',
    };
  }

  try {
    const delSistema = tls.getCACertificates('system');

    // Se parte de los que YA están activos, no de los que Node trae de fábrica.
    // Esa lista incluye los de fábrica y también lo que haya añadido
    // NODE_EXTRA_CA_CERTS —que es justo como algunos antivirus se instalan—,
    // así que partir de ella garantiza que esto solo pueda sumar confianza,
    // nunca restarla.
    const activos = tls.getCACertificates('default');
    const todos = [...new Set([...activos, ...delSistema])];
    tls.setDefaultCACertificates(todos);

    // Node normaliza el PEM al guardarlos, así que el recuento de vuelta no
    // coincide con el de la unión: se informa del real.
    const resultantes = tls.getCACertificates('default').length;

    return {
      aplicado: true,
      delSistema: delSistema.length,
      detalle: `${resultantes} certificados de confianza (${delSistema.length} del sistema)`,
    };
  } catch (error) {
    // Nunca impedir el arranque por esto: si falla, se sigue con los de Node y
    // como mucho vuelve el error de certificado, que ya sabemos diagnosticar.
    return {
      aplicado: false,
      delSistema: 0,
      detalle: error instanceof Error ? error.message : 'error desconocido',
    };
  }
}
