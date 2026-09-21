# El tiempo, la escena y el pulso — Plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Que una escena tenga propósito y se cierre cuando lo cumple, que el reloj diegético avance de forma proporcional y honesta, y que el jugador pueda responder con una de tres sugerencias editables.

**Architecture:** La escena pasa a ser una fila con identidad (`escena`) a la que apunta cada turno. El reloj es un solo entero en `historia.reloj_minuto`; el modelo elige una banda semántica (`instante`/`breve`/`escena`/`largo`) o un destino de salto, y el motor hace toda la aritmética en `engine/reloj.ts`, que es puro y determinista. El Director gana dos acciones (`continua`/`corta`); cortar dentro del día se ejecuta, cruzar de día se convierte en una oferta que viaja dentro de `decisionDirector`. Las sugerencias se generan en el post-proceso con Haiku, en paralelo con el extractor, así que no añaden latencia.

**Tech Stack:** TypeScript strict, npm workspaces, Fastify 5, React 19, Vite 8, Vitest 5, Zod 4, PGlite 0.5.8 (Postgres 18.3 en proceso), SDK de Anthropic.

**Spec:** `docs/superpowers/specs/2026-09-20-tiempo-escena-pacing-design.md`

## Global Constraints

- **Español en todo**: nombres de símbolos, comentarios, mensajes de commit, texto de interfaz. El código existente lo es sin excepción.
- **TypeScript strict**. `exactOptionalPropertyTypes` está activo: para pasar una propiedad opcional se usa `...(x ? { k: x } : {})`, nunca `k: undefined`.
- **Antes de tocar cualquier fila se llama a `registrarCambio(db, turnoId, tabla, claves)`.** Sin excepción. Es lo que hace exacto al rebobinado.
- **Nunca `DELETE` + `INSERT` para restaurar una fila.** Solo `INSERT ... ON CONFLICT DO UPDATE`. Borrar una fila de `historia` arrastra por cascada la partida entera.
- **Toda columna nueva se repite como `ALTER TABLE ... ADD COLUMN IF NOT EXISTS`** en la sección «Cambios posteriores» de `schema.sql`. `CREATE TABLE IF NOT EXISTS` no añade columnas a una base que ya existe.
- **El bloque cacheado del prompt no puede contener nada volátil.** Una ubicación o un contador dentro de él tira la caché y multiplica la factura.
- **Ejecutar las pruebas con `npm test`** desde la raíz. `vitest.config.ts` fija `PROVEEDOR_MODELO=simulado` y `ANTHROPIC_API_KEY=''`, así que ninguna prueba llama a la API real.
- **Un solo `npm run dev` a la vez.** Dos instancias corrompen la base de PGlite de forma irrecuperable; hay un cerrojo que lo impide, pero no se debe forzar.
- **Regla dura del mundo MHA**: los estudiantes de U.A. son menores. Nada de lo que se escriba en prompts o mundos puede abrir registro sexual o romántico adulto.

---

# Paso 1 — El reloj y la escena

## Task 1: El reloj puro

Funciones deterministas, sin base de datos y sin red. Todo lo demás del plan se apoya aquí.

**Files:**
- Create: `packages/shared/src/types/tiempo.ts`
- Create: `packages/server/src/engine/reloj.ts`
- Create: `packages/server/tests/reloj.test.ts`
- Modify: `packages/shared/src/index.ts` (exportar el módulo nuevo)

**Interfaces:**
- Consumes: nada.
- Produces:
  - `type BandaAvance = 'instante' | 'breve' | 'escena' | 'largo'`
  - `type DestinoSalto = 'mas_tarde' | 'esa_tarde' | 'esa_noche' | 'dia_siguiente' | 'dias_despues' | 'semana_despues'`
  - `interface Calendario { inicio: string; etiquetaAno: string | null; meses: string[] | null; diasSemana: string[] | null }`
  - `interface Momento { dia: number; ano: number; mes: number; diaDelMes: number; diaSemana: number; hora: number; minuto: number }`
  - `momentoDe(calendario: Calendario, minutos: number): Momento`
  - `formatearMomento(calendario: Calendario, minutos: number, clima: string): string`
  - `minutosDeBanda(banda: BandaAvance, aleatorio?: () => number): number`
  - `bandaEfectiva(banda: BandaAvance, instantesSeguidos: number): BandaAvance`
  - `mismoDiaCalendario(calendario: Calendario, a: number, b: number): boolean`
  - `CALENDARIO_POR_DEFECTO: Calendario`

- [ ] **Step 1: Escribir los tipos compartidos**

Crear `packages/shared/src/types/tiempo.ts`:

```ts
/**
 * El tiempo diegético.
 *
 * El reloj de una partida es UN entero: los minutos transcurridos desde que
 * empezó. Todo lo demás —día, fecha, día de la semana, hora— se deriva de él y
 * del calendario del mundo.
 *
 * Esa decisión no es de comodidad. Si el modelo escribiera las horas, a los
 * veinte turnos serían las 15:20 y luego las 14:50; y rebobinar tendría que
 * restaurar una cadena de texto en vez de un número, que es justo la clase de
 * cosa que se desincroniza sin dejar rastro.
 */

/** Cuánto tiempo cubre un turno. El modelo elige banda; el motor, los minutos. */
export type BandaAvance = 'instante' | 'breve' | 'escena' | 'largo';

/** A dónde salta un corte de escena. Semántico, nunca una hora. */
export type DestinoSalto =
  | 'mas_tarde'
  | 'esa_tarde'
  | 'esa_noche'
  | 'dia_siguiente'
  | 'dias_despues'
  | 'semana_despues';

/**
 * El calendario de un mundo.
 *
 * Por dentro siempre es aritmética gregoriana. Lo que el mundo puede cambiar
 * son los nombres, que es lo que cubre la mayoría de calendarios de fantasía
 * sin escribir un motor de calendarios inventados.
 */
export interface Calendario {
  /** Momento de apertura, ISO local sin zona: "2026-04-07T08:20". */
  inicio: string;
  /** "Año 412" en vez del número gregoriano. `null` usa el año real. */
  etiquetaAno: string | null;
  /** Doce nombres de mes, o `null` para los castellanos. */
  meses: string[] | null;
  /** Siete nombres de día empezando en domingo, o `null` para los castellanos. */
  diasSemana: string[] | null;
}

/** El reloj ya descompuesto, listo para formatear. */
export interface Momento {
  /** D1, D2, D3... El primer día de la partida es 1. */
  dia: number;
  ano: number;
  /** 1-12. */
  mes: number;
  diaDelMes: number;
  /** 0 = domingo. */
  diaSemana: number;
  hora: number;
  minuto: number;
}
```

- [ ] **Step 2: Exportar desde el paquete compartido**

En `packages/shared/src/index.ts`, junto a las demás líneas `export *`, añadir:

```ts
export * from './types/tiempo.js';
```

- [ ] **Step 3: Escribir las pruebas que fallan**

Crear `packages/server/tests/reloj.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import type { Calendario } from '@umbral/shared';
import {
  CALENDARIO_POR_DEFECTO,
  bandaEfectiva,
  formatearMomento,
  minutosDeBanda,
  mismoDiaCalendario,
  momentoDe,
} from '../src/engine/reloj.js';

const CAL: Calendario = {
  inicio: '2026-04-07T08:20',
  etiquetaAno: null,
  meses: null,
  diasSemana: null,
};

describe('momentoDe', () => {
  it('el minuto cero es el inicio del calendario y el día 1', () => {
    const m = momentoDe(CAL, 0);
    expect(m).toMatchObject({ dia: 1, ano: 2026, mes: 4, diaDelMes: 7, hora: 8, minuto: 20 });
  });

  it('suma minutos dentro del mismo día', () => {
    expect(momentoDe(CAL, 100)).toMatchObject({ dia: 1, hora: 10, minuto: 0 });
  });

  it('cruza a la medianoche siguiente y sube el contador de día', () => {
    // 08:20 + 16h = 00:20 del día siguiente
    const m = momentoDe(CAL, 16 * 60);
    expect(m).toMatchObject({ dia: 2, diaDelMes: 8, hora: 0, minuto: 20 });
  });

  it('el 7 de abril de 2026 es martes', () => {
    expect(momentoDe(CAL, 0).diaSemana).toBe(2);
  });
});

describe('formatearMomento', () => {
  it('escribe la cabecera con día, fecha, hora y clima', () => {
    expect(formatearMomento(CAL, 0, 'despejado')).toBe(
      'D1 · Martes 7 de abril · 08:20 · despejado',
    );
  });

  it('sin clima no deja un separador colgando', () => {
    expect(formatearMomento(CAL, 0, '')).toBe('D1 · Martes 7 de abril · 08:20');
  });

  it('usa los nombres del mundo cuando los trae', () => {
    const fantasia: Calendario = {
      inicio: '0412-03-01T15:20',
      etiquetaAno: 'Año',
      meses: [
        'Primera Luna', 'Segunda Luna', 'Tercera Luna', 'Cuarta Luna',
        'Quinta Luna', 'Sexta Luna', 'Séptima Luna', 'Octava Luna',
        'Novena Luna', 'Décima Luna', 'Undécima Luna', 'Duodécima Luna',
      ],
      diasSemana: ['Soldía', 'Lundía', 'Mardía', 'Merdía', 'Juedía', 'Vierdía', 'Sabdía'],
    };
    expect(formatearMomento(fantasia, 0, 'lluvia')).toContain('Tercera Luna');
    expect(formatearMomento(fantasia, 0, 'lluvia')).toContain('Año 412');
  });
});

describe('minutosDeBanda', () => {
  it('respeta el mínimo de cada banda', () => {
    expect(minutosDeBanda('instante', () => 0)).toBe(1);
    expect(minutosDeBanda('breve', () => 0)).toBe(3);
    expect(minutosDeBanda('escena', () => 0)).toBe(12);
    expect(minutosDeBanda('largo', () => 0)).toBe(45);
  });

  it('respeta el máximo de cada banda', () => {
    expect(minutosDeBanda('instante', () => 0.999)).toBe(2);
    expect(minutosDeBanda('largo', () => 0.999)).toBe(90);
  });

  it('ningún turno avanza nunca cero minutos', () => {
    for (const banda of ['instante', 'breve', 'escena', 'largo'] as const) {
      for (let i = 0; i < 200; i++) {
        expect(minutosDeBanda(banda)).toBeGreaterThan(0);
      }
    }
  });
});

describe('bandaEfectiva', () => {
  it('deja pasar los tres primeros instantes seguidos', () => {
    expect(bandaEfectiva('instante', 0)).toBe('instante');
    expect(bandaEfectiva('instante', 2)).toBe('instante');
  });

  it('al cuarto instante seguido sube a breve', () => {
    expect(bandaEfectiva('instante', 3)).toBe('breve');
    expect(bandaEfectiva('instante', 7)).toBe('breve');
  });

  it('no toca las demás bandas', () => {
    expect(bandaEfectiva('largo', 9)).toBe('largo');
  });
});

describe('el suelo que el jugador pidió', () => {
  it('diez turnos seguidos nunca suman menos de doce minutos', () => {
    // El peor caso posible: el modelo insiste en `instante` en los diez.
    for (let intento = 0; intento < 100; intento++) {
      let total = 0;
      let instantesSeguidos = 0;
      for (let turno = 0; turno < 10; turno++) {
        const banda = bandaEfectiva('instante', instantesSeguidos);
        instantesSeguidos = banda === 'instante' ? instantesSeguidos + 1 : 0;
        total += minutosDeBanda(banda);
      }
      expect(total).toBeGreaterThanOrEqual(12);
    }
  });
});

describe('mismoDiaCalendario', () => {
  it('dos momentos del mismo día lo son', () => {
    expect(mismoDiaCalendario(CAL, 0, 60)).toBe(true);
  });

  it('cruzar medianoche no lo es', () => {
    expect(mismoDiaCalendario(CAL, 0, 16 * 60)).toBe(false);
  });
});

it('el calendario por defecto es válido', () => {
  expect(momentoDe(CALENDARIO_POR_DEFECTO, 0).dia).toBe(1);
});
```

- [ ] **Step 4: Ejecutar y ver que falla**

Run: `npm test -- reloj`
Expected: FAIL — `Failed to resolve import "../src/engine/reloj.js"`.

- [ ] **Step 5: Escribir el reloj**

Crear `packages/server/src/engine/reloj.ts`:

```ts
/**
 * La aritmética del tiempo. Pura, determinista y sin base de datos.
 *
 * La regla que gobierna este fichero es la misma que la del registro: **el
 * modelo dice QUÉ pasó, el motor calcula CUÁNTO**. El Director elige una banda
 * semántica —un instante, un rato, una clase entera— y aquí se convierte en
 * minutos. Si el modelo escribiera las horas, se desincronizarían solas.
 */

import type { BandaAvance, Calendario, Momento } from '@umbral/shared';

const MESES_ES = [
  'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
  'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre',
];

const DIAS_ES = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];

/** Para mundos que no declaran calendario y para las pruebas. */
export const CALENDARIO_POR_DEFECTO: Calendario = {
  inicio: '2026-04-07T08:20',
  etiquetaAno: null,
  meses: null,
  diasSemana: null,
};

const MINUTOS_POR_DIA = 24 * 60;

/**
 * Se construye la fecha en UTC a propósito.
 *
 * Usar la zona local metería el horario de verano en el reloj de la ficción:
 * una partida jugada en marzo se saltaría una hora dentro de la novela sin que
 * nadie hubiera saltado nada.
 */
function fechaInicial(calendario: Calendario): Date {
  const fecha = new Date(`${calendario.inicio}:00.000Z`);
  if (Number.isNaN(fecha.getTime())) {
    throw new Error(`Calendario con inicio inválido: ${calendario.inicio}`);
  }
  return fecha;
}

export function momentoDe(calendario: Calendario, minutos: number): Momento {
  const inicio = fechaInicial(calendario);
  const ahora = new Date(inicio.getTime() + minutos * 60_000);

  // El día de la partida cuenta medianoches cruzadas, no bloques de 24 horas:
  // empezar a las 08:20 y avanzar 16 horas es el día 2, no todavía el 1.
  const medianocheInicial = Date.UTC(
    inicio.getUTCFullYear(),
    inicio.getUTCMonth(),
    inicio.getUTCDate(),
  );
  const medianocheActual = Date.UTC(
    ahora.getUTCFullYear(),
    ahora.getUTCMonth(),
    ahora.getUTCDate(),
  );
  const dia = Math.floor((medianocheActual - medianocheInicial) / (MINUTOS_POR_DIA * 60_000)) + 1;

  return {
    dia,
    ano: ahora.getUTCFullYear(),
    mes: ahora.getUTCMonth() + 1,
    diaDelMes: ahora.getUTCDate(),
    diaSemana: ahora.getUTCDay(),
    hora: ahora.getUTCHours(),
    minuto: ahora.getUTCMinutes(),
  };
}

const dosCifras = (n: number) => String(n).padStart(2, '0');

/** "D3 · Jueves 9 de abril · 15:20 · despejado" */
export function formatearMomento(
  calendario: Calendario,
  minutos: number,
  clima: string,
): string {
  const m = momentoDe(calendario, minutos);

  const nombreDia = (calendario.diasSemana ?? DIAS_ES)[m.diaSemana] ?? '';
  const nombreMes = (calendario.meses ?? MESES_ES)[m.mes - 1] ?? '';

  // El año solo aparece cuando el mundo le ha puesto etiqueta. En un mundo
  // contemporáneo, escribir "2026" en cada cabecera es ruido.
  const fecha = calendario.etiquetaAno
    ? `${nombreDia} ${m.diaDelMes} de ${nombreMes}, ${calendario.etiquetaAno} ${m.ano}`
    : `${nombreDia} ${m.diaDelMes} de ${nombreMes}`;

  const partes = [
    `D${m.dia}`,
    fecha,
    `${dosCifras(m.hora)}:${dosCifras(m.minuto)}`,
    clima.trim(),
  ].filter(Boolean);

  return partes.join(' · ');
}

/**
 * Las bandas.
 *
 * `instante` empieza en 1 y no en 0 a propósito: con cero, diez turnos de
 * pelea podían sumar tres minutos, que es exactamente la queja que este
 * trabajo viene a resolver.
 */
const BANDAS: Record<BandaAvance, [number, number]> = {
  instante: [1, 2],
  breve: [3, 6],
  escena: [12, 25],
  largo: [45, 90],
};

/**
 * Minutos concretos de una banda.
 *
 * La variación dentro de la banda no es adorno: sin ella todas las escenas
 * duran cifras redondas y se ve la maquinaria por debajo.
 */
export function minutosDeBanda(
  banda: BandaAvance,
  aleatorio: () => number = Math.random,
): number {
  const [min, max] = BANDAS[banda];
  return min + Math.floor(aleatorio() * (max - min + 1));
}

/** Cuántos `instante` seguidos se toleran antes de forzar el avance. */
const INSTANTES_SEGUIDOS_TOLERADOS = 3;

/**
 * El motor corrige al modelo cuando se atasca.
 *
 * Un modelo que narra momento a momento tiende a pedir `instante` sin parar, y
 * el reloj deja de avanzar aunque el jugador lleve media hora leyendo.
 */
export function bandaEfectiva(banda: BandaAvance, instantesSeguidos: number): BandaAvance {
  return banda === 'instante' && instantesSeguidos >= INSTANTES_SEGUIDOS_TOLERADOS
    ? 'breve'
    : banda;
}

export function mismoDiaCalendario(
  calendario: Calendario,
  a: number,
  b: number,
): boolean {
  const ma = momentoDe(calendario, a);
  const mb = momentoDe(calendario, b);
  return ma.dia === mb.dia;
}
```

