# F7: conocidos del protagonista — plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** que nadie use un nombre que el protagonista no ha oído. Hasta que un personaje se presenta, la prosa, los modelos que escriben texto visible y todo lo que llega al lector lo nombran por su epíteto, y ningún id de personaje viaja al jugador.

**Architecture:**
- **Datos.** Cada personaje tiene un epíteto fijo, y una columna `personaje_estado.presentado_en_turno` registra quién está presentado. La columna se rebobina con `registrarCambio`.
- **El núcleo.** Dos módulos puros:
  - `engine/nombres.ts` encuentra nombres en un texto, con sus posiciones, y sabe si un nombre va dentro de una réplica;
  - `engine/conocidos.ts` vela los nombres, alias opacos, marcas y JSON.
- **Las fronteras.** El velado se aplica en cuatro sitios:
  - la parte volátil del Narrador;
  - el mensaje del extractor y el de las sugerencias;
  - las respuestas JSON (un gancho `onSend`);
  - los eventos del stream (`enviar()`).
- **Presentaciones.** El Director propone `presenta`, y tras guardar el turno se confirma si el nombre se dijo dentro de una réplica.

**Tech Stack:** TypeScript, Zod, Fastify 5, PGlite, vitest y React (solo `PorQue.tsx`).

**Spec:** `docs/designs/umbral-e2-tu-personaje-es-tuyo.md`. Las partes que cuentan son §11, los puntos 43 a 47, la parte de F7 del punto 64, las precisiones S1 a S13 y la tabla de decisiones del autor.

## Decisiones de este plan sobre el diseño

Son vinculantes para quien implementa. Se deciden aquí porque simplifican el diseño sin cambiar lo que promete G8.

1. **Las marcas `{p:id}` son solo la interfaz del extractor.**
   - El extractor las recibe y las escribe, y el post-proceso las resuelve al **nombre canónico** antes de validar y guardar.
   - En la base de datos los hechos se guardan con el nombre canónico, como hoy.
   - El velado se hace en las fronteras, así que los consumidores internos (fichas, «Ha oído», memoria del Narrador, Director y ecos) no cambian. Con esto la precisión S6 deja de ser necesaria, y S5 se reduce a resolver las marcas antes de validar.
   - **Por qué:** guardar marcas obligaba a tocar cada lector de `hecho.texto`, y el resultado visible es el mismo.
2. **La regla 2 del validador no cambia.** Ya exime a los presentes, y el hecho llega al validador con nombres canónicos.
3. **El alias opaco usa 6 caracteres de hash, no 4** (`px-` y 6 hexadecimales), para que no coincidan dos dentro de un mundo.
4. **Una marca con un id desconocido** se sustituye por «alguien».
5. **Los ids se sustituyen por coincidencia exacta del valor.** Cualquier valor de texto del JSON que sea exactamente el id de un personaje no presentado se cambia por su alias opaco, sea cual sea la clave. Los nombres dentro de texto libre se velan solo en las claves de la lista blanca (S8).
6. **El bloque estable neutro se escribe en los tres mundos.** F6 encontró nombres adelantados en *El último tren*, así que el diseño decía «si G7 lo pide» y G7 lo pidió.

## Global Constraints

- **Idioma:** todo en español: código, prompts, commits y textos.
- **Nunca se lee ni se imprime `.env`.** `packages/server/datos/` son las partidas reales del usuario: no se abren. Las pruebas usan PGlite en memoria (`tests/ayuda.ts`, `sembrar()`).
- **Rebobinar lo deshace todo:** cada escritura dentro de un turno llama antes a `registrarCambio(db, turnoId, tabla, valoresClave)`, y la tabla tiene que estar en `CLAVES_POR_TABLA` (`db/repos/efecto.ts`). `personaje_estado` ya está, con las claves `[personajeId, historiaId]`.
- **Los campos que rellena un modelo son obligatorios** dentro de su objeto, y los arrays nuevos llevan `.default([])`.
- **Si falla una pasada del post-proceso, el turno sigue siendo válido.**
- **En U.A. (`ua-el-asiento-vacio`) los estudiantes son menores:** nada romántico ni sexual en ningún texto que se escriba, ni en epítetos ni en biblias. Al escribir contenido de un mundo no se inventa nada que contradiga su biblia.
- **Ediciones directas,** sin scripts que conviertan `\n` dentro de cadenas JS en saltos de línea reales.
- **Comandos desde la raíz:** `npm run typecheck` y `npx vitest run <ruta>`. La suite completa (`npx vitest run`) se lanza **una sola vez**, al final de la fase.
- **Llamadas que gastan API:** `npm run eval:extractor -- --reservados` y la partida real. Solo con la aprobación del autor, que se le pide en el momento.
- **Servidor:** antes de arrancar uno, `curl http://localhost:8787/api/historias`. Si el usuario tiene uno en marcha, no se arranca otro. Para la partida real se usa una copia de `datos/` en el scratchpad y una clave temporal.
- **Rama:** `f7-conocidos` desde `master`. Unión con fast-forward y subida a `origin` al final, avisando al usuario.

---

## Mapa de archivos

| Archivo | Qué hace |
|---|---|
| `packages/shared/src/types/mundo.ts` (Modify) | `FijosPersonaje` gana `epiteto?`, `nombreEsPalabra?` y `conocidoDesdeElInicio?` |
| `packages/server/src/worlds/loader.ts` (Modify) | acepta los campos nuevos, pone el epíteto por defecto y da error si dos epítetos coinciden |
| `worlds/*/personajes.json`, `worlds/*/biblia.md`, `worlds/*/mundo.json` (Modify) | epítetos y bloque estable neutro |
| `packages/server/src/engine/memoria/validar-hechos.ts` (Modify) | exporta `tokens`, `Token`, `formasDe` y `conContracciones` |
| `packages/server/src/engine/nombres.ts` (Create) | busca nombres con posiciones, detecta réplicas y si un nombre se dijo en una |
| `packages/server/src/engine/conocidos.ts` (Create) | velado, alias opaco, marcas, conversión de epíteto a nombre y velado de JSON |
| `packages/server/src/db/schema.sql` (Modify) | columna `presentado_en_turno` |
| `packages/server/src/db/repos/conocidos.ts` (Create) | `presentadosDe`, `presentar`, `nombrablesDe`, `conocidosDe` y `rellenarPresentaciones` |
| `packages/server/src/index.ts` (Modify) | llama al relleno al arrancar |
| `packages/shared/src/types/director.ts` (Modify) | `presenta` y `decisionDeEmergencia` |
| `packages/server/src/engine/director.ts`, `packages/server/src/engine/prompts/director.ts` (Modify) | el saneado de `presenta` y el prompt |
| `packages/server/src/engine/prompts/narrador.ts`, `packages/server/src/engine/narrador.ts`, `packages/server/src/engine/turno.ts` (Modify) | velado del Narrador, líneas de presentación y `aplicarPresentaciones` |
| `packages/server/src/engine/prompts/extractor.ts`, `packages/server/src/engine/postproceso.ts` (Modify) | marcas en el reparto, velado y resolución antes de validar |
| `packages/server/src/engine/prompts/sugerencias.ts`, `packages/server/src/engine/sugerencias.ts` (Modify) | velado de las sugerencias |
| `packages/server/src/rutas.ts` (Modify) | `onSend`, `enviar()`, alias en las rutas, `/mundos/:id/personajes`, `PATCH` de hechos y lista de historias |
| `packages/web/src/componentes/PorQue.tsx` (Modify) | pinta la etiqueta visible en vez del id |
| `packages/server/eval/tipos.ts`, `packages/server/eval/contexto.ts`, `packages/server/eval/pasar.ts` (Modify) | el banco del extractor con conocidos y marcas |
| `packages/server/tests/nombres.test.ts`, `packages/server/tests/conocidos.test.ts`, `packages/server/tests/conocidos-repo.test.ts` (Create) | pruebas |
| `docs/DECISIONES-DE-LA-NOCHE.md` (Modify) | sección de F7 |

---

### Task 0: Rama

- [ ] **Step 1:** Crear la rama.

```bash
git checkout master && git pull --ff-only && git checkout -b f7-conocidos
```

---

### Task 1: Datos fijos nuevos y cargador

**Files:**
- Modify: `packages/shared/src/types/mundo.ts` (`FijosPersonaje`, líneas 125-142)
- Modify: `packages/server/src/worlds/loader.ts` (`FijosEsquema`, líneas 50-61, y la carga de personajes)
- Test: `packages/server/tests/mundo.test.ts` (añadir)

