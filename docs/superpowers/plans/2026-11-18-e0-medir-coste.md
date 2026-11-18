# E0: medir el coste real (fase F0), plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Saber cuánto cuesta de verdad cada turno, paso a paso, con una fila por
cada llamada al modelo. Además, que un fallo de la memoria deje rastro en vez de
pasar en silencio.

**Architecture:** Un envoltorio nuevo del proveedor, `ConRegistro`, va dentro de
`ConReintentos` y escribe una fila en la tabla `llamada_modelo` por cada intento.
Cada llamada declara su paso con una `etiqueta`. El post-proceso repite una vez
una extracción vacía o fallida, y guarda el resultado en `turno.memoria`
(`ok`/`perdida`). Un turno no empieza hasta que termina el post-proceso del
anterior. `GET /api/coste` y `npm run coste` leen la tabla.

**Tech Stack:** TypeScript strict (`noUncheckedIndexedAccess`;
`exactOptionalPropertyTypes` está desactivado), Zod 4, PGlite, Fastify 5,
`@anthropic-ai/sdk` 0.126, Vitest y React 19 (un único cambio, en `PorQue.tsx`).

**Spec:** `docs/designs/umbral-e0-e1-medir-y-memoria.md`. Cubre §1, §2 y §3
(E0. Medir) y los puntos 3, 4, 6, 7, 8, 10 (solo `db/repos/turno.ts`), 11-15,
16, 17, 18, 18b, 19, 20 (etiqueta, `memoria`, repetición, `esExtraccionVacia` y
espera), 29 (solo `GET /api/coste` y la espera), 31, 34, 35 (salvo la prueba de
`TIPOS_VINCULO`), 38 y los literales del punto 39 que rompe esta fase. Si el plan
y la spec no coinciden, manda la spec y hay que avisar.

## Global Constraints

- **El Narrador nunca ve cifras.** Esta fase no toca ningún prompt.
- **Si una pasada del post-proceso falla, el turno sigue siendo válido.** Si
  falla la escritura de una fila de `llamada_modelo`, el turno sigue y el fallo
  sale con `console.error`.
- `llamada_modelo` **no** entra en la lista blanca de `db/repos/efecto.ts` ni en
  `CLAVES_POR_TABLA`: rebobinar no la toca.
- Valores de `paso`, definidos solo en `PASOS_LLAMADA` (el `CHECK` de SQL repite
  la lista): `'director' | 'narrador' | 'extractor' | 'sugerencias' | 'fichas' | 'rumores' | 'otro'`.
  Ningún sitio del motor puede registrar `otro`.
- `ConReintentos` hace 2 intentos por llamada. La repetición de la extracción es
  una sola, en línea: como mucho 4 llamadas al extractor por turno.
- Extracción vacía: ningún hecho ni cambio de relación en un pasaje de **más de
  150 palabras**.
- `turno.memoria`: `null` = sin terminar, `'ok'`, `'perdida'`. El turno de
  apertura y los turnos anteriores a E0 quedan en `'ok'`.
- Turnos diarios: `floor(50 / 30 / mediaPorTurnoUsd)`.
- Caché: la lectura cuesta el 10 % de la entrada y la escritura el 125 %.
- **Nunca leer ni imprimir `.env`.** `npm run coste` firma la cookie sin
  imprimirla y nunca muestra un secreto.
- `packages/server/datos/` son las partidas reales del usuario. Ninguna prueba
  las toca. La medición real usa una copia en el scratchpad.
- Comandos desde la raíz: `npm run typecheck` y `npx vitest run <ruta>`. La
  suite completa tarda ~10 min: una vez por fase, sin duplicarla y sin dejar
  procesos en segundo plano.
- Commits en español, terminados en `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- No editar con scripts que conviertan `\n` dentro de cadenas JS en saltos de
  línea reales. Ediciones directas.
- **Desviación de la spec, decidida aquí:** el punto 19 pide un «último
  parámetro `etiqueta`». En `asegurarFicha` y `asegurarFichas`, que reciben un
  objeto de opciones, la `etiqueta` va como campo obligatorio de ese objeto
  (`OpcionesFicha.etiqueta`). En las demás funciones es el último parámetro.

---

### Task 1: La escritura de caché, separada de la entrada

**Files:**
- Modify: `packages/server/src/llm/provider.ts:12-19` (`Uso`, `USO_CERO`)
- Modify: `packages/server/src/llm/anthropic.ts:42-55` (`aUso`, exportada)
- Modify: `packages/server/src/llm/simulado.ts:59-65`
- Modify: `packages/server/src/engine/turno.ts:182` y `:373-381` (`sumarCoste`)
- Modify: `packages/shared/src/types/historia.ts:78-84` (`CosteTurno`)
- Modify: `packages/web/src/componentes/PorQue.tsx:24-30`
- Modify: `packages/server/eval/informe.ts:78-85`, `tests/sugerencias.test.ts:18`, `tests/eval-puntuar.test.ts:198,206`
- Test: `packages/server/tests/llm.test.ts`

**Interfaces:**
- Produces: `Uso { entrada; salida; cacheados; escrituraCache: number }`;
  `export function aUso(crudo): Uso` en `llm/anthropic.ts`;
  `CosteTurno.tokensEscrituraCache?: number` (opcional: los turnos guardados sin
  él se leen como 0).

- [ ] **Step 1: Escribir la prueba que falla** (al final de `tests/llm.test.ts`):

```ts
import { aUso } from '../src/llm/anthropic.js';

describe('aUso', () => {
  it('separa la escritura de caché de la entrada', () => {
    expect(
      aUso({
        input_tokens: 100,
        output_tokens: 20,
        cache_creation_input_tokens: 900,
        cache_read_input_tokens: 5000,
      }),
    ).toEqual({ entrada: 100, salida: 20, cacheados: 5000, escrituraCache: 900 });
  });

  it('trata como 0 lo que no viene', () => {
    expect(aUso(undefined)).toEqual({ entrada: 0, salida: 0, cacheados: 0, escrituraCache: 0 });
  });
});
```

- [ ] **Step 2: Ejecutar y comprobar que falla**

Run: `npx vitest run packages/server/tests/llm.test.ts`
Expected: FAIL; `aUso` no se exporta y hoy suma la escritura a la entrada.

- [ ] **Step 3: Implementar**

En `llm/provider.ts`:

```ts
export interface Uso {
  entrada: number;
  salida: number;
  /** Tokens servidos desde la caché de prompts: la palanca principal de coste. */
  cacheados: number;
  /** Tokens escritos en la caché. Se cobran al 125 % de la entrada. */
  escrituraCache: number;
}

export const USO_CERO: Uso = { entrada: 0, salida: 0, cacheados: 0, escrituraCache: 0 };
```

En `llm/anthropic.ts`, `aUso` pasa a exportarse y deja de sumar:

```ts
export function aUso(crudo: UsoCrudo | undefined): Uso {
  return {
    entrada: crudo?.input_tokens ?? 0,
    salida: crudo?.output_tokens ?? 0,
    cacheados: crudo?.cache_read_input_tokens ?? 0,
    escrituraCache: crudo?.cache_creation_input_tokens ?? 0,
  };
}
```

En `llm/simulado.ts`, `usoEstimado` añade `escrituraCache: 0`. En
`engine/turno.ts:182`: `let usoNarrador: Uso = USO_CERO;` (importa `USO_CERO`).

`CosteTurno` en `packages/shared/src/types/historia.ts`:

```ts
export interface CosteTurno {
  tokensEntradaDirector: number;
  tokensSalidaDirector: number;
  tokensEntradaNarrador: number;
  tokensSalidaNarrador: number;
  tokensCacheados: number;
  /** Escritura de caché del Director y del Narrador. Ausente en turnos de antes de E0. */
  tokensEscrituraCache?: number;
}
```

`sumarCoste` en `engine/turno.ts` añade
`tokensEscrituraCache: director.escrituraCache + narrador.escrituraCache`.

En `PorQue.tsx`, el total suma `(coste.tokensEscrituraCache ?? 0)`. Así la
cifra visible es la misma que hoy, porque hoy `aUso` ya la metía en la entrada:

```tsx
const total = coste
  ? coste.tokensEntradaDirector +
    coste.tokensSalidaDirector +
    coste.tokensEntradaNarrador +
    coste.tokensSalidaNarrador +
    (coste.tokensEscrituraCache ?? 0)
  : 0;
```

Literales: añadir `escrituraCache: 0` en `eval/informe.ts` (el acumulador de
`resumir`, también `escrituraCache: acc.escrituraCache + (r.uso?.escrituraCache ?? 0)`),
`tests/sugerencias.test.ts:18` y `tests/eval-puntuar.test.ts:198,206`.

- [ ] **Step 4: Comprobar**

Run: `npm run typecheck` y `npx vitest run packages/server/tests/llm.test.ts packages/server/tests/sugerencias.test.ts packages/server/tests/eval-puntuar.test.ts`
Expected: typecheck sin errores; PASS.

- [ ] **Step 5: Commit**

```bash
git add -A packages/server/src/llm packages/server/src/engine/turno.ts packages/shared/src/types/historia.ts packages/web/src/componentes/PorQue.tsx packages/server/eval/informe.ts packages/server/tests
git commit -m "E0: separar la escritura de cache de la entrada en el uso"
```

---

### Task 2: Una sola tabla de precios en el servidor

**Files:**
- Create: `packages/server/src/llm/precios.ts`
- Modify: `packages/server/eval/informe.ts:16-41` (borrar `PRECIOS`, `precioDe` y `costeUsd`; importar de `../src/llm/precios.js` y reexportar lo que use otro módulo del banco)
- Modify: `packages/server/tests/eval-puntuar.test.ts` (import)
- Test: `packages/server/tests/precios.test.ts`

**Interfaces:**
- Consumes: `Uso` (Task 1).
- Produces: `PRECIOS: Record<string, { entrada: number; salida: number }>`,
  `precioDe(modelo: string): { entrada; salida } | null`,
  `costeUsd(modelo: string, uso: Uso): number | null`.

- [ ] **Step 1: Escribir la prueba que falla** (`tests/precios.test.ts`):

```ts
import { describe, expect, it } from 'vitest';
import { costeUsd, precioDe } from '../src/llm/precios.js';

describe('precios', () => {
  it('busca por id exacto y por el prefijo más largo', () => {
    expect(precioDe('claude-sonnet-5')).toEqual({ entrada: 2, salida: 10 });
    expect(precioDe('claude-haiku-4-5-20251001')).toEqual({ entrada: 1, salida: 5 });
    expect(precioDe('claude-opus-5-5')).toEqual({ entrada: 4, salida: 20 });
    expect(precioDe('claude-opus-5')).toEqual({ entrada: 5, salida: 25 });
  });

  it('cobra la lectura de caché al 10 % y la escritura al 125 %', () => {
    // 1M entrada × 2 + 1M lectura × 0,2 + 1M escritura × 2,5 + 0,1M salida × 10 = 5,7
    expect(
      costeUsd('claude-sonnet-5', {
        entrada: 1_000_000,
        cacheados: 1_000_000,
        escrituraCache: 1_000_000,
        salida: 100_000,
      }),
    ).toBeCloseTo(5.7);
  });

  it('un modelo sin precio devuelve null en vez de inventar', () => {
    expect(costeUsd('simulado', { entrada: 10, salida: 10, cacheados: 0, escrituraCache: 0 })).toBeNull();
  });
});
```

- [ ] **Step 2: Ejecutar y comprobar que falla**

Run: `npx vitest run packages/server/tests/precios.test.ts`
Expected: FAIL, «Cannot find module '../src/llm/precios.js'».

- [ ] **Step 3: Comprobar los precios del día.** Carga la skill `claude-api` y
  mira los precios por millón (entrada/salida) de `claude-opus-5`,
  `claude-opus-5-5`, `claude-sonnet-5`, `claude-sonnet-5-5`, `claude-haiku-5-5`
  y `claude-haiku-4-5`. Si alguno no coincide con el código de abajo, usa la
  cifra de la skill, ajusta la prueba y avisa en el informe de la tarea.

- [ ] **Step 4: Implementar** `src/llm/precios.ts`:

```ts
/**
 * La tabla de precios única del servidor. La usan el informe de coste y el
 * banco de pruebas. Precios por millón de tokens, en USD.
 *
 * Copiados de la tabla de precios de Anthropic el 2026-11-18 (cambia la fecha
 * si los vuelves a copiar).
 */

import type { Uso } from './provider.js';

export interface Precio {
  entrada: number;
  salida: number;
}

export const PRECIOS: Record<string, Precio> = {
  'claude-opus-5': { entrada: 5, salida: 25 },
  'claude-opus-5-5': { entrada: 4, salida: 20 },
  'claude-sonnet-5': { entrada: 2, salida: 10 },
  'claude-sonnet-5-5': { entrada: 2, salida: 10 },
  'claude-haiku-5-5': { entrada: 0.1, salida: 0.5 },
  'claude-haiku-4-5': { entrada: 1, salida: 5 },
};

/** El precio de un modelo: id exacto, o el prefijo más largo (ids con fecha). */
export function precioDe(modelo: string): Precio | null {
  if (PRECIOS[modelo]) return PRECIOS[modelo];
  const prefijo = Object.keys(PRECIOS)
    .filter((k) => modelo.startsWith(`${k}-`))
    .sort((a, b) => b.length - a.length)[0];
  return prefijo ? (PRECIOS[prefijo] ?? null) : null;
}

