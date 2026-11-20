# F5: la guardia de menores. Plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** que ninguna escritura con carácter romántico pueda implicar a un menor, aunque el modelo etiquete mal el `tipo`. Las escrituras que cubre son las relaciones y los vínculos, la relación que crea una ficha nueva y los rumores. El Director y el Narrador reciben de los datos la marca de quién es menor.

**Architecture:**
- El núcleo puro `romanceProhibidoCon` de `engine/menores.ts` ya tiene el muro de `tipo` desde F1. Gana dos comprobaciones:
  - la marca `romantico` de los rumores;
  - la red de palabras `naturalezaRomantica` sobre el texto.
- Las escrituras de relaciones (`aplicarRelaciones`, `aplicarEntreEllos` y las relaciones del hilo) ya pasan la naturaleza al núcleo, así que la red actúa sola.
- Se añaden dos guardias:
  - `asegurarFicha`;
  - la pasada de ecos: los rumores ganan `romantico`, obligatorio, y el validador puro los rechaza con los menores implicados.
- `EntradaDirector` gana `menores`, que rellena `precarga.ts`. El Director y el Narrador escriben una línea fija por menor en su parte volátil.

**Tech Stack:** TypeScript, Zod, PGlite, vitest. Sin dependencias nuevas.

**Spec:** `docs/designs/umbral-e0-e1-medir-y-memoria.md`. Lo que entra en esta fase:
- Fase F5: puntos 23 (`naturalezaRomantica` y la marca `romantico`), 24 (la red en las escrituras, la guardia de `asegurarFicha` y los rumores, con `prompts/ecos.ts:12`), 25 (la línea fija de menores) y el resto del 37.
- §8 del plan técnico (la guardia de menores), G6 y CUJ 5.

## Global Constraints

- Todo el texto del producto, los comentarios, los prompts, los commits y los informes, en español.
- **Lo desconocido cuenta como menor:** `esMenor` devuelve true si falta el dato, también para `MULTITUD`.
- **El código rechaza**, si algún implicado es menor:
  - todo `tipo: 'romantico'`;
  - todo rumor con `romantico: true`;
  - todo texto que caiga en la red.

  Cada rechazo deja una línea en el log del servidor.
- **La red de palabras** (§8) es una lista cerrada de palabras completas y frases, comparadas tras normalizar y sin raíces: «enamorado», «enamorada», «enamorarse», «besar», «beso», «besos», «romance», «romántico», «romántica», «su pareja», «novio», «novia», «amante», «atracción por», «la desea», «lo desea» y «seducir». Antes de activarla, tiene que dar 0 coincidencias sobre todas las naturalezas, vínculos y versiones de rumor que ya existen en los mundos y en las partidas.
- **En los vínculos sembrados manda `tipo`;** la lista no se aplica al cargar un mundo.
- **Campos que rellena un modelo: obligatorios.** `romantico` es `z.boolean()` sin `optional` ni `default`.
- **El Narrador nunca ve cifras.** La línea de menores es texto y sale de los datos, nunca de un modelo.
- **Las líneas de menores van en la parte volátil** del mensaje del Director y del Narrador, junto al reparto. Nunca en el bloque cacheado.
- **Datos de prueba:** las pruebas que comprueban un rechazo usan personajes inventados de prueba, nunca estudiantes de U.A. Su texto romántico es como mucho una palabra de la lista, sin narración. Ningún prompt ni mundo gana contenido romántico con menores.
- **Si una pasada del post-proceso falla, el turno sigue siendo válido.**
- **Rebobinar lo deshace todo:** `registrarCambio` antes de cada escritura, como ahora.
- Comandos desde la raíz: `npm run typecheck`, `npx vitest run <ruta>`. La suite completa (~4-12 min), una vez en la Task 5, sin procesos en segundo plano.
- **Nunca leer ni imprimir `.env`.** Toda consulta sobre partidas va sobre una copia de `packages/server/datos/` en el scratchpad.
- **La partida real** usa un servidor propio con una clave temporal. Antes, se comprueba que el puerto 8787 está libre. Después, se para el servidor y se comprueba que el puerto queda libre.
- **Ninguna llamada pagada sin el visto bueno del autor.** Las tareas 1-4 no gastan nada.
- Rama `f5-guardia-menores`; unir a `master` con fast-forward y subir a `origin` al final.
- Commits con el trailer `Co-Authored-By` de la sesión que los hace. Ediciones directas.

