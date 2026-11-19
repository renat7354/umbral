/**
 * Cuánto ocupa el contexto del Director en cada mundo.
 *
 * La reseña de TODOS los personajes viaja en cada turno. Es la decisión que
 * hace que el motor no olvide a nadie, y es también la que puede disparar la
 * factura si un mundo crece sin control. Estas pruebas ponen un techo
 * explícito, para que crecer de doce a treinta personajes sea una decisión y
 * no un descubrimiento a fin de mes.
 *
 * El reparto entre bloque cacheado y volátil importa tanto como el tamaño: lo
 * estable se sirve desde la caché y cuesta una fracción; lo volátil se paga
 * entero en cada turno.
 */

import { describe, expect, it } from 'vitest';
import { readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { crearDbDePrueba } from '../src/db/client.js';
import { migrar } from '../src/db/migrate.js';
import { DIRECTORIO_MUNDOS, guardarMundoEnDb, leerMundoDeDisco } from '../src/worlds/loader.js';
import { crearHistoria } from '../src/db/repos/historia.js';
import { abrirHistoria } from '../src/engine/turno.js';
import { montarEntradaDirector } from '../src/engine/precarga.js';
import {
  bloqueEstableDirector,
  mensajeVolatilDirector,
} from '../src/engine/prompts/director.js';

/** Aproximación suficiente para vigilar un techo: ~3,6 caracteres por token en español. */
const enTokens = (texto: string) => Math.round(texto.length / 3.6);

const carpetas = (await readdir(DIRECTORIO_MUNDOS, { withFileTypes: true }))
  .filter((e) => e.isDirectory())
  .map((e) => e.name);

async function medir(carpeta: string) {
  const db = await crearDbDePrueba();
  await migrar(db);

  const enDisco = await leerMundoDeDisco(join(DIRECTORIO_MUNDOS, carpeta));
  await guardarMundoEnDb(db, enDisco);

  const historiaId = 'medicion';
  await crearHistoria(db, {
    id: historiaId,
    mundoId: enDisco.mundo.id,
    titulo: 'Medición',
    nombreJugador: 'Alguien',
    descripcionJugador: 'Un protagonista cualquiera.',
    turnoActualId: null,
    relojMinuto: 0,
    clima: '',
    protagonistaMenor: false,
    creadaEn: new Date().toISOString(),
  });
  await abrirHistoria(db, historiaId, enDisco.mundo.escenaInicial);

  const { entrada } = await montarEntradaDirector(db, {
    historiaId,
    entradaJugador: 'Miras a tu alrededor.',
  });

  const resultado = {
    nombre: enDisco.mundo.nombre,
    personajes: entrada.elenco.length,
    cacheado: enTokens(bloqueEstableDirector(entrada)),
    volatil: enTokens(mensajeVolatilDirector(entrada)),
  };

  await db.cerrar();
  return resultado;
}

describe('coste del contexto por mundo', () => {
  it.each(carpetas)('%s se mantiene dentro de los topes', async (carpeta) => {
    const m = await medir(carpeta);

    console.log(
      `  ${m.nombre.padEnd(26)} ${String(m.personajes).padStart(2)} personajes · ` +
        `bloque cacheado ~${m.cacheado} tk · volátil ~${m.volatil} tk/turno`,
    );

    // El bloque estable se sirve desde caché, así que puede ser generoso; aun
    // así conviene un techo, porque la primera escritura de caché sí se paga.
    expect(m.cacheado, `el bloque cacheado de ${m.nombre} se ha ido de las manos`).toBeLessThan(
      12_000,
    );

    // Esto es lo que se paga entero en CADA turno de CADA partida. Aquí es
    // donde duele, y por eso el techo es mucho más bajo.
    expect(m.volatil, `el contexto por turno de ${m.nombre} es demasiado caro`).toBeLessThan(
      4_000,
    );
  });

  it('un elenco grande no dispara el coste por turno', async () => {
    const medidas = await Promise.all(carpetas.map(medir));
    const pequeno = medidas.reduce((a, b) => (a.personajes < b.personajes ? a : b));
    const grande = medidas.reduce((a, b) => (a.personajes > b.personajes ? a : b));

    if (pequeno.personajes === grande.personajes) return;

    // Las reseñas son baratas por diseño: multiplicar el elenco por 2,5 no
    // puede multiplicar por 2,5 el coste del turno. Si esta prueba empieza a
    // fallar, alguien ha metido algo pesado en la parte volátil.
    const factorElenco = grande.personajes / pequeno.personajes;
    const factorCoste = grande.volatil / pequeno.volatil;
    expect(factorCoste).toBeLessThan(factorElenco);
  });
});