/** Coste en USD. La lectura de caché se cobra al 10 % de la entrada; la escritura, al 125 %. */
export function costeUsd(modelo: string, uso: Uso): number | null {
  const precio = precioDe(modelo);
  if (!precio) return null;
  return (
    (uso.entrada * precio.entrada +
      uso.cacheados * precio.entrada * 0.1 +
      uso.escrituraCache * precio.entrada * 1.25 +
      uso.salida * precio.salida) /
    1_000_000
  );
}
```

En `eval/informe.ts`, borrar las líneas 16-41 y añadir
`import { costeUsd } from '../src/llm/precios.js';`. Si otro archivo de
`eval/` o de `tests/` importaba `PRECIOS`, `precioDe` o `costeUsd` desde
`informe.ts`, cambiar el import a `../src/llm/precios.js` (busca con
`grep -rn "informe.js" packages/server/eval packages/server/tests`).

- [ ] **Step 5: Comprobar**

Run: `npm run typecheck` y `npx vitest run packages/server/tests/precios.test.ts packages/server/tests/eval-puntuar.test.ts`
Expected: PASS. La prueba de `eval-puntuar.test.ts:198` sigue dando 3, porque
no hay caché.

- [ ] **Step 6: Commit**

```bash
git add packages/server/src/llm/precios.ts packages/server/eval packages/server/tests
git commit -m "E0: una sola tabla de precios en el servidor"
```

---

### Task 3: Etiquetas, modelo e inicio en la interfaz del proveedor

**Files:**
- Modify: `packages/server/src/llm/provider.ts`
- Modify: `packages/server/src/llm/simulado.ts`
- Modify: `packages/server/src/llm/index.ts` (`ConReintentos`; borrar `crearProveedor`)
- Modify: `packages/server/eval/extractor.ts:219` (comentario que cita `crearProveedor`)
- Modify: `packages/server/src/engine/narrador.ts:220-225` (`narrar` descarta `inicio`)
- Test: `packages/server/tests/llm.test.ts`, `packages/server/tests/motor.test.ts`

**Interfaces:**
- Produces (en `llm/provider.ts`):

```ts
export const PASOS_LLAMADA = [
  'director', 'narrador', 'extractor', 'sugerencias', 'fichas', 'rumores', 'otro',
] as const;
export type PasoLlamada = (typeof PASOS_LLAMADA)[number];

export interface EtiquetaLlamada {
  paso: PasoLlamada;
  historiaId?: string;
  turnoId?: string;
  /** true en las llamadas de la repetición de la extracción. */
  repeticion?: boolean;
  /** Lo rellena `ConReintentos`: 1 en el primer intento. */
  intento?: number;
}
```

  - `OpcionesJson.etiqueta?: EtiquetaLlamada`, `OpcionesStream.etiqueta?: EtiquetaLlamada`;
  - `ResultadoJson.modelo: string`;
  - `FragmentoStream = { tipo: 'inicio'; uso: Uso; modelo: string } | { tipo: 'texto'; texto: string } | { tipo: 'fin'; uso: Uso; modelo: string }`;
  - `ErrorDeModelo(mensaje, causa?, extra?: { uso?: Uso; modelo?: string })`,
    con `readonly uso?: Uso` y `readonly modelo?: string`.

- [ ] **Step 1: Escribir las pruebas que fallan.** En `tests/llm.test.ts`:

```ts
import { ConReintentos, ErrorDeModelo, type OpcionesJson, type ProveedorModelo } from '../src/llm/index.js';

describe('etiquetas y modelo', () => {
  it('el simulado dice su modelo en el JSON y en el stream, con un inicio antes del texto', async () => {
    const p = new ProveedorSimulado({ guionJson: [{ a: 1 }], guionTexto: ['Hola mundo'] });
    const r = await p.generarJson({ sistema: '', usuario: '', esquema: z.object({ a: z.number() }) });
    expect(r.modelo).toBe('simulado');
    const tipos: string[] = [];
    for await (const f of p.generarStream({ sistema: '', usuario: '' })) {
      tipos.push(f.tipo);
      if (f.tipo !== 'texto') expect(f.modelo).toBe('simulado');
    }
    expect(tipos[0]).toBe('inicio');
    expect(tipos.at(-1)).toBe('fin');
  });

  it('ConReintentos numera cada intento en la etiqueta', async () => {
    const vistos: (number | undefined)[] = [];
    const interno = {
      nombre: 'falso',
      esReal: false,
      async generarJson(o: OpcionesJson<unknown>) {
        vistos.push(o.etiqueta?.intento);
        if (vistos.length === 1) throw new ErrorDeModelo('mal');
        return { valor: 1, uso: USO_CERO, reintentos: 0, modelo: 'm' };
      },
      generarStream: () => (async function* () {})(),
    } as unknown as ProveedorModelo;
    await new ConReintentos(interno).generarJson({
      sistema: '', usuario: '', esquema: z.number(), etiqueta: { paso: 'director' },
    });
    expect(vistos).toEqual([1, 2]);
  });

  it('ErrorDeModelo lleva el uso y el modelo cuando los hay', () => {
    const e = new ErrorDeModelo('no valida', undefined, { uso: USO_CERO, modelo: 'claude-sonnet-5' });
    expect(e.uso).toEqual(USO_CERO);
    expect(e.modelo).toBe('claude-sonnet-5');
  });
});
```

(Importa `z` de `zod` y `USO_CERO` de `../src/llm/provider.js` si el archivo no
los importa ya.)

En `tests/motor.test.ts`, junto a la prueba de `narrar` (~línea 582):

```ts
it('narrar descarta el inicio del stream y emite un único fin', async () => {
  const proveedor = {
    nombre: 'falso',
    esReal: false,
    generarJson: async () => { throw new Error('no se usa'); },
    async *generarStream() {
      yield { tipo: 'inicio' as const, uso: USO_CERO, modelo: 'm' };
      yield { tipo: 'texto' as const, texto: 'Hola' };
      yield { tipo: 'fin' as const, uso: { ...USO_CERO, salida: 3 }, modelo: 'm' };
    },
  } as unknown as ProveedorModelo;
  const fines: unknown[] = [];
  for await (const f of narrar(proveedor, contexto, { paso: 'narrador' })) {
    if (f.tipo === 'fin') fines.push(f.uso);
  }
  expect(fines).toEqual([{ ...USO_CERO, salida: 3 }]);
});
```

(Usa el mismo `contexto` que la prueba de `narrar` que ya existe en ese bloque.)

- [ ] **Step 2: Ejecutar y comprobar que falla**

Run: `npx vitest run packages/server/tests/llm.test.ts packages/server/tests/motor.test.ts`
Expected: FAIL (no hay `modelo`, ni `inicio`, ni `intento`, y `narrar` no acepta etiqueta).

- [ ] **Step 3: Implementar**

`llm/provider.ts`: añadir `PASOS_LLAMADA`, `PasoLlamada` y `EtiquetaLlamada`
como arriba, y `etiqueta?: EtiquetaLlamada` en `OpcionesJson` y `OpcionesStream`.
`ResultadoJson` gana `modelo: string`. `FragmentoStream` como en la interfaz.
`ErrorDeModelo`:

```ts
export class ErrorDeModelo extends Error {
  readonly uso?: Uso;
  readonly modelo?: string;
  constructor(
    mensaje: string,
    readonly causa?: unknown,
    extra: { uso?: Uso; modelo?: string } = {},
  ) {
    super(mensaje);
    this.name = 'ErrorDeModelo';
    if (extra.uso) this.uso = extra.uso;
    if (extra.modelo) this.modelo = extra.modelo;
  }
}
```

`llm/simulado.ts`: cada `return { valor, uso, reintentos: 0 }` gana
`modelo: 'simulado'`. `generarStream` emite antes del primer trozo
`yield { tipo: 'inicio', uso: { ...USO_CERO, entrada: Math.ceil(opciones.usuario.length / 4) }, modelo: 'simulado' };`
y el `fin` lleva `modelo: 'simulado'`.

`llm/index.ts`: en `ConReintentos.generarJson`, cada intento llama a
`this.interno.generarJson({ ...opciones, etiqueta: { paso: 'otro', ...opciones.etiqueta, intento: intento + 1 } })`.
El `ErrorDeModelo` final conserva `uso` y `modelo` del último error:

```ts
const ultimo = ultimoError instanceof ErrorDeModelo ? ultimoError : null;
throw new ErrorDeModelo(
  `El modelo no devolvió una estructura válida tras ${this.intentos} intentos`,
  ultimoError,
  { ...(ultimo?.uso ? { uso: ultimo.uso } : {}), ...(ultimo?.modelo ? { modelo: ultimo.modelo } : {}) },
);
```

Borrar `crearProveedor` y el import de `Config` y de `OpcionesSimulado` si
quedan sin uso. En `eval/extractor.ts:219`, cambiar el comentario que cita
`crearProveedor` por «igual que `contexto.ts`».

`engine/narrador.ts`, `narrar` gana el parámetro y descarta `inicio`:

```ts
export async function* narrar(
  proveedor: ProveedorModelo,
  contexto: ContextoNarracion,
  etiqueta: EtiquetaLlamada,
): AsyncIterable<FragmentoNarracion> {
  const flujo = proveedor.generarStream({
    sistema: SISTEMA_NARRADOR,
    usuario: mensajeVolatilNarrador(contexto),
    bloqueCacheado: bloqueEstableNarrador(contexto.entrada),
    maxTokens: 2000,
    etiqueta,
  });

  for await (const fragmento of flujo) {
    if (fragmento.tipo === 'texto') {
      yield { tipo: 'texto', texto: fragmento.texto };
    } else if (fragmento.tipo === 'fin') {
      yield { tipo: 'fin', uso: fragmento.uso };
    }
    // 'inicio' es para el registro de llamadas; el Narrador no lo necesita.
  }
}
```

Llamadores de `narrar`: `engine/turno.ts:186` pasa `{ paso: 'narrador', historiaId }`
(en la Task 7 se añade el `turnoId`); `tests/motor.test.ts:582` pasa `{ paso: 'narrador' }`.

- [ ] **Step 4: Comprobar**

Run: `npm run typecheck` y `npx vitest run packages/server/tests/llm.test.ts packages/server/tests/motor.test.ts`
Expected: PASS. Si el typecheck señala proveedores falsos de otras pruebas sin
`modelo`, añadirles `modelo: 'falso'` en lo que devuelven.

- [ ] **Step 5: Commit**

```bash
git add -A packages/server/src packages/server/eval packages/server/tests
git commit -m "E0: etiqueta de paso, modelo e inicio del stream en el proveedor"
```

---

### Task 4: El proveedor de Anthropic deja rastro también cuando falla

**Files:**
- Modify: `packages/server/src/llm/anthropic.ts`
- Test: `packages/server/tests/anthropic.test.ts` (Create)

**Interfaces:**
- Consumes: `FragmentoStream`, `ErrorDeModelo` con `uso`/`modelo` y `ResultadoJson.modelo` (Task 3); `aUso` (Task 1).
- Produces: `new ProveedorAnthropic(opciones, cliente?)`, donde
  `cliente?: ClienteMensajes` (`type ClienteMensajes = Pick<Anthropic, 'messages'>`)
  sirve para probar sin red. Comportamiento: `generarJson` usa
  `messages.create` y valida con `esquema.safeParse`, y todo error posterior a
  la respuesta lleva `uso` y `modelo`. El stream emite `inicio` en
  `message_start`, y un corte lleva el uso de `inicio`.

- [ ] **Step 1: Escribir las pruebas que fallan** (`tests/anthropic.test.ts`):

```ts
import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { ProveedorAnthropic, type ClienteMensajes } from '../src/llm/anthropic.js';
import { ErrorDeModelo } from '../src/llm/provider.js';

const USO_API = { input_tokens: 10, output_tokens: 5, cache_read_input_tokens: 100, cache_creation_input_tokens: 7 };

function proveedor(messages: Partial<ClienteMensajes['messages']>) {
  return new ProveedorAnthropic(
    { apiKey: 'x', modeloNarrador: 'claude-opus-5', modeloDirector: 'claude-sonnet-5', modeloRapido: 'claude-haiku-5-5' },
    { messages } as unknown as ClienteMensajes,
  );
}

const respuesta = (texto: string, stop_reason = 'end_turn') => ({
  content: [{ type: 'text', text: texto }],
  stop_reason,
  stop_details: null,
  usage: USO_API,
});

describe('ProveedorAnthropic.generarJson', () => {
  it('valida con el esquema y devuelve uso y modelo', async () => {
    const p = proveedor({ create: vi.fn(async () => respuesta('{"a":1}')) as never });
    const r = await p.generarJson({ sistema: '', usuario: '', esquema: z.object({ a: z.number() }) });
    expect(r.valor).toEqual({ a: 1 });
    expect(r.modelo).toBe('claude-sonnet-5');
    expect(r.uso).toEqual({ entrada: 10, salida: 5, cacheados: 100, escrituraCache: 7 });
  });

  it('el carril rápido usa su modelo', async () => {
    const create = vi.fn(async () => respuesta('{"a":1}'));
    const p = proveedor({ create: create as never });
    const r = await p.generarJson({ sistema: '', usuario: '', esquema: z.object({ a: z.number() }), modelo: 'rapido' });
    expect(r.modelo).toBe('claude-haiku-5-5');
  });

  it('una respuesta que no valida lanza con el uso y el modelo', async () => {
    const p = proveedor({ create: vi.fn(async () => respuesta('{"a":"no"}')) as never });
    const error = await p
      .generarJson({ sistema: '', usuario: '', esquema: z.object({ a: z.number() }) })
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ErrorDeModelo);
    expect((error as ErrorDeModelo).uso?.salida).toBe(5);
    expect((error as ErrorDeModelo).modelo).toBe('claude-sonnet-5');
  });

  it('un rechazo lanza con el uso', async () => {
    const p = proveedor({ create: vi.fn(async () => respuesta('', 'refusal')) as never });
    const error = (await p
      .generarJson({ sistema: '', usuario: '', esquema: z.object({}) })
      .catch((e: unknown) => e)) as ErrorDeModelo;
    expect(error.uso?.entrada).toBe(10);
  });

  it('un error de red lanza sin uso pero con el modelo', async () => {
    const p = proveedor({ create: vi.fn(async () => { throw new Error('ECONNRESET'); }) as never });
    const error = (await p
      .generarJson({ sistema: '', usuario: '', esquema: z.object({}) })
      .catch((e: unknown) => e)) as ErrorDeModelo;
    expect(error.uso).toBeUndefined();
    expect(error.modelo).toBe('claude-sonnet-5');
  });
});

function streamFalso(eventos: unknown[], final: unknown, cortarTras?: number) {
  return {
    async *[Symbol.asyncIterator]() {
      for (const [i, e] of eventos.entries()) {
        if (cortarTras !== undefined && i === cortarTras) throw new Error('socket hang up');
        yield e;
      }
    },
    finalMessage: async () => final,
  };
}

const inicio = { type: 'message_start', message: { usage: { input_tokens: 40, output_tokens: 1, cache_read_input_tokens: 9000 } } };
const delta = (text: string) => ({ type: 'content_block_delta', delta: { type: 'text_delta', text } });