**Interfaces:**
- Produces:
  - `FijosPersonaje.epiteto?: string`, `nombreEsPalabra?: boolean` y `conocidoDesdeElInicio?: boolean`;
  - `esAliasEpiteto(alias: string): boolean`, exportada desde `packages/server/src/worlds/loader.ts`;
  - el cargador rellena `epiteto` en todo personaje y lanza un error si dos epítetos de un mundo coinciden.

- [ ] **Step 1: Escribir las pruebas que fallan** al final de `packages/server/tests/mundo.test.ts`. Hay que mirar cómo ese archivo carga un mundo de prueba y reutilizar su patrón; las aserciones son estas:

```ts
import { esAliasEpiteto } from '../src/worlds/loader.js';

describe('epítetos (F7)', () => {
  it('un alias en minúscula o con artículo es un epíteto; uno con mayúscula, un nombre', () => {
    expect(esAliasEpiteto('el doctor')).toBe(true);
    expect(esAliasEpiteto('la archimaga')).toBe(true);
    expect(esAliasEpiteto('All Might')).toBe(false);
    expect(esAliasEpiteto('Eraser Head')).toBe(false);
  });

  it('el cargador pone como epíteto el primer alias que lo es si falta', () => {
    // Personaje con fijos { menor: false, alias: ['Ysolde', 'la archimaga'] } y sin epiteto:
    // tras cargar, fijos.epiteto === 'la archimaga'.
  });

  it('el cargador da error si dos epítetos de un mundo coinciden', () => {
    // Dos personajes con fijos.epiteto 'el revisor' → la carga lanza un Error cuyo
    // mensaje contiene 'epíteto repetido' y los dos ids.
  });

  it('un personaje sin epíteto ni alias epíteto recibe EPITETO_POR_DEFECTO', () => {
    // Sin alias epíteto y sin epiteto: fijos.epiteto === 'una persona desconocida'.
  });
});
```

Las tres últimas pruebas se completan con el mundo de prueba de ese archivo (los comentarios dicen la entrada y la aserción exactas).

- [ ] **Step 2: Comprobar que fallan.** Run: `npx vitest run packages/server/tests/mundo.test.ts`. Expected: FAIL, porque `esAliasEpiteto` no existe.

- [ ] **Step 3: Implementar.**

En `packages/shared/src/types/mundo.ts`, dentro de `FijosPersonaje`, después de `sinParentesco`:

```ts
  /**
   * Cómo lo nombra el protagonista hasta que se presenta («el revisor del
   * chaleco gris»). El cargador siempre lo rellena; en la base puede faltar en
   * personajes antiguos.
   */
  epiteto?: string;
  /** Su nombre es también una palabra común («Mira»): solo cuenta con mayúscula fuera del inicio de frase. */
  nombreEsPalabra?: boolean;
  /** El protagonista lo conoce por la premisa del mundo: nunca se vela. */
  conocidoDesdeElInicio?: boolean;
```

En `packages/server/src/worlds/loader.ts`, `FijosEsquema` gana:

```ts
  epiteto: z.string().min(1).optional(),
  nombreEsPalabra: z.boolean().default(false),
  conocidoDesdeElInicio: z.boolean().default(false),
```

y, exportada en el mismo archivo:

```ts
/** Un alias en minúscula o que empieza por artículo es un epíteto («el doctor»); si no, es un nombre («All Might»). */
export function esAliasEpiteto(alias: string): boolean {
  const t = alias.trim();
  return /^(el|la|los|las|un|una)\s/i.test(t) || t === t.toLowerCase();
}

export const EPITETO_POR_DEFECTO = 'una persona desconocida';
```

Donde el cargador valida los personajes de un mundo (después de `PersonajeEsquema.parse`), para cada personaje:
- si falta `fijos.epiteto`, se le pone el primer alias que sea epíteto o, si no hay ninguno, `EPITETO_POR_DEFECTO`;
- después se comprueba la unicidad, comparando con `toLowerCase().trim()`. Si dos personajes comparten epíteto y no es `EPITETO_POR_DEFECTO`, se lanza `new Error(`epíteto repetido en ${mundoId}: «${epiteto}» (${idA}, ${idB})`)`.

`EPITETO_POR_DEFECTO` queda exento a propósito: lo comparten los personajes a los que aún nadie ha escrito un epíteto. La Task 2 los rellena todos.

- [ ] **Step 4: Comprobar que pasan.** Run: `npx vitest run packages/server/tests/mundo.test.ts` y `npm run typecheck`. Expected: PASS.

- [ ] **Step 5: Commit.**

```bash
git add packages/shared/src/types/mundo.ts packages/server/src/worlds/loader.ts packages/server/tests/mundo.test.ts
git commit -m "F7: epíteto, nombreEsPalabra y conocidoDesdeElInicio en los datos fijos"
```

---

### Task 2: Epítetos y bloque estable neutro en los tres mundos

Esta tarea es de contenido, no de código.

**Files:**
- Modify: `worlds/el-ultimo-tren/personajes.json`, `worlds/la-septima-invocacion/personajes.json`, `worlds/ua-el-asiento-vacio/personajes.json`
- Modify: `worlds/<mundo>/biblia.md` y los campos `premisa`, `tono` y `reglasNarrativas` de `worlds/<mundo>/mundo.json` en los tres mundos
- Modify: las instrucciones y los ejemplos de `packages/server/src/engine/prompts/narrador.ts` que nombren a personajes de un mundo
- Test: `packages/server/tests/mundo.test.ts` (añadir)

**Reglas del contenido:**
- **Un `fijos.epiteto` por personaje** (58 en total), en minúscula, con artículo, breve y único dentro del mundo.
  - Tiene que salir de lo que el protagonista ve: el papel, la ropa o un rasgo de `anclaVisual`, `resena` o `rasgos`. Nunca un secreto del expediente.
  - Si el personaje ya tiene un alias epíteto, se usa ese («la archimaga», «el doctor»).
  - En U.A. son neutros y no aluden al cuerpo de nadie: «el profesor de la bufanda», «la alumna del asiento junto a la ventana».
- **`nombreEsPalabra: true`** para Mira Tallon (*El último tren*) y para cualquier otro personaje cuyo nombre de pila sea una palabra común del español.
- **`conocidoDesdeElInicio: true`** solo para quien la premisa de `mundo.json` da por conocido.
  - En U.A., si la premisa dice que el protagonista llega a la 1-A como alumno nuevo, nadie es conocido desde el inicio: no se marca a nadie.
  - Se marca solo lo que la premisa diga de forma explícita.
- **El bloque estable neutro.** En la biblia, la premisa, el tono, `reglasNarrativas` y los ejemplos del prompt del Narrador, cada nombre propio de un personaje que no sea `conocidoDesdeElInicio` se cambia por su papel o su epíteto.
  - No se cambia nada más del contenido.
  - En U.A., `mundo.json:27,30` nombra hoy a Midoriya, Todoroki, Bakugo y Recovery Girl.
  - Los nombres de lugares y de cosas se quedan.
  - Los `hilosIniciales` de `mundo.json` no se tocan: viajan por la parte volátil, que ya se vela.

- [ ] **Step 1: Escribir la prueba que falla** en `packages/server/tests/mundo.test.ts`:

```ts
import { bloqueEstableNarrador } from '../src/engine/prompts/narrador.js';
import { formasDe } from '../src/engine/memoria/validar-hechos.js';

describe('bloque estable neutro (F7)', () => {
  it.each(['el-ultimo-tren', 'la-septima-invocacion', 'ua-el-asiento-vacio'])(
    'el bloque estable de %s no nombra a quien el protagonista no conoce',
    async (mundoId) => {
      // Cargar el mundo real de disco con el cargador (como hace mundo.test.ts para los mundos reales)
      // y montar bloqueEstableNarrador con una EntradaDirector mínima de ese mundo.
      // Para cada personaje sin conocidoDesdeElInicio, ninguna forma de su nombre
      // (formasDe(nombre, alias que no son epítetos)) aparece en el texto normalizado.
    },
  );

  it('todos los personajes de los tres mundos tienen un epíteto escrito a mano', async () => {
    // Ningún personaje de los tres mundos queda con fijos.epiteto === EPITETO_POR_DEFECTO.
  });
});
```

