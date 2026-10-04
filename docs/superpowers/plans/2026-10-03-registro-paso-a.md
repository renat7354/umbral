# El registro (Paso A) — Plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Que cada personaje —el jugador incluido— tenga una ficha por partida (rango, estado, talentos, atributos, habilidades, inventario, dinero, relaciones, conocimiento) que se genera sola desde su descripción, evoluciona con lo que pasa en la prosa, se ve en el panel y se deshace al rebobinar.

**Architecture:** Cuatro tablas nuevas por partida (`ficha`, `atributo`, `talento`, `habilidad`, `objeto`) más ampliaciones (`relacion`, `personaje_estado.rasgos`, `mundo.sistema`). Una función pura de economía decide CUÁNTO sube cada cosa; el extractor decide QUÉ se movió y por qué. Un generador crea la ficha de partida la primera vez que hace falta. El Director lee un resumen con cifras; el Narrador solo prosa derivada; el jugador ve su ficha exacta y las ajenas filtradas por conocimiento.

**Tech Stack:** TypeScript strict (`exactOptionalPropertyTypes`), Zod 4, PGlite/Postgres, Fastify 5, React 19, Vitest.

**Spec:** `docs/superpowers/specs/2026-09-19-registro-ficha-design.md` (Paso A, §13), con la enmienda de `docs/superpowers/specs/2026-09-22-reparto-reacciona-design.md` §2: la huella se ve en el cuerpo dentro de la prosa; la cifra solo en la ficha.

## Global Constraints

- **El modelo dice QUÉ se movió y por qué. El motor calcula CUÁNTO.** Ninguna magnitud de subida sale de un modelo.
- Fórmula de atributos: `subida = max(0, redondear( 6 × (talento / 5) × (1 − valor/100)^1.5 ))`.
- Fórmula de relaciones: `cambio = max(1, redondear( 8 × (1 − distanciaAlExtremo/100)^1.5 ))`, donde `distanciaAlExtremo` es la distancia al extremo hacia el que se mueve (100 al subir, 0 al bajar).
- Escalas: talento 1-10 (media 3-5, fijo); atributos 0-100; relación `intensidad` 0-100; conocimiento 0-100.
- Bandas por defecto: F≤20, E≤35, D≤50, C≤65, B≤78, A≤89, S≤97, SS≤100; cada una se parte en tres (`-`, sin signo, `+`) por posición dentro del tramo.
- **El Director lee los números. El extractor los escribe. El Narrador no los ve nunca.** `DecisionDirector` no cambia en esta fase.
- Todo lo que evoluciona vive **por partida** (`historia_id`). Los rasgos se mudan a `personaje_estado`.
- Antes de cada escritura durante un turno: `registrarCambio(...)`. Rebobinar deshace atributos, objetos, relaciones, dinero y conocimiento.
- Sin barras de progreso ni porcentajes. Número, letra y triángulo. Nada aparece sobre el pasaje: solo un punto de latón en la pestaña.
- Las stats del rival no se muestran antes de un enfrentamiento: viven en su ficha y nada más.
- Coste: el contexto del Director por turno no crece más de un 40% respecto a la medición actual, en el mundo de 31 personajes.
- Regla dura del mundo de U.A.: los estudiantes son menores. Nada de esto cambia ese registro.

## Decisiones de diseño que el plan fija (y por qué)

1. **La cabecera de la ficha va en una tabla `ficha` propia, no en `personaje_estado`.** El spec (§5.3) ponía título, afiliación, estado, dinero y conocimiento en `personaje_estado`, pero esa tabla tiene clave foránea a `personaje` y **el jugador no es una fila de `personaje`**: su ficha no cabría. `ficha (historia_id, personaje_id)` sin FK sobre `personaje_id` sirve igual para el jugador (`__jugador__`) y para el elenco. Los rasgos sí se mudan a `personaje_estado`, que es solo del elenco.
2. **Los talentos van emparejados con los atributos** (misma `clave`). El ejemplo de ficha del spec (§8) los muestra así y la fórmula usa "el talento del atributo". `sistema.atributos` es la única lista de ejes.
3. **La generación de fichas no se registra como efecto de turno.** Es estado derivado de la descripción, no consecuencia de la escena: rebobinar no debe borrarla para regenerarla con otros números.
4. **Las relaciones que se registran en esta fase son las del elenco hacia el jugador** (`de_id = personaje`, `a_id = __jugador__`). Son las que muestra la ficha.
5. **El extractor ve las `reacciones` que planeó el Director**, pero escribe lo que de verdad pasó en la prosa.
6. **Generación perezosa**: el post-proceso asegura la ficha del jugador y de quien estuvo en escena, en paralelo con la extracción. La ruta del registro propio la genera si aún no existe. Las partidas en curso se migran solas así.

---

## Mapa de ficheros

**Crear**
- `packages/shared/src/types/registro.ts` — tipos del sistema de mundo y de la ficha.
- `packages/server/src/engine/economia.ts` — fórmulas puras: subidas, letras, rango.
- `packages/server/src/db/repos/registro.ts` — lectura y escritura de ficha, atributos, talentos, habilidades y objetos.
- `packages/server/src/engine/fichas.ts` — generación de la ficha de partida.
- `packages/server/src/engine/prompts/fichas.ts` — el prompt del generador.
- `packages/server/src/engine/registro.ts` — aplicar al registro lo que el extractor encontró.
- `packages/server/src/engine/registro-texto.ts` — el resumen con cifras (Director) y la prosa derivada (Narrador).
- `packages/server/src/servicios/registro.ts` — lo que ve el jugador, con la visibilidad por conocimiento.
- `packages/web/src/componentes/Registro.tsx` — la ficha en pantalla.
- Pruebas: `packages/server/tests/economia.test.ts`, `registro-repo.test.ts`, `rasgos-partida.test.ts`, `fichas.test.ts`, `registro-turno.test.ts`, `registro-visible.test.ts`.

**Modificar**
- `packages/server/src/db/schema.sql`, `packages/server/src/db/migrate.ts`, `packages/server/src/db/repos/efecto.ts`, `packages/server/src/rescatar.ts`
- `packages/shared/src/types/mundo.ts`, `memoria.ts`, `director.ts`, `api.ts`, `packages/shared/src/index.ts`
- `packages/server/src/db/repos/mundo.ts`, `personaje.ts`, `hilo.ts`
- `packages/server/src/worlds/loader.ts`, `worlds/*/mundo.json`
- `packages/server/src/llm/simulado.ts`
- `packages/server/src/engine/postproceso.ts`, `prompts/extractor.ts`, `precarga.ts`, `prompts/director.ts`, `narrador.ts`, `prompts/narrador.ts`
- `packages/server/src/servicios/historia.ts`, `packages/server/src/rutas.ts`
- `packages/web/src/lib/api.ts`, `packages/web/src/componentes/PanelEscena.tsx`, `packages/web/src/estilos.css`

---

### Task 1: Esquema, migraciones únicas y rebobinado de las tablas nuevas

**Files:**
- Modify: `packages/server/src/db/schema.sql` (bloque "Cambios posteriores", al final)
- Modify: `packages/server/src/db/migrate.ts`
- Modify: `packages/server/src/db/repos/efecto.ts:27-36` (`CLAVES_POR_TABLA`)
- Modify: `packages/server/src/rescatar.ts:47-56` (lista del volcado)
- Test: `packages/server/tests/db.test.ts`, `packages/server/tests/migracion.test.ts`

**Interfaces:**
- Produces: tablas `ficha`, `atributo`, `talento`, `habilidad`, `objeto`, `migracion`; columnas `mundo.sistema jsonb`, `personaje_estado.rasgos jsonb`, `relacion.ultimo_cambio integer`, `relacion.ultima_direccion text`; `relacion.intensidad` en 0-100.
- Produces: `aplicarUnaVez(db: Db, nombre: string, sql: string): Promise<boolean>` exportada desde `migrate.ts`.

- [ ] **Step 1: Escribir las pruebas que fallan**

En `packages/server/tests/migracion.test.ts`, añadir al final:

```ts
describe('el registro en el esquema', () => {
  it('crea las tablas del registro', async () => {
    const db = await crearDbDePrueba();
    await migrar(db);
    const { rows } = await db.query<{ table_name: string }>(
      `SELECT table_name FROM information_schema.tables WHERE table_schema = 'public'`,
    );
    const tablas = rows.map((r) => r.table_name);
    for (const t of ['ficha', 'atributo', 'talento', 'habilidad', 'objeto', 'migracion']) {
      expect(tablas).toContain(t);
    }
    await db.cerrar();
  });

  it('la intensidad de una relación ya admite 0-100', async () => {
    const { db } = await sembrar();
    await db.query(
      `INSERT INTO relacion (id, historia_id, de_id, a_id, naturaleza, intensidad)
       VALUES ('r1', $1, 'kaede', '__jugador__', 'cordial', 64)`,
      [HISTORIA_ID],
    );
    const { rows } = await db.query<{ intensidad: number }>(`SELECT intensidad FROM relacion`);
    expect(rows[0]?.intensidad).toBe(64);
    await db.cerrar();
  });

  it('las relaciones viejas se escalan por diez una sola vez', async () => {
    const { db } = await sembrar();
    // Simula una base anterior: borra la marca y deja una relación en 0-10.
    await db.query(`DELETE FROM migracion WHERE nombre = 'relacion-intensidad-100'`);
    await db.query(`ALTER TABLE relacion DROP CONSTRAINT IF EXISTS relacion_intensidad_0_100`);
    await db.query(
      `INSERT INTO relacion (id, historia_id, de_id, a_id, naturaleza, intensidad)
       VALUES ('r1', $1, 'kaede', '__jugador__', 'cordial', 6)`,
      [HISTORIA_ID],
    );
    await migrar(db);
    await migrar(db); // dos arranques seguidos no multiplican dos veces
    const { rows } = await db.query<{ intensidad: number }>(`SELECT intensidad FROM relacion`);
    expect(rows[0]?.intensidad).toBe(60);
    await db.cerrar();
  });

  it('copia los rasgos del mundo a los estados de partida que no los tienen', async () => {
    const { db } = await sembrar();
    await db.query(`DELETE FROM migracion WHERE nombre = 'rasgos-por-partida'`);
    await db.query(
      `INSERT INTO personaje_estado (personaje_id, historia_id) VALUES ('kaede', $1)
       ON CONFLICT DO NOTHING`,
      [HISTORIA_ID],
    );
    await db.query(`UPDATE personaje_estado SET rasgos = NULL`);
    await migrar(db);
    const { rows } = await db.query<{ rasgos: { nombre: string }[] }>(
      `SELECT rasgos FROM personaje_estado WHERE personaje_id = 'kaede'`,
    );
    expect(rows[0]?.rasgos?.[0]?.nombre).toBe('arrogancia');
    await db.cerrar();
  });
});
```

Añadir a los imports del fichero lo que falte: `import { HISTORIA_ID, sembrar } from './ayuda.js';`, `crearDbDePrueba` de `../src/db/client.js` y `migrar` de `../src/db/migrate.js`.

En `packages/server/tests/efecto.test.ts`, añadir:

```ts
it('el rebobinado sabe registrar las tablas del registro', async () => {
  const { db } = await sembrar();
  for (const [tabla, claves] of [
    ['ficha', [HISTORIA_ID, '__jugador__']],
    ['atributo', [HISTORIA_ID, '__jugador__', 'control']],
    ['talento', [HISTORIA_ID, '__jugador__', 'control']],
    ['habilidad', ['hab-1']],
    ['objeto', ['obj-1']],
  ] as const) {
    await expect(registrarCambio(db, TURNO_RAIZ, tabla, [...claves])).resolves.not.toThrow();
  }
  await db.cerrar();
});
```

(Importa `TURNO_RAIZ` de `./ayuda.js` si no estaba.)

- [ ] **Step 2: Ejecutar y ver que fallan**

Run: `npx vitest run packages/server/tests/migracion.test.ts packages/server/tests/efecto.test.ts`
Expected: FAIL — las tablas no existen y `registrarCambio` lanza "Tabla no registrable para rebobinado: ficha".

- [ ] **Step 3: Añadir el esquema**

Al final de `schema.sql`:

```sql
-- --- El registro ------------------------------------------------------------
--
-- Todo por partida: dos historias en el mismo mundo evolucionan a sus
-- personajes por separado. `personaje_id` no lleva clave foránea porque el
-- jugador también tiene ficha y no es una fila de `personaje`: es '__jugador__'.

CREATE TABLE IF NOT EXISTS ficha (
  historia_id  text NOT NULL REFERENCES historia(id) ON DELETE CASCADE,
  personaje_id text NOT NULL,
  titulo       text NOT NULL DEFAULT '',
  afiliacion   text NOT NULL DEFAULT '',
  -- Etiqueta corta: entera, herida, agotada.
  estado       text NOT NULL DEFAULT 'entero',
  dinero       integer NOT NULL DEFAULT 0 CHECK (dinero >= 0),
  -- Cuánto sabe el jugador de esta persona. Afina lo que su ficha enseña.
  conocimiento integer NOT NULL DEFAULT 0 CHECK (conocimiento BETWEEN 0 AND 100),
  PRIMARY KEY (historia_id, personaje_id)
);

-- Tabla y no JSON: el ranking compara entre personajes.
CREATE TABLE IF NOT EXISTS atributo (
  historia_id   text NOT NULL REFERENCES historia(id) ON DELETE CASCADE,
  personaje_id  text NOT NULL,
  clave         text NOT NULL,
  valor         integer NOT NULL CHECK (valor BETWEEN 0 AND 100),
  base          integer NOT NULL CHECK (base BETWEEN 0 AND 100),
  -- Cómo lo sabe el jugador: "lo viste sostener el escudo veinte minutos".
  evidencia     text NOT NULL DEFAULT '',
  -- Índice del turno del último cambio. Nulo si nunca se ha movido.
  ultimo_cambio integer,
  PRIMARY KEY (historia_id, personaje_id, clave)
);

CREATE TABLE IF NOT EXISTS talento (
  historia_id  text NOT NULL REFERENCES historia(id) ON DELETE CASCADE,
  personaje_id text NOT NULL,
  clave        text NOT NULL,
  valor        integer NOT NULL CHECK (valor BETWEEN 1 AND 10),
  PRIMARY KEY (historia_id, personaje_id, clave)
);

CREATE TABLE IF NOT EXISTS habilidad (
  id                 text PRIMARY KEY,
  historia_id        text NOT NULL REFERENCES historia(id) ON DELETE CASCADE,
  personaje_id       text NOT NULL,
  nombre             text NOT NULL,
  descripcion        text NOT NULL DEFAULT '',
  valor              integer NOT NULL CHECK (valor BETWEEN 0 AND 100),
  procedencia        text NOT NULL DEFAULT '',
  adquirida_en_turno integer NOT NULL DEFAULT 0,
  ultimo_cambio      integer
);

CREATE INDEX IF NOT EXISTS idx_habilidad_personaje ON habilidad(historia_id, personaje_id);

-- Los objetos no se borran al perderlos: se marcan. Así el rebobinado los
-- recupera y la ficha puede contar qué tuviste.
CREATE TABLE IF NOT EXISTS objeto (
  id                text PRIMARY KEY,
  historia_id       text NOT NULL REFERENCES historia(id) ON DELETE CASCADE,
  poseedor_id       text NOT NULL,
  nombre            text NOT NULL,
  descripcion       text NOT NULL DEFAULT '',
  cantidad          integer NOT NULL DEFAULT 1 CHECK (cantidad >= 1),
  obtenido_en_turno integer NOT NULL DEFAULT 0,
  perdido_en_turno  integer
);

CREATE INDEX IF NOT EXISTS idx_objeto_poseedor ON objeto(historia_id, poseedor_id);

-- Qué define cada mundo: ejes de atributos, bandas, rangos, moneda.
ALTER TABLE mundo ADD COLUMN IF NOT EXISTS sistema jsonb;

-- Los rasgos se mudan a la partida. Nulo = todavía los del mundo.
ALTER TABLE personaje_estado ADD COLUMN IF NOT EXISTS rasgos jsonb;

-- Para los triángulos de la ficha: cuándo y hacia dónde se movió por última vez.
ALTER TABLE relacion ADD COLUMN IF NOT EXISTS ultimo_cambio integer;
ALTER TABLE relacion ADD COLUMN IF NOT EXISTS ultima_direccion text;

-- Migraciones que solo pueden correr una vez: las que transforman datos.
CREATE TABLE IF NOT EXISTS migracion (
  nombre      text PRIMARY KEY,
  aplicada_en timestamptz NOT NULL DEFAULT now()
);
```

- [ ] **Step 4: Las migraciones únicas**

En `migrate.ts`, sustituir `migrar` y añadir `aplicarUnaVez`:

```ts
export async function migrar(db: Db): Promise<void> {
  const sql = await readFile(RUTA_ESQUEMA, 'utf8');
  await db.exec(sql);

  /*
   * La intensidad de las relaciones pasa de 0-10 a 0-100.
   *
   * Con diez escalones no se aprecia el movimiento. Va en una migración única
   * porque multiplica datos: aplicada en cada arranque, una relación de 6
   * acabaría en 6000.
   */
  await aplicarUnaVez(
    db,
    'relacion-intensidad-100',
    `ALTER TABLE relacion DROP CONSTRAINT IF EXISTS relacion_intensidad_check;
     UPDATE relacion SET intensidad = intensidad * 10;
     ALTER TABLE relacion ADD CONSTRAINT relacion_intensidad_0_100
       CHECK (intensidad BETWEEN 0 AND 100);`,
  );

  /*
   * Los rasgos vivían en `personaje`, que es del mundo: dos partidas en el
   * mismo mundo compartían el arco de sus personajes. Se copian una vez a cada
   * estado de partida existente; a partir de ahí cada partida lleva los suyos.
   */
  await aplicarUnaVez(
    db,
    'rasgos-por-partida',
    `UPDATE personaje_estado pe SET rasgos = p.rasgos
       FROM personaje p
      WHERE pe.personaje_id = p.id AND pe.rasgos IS NULL;`,
  );
}

/**
 * Corre `sql` solo si la migración `nombre` no consta como aplicada.
 * Devuelve si la ha aplicado ahora.
 */
export async function aplicarUnaVez(db: Db, nombre: string, sql: string): Promise<boolean> {
  const { rows } = await db.query<{ nombre: string }>(
    `SELECT nombre FROM migracion WHERE nombre = $1`,
    [nombre],
  );
  if (rows.length > 0) return false;
  await db.exec(sql);
  await db.query(`INSERT INTO migracion (nombre) VALUES ($1)`, [nombre]);
  return true;
}
```

Y añadir a `TABLAS_ESPERADAS`: `'escena'`, `'ficha'`, `'atributo'`, `'talento'`, `'habilidad'`, `'objeto'`, `'migracion'`.

- [ ] **Step 5: Rebobinado y volcado**

En `efecto.ts`, ampliar `CLAVES_POR_TABLA`:

```ts
  ficha: ['historia_id', 'personaje_id'],
  atributo: ['historia_id', 'personaje_id', 'clave'],
  talento: ['historia_id', 'personaje_id', 'clave'],
  habilidad: ['id'],
  objeto: ['id'],
```

En `rescatar.ts`, añadir a la lista del volcado: `'escena'`, `'ficha'`, `'atributo'`, `'talento'`, `'habilidad'`, `'objeto'`.

- [ ] **Step 6: Ejecutar y ver que pasan**

Run: `npx vitest run packages/server/tests/migracion.test.ts packages/server/tests/efecto.test.ts packages/server/tests/db.test.ts`
Expected: PASS

- [ ] **Step 7: Commit**

```bash
git add packages/server/src/db packages/server/src/rescatar.ts packages/server/tests
git commit -m "El registro tiene donde vivir: tablas por partida y migraciones unicas"
```

---

### Task 2: Tipos compartidos, el sistema de cada mundo y su carga