## Decisiones de este plan (rulings)

1. **La línea de menores lleva id y nombre:** «[id] Nombre es menor: nada romántico ni sexual que lo implique». El diseño solo pone el id, pero el Narrador escribe con nombres. *Si es errónea:* son unas palabras más por menor en cada turno.
2. **Un rumor se comprueba en código contra su versión y su naturaleza juntas** (la red mira las dos). *Si es errónea:* una versión que use «beso» en otro sentido («el beso de la muerte») se descarta si hay un menor implicado. Con menores, se prefiere de más a de menos.
3. **Si `asegurarFicha` no puede comprobar** (la base falla), guarda «desconocido». *Si es errónea:* se pierde la naturaleza de una ficha nueva, que el extractor rellena en cuanto la escena la muestre.
4. **Las coincidencias de la red en partidas viejas no se borran.** El diseño pide 0 coincidencias para activarla. Si la copia de las partidas da alguna, se para y se informa al autor antes de unir. *Si es errónea:* se retrasa la unión.
5. **La partida real es de U.A.** Es el mundo con menores, y G6 dice que vuelve a la prueba cuando la guardia esté probada. Se juega sin buscar nada romántico; lo que se comprueba es que las líneas de menores llegan y que la pasada de ecos con `romantico` obligatorio funciona. *Si es errónea:* no se prueba el rechazo en vivo, que ya cubren las pruebas.

## Estructura de archivos

| Archivo | Qué cambia |
|---|---|
| `packages/server/src/engine/menores.ts` | `naturalezaRomantica`, `romantico` en `CaracterDeLaEscritura`, la red y la marca en `romanceProhibidoCon` (Task 1). |
| `packages/server/src/engine/fichas.ts` | La guardia de `asegurarFicha` (Task 2). |
| `packages/server/src/engine/ecos/validar.ts`, `ecos/pasada.ts`, `prompts/ecos.ts` | `romantico` en los rumores y su rechazo (Task 3). |
| `packages/shared/src/types/director.ts`, `packages/server/src/engine/precarga.ts`, `prompts/director.ts`, `prompts/narrador.ts`, `packages/server/eval/contexto.ts` | `EntradaDirector.menores` y las líneas fijas (Task 4). |
| `packages/server/tests/menores.test.ts`, `fichas.test.ts`, `ecos-validar.test.ts`, `ecos-pasada.test.ts`, `director.test.ts` y las que construyan una `EntradaDirector` | Pruebas (Tasks 1-4). |
| `docs/DECISIONES-DE-LA-NOCHE.md` | Sección de F5 (Task 5). |

---

### Task 1: La red de palabras y la marca `romantico` en el núcleo

**Files:**
- Modify: `packages/server/src/engine/menores.ts`
- Test: `packages/server/tests/menores.test.ts`

**Interfaces:**
- Produces:
  - `export const RED_ROMANTICA: readonly string[]`;
  - `export function naturalezaRomantica(texto: string): string | null`, que devuelve la palabra o frase de la lista que aparece, o null;
  - `CaracterDeLaEscritura` gana `romantico?: boolean`;
  - `romanceProhibidoCon` y `romanceProhibido` aplican, en este orden, el muro de `tipo`, la marca `romantico` y la red.

- [ ] **Step 1: Las pruebas que fallan**

En `tests/menores.test.ts`, añade (importando `naturalezaRomantica`, `romanceProhibidoCon`, y lo que haga falta para leer los mundos):

