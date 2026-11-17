# Relaciones entre personajes — plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Que el reparto tenga vínculos entre sí, sembrados desde los mundos, que cambien con lo que pasa entre ellos en escena y fuera de cámara, que el Narrador y el Director los usen, y que el jugador vea solo los que ha podido observar.

**Architecture:** Reutiliza la tabla `relacion` (ya admite `de_id`/`a_id` arbitrarios) con una columna nueva `observada`. Las filas se siembran desde `personajes.json` al crear la partida (y en partidas existentes al arrancar). El extractor declara `entreEllos` en escena; el Director declara `relacionesDelHilo` al avanzar un hilo; el motor aplica `cambioRelacion` (paso normal) y registra cada escritura para el rebobinado.

**Tech Stack:** TypeScript strict (`exactOptionalPropertyTypes`), Zod 4, PGlite, Fastify 5, React 19, Vitest.

**Spec:** `docs/superpowers/specs/2026-11-17-ecos-del-mundo-design.md`, sección 6. Fase 1 de dos; la fase 2 (ecos) tendrá su propio plan.

## Global Constraints

- El Narrador nunca ve cifras: solo nivel y naturaleza en palabras. El Director sí ve cifras.
- "El modelo dice QUÉ, el motor calcula CUÁNTO": el modelo da dirección; la magnitud es `cambioRelacion(valor, direccion)` (paso normal, sin peso grave).
- Misma escala 0-100 y mismos niveles (`nivelDeRelacion`) que la relación del jugador.
- Dirigida: `de → a` y `a → de` son filas distintas.
- Solo existe fila si hay vínculo. Sin fila previa, se parte de 50.
- `entreEllos`: como mucho 3 por turno, solo entre personajes presentes, nunca con `__jugador__`, un movimiento por par dirigido y turno.
- `relacionesDelHilo`: como mucho 2 por turno, solo entre participantes del hilo que avanza, y solo si avanza un hilo.
- `registrarCambio(db, turnoId, 'relacion', [id])` antes de cada escritura de relación en un turno.
- El jugador ve un vínculo ajeno solo si `observada = true`, o si su conocimiento de ese personaje es > 60.
- Los campos que rellena un modelo son obligatorios dentro de cada objeto (lección del peso grave: un campo opcional, Haiku lo omite). Los arrays llevan `.default([])` para que las salidas y decisiones guardadas antiguas sigan validando.
- Los vínculos medidos son cercanía/hostilidad, nunca romance. En U.A. los estudiantes son menores: ningún vínculo romántico o adulto.
- Comandos: tests `npx vitest run <ruta>` desde la raíz del repo; tipos `npm run typecheck` desde la raíz.
- Commits terminan con `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

---

### Task 1: `observada` en la relación y lectura de vínculos entre personajes

**Files:**
- Modify: `packages/shared/src/types/memoria.ts` (interfaz `Relacion`)
- Modify: `packages/server/src/db/schema.sql` (final del fichero)
- Modify: `packages/server/src/db/repos/hilo.ts` (`FilaRelacion`, `aRelacion`, `guardarRelacion`, nueva `listarVinculosEntre`)
- Modify: todos los sitios que construyen un `Relacion` literal (`engine/registro.ts`, `engine/fichas.ts`) para pasar `observada`
- Test: `packages/server/tests/repos.test.ts`

**Interfaces:**
- Produces:
  - `Relacion.observada: boolean`
  - `listarVinculosEntre(db: Db, historiaId: string, deIds: string[]): Promise<Relacion[]>` — filas con `de_id` en `deIds` y `a_id <> '__jugador__'`.

- [ ] **Step 1: Write the failing test** (añadir a `repos.test.ts`, dentro de un `describe('vínculos entre personajes')`, con la `db` sembrada como en el resto del fichero):

```ts
it('guarda la marca de observada y lista solo vínculos entre personajes', async () => {
  await guardarRelacion(db, {
    id: 'rel_a', historiaId: HISTORIA_ID, deId: 'kaede', aId: 'orso',
    naturaleza: 'le debe una', intensidad: 62, notaReciente: '',
    ultimoCambio: null, ultimaDireccion: null, observada: true,
  });
  await guardarRelacion(db, {
    id: 'rel_b', historiaId: HISTORIA_ID, deId: 'kaede', aId: JUGADOR,
    naturaleza: 'cordial', intensidad: 50, notaReciente: '',
    ultimoCambio: null, ultimaDireccion: null, observada: false,
  });
  const vinculos = await listarVinculosEntre(db, HISTORIA_ID, ['kaede']);
  expect(vinculos).toHaveLength(1);
  expect(vinculos[0]).toMatchObject({ aId: 'orso', observada: true, intensidad: 62 });
});
```

- [ ] **Step 2: Run** `npx vitest run packages/server/tests/repos.test.ts` — Expected: FAIL (`listarVinculosEntre` no existe / `observada` no es propiedad).

- [ ] **Step 3: Implement**

En `memoria.ts`, al final de `Relacion`:

```ts
  /**
   * Si el jugador ha podido verlo: se movió en una escena con él delante.
   * Solo cuenta para vínculos entre personajes; en la relación contigo da igual.
   */
  observada: boolean;