**Files:**
- Create: `packages/shared/src/types/registro.ts`
- Modify: `packages/shared/src/index.ts`, `packages/shared/src/types/mundo.ts`, `packages/shared/src/types/memoria.ts`
- Modify: `packages/server/src/db/repos/mundo.ts`, `packages/server/src/worlds/loader.ts`
- Modify: `worlds/ua-el-asiento-vacio/mundo.json`, `worlds/el-ultimo-tren/mundo.json`
- Test: `packages/server/tests/mundo.test.ts`, `packages/server/tests/ayuda.ts`

**Interfaces:**
- Produces (`@umbral/shared`): `EjeAtributo`, `BandaLetra`, `SistemaMundo`, `CabeceraFicha`, `Atributo`, `Talento`, `Habilidad`, `Objeto`, `FichaCompleta`, `SISTEMA_POR_DEFECTO`.
- Produces: `Mundo.sistema: SistemaMundo`; `EstadoPersonaje.rasgos: Rasgo[] | null`; `Relacion.ultimoCambio: number | null`, `Relacion.ultimaDireccion: 'sube' | 'baja' | null`.

- [ ] **Step 1: Escribir la prueba que falla**

En `packages/server/tests/mundo.test.ts`, añadir:

```ts
describe('el sistema de cada mundo', () => {
  it('U.A. declara sus ejes, su moneda y sus rangos', async () => {
    const { mundo } = await leerMundoDeDisco(join(DIRECTORIO_MUNDOS, 'ua-el-asiento-vacio'));
    expect(mundo.sistema.atributos.map((a) => a.clave)).toEqual([
      'potencia', 'control', 'aguante', 'instinto',
    ]);
    expect(mundo.sistema.moneda.simbolo).toBe('¥');
    expect(mundo.sistema.rangos.escalones[0]?.nombre).toBe('Sin licencia');
  });

  it('el tren tiene ejes propios, no los de U.A.', async () => {
    const { mundo } = await leerMundoDeDisco(join(DIRECTORIO_MUNDOS, 'el-ultimo-tren'));
    expect(mundo.sistema.atributos.map((a) => a.clave)).toEqual([
      'nervio', 'mana', 'labia', 'resistencia',
    ]);
  });

  it('un mundo sin sistema recibe el de por defecto al guardarse y leerse', async () => {
    const { db } = await sembrar();
    const leido = await obtenerMundo(db, MUNDO_ID);
    expect(leido?.sistema.atributos.length).toBeGreaterThan(0);
    expect(leido?.sistema.bandas.at(-1)).toEqual({ letra: 'SS', hasta: 100 });
    await db.cerrar();
  });
});
```

(Imports: `obtenerMundo` de `../src/db/repos/mundo.js`; `MUNDO_ID`, `sembrar` de `./ayuda.js`; `leerMundoDeDisco`, `DIRECTORIO_MUNDOS` de `../src/worlds/loader.js`; `join` de `node:path`.)

- [ ] **Step 2: Ejecutar y ver que falla**

Run: `npx vitest run packages/server/tests/mundo.test.ts`
Expected: FAIL — `mundo.sistema` es `undefined`.

- [ ] **Step 3: Los tipos**

Crear `packages/shared/src/types/registro.ts`:

```ts
/**
 * El registro: la ficha de cada personaje dentro de una partida.
 *
 * Tres capas con tres velocidades: el TALENTO (1-10) es fijo; los ATRIBUTOS
 * (0-100) suben con esfuerzo; el RANGO no se guarda, se deriva. Todo vive por
 * partida: dos historias en el mismo mundo no comparten nada de esto.
 */

/** Un eje de atributo. Los define cada mundo: U.A. no se mide como un tren. */
export interface EjeAtributo {
  clave: string;
  nombre: string;
  descripcion: string;
}

/** Una letra y el valor máximo que cubre. Cada tramo se parte en -, nada y +. */
export interface BandaLetra {
  letra: string;
  hasta: number;
}

export interface SistemaMundo {
  /** Los ejes. Cada personaje tiene un talento y un atributo por eje. */
  atributos: EjeAtributo[];
  bandas: BandaLetra[];
  /** El rango sale de la media de atributos, o del máximo si el mundo premia destacar. */
  rangos: { base: 'media' | 'maximo'; escalones: { nombre: string; umbral: number }[] };
  moneda: { nombre: string; simbolo: string };
  /**
   * Qué significa cada letra EN ESTE MUNDO. Lo lee el generador de fichas para
   * que un alumno de primero no salga con potencia de héroe profesional.
   */
  guiaDeEscala: string;
}

export const SISTEMA_POR_DEFECTO: SistemaMundo = {
  atributos: [
    { clave: 'cuerpo', nombre: 'Cuerpo', descripcion: 'Fuerza, aguante, salud.' },
    { clave: 'mente', nombre: 'Mente', descripcion: 'Conocimiento, cálculo, memoria.' },
    { clave: 'temple', nombre: 'Temple', descripcion: 'Sangre fría, voluntad.' },
    { clave: 'trato', nombre: 'Trato', descripcion: 'Leer y mover a la gente.' },
  ],
  bandas: [
    { letra: 'F', hasta: 20 },
    { letra: 'E', hasta: 35 },
    { letra: 'D', hasta: 50 },
    { letra: 'C', hasta: 65 },
    { letra: 'B', hasta: 78 },
    { letra: 'A', hasta: 89 },
    { letra: 'S', hasta: 97 },
    { letra: 'SS', hasta: 100 },
  ],
  rangos: {
    base: 'media',
    escalones: [
      { nombre: 'Novato', umbral: 0 },
      { nombre: 'Curtido', umbral: 35 },
      { nombre: 'Experto', umbral: 65 },
    ],
  },
  moneda: { nombre: 'monedas', simbolo: '' },
  guiaDeEscala:
    'F-E: alguien corriente o que empieza. D-C: un profesional competente. ' +
    'B-A: de los mejores en lo suyo. S-SS: leyendas.',
};

export interface CabeceraFicha {
  historiaId: string;
  personajeId: string;
  titulo: string;
  afiliacion: string;
  /** Etiqueta corta: entera, herida, agotada. */
  estado: string;
  dinero: number;
  /** 0-100: cuánto sabe el jugador de esta persona. */
  conocimiento: number;
}

export interface Atributo {
  historiaId: string;
  personajeId: string;
  clave: string;
  valor: number;
  base: number;
  /** El último motivo por el que se movió, o cómo lo sabe el jugador. */
  evidencia: string;
  /** Índice del turno del último cambio; null si nunca se ha movido. */
  ultimoCambio: number | null;
}

export interface Talento {
  historiaId: string;
  personajeId: string;
  clave: string;
  valor: number;
}

export interface Habilidad {
  id: string;
  historiaId: string;
  personajeId: string;
  nombre: string;
  descripcion: string;
  valor: number;
  /** "cuatro años de kendo" */
  procedencia: string;
  adquiridaEnTurno: number;
  ultimoCambio: number | null;
}

export interface Objeto {
  id: string;
  historiaId: string;
  poseedorId: string;
  nombre: string;
  descripcion: string;
  cantidad: number;
  obtenidoEnTurno: number;
  /** Nulo mientras se tenga. */
  perdidoEnTurno: number | null;
}

export interface FichaCompleta {
  cabecera: CabeceraFicha;
  atributos: Atributo[];
  talentos: Talento[];
  habilidades: Habilidad[];
  /** Solo los que se tienen ahora. */
  objetos: Objeto[];
}
```

En `packages/shared/src/index.ts`, añadir `export * from './types/registro.js';`.

En `mundo.ts`: `import type { SistemaMundo } from './registro.js';` y añadir a `Mundo`:

```ts
  /** Ejes, bandas, rangos y moneda de este mundo. Ver `SistemaMundo`. */
  sistema: SistemaMundo;
```

y a `EstadoPersonaje`:

```ts
  /**
   * Los rasgos tal y como van EN ESTA PARTIDA. Nulo mientras nada los haya
   * movido: entonces valen los del mundo.
   */
  rasgos: Rasgo[] | null;
```

En `memoria.ts`, cambiar el comentario de `intensidad` a `/** 0-100: cuánto te aprecia o pesa este vínculo. */` y añadir a `Relacion`:

```ts
  /** Índice del turno del último movimiento. Pinta el triángulo de la ficha. */
  ultimoCambio: number | null;
  ultimaDireccion: 'sube' | 'baja' | null;
```

- [ ] **Step 4: Leer y guardar el sistema**

En `repos/mundo.ts`: añadir `sistema: SistemaMundo | null;` a `FilaMundo`; en `aMundo`, `sistema: fila.sistema ?? SISTEMA_POR_DEFECTO,`; en `guardarMundo`, añadir la columna `sistema` como `$15` al INSERT, `sistema = EXCLUDED.sistema` al UPDATE y `JSON.stringify(mundo.sistema)` a los parámetros. Importar `SISTEMA_POR_DEFECTO` y `type SistemaMundo` de `@umbral/shared`.

En `loader.ts`, añadir el esquema y usarlo en `MundoEsquema`:

```ts
const SistemaEsquema = z.object({
  atributos: z
    .array(z.object({ clave: z.string().min(1), nombre: z.string().min(1), descripcion: z.string() }))
    .min(1),
  bandas: z.array(z.object({ letra: z.string().min(1), hasta: z.number().int().min(0).max(100) })).min(1),
  rangos: z.object({
    base: z.enum(['media', 'maximo']),
    escalones: z.array(z.object({ nombre: z.string().min(1), umbral: z.number().int().min(0).max(100) })).min(1),
  }),
  moneda: z.object({ nombre: z.string(), simbolo: z.string() }),
  guiaDeEscala: z.string().min(1),
});
```

En `MundoEsquema`: `sistema: SistemaEsquema.default(SISTEMA_POR_DEFECTO),`, y pasar `sistema: datos.sistema` donde se construye el `Mundo`.

En `tests/ayuda.ts`, en `mundoDePrueba()`, añadir `sistema: SISTEMA_POR_DEFECTO,` (importado de `@umbral/shared`). En `guardarEstado` de las pruebas que construyan `EstadoPersonaje` literal, el compilador pedirá `rasgos: null`: añádelo donde salga el error en el Step 6.

- [ ] **Step 5: El sistema de los dos mundos**

En `worlds/ua-el-asiento-vacio/mundo.json`, añadir:

```json
"sistema": {
  "atributos": [
    { "clave": "potencia", "nombre": "Potencia", "descripcion": "La fuerza bruta del quirk y del cuerpo." },
    { "clave": "control", "nombre": "Control", "descripcion": "Precisión: hacer exactamente lo que quieres con tu quirk." },
    { "clave": "aguante", "nombre": "Aguante", "descripcion": "Cuánto resistes antes de caer: golpes, desgaste, dolor." },
    { "clave": "instinto", "nombre": "Instinto", "descripcion": "Leer el combate y la situación antes de que pasen." }
  ],
  "bandas": [
    { "letra": "F", "hasta": 20 }, { "letra": "E", "hasta": 35 },
    { "letra": "D", "hasta": 50 }, { "letra": "C", "hasta": 65 },
    { "letra": "B", "hasta": 78 }, { "letra": "A", "hasta": 89 },
    { "letra": "S", "hasta": 97 }, { "letra": "SS", "hasta": 100 }
  ],
  "rangos": {
    "base": "media",
    "escalones": [
      { "nombre": "Sin licencia", "umbral": 0 },
      { "nombre": "Provisional", "umbral": 30 },
      { "nombre": "Profesional", "umbral": 60 }
    ]
  },
  "moneda": { "nombre": "yenes", "simbolo": "¥" },
  "guiaDeEscala": "Un alumno de primero empieza entre F y E; los más fuertes de 1-A rozan la D en lo suyo. Un héroe profesional corriente está en C-B. Los profesores de U.A. y los héroes del top 10, en A-S. SS es All Might en su mejor momento."
}
```

En `worlds/el-ultimo-tren/mundo.json`:

```json
"sistema": {
  "atributos": [
    { "clave": "nervio", "nombre": "Nervio", "descripcion": "Sangre fría cuando el tren cambia bajo tus pies." },
    { "clave": "mana", "nombre": "Maña", "descripcion": "Arreglar, forzar, improvisar con las manos." },
    { "clave": "labia", "nombre": "Labia", "descripcion": "Sacar a la gente lo que no quiere dar." },
    { "clave": "resistencia", "nombre": "Resistencia", "descripcion": "Frío, hambre, vigilia, golpes." }
  ],
  "bandas": [
    { "letra": "F", "hasta": 20 }, { "letra": "E", "hasta": 35 },
    { "letra": "D", "hasta": 50 }, { "letra": "C", "hasta": 65 },
    { "letra": "B", "hasta": 78 }, { "letra": "A", "hasta": 89 },
    { "letra": "S", "hasta": 97 }, { "letra": "SS", "hasta": 100 }
  ],
  "rangos": {
    "base": "maximo",
    "escalones": [
      { "nombre": "Pasajero", "umbral": 0 },
      { "nombre": "Habitual", "umbral": 40 },
      { "nombre": "Del tren", "umbral": 70 }
    ]
  },
  "moneda": { "nombre": "fichas", "simbolo": "fch" },
  "guiaDeEscala": "Un pasajero recién despierto está en F-E en casi todo. La tripulación lleva años: C-B en lo suyo. Lo que lleva décadas en el tren roza la A. Nadie conocido llega a S."
}
```

- [ ] **Step 6: Ejecutar y ver que pasa, y el typecheck**

Run: `npx vitest run packages/server/tests/mundo.test.ts && npm run typecheck`
Expected: PASS y typecheck limpio. Si el typecheck señala literales de `EstadoPersonaje` o `Relacion` en pruebas o código, añade `rasgos: null` o `ultimoCambio: null, ultimaDireccion: null` en cada uno. En `repos/hilo.ts`, `aRelacion` y `guardarRelacion` deben leer y escribir `ultimo_cambio` y `ultima_direccion` (ampliar `FilaRelacion`, el INSERT, el `ON CONFLICT ... SET` y los parámetros); y en `repos/personaje.ts`, `aEstado` debe mapear `rasgos: fila.rasgos ?? null` (añadir `rasgos: Rasgo[] | null` a `FilaEstado`). `guardarEstado` NO escribe `rasgos`: tiene su propia función en la Task 5.

- [ ] **Step 7: Commit**

```bash
git add packages/shared packages/server worlds
git commit -m "Cada mundo declara su sistema: ejes, bandas, rangos y moneda"
```

---

### Task 3: La economía, en funciones puras

**Files:**
- Create: `packages/server/src/engine/economia.ts`
- Test: `packages/server/tests/economia.test.ts`

**Interfaces:**
- Consumes: `BandaLetra`, `SistemaMundo` (Task 2).
- Produces:
  - `subidaAtributo(talento: number, valor: number): number`
  - `cambioRelacion(valor: number, direccion: 'sube' | 'baja'): number` (con signo)
  - `subidaConocimiento(valor: number): number`
  - `acotar100(n: number): number`
  - `letraDe(valor: number, bandas: BandaLetra[]): string` → `'F+'`, `'E-'`, `'C'`
  - `letraAproximada(valor: number, bandas: BandaLetra[]): string` → `'F'`
  - `rangoDe(valores: number[], sistema: SistemaMundo): string`

- [ ] **Step 1: Escribir las pruebas que fallan**

Crear `packages/server/tests/economia.test.ts`:

```ts
/**
 * La economía del registro. Si estas cifras se mueven, cambia el ritmo de
 * progreso de todas las partidas: es una decisión, no un detalle.
 */

import { describe, expect, it } from 'vitest';
import { SISTEMA_POR_DEFECTO } from '@umbral/shared';
import {
  cambioRelacion,
  letraAproximada,
  letraDe,
  rangoDe,
  subidaAtributo,
  subidaConocimiento,
} from '../src/engine/economia.js';

const BANDAS = SISTEMA_POR_DEFECTO.bandas;

describe('subidaAtributo, la tabla del spec', () => {
  it.each([
    [5, 0, 6],
    [8, 0, 10],
    [3, 60, 1],
    [8, 80, 1],
  ])('talento %i desde %i sube %i', (talento, valor, esperado) => {
    expect(subidaAtributo(talento, valor)).toBe(esperado);
  });

  it('al tocar techo deja de subir', () => {
    expect(subidaAtributo(3, 95)).toBe(0);
  });

  it('un talento 8 desde F acaba pasando a un talento 3 desde E-, en un número razonable de esfuerzos', () => {
    let prodigio = 0;
    let noble = 35;
    let esfuerzos = 0;
    while (prodigio <= noble && esfuerzos < 50) {
      prodigio += subidaAtributo(8, prodigio);
      noble += subidaAtributo(3, noble);
      esfuerzos++;
    }
    expect(prodigio).toBeGreaterThan(noble);
    expect(esfuerzos).toBeLessThanOrEqual(15);
  });

  it('repetir quinientas veces no acerca a nadie a 100', () => {
    let v = 0;
    for (let i = 0; i < 500; i++) v += subidaAtributo(10, v);
    expect(v).toBeLessThan(95);
  });

  it('el crecimiento es sublineal: los últimos cien esfuerzos dan menos que los primeros diez', () => {
    let v = 0;
    let primeros = 0;
    for (let i = 0; i < 10; i++) {
      const s = subidaAtributo(5, v);
      primeros += s;
      v += s;
    }
    for (let i = 10; i < 400; i++) v += subidaAtributo(5, v);
    const antes = v;
    for (let i = 0; i < 100; i++) v += subidaAtributo(5, v);
    expect(v - antes).toBeLessThan(primeros);
  });
});

describe('cambioRelacion', () => {
  it('ganarse a alguien indiferente es más rápido que a quien te odia', () => {
    expect(cambioRelacion(50, 'sube')).toBeGreaterThan(cambioRelacion(5, 'sube'));
  });

  it('una amistad muy sólida cuesta más de un desaire perderla', () => {
    expect(Math.abs(cambioRelacion(90, 'baja'))).toBeLessThan(Math.abs(cambioRelacion(30, 'baja')));
  });

  it('siempre se mueve al menos uno, y con signo', () => {
    expect(cambioRelacion(2, 'sube')).toBeGreaterThanOrEqual(1);
    expect(cambioRelacion(98, 'baja')).toBeLessThanOrEqual(-1);
  });

  it('nunca se sale de 0-100', () => {
    expect(99 + cambioRelacion(99, 'sube')).toBeLessThanOrEqual(107);
  });
});

describe('subidaConocimiento', () => {
  it('siempre suma algo hasta llegar a 100', () => {
    expect(subidaConocimiento(0)).toBeGreaterThan(0);
    expect(subidaConocimiento(97)).toBeGreaterThanOrEqual(1);
    expect(subidaConocimiento(100)).toBe(0);
  });
});

describe('las letras', () => {
  it.each([
    [0, 'F-'],
    [10, 'F'],
    [18, 'F+'],
    [21, 'E-'],
    [33, 'E+'],
    [50, 'D+'],
    [51, 'C-'],
    [100, 'SS+'],
  ])('%i es %s', (valor, letra) => {
    expect(letraDe(valor, BANDAS)).toBe(letra);
  });

  it('la aproximada es la letra sin signo', () => {
    expect(letraAproximada(18, BANDAS)).toBe('F');
    expect(letraAproximada(51, BANDAS)).toBe('C');
  });
});

describe('el rango se deriva', () => {
  it('por la media de atributos', () => {
    const sistema = {
      ...SISTEMA_POR_DEFECTO,
      rangos: {
        base: 'media' as const,
        escalones: [
          { nombre: 'Sin licencia', umbral: 0 },
          { nombre: 'Provisional', umbral: 30 },
        ],
      },
    };
    expect(rangoDe([20, 20, 20, 20], sistema)).toBe('Sin licencia');
    expect(rangoDe([30, 40, 20, 40], sistema)).toBe('Provisional');
  });

  it('o por el máximo, si el mundo premia destacar en una sola cosa', () => {
    const sistema = {
      ...SISTEMA_POR_DEFECTO,
      rangos: { base: 'maximo' as const, escalones: [{ nombre: 'Pasajero', umbral: 0 }, { nombre: 'Habitual', umbral: 40 }] },
    };
    expect(rangoDe([10, 10, 45, 10], sistema)).toBe('Habitual');
  });

  it('sin atributos, el primer escalón', () => {
    expect(rangoDe([], SISTEMA_POR_DEFECTO)).toBe('Novato');
  });
});
```

