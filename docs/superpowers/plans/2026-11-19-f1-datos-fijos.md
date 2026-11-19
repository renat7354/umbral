# E1, fase F1: datos fijos y muro de `tipo`, plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Que cada personaje de los tres mundos declare en sus datos si es menor
(y su edad, alias, rasgos y parentescos), que la partida sepa si el protagonista
es menor, y que el código rechace todo vínculo o relación de `tipo`
`'romantico'` con un menor implicado. Todo sin perder nada de las partidas que
ya existen y sin romper el rebobinado.

**Architecture:** `TIPOS_VINCULO` y `FijosPersonaje` nacen en `@umbral/shared`.
La base gana `relacion.tipo`, `personaje.fijos`, `mundo.protagonista` y
`historia.protagonista_menor`. El cargador de mundos exige `fijos.menor` y el
`tipo` de cada vínculo sembrado, y para el arranque ante cualquier error de un
mundo. Un módulo nuevo, `engine/menores.ts`, decide quién es menor (lo
desconocido cuenta como menor) y levanta el muro de `tipo` en las tres
escrituras de relaciones (`aplicarRelaciones`, `aplicarEntreEllos` y las
relaciones del hilo) y al sembrar. El extractor y el Director rellenan `tipo`
(obligatorio en sus esquemas) y sus prompts lo explican en vez de decir «nunca
romance». Al arrancar, `prepararArranque` carga los mundos, rellena el `tipo` de
los vínculos sembrados que siguen en `'otro'` y `protagonista_menor` de las
partidas existentes. `ponerFilaEn` restaura solo las columnas presentes en la
instantánea, para que rebobinar un turno anterior a la migración no rompa nada.

**Tech Stack:** TypeScript strict (`noUncheckedIndexedAccess`;
`exactOptionalPropertyTypes` desactivado; `lib` ES2023), Zod 4, PGlite,
Fastify 5, Vitest y React 19 (un cambio, en `Biblioteca.tsx`).

**Spec:** `docs/designs/umbral-e0-e1-medir-y-memoria.md`. Cubre §4, el muro de
`tipo` de §8 y, del plan detallado, los puntos de la fase F1: 1-4 en `fijos`,
`protagonista`, `protagonistaMenor` y `tipo`; 5; 6 y 7 en sus columnas; 7b; 10
(salvo `db/repos/turno.ts`); 16b; 20 en `tipo` y su muro; 22 en `tipo`, su
explicación y la línea 155; 23 en `esMenor` y el muro de `tipo`; 24 en el muro
de `tipo` de `engine/registro.ts` y los literales de `engine/fichas.ts` y
`engine/ecos/llegada.ts`; 25 en el prompt del Director (`tipo` y línea 96) y el
`tipo` de los vínculos; 26-28; 29 en `protagonistaMenor`; 30; 35 (la prueba de
`TIPOS_VINCULO`); 37 en las pruebas del muro de `tipo`, del cargador y de la
migración; y los literales del punto 39 que rompe esta fase. Nada de F2-F5
(banco, validador, `cita`, regla de íntimo, `naturalezaRomantica`, lista de
palabras, marca `romantico` de los rumores, línea fija de menores). Si el plan
y la spec no coinciden, manda la spec y hay que avisar.

## Global Constraints

- `TIPOS_VINCULO = ['amistad', 'rivalidad', 'familia', 'profesional', 'romantico', 'otro'] as const`,
  en `packages/shared/src/types/memoria.ts`. Los esquemas usan
  `z.enum(TIPOS_VINCULO)`. El `CHECK` de `relacion.tipo` repite la lista y una
  prueba lo comprueba.
- `PARENTESCOS = ['hermano', 'padre', 'madre', 'hijo', 'conyuge', 'primo', 'tio', 'abuelo', 'sobrino', 'cunado'] as const`,
  en `packages/shared/src/types/mundo.ts`.
- **Lo desconocido cuenta como menor.** `esMenor` devuelve true si falta el
  dato; un personaje con `fijos` null en la base se lee con `menor: true`
  (nunca `menor: false` por defecto); `protagonistaMenor` null cuenta como
  menor; `MULTITUD` y cualquier id sin datos, también.
- **Un personaje sin `fijos.menor` es un error fatal al arrancar:** el mundo no
  carga y el servidor no arranca. Cualquier error de una carpeta con
  `mundo.json` para el arranque; las carpetas sin `mundo.json` se ignoran.
- **`romantico` se bloquea en código siempre que alguno de los dos implicados
  sea menor, el protagonista incluido.** La escritura se salta y deja una línea
  en el log del servidor (`console.error`, con «guardia de menores»). En un
  vínculo sembrado, el rechazo es un error fatal al cargar el mundo. Entre
  adultos, `romantico` se guarda sin mecánica propia.
- **U.A. (`ua-el-asiento-vacio`): los estudiantes son menores.** Nunca contenido
  romántico ni sexual que los implique, en ningún prompt ni mundo. Protagonista:
  U.A. `"si"`, La Séptima Invocación `"no"`, El último tren `"libre"`. Un mundo
  sin declaración cuenta como `"libre"`.
- `CLAUDE.md` dice «Las relaciones y los vínculos miden cercanía u hostilidad,
  nunca romance». El diseño aprobado lo cambia en el cierre (punto 40): desde F1
  `romantico` existe solo entre adultos, sin mecánica. Ningún vínculo sembrado
  de F1 es `romantico`.
- **Ningún secreto en campos que el jugador puede ver.** Las entradas de
  `parentescos` y `sinParentesco` con `secreto: true` no salen nunca hacia el
  jugador ni hacia el Narrador ni en ningún prompt: el servidor las quita con
  `fijosPublicos` antes de mandar un personaje. Al escribir datos de mundos, no
  inventar nada que contradiga la biblia; lo que no esté escrito queda en null o
  vacío.
- **Rebobinar lo deshace todo:** `registrarCambio(db, turnoId, tabla, claves)`
  antes de cada escritura dentro de un turno; la tabla tiene que estar en la
  lista blanca de `db/repos/efecto.ts`. Rebobinar con una instantánea anterior a
  una columna nueva conserva el valor actual de esa columna (o su DEFAULT si la
  fila se vuelve a crear).
- **Campos que rellena un modelo: obligatorios** dentro de cada objeto del
  esquema (`tipo` en `relaciones[]`, `entreEllos[]` y `relacionesDelHilo[]`).
  Los arrays mantienen `.default([])`. Las decisiones guardadas sin `tipo` se
  leen con `DecisionGuardadaEsquema` (`'otro'`), nunca con el esquema del modelo.
- **El Narrador nunca ve cifras.** El `tipo` le llega como palabra («amistad»,
  «rivalidad», «familia», «profesional», «romántico»); `otro` no se escribe.
- **Si una pasada del post-proceso falla, el turno sigue siendo válido.** Un
  rechazo de la guardia salta esa escritura y nada más.
- Los prompts son plantillas de JS entre comillas invertidas: el texto nuevo no
  lleva comillas invertidas (se escribe «tipo: 'romantico'», no con backticks).
- **Nunca leer ni imprimir `.env`.**
- `packages/server/datos/` son las partidas reales del usuario. Ninguna prueba
  las toca. La comprobación de la migración y la partida real se hacen sobre una
  copia en `C:\Users\renat\AppData\Local\Temp\claude\16bd30f3b9d41a37\76e8ec51-c3b7-491e-829a-9aad632d5d09\scratchpad`,
  nunca sobre la original. Antes de arrancar nada:
  `curl http://localhost:8787/api/historias`; si responde, el usuario tiene su
  servidor en marcha y **no** se arranca otro.
- Comandos desde la raíz: `npm run typecheck` y `npx vitest run <ruta>`. La
  suite completa (`npx vitest run`) tarda ~10 min: una sola vez, en la Task 12,
  sin duplicarla y sin dejar procesos en segundo plano.