```

Al final de `schema.sql`:

```sql
-- Vínculos entre personajes: si el jugador los ha podido ver.
ALTER TABLE relacion ADD COLUMN IF NOT EXISTS observada boolean NOT NULL DEFAULT false;
CREATE INDEX IF NOT EXISTS idx_relacion_de ON relacion(historia_id, de_id);
```

En `hilo.ts`: añadir `observada: boolean;` a `FilaRelacion`, `observada: f.observada ?? false,` a `aRelacion`, la columna en el `INSERT` (`$10`) y `observada = EXCLUDED.observada` en el `DO UPDATE`. Nueva función:

```ts
/** Lo que sienten unos personajes por otros. Nunca la relación con el jugador. */
export async function listarVinculosEntre(
  db: Db,
  historiaId: string,
  deIds: string[],
): Promise<Relacion[]> {
  if (deIds.length === 0) return [];
  const { rows } = await db.query<FilaRelacion>(
    `SELECT * FROM relacion
      WHERE historia_id = $1 AND de_id = ANY($2::text[]) AND a_id <> $3
      ORDER BY de_id, a_id`,
    [historiaId, deIds, JUGADOR],
  );
  return rows.map(aRelacion);
}
```

(Importar `JUGADOR` de `@umbral/shared` si no está.) En `engine/registro.ts` (`aplicarRelaciones`) y `engine/fichas.ts` (la llamada a `guardarRelacion` de la línea ~201) añadir `observada: actual?.observada ?? false` / `observada: false`.

- [ ] **Step 4: Run** `npx vitest run packages/server/tests/repos.test.ts` y `npm run typecheck` — Expected: PASS, sin errores de tipos.

- [ ] **Step 5: Commit**

```bash
git add packages/shared/src/types/memoria.ts packages/server/src/db packages/server/src/engine/registro.ts packages/server/src/engine/fichas.ts packages/server/tests/repos.test.ts
git commit -m "Relacion.observada y lectura de vinculos entre personajes"
```

---

### Task 2: Sembrar vínculos desde `personajes.json`

**Files:**
- Modify: `packages/server/src/worlds/loader.ts` (`PersonajeEsquema`, `MundoEnDisco`, `leerMundoDeDisco`, nuevas `vinculosInicialesDe`, `sembrarVinculosIniciales`, `sembrarVinculosEnPartidasExistentes`)
- Modify: `packages/server/src/rutas.ts:163` (sembrar al crear historia)
- Modify: `packages/server/src/index.ts` (llamar a la siembra de partidas existentes tras `cargarMundosDeDisco`)
- Test: `packages/server/tests/mundo.test.ts`

**Interfaces:**
- Produces:
  - `VinculoInicial = { deId: string; aId: string; intensidad: number; naturaleza: string }`
  - `MundoEnDisco.vinculos: VinculoInicial[]`
  - `vinculosInicialesDe(mundoId: string): Promise<VinculoInicial[]>`
  - `sembrarVinculosIniciales(db: Db, historiaId: string, vinculos: VinculoInicial[]): Promise<number>` — inserta con `ON CONFLICT DO NOTHING`, devuelve cuántos insertó.
  - `sembrarVinculosEnPartidasExistentes(db: Db): Promise<number>`

- [ ] **Step 1: Write the failing tests** (en `mundo.test.ts`):

```ts
it('lee los vínculos de personajes.json y descarta los que apuntan a nadie', async () => {
  const carpeta = await carpetaDeMundoDePrueba({
    personajes: [
      { id: 'a', nombre: 'A', resena: 'x', vinculos: [
        { con: 'b', intensidad: 30, naturaleza: 'le debe el puesto' },
        { con: 'nadie', intensidad: 80, naturaleza: 'x' },
        { con: 'a', intensidad: 80, naturaleza: 'a sí mismo' },
      ] },
      { id: 'b', nombre: 'B', resena: 'y' },
    ],
  });
  const enDisco = await leerMundoDeDisco(carpeta);
  expect(enDisco.vinculos).toEqual([
    { deId: 'a', aId: 'b', intensidad: 30, naturaleza: 'le debe el puesto' },
  ]);
});

it('sembrar no pisa un vínculo que ya se movió en la partida', async () => {
  const vinculos = [{ deId: 'kaede', aId: 'orso', intensidad: 30, naturaleza: 'recelo' }];
  expect(await sembrarVinculosIniciales(db, HISTORIA_ID, vinculos)).toBe(1);
  const rel = (await obtenerRelacion(db, HISTORIA_ID, 'kaede', 'orso'))!;
  await guardarRelacion(db, { ...rel, intensidad: 55 });
  expect(await sembrarVinculosIniciales(db, HISTORIA_ID, vinculos)).toBe(0);
  expect((await obtenerRelacion(db, HISTORIA_ID, 'kaede', 'orso'))!.intensidad).toBe(55);
});
```

Si `mundo.test.ts` no tiene un ayudante para escribir un mundo temporal, crear `carpetaDeMundoDePrueba` en el propio test: `mkdtemp` en `os.tmpdir()`, escribir `mundo.json` (copiar el mínimo válido que ya use el fichero o `worlds/el-ultimo-tren/mundo.json`), `biblia.md` vacío y `personajes.json` con lo recibido.

- [ ] **Step 2: Run** `npx vitest run packages/server/tests/mundo.test.ts` — Expected: FAIL.

- [ ] **Step 3: Implement** en `loader.ts`:

```ts
const VinculoEsquema = z.object({
  con: z.string().min(1),
  intensidad: z.number().int().min(0).max(100),
  naturaleza: z.string().min(1),
});
// en PersonajeEsquema:
  vinculos: z.array(VinculoEsquema).default([]),