- [ ] **Step 2: Ejecutar y ver que falla**

Run: `npx vitest run packages/server/tests/economia.test.ts`
Expected: FAIL — "Cannot find module '../src/engine/economia.js'".

- [ ] **Step 3: Implementar**

Crear `packages/server/src/engine/economia.ts`:

```ts
/**
 * La economía del registro.
 *
 * El modelo dice QUÉ se movió y por qué; esto decide CUÁNTO. Si se dejara la
 * magnitud a un modelo, todo subiría cada turno y en treinta turnos los
 * números no significarían nada. Aquí, sin trucos: los débiles mejoran
 * rápido, los fuertes se estancan, y el talento explica a los prodigios.
 */

import type { BandaLetra, SistemaMundo } from '@umbral/shared';

export const acotar100 = (n: number) => Math.max(0, Math.min(100, Math.round(n)));

/** `max(0, redondear( 6 × (talento/5) × (1 − valor/100)^1.5 ))` */
export function subidaAtributo(talento: number, valor: number): number {
  const restante = Math.max(0, 1 - valor / 100);
  return Math.max(0, Math.round(6 * (talento / 5) * restante ** 1.5));
}

/**
 * `max(1, redondear( 8 × (1 − distanciaAlExtremo/100)^1.5 ))`, con signo.
 *
 * El mínimo de 1 existe porque una relación siempre debe poder moverse: un
 * techo en las relaciones frustraría mucho más que en los atributos.
 */
export function cambioRelacion(valor: number, direccion: 'sube' | 'baja'): number {
  const distancia = direccion === 'sube' ? 100 - valor : valor;
  const magnitud = Math.max(1, Math.round(8 * (1 - distancia / 100) ** 1.5));
  return direccion === 'sube' ? magnitud : -magnitud;
}

/** Conocer a alguien siempre avanza algo, pero cada vez menos. */
export function subidaConocimiento(valor: number): number {
  if (valor >= 100) return 0;
  return Math.min(100 - valor, Math.max(1, subidaAtributo(5, valor)));
}

function tramo(valor: number, bandas: BandaLetra[]): { banda: BandaLetra; desde: number } {
  let desde = 0;
  for (const banda of bandas) {
    if (valor <= banda.hasta) return { banda, desde };
    desde = banda.hasta + 1;
  }
  const ultima = bandas[bandas.length - 1]!;
  return { banda: ultima, desde: (bandas[bandas.length - 2]?.hasta ?? -1) + 1 };
}

/** "F+", "E-", "C". Cada tramo se parte en tres por posición dentro de él. */
export function letraDe(valor: number, bandas: BandaLetra[]): string {
  const { banda, desde } = tramo(valor, bandas);
  const ancho = banda.hasta - desde + 1;
  const posicion = (valor - desde) / ancho;
  const signo = posicion < 1 / 3 ? '-' : posicion < 2 / 3 ? '' : '+';
  return `${banda.letra}${signo}`;
}

/** La letra sin signo: lo que se ve de alguien a quien conoces a medias. */
export function letraAproximada(valor: number, bandas: BandaLetra[]): string {
  return tramo(valor, bandas).banda.letra;
}

/** El rango no se otorga: se alcanza al cruzar el umbral del mundo. */
export function rangoDe(valores: number[], sistema: SistemaMundo): string {
  const escalones = [...sistema.rangos.escalones].sort((a, b) => a.umbral - b.umbral);
  if (valores.length === 0) return escalones[0]?.nombre ?? '';
  const base =
    sistema.rangos.base === 'maximo'
      ? Math.max(...valores)
      : valores.reduce((a, b) => a + b, 0) / valores.length;
  let rango = escalones[0]?.nombre ?? '';
  for (const e of escalones) if (base >= e.umbral) rango = e.nombre;
  return rango;
}
```

- [ ] **Step 4: Ejecutar y ver que pasa**

Run: `npx vitest run packages/server/tests/economia.test.ts`
Expected: PASS. Si `33 → 'E+'` o `21 → 'E-'` fallaran, revisa `tramo`: E cubre 21-35 (ancho 15), así que 21-25 es `-`, 26-30 sin signo y 31-35 `+`.

- [ ] **Step 5: Commit**

```bash
git add packages/server/src/engine/economia.ts packages/server/tests/economia.test.ts
git commit -m "La economia del registro: el motor decide cuanto sube cada cosa"
```

---

### Task 4: El repositorio del registro

**Files:**
- Create: `packages/server/src/db/repos/registro.ts`
- Modify: `packages/server/src/db/repos/hilo.ts` (añadir `obtenerRelacion`)
- Test: `packages/server/tests/registro-repo.test.ts`

**Interfaces:**
- Consumes: tipos de la Task 2, tablas de la Task 1.
- Produces:
  - `obtenerCabecera(db, historiaId, personajeId): Promise<CabeceraFicha | null>`
  - `guardarCabecera(db, c: CabeceraFicha): Promise<void>`
  - `crearCabeceraSiFalta(db, c: CabeceraFicha): Promise<boolean>` — true si la ha creado ahora
  - `listarCabeceras(db, historiaId): Promise<CabeceraFicha[]>`
  - `listarAtributos(db, historiaId, personajeId?: string): Promise<Atributo[]>`
  - `guardarAtributo(db, a: Atributo): Promise<void>`
  - `listarTalentos(db, historiaId, personajeId): Promise<Talento[]>`
  - `guardarTalento(db, t: Talento): Promise<void>`
  - `listarHabilidades(db, historiaId, personajeId): Promise<Habilidad[]>`
  - `guardarHabilidad(db, h: Habilidad): Promise<void>`
  - `listarObjetos(db, historiaId, poseedorId): Promise<Objeto[]>` — solo los que se tienen
  - `guardarObjeto(db, o: Objeto): Promise<void>`
  - `obtenerFicha(db, historiaId, personajeId): Promise<FichaCompleta | null>`
  - en `hilo.ts`: `obtenerRelacion(db, historiaId, deId, aId): Promise<Relacion | null>`

- [ ] **Step 1: Escribir la prueba que falla**

Crear `packages/server/tests/registro-repo.test.ts`:

```ts
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { JUGADOR } from '@umbral/shared';
import type { Db } from '../src/db/client.js';
import { HISTORIA_ID, sembrar } from './ayuda.js';
import {
  crearCabeceraSiFalta,
  guardarAtributo,
  guardarHabilidad,
  guardarObjeto,
  guardarTalento,
  listarAtributos,
  obtenerFicha,
} from '../src/db/repos/registro.js';
import { guardarRelacion, obtenerRelacion } from '../src/db/repos/hilo.js';

let db: Db;
beforeEach(async () => ({ db } = await sembrar()));
afterEach(async () => db.cerrar());

const cabecera = {
  historiaId: HISTORIA_ID,
  personajeId: JUGADOR,
  titulo: 'Alumna de traslado',
  afiliacion: 'Clase 1-A',
  estado: 'entera',
  dinero: 340,
  conocimiento: 100,
};

describe('la ficha de una partida', () => {
  it('se crea una vez: la segunda no pisa la primera', async () => {
    expect(await crearCabeceraSiFalta(db, cabecera)).toBe(true);
    expect(await crearCabeceraSiFalta(db, { ...cabecera, dinero: 0 })).toBe(false);
    expect((await obtenerFicha(db, HISTORIA_ID, JUGADOR))?.cabecera.dinero).toBe(340);
  });

  it('reúne atributos, talentos, habilidades y solo los objetos que se tienen', async () => {
    await crearCabeceraSiFalta(db, cabecera);
    await guardarTalento(db, { historiaId: HISTORIA_ID, personajeId: JUGADOR, clave: 'control', valor: 7 });
    await guardarAtributo(db, {
      historiaId: HISTORIA_ID, personajeId: JUGADOR, clave: 'control',
      valor: 31, base: 25, evidencia: 'aguantaste el eco', ultimoCambio: 4,
    });
    await guardarHabilidad(db, {
      id: 'hab-1', historiaId: HISTORIA_ID, personajeId: JUGADOR, nombre: 'Lectura de intención',
      descripcion: '', valor: 22, procedencia: 'cuatro años de kendo', adquiridaEnTurno: 0, ultimoCambio: null,
    });
    for (const [id, perdido] of [['obj-1', null], ['obj-2', 3]] as const) {
      await guardarObjeto(db, {
        id, historiaId: HISTORIA_ID, poseedorId: JUGADOR, nombre: id, descripcion: '',
        cantidad: 1, obtenidoEnTurno: 0, perdidoEnTurno: perdido,
      });
    }

    const ficha = await obtenerFicha(db, HISTORIA_ID, JUGADOR);
    expect(ficha?.talentos).toEqual([expect.objectContaining({ clave: 'control', valor: 7 })]);
    expect(ficha?.atributos[0]).toMatchObject({ valor: 31, ultimoCambio: 4 });
    expect(ficha?.habilidades[0]?.procedencia).toBe('cuatro años de kendo');
    expect(ficha?.objetos.map((o) => o.id)).toEqual(['obj-1']);
  });

  it('sin cabecera no hay ficha', async () => {
    expect(await obtenerFicha(db, HISTORIA_ID, 'kaede')).toBeNull();
  });

  it('lista los atributos de toda la partida, para el ranking', async () => {
    for (const p of [JUGADOR, 'kaede']) {
      await guardarAtributo(db, {
        historiaId: HISTORIA_ID, personajeId: p, clave: 'control',
        valor: 20, base: 20, evidencia: '', ultimoCambio: null,
      });
    }
    expect(await listarAtributos(db, HISTORIA_ID)).toHaveLength(2);
    expect(await listarAtributos(db, HISTORIA_ID, 'kaede')).toHaveLength(1);
  });
});

describe('la relación de alguien contigo', () => {
  it('se lee por los dos extremos', async () => {
    await guardarRelacion(db, {
      id: 'rel-1', historiaId: HISTORIA_ID, deId: 'kaede', aId: JUGADOR,
      naturaleza: 'te vigila', intensidad: 12, notaReciente: '', ultimoCambio: 3, ultimaDireccion: 'sube',
    });
    const r = await obtenerRelacion(db, HISTORIA_ID, 'kaede', JUGADOR);
    expect(r).toMatchObject({ intensidad: 12, ultimaDireccion: 'sube', ultimoCambio: 3 });
    expect(await obtenerRelacion(db, HISTORIA_ID, JUGADOR, 'kaede')).toBeNull();
  });
});
```

- [ ] **Step 2: Ejecutar y ver que falla**

Run: `npx vitest run packages/server/tests/registro-repo.test.ts`
Expected: FAIL — el módulo no existe.

- [ ] **Step 3: Implementar el repositorio**

Crear `packages/server/src/db/repos/registro.ts`:

```ts
/**
 * El registro de una partida: cabecera, atributos, talentos, habilidades y
 * objetos. Aquí no se decide nada; quien escribe durante un turno llama antes
 * a `registrarCambio`, igual que con el resto de tablas de la partida.
 */

import type {
  Atributo,
  CabeceraFicha,
  FichaCompleta,
  Habilidad,
  Objeto,
  Talento,
} from '@umbral/shared';
import type { Db } from '../client.js';

interface FilaCabecera {
  historia_id: string;
  personaje_id: string;
  titulo: string;
  afiliacion: string;
  estado: string;
  dinero: number;
  conocimiento: number;
}

const aCabecera = (f: FilaCabecera): CabeceraFicha => ({
  historiaId: f.historia_id,
  personajeId: f.personaje_id,
  titulo: f.titulo,
  afiliacion: f.afiliacion,
  estado: f.estado,
  dinero: f.dinero,
  conocimiento: f.conocimiento,
});

export async function obtenerCabecera(
  db: Db,
  historiaId: string,
  personajeId: string,
): Promise<CabeceraFicha | null> {
  const { rows } = await db.query<FilaCabecera>(
    `SELECT * FROM ficha WHERE historia_id = $1 AND personaje_id = $2`,
    [historiaId, personajeId],
  );
  return rows[0] ? aCabecera(rows[0]) : null;
}

export async function listarCabeceras(db: Db, historiaId: string): Promise<CabeceraFicha[]> {
  const { rows } = await db.query<FilaCabecera>(`SELECT * FROM ficha WHERE historia_id = $1`, [
    historiaId,
  ]);
  return rows.map(aCabecera);
}

export async function guardarCabecera(db: Db, c: CabeceraFicha): Promise<void> {
  await db.query(
    `INSERT INTO ficha (historia_id, personaje_id, titulo, afiliacion, estado, dinero, conocimiento)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     ON CONFLICT (historia_id, personaje_id) DO UPDATE SET
       titulo = EXCLUDED.titulo, afiliacion = EXCLUDED.afiliacion, estado = EXCLUDED.estado,
       dinero = EXCLUDED.dinero, conocimiento = EXCLUDED.conocimiento`,
    [c.historiaId, c.personajeId, c.titulo, c.afiliacion, c.estado, c.dinero, c.conocimiento],
  );
}

/**
 * Crea la cabecera solo si no existe. Es el cerrojo de la generación: si dos
 * caminos intentan generar la misma ficha a la vez, solo uno gana.
 */
export async function crearCabeceraSiFalta(db: Db, c: CabeceraFicha): Promise<boolean> {
  const { rows } = await db.query<{ personaje_id: string }>(
    `INSERT INTO ficha (historia_id, personaje_id, titulo, afiliacion, estado, dinero, conocimiento)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     ON CONFLICT (historia_id, personaje_id) DO NOTHING
     RETURNING personaje_id`,
    [c.historiaId, c.personajeId, c.titulo, c.afiliacion, c.estado, c.dinero, c.conocimiento],
  );
  return rows.length > 0;
}

interface FilaAtributo {
  historia_id: string;
  personaje_id: string;
  clave: string;
  valor: number;
  base: number;
  evidencia: string;
  ultimo_cambio: number | null;
}

const aAtributo = (f: FilaAtributo): Atributo => ({
  historiaId: f.historia_id,
  personajeId: f.personaje_id,
  clave: f.clave,
  valor: f.valor,
  base: f.base,
  evidencia: f.evidencia,
  ultimoCambio: f.ultimo_cambio,
});

export async function listarAtributos(
  db: Db,
  historiaId: string,
  personajeId?: string,
): Promise<Atributo[]> {
  const { rows } = personajeId
    ? await db.query<FilaAtributo>(
        `SELECT * FROM atributo WHERE historia_id = $1 AND personaje_id = $2 ORDER BY clave`,
        [historiaId, personajeId],
      )
    : await db.query<FilaAtributo>(`SELECT * FROM atributo WHERE historia_id = $1`, [historiaId]);
  return rows.map(aAtributo);
}

export async function guardarAtributo(db: Db, a: Atributo): Promise<void> {
  await db.query(
    `INSERT INTO atributo (historia_id, personaje_id, clave, valor, base, evidencia, ultimo_cambio)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     ON CONFLICT (historia_id, personaje_id, clave) DO UPDATE SET
       valor = EXCLUDED.valor, base = EXCLUDED.base, evidencia = EXCLUDED.evidencia,
       ultimo_cambio = EXCLUDED.ultimo_cambio`,
    [a.historiaId, a.personajeId, a.clave, a.valor, a.base, a.evidencia, a.ultimoCambio],
  );
}

export async function listarTalentos(
  db: Db,
  historiaId: string,
  personajeId: string,
): Promise<Talento[]> {
  const { rows } = await db.query<{ historia_id: string; personaje_id: string; clave: string; valor: number }>(
    `SELECT * FROM talento WHERE historia_id = $1 AND personaje_id = $2 ORDER BY clave`,
    [historiaId, personajeId],
  );
  return rows.map((f) => ({
    historiaId: f.historia_id,
    personajeId: f.personaje_id,
    clave: f.clave,
    valor: f.valor,
  }));
}

export async function guardarTalento(db: Db, t: Talento): Promise<void> {
  await db.query(
    `INSERT INTO talento (historia_id, personaje_id, clave, valor) VALUES ($1, $2, $3, $4)
     ON CONFLICT (historia_id, personaje_id, clave) DO UPDATE SET valor = EXCLUDED.valor`,
    [t.historiaId, t.personajeId, t.clave, t.valor],
  );
}

interface FilaHabilidad {
  id: string;
  historia_id: string;
  personaje_id: string;
  nombre: string;
  descripcion: string;
  valor: number;
  procedencia: string;
  adquirida_en_turno: number;
  ultimo_cambio: number | null;
}

export async function listarHabilidades(
  db: Db,
  historiaId: string,
  personajeId: string,
): Promise<Habilidad[]> {
  const { rows } = await db.query<FilaHabilidad>(
    `SELECT * FROM habilidad WHERE historia_id = $1 AND personaje_id = $2
      ORDER BY adquirida_en_turno, nombre`,
    [historiaId, personajeId],
  );
  return rows.map((f) => ({
    id: f.id,
    historiaId: f.historia_id,
    personajeId: f.personaje_id,
    nombre: f.nombre,
    descripcion: f.descripcion,
    valor: f.valor,
    procedencia: f.procedencia,
    adquiridaEnTurno: f.adquirida_en_turno,
    ultimoCambio: f.ultimo_cambio,
  }));
}

export async function guardarHabilidad(db: Db, h: Habilidad): Promise<void> {
  await db.query(
    `INSERT INTO habilidad (id, historia_id, personaje_id, nombre, descripcion, valor,
                            procedencia, adquirida_en_turno, ultimo_cambio)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
     ON CONFLICT (id) DO UPDATE SET
       nombre = EXCLUDED.nombre, descripcion = EXCLUDED.descripcion, valor = EXCLUDED.valor,
       procedencia = EXCLUDED.procedencia, ultimo_cambio = EXCLUDED.ultimo_cambio`,
    [h.id, h.historiaId, h.personajeId, h.nombre, h.descripcion, h.valor, h.procedencia,
     h.adquiridaEnTurno, h.ultimoCambio],
  );
}

interface FilaObjeto {
  id: string;
  historia_id: string;
  poseedor_id: string;
  nombre: string;
  descripcion: string;
  cantidad: number;
  obtenido_en_turno: number;
  perdido_en_turno: number | null;
}

export async function listarObjetos(
  db: Db,
  historiaId: string,
  poseedorId: string,
): Promise<Objeto[]> {
  const { rows } = await db.query<FilaObjeto>(
    `SELECT * FROM objeto WHERE historia_id = $1 AND poseedor_id = $2 AND perdido_en_turno IS NULL
      ORDER BY obtenido_en_turno, nombre`,
    [historiaId, poseedorId],
  );
  return rows.map((f) => ({
    id: f.id,
    historiaId: f.historia_id,
    poseedorId: f.poseedor_id,
    nombre: f.nombre,
    descripcion: f.descripcion,
    cantidad: f.cantidad,
    obtenidoEnTurno: f.obtenido_en_turno,
    perdidoEnTurno: f.perdido_en_turno,
  }));
}

export async function guardarObjeto(db: Db, o: Objeto): Promise<void> {
  await db.query(
    `INSERT INTO objeto (id, historia_id, poseedor_id, nombre, descripcion, cantidad,
                         obtenido_en_turno, perdido_en_turno)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
     ON CONFLICT (id) DO UPDATE SET
       poseedor_id = EXCLUDED.poseedor_id, cantidad = EXCLUDED.cantidad,
       perdido_en_turno = EXCLUDED.perdido_en_turno`,
    [o.id, o.historiaId, o.poseedorId, o.nombre, o.descripcion, o.cantidad,
     o.obtenidoEnTurno, o.perdidoEnTurno],
  );
}

export async function obtenerFicha(
  db: Db,
  historiaId: string,
  personajeId: string,
): Promise<FichaCompleta | null> {
  const cabecera = await obtenerCabecera(db, historiaId, personajeId);
  if (!cabecera) return null;
  const [atributos, talentos, habilidades, objetos] = await Promise.all([
    listarAtributos(db, historiaId, personajeId),
    listarTalentos(db, historiaId, personajeId),
    listarHabilidades(db, historiaId, personajeId),
    listarObjetos(db, historiaId, personajeId),
  ]);
  return { cabecera, atributos, talentos, habilidades, objetos };
}
```

