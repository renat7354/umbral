/** El informe de la puerta (F9, Task 6): las cuentas puras y la lectura de `turno.puerta` por SQL. */

import { afterEach, describe, expect, it } from 'vitest';
import type { Db } from '../src/db/client.js';
import { guardarPuerta } from '../src/db/repos/turno.js';
import type { CortePuerta, RegistroPuerta } from '../src/engine/puerta/puerta.js';
import { M_PALABRAS, esRutaDelUsuario, leerTurnos, medirMundos, montarInforme, muestraDeRechazos } from '../eval/puerta/medir.js';
import { TURNO_RAIZ, sembrar } from './ayuda.js';

let db: Db | undefined;
afterEach(async () => {
  await db?.cerrar();
  db = undefined;
});

const corte = (p: Partial<CortePuerta> = {}): CortePuerta => ({
  regla: 'R1',
  motivo: 'te hace actuar',
  frase: 'Te levantas.',
  palabrasAntes: 300,
  antesDelResultado: false,
  juez: null,
  ...p,
});

const registro = (rechazos: CortePuerta[]): RegistroPuerta => ({
  modo: 'medida',
  corte: rechazos.find((r) => r.juez === null || r.juez === 'decide') ?? null,
  rechazos,
  cruda: null,
  confirmadas: [],
});

describe('medir la puerta', () => {
  it('M_palabras es 120', () => expect(M_PALABRAS).toBe(120));

  it('cuenta por mundo: turnos, con puerta, reglas, cortes cortos y antes del resultado', () => {
    const medidas = medirMundos([
      { mundoId: 'a', turnoId: '1', puerta: null },
      { mundoId: 'a', turnoId: '2', puerta: registro([corte({ palabrasAntes: 50 }), corte({ regla: 'R2', antesDelResultado: true })]) },
      { mundoId: 'a', turnoId: '3', puerta: registro([corte({ palabrasAntes: M_PALABRAS })]) },
      { mundoId: 'b', turnoId: '4', puerta: registro([]) },
    ]);
    expect(medidas).toEqual([
      { mundoId: 'a', turnos: 3, conPuerta: 2, rechazosPorRegla: { R1: 2, R2: 1 }, primerCorteCorto: 1, antesDelResultado: 1, absueltas: 0 },
      { mundoId: 'b', turnos: 1, conPuerta: 0, rechazosPorRegla: {}, primerCorteCorto: 0, antesDelResultado: 0, absueltas: 0 },
    ]);
  });

  it('los rechazos que el juez absolvió no cuentan, salvo en «Absueltas por el juez»', () => {
    const turnos = [
      { mundoId: 'a', turnoId: '1', puerta: registro([corte({ juez: 'ejecuta', palabrasAntes: 10, antesDelResultado: true })]) },
      {
        mundoId: 'a',
        turnoId: '2',
        puerta: registro([corte({ juez: 'ejecuta', palabrasAntes: 10 }), corte({ juez: 'decide', frase: 'Te vas.' })]),
      },
      { mundoId: 'a', turnoId: '3', puerta: registro([corte({ juez: 'fallo', frase: 'Te sientas.' })]) },
    ];
    expect(medirMundos(turnos)).toEqual([
      { mundoId: 'a', turnos: 3, conPuerta: 2, rechazosPorRegla: { R1: 2 }, primerCorteCorto: 0, antesDelResultado: 0, absueltas: 2 },
    ]);
    expect(muestraDeRechazos(turnos).map((r) => r.frase)).toEqual(['Te vas.', 'Te sientas.']);
    expect(montarInforme(turnos)).toContain('Absueltas por el juez: 2');
  });

  it('la muestra se limita a 20 y se reparte', () => {
    const turnos = Array.from({ length: 50 }, (_, i) => ({
      mundoId: 'a',
      turnoId: `t${i}`,
      puerta: registro([corte({ frase: `Frase ${i}.` })]),
    }));
    const m = muestraDeRechazos(turnos);
    expect(m).toHaveLength(20);
    expect(m[0]!.turnoId).toBe('t0');
    expect(m[19]!.turnoId).not.toBe('t19');
  });

  it('el informe lleva la tabla, el total y la muestra con frase y motivo', () => {
    const md = montarInforme([{ mundoId: 'a', turnoId: '1', puerta: registro([corte()]) }]);
    expect(md).toContain('| a | 1 | 1 | 1 | 0 | 0 |');
    expect(md).toContain('**Total**');
    expect(md).toContain('«Te levantas.» — te hace actuar');
  });

  it('lee turno.puerta por SQL de la rama activa', async () => {
    ({ db } = await sembrar());
    await guardarPuerta(db, TURNO_RAIZ, registro([corte()]));
    const turnos = await leerTurnos(db);
    expect(turnos).toHaveLength(1);
    expect(turnos[0]!.puerta?.rechazos[0]?.regla).toBe('R1');
  });
});

describe('el guardia de la ruta de los datos del usuario', () => {
  it('reconoce una ruta de Windows con barras invertidas y una de POSIX', () => {
    expect(esRutaDelUsuario('C:\\Users\\yo\\Searches\\Claude skills\\packages\\server\\datos\\umbral')).toBe(true);
    expect(esRutaDelUsuario('/home/yo/proyecto/packages/server/datos/umbral')).toBe(true);
    expect(esRutaDelUsuario('packages/server/datos/umbral')).toBe(true);
    expect(esRutaDelUsuario('packages\\server\\datos')).toBe(true);
  });
  it('deja pasar una copia', () => {
    expect(esRutaDelUsuario('C:\\Temp\\copia\\umbral')).toBe(false);
    expect(esRutaDelUsuario('/tmp/copia/umbral')).toBe(false);
  });
});