describe('ProveedorAnthropic.generarStream', () => {
  it('emite inicio con la entrada de message_start, el texto y un fin con el uso final', async () => {
    const p = proveedor({
      stream: vi.fn(() => streamFalso([inicio, delta('Hola')], { stop_reason: 'end_turn', usage: USO_API })) as never,
    });
    const f: unknown[] = [];
    for await (const x of p.generarStream({ sistema: '', usuario: '' })) f.push(x);
    expect(f[0]).toEqual({ tipo: 'inicio', uso: { entrada: 40, salida: 1, cacheados: 9000, escrituraCache: 0 }, modelo: 'claude-opus-5' });
    expect(f[1]).toEqual({ tipo: 'texto', texto: 'Hola' });
    expect(f[2]).toEqual({ tipo: 'fin', uso: { entrada: 10, salida: 5, cacheados: 100, escrituraCache: 7 }, modelo: 'claude-opus-5' });
  });

  it('un corte a mitad lanza con el uso de message_start', async () => {
    const p = proveedor({
      stream: vi.fn(() => streamFalso([inicio, delta('Ho'), delta('la')], null, 2)) as never,
    });
    const error = await (async () => {
      try {
        for await (const _ of p.generarStream({ sistema: '', usuario: '' })) { /* consumir */ }
      } catch (e) {
        return e as ErrorDeModelo;
      }
      return null;
    })();
    expect(error).toBeInstanceOf(ErrorDeModelo);
    expect(error!.uso?.entrada).toBe(40);
    expect(error!.modelo).toBe('claude-opus-5');
  });
});
```

- [ ] **Step 2: Ejecutar y comprobar que falla**

Run: `npx vitest run packages/server/tests/anthropic.test.ts`
Expected: FAIL (el constructor no acepta cliente, y no hay `inicio` ni `modelo`).

- [ ] **Step 3: Implementar.** En `llm/anthropic.ts`:

```ts
export type ClienteMensajes = Pick<Anthropic, 'messages'>;

export class ProveedorAnthropic implements ProveedorModelo {
  readonly nombre = 'anthropic';
  readonly esReal = true;

  private readonly cliente: ClienteMensajes;

  constructor(
    private readonly opciones: OpcionesAnthropic,
    cliente?: ClienteMensajes,
  ) {
    this.cliente = cliente ?? new Anthropic({ apiKey: opciones.apiKey });
  }
```

`generarJson` (el comentario largo sobre `effort` se conserva tal cual dentro
de la llamada):

```ts
  async generarJson<T>(opciones: OpcionesJson<T>): Promise<ResultadoJson<T>> {
    const modelo =
      opciones.modelo === 'rapido'
        ? (this.opciones.modeloRapido ?? this.opciones.modeloDirector)
        : this.opciones.modeloDirector;

    /*
     * `create` y no `parse`: con `parse`, una respuesta que no valida se pierde
     * con su `usage`, y el intento fallido no se podría contar. `zodOutputFormat`
     * se puede pasar tal cual a `create`; la validación la hacemos aquí.
     */
    let respuesta: Anthropic.Message;
    try {
      respuesta = await this.cliente.messages.create({
        model: modelo,
        max_tokens: opciones.maxTokens ?? 8000,
        system: this.construirSistema(opciones.sistema, opciones.bloqueCacheado),
        messages: [{ role: 'user', content: opciones.usuario }],
        output_config:
          opciones.modelo === 'rapido'
            ? { format: zodOutputFormat(opciones.esquema as never) }
            : {
                format: zodOutputFormat(opciones.esquema as never),
                effort: this.opciones.esfuerzoDirector ?? 'low',
              },
      });
    } catch (error) {
      throw new ErrorDeModelo(mensajeDeError(error), error, { modelo });
    }

    const uso = aUso(respuesta.usage);
    if (respuesta.stop_reason === 'refusal') {
      throw new ErrorDeModelo(
        `El modelo declinó la petición (${respuesta.stop_details?.category ?? 'sin categoría'})`,
        undefined,
        { uso, modelo },
      );
    }

    const texto = respuesta.content
      .map((b) => (b.type === 'text' ? b.text : ''))
      .join('');
    let crudo: unknown;
    try {
      crudo = JSON.parse(texto);
    } catch (error) {
      throw new ErrorDeModelo('El modelo no devolvió JSON', error, { uso, modelo });
    }
    const validado = opciones.esquema.safeParse(crudo);
    if (!validado.success) {
      throw new ErrorDeModelo(
        `La respuesta no valida contra el esquema: ${validado.error.message}`,
        undefined,
        { uso, modelo },
      );
    }
    return { valor: validado.data, uso, reintentos: 0, modelo };
  }
```

`generarStream`:

```ts
  async *generarStream(opciones: OpcionesStream): AsyncIterable<FragmentoStream> {
    const modelo = this.opciones.modeloNarrador;
    let stream;
    try {
      stream = this.cliente.messages.stream({
        model: modelo,
        max_tokens: opciones.maxTokens ?? 4000,
        system: this.construirSistema(opciones.sistema, opciones.bloqueCacheado),
        messages: [{ role: 'user', content: opciones.usuario }],
        output_config: { effort: this.opciones.esfuerzoNarrador ?? 'medium' },
      });
    } catch (error) {
      throw new ErrorDeModelo(mensajeDeError(error), error, { modelo });
    }

    // La entrada se conoce en message_start: si el stream se corta, es lo que se cobra seguro.
    let usoInicio: Uso | null = null;
    try {
      for await (const evento of stream) {
        if (evento.type === 'message_start') {
          usoInicio = aUso(evento.message.usage);
          yield { tipo: 'inicio', uso: usoInicio, modelo };
        } else if (evento.type === 'content_block_delta' && evento.delta.type === 'text_delta') {
          yield { tipo: 'texto', texto: evento.delta.text };
        }
      }
      const final = await stream.finalMessage();
      const uso = aUso(final.usage);
      if (final.stop_reason === 'refusal') {
        throw new ErrorDeModelo(
          `El modelo declinó narrar la escena (${final.stop_details?.category ?? 'sin categoría'})`,
          undefined,
          { uso, modelo },
        );
      }
      yield { tipo: 'fin', uso, modelo };
    } catch (error) {
      if (error instanceof ErrorDeModelo) throw error;
      throw new ErrorDeModelo(mensajeDeError(error), error, {
        ...(usoInicio ? { uso: usoInicio } : {}),
        modelo,
      });
    }
  }
```

Actualizar el comentario de cabecera del archivo (punto 2): la salida se pide
con `messages.create` y `zodOutputFormat`, y se valida aquí con el esquema.

- [ ] **Step 4: Comprobar**

Run: `npm run typecheck` y `npx vitest run packages/server/tests/anthropic.test.ts`
Expected: PASS. Si el typecheck rechaza `output_config` en `create`, mira el
tipo `MessageCreateParams` del SDK
(`node_modules/@anthropic-ai/sdk/resources/messages/messages.d.ts`). La ayuda de
`zodOutputFormat` dice que se puede pasar a `.create()`. No cambies el formato
de petición sin avisar.

- [ ] **Step 5: Commit**

```bash
git add packages/server/src/llm/anthropic.ts packages/server/tests/anthropic.test.ts
git commit -m "E0: el proveedor de Anthropic adjunta uso y modelo a cada error"
```

---

### Task 5: La tabla `llamada_modelo` y el estado `turno.memoria`

**Files:**
- Modify: `packages/server/src/db/schema.sql` (final del archivo)
- Modify: `packages/server/src/db/migrate.ts` (`TABLAS_ESPERADAS`, migración `turno-memoria-ok`)
- Modify: `packages/shared/src/types/historia.ts` (`Turno.memoria`)
- Modify: `packages/server/src/db/repos/turno.ts` (`memoria` y `fijarMemoria`)
- Modify: `packages/server/src/engine/turno.ts:240-254` (`memoria: null`) y `:333-347` (`memoria: 'ok'`)
- Modify: literales de `Turno` en `tests/ayuda.ts:96-108`, `tests/ecos-pasada.test.ts:41,77,195`, `tests/efecto.test.ts:23`, `tests/motor.test.ts:100,130,159`, `tests/repos.test.ts:113,285`
- Test: `packages/server/tests/llamada.test.ts` (Create), `packages/server/tests/migracion.test.ts`

**Interfaces:**
- Produces:
  - `Turno.memoria: 'ok' | 'perdida' | null`;
  - `fijarMemoria(db: Db, turnoId: string, estado: 'ok' | 'perdida'): Promise<void>` en `db/repos/turno.ts`;
  - tabla `llamada_modelo` con las columnas de abajo.

- [ ] **Step 1: Escribir las pruebas que fallan.** `tests/llamada.test.ts`:

```ts
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '../src/db/client.js';
import { PASOS_LLAMADA } from '../src/llm/provider.js';
import { sembrar, HISTORIA_ID, TURNO_RAIZ } from './ayuda.js';
import { fijarMemoria, obtenerTurno } from '../src/db/repos/turno.js';

let db: Db;
beforeEach(async () => {
  ({ db } = await sembrar());
});
afterEach(async () => {
  await db.cerrar();
});

const insertar = (paso: string) =>
  db.query(
    `INSERT INTO llamada_modelo (id, paso, modelo, ok) VALUES ($1, $2, 'm', true)`,
    [`l-${paso}`, paso],
  );

describe('llamada_modelo', () => {
  it('el CHECK de paso acepta exactamente PASOS_LLAMADA', async () => {
    for (const paso of PASOS_LLAMADA) await insertar(paso);
    await expect(insertar('inventado')).rejects.toThrow();
  });

  it('las columnas numéricas valen 0 y repeticion false por defecto', async () => {
    await insertar('director');
    const { rows } = await db.query<Record<string, unknown>>(
      `SELECT intento, repeticion, entrada, salida, cache_lectura, cache_escritura, ms, historia_id, turno_id
         FROM llamada_modelo`,
    );
    expect(rows[0]).toEqual({
      intento: 1, repeticion: false, entrada: 0, salida: 0, cache_lectura: 0,
      cache_escritura: 0, ms: 0, historia_id: null, turno_id: null,
    });
  });
});

describe('turno.memoria', () => {
  it('fijarMemoria cambia el estado y guardarTurno no lo pisa', async () => {
    await fijarMemoria(db, TURNO_RAIZ, 'perdida');
    expect((await obtenerTurno(db, TURNO_RAIZ))!.memoria).toBe('perdida');
    void HISTORIA_ID;
  });
});
```

En `tests/migracion.test.ts`, una prueba nueva:

```ts
it('turno-memoria-ok marca los turnos viejos una sola vez', async () => {
  const { db } = await sembrar(); // ya migrada: el turno raíz es posterior a la migración
  await db.query(`UPDATE turno SET memoria = NULL`);
  await migrar(db); // segundo arranque: no vuelve a marcar
  const { rows } = await db.query<{ memoria: string | null }>(`SELECT memoria FROM turno`);
  expect(rows.every((r) => r.memoria === null)).toBe(true);
  await db.cerrar();
});
```

Añade también `['turno', 'memoria']` a `POSTERIORES` en esa misma prueba.

- [ ] **Step 2: Ejecutar y comprobar que falla**

Run: `npx vitest run packages/server/tests/llamada.test.ts packages/server/tests/migracion.test.ts`
Expected: FAIL («relation "llamada_modelo" does not exist»).

- [ ] **Step 3: Implementar.** Al final de `schema.sql`:

```sql
-- Una fila por cada intento de llamada al modelo. Sin claves foráneas: el gasto
-- sobrevive aunque se borre la partida. Rebobinar no la toca.
CREATE TABLE IF NOT EXISTS llamada_modelo (
  id              text PRIMARY KEY,
  -- Orden de inserción: los ids son aleatorios y creado_en puede empatar.
  serie           bigserial,
  historia_id     text,
  turno_id        text,
  -- Repite PASOS_LLAMADA de llm/provider.ts; una prueba lo comprueba.
  paso            text NOT NULL CHECK (paso IN
                    ('director','narrador','extractor','sugerencias','fichas','rumores','otro')),
  modelo          text NOT NULL,
  intento         integer NOT NULL DEFAULT 1,
  repeticion      boolean NOT NULL DEFAULT false,
  ok              boolean NOT NULL,
  motivo_error    text,
  entrada         integer NOT NULL DEFAULT 0,
  salida          integer NOT NULL DEFAULT 0,
  cache_lectura   integer NOT NULL DEFAULT 0,
  cache_escritura integer NOT NULL DEFAULT 0,
  ms              integer NOT NULL DEFAULT 0,
  creado_en       timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_llamada_creado ON llamada_modelo(creado_en);
CREATE INDEX IF NOT EXISTS idx_llamada_turno  ON llamada_modelo(turno_id);

-- Si el post-proceso guardó la memoria del turno. Null = sin terminar.
ALTER TABLE turno ADD COLUMN IF NOT EXISTS memoria text
  CHECK (memoria IS NULL OR memoria IN ('ok', 'perdida'));
```

En `migrate.ts`, al final de `migrar`:

```ts
  /*
   * Los turnos de antes de E0 no tienen estado de memoria. Se marcan una sola
   * vez como 'ok' para que `npm run coste` no los cuente como sin terminar.
   * Corre en el primer arranque, cuando no hay ningún turno en curso.
   */
  await aplicarUnaVez(db, 'turno-memoria-ok', `UPDATE turno SET memoria = 'ok' WHERE memoria IS NULL`);
```

y añadir `'llamada_modelo'` a `TABLAS_ESPERADAS`.

En `packages/shared/src/types/historia.ts`, dentro de `Turno`:

```ts
  /**
   * Si el post-proceso guardó la memoria de este turno: 'ok', 'perdida' (falló
   * la extracción y su repetición) o null (sin terminar).
   */
  memoria: 'ok' | 'perdida' | null;
```

En `db/repos/turno.ts`: `FilaTurno.memoria: 'ok' | 'perdida' | null`;
`aTurno` añade `memoria: fila.memoria ?? null`; `guardarTurno` inserta
`memoria` como `$13` (`turno.memoria`) y **no** lo añade al `ON CONFLICT ... DO UPDATE`.
Función nueva:

```ts
/** Lo llama el post-proceso al terminar la extracción. No es un efecto del turno. */
export async function fijarMemoria(
  db: Db,
  turnoId: string,
  estado: 'ok' | 'perdida',
): Promise<void> {
  await db.query(`UPDATE turno SET memoria = $2 WHERE id = $1`, [turnoId, estado]);
}
```

En `engine/turno.ts`: el turno de `jugarTurno` lleva `memoria: null` y el de
`abrirHistoria`, `memoria: 'ok'` (no tiene extracción). En los literales de
`Turno` de las pruebas listadas, añadir `memoria: 'ok'`.

- [ ] **Step 4: Comprobar**

Run: `npm run typecheck` y `npx vitest run packages/server/tests/llamada.test.ts packages/server/tests/migracion.test.ts packages/server/tests/repos.test.ts packages/server/tests/db.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add -A packages/server/src/db packages/shared/src/types/historia.ts packages/server/src/engine/turno.ts packages/server/tests
git commit -m "E0: tabla llamada_modelo y estado de memoria del turno"
```

---

### Task 6: `ConRegistro`: una fila por intento

**Files:**
- Create: `packages/server/src/db/repos/llamada.ts` (solo `registrarLlamada`; el resumen va en la Task 10)
- Create: `packages/server/src/llm/con-registro.ts`
- Modify: `packages/server/src/llm/index.ts` (exportar `ConRegistro`)
- Modify: `packages/server/src/contexto.ts:31-49`
- Test: `packages/server/tests/llamada.test.ts`

**Interfaces:**
- Consumes: `EtiquetaLlamada`, `ErrorDeModelo.uso/modelo`, fragmentos `inicio`/`fin` (Task 3); tabla (Task 5).
- Produces:

```ts
// db/repos/llamada.ts
export interface LlamadaModelo {
  id: string;
  historiaId: string | null;
  turnoId: string | null;
  paso: PasoLlamada;
  modelo: string;
  intento: number;
  repeticion: boolean;
  ok: boolean;
  motivoError: string | null;
  entrada: number;
  salida: number;
  cacheLectura: number;
  cacheEscritura: number;
  ms: number;
  creadoEn: string;
}
export async function registrarLlamada(db: Db, fila: Omit<LlamadaModelo, 'id' | 'creadoEn'>): Promise<void>;
export async function listarLlamadas(db: Db): Promise<LlamadaModelo[]>; // para pruebas y el informe
// llm/con-registro.ts
export class ConRegistro implements ProveedorModelo { constructor(interno: ProveedorModelo, db: Db) }
```

- [ ] **Step 1: Escribir las pruebas que fallan** (añadir a `tests/llamada.test.ts`):

```ts
import { vi } from 'vitest';
import { z } from 'zod';
import { ConRegistro } from '../src/llm/con-registro.js';
import { ConReintentos, ErrorDeModelo, USO_CERO, type ProveedorModelo } from '../src/llm/index.js';
import { ProveedorSimulado } from '../src/llm/simulado.js';
import { listarLlamadas } from '../src/db/repos/llamada.js';

const esquema = z.object({ a: z.number() });
const json = (p: ProveedorModelo, etiqueta = { paso: 'director' as const, historiaId: 'h', turnoId: 't' }) =>
  p.generarJson({ sistema: '', usuario: 'hola', esquema, etiqueta });

describe('ConRegistro', () => {
  it('una llamada buena y una que falla dejan cada una su fila', async () => {
    const p = new ConRegistro(new ProveedorSimulado({ guionJson: [{ a: 1 }, { a: 'mal' }] }), db);
    await json(p);
    await expect(json(p)).rejects.toThrow();
    const filas = await listarLlamadas(db);
    expect(filas.map((f) => [f.paso, f.ok, f.historiaId, f.turnoId, f.modelo])).toEqual([
      ['director', true, 'h', 't', 'simulado'],
      ['director', false, 'h', 't', 'desconocido'],
    ]);
    expect(filas[1]!.motivoError).toMatch(/no valida/);
  });

  it('un reintento deja dos filas, la segunda con intento 2', async () => {
    const p = new ConReintentos(new ConRegistro(new ProveedorSimulado({ guionJson: [{ a: 'mal' }, { a: 2 }] }), db));
    await json(p);
    expect((await listarLlamadas(db)).map((f) => [f.intento, f.ok])).toEqual([[1, false], [2, true]]);
  });

  it('un error con uso guarda sus tokens', async () => {
    const interno = {
      nombre: 'falso', esReal: true,
      generarJson: async () => {
        throw new ErrorDeModelo('no valida', undefined, { uso: { ...USO_CERO, entrada: 50, salida: 9 }, modelo: 'claude-sonnet-5' });
      },
      generarStream: () => (async function* () {})(),
    } as unknown as ProveedorModelo;
    await expect(json(new ConRegistro(interno, db))).rejects.toThrow();
    const [f] = await listarLlamadas(db);
    expect([f!.entrada, f!.salida, f!.modelo, f!.ok]).toEqual([50, 9, 'claude-sonnet-5', false]);
  });

  it('un stream cortado deja una fila con ok false y la entrada de inicio', async () => {
    const interno = {
      nombre: 'falso', esReal: true,
      generarJson: async () => { throw new Error('no'); },
      async *generarStream() {
        yield { tipo: 'inicio' as const, uso: { ...USO_CERO, entrada: 40 }, modelo: 'claude-opus-5' };
        yield { tipo: 'texto' as const, texto: 'Ho' };
        throw new ErrorDeModelo('socket hang up', undefined, { uso: { ...USO_CERO, entrada: 40 }, modelo: 'claude-opus-5' });
      },
    } as unknown as ProveedorModelo;
    const p = new ConRegistro(interno, db);
    await expect(
      (async () => {
        for await (const _ of p.generarStream({ sistema: '', usuario: '', etiqueta: { paso: 'narrador' } })) { /* leer */ }
      })(),
    ).rejects.toThrow();
    const [f] = await listarLlamadas(db);
    expect([f!.paso, f!.ok, f!.entrada, f!.modelo]).toEqual(['narrador', false, 40, 'claude-opus-5']);
  });

  it('un stream completo deja una fila buena con el uso del fin', async () => {
    const p = new ConRegistro(new ProveedorSimulado({ guionTexto: ['Hola mundo'] }), db);
    for await (const _ of p.generarStream({ sistema: '', usuario: 'abcd', etiqueta: { paso: 'narrador' } })) { /* leer */ }
    const [f] = await listarLlamadas(db);
    expect([f!.ok, f!.modelo]).toEqual([true, 'simulado']);
    expect(f!.salida).toBeGreaterThan(0);
  });

  it('una llamada sin etiqueta se guarda como otro', async () => {
    const p = new ConRegistro(new ProveedorSimulado({ guionJson: [{ a: 1 }] }), db);
    await p.generarJson({ sistema: '', usuario: '', esquema });
    expect((await listarLlamadas(db))[0]!.paso).toBe('otro');
  });

  it('si falla la escritura de la fila, la llamada sigue y el fallo sale en consola', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const p = new ConRegistro(new ProveedorSimulado({ guionJson: [{ a: 1 }] }), db);
    await db.query(`DROP TABLE llamada_modelo`);
    await expect(json(p)).resolves.toMatchObject({ valor: { a: 1 } });
    expect(error).toHaveBeenCalled();
    error.mockRestore();
  });
});
```

- [ ] **Step 2: Ejecutar y comprobar que falla**

Run: `npx vitest run packages/server/tests/llamada.test.ts`
Expected: FAIL (no existen los módulos).

- [ ] **Step 3: Implementar** `db/repos/llamada.ts`:

```ts
/**
 * Lo que cuesta cada llamada al modelo. Una fila por intento, con éxito o sin él.
 * No es un efecto del turno: rebobinar no la toca, porque el gasto ya está hecho.
 */

import type { Db } from '../client.js';
import type { PasoLlamada } from '../../llm/provider.js';
import { nuevoId } from '../../util/id.js';

export interface LlamadaModelo {
  id: string;
  historiaId: string | null;
  turnoId: string | null;
  paso: PasoLlamada;
  modelo: string;
  intento: number;
  repeticion: boolean;
  ok: boolean;
  motivoError: string | null;
  entrada: number;
  salida: number;
  cacheLectura: number;
  cacheEscritura: number;
  ms: number;
  creadoEn: string;
}

interface FilaLlamada {
  id: string;
  historia_id: string | null;
  turno_id: string | null;
  paso: PasoLlamada;
  modelo: string;
  intento: number;
  repeticion: boolean;
  ok: boolean;
  motivo_error: string | null;
  entrada: number;
  salida: number;
  cache_lectura: number;
  cache_escritura: number;
  ms: number;
  creado_en: Date | string;
}

export function aLlamada(f: FilaLlamada): LlamadaModelo {
  return {
    id: f.id,
    historiaId: f.historia_id,
    turnoId: f.turno_id,
    paso: f.paso,
    modelo: f.modelo,
    intento: f.intento,
    repeticion: f.repeticion,
    ok: f.ok,
    motivoError: f.motivo_error,
    entrada: f.entrada,
    salida: f.salida,
    cacheLectura: f.cache_lectura,
    cacheEscritura: f.cache_escritura,
    ms: f.ms,
    creadoEn: new Date(f.creado_en).toISOString(),
  };
}

export async function registrarLlamada(
  db: Db,
  fila: Omit<LlamadaModelo, 'id' | 'creadoEn'>,
): Promise<void> {
  await db.query(
    `INSERT INTO llamada_modelo (id, historia_id, turno_id, paso, modelo, intento, repeticion, ok,
                                 motivo_error, entrada, salida, cache_lectura, cache_escritura, ms)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)`,
    [
      nuevoId('llam'), fila.historiaId, fila.turnoId, fila.paso, fila.modelo, fila.intento,
      fila.repeticion, fila.ok, fila.motivoError, fila.entrada, fila.salida, fila.cacheLectura,
      fila.cacheEscritura, Math.round(fila.ms),
    ],
  );
}

/** Todas, en orden de creación. */
export async function listarLlamadas(db: Db): Promise<LlamadaModelo[]> {
  const { rows } = await db.query<FilaLlamada>(
    `SELECT * FROM llamada_modelo ORDER BY serie`,
  );
  return rows.map(aLlamada);
}
```

`llm/con-registro.ts`:

```ts
/**
 * Una fila en `llamada_modelo` por cada intento, bueno o malo.
 *
 * Va DENTRO de `ConReintentos`, para que cada intento deje su fila. Nunca rompe
 * una llamada: si la fila no se puede escribir, lo dice en consola y sigue.
 */

import type { Db } from '../db/client.js';
import { registrarLlamada } from '../db/repos/llamada.js';
import {
  ErrorDeModelo,
  USO_CERO,
  type EtiquetaLlamada,
  type FragmentoStream,
  type OpcionesJson,
  type OpcionesStream,
  type ProveedorModelo,
  type ResultadoJson,
  type Uso,
} from './provider.js';

interface Resultado {
  modelo: string;
  ok: boolean;
  motivoError: string | null;
  uso: Uso;
  ms: number;
}

const mensaje = (error: unknown) => (error instanceof Error ? error.message : String(error));

export class ConRegistro implements ProveedorModelo {
  readonly nombre: string;
  readonly esReal: boolean;