En `repos/hilo.ts`, junto a `listarRelaciones`:

```ts
export async function obtenerRelacion(
  db: Db,
  historiaId: string,
  deId: string,
  aId: string,
): Promise<Relacion | null> {
  const { rows } = await db.query<FilaRelacion>(
    `SELECT * FROM relacion WHERE historia_id = $1 AND de_id = $2 AND a_id = $3`,
    [historiaId, deId, aId],
  );
  return rows[0] ? aRelacion(rows[0]) : null;
}
```

- [ ] **Step 4: Ejecutar y ver que pasa**

Run: `npx vitest run packages/server/tests/registro-repo.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add packages/server/src/db/repos packages/server/tests/registro-repo.test.ts
git commit -m "El repositorio del registro"
```

---

### Task 5: Los rasgos se mudan a la partida (el defecto del spec §4)

**Files:**
- Modify: `packages/server/src/db/repos/personaje.ts`
- Modify: `packages/server/src/engine/postproceso.ts` (`aplicarFormativo`, `moverRasgo`, `cerrarGrietasOlvidadas`)
- Modify: `packages/server/src/engine/narrador.ts` (`montarContextoNarracion`)
- Modify: `packages/server/src/servicios/historia.ts` (`montarFichaPersonaje`)
- Test: `packages/server/tests/rasgos-partida.test.ts`; ajustar `packages/server/tests/turno.test.ts` donde lea rasgos de `personaje`

**Interfaces:**
- Produces (en `repos/personaje.ts`):
  - `rasgosEnPartida(db, historiaId, personajeId): Promise<Rasgo[]>` — los de la partida o, si no hay, los del mundo
  - `guardarRasgosEnPartida(db, historiaId, personajeId, rasgos: Rasgo[]): Promise<void>`
  - `conRasgosDePartida(db, historiaId, personajes: Personaje[]): Promise<Personaje[]>` — copias con los rasgos de la partida

- [ ] **Step 1: Escribir la prueba que falla**

Crear `packages/server/tests/rasgos-partida.test.ts`:

```ts
/**
 * Dos partidas en el mismo mundo evolucionan a sus personajes por separado.
 *
 * Antes los rasgos vivían en `personaje`, que es del mundo: el Bakugo de una
 * partida arrastraba las grietas de la otra. Y peor: el cargador de mundos
 * los reescribía con los del disco en cada arranque, así que el arco de un
 * personaje se borraba al reiniciar el servidor.
 */

import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { DecisionDirector } from '@umbral/shared';
import type { Db } from '../src/db/client.js';
import { HISTORIA_ID, historiaDePrueba, sembrar } from './ayuda.js';
import { crearHistoria } from '../src/db/repos/historia.js';
import { abrirHistoria, jugarTurnoCompleto } from '../src/engine/turno.js';
import { ProveedorSimulado } from '../src/llm/simulado.js';
import { obtenerPersonaje, rasgosEnPartida } from '../src/db/repos/personaje.js';
import { rebobinar } from '../src/engine/rebobinado.js';
import { decisionDeEmergencia } from '@umbral/shared';

let db: Db;
let proveedor: ProveedorSimulado;
const OTRA = 'historia-otra';

beforeEach(async () => {
  ({ db } = await sembrar());
  proveedor = new ProveedorSimulado();
  await abrirHistoria(db, HISTORIA_ID, 'Despiertas.');
  await crearHistoria(db, { ...historiaDePrueba(), id: OTRA, turnoActualId: null });
  await abrirHistoria(db, OTRA, 'Despiertas en otra partida.');
});
afterEach(async () => db.cerrar());

function marcaAKaede(): DecisionDirector {
  return {
    ...decisionDeEmergencia(['kaede']),
    formativo: [{ personajeId: 'kaede', suceso: 'La dejaste en ridículo', rasgo: 'arrogancia', direccion: 'baja' }],
  };
}

async function turnoQueMarca(historiaId: string) {
  proveedor.encolarJson(marcaAKaede());
  proveedor.encolarTexto('Kaede aparta la vista.');
  proveedor.encolarJson({ hechos: [], estados: [], siguientePasoDelHilo: null });
  return jugarTurnoCompleto({ db, proveedor, historiaId, entradaJugador: 'Me río de ella' });
}

describe('los rasgos son de la partida', () => {
  it('lo que le pasa a Kaede en una partida no le pasa en la otra', async () => {
    await turnoQueMarca(HISTORIA_ID);

    const aqui = await rasgosEnPartida(db, HISTORIA_ID, 'kaede');
    const alli = await rasgosEnPartida(db, OTRA, 'kaede');
    expect(aqui.find((r) => r.nombre === 'arrogancia')?.estado).toBe('grieta');
    expect(alli.find((r) => r.nombre === 'arrogancia')?.estado).toBe('estable');
  });

  it('el personaje del mundo no se toca', async () => {
    await turnoQueMarca(HISTORIA_ID);
    const delMundo = await obtenerPersonaje(db, 'kaede');
    expect(delMundo?.rasgos.find((r) => r.nombre === 'arrogancia')?.actual).toBe(7);
  });

  it('rebobinar devuelve los rasgos de la partida', async () => {
    const t = await turnoQueMarca(HISTORIA_ID);
    await rebobinar(db, HISTORIA_ID, t.id);
    const r = await rasgosEnPartida(db, HISTORIA_ID, 'kaede');
    expect(r.find((x) => x.nombre === 'arrogancia')).toMatchObject({ actual: 7, estado: 'estable' });
  });
});
```

(`historiaDePrueba` existe en `ayuda.ts` y devuelve la `Historia` sembrada; si no exporta ese nombre, usa el que exporte para la historia de prueba.)

- [ ] **Step 2: Ejecutar y ver que falla**

Run: `npx vitest run packages/server/tests/rasgos-partida.test.ts`
Expected: FAIL — `rasgosEnPartida` no existe.

- [ ] **Step 3: El repositorio**

En `repos/personaje.ts`, añadir:

```ts
/** Los rasgos de este personaje EN ESTA PARTIDA; si nada los ha movido, los del mundo. */
export async function rasgosEnPartida(
  db: Db,
  historiaId: string,
  personajeId: string,
): Promise<Rasgo[]> {
  const estado = await obtenerEstado(db, historiaId, personajeId);
  if (estado?.rasgos) return estado.rasgos;
  return (await obtenerPersonaje(db, personajeId))?.rasgos ?? [];
}

export async function guardarRasgosEnPartida(
  db: Db,
  historiaId: string,
  personajeId: string,
  rasgos: Rasgo[],
): Promise<void> {
  await db.query(
    `INSERT INTO personaje_estado (personaje_id, historia_id, rasgos) VALUES ($1, $2, $3)
     ON CONFLICT (personaje_id, historia_id) DO UPDATE SET rasgos = EXCLUDED.rasgos`,
    [personajeId, historiaId, JSON.stringify(rasgos)],
  );
}

/** Copias de los personajes con los rasgos de la partida en lugar de los del mundo. */
export async function conRasgosDePartida(
  db: Db,
  historiaId: string,
  personajes: Personaje[],
): Promise<Personaje[]> {
  const estados = await listarEstados(db, historiaId);
  const porId = new Map(estados.map((e) => [e.personajeId, e.rasgos]));
  return personajes.map((p) => ({ ...p, rasgos: porId.get(p.id) ?? p.rasgos }));
}
```

Borrar `actualizarRasgos` (ya nadie debe escribir rasgos en `personaje` durante la partida). El cargador de mundos sigue escribiendo `personaje.rasgos`: son los rasgos del mundo, la base de cada partida.

- [ ] **Step 4: El post-proceso escribe en la partida**

En `postproceso.ts`:

- Quitar `actualizarRasgos` del import y añadir `conRasgosDePartida, guardarRasgosEnPartida`.
- En `aplicarFormativo`, sustituir la carga y la escritura:

```ts
  const [delMundo] = await obtenerExpedientes(db, [formativo.personajeId]);
  if (!delMundo) return 'ninguno';
  const [personaje] = await conRasgosDePartida(db, historiaId, [delMundo]);
```

y, al final, en lugar de `registrarCambio(db, turnoId, 'personaje', ...)` + `actualizarRasgos(...)`:

```ts
  await registrarCambio(db, turnoId, 'personaje_estado', [personaje!.id, historiaId]);
  await guardarRasgosEnPartida(
    db,
    historiaId,
    personaje!.id,
    moverRasgo(personaje!, formativo, consolida, indice),
  );
```

- En `cerrarGrietasOlvidadas`, cargar con `const personajes = await conRasgosDePartida(db, opciones.historiaId, await obtenerExpedientes(db, enEscena));` y escribir con `registrarCambio(db, turnoId, 'personaje_estado', [p.id, opciones.historiaId])` + `guardarRasgosEnPartida(db, opciones.historiaId, p.id, ...)`.

- [ ] **Step 5: Quien lee rasgos, los lee de la partida**

En `narrador.ts` (`montarContextoNarracion`), sustituir la carga de expedientes:

```ts
  const [delMundo, estados] = await Promise.all([
    obtenerExpedientes(db, idsConSalientes),
    listarEstados(db, historiaId),
  ]);
  const expedientes = await conRasgosDePartida(db, historiaId, delMundo);
```

En `servicios/historia.ts` (`montarFichaPersonaje`): `const rasgos = await rasgosEnPartida(db, historiaId, personajeId);` y devolver `personaje: { ...personaje, rasgos, expediente: null }, rasgos,`.

- [ ] **Step 6: Ejecutar y ver que pasa**

Run: `npx vitest run packages/server/tests/rasgos-partida.test.ts packages/server/tests/turno.test.ts`
Expected: PASS. Las pruebas de `turno.test.ts` que leían rasgos con `listarPersonajes` / `obtenerPersonaje` tras un suceso formativo deben pasar a leerlos con `rasgosEnPartida(db, HISTORIA_ID, id)`: ajústalas.

- [ ] **Step 7: Commit**

```bash
git add packages/server
git commit -m "Los rasgos son de la partida: dos historias ya no comparten el arco de nadie"
```

---

### Task 6: Generar la ficha de partida

**Files:**
- Create: `packages/server/src/engine/fichas.ts`, `packages/server/src/engine/prompts/fichas.ts`
- Modify: `packages/server/src/llm/simulado.ts`
- Test: `packages/server/tests/fichas.test.ts`

**Interfaces:**
- Consumes: repos de la Task 4, `SistemaMundo`, `obtenerMundo`, `obtenerHistoria`, `obtenerPersonaje`, `guardarRelacion`/`obtenerRelacion`.
- Produces:
  - `HERRAMIENTA_FICHA = 'generar_ficha'`
  - `FichaGeneradaEsquema` (Zod) y `type FichaGenerada`
  - `asegurarFicha(o: { db: Db; proveedor: ProveedorModelo; historiaId: string; personajeId: string }): Promise<boolean>` — true si la ha generado ahora
  - `asegurarFichas(o: { db; proveedor; historiaId }, ids: string[]): Promise<void>` — nunca lanza
  - En el simulado: `OpcionesSimulado.alGenerarFicha?: (o: OpcionesJson<unknown>) => unknown`

- [ ] **Step 1: Escribir la prueba que falla**

Crear `packages/server/tests/fichas.test.ts`:

```ts
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { JUGADOR } from '@umbral/shared';
import type { Db } from '../src/db/client.js';
import { HISTORIA_ID, sembrar } from './ayuda.js';
import { ProveedorSimulado } from '../src/llm/simulado.js';
import { asegurarFicha, asegurarFichas } from '../src/engine/fichas.js';
import { obtenerFicha } from '../src/db/repos/registro.js';
import { obtenerRelacion } from '../src/db/repos/hilo.js';

let db: Db;
beforeEach(async () => ({ db } = await sembrar()));
afterEach(async () => db.cerrar());

const generada = {
  titulo: 'Revisora del vagón 3',
  afiliacion: 'Tripulación',
  estado: 'entera',
  talentos: [{ clave: 'cuerpo', valor: 6 }, { clave: 'mente', valor: 14 }],
  atributos: [{ clave: 'cuerpo', valor: 44, evidencia: 'lleva veinte años de pie' }, { clave: 'inventado', valor: 90, evidencia: '' }],
  habilidades: [{ nombre: 'Leer billetes', descripcion: '', valor: 70, procedencia: 'oficio' }],
  objetos: [{ nombre: 'Taladradora de billetes', descripcion: '', cantidad: 1 }],
  dinero: 12,
  relacionContigo: { intensidad: 12, naturaleza: 'te vigila' },
};

describe('generar la ficha', () => {
  it('guarda lo generado, rellena lo que falta y descarta ejes que el mundo no tiene', async () => {
    const proveedor = new ProveedorSimulado({ alGenerarFicha: () => generada });
    expect(await asegurarFicha({ db, proveedor, historiaId: HISTORIA_ID, personajeId: 'kaede' })).toBe(true);

    const ficha = await obtenerFicha(db, HISTORIA_ID, 'kaede');
    expect(ficha?.cabecera.titulo).toBe('Revisora del vagón 3');
    // Los cuatro ejes del sistema por defecto, ni uno más.
    expect(ficha?.atributos.map((a) => a.clave).sort()).toEqual(['cuerpo', 'mente', 'temple', 'trato']);
    expect(ficha?.atributos.find((a) => a.clave === 'cuerpo')).toMatchObject({ valor: 44, base: 44 });
    // Lo que no vino, a valores neutros.
    expect(ficha?.atributos.find((a) => a.clave === 'temple')?.valor).toBe(10);
    // El talento se acota a 1-10 aunque el modelo se pase.
    expect(ficha?.talentos.find((t) => t.clave === 'mente')?.valor).toBe(10);
    expect(ficha?.talentos.find((t) => t.clave === 'temple')?.valor).toBe(5);
    expect(ficha?.objetos[0]?.nombre).toBe('Taladradora de billetes');

    const rel = await obtenerRelacion(db, HISTORIA_ID, 'kaede', JUGADOR);
    expect(rel).toMatchObject({ intensidad: 12, naturaleza: 'te vigila' });
  });

  it('no se regenera: la segunda vez no llama al modelo', async () => {
    let llamadas = 0;
    const proveedor = new ProveedorSimulado({ alGenerarFicha: () => (llamadas++, generada) });
    await asegurarFicha({ db, proveedor, historiaId: HISTORIA_ID, personajeId: 'kaede' });
    expect(await asegurarFicha({ db, proveedor, historiaId: HISTORIA_ID, personajeId: 'kaede' })).toBe(false);
    expect(llamadas).toBe(1);
  });

  it('el jugador tiene ficha, con todo el conocimiento de sí mismo y sin relación consigo', async () => {
    const proveedor = new ProveedorSimulado({ alGenerarFicha: () => generada });
    await asegurarFicha({ db, proveedor, historiaId: HISTORIA_ID, personajeId: JUGADOR });
    const ficha = await obtenerFicha(db, HISTORIA_ID, JUGADOR);
    expect(ficha?.cabecera.conocimiento).toBe(100);
    expect(await obtenerRelacion(db, HISTORIA_ID, JUGADOR, JUGADOR)).toBeNull();
  });

  it('si el modelo falla, asegurarFichas no revienta y no deja una cabecera a medias', async () => {
    const proveedor = new ProveedorSimulado({ alGenerarFicha: () => { throw new Error('caído'); } });
    await expect(asegurarFichas({ db, proveedor, historiaId: HISTORIA_ID }, ['kaede'])).resolves.toBeUndefined();
    expect(await obtenerFicha(db, HISTORIA_ID, 'kaede')).toBeNull();
  });

  it('sin respuesta guionada, el simulado devuelve una ficha neutra válida', async () => {
    const proveedor = new ProveedorSimulado();
    await asegurarFicha({ db, proveedor, historiaId: HISTORIA_ID, personajeId: 'kaede' });
    expect((await obtenerFicha(db, HISTORIA_ID, 'kaede'))?.atributos).toHaveLength(4);
  });
});
```

- [ ] **Step 2: Ejecutar y ver que falla**

Run: `npx vitest run packages/server/tests/fichas.test.ts`
Expected: FAIL — el módulo no existe.

- [ ] **Step 3: El carril de fichas en el simulado**

En `simulado.ts`, añadir a `OpcionesSimulado`:

```ts
  /**
   * Qué devolver cuando se pide una ficha de personaje. Tiene carril propio,
   * fuera de la cola, por lo mismo que las sugerencias: la generación corre en
   * paralelo con el extractor y se llevaría por delante lo que la prueba
   * encoló para él.
   */
  alGenerarFicha?: (opciones: OpcionesJson<unknown>) => unknown;
```

y, en `generarJson`, antes del carril rápido:

```ts
    if (opciones.nombreHerramienta === 'generar_ficha') {
      const valor = this.opciones.alGenerarFicha
        ? this.opciones.alGenerarFicha(opciones as OpcionesJson<unknown>)
        : {
            titulo: '', afiliacion: '', estado: 'entero', talentos: [], atributos: [],
            habilidades: [], objetos: [], dinero: 0, relacionContigo: null,
          };
      return {
        valor: (opciones.esquema as ZodType<T>).parse(valor),
        uso: usoEstimado(opciones.usuario, ''),
      };
    }
```

- [ ] **Step 4: El prompt**

Crear `packages/server/src/engine/prompts/fichas.ts`:

```ts
/**
 * El prompt del generador de fichas.
 *
 * Fija los números de partida de alguien a partir de cómo está escrito. Es la
 * única vez que un modelo elige una magnitud del registro, y por eso va
 * atada a la guía de escala del mundo: sin ella, todo el mundo nace en C.
 */

import type { SistemaMundo } from '@umbral/shared';

export const SISTEMA_FICHAS = `Fijas la ficha de partida de un personaje de novela. No escribes ficción.`;

export interface ContextoFicha {
  sistema: SistemaMundo;
  nombre: string;
  /** Reseña y expediente, o la descripción del jugador. */
  descripcion: string;
  /** Lo que ya ha pasado con esta persona en la partida, si hay algo. */
  hechos: string[];
  esJugador: boolean;
  /** Para el elenco: cómo se llama y quién es el protagonista. */
  protagonista: string;
}

export function mensajeFicha(c: ContextoFicha): string {
  const ejes = c.sistema.atributos
    .map((a) => `- '${a.clave}' — ${a.nombre}: ${a.descripcion}`)
    .join('\n');
  const bandas = c.sistema.bandas.map((b) => `${b.letra} hasta ${b.hasta}`).join(' · ');

  return `# A quién

**${c.nombre}**${c.esJugador ? ' — el protagonista' : ''}

${c.descripcion}
${c.hechos.length ? `\n## Lo que ya ha pasado en la partida\n\n${c.hechos.map((h) => `- ${h}`).join('\n')}\n` : ''}
# Los ejes de este mundo

${ejes}

Escala: ${bandas}.

**Qué significa cada letra aquí:** ${c.sistema.guiaDeEscala}

# Qué devuelves

- **talentos**: uno por eje, 1-10. Es lo innato y no cambia. La media de la
  gente está en 3-5; un 8 es un prodigio. No regales talento.
- **atributos**: uno por eje, 0-100. Dónde está HOY, no adónde puede llegar.
  'evidencia' en una frase: de dónde sale ese nivel.