La forma de cargar un mundo real y de montar la `EntradaDirector` mínima sale de las pruebas que ya hay en `mundo.test.ts` y en `tests/menores-contexto.test.ts`. Para buscar las formas se usa `normalizar` de `validar-hechos.ts`.

- [ ] **Step 2: Comprobar que falla.** Run: `npx vitest run packages/server/tests/mundo.test.ts`. Expected: FAIL. `formasDe` no se exporta hasta la Task 3, así que, si esta tarea se hace antes, primero se exporta `formasDe` (la Task 3, paso 3, primer bloque).
- [ ] **Step 3: Escribir los epítetos, las marcas y el bloque neutro** siguiendo las reglas de arriba.
- [ ] **Step 4: Comprobar que pasa.** Run: `npx vitest run packages/server/tests/mundo.test.ts` y `npm run typecheck`. Expected: PASS.
- [ ] **Step 5: Commit.**

```bash
git add worlds packages/server/src/engine/prompts/narrador.ts packages/server/tests/mundo.test.ts
git commit -m "F7: epítetos y bloque estable neutro en los tres mundos"
```

---

### Task 3: Buscar nombres y réplicas (`engine/nombres.ts`)

**Files:**
- Modify: `packages/server/src/engine/memoria/validar-hechos.ts`: exportar `Token`, `tokens`, `conContracciones` y `formasDe`, sin cambiar su código.
- Create: `packages/server/src/engine/nombres.ts`
- Test: `packages/server/tests/nombres.test.ts`

**Interfaces:**
- Consumes: `tokens`, `formasDe` y `esAliasEpiteto` (Task 1).
- Produces:
  - `interface PersonajeNombrable { id: string; nombre: string; alias: string[]; epiteto: string; nombreEsPalabra: boolean; conocidoDesdeElInicio: boolean }`;
  - `formasDelNombre(p: PersonajeNombrable): string[][]`;
  - `interface Tramo { id: string; inicio: number; fin: number }`;
  - `tramosDeNombres(texto: string, personajes: PersonajeNombrable[]): Tramo[]`;
  - `inicioDeFrase(texto: string, pos: number): boolean`;
  - `segmentosDeReplica(parrafo: string): { inicio: number; fin: number }[]`;
  - `nombreEnReplica(prosa: string, p: PersonajeNombrable): boolean`.

- [ ] **Step 1: Escribir las pruebas que fallan**

```ts
// packages/server/tests/nombres.test.ts
/** Buscar nombres con posiciones y saber si se dijeron dentro de una réplica (F7). */

import { describe, expect, it } from 'vitest';
import {
  inicioDeFrase,
  nombreEnReplica,
  segmentosDeReplica,
  tramosDeNombres,
  type PersonajeNombrable,
} from '../src/engine/nombres.js';

const ysolde: PersonajeNombrable = {
  id: 'ysolde',
  nombre: 'Ysolde Marr',
  alias: ['la archimaga'],
  epiteto: 'la archimaga',
  nombreEsPalabra: false,
  conocidoDesdeElInicio: false,
};
const mira: PersonajeNombrable = {
  id: 'mira',
  nombre: 'Mira Tallon',
  alias: [],
  epiteto: 'la mujer del abrigo gris',
  nombreEsPalabra: true,
  conocidoDesdeElInicio: false,
};
const allmight: PersonajeNombrable = {
  id: 'allmight',
  nombre: 'Toshinori Yagi',
  alias: ['All Might'],
  epiteto: 'el profesor del traje de rayas',
  nombreEsPalabra: false,
  conocidoDesdeElInicio: false,
};

describe('tramosDeNombres', () => {
  it('encuentra el nombre completo, el de pila y los alias que son nombres, con sus posiciones', () => {
    const texto = 'Ysolde Marr te mira. Luego Ysolde sonríe y All Might tose.';
    const t = tramosDeNombres(texto, [ysolde, allmight]);
    expect(t.map((x) => texto.slice(x.inicio, x.fin))).toEqual(['Ysolde Marr', 'Ysolde', 'All Might']);
  });

  it('no toma un alias epíteto como nombre', () => {
    expect(tramosDeNombres('La archimaga calla.', [ysolde])).toEqual([]);
  });

  it('un nombre que es palabra solo cuenta con mayúscula y fuera del inicio de frase', () => {
    expect(tramosDeNombres('Mira, ahí viene. Te mira.', [mira])).toEqual([]);
    const texto = 'Saludas a Mira Tallon y luego a Mira.';
    expect(tramosDeNombres(texto, [mira]).map((x) => texto.slice(x.inicio, x.fin))).toEqual([
      'Mira Tallon',
      'Mira',
    ]);
  });
});

describe('inicioDeFrase', () => {
  it('reconoce el inicio de texto, de frase, de párrafo y de réplica', () => {
    const t = 'Hola. Adiós\n—Ven';
    expect(inicioDeFrase(t, 0)).toBe(true);
    expect(inicioDeFrase(t, 6)).toBe(true);
    expect(inicioDeFrase(t, 13)).toBe(true);
    expect(inicioDeFrase('dijo Ysolde', 5)).toBe(false);
  });
});

describe('segmentosDeReplica', () => {
  it('separa lo que dice el personaje del inciso del narrador', () => {
    const p = '—Gracias, Ysolde —dice el guardia—. Ahora vete.';
    expect(segmentosDeReplica(p).map((s) => p.slice(s.inicio, s.fin).trim())).toEqual([
      'Gracias, Ysolde',
      '. Ahora vete.',
    ]);
  });

  it('incluye lo que va entre comillas angulares', () => {
    const p = 'Lees en la puerta: «Aquí vive Ysolde».';
    expect(segmentosDeReplica(p).map((s) => p.slice(s.inicio, s.fin))).toEqual(['Aquí vive Ysolde']);
  });

  it('un párrafo de narración no tiene réplicas', () => {
    expect(segmentosDeReplica('Ysolde te mira.')).toEqual([]);
  });
});

describe('nombreEnReplica', () => {
  it('el nombre dicho dentro de una réplica cuenta', () => {
    expect(nombreEnReplica('El guardia se aparta.\n—Gracias, Ysolde —dice.', ysolde)).toBe(true);
  });

  it('el nombre en el inciso o en la narración no cuenta', () => {
    expect(nombreEnReplica('—Pasa —dice Ysolde.', ysolde)).toBe(false);
    expect(nombreEnReplica('Ysolde te cierra el paso.', ysolde)).toBe(false);
  });
});
```

- [ ] **Step 2: Comprobar que fallan.** Run: `npx vitest run packages/server/tests/nombres.test.ts`. Expected: FAIL, porque no encuentra `../src/engine/nombres.js`.

- [ ] **Step 3: Implementar.** En `validar-hechos.ts` se añade `export` delante de `interface Token`, `function tokens`, `function conContracciones` y `function formasDe`. Después:

```ts
// packages/server/src/engine/nombres.ts
/**
 * Dónde aparece un nombre en un texto, con sus posiciones en el original, y si
 * se dijo dentro de una réplica. Reutiliza el buscador del validador de hechos
 * (`tokens`, `formasDe`) para que no haya dos maneras de reconocer un nombre.
 */

import { formasDe, tokens } from './memoria/validar-hechos.js';
import { esAliasEpiteto } from '../worlds/loader.js';

export interface PersonajeNombrable {
  id: string;
  nombre: string;
  alias: string[];
  epiteto: string;
  nombreEsPalabra: boolean;
  conocidoDesdeElInicio: boolean;
}

export interface Tramo {
  id: string;
  inicio: number;
  fin: number;
}

/** Las formas de su nombre: el completo, el de pila y los alias que son nombres (nunca los epítetos). */
export function formasDelNombre(p: PersonajeNombrable): string[][] {
  return formasDe(
    p.nombre,
    p.alias.filter((a) => !esAliasEpiteto(a)),
  );
}

/** Si en `pos` empieza una frase: inicio de texto o de línea, tras un signo final, una raya o una comilla de apertura. */
export function inicioDeFrase(texto: string, pos: number): boolean {
  const antes = texto.slice(0, pos);
  if (/(^|\n)\s*$/.test(antes)) return true;
  return /[.!?…—―«¿¡:]\s*$/.test(antes);
}

export function tramosDeNombres(texto: string, personajes: PersonajeNombrable[]): Tramo[] {
  const ts = tokens(texto);
  const ps = ts.map((t) => t.palabra);
  const candidatos: (Tramo & { palabras: number })[] = [];
  for (let i = 0; i < ps.length; i++) {
    for (const p of personajes) {
      for (const forma of formasDelNombre(p)) {
        if (!forma.every((w, k) => ps[i + k] === w)) continue;
        const inicio = ts[i]!.inicio;
        const fin = ts[i + forma.length - 1]!.fin;
        if (p.nombreEsPalabra && forma.length === 1) {
          const primera = texto[inicio] ?? '';
          const conMayuscula = primera !== primera.toLowerCase();
          if (!conMayuscula || inicioDeFrase(texto, inicio)) continue;
        }
        candidatos.push({ id: p.id, inicio, fin, palabras: forma.length });
      }
    }
  }
  candidatos.sort((a, b) => a.inicio - b.inicio || b.palabras - a.palabras);
  const out: Tramo[] = [];
  for (const c of candidatos) {
    const ultimo = out[out.length - 1];
    if (!ultimo || c.inicio >= ultimo.fin) out.push({ id: c.id, inicio: c.inicio, fin: c.fin });
  }
  return out;
}

/**
 * Los tramos de un párrafo que dice un personaje. En un párrafo de diálogo
 * (empieza por raya), las partes entre rayas alternan: la 1.ª, 3.ª… las dice el
 * personaje; la 2.ª, 4.ª… son incisos del narrador. Lo que va entre «» también
 * es una réplica, esté donde esté.
 */
export function segmentosDeReplica(parrafo: string): { inicio: number; fin: number }[] {
  const out: { inicio: number; fin: number }[] = [];
  const sangria = parrafo.length - parrafo.trimStart().length;
  if (/^[—―]/.test(parrafo.trimStart())) {
    const rayas = [...parrafo.matchAll(/[—―]/g)].map((m) => m.index);
    for (let k = 0; k < rayas.length; k += 2) {
      const inicio = rayas[k]! + 1;
      const fin = k + 1 < rayas.length ? rayas[k + 1]! : parrafo.length;
      if (inicio >= sangria && fin > inicio) out.push({ inicio, fin });
    }
  }
  for (const m of parrafo.matchAll(/«([^»]*)»/g)) {
    out.push({ inicio: m.index + 1, fin: m.index + 1 + m[1]!.length });
  }
  return out.sort((a, b) => a.inicio - b.inicio);
}

/** Si la prosa dice el nombre de `p` dentro de una réplica (nunca en un inciso ni en la narración). */
export function nombreEnReplica(prosa: string, p: PersonajeNombrable): boolean {
  for (const parrafo of prosa.split('\n')) {
    const segmentos = segmentosDeReplica(parrafo);
    if (segmentos.length === 0) continue;
    for (const t of tramosDeNombres(parrafo, [p])) {
      if (segmentos.some((s) => t.inicio >= s.inicio && t.fin <= s.fin)) return true;
    }
  }
  return false;
}
```

Nota sobre la prueba de réplica. En «—Gracias, Ysolde —dice el guardia—. Ahora vete.» hay tres rayas, en las posiciones 0, 17 y 33:
- el tramo 1-17 lo dice el personaje;
- el tramo 18-33 es inciso;
- el tramo desde 34 hasta el final lo vuelve a decir el personaje.

Por eso la prueba espera `['Gracias, Ysolde', '. Ahora vete.']`.

- [ ] **Step 4: Comprobar que pasan.** Run: `npx vitest run packages/server/tests/nombres.test.ts packages/server/tests/validar-hechos.test.ts` y `npm run typecheck`. Expected: PASS. Las pruebas del validador siguen pasando, porque solo cambian los `export`.

- [ ] **Step 5: Commit.**

```bash
git add packages/server/src/engine/memoria/validar-hechos.ts packages/server/src/engine/nombres.ts packages/server/tests/nombres.test.ts
git commit -m "F7: buscar nombres con posiciones y réplicas"
```

---

### Task 4: Velado, alias opacos y marcas (`engine/conocidos.ts`)

**Files:**
- Create: `packages/server/src/engine/conocidos.ts`
- Test: `packages/server/tests/conocidos.test.ts`

**Interfaces:**
- Consumes: `PersonajeNombrable`, `tramosDeNombres` e `inicioDeFrase` (Task 3).
- Produces:
  - `nombreVisible(p, conocidos: ReadonlySet<string>): string`;
  - `ocultosDe(personajes: PersonajeNombrable[], conocidos: ReadonlySet<string>): PersonajeNombrable[]`;
  - `velarNombres(texto: string, ocultos: PersonajeNombrable[]): string`;
  - `aliasOpaco(id: string, historiaId: string): string`;
  - `resolverMarcas(texto: string, personajes: PersonajeNombrable[]): string`;
  - `resolverMarcasEn<T>(valor: T, personajes: PersonajeNombrable[]): T`;
  - `epitetosANombres(texto: string, personajes: PersonajeNombrable[]): string`;
  - `velarJson<T>(valor: T, ocultos: PersonajeNombrable[], historiaId: string): T`;
  - `CAMPOS_DE_TEXTO: ReadonlySet<string>`.

- [ ] **Step 1: Escribir las pruebas que fallan**

```ts
// packages/server/tests/conocidos.test.ts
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
```

- [ ] **Step 2: Comprobar que fallan.** Run: `npx vitest run packages/server/tests/conocidos.test.ts`. Expected: FAIL, porque no encuentra `../src/engine/conocidos.js`.

- [ ] **Step 3: Implementar.**