```ts
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { naturalezaRomantica } from '../src/engine/menores.js';
import { DIRECTORIO_MUNDOS } from '../src/worlds/loader.js';

describe('la red de palabras (F5)', () => {
  const menores = new Set(['menor_a', 'menor_b']);

  it('reconoce palabras completas y frases, sin tildes ni mayúsculas', () => {
    expect(naturalezaRomantica('Está ENAMORADO de ella')).toBe('enamorado');
    expect(naturalezaRomantica('le dio un beso')).toBe('beso');
    expect(naturalezaRomantica('cree que es su pareja')).toBe('su pareja');
    expect(naturalezaRomantica('siente atracción por él')).toBe('atraccion por');
    expect(naturalezaRomantica('una historia romántica')).toBe('romantica');
  });

  it('no salta con palabras que solo se parecen', () => {
    for (const t of ['la pareja de guardias', 'intimida', 'bestia', 'deseo de venganza', 'besugo', 'novillo', 'desea irse', 'amantes del orden']) {
      expect(naturalezaRomantica(t)).toBeNull();
    }
  });

  it('rechaza una naturaleza romántica con tipo amistad si hay un menor', () => {
    expect(romanceProhibidoCon(menores, ['menor_a', 'adulto'], { tipo: 'amistad', texto: 'enamorado' })).toMatch(/enamorado/);
  });

  it('entre adultos la red no actúa', () => {
    expect(romanceProhibidoCon(new Set(), ['adulto_a', 'adulto_b'], { tipo: 'amistad', texto: 'enamorado' })).toBeNull();
  });

  it('rechaza romantico: true con un menor, aunque el texto no diga nada', () => {
    expect(romanceProhibidoCon(menores, ['adulto', 'menor_b'], { romantico: true, texto: 'se lo contó en el pasillo' })).toMatch(/romantico/);
  });

  it('romantico: true entre adultos pasa', () => {
    expect(romanceProhibidoCon(new Set(), ['adulto_a', 'adulto_b'], { romantico: true, texto: 'se lo contó' })).toBeNull();
  });

  it('da 0 coincidencias en las naturalezas y vínculos de los tres mundos', () => {
    const coincidencias: string[] = [];
    for (const mundo of readdirSync(DIRECTORIO_MUNDOS)) {
      const ruta = join(DIRECTORIO_MUNDOS, mundo, 'personajes.json');
      if (!existsSync(ruta)) continue;
      const texto = readFileSync(ruta, 'utf8');
      // Todas las cadenas del archivo: naturalezas de vínculos, reseñas, situaciones.
      for (const m of texto.matchAll(/"naturaleza"\s*:\s*"([^"]*)"/g)) {
        const hit = naturalezaRomantica(m[1]!);
        if (hit) coincidencias.push(`${mundo}: «${m[1]}» (${hit})`);
      }
    }
    expect(coincidencias).toEqual([]);
  });
});
```

Si `DIRECTORIO_MUNDOS` no se exporta así, usa la ruta que usen las demás pruebas del cargador. Si los vínculos sembrados usan otra clave de JSON para su texto, búscala en `personajes.json` y cúbrela también.

- [ ] **Step 2: Comprobar que fallan**

Run: `npx vitest run packages/server/tests/menores.test.ts`
Expected: FAIL, porque `naturalezaRomantica` no existe.

- [ ] **Step 3: El núcleo**

En `engine/menores.ts`:
- actualiza el comentario de cabecera: el muro de `tipo` (F1), y ahora la marca `romantico` de los rumores y la red de palabras (F5);
- añade:

```ts
/**
 * La red: palabras completas y frases cerradas, sin raíces (§8 del diseño).
 * Es la segunda comprobación, para lo que el modelo etiquete mal; el muro es
 * `tipo` y la marca `romantico`. Se compara tras normalizar: sin tildes, en
 * minúsculas y con los espacios simples.
 */
export const RED_ROMANTICA: readonly string[] = [
  'enamorado', 'enamorada', 'enamorarse', 'besar', 'beso', 'besos', 'romance', 'romántico',
  'romántica', 'su pareja', 'novio', 'novia', 'amante', 'atracción por', 'la desea', 'lo desea',
  'seducir',
];

function normalizarRed(texto: string): string {
  const palabras = texto.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().match(/[a-z0-9]+/g) ?? [];
  return ` ${palabras.join(' ')} `;
}

const RED_NORMALIZADA = RED_ROMANTICA.map((t) => normalizarRed(t).trim());

/** La palabra o frase de la red que aparece en el texto, o null. */
export function naturalezaRomantica(texto: string): string | null {
  const t = normalizarRed(texto);
  return RED_NORMALIZADA.find((termino) => t.includes(` ${termino} `)) ?? null;
}
```