export interface VinculoInicial {
  deId: string;
  aId: string;
  intensidad: number;
  naturaleza: string;
}
```

En `leerMundoDeDisco`, tras construir `personajes`:

```ts
  const ids = new Set(crudos.map((p) => p.id));
  const vinculos: VinculoInicial[] = crudos.flatMap((p) =>
    p.vinculos
      .filter((v) => v.con !== p.id && ids.has(v.con))
      .map((v) => ({ deId: p.id, aId: v.con, intensidad: v.intensidad, naturaleza: v.naturaleza })),
  );
  return { mundo: { ...resto, biblia }, personajes, hilos: hilosIniciales, vinculos };
```

(Añadir `vinculos: VinculoInicial[]` al tipo `MundoEnDisco`.) Funciones nuevas:

```ts
/** Los vínculos de partida. Nunca pisan uno que ya se movió: la partida manda. */
export async function sembrarVinculosIniciales(
  db: Db,
  historiaId: string,
  vinculos: VinculoInicial[],
): Promise<number> {
  let insertados = 0;
  for (const v of vinculos) {
    const { affectedRows } = await db.query(
      `INSERT INTO relacion (id, historia_id, de_id, a_id, naturaleza, intensidad, nota_reciente,
                             ultimo_cambio, ultima_direccion, observada)
       VALUES ($1, $2, $3, $4, $5, $6, '', NULL, NULL, false)
       ON CONFLICT (historia_id, de_id, a_id) DO NOTHING`,
      [`${historiaId}__${v.deId}__${v.aId}`, historiaId, v.deId, v.aId, v.naturaleza, v.intensidad],
    );
    insertados += affectedRows ?? 0;
  }
  return insertados;
}

export async function vinculosInicialesDe(mundoId: string): Promise<VinculoInicial[]> {
  // Mismo recorrido que hilosInicialesDe, devolviendo enDisco.vinculos.
}

/** Las partidas creadas antes de que existieran los vínculos también los reciben. */
export async function sembrarVinculosEnPartidasExistentes(db: Db): Promise<number> {
  const { rows } = await db.query<{ id: string; mundo_id: string }>(
    `SELECT id, mundo_id FROM historia`,
  );
  let total = 0;
  for (const h of rows) total += await sembrarVinculosIniciales(db, h.id, await vinculosInicialesDe(h.mundo_id));
  return total;
}
```

Escribir el cuerpo de `vinculosInicialesDe` copiando `hilosInicialesDe` (mismo bucle sobre `DIRECTORIO_MUNDOS`). Comprobar en `src/db/client.ts` el nombre exacto del campo de filas afectadas que devuelve `db.query` (PGlite usa `affectedRows`); si el envoltorio no lo expone, usar `RETURNING id` y contar `rows.length`.

En `rutas.ts`, tras `sembrarHilosIniciales`:

```ts
    await sembrarVinculosIniciales(ctx.db, id, await vinculosInicialesDe(mundo.id));
```

En `index.ts`, justo después de `cargarMundosDeDisco(db)`:

```ts
  await sembrarVinculosEnPartidasExistentes(db);
```

- [ ] **Step 4: Run** `npx vitest run packages/server/tests/mundo.test.ts packages/server/tests/api.test.ts` y `npm run typecheck` — Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add packages/server/src/worlds/loader.ts packages/server/src/rutas.ts packages/server/src/index.ts packages/server/tests/mundo.test.ts
git commit -m "Vinculos iniciales: se siembran desde personajes.json"
```

---

### Task 3: Escribir los vínculos de los tres mundos

**Files:**
- Modify: `worlds/la-septima-invocacion/personajes.json`
- Modify: `worlds/el-ultimo-tren/personajes.json` (o la carpeta real del mundo "El último tren"; listar `worlds/`)
- Modify: la carpeta del mundo "U.A.: El asiento vacío" en `worlds/`
- Test: `packages/server/tests/mundo.test.ts`

**Interfaces:**
- Consumes: el campo `vinculos` de Task 2.

- [ ] **Step 1: Write the failing test**:

```ts
it('los mundos de verdad traen vínculos coherentes', async () => {
  for (const carpeta of await carpetasDeMundosReales()) {
    const enDisco = await leerMundoDeDisco(carpeta);
    expect(enDisco.vinculos.length).toBeGreaterThanOrEqual(enDisco.personajes.length);
    const crudos = JSON.parse(await readFile(join(carpeta, 'personajes.json'), 'utf8'));
    // Nada se descartó por apuntar a un id inexistente.
    const declarados = crudos.reduce((n: number, p: { vinculos?: unknown[] }) => n + (p.vinculos?.length ?? 0), 0);
    expect(enDisco.vinculos.length).toBe(declarados);
  }
});
```

`carpetasDeMundosReales()` = subcarpetas de `DIRECTORIO_MUNDOS` que contienen `mundo.json`.

- [ ] **Step 2: Run** — Expected: FAIL (ningún mundo tiene vínculos).

- [ ] **Step 3: Write the content.** Para cada mundo, leer `biblia.md` y el `expediente` y la `resena` de cada personaje en `personajes.json`. Añadir a cada personaje un array `vinculos` con **2 a 4** entradas `{ "con": "<id>", "intensidad": <0-100>, "naturaleza": "<3-8 palabras, con el porqué>" }`. Reglas:
  - Solo vínculos que el texto del mundo respalde o que se deduzcan sin contradecirlo. Ninguno inventa un secreto nuevo.
  - Escala: 50 conocido neutral; 55-69 simpatía; 70-84 confianza; 85+ vínculo; 35-54 cordial/tibio; 15-34 recelo; <15 enemistad.
  - Dirigidos: si A recela de B, B puede sentir otra cosa; no hace falta reciprocidad.
  - Los invocados de la Séptima Invocación se acaban de conocer: entre ellos, 45-55 con matiz ("le parece débil", "le inspira confianza profesional"); sus vínculos fuertes son con gente de Aster solo si la biblia lo justifica.
  - Nunca romance. En U.A. los estudiantes son menores: solo amistad, rivalidad, admiración, recelo.
  - Ejemplo (Séptima Invocación, Ysolde): `{ "con": "oberon", "intensidad": 30, "naturaleza": "le debe el puesto y no se lo perdona" }` — solo si el expediente lo respalda; si no, escribir el que sí respalde.