- [ ] **Step 6: Ejecutar y ver que pasa**

Run: `npm test -- reloj`
Expected: PASS, todas.

- [ ] **Step 7: Comprobar los tipos**

Run: `npm run typecheck`
Expected: sin errores.

- [ ] **Step 8: Commit**

```bash
git add packages/shared/src/types/tiempo.ts packages/shared/src/index.ts packages/server/src/engine/reloj.ts packages/server/tests/reloj.test.ts
git commit -m "El reloj: bandas de avance, calendario y suelo de doce minutos"
```

---

## Task 2: El calendario vive en el mundo

**Files:**
- Modify: `packages/shared/src/types/mundo.ts` (añadir `calendario` a `Mundo`)
- Modify: `packages/server/src/db/schema.sql` (columna `mundo.calendario`)
- Modify: `packages/server/src/db/repos/mundo.ts` (leer y escribir la columna)
- Modify: `packages/server/src/worlds/loader.ts` (esquema Zod del fichero)
- Modify: `worlds/ua-el-asiento-vacio/mundo.json`
- Modify: `worlds/el-ultimo-tren/mundo.json`
- Modify: `packages/server/tests/ayuda.ts` (`mundoDePrueba` con calendario)
- Test: `packages/server/tests/mundo.test.ts`

**Interfaces:**
- Consumes: `Calendario`, `CALENDARIO_POR_DEFECTO` (Task 1).
- Produces: `Mundo.calendario: Calendario` — disponible en todo el motor vía `obtenerMundo`.

- [ ] **Step 1: Escribir la prueba que falla**

Añadir al final de `packages/server/tests/mundo.test.ts`:

```ts
it('el mundo guarda y devuelve su calendario', async () => {
  const db = await crearDbDePrueba();
  await migrar(db);
  await guardarMundo(db, {
    ...mundoDePrueba(),
    calendario: {
      inicio: '2026-04-07T08:20',
      etiquetaAno: null,
      meses: null,
      diasSemana: null,
    },
  });

  const leido = await obtenerMundo(db, MUNDO_ID);
  expect(leido?.calendario.inicio).toBe('2026-04-07T08:20');
});

it('un mundo guardado sin calendario recibe el de por defecto', async () => {
  const db = await crearDbDePrueba();
  await migrar(db);
  await guardarMundo(db, mundoDePrueba());
  // Simula una fila vieja, anterior a esta columna.
  await db.query(`UPDATE mundo SET calendario = NULL WHERE id = $1`, [MUNDO_ID]);

  const leido = await obtenerMundo(db, MUNDO_ID);
  expect(leido?.calendario).toEqual(CALENDARIO_POR_DEFECTO);
});
```

Asegurarse de que el fichero importa `CALENDARIO_POR_DEFECTO` desde `../src/engine/reloj.js` y `mundoDePrueba`, `MUNDO_ID` desde `./ayuda.js`.

- [ ] **Step 2: Ejecutar y ver que falla**

Run: `npm test -- mundo`
Expected: FAIL — `calendario` no existe en el tipo `Mundo`.

- [ ] **Step 3: Añadir el campo al tipo**

En `packages/shared/src/types/mundo.ts`, importar el tipo y añadir el campo a `Mundo` justo después de `reglasNarrativas`:

```ts
import type { Calendario } from './tiempo.js';

// ... dentro de interface Mundo:
  /** Reglas duras que el Narrador no puede violar en este mundo concreto. */
  reglasNarrativas: string[];
  /**
   * Cuándo empieza una partida en este mundo y cómo se llaman sus meses.
   *
   * Vive en el mundo y no en el motor porque U.A. arranca en abril —cuando
   * empieza el curso japonés— y un mundo de fantasía necesita decir
   * "Año 412 / 1 de marzo" sin que el motor sepa nada de su cosmología.
   */
  calendario: Calendario;
```

- [ ] **Step 4: Añadir la columna al esquema**

En `packages/server/src/db/schema.sql`, dentro de `CREATE TABLE IF NOT EXISTS mundo`, añadir tras `reglas_narrativas`:

```sql
  calendario        jsonb
```

Y en la sección «Cambios posteriores», junto a los demás ALTER de `mundo`:

```sql
ALTER TABLE mundo ADD COLUMN IF NOT EXISTS calendario jsonb;
```

- [ ] **Step 5: Leer y escribir la columna en el repositorio**

En `packages/server/src/db/repos/mundo.ts`:

```ts
import { CALENDARIO_POR_DEFECTO } from '../../engine/reloj.js';
import type { Calendario, EstiloVisual, Mundo, MundoResumen } from '@umbral/shared';
```

Añadir `calendario: Calendario | null;` a `FilaMundo`, y en `aMundo`:

```ts
    reglasNarrativas: fila.reglas_narrativas,
    // Las filas anteriores a esta columna vienen a null: se les da el
    // calendario por defecto en vez de dejar que reviente el formateo.
    calendario: fila.calendario ?? CALENDARIO_POR_DEFECTO,
```

En `guardarMundo`, añadir `calendario` a la lista de columnas del `INSERT` (como `$12`), a las asignaciones del `DO UPDATE` (`calendario = EXCLUDED.calendario`) y al array de valores:

```ts
      JSON.stringify(mundo.reglasNarrativas),
      JSON.stringify(mundo.calendario),
```

- [ ] **Step 6: Aceptar el calendario en el fichero del mundo**

En `packages/server/src/worlds/loader.ts`, añadir el esquema y el campo:

```ts
const CalendarioEsquema = z.object({
  inicio: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, 'Formato esperado: 2026-04-07T08:20'),
  etiquetaAno: z.string().nullable().default(null),
  meses: z.array(z.string()).length(12).nullable().default(null),
  diasSemana: z.array(z.string()).length(7).nullable().default(null),
});
```

Y dentro de `MundoEsquema`, tras `reglasNarrativas`:

```ts
  calendario: CalendarioEsquema.default({
    inicio: '2026-04-07T08:20',
    etiquetaAno: null,
    meses: null,
    diasSemana: null,
  }),
```

- [ ] **Step 7: Poner el calendario en los dos mundos**

En `worlds/ua-el-asiento-vacio/mundo.json`, tras `"reglasNarrativas": [...]`:

```json
  "calendario": {
    "inicio": "2026-04-07T08:20",
    "etiquetaAno": null,
    "meses": null,
    "diasSemana": null
  },
```

En `worlds/el-ultimo-tren/mundo.json`, tras `"reglasNarrativas": [...]`:

```json
  "calendario": {
    "inicio": "2026-11-14T23:40",
    "etiquetaAno": null,
    "meses": null,
    "diasSemana": null
  },
```

- [ ] **Step 8: Arreglar el sembrado de pruebas**

En `packages/server/tests/ayuda.ts`, dentro de `mundoDePrueba()`, tras `reglasNarrativas`:

```ts
    reglasNarrativas: ['El tren nunca se detiene.'],
    calendario: {
      inicio: '2026-04-07T08:20',
      etiquetaAno: null,
      meses: null,
      diasSemana: null,
    },
```

- [ ] **Step 9: Ejecutar la batería entera**

Run: `npm test`
Expected: PASS. Si alguna prueba construye un `Mundo` a mano y ahora no compila, añadirle el calendario igual que arriba.

- [ ] **Step 10: Commit**

```bash
git add packages/shared/src/types/mundo.ts packages/server/src/db/schema.sql packages/server/src/db/repos/mundo.ts packages/server/src/worlds/loader.ts packages/server/tests/ayuda.ts packages/server/tests/mundo.test.ts worlds/
git commit -m "El calendario vive en el mundo, no en el motor"
```

---

## Task 3: La escena en el modelo de datos

**Files:**
- Create: `packages/server/src/db/repos/escena.ts`
- Create: `packages/server/tests/escena.test.ts`
- Modify: `packages/shared/src/types/historia.ts` (interfaz `Escena`, campos nuevos de `Historia` y `Turno`)
- Modify: `packages/server/src/db/schema.sql`
- Modify: `packages/server/src/db/repos/efecto.ts` (lista blanca)
- Modify: `packages/server/src/db/repos/historia.ts` (`reloj_minuto`, `clima`)
- Modify: `packages/server/src/db/repos/turno.ts` (`escena_id`, `sugerencias`)

**Interfaces:**
- Consumes: nada de tareas anteriores.
- Produces:
  - `interface Escena { id; historiaId; indice; titulo; lugar; proposito; condicionSalida; minutoInicio; minutoFin: number | null; estado: 'abierta' | 'cerrada' }`
  - `abrirEscena(db: Db, escena: Escena): Promise<void>`
  - `cerrarEscena(db: Db, escenaId: string, minutoFin: number): Promise<void>`
  - `escenaAbierta(db: Db, historiaId: string): Promise<Escena | null>`
  - `obtenerEscena(db: Db, id: string): Promise<Escena | null>`
  - `escenasDe(db: Db, historiaId: string): Promise<Escena[]>`
  - `turnosEnEscena(db: Db, escenaId: string): Promise<number>`
  - `Historia.relojMinuto: number`, `Historia.clima: string`
  - `Turno.escenaId: string | null`, `Turno.sugerencias: string[]`
  - `fijarReloj(db, historiaId, minuto, clima): Promise<void>`

- [ ] **Step 1: Escribir la prueba que falla**

Crear `packages/server/tests/escena.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { sembrar, HISTORIA_ID } from './ayuda.js';
import {
  abrirEscena,
  cerrarEscena,
  escenaAbierta,
  escenasDe,
  obtenerEscena,
  turnosEnEscena,
} from '../src/db/repos/escena.js';
import { fijarReloj, obtenerHistoria } from '../src/db/repos/historia.js';

function escenaDePrueba(id: string, indice: number) {
  return {
    id,
    historiaId: HISTORIA_ID,
    indice,
    titulo: 'El asiento vacío',
    lugar: 'Aula 1-A',
    proposito: 'Que descubras que Kaede miente',
    condicionSalida: 'Cuando suene el timbre',
    minutoInicio: indice * 100,
    minutoFin: null,
    estado: 'abierta' as const,
  };
}

describe('el repositorio de escenas', () => {
  it('abre una escena y la encuentra como la abierta de la historia', async () => {
    const { db } = await sembrar();
    await abrirEscena(db, escenaDePrueba('esc-1', 1));

    const abierta = await escenaAbierta(db, HISTORIA_ID);
    expect(abierta?.id).toBe('esc-1');
    expect(abierta?.proposito).toBe('Que descubras que Kaede miente');
  });

  it('cerrar una escena le pone fin y deja de ser la abierta', async () => {
    const { db } = await sembrar();
    await abrirEscena(db, escenaDePrueba('esc-1', 1));
    await cerrarEscena(db, 'esc-1', 240);

    expect(await escenaAbierta(db, HISTORIA_ID)).toBeNull();
    const cerrada = await obtenerEscena(db, 'esc-1');
    expect(cerrada?.estado).toBe('cerrada');
    expect(cerrada?.minutoFin).toBe(240);
  });

  it('solo hay una escena abierta a la vez', async () => {
    const { db } = await sembrar();
    await abrirEscena(db, escenaDePrueba('esc-1', 1));
    await cerrarEscena(db, 'esc-1', 100);
    await abrirEscena(db, escenaDePrueba('esc-2', 2));

    expect((await escenaAbierta(db, HISTORIA_ID))?.id).toBe('esc-2');
    expect(await escenasDe(db, HISTORIA_ID)).toHaveLength(2);
  });

  it('cuenta los turnos que cuelgan de una escena', async () => {
    const { db, turnoRaizId } = await sembrar();
    await abrirEscena(db, escenaDePrueba('esc-1', 1));
    await db.query(`UPDATE turno SET escena_id = $1 WHERE id = $2`, ['esc-1', turnoRaizId]);

    expect(await turnosEnEscena(db, 'esc-1')).toBe(1);
  });
});

describe('el reloj de la historia', () => {
  it('empieza en cero y sin clima', async () => {
    const { db } = await sembrar();
    const historia = await obtenerHistoria(db, HISTORIA_ID);
    expect(historia?.relojMinuto).toBe(0);
    expect(historia?.clima).toBe('');
  });

  it('se fija y se vuelve a leer', async () => {
    const { db } = await sembrar();
    await fijarReloj(db, HISTORIA_ID, 1340, 'despejado');

    const historia = await obtenerHistoria(db, HISTORIA_ID);
    expect(historia?.relojMinuto).toBe(1340);
    expect(historia?.clima).toBe('despejado');
  });
});
```

- [ ] **Step 2: Ejecutar y ver que falla**

Run: `npm test -- escena`
Expected: FAIL — no existe `../src/db/repos/escena.js`.

- [ ] **Step 3: Añadir la tabla y las columnas al esquema**

En `packages/server/src/db/schema.sql`, antes de la sección «El rebobinado exacto»:

```sql
-- --- La escena ------------------------------------------------------------

-- Una escena tiene identidad propia porque es la unidad de ritmo: tiene un
-- propósito declarado y una condición de salida, y el Director recibe cuánto
-- lleva durando. Sin eso el motor no sabe cortar, y una conversación de
-- pasillo se come media sesión.
CREATE TABLE IF NOT EXISTS escena (
  id                text PRIMARY KEY,
  historia_id       text NOT NULL REFERENCES historia(id) ON DELETE CASCADE,
  indice            integer NOT NULL,
  titulo            text NOT NULL DEFAULT '',
  lugar             text NOT NULL DEFAULT '',
  proposito         text NOT NULL DEFAULT '',
  condicion_salida  text NOT NULL DEFAULT '',
  minuto_inicio     bigint NOT NULL DEFAULT 0,
  minuto_fin        bigint,
  estado            text NOT NULL DEFAULT 'abierta'
                    CHECK (estado IN ('abierta', 'cerrada'))
);

CREATE INDEX IF NOT EXISTS idx_escena_historia ON escena(historia_id);
```

Y en la sección «Cambios posteriores», al final:

```sql
-- El reloj diegético: un entero, los minutos desde que empezó la partida.
ALTER TABLE historia ADD COLUMN IF NOT EXISTS reloj_minuto bigint NOT NULL DEFAULT 0;
ALTER TABLE historia ADD COLUMN IF NOT EXISTS clima text NOT NULL DEFAULT '';

-- Sin clave foránea, igual que `historia.turno_actual_id`: la escena se
-- registra como efecto del turno que la abre, así que el turno tiene que
-- existir antes, y la referencia sería circular.
ALTER TABLE turno ADD COLUMN IF NOT EXISTS escena_id text;
ALTER TABLE turno ADD COLUMN IF NOT EXISTS sugerencias jsonb;

CREATE INDEX IF NOT EXISTS idx_turno_escena ON turno(escena_id);
```

- [ ] **Step 4: Meter `escena` en la lista blanca del rebobinado**

En `packages/server/src/db/repos/efecto.ts`, dentro de `CLAVES_POR_TABLA`:

```ts
  suceso_formativo: ['id'],
  historia: ['id'],
  escena: ['id'],
```

- [ ] **Step 5: Escribir el repositorio de escenas**

Crear `packages/server/src/db/repos/escena.ts`:

```ts
/**
 * Las escenas de una partida.
 *
 * Una escena es la unidad de ritmo: tiene un propósito declarado por el
 * Director y una condición de salida, y solo hay una abierta a la vez. Que el
 * Director vea cuánto lleva durando es lo que le permite cerrarla en vez de
 * dejarla correr hasta que el jugador se aburre.
 */

import type { Escena } from '@umbral/shared';
import type { Db } from '../client.js';

interface FilaEscena {
  id: string;
  historia_id: string;
  indice: number;
  titulo: string;
  lugar: string;
  proposito: string;
  condicion_salida: string;
  minuto_inicio: string | number;
  minuto_fin: string | number | null;
  estado: 'abierta' | 'cerrada';
}

/** `bigint` llega como cadena desde Postgres: se normaliza aquí y solo aquí. */
function aEscena(f: FilaEscena): Escena {
  return {
    id: f.id,
    historiaId: f.historia_id,
    indice: f.indice,
    titulo: f.titulo,
    lugar: f.lugar,
    proposito: f.proposito,
    condicionSalida: f.condicion_salida,
    minutoInicio: Number(f.minuto_inicio),
    minutoFin: f.minuto_fin === null ? null : Number(f.minuto_fin),
    estado: f.estado,
  };
}

export async function abrirEscena(db: Db, escena: Escena): Promise<void> {
  await db.query(
    `INSERT INTO escena (id, historia_id, indice, titulo, lugar, proposito,
                         condicion_salida, minuto_inicio, minuto_fin, estado)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
     ON CONFLICT (id) DO UPDATE SET
       titulo = EXCLUDED.titulo,
       lugar = EXCLUDED.lugar,
       proposito = EXCLUDED.proposito,
       condicion_salida = EXCLUDED.condicion_salida,
       minuto_inicio = EXCLUDED.minuto_inicio,
       minuto_fin = EXCLUDED.minuto_fin,
       estado = EXCLUDED.estado`,
    [
      escena.id,
      escena.historiaId,
      escena.indice,
      escena.titulo,
      escena.lugar,
      escena.proposito,
      escena.condicionSalida,
      escena.minutoInicio,
      escena.minutoFin,
      escena.estado,
    ],
  );
}

export async function cerrarEscena(
  db: Db,
  escenaId: string,
  minutoFin: number,
): Promise<void> {
  await db.query(
    `UPDATE escena SET estado = 'cerrada', minuto_fin = $2 WHERE id = $1`,
    [escenaId, minutoFin],
  );
}

export async function escenaAbierta(db: Db, historiaId: string): Promise<Escena | null> {
  const { rows } = await db.query<FilaEscena>(
    `SELECT * FROM escena
      WHERE historia_id = $1 AND estado = 'abierta'
      ORDER BY indice DESC LIMIT 1`,
    [historiaId],
  );
  return rows[0] ? aEscena(rows[0]) : null;
}

export async function obtenerEscena(db: Db, id: string): Promise<Escena | null> {
  const { rows } = await db.query<FilaEscena>(`SELECT * FROM escena WHERE id = $1`, [id]);
  return rows[0] ? aEscena(rows[0]) : null;
}

export async function escenasDe(db: Db, historiaId: string): Promise<Escena[]> {
  const { rows } = await db.query<FilaEscena>(
    `SELECT * FROM escena WHERE historia_id = $1 ORDER BY indice`,
    [historiaId],
  );
  return rows.map(aEscena);
}

/** Cuántos turnos cuelgan de una escena. Es la presión que ve el Director. */
export async function turnosEnEscena(db: Db, escenaId: string): Promise<number> {
  const { rows } = await db.query<{ n: string }>(
    `SELECT count(*) AS n FROM turno WHERE escena_id = $1`,
    [escenaId],
  );
  return Number(rows[0]?.n ?? 0);
}

/** El siguiente número de escena de una historia. La primera es la 1. */
export async function siguienteIndiceDeEscena(db: Db, historiaId: string): Promise<number> {
  const { rows } = await db.query<{ maximo: number | null }>(
    `SELECT max(indice) AS maximo FROM escena WHERE historia_id = $1`,
    [historiaId],
  );
  return (rows[0]?.maximo ?? 0) + 1;
}
```

- [ ] **Step 6: Añadir los tipos compartidos**

En `packages/shared/src/types/historia.ts`, añadir la interfaz y los campos:

```ts
/**
 * Una escena: la unidad de ritmo de la novela.
 *
 * `proposito` y `condicionSalida` son notas de trabajo del Director, no prosa.
 * Son lo que permite cerrar una escena porque ha cumplido su función en vez de
 * porque el jugador dejó de escribir.
 */
export interface Escena {
  id: string;
  historiaId: string;
  /** 1, 2, 3... dentro de la historia. Hace de número de capítulo. */
  indice: number;
  titulo: string;
  lugar: string;
  proposito: string;
  condicionSalida: string;
  minutoInicio: number;
  /** `null` mientras sigue abierta. */
  minutoFin: number | null;
  estado: 'abierta' | 'cerrada';
}
```

Dentro de `interface Historia`, sustituir el campo `relojNarrativo` por:

```ts
  /** Minutos transcurridos desde que empezó la partida. El reloj entero. */
  relojMinuto: number;
  /** "despejado", "lluvia fina". Lo cambia el Director; nunca es aleatorio. */
  clima: string;
```

Dentro de `interface Turno`, tras `coste`:

```ts
  /** La escena a la que pertenece. `null` en turnos anteriores a las escenas. */
  escenaId: string | null;
  /** Tres aperturas sugeridas. Vacío si no se generaron o si falló la llamada. */
  sugerencias: string[];
```

- [ ] **Step 7: Actualizar el repositorio de historias**

En `packages/server/src/db/repos/historia.ts`: en `FilaHistoria`, cambiar `reloj_narrativo: string;` por `reloj_minuto: string | number;` y añadir `clima: string;`. En `aHistoria`, cambiar la línea del reloj por:

```ts
    relojMinuto: Number(fila.reloj_minuto),
    clima: fila.clima ?? '',
```

En `crearHistoria`, sustituir la columna y el valor de `reloj_narrativo` por `reloj_minuto, clima` / `historia.relojMinuto, historia.clima`.

Sustituir `fijarRelojNarrativo` entera por:

```ts
/** Mueve el reloj y el clima a la vez: siempre cambian en el mismo momento. */
export async function fijarReloj(
  db: Db,
  historiaId: string,
  minuto: number,
  clima: string,
): Promise<void> {
  await db.query(`UPDATE historia SET reloj_minuto = $2, clima = $3 WHERE id = $1`, [
    historiaId,
    minuto,
    clima,
  ]);
}
```

En `listarHistorias`, sustituir `relojNarrativo: fila.reloj_narrativo,` por `relojMinuto: Number(fila.reloj_minuto),` y añadir `clima: fila.clima ?? '',`.

- [ ] **Step 8: Actualizar el repositorio de turnos**

En `packages/server/src/db/repos/turno.ts`: añadir a `FilaTurno`:

```ts
  escena_id: string | null;
  sugerencias: string[] | null;
```

En `aTurno`, tras `coste`:

```ts
    escenaId: fila.escena_id,
    sugerencias: fila.sugerencias ?? [],
```

En `guardarTurno`, añadir `escena_id, sugerencias` a las columnas (`$10, $11`), a las asignaciones del `DO UPDATE` (`escena_id = EXCLUDED.escena_id, sugerencias = EXCLUDED.sugerencias`) y a los valores:

```ts
      turno.escenaId,
      JSON.stringify(turno.sugerencias),
```

Y añadir al final del fichero:

```ts
/**
 * Guarda las sugerencias de un turno ya escrito.
 *
 * Van por su cuenta porque llegan del post-proceso, segundos después de que el
 * jugador ya esté leyendo. No se registran como efecto del turno: son una
 * comodidad de la interfaz, no un hecho de la ficción.
 */
export async function guardarSugerencias(
  db: Db,
  turnoId: string,
  sugerencias: string[],
): Promise<void> {
  await db.query(`UPDATE turno SET sugerencias = $2 WHERE id = $1`, [
    turnoId,
    JSON.stringify(sugerencias),
  ]);
}
```

- [ ] **Step 9: Arreglar todo lo que dejó de compilar**

Run: `npm run typecheck`

Arreglar cada error. Serán sitios que construyen `Historia` o `Turno` a mano:
- `packages/server/tests/ayuda.ts`: en `historiaDePrueba()`, cambiar `relojNarrativo: 'Primera noche'` por `relojMinuto: 0, clima: ''`; en el `guardarTurno` del sembrado, añadir `escenaId: null, sugerencias: []`.
- `packages/server/src/rutas.ts` (~línea 146): cambiar `relojNarrativo: 'El principio'` por `relojMinuto: 0, clima: ''`.
- `packages/server/src/engine/turno.ts`: añadir `escenaId: null, sugerencias: []` a los dos literales de `Turno` (el de `jugarTurno` y el de `abrirHistoria`). La Task 5 les dará el valor de verdad.
- Los ficheros de prueba que fijen `relojNarrativo`: dejarlos con `relojMinuto` / `clima`. La Task 5 rehace las pruebas del reloj en `turno.test.ts`; por ahora basta con que compilen.
- `packages/shared/src/types/api.ts`: en `HistoriaResumen`, cambiar `relojNarrativo: string` por `relojMinuto: number; clima: string;`.
- `packages/web/src/componentes/Biblioteca.tsx` y `PanelEscena.tsx`: donde pintan `relojNarrativo`, dejar de momento `{h.relojMinuto}` para que compile. La Task 6 pone la cabecera de verdad.
- `packages/server/src/engine/postproceso.ts`, `precarga.ts` y los tres prompts: siguen usando `entrada.historia.relojNarrativo`. Cambiarlo por `momento` es la Task 5; por ahora, dejar en `EntradaDirector` el campo `relojNarrativo: string` y alimentarlo desde `precarga` con `String(historia.relojMinuto)`. Es feo y dura una tarea.

Repetir hasta que `npm run typecheck` salga limpio.

- [ ] **Step 10: Ejecutar la batería entera**

Run: `npm test`
Expected: PASS, incluidas las nuevas de `escena.test.ts`.

- [ ] **Step 11: Commit**

```bash
git add -A
git commit -m "La escena como tabla propia y el reloj como entero"
```

---

## Task 4: El contrato del Director

**Files:**
- Modify: `packages/shared/src/types/director.ts`
- Modify: `packages/server/src/engine/prompts/director.ts`
- Modify: `packages/server/src/llm/demo.ts`
- Test: `packages/server/tests/director.test.ts`

**Interfaces:**
- Consumes: `BandaAvance`, `DestinoSalto` (Task 1).
- Produces:
  - `DecisionDirector.escena: { accion: 'continua' | 'corta'; salto: { hasta: DestinoSalto; etiqueta: string } | null; nueva: { titulo; lugar; proposito; condicionSalida } | null }`
  - `DecisionDirector.avance: BandaAvance`
  - `DecisionDirector.clima: string | null`
  - `EntradaDirector.historia.momento: string`, `.relojMinuto: number`
  - `EntradaDirector.escenaActual: { titulo; lugar; proposito; condicionSalida; turnos: number; minutos: number } | null`

- [ ] **Step 1: Escribir la prueba que falla**

Añadir a `packages/server/tests/director.test.ts`:

```ts
it('la decisión de emergencia continúa la escena y avanza poco', () => {
  const decision = decisionDeEmergencia(['kaede']);
  expect(decision.escena.accion).toBe('continua');
  expect(decision.escena.nueva).toBeNull();
  expect(decision.escena.salto).toBeNull();
  expect(decision.avance).toBe('breve');
  expect(decision.clima).toBeNull();
});

it('el esquema acepta un corte con salto y escena nueva', () => {
  const resultado = DecisionDirectorEsquema.safeParse({
    ...decisionDeEmergencia([]),
    escena: {
      accion: 'corta',
      salto: { hasta: 'dia_siguiente', etiqueta: 'a la mañana siguiente' },
      nueva: {
        titulo: 'El patio al amanecer',
        lugar: 'Patio de U.A.',
        proposito: 'Que veas quién no ha dormido',
        condicionSalida: 'Cuando empiece la primera clase',
      },
    },
  });
  expect(resultado.success).toBe(true);
});

it('el esquema rechaza un corte sin escena a la que aterrizar', () => {
  const resultado = DecisionDirectorEsquema.safeParse({
    ...decisionDeEmergencia([]),
    escena: { accion: 'corta', salto: null, nueva: null },
  });
  expect(resultado.success).toBe(false);
});

it('el prompt le enseña al Director cuánto lleva durando la escena', () => {
  const entrada = entradaDePrueba();
  const mensaje = mensajeVolatilDirector({
    ...entrada,
    escenaActual: {
      titulo: 'El asiento vacío',
      lugar: 'Aula 1-A',
      proposito: 'Que descubras que Kaede miente',
      condicionSalida: 'Cuando suene el timbre',
      turnos: 6,
      minutos: 22,
    },
  });
  expect(mensaje).toContain('Lleva 6 turnos y 22 minutos');
  expect(mensaje).toContain('Que descubras que Kaede miente');
});
```

Si `entradaDePrueba()` no existe en ese fichero, escribir un literal `EntradaDirector` completo en su lugar y reutilizarlo.

- [ ] **Step 2: Ejecutar y ver que falla**

Run: `npm test -- director`
Expected: FAIL — `escena` no existe en `DecisionDirector`.

- [ ] **Step 3: Ampliar el esquema**

En `packages/shared/src/types/director.ts`, importar los tipos de tiempo y añadir los esquemas antes de `DecisionDirectorEsquema`:

```ts
import type { BandaAvance, DestinoSalto } from './tiempo.js';

export const BandaAvanceEsquema = z.enum(['instante', 'breve', 'escena', 'largo']);

export const DestinoSaltoEsquema = z.enum([
  'mas_tarde',
  'esa_tarde',
  'esa_noche',
  'dia_siguiente',
  'dias_despues',
  'semana_despues',
]);

const EscenaNuevaEsquema = z.object({
  titulo: z.string().min(1),
  lugar: z.string().min(1),
  proposito: z.string().min(1),
  condicionSalida: z.string().min(1),
});
```

Dentro de `DecisionDirectorEsquema`, tras `notaParaNarrador`:

```ts
  /**
   * Continuar la escena o cortarla.
   *
   * No existe «cerrar» a secas: un corte siempre aterriza en algún sitio,
   * porque una escena nunca se cierra hacia la nada.
   */
  escena: z
    .object({
      accion: z.enum(['continua', 'corta']),
      salto: z
        .object({ hasta: DestinoSaltoEsquema, etiqueta: z.string().min(1) })
        .nullable(),
      nueva: EscenaNuevaEsquema.nullable(),
    })
    .refine((e) => e.accion === 'continua' || (e.salto !== null && e.nueva !== null), {
      message: 'Un corte necesita destino y escena nueva: no se cierra hacia la nada',
    }),

  /**
   * Cuánto tiempo cubre este turno. Nunca una hora: el motor hace la cuenta.
   * Se ignora cuando la acción es 'corta' — ahí manda el salto.
   */
  avance: BandaAvanceEsquema,

  /** Solo si el tiempo cambia de verdad. `null` deja el que había. */
  clima: z.string().nullable(),
```