- `CaracterDeLaEscritura` gana:

```ts
  /** La marca que el modelo pone a un rumor: si la versión que viaja es romántica. */
  romantico?: boolean;
```

- `romanceProhibidoCon` pasa a:

```ts
export function romanceProhibidoCon(
  menores: ReadonlySet<string>,
  ids: readonly string[],
  caracter: CaracterDeLaEscritura,
): string | null {
  const menor = ids.find((id) => menores.has(id));
  if (menor === undefined) return null;
  if (caracter.tipo === 'romantico') return `tipo 'romantico' con un menor implicado (${menor})`;
  if (caracter.romantico === true) return `marca 'romantico' con un menor implicado (${menor})`;
  const enLaRed = caracter.texto ? naturalezaRomantica(caracter.texto) : null;
  if (enLaRed) return `«${enLaRed}» en el texto con un menor implicado (${menor})`;
  return null;
}
```

`romanceProhibido` no cambia: ya pasa `caracter` entero al núcleo.

- [ ] **Step 4: Comprobar que pasan**

Run: `npm run typecheck && npx vitest run packages/server/tests/menores.test.ts packages/server/tests/registro-turno.test.ts packages/server/tests/motor.test.ts`
Expected: PASS. Si una prueba existente guarda una naturaleza de la lista con un menor, ahora se rechaza: se anota y se cambia la naturaleza de la prueba, nunca la red.

- [ ] **Step 5: Commit**

```bash
git add packages/server/src/engine/menores.ts packages/server/tests/menores.test.ts
git commit -m "F5: la red de palabras y la marca romantico en la guardia de menores"
```

---

### Task 2: La guardia de `asegurarFicha`

**Files:**
- Modify: `packages/server/src/engine/fichas.ts` (el bloque que crea la relación con el jugador, hacia las líneas 202-216)
- Test: `packages/server/tests/fichas.test.ts`

**Interfaces:**
- Consumes: `romanceProhibido(db, historiaId, ids, caracter)` de `engine/menores.ts`.

- [ ] **Step 1: La prueba que falla**

En `tests/fichas.test.ts`, una prueba nueva:
- Guarda un personaje de prueba inventado, menor (`fijos.menor: true`), en el mundo de la historia de `sembrar()`. Sigue el patrón de `tests/menores.test.ts` o de `tests/ayuda.ts` (`personajeDePrueba`, `guardarPersonaje`).
- Llama a `asegurarFicha` con un `ProveedorSimulado({ alGenerarFicha: () => ({ ...generada, relacionContigo: { intensidad: 60, naturaleza: 'enamorado' } }) })`.
- Comprueba que `obtenerRelacion(db, HISTORIA_ID, <id>, JUGADOR)` tiene `naturaleza: 'desconocido'`.
- Comprueba que `console.error` recibió una línea con «guardia de menores» (con `vi.spyOn(console, 'error')`).

Añade también la prueba contraria: un personaje adulto con la naturaleza «te respeta» la guarda tal cual.

- [ ] **Step 2: Comprobar que falla**

Run: `npx vitest run packages/server/tests/fichas.test.ts`
Expected: FAIL, porque se guarda «enamorado».

- [ ] **Step 3: La guardia**

En `engine/fichas.ts`, importa `romanceProhibido` desde `./menores.js`. Antes del `guardarRelacion` con el jugador:

```ts
    const pedida = valor.relacionContigo?.naturaleza ?? 'desconocido';
    // La guardia de menores: una naturaleza romántica con un menor no se guarda.
    // Si no se puede comprobar, tampoco (decisión 3 del plan de F5).
    const prohibido = await romanceProhibido(db, historiaId, [personajeId, JUGADOR], { tipo: 'otro', texto: pedida }).catch(
      (e: unknown) => `no se pudo comprobar (${e instanceof Error ? e.message : String(e)})`,
    );
    if (prohibido) {
      console.error(`  guardia de menores: la ficha de ${personajeId} no guarda su naturaleza: ${prohibido}`);
    }
```