```ts
// packages/server/src/engine/conocidos.ts
/**
 * Lo que el protagonista conoce, aplicado a los textos. Puro: recibe los
 * personajes y quién está presentado, y devuelve textos y objetos velados.
 * Se usa en las fronteras (mensajes a los modelos que escriben texto visible,
 * respuestas de la API y eventos del stream); dentro del motor todo usa el
 * nombre canónico.
 */

import { createHash } from 'node:crypto';
import { inicioDeFrase, tramosDeNombres, type PersonajeNombrable } from './nombres.js';

export function esVisible(p: PersonajeNombrable, conocidos: ReadonlySet<string>): boolean {
  return p.conocidoDesdeElInicio || conocidos.has(p.id);
}

export function nombreVisible(p: PersonajeNombrable, conocidos: ReadonlySet<string>): string {
  return esVisible(p, conocidos) ? p.nombre : p.epiteto;
}

export function ocultosDe(personajes: PersonajeNombrable[], conocidos: ReadonlySet<string>): PersonajeNombrable[] {
  return personajes.filter((p) => !esVisible(p, conocidos));
}

const MARCA = /\{p:([a-z0-9_-]+)\}/g;

function mayuscula(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/**
 * Sustituye `texto.slice(inicio, fin)` por `epiteto`, con «a el» → «al» y
 * «de el» → «del», y mayúscula si empieza frase.
 */
function sustituir(texto: string, inicio: number, fin: number, epiteto: string): string {
  let desde = inicio;
  let reemplazo = epiteto;
  const previa = /(^|[^\p{L}])(a|de)\s+$/iu.exec(texto.slice(0, inicio));
  if (previa && /^el\s/i.test(epiteto)) {
    desde = inicio - previa[0].length + previa[1]!.length;
    const prep = previa[2]!;
    const contraida = prep.toLowerCase() === 'a' ? 'al' : 'del';
    const conCaso = prep[0] === prep[0]!.toUpperCase() ? mayuscula(contraida) : contraida;
    reemplazo = `${conCaso}${epiteto.slice(2)}`;
  } else if (inicioDeFrase(texto, inicio)) {
    reemplazo = mayuscula(epiteto);
  }
  return texto.slice(0, desde) + reemplazo + texto.slice(fin);
}

export function velarNombres(texto: string, ocultos: PersonajeNombrable[]): string {
  if (ocultos.length === 0) return texto;
  const marcas = [...texto.matchAll(MARCA)].map((m) => [m.index, m.index + m[0].length] as const);
  const dentroDeMarca = (i: number) => marcas.some(([a, b]) => i >= a && i < b);
  const porId = new Map(ocultos.map((p) => [p.id, p]));
  const tramos = tramosDeNombres(texto, ocultos).filter((t) => !dentroDeMarca(t.inicio));
  let out = texto;
  for (const t of [...tramos].reverse()) out = sustituir(out, t.inicio, t.fin, porId.get(t.id)!.epiteto);
  return out;
}

export function aliasOpaco(id: string, historiaId: string): string {
  return `px-${createHash('sha256').update(`${historiaId}:${id}`).digest('hex').slice(0, 6)}`;
}

export function resolverMarcas(texto: string, personajes: PersonajeNombrable[]): string {
  const porId = new Map(personajes.map((p) => [p.id, p]));
  return texto.replace(MARCA, (_, id: string) => porId.get(id)?.nombre ?? 'alguien');
}

export function resolverMarcasEn<T>(valor: T, personajes: PersonajeNombrable[]): T {
  if (typeof valor === 'string') return resolverMarcas(valor, personajes) as T;
  if (Array.isArray(valor)) return valor.map((v) => resolverMarcasEn(v, personajes)) as T;
  if (valor && typeof valor === 'object') {
    return Object.fromEntries(
      Object.entries(valor).map(([k, v]) => [k, resolverMarcasEn(v, personajes)]),
    ) as T;
  }
  return valor;
}

function escapar(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Para lo que edita el jugador: vuelve un texto con epítetos a los nombres canónicos. */
export function epitetosANombres(texto: string, personajes: PersonajeNombrable[]): string {
  let out = texto;
  const ordenados = [...personajes].sort((a, b) => b.epiteto.length - a.epiteto.length);
  for (const p of ordenados) {
    const e = p.epiteto.trim();
    if (/^el\s/i.test(e)) {
      const resto = escapar(e.slice(3));
      out = out.replace(new RegExp(`\\b(a|A)l ${resto}\\b`, 'g'), `$1 ${p.nombre}`);
      out = out.replace(new RegExp(`\\b(d|D)el ${resto}\\b`, 'g'), `$1e ${p.nombre}`);
    }
    out = out.replace(new RegExp(`(^|[^\\p{L}])${escapar(e)}(?![\\p{L}])`, 'giu'), `$1${p.nombre}`);
  }
  return out;
}

/** Las claves cuyo texto libre se vela (precisión S8). Una clave nueva con texto se añade aquí y a su prueba. */
export const CAMPOS_DE_TEXTO: ReadonlySet<string> = new Set([
  'texto', 'prosa', 'ultimoFragmento', 'expediente', 'nombre', 'resena', 'impresion', 'naturaleza',
  'motivo', 'motivoDiegetico', 'paso', 'notaParaNarrador', 'aQue', 'desde', 'papel', 'justificacion',
  'rasgo', 'suceso', 'titulo', 'descripcion', 'siguientePaso', 'version', 'quien', 'efectoInterno',
  'sugerencias', 'descartes', 'situacionActual', 'estado',
]);

export function velarJson<T>(valor: T, ocultos: PersonajeNombrable[], historiaId: string, clave = ''): T {
  if (ocultos.length === 0) return valor;
  const ids = new Map(ocultos.map((p) => [p.id, aliasOpaco(p.id, historiaId)]));
  const andar = (v: unknown, k: string): unknown => {
    if (typeof v === 'string') {
      const alias = ids.get(v);
      if (alias) return alias;
      return CAMPOS_DE_TEXTO.has(k) ? velarNombres(v, ocultos) : v;
    }
    if (Array.isArray(v)) return v.map((x) => andar(x, k));
    if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([kk, x]) => [kk, andar(x, kk)]));
    return v;
  };
  return andar(valor, clave) as T;
}
```

Notas:
- En `velarJson`, los elementos de un array heredan la clave del array. Así, `sugerencias: ['…']` y `descartes: ['…']` se velan, y `presentes: ['orso']` cambia los ids exactos.
- Si al ejecutar la prueba de `epitetosANombres` el `\b` no casa con las letras acentuadas, se cambia por el mismo par `(^|[^\p{L}])`…`(?![\p{L}])` con la bandera `u`, sin tocar la prueba.

- [ ] **Step 4: Comprobar que pasan.** Run: `npx vitest run packages/server/tests/conocidos.test.ts` y `npm run typecheck`. Expected: PASS.

- [ ] **Step 5: Commit.**

```bash
git add packages/server/src/engine/conocidos.ts packages/server/tests/conocidos.test.ts
git commit -m "F7: velado de nombres, alias opacos y marcas"
```

---

### Task 5: Presentaciones en la base y relleno de las partidas existentes

**Files:**
- Modify: `packages/server/src/db/schema.sql`: añadir, junto a los otros `ALTER TABLE personaje_estado` (línea ~331), `ALTER TABLE personaje_estado ADD COLUMN IF NOT EXISTS presentado_en_turno text;`
- Create: `packages/server/src/db/repos/conocidos.ts`
- Modify: `packages/server/src/index.ts` (`prepararArranque`, líneas 64-78)
- Test: `packages/server/tests/conocidos-repo.test.ts`

**Interfaces:**
- Consumes: `PersonajeNombrable` y `nombreEnReplica` (Task 3); `registrarCambio` y `ramaHasta`; `listarPersonajes`; `EPITETO_POR_DEFECTO` (Task 1).
- Produces:
  - `nombrablesDe(db: Db, mundoId: string): Promise<PersonajeNombrable[]>`;
  - `presentadosDe(db: Db, historiaId: string): Promise<Set<string>>`;
  - `conocidosDe(db: Db, historiaId: string, nombrables: PersonajeNombrable[]): Promise<Set<string>>`;
  - `presentar(db: Db, turnoId: string, historiaId: string, personajeId: string): Promise<void>`;
  - `rellenarPresentaciones(db: Db): Promise<number>`.

- [ ] **Step 1: Escribir las pruebas que fallan**

```ts
// packages/server/tests/conocidos-repo.test.ts
/** Presentaciones en la base: rebobinar las deshace y el relleno es idempotente (F7). */

import { describe, expect, it } from 'vitest';
import { sembrar } from './ayuda.js';
import { conocidosDe, nombrablesDe, presentadosDe, presentar, rellenarPresentaciones } from '../src/db/repos/conocidos.js';

describe('presentaciones', () => {
  it('presentar escribe con registrarCambio y rebobinar el turno la deshace', async () => {
    const { db, historiaId, turnoRaizId } = await sembrar();
    // Crear un turno hijo de turnoRaizId (como hacen tests/efecto.test.ts o tests/repos.test.ts),
    // presentar(db, hijo, historiaId, <id de un personaje de la siembra>), comprobar que
    // presentadosDe lo contiene, rebobinar a turnoRaizId con `rebobinar` (engine/rebobinado.ts)
    // y comprobar que presentadosDe ya no lo contiene.
  });

  it('conocidosDe une presentados y conocidos desde el inicio', async () => {
    // Con un nombrable conocidoDesdeElInicio y otro presentado: conocidosDe devuelve los dos ids.
  });

  it('rellenarPresentaciones marca a quien se nombró dentro de una réplica, y es idempotente', async () => {
    // Guardar en la rama activa un turno con prosa '—Hola, <Nombre> —dice alguien.' y otro
    // con '<Nombre> te mira.' para otro personaje. Tras rellenar: solo el primero queda
    // presentado; devuelve 1. Una segunda llamada devuelve 0.
  });
});
```

Cada comentario dice la entrada y la aserción exactas. La forma de crear turnos y de rebobinar sale de `tests/efecto.test.ts` y de `tests/ramas-escena.test.ts`.

- [ ] **Step 2: Comprobar que fallan.** Run: `npx vitest run packages/server/tests/conocidos-repo.test.ts`. Expected: FAIL, porque no encuentra `../src/db/repos/conocidos.js`.

- [ ] **Step 3: Implementar.**