  constructor(
    private readonly interno: ProveedorModelo,
    private readonly db: Db,
  ) {
    this.nombre = interno.nombre;
    this.esReal = interno.esReal;
  }

  async generarJson<T>(opciones: OpcionesJson<T>): Promise<ResultadoJson<T>> {
    const inicio = Date.now();
    try {
      const r = await this.interno.generarJson(opciones);
      await this.registrar(opciones.etiqueta, {
        modelo: r.modelo, ok: true, motivoError: null, uso: r.uso, ms: Date.now() - inicio,
      });
      return r;
    } catch (error) {
      const e = error instanceof ErrorDeModelo ? error : null;
      await this.registrar(opciones.etiqueta, {
        modelo: e?.modelo ?? 'desconocido',
        ok: false,
        motivoError: mensaje(error),
        uso: e?.uso ?? USO_CERO,
        ms: Date.now() - inicio,
      });
      throw error;
    }
  }

  async *generarStream(opciones: OpcionesStream): AsyncIterable<FragmentoStream> {
    const inicio = Date.now();
    let modelo = 'desconocido';
    let uso: Uso = USO_CERO;
    let ok = false;
    let motivoError: string | null = 'el stream terminó sin fin';
    try {
      for await (const f of this.interno.generarStream(opciones)) {
        if (f.tipo === 'inicio') {
          modelo = f.modelo;
          uso = f.uso;
        } else if (f.tipo === 'fin') {
          modelo = f.modelo;
          uso = f.uso;
          ok = true;
          motivoError = null;
        }
        yield f;
      }
    } catch (error) {
      if (error instanceof ErrorDeModelo) {
        modelo = error.modelo ?? modelo;
        uso = error.uso ?? uso;
      }
      ok = false;
      motivoError = mensaje(error);
      throw error;
    } finally {
      await this.registrar(opciones.etiqueta, { modelo, ok, motivoError, uso, ms: Date.now() - inicio });
    }
  }