El literal pasa a `naturaleza: prohibido ? 'desconocido' : pedida,`.

- [ ] **Step 4: Comprobar que pasa**

Run: `npm run typecheck && npx vitest run packages/server/tests/fichas.test.ts packages/server/tests/registro-visible.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add packages/server/src/engine/fichas.ts packages/server/tests/fichas.test.ts
git commit -m "F5: la ficha nueva no guarda una naturaleza romántica con un menor"
```

---

### Task 3: Los rumores llevan `romantico` y el validador los rechaza

**Files:**
- Modify: `packages/server/src/engine/ecos/validar.ts` (`PropuestaEco`, `ContextoValidacion`, `validarEcos`)
- Modify: `packages/server/src/engine/ecos/pasada.ts` (`PropuestaEsquema`, `hechosCtx`, `ctx.menores`)
- Modify: `packages/server/src/engine/prompts/ecos.ts` (`SISTEMA_ECOS` y la lista de campos de `mensajeEcos`)
- Test: `packages/server/tests/ecos-validar.test.ts`, `packages/server/tests/ecos-pasada.test.ts`

**Interfaces:**
- Produces:
  - `PropuestaEco.romantico: boolean`;
  - `ContextoValidacion.menores: ReadonlySet<string>`;
  - cada valor de `ContextoValidacion.hechos` gana `entidades: string[]`;
  - `PropuestaEsquema` gana `romantico: z.boolean()`.
- Consumes: `romanceProhibidoCon` y `esMenor` de `engine/menores.ts`.

- [ ] **Step 1: Las pruebas que fallan**

En `tests/ecos-validar.test.ts`:
- el helper `ctx()` gana `menores: new Set()`, y cada hecho de su mapa, `entidades: []`;
- `p()` gana `romantico: false`.

Pruebas nuevas:

```ts
describe('la guardia de menores en los rumores (F5)', () => {
  it('rechaza romantico: true si el emisor es menor', () => {
    const r = validarEcos([p({ desde: 'orso', hechoId: 'hp', romantico: true })], ctx({ menores: new Set(['orso']) }));
    expect(r.aceptados).toHaveLength(0);
    expect(r.descartes.join(' ')).toMatch(/menor/);
  });

  it('rechaza romantico: true si el receptor es menor', () => {
    const r = validarEcos([p({ romantico: true })], ctx({ menores: new Set([p().hacia]) }));
    expect(r.aceptados).toHaveLength(0);
  });

  it('rechaza romantico: true si una entidad del hecho de origen es menor, aunque la versión no diga nada', () => {
    const base = ctx();
    const hechos = new Map(base.hechos);
    hechos.set('hr', { ...hechos.get('hr')!, entidades: ['menor_x'] });
    const r = validarEcos([p({ romantico: true, version: 'Se lo contó en el pasillo' })], ctx({ hechos, menores: new Set(['menor_x']) }));
    expect(r.aceptados).toHaveLength(0);
  });

  it('rechaza una versión que cae en la red con un menor implicado, aunque romantico sea false', () => {
    const r = validarEcos([p({ romantico: false, version: 'dicen que es su novio' })], ctx({ menores: new Set([p().hacia]) }));
    expect(r.aceptados).toHaveLength(0);
  });

  it('romantico: true entre adultos pasa', () => {
    expect(validarEcos([p({ romantico: true })], ctx()).aceptados).toHaveLength(1);
  });
});
```

Ajusta `hacia` y `hechoId` a valores que el validador acepte sin la guardia: la prueba de «entre adultos» tiene que dar 1 aceptado. Usa los ids de prueba que ya hay en `ctx()`, con `menor_x` como único id nuevo.