- **habilidades**: solo las que la descripción sostiene. Cero está bien.
- **objetos**: lo que lleva encima o tiene a mano, si la descripción lo dice.
- **dinero**: en ${c.sistema.moneda.nombre}. Lo razonable para quien es.
- **titulo** y **afiliacion**: cortos. "Alumna de traslado", "Clase 1-A".
- **estado**: una palabra. 'entero' si nada dice lo contrario.
- **relacionContigo**: ${
    c.esJugador
      ? 'null: es el protagonista.'
      : `cómo ve a ${c.protagonista} ahora mismo. 'intensidad' 0-100: cuánto le importa o le gusta (10 es un desconocido; 50, alguien con quien hay confianza). 'naturaleza' en tres o cuatro palabras: "te vigila", "amable", "hostil".`
  }

No infles: un personaje que empieza alto no tiene adónde crecer, y crecer es
la historia.`;
}
```

- [ ] **Step 5: El generador**

Crear `packages/server/src/engine/fichas.ts`:

```ts
/**
 * La ficha de partida de un personaje: se genera la primera vez que hace
 * falta, a partir de cómo está escrito, y a partir de ahí solo la mueve la
 * historia.
 *
 * Perezosa a propósito. Escribir treinta fichas completas al crear una
 * partida rompería lo que hace barato tener elencos grandes, y las partidas
 * que ya estaban en curso se migran solas así.
 *
 * No se registra como efecto de turno: es estado derivado, no consecuencia de
 * la escena. Rebobinar no la borra para volver a tirarla con otros números.
 */

import { z } from 'zod';
import { JUGADOR } from '@umbral/shared';
import type { Db } from '../db/client.js';
import type { ProveedorModelo } from '../llm/provider.js';
import { nuevoId } from '../util/id.js';
import { obtenerHistoria } from '../db/repos/historia.js';
import { obtenerMundo } from '../db/repos/mundo.js';
import { obtenerPersonaje } from '../db/repos/personaje.js';
import { guardarRelacion, obtenerRelacion } from '../db/repos/hilo.js';
import {
  crearCabeceraSiFalta,
  guardarAtributo,
  guardarCabecera,
  guardarHabilidad,
  guardarObjeto,
  guardarTalento,
  obtenerCabecera,
} from '../db/repos/registro.js';
import { acotar100 } from './economia.js';
import { SISTEMA_FICHAS, mensajeFicha } from './prompts/fichas.js';

export const HERRAMIENTA_FICHA = 'generar_ficha';

export const FichaGeneradaEsquema = z.object({
  titulo: z.string(),
  afiliacion: z.string(),
  estado: z.string(),
  talentos: z.array(z.object({ clave: z.string(), valor: z.number() })),
  atributos: z.array(z.object({ clave: z.string(), valor: z.number(), evidencia: z.string() })),
  habilidades: z.array(
    z.object({
      nombre: z.string().min(1),
      descripcion: z.string(),
      valor: z.number(),
      procedencia: z.string(),
    }),
  ),
  objetos: z.array(
    z.object({ nombre: z.string().min(1), descripcion: z.string(), cantidad: z.number() }),
  ),
  dinero: z.number(),
  relacionContigo: z.object({ intensidad: z.number(), naturaleza: z.string().min(1) }).nullable(),
});

export type FichaGenerada = z.infer<typeof FichaGeneradaEsquema>;

/** Valores neutros para lo que el modelo no devuelva. */
const TALENTO_NEUTRO = 5;
const ATRIBUTO_NEUTRO = 10;
const RELACION_DESCONOCIDO = 10;

/** Cuántos hechos sobre la persona viajan al generador. */
const HECHOS_PARA_GENERAR = 20;

interface OpcionesFicha {
  db: Db;
  proveedor: ProveedorModelo;
  historiaId: string;
  personajeId: string;
}

export async function asegurarFicha(o: OpcionesFicha): Promise<boolean> {
  const { db, historiaId, personajeId } = o;
  if (await obtenerCabecera(db, historiaId, personajeId)) return false;

  const historia = await obtenerHistoria(db, historiaId);
  if (!historia) return false;
  const mundo = await obtenerMundo(db, historia.mundoId);
  if (!mundo) return false;

  const esJugador = personajeId === JUGADOR;
  const personaje = esJugador ? null : await obtenerPersonaje(db, personajeId);
  if (!esJugador && !personaje) return false;

  const { rows: hechos } = await db.query<{ texto: string }>(
    `SELECT texto FROM hecho
      WHERE historia_id = $1 AND superado_por IS NULL
        AND EXISTS (SELECT 1 FROM jsonb_array_elements_text(entidades) e WHERE e.value = $2)
      ORDER BY anclado DESC, importancia DESC, creado_en DESC
      LIMIT ${HECHOS_PARA_GENERAR}`,
    [historiaId, personajeId],
  );

  // El modelo primero, la base después: si la llamada falla no queda nada a medias.
  const { valor } = await o.proveedor.generarJson({
    sistema: SISTEMA_FICHAS,
    usuario: mensajeFicha({
      sistema: mundo.sistema,
      nombre: esJugador ? historia.nombreJugador : personaje!.nombre,
      descripcion: esJugador
        ? historia.descripcionJugador
        : `${personaje!.resena}\n\n${personaje!.expediente ?? ''}`.trim(),
      hechos: hechos.map((h) => h.texto),
      esJugador,
      protagonista: historia.nombreJugador,
    }),
    esquema: FichaGeneradaEsquema,
    nombreHerramienta: HERRAMIENTA_FICHA,
    descripcionHerramienta: 'La ficha de partida del personaje.',
    maxTokens: 2000,
  });

  const conocimiento = esJugador ? 100 : Math.min(60, 5 * hechos.length);
  const cabecera = {
    historiaId,
    personajeId,
    titulo: valor.titulo.trim(),
    afiliacion: valor.afiliacion.trim(),
    estado: valor.estado.trim() || 'entero',
    dinero: Math.max(0, Math.round(valor.dinero)),
    conocimiento,
  };

  // El cerrojo: si otro camino la generó mientras esperábamos al modelo, gana él.
  if (!(await crearCabeceraSiFalta(db, cabecera))) return false;
  await guardarCabecera(db, cabecera);

  for (const eje of mundo.sistema.atributos) {
    const t = valor.talentos.find((x) => x.clave === eje.clave);
    await guardarTalento(db, {
      historiaId,
      personajeId,
      clave: eje.clave,
      valor: Math.max(1, Math.min(10, Math.round(t?.valor ?? TALENTO_NEUTRO))),
    });

    const a = valor.atributos.find((x) => x.clave === eje.clave);
    const inicial = acotar100(a?.valor ?? ATRIBUTO_NEUTRO);
    await guardarAtributo(db, {
      historiaId,
      personajeId,
      clave: eje.clave,
      valor: inicial,
      base: inicial,
      evidencia: a?.evidencia ?? '',
      ultimoCambio: null,
    });
  }

  for (const h of valor.habilidades) {
    await guardarHabilidad(db, {
      id: nuevoId('hab'),
      historiaId,
      personajeId,
      nombre: h.nombre.trim(),
      descripcion: h.descripcion,
      valor: acotar100(h.valor),
      procedencia: h.procedencia,
      adquiridaEnTurno: 0,
      ultimoCambio: null,
    });
  }

  for (const obj of valor.objetos) {
    await guardarObjeto(db, {
      id: nuevoId('obj'),
      historiaId,
      poseedorId: personajeId,
      nombre: obj.nombre.trim(),
      descripcion: obj.descripcion,
      cantidad: Math.max(1, Math.round(obj.cantidad)),
      obtenidoEnTurno: 0,
      perdidoEnTurno: null,
    });
  }

  if (!esJugador && !(await obtenerRelacion(db, historiaId, personajeId, JUGADOR))) {
    await guardarRelacion(db, {
      id: nuevoId('rel'),
      historiaId,
      deId: personajeId,
      aId: JUGADOR,
      naturaleza: valor.relacionContigo?.naturaleza ?? 'desconocido',
      intensidad: acotar100(valor.relacionContigo?.intensidad ?? RELACION_DESCONOCIDO),
      notaReciente: '',
      ultimoCambio: null,
      ultimaDireccion: null,
    });
  }

  return true;
}

/** Asegura varias en paralelo. Nunca lanza: una ficha que falla se intenta otro día. */
export async function asegurarFichas(
  o: Omit<OpcionesFicha, 'personajeId'>,
  ids: string[],
): Promise<void> {
  await Promise.all(
    [...new Set(ids)].map(async (personajeId) => {
      try {
        await asegurarFicha({ ...o, personajeId });
      } catch (error) {
        console.warn(`  ficha de ${personajeId} sin generar:`, error instanceof Error ? error.message : error);
      }
    }),
  );
}
```

- [ ] **Step 6: Ejecutar y ver que pasa**

Run: `npx vitest run packages/server/tests/fichas.test.ts`
Expected: PASS

- [ ] **Step 7: Commit**

```bash
git add packages/server/src/engine/fichas.ts packages/server/src/engine/prompts/fichas.ts packages/server/src/llm/simulado.ts packages/server/tests/fichas.test.ts
git commit -m "La ficha de partida se genera sola la primera vez que hace falta"
```

---

### Task 7: El extractor escribe en el registro

**Files:**
- Create: `packages/server/src/engine/registro.ts`
- Modify: `packages/server/src/engine/postproceso.ts` (`ExtraccionEsquema`, `extraer`, `postprocesar`)
- Modify: `packages/server/src/engine/prompts/extractor.ts`
- Modify: `packages/server/tests/turno.test.ts` (helper `extraccion`)
- Test: `packages/server/tests/registro-turno.test.ts`

**Interfaces:**
- Consumes: economía (Task 3), repos (Task 4), `asegurarFichas` (Task 6), `registrarCambio`, `guardarHecho`.
- Produces:
  - `ExtraccionEsquema` con: `esfuerzos`, `relaciones`, `objetos`, `dinero`, `conocido` (todos `.default([])`), y `estados[].estado: z.string().default('')`.
  - `aplicarRegistro(o: OpcionesPostproceso, extraccion: Extraccion, enEscena: string[]): Promise<{ esfuerzos: number; relaciones: number; objetos: number }>` en `engine/registro.ts`.

- [ ] **Step 1: Escribir la prueba que falla**

Crear `packages/server/tests/registro-turno.test.ts`:

```ts
/**
 * Un turno mueve el registro, y rebobinar lo deshace sin dejar rastro.
 */

import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { JUGADOR, decisionDeEmergencia } from '@umbral/shared';
import type { Db } from '../src/db/client.js';
import { HISTORIA_ID, sembrar } from './ayuda.js';
import { ProveedorSimulado } from '../src/llm/simulado.js';
import { abrirHistoria, jugarTurnoCompleto } from '../src/engine/turno.js';
import { rebobinar } from '../src/engine/rebobinado.js';
import { obtenerFicha } from '../src/db/repos/registro.js';
import { obtenerRelacion } from '../src/db/repos/hilo.js';
import { listarHechos } from '../src/db/repos/memoria.js';

let db: Db;
let proveedor: ProveedorSimulado;

const fichaNeutra = {
  titulo: '', afiliacion: '', estado: 'entero', talentos: [], atributos: [],
  habilidades: [], objetos: [], dinero: 100, relacionContigo: { intensidad: 20, naturaleza: 'cordial' },
};

beforeEach(async () => {
  ({ db } = await sembrar());
  proveedor = new ProveedorSimulado({ alGenerarFicha: () => fichaNeutra });
  await abrirHistoria(db, HISTORIA_ID, 'Despiertas.');
});
afterEach(async () => db.cerrar());

const extraccionBase = { hechos: [], estados: [], siguientePasoDelHilo: null };

async function turno(extra: Record<string, unknown>) {
  proveedor.encolarJson(decisionDeEmergencia(['kaede']));
  proveedor.encolarTexto('Kaede sostiene la puerta mientras tú empujas.');
  proveedor.encolarJson({ ...extraccionBase, ...extra });
  return jugarTurnoCompleto({ db, proveedor, historiaId: HISTORIA_ID, entradaJugador: 'Empujo la puerta' });
}

describe('el registro durante un turno', () => {
  it('asegura la ficha del jugador y de quien está en escena', async () => {
    await turno({});
    expect(await obtenerFicha(db, HISTORIA_ID, JUGADOR)).not.toBeNull();
    expect(await obtenerFicha(db, HISTORIA_ID, 'kaede')).not.toBeNull();
  });

  it('un esfuerzo sube el atributo lo que dice la fórmula, con su motivo', async () => {
    await turno({ esfuerzos: [{ personajeId: JUGADOR, clave: 'cuerpo', motivo: 'empujaste la puerta atascada' }] });
    const cuerpo = (await obtenerFicha(db, HISTORIA_ID, JUGADOR))!.atributos.find((a) => a.clave === 'cuerpo')!;
    // Talento neutro 5 desde 10: 6 × 1 × 0,9^1,5 = 5,1 → 5.
    expect(cuerpo.valor).toBe(15);
    expect(cuerpo.evidencia).toBe('empujaste la puerta atascada');
    expect(cuerpo.ultimoCambio).toBe(1);
  });

  it('dos esfuerzos de la misma persona en un turno cuentan como uno', async () => {
    await turno({
      esfuerzos: [
        { personajeId: JUGADOR, clave: 'cuerpo', motivo: 'a' },
        { personajeId: JUGADOR, clave: 'mente', motivo: 'b' },
      ],
    });
    const f = (await obtenerFicha(db, HISTORIA_ID, JUGADOR))!;
    expect(f.atributos.filter((a) => a.ultimoCambio === 1)).toHaveLength(1);
  });

  it('nadie fuera de escena se mueve, ni un eje que el mundo no tiene', async () => {
    await turno({
      esfuerzos: [{ personajeId: 'orso', clave: 'cuerpo', motivo: 'x' }, { personajeId: JUGADOR, clave: 'vuelo', motivo: 'x' }],
    });
    expect(await obtenerFicha(db, HISTORIA_ID, 'orso')).toBeNull();
    const f = (await obtenerFicha(db, HISTORIA_ID, JUGADOR))!;
    expect(f.atributos.every((a) => a.ultimoCambio === null)).toBe(true);
  });

  it('la relación se mueve con la fórmula y guarda dirección y motivo', async () => {
    await turno({
      relaciones: [{ personajeId: 'kaede', direccion: 'sube', naturaleza: 'te respeta', motivo: 'no la dejaste sola' }],
    });
    const rel = await obtenerRelacion(db, HISTORIA_ID, 'kaede', JUGADOR);
    // Desde 20 subiendo: 8 × 0,2^1,5 = 0,72 → mínimo 1.
    expect(rel).toMatchObject({ intensidad: 21, naturaleza: 'te respeta', ultimaDireccion: 'sube', ultimoCambio: 1 });
    expect(rel?.notaReciente).toBe('no la dejaste sola');
  });

  it('un objeto ganado entra en la ficha y deja un hecho anclado', async () => {
    await turno({
      objetos: [{ poseedorId: JUGADOR, nombre: 'Llave del vagón once', descripcion: 'oxidada', cantidad: 1, accion: 'gana' }],
    });
    const f = (await obtenerFicha(db, HISTORIA_ID, JUGADOR))!;
    expect(f.objetos.map((o) => o.nombre)).toContain('Llave del vagón once');
    const hechos = await listarHechos(db, HISTORIA_ID);
    expect(hechos.some((h) => h.anclado && h.texto.includes('Llave del vagón once'))).toBe(true);
  });

  it('perder un objeto lo marca, no lo borra', async () => {
    await turno({ objetos: [{ poseedorId: JUGADOR, nombre: 'Llave', descripcion: '', cantidad: 1, accion: 'gana' }] });
    await turno({ objetos: [{ poseedorId: JUGADOR, nombre: 'llave', descripcion: '', cantidad: 1, accion: 'pierde' }] });
    expect((await obtenerFicha(db, HISTORIA_ID, JUGADOR))!.objetos).toHaveLength(0);
    const { rows } = await db.query(`SELECT * FROM objeto WHERE nombre = 'Llave'`);
    expect(rows).toHaveLength(1);
  });

  it('el dinero nunca baja de cero', async () => {
    await turno({ dinero: [{ personajeId: JUGADOR, cambio: -500, motivo: 'pagaste la multa' }] });
    expect((await obtenerFicha(db, HISTORIA_ID, JUGADOR))!.cabecera.dinero).toBe(0);
  });

  it('ver actuar a alguien sube lo que sabes de él', async () => {
    await turno({ conocido: [{ personajeId: 'kaede', motivo: 'la viste sostener la puerta' }] });
    expect((await obtenerFicha(db, HISTORIA_ID, 'kaede'))!.cabecera.conocimiento).toBeGreaterThan(0);
  });

  it('rebobinar deshace atributo, objeto, relación, dinero y conocimiento', async () => {
    await turno({});
    const antes = await obtenerFicha(db, HISTORIA_ID, JUGADOR);
    const relAntes = await obtenerRelacion(db, HISTORIA_ID, 'kaede', JUGADOR);
    const kaedeAntes = await obtenerFicha(db, HISTORIA_ID, 'kaede');

    const t = await turno({
      esfuerzos: [{ personajeId: JUGADOR, clave: 'cuerpo', motivo: 'empujaste' }],
      relaciones: [{ personajeId: 'kaede', direccion: 'baja', naturaleza: 'molesta', motivo: 'la empujaste' }],
      objetos: [{ poseedorId: JUGADOR, nombre: 'Llave', descripcion: '', cantidad: 1, accion: 'gana' }],
      dinero: [{ personajeId: JUGADOR, cambio: -30, motivo: 'pagaste' }],
      conocido: [{ personajeId: 'kaede', motivo: 'la viste' }],
    });
    await rebobinar(db, HISTORIA_ID, t.id);

    expect(await obtenerFicha(db, HISTORIA_ID, JUGADOR)).toEqual(antes);
    expect(await obtenerRelacion(db, HISTORIA_ID, 'kaede', JUGADOR)).toEqual(relAntes);
    expect(await obtenerFicha(db, HISTORIA_ID, 'kaede')).toEqual(kaedeAntes);
  });
});
```

- [ ] **Step 2: Ejecutar y ver que falla**

Run: `npx vitest run packages/server/tests/registro-turno.test.ts`
Expected: FAIL — no se generan fichas ni se aplica nada.

- [ ] **Step 3: El esquema de la extracción**

En `postproceso.ts`, ampliar `ExtraccionEsquema`:

```ts
export const ExtraccionEsquema = z.object({
  hechos: /* igual que antes */,
  estados: z.array(
    z.object({
      personajeId: z.string().min(1),
      ubicacion: z.string(),
      situacionActual: z.string(),
      /** Etiqueta corta del registro: entera, herida, agotada. Vacío si no cambia. */
      estado: z.string().default(''),
    }),
  ),
  siguientePasoDelHilo: z.string().nullable(),
  /** Esfuerzo dirigido que la escena justifica. QUÉ y por qué; el cuánto es del motor. */
  esfuerzos: z
    .array(z.object({ personajeId: z.string().min(1), clave: z.string().min(1), motivo: z.string().min(1) }))
    .default([]),
  /** Cómo cambió lo que alguien de la escena siente hacia el protagonista. */
  relaciones: z
    .array(
      z.object({
        personajeId: z.string().min(1),
        direccion: z.enum(['sube', 'baja']),
        naturaleza: z.string(),
        motivo: z.string().min(1),
      }),
    )
    .default([]),
  objetos: z
    .array(
      z.object({
        poseedorId: z.string().min(1),
        nombre: z.string().min(1),
        descripcion: z.string(),
        cantidad: z.number().int().min(1),
        accion: z.enum(['gana', 'pierde']),
      }),
    )
    .default([]),
  dinero: z
    .array(z.object({ personajeId: z.string().min(1), cambio: z.number().int(), motivo: z.string() }))
    .default([]),
  /** A quién ha visto el protagonista actuar, fallar, entrenar o abrirse. */
  conocido: z
    .array(z.object({ personajeId: z.string().min(1), motivo: z.string().min(1) }))
    .default([]),
});
```