  private async registrar(etiqueta: EtiquetaLlamada | undefined, r: Resultado): Promise<void> {
    try {
      await registrarLlamada(this.db, {
        historiaId: etiqueta?.historiaId ?? null,
        turnoId: etiqueta?.turnoId ?? null,
        paso: etiqueta?.paso ?? 'otro',
        modelo: r.modelo,
        intento: etiqueta?.intento ?? 1,
        repeticion: etiqueta?.repeticion ?? false,
        ok: r.ok,
        motivoError: r.motivoError,
        entrada: r.uso.entrada,
        salida: r.uso.salida,
        cacheLectura: r.uso.cacheados,
        cacheEscritura: r.uso.escrituraCache,
        ms: r.ms,
      });
    } catch (error) {
      console.error('  llamada_modelo: no se pudo registrar —', mensaje(error));
    }
  }
}
```

En `llm/index.ts`: `export { ConRegistro } from './con-registro.js';`.

En `contexto.ts`, componer `new ConReintentos(new ConRegistro(<interno>, db))`
en las dos ramas (Anthropic y simulado). El simulado también va envuelto, para
que las pruebas de la API cubran `llamada_modelo`.

- [ ] **Step 4: Comprobar**

Run: `npm run typecheck` y `npx vitest run packages/server/tests/llamada.test.ts packages/server/tests/api.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add -A packages/server/src packages/server/tests/llamada.test.ts
git commit -m "E0: ConRegistro escribe una fila por intento de llamada"
```

---

### Task 7: Cada llamada del motor declara su paso

**Files:**
- Modify: `packages/server/src/engine/director.ts:36-47` (`dirigir(..., etiqueta)`)
- Modify: `packages/server/src/engine/sugerencias.ts:22-31` (`generarSugerencias(..., etiqueta)`)
- Modify: `packages/server/src/engine/fichas.ts:82-125,220-236` (`OpcionesFicha.etiqueta`)
- Modify: `packages/server/src/engine/ecos/pasada.ts:45,136` (`pasadaDeEcos(o, etiqueta)`)
- Modify: `packages/server/src/engine/postproceso.ts:199-210,378,397` (pasar etiquetas; `extraer` con `paso: 'extractor'`)
- Modify: `packages/server/src/engine/turno.ts` (id del turno al principio; etiquetas del Director y del Narrador)
- Modify: `packages/server/src/rutas.ts:340` (`asegurarFicha` con `{ paso: 'fichas', historiaId: id }`)
- Modify: llamadas en pruebas: `tests/motor.test.ts:421,437,452,747`, `tests/sugerencias.test.ts:33-65`, `tests/fichas.test.ts:40-101`, `tests/director.test.ts:254`, `tests/registro-visible.test.ts:44`, `tests/ecos-pasada.test.ts` (todas las llamadas a `pasadaDeEcos`)
- Test: `packages/server/tests/llamada.test.ts`

**Interfaces:**
- Consumes: `EtiquetaLlamada` (Task 3), `ConRegistro` (Task 6).
- Produces: `dirigir(proveedor, entrada, etiqueta)`,
  `generarSugerencias(proveedor, contexto, etiqueta)`,
  `OpcionesFicha.etiqueta: EtiquetaLlamada` (también en `asegurarFichas`) y
  `pasadaDeEcos(o, etiqueta)`. `jugarTurno` genera `turnoId` antes del Director.

- [ ] **Step 1: Escribir la prueba que falla** (en `tests/llamada.test.ts`):

```ts
import { DecisionDirector, JUGADOR } from '@umbral/shared';
import { abrirHistoria, jugarTurnoCompleto } from '../src/engine/turno.js';
import { pasadaDeEcos } from '../src/engine/ecos/pasada.js';
import { guardarHecho } from '../src/db/repos/memoria.js';
import { guardarTurno } from '../src/db/repos/turno.js';
import { rebobinar } from '../src/engine/rebobinado.js';

function decisionMinima(): DecisionDirector {
  return {
    enEscena: [{ personajeId: 'kaede', motivo: 'sigue en el vagón' }],
    entran: [], salen: [], memoriasUsadas: [], hiloQueAvanza: null, compas: 'tension',
    reacciones: [], relacionesDelHilo: [], formativo: [], personajeNuevoNecesario: null,
    notaParaNarrador: 'Breve.', escena: { accion: 'continua', salto: null, nueva: null },
    avance: 'breve', clima: null, ofertaDeSalto: null, ecoAlJugador: null,
  };
}

const EXTRACCION_CON_HECHO = {
  hechos: [{ texto: 'Kaede guarda la carta', importancia: 3, anclado: false, entidades: ['kaede'], alcance: 'ninguno' }],
  estados: [], siguientePasoDelHilo: null, esfuerzos: [], relaciones: [], entreEllos: [],
  objetos: [], dinero: [], conocido: [], ecosMencionados: [],
};

describe('ningún sitio del motor registra paso otro', () => {
  it('un turno completo, una ficha y una pasada de ecos llevan su paso', async () => {
    await abrirHistoria(db, HISTORIA_ID, 'Despiertas.');
    const proveedor = new ConReintentos(
      new ConRegistro(
        new ProveedorSimulado({
          guionJson: [decisionMinima(), EXTRACCION_CON_HECHO],
          alProponerEcos: () => ({ ecos: [] }),
        }),
        db,
      ),
    );
    const turno = await jugarTurnoCompleto({ db, proveedor, historiaId: HISTORIA_ID, entradaJugador: 'Miro a Kaede' });

    // rumores: la pasada solo corre al cerrar escena o cada 8 turnos; se llama directamente
    // con un hecho público pendiente, para que llame al modelo.
    await guardarHecho(db, {
      id: 'h-pub', historiaId: HISTORIA_ID, turnoOrigenId: turno.id, texto: 'Gritaste en el vagón',
      importancia: 3, anclado: false, superadoPor: null, entidades: [JUGADOR],
      testigos: ['kaede', JUGADOR], alcance: 'publico', ecosRevisado: false,
      creadoEn: new Date().toISOString(),
    });
    await pasadaDeEcos(
      {
        db, proveedor, historiaId: HISTORIA_ID, turnoId: turno.id, indice: 1,
        entrada: {} as never, decision: {} as never, prosa: '', minutosTranscurridos: 5,
        proposito: '', escenaCerrada: 'esc', minutoActual: 100, turnosEnEscena: 1,
      },
      { paso: 'rumores', historiaId: HISTORIA_ID, turnoId: turno.id },
    );

    const filas = await listarLlamadas(db);
    const pasos = new Set(filas.map((f) => f.paso));
    for (const paso of ['director', 'narrador', 'extractor', 'sugerencias', 'fichas', 'rumores']) {
      expect(pasos, paso).toContain(paso);
    }
    expect(pasos).not.toContain('otro');
    // El Director y el Narrador quedan asociados a su turno.
    expect(filas.filter((f) => f.paso === 'director' || f.paso === 'narrador').every((f) => f.turnoId === turno.id)).toBe(true);

    // Rebobinar no borra filas: el gasto ya está hecho.
    await rebobinar(db, HISTORIA_ID, turno.id);
    expect(await listarLlamadas(db)).toHaveLength(filas.length);
  });
});
```

Si `pasadaDeEcos` no llama al modelo con este hecho porque le falta algo de la
preparación (ubicaciones, vínculos), copia la preparación de
`tests/ecos-pasada.test.ts` (`vinculoCercano`, en sus líneas 64-75) dentro de
esta prueba. La prueba tiene que ver la fila `rumores`.

- [ ] **Step 2: Ejecutar y comprobar que falla**

Run: `npx vitest run packages/server/tests/llamada.test.ts`
Expected: FAIL (los pasos salen como `otro`, y `pasadaDeEcos` no acepta etiqueta).

- [ ] **Step 3: Implementar**

- `dirigir(proveedor, entrada, etiqueta: EtiquetaLlamada)` pasa `etiqueta` a
  `generarJson`.
- `generarSugerencias(proveedor, contexto, etiqueta: EtiquetaLlamada)` pasa
  `etiqueta`.
- `OpcionesFicha` gana `etiqueta: EtiquetaLlamada`; `asegurarFicha` la pasa a
  `generarJson`; `asegurarFichas` la recibe en `o` y la reparte (ya hace
  `{ ...o, personajeId }`).
- `pasadaDeEcos(o, etiqueta: EtiquetaLlamada)` la pasa a su `generarJson`
  (línea ~136).
- En `postproceso.ts`, con `const base = { historiaId, turnoId };`:
  - `generarSugerencias(..., { paso: 'sugerencias', ...base })`;
  - `asegurarFichas({ db, proveedor, historiaId, etiqueta: { paso: 'fichas', ...base } }, ...)`;
  - `pasadaDeEcos(opciones, { paso: 'rumores', ...base })`;
  - en `extraer`, `etiqueta: { paso: 'extractor', historiaId: opciones.historiaId, turnoId: opciones.turnoId }`.
- En `engine/turno.ts`, `const turnoId = nuevoId('turno');` justo después de
  `const { db, proveedor, historiaId } = opciones;`. `dirigir(proveedor, entrada, { paso: 'director', historiaId, turnoId })`,
  `narrar(proveedor, contexto, { paso: 'narrador', historiaId, turnoId })` y
  `id: turnoId` en el literal del turno.
- En `rutas.ts:340`, `etiqueta: { paso: 'fichas', historiaId: id }`.
- En las pruebas listadas, añadir la etiqueta del paso que toque, por ejemplo
  `dirigir(proveedor, entrada, { paso: 'director' })`,
  `generarSugerencias(proveedor, contexto, { paso: 'sugerencias' })`,
  `asegurarFicha({ ..., etiqueta: { paso: 'fichas' } })` y
  `pasadaDeEcos(opciones(p), { paso: 'rumores' })`.

- [ ] **Step 4: Comprobar**

Run: `npm run typecheck` y `npx vitest run packages/server/tests/llamada.test.ts packages/server/tests/motor.test.ts packages/server/tests/sugerencias.test.ts packages/server/tests/fichas.test.ts packages/server/tests/director.test.ts packages/server/tests/registro-visible.test.ts packages/server/tests/ecos-pasada.test.ts packages/server/tests/turno.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add -A packages/server/src packages/server/tests
git commit -m "E0: cada llamada del motor declara su paso y su turno"
```

---

### Task 8: La extracción se repite una vez y el turno guarda si tiene memoria

**Files:**
- Modify: `packages/server/src/engine/postproceso.ts` (`extraer`, `esExtraccionVacia`, `fijarMemoria`)
- Test: `packages/server/tests/memoria-perdida.test.ts` (Create)

**Interfaces:**
- Consumes: `fijarMemoria` (Task 5), etiquetas (Task 7).
- Produces:
  - `export function esExtraccionVacia(extraccion: Extraccion, prosa: string): boolean`;
  - `extraer(...)` devuelve `Promise<{ extraccion: Extraccion; memoria: 'ok' | 'perdida' }>`;
  - `EXTRACCION_VACIA: Extraccion`, exportada.

- [ ] **Step 1: Escribir las pruebas que fallan** (`tests/memoria-perdida.test.ts`):

```ts
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { DecisionDirector } from '@umbral/shared';
import type { Db } from '../src/db/client.js';
import { HISTORIA_ID, sembrar } from './ayuda.js';
import { ProveedorSimulado } from '../src/llm/simulado.js';
import { ConReintentos } from '../src/llm/index.js';
import { ConRegistro } from '../src/llm/con-registro.js';
import { abrirHistoria, jugarTurnoCompleto } from '../src/engine/turno.js';
import { obtenerTurno } from '../src/db/repos/turno.js';
import { listarHechos } from '../src/db/repos/memoria.js';
import { listarLlamadas } from '../src/db/repos/llamada.js';
import { EXTRACCION_VACIA, esExtraccionVacia } from '../src/engine/postproceso.js';

let db: Db;
beforeEach(async () => {
  ({ db } = await sembrar());
  await abrirHistoria(db, HISTORIA_ID, 'Despiertas.');
});
afterEach(async () => {
  await db.cerrar();
});

const decision = (): DecisionDirector => ({
  enEscena: [{ personajeId: 'kaede', motivo: 'sigue' }], entran: [], salen: [], memoriasUsadas: [],
  hiloQueAvanza: null, compas: 'tension', reacciones: [], relacionesDelHilo: [], formativo: [],
  personajeNuevoNecesario: null, notaParaNarrador: 'Breve.',
  escena: { accion: 'continua', salto: null, nueva: null }, avance: 'breve', clima: null,
  ofertaDeSalto: null, ecoAlJugador: null,
});
const conHecho = (texto: string) => ({
  ...EXTRACCION_VACIA,
  hechos: [{ texto, importancia: 3, anclado: false, entidades: ['kaede'], alcance: 'ninguno' }],
});
const MALA = { hechos: 'esto no valida' };

function proveedor(guion: unknown[]) {
  return new ConReintentos(new ConRegistro(new ProveedorSimulado({ guionJson: guion }), db));
}

describe('esExtraccionVacia', () => {
  const larga = 'palabra '.repeat(151);
  it('vacía en un pasaje de más de 150 palabras', () => {
    expect(esExtraccionVacia(EXTRACCION_VACIA, larga)).toBe(true);
  });
  it('no vacía en un pasaje corto', () => {
    expect(esExtraccionVacia(EXTRACCION_VACIA, 'palabra '.repeat(150))).toBe(false);
  });
  it('no vacía si trae un hecho o una relación', () => {
    expect(esExtraccionVacia(conHecho('x') as never, larga)).toBe(false);
  });
});

describe('memoria del turno', () => {
  it('falla la original y la repetición: perdida, con log y sin hechos', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const p = proveedor([decision(), MALA, MALA, MALA, MALA]);
    const turno = await jugarTurnoCompleto({ db, proveedor: p, historiaId: HISTORIA_ID, entradaJugador: 'Miro' });
    expect((await obtenerTurno(db, turno.id))!.memoria).toBe('perdida');
    expect(error).toHaveBeenCalled();
    expect(await listarHechos(db, HISTORIA_ID)).toHaveLength(0);
    const extractor = (await listarLlamadas(db)).filter((f) => f.paso === 'extractor');
    expect(extractor.map((f) => [f.repeticion, f.intento])).toEqual([
      [false, 1], [false, 2], [true, 1], [true, 2],
    ]);
    // Las sugerencias corren una sola vez.
    expect((await listarLlamadas(db)).filter((f) => f.paso === 'sugerencias')).toHaveLength(1);
    error.mockRestore();
  });

  it('falla la original y acierta la repetición: ok y los hechos una sola vez', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const p = proveedor([decision(), MALA, MALA, conHecho('Kaede esconde la carta')]);
    const turno = await jugarTurnoCompleto({ db, proveedor: p, historiaId: HISTORIA_ID, entradaJugador: 'Miro' });
    expect((await obtenerTurno(db, turno.id))!.memoria).toBe('ok');
    expect((await listarHechos(db, HISTORIA_ID)).filter((h) => h.texto === 'Kaede esconde la carta')).toHaveLength(1);
    vi.restoreAllMocks();
  });

  it('una extracción vacía en un pasaje largo se repite', async () => {
    const p = new ConReintentos(
      new ConRegistro(
        new ProveedorSimulado({
          guionJson: [decision(), EXTRACCION_VACIA, conHecho('Kaede tose')],
          guionTexto: ['palabra '.repeat(200)],
        }),
        db,
      ),
    );
    const turno = await jugarTurnoCompleto({ db, proveedor: p, historiaId: HISTORIA_ID, entradaJugador: 'Miro' });
    expect((await obtenerTurno(db, turno.id))!.memoria).toBe('ok');
    expect((await listarLlamadas(db)).filter((f) => f.paso === 'extractor' && f.repeticion)).toHaveLength(1);
  });

  it('el turno de apertura queda en ok', async () => {
    const { rows } = await db.query<{ memoria: string }>(`SELECT memoria FROM turno WHERE indice = 0 ORDER BY creado_en DESC LIMIT 1`);
    expect(rows[0]!.memoria).toBe('ok');
  });