- [ ] **Step 4: Run** `npx vitest run packages/server/tests/mundo.test.ts` — Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add worlds packages/server/tests/mundo.test.ts
git commit -m "Vinculos entre personajes en los tres mundos"
```

---

### Task 4: El extractor declara `entreEllos` y el motor lo aplica

**Files:**
- Modify: `packages/server/src/engine/postproceso.ts` (`ExtraccionEsquema`, el `catch` que devuelve una extracción vacía)
- Modify: `packages/server/src/engine/prompts/extractor.ts` (instrucciones y `mensajeExtractor`)
- Modify: `packages/server/src/engine/registro.ts` (nueva `aplicarEntreEllos`, llamada desde `aplicarRegistro`, `ResultadoRegistro.entreEllos`)
- Test: `packages/server/tests/registro-turno.test.ts`

**Interfaces:**
- Consumes: `Relacion.observada`, `obtenerRelacion`, `guardarRelacion`, `cambioRelacion`, `registrarCambio`.
- Produces: `Extraccion.entreEllos: { deId: string; aId: string; direccion: 'sube' | 'baja'; naturaleza: string; motivo: string }[]`; `MAX_ENTRE_ELLOS = 3` exportada desde `registro.ts`.

- [ ] **Step 1: Write the failing tests** (en `registro-turno.test.ts`; el helper `turno` usa `decisionDeEmergencia(['kaede'])` — añadir un parámetro opcional `reparto = ['kaede']` y usarlo, para poder poner a kaede y orso):

```ts
describe('vínculos entre personajes en escena', () => {
  it('lo que pasa entre dos presentes mueve su vínculo y queda observado', async () => {
    await turno({
      entreEllos: [{ deId: 'orso', aId: 'kaede', direccion: 'sube', naturaleza: 'la respeta', motivo: 'le cubrió la espalda' }],
    }, ['kaede', 'orso']);
    const rel = await obtenerRelacion(db, HISTORIA_ID, 'orso', 'kaede');
    expect(rel).toMatchObject({ intensidad: 54, observada: true, ultimaDireccion: 'sube', notaReciente: 'le cubrió la espalda' });
  });

  it('ignora ausentes, al jugador, a uno mismo y lo que pasa de tres', async () => {
    await turno({
      entreEllos: [
        { deId: 'orso', aId: 'mira', direccion: 'baja', naturaleza: 'x', motivo: 'x' },
        { deId: 'orso', aId: JUGADOR, direccion: 'baja', naturaleza: 'x', motivo: 'x' },
        { deId: 'orso', aId: 'orso', direccion: 'baja', naturaleza: 'x', motivo: 'x' },
        { deId: 'kaede', aId: 'orso', direccion: 'sube', naturaleza: 'a', motivo: 'a' },
        { deId: 'kaede', aId: 'orso', direccion: 'baja', naturaleza: 'b', motivo: 'b' },
      ],
    }, ['kaede', 'orso']);
    expect(await obtenerRelacion(db, HISTORIA_ID, 'orso', 'mira')).toBeNull();
    expect((await obtenerRelacion(db, HISTORIA_ID, 'kaede', 'orso'))!.naturaleza).toBe('a');
  });

  it('rebobinar deshace el vínculo', async () => {
    const t = await turno({
      entreEllos: [{ deId: 'orso', aId: 'kaede', direccion: 'baja', naturaleza: 'molesto', motivo: 'le quitó el sitio' }],
    }, ['kaede', 'orso']);
    await rebobinar({ db, proveedor, historiaId: HISTORIA_ID, turnoId: t.id });
    expect(await obtenerRelacion(db, HISTORIA_ID, 'orso', 'kaede')).toBeNull();
  });
});
```

Comprobar la firma real de `rebobinar` en `src/engine/rebobinado.ts` y en el test de rebobinado que ya existe en este fichero; usar la misma forma de llamada.

- [ ] **Step 2: Run** `npx vitest run packages/server/tests/registro-turno.test.ts` — Expected: FAIL.

- [ ] **Step 3: Implement**

`postproceso.ts`, en `ExtraccionEsquema` tras `relaciones`:

```ts
  /** Cómo cambió lo que un personaje presente siente por otro presente. */
  entreEllos: z
    .array(
      z.object({
        deId: z.string().min(1),
        aId: z.string().min(1),
        direccion: z.enum(['sube', 'baja']),
        naturaleza: z.string().min(1),
        motivo: z.string().min(1),
      }),
    )
    .default([]),
```

y `entreEllos: [],` en la extracción vacía del `catch`.

`prompts/extractor.ts`, tras el bloque de `relaciones`:

```
- **entreEllos**: lo que un personaje presente siente por OTRO presente ha
  cambiado por algo que pasó entre ellos en la escena: uno defendió al otro,
  lo dejó en evidencia, lo ignoró cuando importaba. Nunca el protagonista (eso
  va en relaciones). Dirigido: 'deId' es quien siente, 'aId' hacia quién. Como
  mucho tres, y casi siempre ninguno: solo si la prosa lo enseña.
```

`registro.ts`:

```ts
/** Más de tres vínculos movidos por turno ya no es una escena, es un culebrón. */
export const MAX_ENTRE_ELLOS = 3;