En `decisionDeEmergencia`, añadir al objeto devuelto:

```ts
    notaParaNarrador: 'Continúa la escena con naturalidad, sin introducir elementos nuevos.',
    escena: { accion: 'continua', salto: null, nueva: null },
    avance: 'breve',
    clima: null,
```

Y en `EntradaDirector`, sustituir el bloque `historia` y añadir `escenaActual`:

```ts
  historia: {
    nombreJugador: string;
    descripcionJugador: string;
    /** Ya formateado: "D3 · Jueves 9 de abril · 15:20 · despejado". */
    momento: string;
    /** El reloj en crudo, para que el motor calcule sin reformatear. */
    relojMinuto: number;
  };
  /** La escena en curso y cuánto lleva durando. `null` solo antes de la primera. */
  escenaActual: {
    titulo: string;
    lugar: string;
    proposito: string;
    condicionSalida: string;
    turnos: number;
    minutos: number;
  } | null;
```

Marcar `BandaAvance` y `DestinoSalto` como usados exportando los tipos derivados:

```ts
export type { BandaAvance, DestinoSalto };
```

- [ ] **Step 4: Enseñarle al Director a usarlo**

En `packages/server/src/engine/prompts/director.ts`, dentro de `INSTRUCCIONES`, antes de «# La nota para el Narrador»:

```
# El ritmo: cuándo cortar

Cada turno decides si la escena **continúa** o si **cortas**.

Una escena tiene un propósito, y cuando ese propósito se cumple, se acabó.
Córtala aunque el jugador esté cómodo: una novela avanza sobre todo por lo que
NO cuenta, y quedarse dentro de una escena agotada es el error que hace que
leer se vuelva lento.

- Una escena típica dura entre tres y seis turnos.
- Si pasa de ocho, necesitas una razón concreta y tienes que nombrarla en la
  nota para el Narrador.
- Al cortar, declaras a dónde saltas y qué escena abres: título, lugar,
  propósito y qué la cerrará. Un corte siempre aterriza en algún sitio.

Destinos de salto: 'mas_tarde', 'esa_tarde', 'esa_noche' son del mismo día.
'dia_siguiente', 'dias_despues' y 'semana_despues' cruzan a otro día — esos NO
los ejecuta el motor por su cuenta: se los ofrece al jugador, que decide. Así
que si cortas cruzando de día, escribe el final de la escena actual en la nota
para el Narrador: puede que el salto no ocurra todavía.

# El tiempo que cubre el turno

Elige una banda en 'avance'. **Nunca escribas una hora**: el motor hace la
cuenta y lleva el calendario.

- 'instante': un golpe, una puerta que se abre.
- 'breve': un cruce de frases.
- 'escena': una conversación entera, un trayecto.
- 'largo': una clase, una comida, un entrenamiento.

Se ignora si cortas: ahí el tiempo lo pone el salto.

El clima solo se toca si cambia de verdad ('clima'). Si no, déjalo a null: un
chaparrón que contradice la prosa es peor que un cielo que no cambia.
```

En `mensajeVolatilDirector`, añadir el bloque de escena al principio del texto devuelto, justo tras la línea de `**Cuándo:**`. Sustituir esa sección entera por:

```ts
  const escena = entrada.escenaActual
    ? `\n## Esta escena\n\n` +
      `${entrada.escenaActual.titulo} — ${entrada.escenaActual.lugar}\n` +
      `Propósito: ${entrada.escenaActual.proposito || '(sin declarar)'}\n` +
      `Se cierra cuando: ${entrada.escenaActual.condicionSalida || '(sin declarar)'}\n` +
      `Lleva ${entrada.escenaActual.turnos} turnos y ${entrada.escenaActual.minutos} minutos.\n`
    : '\n## Esta escena\n\n(ninguna abierta todavía: abre una cortando)\n';
```

Y en la plantilla, cambiar:

```ts
  return `# Momento

**Protagonista:** ${entrada.historia.nombreJugador} — ${entrada.historia.descripcionJugador}
**Cuándo:** ${entrada.historia.momento}
${escena}
## Ahora mismo en escena
```

- [ ] **Step 5: Actualizar el narrador simulado**

En `packages/server/src/llm/demo.ts`, dentro del objeto que devuelve `decisionDeDemostracion`, añadir:

```ts
    notaParaNarrador: 'Narrador simulado: escena de relleno.',
    // El simulado corta cada cinco turnos: suficiente para que las pruebas de
    // ritmo vean escenas abrirse y cerrarse sin depender del modelo real.
    escena: cortaAhora
      ? {
          accion: 'corta' as const,
          salto: { hasta: 'mas_tarde' as const, etiqueta: 'un rato después' },
          nueva: {
            titulo: 'Otro sitio del tren',
            lugar: 'vagón 4',
            proposito: 'Que el trayecto siga y algo cambie de sitio',
            condicionSalida: 'Cuando alguien vuelva a hablar',
          },
        }
      : { accion: 'continua' as const, salto: null, nueva: null },
    avance: (['instante', 'breve', 'escena', 'largo'] as const)[accion.length % 4]!,
    clima: null,
```

Y antes del `return`, calcular `cortaAhora` leyendo la presión de escena del propio prompt:

```ts
  // El simulado lee el prompt igual que hace con todo lo demás: si la escena
  // lleva cinco turnos o más, corta.
  const turnosDeEscena = Number(prompt.match(/Lleva (\d+) turnos/)?.[1] ?? 0);
  const cortaAhora = turnosDeEscena >= 5;
```

- [ ] **Step 6: Ejecutar y ver que pasa**

Run: `npm test -- director`
Expected: PASS.

- [ ] **Step 7: Comprobar los tipos**

Run: `npm run typecheck`
Expected: errores en `precarga.ts` (falta `momento`, `relojMinuto`, `escenaActual`) y en los prompts que usan `relojNarrativo`. Se arreglan en la Task 5; si bloquean, alimentar `momento: String(historia.relojMinuto)`, `relojMinuto: historia.relojMinuto`, `escenaActual: null` de forma provisional y seguir.

- [ ] **Step 8: Commit**

```bash
git add -A
git commit -m "El Director decide si la escena continua o se corta"
```

---

## Task 5: Enganchar el reloj y la escena al turno

El corazón del Paso 1. Aquí el reloj empieza a moverse de verdad y el rebobinado tiene que seguir siendo exacto.

**Files:**
- Create: `packages/server/src/engine/ritmo.ts`
- Modify: `packages/server/src/engine/precarga.ts`
- Modify: `packages/server/src/engine/turno.ts`
- Modify: `packages/server/src/engine/postproceso.ts`
- Modify: `packages/server/src/engine/prompts/narrador.ts`, `extractor.ts`
- Test: `packages/server/tests/ritmo.test.ts` (crear), `packages/server/tests/turno.test.ts` (ajustar)

**Interfaces:**
- Consumes: `momentoDe`, `formatearMomento`, `minutosDeBanda`, `bandaEfectiva` (Task 1); repositorio de escenas (Task 3); `DecisionDirector.escena/avance/clima` (Task 4).
- Produces:
  - `interface ResolucionRitmo { minutoNuevo: number; minutosTranscurridos: number; clima: string; escenaId: string; escenaNueva: Escena | null; escenaACerrar: string | null }`
  - `resolverRitmo(opciones): ResolucionRitmo` — puro, recibe el estado ya leído.
  - `aplicarRitmo(db, turnoId, historiaId, resolucion): Promise<void>` — escribe registrando efectos.
  - `instantesSeguidosEn(rama: Turno[]): number`

- [ ] **Step 1: Escribir la prueba que falla**

Crear `packages/server/tests/ritmo.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import type { Escena } from '@umbral/shared';
import { CALENDARIO_POR_DEFECTO } from '../src/engine/reloj.js';
import { instantesSeguidosEn, resolverRitmo } from '../src/engine/ritmo.js';
import { decisionDeEmergencia } from '@umbral/shared';

const ESCENA_ABIERTA: Escena = {
  id: 'esc-1',
  historiaId: 'h',
  indice: 1,
  titulo: 'El asiento vacío',
  lugar: 'Aula 1-A',
  proposito: 'Que descubras que Kaede miente',
  condicionSalida: 'Cuando suene el timbre',
  minutoInicio: 0,
  minutoFin: null,
  estado: 'abierta',
};

const base = {
  calendario: CALENDARIO_POR_DEFECTO,
  relojActual: 100,
  climaActual: 'despejado',
  escenaAbierta: ESCENA_ABIERTA,
  siguienteIndice: 2,
  instantesSeguidos: 0,
  nuevoIdEscena: () => 'esc-2',
  aleatorio: () => 0,
};

describe('resolverRitmo: continuar', () => {
  it('avanza el reloj según la banda y se queda en la escena', () => {
    const r = resolverRitmo({
      ...base,
      decision: { ...decisionDeEmergencia([]), avance: 'escena' },
    });
    expect(r.minutosTranscurridos).toBe(12);
    expect(r.minutoNuevo).toBe(112);
    expect(r.escenaId).toBe('esc-1');
    expect(r.escenaNueva).toBeNull();
    expect(r.escenaACerrar).toBeNull();
  });

  it('el cuarto instante seguido se convierte en breve', () => {
    const r = resolverRitmo({
      ...base,
      instantesSeguidos: 3,
      decision: { ...decisionDeEmergencia([]), avance: 'instante' },
    });
    expect(r.minutosTranscurridos).toBe(3);
  });

  it('el clima solo cambia si el Director lo cambia', () => {
    const igual = resolverRitmo({
      ...base,
      decision: { ...decisionDeEmergencia([]), clima: null },
    });
    expect(igual.clima).toBe('despejado');

    const distinto = resolverRitmo({
      ...base,
      decision: { ...decisionDeEmergencia([]), clima: 'lluvia fina' },
    });
    expect(distinto.clima).toBe('lluvia fina');
  });

  it('sin escena abierta, abre una aunque el Director diga continuar', () => {
    const r = resolverRitmo({ ...base, escenaAbierta: null, decision: decisionDeEmergencia([]) });
    expect(r.escenaNueva).not.toBeNull();
    expect(r.escenaId).toBe('esc-2');
  });
});

describe('resolverRitmo: cortar dentro del día', () => {
  const corte = {
    ...decisionDeEmergencia([]),
    escena: {
      accion: 'corta' as const,
      salto: { hasta: 'esa_tarde' as const, etiqueta: 'esa tarde' },
      nueva: {
        titulo: 'El patio',
        lugar: 'Patio de U.A.',
        proposito: 'Que veas quién se queda solo',
        condicionSalida: 'Cuando alguien te hable',
      },
    },
  };

  it('cierra la anterior, abre la nueva y mueve el reloj', () => {
    const r = resolverRitmo({ ...base, decision: corte });
    expect(r.escenaACerrar).toBe('esc-1');
    expect(r.escenaNueva?.titulo).toBe('El patio');
    expect(r.escenaId).toBe('esc-2');
    // 08:20 + 100 min = 10:00; 'esa_tarde' aterriza a las 15:00 del mismo día.
    expect(r.minutoNuevo).toBe(6 * 60 + 40);
    expect(r.ofertaDeSalto).toBeNull();
  });
});

describe('resolverRitmo: cortar cruzando de día', () => {
  const corteNocturno = {
    ...decisionDeEmergencia([]),
    escena: {
      accion: 'corta' as const,
      salto: { hasta: 'dia_siguiente' as const, etiqueta: 'a la mañana siguiente' },
      nueva: {
        titulo: 'El patio al amanecer',
        lugar: 'Patio de U.A.',
        proposito: 'Que veas quién no ha dormido',
        condicionSalida: 'Cuando empiece la clase',
      },
    },
  };

  it('no ejecuta el salto: lo ofrece', () => {
    const r = resolverRitmo({ ...base, decision: corteNocturno });
    expect(r.ofertaDeSalto).toEqual({
      hasta: 'dia_siguiente',
      etiqueta: 'a la mañana siguiente',
    });
    expect(r.escenaACerrar).toBeNull();
    expect(r.escenaNueva).toBeNull();
    expect(r.escenaId).toBe('esc-1');
  });

  it('el reloj avanza poco, no catorce horas', () => {
    const r = resolverRitmo({ ...base, decision: corteNocturno });
    expect(r.minutosTranscurridos).toBeLessThan(30);
    expect(r.minutoNuevo).toBeGreaterThan(base.relojActual);
  });
});

describe('instantesSeguidosEn', () => {
  const turno = (avance: string) =>
    ({ decisionDirector: { avance } }) as never;

  it('cuenta los instantes al final de la rama', () => {
    expect(instantesSeguidosEn([turno('instante'), turno('instante')])).toBe(2);
  });

  it('una banda distinta reinicia la cuenta', () => {
    expect(instantesSeguidosEn([turno('instante'), turno('largo')])).toBe(0);
  });

  it('una rama vacía son cero', () => {
    expect(instantesSeguidosEn([])).toBe(0);
  });
});
```

- [ ] **Step 2: Ejecutar y ver que falla**

Run: `npm test -- ritmo`
Expected: FAIL — no existe `../src/engine/ritmo.js`.

- [ ] **Step 3: Añadir los saltos al reloj**

En `packages/server/src/engine/reloj.ts`, añadir al final:

```ts
/** Los tres destinos que se quedan dentro del día. */
const SALTOS_MISMO_DIA: DestinoSalto[] = ['mas_tarde', 'esa_tarde', 'esa_noche'];

export function cruzaDeDia(destino: DestinoSalto): boolean {
  return !SALTOS_MISMO_DIA.includes(destino);
}

/** Hora de aterrizaje de cada destino, en minutos desde medianoche. */
const FRANJAS: Record<DestinoSalto, [number, number] | null> = {
  mas_tarde: null, // relativo: +2 a +4 horas
  esa_tarde: [15 * 60, 17 * 60],
  esa_noche: [20 * 60, 22 * 60],
  dia_siguiente: [7 * 60 + 30, 9 * 60],
  dias_despues: [8 * 60, 10 * 60],
  semana_despues: [8 * 60, 10 * 60],
};

const DIAS_ADELANTE: Record<DestinoSalto, [number, number]> = {
  mas_tarde: [0, 0],
  esa_tarde: [0, 0],
  esa_noche: [0, 0],
  dia_siguiente: [1, 1],
  dias_despues: [2, 4],
  semana_despues: [7, 9],
};

const entre = (min: number, max: number, aleatorio: () => number) =>
  min + Math.floor(aleatorio() * (max - min + 1));

/**
 * Convierte un destino semántico en un minuto concreto.
 *
 * Devuelve también el destino **efectivo**: 'mas_tarde' desde las once de la
 * noche cruzaría medianoche, y entonces deja de ser un salto del mismo día y
 * pasa a ser uno que hay que ofrecer al jugador. Quien llama necesita saberlo.
 */
export function minutoDeSalto(
  calendario: Calendario,
  ahora: number,
  destino: DestinoSalto,
  aleatorio: () => number = Math.random,
): { minuto: number; destinoEfectivo: DestinoSalto } {
  const m = momentoDe(calendario, ahora);
  const minutoDelDia = m.hora * 60 + m.minuto;

  if (destino === 'mas_tarde') {
    const salto = entre(120, 240, aleatorio);
    return minutoDelDia + salto >= MINUTOS_POR_DIA
      ? minutoDeSalto(calendario, ahora, 'dia_siguiente', aleatorio)
      : { minuto: ahora + salto, destinoEfectivo: 'mas_tarde' };
  }

  const franja = FRANJAS[destino]!;
  const [diasMin, diasMax] = DIAS_ADELANTE[destino];
  const dias = entre(diasMin, diasMax, aleatorio);
  const horaObjetivo = entre(franja[0], franja[1], aleatorio);

  let minuto = ahora - minutoDelDia + dias * MINUTOS_POR_DIA + horaObjetivo;

  // Un salto siempre avanza. Pedir 'esa tarde' a las seis de la tarde empuja
  // al día siguiente en vez de retroceder el reloj.
  if (minuto <= ahora) minuto += MINUTOS_POR_DIA;

  const destinoEfectivo = mismoDiaCalendario(calendario, ahora, minuto)
    ? destino
    : cruzaDeDia(destino)
      ? destino
      : 'dia_siguiente';

  return { minuto, destinoEfectivo };
}
```