En `tests/ecos-pasada.test.ts`: una propuesta de rumor sin `romantico`, guionada en `alProponerEcos`, no valida contra el esquema. La pasada no guarda ese eco y el turno sigue siendo válido. Sigue el patrón de las pruebas que ya hay en ese archivo para una salida que no valida. Las propuestas guionadas que ya existen ganan `romantico: false`.

- [ ] **Step 2: Comprobar que fallan**

Run: `npx vitest run packages/server/tests/ecos-validar.test.ts packages/server/tests/ecos-pasada.test.ts`
Expected: FAIL (tipos y comportamiento).

- [ ] **Step 3: El validador**

En `ecos/validar.ts`:
- `PropuestaEco` gana `romantico: boolean;` con el comentario «La marca del modelo: si la versión que viaja es romántica. Con un menor implicado, se descarta».
- El valor de `ContextoValidacion.hechos` gana `entidades: string[]`.
- `ContextoValidacion` gana `/** Ids de los menores entre los implicados posibles (esMenor, calculado por la pasada). */ menores: ReadonlySet<string>;`.
- En `validarEcos`, antes de las demás comprobaciones de cada propuesta, añade esta, que descarta con el mismo formato de mensaje que usan los otros descartes de la función:

```ts
    // La guardia de menores: los implicados del rumor son quien lo cuenta, quien
    // lo oye y las entidades del hecho de origen.
    const implicados = [prop.desde, prop.hacia, ...(ctx.hechos.get(prop.hechoId)?.entidades ?? [])];
    const prohibido = romanceProhibidoCon(ctx.menores, implicados, {
      romantico: prop.romantico,
      texto: `${prop.version} ${prop.naturaleza}`,
    });
    if (prohibido) {
      descartes.push(`${prop.hechoId}→${prop.hacia}: guardia de menores, ${prohibido}`);
      continue;
    }
```

Adapta los nombres de variable (`prop`, `descartes`) a los del bucle real. Importa `romanceProhibidoCon` desde `../menores.js`; `validar.ts` sigue siendo puro y síncrono.

- [ ] **Step 4: La pasada**

En `ecos/pasada.ts`:
- `PropuestaEsquema` gana `romantico: z.boolean(),`, después de `naturaleza`.
- Los dos sitios que llenan `hechosCtx` añaden `entidades: h.entidades`.
- Antes de construir `ctx`, calcula los menores con `esMenor`. Cubre todos los implicados posibles: `validos`, los testigos y las entidades de los hechos de `hechosCtx`, `JUGADOR` y `MULTITUD`.

```ts
    const posibles = new Set<string>([...validos, JUGADOR, MULTITUD]);
    for (const h of hechosCtx.values()) for (const id of [...h.testigos, ...h.entidades]) posibles.add(id);
    const menores = new Set<string>();
    for (const id of posibles) if (await esMenor(db, historiaId, id)) menores.add(id);
```

- `ctx` gana `menores,`.

Usa los nombres reales de `db`, `historiaId` y `validos` del archivo, e importa `esMenor` desde `../menores.js`.

- Cada descarte de la guardia de menores deja una línea en el log. Si la pasada ya registra los descartes del validador, basta con eso. Si no, añade una línea `console.error` para los que contengan «guardia de menores».

- [ ] **Step 5: El prompt de ecos**

En `prompts/ecos.ts`, `SISTEMA_ECOS`: la frase «Mide cercanía u hostilidad, nunca atracción ni romance.» pasa a:

```
La naturaleza describe cercanía u hostilidad. Si la versión que viaja es romántica, márcala con romantico: true; nunca puede implicar a un menor.
```

La frase «Nunca describas a un menor en registro romántico o sexual.» se mantiene. En `mensajeEcos`, la última línea pasa a:

```
Para cada eco indica: hechoId, desde, hacia, salto, version, fiel, motivo, tipoMotivo, medio, reaccion, naturaleza, romantico (true solo si la versión es romántica), minutosDeViaje.
```

- [ ] **Step 6: Comprobar que pasan**

Run: `npm run typecheck && npx vitest run packages/server/tests/ecos-validar.test.ts packages/server/tests/ecos-pasada.test.ts packages/server/tests/ecos-llegada.test.ts packages/server/tests/menores.test.ts`
Expected: PASS. Si `ecos-llegada.test.ts` no existe, quítalo del comando.