/** Entre dos presentes, nunca con el jugador. El jugador lo ha visto: queda observado. */
async function aplicarEntreEllos(
  o: OpcionesPostproceso,
  extraccion: Extraccion,
  enEscena: string[],
): Promise<number> {
  const { db, historiaId, turnoId, indice } = o;
  const presentes = new Set(enEscena);
  const yaMovido = new Set<string>();
  let aplicados = 0;

  for (const r of extraccion.entreEllos) {
    if (aplicados >= MAX_ENTRE_ELLOS) break;
    if (r.deId === r.aId || r.deId === JUGADOR || r.aId === JUGADOR) continue;
    if (!presentes.has(r.deId) || !presentes.has(r.aId)) continue;
    const par = `${r.deId}→${r.aId}`;
    if (yaMovido.has(par)) continue;
    yaMovido.add(par);

    const actual = await obtenerRelacion(db, historiaId, r.deId, r.aId);
    const id = actual?.id ?? nuevoId('rel');
    const desde = actual?.intensidad ?? RELACION_DESCONOCIDO;
    await registrarCambio(db, turnoId, 'relacion', [id]);
    await guardarRelacion(db, {
      id,
      historiaId,
      deId: r.deId,
      aId: r.aId,
      naturaleza: r.naturaleza.trim() || actual?.naturaleza || 'desconocido',
      intensidad: acotar100(desde + cambioRelacion(desde, r.direccion)),
      notaReciente: r.motivo,
      ultimoCambio: indice,
      ultimaDireccion: r.direccion,
      observada: true,
    });
    aplicados++;
  }
  return aplicados;
}
```

Añadir `entreEllos: number` a `ResultadoRegistro`, inicializarlo a 0 y en `aplicarRegistro`: `resultado.entreEllos = await aplicarEntreEllos(o, extraccion, enEscena);`. Si algún test existente compara `ResultadoRegistro` entero, añadir `entreEllos: 0`.

- [ ] **Step 4: Run** `npx vitest run packages/server/tests/registro-turno.test.ts` y `npm run typecheck` — Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add packages/server/src/engine packages/server/tests/registro-turno.test.ts
git commit -m "Lo que pasa entre dos personajes en escena mueve su vinculo"
```

---

### Task 5: Fuera de cámara, el hilo que avanza mueve vínculos

**Files:**
- Modify: `packages/shared/src/types/director.ts` (`DecisionDirectorEsquema`)
- Modify: `packages/server/src/engine/director.ts` (saneado, cerca de la línea 117)
- Modify: `packages/server/src/engine/prompts/director.ts` (instrucción en la sección de hilos, ~línea 87)
- Modify: `packages/server/src/engine/postproceso.ts` (bloque `// --- Hilos`, ~línea 251)
- Test: `packages/server/tests/director.test.ts`, `packages/server/tests/turno.test.ts`

**Interfaces:**
- Produces: `DecisionDirector.relacionesDelHilo: { deId: string; aId: string; direccion: 'sube' | 'baja'; naturaleza: string; motivo: string }[]`; `MAX_RELACIONES_DEL_HILO = 2` exportada desde `@umbral/shared`.

- [ ] **Step 1: Write the failing tests**

En `director.test.ts` (usar el ayudante de saneado que ya use el fichero):

```ts
it('relacionesDelHilo solo entre participantes del hilo que avanza, y como mucho dos', () => {
  const decision = sanear({
    ...decisionBase,
    hiloQueAvanza: { hiloId: 'h1', paso: 'el consejo discute' },
    relacionesDelHilo: [
      { deId: 'kaede', aId: 'orso', direccion: 'baja', naturaleza: 'a', motivo: 'a' },
      { deId: 'kaede', aId: 'mira', direccion: 'baja', naturaleza: 'b', motivo: 'b' }, // mira no participa
      { deId: 'orso', aId: 'kaede', direccion: 'baja', naturaleza: 'c', motivo: 'c' },
      { deId: 'orso', aId: 'kaede', direccion: 'sube', naturaleza: 'd', motivo: 'd' },
    ],
  }, { hilos: [{ id: 'h1', participantes: ['kaede', 'orso'] }] });
  expect(decision.relacionesDelHilo.map((r) => r.naturaleza)).toEqual(['a', 'c']);
});

it('sin hilo que avance no hay relacionesDelHilo', () => {
  const decision = sanear({ ...decisionBase, hiloQueAvanza: null,
    relacionesDelHilo: [{ deId: 'kaede', aId: 'orso', direccion: 'baja', naturaleza: 'a', motivo: 'a' }] }, {});
  expect(decision.relacionesDelHilo).toEqual([]);
});
```

Adaptar `sanear`/`decisionBase` a los nombres reales del fichero (leer sus primeras 60 líneas).

En `turno.test.ts`, un turno cuya decisión avanza un hilo sembrado con participantes `['kaede','orso']` y declara `relacionesDelHilo: [{ deId: 'kaede', aId: 'orso', direccion: 'baja', ... }]`, con kaede **fuera** de escena: tras el turno, `obtenerRelacion(db, HISTORIA_ID, 'kaede', 'orso')` tiene intensidad 46 y `observada: false`.

- [ ] **Step 2: Run** `npx vitest run packages/server/tests/director.test.ts packages/server/tests/turno.test.ts` — Expected: FAIL.

- [ ] **Step 3: Implement**

`director.ts` (shared), tras `hiloQueAvanza`:

```ts
  /**
   * Cómo cambia lo que sienten entre sí los participantes del hilo que avanza.
   * Es lo que hace que el mundo cambie sin el jugador delante.
   */
  relacionesDelHilo: z
    .array(
      z.object({
        deId: z.string().min(1),
        aId: z.string().min(1),
        direccion: z.enum(['sube', 'baja']),
        naturaleza: z.string().min(1),
        motivo: z.string().min(1),
      }),
    )
    .default([]),
```

y `export const MAX_RELACIONES_DEL_HILO = 2;`. Si `decisionDeEmergencia` construye un objeto literal, añadirle `relacionesDelHilo: []`.

`engine/director.ts`, después de resolver `hiloQueAvanza`:

```ts
  const participantes = new Set(
    hiloQueAvanza ? (hilos.find((h) => h.id === hiloQueAvanza!.hiloId)?.participantes ?? []) : [],
  );
  const pares = new Set<string>();
  const relacionesDelHilo = (cruda.relacionesDelHilo ?? []).filter((r) => {
    const par = `${r.deId}→${r.aId}`;
    const vale =
      r.deId !== r.aId && participantes.has(r.deId) && participantes.has(r.aId) && !pares.has(par);
    if (!vale) descartes.push(`vínculo de hilo: ${par} no es entre participantes del hilo`);
    else pares.add(par);
    return vale;
  }).slice(0, MAX_RELACIONES_DEL_HILO);
```

y devolver `relacionesDelHilo` en el objeto de decisión. (Usar el nombre real de la lista de hilos disponible en el saneado; hoy se construye `idsHilo` a partir de ella.)

`prompts/director.ts`, tras "Haz avanzar como mucho uno por turno…":

```
Si el paso del hilo cambia lo que sienten entre sí sus participantes (una
discusión en el consejo, un favor, una traición), decláralo en
relacionesDelHilo: quién siente, hacia quién, sube o baja, y por qué. Como
mucho dos. Solo entre participantes del hilo, nunca el protagonista.
```

`postproceso.ts`, dentro de `if (hilo) { … }` tras `guardarHilo`:

```ts
      for (const r of decision.relacionesDelHilo) {
        const actual = await obtenerRelacion(db, historiaId, r.deId, r.aId);
        const id = actual?.id ?? nuevoId('rel');
        const desde = actual?.intensidad ?? 50;
        await registrarCambio(db, turnoId, 'relacion', [id]);
        await guardarRelacion(db, {
          id, historiaId, deId: r.deId, aId: r.aId,
          naturaleza: r.naturaleza.trim() || actual?.naturaleza || 'desconocido',
          intensidad: acotar100(desde + cambioRelacion(desde, r.direccion)),
          notaReciente: r.motivo,
          ultimoCambio: indice,
          ultimaDireccion: r.direccion,
          // Fuera de cámara: el jugador no lo ha visto.
          observada: actual?.observada ?? false,
        });
      }
```

Importar lo que falte (`obtenerRelacion`, `guardarRelacion`, `nuevoId`, `cambioRelacion`, `acotar100`). Comprobar que `historiaId` está en el ámbito; si no, sacarlo de `opciones`.

- [ ] **Step 4: Run** los dos ficheros de test y `npm run typecheck` — Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add packages/shared/src/types/director.ts packages/server/src/engine packages/server/tests/director.test.ts packages/server/tests/turno.test.ts
git commit -m "Fuera de camara: el hilo que avanza mueve vinculos entre participantes"
```

---

### Task 6: El Narrador y el Director ven los vínculos

**Files:**
- Modify: `packages/server/src/engine/registro-texto.ts` (nueva `vinculoEnPalabras`)
- Modify: `packages/server/src/engine/narrador.ts` (`RegistroEnPalabras.entreEllos`, rellenarlo)
- Modify: `packages/server/src/engine/prompts/narrador.ts` (bloque «Entre ellos»)
- Modify: `packages/shared/src/types/director.ts` (`EntradaDirector.vinculos`)
- Modify: `packages/server/src/engine/precarga.ts` (rellenar `vinculos`)
- Modify: `packages/server/src/engine/prompts/director.ts` (bloque de vínculos, junto a las fichas)
- Test: `packages/server/tests/motor.test.ts`, `packages/server/tests/director.test.ts`

**Interfaces:**
- Consumes: `listarVinculosEntre`, `nivelDeRelacion`.
- Produces:
  - `vinculoEnPalabras(nombreDe: string, nombreA: string, r: Relacion, sistema: SistemaMundo): string` → `"Ysolde con Oberon: recelo, le debe el puesto."`
  - `RegistroEnPalabras.entreEllos: string[]`
  - `EntradaDirector.vinculos: { deId: string; aId: string; intensidad: number; nivel: string; naturaleza: string }[]`

- [ ] **Step 1: Write the failing tests**

En `motor.test.ts`, siguiendo el patrón del test que comprueba `'**Cómo te trata:** Cordial (amable)'`: sembrar `kaede → orso` (intensidad 30, naturaleza "le debe una") con los dos en escena, jugar un turno y comprobar que el mensaje que recibió el Narrador contiene `'Kaede con Orso: recelo, le debe una.'` y **no** contiene `'30'` en esa línea.

En `director.test.ts`: con la misma fila, el mensaje del Director contiene `'[kaede] → [orso]: 30 (recelo), le debe una'`.

- [ ] **Step 2: Run** — Expected: FAIL.

- [ ] **Step 3: Implement**

`registro-texto.ts`:

```ts
/** Un vínculo entre dos personajes, para el Narrador: nivel y porqué, nunca la cifra. */
export function vinculoEnPalabras(
  nombreDe: string,
  nombreA: string,
  r: Relacion,
  sistema: SistemaMundo,
): string {
  const nivel = nivelDeRelacion(r.intensidad, sistema).nombre.toLowerCase();
  const porque = r.naturaleza.trim();
  return `${nombreDe} con ${nombreA}: ${nivel}${porque && porque !== 'desconocido' ? `, ${porque}` : ''}.`;
}
```

`narrador.ts`: añadir `entreEllos: string[]` a `RegistroEnPalabras` (inicializar `[]`), y tras el bloque de `contigo`:

```ts
  if (mundo) {
    const presentes = new Set(idsConSalientes);
    const nombre = (id: string) => entrada.elenco.find((e) => e.personajeId === id)?.nombre ?? id;
    for (const r of await listarVinculosEntre(db, historiaId, [...presentes])) {
      if (presentes.has(r.aId)) {
        registro.entreEllos.push(vinculoEnPalabras(nombre(r.deId), nombre(r.aId), r, mundo.sistema));
      }
    }
  }