- [ ] **Step 4: Escribir el resolutor de ritmo**

Crear `packages/server/src/engine/ritmo.ts`:

```ts
/**
 * Qué le pasa al reloj y a la escena en este turno.
 *
 * Partido en dos mitades a propósito:
 *
 * - `resolverRitmo` es **puro**: recibe el estado ya leído y devuelve qué
 *   debería pasar. Se puede probar entero sin base de datos.
 * - `aplicarRitmo` **escribe**, y lo hace registrando cada cambio para que el
 *   rebobinado siga siendo exacto.
 *
 * La separación importa porque la decisión se necesita ANTES de narrar —el
 * Narrador tiene que saber el propósito de la escena y si abre tras un salto—
 * pero no se puede escribir hasta DESPUÉS, porque los efectos cuelgan de un
 * turno que todavía no existe.
 */

import type {
  Calendario,
  DecisionDirector,
  DestinoSalto,
  Escena,
  Turno,
} from '@umbral/shared';
import type { Db } from '../db/client.js';
import { nuevoId } from '../util/id.js';
import { registrarCambio } from '../db/repos/efecto.js';
import { abrirEscena, cerrarEscena } from '../db/repos/escena.js';
import { fijarReloj } from '../db/repos/historia.js';
import { bandaEfectiva, cruzaDeDia, minutoDeSalto, minutosDeBanda } from './reloj.js';

export interface OpcionesRitmo {
  decision: DecisionDirector;
  calendario: Calendario;
  relojActual: number;
  climaActual: string;
  escenaAbierta: Escena | null;
  siguienteIndice: number;
  /** Cuántos `instante` seguidos lleva la rama. Lo calcula `instantesSeguidosEn`. */
  instantesSeguidos: number;
  nuevoIdEscena?: () => string;
  aleatorio?: () => number;
}

export interface ResolucionRitmo {
  minutoNuevo: number;
  minutosTranscurridos: number;
  clima: string;
  /** La escena a la que pertenece este turno. */
  escenaId: string;
  /** La escena que hay que crear, si el turno abre una. */
  escenaNueva: Escena | null;
  /** El id de la escena que hay que cerrar, si el turno corta. */
  escenaACerrar: string | null;
  /**
   * El salto que NO se ha ejecutado porque cruza de día.
   *
   * Viaja dentro de la decisión del turno y el lector lo ofrece al jugador.
   * Es toda la mitad del híbrido que le devuelve el control del ritmo.
   */
  ofertaDeSalto: { hasta: DestinoSalto; etiqueta: string } | null;
  /** Si este turno abre tras un salto, cuánto tiempo hay que barrer. */
  minutosDelSalto: number;
}

export function resolverRitmo(opciones: OpcionesRitmo): ResolucionRitmo {
  const {
    decision,
    calendario,
    relojActual,
    climaActual,
    escenaAbierta,
    siguienteIndice,
    instantesSeguidos,
  } = opciones;

  const nuevoIdEscena = opciones.nuevoIdEscena ?? (() => nuevoId('esc'));
  const aleatorio = opciones.aleatorio ?? Math.random;
  const clima = decision.clima ?? climaActual;

  const corta = decision.escena.accion === 'corta' && decision.escena.salto && decision.escena.nueva;

  // --- El corte que cruza de día: se ofrece, no se ejecuta ------------------
  if (corta && cruzaDeDia(decision.escena.salto!.hasta)) {
    const minutos = minutosDeBanda(bandaEfectiva(decision.avance, instantesSeguidos), aleatorio);
    return {
      minutoNuevo: relojActual + minutos,
      minutosTranscurridos: minutos,
      clima,
      escenaId: escenaAbierta?.id ?? '',
      escenaNueva: escenaAbierta ? null : escenaDeRelleno(opciones, nuevoIdEscena, relojActual),
      escenaACerrar: null,
      ofertaDeSalto: {
        hasta: decision.escena.salto!.hasta,
        etiqueta: decision.escena.salto!.etiqueta,
      },
      minutosDelSalto: 0,
    };
  }

  // --- El corte del mismo día: se ejecuta -----------------------------------
  if (corta) {
    const { minuto } = minutoDeSalto(
      calendario,
      relojActual,
      decision.escena.salto!.hasta,
      aleatorio,
    );
    const nueva: Escena = {
      id: nuevoIdEscena(),
      historiaId: escenaAbierta?.historiaId ?? '',
      indice: siguienteIndice,
      titulo: decision.escena.nueva!.titulo,
      lugar: decision.escena.nueva!.lugar,
      proposito: decision.escena.nueva!.proposito,
      condicionSalida: decision.escena.nueva!.condicionSalida,
      minutoInicio: minuto,
      minutoFin: null,
      estado: 'abierta',
    };
    return {
      minutoNuevo: minuto,
      minutosTranscurridos: minuto - relojActual,
      clima,
      escenaId: nueva.id,
      escenaNueva: nueva,
      escenaACerrar: escenaAbierta?.id ?? null,
      ofertaDeSalto: null,
      minutosDelSalto: minuto - relojActual,
    };
  }

  // --- Continuar -----------------------------------------------------------
  const minutos = minutosDeBanda(bandaEfectiva(decision.avance, instantesSeguidos), aleatorio);
  const nueva = escenaAbierta ? null : escenaDeRelleno(opciones, nuevoIdEscena, relojActual);

  return {
    minutoNuevo: relojActual + minutos,
    minutosTranscurridos: minutos,
    clima,
    escenaId: escenaAbierta?.id ?? nueva!.id,
    escenaNueva: nueva,
    escenaACerrar: null,
    ofertaDeSalto: null,
    minutosDelSalto: 0,
  };
}

/**
 * Una escena mínima para cuando no hay ninguna abierta y el Director no la ha
 * declarado. Pasa en el primer turno tras migrar una partida vieja: mejor una
 * escena sin propósito que un turno huérfano.
 */
function escenaDeRelleno(
  opciones: OpcionesRitmo,
  nuevoIdEscena: () => string,
  minuto: number,
): Escena {
  return {
    id: nuevoIdEscena(),
    historiaId: opciones.escenaAbierta?.historiaId ?? '',
    indice: opciones.siguienteIndice,
    titulo: 'La escena en curso',
    lugar: '',
    proposito: '',
    condicionSalida: '',
    minutoInicio: minuto,
    minutoFin: null,
    estado: 'abierta',
  };
}

/** Cuántos `instante` seguidos hay al final de la rama activa. */
export function instantesSeguidosEn(rama: Turno[]): number {
  let cuenta = 0;
  for (let i = rama.length - 1; i >= 0; i--) {
    const avance = rama[i]?.decisionDirector?.avance;
    if (avance !== 'instante') break;
    cuenta++;
  }
  return cuenta;
}

/**
 * Escribe lo que `resolverRitmo` decidió.
 *
 * Se llama DESPUÉS de guardar el turno: cada cambio se registra contra él,
 * y `efecto_turno` tiene clave foránea al turno.
 */
export async function aplicarRitmo(
  db: Db,
  turnoId: string,
  historiaId: string,
  resolucion: ResolucionRitmo,
): Promise<void> {
  if (resolucion.escenaNueva) {
    await registrarCambio(db, turnoId, 'escena', [resolucion.escenaNueva.id]);
    await abrirEscena(db, { ...resolucion.escenaNueva, historiaId });
  }

  if (resolucion.escenaACerrar) {
    await registrarCambio(db, turnoId, 'escena', [resolucion.escenaACerrar]);
    // La escena anterior termina donde estaba el reloj antes del salto, no
    // donde aterriza: el hueco pertenece al blanco entre escenas.
    await cerrarEscena(
      db,
      resolucion.escenaACerrar,
      resolucion.minutoNuevo - resolucion.minutosDelSalto,
    );
  }

  await registrarCambio(db, turnoId, 'historia', [historiaId]);
  await fijarReloj(db, historiaId, resolucion.minutoNuevo, resolucion.clima);
}
```

- [ ] **Step 5: Ejecutar y ver que pasa**

Run: `npm test -- ritmo`
Expected: PASS.

- [ ] **Step 6: Alimentar la precarga con el momento y la escena**

En `packages/server/src/engine/precarga.ts`, importar:

```ts
import { escenaAbierta, turnosEnEscena } from '../db/repos/escena.js';
import { formatearMomento } from './reloj.js';
```

Tras leer `mundo` y la rama, añadir:

```ts
  const enCurso = await escenaAbierta(db, historia.id);
  const turnosDeEscena = enCurso ? await turnosEnEscena(db, enCurso.id) : 0;
```

Y sustituir el bloque `historia` del objeto `entrada`, añadiendo `escenaActual`:

```ts
    historia: {
      nombreJugador: historia.nombreJugador,
      descripcionJugador: historia.descripcionJugador,
      momento: formatearMomento(mundo.calendario, historia.relojMinuto, historia.clima),
      relojMinuto: historia.relojMinuto,
    },
    escenaActual: enCurso
      ? {
          titulo: enCurso.titulo,
          lugar: enCurso.lugar,
          proposito: enCurso.proposito,
          condicionSalida: enCurso.condicionSalida,
          turnos: turnosDeEscena,
          minutos: historia.relojMinuto - enCurso.minutoInicio,
        }
      : null,
```

También devolver el mundo y la escena en `ResultadoPrecarga`, que el motor los necesita:

```ts
export interface ResultadoPrecarga {
  entrada: EntradaDirector;
  turnoPadre: Turno | null;
  procedencia: Record<string, string[]>;
  candidatos: Hecho[];
  /** El calendario del mundo, para que el motor no lo vuelva a leer. */
  calendario: Calendario;
  escenaEnCurso: Escena | null;
  /** La rama activa, para contar instantes seguidos. */
  rama: Turno[];
}
```

y añadirlos al `return`:

```ts
  return {
    entrada,
    turnoPadre,
    procedencia,
    candidatos,
    calendario: mundo.calendario,
    escenaEnCurso: enCurso,
    rama,
  };
```

- [ ] **Step 7: Resolver el ritmo en el motor del turno**

En `packages/server/src/engine/turno.ts`, importar:

```ts
import { siguienteIndiceDeEscena } from '../db/repos/escena.js';
import { aplicarRitmo, instantesSeguidosEn, resolverRitmo } from './ritmo.js';
```

Recoger los campos nuevos de la precarga:

```ts
  const { entrada, turnoPadre, candidatos, calendario, escenaEnCurso, rama } =
    await montarEntradaDirector(db, { ... });
```

Tras `const { decision, uso: usoDirector, descartes } = await dirigir(...)`, y ANTES de montar el contexto del Narrador:

```ts
  // El ritmo se resuelve aquí porque el Narrador necesita saber el propósito
  // de la escena y si este pasaje abre después de un salto. Se resuelve, no se
  // escribe: escribir es más abajo, cuando el turno ya exista.
  const resolucion = resolverRitmo({
    decision,
    calendario,
    relojActual: entrada.historia.relojMinuto,
    climaActual: entrada.historia.momento.includes('·') ? '' : '',
    escenaAbierta: escenaEnCurso,
    siguienteIndice: await siguienteIndiceDeEscena(db, historiaId),
    instantesSeguidos: instantesSeguidosEn(rama),
  });
```

El `climaActual` de arriba es incorrecto a propósito para que salte a la vista: sustituirlo leyendo la historia. Añadir antes:

```ts
  const historiaActual = await obtenerHistoria(db, historiaId);
  if (!historiaActual) throw new Error(`No existe la historia ${historiaId}`);
```

y usar `climaActual: historiaActual.clima`.

Pasar la resolución al contexto del Narrador:

```ts
  const contexto = await montarContextoNarracion(
    db, historiaId, entrada, decision, candidatos, resolucion,
  );
```

En el literal de `Turno`, poner los campos nuevos:

```ts
    coste: sumarCoste(usoDirector, usoNarrador),
    escenaId: resolucion.escenaId,
    sugerencias: [],
```

Y guardar la oferta de salto dentro de la decisión que se persiste, para que viaje con el turno:

```ts
    decisionDirector: {
      ...decision,
      escena: resolucion.ofertaDeSalto
        // El corte no se ejecutó: queda como oferta para el jugador.
        ? { ...decision.escena, accion: 'continua' as const }
        : decision.escena.accion === 'corta'
          ? decision.escena
          : decision.escena,
      ofertaDeSalto: resolucion.ofertaDeSalto,
    },
```

Para que eso compile hay que añadir el campo al esquema. En `packages/shared/src/types/director.ts`, dentro de `DecisionDirectorEsquema`, tras el bloque `escena`:

```ts
  /**
   * El salto que el motor NO ejecutó porque cruzaba de día.
   *
   * Lo escribe el motor, no el modelo. Viaja dentro de la decisión porque la
   * decisión ya se guarda con el turno: así la oferta sobrevive a recargar,
   * desaparece sola cuando se escribe el turno siguiente y el rebobinado la
   * devuelve sin escribir una sola columna nueva.
   */
  ofertaDeSalto: z
    .object({ hasta: DestinoSaltoEsquema, etiqueta: z.string().min(1) })
    .nullable()
    .default(null),
```

Y en `decisionDeEmergencia`, `ofertaDeSalto: null`.

Justo después de `await guardarTurno(db, turno)` y ANTES de `fijarTurnoActual`:

```ts
  await aplicarRitmo(db, turno.id, historiaId, resolucion);
```

- [ ] **Step 8: Abrir la primera escena con la historia**

En `abrirHistoria` (mismo fichero), tras leer la historia, abrir la escena 1 y colgarle el turno raíz:

```ts
export async function abrirHistoria(
  db: Db,
  historiaId: string,
  escenaInicial: string,
  lugarInicial = '',
  tituloEscena = 'Apertura',
): Promise<Turno> {
  const historia = await obtenerHistoria(db, historiaId);
  if (!historia) throw new Error(`No existe la historia ${historiaId}`);

  // La escena de apertura no tiene propósito declarado: nadie la ha dirigido
  // todavía. El Director le pondrá uno, o la cortará, en el primer turno.
  const escena: Escena = {
    id: nuevoId('esc'),
    historiaId,
    indice: 1,
    titulo: tituloEscena,
    lugar: lugarInicial,
    proposito: '',
    condicionSalida: '',
    minutoInicio: 0,
    minutoFin: null,
    estado: 'abierta',
  };
  await abrirEscena(db, escena);

  const turno: Turno = {
    // ... igual que antes ...
    escenaId: escena.id,
    sugerencias: [],
  };
```

En `packages/server/src/rutas.ts`, pasar el lugar del mundo:

```ts
    await abrirHistoria(ctx.db, id, mundo.escenaInicial, mundo.lugarInicial, mundo.nombre);
```

- [ ] **Step 9: Quitar el reloj narrativo del extractor**

En `packages/server/src/engine/postproceso.ts`:
- Quitar `relojNarrativo: z.string(),` de `ExtraccionEsquema`.
- Quitar el bloque `// --- Reloj narrativo ---` entero y el import de `fijarRelojNarrativo`.
- En el `catch` de `extraer`, quitar `relojNarrativo` del objeto de emergencia.

En `packages/server/src/engine/prompts/extractor.ts`, cambiar `**Momento antes del pasaje:** ${entrada.historia.relojNarrativo}` por `${entrada.historia.momento}` y quitar de las instrucciones lo que pida devolver `relojNarrativo`.

En `packages/server/src/llm/demo.ts`, quitar `relojNarrativo` de `extraccionDeDemostracion`.

- [ ] **Step 10: Pasar el momento al Narrador**