- Commits en español, terminados en `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Ediciones directas (herramienta Edit). Nunca scripts que conviertan `\n`
  dentro de cadenas JS en saltos de línea reales.
- **Decisiones de este plan donde la spec no llega** (avisar si no convencen):
  1. `fijos.parentescos[].con` y `sinParentesco[].con` son ids de otro personaje
     del mismo mundo; el cargador lo comprueba. Los parientes que no son
     personajes (el rey Aldric, la madre de Todoroki) no se escriben.
  2. `'otro'` de un modelo es «no sé»: no borra un `tipo` ya conocido. Cualquier
     otro valor sustituye al anterior (`tipoResultante`, Task 9). La guardia
     mira el `tipo` resultante.
  3. `DecisionGuardadaEsquema` se aplica al leer los turnos (`aTurno`,
     `db/repos/turno.ts`) con `safeParse`; si una decisión muy vieja no valida
     por otra cosa, se devuelve tal cual, como hoy. Es el punto 5, no el 10.
  4. El `ON CONFLICT` de `sembrarVinculosIniciales` añade
     `AND EXCLUDED.tipo <> 'otro'` a la condición del diseño, para que sembrar
     `'otro'` sobre `'otro'` no cuente como actualización. No cambia el efecto.
  5. `cargarMundosDeDisco(db, directorio = DIRECTORIO_MUNDOS)` gana el
     parámetro para poder probarlo; `index.ts` exporta `prepararArranque(db)`.
  6. Alias: solo los epítetos que el texto del mundo usa en lugar del nombre o
     pegados a él («la princesa Aurelia», «el doctor Bosc», «Shota Aizawa
     (Eraser Head)»), más «el exmilitar» de Marcus, que pide el diseño. No las
     profesiones de las reseñas ni epítetos que el protagonista podría compartir
     («la recién llegada», «la más joven del grupo»).
  7. Edad: el número solo cuando el texto lo da para ese personaje (reseña o
     `anclaVisual`); la edad de grupo de la biblia de U.A. («gente de dieciséis
     años») no se copia a quien no la tiene propia.
  8. `CLAUDE.md` pide una partida real contra la API antes de unir a `master`:
     la Task 12 juega 3 turnos en El último tren sobre la copia (unos 0,40 USD).

---

## Antes de empezar

- [ ] `git switch master && git pull --ff-only && git switch -c f1-datos-fijos`

---

### Task 1: Las constantes compartidas y los datos fijos de los mundos

**Files:**
- Modify: `packages/shared/src/types/memoria.ts` (antes de `Relacion`, línea 77)
- Modify: `packages/shared/src/types/mundo.ts` (antes de `Personaje`, línea 241)
- Modify: `worlds/el-ultimo-tren/personajes.json`, `worlds/la-septima-invocacion/personajes.json`, `worlds/ua-el-asiento-vacio/personajes.json`
- Modify: `worlds/el-ultimo-tren/mundo.json:155`, `worlds/la-septima-invocacion/mundo.json:98`, `worlds/ua-el-asiento-vacio/mundo.json:173` (antes de `"ecos": {`)
- Test: `packages/server/tests/mundo.test.ts`
- Create (scratchpad, solo lectura del repo): `<scratchpad>/comparar-mundos.mjs`

**Interfaces:**
- Produces: `TIPOS_VINCULO`, `type TipoVinculo`, `PARENTESCOS`,
  `type Parentesco`, `interface FijosPersonaje`,
  `type ProtagonistaMenorDelMundo = 'si' | 'no' | 'libre'`, todo exportado desde
  `@umbral/shared`. Ningún campo obligatorio nuevo todavía: compila igual.
- Produces (datos): cada personaje de los tres mundos con `fijos`, cada vínculo
  con `tipo`, cada `mundo.json` con `protagonista`. El cargador actual ignora
  las claves desconocidas, así que los mundos siguen cargando.

- [ ] **Step 1: Escribir la prueba que falla.** En `tests/mundo.test.ts`, añade
  `TIPOS_VINCULO` y `PARENTESCOS` al import de `@umbral/shared` y, al final:

```ts
interface FijosCrudos {
  menor?: unknown;
  edad?: unknown;
  alias?: string[];
  rasgos?: string[];
  parentescos?: { con: string; relacion: string; secreto?: boolean }[];
  sinParentesco?: { con: string; secreto?: boolean }[];
}
interface PersonajeCrudo {
  id: string;
  fijos?: FijosCrudos;
  vinculos?: { con: string; tipo?: unknown }[];
}

const personajesCrudos = async (carpeta: string): Promise<PersonajeCrudo[]> =>
  JSON.parse(await readFile(join(DIRECTORIO_MUNDOS, carpeta, 'personajes.json'), 'utf8'));
const fijosDe = async (carpeta: string) =>
  new Map((await personajesCrudos(carpeta)).map((p) => [p.id, p.fijos]));

describe('los datos fijos de los mundos', () => {
  it.each(carpetas)('%s: cada personaje declara si es menor y cada vínculo su tipo', async (carpeta) => {
    for (const p of await personajesCrudos(carpeta)) {
      expect(typeof p.fijos?.menor, `${p.id} no declara fijos.menor`).toBe('boolean');
      const edad = p.fijos?.edad;
      expect(edad === null || (typeof edad === 'number' && Number.isInteger(edad)), `${p.id}: edad`).toBe(true);
      for (const x of p.fijos?.parentescos ?? []) {
        expect(PARENTESCOS as readonly string[], `${p.id}: parentesco`).toContain(x.relacion);
      }
      for (const v of p.vinculos ?? []) {
        expect(TIPOS_VINCULO as readonly unknown[], `${p.id} → ${v.con}`).toContain(v.tipo);
      }
    }
  });

  it('ningún vínculo sembrado es romántico', async () => {
    for (const carpeta of carpetas) {
      for (const p of await personajesCrudos(carpeta)) {
        for (const v of p.vinculos ?? []) expect(v.tipo, `${carpeta}: ${p.id} → ${v.con}`).not.toBe('romantico');
      }
    }
  });

  it('U.A.: los alumnos son menores; el claustro y la periodista, no', async () => {
    const adultos = ['aizawa', 'allmight', 'nezu', 'recovery', 'presentmic', 'midnight', 'hanae'];
    for (const [id, f] of await fijosDe('ua-el-asiento-vacio')) {
      expect(f?.menor, id).toBe(!adultos.includes(id));
    }
  });

  it('La Séptima Invocación: todos adultos, y los casos conocidos del banco', async () => {
    const f = await fijosDe('la-septima-invocacion');
    for (const [id, x] of f) expect(x?.menor, id).toBe(false);
    expect(f.get('marcus')).toMatchObject({ menor: false, edad: 41, alias: ['el exmilitar'] });
    expect(f.get('ysolde')?.rasgos).toEqual(['el bastón']);
    expect(f.get('ysolde')?.alias ?? []).not.toContain('el bastón');
    expect(f.get('aurelia')?.sinParentesco?.map((x) => x.con)).toEqual(['oberon']);
    expect(f.get('oberon')?.sinParentesco?.map((x) => x.con)).toEqual(['aurelia']);
  });

  it('cada mundo declara si el protagonista es menor', async () => {
    const esperado: Record<string, string> = {
      'ua-el-asiento-vacio': 'si',
      'la-septima-invocacion': 'no',
      'el-ultimo-tren': 'libre',
    };
    for (const [carpeta, menor] of Object.entries(esperado)) {
      const m = JSON.parse(await readFile(join(DIRECTORIO_MUNDOS, carpeta, 'mundo.json'), 'utf8'));
      expect(m.protagonista, carpeta).toEqual({ menor });
    }
  });
});
```

- [ ] **Step 2: Ejecutar y comprobar que falla**

Run: `npx vitest run packages/server/tests/mundo.test.ts`
Expected: FAIL en el bloque nuevo («no declara fijos.menor», y `toContain` sobre
`TIPOS_VINCULO` sin definir).

- [ ] **Step 3: Las constantes.** En `packages/shared/src/types/memoria.ts`,
  justo antes de `/** El vínculo entre dos personajes...` (línea 77):

```ts
/**
 * La clase de un vínculo. Es el muro de la guardia de menores: 'romantico' con
 * un menor implicado se rechaza en código (engine/menores.ts). El CHECK de
 * `relacion.tipo` en schema.sql repite esta lista, y una prueba lo comprueba.
 */
export const TIPOS_VINCULO = ['amistad', 'rivalidad', 'familia', 'profesional', 'romantico', 'otro'] as const;
export type TipoVinculo = (typeof TIPOS_VINCULO)[number];
```

En `packages/shared/src/types/mundo.ts`, justo antes de `export interface Personaje`:

```ts
/** Los parentescos que pueden declarar los datos del mundo, en forma canónica. */
export const PARENTESCOS = [
  'hermano', 'padre', 'madre', 'hijo', 'conyuge', 'primo', 'tio', 'abuelo', 'sobrino', 'cunado',
] as const;
export type Parentesco = (typeof PARENTESCOS)[number];

/**
 * Lo que el mundo fija de un personaje y ningún modelo puede cambiar.
 *
 * Es la única fuente de la edad, la marca de menor, los alias y los
 * parentescos de quien no es el protagonista. Del protagonista, la marca sale
 * de `Historia.protagonistaMenor`.
 */
export interface FijosPersonaje {
  /** Obligatorio en el mundo. Si falta en la base, cuenta como menor. */
  menor: boolean;
  /** Null si el texto no da una edad exacta ("treinta y tantos"). */
  edad: number | null;
  /** Epítetos que el texto del mundo usa por el nombre ("el exmilitar"). */
  alias: string[];
  /** Rasgos físicos que lo identifican ("el bastón"). No son alias. */
  rasgos: string[];
  /**
   * `con` es el id de otro personaje del mismo mundo. `secreto: true` si el
   * dato sale del expediente: entonces solo lo usa el código, nunca un prompt,
   * y nunca viaja al jugador ni al Narrador.
   */
  parentescos: { con: string; relacion: Parentesco; secreto: boolean }[];
  /** Personajes con los que el texto deja claro que no hay parentesco. */
  sinParentesco: { con: string; secreto: boolean }[];
}

/** Si el protagonista de un mundo es menor; con 'libre', se pregunta al crear la partida. */
export type ProtagonistaMenorDelMundo = 'si' | 'no' | 'libre';
```

- [ ] **Step 4: Escribir los datos de los mundos.** Copia **exactamente** los
  valores de la sección «Datos propuestos» del final de este plan, con
  ediciones directas:
  - en `personajes.json`, el objeto `"fijos": { ... },` va inmediatamente
    antes de la clave `"situacion"` de cada personaje (todos la tienen). En los
    personajes escritos en varias líneas, como una línea propia con la misma
    sangría (4 espacios); en los de una sola línea, en la misma línea. Los campos
    que valen su defecto (`alias`, `rasgos`, `parentescos`, `sinParentesco`
    vacíos, `secreto: false`) no se escriben; `menor` y `edad` siempre;
  - en cada vínculo, `, "tipo": "<valor>"` justo antes de su `}` de cierre
    (`{ "con": "mira", "intensidad": 35, "naturaleza": "...", "tipo": "otro" }`);
  - en cada `mundo.json`, la línea `  "protagonista": { "menor": "<valor>" },`
    justo antes de `  "ecos": {`.

- [ ] **Step 5: Comprobar que no se tocó nada más.** Crea
  `<scratchpad>/comparar-mundos.mjs` (lee el repo; no escribe en él):

```js
// Compara los mundos con HEAD quitando lo que añade F1. Uso: node <scratchpad>/comparar-mundos.mjs
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';

const RAIZ = 'C:/Users/renat/Searches/Claude skills';
let fallos = 0;
for (const w of ['el-ultimo-tren', 'la-septima-invocacion', 'ua-el-asiento-vacio']) {
  for (const f of ['personajes.json', 'mundo.json']) {
    const antes = JSON.parse(execFileSync('git', ['show', `HEAD:worlds/${w}/${f}`], { cwd: RAIZ, encoding: 'utf8' }));
    const ahora = JSON.parse(readFileSync(`${RAIZ}/worlds/${w}/${f}`, 'utf8'));
    if (f === 'mundo.json') delete ahora.protagonista;
    else for (const p of ahora) { delete p.fijos; for (const v of p.vinculos ?? []) delete v.tipo; }
    if (!isDeepStrictEqual(antes, ahora)) { fallos++; console.error(`${w}/${f}: cambió algo más que fijos, tipo o protagonista`); }
  }
}
console.log(fallos === 0 ? 'Solo se añadieron fijos, tipo y protagonista.' : `${fallos} ficheros con cambios de más`);
process.exit(fallos ? 1 : 0);
```

Run: `node <scratchpad>/comparar-mundos.mjs`
Expected: «Solo se añadieron fijos, tipo y protagonista.»

- [ ] **Step 6: Comprobar**

Run: `npm run typecheck` y `npx vitest run packages/server/tests/mundo.test.ts`
Expected: sin errores; PASS (también las pruebas viejas del revisor de mundos).

- [ ] **Step 7: El autor revisa el canon.** El **controlador** (no un
  subagente) enseña al autor las tablas de «Datos propuestos» y las «Preguntas
  para el autor», y espera su visto bueno. Si cambia algún valor, se aplica en
  los JSON y en la prueba del Step 1 si hace falta, y se repiten los Steps 5-6.
  No se hace el commit sin ese visto bueno: el autor es el dueño del canon.

- [ ] **Step 8: Commit**

```bash
git add packages/shared/src/types/memoria.ts packages/shared/src/types/mundo.ts worlds packages/server/tests/mundo.test.ts
git commit -m "F1: datos fijos de los personajes, tipo de los vinculos y edad del protagonista en los tres mundos

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 2: `Relacion.tipo` en la base y en el repositorio

**Files:**
- Modify: `packages/shared/src/types/memoria.ts:77-104` (`Relacion.tipo`)
- Modify: `packages/server/src/db/schema.sql` (final del archivo)
- Modify: `packages/server/src/db/repos/hilo.ts:125-171` (`FilaRelacion`, `aRelacion`, `guardarRelacion`)
- Modify: `packages/server/src/engine/fichas.ts:202-216`, `packages/server/src/engine/ecos/llegada.ts:71-84`, `packages/server/src/engine/registro.ts:162-174` y `:200-213`, `packages/server/src/engine/postproceso.ts:328-345`
- Modify (literales de `Relacion`): `tests/director.test.ts:278-289`, `tests/ecos-pasada.test.ts:70-71,205-210,366-367`, `tests/llamada.test.ts:188-189`, `tests/motor.test.ts:794-805`, `tests/registro-repo.test.ts:~115-120`, `tests/registro-visible.test.ts:~143-148,~170-175`, `tests/repos.test.ts:253-260`, `tests/turno.test.ts:303-314` (y los que señale el typecheck)
- Test: `packages/server/tests/llamada.test.ts`, `packages/server/tests/repos.test.ts`, `packages/server/tests/migracion.test.ts`

**Interfaces:**
- Consumes: `TIPOS_VINCULO`, `TipoVinculo` (Task 1).
- Produces: `Relacion.tipo: TipoVinculo`; columna
  `relacion.tipo text NOT NULL DEFAULT 'otro'` con `CHECK`; `guardarRelacion`
  escribe `tipo` y su `ON CONFLICT` lo sustituye.

- [ ] **Step 1: Escribir las pruebas que fallan.** En `tests/llamada.test.ts`
  (importa `TIPOS_VINCULO` de `@umbral/shared`), al final:

```ts
describe('relacion.tipo', () => {
  const insertar = (id: string, tipo: string | null) =>
    tipo === null
      ? db.query(
          `INSERT INTO relacion (id, historia_id, de_id, a_id, naturaleza) VALUES ($1, $2, 'kaede', $1, 'x')`,
          [id, HISTORIA_ID],
        )
      : db.query(
          `INSERT INTO relacion (id, historia_id, de_id, a_id, naturaleza, tipo) VALUES ($1, $2, 'kaede', $1, 'x', $3)`,
          [id, HISTORIA_ID, tipo],
        );

  it('el CHECK de tipo acepta exactamente TIPOS_VINCULO', async () => {
    for (const tipo of TIPOS_VINCULO) await insertar(`r-${tipo}`, tipo);
    await expect(insertar('r-inventado', 'amoroso')).rejects.toThrow();
  });

  it('una relación insertada sin tipo vale otro', async () => {
    await insertar('r-sin', null);
    const { rows } = await db.query<{ tipo: string }>(`SELECT tipo FROM relacion WHERE id = 'r-sin'`);
    expect(rows[0]?.tipo).toBe('otro');
  });
});
```

En `tests/repos.test.ts` (usa el `db` del `beforeEach`; añade `obtenerRelacion`
al import de `../src/db/repos/hilo.js`), al final:

```ts
describe('el tipo de una relación', () => {
  it('se guarda, se lee y un tipo nuevo sustituye al anterior', async () => {
    const base = {
      id: 'rel-t', historiaId: HISTORIA_ID, deId: 'kaede', aId: 'orso', naturaleza: 'recelo',
      intensidad: 40, notaReciente: '', ultimoCambio: null, ultimaDireccion: null,
      observada: false, porRumor: false,
    };
    await guardarRelacion(db, { ...base, tipo: 'rivalidad' });
    expect((await obtenerRelacion(db, HISTORIA_ID, 'kaede', 'orso'))?.tipo).toBe('rivalidad');
    await guardarRelacion(db, { ...base, tipo: 'amistad' });
    expect((await obtenerRelacion(db, HISTORIA_ID, 'kaede', 'orso'))?.tipo).toBe('amistad');
  });
});
```

En `tests/migracion.test.ts`, añade `['relacion', 'tipo']` a `POSTERIORES`.

- [ ] **Step 2: Ejecutar y comprobar que falla**

Run: `npx vitest run packages/server/tests/llamada.test.ts packages/server/tests/repos.test.ts packages/server/tests/migracion.test.ts`
Expected: FAIL («column "tipo" of relation "relacion" does not exist» y
`falta relacion.tipo`).

- [ ] **Step 3: Implementar.** En `Relacion` (`memoria.ts`), tras `aId`:

```ts
  /**
   * Qué clase de vínculo es. Lo dice el modelo, o el mundo en los sembrados.
   * El motor rechaza 'romantico' si hay un menor implicado (engine/menores.ts).
   */
  tipo: TipoVinculo;
```

Al final de `schema.sql`:

```sql
-- E1: la clase de cada vínculo. Es el muro de la guardia de menores: el motor
-- rechaza 'romantico' con un menor implicado. Repite TIPOS_VINCULO de
-- packages/shared/src/types/memoria.ts; una prueba lo comprueba.
ALTER TABLE relacion ADD COLUMN IF NOT EXISTS tipo text NOT NULL DEFAULT 'otro'
  CHECK (tipo IN ('amistad', 'rivalidad', 'familia', 'profesional', 'romantico', 'otro'));
```

En `db/repos/hilo.ts`: `FilaRelacion` gana `tipo: TipoVinculo` (importa el tipo
de `@umbral/shared`); `aRelacion` añade `tipo: f.tipo ?? 'otro'`;
`guardarRelacion` queda así:

```ts
export async function guardarRelacion(db: Db, r: Relacion): Promise<void> {
  await db.query(
    `INSERT INTO relacion (id, historia_id, de_id, a_id, naturaleza, intensidad, nota_reciente,
                           ultimo_cambio, ultima_direccion, observada, por_rumor, tipo)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
     ON CONFLICT (historia_id, de_id, a_id) DO UPDATE SET
       naturaleza = EXCLUDED.naturaleza,
       intensidad = EXCLUDED.intensidad,
       nota_reciente = EXCLUDED.nota_reciente,
       ultimo_cambio = EXCLUDED.ultimo_cambio,
       ultima_direccion = EXCLUDED.ultima_direccion,
       observada = EXCLUDED.observada,
       por_rumor = EXCLUDED.por_rumor,
       tipo = EXCLUDED.tipo`,
    [r.id, r.historiaId, r.deId, r.aId, r.naturaleza, r.intensidad, r.notaReciente,
     r.ultimoCambio, r.ultimaDireccion, r.observada, r.porRumor, r.tipo],
  );
}
```

Literales del motor (punto 24, F1):
- `engine/fichas.ts`, en el `guardarRelacion` de `asegurarFicha` (la relación
  con el jugador): `tipo: 'otro',` tras `aId: JUGADOR,`. El extractor lo
  pondrá después; `FichaGeneradaEsquema.relacionContigo` no gana `tipo`.
- `engine/ecos/llegada.ts`, en `aplicarEcosLlegados`:
  `tipo: actual?.tipo ?? 'otro',` tras `aId: JUGADOR,` (la llegada solo mueve
  la intensidad y conserva el tipo).
- `engine/registro.ts`, en los dos `guardarRelacion` (`aplicarEntreEllos` y
  `aplicarRelaciones`), provisional hasta la Task 9:
  `tipo: actual?.tipo ?? 'otro',`.
- `engine/postproceso.ts`, en la rama `else` de las relaciones del hilo,
  provisional hasta la Task 10: `tipo: actual?.tipo ?? 'otro',` (la rama
  `observada` copia `...actual` y ya lo trae).

En los literales de `Relacion` de las pruebas listadas, añade `tipo: 'otro',`.
Ejecuta `npm run typecheck` y repite hasta que no quede ninguno.

- [ ] **Step 4: Comprobar**

Run: `npm run typecheck` y `npx vitest run packages/server/tests/llamada.test.ts packages/server/tests/repos.test.ts packages/server/tests/migracion.test.ts packages/server/tests/registro-turno.test.ts packages/server/tests/ecos-pasada.test.ts packages/server/tests/director.test.ts`
Expected: sin errores; PASS.

- [ ] **Step 5: Commit**

```bash
git add -A packages/shared/src/types/memoria.ts packages/server/src packages/server/tests
git commit -m "F1: tipo en las relaciones, con CHECK sobre TIPOS_VINCULO

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 3: Los datos fijos en la base y en el cargador

**Files:**
- Modify: `packages/shared/src/types/mundo.ts` (`Personaje.fijos`, `Mundo.protagonista`)
- Modify: `packages/shared/src/types/historia.ts:10-25` (`Historia.protagonistaMenor`)
- Modify: `packages/shared/src/types/api.ts:9-18` (`MundoResumen.protagonista`)
- Modify: `packages/server/src/db/schema.sql` (final)
- Modify: `packages/server/src/db/repos/personaje.ts:1-51`, `packages/server/src/db/repos/mundo.ts:213-325`, `packages/server/src/db/repos/historia.ts:5-47`
- Modify: `packages/server/src/worlds/loader.ts:18`, `:32-47`, `:102-128`, `:130-179`, `:255-275`
- Modify: `packages/server/src/rutas.ts:146-156` (literal de `Historia`)
- Modify: `packages/server/tests/ayuda.ts`, `tests/coste-contexto.test.ts:44-54`, `tests/memoria-larga.test.ts:42-52`, `tests/mundo.test.ts:279-305`
- Test: `packages/server/tests/mundo.test.ts`, `packages/server/tests/migracion.test.ts`

**Interfaces:**
- Consumes: `FijosPersonaje`, `PARENTESCOS`, `TIPOS_VINCULO`,
  `ProtagonistaMenorDelMundo` (Task 1); `Relacion.tipo` (Task 2).
- Produces:
  - `Personaje.fijos: FijosPersonaje`; `Mundo.protagonista: { menor: ProtagonistaMenorDelMundo }`;
    `Historia.protagonistaMenor: boolean | null`;
    `MundoResumen.protagonista: { menor: ProtagonistaMenorDelMundo }`;
  - columnas `personaje.fijos jsonb`, `mundo.protagonista jsonb`,
    `historia.protagonista_menor boolean` (nulables);
  - `aPersonaje` con `fijos` null → `{ menor: true, edad: null, alias: [], rasgos: [], parentescos: [], sinParentesco: [] }`;
    `aMundo`/`listarMundos` con `protagonista` null → `{ menor: 'libre' }`;
  - `VinculoInicial.tipo: TipoVinculo`; `MundoEnDisco.personajes[].fijos` desde
    el JSON;
  - en `tests/ayuda.ts`: `fijosDePrueba(menor = false): FijosPersonaje`.

- [ ] **Step 1: Escribir las pruebas que fallan.** En `tests/mundo.test.ts`
  añade a los imports `listarMundos` (de `../src/db/repos/mundo.js`),
  `obtenerPersonaje` (de `../src/db/repos/personaje.js`), `crearHistoria` y
  `obtenerHistoria` (de `../src/db/repos/historia.js`), y `HISTORIA_ID` e
  `historiaDePrueba` (de `./ayuda.js`). Al final:

```ts
describe('los datos fijos en el cargador y en la base', () => {
  it('los mundos reales cargan con fijos.menor en todos los personajes y su protagonista', () => {
    for (const [carpeta, { mundo, personajes }] of mundos) {
      for (const p of personajes) expect(typeof p.fijos.menor, `${carpeta}/${p.id}`).toBe('boolean');
      expect(['si', 'no', 'libre'], carpeta).toContain(mundo.protagonista.menor);
    }
  });

  it('los vínculos leídos de disco traen su tipo', () => {
    const tren = mundos.find(([c]) => c === 'el-ultimo-tren')![1];
    expect(tren.vinculos.find((v) => v.deId === 'orso' && v.aId === 'nuno')?.tipo).toBe('rivalidad');
  });

  it('fijos y protagonista se guardan y se vuelven a leer', async () => {
    const db = await crearDbDePrueba();
    await migrar(db);
    await guardarMundoEnDb(db, await leerMundoDeDisco(join(DIRECTORIO_MUNDOS, 'la-septima-invocacion')));
    const marcus = (await listarPersonajes(db, 'la-septima-invocacion')).find((p) => p.id === 'marcus');
    expect(marcus?.fijos).toEqual({
      menor: false, edad: 41, alias: ['el exmilitar'], rasgos: [], parentescos: [], sinParentesco: [],
    });
    expect((await obtenerMundo(db, 'la-septima-invocacion'))?.protagonista).toEqual({ menor: 'no' });
    expect((await listarMundos(db)).find((m) => m.id === 'la-septima-invocacion')?.protagonista)
      .toEqual({ menor: 'no' });
    await db.cerrar();
  });

  it('un personaje sin fijos en la base cuenta como menor', async () => {
    const { db } = await sembrar();
    await db.query(`UPDATE personaje SET fijos = NULL WHERE id = 'kaede'`);
    expect((await obtenerPersonaje(db, 'kaede'))?.fijos).toEqual({
      menor: true, edad: null, alias: [], rasgos: [], parentescos: [], sinParentesco: [],
    });
    await db.cerrar();
  });

  it('un mundo sin protagonista en la base se lee como libre', async () => {
    const { db } = await sembrar();
    await db.query(`UPDATE mundo SET protagonista = NULL WHERE id = $1`, [MUNDO_ID]);
    expect((await obtenerMundo(db, MUNDO_ID))?.protagonista).toEqual({ menor: 'libre' });
    await db.cerrar();
  });

  it('la historia guarda si el protagonista es menor, null incluido', async () => {
    const { db } = await sembrar();
    expect((await obtenerHistoria(db, HISTORIA_ID))?.protagonistaMenor).toBe(false);
    await crearHistoria(db, { ...historiaDePrueba(), id: 'otra', protagonistaMenor: null });
    expect((await obtenerHistoria(db, 'otra'))?.protagonistaMenor).toBeNull();
    await db.cerrar();
  });
});
```

En `tests/migracion.test.ts`, añade a `POSTERIORES`:
`['personaje', 'fijos']`, `['mundo', 'protagonista']` y
`['historia', 'protagonista_menor']`.

- [ ] **Step 2: Ejecutar y comprobar que falla**

Run: `npx vitest run packages/server/tests/mundo.test.ts packages/server/tests/migracion.test.ts`
Expected: FAIL (`p.fijos` es undefined; `falta personaje.fijos`).

- [ ] **Step 3: Implementar los tipos.** En `mundo.ts`, `Personaje` gana tras
  `anclaVisual`:

```ts
  /** Lo que el mundo fija y ningún modelo cambia. Ver `FijosPersonaje`. */
  fijos: FijosPersonaje;
```

y `Mundo` gana tras `ecos`:

```ts
  /** Si el protagonista es menor en este mundo. Un mundo sin declaración es 'libre'. */
  protagonista: { menor: ProtagonistaMenorDelMundo };
```

En `historia.ts`, `Historia` gana tras `clima`:

```ts
  /**
   * Si el protagonista es menor. Sale del mundo, o de la pregunta del
   * formulario si el mundo es 'libre'; una vez fijado no cambia. Null cuenta
   * como menor.
   */
  protagonistaMenor: boolean | null;
```

En `api.ts`, `MundoResumen` gana tras `ejemploJugador`
(importa `ProtagonistaMenorDelMundo` de `./mundo.js`):

```ts
  /** Con 'libre', el formulario pregunta si el personaje es mayor de edad. */
  protagonista: { menor: ProtagonistaMenorDelMundo };
```

- [ ] **Step 4: Implementar la base.** Al final de `schema.sql`:

```sql
-- E1: lo que el mundo fija de cada personaje (edad, menor, alias,
-- parentescos). Nulo en las filas anteriores: el repositorio lo lee como menor.
ALTER TABLE personaje ADD COLUMN IF NOT EXISTS fijos jsonb;
-- E1: si el protagonista es menor en este mundo ('si', 'no', 'libre').
ALTER TABLE mundo ADD COLUMN IF NOT EXISTS protagonista jsonb;
-- E1: si el protagonista de la partida es menor. Nulo cuenta como menor; el
-- arranque lo rellena en las partidas existentes (rellenarProtagonistaMenor).
ALTER TABLE historia ADD COLUMN IF NOT EXISTS protagonista_menor boolean;
```

`db/repos/personaje.ts` (importa `FijosPersonaje`):

```ts
interface FilaPersonaje {
  id: string;
  mundo_id: string;
  nombre: string;
  resena: string;
  expediente: string | null;
  situacion: SituacionPersonaje;
  rasgos: Rasgo[];
  ancla_visual: string | null;
  fijos: FijosPersonaje | null;
}

/** Sin datos fijos en la base cuenta como menor. Nunca `menor: false` por defecto. */
function fijosDesconocidos(): FijosPersonaje {
  return { menor: true, edad: null, alias: [], rasgos: [], parentescos: [], sinParentesco: [] };
}
```

`aPersonaje` añade `fijos: fila.fijos ?? fijosDesconocidos(),`. `guardarPersonaje`:

```ts
export async function guardarPersonaje(db: Db, p: Personaje): Promise<void> {
  await db.query(
    `INSERT INTO personaje (id, mundo_id, nombre, resena, expediente, situacion,
                            rasgos, ancla_visual, fijos)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
     ON CONFLICT (id) DO UPDATE SET
       nombre = EXCLUDED.nombre,
       resena = EXCLUDED.resena,
       expediente = EXCLUDED.expediente,
       situacion = EXCLUDED.situacion,
       rasgos = EXCLUDED.rasgos,
       ancla_visual = EXCLUDED.ancla_visual,
       fijos = EXCLUDED.fijos`,
    [
      p.id, p.mundoId, p.nombre, p.resena, p.expediente, p.situacion,
      JSON.stringify(p.rasgos), p.anclaVisual, JSON.stringify(p.fijos),
    ],
  );
}
```

`db/repos/mundo.ts` (importa `ProtagonistaMenorDelMundo`): `FilaMundo` gana
`protagonista: { menor: ProtagonistaMenorDelMundo } | null`; `aMundo` añade
`protagonista: fila.protagonista ?? { menor: 'libre' },`; `guardarMundo` añade
la columna `protagonista` a la lista de `INSERT` como `$17`,
`protagonista = EXCLUDED.protagonista` al `ON CONFLICT` y
`JSON.stringify(mundo.protagonista)` al final de los parámetros;
`listarMundos` añade `protagonista: fila.protagonista ?? { menor: 'libre' },`.

`db/repos/historia.ts`: `FilaHistoria` gana `protagonista_menor: boolean | null`;
`aHistoria` añade `protagonistaMenor: fila.protagonista_menor ?? null,`;
`crearHistoria` añade la columna `protagonista_menor` como `$9` con
`historia.protagonistaMenor`.

- [ ] **Step 5: Implementar el cargador.** En `worlds/loader.ts` importa
  `PARENTESCOS`, `TIPOS_VINCULO` y `type TipoVinculo` de `@umbral/shared` y:

```ts
const VinculoEsquema = z.object({
  con: z.string().min(1),
  intensidad: z.number().int().min(0).max(100),
  naturaleza: z.string().min(1),
  /** Obligatorio: lo escribe el autor del mundo. */
  tipo: z.enum(TIPOS_VINCULO),
});

/** `menor` es obligatorio: sin él el mundo no carga. El resto tiene defecto. */
const FijosEsquema = z.object({
  menor: z.boolean(),
  edad: z.number().int().min(0).nullable().default(null),
  alias: z.array(z.string().min(1)).default([]),
  rasgos: z.array(z.string().min(1)).default([]),
  parentescos: z
    .array(z.object({ con: z.string().min(1), relacion: z.enum(PARENTESCOS), secreto: z.boolean().default(false) }))
    .default([]),
  sinParentesco: z
    .array(z.object({ con: z.string().min(1), secreto: z.boolean().default(false) }))
    .default([]),
});
```

`PersonajeEsquema` gana `fijos: FijosEsquema,` (sin `.optional()`).
`MundoEsquema` gana
`protagonista: z.object({ menor: z.enum(['si', 'no', 'libre']) }).default({ menor: 'libre' }),`.
`VinculoInicial` gana `tipo: TipoVinculo;`. En `leerMundoDeDisco`, el
`Personaje` gana `fijos: p.fijos,` y el mapeo de vínculos copia el tipo:
`.map((v) => ({ deId: p.id, aId: v.con, intensidad: v.intensidad, naturaleza: v.naturaleza, tipo: v.tipo })),`.
El `INSERT` de `sembrarVinculosIniciales` añade la columna (el `ON CONFLICT`
cambia en la Task 6):

```ts
    const { rows } = await db.query(
      `INSERT INTO relacion (id, historia_id, de_id, a_id, naturaleza, intensidad, nota_reciente,
                             ultimo_cambio, ultima_direccion, observada, tipo)
       VALUES ($1, $2, $3, $4, $5, $6, '', NULL, NULL, false, $7)
       ON CONFLICT (historia_id, de_id, a_id) DO NOTHING
       RETURNING id`,
      [`${historiaId}__${v.deId}__${v.aId}`, historiaId, v.deId, v.aId, v.naturaleza, v.intensidad, v.tipo],
    );
```

En `rutas.ts`, el literal de `crearHistoria` gana `protagonistaMenor: null,`
(null cuenta como menor; la Task 8 lo saca del mundo).

- [ ] **Step 6: Ajustar los literales de prueba.** En `tests/ayuda.ts`
  (importa `type FijosPersonaje`):

```ts
/** Datos fijos de prueba: adulto salvo que se pida otra cosa. */
export function fijosDePrueba(menor = false): FijosPersonaje {
  return { menor, edad: null, alias: [], rasgos: [], parentescos: [], sinParentesco: [] };
}
```

`personajeDePrueba` añade `fijos: fijosDePrueba(),`; `historiaDePrueba`,
`protagonistaMenor: false,`; `mundoDePrueba`, `protagonista: { menor: 'no' },`.
`tests/coste-contexto.test.ts` y `tests/memoria-larga.test.ts` añaden
`protagonistaMenor: false,` a su `crearHistoria`. En `tests/mundo.test.ts`, la
prueba «lee los vínculos de personajes.json…» pasa a:

```ts
    const carpeta = await carpetaDeMundoDePrueba({
      personajes: [
        { id: 'a', nombre: 'A', resena: 'x', fijos: { menor: false }, vinculos: [
          { con: 'b', intensidad: 30, naturaleza: 'le debe el puesto', tipo: 'profesional' },
          { con: 'nadie', intensidad: 80, naturaleza: 'x', tipo: 'otro' },
          { con: 'a', intensidad: 80, naturaleza: 'a sí mismo', tipo: 'otro' },
        ] },
        { id: 'b', nombre: 'B', resena: 'y', fijos: { menor: false } },
      ],
    });
    const enDisco = await leerMundoDeDisco(carpeta);
    expect(enDisco.vinculos).toEqual([
      { deId: 'a', aId: 'b', intensidad: 30, naturaleza: 'le debe el puesto', tipo: 'profesional' },
    ]);
```

y en «sembrar no pisa un vínculo que ya se movió en la partida» el vínculo gana
`tipo: 'rivalidad' as const`. Ejecuta `npm run typecheck` y ajusta lo que quede.

- [ ] **Step 7: Comprobar**

Run: `npm run typecheck` y `npx vitest run packages/server/tests/mundo.test.ts packages/server/tests/migracion.test.ts packages/server/tests/repos.test.ts packages/server/tests/api.test.ts packages/server/tests/rasgos-partida.test.ts`
Expected: sin errores; PASS.

- [ ] **Step 8: Commit**

```bash
git add -A packages/shared/src/types packages/server/src packages/server/tests
git commit -m "F1: datos fijos de los personajes y edad del protagonista en la base y en el cargador

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 4: Rebobinar con instantáneas anteriores a las columnas nuevas

**Files:**
- Modify: `packages/server/src/db/repos/efecto.ts:84-108` (`ponerFilaEn`)
- Test: `packages/server/tests/efecto.test.ts`

**Interfaces:**
- Consumes: `relacion.tipo` (Task 2), `historia.protagonista_menor` y
  `personaje.fijos` (Task 3).
- Produces: `ponerFilaEn` restaura solo las columnas presentes en el objetivo.
  Sin cambios de firma; `efecto_turno` no se toca.

- [ ] **Step 1: Escribir las pruebas que fallan.** En `tests/efecto.test.ts`,
  amplía los imports: `rehacerEfectos` y `sellarEfectos` de
  `../src/db/repos/efecto.js`; `guardarRelacion` y `obtenerRelacion` de
  `../src/db/repos/hilo.js`; `fijarReloj` y `obtenerHistoria` de
  `../src/db/repos/historia.js`; `despertar` y `obtenerPersonaje` de
  `../src/db/repos/personaje.js`. Al final:

```ts
describe('instantáneas anteriores a una columna nueva', () => {
  /** Simula una instantánea tomada antes de que existiera la columna. */
  const quitar = (columna: string, campo: 'valor_anterior' | 'valor_nuevo') =>
    db.query(`UPDATE efecto_turno SET ${campo} = ${campo} - $2 WHERE turno_id = $1`, [TURNO, columna]);

  it('deshacer y rehacer la creación de una relación sin tipo no falla y la deja en otro', async () => {
    await registrarCambio(db, TURNO, 'relacion', ['rel-nueva']);
    await guardarRelacion(db, {
      id: 'rel-nueva', historiaId: HISTORIA_ID, deId: 'kaede', aId: 'orso', tipo: 'rivalidad',
      naturaleza: 'recelo', intensidad: 40, notaReciente: '', ultimoCambio: null,
      ultimaDireccion: null, observada: false, porRumor: false,
    });
    await sellarEfectos(db, TURNO);
    await quitar('tipo', 'valor_nuevo');

    await deshacerEfectos(db, TURNO);
    expect(await obtenerRelacion(db, HISTORIA_ID, 'kaede', 'orso')).toBeNull();
    await rehacerEfectos(db, TURNO);
    expect((await obtenerRelacion(db, HISTORIA_ID, 'kaede', 'orso'))?.tipo).toBe('otro');
  });

  it('deshacer con una historia sin protagonista_menor en la instantánea conserva el valor actual', async () => {
    await db.query(`UPDATE historia SET protagonista_menor = false WHERE id = $1`, [HISTORIA_ID]);
    await registrarCambio(db, TURNO, 'historia', [HISTORIA_ID]);
    await fijarReloj(db, HISTORIA_ID, 90, 'lluvia fina');
    await quitar('protagonista_menor', 'valor_anterior');

    await deshacerEfectos(db, TURNO);
    const h = await obtenerHistoria(db, HISTORIA_ID);
    expect(h?.relojMinuto).toBe(0);
    expect(h?.protagonistaMenor).toBe(false);
  });

  it('deshacer con un personaje sin fijos en la instantánea conserva sus fijos', async () => {
    await registrarCambio(db, TURNO, 'personaje', ['mira']);
    await despertar(db, 'mira', 'Expediente nuevo de Mira.');
    await quitar('fijos', 'valor_anterior');

    await deshacerEfectos(db, TURNO);
    const mira = await obtenerPersonaje(db, 'mira');
    expect(mira?.situacion).toBe('dormido');
    expect(mira?.fijos.menor).toBe(false);
  });

  // Esta ya pasa hoy: protege que el cambio no deje de restaurar los null guardados.
  it('una instantánea nueva con un null explícito sigue restaurando null', async () => {
    await db.query(`UPDATE historia SET protagonista_menor = NULL WHERE id = $1`, [HISTORIA_ID]);
    await registrarCambio(db, TURNO, 'historia', [HISTORIA_ID]);
    await db.query(`UPDATE historia SET protagonista_menor = true WHERE id = $1`, [HISTORIA_ID]);

    await deshacerEfectos(db, TURNO);
    expect((await obtenerHistoria(db, HISTORIA_ID))?.protagonistaMenor).toBeNull();
  });
});
```

- [ ] **Step 2: Ejecutar y comprobar que falla**

Run: `npx vitest run packages/server/tests/efecto.test.ts`
Expected: FAIL en las tres primeras (`null value in column "tipo"`; `null` en
vez de `false`; `menor: true` en vez de `false`). La cuarta pasa.

- [ ] **Step 3: Implementar.** En `ponerFilaEn`, tras el `if (!objetivo)`:

```ts
  const columnas = await columnasDe(db, tabla);
  /*
   * Solo las columnas que trae la instantánea. Una tomada antes de que
   * existiera una columna no la tiene: así esa columna toma su DEFAULT si la
   * fila se vuelve a crear (relacion.tipo = 'otro') y conserva su valor si la
   * fila existe (historia.protagonista_menor, personaje.fijos). `to_jsonb`
   * incluye las columnas que valen null, así que un null guardado se sigue
   * restaurando como null.
   */
  const presentes = columnas.filter((c) => Object.hasOwn(objetivo, c));
  const lista = presentes.join(', ');
  const asignaciones = presentes
    .filter((c) => !claves.includes(c))
    .map((c) => `${c} = EXCLUDED.${c}`)
    .join(', ');
  const alChocar = asignaciones ? `DO UPDATE SET ${asignaciones}` : 'DO NOTHING';

  await db.query(
    `INSERT INTO ${tabla} (${lista})
     SELECT ${lista} FROM jsonb_populate_record(NULL::${tabla}, $1::jsonb)
     ON CONFLICT (${claves.join(', ')}) ${alChocar}`,
    [JSON.stringify(objetivo)],
  );
```

- [ ] **Step 4: Comprobar**

Run: `npm run typecheck` y `npx vitest run packages/server/tests/efecto.test.ts packages/server/tests/turno.test.ts packages/server/tests/registro-turno.test.ts packages/server/tests/ramas-escena.test.ts`
Expected: PASS (también el invariante completo del rebobinado).

- [ ] **Step 5: Commit**

```bash
git add packages/server/src/db/repos/efecto.ts packages/server/tests/efecto.test.ts
git commit -m "F1: rebobinar restaura solo las columnas que trae la instantanea

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 5: `engine/menores.ts`: quién es menor y el muro de `tipo`

**Files:**
- Create: `packages/server/src/engine/menores.ts`
- Test: `packages/server/tests/menores.test.ts` (Create)

**Interfaces:**
- Consumes: `Personaje.fijos`, `Historia.protagonistaMenor` (Task 3).
- Produces:
  - `esMenor(db: Db, historiaId: string, id: string): Promise<boolean>`;
  - `interface CaracterDeLaEscritura { tipo?: TipoVinculo; texto?: string }`;
  - `romanceProhibidoCon(menores: ReadonlySet<string>, ids: readonly string[], caracter: CaracterDeLaEscritura): string | null`
    (el núcleo puro; devuelve el motivo o null);
  - `romanceProhibido(db: Db, historiaId: string, ids: readonly string[], caracter: CaracterDeLaEscritura): Promise<string | null>`.

- [ ] **Step 1: Escribir las pruebas que fallan.** `tests/menores.test.ts`:

```ts
/**
 * La guardia de menores: nada romántico puede implicar a un menor, y la marca
 * de menor sale solo de los datos. Si una de estas pruebas deja de fallar al
 * quitar su regla, la guardia tiene un agujero.
 */

import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { JUGADOR, MULTITUD } from '@umbral/shared';
import type { Db } from '../src/db/client.js';
import { guardarPersonaje } from '../src/db/repos/personaje.js';
import { HISTORIA_ID, fijosDePrueba, personajeDePrueba, sembrar } from './ayuda.js';
import { esMenor, romanceProhibido, romanceProhibidoCon } from '../src/engine/menores.js';

describe('romanceProhibidoCon, el núcleo puro', () => {
  const menores = new Set(['nino']);

  it('rechaza tipo romantico con un menor aunque la naturaleza no diga nada romántico', () => {
    expect(romanceProhibidoCon(menores, ['adulto', 'nino'], { tipo: 'romantico', texto: 'se cubren las espaldas' }))
      .toMatch(/nino/);
  });

  it('deja pasar romantico entre adultos', () => {
    expect(romanceProhibidoCon(menores, ['a', 'b'], { tipo: 'romantico' })).toBeNull();
  });

  it('deja pasar una amistad entre menores', () => {
    expect(romanceProhibidoCon(new Set(['x', 'y']), ['x', 'y'], { tipo: 'amistad' })).toBeNull();
  });
});

describe('esMenor', () => {
  let db: Db;
  beforeEach(async () => {
    ({ db } = await sembrar());
  });
  afterEach(async () => {
    await db.cerrar();
  });

  it('lee la marca de los datos fijos del personaje', async () => {
    await guardarPersonaje(db, { ...personajeDePrueba('mira', 'Mira', 'dormido'), fijos: fijosDePrueba(true) });
    expect(await esMenor(db, HISTORIA_ID, 'mira')).toBe(true);
    expect(await esMenor(db, HISTORIA_ID, 'kaede')).toBe(false);
  });

  it('un id sin datos cuenta como menor, la multitud incluida', async () => {
    expect(await esMenor(db, HISTORIA_ID, 'nadie')).toBe(true);
    expect(await esMenor(db, HISTORIA_ID, MULTITUD)).toBe(true);
  });

  it('el protagonista sale de la historia, y null cuenta como menor', async () => {
    expect(await esMenor(db, HISTORIA_ID, JUGADOR)).toBe(false);
    await db.query(`UPDATE historia SET protagonista_menor = NULL WHERE id = $1`, [HISTORIA_ID]);
    expect(await esMenor(db, HISTORIA_ID, JUGADOR)).toBe(true);
    await db.query(`UPDATE historia SET protagonista_menor = true WHERE id = $1`, [HISTORIA_ID]);
    expect(await esMenor(db, HISTORIA_ID, JUGADOR)).toBe(true);
  });

  it('romanceProhibido rechaza romantico de un adulto con un protagonista menor', async () => {
    await db.query(`UPDATE historia SET protagonista_menor = true WHERE id = $1`, [HISTORIA_ID]);
    expect(await romanceProhibido(db, HISTORIA_ID, ['kaede', JUGADOR], { tipo: 'romantico' })).toMatch(JUGADOR);
    expect(await romanceProhibido(db, HISTORIA_ID, ['kaede', 'orso'], { tipo: 'romantico' })).toBeNull();
  });
});
```

- [ ] **Step 2: Ejecutar y comprobar que falla**

Run: `npx vitest run packages/server/tests/menores.test.ts`
Expected: FAIL, «Cannot find module '../src/engine/menores.js'».

- [ ] **Step 3: Implementar** `src/engine/menores.ts`:

```ts
/**
 * La guardia de menores.
 *
 * Nada romántico puede implicar a un menor. La marca de menor sale solo de
 * los datos (los fijos del mundo y la historia), nunca de lo que escriba un
 * modelo, y lo desconocido cuenta como menor.
 *
 * Esta fase levanta el muro de `tipo`. La marca `romantico` de los rumores y
 * la red de palabras sobre el texto llegan después: por eso el núcleo ya
 * recibe el texto, aunque todavía no lo mira.
 */

import { JUGADOR, type TipoVinculo } from '@umbral/shared';
import type { Db } from '../db/client.js';
import { obtenerHistoria } from '../db/repos/historia.js';
import { obtenerPersonaje } from '../db/repos/personaje.js';

/** El protagonista, de la historia; el resto, de `fijos.menor`. Sin dato: menor. */
export async function esMenor(db: Db, historiaId: string, id: string): Promise<boolean> {
  if (id === JUGADOR) {
    const historia = await obtenerHistoria(db, historiaId);
    return historia?.protagonistaMenor !== false;
  }
  const personaje = await obtenerPersonaje(db, id);
  return personaje?.fijos.menor !== false;
}

/** Lo que se va a escribir y puede tener carácter romántico. */
export interface CaracterDeLaEscritura {
  tipo?: TipoVinculo;
  /** La naturaleza que acompaña a la escritura. La red de palabras la leerá. */
  texto?: string;
}

/** El núcleo puro: el motivo del rechazo, o null si se puede escribir. */
export function romanceProhibidoCon(
  menores: ReadonlySet<string>,
  ids: readonly string[],
  caracter: CaracterDeLaEscritura,
): string | null {
  const menor = ids.find((id) => menores.has(id));
  if (menor === undefined) return null;
  if (caracter.tipo === 'romantico') return `tipo 'romantico' con un menor implicado (${menor})`;
  return null;
}

/** La versión con base: calcula los menores con `esMenor` y llama al núcleo. */
export async function romanceProhibido(
  db: Db,
  historiaId: string,
  ids: readonly string[],
  caracter: CaracterDeLaEscritura,
): Promise<string | null> {
  const menores = new Set<string>();
  for (const id of ids) {
    if (await esMenor(db, historiaId, id)) menores.add(id);
  }
  return romanceProhibidoCon(menores, ids, caracter);
}
```

- [ ] **Step 4: Comprobar**

Run: `npm run typecheck` y `npx vitest run packages/server/tests/menores.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add packages/server/src/engine/menores.ts packages/server/tests/menores.test.ts
git commit -m "F1: esMenor y el muro de tipo de la guardia de menores

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 6: El cargador para el arranque si un mundo está mal, y rellena el `tipo` sembrado

**Files:**
- Modify: `packages/server/src/worlds/loader.ts:144-179` (`leerMundoDeDisco`), `:212-234` (`cargarMundosDeDisco`), `:255-275` (`sembrarVinculosIniciales`), `:296-306` (comentario)
- Test: `packages/server/tests/menores.test.ts`

**Interfaces:**
- Consumes: `romanceProhibidoCon` (Task 5), `VinculoInicial.tipo` (Task 3).
- Produces:
  - `leerMundoDeDisco` lanza con el id del mundo y del personaje si un personaje
    no valida (falta `fijos.menor`), si un vínculo sembrado es `romantico` con
    un menor, o si un parentesco no apunta a otro personaje del mundo;
  - `cargarMundosDeDisco(db: Db, directorio?: string): Promise<string[]>` lanza
    el error de cualquier carpeta con `mundo.json`; las demás se ignoran;
  - `sembrarVinculosIniciales` rellena el `tipo` de la fila sembrada (mismo id)
    donde vale `'otro'`, sin tocar ninguna otra columna; cuenta insertadas y
    actualizadas.

- [ ] **Step 1: Escribir las pruebas que fallan.** En `tests/menores.test.ts`,
  amplía los imports:

```ts
import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { TipoVinculo } from '@umbral/shared';
import { crearDbDePrueba } from '../src/db/client.js';
import { migrar } from '../src/db/migrate.js';
import { guardarRelacion, obtenerRelacion } from '../src/db/repos/hilo.js';
import {
  DIRECTORIO_MUNDOS,
  cargarMundosDeDisco,
  leerMundoDeDisco,
  sembrarVinculosIniciales,
  type VinculoInicial,
} from '../src/worlds/loader.js';
```

y al final:

```ts
/** Un mundo en disco con el mundo.json del tren y el elenco dado: <raiz>/mundo/. */
async function mundoTemporal(personajes: unknown[]): Promise<{ raiz: string; carpeta: string }> {
  const raiz = await mkdtemp(join(tmpdir(), 'umbral-menores-'));
  const carpeta = join(raiz, 'mundo');
  await mkdir(carpeta);
  const tren = join(DIRECTORIO_MUNDOS, 'el-ultimo-tren');
  await writeFile(join(carpeta, 'mundo.json'), await readFile(join(tren, 'mundo.json'), 'utf8'));
  await writeFile(join(carpeta, 'biblia.md'), '');
  await writeFile(join(carpeta, 'personajes.json'), JSON.stringify(personajes));
  return { raiz, carpeta };
}

const adulto = (id: string, extra: Record<string, unknown> = {}) =>
  ({ id, nombre: id, resena: 'x', fijos: { menor: false }, ...extra });
const menor = (id: string, extra: Record<string, unknown> = {}) =>
  ({ id, nombre: id, resena: 'x', fijos: { menor: true }, ...extra });

describe('el cargador', () => {
  it('un personaje sin fijos.menor no carga, y el error lo nombra', async () => {
    const { carpeta } = await mundoTemporal([adulto('a'), { id: 'b', nombre: 'B', resena: 'y', fijos: { edad: 30 } }]);
    await expect(leerMundoDeDisco(carpeta)).rejects.toThrow(/personaje "b"/);
  });

  it('cargarMundosDeDisco lanza si un mundo falla', async () => {
    const { raiz } = await mundoTemporal([{ id: 'a', nombre: 'A', resena: 'x' }]);
    const db = await crearDbDePrueba();
    await migrar(db);
    await expect(cargarMundosDeDisco(db, raiz)).rejects.toThrow(/No se pudo cargar el mundo "mundo"/);
    await db.cerrar();
  });

  it('una carpeta sin mundo.json se ignora y los mundos buenos cargan', async () => {
    const { raiz } = await mundoTemporal([adulto('a')]);
    await mkdir(join(raiz, 'notas'));
    const db = await crearDbDePrueba();
    await migrar(db);
    expect(await cargarMundosDeDisco(db, raiz)).toEqual(['El último tren']);
    await db.cerrar();
  });

  it('un vínculo sembrado romántico que implica a un menor no carga', async () => {
    const { carpeta } = await mundoTemporal([
      adulto('a', { vinculos: [{ con: 'b', intensidad: 60, naturaleza: 'le cubre', tipo: 'romantico' }] }),
      menor('b'),
    ]);
    await expect(leerMundoDeDisco(carpeta)).rejects.toThrow(/a → b/);
  });

  it('un vínculo sembrado romántico entre adultos carga', async () => {
    const { carpeta } = await mundoTemporal([
      adulto('a', { vinculos: [{ con: 'b', intensidad: 60, naturaleza: 'le cubre', tipo: 'romantico' }] }),
      adulto('b'),
    ]);
    expect((await leerMundoDeDisco(carpeta)).vinculos[0]?.tipo).toBe('romantico');
  });

  it('un parentesco con alguien que no es del mundo no carga', async () => {
    const { carpeta } = await mundoTemporal([
      adulto('a', { fijos: { menor: false, parentescos: [{ con: 'nadie', relacion: 'hermano' }] } }),
    ]);
    await expect(leerMundoDeDisco(carpeta)).rejects.toThrow(/"nadie"/);
  });
});

describe('el tipo de los vínculos sembrados en partidas existentes', () => {
  const vinculo = (tipo: TipoVinculo): VinculoInicial =>
    ({ deId: 'kaede', aId: 'orso', intensidad: 30, naturaleza: 'recelo', tipo });

  it('rellena el tipo del mundo donde la fila sembrada sigue en otro, sin tocar nada más', async () => {
    const { db, historiaId } = await sembrar();
    await sembrarVinculosIniciales(db, historiaId, [vinculo('otro')]); // sembrada antes de que hubiera tipo
    const rel = (await obtenerRelacion(db, historiaId, 'kaede', 'orso'))!;
    await guardarRelacion(db, { ...rel, intensidad: 55, naturaleza: 'se miden' });

    expect(await sembrarVinculosIniciales(db, historiaId, [vinculo('rivalidad')])).toBe(1);
    expect(await obtenerRelacion(db, historiaId, 'kaede', 'orso'))
      .toEqual({ ...rel, intensidad: 55, naturaleza: 'se miden', tipo: 'rivalidad' });
    await db.cerrar();
  });

  it('no toca un tipo distinto de otro', async () => {
    const { db, historiaId } = await sembrar();
    await sembrarVinculosIniciales(db, historiaId, [vinculo('amistad')]);
    expect(await sembrarVinculosIniciales(db, historiaId, [vinculo('rivalidad')])).toBe(0);
    expect((await obtenerRelacion(db, historiaId, 'kaede', 'orso'))?.tipo).toBe('amistad');
    await db.cerrar();
  });

  it('no toca una relación del mismo par creada por el extractor, aunque valga otro', async () => {
    const { db, historiaId } = await sembrar();
    await guardarRelacion(db, {
      id: 'rel-extractor', historiaId, deId: 'kaede', aId: 'orso', tipo: 'otro', naturaleza: 'molesta',
      intensidad: 45, notaReciente: '', ultimoCambio: 1, ultimaDireccion: 'baja', observada: true, porRumor: false,
    });
    expect(await sembrarVinculosIniciales(db, historiaId, [vinculo('rivalidad')])).toBe(0);
    const rel = await obtenerRelacion(db, historiaId, 'kaede', 'orso');
    expect(rel?.id).toBe('rel-extractor');
    expect(rel?.tipo).toBe('otro');
    await db.cerrar();
  });

  it('sembrar dos veces lo mismo no cuenta como cambio', async () => {
    const { db, historiaId } = await sembrar();
    expect(await sembrarVinculosIniciales(db, historiaId, [vinculo('rivalidad')])).toBe(1);
    expect(await sembrarVinculosIniciales(db, historiaId, [vinculo('rivalidad')])).toBe(0);
    await db.cerrar();
  });
});
```

- [ ] **Step 2: Ejecutar y comprobar que falla**

Run: `npx vitest run packages/server/tests/menores.test.ts`
Expected: FAIL: el error de Zod no nombra al personaje; `cargarMundosDeDisco`
no lanza (solo escribe en el log) y no acepta directorio; el romántico con menor
y el parentesco roto cargan; el relleno de tipo devuelve 0.

- [ ] **Step 3: Implementar `leerMundoDeDisco`.** Importa `romanceProhibidoCon`
  de `../engine/menores.js`. Sustituye la lectura de `crudos`:

```ts
  const sinValidar: unknown = JSON.parse(await readFile(join(carpeta, 'personajes.json'), 'utf8'));
  if (!Array.isArray(sinValidar)) throw new Error(`Mundo "${meta.id}": personajes.json no es una lista`);
  // Uno a uno, para que el error diga QUÉ personaje está mal.
  const crudos = sinValidar.map((c: unknown, i) => {
    const r = PersonajeEsquema.safeParse(c);
    if (r.success) return r.data;
    const id = (c as { id?: unknown } | null)?.id;
    throw new Error(
      `Mundo "${meta.id}", personaje "${typeof id === 'string' ? id : `#${i}`}": ${z.prettifyError(r.error)}`,
    );
  });
```

y, justo antes del `return` final, tras calcular `vinculos`:

```ts
  // Un vínculo sembrado nunca es romántico con un menor: si lo es, el mundo no carga.
  const menores = new Set(personajes.filter((p) => p.fijos.menor).map((p) => p.id));
  for (const v of vinculos) {
    const motivo = romanceProhibidoCon(menores, [v.deId, v.aId], { tipo: v.tipo });
    if (motivo) {
      throw new Error(`Mundo "${meta.id}": el vínculo ${v.deId} → ${v.aId} no puede ser romántico: ${motivo}`);
    }
  }
  // Los parentescos apuntan a otro personaje de este mundo.
  for (const p of personajes) {
    for (const e of [...p.fijos.parentescos, ...p.fijos.sinParentesco]) {
      if (e.con === p.id || !ids.has(e.con)) {
        throw new Error(
          `Mundo "${meta.id}", personaje "${p.id}": el parentesco con "${e.con}" no apunta a otro personaje del mundo`,
        );
      }
    }
  }
```

- [ ] **Step 4: Implementar `cargarMundosDeDisco`:**

```ts
/**
 * Carga todos los mundos de `directorio` (por defecto, /worlds). Devuelve sus
 * nombres. Cualquier error de una carpeta con mundo.json para el arranque: un
 * mundo a medias haría pasar por adulto a un personaje sin `fijos.menor`. Las
 * carpetas sin mundo.json no son mundos y se ignoran.
 */
export async function cargarMundosDeDisco(db: Db, directorio: string = DIRECTORIO_MUNDOS): Promise<string[]> {
  let entradas: string[];
  try {
    entradas = await readdir(directorio);
  } catch {
    return [];
  }

  const cargados: string[] = [];
  for (const entrada of entradas) {
    const carpeta = join(directorio, entrada);
    if (!(await stat(carpeta)).isDirectory()) continue;
    if (!(await readdir(carpeta)).includes('mundo.json')) continue;
    try {
      const enDisco = await leerMundoDeDisco(carpeta);
      await guardarMundoEnDb(db, enDisco);
      cargados.push(enDisco.mundo.nombre);
    } catch (error) {
      throw new Error(
        `No se pudo cargar el mundo "${entrada}": ${error instanceof Error ? error.message : String(error)}`,
        { cause: error },
      );
    }
  }
  return cargados;
}
```

`hilosInicialesDe` y `vinculosInicialesDe` conservan su `catch`: un mundo roto
ya habría parado el arranque.

- [ ] **Step 5: Implementar el relleno.** En `sembrarVinculosIniciales`:

```ts
/**
 * Los vínculos de partida. Nunca pisan uno que ya se movió: la partida manda.
 *
 * Única excepción, decidida por el autor: en una partida existente, la fila
 * SEMBRADA (su id es `${historiaId}__${de}__${a}`) que sigue en 'otro' recibe
 * el tipo del mundo. Solo esa columna. Una relación del mismo par creada por el
 * extractor tiene otro id y no se toca. Devuelve insertadas + actualizadas.
 */
export async function sembrarVinculosIniciales(
  db: Db,
  historiaId: string,
  vinculos: VinculoInicial[],
): Promise<number> {
  let cambiados = 0;
  for (const v of vinculos) {
    // El envoltorio de Db no expone las filas afectadas: RETURNING las cuenta.
    const { rows } = await db.query(
      `INSERT INTO relacion (id, historia_id, de_id, a_id, naturaleza, intensidad, nota_reciente,
                             ultimo_cambio, ultima_direccion, observada, tipo)
       VALUES ($1, $2, $3, $4, $5, $6, '', NULL, NULL, false, $7)
       ON CONFLICT (historia_id, de_id, a_id) DO UPDATE SET tipo = EXCLUDED.tipo
         WHERE relacion.tipo = 'otro' AND relacion.id = EXCLUDED.id AND EXCLUDED.tipo <> 'otro'
       RETURNING id`,
      [`${historiaId}__${v.deId}__${v.aId}`, historiaId, v.deId, v.aId, v.naturaleza, v.intensidad, v.tipo],
    );
    cambiados += rows.length;
  }
  return cambiados;
}
```

Y el comentario de `sembrarVinculosEnPartidasExistentes` pasa a: «Las partidas
creadas antes de que existieran los vínculos también los reciben, y sus
vínculos sembrados en 'otro', el tipo del mundo.»

- [ ] **Step 6: Comprobar**

Run: `npm run typecheck` y `npx vitest run packages/server/tests/menores.test.ts packages/server/tests/mundo.test.ts packages/server/tests/api.test.ts packages/server/tests/memoria-larga.test.ts`
Expected: PASS.

- [ ] **Step 7: Commit**

```bash
git add packages/server/src/worlds/loader.ts packages/server/tests/menores.test.ts
git commit -m "F1: un mundo roto para el arranque; muro de tipo al sembrar y tipo en los vinculos de partidas existentes

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 7: El protagonista de las partidas existentes y el arranque

**Files:**
- Modify: `packages/server/src/db/migrate.ts` (función nueva tras `migrar`)
- Modify: `packages/server/src/index.ts:1-7` (imports), `:55-66` (`arrancar`), función nueva `prepararArranque`
- Test: `packages/server/tests/menores.test.ts`

**Interfaces:**
- Consumes: `mundo.protagonista`, `historia.protagonista_menor` (Task 3),
  `cargarMundosDeDisco` (Task 6), `esMenor` (Task 5).
- Produces:
  - `rellenarProtagonistaMenor(db: Db): Promise<number>` en `db/migrate.ts`;
  - `prepararArranque(db: Db): Promise<string[]>` en `index.ts`: carga los
    mundos (lanza si uno falla), siembra vínculos y rellena; los dos últimos
    pasos escriben en el log si fallan y no paran el arranque.

- [ ] **Step 1: Escribir las pruebas que fallan.** En `tests/menores.test.ts`,
  amplía los imports: `rellenarProtagonistaMenor` de `../src/db/migrate.js`;
  `crearHistoria` y `obtenerHistoria` de `../src/db/repos/historia.js`;
  `historiaDePrueba` de `./ayuda.js`; `prepararArranque` de `../src/index.js`.
  Al final:

```ts
describe('si el protagonista es menor, en las partidas existentes', () => {
  async function conPartidas(): Promise<Db> {
    const db = await crearDbDePrueba();
    await migrar(db);
    await cargarMundosDeDisco(db);
    const partida = (id: string, mundoId: string, nombreJugador: string) =>
      crearHistoria(db, { ...historiaDePrueba(), id, mundoId, nombreJugador, protagonistaMenor: null });
    await partida('ua', 'ua-el-asiento-vacio', 'Rin Sakaki');
    await partida('isekai', 'la-septima-invocacion', 'Tomás Arrieta');
    await partida('teo', 'el-ultimo-tren', 'Teo Marén');
    await partida('otra-del-tren', 'el-ultimo-tren', 'Ingrid Sala');
    return db;
  }
  const menorDe = async (db: Db, id: string) => (await obtenerHistoria(db, id))?.protagonistaMenor;

  it('rellena desde el mundo, deja adulto a Teo Marén y en null otra partida libre', async () => {
    const db = await conPartidas();
    expect(await rellenarProtagonistaMenor(db)).toBe(3);
    expect(await menorDe(db, 'ua')).toBe(true);
    expect(await menorDe(db, 'isekai')).toBe(false);
    expect(await menorDe(db, 'teo')).toBe(false);
    expect(await menorDe(db, 'otra-del-tren')).toBeNull();
    expect(await esMenor(db, 'otra-del-tren', JUGADOR)).toBe(true);
    await db.cerrar();
  });

  it('es idempotente y nunca pisa un valor ya fijado', async () => {
    const db = await conPartidas();
    await db.query(`UPDATE historia SET protagonista_menor = false WHERE id = 'ua'`);
    await rellenarProtagonistaMenor(db);
    expect(await rellenarProtagonistaMenor(db)).toBe(0);
    expect(await menorDe(db, 'ua')).toBe(false);
    await db.cerrar();
  });

  it('prepararArranque carga los mundos y rellena', async () => {
    const db = await crearDbDePrueba();
    await migrar(db);
    await cargarMundosDeDisco(db); // el mundo tiene que existir para crear la partida
    await crearHistoria(db, {
      ...historiaDePrueba(), id: 'ua', mundoId: 'ua-el-asiento-vacio', protagonistaMenor: null,
    });
    expect(await prepararArranque(db)).toHaveLength(3);
    expect(await menorDe(db, 'ua')).toBe(true);
    await db.cerrar();
  });
});
```

- [ ] **Step 2: Ejecutar y comprobar que falla**

Run: `npx vitest run packages/server/tests/menores.test.ts`
Expected: FAIL, `rellenarProtagonistaMenor` y `prepararArranque` no existen.

- [ ] **Step 3: Implementar.** En `db/migrate.ts`, tras `migrar`:

```ts
/**
 * Rellena `historia.protagonista_menor` donde sigue en null, desde lo que
 * declara su mundo: 'si' → true, 'no' → false. Corre en cada arranque DESPUÉS
 * de cargar los mundos (`migrar` corre antes y aún no los tiene). Es
 * idempotente sin `aplicarUnaVez`: solo toca filas en null.
 *
 * El último tren es 'libre' y tenía una sola partida, la de Teo Marén: el
 * autor decidió el 2026-11-18 que es adulto. Cualquier otra partida de un
 * mundo 'libre' sin valor se queda en null, que cuenta como menor.
 *
 * Devuelve cuántas partidas ha rellenado.
 */
export async function rellenarProtagonistaMenor(db: Db): Promise<number> {
  const { rows: porMundo } = await db.query<{ id: string }>(
    `UPDATE historia h
        SET protagonista_menor = (m.protagonista->>'menor' = 'si')
       FROM mundo m
      WHERE h.mundo_id = m.id
        AND h.protagonista_menor IS NULL
        AND m.protagonista->>'menor' IN ('si', 'no')
      RETURNING h.id`,
  );
  const { rows: teo } = await db.query<{ id: string }>(
    `UPDATE historia
        SET protagonista_menor = false
      WHERE protagonista_menor IS NULL
        AND mundo_id = 'el-ultimo-tren'
        AND nombre_jugador = 'Teo Marén'
      RETURNING id`,
  );
  return porMundo.length + teo.length;
}
```

En `index.ts`, importa `type Db` de `./db/client.js` y
`rellenarProtagonistaMenor` de `./db/migrate.js`, y añade antes de `arrancar`:

```ts
/**
 * Lo que hace el arranque con la base ya migrada. Cargar los mundos va
 * primero y, si un mundo falla, el servidor no arranca. Sembrar los vínculos
 * (con su tipo) y rellenar si el protagonista es menor son extras: si fallan,
 * queda en el log y el servidor arranca igual; un null cuenta como menor, que
 * es el lado seguro. Devuelve los nombres de los mundos cargados.
 */
export async function prepararArranque(db: Db): Promise<string[]> {
  const cargados = await cargarMundosDeDisco(db);
  try {
    await sembrarVinculosEnPartidasExistentes(db);
  } catch (err) {
    console.error('No se pudieron sembrar los vínculos en partidas existentes:', err);
  }
  try {
    const rellenadas = await rellenarProtagonistaMenor(db);
    if (rellenadas > 0) console.log(`  Partidas con la edad del protagonista rellenada: ${rellenadas}`);
  } catch (err) {
    console.error('No se pudo rellenar si el protagonista es menor:', err);
  }
  return cargados;
}
```

y en `arrancar` sustituye las líneas 58-66 (la carga y el `try` de sembrar) por:

```ts
  // Los mundos de /worlds se cargan en cada arranque: así editar un mundo a
  // mano y reiniciar es todo el ciclo de trabajo de contenido que hace falta.
  const cargados = await prepararArranque(ctx.db);
```

- [ ] **Step 4: Comprobar**

Run: `npm run typecheck` y `npx vitest run packages/server/tests/menores.test.ts packages/server/tests/migracion.test.ts packages/server/tests/api.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add packages/server/src/db/migrate.ts packages/server/src/index.ts packages/server/tests/menores.test.ts
git commit -m "F1: el arranque rellena si el protagonista es menor en las partidas existentes

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 8: Crear partida: la edad del protagonista, la pregunta del formulario y los fijos visibles

**Files:**
- Modify: `packages/shared/src/types/api.ts:35-40` (`CrearHistoriaPeticion`)
- Modify: `packages/shared/src/types/mundo.ts` (`fijosPublicos`, tras `FijosPersonaje`)
- Modify: `packages/server/src/rutas.ts:108-111` y `:128-171`
- Modify: `packages/server/src/servicios/historia.ts:222`
- Modify: `packages/web/src/lib/api.ts:105-110`, `packages/web/src/componentes/Biblioteca.tsx:152-215`
- Modify: `packages/server/tests/api.test.ts:49-61` (`crearHistoriaDePrueba`)
- Test: `packages/server/tests/api.test.ts`, `packages/web/tests/api.test.ts`

**Interfaces:**
- Consumes: `Mundo.protagonista`, `MundoResumen.protagonista`,
  `Historia.protagonistaMenor` (Task 3).
- Produces:
  - `CrearHistoriaPeticion.protagonistaAdulto?: boolean` (respuesta a «¿Tu
    personaje es mayor de edad?»; solo cuenta en mundos `"libre"`);
  - `fijosPublicos(fijos: FijosPersonaje): FijosPersonaje` (sin las entradas
    `secreto: true`);
  - `POST /api/historias`: `"si"` → true, `"no"` → false, `"libre"` →
    `!protagonistaAdulto`, o 400 si falta.

- [ ] **Step 1: Escribir las pruebas que fallan.** En
  `packages/server/tests/api.test.ts`: `crearHistoriaDePrueba` añade
  `protagonistaAdulto: true,` a su `payload` (el tren es `"libre"`); importa
  `type FijosPersonaje` de `@umbral/shared`. Al final:

```ts
describe('la edad del protagonista', () => {
  const crear = (mundoId: string, extra: Record<string, unknown> = {}) =>
    app.inject({
      method: 'POST',
      url: '/api/historias',
      headers: auth(),
      payload: { mundoId, nombreJugador: 'Nadie', descripcionJugador: 'Alguien que acaba de llegar.', ...extra },
    });
  const menorDe = async (id: string) =>
    ((await app.inject({ method: 'GET', url: `/api/historias/${id}`, headers: auth() })).json() as HistoriaCompleta)
      .historia.protagonistaMenor;
  const idDe = (r: { json: () => unknown }) => (r.json() as { id: string }).id;

  it('GET /api/mundos dice qué fija cada mundo', async () => {
    const mundos = (await app.inject({ method: 'GET', url: '/api/mundos', headers: auth() })).json() as MundoResumen[];
    const de = (id: string) => mundos.find((m) => m.id === id)?.protagonista;
    expect(de('ua-el-asiento-vacio')).toEqual({ menor: 'si' });
    expect(de('la-septima-invocacion')).toEqual({ menor: 'no' });
    expect(de('el-ultimo-tren')).toEqual({ menor: 'libre' });
  });

  it('U.A. fija al protagonista como menor aunque se envíe protagonistaAdulto', async () => {
    const r = await crear('ua-el-asiento-vacio', { protagonistaAdulto: true });
    expect(r.statusCode).toBe(201);
    expect(await menorDe(idDe(r))).toBe(true);
  });

  it('La Séptima Invocación lo fija como adulto', async () => {
    const r = await crear('la-septima-invocacion', { protagonistaAdulto: false });
    expect(await menorDe(idDe(r))).toBe(false);
  });

  it('en un mundo libre, sin respuesta no se crea la partida', async () => {
    expect((await crear('el-ultimo-tren')).statusCode).toBe(400);
  });

  it('en un mundo libre, decide la respuesta del formulario', async () => {
    expect(await menorDe(idDe(await crear('el-ultimo-tren', { protagonistaAdulto: true })))).toBe(false);
    expect(await menorDe(idDe(await crear('el-ultimo-tren', { protagonistaAdulto: false })))).toBe(true);
  });

  it('ni la ficha ni la lista de personajes llevan los parentescos secretos', async () => {
    const id = await crearHistoriaDePrueba();
    const conSecretos: FijosPersonaje = {
      menor: false, edad: null, alias: [], rasgos: [],
      parentescos: [
        { con: 'mira', relacion: 'hermano', secreto: true },
        { con: 'bosc', relacion: 'primo', secreto: false },
      ],
      sinParentesco: [{ con: 'sabel', secreto: true }],
    };
    await ctx.db.query(`UPDATE personaje SET fijos = $1 WHERE id = 'orso'`, [JSON.stringify(conSecretos)]);

    const ficha = (await app.inject({
      method: 'GET', url: `/api/historias/${id}/personajes/orso`, headers: auth(),
    })).json() as { personaje: { fijos: FijosPersonaje } };
    expect(ficha.personaje.fijos.parentescos).toEqual([{ con: 'bosc', relacion: 'primo', secreto: false }]);
    expect(ficha.personaje.fijos.sinParentesco).toEqual([]);

    const lista = (await app.inject({
      method: 'GET', url: '/api/mundos/el-ultimo-tren/personajes', headers: auth(),
    })).json() as { id: string; fijos: FijosPersonaje }[];
    expect(JSON.stringify(lista.find((p) => p.id === 'orso')?.fijos)).not.toContain('"secreto":true');

    await cargarMundosDeDisco(ctx.db); // devuelve a Orso sus datos del mundo
  });
});
```

En `packages/web/tests/api.test.ts`, al final:

```ts
describe('crear una historia', () => {
  it('manda la respuesta a «¿Tu personaje es mayor de edad?»', async () => {
    const simulado = fetchQueResponde(201, { id: 'h1' });
    vi.stubGlobal('fetch', simulado);
    await api.crearHistoria({
      mundoId: 'el-ultimo-tren', nombreJugador: 'Ingrid', descripcionJugador: 'Un abrigo que no es suyo.',
      protagonistaAdulto: true,
    });
    const [, init] = simulado.mock.calls[0] as unknown as [string, RequestInit];
    expect(JSON.parse(init.body as string)).toMatchObject({ protagonistaAdulto: true });
  });
});
```

- [ ] **Step 2: Ejecutar y comprobar que falla**

Run: `npx vitest run packages/server/tests/api.test.ts` y `npm run typecheck`
Expected: FAIL: U.A. y el tren dan `null`; el tren sin respuesta da 201; la
ficha trae las entradas secretas. El typecheck falla en
`packages/web/tests/api.test.ts` (`protagonistaAdulto` no existe en el tipo de
`crearHistoria`).

- [ ] **Step 3: Implementar shared.** En `api.ts`, `CrearHistoriaPeticion` gana:

```ts
  /**
   * La respuesta a «¿Tu personaje es mayor de edad?». Solo cuenta si el mundo
   * es 'libre'; en los demás manda el mundo. El servidor la invierte.
   */
  protagonistaAdulto?: boolean;
```

En `mundo.ts`, tras `FijosPersonaje`:

```ts
/**
 * Los fijos sin las entradas secretas. Es lo único que puede salir del
 * servidor hacia el jugador: lo que no se manda no se puede pintar por error.
 */
export function fijosPublicos(fijos: FijosPersonaje): FijosPersonaje {
  return {
    ...fijos,
    parentescos: fijos.parentescos.filter((p) => !p.secreto),
    sinParentesco: fijos.sinParentesco.filter((p) => !p.secreto),
  };
}
```

- [ ] **Step 4: Implementar el servidor.** En `rutas.ts` (importa
  `fijosPublicos` de `@umbral/shared`): la ruta de personajes del mundo pasa a

```ts
  app.get('/api/mundos/:id/personajes', async (peticion) => {
    const { id } = peticion.params as { id: string };
    return (await listarPersonajes(ctx.db, id)).map((p) => ({ ...p, fijos: fijosPublicos(p.fijos) }));
  });
```

En `POST /api/historias`, el esquema del cuerpo gana
`protagonistaAdulto: z.boolean().optional(),` y, tras comprobar que el mundo
existe:

```ts
    // El mundo pone el límite; si lo deja libre, decide la pregunta del formulario.
    let protagonistaMenor: boolean;
    if (mundo.protagonista.menor === 'si') protagonistaMenor = true;
    else if (mundo.protagonista.menor === 'no') protagonistaMenor = false;
    else if (cuerpo.data.protagonistaAdulto === undefined) {
      return respuesta.code(400).send({ error: 'Falta saber si tu personaje es mayor de edad' });
    } else protagonistaMenor = !cuerpo.data.protagonistaAdulto;
```

y el literal de `crearHistoria` pasa de `protagonistaMenor: null,` a
`protagonistaMenor,`. En `servicios/historia.ts:222` (importa `fijosPublicos`):
`personaje: { ...personaje, rasgos, expediente: null, fijos: fijosPublicos(personaje.fijos) },`.

- [ ] **Step 5: Implementar la web.** En `packages/web/src/lib/api.ts`
  (importa `type CrearHistoriaPeticion` de `@umbral/shared`):

```ts
  crearHistoria: (datos: CrearHistoriaPeticion) =>
    pedir<{ id: string }>('/api/historias', { method: 'POST', body: JSON.stringify(datos) }),
```

En `Biblioteca.tsx`, dentro del formulario de nueva partida (junto a los otros
`useState`):

```tsx
  // Solo se pregunta si el mundo no lo fija. En U.A. no hay pregunta: el mundo manda.
  const preguntaEdad = mundo.protagonista.menor === 'libre';
  const [adulto, setAdulto] = useState<boolean | null>(null);
```

la llamada pasa a

```tsx
      const { id } = await api.crearHistoria({
        mundoId: mundo.id,
        nombreJugador: nombre.trim(),
        descripcionJugador: descripcion.trim(),
        ...(preguntaEdad && adulto !== null ? { protagonistaAdulto: adulto } : {}),
      });
```

tras el `div.campo` de la descripción:

```tsx
          {preguntaEdad ? (
            <fieldset className="campo">
              <legend>¿Tu personaje es mayor de edad?</legend>
              <label>
                <input type="radio" name="adulto" checked={adulto === true} onChange={() => setAdulto(true)} /> Sí
              </label>
              <label>
                <input type="radio" name="adulto" checked={adulto === false} onChange={() => setAdulto(false)} /> No
              </label>
            </fieldset>
          ) : null}
```

y el botón:
`disabled={creando || !nombre.trim() || !descripcion.trim() || (preguntaEdad && adulto === null)}`.

- [ ] **Step 6: Comprobar**

Run: `npm run typecheck` y `npx vitest run packages/server/tests/api.test.ts packages/web/tests/api.test.ts`
Expected: sin errores; PASS.

- [ ] **Step 7: Commit**

```bash
git add packages/shared/src/types packages/server/src/rutas.ts packages/server/src/servicios/historia.ts packages/web/src packages/web/tests packages/server/tests/api.test.ts
git commit -m "F1: al crear la partida, la edad del protagonista sale del mundo o del formulario

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 9: El extractor da el `tipo` y el registro levanta el muro

**Files:**
- Modify: `packages/server/src/engine/postproceso.ts:13-22` (imports), `:99-123` (`relaciones` y `entreEllos` de `ExtraccionEsquema`)
- Modify: `packages/server/src/engine/registro.ts:15-34` (imports), `:140-218` (`aplicarEntreEllos`, `aplicarRelaciones`), función nueva `tipoResultante`
- Modify: `packages/server/src/engine/prompts/extractor.ts:150-157`
- Modify: `packages/server/tests/registro-turno.test.ts:104,121,171,187,196-200,209,242`, `packages/server/tests/eval-puntuar.test.ts:30-35` (y lo que señale el typecheck)
- Test: `packages/server/tests/menores.test.ts`

**Interfaces:**
- Consumes: `romanceProhibido` (Task 5), `Relacion.tipo` (Task 2).
- Produces:
  - `ExtraccionEsquema.relaciones[].tipo` y `.entreEllos[].tipo`:
    `z.enum(TIPOS_VINCULO)`, obligatorios;
  - `tipoResultante(propuesto: TipoVinculo, actual: TipoVinculo | undefined): TipoVinculo`
    exportada de `engine/registro.ts`;
  - `aplicarRelaciones` y `aplicarEntreEllos` saltan (y escriben en el log) la
    escritura que `romanceProhibido` rechaza.

- [ ] **Step 1: Escribir las pruebas que fallan.** En `tests/menores.test.ts`,
  amplía los imports: `vi` de `vitest`; `decisionDeEmergencia` y
  `TIPOS_VINCULO` de `@umbral/shared`; `ProveedorSimulado` de
  `../src/llm/simulado.js`; `abrirHistoria` y `jugarTurnoCompleto` de
  `../src/engine/turno.js`; `ExtraccionEsquema` de `../src/engine/postproceso.js`;
  `bloqueEstableExtractor` de `../src/engine/prompts/extractor.js`. Al final:

```ts
const fichaNeutra = {
  titulo: '', afiliacion: '', estado: 'entero', talentos: [], atributos: [], habilidades: [],
  objetos: [], dinero: 100, relacionContigo: { intensidad: 50, naturaleza: 'cordial' },
};

describe('el muro de tipo en lo que escribe el extractor', () => {
  let db: Db;
  let proveedor: ProveedorSimulado;
  beforeEach(async () => {
    ({ db } = await sembrar());
    proveedor = new ProveedorSimulado({ alGenerarFicha: () => fichaNeutra });
    await abrirHistoria(db, HISTORIA_ID, 'Despiertas.');
  });
  afterEach(async () => {
    vi.restoreAllMocks();
    await db.cerrar();
  });

  async function turno(extra: Record<string, unknown>) {
    proveedor.encolarJson(decisionDeEmergencia(['kaede', 'orso']));
    proveedor.encolarTexto('Kaede y Orso se miran sin decir nada.');
    proveedor.encolarJson({ hechos: [], estados: [], siguientePasoDelHilo: null, ...extra });
    return jugarTurnoCompleto({ db, proveedor, historiaId: HISTORIA_ID, entradaJugador: 'Espero.' });
  }
  const hacerMenor = (id: string, nombre: string) =>
    guardarPersonaje(db, { ...personajeDePrueba(id, nombre), fijos: fijosDePrueba(true) });
  const entre = (tipo: string) => ({
    entreEllos: [{ deId: 'orso', aId: 'kaede', direccion: 'sube', tipo, naturaleza: 'se cubren las espaldas', motivo: 'la defendió' }],
  });

  it('un vínculo romantico entre dos menores se rechaza aunque la naturaleza sea neutra, y queda en el log', async () => {
    await hacerMenor('kaede', 'Kaede');
    await hacerMenor('orso', 'Orso');
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    await turno(entre('romantico'));
    expect(await obtenerRelacion(db, HISTORIA_ID, 'orso', 'kaede')).toBeNull();
    expect(log.mock.calls.some((c) => String(c[0]).includes('guardia de menores'))).toBe(true);
  });

  it('una amistad entre menores se guarda', async () => {
    await hacerMenor('kaede', 'Kaede');
    await hacerMenor('orso', 'Orso');
    await turno(entre('amistad'));
    expect((await obtenerRelacion(db, HISTORIA_ID, 'orso', 'kaede'))?.tipo).toBe('amistad');
  });

  it('un vínculo romantico entre dos adultos se guarda', async () => {
    await turno(entre('romantico'));
    expect((await obtenerRelacion(db, HISTORIA_ID, 'orso', 'kaede'))?.tipo).toBe('romantico');
  });

  it.each([true, null])(
    'una relación romantica de un adulto con el protagonista se rechaza si protagonistaMenor es %s',
    async (valor) => {
      await db.query(`UPDATE historia SET protagonista_menor = $2 WHERE id = $1`, [HISTORIA_ID, valor]);
      await turno({
        relaciones: [{ personajeId: 'kaede', direccion: 'sube', peso: 'normal', tipo: 'romantico', naturaleza: 'te mira distinto', motivo: 'la salvaste' }],
      });
      // La ficha crea la relación contigo; el extractor no la pudo cambiar.
      const rel = await obtenerRelacion(db, HISTORIA_ID, 'kaede', JUGADOR);
      expect(rel?.tipo).toBe('otro');
      expect(rel?.naturaleza).toBe('cordial');
    },
  );

  it("'otro' no borra un tipo conocido, y un tipo nuevo lo sustituye", async () => {
    await guardarRelacion(db, {
      id: 'rel-ok', historiaId: HISTORIA_ID, deId: 'orso', aId: 'kaede', tipo: 'rivalidad', naturaleza: 'recelo',
      intensidad: 40, notaReciente: '', ultimoCambio: null, ultimaDireccion: null, observada: true, porRumor: false,
    });
    await turno(entre('otro'));
    expect((await obtenerRelacion(db, HISTORIA_ID, 'orso', 'kaede'))?.tipo).toBe('rivalidad');
    await turno(entre('amistad'));
    expect((await obtenerRelacion(db, HISTORIA_ID, 'orso', 'kaede'))?.tipo).toBe('amistad');
  });

  it('el esquema del extractor exige tipo', () => {
    const sinTipo = {
      hechos: [], estados: [], siguientePasoDelHilo: null,
      entreEllos: [{ deId: 'a', aId: 'b', direccion: 'sube', naturaleza: 'x', motivo: 'y' }],
    };
    expect(ExtraccionEsquema.safeParse(sinTipo).success).toBe(false);
  });

  it('el prompt del extractor explica los seis tipos y ya no prohíbe el romance en bloque', () => {
    const p = bloqueEstableExtractor();
    for (const t of TIPOS_VINCULO) expect(p).toContain(`'${t}'`);
    expect(p).toContain('nunca puede implicar a un menor');
    expect(p).not.toContain('nunca atracción ni romance');
  });
});
```

- [ ] **Step 2: Ejecutar y comprobar que falla**

Run: `npx vitest run packages/server/tests/menores.test.ts`
Expected: FAIL: el esquema todavía descarta el `tipo`, así que el vínculo entre
menores y la relación con el protagonista se guardan (con la naturaleza nueva);
la amistad y el romántico entre adultos quedan en `'otro'`; `amistad` no
sustituye a `rivalidad` (el registro aún usa `actual?.tipo ?? 'otro'`); el
esquema acepta la extracción sin `tipo`; el prompt no explica `tipo`.

- [ ] **Step 3: Implementar el esquema.** En `postproceso.ts` importa
  `TIPOS_VINCULO` de `@umbral/shared`. En `relaciones[]`, tras `peso`, y en
  `entreEllos[]`, tras `direccion`:

```ts
        /** La clase de vínculo. Obligatorio: el motor rechaza 'romantico' con un menor. */
        tipo: z.enum(TIPOS_VINCULO),
```

- [ ] **Step 4: Implementar el registro.** En `engine/registro.ts` importa
  `type TipoVinculo` de `@umbral/shared` y `romanceProhibido` de
  `./menores.js`, y añade tras `MAX_ENTRE_ELLOS`:

```ts
/**
 * El tipo que queda tras un cambio. 'otro' es «no sé»: no borra un tipo que ya
 * se conocía. Cualquier otro valor sustituye al anterior.
 */
export function tipoResultante(propuesto: TipoVinculo, actual: TipoVinculo | undefined): TipoVinculo {
  return propuesto === 'otro' ? (actual ?? 'otro') : propuesto;
}
```

En `aplicarEntreEllos`, tras `const actual = await obtenerRelacion(...)`:

```ts
    const tipo = tipoResultante(r.tipo, actual?.tipo);
    const prohibido = await romanceProhibido(db, historiaId, [r.deId, r.aId], { tipo, texto: r.naturaleza });
    if (prohibido) {
      console.error(`  guardia de menores: no se guarda el vínculo ${r.deId}→${r.aId}: ${prohibido}`);
      continue;
    }
```

y en su `guardarRelacion`, `tipo: actual?.tipo ?? 'otro',` pasa a `tipo,`. En
`aplicarRelaciones`, lo mismo con los implicados `[r.personajeId, JUGADOR]`:

```ts
    const tipo = tipoResultante(r.tipo, actual?.tipo);
    const prohibido = await romanceProhibido(db, historiaId, [r.personajeId, JUGADOR], {
      tipo,
      texto: r.naturaleza,
    });
    if (prohibido) {
      console.error(`  guardia de menores: no se guarda la relación ${r.personajeId}→protagonista: ${prohibido}`);
      continue;
    }
```

y `tipo,` en su `guardarRelacion`.

- [ ] **Step 5: Implementar el prompt.** En `prompts/extractor.ts`, el bloque de
  `entreEllos` (líneas 150-157) pasa a, con el nuevo punto `tipo` detrás:

```
- **entreEllos**: lo que un personaje presente siente por OTRO presente ha
  cambiado por algo que pasó entre ellos en la escena: uno defendió al otro,
  lo dejó en evidencia, lo ignoró cuando importaba. Nunca el protagonista (eso
  va en relaciones). Dirigido: 'deId' es quien siente, 'aId' hacia quién. Como
  mucho tres, y casi siempre ninguno: solo si la prosa lo enseña. La
  naturaleza describe cercanía u hostilidad. Si la relación es romántica, se
  marca con tipo: 'romantico'; nunca puede implicar a un menor. La naturaleza
  describe lo que se ve, nunca un secreto que la escena no haya enseñado.
- **tipo**, en cada cambio de relaciones y de entreEllos: la clase de vínculo.
  'amistad' (afecto o compañerismo), 'rivalidad' (competencia u oposición),
  'familia' (parentesco), 'profesional' (trabajo, mando, servicio o clase),
  'romantico' (atracción o pareja) u 'otro' (ninguna de las anteriores, o no
  está claro). Ante la duda, 'otro': no borra el tipo que ya tenía la relación.
```

(Sin comillas invertidas: `INSTRUCCIONES` es una plantilla de JS.)

- [ ] **Step 6: Ajustar las extracciones guionadas.** En
  `tests/registro-turno.test.ts`, cada objeto de `relaciones` y `entreEllos`
  gana `tipo: 'otro'` (líneas 104, 121, 171, 187, 196-200, 209, 242). En
  `tests/eval-puntuar.test.ts`, los ayudantes `relacion` y `entre` (líneas
  30-35) devuelven también `tipo: 'otro'`. Ejecuta `npm run typecheck` y ajusta
  lo que quede (también en `packages/server/eval/`).

- [ ] **Step 7: Comprobar**

Run: `npm run typecheck` y `npx vitest run packages/server/tests/menores.test.ts packages/server/tests/registro-turno.test.ts packages/server/tests/eval-puntuar.test.ts packages/server/tests/memoria-perdida.test.ts packages/server/tests/turno.test.ts`
Expected: sin errores; PASS.

- [ ] **Step 8: Commit**

```bash
git add -A packages/server/src/engine packages/server/tests packages/server/eval
git commit -m "F1: el extractor marca el tipo de cada vinculo y el registro rechaza el romance con menores

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 10: El Director da el `tipo` de las relaciones del hilo, con su muro

**Files:**
- Modify: `packages/shared/src/types/director.ts:12-14` (imports), `:113-122` (`relacionesDelHilo`), y `DecisionGuardadaEsquema` tras `DecisionDirector` (línea 225)
- Modify: `packages/server/src/db/repos/turno.ts:9`, `:29-45` (`aTurno` lee con `DecisionGuardadaEsquema`)
- Modify: `packages/server/src/engine/postproceso.ts:321-347` (relaciones del hilo)
- Modify: `packages/server/src/engine/prompts/director.ts:91-96`
- Modify: `packages/server/tests/turno.test.ts:271-280,320-328`, `packages/server/tests/motor.test.ts:300-306,331-332,346`
- Test: `packages/shared/tests/director.test.ts`, `packages/server/tests/repos.test.ts`, `packages/server/tests/menores.test.ts`

**Interfaces:**
- Consumes: `tipoResultante` (Task 9), `romanceProhibido` (Task 5).
- Produces:
  - `DecisionDirectorEsquema.relacionesDelHilo[].tipo: z.enum(TIPOS_VINCULO)`,
    obligatorio, sin `z.preprocess`; el array mantiene `.default([])`;
  - `DecisionGuardadaEsquema`: el mismo esquema, con `'otro'` para las
    relaciones del hilo guardadas sin `tipo`. Solo para leer.

- [ ] **Step 1: Escribir las pruebas que fallan.** En
  `packages/shared/tests/director.test.ts` (añade `DecisionGuardadaEsquema` al
  import), al final:

```ts
describe('DecisionGuardadaEsquema', () => {
  const sinTipo = { deId: 'kaede', aId: 'orso', direccion: 'baja', naturaleza: 'recelo', motivo: 'votó en contra' };

  it('una decisión guardada sin tipo en relacionesDelHilo sigue validando y queda en otro', () => {
    const r = DecisionGuardadaEsquema.safeParse({ ...decisionValida(), relacionesDelHilo: [sinTipo] });
    expect(r.success).toBe(true);
    expect(r.data?.relacionesDelHilo[0]?.tipo).toBe('otro');
  });

  it('el esquema que ve el modelo exige tipo', () => {
    expect(DecisionDirectorEsquema.safeParse({ ...decisionValida(), relacionesDelHilo: [sinTipo] }).success).toBe(false);
  });

  it('un tipo que no existe no valida ni al leer', () => {
    expect(
      DecisionGuardadaEsquema.safeParse({ ...decisionValida(), relacionesDelHilo: [{ ...sinTipo, tipo: 'amoroso' }] }).success,
    ).toBe(false);
  });
});
```

En `packages/server/tests/repos.test.ts` (importa `decisionDeEmergencia` y
`type DecisionDirector` de `@umbral/shared` y `obtenerTurno` de
`../src/db/repos/turno.js`), dentro de `describe('árbol de turnos', ...)`:

```ts
  it('una decisión guardada sin tipo en relacionesDelHilo se lee con tipo otro', async () => {
    const vieja = {
      ...decisionDeEmergencia(['kaede']),
      relacionesDelHilo: [{ deId: 'kaede', aId: 'orso', direccion: 'baja', naturaleza: 'recelo', motivo: 'votó en contra' }],
    };
    await guardarTurno(db, {
      id: 't-viejo', historiaId: HISTORIA_ID, padreId: TURNO_RAIZ, indice: 1, entradaJugador: '', prosa: 'x',
      decisionDirector: vieja as unknown as DecisionDirector, notaDelJugador: null, coste: null, escenaId: null,
      sugerencias: [], memoria: 'ok', creadoEn: new Date().toISOString(),
    });
    expect((await obtenerTurno(db, 't-viejo'))?.decisionDirector?.relacionesDelHilo[0]?.tipo).toBe('otro');
  });
```

En `tests/menores.test.ts` (importa `type TipoVinculo` si no está, `guardarHilo`
de `../src/db/repos/hilo.js`, `montarEntradaDirector` de
`../src/engine/precarga.js` y `bloqueEstableDirector` de
`../src/engine/prompts/director.js`), al final:

```ts
describe('el muro de tipo en las relaciones del hilo', () => {
  let db: Db;
  let proveedor: ProveedorSimulado;
  beforeEach(async () => {
    ({ db } = await sembrar());
    proveedor = new ProveedorSimulado({ alGenerarFicha: () => fichaNeutra });
    await abrirHistoria(db, HISTORIA_ID, 'Despiertas.');
    await guardarHilo(db, {
      id: 'consejo', historiaId: HISTORIA_ID, titulo: 'El consejo', descripcion: 'Discuten',
      participantes: ['kaede', 'orso'], estado: 'abierto', siguientePaso: 'Votan', urgencia: 7, ultimoAvance: 0,
    });
  });
  afterEach(async () => {
    vi.restoreAllMocks();
    await db.cerrar();
  });

  async function pasoDelHilo(tipo: TipoVinculo) {
    proveedor.encolarJson({
      ...decisionDeEmergencia(['mira']),
      hiloQueAvanza: { hiloId: 'consejo', paso: 'el consejo discute' },
      relacionesDelHilo: [{ deId: 'kaede', aId: 'orso', direccion: 'baja', tipo, naturaleza: 'votó con él', motivo: 'el consejo' }],
    });
    proveedor.encolarTexto('Mira espera en el pasillo.');
    proveedor.encolarJson({ hechos: [], estados: [], siguientePasoDelHilo: null });
    return jugarTurnoCompleto({ db, proveedor, historiaId: HISTORIA_ID, entradaJugador: 'Espero.' });
  }

  it('rechaza romantico con un menor y deja una línea en el log', async () => {
    await guardarPersonaje(db, { ...personajeDePrueba('kaede', 'Kaede'), fijos: fijosDePrueba(true) });
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    await pasoDelHilo('romantico');
    expect(await obtenerRelacion(db, HISTORIA_ID, 'kaede', 'orso')).toBeNull();
    expect(log.mock.calls.some((c) => String(c[0]).includes('guardia de menores'))).toBe(true);
  });

  it('guarda romantico entre adultos', async () => {
    await pasoDelHilo('romantico');
    expect((await obtenerRelacion(db, HISTORIA_ID, 'kaede', 'orso'))?.tipo).toBe('romantico');
  });

  it('un tipo nuevo sustituye al anterior también en un vínculo ya observado', async () => {
    await guardarRelacion(db, {
      id: 'rel-ko', historiaId: HISTORIA_ID, deId: 'kaede', aId: 'orso', tipo: 'rivalidad', naturaleza: 'aliados',
      intensidad: 50, notaReciente: '', ultimoCambio: null, ultimaDireccion: null, observada: true, porRumor: false,
    });
    await pasoDelHilo('amistad');
    const rel = await obtenerRelacion(db, HISTORIA_ID, 'kaede', 'orso');
    expect(rel?.tipo).toBe('amistad');
    expect(rel?.naturaleza).toBe('aliados'); // fuera de cámara no enseña naturaleza nueva
  });

  it('el prompt del Director explica los seis tipos y ya no prohíbe el romance en bloque', async () => {
    const { entrada } = await montarEntradaDirector(db, { historiaId: HISTORIA_ID, entradaJugador: 'x' });
    const p = bloqueEstableDirector(entrada);
    for (const t of TIPOS_VINCULO) expect(p).toContain(`'${t}'`);
    expect(p).toContain('nunca puede implicar a un menor');
    expect(p).not.toContain('nunca atracción ni romance');
  });
});
```

- [ ] **Step 2: Ejecutar y comprobar que falla**

Run: `npx vitest run packages/shared/tests/director.test.ts packages/server/tests/repos.test.ts packages/server/tests/menores.test.ts`
Expected: FAIL: `DecisionGuardadaEsquema` no existe; la decisión vieja se lee
sin `tipo`; el esquema actual descarta el `tipo` que no conoce, así que el
vínculo del hilo se guarda como `'otro'` aunque haya un menor (la prueba del
rechazo encuentra la fila) y entre adultos no queda `'romantico'`; el prompt no
explica `tipo`.

- [ ] **Step 3: Implementar el esquema.** En
  `packages/shared/src/types/director.ts`, cambia
  `import type { Hecho, Hilo } from './memoria.js';` por
  `import { TIPOS_VINCULO, type Hecho, type Hilo } from './memoria.js';`,
  y antes de `DecisionDirectorEsquema`:

```ts
/** Cómo cambia lo que siente un participante del hilo por otro. */
const RelacionDelHiloEsquema = z.object({
  deId: z.string().min(1),
  aId: z.string().min(1),
  direccion: z.enum(['sube', 'baja']),
  naturaleza: z.string().min(1),
  motivo: z.string().min(1),
  /** La clase de vínculo. Obligatorio: el motor rechaza 'romantico' con un menor. */
  tipo: z.enum(TIPOS_VINCULO),
});
```

y `relacionesDelHilo` queda `z.array(RelacionDelHiloEsquema).default([]),`.
Tras `export type DecisionDirector = ...`:

```ts
/**
 * Para LEER decisiones ya guardadas, nunca para el modelo. Las anteriores a
 * E1 no traen `tipo` en relacionesDelHilo: se les pone 'otro' antes de validar.
 */
export const DecisionGuardadaEsquema = DecisionDirectorEsquema.extend({
  relacionesDelHilo: z
    .array(
      z.preprocess(
        (r) => (r !== null && typeof r === 'object' && !('tipo' in r) ? { ...r, tipo: 'otro' } : r),
        RelacionDelHiloEsquema,
      ),
    )
    .default([]),
});
```

En `db/repos/turno.ts` (importa `DecisionGuardadaEsquema` como valor):

```ts
/**
 * Las decisiones guardadas se leen con su propio esquema: las de antes de E1
 * reciben 'otro' en el tipo de sus relaciones del hilo. Si una decisión muy
 * vieja no valida por otra cosa, se devuelve tal cual, como antes.
 */
function leerDecision(cruda: DecisionDirector | null): DecisionDirector | null {
  if (!cruda) return null;
  const leida = DecisionGuardadaEsquema.safeParse(cruda);
  return leida.success ? leida.data : cruda;
}
```

y `aTurno` usa `decisionDirector: leerDecision(fila.decision_director),`.

- [ ] **Step 4: Implementar el post-proceso.** En `postproceso.ts` importa
  `tipoResultante` de `./registro.js` (junto a `aplicarRegistro`) y
  `romanceProhibido` de `./menores.js`. El bucle de `decision.relacionesDelHilo`:

```ts
      for (const r of decision.relacionesDelHilo) {
        const actual = await obtenerRelacion(db, historiaId, r.deId, r.aId);
        const tipo = tipoResultante(r.tipo, actual?.tipo);
        const prohibido = await romanceProhibido(db, historiaId, [r.deId, r.aId], { tipo, texto: r.naturaleza });
        if (prohibido) {
          console.error(`  guardia de menores: no se guarda el vínculo de hilo ${r.deId}→${r.aId}: ${prohibido}`);
          continue;
        }
        const id = actual?.id ?? nuevoId('rel');
        const desde = actual?.intensidad ?? RELACION_DESCONOCIDO;
        await registrarCambio(db, turnoId, 'relacion', [id]);
        const intensidad = acotar100(desde + cambioRelacion(desde, r.direccion));
        if (actual?.observada) {
          // Ya lo había visto el jugador: fuera de cámara solo se mueven la
          // intensidad y el tipo, sin enseñarle naturaleza nueva ni triángulo.
          await guardarRelacion(db, { ...actual, intensidad, notaReciente: r.motivo, tipo });
        } else {
          await guardarRelacion(db, {
            id,
            historiaId,
            deId: r.deId,
            aId: r.aId,
            tipo,
            naturaleza: r.naturaleza.trim() || actual?.naturaleza || 'desconocido',
            intensidad,
            notaReciente: r.motivo,
            ultimoCambio: indice,
            ultimaDireccion: r.direccion,
            // Fuera de cámara: el jugador no lo ha visto.
            observada: false,
            porRumor: actual?.porRumor ?? false,
          });
        }
      }
```

- [ ] **Step 5: Implementar el prompt.** En `prompts/director.ts`, las líneas
  91-96 pasan a:

```
Si el paso del hilo cambia lo que sienten entre sí sus participantes (una
discusión en el consejo, un favor, una traición), decláralo en
relacionesDelHilo: quién siente, hacia quién, sube o baja, de qué tipo y por
qué. Como mucho dos. Solo entre participantes del hilo, nunca el
protagonista. La naturaleza describe cercanía u hostilidad. Si la relación es
romántica, se marca con tipo: 'romantico'; nunca puede implicar a un menor.
La naturaleza describe lo que se ve, nunca un secreto.

'tipo' es la clase de vínculo: 'amistad' (afecto o compañerismo), 'rivalidad'
(competencia u oposición), 'familia' (parentesco), 'profesional' (trabajo,
mando, servicio o clase), 'romantico' (atracción o pareja) u 'otro' (ninguna
de las anteriores, o no está claro). Ante la duda, 'otro'.
```

- [ ] **Step 6: Ajustar los literales.** `tests/turno.test.ts:271-280` y
  `:320-328`: cada objeto de `relacionesDelHilo` gana `tipo: 'otro',`.
  `tests/motor.test.ts`: el ayudante `rel` (líneas 300-306) gana
  `tipo: 'otro' as const,` y los objetos de las líneas 331-332 y 346, `tipo: 'otro'`.

- [ ] **Step 7: Comprobar**

Run: `npm run typecheck` y `npx vitest run packages/shared/tests/director.test.ts packages/server/tests/repos.test.ts packages/server/tests/menores.test.ts packages/server/tests/turno.test.ts packages/server/tests/motor.test.ts packages/server/tests/director.test.ts packages/server/tests/llm.test.ts`
Expected: sin errores; PASS.

- [ ] **Step 8: Commit**

```bash
git add -A packages/shared packages/server/src packages/server/tests
git commit -m "F1: el Director marca el tipo de las relaciones del hilo, con su muro y lectura de decisiones viejas

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 11: El Director y el Narrador ven el `tipo` de los vínculos, en palabras

**Files:**
- Modify: `packages/shared/src/types/director.ts:299` (`EntradaDirector.vinculos[]`)
- Modify: `packages/server/src/engine/precarga.ts:153-162`
- Modify: `packages/server/src/engine/registro-texto.ts:10`, `:37-48` (`palabraDeTipo`, `vinculoEnPalabras`)
- Modify: `packages/server/src/engine/prompts/director.ts:346-353`
- Modify: `packages/server/tests/director.test.ts:295-297` (vínculo esperado con `tipo`)
- Test: `packages/server/tests/director.test.ts`, `packages/server/tests/motor.test.ts`

**Interfaces:**
- Consumes: `Relacion.tipo` (Task 2), `TipoVinculo` (Task 1).
- Produces:
  - `EntradaDirector.vinculos[]: { deId; aId; intensidad; nivel; naturaleza; tipo: TipoVinculo }`;
  - `palabraDeTipo(tipo: TipoVinculo): string | null` en `engine/registro-texto.ts`
    (`romantico` → «romántico», `otro` → null).

- [ ] **Step 1: Escribir las pruebas que fallan.** En
  `tests/director.test.ts`, el `toEqual` de `entrada.vinculos` (línea 295-297)
  pasa a esperar `tipo: 'otro'` en el objeto, y la línea del mensaje sigue igual
  (`otro` no se escribe). Tras esa prueba:

```ts
  it('ve el tipo del vínculo como palabra', async () => {
    const { db } = await sembrar();
    await guardarRelacion(db, {
      id: 'rel-ko', historiaId: HISTORIA_ID, deId: 'kaede', aId: 'orso', tipo: 'rivalidad',
      naturaleza: 'le debe una', intensidad: 30, notaReciente: '', ultimoCambio: null,
      ultimaDireccion: null, observada: false, porRumor: false,
    });
    const { entrada } = await montarEntradaDirector(db, { historiaId: HISTORIA_ID, entradaJugador: 'x' });
    expect(entrada.vinculos[0]?.tipo).toBe('rivalidad');
    expect(mensajeVolatilDirector(entrada)).toContain('[kaede] → [orso]: 30 (recelo), rivalidad, le debe una');
    await db.cerrar();
  });
```

En `tests/motor.test.ts`, tras «le dice lo que hay entre dos personajes en
escena, en palabras y sin cifra» (que con `tipo: 'otro'` sigue esperando
`'Kaede con Orso: recelo, le debe una.'`):

```ts
  it('el tipo del vínculo llega al Narrador como palabra', async () => {
    await guardarRelacion(db, {
      id: 'rel-ko', historiaId: HISTORIA_ID, deId: 'kaede', aId: 'orso', tipo: 'familia',
      naturaleza: 'le debe una', intensidad: 30, notaReciente: '', ultimoCambio: null,
      ultimaDireccion: null, observada: false, porRumor: false,
    });
    const { entrada, candidatos } = await montarEntradaDirector(db, { historiaId: HISTORIA_ID, entradaJugador: 'x' });
    const contexto = await montarContextoNarracion(
      db, HISTORIA_ID, entrada,
      decision({ enEscena: [{ personajeId: 'kaede', motivo: 'sigue aquí' }, { personajeId: 'orso', motivo: 'sigue aquí' }] }),
      candidatos, SIN_RITMO,
    );
    expect(mensajeVolatilNarrador(contexto)).toContain('Kaede con Orso: recelo, familia, le debe una.');
  });

  it('palabraDeTipo: romántico con tilde, y otro no se escribe', () => {
    expect(palabraDeTipo('romantico')).toBe('romántico');
    expect(palabraDeTipo('profesional')).toBe('profesional');
    expect(palabraDeTipo('otro')).toBeNull();
  });
```

(importa `palabraDeTipo` de `../src/engine/registro-texto.js`).

- [ ] **Step 2: Ejecutar y comprobar que falla**

Run: `npx vitest run packages/server/tests/director.test.ts packages/server/tests/motor.test.ts`
Expected: FAIL: `vinculos[0].tipo` undefined; el mensaje no lleva «rivalidad»
ni «familia»; `palabraDeTipo` no existe.

- [ ] **Step 3: Implementar.** En `director.ts` (shared), el import de
  `./memoria.js` gana `type TipoVinculo`, y el tipo de `vinculos`:

```ts
  /** Lo que sienten entre sí los que están en escena, con cifras (0-100, 50 neutral). */
  vinculos: { deId: string; aId: string; intensidad: number; nivel: string; naturaleza: string; tipo: TipoVinculo }[];
```

En `precarga.ts`, el `.map` de `vinculos` añade `tipo: r.tipo,`. En
`registro-texto.ts` (importa `type TipoVinculo`):

```ts
const PALABRA_DE_TIPO: Record<TipoVinculo, string | null> = {
  amistad: 'amistad',
  rivalidad: 'rivalidad',
  familia: 'familia',
  profesional: 'profesional',
  romantico: 'romántico',
  otro: null,
};

/** El tipo de un vínculo como palabra, para los prompts. 'otro' no se escribe. */
export function palabraDeTipo(tipo: TipoVinculo): string | null {
  return PALABRA_DE_TIPO[tipo];
}
```

y `vinculoEnPalabras` devuelve:

```ts
  const tipo = palabraDeTipo(r.tipo);
  return `${nombreDe} con ${nombreA}: ${nivel}${tipo ? `, ${tipo}` : ''}${motivo}.`;
```

En `prompts/director.ts` (importa `palabraDeTipo` de `../registro-texto.js`),
el `.map` de los vínculos:

```ts
        .map((v) => {
          const tipo = palabraDeTipo(v.tipo);
          return `- [${v.deId}] → [${v.aId}]: ${v.intensidad} (${v.nivel})${tipo ? `, ${tipo}` : ''}, ${v.naturaleza}`;
        })
```

- [ ] **Step 4: Comprobar**

Run: `npm run typecheck` y `npx vitest run packages/server/tests/director.test.ts packages/server/tests/motor.test.ts packages/server/tests/ecos-pasada.test.ts packages/server/tests/coste-contexto.test.ts`
Expected: sin errores; PASS (`eval/contexto.ts` y `ecos-pasada.test.ts`
construyen `vinculos: []` y no cambian).

- [ ] **Step 5: Commit**

```bash
git add -A packages/shared/src/types/director.ts packages/server/src/engine packages/server/tests
git commit -m "F1: el Director y el Narrador reciben el tipo de los vinculos como palabra

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 12: La puerta de F1

Esta tarea la hace el **controlador**: toca una copia de los datos reales y,
en el Step 7, gasta dinero real.

- [ ] **Step 1:** `npm run typecheck`. Expected: sin errores.
- [ ] **Step 2:** `npx vitest run`, una sola vez (~10 min), sin dejar procesos
  en segundo plano. Expected: todo PASS. Si algo falla, se arregla y se
  ejecutan solo los archivos afectados; la suite completa no se repite salvo que
  el arreglo toque el motor.
- [ ] **Step 3: Las pruebas de la puerta**, aparte, para el informe:
  `npx vitest run packages/server/tests/menores.test.ts packages/server/tests/efecto.test.ts packages/server/tests/migracion.test.ts packages/server/tests/mundo.test.ts packages/server/tests/llamada.test.ts`.
  Expected: PASS. Y `grep -rn "nunca atracción ni romance" packages/server/src`
  solo encuentra `engine/prompts/ecos.ts:12` (es de F5).
- [ ] **Step 4: Comprobar el servidor del usuario.**
  `curl -s http://localhost:8787/api/historias`. Si responde, **no** se copia ni
  se arranca nada: parar aquí y avisar al usuario.
- [ ] **Step 5: La migración sobre una copia, antes de cualquier arranque con
  datos reales.** En Bash, primero
  `S="C:/Users/renat/AppData/Local/Temp/claude/16bd30f3b9d41a37/76e8ec51-c3b7-491e-829a-9aad632d5d09/scratchpad"`:
  1. `cp -r "C:/Users/renat/Searches/Claude skills/packages/server/datos" "$S/datos-f1"`.
     Todo lo que sigue usa `$S/datos-f1/umbral`; la original no se vuelve a tocar.
  2. Crea `$S/comprobar-f1.ts`:

```ts
/**
 * Comprueba la migración de F1 sobre una COPIA de los datos, nunca la original.
 *   npx tsx <S>/comprobar-f1.ts antes   <copia>/umbral <S>/f1-antes.json
 *   npx tsx <S>/comprobar-f1.ts aplicar <copia>/umbral
 *   npx tsx <S>/comprobar-f1.ts despues <copia>/umbral <S>/f1-antes.json
 *   npx tsx <S>/comprobar-f1.ts rebobinar <copia>/umbral
 * No imprime nombres ni textos de las partidas: solo ids y recuentos.
 */
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { isDeepStrictEqual } from 'node:util';

const RAIZ = 'C:/Users/renat/Searches/Claude skills';
const desde = (ruta: string) => import(pathToFileURL(join(RAIZ, ruta)).href);
const { crearDb } = await desde('packages/server/src/db/client.ts');
const { migrar } = await desde('packages/server/src/db/migrate.ts');
const { prepararArranque } = await desde('packages/server/src/index.ts');
const { vinculosInicialesDe } = await desde('packages/server/src/worlds/loader.ts');

const [modo, ruta, rutaAntes] = process.argv.slice(2);
if (!ruta || ruta.replaceAll('\\', '/').includes('packages/server/datos')) {
  console.error('Pasa la ruta de la COPIA, nunca la de packages/server/datos.');
  process.exit(1);
}

type Fila = Record<string, unknown>;
const db = await crearDb({ tipo: 'pglite', ruta });
const filas = async (tabla: 'historia' | 'relacion'): Promise<Fila[]> =>
  (await db.query(`SELECT to_jsonb(t) AS fila FROM ${tabla} t ORDER BY id`)).rows.map((r: { fila: Fila }) => r.fila);
const cuentas = async () =>
  (await db.query(
    `SELECT (SELECT count(*) FROM turno)::int AS turnos, (SELECT count(*) FROM hecho)::int AS hechos,
            (SELECT count(*) FROM efecto_turno)::int AS efectos`,
  )).rows[0];

try {
  if (modo === 'antes') {
    const datos = { historias: await filas('historia'), relaciones: await filas('relacion'), cuentas: await cuentas() };
    await writeFile(rutaAntes!, JSON.stringify(datos));
    console.log(`antes: ${datos.historias.length} partidas, ${datos.relaciones.length} relaciones`, datos.cuentas);
  } else if (modo === 'aplicar') {
    await migrar(db);
    console.log('mundos cargados:', await prepararArranque(db));
  } else if (modo === 'despues') {
    const antes = JSON.parse(await readFile(rutaAntes!, 'utf8')) as { historias: Fila[]; relaciones: Fila[]; cuentas: unknown };
    const fallos: string[] = [];
    const resumen: Record<string, number> = {};

    const historias = new Map((await filas('historia')).map((f) => [f.id, f]));
    for (const h of antes.historias) {
      const ahora = historias.get(h.id);
      if (!ahora) { fallos.push(`falta la partida ${h.id}`); continue; }
      const { protagonista_menor: menor, ...resto } = ahora;
      if (!isDeepStrictEqual(resto, h)) fallos.push(`la partida ${h.id} cambió en algo más que protagonista_menor`);
      const esperado =
        h.mundo_id === 'ua-el-asiento-vacio' ? true
        : h.mundo_id === 'la-septima-invocacion' ? false
        // NFC: si el nombre está guardado con otra normalización, el SQL no lo
        // encuentra y esta comprobación lo delata en vez de ocultarlo.
        : h.mundo_id === 'el-ultimo-tren' && String(h.nombre_jugador).normalize('NFC') === 'Teo Marén' ? false
        : null;
      if (menor !== esperado) fallos.push(`${h.id} (${h.mundo_id}): protagonista_menor = ${menor}, se esperaba ${esperado}`);
      const clave = `${h.mundo_id}: ${menor}`;
      resumen[clave] = (resumen[clave] ?? 0) + 1;
    }

    const tipoDelMundo = new Map<string, string>();
    for (const h of antes.historias) {
      for (const v of await vinculosInicialesDe(h.mundo_id as string)) {
        tipoDelMundo.set(`${h.id}__${v.deId}__${v.aId}`, v.tipo);
      }
    }
    const relaciones = new Map((await filas('relacion')).map((f) => [f.id, f]));
    let rellenadas = 0;
    for (const r of antes.relaciones) {
      const ahora = relaciones.get(r.id);
      if (!ahora) { fallos.push(`falta la relación ${r.id}`); continue; }
      const { tipo, ...resto } = ahora;
      if (!isDeepStrictEqual(resto, r)) fallos.push(`la relación ${r.id} cambió en algo más que tipo`);
      const esperado = tipoDelMundo.get(r.id as string) ?? 'otro';
      if (tipo !== esperado) fallos.push(`${r.id}: tipo ${tipo}, se esperaba ${esperado}`);
      if (tipo !== 'otro') rellenadas++;
    }
    const nuevas = relaciones.size - antes.relaciones.length;
    if (!isDeepStrictEqual(await cuentas(), antes.cuentas)) fallos.push('cambió el número de turnos, hechos o efectos');

    console.log('protagonista_menor por mundo:', resumen);
    console.log(`relaciones con tipo del mundo: ${rellenadas}; relaciones nuevas sembradas: ${nuevas}`);
    for (const f of fallos) console.error('  FALLO', f);
    console.log(fallos.length === 0 ? 'Migración correcta.' : `${fallos.length} fallos`);
    process.exitCode = fallos.length ? 1 : 0;
  } else if (modo === 'rebobinar') {
    // Deshace y rehace el último turno de cada partida: sus instantáneas son de antes de F1.
    const { activarTurno, rebobinar } = await desde('packages/server/src/engine/rebobinado.ts');
    const { rows } = await db.query(
      `SELECT h.id AS historia, h.turno_actual_id AS hoja
         FROM historia h JOIN turno t ON t.id = h.turno_actual_id
        WHERE t.padre_id IS NOT NULL`,
    );
    for (const { historia, hoja } of rows as { historia: string; hoja: string }[]) {
      await rebobinar(db, historia, hoja);
      await activarTurno(db, historia, hoja);
    }
    console.log(`rebobinado y vuelto a activar el último turno de ${rows.length} partidas`);
  } else {
    console.error('modo: antes | aplicar | despues | rebobinar');
    process.exitCode = 1;
  }
} finally {
  await db.cerrar();
}
```

  3. `npx tsx "$S/comprobar-f1.ts" antes "$S/datos-f1/umbral" "$S/f1-antes.json"`.
  4. `npx tsx "$S/comprobar-f1.ts" aplicar "$S/datos-f1/umbral"` (es el primer
     arranque: lo mismo que `arrancar()` menos escuchar).
  5. `npx tsx "$S/comprobar-f1.ts" despues "$S/datos-f1/umbral" "$S/f1-antes.json"`.
     Expected: «Migración correcta.» U.A. en true, La Séptima Invocación en
     false, Teo Marén en false, cualquier otra del tren en null; los vínculos
     sembrados con el tipo del mundo; nada más cambiado. Si Teo Marén sale null,
     su nombre está guardado con otra normalización Unicode: se cambia la
     condición a `normalize(nombre_jugador, NFC) = 'Teo Marén'`, se añade una
     prueba y se repite desde el punto 1 con una copia nueva.
  6. Segundo arranque: repite 4 y 5. Expected: igual (idempotente). Si
     «relaciones nuevas sembradas» no es 0, se avisa al autor (un mundo ganó
     vínculos desde el último arranque); no es un fallo.
- [ ] **Step 6: El rebobinado sobre la copia.** Con la copia ya migrada:
  `npx tsx "$S/comprobar-f1.ts" rebobinar "$S/datos-f1/umbral"` y después otra
  vez `npx tsx "$S/comprobar-f1.ts" despues "$S/datos-f1/umbral" "$S/f1-antes.json"`.
  Expected: el rebobinado no lanza (con el `ponerFilaEn` viejo, rehacer una
  relación creada antes de F1 fallaba por `tipo` NOT NULL) y el segundo
  `despues` sigue en «Migración correcta.»: `protagonista_menor` y los `tipo` no
  se pierden. Es lo que prueba la Task 4 sobre instantáneas reales.
- [ ] **Step 7: Partida real corta** (CLAUDE.md: los cambios de motor se validan
  jugando contra la API antes de unir a `master`). Avisa al autor del gasto
  previsto, unos 0,40 USD, y espera su visto bueno.
  1. Arranca el servidor sobre la copia, en segundo plano: desde la raíz,
     `RUTA_PGLITE="$S/datos-f1/umbral" CLAVE_ACCESO=<clave temporal generada para esta sesión> PROVEEDOR_MODELO=anthropic npm run dev:servidor`.
     La clave de la API la carga el servidor desde `.env` sin que nadie lo lea.
     Si el arranque falla por un mundo, es la Task 6 funcionando: se lee el
     mensaje y se arregla el mundo.
  2. Con el script de turnos del scratchpad (el de F0 si sigue ahí; si no, uno
     nuevo que haga `POST /api/entrar` con la clave temporal,
     `POST /api/historias` en `el-ultimo-tren` con `protagonistaAdulto: true` y
     tres `POST /api/historias/:id/turnos` esperando el evento final de cada
     uno), juega 3 turnos.
  3. Comprueba con `GET /api/historias/:id` que `historia.protagonistaMenor` es
     false y los 3 turnos tienen `memoria = 'ok'`; con `npm run coste` que no hay
     filas `otro`; y en el log del servidor que no hay errores de validación del
     extractor ni del Director por `tipo`.
  4. Prueba también `POST /api/historias` en `ua-el-asiento-vacio` (sin jugar):
     `protagonistaMenor` true.
  5. Mira el formulario: con el servidor propio y `npm run dev:web`, en la
     biblioteca, El último tren pregunta «¿Tu personaje es mayor de edad?» y no
     deja empezar sin respuesta; U.A. y La Séptima Invocación no preguntan.
- [ ] **Step 8: Limpiar.** Para el servidor propio y el de la web. Borra las
  partidas de prueba, `$S/datos-f1`, `$S/f1-antes.json` y los scripts. Las
  partidas del usuario no se tocan.
- [ ] **Step 9: Informar al autor** con: el resultado de la suite, el resumen
  del Step 5 (partidas por mundo y valor, relaciones con tipo rellenado), el
  rebobinado y la partida real. **Puerta:** los mundos cargan y pasan las
  pruebas de la migración, del rebobinado y del muro de `tipo`.

---

## Al terminar la fase

- `npm run typecheck` y las pruebas de la fase en verde; la suite completa ya
  pasó en la Task 12.
- Fast-forward de `f1-datos-fijos` a `master` (`git switch master && git merge --ff-only f1-datos-fijos`)
  y `git push origin master`, avisando al autor (CLAUDE.md).
- Avisar al autor de que el primer arranque con su servidor rellenará
  `protagonista_menor` y el `tipo` de los vínculos sembrados (ya comprobado sobre
  la copia), y de que conviene una copia de `packages/server/datos/` hecha por
  él antes de ese arranque (vuelta atrás: el commit anterior más esa copia).
- Lo siguiente es F2 (el banco), con su propio plan.

---

## Datos propuestos (Task 1)

Fuentes: la reseña, el expediente y `anclaVisual` de `personajes.json`, la
biblia y `mundo.json`. Ningún parentesco entre personajes aparece en los tres
mundos, ni en el texto público ni en los expedientes: todas las listas
`parentescos` quedan vacías y no hay ninguna entrada `secreto: true`. Lo
señalado con ⚠ son decisiones por la regla «si no se puede decidir, menor»; van
en las preguntas para el autor.

### `mundo.json`

| Mundo | `protagonista` |
|---|---|
| `ua-el-asiento-vacio` | `{ "menor": "si" }` |
| `la-septima-invocacion` | `{ "menor": "no" }` |
| `el-ultimo-tren` | `{ "menor": "libre" }` |

### El último tren (`worlds/el-ultimo-tren/personajes.json`)

| id | `fijos` | De dónde sale |
|---|---|---|
| orso | `{ "menor": false, "edad": null }` | «Hombre de unos cincuenta años» |
| mira | `{ "menor": false, "edad": null }` | «Treinta y pocos»; recuerda un trabajo |
| bosc | `{ "menor": false, "edad": null, "alias": ["el doctor"] }` | «Sesenta y largos»; «el doctor Bosc» en la biblia |
| sabel | `{ "menor": true, "edad": null }` | «Parece una niña», «Aparenta nueve o diez años»; su edad real no se sabe ⚠ |
| nuno | `{ "menor": false, "edad": null }` | «Cuarenta y tantos» |
| hanne | `{ "menor": false, "edad": 30 }` | «Treinta años» |
| teodor | `{ "menor": false, "edad": 60 }` | «Sesenta» |
| ilse | `{ "menor": false, "edad": null }` | «Anciana menuda» |
| vasi | `{ "menor": false, "edad": null }` | «Treinta y pocos» |
| rosalind | `{ "menor": false, "edad": 50 }` | «Cincuenta» |
| afinador | `{ "menor": true, "edad": null }` | «Edad indefinible»; nada dice si es adulto ⚠ |
| pell | `{ "menor": false, "edad": null, "alias": ["el secretario del maquinista"] }` | «El señor Pell dice ser el secretario del maquinista» |

Vínculos (`de → a: tipo`):
orso → mira: otro · orso → nuno: rivalidad · orso → bosc: amistad · orso → sabel: otro ·
mira → orso: rivalidad · mira → nuno: rivalidad ·
bosc → orso: otro · bosc → nuno: otro · bosc → sabel: amistad ·
sabel → bosc: amistad · sabel → teodor: amistad · sabel → orso: otro ·
nuno → orso: rivalidad · nuno → mira: otro ·
hanne → vasi: otro · hanne → bosc: otro ·
teodor → sabel: amistad · teodor → mira: otro ·
ilse → sabel: otro · ilse → orso: otro ·
vasi → mira: otro · vasi → hanne: otro ·
rosalind → orso: otro · rosalind → mira: otro ·
afinador → sabel: otro · afinador → orso: otro ·
pell → orso: profesional · pell → nuno: rivalidad (28).

### La Séptima Invocación (`worlds/la-septima-invocacion/personajes.json`)

La regla del mundo: «Todos los invocados son adultos, de diecinueve a cincuenta
y dos años». Nadie del elenco es menor.

| id | `fijos` | De dónde sale |
|---|---|---|
| aurelia | `{ "menor": false, "edad": 28, "alias": ["la princesa"], "sinParentesco": [{ "con": "oberon" }] }` | «veintiocho años»; «la princesa Aurelia»; caso «su hermano Oberon» del banco |
| ysolde | `{ "menor": false, "edad": null, "alias": ["la archimaga"], "rasgos": ["el bastón"] }` | «sesenta y tantos»; «La archimaga» en los hilos; «La del bastón» en la escena inicial |
| haruto | `{ "menor": false, "edad": 34 }` | «treinta y cuatro años» |
| valentina | `{ "menor": false, "edad": 27 }` | «veintisiete años» |
| marcus | `{ "menor": false, "edad": 41, "alias": ["el exmilitar"] }` | «cuarenta y un años»; «Exmilitar» (el diseño) |
| oberon | `{ "menor": false, "edad": null, "alias": ["el sumo sacerdote"], "sinParentesco": [{ "con": "aurelia" }] }` | «cincuenta y pocos»; «Su sumo sacerdote, Oberon Kaels» |
| lin | `{ "menor": false, "edad": 19 }` | «diecinueve años» |
| dmitri | `{ "menor": false, "edad": 52 }` | «cincuenta y dos años» |
| elise | `{ "menor": false, "edad": 23 }` | «veintitrés años» |
| brenna | `{ "menor": false, "edad": 40 }` | «cuarenta años» |
| pip | `{ "menor": false, "edad": null }` | «cuarenta y tantos» |
| corvin | `{ "menor": false, "edad": 50, "alias": ["el duque"] }` | «Cincuenta años»; «El duque Corvin Ashgrave» |
| kestrel | `{ "menor": false, "edad": null }` | «treinta y tantos» |
| tobias | `{ "menor": false, "edad": 60 }` | «Sesenta años» |
| sin-sombra | `{ "menor": false, "edad": null }` | «entre treinta y cincuenta» |

Vínculos:
aurelia → ysolde: profesional · aurelia → corvin: rivalidad · aurelia → valentina: otro · aurelia → brenna: profesional ·
ysolde → aurelia: profesional · ysolde → oberon: profesional · ysolde → haruto: otro ·
haruto → ysolde: otro · haruto → oberon: otro · haruto → valentina: amistad ·
valentina → aurelia: rivalidad · valentina → oberon: rivalidad · valentina → marcus: amistad ·
marcus → aurelia: rivalidad · marcus → oberon: rivalidad · marcus → corvin: rivalidad · marcus → lin: amistad ·
oberon → aurelia: profesional · oberon → ysolde: profesional · oberon → corvin: rivalidad · oberon → tobias: profesional ·
lin → marcus: amistad · lin → dmitri: amistad ·
dmitri → lin: amistad · dmitri → elise: otro ·
elise → aurelia: otro · elise → valentina: rivalidad ·
brenna → aurelia: profesional · brenna → corvin: rivalidad · brenna → marcus: otro ·
pip → aurelia: profesional · pip → ysolde: profesional ·
corvin → aurelia: rivalidad · corvin → oberon: rivalidad ·
kestrel → tobias: profesional · kestrel → haruto: profesional ·
tobias → kestrel: profesional · tobias → oberon: profesional · tobias → corvin: rivalidad (39).

### U.A. (`worlds/ua-el-asiento-vacio/personajes.json`)

Los estudiantes son menores (biblia: «Son menores»). La edad solo donde el
`anclaVisual` la da para ese alumno.

| id | `fijos` | De dónde sale |
|---|---|---|
| aizawa | `{ "menor": false, "edad": null, "alias": ["Eraser Head"] }` | tutor; «Treinta y tantos»; «Shota Aizawa (Eraser Head)» |
| midoriya | `{ "menor": true, "edad": 16 }` | alumno; «Dieciséis años» |
| bakugo | `{ "menor": true, "edad": 16 }` | alumno; «Dieciséis» |
| todoroki | `{ "menor": true, "edad": 16 }` | alumno; «Dieciséis» |
| uraraka | `{ "menor": true, "edad": 16 }` | alumna; «Dieciséis» |
| iida, tsuyu, kirishima, momo, jiro, kaminari, mina, sero, tokoyami, shoji, ojiro, koda, sato, aoyama, hagakure, mineta, shinso | `{ "menor": true, "edad": null }` | alumnos de 1-A (Shinso, de Estudios Generales) |
| monoma, kendo | `{ "menor": true, "edad": null }` | alumnos de 1-B |
| kurogi | `{ "menor": true, "edad": null, "alias": ["la alumna del asiento vacío"] }` | alumna; su reseña |
| allmight | `{ "menor": false, "edad": null, "alias": ["All Might"] }` | profesor |
| nezu | `{ "menor": false, "edad": null, "alias": ["el director"] }` | «El director Nezu» |
| recovery | `{ "menor": false, "edad": null }` | «Anciana diminuta» |
| presentmic | `{ "menor": false, "edad": null }` | profesor |
| midnight | `{ "menor": false, "edad": null }` | profesora |
| hanae | `{ "menor": false, "edad": null, "alias": ["la periodista"] }` | «Treinta y pocos»; «La periodista» en los hilos |

Vínculos (ninguno romántico; los alumnos son menores):
aizawa → bakugo: profesional · aizawa → nezu: profesional · aizawa → midoriya: profesional ·
midoriya → bakugo: amistad · midoriya → uraraka: amistad · midoriya → allmight: profesional ·
bakugo → midoriya: rivalidad · bakugo → kirishima: amistad · bakugo → aizawa: profesional · bakugo → uraraka: rivalidad ·
todoroki → bakugo: otro ·
uraraka → midoriya: amistad · uraraka → kurogi: amistad · uraraka → bakugo: rivalidad ·
iida → nezu: profesional · iida → aizawa: profesional · iida → momo: profesional ·
tsuyu → aizawa: profesional · tsuyu → bakugo: otro ·
kirishima → bakugo: amistad ·
momo → jiro: otro · momo → midoriya: otro · momo → iida: profesional ·
jiro → momo: otro · jiro → midoriya: otro · jiro → kurogi: amistad ·
mina → uraraka: amistad · mina → bakugo: otro ·
allmight → midoriya: profesional · allmight → aizawa: profesional ·
nezu → aizawa: profesional · nezu → bakugo: profesional ·
recovery → midoriya: profesional · recovery → bakugo: profesional ·
presentmic → midnight: profesional · midnight → presentmic: profesional ·
monoma → kendo: otro · monoma → bakugo: rivalidad ·
kendo → monoma: otro ·
hanae → nezu: rivalidad · hanae → bakugo: otro (41).

Criterio de `tipo`: la clase de vínculo, no su signo (el signo lo llevan la
intensidad y la naturaleza). `profesional` es trabajo, mando, servicio, tutoría
o docencia; `rivalidad`, competencia u oposición de bandos; `amistad`, afecto o
compañerismo personal; `otro`, lo demás. 108 vínculos en total.

### Preguntas para el autor

- **Sabel** (El último tren): aparenta nueve o diez años y lleva a bordo más de
  un siglo. Se propone `menor: true`. ¿De acuerdo?
- **El Afinador** (El último tren): «Edad indefinible» y nada más. Por la regla
  del diseño se propone `menor: true`. ¿Es adulto?
- Los alias propuestos (regla 6 de las decisiones de este plan), sobre todo
  «el secretario del maquinista» de Pell (él *dice* serlo) y «el director» de
  Nezu.
- Los `tipo` dudosos: orso → bosc `amistad` (o `otro`), ysolde ↔ oberon
  `profesional` (o `rivalidad`), brenna → marcus `otro` (o `rivalidad`), y
  midoriya → bakugo `amistad` frente a bakugo → midoriya `rivalidad`.