```ts
// packages/server/src/db/repos/conocidos.ts
/** Quién está presentado al protagonista. La columna vive en `personaje_estado`, que ya se rebobina. */

import type { Db } from '../client.js';
import { registrarCambio } from './efecto.js';
import { listarPersonajes } from './personaje.js';
import { ramaHasta } from './turno.js';
import { esAliasEpiteto, EPITETO_POR_DEFECTO } from '../../worlds/loader.js';
import { nombreEnReplica, type PersonajeNombrable } from '../../engine/nombres.js';

export async function nombrablesDe(db: Db, mundoId: string): Promise<PersonajeNombrable[]> {
  return (await listarPersonajes(db, mundoId)).map((p) => ({
    id: p.id,
    nombre: p.nombre,
    alias: p.fijos.alias,
    epiteto: p.fijos.epiteto ?? p.fijos.alias.find(esAliasEpiteto) ?? EPITETO_POR_DEFECTO,
    nombreEsPalabra: p.fijos.nombreEsPalabra ?? false,
    conocidoDesdeElInicio: p.fijos.conocidoDesdeElInicio ?? false,
  }));
}

export async function presentadosDe(db: Db, historiaId: string): Promise<Set<string>> {
  const { rows } = await db.query<{ personaje_id: string }>(
    `SELECT personaje_id FROM personaje_estado
      WHERE historia_id = $1 AND presentado_en_turno IS NOT NULL`,
    [historiaId],
  );
  return new Set(rows.map((r) => r.personaje_id));
}

export async function conocidosDe(
  db: Db,
  historiaId: string,
  nombrables: PersonajeNombrable[],
): Promise<Set<string>> {
  const presentados = await presentadosDe(db, historiaId);
  for (const p of nombrables) if (p.conocidoDesdeElInicio) presentados.add(p.id);
  return presentados;
}

async function escribirPresentacion(db: Db, turnoId: string, historiaId: string, personajeId: string): Promise<void> {
  await db.query(
    `INSERT INTO personaje_estado (personaje_id, historia_id, presentado_en_turno)
     VALUES ($1, $2, $3)
     ON CONFLICT (personaje_id, historia_id) DO UPDATE SET
       presentado_en_turno = COALESCE(personaje_estado.presentado_en_turno, EXCLUDED.presentado_en_turno)`,
    [personajeId, historiaId, turnoId],
  );
}

/** Dentro de un turno: se registra para que rebobinar lo deshaga. */
export async function presentar(db: Db, turnoId: string, historiaId: string, personajeId: string): Promise<void> {
  await registrarCambio(db, turnoId, 'personaje_estado', [personajeId, historiaId]);
  await escribirPresentacion(db, turnoId, historiaId, personajeId);
}

/**
 * Relleno histórico de las partidas existentes: marca como presentado a quien
 * se nombró dentro de una réplica en la rama activa, en el primer turno en que
 * pasó. Sin `registrarCambio`, como `rellenarProtagonistaMenor`. Idempotente.
 */
export async function rellenarPresentaciones(db: Db): Promise<number> {
  const { rows: historias } = await db.query<{ id: string; mundo_id: string; turno_actual_id: string | null }>(
    `SELECT id, mundo_id, turno_actual_id FROM historia`,
  );
  let marcadas = 0;
  for (const h of historias) {
    if (!h.turno_actual_id) continue;
    const nombrables = await nombrablesDe(db, h.mundo_id);
    const ya = await presentadosDe(db, h.id);
    const rama = await ramaHasta(db, h.turno_actual_id);
    for (const p of nombrables) {
      if (p.conocidoDesdeElInicio || ya.has(p.id)) continue;
      const turno = rama.find((t) => nombreEnReplica(t.prosa, p));
      if (!turno) continue;
      await escribirPresentacion(db, turno.id, h.id, p.id);
      marcadas += 1;
    }
  }
  return marcadas;
}
```

Si la fila no existe, el `INSERT` deja `ubicacion`, `situacion_actual` y `ultima_aparicion` con sus valores por defecto del esquema. `guardarEstado` no toca `presentado_en_turno`, así que la columna sobrevive a sus upserts.

En `packages/server/src/index.ts`, dentro de `prepararArranque` y después del bloque de `rellenarProtagonistaMenor`:

```ts
  try {
    const presentadas = await rellenarPresentaciones(db);
    if (presentadas > 0) console.log(`  Presentaciones rellenadas en partidas existentes: ${presentadas}`);
  } catch (err) {
    console.error('No se pudieron rellenar las presentaciones:', err);
  }
```

con `import { rellenarPresentaciones } from './db/repos/conocidos.js';`.

- [ ] **Step 4: Comprobar que pasan.** Run: `npx vitest run packages/server/tests/conocidos-repo.test.ts packages/server/tests/db.test.ts packages/server/tests/migracion.test.ts` y `npm run typecheck`. Expected: PASS.

- [ ] **Step 5: Commit.**

```bash
git add packages/server/src/db/schema.sql packages/server/src/db/repos/conocidos.ts packages/server/src/index.ts packages/server/tests/conocidos-repo.test.ts
git commit -m "F7: presentaciones en personaje_estado y relleno de partidas existentes"
```

---

### Task 6: El Director propone `presenta`

**Files:**
- Modify: `packages/shared/src/types/director.ts` (`DecisionDirectorEsquema`, `DecisionGuardadaEsquema` si redeclara campos, y `decisionDeEmergencia`, líneas 334-356)
- Modify: `packages/server/src/engine/director.ts` (`sanearDecision`, línea 75)
- Modify: `packages/server/src/engine/prompts/director.ts`
- Modify: `packages/server/src/llm/demo.ts`, y los literales de `DecisionDirector` de las pruebas que dejen de compilar (punto 64, parte F7)
- Test: `packages/server/tests/director.test.ts` (añadir)

**Interfaces:**
- Produces: `DecisionDirector.presenta: string[]`, obligatorio en el esquema que recibe el modelo, con `.default([])`.

- [ ] **Step 1: Escribir las pruebas que fallan** en `packages/server/tests/director.test.ts`, con el patrón que ese archivo ya usa para `sanearDecision`:

```ts
describe('presenta (F7)', () => {
  it('sanearDecision quita de presenta a quien no está presente, y lo apunta en descartes', () => {
    // Decisión cruda con presenta ['<presente>', '<ausente>']: la saneada tiene presenta ['<presente>']
    // y algún descarte cuyo texto menciona presenta.
  });

  it('una decisión guardada sin presenta sigue validando, con presenta []', () => {
    // DecisionGuardadaEsquema.parse(<decisión antigua sin el campo>).presenta → [].
  });
});
```

- [ ] **Step 2: Comprobar que fallan.** Run: `npx vitest run packages/server/tests/director.test.ts`. Expected: FAIL.

- [ ] **Step 3: Implementar.**
  - **En `DecisionDirectorEsquema`:** `presenta: z.array(z.string()).default([])`, con una descripción para el modelo: «Ids de presentes que en este turno dicen su nombre delante del protagonista, o a los que alguien presente va a nombrar delante de él. Vacío si nadie se presenta».
  - **En `decisionDeEmergencia`:** `presenta: []`.
  - **En `sanearDecision`:** filtrar `presenta` a los ids de los presentes tras el turno (los mismos que usa para validar `salen` y `entran`). Cada id descartado añade un descarte con el formato de los que ya hay.
  - **En el prompt del Director:** un párrafo en la sección de reparto que explique cuándo proponer `presenta`, con el texto de la descripción y la regla de que el nombre tiene que decirse dentro de una réplica.
  - **Literales que se rompan:** se corrigen añadiendo `presenta: []`. Para encontrarlos, `npm run typecheck`.

- [ ] **Step 4: Comprobar que pasan.** Run: `npx vitest run packages/server/tests/director.test.ts packages/shared` y `npm run typecheck`. Expected: PASS.

- [ ] **Step 5: Commit.**

```bash
git add packages/shared packages/server/src/engine/director.ts packages/server/src/engine/prompts/director.ts packages/server/src/llm/demo.ts packages/server/tests
git commit -m "F7: el Director propone presenta"
```

---

### Task 7: El Narrador vela, y se confirman las presentaciones

**Files:**
- Modify: `packages/server/src/engine/prompts/narrador.ts`: `ContextoNarrador` (línea 175) y `mensajeVolatilNarrador` (línea 203)
- Modify: `packages/server/src/engine/narrador.ts`: `montarContextoNarracion` (línea 107)
- Modify: `packages/server/src/engine/turno.ts`: después de `guardarTurno` (línea ~279)
- Create (en `packages/server/src/engine/conocidos.ts`, Modify): `aplicarPresentaciones`
- Test: `packages/server/tests/conocidos.test.ts` y `packages/server/tests/turno.test.ts` (añadir)

**Interfaces:**
- Consumes: `nombrablesDe` y `conocidosDe` (Task 5); `velarNombres`, `ocultosDe` y `nombreVisible` (Task 4); `nombreEnReplica` (Task 3); `presentar` (Task 5).
- Produces:
  - `ContextoNarrador.conocidos: { nombrables: PersonajeNombrable[]; conocidos: Set<string> }`;
  - `aplicarPresentaciones(db, turnoId, historiaId, presenta: string[], prosa: string, nombrables: PersonajeNombrable[]): Promise<string[]>`, que devuelve los ids confirmados.