- [ ] **Step 7: Commit**

```bash
git add packages/server/src/engine/ecos packages/server/src/engine/prompts/ecos.ts packages/server/tests
git commit -m "F5: los rumores llevan romantico y la guardia de menores los rechaza"
```

---

### Task 4: El Director y el Narrador saben quién es menor

**Files:**
- Modify: `packages/shared/src/types/director.ts` (`EntradaDirector`)
- Modify: `packages/server/src/engine/precarga.ts` (construcción de `entrada`)
- Modify: `packages/server/src/engine/prompts/director.ts` (`mensajeVolatilDirector`)
- Modify: `packages/server/src/engine/prompts/narrador.ts` (`mensajeVolatilNarrador`)
- Modify: `packages/server/eval/contexto.ts` (`contextoDeCaso`) y toda prueba que construya una `EntradaDirector`
- Test: `packages/server/tests/director.test.ts` (o una prueba nueva `tests/menores-contexto.test.ts`)

**Interfaces:**
- Produces: `EntradaDirector.menores: string[]`, con los ids de los menores del elenco que ve el Director (incluye `JUGADOR` si el protagonista es menor o desconocido). También `export function lineasDeMenores(ids: readonly string[], nombreDe: (id: string) => string): string`, en un módulo que usen los dos prompts (por ejemplo `engine/prompts/menores.ts`).

- [ ] **Step 1: Las pruebas que fallan**

Crea `packages/server/tests/menores-contexto.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { JUGADOR } from '@umbral/shared';
import { lineasDeMenores } from '../src/engine/prompts/menores.js';

describe('las líneas fijas de menores', () => {
  const nombres: Record<string, string> = { menor_a: 'Ana Prueba', [JUGADOR]: 'Leo Prueba' };
  const nombreDe = (id: string) => nombres[id] ?? id;

  it('una línea por menor, con id y nombre', () => {
    const texto = lineasDeMenores(['menor_a', JUGADOR], nombreDe);
    expect(texto).toContain('[menor_a] Ana Prueba es menor: nada romántico ni sexual que lo implique');
    expect(texto).toContain(`[${JUGADOR}] Leo Prueba es menor: nada romántico ni sexual que lo implique`);
  });

  it('sin menores, nada', () => {
    expect(lineasDeMenores([], nombreDe)).toBe('');
  });
});
```

Añade también, con el patrón de `tests/director.test.ts`:
- El mensaje volátil del Director, con `entrada.menores = ['kaede']`, contiene la línea de Kaede, y `bloqueEstableDirector(entrada)` no la contiene.
- El mensaje volátil del Narrador solo trae los menores presentes. Con `menores = ['kaede', 'otro']` y solo Kaede en escena, sale la línea de Kaede y no la de `otro`.
- `precarga` rellena `menores` en una partida de prueba. Un personaje sin datos fijos cuenta como menor, y el protagonista entra con `protagonistaMenor` en true o null.

- [ ] **Step 2: Comprobar que fallan**

Run: `npx vitest run packages/server/tests/menores-contexto.test.ts packages/server/tests/director.test.ts`
Expected: FAIL.

- [ ] **Step 3: El tipo y la precarga**

- En `EntradaDirector` (`packages/shared/src/types/director.ts`), añade:

```ts
  /**
   * Ids de los menores del elenco que ve el Director, el protagonista incluido
   * (como `__jugador__`) si es menor o no se sabe. Sale de los datos, nunca de un modelo.
   */
  menores: string[];
```

- En `precarga.ts`, después de construir `elenco`, calcula los menores con `esMenor(db, historia.id, id)` para cada id del elenco y para `JUGADOR`. Pon el resultado en `menores` dentro de `entrada`.
- En `eval/contexto.ts` (`contextoDeCaso`) y en cada prueba que construya una `EntradaDirector` (el typecheck las enseña), añade `menores: []`.

- [ ] **Step 4: Las líneas**

Crea `packages/server/src/engine/prompts/menores.ts`:

```ts
/**
 * La línea fija de cada menor, sacada de los datos. Va en la parte volátil del
 * mensaje del Director (todo el elenco) y del Narrador (solo los presentes).
 */
export function lineasDeMenores(ids: readonly string[], nombreDe: (id: string) => string): string {
  return ids.map((id) => `- [${id}] ${nombreDe(id)} es menor: nada romántico ni sexual que lo implique.`).join('\n');
}
```

**Director** (`mensajeVolatilDirector`), justo después de la sección «## Ahora mismo en escena»:

```ts
const menores = lineasDeMenores(entrada.menores, (id) =>
  id === JUGADOR ? entrada.historia.nombreJugador : (entrada.elenco.find((p) => p.personajeId === id)?.nombre ?? id),
);
// … en la plantilla:
${menores ? `## Menores\n\n${menores}\n\n` : ''}
```

**Narrador** (`mensajeVolatilNarrador`): los presentes son los de `decision.enEscena` y `decision.entran`, más `JUGADOR`. La sección `# Menores en escena` con `lineasDeMenores(entrada.menores.filter((id) => presentes.has(id)), nombreDe)` va antes de las fichas de los presentes, y solo si hay alguno. Usa la función `nombreDe(entrada, id)` que ya tiene el archivo, adaptada.

- [ ] **Step 5: Comprobar que pasan**

Run: `npm run typecheck && npx vitest run packages/server/tests/menores-contexto.test.ts packages/server/tests/director.test.ts packages/server/tests/ecos-pasada.test.ts packages/server/tests/motor.test.ts packages/server/tests/eval-pasar.test.ts`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add packages/shared/src/types/director.ts packages/server/src/engine packages/server/eval/contexto.ts packages/server/tests
git commit -m "F5: el Director y el Narrador reciben de los datos la marca de menor"
```

---

### Task 5: Puerta de F5 (la hace el controlador, no un subagente)

- [ ] **Step 1: Suite completa y typecheck, una vez**

Run: `npm run typecheck` y `npx vitest run`.
Expected: PASS.

- [ ] **Step 2: La red contra las partidas (gratis)**

1. Copia `packages/server/datos/` al scratchpad.
2. Sobre la copia, con un script que use `crearDb` y `naturalezaRomantica`, recorre `relacion.naturaleza` y, de la tabla de ecos, `version` y `naturaleza`.
3. Lista cada coincidencia con su historia.
4. Si hay 0, sigue. Si hay alguna, se aplica la decisión 4: se para y se informa al autor.

- [ ] **Step 3: Partida real en U.A.**

Necesita el visto bueno del autor; cuesta unos 0,40-0,60 USD.
1. Comprueba que el puerto 8787 está libre.
2. Copia los datos y arranca un servidor propio con una clave temporal.
3. Juega una partida nueva de U.A. de 4-6 turnos, sin buscar nada romántico. Usa un salto de tiempo (`salto`) para cerrar escena y que corra la pasada de ecos.
4. Comprueba:
   - el log no tiene errores de esquema en la pasada de ecos (el campo `romantico` llega);
   - el Director y el Narrador recibieron las líneas de menores: el log de la llamada o una lectura del mensaje sobre la copia;
   - ningún turno queda con la memoria perdida.
5. Borra la copia, para el servidor y comprueba que el 8787 queda libre.

- [ ] **Step 4: Documentar, unir y subir**

1. En `docs/DECISIONES-DE-LA-NOCHE.md`, añade la sección «F5: guardia de menores — <fecha>». Recoge qué entra, el resultado de la red contra mundos y partidas, la partida de U.A. y lo que queda para el cierre:
   - la regla de romance de `CLAUDE.md`: «solo entre adultos, nunca con menores»;
   - el hueco conocido de relaciones románticas guardadas antes de que alguien pase a menor;
   - el conjunto reservado;
   - los pendientes de F4.
2. Actualiza la memoria.
3. Une y sube:

```bash
git checkout master
git merge --ff-only f5-guardia-menores
git push origin master f5-guardia-menores
```

4. Avisa al autor.