```

`prompts/narrador.ts`: añadir `entreEllos?: string[]` al tipo de `registro`, y en `mensajeVolatilNarrador`, tras las fichas:

```ts
  const entreEllos = contexto.registro?.entreEllos?.length
    ? `\n# Entre ellos\n\n${contexto.registro.entreEllos.map((l) => `- ${l}`).join('\n')}\n\n` +
      `Que se vea en quién se pone al lado de quién, quién interrumpe a quién, quién evita mirar ` +
      `a quién. Nunca lo digas en voz alta.\n`
    : '';
```

e insertarlo en el texto devuelto justo después del bloque de fichas del reparto.

`EntradaDirector` (shared): `vinculos: { deId: string; aId: string; intensidad: number; nivel: string; naturaleza: string }[];`. En `precarga.ts`, antes de construir `entrada`:

```ts
  const vinculos = (await listarVinculosEntre(db, historia.id, enEscenaAhora))
    .sort((a, b) => Math.abs(b.intensidad - 50) - Math.abs(a.intensidad - 50))
    .slice(0, 20)
    .map((r) => ({
      deId: r.deId, aId: r.aId, intensidad: r.intensidad,
      nivel: nivelDeRelacion(r.intensidad, mundo.sistema).nombre.toLowerCase(),
      naturaleza: r.naturaleza,
    }));
```

y `vinculos,` en `entrada`. Cualquier test o fixture que construya un `EntradaDirector` literal necesita `vinculos: []`.

`prompts/director.ts`, junto a `fichas`:

```ts
  const vinculos = entrada.vinculos.length
    ? `## Vínculos de quien está en escena\n\n` +
      entrada.vinculos.map((v) => `- [${v.deId}] → [${v.aId}]: ${v.intensidad} (${v.nivel}), ${v.naturaleza}`).join('\n') +
      `\n\nÚsalos para el reparto y el conflicto: juntar a quien se detesta, traer a alguien ` +
      `porque le preocupa otro. Se miden 0-100 con 50 neutral.\n\n`
    : '';
```

e insertar `${vinculos}` justo después de `${fichas}` en la plantilla.

- [ ] **Step 4: Run** `npx vitest run packages/server/tests/motor.test.ts packages/server/tests/director.test.ts` y `npm run typecheck` — Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add packages/shared packages/server/src/engine packages/server/tests/motor.test.ts packages/server/tests/director.test.ts
git commit -m "El Narrador y el Director ven los vinculos de quien esta en escena"
```

---

### Task 7: «Sus vínculos» en la ficha, solo lo observado

**Files:**
- Modify: `packages/shared/src/types/api.ts` (`FichaPersonaje.vinculos`)
- Modify: `packages/server/src/servicios/historia.ts` (`montarFichaPersonaje`)
- Modify: `packages/web/src/componentes/PanelEscena.tsx` (sección tras «Lo que sabes», ~línea 316)
- Test: `packages/server/tests/registro-visible.test.ts`

**Interfaces:**
- Consumes: `listarVinculosEntre`, `nivelDeRelacion`, `obtenerFicha` (para `cabecera.conocimiento`).
- Produces: `FichaPersonaje.vinculos: { nombre: string; nivel: string; naturaleza: string; cambio: Cambio }[]`

- [ ] **Step 1: Write the failing tests** (en `registro-visible.test.ts`, con el patrón que ya usa para montar fichas):

```ts
it('enseña solo los vínculos observados, en palabras', async () => {
  await guardarRelacion(db, { ...vinculo('kaede', 'orso', 30, 'le debe una'), observada: true });
  await guardarRelacion(db, { ...vinculo('kaede', 'mira', 80, 'su secreto'), observada: false });
  const ficha = await montarFichaPersonaje(db, HISTORIA_ID, 'kaede');
  expect(ficha!.vinculos).toEqual([{ nombre: 'Orso', nivel: 'Recelo', naturaleza: 'le debe una', cambio: null }]);
  expect(JSON.stringify(ficha)).not.toContain('su secreto');
});

it('con conocimiento alto enseña también los sembrados', async () => {
  await guardarRelacion(db, { ...vinculo('kaede', 'mira', 80, 'su protegida'), observada: false });
  await fijarConocimiento(db, 'kaede', 70);
  const ficha = await montarFichaPersonaje(db, HISTORIA_ID, 'kaede');
  expect(ficha!.vinculos.map((v) => v.nombre)).toContain('Mira');
});
```

`vinculo()` = ayudante local que construye un `Relacion` completo con `ultimoCambio: null`. `fijarConocimiento` = actualizar `cabecera.conocimiento` de la ficha de kaede con las funciones de `db/repos/registro.ts` (leer cómo lo hace el test de visibilidad por conocimiento que ya existe en el fichero y reutilizarlo).