  it('rebobinar el turno perdido funciona y deja regenerarlo', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { rebobinar } = await import('../src/engine/rebobinado.js');
    const p = proveedor([decision(), MALA, MALA, MALA, MALA, decision(), conHecho('Kaede ríe')]);
    const perdido = await jugarTurnoCompleto({ db, proveedor: p, historiaId: HISTORIA_ID, entradaJugador: 'Miro' });
    await rebobinar(db, HISTORIA_ID, perdido.id);
    const nuevo = await jugarTurnoCompleto({ db, proveedor: p, historiaId: HISTORIA_ID, entradaJugador: 'Miro' });
    expect((await obtenerTurno(db, nuevo.id))!.memoria).toBe('ok');
    vi.restoreAllMocks();
  });
});
```

Atención: el simulado comparte la cola `guionJson` entre el Director y el
extractor (las sugerencias y las fichas tienen su propio carril). Si la cola no
cuadra con el orden real de las llamadas, ajusta el guion, no el motor.

- [ ] **Step 2: Ejecutar y comprobar que falla**

Run: `npx vitest run packages/server/tests/memoria-perdida.test.ts`
Expected: FAIL (`EXTRACCION_VACIA` y `esExtraccionVacia` no existen; `memoria` queda en null).

- [ ] **Step 3: Implementar** en `postproceso.ts`:

```ts
export const EXTRACCION_VACIA: Extraccion = {
  hechos: [], estados: [], siguientePasoDelHilo: null, esfuerzos: [], relaciones: [],
  entreEllos: [], objetos: [], dinero: [], conocido: [], ecosMencionados: [],
};

/** Ningún hecho ni cambio de relación en un pasaje de más de 150 palabras. */
export function esExtraccionVacia(extraccion: Extraccion, prosa: string): boolean {
  const palabras = prosa.split(/\s+/).filter(Boolean).length;
  return (
    palabras > 150 &&
    extraccion.hechos.length === 0 &&
    extraccion.relaciones.length === 0 &&
    extraccion.entreEllos.length === 0
  );
}
```

`extraer` pasa a hacer una llamada (con sus 2 intentos de `ConReintentos`) y,
si falla o sale vacía, una sola repetición con `repeticion: true`:

```ts
async function extraer(
  opciones: OpcionesPostproceso,
  enEscena: string[],
  saben: Eco[],
): Promise<{ extraccion: Extraccion; memoria: 'ok' | 'perdida' }> {
  const historia = await obtenerHistoria(opciones.db, opciones.historiaId);
  const mundo = historia ? await obtenerMundo(opciones.db, historia.mundoId) : null;
  const pedir = async (repeticion: boolean) => {
    const { valor } = await opciones.proveedor.generarJson({
      sistema: SISTEMA_EXTRACTOR,
      usuario: mensajeExtractor({ /* lo mismo que hoy */ }),
      esquema: ExtraccionEsquema,
      maxTokens: 4000,
      etiqueta: {
        paso: 'extractor',
        historiaId: opciones.historiaId,
        turnoId: opciones.turnoId,
        repeticion,
      },
    });
    return valor;
  };

  /*
   * Una repetición, en línea, antes de aplicar nada: así nada se duplica.
   * Si la repetición también falla, el turno sigue sin memoria y queda marcado.
   */
  for (const repeticion of [false, true]) {
    try {
      const extraccion = await pedir(repeticion);
      if (!esExtraccionVacia(extraccion, opciones.prosa)) return { extraccion, memoria: 'ok' };
      if (repeticion) return { extraccion, memoria: 'ok' }; // vacía dos veces: se acepta como está
      console.error(`  extractor: extracción vacía en el turno ${opciones.turnoId}; se repite`);
    } catch (error) {
      console.error(
        `  extractor: falló en el turno ${opciones.turnoId}${repeticion ? ' (repetición)' : ''} —`,
        error instanceof Error ? error.message : error,
      );
    }
  }
  return { extraccion: EXTRACCION_VACIA, memoria: 'perdida' };
}
```

En `postprocesar`: `const [{ extraccion, memoria }, sugerencias] = await Promise.all([...])`.
Después del bucle de hechos y antes de `sellarEfectos(db, turnoId)`, llama a
`await fijarMemoria(db, turnoId, memoria);` (importada de `../db/repos/turno.js`).
El resto del post-proceso (estados, registro, ecos) sigue igual con la
extracción que haya.

Decisión de detalle: una extracción vacía dos veces se guarda como `ok`, porque
el modelo respondió bien. Solo los fallos acaban en `perdida`. Lo vacío queda
en el log y en `llamada_modelo` (repetición). Si la spec dice otra cosa al
revisarla, avisa.

- [ ] **Step 4: Comprobar**

Run: `npm run typecheck` y `npx vitest run packages/server/tests/memoria-perdida.test.ts packages/server/tests/turno.test.ts packages/server/tests/motor.test.ts`
Expected: PASS. Si alguna prueba existente guionaba una extracción vacía con
prosa de más de 150 palabras, ahora habrá una llamada más al extractor:
encola una segunda extracción en esa prueba.

- [ ] **Step 5: Commit**

```bash
git add packages/server/src/engine/postproceso.ts packages/server/tests
git commit -m "E0: la extraccion se repite una vez y el turno guarda si tiene memoria"
```

---

### Task 9: Sin turnos solapados

**Files:**
- Modify: `packages/server/src/engine/turno.ts` (`postprocesoEnCurso`, `esperarPostproceso`)
- Modify: `packages/server/src/rutas.ts:182-186,239-292` (esperar antes de rebobinar, regenerar, activar y borrar)
- Test: `packages/server/tests/memoria-perdida.test.ts`

**Interfaces:**
- Produces: `export function esperarPostproceso(historiaId: string): Promise<void>`.

- [ ] **Step 1: Escribir las pruebas que fallan** (en `tests/memoria-perdida.test.ts`):

```ts
import { jugarTurno, esperarPostproceso } from '../src/engine/turno.js';
import { listarHechos } from '../src/db/repos/memoria.js';

describe('sin turnos solapados', () => {
  it('un turno que empieza durante el post-proceso del anterior espera a que termine', async () => {
    // El extractor del primer turno tarda; el Director del segundo tiene que ver su hecho.
    let soltar!: () => void;
    const bloqueo = new Promise<void>((r) => (soltar = r));
    const vistoPorDirector: number[] = [];
    const sim = new ProveedorSimulado({
      guionJson: [decision(), conHecho('Kaede esconde la carta'), decision(), EXTRACCION_VACIA],
    });
    const original = sim.generarJson.bind(sim);
    // Se cuenta por paso: las sugerencias y las fichas también pasan por generarJson.
    let extracciones = 0;
    let directores = 0;
    sim.generarJson = (async (o: Parameters<typeof original>[0]) => {
      if (o.etiqueta?.paso === 'extractor' && ++extracciones === 1) await bloqueo;
      if (o.etiqueta?.paso === 'director' && ++directores === 2) {
        vistoPorDirector.push((await listarHechos(db, HISTORIA_ID)).length);
      }
      return original(o);
    }) as typeof sim.generarJson;

    // Primer turno: se lee hasta 'fin' y se deja el post-proceso corriendo.
    const gen = jugarTurno({ db, proveedor: sim, historiaId: HISTORIA_ID, entradaJugador: 'Uno' });
    for await (const e of gen) if (e.tipo === 'fin') break;
    // OJO: break cierra el generador; el post-proceso tiene que seguir igualmente (ver Step 3).

    const segundo = jugarTurnoCompleto({ db, proveedor: sim, historiaId: HISTORIA_ID, entradaJugador: 'Dos' });
    setTimeout(soltar, 50);
    await segundo;
    expect(vistoPorDirector[0]).toBeGreaterThan(0);
  });

  it('esperarPostproceso de una historia sin post-proceso se resuelve enseguida', async () => {
    await expect(esperarPostproceso('nadie')).resolves.toBeUndefined();
  });
});
```

- [ ] **Step 2: Ejecutar y comprobar que falla**

Run: `npx vitest run packages/server/tests/memoria-perdida.test.ts`
Expected: FAIL (`esperarPostproceso` no existe, y el segundo Director ve 0 hechos).

- [ ] **Step 3: Implementar** en `engine/turno.ts`:

```ts
/**
 * El post-proceso en curso de cada historia.
 *
 * Mientras dura, el turno siguiente de esa historia espera: así el Director no
 * lee memoria a medio escribir y los `registrarCambio` de dos turnos no se
 * intercalan. Rebobinar, regenerar, activar y borrar esperan lo mismo.
 */
const postprocesoEnCurso = new Map<string, Promise<void>>();

export function esperarPostproceso(historiaId: string): Promise<void> {
  return postprocesoEnCurso.get(historiaId) ?? Promise.resolve();
}
```

En `jugarTurno`, antes de `yield { tipo: 'pensando', fase: 'director' }`:
`await esperarPostproceso(historiaId);`.

El post-proceso se lanza y se registra **antes** de emitir `fin`, para que
ningún turno nuevo pueda colarse entre medias, y se espera después:

```ts
  const enCurso = postprocesar({ /* las mismas opciones que hoy */ })
    .then(() => undefined)
    .catch((error: unknown) => {
      console.error('  post-proceso: falló —', error instanceof Error ? error.message : error);
    });
  postprocesoEnCurso.set(historiaId, enCurso);
  void enCurso.finally(() => {
    if (postprocesoEnCurso.get(historiaId) === enCurso) postprocesoEnCurso.delete(historiaId);
  });

  // El jugador ya puede leer. Todo lo que viene después es trabajo invisible.
  yield { tipo: 'fin', turno };

  await enCurso;
  yield { tipo: 'listo' };
```

Así, si el consumidor deja de leer tras `fin`, el post-proceso sigue igual,
porque ya está lanzado. El valor `turnosEnEscena` que hoy se calcula con `await`
dentro del objeto de opciones se calcula antes, en una variable.

En `rutas.ts`, importar `esperarPostproceso` y llamarlo:
- en `DELETE /api/historias/:id`, antes de `borrarHistoria`: `await esperarPostproceso(id);`;
- en `rebobinar` y `activar`, después de leer el turno: `await esperarPostproceso(turno.historiaId);`;
- en `regenerar`, antes de `rebobinar(...)`: `await esperarPostproceso(turno.historiaId);`.

Añade a `tests/memoria-perdida.test.ts` dos pruebas más, con la misma técnica
de bloqueo del Step 1:
- `rebobinar` llamado vía `esperarPostproceso(HISTORIA_ID).then(() => rebobinar(...))`
  mientras el extractor está bloqueado: tras soltar, los hechos del turno
  rebobinado no quedan en la memoria;
- `activarTurno` igual: termina después del post-proceso.

- [ ] **Step 4: Comprobar**

Run: `npm run typecheck` y `npx vitest run packages/server/tests/memoria-perdida.test.ts packages/server/tests/turno.test.ts packages/server/tests/api.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add packages/server/src/engine/turno.ts packages/server/src/rutas.ts packages/server/tests/memoria-perdida.test.ts
git commit -m "E0: un turno espera a que termine el post-proceso del anterior"
```

---

### Task 10: El resumen de coste y `GET /api/coste`

**Files:**
- Modify: `packages/shared/src/types/api.ts` (`ResumenCoste`)
- Modify: `packages/server/src/db/repos/llamada.ts` (`gastoEntre`, `resumenPorPaso`)
- Create: `packages/server/src/util/sesion.ts` (`firmaDeSesion`, movida desde `rutas.ts:59`)
- Modify: `packages/server/src/rutas.ts` (ruta nueva; importar `firmaDeSesion`)
- Test: `packages/server/tests/coste.test.ts` (Create), `packages/server/tests/api.test.ts`

**Interfaces:**
- Consumes: `costeUsd` (Task 2), `llamada_modelo` y `turno.memoria` (Task 5).
- Produces:

```ts
// packages/shared/src/types/api.ts
export interface ResumenCostePaso {
  paso: string;
  llamadas: number;
  reintentos: number;
  repeticiones: number;
  entrada: number;
  salida: number;
  cacheLectura: number;
  cacheEscritura: number;
  usd: number | null;
}
export interface ResumenCoste {
  alcance: { historiaId: string | null; ultimosTurnos: number | null };
  turnos: number;
  porPaso: ResumenCostePaso[];
  totalUsd: number;
  mediaPorTurnoUsd: number | null;
  ventana: { desde: string; hasta: string; usd: number; llamadas: number } | null;
  hoyUsd: number;
  mesUsd: number;
  turnosDiariosCon50: number | null;
  memoriaPerdida: { n: number; pct: number };
  sinTerminar: { n: number; pct: number };
  modelosSinPrecio: string[];
}
// db/repos/llamada.ts
export async function gastoEntre(db: Db, desde: string, hasta: string): Promise<{ usd: number; llamadas: number }>;
export async function resumenPorPaso(
  db: Db,
  opciones: { historiaId?: string; ultimosTurnos?: number; desde?: string; hasta?: string },
): Promise<ResumenCoste>;
// util/sesion.ts (se mueve desde rutas.ts:59, que pasa a importarla)
export function firmaDeSesion(claveAcceso: string): string;
```

Definiciones (spec, punto 4; no cambiar sin avisar):
- turnos del alcance: los que tienen al menos una fila en `llamada_modelo`, de
  la historia dada o de todas, sin el de apertura (`indice = 0`); con
  `ultimosTurnos`, los N más recientes por `turno.creado_en`;
- `mediaPorTurnoUsd` = USD de las filas con `turno_id` en el alcance ÷ número
  de esos turnos (null si son 0);
- `totalUsd` = las filas con `turno_id` en el alcance, más las filas con
  `turno_id` null cuyo `creado_en` cae entre el mínimo y el máximo `creado_en`
  de las filas del alcance;
- `ventana` = `gastoEntre(desde, hasta)` con todas las filas de la ventana
  (solo si vienen los dos);
- `hoyUsd` y `mesUsd` = todas las filas del día y del mes naturales, en la hora
  local del servidor;
- `turnosDiariosCon50` = `Math.floor(50 / 30 / mediaPorTurnoUsd)` (null si no
  hay media);
- `memoriaPerdida` y `sinTerminar` = turnos del alcance con `memoria = 'perdida'`
  y con `memoria IS NULL`; `pct` sobre los turnos del alcance;
- `modelosSinPrecio` = modelos de las filas consideradas para los que
  `costeUsd` devuelve null. Esas filas cuentan 0 USD;
- `reintentos` = filas con `intento > 1`; `repeticiones` = filas con
  `repeticion = true`.

- [ ] **Step 1: Escribir las pruebas que fallan** (`tests/coste.test.ts`):

```ts
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '../src/db/client.js';
import { HISTORIA_ID, TURNO_RAIZ, sembrar } from './ayuda.js';
import { guardarTurno } from '../src/db/repos/turno.js';
import { gastoEntre, registrarLlamada, resumenPorPaso } from '../src/db/repos/llamada.js';

