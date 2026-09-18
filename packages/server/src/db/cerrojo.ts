/**
 * Cerrojo de instancia única.
 *
 * PGlite es un Postgres embebido y **no se protege solo**: si dos procesos
 * abren el mismo directorio de datos, los dos escriben a la vez y la base se
 * corrompe de forma irrecuperable. No hay aviso, no hay error: simplemente,
 * la siguiente vez ya no abre.
 *
 * Pasó de verdad. Dos `npm run dev` olvidados en dos terminales distintas se
 * comieron una partida entera. Arrancar dos veces tiene que dar un mensaje
 * claro, no destruir datos.
 */

import { existsSync, mkdirSync, openSync, readFileSync, unlinkSync, writeSync, closeSync } from 'node:fs';
import { dirname } from 'node:path';

export class BaseDeDatosOcupada extends Error {
  constructor(readonly pid: number) {
    super(
      `Ya hay otro Umbral usando esta base de datos (proceso ${pid}).\n\n` +
        '  Dos procesos sobre el mismo directorio corrompen la base de datos, así\n' +
        '  que este no va a arrancar. Cierra el otro y vuelve a intentarlo.\n\n' +
        '  Si estás seguro de que ese proceso ya no existe, borra el fichero de\n' +
        '  cerrojo que se indica arriba y arranca de nuevo.',
    );
    this.name = 'BaseDeDatosOcupada';
  }
}

function sigueVivo(pid: number): boolean {
  try {
    // La señal 0 no hace nada: solo comprueba que el proceso existe y que
    // tenemos permiso sobre él. Funciona igual en Windows.
    process.kill(pid, 0);
    return true;
  } catch (error) {
    // EPERM significa que existe pero es de otro usuario: sigue vivo.
    return (error as NodeJS.ErrnoException).code === 'EPERM';
  }
}

export interface Cerrojo {
  ruta: string;
  soltar(): void;
}

/**
 * Toma el cerrojo del directorio de datos, o explica quién lo tiene.
 *
 * La creación es atómica (`wx` falla si el fichero ya existe), así que dos
 * arranques simultáneos no pueden ganar los dos.
 */
export function tomarCerrojo(rutaDatos: string): Cerrojo {
  const ruta = `${rutaDatos}.cerrojo`;
  mkdirSync(dirname(ruta), { recursive: true });

  for (let intento = 0; intento < 2; intento++) {
    try {
      const descriptor = openSync(ruta, 'wx');
      writeSync(descriptor, String(process.pid));
      closeSync(descriptor);

      const soltar = () => {
        try {
          // Solo se borra si sigue siendo nuestro: si otro proceso lo tomó
          // después, borrarlo sería peor que dejarlo.
          if (existsSync(ruta) && readFileSync(ruta, 'utf8').trim() === String(process.pid)) {
            unlinkSync(ruta);
          }
        } catch {
          /* al salir ya no se puede hacer nada útil con el error */
        }
      };

      process.once('exit', soltar);
      for (const senal of ['SIGINT', 'SIGTERM', 'SIGHUP'] as const) {
        process.once(senal, () => {
          soltar();
          process.exit(0);
        });
      }

      return { ruta, soltar };
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;

      const duenoCrudo = (() => {
        try {
          return readFileSync(ruta, 'utf8').trim();
        } catch {
          return '';
        }
      })();
      const dueno = Number(duenoCrudo);

      if (Number.isFinite(dueno) && dueno > 0 && sigueVivo(dueno)) {
        const ocupada = new BaseDeDatosOcupada(dueno);
        ocupada.message += `\n\n  Cerrojo: ${ruta}`;
        throw ocupada;
      }

      // El dueño ya no existe: cerrojo huérfano de un cierre brusco. Se retira
      // y se reintenta una vez.
      try {
        unlinkSync(ruta);
      } catch {
        /* otro proceso se nos adelantó; el siguiente intento lo dirá */
      }
    }
  }

  throw new Error(`No se pudo tomar el cerrojo de la base de datos en ${ruta}`);
}