- [ ] **Step 1: Escribir las pruebas que fallan**
  - En `conocidos.test.ts`, usar el constructor de `ContextoNarrador` de la prueba que ya hay del mensaje volátil (buscar `mensajeVolatilNarrador` en `packages/server/tests`) y comprobar:
    - con Orso presente y no presentado, el mensaje no contiene «Orso» y sí «el revisor del chaleco gris» (o con mayúscula);
    - con `decision.presenta = ['orso']`, el mensaje termina con una línea que contiene «Orso Vainbrecht» y la palabra «réplica»;
    - con Ysolde presentada, aparece «Ysolde» y una línea «Conocido antes como» que dice «la archimaga».
  - En `turno.test.ts`, con el proveedor simulado y una decisión con `presenta: ['<id>']`:
    - si el Narrador simulado devuelve una prosa con el nombre dentro de una réplica, tras el turno `presentadosDe` contiene el id;
    - si la prosa lo dice solo en la narración, no lo contiene.

- [ ] **Step 2: Comprobar que fallan.** Run: `npx vitest run packages/server/tests/conocidos.test.ts packages/server/tests/turno.test.ts`. Expected: FAIL.

- [ ] **Step 3: Implementar.**
  - **`montarContextoNarracion`** carga `nombrables = await nombrablesDe(db, mundoId)` y `conocidos = await conocidosDe(db, historiaId, nombrables)`, y los pone en el contexto.
  - **`mensajeVolatilNarrador`** monta el texto como hoy, en una variable `texto`. Después:

    ```ts
    const { nombrables, conocidos } = contexto.conocidos;
    const velado = velarNombres(texto, ocultosDe(nombrables, conocidos));
    const extra: string[] = [];
    for (const id of contexto.decision.presenta) {
      const p = nombrables.find((n) => n.id === id);
      if (p && !conocidos.has(id)) {
        extra.push(
          `**Presentación en este turno:** ${p.epiteto} se llama ${p.nombre}. El nombre se dice dentro de una réplica: lo dice el propio personaje o alguien que le habla. Antes de esa réplica, sigue siendo ${p.epiteto}.`,
        );
      }
    }
    const presentesConocidos = nombrables.filter(
      (p) => conocidos.has(p.id) && !p.conocidoDesdeElInicio && contexto.entrada.enEscenaAhora.includes(p.id),
    );
    if (presentesConocidos.length > 0) {
      extra.push(`**Conocido antes como:** ${presentesConocidos.map((p) => `${p.nombre} (${p.epiteto})`).join('; ')}.`);
    }
    return extra.length ? `${velado}\n\n${extra.join('\n')}` : velado;
    ```

    `enEscenaAhora` es el campo de `EntradaDirector` con los presentes; si se llama distinto, se usa el que el prompt ya usa para listar a los presentes.
  - **`aplicarPresentaciones`**, en `engine/conocidos.ts`:

    ```ts
    export async function aplicarPresentaciones(
      db: Db,
      turnoId: string,
      historiaId: string,
      presenta: string[],
      prosa: string,
      nombrables: PersonajeNombrable[],
    ): Promise<string[]> {
      const confirmadas: string[] = [];
      for (const id of presenta) {
        const p = nombrables.find((n) => n.id === id);
        if (p && nombreEnReplica(prosa, p)) {
          await presentar(db, turnoId, historiaId, id);
          confirmadas.push(id);
        } else {
          console.log(`  Presentación no confirmada: ${id} no se nombra dentro de una réplica.`);
        }
      }
      return confirmadas;
    }
    ```

    Esto mete la base de datos en un módulo puro. Para no hacerlo, `aplicarPresentaciones` puede ir en `db/repos/conocidos.ts`; lo que importa es la firma.
  - **En `turno.ts`**, justo después de `guardarTurno(...)` y antes de `aplicarRitmo`:

    ```ts
    await aplicarPresentaciones(db, turno.id, historiaId, decision.presenta, prosa, contexto.conocidos.nombrables);
    ```

    `contexto` es el `ContextoNarrador` montado antes de narrar; si el nombre es otro, se usa el que hay en ese punto.

- [ ] **Step 4: Comprobar que pasan.** Run: `npx vitest run packages/server/tests/conocidos.test.ts packages/server/tests/turno.test.ts packages/server/tests/motor.test.ts packages/server/tests/menores-contexto.test.ts` y `npm run typecheck`. Expected: PASS.

- [ ] **Step 5: Commit.**

```bash
git add packages/server/src/engine packages/server/src/db/repos/conocidos.ts packages/server/tests
git commit -m "F7: el Narrador recibe epítetos y se confirman las presentaciones"
```

---

### Task 8: El extractor escribe marcas, y las sugerencias se velan

**Files:**
- Modify: `packages/server/src/engine/prompts/extractor.ts` (`ContextoExtractor`, línea 238; `mensajeExtractor`, línea 270)
- Modify: `packages/server/src/engine/postproceso.ts`: donde se monta el `ContextoExtractor` y donde se parsea la extracción, antes de `validarHechos`
- Modify: `packages/server/src/engine/prompts/sugerencias.ts` (`ContextoSugerencias`, línea 13; `mensajeSugerencias`, línea 20), `packages/server/src/engine/sugerencias.ts`, y la llamada de `postproceso.ts:243-250`
- Test: `packages/server/tests/prompt-extractor.test.ts`, `packages/server/tests/validador-postproceso.test.ts` y `packages/server/tests/sugerencias.test.ts` (añadir)

**Interfaces:**
- Consumes: `velarNombres`, `ocultosDe`, `nombreVisible`, `resolverMarcasEn` (Task 4) y `nombrablesDe`/`conocidosDe` (Task 5).
- Produces:
  - `ContextoExtractor.conocidos: { nombrables: PersonajeNombrable[]; conocidos: Set<string> }`;
  - `ContextoSugerencias.conocidos`, con la misma forma.

- [ ] **Step 1: Escribir las pruebas que fallan**
  - **`prompt-extractor.test.ts`:**
    - con Orso no presentado en el reparto, el mensaje lista `{p:orso} el revisor del chaleco gris`, no contiene «Orso» en ninguna parte, e incluye la instrucción «escribe su marca {p:id}»;
    - con Ysolde presentada, lista `{p:ysolde} Ysolde Marr`.
  - **`validador-postproceso.test.ts`:** una extracción simulada cuyo hecho dice `{p:orso} pidió el billete`, sobre una prosa donde «El revisor del chaleco gris te pide el billete», se guarda con el texto «Orso Vainbrecht pidió el billete». La regla 2 no lo descarta, porque Orso está presente.
  - **`sugerencias.test.ts`:** con Orso oculto, `mensajeSugerencias` no contiene «Orso».

- [ ] **Step 2: Comprobar que fallan.** Run las tres pruebas. Expected: FAIL.

- [ ] **Step 3: Implementar.**
  - **`mensajeExtractor`:**
    - en la lista del reparto, cada línea `[id] nombre` pasa a `{p:id} ${nombreVisible(p, conocidos)}`;
    - en las instrucciones de los hechos se añade: «Cuando un hecho mencione a un personaje del reparto, escribe su marca {p:id} en lugar del nombre o del epíteto»;
    - al final, el mensaje entero pasa por `velarNombres(…, ocultosDe(nombrables, conocidos))`, que no toca las marcas.
  - **El post-proceso:**
    - carga `nombrables` y `conocidos` y los pone en el contexto;
    - nada más parsear la extracción, aplica `extraccion = resolverMarcasEn(extraccion, nombrables)`, antes de `validarHechos` y de cualquier escritura.
  - **`mensajeSugerencias`:** recibe `conocidos` y vela su texto final. Hay que actualizar `generarSugerencias` y la llamada de `postproceso.ts:243-250`.

- [ ] **Step 4: Comprobar que pasan.** Run: `npx vitest run packages/server/tests/prompt-extractor.test.ts packages/server/tests/validador-postproceso.test.ts packages/server/tests/sugerencias.test.ts packages/server/tests/validar-hechos.test.ts` y `npm run typecheck`. Expected: PASS.

- [ ] **Step 5: Commit.**

```bash
git add packages/server/src/engine packages/server/tests
git commit -m "F7: el extractor escribe marcas y las sugerencias se velan"
```

---

### Task 9: La API y el stream no dejan pasar nombres ni ids