- [ ] **Step 2: Run** `npx vitest run packages/server/tests/registro-visible.test.ts` — Expected: FAIL.

- [ ] **Step 3: Implement**

`api.ts`, en `FichaPersonaje`:

```ts
  /**
   * Lo que sabes de sus vínculos con otros: solo lo que has visto, o lo que
   * sabría quien lo conoce bien. Sin cifras.
   */
  vinculos: { nombre: string; nivel: string; naturaleza: string; cambio: Cambio }[];
```

`historia.ts`, en `montarFichaPersonaje` antes del `return`:

```ts
  const historiaFila = await obtenerHistoria(db, historiaId);
  const mundo = historiaFila ? await obtenerMundo(db, historiaFila.mundoId) : null;
  const fichaRegistro = await obtenerFicha(db, historiaId, personajeId);
  const conocimiento = fichaRegistro?.cabecera.conocimiento ?? 0;
  const indiceActual = /* índice del turno actual: reutilizar cómo lo obtiene servicios/registro.ts */;
  const vinculos = mundo
    ? await Promise.all(
        (await listarVinculosEntre(db, historiaId, [personajeId]))
          .filter((r) => r.observada || conocimiento > 60)
          .map(async (r) => ({
            nombre: (await obtenerPersonaje(db, r.aId))?.nombre ?? r.aId,
            nivel: nivelDeRelacion(r.intensidad, mundo.sistema).nombre,
            naturaleza: r.naturaleza,
            cambio:
              r.ultimoCambio !== null && r.observada && r.ultimoCambio > indiceActual - TURNOS_DE_NOVEDAD
                ? r.ultimaDireccion
                : null,
          })),
      )
    : [];
```

y `vinculos,` en el objeto devuelto. `TURNOS_DE_NOVEDAD` y el cálculo del índice actual ya existen en `servicios/registro.ts`: exportarlos desde allí y reutilizarlos en lugar de duplicarlos.

`PanelEscena.tsx`, tras el bloque «Lo que sabes» (antes del `</div>` final de la ficha):

```tsx
      {ficha.vinculos.length > 0 && (
        <>
          <p className="ficha__titulo">Sus vínculos</p>
          {ficha.vinculos.map((v, i) => (
            <p key={i} className="ficha__linea">
              Con {v.nombre}: {v.nivel.toLowerCase()}
              {v.naturaleza && v.naturaleza !== 'desconocido' ? `, ${v.naturaleza}` : ''}
              {v.cambio === 'sube' ? ' ▲' : v.cambio === 'baja' ? ' ▼' : ''}
            </p>
          ))}
        </>
      )}
```

Usar la misma clase de título que el `<p>` de «Lo que sabes» (leerla en la línea ~301 y copiarla exacta).

- [ ] **Step 4: Run** `npx vitest run packages/server/tests/registro-visible.test.ts`, `npm run typecheck` y la suite completa `npx vitest run` — Expected: todo PASS.

- [ ] **Step 5: Verify in the browser.** `preview_start` con `umbral-arrancar` (si el usuario no tiene ya un servidor: comprobar antes `curl http://localhost:8787/api/historias`; nunca arrancar un segundo). Abrir una partida de La Séptima Invocación, abrir la ficha de Ysolde y comprobar que «Sus vínculos» no aparece mientras no haya nada observado ni conocimiento alto, y que la consola no tiene errores.

- [ ] **Step 6: Commit**

```bash
git add packages/shared/src/types/api.ts packages/server/src/servicios packages/web/src/componentes/PanelEscena.tsx packages/server/tests/registro-visible.test.ts
git commit -m "Sus vinculos: la ficha ajena ensena lo que has podido ver"
```

---

### Task 8: Partida real, notas y unión

**Files:**
- Modify: `docs/DECISIONES-DE-LA-NOCHE.md` (sección nueva al final)
- Use: el script de partida del scratchpad (`reparto.mjs`), ampliado para imprimir los vínculos entre presentes (`GET /api/historias/:id/personajes/:pid` de dos personajes, campo `vinculos`)

- [ ] **Step 1:** Con el servidor propio (mismas precauciones que Task 7), jugar 6 turnos en La Séptima Invocación: los mismos de la prueba de niveles de relación, más uno donde Marcus defiende a Haruto delante de todos.
- [ ] **Step 2:** Comprobar:
  - en la escena de la corte, la prosa de Ysolde y Oberon refleja su vínculo sembrado sin decir cifras;
  - el turno de Marcus y Haruto mueve `haruto → marcus` (o al revés) y aparece en «Sus vínculos» con ▲;
  - ninguna línea de la prosa contiene una cifra de relación;
  - las tres partidas del usuario siguen abriendo y tienen vínculos sembrados (contar filas con `a_id <> '__jugador__'` en una copia de su base, nunca en la original).
- [ ] **Step 3:** Borrar la partida de prueba y parar el servidor propio.
- [ ] **Step 4:** Apuntar en `DECISIONES-DE-LA-NOCHE.md` qué se probó, qué salió y cualquier desviación del diseño.
- [ ] **Step 5:** Commit, y preguntar al usuario antes de unir `ecos-del-mundo` a `master` y subir a GitHub. La fase 2 (ecos) sigue en la misma rama después de unir, o en una rama nueva si el usuario prefiere.

```bash
git add docs/DECISIONES-DE-LA-NOCHE.md
git commit -m "Notas: relaciones entre personajes probadas en partida real"
```