let db: Db;
beforeEach(async () => {
  ({ db } = await sembrar());
});
afterEach(async () => {
  await db.cerrar();
});

async function turno(id: string, indice: number, memoria: 'ok' | 'perdida' | null) {
  await guardarTurno(db, {
    id, historiaId: HISTORIA_ID, padreId: TURNO_RAIZ, indice, entradaJugador: 'x', prosa: 'y',
    decisionDirector: null, notaDelJugador: null, coste: null, escenaId: null, sugerencias: [],
    memoria, creadoEn: new Date().toISOString(),
  });
}

const fila = (turnoId: string | null, paso: 'director' | 'extractor' | 'fichas', extra: Partial<Parameters<typeof registrarLlamada>[1]> = {}) =>
  registrarLlamada(db, {
    historiaId: HISTORIA_ID, turnoId, paso, modelo: 'claude-sonnet-5', intento: 1, repeticion: false,
    ok: true, motivoError: null, entrada: 1_000_000, salida: 0, cacheLectura: 0, cacheEscritura: 0, ms: 10,
    ...extra,
  });

describe('resumenPorPaso', () => {
  it('cuenta solo los turnos con filas, separa reintentos y repeticiones y calcula la media', async () => {
    await turno('t1', 1, 'ok');
    await turno('t2', 2, 'perdida');
    await turno('t-viejo', 3, 'ok'); // sin filas: anterior a E0, fuera del alcance
    await fila('t1', 'director'); // 2 USD
    await fila(null, 'fichas'); // 2 USD, sin turno, entre la primera y la última fila del alcance
    await fila('t2', 'extractor', { intento: 2 }); // 2 USD, reintento
    await fila('t2', 'extractor', { repeticion: true }); // 2 USD, repetición

    const r = await resumenPorPaso(db, {});
    expect(r.turnos).toBe(2);
    expect(r.mediaPorTurnoUsd).toBeCloseTo(3); // 6 USD con turno / 2 turnos
    expect(r.totalUsd).toBeCloseTo(8);
    const extractor = r.porPaso.find((p) => p.paso === 'extractor')!;
    expect([extractor.llamadas, extractor.reintentos, extractor.repeticiones]).toEqual([2, 1, 1]);
    expect(r.memoriaPerdida).toEqual({ n: 1, pct: 50 });
    expect(r.sinTerminar.n).toBe(0);
    expect(r.turnosDiariosCon50).toBe(0); // floor(50/30/3)
  });

  it('cuenta los turnos sin terminar y avisa de modelos sin precio', async () => {
    await turno('t1', 1, null);
    await fila('t1', 'director', { modelo: 'simulado' });
    const r = await resumenPorPaso(db, {});
    expect(r.sinTerminar).toEqual({ n: 1, pct: 100 });
    expect(r.modelosSinPrecio).toEqual(['simulado']);
  });

  it('ultimosTurnos se queda con los N más recientes', async () => {
    await turno('t1', 1, 'ok');
    await fila('t1', 'director');
    await new Promise((r) => setTimeout(r, 5));
    await turno('t2', 2, 'ok');
    await fila('t2', 'director', { entrada: 2_000_000 });
    const r = await resumenPorPaso(db, { ultimosTurnos: 1 });
    expect(r.turnos).toBe(1);
    expect(r.mediaPorTurnoUsd).toBeCloseTo(4);
  });

  it('la ventana suma todas las filas entre desde y hasta', async () => {
    const antes = new Date(Date.now() - 1000).toISOString();
    await fila(null, 'fichas');
    await fila(null, 'fichas');
    const despues = new Date(Date.now() + 1000).toISOString();
    expect(await gastoEntre(db, antes, despues)).toEqual({ usd: 4, llamadas: 2 });
    const r = await resumenPorPaso(db, { desde: antes, hasta: despues });
    expect(r.ventana).toEqual({ desde: antes, hasta: despues, usd: 4, llamadas: 2 });
  });
});
```

En `tests/api.test.ts`, un bloque nuevo:

```ts
describe('coste', () => {
  it('GET /api/coste pide sesión y devuelve el resumen', async () => {
    expect((await app.inject({ method: 'GET', url: '/api/coste' })).statusCode).toBe(401);
    const r = await app.inject({ method: 'GET', url: '/api/coste?ultimosTurnos=30', headers: auth() });
    expect(r.statusCode).toBe(200);
    expect(r.json()).toMatchObject({ alcance: { ultimosTurnos: 30 }, porPaso: expect.any(Array) });
  });
});
```

- [ ] **Step 2: Ejecutar y comprobar que falla**

Run: `npx vitest run packages/server/tests/coste.test.ts packages/server/tests/api.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implementar.** Añadir los tipos a `packages/shared/src/types/api.ts`.
En `db/repos/llamada.ts`, calcula el coste fila a fila con `costeUsd`, pasándole
`{ entrada, salida, cacheados: cacheLectura, escrituraCache: cacheEscritura }`:

```ts
import type { ResumenCoste, ResumenCostePaso } from '@umbral/shared';
import { costeUsd } from '../../llm/precios.js';

function usdDe(f: LlamadaModelo): number | null {
  return costeUsd(f.modelo, {
    entrada: f.entrada, salida: f.salida, cacheados: f.cacheLectura, escrituraCache: f.cacheEscritura,
  });
}

async function filasEntre(db: Db, desde: string, hasta: string): Promise<LlamadaModelo[]> {
  const { rows } = await db.query<FilaLlamada>(
    `SELECT * FROM llamada_modelo WHERE creado_en >= $1 AND creado_en <= $2 ORDER BY serie`,
    [desde, hasta],
  );
  return rows.map(aLlamada);
}

export async function gastoEntre(db: Db, desde: string, hasta: string) {
  const filas = await filasEntre(db, desde, hasta);
  return { usd: filas.reduce((s, f) => s + (usdDe(f) ?? 0), 0), llamadas: filas.length };
}

export async function resumenPorPaso(
  db: Db,
  o: { historiaId?: string; ultimosTurnos?: number; desde?: string; hasta?: string },
): Promise<ResumenCoste> {
  // 1. Turnos del alcance.
  const { rows: turnos } = await db.query<{ id: string; memoria: string | null }>(
    `SELECT t.id, t.memoria FROM turno t
      WHERE t.indice > 0
        AND ($1::text IS NULL OR t.historia_id = $1)
        AND EXISTS (SELECT 1 FROM llamada_modelo l WHERE l.turno_id = t.id)
      ORDER BY t.creado_en DESC
      ${o.ultimosTurnos ? 'LIMIT $2' : ''}`,
    o.ultimosTurnos ? [o.historiaId ?? null, o.ultimosTurnos] : [o.historiaId ?? null],
  );
  const ids = turnos.map((t) => t.id);

  // 2. Filas de esos turnos y filas sin turno dentro de su intervalo.
  const { rows: conTurno } = ids.length
    ? await db.query<FilaLlamada>(`SELECT * FROM llamada_modelo WHERE turno_id = ANY($1) ORDER BY serie`, [ids])
    : { rows: [] as FilaLlamada[] };
  const filasTurno = conTurno.map(aLlamada);
  let sinTurno: LlamadaModelo[] = [];
  if (filasTurno.length) {
    const fechas = filasTurno.map((f) => f.creadoEn).sort();
    const { rows } = await db.query<FilaLlamada>(
      `SELECT * FROM llamada_modelo WHERE turno_id IS NULL AND creado_en >= $1 AND creado_en <= $2
          AND ($3::text IS NULL OR historia_id = $3)`,
      [fechas[0], fechas.at(-1), o.historiaId ?? null],
    );
    sinTurno = rows.map(aLlamada);
  }
  const todas = [...filasTurno, ...sinTurno];

  // 3. Por paso.
  const porPaso = new Map<string, ResumenCostePaso>();
  const sinPrecio = new Set<string>();
  for (const f of todas) {
    const p = porPaso.get(f.paso) ?? {
      paso: f.paso, llamadas: 0, reintentos: 0, repeticiones: 0, entrada: 0, salida: 0,
      cacheLectura: 0, cacheEscritura: 0, usd: 0,
    };
    const usd = usdDe(f);
    if (usd === null) sinPrecio.add(f.modelo);
    p.llamadas++;
    if (f.intento > 1) p.reintentos++;
    if (f.repeticion) p.repeticiones++;
    p.entrada += f.entrada;
    p.salida += f.salida;
    p.cacheLectura += f.cacheLectura;
    p.cacheEscritura += f.cacheEscritura;
    p.usd = (p.usd ?? 0) + (usd ?? 0);
    porPaso.set(f.paso, p);
  }

  const usdTurno = filasTurno.reduce((s, f) => s + (usdDe(f) ?? 0), 0);
  const totalUsd = todas.reduce((s, f) => s + (usdDe(f) ?? 0), 0);
  const media = ids.length ? usdTurno / ids.length : null;
  const pct = (n: number) => (ids.length ? Math.round((100 * n) / ids.length) : 0);
  const perdidas = turnos.filter((t) => t.memoria === 'perdida').length;
  const nulas = turnos.filter((t) => t.memoria === null).length;

  const ahora = new Date();
  const inicioDia = new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate()).toISOString();
  const inicioMes = new Date(ahora.getFullYear(), ahora.getMonth(), 1).toISOString();
  const fin = new Date(ahora.getTime() + 60_000).toISOString();

  return {
    alcance: { historiaId: o.historiaId ?? null, ultimosTurnos: o.ultimosTurnos ?? null },
    turnos: ids.length,
    porPaso: [...porPaso.values()],
    totalUsd,
    mediaPorTurnoUsd: media,
    ventana:
      o.desde && o.hasta ? { desde: o.desde, hasta: o.hasta, ...(await gastoEntre(db, o.desde, o.hasta)) } : null,
    hoyUsd: (await gastoEntre(db, inicioDia, fin)).usd,
    mesUsd: (await gastoEntre(db, inicioMes, fin)).usd,
    turnosDiariosCon50: media ? Math.floor(50 / 30 / media) : null,
    memoriaPerdida: { n: perdidas, pct: pct(perdidas) },
    sinTerminar: { n: nulas, pct: pct(nulas) },
    modelosSinPrecio: [...sinPrecio].sort(),
  };
}
```

`firmaDeSesion` se mueve tal cual, con su comentario, de `rutas.ts:59` a un
archivo nuevo `src/util/sesion.ts` (importa `createHmac` de `node:crypto`), y
`rutas.ts` la importa de allí. Así `npm run coste` no carga Fastify ni el motor.
La ruta nueva va junto a la biblioteca:

```ts
  app.get('/api/coste', async (peticion, respuesta) => {
    const q = z
      .object({
        ultimosTurnos: z.coerce.number().int().positive().optional(),
        historiaId: z.string().optional(),
        desde: z.string().datetime({ offset: true }).optional(),
        hasta: z.string().datetime({ offset: true }).optional(),
      })
      .safeParse(peticion.query);
    if (!q.success) return respuesta.code(400).send({ error: 'Parámetros de coste no válidos' });
    return resumenPorPaso(ctx.db, q.data);
  });
```

Si el typecheck rechaza el `LIMIT $2` condicional, construye el SQL en dos
ramas, sin interpolar ningún valor del usuario: `ultimosTurnos` ya es un entero
validado, pero va siempre como parámetro.

- [ ] **Step 4: Comprobar**

Run: `npm run typecheck` y `npx vitest run packages/server/tests/coste.test.ts packages/server/tests/api.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add -A packages/shared/src/types/api.ts packages/server/src packages/server/tests
git commit -m "E0: resumen de coste por paso y GET /api/coste"
```

---

### Task 11: `npm run coste`

**Files:**
- Create: `packages/server/src/coste.ts`
- Create: `packages/server/src/coste-texto.ts` (formatear el resumen; puro)
- Modify: `packages/server/package.json` (script `coste`), `package.json` raíz (script `coste`)
- Test: `packages/server/tests/coste.test.ts`

**Interfaces:**
- Consumes: `ResumenCoste` y `resumenPorPaso` (Task 10), `firmaDeSesion` (Task 10), `cargarConfig`, `crearDb`, `BaseDeDatosOcupada`.
- Produces: `formatearResumen(r: ResumenCoste): string` y
  `leerArgumentos(argv: string[]): { ultimosTurnos?: number; historiaId?: string; desde?: string; hasta?: string }`.

- [ ] **Step 1: Escribir las pruebas que fallan** (en `tests/coste.test.ts`):

```ts
import { formatearResumen, leerArgumentos } from '../src/coste-texto.js';

describe('npm run coste', () => {
  it('lee --turnos, --historia, --desde y --hasta', () => {
    expect(leerArgumentos(['--turnos', '30', '--desde', '2026-11-18T10:00:00Z', '--hasta', '2026-11-18T12:00:00Z'])).toEqual({
      ultimosTurnos: 30, desde: '2026-11-18T10:00:00Z', hasta: '2026-11-18T12:00:00Z',
    });
  });

  it('el texto muestra la media, la ventana, los turnos diarios y los avisos', () => {
    const texto = formatearResumen({
      alcance: { historiaId: null, ultimosTurnos: 30 }, turnos: 30,
      porPaso: [{ paso: 'narrador', llamadas: 30, reintentos: 0, repeticiones: 0, entrada: 1, salida: 2, cacheLectura: 3, cacheEscritura: 4, usd: 2 }],
      totalUsd: 3.6, mediaPorTurnoUsd: 0.12,
      ventana: { desde: 'A', hasta: 'B', usd: 3.61, llamadas: 150 },
      hoyUsd: 3.6, mesUsd: 10, turnosDiariosCon50: 13,
      memoriaPerdida: { n: 1, pct: 3 }, sinTerminar: { n: 0, pct: 0 }, modelosSinPrecio: ['simulado'],
    });
    expect(texto).toContain('0,12');
    expect(texto).toContain('Total registrado entre A y B');
    expect(texto).toContain('13');
    expect(texto).toContain('simulado');
    expect(texto).toMatch(/memoria perdida.*1/i);
  });
});
```