En `packages/server/src/engine/prompts/narrador.ts`, cambiar `**Cuándo:** ${entrada.historia.relojNarrativo}` por `**Cuándo:** ${entrada.historia.momento}`.

Ampliar `ContextoNarrador` con la resolución y pintar el propósito de la escena:

```ts
export interface ContextoNarrador {
  entrada: EntradaDirector;
  decision: DecisionDirector;
  expedientes: Personaje[];
  memorias: Hecho[];
  estados: Record<string, { ubicacion: string | null; situacionActual: string }>;
  /** Qué escena es esta y si abre después de un salto. */
  ritmo: { proposito: string; lugar: string; minutosDelSalto: number; etiquetaSalto: string };
}
```

En `mensajeVolatilNarrador`, tras el bloque «Intención de esta escena»:

```ts
  const proposito = contexto.ritmo.proposito
    ? `\n**Para qué sirve esta escena:** ${contexto.ritmo.proposito}\n` +
      `Lo que no apunte ahí, resúmelo o déjalo fuera.\n`
    : '';
```

y añadirlo a la plantilla justo debajo de `${decision.notaParaNarrador}`.

En `montarContextoNarracion` (en `packages/server/src/engine/narrador.ts`), aceptar la resolución como parámetro y rellenar `ritmo`:

```ts
    ritmo: {
      proposito: resolucion.escenaNueva?.proposito ?? escenaEnCurso?.proposito ?? '',
      lugar: resolucion.escenaNueva?.lugar ?? escenaEnCurso?.lugar ?? '',
      minutosDelSalto: resolucion.minutosDelSalto,
      etiquetaSalto: decision.escena.salto?.etiqueta ?? '',
    },
```

- [ ] **Step 11: Ajustar las pruebas del turno**

En `packages/server/tests/turno.test.ts`, sustituir las tres pruebas que comprueban `relojNarrativo` por:

```ts
it('el reloj avanza con cada turno y nunca retrocede', async () => {
  const { db } = await sembrar();
  guionar(decision(), 'Uno.', extraccion({}));
  guionar(decision(), 'Dos.', extraccion({}));

  const relojes: number[] = [];
  for (let i = 0; i < 2; i++) {
    await jugarTurnoCompleto({ db, proveedor, historiaId: HISTORIA_ID, entradaJugador: 'sigo' });
    relojes.push((await obtenerHistoria(db, HISTORIA_ID))!.relojMinuto);
  }

  expect(relojes[0]).toBeGreaterThan(0);
  expect(relojes[1]).toBeGreaterThan(relojes[0]!);
});

it('rebobinar devuelve el reloj al minuto exacto', async () => {
  const { db } = await sembrar();
  guionar(decision(), 'Uno.', extraccion({}));
  await jugarTurnoCompleto({ db, proveedor, historiaId: HISTORIA_ID, entradaJugador: 'sigo' });
  const antes = (await obtenerHistoria(db, HISTORIA_ID))!.relojMinuto;

  guionar(decision(), 'Dos.', extraccion({}));
  const segundo = await jugarTurnoCompleto({
    db, proveedor, historiaId: HISTORIA_ID, entradaJugador: 'otra vez',
  });
  expect((await obtenerHistoria(db, HISTORIA_ID))!.relojMinuto).toBeGreaterThan(antes);

  await rebobinar(db, segundo.id);
  expect((await obtenerHistoria(db, HISTORIA_ID))!.relojMinuto).toBe(antes);
});

it('rebobinar por encima de un borde de escena borra la escena nueva', async () => {
  const { db } = await sembrar();
  // El narrador simulado corta al quinto turno de una escena.
  for (let i = 0; i < 6; i++) {
    guionar(decision(), `Pasaje ${i}.`, extraccion({}));
    await jugarTurnoCompleto({ db, proveedor, historiaId: HISTORIA_ID, entradaJugador: 'sigo' });
  }
  const escenasAntes = await escenasDe(db, HISTORIA_ID);
  expect(escenasAntes.length).toBeGreaterThan(1);

  const historia = await obtenerHistoria(db, HISTORIA_ID);
  await rebobinar(db, historia!.turnoActualId!);

  const escenasDespues = await escenasDe(db, HISTORIA_ID);
  expect(escenasDespues.length).toBeLessThanOrEqual(escenasAntes.length);
  expect(escenasDespues.filter((e) => e.estado === 'abierta')).toHaveLength(1);
});
```

Adaptar `decision()` y `extraccion()` del fichero para que incluyan los campos nuevos (`escena`, `avance`, `clima`, `ofertaDeSalto`) y ya no `relojNarrativo`.

- [ ] **Step 12: Ejecutar la batería entera**

Run: `npm test`
Expected: PASS. Si falla el rebobinado de escenas, comprobar que `escena` está en `CLAVES_POR_TABLA` y que `aplicarRitmo` llama a `registrarCambio` antes de cada escritura.

- [ ] **Step 13: Comprobar los tipos**

Run: `npm run typecheck`
Expected: sin errores.

- [ ] **Step 14: Commit**

```bash
git add -A
git commit -m "El reloj y la escena se mueven con el turno, y el rebobinado los devuelve"
```

---

## Task 6: La cabecera en el lector

**Files:**
- Create: `packages/web/src/componentes/MarcaDeEscena.tsx`
- Modify: `packages/shared/src/types/api.ts`
- Modify: `packages/server/src/servicios/historia.ts`
- Modify: `packages/web/src/componentes/Lector.tsx`, `PanelEscena.tsx`, `Biblioteca.tsx`
- Modify: `packages/web/src/estilos.css`
- Test: `packages/server/tests/api.test.ts`

**Interfaces:**
- Consumes: `escenasDe` (Task 3), `formatearMomento` (Task 1).
- Produces:
  - `HistoriaCompleta.escenas: Escena[]`
  - `HistoriaCompleta.momentos: Record<string, string>` — turnoId → cabecera ya formateada.
  - `<MarcaDeEscena momento={string} lugar={string} />`

- [ ] **Step 1: Escribir la prueba que falla**

Añadir a `packages/server/tests/api.test.ts`:

```ts
it('la historia completa trae sus escenas y el momento de cada turno', async () => {
  const { app, historiaId } = await appDePrueba();

  const respuesta = await app.inject({ method: 'GET', url: `/api/historias/${historiaId}` });
  const cuerpo = respuesta.json() as HistoriaCompleta;

  expect(cuerpo.escenas.length).toBeGreaterThan(0);
  const primerTurno = cuerpo.rama[0]!;
  expect(cuerpo.momentos[primerTurno.id]).toMatch(/^D1 · /);
});
```

Reutilizar el ayudante de arranque de la aplicación que ya use ese fichero.

- [ ] **Step 2: Ejecutar y ver que falla**

Run: `npm test -- api`
Expected: FAIL — `escenas` no existe en `HistoriaCompleta`.

- [ ] **Step 3: Ampliar el contrato de la API**

En `packages/shared/src/types/api.ts`, importar `Escena` y añadir a `HistoriaCompleta`:

```ts
  /** Las escenas de la partida, en orden. La última abierta es la actual. */
  escenas: Escena[];
  /**
   * La cabecera ya formateada de cada turno, indexada por su id.
   *
   * Se calcula en el servidor y no en el lector porque el formateo necesita el
   * calendario del mundo, y mandar el calendario entero al navegador para que
   * repita la aritmética es duplicar la única fuente de verdad del reloj.
   */
  momentos: Record<string, string>;
```

En `HistoriaResumen`, dejar `relojMinuto` y `clima` y añadir `momento: string` (la cabecera corta para la tarjeta de la biblioteca).

- [ ] **Step 4: Rellenarlos en el servicio**

En `packages/server/src/servicios/historia.ts`, importar `escenasDe` y `formatearMomento`, y dentro de `montarHistoriaCompleta`:

```ts
  const escenas = await escenasDe(db, historiaId);
  const porEscena = new Map(escenas.map((e) => [e.id, e]));

  /*
   * El momento de cada turno.
   *
   * El reloj solo se guarda como estado actual de la historia, no por turno:
   * es un número que se mueve, no un histórico. Para los pasajes anteriores se
   * usa el minuto en que empezó su escena, que es exactamente lo que la
   * cabecera necesita — la cabecera solo aparece cuando la escena cambia.
   */
  const momentos: Record<string, string> = {};
  for (const turno of rama) {
    const escena = turno.escenaId ? porEscena.get(turno.escenaId) : undefined;
    if (!escena) continue;
    momentos[turno.id] = formatearMomento(mundo.calendario, escena.minutoInicio, historia.clima);
  }
```

y añadir `escenas, momentos` al objeto devuelto.

En `listarHistorias` (`packages/server/src/db/repos/historia.ts`), el resumen necesita el calendario del mundo: añadir `m.calendario` al `SELECT` y formatear:

```ts
    momento: formatearMomento(
      fila.calendario ?? CALENDARIO_POR_DEFECTO,
      Number(fila.reloj_minuto),
      fila.clima ?? '',
    ),
```

- [ ] **Step 5: Escribir la marca de escena**

Crear `packages/web/src/componentes/MarcaDeEscena.tsx`:

```tsx
/**
 * La cabecera de escena.
 *
 * Aparece SOLO cuando algo cambia: una escena nueva, otro sitio, otro día.
 * Dentro de una escena la hora sigue corriendo en el panel, sin interrumpir.
 *
 * Es deliberado que no salga en cada turno: seis cabeceras casi idénticas en
 * una conversación de seis turnos se convierten en ruido sobre la prosa, y la
 * cabecera existe justo para lo contrario — marcar que el libro ha pasado
 * página.
 */
export function MarcaDeEscena({ momento, lugar }: { momento: string; lugar: string }) {
  return (
    <div className="marca-escena" role="separator" aria-label={`${momento}. ${lugar}`}>
      <span className="marca-escena__momento">{momento}</span>
      {lugar ? <span className="marca-escena__lugar">{lugar}</span> : null}
    </div>
  );
}
```

- [ ] **Step 6: Pintarla en el lector**

En `packages/web/src/componentes/Lector.tsx`, importar `MarcaDeEscena` y sustituir el `map` de la rama por uno que decida cuándo sale la marca:

```tsx
            {historia.rama.map((turno, i) => {
              const anterior = historia.rama[i - 1];
              const escena = historia.escenas.find((e) => e.id === turno.escenaId);
              // La marca sale al cambiar de escena, que es lo que arrastra
              // consigo el cambio de sitio y el de día.
              const cambia = Boolean(escena) && turno.escenaId !== anterior?.escenaId;

              return (
                <div key={turno.id}>
                  {cambia ? (
                    <MarcaDeEscena
                      momento={historia.momentos[turno.id] ?? ''}
                      lugar={escena?.lugar ?? ''}
                    />
                  ) : null}
                  <Pasaje
                    turno={turno}
                    esActual={turno.id === ultimoId && !ocupado}
                    variantes={historia.variantes[turno.id]}
                    acciones={acciones}
                    ocupado={ocupado}
                  />
                </div>
              );
            })}
```

- [ ] **Step 7: Poner la hora en el panel y en la biblioteca**

En `packages/web/src/componentes/PanelEscena.tsx`, sustituir la línea de `relojNarrativo` por la escena en curso:

```tsx
        {historia.escenas.find((e) => e.estado === 'abierta')?.titulo ?? ''}
```

y, debajo, el momento del último turno:

```tsx
        <span className="etiqueta">
          {historia.momentos[historia.rama[historia.rama.length - 1]?.id ?? ''] ?? ''}
        </span>
```

En `packages/web/src/componentes/Biblioteca.tsx`, cambiar `{h.relojNarrativo}` por `{h.momento}`.

- [ ] **Step 8: Darle estilo**

En `packages/web/src/estilos.css`, junto a los demás componentes:

```css
/* La marca de escena: el filete de latón y dos líneas de máquina. Es el
   equivalente de pasar página, así que respira por arriba y por abajo. */
.marca-escena {
  margin: var(--paso-6) 0 var(--paso-5);
  padding-top: var(--paso-3);
  border-top: 1px solid var(--laton);
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.marca-escena__momento {
  font-family: var(--letra-maquina);
  font-size: 0.75rem;
  letter-spacing: 0.06em;
  color: var(--laton);
  text-transform: none;
}

.marca-escena__lugar {
  font-family: var(--letra-maquina);
  font-size: 0.75rem;
  color: var(--tinta-tenue);
}
```

Comprobar los nombres reales de las variables (`--paso-6`, `--laton`, `--letra-maquina`, `--tinta-tenue`) en la cabecera de `estilos.css` y usar los que existan.

- [ ] **Step 9: Verificar en el navegador**

Arrancar el servidor con la herramienta de vista previa (nunca con Bash) y comprobar:
- La cabecera sale en el primer pasaje y no se repite dentro de la misma escena.
- A 375 px de ancho no desborda ni parte el filete.
- En tema noche el latón sigue legible.

Run: `npm test && npm run typecheck`
Expected: PASS y sin errores.

- [ ] **Step 10: Commit**

```bash
git add -A
git commit -m "La cabecera de escena: fecha, hora y sitio cuando algo cambia"
```

---

# Paso 2 — El corte, el salto y la densidad

## Task 7: La oferta de salto en el lector

**Files:**
- Modify: `packages/server/src/rutas.ts`
- Modify: `packages/web/src/lib/api.ts`
- Modify: `packages/web/src/componentes/Lector.tsx`
- Create: `packages/web/src/componentes/OfertaDeSalto.tsx`
- Modify: `packages/web/src/estilos.css`
- Test: `packages/server/tests/api.test.ts`

**Interfaces:**
- Consumes: `DecisionDirector.ofertaDeSalto` (Task 5).
- Produces:
  - `POST /api/historias/:id/turnos` acepta `{ entradaJugador?: string; salto?: DestinoSalto }`.
  - `api.saltar(historiaId, destino)` en el cliente.
  - `<OfertaDeSalto etiqueta ocupado alAceptar />`

- [ ] **Step 1: Escribir la prueba que falla**

Añadir a `packages/server/tests/api.test.ts`:

```ts
it('se puede pedir un turno que solo salta, sin escribir nada', async () => {
  const { app, historiaId } = await appDePrueba();

  const respuesta = await app.inject({
    method: 'POST',
    url: `/api/historias/${historiaId}/turnos`,
    payload: { salto: 'dia_siguiente' },
  });

  expect(respuesta.statusCode).toBe(200);
});

it('un turno sin entrada y sin salto se rechaza', async () => {
  const { app, historiaId } = await appDePrueba();

  const respuesta = await app.inject({
    method: 'POST',
    url: `/api/historias/${historiaId}/turnos`,
    payload: {},
  });

  expect(respuesta.statusCode).toBe(400);
});
```

- [ ] **Step 2: Ejecutar y ver que falla**

Run: `npm test -- api`
Expected: FAIL — el esquema exige `entradaJugador` con `min(1)`.

- [ ] **Step 3: Aceptar el salto en la ruta**

En `packages/server/src/rutas.ts`, sustituir el esquema del cuerpo de `POST /api/historias/:id/turnos`:

```ts
    const cuerpo = z
      .object({
        entradaJugador: z.string().default(''),
        notaDelJugador: z.string().optional(),
        padreForzado: z.string().optional(),
        /**
         * Un salto pedido por el jugador: acepta la oferta del Director, o
         * corta por su cuenta desde el control de la caja de escribir.
         */
        salto: z
          .enum([
            'mas_tarde', 'esa_tarde', 'esa_noche',
            'dia_siguiente', 'dias_despues', 'semana_despues',
          ])
          .optional(),
      })
      // Un turno necesita una de las dos cosas: algo que hacer, o un salto.
      .refine((c) => c.entradaJugador.trim().length > 0 || c.salto !== undefined, {
        message: 'Falta lo que quieres hacer',
      })
      .safeParse(peticion.body);
```

y pasar `saltoPedido: cuerpo.data.salto ?? null` a `jugarTurno`.

- [ ] **Step 4: Honrar el salto en el motor**

En `packages/server/src/engine/turno.ts`, añadir a `OpcionesTurno`:

```ts
  /**
   * El salto que pide el jugador, aceptando la oferta o cortando por su
   * cuenta. Cuando viene, manda sobre lo que decida el Director: el ritmo es
   * suyo, y esa es la mitad del trato que le devuelve el control.
   */
  saltoPedido?: DestinoSalto | null;
```

y en la llamada a `resolverRitmo`, sustituir la decisión cuando el jugador ha pedido salto:

```ts
  const decisionConSalto: DecisionDirector = opciones.saltoPedido
    ? {
        ...decision,
        escena: {
          accion: 'corta',
          salto: { hasta: opciones.saltoPedido, etiqueta: etiquetaDe(opciones.saltoPedido) },
          nueva: decision.escena.nueva ?? {
            titulo: 'Más adelante',
            lugar: '',
            proposito: '',
            condicionSalida: '',
          },
        },
      }
    : decision;
```

Añadir al final del fichero:

```ts
const ETIQUETAS: Record<DestinoSalto, string> = {
  mas_tarde: 'un rato después',
  esa_tarde: 'esa tarde',
  esa_noche: 'esa noche',
  dia_siguiente: 'a la mañana siguiente',
  dias_despues: 'unos días después',
  semana_despues: 'una semana después',
};

const etiquetaDe = (destino: DestinoSalto) => ETIQUETAS[destino];
```

Y en `resolverRitmo` (`ritmo.ts`), añadir una opción que salte la comprobación de cruce de día cuando el salto viene del jugador — él ya ha dado su permiso al pulsarlo:

```ts
export interface OpcionesRitmo {
  // ... lo anterior ...
  /** El jugador pidió este salto: no hay nada que ofrecerle, ya dijo que sí. */
  saltoDelJugador?: boolean;
}
```

y en la rama del corte que cruza de día:

```ts
  if (corta && cruzaDeDia(decision.escena.salto!.hasta) && !opciones.saltoDelJugador) {
```

Pasar `saltoDelJugador: Boolean(opciones.saltoPedido)` desde `turno.ts`.

- [ ] **Step 5: Añadir el cliente**

En `packages/web/src/lib/api.ts`, dentro del objeto `api`, nada nuevo hace falta: el salto viaja por `jugarTurno`. En `Lector.tsx` se llama con `consumir(ruta, { salto: destino }, etiqueta)`.

- [ ] **Step 6: Escribir la oferta**

Crear `packages/web/src/componentes/OfertaDeSalto.tsx`:

```tsx
/**
 * La oferta de corte.
 *
 * El Director puede cerrar escenas dentro del mismo día por su cuenta —eso es
 * solo saber narrar—, pero un salto que cruza de día se ofrece en vez de
 * ejecutarse. Ahí es donde el jugador podría perder algo que le importaba: una
 * conversación a medias, alguien a quien quería seguir preguntando.
 */
export function OfertaDeSalto({
  etiqueta,
  ocupado,
  alAceptar,
}: {
  etiqueta: string;
  ocupado: boolean;
  alAceptar: () => void;
}) {
  return (
    <div className="oferta-salto">
      <span className="oferta-salto__nota">La escena se acaba aquí.</span>
      <button className="oferta-salto__boton" disabled={ocupado} onClick={alAceptar}>
        {etiqueta} →
      </button>
    </div>
  );
}
```

- [ ] **Step 7: Enseñarla y añadir el corte del jugador**

En `packages/web/src/componentes/Lector.tsx`, antes del `<Componer>`:

```tsx
            {(() => {
              const ultimo = historia.rama[historia.rama.length - 1];
              const oferta = ultimo?.decisionDirector?.ofertaDeSalto;
              return oferta && !ocupado ? (
                <OfertaDeSalto
                  etiqueta={oferta.etiqueta}
                  ocupado={ocupado}
                  alAceptar={() =>
                    consumir(
                      `/api/historias/${historiaId}/turnos`,
                      { salto: oferta.hasta },
                      oferta.etiqueta,
                    )
                  }
                />
              ) : null;
            })()}
```

Y en `Componer`, junto al botón de continuar, el control de salto del jugador:

```tsx
        <div className="componer__fila">
          <span className="componer__pista">Intro envía · Mayús+Intro salta de línea</span>
          <div className="componer__acciones">
            <details className="saltar">
              <summary aria-label="Saltar adelante en el tiempo">…</summary>
              <div className="saltar__menu">
                <button disabled={ocupado} onClick={() => alSaltar('mas_tarde')}>
                  más tarde
                </button>
                <button disabled={ocupado} onClick={() => alSaltar('esa_noche')}>
                  esta noche
                </button>
                <button disabled={ocupado} onClick={() => alSaltar('dia_siguiente')}>
                  mañana
                </button>
              </div>
            </details>
            <button className="boton-solido" disabled={ocupado || !texto.trim()} onClick={enviar}>
              {ocupado ? 'Escribiendo…' : 'Continuar'}
            </button>
          </div>
        </div>
```

Añadiendo `alSaltar: (destino: DestinoSalto) => void` a las props de `Componer` y pasándolo desde `Lector`:

```tsx
              alSaltar={(destino) =>
                consumir(`/api/historias/${historiaId}/turnos`, { salto: destino }, '')
              }
```

- [ ] **Step 8: Darle estilo**

En `packages/web/src/estilos.css`:

```css
/* La oferta va en voz baja: es una salida, no una llamada a la acción. */
.oferta-salto {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: var(--paso-3);
  margin: var(--paso-4) 0;
  font-family: var(--letra-maquina);
  font-size: 0.8rem;
}

.oferta-salto__nota { color: var(--tinta-tenue); }

.oferta-salto__boton {
  color: var(--laton);
  border-bottom: 1px solid currentColor;
  background: none;
}

.componer__acciones { display: flex; align-items: center; gap: var(--paso-3); }

.saltar { position: relative; }
.saltar > summary { cursor: pointer; list-style: none; padding: 0 var(--paso-2); }
.saltar > summary::-webkit-details-marker { display: none; }

.saltar__menu {
  position: absolute;
  right: 0;
  bottom: 100%;
  display: flex;
  flex-direction: column;
  background: var(--papel);
  border: 1px solid var(--linea);
  padding: var(--paso-2);
  z-index: 2;
  white-space: nowrap;
}
```

- [ ] **Step 9: Verificar**

Run: `npm test && npm run typecheck`

En el navegador: jugar hasta que aparezca una oferta, aceptarla y comprobar que el pasaje siguiente abre en otro día y con cabecera nueva. Probar el menú de saltar a 375 px.

- [ ] **Step 10: Commit**

```bash
git add -A
git commit -m "El corte: el Director lo ofrece al cruzar de dia y el jugador puede pedirlo"
```

---

## Task 8: Los hilos avanzan por tiempo y el Narrador entra barriendo

**Files:**
- Modify: `packages/server/src/db/repos/hilo.ts`
- Modify: `packages/server/src/engine/postproceso.ts`
- Modify: `packages/server/src/engine/turno.ts` (pasar los minutos al post-proceso)
- Modify: `packages/server/src/engine/prompts/narrador.ts`
- Test: `packages/server/tests/hilos-tiempo.test.ts` (crear)

**Interfaces:**
- Consumes: `ResolucionRitmo.minutosTranscurridos` (Task 5).
- Produces: `subirUrgenciaPorTiempo(db, historiaId, minutos): Promise<void>`; `OpcionesPostproceso.minutosTranscurridos: number`.

- [ ] **Step 1: Escribir la prueba que falla**

Crear `packages/server/tests/hilos-tiempo.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { sembrar, HISTORIA_ID } from './ayuda.js';
import { guardarHilo, listarHilos, subirUrgenciaPorTiempo } from '../src/db/repos/hilo.js';

async function conHilo(urgencia: number) {
  const { db } = await sembrar();
  await guardarHilo(db, {
    id: 'hilo-1',
    historiaId: HISTORIA_ID,
    titulo: 'Alguien vigila el vagón 7',
    descripcion: 'Hay una puerta que nadie abre.',
    participantes: [],
    estado: 'abierto',
    siguientePaso: 'La puerta aparece entornada.',
    urgencia,
    ultimoAvance: 0,
  });
  return db;
}

const urgenciaDe = async (db: Awaited<ReturnType<typeof conHilo>>) =>
  (await listarHilos(db, HISTORIA_ID))[0]!.urgencia;

describe('la urgencia sube con el tiempo transcurrido', () => {
  it('un turno normal no la mueve', async () => {
    const db = await conHilo(3);
    await subirUrgenciaPorTiempo(db, HISTORIA_ID, 20);
    expect(await urgenciaDe(db)).toBe(3);
  });

  it('cuatro horas suben uno', async () => {
    const db = await conHilo(3);
    await subirUrgenciaPorTiempo(db, HISTORIA_ID, 240);
    expect(await urgenciaDe(db)).toBe(4);
  });

  it('doce horas suben tres', async () => {
    const db = await conHilo(3);
    await subirUrgenciaPorTiempo(db, HISTORIA_ID, 12 * 60);
    expect(await urgenciaDe(db)).toBe(6);
  });

  it('el tope sigue siendo diez', async () => {
    const db = await conHilo(9);
    await subirUrgenciaPorTiempo(db, HISTORIA_ID, 12 * 60);
    expect(await urgenciaDe(db)).toBe(10);
  });

  it('un salto de doce horas mueve más que uno de diez minutos', async () => {
    const corto = await conHilo(3);
    await subirUrgenciaPorTiempo(corto, HISTORIA_ID, 10);
    const largo = await conHilo(3);
    await subirUrgenciaPorTiempo(largo, HISTORIA_ID, 12 * 60);

    expect(await urgenciaDe(largo)).toBeGreaterThan(await urgenciaDe(corto));
  });
});
```

- [ ] **Step 2: Ejecutar y ver que falla**

Run: `npm test -- hilos-tiempo`
Expected: FAIL — `subirUrgenciaPorTiempo` no existe.

- [ ] **Step 3: Escribir la función**

En `packages/server/src/db/repos/hilo.ts`, junto a `subirUrgenciaDeIgnorados`:

```ts
/** Cada cuántos minutos de ficción un hilo abierto gana un punto de urgencia. */
const MINUTOS_POR_PUNTO = 240;
/** Tope por turno: ni el salto más largo dispara todos los hilos a la vez. */
const SUBIDA_MAXIMA = 3;

/**
 * El mundo se mueve mientras el jugador no mira.
 *
 * Antes la urgencia subía por número de turnos, lo que hacía que tres minutos
 * y tres días pesaran igual. Atarla al tiempo transcurrido es lo que convierte
 * un salto nocturno en algo que se nota: al abrir la escena siguiente, las
 * tramas han tenido una noche entera para avanzar.
 */
export async function subirUrgenciaPorTiempo(
  db: Db,
  historiaId: string,
  minutos: number,
): Promise<void> {
  const subida = Math.min(SUBIDA_MAXIMA, Math.floor(minutos / MINUTOS_POR_PUNTO));
  if (subida <= 0) return;

  await db.query(
    `UPDATE hilo
        SET urgencia = LEAST(10, urgencia + $2)
      WHERE historia_id = $1 AND estado = 'abierto' AND urgencia < 10`,
    [historiaId, subida],
  );
}
```

- [ ] **Step 4: Llamarla desde el post-proceso**

En `packages/server/src/engine/postproceso.ts`, añadir `minutosTranscurridos: number;` a `OpcionesPostproceso`, importar la función y, junto a la llamada a `subirUrgenciaDeIgnorados`:

```ts
  await subirUrgenciaDeIgnorados(db, historiaId, indice);
  await subirUrgenciaPorTiempo(db, historiaId, opciones.minutosTranscurridos);
```

En `packages/server/src/engine/turno.ts`, pasar `minutosTranscurridos: resolucion.minutosTranscurridos` a `postprocesar`.

- [ ] **Step 5: Enseñarle al Narrador a barrer**

En `packages/server/src/engine/prompts/narrador.ts`, dentro de `INSTRUCCIONES`, sustituir la línea «No resumas lo que podrías dramatizar» por:

```
- **Dramatiza lo que sirve al propósito de la escena; barre lo que no.** Una
  novela avanza sobre todo por lo que no cuenta. "Discutieron un rato" es una
  renuncia si la discusión era la escena; es exactamente lo correcto si la
  escena es lo que viene después.
- **Uno o dos detalles nuevos del mundo por pasaje, y que vuelvan.** El resto
  de la textura sale de lo ya establecido. Un mundo se siente sólido porque sus
  cosas reaparecen, no porque cada página traiga cosas distintas.
```

Y sustituir la regla de longitud por:

```
- La longitud la marca el compás:
  'transicion' 80-150 palabras · 'accion' 120-250 · 'respiro' y 'tension'
  150-300 · 'revelacion' 200-400. El ritmo nace de la variación: si todos los
  pasajes miden lo mismo, la lectura se vuelve plana aunque cada uno sea bueno.
```

En `mensajeVolatilNarrador`, añadir el barrido cuando el pasaje abre tras un salto:

```ts
  const barrido =
    contexto.ritmo.minutosDelSalto > 0
      ? `\n# Este pasaje abre después de un salto\n\n` +
        `Han pasado ${horasYMinutos(contexto.ritmo.minutosDelSalto)} desde el pasaje anterior` +
        `${contexto.ritmo.etiquetaSalto ? ` (${contexto.ritmo.etiquetaSalto})` : ''}.\n\n` +
        `**Entra barriendo:** una o dos frases que cubran el hueco —qué se le fue\n` +
        `al protagonista en ese tiempo, en resumen y sin escenificarlo— y luego\n` +
        `aterriza en el momento nuevo. Eso es la elipsis, y es lo que hace que la\n` +
        `novela avance en vez de arrastrarse.\n`
      : '';
```

y añadirlo a la plantilla, justo antes de «# Lo que acaba de hacer el protagonista». Añadir al final del fichero:

```ts
function horasYMinutos(minutos: number): string {
  if (minutos < 60) return `${minutos} minutos`;
  const horas = Math.round(minutos / 60);
  if (horas < 36) return `${horas} horas`;
  return `${Math.round(horas / 24)} días`;
}
```

- [ ] **Step 6: Ejecutar y comprobar tipos**

Run: `npm test -- hilos-tiempo`
Expected: PASS.

Run: `npm test && npm run typecheck`
Expected: PASS y sin errores.

- [ ] **Step 7: Commit**

```bash
git add -A
git commit -m "Los hilos avanzan por tiempo y el Narrador entra barriendo tras un salto"
```

---

# Paso 3 — Las sugerencias

## Task 9: Generarlas con Haiku en el post-proceso

**Files:**
- Create: `packages/server/src/engine/prompts/sugerencias.ts`
- Create: `packages/server/src/engine/sugerencias.ts`
- Create: `packages/server/tests/sugerencias.test.ts`
- Modify: `packages/server/src/llm/provider.ts`, `anthropic.ts`, `demo.ts`
- Modify: `packages/server/src/config.ts`
- Modify: `packages/server/src/engine/postproceso.ts`

**Interfaces:**
- Consumes: `guardarSugerencias` (Task 3); `ResolucionRitmo` (Task 5).
- Produces:
  - `OpcionesJson.modelo?: 'director' | 'rapido'`
  - `generarSugerencias(proveedor, contexto): Promise<string[]>` — devuelve `[]` si falla.

- [ ] **Step 1: Escribir la prueba que falla**

Crear `packages/server/tests/sugerencias.test.ts`:

```ts
import { describe, expect, it, vi } from 'vitest';
import type { ProveedorModelo } from '../src/llm/provider.js';
import { generarSugerencias } from '../src/engine/sugerencias.js';

const contexto = {
  prosa: 'Kaede aparta la mirada y no dice nada.',
  proposito: 'Que descubras que miente',
  presentes: [{ nombre: 'Kaede', resena: 'Orgullosa, miente por costumbre.' }],
  ultimaAccion: 'Le pregunto dónde estuvo anoche',
};