**Files:**
- Modify: `packages/server/src/rutas.ts`:
  - el gancho `onSend`;
  - `transmitirTurno` (líneas 386-410) y sus llamadas;
  - las rutas con `:personajeId`;
  - `GET /api/mundos/:id/personajes` (líneas 108-116);
  - `GET /api/historias` (línea 118);
  - `PATCH /api/hechos/:id` (líneas 317-327)
- Modify: `packages/web/src/componentes/PorQue.tsx` (líneas 43-82) y el tipo compartido que recibe la decisión, en `packages/shared/src/types/api.ts`
- Test: `packages/server/tests/api.test.ts` (añadir)

**Interfaces:**
- Consumes: `velarJson`, `aliasOpaco`, `nombreVisible`, `ocultosDe` y `epitetosANombres` (Task 4); `nombrablesDe` y `conocidosDe` (Task 5).
- Produces:
  - las respuestas de `/api/historias/:id…` y `/api/turnos/:id…` llevan un campo `etiquetas: Record<string, string>` (de alias o id a nombre visible) cuando la respuesta es un objeto;
  - los eventos `decision` del stream llevan el mismo `etiquetas`.

- [ ] **Step 1: Escribir las pruebas que fallan** en `packages/server/tests/api.test.ts`, con el patrón de ese archivo (servidor en memoria y cookie de sesión):
  - `GET /api/historias/:id`, con un personaje no presentado cuya historia tiene prosa con su nombre: ni el cuerpo serializado contiene su nombre ni su id como valor exacto, y contiene su `aliasOpaco`.
  - Un turno por `POST /api/historias/:id/turnos`, con el proveedor simulado, en el que el Director propone a alguien no presentado en `salen` o `reacciones`: ningún evento SSE contiene su nombre ni su id. El evento `decision` trae `etiquetas[alias] === epíteto`.
  - `GET /api/historias/:id/personajes/<alias>` responde igual que con el id.
  - `GET /api/mundos/:id/personajes` no contiene el nombre de quien no es `conocidoDesdeElInicio`.
  - `PATCH /api/hechos/:id` con `texto: 'El revisor del chaleco gris llegó.'` guarda «Orso Vainbrecht llegó.», comprobado leyendo la fila directamente.
  - `GET /api/historias` no contiene, en `ultimoFragmento`, el nombre de un no presentado.

- [ ] **Step 2: Comprobar que fallan.** Run: `npx vitest run packages/server/tests/api.test.ts`. Expected: FAIL.

- [ ] **Step 3: Implementar** en `rutas.ts`:
  - **`historiaDeLaPeticion(peticion)`:**
    - `/api/historias/:id…` da `params.id`;
    - `/api/turnos/:id…` lee el turno y da su `historiaId`;
    - el resto, `null`.
  - **El gancho `app.addHook('onSend', …)`:**
    - si hay `historiaId` y el payload es un JSON de texto, lo parsea;
    - carga `nombrables` (por el `mundo_id` de la historia) y `conocidos`;
    - aplica `velarJson(cuerpo, ocultosDe(nombrables, conocidos), historiaId)`;
    - si el resultado es un objeto, añade `etiquetas`: para cada nombrable, la clave es su alias si está oculto o su id si no, y el valor es `nombreVisible`;
    - vuelve a serializar;
    - no toca respuestas que no sean JSON.
  - **`transmitirTurno(respuesta, historiaId, abrir)`:**
    - `enviar` carga los conocidos en cada evento, con una consulta corta, y escribe `velarJson(evento, ocultos, historiaId)`;
    - a los eventos `decision` les añade `etiquetas`;
    - hay que actualizar las tres llamadas: turno, regenerar y la que haya de apertura.
  - **Las rutas con `:personajeId`:** si el valor empieza por `px-`, se resuelve al id buscando entre los nombrables el que tenga `aliasOpaco(id, historiaId) === valor`; si no hay ninguno, 404.
  - **`GET /api/mundos/:id/personajes`:** a cada personaje que no sea `conocidoDesdeElInicio` se le pone `nombre = epiteto`, se le quitan los alias que son nombres, y su `resena` pasa por `velarNombres` con todos los ocultos del mundo.
  - **`GET /api/historias`:** cada elemento se vela con los conocidos de su historia, antes de responder. El gancho no se aplica a esta ruta, porque no tiene `:id`.
  - **`PATCH /api/hechos/:id`:** antes de guardar, `texto = epitetosANombres(texto, nombrables)`, con los nombrables de la historia del hecho.
  - **`PorQue.tsx`:** donde pinta `e.personajeId` (líneas 43, 51, 59 y 82), pinta `etiquetas[e.personajeId] ?? e.personajeId`. `etiquetas` llega en la decisión o en la historia; se añade al tipo compartido como `etiquetas?: Record<string, string>`.

- [ ] **Step 4: Comprobar que pasan.** Run: `npx vitest run packages/server/tests/api.test.ts packages/server/tests/registro-visible.test.ts` y `npm run typecheck`. Expected: PASS.

- [ ] **Step 5: Commit.**

```bash
git add packages/server/src/rutas.ts packages/web/src/componentes/PorQue.tsx packages/shared packages/server/tests/api.test.ts
git commit -m "F7: la API y el stream velan nombres e ids de quien no está presentado"
```

---

### Task 10: El banco del extractor, la suite, la partida real y el cierre

**Files:**
- Modify: `packages/server/eval/tipos.ts` (`CasoExtractor`, líneas 85-106): `conocidos?: string[]`
- Modify: `packages/server/eval/contexto.ts`: `contextoDeCaso` pone en el `ContextoExtractor` los nombrables del mundo del caso y, como conocidos, `caso.conocidos ?? <todos los ids del reparto>`. El valor por defecto conserva el comportamiento de los casos antiguos.
- Modify: `packages/server/eval/pasar.ts`: tras parsear la respuesta del modelo, `resolverMarcasEn(extraccion, nombrables)` antes de puntuar.
- Modify: `packages/server/eval/casos-reservados.ts`: en los dos casos «nombre», `conocidos: []`.
- Modify: `docs/DECISIONES-DE-LA-NOCHE.md`

- [ ] **Step 1: El banco sin API.** Run: `npx vitest run packages/server/tests/eval-pasar.test.ts packages/server/tests/eval-puntuar.test.ts packages/server/tests/eval-hechos.test.ts` y `npm run typecheck`. Expected: PASS, con las pruebas ajustadas si comprueban el formato del reparto.

- [ ] **Step 2: Commit.**

```bash
git add packages/server/eval
git commit -m "F7: el banco del extractor con conocidos y marcas"
```

- [ ] **Step 3: La suite completa, una sola vez.** Run: `npx vitest run`. Expected: todo en verde. Si algo falla, se arregla en su tarea y se vuelve a ejecutar solo la prueba afectada.

- [ ] **Step 4: El conjunto reservado (gasta API, alrededor de 0,35 USD).** Se le pide la aprobación al autor y, si dice que sí:

```bash
npm run eval:extractor -- --reservados
```

Criterio de paso: 0 inventados guardados en los dos casos «nombre».

- [ ] **Step 5: La partida real (gasta API, alrededor de 1 USD).** Se le pide la aprobación al autor y, si dice que sí:
  1. `curl http://localhost:8787/api/historias`. Si el autor tiene un servidor en marcha, se le avisa y se espera.
  2. Se copia `datos/` al scratchpad y se arranca un servidor propio sobre la copia, con una clave temporal (`RUTA_PGLITE` y `CLAVE_ACCESO` por variable de entorno).
  3. Se juegan de 6 a 10 turnos en *La séptima invocación*, con un script de turnos en el scratchpad, que pase por CUJ 1: un personaje sin presentar que actúa y, después, una presentación dentro de una réplica.
  4. Se comprueba en las respuestas de la API y en los eventos que no aparece ningún nombre ni ningún id de un no presentado.
  5. Se para el servidor, se borra la copia y se borran las partidas de prueba.

- [ ] **Step 6: DECISIONES.** Se añade una sección «F7: conocidos del protagonista», con:
  - las decisiones de este plan;
  - el resultado del conjunto reservado;
  - lo observado en la partida real;
  - lo que queda para F9: R2 en la puerta y el corte de los fragmentos con nombres.

  Después, commit.

```bash
git add docs/DECISIONES-DE-LA-NOCHE.md
git commit -m "F7: resumen en DECISIONES"
```

- [ ] **Step 7: Unir y subir,** avisando al autor.

```bash
git checkout master && git merge --ff-only f7-conocidos && git push origin master
```