En el `catch` de `extraer`, devolver también `esfuerzos: [], relaciones: [], objetos: [], dinero: [], conocido: []`.

En `tests/turno.test.ts`, el helper `extraccion` devuelve también esos cinco campos vacíos. Si algún otro test construye un `Extraccion` literal, el typecheck lo señalará: añade los mismos campos.

- [ ] **Step 4: Aplicar al registro**

Crear `packages/server/src/engine/registro.ts`:

```ts
/**
 * Lo que el extractor encontró en la prosa, convertido en movimientos del
 * registro.
 *
 * Aquí se aplica la regla que impide la inflación: el extractor dice QUÉ se
 * movió y por qué; la cantidad la calcula `economia.ts`. Y se filtra todo lo
 * que el modelo pueda haber inventado: nadie que no estuviera en escena se
 * mueve, ningún eje que el mundo no tenga existe, y cada persona cuenta como
 * mucho un esfuerzo por turno —escribir «entreno» no es entrenar—.
 */

import { JUGADOR } from '@umbral/shared';
import type { Db } from '../db/client.js';
import { nuevoId } from '../util/id.js';
import { registrarCambio } from '../db/repos/efecto.js';
import { guardarHecho } from '../db/repos/memoria.js';
import { guardarRelacion, obtenerRelacion } from '../db/repos/hilo.js';
import { obtenerHistoria } from '../db/repos/historia.js';
import { obtenerMundo } from '../db/repos/mundo.js';
import {
  guardarAtributo,
  guardarCabecera,
  guardarHabilidad,
  guardarObjeto,
  listarAtributos,
  listarHabilidades,
  listarObjetos,
  listarTalentos,
  obtenerCabecera,
} from '../db/repos/registro.js';
import { acotar100, cambioRelacion, subidaAtributo, subidaConocimiento } from './economia.js';
import type { Extraccion, OpcionesPostproceso } from './postproceso.js';

const TALENTO_NEUTRO = 5;
const RELACION_DESCONOCIDO = 10;

export async function aplicarRegistro(
  o: OpcionesPostproceso,
  extraccion: Extraccion,
  enEscena: string[],
): Promise<{ esfuerzos: number; relaciones: number; objetos: number }> {
  const { db, historiaId, turnoId, indice } = o;
  const historia = await obtenerHistoria(db, historiaId);
  const mundo = historia ? await obtenerMundo(db, historia.mundoId) : null;
  if (!mundo) return { esfuerzos: 0, relaciones: 0, objetos: 0 };

  const presentes = new Set([...enEscena, JUGADOR]);
  const ejes = new Set(mundo.sistema.atributos.map((a) => a.clave));
  const resultado = { esfuerzos: 0, relaciones: 0, objetos: 0 };

  // --- Esfuerzos: uno por persona y turno, sobre un eje o una habilidad suya.
  const yaSeEsforzo = new Set<string>();
  for (const e of extraccion.esfuerzos) {
    if (!presentes.has(e.personajeId) || yaSeEsforzo.has(e.personajeId)) continue;

    if (ejes.has(e.clave)) {
      const atributo = (await listarAtributos(db, historiaId, e.personajeId)).find((a) => a.clave === e.clave);
      if (!atributo) continue;
      const talento =
        (await listarTalentos(db, historiaId, e.personajeId)).find((t) => t.clave === e.clave)?.valor ??
        TALENTO_NEUTRO;
      const subida = subidaAtributo(talento, atributo.valor);
      yaSeEsforzo.add(e.personajeId);
      if (subida === 0) continue; // ha tocado su techo por ese camino
      await registrarCambio(db, turnoId, 'atributo', [historiaId, e.personajeId, e.clave]);
      await guardarAtributo(db, {
        ...atributo,
        valor: acotar100(atributo.valor + subida),
        evidencia: e.motivo,
        ultimoCambio: indice,
      });
      resultado.esfuerzos++;
      continue;
    }

    const habilidad = (await listarHabilidades(db, historiaId, e.personajeId)).find(
      (h) => h.nombre.toLowerCase() === e.clave.toLowerCase(),
    );
    if (!habilidad) continue;
    yaSeEsforzo.add(e.personajeId);
    const subida = subidaAtributo(TALENTO_NEUTRO, habilidad.valor);
    if (subida === 0) continue;
    await registrarCambio(db, turnoId, 'habilidad', [habilidad.id]);
    await guardarHabilidad(db, { ...habilidad, valor: acotar100(habilidad.valor + subida), ultimoCambio: indice });
    resultado.esfuerzos++;
  }

  // --- Relaciones: de alguien de la escena hacia el protagonista.
  for (const r of extraccion.relaciones) {
    if (r.personajeId === JUGADOR || !enEscena.includes(r.personajeId)) continue;
    const actual = await obtenerRelacion(db, historiaId, r.personajeId, JUGADOR);
    const id = actual?.id ?? nuevoId('rel');
    const desde = actual?.intensidad ?? RELACION_DESCONOCIDO;
    await registrarCambio(db, turnoId, 'relacion', [id]);
    await guardarRelacion(db, {
      id,
      historiaId,
      deId: r.personajeId,
      aId: JUGADOR,
      naturaleza: r.naturaleza.trim() || actual?.naturaleza || 'desconocido',
      intensidad: acotar100(desde + cambioRelacion(desde, r.direccion)),
      notaReciente: r.motivo,
      ultimoCambio: indice,
      ultimaDireccion: r.direccion,
    });
    resultado.relaciones++;
  }

  // --- Objetos: se ganan con un hecho anclado; se pierden marcándolos.
  for (const obj of extraccion.objetos) {
    if (!presentes.has(obj.poseedorId)) continue;
    if (obj.accion === 'gana') {
      const id = nuevoId('obj');
      await registrarCambio(db, turnoId, 'objeto', [id]);
      await guardarObjeto(db, {
        id,
        historiaId,
        poseedorId: obj.poseedorId,
        nombre: obj.nombre.trim(),
        descripcion: obj.descripcion,
        cantidad: obj.cantidad,
        obtenidoEnTurno: indice,
        perdidoEnTurno: null,
      });
      const hechoId = nuevoId('hecho');
      const quien = obj.poseedorId === JUGADOR ? o.entrada.historia.nombreJugador : nombreDe(o, obj.poseedorId);
      await registrarCambio(db, turnoId, 'hecho', [hechoId]);
      await guardarHecho(
        db,
        {
          id: hechoId,
          historiaId,
          turnoOrigenId: turnoId,
          texto: `${quien} tiene ${obj.nombre.trim()}${obj.descripcion ? ` (${obj.descripcion})` : ''}.`,
          importancia: 3,
          anclado: true,
          superadoPor: null,
          entidades: [obj.poseedorId],
          testigos: [...enEscena, JUGADOR],
          creadoEn: new Date().toISOString(),
        },
        null,
      );
      resultado.objetos++;
    } else {
      const tiene = (await listarObjetos(db, historiaId, obj.poseedorId)).find(
        (x) => x.nombre.toLowerCase() === obj.nombre.trim().toLowerCase(),
      );
      if (!tiene) continue;
      await registrarCambio(db, turnoId, 'objeto', [tiene.id]);
      await guardarObjeto(db, { ...tiene, perdidoEnTurno: indice });
      resultado.objetos++;
    }
  }

  // --- Cabeceras: dinero, estado y conocimiento.
  const cabeceras = new Set([
    ...extraccion.dinero.map((d) => d.personajeId),
    ...extraccion.estados.filter((e) => e.estado.trim()).map((e) => e.personajeId),
    ...extraccion.conocido.map((c) => c.personajeId),
  ]);
  for (const personajeId of cabeceras) {
    if (!presentes.has(personajeId)) continue;
    const cabecera = await obtenerCabecera(db, historiaId, personajeId);
    if (!cabecera) continue;
    const dinero = extraccion.dinero
      .filter((d) => d.personajeId === personajeId)
      .reduce((total, d) => total + d.cambio, cabecera.dinero);
    const estado = extraccion.estados.find((e) => e.personajeId === personajeId)?.estado.trim();
    const conocido = personajeId !== JUGADOR && extraccion.conocido.some((c) => c.personajeId === personajeId);

    await registrarCambio(db, turnoId, 'ficha', [historiaId, personajeId]);
    await guardarCabecera(db, {
      ...cabecera,
      dinero: Math.max(0, dinero),
      estado: estado || cabecera.estado,
      conocimiento: conocido
        ? Math.min(100, cabecera.conocimiento + subidaConocimiento(cabecera.conocimiento))
        : cabecera.conocimiento,
    });
  }

  return resultado;
}

function nombreDe(o: OpcionesPostproceso, id: string): string {
  return o.entrada.elenco.find((p) => p.personajeId === id)?.nombre ?? id;
}
```

- [ ] **Step 5: Encajarlo en el post-proceso**

En `postprocesar`, cambiar el `Promise.all` para asegurar las fichas a la vez:

```ts
  const [extraccion, sugerencias] = await Promise.all([
    extraer(opciones, enEscena),
    generarSugerencias(opciones.proveedor, { /* igual que antes */ }),
    // Las fichas de quien estuvo aquí, en paralelo: lo que se aplique abajo
    // necesita que existan, y generarlas no depende de la extracción.
    asegurarFichas(
      { db, proveedor: opciones.proveedor, historiaId },
      [JUGADOR, ...enEscena],
    ),
  ]);
```

Y justo antes de `await sellarEfectos(db, turnoId);`:

```ts
  // --- Registro -----------------------------------------------------------
  await aplicarRegistro(opciones, extraccion, enEscena);
```

Imports nuevos: `asegurarFichas` de `./fichas.js`, `aplicarRegistro` de `./registro.js`.

- [ ] **Step 6: El prompt del extractor**

En `prompts/extractor.ts`, añadir al final de `INSTRUCCIONES`:

```ts
# El registro

Además de la memoria, anota lo que se ha MOVIDO en las personas. Tú dices qué
y por qué; cuánto lo calcula el motor, así que nunca escribas una cifra salvo
en el dinero.

- **esfuerzos**: alguien de la escena ha empujado un eje o una habilidad suya
  con esfuerzo dirigido —entrenar de verdad, aguantar más de lo que creía,
  ejecutar algo difícil—. **Solo cuando la escena lo muestra.** Que el
  protagonista escriba "entreno" no es entrenar: si la prosa no lo enseña
  costando, no cuenta. Como mucho uno por persona, casi siempre ninguno.
  'clave' es un eje de los que te doy, o el nombre exacto de una habilidad.
- **relaciones**: alguien de la escena ha cambiado lo que siente hacia el
  protagonista por algo que este hizo. 'sube' o 'baja', la naturaleza en
  tres o cuatro palabras ("te respeta", "molesta contigo") y el motivo. Te
  digo qué reacciones planeó el Director: confirma solo las que la prosa
  enseña de verdad.
- **objetos**: algo que alguien gana o pierde y que importa. No los bolígrafos.
- **dinero**: solo si cambia de manos de forma explícita. Cifra con signo.
- **conocido**: a quién ha visto el protagonista actuar, fallar, entrenar o
  abrirse de un modo que le enseña algo nuevo de esa persona.
- En **estados**, 'estado' es una palabra (herida, agotada) solo si cambia.

La inmensa mayoría de los pasajes no mueven nada del registro. Vacío es una
respuesta correcta.
```

Y en `mensajeExtractor`, recibir el sistema y las reacciones. Ampliar `ContextoExtractor` con `ejes: { clave: string; nombre: string }[]` y construir, antes del `return`:

```ts
  const ejes = contexto.ejes.map((e) => `- '${e.clave}' — ${e.nombre}`).join('\n');
  const reacciones = decision.reacciones.length
    ? decision.reacciones
        .map((r) => `- [${r.personajeId}] ${r.hacia === 'se_acerca' ? 'se acerca' : r.hacia === 'se_aleja' ? 'se aleja' : 'se queda'}: ${r.aQue}`)
        .join('\n')
    : '- (ninguna)';
```

e insertar en el mensaje, tras "Quién estuvo en escena":

```
## Los ejes del registro en este mundo

${ejes}

## Las reacciones que planeó el Director

${reacciones}
```

En `extraer` (postproceso), pasar `ejes`: cargar el mundo con `obtenerHistoria` + `obtenerMundo` y pasar `mundo.sistema.atributos.map(({ clave, nombre }) => ({ clave, nombre }))` (si no hay mundo, `[]`).

- [ ] **Step 7: Ejecutar y ver que pasa**

Run: `npx vitest run packages/server/tests/registro-turno.test.ts packages/server/tests/turno.test.ts packages/server/tests/motor.test.ts`
Expected: PASS

- [ ] **Step 8: Commit**

```bash
git add packages/server
git commit -m "Lo que pasa en la prosa mueve el registro, y rebobinar lo deshace"
```

---

### Task 8: El Director lee las fichas

**Files:**
- Create: `packages/server/src/engine/registro-texto.ts`
- Modify: `packages/shared/src/types/director.ts` (`EntradaDirector`)
- Modify: `packages/server/src/engine/precarga.ts`, `packages/server/src/engine/prompts/director.ts`
- Test: `packages/server/tests/director.test.ts`, `packages/server/tests/coste-contexto.test.ts`

**Interfaces:**
- Produces:
  - `EntradaDirector.fichas: { personajeId: string; nombre: string; resumen: string }[]`
  - `resumirFicha(ficha: FichaCompleta, sistema: SistemaMundo, relacion: Relacion | null): string` en `registro-texto.ts`

- [ ] **Step 1: Escribir la prueba que falla**

En `packages/server/tests/director.test.ts`, añadir:

```ts
describe('el Director ve la escala de poder', () => {
  it('recibe la ficha resumida de quien está en escena y la del protagonista, con cifras', async () => {
    const { db } = await sembrar();
    const proveedor = new ProveedorSimulado({
      alGenerarFicha: () => ({
        titulo: '', afiliacion: '', estado: 'herida', talentos: [],
        atributos: [{ clave: 'cuerpo', valor: 47, evidencia: '' }],
        habilidades: [], objetos: [], dinero: 0, relacionContigo: { intensidad: 31, naturaleza: 'amable' },
      }),
    });
    await asegurarFichas({ db, proveedor, historiaId: HISTORIA_ID }, [JUGADOR, 'kaede']);

    const { entrada } = await montarEntradaDirector(db, { historiaId: HISTORIA_ID, entradaJugador: 'x' });
    const mensaje = mensajeVolatilDirector(entrada);

    expect(entrada.fichas.map((f) => f.personajeId).sort()).toEqual([JUGADOR, 'kaede'].sort());
    expect(mensaje).toContain('Fichas de quien está en escena');
    expect(mensaje).toContain('Cuerpo D+ 47');
    expect(mensaje).toContain('herida');
    expect(mensaje).toContain('contigo: 31, amable');
  });

  it('sin fichas todavía, no inventa la sección', async () => {
    const entrada = await entradaDePrueba();
    expect(mensajeVolatilDirector(entrada)).not.toContain('Fichas de quien está en escena');
  });
});
```

(Imports: `JUGADOR` de `@umbral/shared`; `ProveedorSimulado`; `asegurarFichas` de `../src/engine/fichas.js`; `HISTORIA_ID`, `sembrar` ya están.)

- [ ] **Step 2: Ejecutar y ver que falla**

Run: `npx vitest run packages/server/tests/director.test.ts`
Expected: FAIL — `entrada.fichas` es `undefined`.

- [ ] **Step 3: El resumen**

Crear `packages/server/src/engine/registro-texto.ts`:

```ts
/**
 * El registro dicho en voz alta, para quien lo lee dentro del motor.
 *
 * Dos lectores, dos formatos, y la diferencia es una regla del diseño:
 * el Director ve cifras, porque tiene que montar escenas coherentes con la
 * escala de poder; el Narrador ve prosa, porque una cifra en su prompt acaba
 * tarde o temprano escrita en la novela.
 */

import type { FichaCompleta, Relacion, SistemaMundo } from '@umbral/shared';
import { letraDe, rangoDe } from './economia.js';

/** "Provisional · Potencia D+ 47 · Control C 58 · herida · contigo: 31, amable" */
export function resumirFicha(
  ficha: FichaCompleta,
  sistema: SistemaMundo,
  relacion: Relacion | null,
): string {
  const atributos = sistema.atributos
    .map((eje) => {
      const a = ficha.atributos.find((x) => x.clave === eje.clave);
      return a ? `${eje.nombre} ${letraDe(a.valor, sistema.bandas)} ${a.valor}` : null;
    })
    .filter(Boolean);

  const partes = [
    rangoDe(ficha.atributos.map((a) => a.valor), sistema),
    ...atributos,
    ficha.cabecera.estado && ficha.cabecera.estado !== 'entero' ? ficha.cabecera.estado : null,
    relacion ? `contigo: ${relacion.intensidad}, ${relacion.naturaleza}` : null,
  ].filter(Boolean);

  return partes.join(' · ');
}
```

- [ ] **Step 4: La precarga y el prompt**

En `director.ts` (shared), añadir a `EntradaDirector`:

```ts
  /**
   * La ficha resumida de quien está en escena y del protagonista, con cifras.
   * Es lo que impide que un novato le gane a un maestro porque queda
   * dramático. Vacía hasta que las fichas existen.
   */
  fichas: { personajeId: string; nombre: string; resumen: string }[];
```

En `precarga.ts`, tras cargar personajes, estados e hilos:

```ts
  const fichas: EntradaDirector['fichas'] = [];
  for (const id of [JUGADOR, ...enEscenaAhora]) {
    const ficha = await obtenerFicha(db, historia.id, id);
    if (!ficha) continue;
    const relacion = id === JUGADOR ? null : await obtenerRelacion(db, historia.id, id, JUGADOR);
    fichas.push({
      personajeId: id,
      nombre: id === JUGADOR ? historia.nombreJugador : (personajes.find((p) => p.id === id)?.nombre ?? id),
      resumen: resumirFicha(ficha, mundo.sistema, relacion),
    });
  }
```

y pasar `fichas` al construir `entrada`. Imports: `JUGADOR`, `obtenerFicha`, `obtenerRelacion`, `resumirFicha`. Cualquier construcción literal de `EntradaDirector` en pruebas necesitará `fichas: []`: el typecheck las señalará.

En `prompts/director.ts`, `mensajeVolatilDirector`, antes de `## Hilos abiertos`:

```ts
  const fichas = entrada.fichas.length
    ? `## Fichas de quien está en escena\n\n` +
      entrada.fichas
        .map((f) => `- ${f.personajeId === JUGADOR ? '**Protagonista**' : `[${f.personajeId}]`} ${f.nombre}: ${f.resumen}`)
        .join('\n') +
      `\n\nÚsalas para que la escala de poder sea coherente entre escenas: quien está muy por debajo no gana por quedar dramático. Pero el ingenio cuenta, y un plan bueno puede con una letra mejor. No las nombres nunca en tus notas.\n\n`
    : '';
```

e interpolar `${fichas}` antes de `## Hilos abiertos`. Importar `JUGADOR` de `@umbral/shared`.

- [ ] **Step 5: Ejecutar y ver que pasa, y el coste**

Run: `npx vitest run packages/server/tests/director.test.ts packages/server/tests/coste-contexto.test.ts packages/server/tests/motor.test.ts`
Expected: PASS. `coste-contexto` no crea fichas, así que no debería moverse; si su techo se resiente por la sección vacía, revisa que la sección no se imprime cuando `fichas` está vacío.

- [ ] **Step 6: Commit**

```bash
git add packages/shared packages/server
git commit -m "El Director lee las fichas: la escala de poder es coherente entre escenas"
```

---

### Task 9: El Narrador recibe prosa derivada, nunca cifras