function proveedorQueDevuelve(sugerencias: string[]): ProveedorModelo {
  return {
    nombre: 'falso',
    esReal: false,
    generarJson: vi.fn(async () => ({
      valor: { sugerencias },
      uso: { entrada: 0, salida: 0, cacheados: 0 },
      reintentos: 0,
    })) as never,
    generarStream: vi.fn() as never,
  };
}

describe('generarSugerencias', () => {
  it('devuelve las tres que da el modelo', async () => {
    const proveedor = proveedorQueDevuelve([
      'Preguntarle por la carta',
      'Dejarlo pasar y mirar a otro lado',
      'Contarle lo que viste tú',
    ]);

    expect(await generarSugerencias(proveedor, contexto)).toHaveLength(3);
  });

  it('pide el modelo rápido, no el del Director', async () => {
    const proveedor = proveedorQueDevuelve(['a', 'b', 'c']);
    await generarSugerencias(proveedor, contexto);

    expect(proveedor.generarJson).toHaveBeenCalledWith(
      expect.objectContaining({ modelo: 'rapido' }),
    );
  });

  it('si el modelo falla, no hay sugerencias y no se lanza nada', async () => {
    const proveedor: ProveedorModelo = {
      nombre: 'roto',
      esReal: false,
      generarJson: vi.fn(async () => {
        throw new Error('la API se cayó');
      }) as never,
      generarStream: vi.fn() as never,
    };

    expect(await generarSugerencias(proveedor, contexto)).toEqual([]);
  });

  it('recorta a tres si el modelo devuelve de más', async () => {
    const proveedor = proveedorQueDevuelve(['a', 'b', 'c', 'd', 'e']);
    expect(await generarSugerencias(proveedor, contexto)).toHaveLength(3);
  });
});
```

- [ ] **Step 2: Ejecutar y ver que falla**

Run: `npm test -- sugerencias`
Expected: FAIL — no existe `../src/engine/sugerencias.js`.

- [ ] **Step 3: Añadir el modelo rápido al proveedor**

En `packages/server/src/llm/provider.ts`, dentro de `OpcionesJson<T>`:

```ts
  /**
   * Qué modelo usar. 'director' es el de razonar; 'rapido' es para tareas
   * pequeñas —sugerencias— donde pagar el modelo grande no compra nada.
   */
  modelo?: 'director' | 'rapido';
```

En `packages/server/src/llm/anthropic.ts`, añadir a `OpcionesAnthropic`:

```ts
  /** Para tareas pequeñas del post-proceso. Por defecto, el del Director. */
  modeloRapido?: string;
```

y en `generarJson`, elegirlo:

```ts
        model:
          opciones.modelo === 'rapido'
            ? (this.opciones.modeloRapido ?? this.opciones.modeloDirector)
            : this.opciones.modeloDirector,
```

En `packages/server/src/config.ts`, leer `MODELO_RAPIDO` con `claude-haiku-4-5-20251001` por defecto y pasarlo al construir el proveedor. Añadirlo también a `.env.example` con un comentario de una línea.

- [ ] **Step 4: Escribir el prompt**

Crear `packages/server/src/engine/prompts/sugerencias.ts`:

```ts
/**
 * El prompt de las sugerencias.
 *
 * Tres aperturas para que el jugador no tenga que escribir desde cero. La
 * regla que más importa está en la última instrucción: son **aperturas**, no
 * resoluciones. "Preguntarle por la carta" deja la escena en manos del
 * jugador; "Le dices que no confías en ella" ya se la ha quitado.
 */

export const SISTEMA_SUGERENCIAS =
  'Propones tres formas de seguir una escena. No escribes prosa.';

export interface ContextoSugerencias {
  prosa: string;
  proposito: string;
  presentes: { nombre: string; resena: string }[];
  ultimaAccion: string;
}

export function mensajeSugerencias(contexto: ContextoSugerencias): string {
  const gente = contexto.presentes.length
    ? contexto.presentes.map((p) => `- ${p.nombre}: ${p.resena}`).join('\n')
    : '- (nadie: el protagonista está solo)';

  return `Un jugador acaba de leer este pasaje de una novela interactiva en
segunda persona. Propón tres formas de seguir.

# Quién está delante

${gente}

# Para qué sirve esta escena

${contexto.proposito || '(sin declarar)'}

# Lo último que hizo el jugador

${contexto.ultimaAccion || '(la escena arranca)'}

# El pasaje que acaba de leer

${contexto.prosa}

---

Devuelve exactamente tres. Reglas:

1. **Aperturas, no resoluciones.** "Preguntarle por la carta", no "Le dices que
   no confías en ella". Propones por dónde tirar, no lo que el jugador siente
   ni cómo acaba.
2. **Ocho palabras o menos cada una.** En infinitivo.
3. **Una de las tres tiene que salirse del eje obvio.** Si dos son hablar y
   callar, la tercera mira a otro sitio: un objeto, alguien que no está, irse.
   Sin esa regla salen "acepto / me niego / pregunto" en todos los turnos.
4. Nada de decidir lo que el protagonista piensa o siente. Eso es suyo.`;
}
```

- [ ] **Step 5: Escribir la llamada**

Crear `packages/server/src/engine/sugerencias.ts`:

```ts
/**
 * Las tres aperturas sugeridas.
 *
 * Corre en el post-proceso, en paralelo con el extractor: para cuando termina,
 * el jugador lleva unos segundos leyendo el pasaje. Por eso no añade latencia
 * a la lectura, y por eso puede fallar sin consecuencias — si no hay
 * sugerencias, la caja de escribir sigue donde siempre.
 */

import { z } from 'zod';
import type { ProveedorModelo } from '../llm/provider.js';
import {
  SISTEMA_SUGERENCIAS,
  mensajeSugerencias,
  type ContextoSugerencias,
} from './prompts/sugerencias.js';

const SugerenciasEsquema = z.object({
  sugerencias: z.array(z.string().min(1)),
});

export async function generarSugerencias(
  proveedor: ProveedorModelo,
  contexto: ContextoSugerencias,
): Promise<string[]> {
  try {
    const { valor } = await proveedor.generarJson({
      sistema: SISTEMA_SUGERENCIAS,
      usuario: mensajeSugerencias(contexto),
      esquema: SugerenciasEsquema,
      modelo: 'rapido',
      maxTokens: 400,
    });
    // Recortar y no validar con .length(3): un modelo que devuelve cuatro
    // buenas sugerencias es más útil que un turno sin ninguna.
    return valor.sugerencias.slice(0, 3);
  } catch {
    return [];
  }
}
```

- [ ] **Step 6: Llamarla desde el post-proceso**

En `packages/server/src/engine/postproceso.ts`, sustituir `const extraccion = await extraer(opciones, enEscena);` por:

```ts
  // En paralelo: extraer la memoria y pedir las sugerencias. Son independientes
  // y ninguna debe esperar a la otra.
  const [extraccion, sugerencias] = await Promise.all([
    extraer(opciones, enEscena),
    generarSugerencias(opciones.proveedor, {
      prosa: opciones.prosa,
      proposito: opciones.proposito,
      presentes: opciones.entrada.elenco
        .filter((p) => enEscena.includes(p.personajeId))
        .map((p) => ({ nombre: p.nombre, resena: p.resena })),
      ultimaAccion: opciones.entrada.entradaJugador,
    }),
  ]);

  if (sugerencias.length > 0) {
    await guardarSugerencias(db, turnoId, sugerencias);
  }
```

Añadir `proposito: string;` a `OpcionesPostproceso` y pasarlo desde `turno.ts`:

```ts
    proposito: resolucion.escenaNueva?.proposito ?? escenaEnCurso?.proposito ?? '',
```

- [ ] **Step 7: Hacer que el simulado también sugiera**

En `packages/server/src/llm/demo.ts`, dentro de `jsonDeDemostracion`, antes de los demás casos:

```ts
  if (opciones.usuario.includes('Propón tres formas de seguir')) {
    return {
      sugerencias: [
        'Preguntar por lo que acaba de pasar',
        'Quedarte callado y mirar',
        'Salir del vagón sin decir nada',
      ],
    };
  }
```

Comprobar que la cadena buscada aparece literalmente en `mensajeSugerencias`; si no, ajustar una de las dos para que coincidan.

- [ ] **Step 8: Ejecutar y comprobar**

Run: `npm test -- sugerencias`
Expected: PASS.

Run: `npm test && npm run typecheck`
Expected: PASS y sin errores.

- [ ] **Step 9: Commit**

```bash
git add -A
git commit -m "Tres aperturas sugeridas, generadas con Haiku en el post-proceso"
```

---

## Task 10: Las sugerencias en el lector

**Files:**
- Create: `packages/web/src/componentes/Sugerencias.tsx`
- Modify: `packages/web/src/componentes/Lector.tsx`
- Modify: `packages/web/src/estilos.css`

**Interfaces:**
- Consumes: `Turno.sugerencias` (Task 3), generadas en Task 9.
- Produces: `<Sugerencias opciones={string[]} alElegir={(texto: string) => void} />`

- [ ] **Step 1: Escribir el componente**

Crear `packages/web/src/componentes/Sugerencias.tsx`:

```tsx
/**
 * Tres aperturas para no escribir desde cero.
 *
 * Al pulsar una, **entra en la caja y no se envía**. Cuesta un gesto más, y es
 * deliberado: en cuanto enviar cuesta un solo toque ese se vuelve el camino por
 * defecto —es más barato que pensar— y a los veinte turnos el jugador está
 * eligiendo entre tres opciones que escribió el modelo en vez de estar dentro
 * de un libro. Obligar a que la frase pase por la caja mantiene la autoría suya
 * aunque no cambie ni una coma, porque la lee como algo que va a decir y no
 * como un botón.
 */
export function Sugerencias({
  opciones,
  alElegir,
}: {
  opciones: string[];
  alElegir: (texto: string) => void;
}) {
  if (opciones.length === 0) return null;

  return (
    <div className="sugerencias" aria-label="Formas de seguir">
      {opciones.map((texto) => (
        <button key={texto} className="sugerencias__opcion" onClick={() => alElegir(texto)}>
          {texto}
        </button>
      ))}
    </div>
  );
}
```

- [ ] **Step 2: Enseñarlas en el lector**

En `packages/web/src/componentes/Lector.tsx`, subir el estado del texto desde `Componer` hasta `Lector` para poder rellenarlo desde fuera:

```tsx
  const [textoComponer, setTextoComponer] = useState('');
```

Pasarlo a `Componer` como `texto` y `alCambiarTexto`, y quitar el `useState` interno del componente.

Antes del `<Componer>`, y solo en el último pasaje:

```tsx
            {!ocupado && !textoComponer.trim() ? (
              <Sugerencias
                opciones={historia.rama[historia.rama.length - 1]?.sugerencias ?? []}
                alElegir={setTextoComponer}
              />
            ) : null}
```

La condición `!textoComponer.trim()` es la que las apaga en cuanto el jugador empieza a escribir: la caja manda.

- [ ] **Step 3: Darles estilo**

En `packages/web/src/estilos.css`:

```css
/* Secundarias por diseño: la caja de escribir es el camino principal y estas
   no pueden competir con ella. Sin fondo, sin relleno, en letra de máquina. */
.sugerencias {
  display: flex;
  flex-wrap: wrap;
  gap: var(--paso-3);
  margin-bottom: var(--paso-3);
}

.sugerencias__opcion {
  font-family: var(--letra-maquina);
  font-size: 0.78rem;
  color: var(--tinta-tenue);
  border: 1px solid var(--linea);
  padding: var(--paso-2) var(--paso-3);
  text-align: left;
}

.sugerencias__opcion:hover {
  color: var(--laton);
  border-color: var(--laton);
}

@media (max-width: 640px) {
  /* En el móvil, en columna: tres cajas en fila salen ilegibles. */
  .sugerencias { flex-direction: column; }
}
```

- [ ] **Step 4: Verificar en el navegador**

Arrancar con la herramienta de vista previa y comprobar:
- Las tres sugerencias aparecen unos segundos después de terminar el pasaje, sin bloquear nada.
- Pulsar una **rellena la caja y no envía**.
- Empezar a escribir a mano las hace desaparecer.
- No salen en los pasajes antiguos.
- A 375 px se leen en columna.

Run: `npm test && npm run typecheck`
Expected: PASS y sin errores.

- [ ] **Step 5: Commit**

```bash
git add -A
git commit -m "Las sugerencias entran en la caja, no se envian"
```

---

## Task 11: Una partida de verdad, de punta a punta

La prueba que no puede escribirse sola: jugar. Cierra el trabajo y es donde se ve si el ritmo mejoró.

**Files:**
- Modify: lo que haga falta según lo que aparezca.
- Modify: `docs/DECISIONES-DE-LA-NOCHE.md` (anotar lo encontrado)

- [ ] **Step 1: Arrancar con el narrador real**

Comprobar que `.env` tiene `ANTHROPIC_API_KEY` y `MODELO_RAPIDO`. Arrancar el servidor con la herramienta de vista previa.

- [ ] **Step 2: Jugar veinte turnos en U.A.**

Crear una partida nueva en `ua-el-asiento-vacio` y jugar veinte turnos seguidos sin dirigir. Anotar, turno a turno: la hora que marca la cabecera, cuántos turnos dura cada escena y si el corte llegó por propósito cumplido o por agotamiento.

- [ ] **Step 3: Comprobar las condiciones de terminado**

De la spec, sección 12:

- [ ] La partida atraviesa **al menos dos días**.
- [ ] Ninguna escena pasa de ocho turnos sin que el Director nombre la razón.
- [ ] Al menos un salto nocturno deja ver que los hilos se movieron.
- [ ] La cabecera sale al cambiar de escena y **no** dentro de ella.
- [ ] Las tres sugerencias aparecen sin retrasar el pasaje y una es la no obvia.
- [ ] Rebobinar diez turnos atrás devuelve el reloj al minuto exacto.

- [ ] **Step 4: Medir el coste**

Anotar el coste por turno del panel del «por qué» y compararlo con los ~7 céntimos de antes. Las sugerencias con Haiku deberían ser ruido; si no lo son, revisar que `modelo: 'rapido'` esté llegando de verdad.

- [ ] **Step 5: Arreglar lo que aparezca**

Cada defecto, con su prueba de regresión antes del arreglo.

- [ ] **Step 6: Commit**

```bash
git add -A
git commit -m "Ajustes tras jugar veinte turnos con el reloj y las escenas"
```

---

## Self-review del plan

**Cobertura de la spec:**

| Sección de la spec | Tarea |
|---|---|
| 4. La escena (tabla, dos acciones, presión) | 3, 4 |
| 5. El reloj (entero, bandas, suelo, calendario, clima, cabecera) | 1, 2, 5, 6 |
| 6. El corte y el salto (destinos, oferta, corte del jugador, hueco) | 5, 7, 8 |
| 7. La densidad (propósito, comprimir, detalles, largo variable) | 5, 8 |
| 8. Las sugerencias | 9, 10 |
| 9. Modelo de datos | 2, 3 |
| 10. Rebobinado | 3, 5 |
| 11. Pruebas | 1, 3, 5, 7, 8, 9 |

Las nueve pruebas que enumera la spec están repartidas: el suelo de doce minutos y el reloj que no retrocede en la Task 1, los cuatro `instante` en la Task 1, el corte del mismo día y la oferta en la Task 5, aceptar la oferta en la Task 7, el rebobinado de escenas en la Task 5, el salto de doce horas en la Task 8, el fallo de sugerencias en la Task 9 y el calendario renombrado en la Task 1.

**Dos avisos para quien ejecute:**

1. La **Task 3 rompe la compilación a propósito** y su Step 9 la arregla a lo largo de media docena de ficheros. Es el precio de cambiar `relojNarrativo` por `relojMinuto` en un tipo que atraviesa el proyecto entero. No empezar la Task 3 sin terminarla.
2. El campo `ofertaDeSalto` lo escribe **el motor**, no el modelo, aunque viva dentro del esquema de la decisión del Director. Lleva `.default(null)` para que el modelo pueda omitirlo sin que la validación falle.