- [ ] **Step 2: Ejecutar y comprobar que falla**

Run: `npx vitest run packages/server/tests/coste.test.ts`
Expected: FAIL (no existe `coste-texto.ts`).

- [ ] **Step 3: Implementar** `src/coste-texto.ts`:

```ts
import type { ResumenCoste } from '@umbral/shared';

const usd = (n: number | null) =>
  n === null ? '—' : `${n.toLocaleString('es', { minimumFractionDigits: 2, maximumFractionDigits: 4 })} USD`;
const num = (n: number) => n.toLocaleString('es');

export function leerArgumentos(argv: string[]) {
  const valor = (nombre: string) => {
    const i = argv.indexOf(nombre);
    return i >= 0 ? argv[i + 1] : undefined;
  };
  const turnos = valor('--turnos');
  const historiaId = valor('--historia');
  const desde = valor('--desde');
  const hasta = valor('--hasta');
  return {
    ...(turnos ? { ultimosTurnos: Number(turnos) } : {}),
    ...(historiaId ? { historiaId } : {}),
    ...(desde ? { desde } : {}),
    ...(hasta ? { hasta } : {}),
  };
}

export function formatearResumen(r: ResumenCoste): string {
  const l: string[] = [];
  l.push(`Turnos medidos: ${r.turnos}${r.alcance.ultimosTurnos ? ` (los últimos ${r.alcance.ultimosTurnos})` : ''}`);
  l.push(`Media por turno: ${usd(r.mediaPorTurnoUsd)} · total del alcance: ${usd(r.totalUsd)}`);
  l.push('');
  l.push('Por paso (llamadas · reintentos · repeticiones · entrada · salida · caché leída · caché escrita · USD):');
  for (const p of r.porPaso) {
    l.push(
      `  ${p.paso.padEnd(12)} ${num(p.llamadas)} · ${num(p.reintentos)} · ${num(p.repeticiones)} · ` +
        `${num(p.entrada)} · ${num(p.salida)} · ${num(p.cacheLectura)} · ${num(p.cacheEscritura)} · ${usd(p.usd)}`,
    );
  }
  if (r.ventana) {
    l.push('');
    l.push(`Total registrado entre ${r.ventana.desde} y ${r.ventana.hasta}: ${usd(r.ventana.usd)} en ${num(r.ventana.llamadas)} llamadas`);
  }
  l.push('');
  l.push(`Hoy: ${usd(r.hoyUsd)} · este mes: ${usd(r.mesUsd)}`);
  l.push(`Turnos diarios que caben en 50 USD/mes a este ritmo: ${r.turnosDiariosCon50 ?? '—'}`);
  l.push(`Turnos con memoria perdida: ${r.memoriaPerdida.n} (${r.memoriaPerdida.pct} %) · sin terminar: ${r.sinTerminar.n} (${r.sinTerminar.pct} %)`);
  if (r.modelosSinPrecio.length) {
    l.push(`Aviso: modelos sin precio (cuentan 0 USD): ${r.modelosSinPrecio.join(', ')}`);
  }
  return l.join('\n');
}
```

`src/coste.ts`:

```ts
/**
 * `npm run coste`: cuánto cuesta jugar. Pregunta al servidor si está en marcha;
 * si no, abre la base directamente. Nunca imprime la clave ni la cookie.
 */

import { cargarConfig } from './config.js';
import { crearDb } from './db/client.js';
import { migrar } from './db/migrate.js';
import { BaseDeDatosOcupada } from './db/cerrojo.js';
import { resumenPorPaso } from './db/repos/llamada.js';
import { firmaDeSesion } from './util/sesion.js';
import { formatearResumen, leerArgumentos } from './coste-texto.js';
import type { ResumenCoste } from '@umbral/shared';

const args = leerArgumentos(process.argv.slice(2));
const config = cargarConfig();

async function delServidor(): Promise<ResumenCoste | null> {
  const q = new URLSearchParams();
  if (args.ultimosTurnos) q.set('ultimosTurnos', String(args.ultimosTurnos));
  if (args.historiaId) q.set('historiaId', args.historiaId);
  if (args.desde) q.set('desde', args.desde);
  if (args.hasta) q.set('hasta', args.hasta);
  try {
    const r = await fetch(`http://localhost:${config.puerto}/api/coste?${q}`, {
      headers: { cookie: `umbral_sesion=${firmaDeSesion(config.claveAcceso)}` },
    });
    if (!r.ok) {
      console.error(`El servidor respondió ${r.status} a /api/coste.`);
      return null;
    }
    return (await r.json()) as ResumenCoste;
  } catch {
    return null; // no hay servidor
  }
}

async function deLaBase(): Promise<ResumenCoste | null> {
  try {
    const db = await crearDb({ tipo: 'pglite', ruta: config.rutaPglite });
    try {
      await migrar(db);
      return await resumenPorPaso(db, args);
    } finally {
      await db.cerrar();
    }
  } catch (error) {
    if (error instanceof BaseDeDatosOcupada) {
      console.error('La base la tiene otro proceso y el servidor no respondió. Arranca el servidor o ciérralo.');
      return null;
    }
    throw error;
  }
}

const resumen = (await delServidor()) ?? (await deLaBase());
if (resumen) console.log(formatearResumen(resumen));
else process.exitCode = 1;
```

Scripts: en `packages/server/package.json`, `"coste": "tsx src/coste.ts"`; en
el raíz, `"coste": "npm run coste --workspace @umbral/server --"`.

- [ ] **Step 4: Comprobar**

Run: `npm run typecheck` y `npx vitest run packages/server/tests/coste.test.ts`
Expected: PASS.

Después, una prueba manual sin la base del usuario. Primero
`curl -s http://localhost:8787/api/historias`: si responde, el servidor del
usuario está en marcha; no lo toques y salta este paso. Si no responde, ejecuta
con una base temporal del scratchpad:

```bash
RUTA_PGLITE="<scratchpad>/coste-prueba/umbral" npm run coste -- --turnos 5
```

Expected: imprime «Turnos medidos: 0» y no falla. Borra después la carpeta
`coste-prueba`.

- [ ] **Step 5: Commit**

```bash
git add packages/server/src/coste.ts packages/server/src/coste-texto.ts packages/server/package.json package.json packages/server/tests/coste.test.ts
git commit -m "E0: npm run coste"
```

---

### Task 12: Las sugerencias pasan a Haiku 5.5

**Files:**
- Modify: `packages/server/src/config.ts:82`
- Modify: `.env.example:20`
- Test: `packages/server/tests/config.test.ts`

- [ ] **Step 1: Escribir la prueba que falla** (en `tests/config.test.ts`, con el patrón de las pruebas que ya hay ahí para los valores por defecto):

```ts
it('las sugerencias usan Haiku 5.5 por defecto', () => {
  // Con MODELO_RAPIDO sin definir, como hacen las demás pruebas de valores por defecto.
  expect(cargarConfig().modeloRapido).toBe('claude-haiku-5-5');
});
```

- [ ] **Step 2: Ejecutar y comprobar que falla**

Run: `npx vitest run packages/server/tests/config.test.ts`
Expected: FAIL (`claude-haiku-4-5-20251001`).

- [ ] **Step 3: Implementar.** `config.ts:82`:
`modeloRapido: texto('MODELO_RAPIDO', 'claude-haiku-5-5'),`. En `.env.example`,
la línea 20 pasa a:

```
# Modelo de las sugerencias (tareas pequeñas del post-proceso).
MODELO_RAPIDO=claude-haiku-5-5
```

**No leer `.env`.** Al terminar la fase, avisa al usuario: si su `.env` tiene
`MODELO_RAPIDO=claude-haiku-4-5-20251001` copiado del ejemplo antiguo, el
cambio no tendrá efecto hasta que lo cambie o borre esa línea.

- [ ] **Step 4: Comprobar**

Run: `npm run typecheck` y `npx vitest run packages/server/tests/config.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add packages/server/src/config.ts .env.example packages/server/tests/config.test.ts
git commit -m "E0: las sugerencias pasan a Haiku 5.5"
```

---

### Task 13: Cierre de la parte de código: suite completa y revisión

- [ ] **Step 1:** `npm run typecheck`. Expected: sin errores.
- [ ] **Step 2:** `npx vitest run`, una sola vez (~10 min), sin dejar procesos
  en segundo plano. Expected: todo PASS. Si falla algo, arréglalo y vuelve a
  ejecutar solo los archivos afectados. La suite completa no se repite salvo
  que el arreglo toque el motor.
- [ ] **Step 3:** busca llamadas sin etiqueta:
  `grep -rn "generarJson(\|generarStream(" packages/server/src packages/server/eval`.
  Cada llamada del motor (`src/engine`, `src/rutas.ts`) lleva `etiqueta`. Las
  del banco (`eval/`) quedan sin etiqueta: el banco no pasa por `ConRegistro`.
- [ ] **Step 4:** commit de lo que quede y aviso al controlador de que el código
  de F0 está listo para la medición.

---

### Task 14: La medición real (puerta de F0)

Esta tarea la hace el **controlador**, no un subagente: usa la clave de
Anthropic y gasta dinero real (unos 4 USD estimados para 30 turnos).

- [ ] **Step 1: Comprobar el servidor del usuario.**
  `curl -s http://localhost:8787/api/historias`. Si responde, **no** arrancar
  otro servidor: parar aquí y avisar al usuario.
- [ ] **Step 2: Copiar los datos.** Copia `packages/server/datos/` a
  `<scratchpad>/datos-e0/`. Todo lo que sigue usa la copia.
- [ ] **Step 3: Servidor propio.** Arranca el servidor con
  `RUTA_PGLITE=<scratchpad>/datos-e0/umbral`, una `CLAVE_ACCESO` temporal
  generada para esta sesión (nunca la del usuario) y `PROVEEDOR_MODELO=anthropic`.
  La clave de la API sale de `.env` sin leerlo: el servidor la carga solo.
- [ ] **Step 4: Abrir la ventana.** Anota la hora de inicio A, en ISO con zona.
  Desde ahora y hasta B no se ejecuta el banco, ni la comparación a ciegas, ni
  ninguna otra llamada con la clave.
- [ ] **Step 5: Jugar 30 turnos.** Cinco partidas nuevas de seis turnos, en El
  último tren y en La séptima invocación (**no U.A.**), con el script de turnos
  del scratchpad (`reparto.mjs` adaptado: crea la partida, juega seis entradas
  variadas y espera el evento `listo` de cada turno).
- [ ] **Step 6: Cerrar la ventana.** Anota B al terminar el último `listo`.
  Ejecuta `npm run coste -- --turnos 30 --desde A --hasta B` contra el servidor
  propio y guarda la salida en el scratchpad.
- [ ] **Step 7: Comprobar.**
  - aparecen los pasos `director`, `narrador`, `extractor`, `sugerencias` y
    `fichas` (y `rumores` si alguna escena cerró), sin `otro`;
  - turnos con memoria perdida y sin terminar, con sus cifras;
  - el «total registrado entre A y B» se compara con el uso de la consola de
    Anthropic en la misma ventana. Ese dato lo mira **el usuario** en su
    consola y nos lo pasa; nosotros no entramos en ella. Tolerancia: ±5 % en
    USD.
- [ ] **Step 8: Limpiar.** Borra las partidas de prueba y la copia
  `datos-e0/`, y para el servidor propio. Las partidas del usuario no se tocan.
- [ ] **Step 9: Informar al usuario** con la media por turno, el desglose por
  paso, los turnos diarios que caben en 50 USD y el resultado del cuadre.
  **Puerta:** si el cuadre falla por más de un 5 %, F0 no se cierra. Primero se
  busca qué llamada no se está registrando.

---

### Task 15: La comparación a ciegas de las sugerencias (después de la ventana)

**Files:**
- Create: `packages/server/eval/sugerencias-ciegas.ts`
- Modify: `packages/server/package.json` (`eval:sugerencias`), `package.json` raíz

Se ejecuta **solo después** de cerrar la ventana de la Task 14, para no romper
el cuadre con la consola.

- [ ] **Step 1: Implementar el script.** Hace esto:
  - abre la copia de los datos de E0 (la ruta se pasa como argumento:
    `npm run eval:sugerencias -- --datos <scratchpad>/datos-e0-copia/umbral`).
    Haz otra copia antes del Step 8 de la Task 14, o vuelve a copiar
    `packages/server/datos/`;
  - toma 10 turnos con prosa (`indice > 0`) de partidas distintas;
  - para cada uno monta `ContextoSugerencias` igual que el post-proceso
    (prosa, propósito de la escena, presentes y entrada del jugador);
  - pide las sugerencias con `ProveedorAnthropic`, una vez con
    `modeloRapido: 'claude-haiku-4-5-20251001'` y otra con
    `modeloRapido: 'claude-haiku-5-5'`, usando `generarSugerencias(proveedor, contexto, { paso: 'sugerencias' })`;
  - por turno, sortea qué modelo es A y cuál es B. Escribe en
    `<scratchpad>/sugerencias-ciegas.md` la prosa abreviada y las dos listas
    etiquetadas A/B, y en `<scratchpad>/sugerencias-claves.json` la
    correspondencia;
  - imprime el coste total con `costeUsd`. Se espera menos de 0,10 USD.
- [ ] **Step 2:** `npm run typecheck`.
- [ ] **Step 3:** ejecutarlo una vez y enseñar al usuario `sugerencias-ciegas.md`
  (con SendUserFile). El usuario elige A o B por turno. Solo entonces se mira
  `sugerencias-claves.json`. Si gana Haiku 4.5 con claridad (7 de 10 o más), se
  deshace la Task 12.
- [ ] **Step 4: Commit**

```bash
git add packages/server/eval/sugerencias-ciegas.ts packages/server/package.json package.json
git commit -m "E0: comparacion a ciegas de las sugerencias"
```

---

## Al terminar la fase

- `npm run typecheck` y las pruebas de la fase en verde; la suite completa ya
  pasó en la Task 13.
- Fast-forward de la rama a `master` y `git push origin master`, avisando al
  usuario (CLAUDE.md).
- Avisar al usuario de lo del `.env` y `MODELO_RAPIDO` (Task 12).
- Lo siguiente es F1 (datos fijos y muro de `tipo`), con su propio plan.