**Files:**
- Modify: `packages/server/src/engine/registro-texto.ts` (añadir `escalaFrenteA`, `llevasEnPalabras`)
- Modify: `packages/server/src/engine/narrador.ts` (`ContextoNarracion`, `montarContextoNarracion`)
- Modify: `packages/server/src/engine/prompts/narrador.ts` (`mensajeVolatilNarrador`)
- Test: `packages/server/tests/motor.test.ts`

**Interfaces:**
- Produces:
  - `escalaFrenteA(ajena: FichaCompleta, propia: FichaCompleta, sistema: SistemaMundo): string` → `"En Potencia y Control está muy por encima de ti; en Aguante, por debajo."` o `''`
  - `llevasEnPalabras(propia: FichaCompleta, sistema: SistemaMundo): string` → `"un billete sin destino, 340 ¥"` o `''`
  - `ContextoNarracion.registro: { frente: Record<string, string>; estados: Record<string, string>; llevas: string }`

- [ ] **Step 1: Escribir la prueba que falla**

En `motor.test.ts`, añadir:

```ts
describe('el Narrador y el registro', () => {
  async function contextoConFichas() {
    const proveedor = new ProveedorSimulado({
      alGenerarFicha: (o) =>
        o.usuario.includes('el protagonista')
          ? {
              titulo: '', afiliacion: '', estado: 'entero', talentos: [],
              atributos: [{ clave: 'cuerpo', valor: 18, evidencia: '' }, { clave: 'mente', valor: 40, evidencia: '' }],
              habilidades: [], objetos: [{ nombre: 'un billete sin destino', descripcion: '', cantidad: 1 }],
              dinero: 340, relacionContigo: null,
            }
          : {
              titulo: '', afiliacion: '', estado: 'herida', talentos: [],
              atributos: [{ clave: 'cuerpo', valor: 73, evidencia: '' }, { clave: 'mente', valor: 41, evidencia: '' }],
              habilidades: [], objetos: [], dinero: 0, relacionContigo: { intensidad: 37, naturaleza: 'amable' },
            },
    });
    await asegurarFichas({ db, proveedor, historiaId: HISTORIA_ID }, [JUGADOR, 'kaede']);
    const { entrada, candidatos } = await montarEntradaDirector(db, { historiaId: HISTORIA_ID, entradaJugador: 'x' });
    return montarContextoNarracion(db, HISTORIA_ID, entrada, decision(), candidatos, SIN_RITMO);
  }

  it('le dice en palabras dónde está cada uno frente al protagonista', async () => {
    const mensaje = mensajeVolatilNarrador(await contextoConFichas());
    expect(mensaje).toContain('En Cuerpo está muy por encima de ti');
    expect(mensaje).toContain('herida');
    expect(mensaje).toContain('un billete sin destino');
  });

  // Si esta prueba cae, una cifra del registro puede acabar escrita en la novela.
  it('su prompt no contiene ningún número de atributo, talento ni relación', async () => {
    const mensaje = mensajeVolatilNarrador(await contextoConFichas());
    for (const cifra of ['73', '18', '40', '41', '37']) {
      expect(mensaje).not.toMatch(new RegExp(`\\b${cifra}\\b`));
    }
  });
});
```

(Imports: `JUGADOR` de `@umbral/shared`, `asegurarFichas` de `../src/engine/fichas.js`.)

- [ ] **Step 2: Ejecutar y ver que falla**

Run: `npx vitest run packages/server/tests/motor.test.ts`
Expected: FAIL — el mensaje no contiene "muy por encima".

- [ ] **Step 3: La prosa derivada**

En `registro-texto.ts`, añadir:

```ts
/**
 * Dónde está alguien frente al protagonista, eje a eje, en palabras.
 * Solo lo que se nota: a menos de doce puntos, "a tu altura" no se dice.
 */
export function escalaFrenteA(
  ajena: FichaCompleta,
  propia: FichaCompleta,
  sistema: SistemaMundo,
): string {
  const grupos = new Map<string, string[]>();
  for (const eje of sistema.atributos) {
    const suyo = ajena.atributos.find((a) => a.clave === eje.clave)?.valor;
    const tuyo = propia.atributos.find((a) => a.clave === eje.clave)?.valor;
    if (suyo === undefined || tuyo === undefined) continue;
    const d = suyo - tuyo;
    const frase =
      d >= 25 ? 'está muy por encima de ti'
      : d >= 12 ? 'está por encima de ti'
      : d <= -25 ? 'está muy por debajo de ti'
      : d <= -12 ? 'está por debajo de ti'
      : null;
    if (!frase) continue;
    grupos.set(frase, [...(grupos.get(frase) ?? []), eje.nombre]);
  }
  const frases = [...grupos.entries()].map(([frase, ejes]) => `En ${unir(ejes)} ${frase}`);
  return frases.length ? `${frases.join('; ')}.` : '';
}

/** Lo que lleva el protagonista, sin cifras de registro: el dinero sí, es un hecho. */
export function llevasEnPalabras(propia: FichaCompleta, sistema: SistemaMundo): string {
  const cosas = propia.objetos.map((o) => (o.cantidad > 1 ? `${o.nombre} (${o.cantidad})` : o.nombre));
  if (propia.cabecera.dinero > 0) {
    cosas.push(`${propia.cabecera.dinero} ${sistema.moneda.simbolo || sistema.moneda.nombre}`);
  }
  return cosas.join(', ');
}

function unir(xs: string[]): string {
  return xs.length <= 1 ? (xs[0] ?? '') : `${xs.slice(0, -1).join(', ')} y ${xs.at(-1)}`;
}
```

- [ ] **Step 4: Al contexto y al prompt**

En `narrador.ts`, añadir a `ContextoNarracion`:

```ts
  /** El registro en palabras. Nunca cifras: ver `registro-texto.ts`. */
  registro: { frente: Record<string, string>; estados: Record<string, string>; llevas: string };
```

y en `montarContextoNarracion`, antes del `return`:

```ts
  const historia = await obtenerHistoria(db, historiaId);
  const mundo = historia ? await obtenerMundo(db, historia.mundoId) : null;
  const propia = await obtenerFicha(db, historiaId, JUGADOR);
  const registro: ContextoNarracion['registro'] = { frente: {}, estados: {}, llevas: '' };
  if (mundo && propia) {
    registro.llevas = llevasEnPalabras(propia, mundo.sistema);
    for (const id of idsConSalientes) {
      const ajena = await obtenerFicha(db, historiaId, id);
      if (!ajena) continue;
      const frente = escalaFrenteA(ajena, propia, mundo.sistema);
      if (frente) registro.frente[id] = frente;
      if (ajena.cabecera.estado && ajena.cabecera.estado !== 'entero') {
        registro.estados[id] = ajena.cabecera.estado;
      }
    }
  }
```

y devolver `registro`. Imports: `JUGADOR`, `obtenerHistoria`, `obtenerMundo`, `obtenerFicha`, `escalaFrenteA`, `llevasEnPalabras`. Las pruebas que construyan un `ContextoNarracion` literal necesitarán `registro: { frente: {}, estados: {}, llevas: '' }`.

En `prompts/narrador.ts`, `mensajeVolatilNarrador`, dentro del `map` de `fichas`, añadir dos líneas a `partes`, tras `**Dónde estaba:**`:

```ts
            contexto.registro.frente[p.id] ? `**Frente al protagonista:** ${contexto.registro.frente[p.id]}` : null,
            contexto.registro.estados[p.id] ? `**Estado:** ${contexto.registro.estados[p.id]}` : null,
```

y en la sección `# El protagonista`, tras `**Cuándo:**`:

```ts
${contexto.registro.llevas ? `**Lleva encima:** ${contexto.registro.llevas}. No le inventes nada más en los bolsillos.\n` : ''}
```

- [ ] **Step 5: Ejecutar y ver que pasa**

Run: `npx vitest run packages/server/tests/motor.test.ts`
Expected: PASS

- [ ] **Step 6: Commit**

```bash
git add packages/server
git commit -m "El Narrador sabe quien esta por encima de quien, sin ver una cifra"
```

---

### Task 10: Lo que ve el jugador: el registro visible y sus rutas

**Files:**
- Create: `packages/server/src/servicios/registro.ts`
- Modify: `packages/shared/src/types/api.ts` (`RegistroVisible`, `FichaPersonaje.registro`, `HistoriaCompleta.registroNovedad`)
- Modify: `packages/server/src/servicios/historia.ts`, `packages/server/src/rutas.ts`
- Test: `packages/server/tests/registro-visible.test.ts`, `packages/server/tests/api.test.ts`

**Interfaces:**
- Produces (shared):

```ts
export type Cambio = 'sube' | 'baja' | null;

export interface LineaRegistro {
  nombre: string;
  /** "C-" exacta, "C" aproximada. */
  letra: string;
  /** La cifra solo en la ficha propia. */
  valor: number | null;
  aproximada: boolean;
  /** Por qué se movió, o cómo lo sabe el jugador. */
  motivo: string | null;
  cambio: Cambio;
}

export interface RelacionVisible {
  personajeId: string;
  nombre: string;
  intensidad: number;
  naturaleza: string;
  motivo: string | null;
  cambio: Cambio;
}

export interface RegistroVisible {
  propio: boolean;
  titulo: string;
  afiliacion: string;
  rango: string | null;
  estado: string;
  /** Para conocimiento bajo: "Claramente por encima de ti". */
  impresion: string | null;
  talentos: { nombre: string; valor: number }[] | null;
  atributos: LineaRegistro[] | null;
  /** "De los 6 con ficha, solo 2 te superan en Control." Solo en la propia. */
  ranking: string | null;
  habilidades: LineaRegistro[];
  llevas: string[];
  relaciones: RelacionVisible[];
  /** En la ficha ajena: cómo te ve. */
  contigo: { naturaleza: string; cambio: Cambio } | null;
}
```

- `FichaPersonaje.registro: RegistroVisible | null`; `HistoriaCompleta.registroNovedad: boolean`.
- `montarRegistro(db, historiaId, personajeId): Promise<RegistroVisible | null>` y `hayNovedadEnRegistro(db, historiaId, indiceActual: number): Promise<boolean>`.
- Ruta nueva `GET /api/historias/:id/registro` → `RegistroVisible` del jugador, generándolo si falta.

- [ ] **Step 1: Escribir las pruebas que fallan**

Crear `packages/server/tests/registro-visible.test.ts`:

```ts
/**
 * Lo que la ficha enseña. Conocer a alguien es un progreso más: con poco
 * conocimiento ves una impresión; con mucho, la letra exacta y la prueba.
 */

import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { JUGADOR } from '@umbral/shared';
import type { Db } from '../src/db/client.js';
import { HISTORIA_ID, sembrar } from './ayuda.js';
import { ProveedorSimulado } from '../src/llm/simulado.js';
import { asegurarFichas } from '../src/engine/fichas.js';
import { guardarCabecera, obtenerCabecera } from '../src/db/repos/registro.js';
import { hayNovedadEnRegistro, montarRegistro } from '../src/servicios/registro.js';

let db: Db;

beforeEach(async () => {
  ({ db } = await sembrar());
  const proveedor = new ProveedorSimulado({
    alGenerarFicha: (o) => ({
      titulo: 'Alguien', afiliacion: '', estado: 'entero', talentos: [{ clave: 'mente', valor: 7 }],
      atributos: o.usuario.includes('el protagonista')
        ? [{ clave: 'cuerpo', valor: 18, evidencia: '' }, { clave: 'mente', valor: 31, evidencia: '' }]
        : [{ clave: 'cuerpo', valor: 73, evidencia: 'lo viste levantar el vagón' }],
      habilidades: [], objetos: [], dinero: 340,
      relacionContigo: { intensidad: 31, naturaleza: 'amable' },
    }),
  });
  await asegurarFichas({ db, proveedor, historiaId: HISTORIA_ID }, [JUGADOR, 'kaede', 'orso']);
});
afterEach(async () => db.cerrar());

async function conConocimiento(id: string, conocimiento: number) {
  const c = (await obtenerCabecera(db, HISTORIA_ID, id))!;
  await guardarCabecera(db, { ...c, conocimiento });
}

describe('la ficha propia', () => {
  it('es exacta: letra, cifra y talentos', async () => {
    const r = (await montarRegistro(db, HISTORIA_ID, JUGADOR))!;
    expect(r.propio).toBe(true);
    expect(r.atributos?.find((a) => a.nombre === 'Mente')).toMatchObject({ letra: 'E+', valor: 31, aproximada: false });
    expect(r.talentos?.find((t) => t.nombre === 'Mente')?.valor).toBe(7);
    expect(r.llevas).toContain('340 monedas');
  });

  it('lista las relaciones de los demás contigo', async () => {
    const r = (await montarRegistro(db, HISTORIA_ID, JUGADOR))!;
    expect(r.relaciones.map((x) => x.personajeId).sort()).toEqual(['kaede', 'orso']);
    expect(r.relaciones[0]).toMatchObject({ intensidad: 31, naturaleza: 'amable' });
  });

  it('dice cuántos te superan en lo tuyo mejor colocado', async () => {
    const r = (await montarRegistro(db, HISTORIA_ID, JUGADOR))!;
    expect(r.ranking).toMatch(/te superan|nadie te supera/);
  });
});

describe('la ficha ajena', () => {
  it('con poco conocimiento, solo una impresión', async () => {
    await conConocimiento('kaede', 10);
    const r = (await montarRegistro(db, HISTORIA_ID, 'kaede'))!;
    expect(r.atributos).toBeNull();
    expect(r.talentos).toBeNull();
    expect(r.impresion).toBe('Claramente por encima de ti');
    expect(r.ranking).toBeNull();
  });

  it('a medias, letras aproximadas sin cifra', async () => {
    await conConocimiento('kaede', 40);
    const r = (await montarRegistro(db, HISTORIA_ID, 'kaede'))!;
    expect(r.atributos?.find((a) => a.nombre === 'Cuerpo')).toMatchObject({ letra: 'B', valor: null, aproximada: true, motivo: null });
  });

  it('conociéndola bien, letra exacta y la prueba, pero nunca la cifra', async () => {
    await conConocimiento('kaede', 80);
    const r = (await montarRegistro(db, HISTORIA_ID, 'kaede'))!;
    // 73 cae en B (66-78): (73-66)/13 = 0,54, tercio central, sin signo.
    expect(r.atributos?.find((a) => a.nombre === 'Cuerpo')).toMatchObject({
      letra: 'B', valor: null, aproximada: false, motivo: 'lo viste levantar el vagón',
    });
  });

  it('dice cómo te ve, sin la cifra', async () => {
    const r = (await montarRegistro(db, HISTORIA_ID, 'kaede'))!;
    expect(r.contigo).toEqual({ naturaleza: 'amable', cambio: null });
    expect(r.relaciones).toEqual([]);
  });
});

describe('el punto de latón', () => {
  it('se enciende si algo tuyo cambió en el último turno', async () => {
    expect(await hayNovedadEnRegistro(db, HISTORIA_ID, 0)).toBe(false);
    await db.query(`UPDATE atributo SET ultimo_cambio = 3 WHERE personaje_id = $1 AND clave = 'mente'`, [JUGADOR]);
    expect(await hayNovedadEnRegistro(db, HISTORIA_ID, 3)).toBe(true);
    expect(await hayNovedadEnRegistro(db, HISTORIA_ID, 4)).toBe(false);
  });
});
```

En `api.test.ts`, añadir:

```ts
  it('el registro del jugador se genera la primera vez que se pide', async () => {
    const id = await crearHistoriaDePrueba();
    const r = await app.inject({ method: 'GET', url: `/api/historias/${id}/registro`, headers: auth() });
    expect(r.statusCode).toBe(200);
    expect((r.json() as { propio: boolean }).propio).toBe(true);

    const completa = (await app.inject({ method: 'GET', url: `/api/historias/${id}`, headers: auth() })).json();
    expect(completa.registroNovedad).toBe(false);
  });
```

- [ ] **Step 2: Ejecutar y ver que fallan**

Run: `npx vitest run packages/server/tests/registro-visible.test.ts packages/server/tests/api.test.ts`
Expected: FAIL — el servicio y la ruta no existen.

- [ ] **Step 3: Los tipos**

En `api.ts`, añadir los tipos de las Interfaces de arriba, y:
- a `FichaPersonaje`: `/** Lo que el jugador puede ver del registro de esta persona. Nulo si aún no tiene ficha. */ registro: RegistroVisible | null;`
- a `HistoriaCompleta`: `/** Algo tuyo cambió en el último turno: enciende el punto de la pestaña. */ registroNovedad: boolean;`

- [ ] **Step 4: El servicio**

Crear `packages/server/src/servicios/registro.ts`:

```ts
/**
 * Lo que la ficha enseña, y a quién.
 *
 * La propia, siempre exacta, con su cifra sobre cien. La ajena, según lo que
 * el jugador sepa de esa persona: de 0 a 25 una impresión, de 26 a 60 letras
 * aproximadas, de 61 en adelante la letra exacta y la prueba. La cifra ajena
 * no viaja nunca: lo que no se manda no se puede pintar por error.
 */

import { JUGADOR, type Cambio, type RegistroVisible } from '@umbral/shared';
import type { Db } from '../db/client.js';
import { obtenerHistoria } from '../db/repos/historia.js';
import { obtenerMundo } from '../db/repos/mundo.js';
import { listarPersonajes } from '../db/repos/personaje.js';
import { listarRelaciones, obtenerRelacion } from '../db/repos/hilo.js';
import { listarAtributos, obtenerFicha } from '../db/repos/registro.js';
import { letraAproximada, letraDe, rangoDe } from '../engine/economia.js';

/** Cuántos turnos dura el triángulo de un cambio. */
const TURNOS_DE_NOVEDAD = 3;

export async function montarRegistro(
  db: Db,
  historiaId: string,
  personajeId: string,
): Promise<RegistroVisible | null> {
  const historia = await obtenerHistoria(db, historiaId);
  const mundo = historia ? await obtenerMundo(db, historia.mundoId) : null;
  const ficha = await obtenerFicha(db, historiaId, personajeId);
  if (!historia || !mundo || !ficha) return null;

  const { sistema } = mundo;
  const propio = personajeId === JUGADOR;
  const indice = await indiceActual(db, historia.turnoActualId);
  const cambio = (ultimo: number | null, direccion: Cambio = 'sube'): Cambio =>
    ultimo !== null && ultimo >= indice - TURNOS_DE_NOVEDAD + 1 ? direccion : null;

  const conocimiento = propio ? 100 : ficha.cabecera.conocimiento;
  const nombreEje = (clave: string) => sistema.atributos.find((e) => e.clave === clave)?.nombre ?? clave;
  const ordenados = sistema.atributos
    .map((eje) => ficha.atributos.find((a) => a.clave === eje.clave))
    .filter((a): a is NonNullable<typeof a> => Boolean(a));

  const propia = propio ? ficha : await obtenerFicha(db, historiaId, JUGADOR);
  const media = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);

  const atributos =
    conocimiento <= 25
      ? null
      : ordenados.map((a) => ({
          nombre: nombreEje(a.clave),
          letra: conocimiento <= 60 ? letraAproximada(a.valor, sistema.bandas) : letraDe(a.valor, sistema.bandas),
          valor: propio ? a.valor : null,
          aproximada: conocimiento <= 60,
          motivo: conocimiento > 60 && a.evidencia ? a.evidencia : null,
          cambio: propio ? cambio(a.ultimoCambio) : null,
        }));

  let impresion: string | null = null;
  if (conocimiento <= 25 && propia) {
    const d = media(ficha.atributos.map((a) => a.valor)) - media(propia.atributos.map((a) => a.valor));
    impresion =
      d >= 12 ? 'Claramente por encima de ti'
      : d <= -12 ? 'Por debajo de ti'
      : 'Más o menos a tu altura';
  }

  const personajes = await listarPersonajes(db, historia.mundoId);
  const nombreDe = (id: string) => personajes.find((p) => p.id === id)?.nombre ?? id;

  const relaciones = propio
    ? (await listarRelaciones(db, historiaId))
        .filter((r) => r.aId === JUGADOR)
        .sort((a, b) => b.intensidad - a.intensidad)
        .map((r) => ({
          personajeId: r.deId,
          nombre: nombreDe(r.deId),
          intensidad: r.intensidad,
          naturaleza: r.naturaleza,
          motivo: r.notaReciente || null,
          cambio: cambio(r.ultimoCambio, r.ultimaDireccion),
        }))
    : [];

  const suya = propio ? null : await obtenerRelacion(db, historiaId, personajeId, JUGADOR);
  const llevas = ficha.objetos.map((o) => (o.cantidad > 1 ? `${o.nombre} (${o.cantidad})` : o.nombre));
  if (ficha.cabecera.dinero > 0) {
    llevas.push(`${ficha.cabecera.dinero} ${sistema.moneda.simbolo || sistema.moneda.nombre}`);
  }

  return {
    propio,
    titulo: ficha.cabecera.titulo,
    afiliacion: ficha.cabecera.afiliacion,
    rango: conocimiento > 25 ? rangoDe(ficha.atributos.map((a) => a.valor), sistema) : null,
    estado: ficha.cabecera.estado,
    impresion,
    talentos: propio
      ? sistema.atributos.map((e) => ({
          nombre: e.nombre,
          valor: ficha.talentos.find((t) => t.clave === e.clave)?.valor ?? 5,
        }))
      : null,
    atributos,
    ranking: propio ? await ranking(db, historiaId, ficha.atributos, nombreEje) : null,
    habilidades:
      conocimiento <= 25
        ? []
        : ficha.habilidades.map((h) => ({
            nombre: h.nombre,
            letra: conocimiento <= 60 ? letraAproximada(h.valor, sistema.bandas) : letraDe(h.valor, sistema.bandas),
            valor: propio ? h.valor : null,
            aproximada: conocimiento <= 60,
            motivo: h.procedencia || null,
            cambio: propio ? cambio(h.ultimoCambio) : null,
          })),
    llevas: propio || conocimiento > 60 ? llevas : [],
    relaciones,
    contigo: suya
      ? { naturaleza: suya.naturaleza, cambio: cambio(suya.ultimoCambio, suya.ultimaDireccion) }
      : null,
  };
}

/** "De los 6 con ficha, solo 2 te superan en Control." Lo tuyo mejor colocado. */
async function ranking(
  db: Db,
  historiaId: string,
  propios: { clave: string; valor: number }[],
  nombreEje: (clave: string) => string,
): Promise<string | null> {
  const todos = await listarAtributos(db, historiaId);
  const otros = new Set(todos.filter((a) => a.personajeId !== JUGADOR).map((a) => a.personajeId));
  if (otros.size < 2 || propios.length === 0) return null;

  let mejor: { clave: string; superan: number } | null = null;
  for (const a of propios) {
    const superan = todos.filter((x) => x.personajeId !== JUGADOR && x.clave === a.clave && x.valor > a.valor).length;
    if (!mejor || superan < mejor.superan) mejor = { clave: a.clave, superan };
  }
  if (!mejor) return null;
  return mejor.superan === 0
    ? `De los ${otros.size} con ficha, nadie te supera en ${nombreEje(mejor.clave)}.`
    : `De los ${otros.size} con ficha, solo ${mejor.superan} te ${mejor.superan === 1 ? 'supera' : 'superan'} en ${nombreEje(mejor.clave)}.`;
}

async function indiceActual(db: Db, turnoId: string | null): Promise<number> {
  if (!turnoId) return 0;
  const { rows } = await db.query<{ indice: number }>(`SELECT indice FROM turno WHERE id = $1`, [turnoId]);
  return rows[0]?.indice ?? 0;
}

/** Algo del jugador —o de cómo lo ven— cambió justo en el turno `indice`. */
export async function hayNovedadEnRegistro(db: Db, historiaId: string, indice: number): Promise<boolean> {
  if (indice <= 0) return false;
  const { rows } = await db.query<{ n: number }>(
    `SELECT (
       (SELECT count(*) FROM atributo  WHERE historia_id = $1 AND personaje_id = $2 AND ultimo_cambio = $3) +
       (SELECT count(*) FROM habilidad WHERE historia_id = $1 AND personaje_id = $2 AND ultimo_cambio = $3) +
       (SELECT count(*) FROM objeto    WHERE historia_id = $1 AND poseedor_id  = $2 AND obtenido_en_turno = $3) +
       (SELECT count(*) FROM relacion  WHERE historia_id = $1 AND a_id         = $2 AND ultimo_cambio = $3)
     )::int AS n`,
    [historiaId, JUGADOR, indice],
  );
  return (rows[0]?.n ?? 0) > 0;
}
```

- [ ] **Step 5: Las rutas y la historia completa**

En `servicios/historia.ts`:
- en `montarHistoriaCompleta` (la función que devuelve `HistoriaCompleta`), calcular el índice de la hoja (`rama.at(-1)?.indice ?? 0`) y añadir `registroNovedad: await hayNovedadEnRegistro(db, historiaId, indiceHoja),`.
- en `montarFichaPersonaje`, añadir `registro: await montarRegistro(db, historiaId, personajeId),`.

En `rutas.ts`, junto a la ruta de personajes:

```ts
  app.get('/api/historias/:id/registro', async (peticion, respuesta) => {
    const { id } = peticion.params as { id: string };
    /*
     * La ficha propia se genera aquí si todavía no existe: una partida recién
     * creada, o una de antes del registro, no tiene por qué esperar a jugar un
     * turno para que el jugador vea quién es.
     */
    try {
      await asegurarFicha({ db: ctx.db, proveedor: ctx.proveedor, historiaId: id, personajeId: JUGADOR });
    } catch (error) {
      console.warn('  registro sin generar:', error instanceof Error ? error.message : error);
    }
    const registro = await montarRegistro(ctx.db, id, JUGADOR);
    if (!registro) return respuesta.code(404).send({ error: 'Todavía no hay registro' });
    return registro;
  });
```

Imports: `JUGADOR` de `@umbral/shared`, `asegurarFicha` de `./engine/fichas.js`, `montarRegistro` de `./servicios/registro.js`.

- [ ] **Step 6: Ejecutar y ver que pasan**

Run: `npx vitest run packages/server/tests/registro-visible.test.ts packages/server/tests/api.test.ts`
Expected: PASS. Con las fichas de prueba, Kaede tiene media 73 frente a 24,5 del jugador → "Claramente por encima de ti".

- [ ] **Step 7: Commit**

```bash
git add packages/shared packages/server
git commit -m "Lo que ve el jugador: su ficha exacta y las ajenas segun lo que sabe"
```

---

### Task 11: La ficha en pantalla

**Files:**
- Create: `packages/web/src/componentes/Registro.tsx`
- Modify: `packages/web/src/lib/api.ts` (`registro`), `packages/web/src/componentes/PanelEscena.tsx`, `packages/web/src/estilos.css`

**Interfaces:**
- Consumes: `RegistroVisible`, `FichaPersonaje.registro`, `HistoriaCompleta.registroNovedad`, `GET /api/historias/:id/registro`.
- Produces: `api.registro(historiaId: string): Promise<RegistroVisible>`; componente `<VistaRegistro registro={RegistroVisible} />`.

- [ ] **Step 1: El cliente**

En `packages/web/src/lib/api.ts`, junto a `personaje`, añadir siguiendo el mismo patrón que `personaje`:

```ts
  registro: (historiaId: string) => pedir<RegistroVisible>(`/api/historias/${historiaId}/registro`),
```

(Usa el nombre de la función interna que use `personaje` para hacer la petición; importa `RegistroVisible` de `@umbral/shared`.)

- [ ] **Step 2: El componente**

Crear `packages/web/src/componentes/Registro.tsx`:

```tsx
import { useState } from 'react';
import type { Cambio, LineaRegistro, RegistroVisible } from '@umbral/shared';

/**
 * El registro en pantalla. No es una pantalla de estado: es una página de
 * expediente, en Courier como toda la maquinaria. Un número, una letra y un
 * triángulo; nada de barras.
 */
export function VistaRegistro({ registro }: { registro: RegistroVisible }) {
  return (
    <div className="registro">
      {registro.titulo || registro.afiliacion ? (
        <p className="registro__linea">{[registro.titulo, registro.afiliacion].filter(Boolean).join(' · ')}</p>
      ) : null}
      <p className="registro__linea">
        {registro.rango ? `Rango: ${registro.rango}` : null}
        {registro.rango ? '   ' : null}
        Estado: {registro.estado}
      </p>

      {registro.impresion ? <p className="registro__impresion">{registro.impresion}</p> : null}

      {registro.talentos ? (
        <Seccion titulo="Talento">
          <p className="registro__linea">
            {registro.talentos.map((t) => `${t.nombre} ${t.valor}`).join(' · ')}
          </p>
        </Seccion>
      ) : null}

      {registro.atributos ? (
        <Seccion titulo="Atributos">
          {registro.atributos.map((a) => (
            <Fila key={a.nombre} linea={a} />
          ))}
          {registro.ranking ? <p className="registro__nota">{registro.ranking}</p> : null}
        </Seccion>
      ) : null}

      {registro.habilidades.length ? (
        <Seccion titulo="Habilidades">
          {registro.habilidades.map((h) => (
            <Fila key={h.nombre} linea={h} />
          ))}
        </Seccion>
      ) : null}

      {registro.llevas.length ? (
        <Seccion titulo={registro.propio ? 'Llevas' : 'Lleva'}>
          <p className="registro__linea">{registro.llevas.join(' · ')}</p>
        </Seccion>
      ) : null}

      {registro.relaciones.length ? (
        <Seccion titulo="Relaciones">
          {registro.relaciones.map((r) => (
            <FilaConMotivo
              key={r.personajeId}
              izquierda={r.nombre}
              derecha={`${r.intensidad} · ${r.naturaleza}`}
              cambio={r.cambio}
              motivo={r.motivo}
            />
          ))}
        </Seccion>
      ) : null}

      {registro.contigo ? (
        <Seccion titulo="Contigo">
          <FilaConMotivo izquierda={registro.contigo.naturaleza} derecha="" cambio={registro.contigo.cambio} motivo={null} />
        </Seccion>
      ) : null}
    </div>
  );
}

function Seccion({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <section className="registro__seccion">
      <p className="etiqueta">{titulo}</p>
      {children}
    </section>
  );
}

function Fila({ linea }: { linea: LineaRegistro }) {
  const derecha = linea.valor !== null ? `${linea.letra.padEnd(3)} ${String(linea.valor).padStart(3)}/100` : linea.aproximada ? `en torno a ${linea.letra}` : linea.letra;
  return <FilaConMotivo izquierda={linea.nombre} derecha={derecha} cambio={linea.cambio} motivo={linea.motivo} />;
}

/** Una fila. Si cambió, el triángulo se pulsa y enseña el momento que lo causó. */
function FilaConMotivo({
  izquierda,
  derecha,
  cambio,
  motivo,
}: {
  izquierda: string;
  derecha: string;
  cambio: Cambio;
  motivo: string | null;
}) {
  const [abierta, setAbierta] = useState(false);
  return (
    <>
      <div className="registro__fila">
        <span className="registro__nombre">{izquierda}</span>
        <span className="registro__valor">{derecha}</span>
        {cambio ? (
          <button
            className="registro__cambio"
            data-cambio={cambio}
            aria-expanded={abierta}
            aria-label={cambio === 'sube' ? 'Ha subido: ver por qué' : 'Ha bajado: ver por qué'}
            onClick={() => setAbierta((v) => !v)}
          >
            {cambio === 'sube' ? '▲' : '▼'}
          </button>
        ) : (
          <span />
        )}
      </div>
      {abierta && motivo ? <p className="registro__motivo">{motivo}</p> : null}
      {!cambio && motivo ? <p className="registro__nota">{motivo}</p> : null}
    </>
  );
}
```

- [ ] **Step 3: El panel**

En `PanelEscena.tsx`:

```tsx
type Pestana = 'escena' | 'hilos' | 'memoria' | 'registro';
```

Cambiar la lista de pestañas a `(['escena', 'hilos', 'memoria', 'registro'] as const)` y, dentro del botón, tras `{p}`:

```tsx
            {p === 'registro' && historia.registroNovedad && pestana !== 'registro' ? (
              <span className="punto-laton" aria-label="Hay algo nuevo" />
            ) : null}
```

En el cuerpo, añadir `{pestana === 'registro' ? <Registro historia={historia} historiaId={historiaId} /> : null}` y el componente:

```tsx
/** Tu ficha. Se pide de nuevo cada vez que la novela avanza un pasaje. */
function Registro({ historia, historiaId }: { historia: HistoriaCompleta; historiaId: string }) {
  const [registro, setRegistro] = useState<RegistroVisible | null>(null);
  const [error, setError] = useState(false);
  const ultimo = historia.rama.at(-1)?.id;

  useEffect(() => {
    setError(false);
    api.registro(historiaId).then(setRegistro, () => setError(true));
  }, [historiaId, ultimo]);

  if (error) return <p className="vacio">No se pudo leer tu ficha.</p>;
  if (!registro) return <p className="vacio">Abriendo tu expediente…</p>;
  return <VistaRegistro registro={registro} />;
}
```

En el componente `Ficha` (la de otro personaje), antes de "Lo que le ha pasado":

```tsx
      {ficha.registro ? (
        <>
          <p className="etiqueta" style={{ margin: 'var(--paso-6) 0 var(--paso-2)' }}>Registro</p>
          <VistaRegistro registro={ficha.registro} />
        </>
      ) : null}
```

Imports: `RegistroVisible` de `@umbral/shared`, `VistaRegistro` de `./Registro.js`.

- [ ] **Step 4: Los estilos**

Al final de `estilos.css`:

```css
/* ---------------------------------------------------------------------------
   El registro: una página de expediente
   --------------------------------------------------------------------------- */

.registro {
  font-family: var(--mono);
  font-size: 0.78rem;
  line-height: 1.6;
}

.registro__seccion {
  margin-top: var(--paso-6);
}

.registro__linea,
.registro__impresion {
  margin: 0 0 var(--paso-1);
}

.registro__impresion {
  color: var(--laton);
}

.registro__fila {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto 1.5rem;
  align-items: baseline;
  gap: var(--paso-2);
}

.registro__nombre {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.registro__valor {
  white-space: pre;
  color: var(--tinta-media);
}

.registro__cambio {
  min-width: 1.5rem;
  min-height: 1.5rem;
  padding: 0;
  border: 0;
  background: none;
  font: inherit;
  color: var(--laton);
  cursor: pointer;
}

.registro__cambio[data-cambio='baja'] {
  color: var(--tinta-tenue);
}

.registro__motivo,
.registro__nota {
  margin: 0 0 var(--paso-2);
  padding-left: var(--paso-3);
  color: var(--tinta-tenue);
}

.registro__motivo {
  border-left: 2px solid var(--laton-apagado);
}

/* El único aviso que existe: un punto en la pestaña. Nada sobre el pasaje. */
.punto-laton {
  display: inline-block;
  width: 6px;
  height: 6px;
  margin-left: var(--paso-1);
  border-radius: 50%;
  background: var(--laton);
  vertical-align: middle;
}

@media (max-width: 640px) {
  .registro__cambio {
    min-width: 44px;
    min-height: 44px;
  }
}
```

- [ ] **Step 5: Comprobar en el navegador**

Con el servidor del usuario en marcha (no arrancar otro: el cerrojo de PGlite lo impide), `preview_start` con `{name: "umbral"}`. Crear una partida de prueba en U.A. con el script de pruebas del scratchpad, jugar dos turnos, abrir la pestaña **registro** y comprobar:
- Atributos con letra y `n/100`, talentos y rango.
- Tras un turno que mueva algo, el punto de latón en la pestaña y el triángulo en la fila; pulsarlo enseña el motivo.
- La ficha de un personaje en escena, pulsando su nombre: impresión o letras según el conocimiento, sin cifras.
- A 375 px (`resize_window` preset `mobile`): sin desbordes horizontales; el triángulo mide 44 px.
- `read_console_messages` sin errores.
Borrar la partida de prueba al acabar.

- [ ] **Step 6: Commit**

```bash
git add packages/web
git commit -m "La ficha en pantalla: expediente, triangulos con motivo y punto de laton"
```

---

### Task 12: Verificación de terminado

**Files:**
- Modify: `docs/DECISIONES-DE-LA-NOCHE.md` (apuntar lo hecho y lo observado)

- [ ] **Step 1: Toda la batería y el typecheck**

Run: `npm run typecheck && npm test`
Expected: limpio y todo en verde. Copiar la última línea con el recuento.

- [ ] **Step 2: El coste**

Run: `npx vitest run packages/server/tests/coste-contexto.test.ts`
Expected: PASS. Además, en una partida real de U.A., comparar los tokens de entrada del Director (columna `coste` del turno) de un turno con fichas contra uno de antes del registro: el crecimiento debe quedar por debajo del 40%.

- [ ] **Step 3: La partida de veinte turnos (definición de terminado del Paso A)**

Con el script del scratchpad contra el servidor del usuario, jugar veinte turnos en U.A. que incluyan entrenar con esfuerzo, recibir un objeto, ganarse y molestar a alguien, y ver a alguien actuar. Comprobar en la ficha:
- atributos que han subido por esfuerzos concretos, con su motivo;
- objetos ganados;
- relaciones movidas en las dos direcciones;
- el conocimiento de un personaje afinando lo que su ficha enseña;
- y que rebobinar tres turnos lo deshace todo.

Leer la prosa de esos turnos: ninguna cifra del registro escrita en la novela.

- [ ] **Step 4: Limpiar y apuntar**

Borrar las partidas de prueba (solo las propias; las del usuario no se tocan). Apuntar en `docs/DECISIONES-DE-LA-NOCHE.md` qué se hizo, la desviación de la tabla `ficha` y por qué, y lo observado en la partida de veinte turnos.

- [ ] **Step 5: Commit**

```bash
git add docs
git commit -m "Anoto el registro: lo hecho y lo visto en la partida larga"
```

---

## Autorrevisión

**Cobertura del spec (Paso A):**
- §5.1-5.3 capas, tablas y ampliaciones → Tasks 1, 2, 4 (desviación justificada: cabecera en `ficha`).
- §5.4 dormidos sin atributos escritos, generados al hacer falta → Task 6.
- §5.5 ranking calculado → Task 10 (`ranking`).
- §6.1-6.2 economía → Task 3; §6.3 contra el farmeo → Task 7 (uno por persona y turno, solo si la escena lo muestra) + rendimientos decrecientes de la Task 3.
- §6.4 relaciones, conocimiento, inventario con hecho anclado → Task 7.
- §6.5 rebobinado → Tasks 1 y 7 (prueba que lo deshace todo).
- §4 rasgos por partida → Task 5.
- §7 quién ve qué → Tasks 8 (Director), 9 (Narrador sin cifras), 10 (jugador por conocimiento); §7.2 contra el metajuego → nada se muestra fuera de la ficha.
- §8 ficha en pantalla, triángulos, punto de latón, sin barras → Task 11.
- §10 migración: intensidad ×10, rasgos copiados, perezosa para fichas, sistema por defecto → Tasks 1, 2, 6.
- §12 verificación: economía, anti-inflación, aislamiento, Narrador sin cifras, visibilidad, rebobinado, coste → Tasks 3, 5, 7, 9, 10, 12.
- §9 creación de personaje → fuera: es el Paso B.

**Nombres comprobados entre tareas:** `asegurarFicha` / `asegurarFichas` (T6 → T7, T8, T9, T10), `obtenerFicha` (T4 → T6-T10), `resumirFicha` (T8), `escalaFrenteA` / `llevasEnPalabras` (T9), `montarRegistro` / `hayNovedadEnRegistro` (T10 → T11), `RegistroVisible` / `LineaRegistro` / `Cambio` (T10 → T11), `aplicarRegistro` (T7).
