# F7b: la cabecera de cada turno y el calendario — plan de implementación

> **Para agentes:** SUB-SKILL OBLIGATORIA: superpowers:subagent-driven-development (recomendada) o superpowers:executing-plans. Los pasos usan casillas (`- [ ]`).

**Objetivo:** cada pasaje lleva encima una línea con el día, la fecha, la hora y el lugar donde empieza, el lugar sigue de verdad al protagonista, y un calendario con fechas del mundo y de la partida avisa al jugador y empuja al Director cuando llega el día.

**Arquitectura:**
- La hora y la fecha salen del reloj del motor (`engine/reloj.ts`); el lugar, de la escena y de lo que la extracción diga sobre dónde acaba el protagonista cada pasaje (`turno.lugar_final`).
- Las fechas del mundo van en `mundo.json` y no se copian a la base. Las de la partida las propone la extracción con cita literal; el motor calcula el minuto y las guarda en la tabla `fecha`, que rebobinar deshace.
- Un módulo puro, `engine/calendario.ts`, convierte expresiones como «mañana por la tarde» en minutos y minutos en palabras («mañana a las 17:00»). Lo usan el Director, la API y la cabecera.

**Tecnología:** TypeScript, Zod, Fastify 5, PGlite, React 19, Vitest.

**Diseño:** `docs/designs/umbral-e2-tu-personaje-es-tuyo.md`, §11b. Para la parte de velado, §11 y el código de F7 (`engine/conocidos.ts`).

## Restricciones globales

- Todo en español: código, comentarios, textos de producto, prompts y commits. Los commits terminan con `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- **El modelo dice QUÉ, el motor calcula CUÁNTO.** El modelo nunca escribe una hora, una fecha ni un número de días ya calculado: elige expresiones de una lista cerrada y el motor hace la cuenta.
- **El Narrador nunca ve cifras.** El Director sí ve fechas y horas.
- **El jugador solo ve lo que su personaje podría saber.** Una fecha secreta del mundo no viaja nunca al jugador ni al Narrador, y al Director solo le llega el día en que ocurre. Se filtra en el servidor.
- **Rebobinar lo deshace todo:** `registrarCambio(db, turnoId, 'fecha', [id])` antes de insertar; `fecha` entra en `CLAVES_POR_TABLA` (`db/repos/efecto.ts`).
- Los campos que rellena un modelo son obligatorios dentro de cada objeto; los arrays nuevos de nivel superior llevan `.default([])`.
- **Si una pasada del post-proceso falla, el turno sigue siendo válido.** Cada escritura nueva del post-proceso va en su propio try.
- **Presupuesto de gramática:** el esquema del Director NO crece en esta fase. El de la extracción gana dos campos (`lugarDelProtagonista`, `fechas`), y la Tarea 1 comprueba contra la API que cabe.
- **Cada llamada al modelo lleva su paso** (`etiqueta.paso`). Esta fase no añade llamadas.
- Nunca leer ni imprimir `.env`. No arrancar servidores mientras el del autor esté en marcha (comprobar con `curl http://localhost:8787/api/historias`).
- Pruebas: `npm run typecheck` y `npx vitest run <rutas>`. La suite completa, una sola vez, en la Tarea 8.
- Los datos completos solo en *La séptima invocación*. Los otros mundos funcionan sin `fechas`.

## Archivos

| Archivo | Qué hace |
|---|---|
| `packages/server/eval/gramatica.ts` (nuevo) | Compila contra la API los esquemas estrictos del Director y de la extracción, y dice OK o ERROR |
| `packages/server/src/engine/calendario.ts` (nuevo) | Puro: expresión → minuto, minuto → palabras, ventanas de fechas |
| `packages/shared/src/types/mundo.ts`, `packages/server/src/worlds/loader.ts` | `fechas` del mundo |
| `worlds/la-septima-invocacion/mundo.json` | Las fechas del isekai |
| `packages/server/src/db/schema.sql` | `turno.lugar_final` y la tabla `fecha` |
| `packages/server/src/db/repos/turno.ts` | `fijarLugarFinal` |
| `packages/server/src/db/repos/fecha.ts` (nuevo) | Guardar y leer las fechas de la partida |
| `packages/server/src/db/repos/efecto.ts` | `fecha` en la lista blanca |
| `packages/server/src/engine/postproceso.ts`, `packages/server/src/engine/prompts/extractor.ts` | Los dos campos nuevos de la extracción |
| `packages/server/src/engine/precarga.ts`, `packages/shared/src/types/director.ts`, `packages/server/src/engine/prompts/director.ts` | El Director recibe el lugar del protagonista y las fechas |
| `packages/server/src/servicios/historia.ts`, `packages/shared/src/types/api.ts`, `packages/server/src/engine/conocidos.ts` | `cabeceras` y `calendario` en la historia, velados |
| `packages/web/src/componentes/Lector.tsx`, `packages/web/src/componentes/PanelEscena.tsx`, `packages/web/src/componentes/Calendario.tsx` (nuevo), `packages/web/src/estilos.css` | La línea de cada pasaje y la pestaña |

---

### Tarea 1: `npm run gramatica`

El esquema del Director estaba en el límite de gramática de la API y nadie lo vio hasta jugar. Este script lo comprueba en segundos y casi sin gasto (cada llamada pide 20 tokens; un 400 no se cobra).

**Archivos:**
- Crear: `packages/server/eval/gramatica.ts`
- Modificar: `packages/server/package.json` (script `gramatica`) y `package.json` de la raíz (script `gramatica` que llama al del workspace, como `eval:extractor`)

**Interfaces:**
- Produce: `npm run gramatica`, que sale con código 0 si los dos esquemas compilan y 1 si alguno no.

- [ ] **Paso 1: escribir el script**

```ts
/**
 * Compila contra la API los esquemas de salida estricta y dice si caben.
 *
 * La API rechaza con un 400 («The compiled grammar is too large») un esquema
 * demasiado grande, y las pruebas no lo ven porque el proveedor simulado no
 * compila nada. Ejecutarlo antes de unir cualquier cambio de esquema.
 * Gasto: una llamada de 20 tokens por esquema; un 400 no se cobra.
 */
import Anthropic from '@anthropic-ai/sdk';
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';
import { DecisionDirectorEsquema } from '@umbral/shared';
import { cargarConfig } from '../src/config.js';
import { ExtraccionEsquema } from '../src/engine/postproceso.js';

const config = cargarConfig();
const cliente = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

const esquemas = [
  { nombre: 'Director', esquema: DecisionDirectorEsquema, modelo: config.modeloDirector },
  { nombre: 'Extracción', esquema: ExtraccionEsquema, modelo: config.modeloDirector },
];

let fallos = 0;
for (const { nombre, esquema, modelo } of esquemas) {
  try {
    await cliente.messages.create({
      model: modelo,
      max_tokens: 20,
      messages: [{ role: 'user', content: 'Responde lo mínimo.' }],
      output_config: { format: zodOutputFormat(esquema as never), effort: 'low' },
    } as never);
    console.log(`  ${nombre} (${modelo}): cabe`);
  } catch (error) {
    fallos++;
    console.log(`  ${nombre} (${modelo}): NO CABE — ${String((error as Error).message).slice(0, 160)}`);
  }
}
process.exit(fallos ? 1 : 0);
```

Antes de escribirlo, comprueba en `src/engine/postproceso.ts` qué modelo usa la extracción (`modelo` en `generarJson`) y usa el mismo. Si `cargarConfig` no deja la clave en `process.env`, mira cómo la lee `src/llm/anthropic.ts` y haz lo mismo, sin imprimirla nunca.

- [ ] **Paso 2: añadir los scripts.** En `packages/server/package.json`: `"gramatica": "tsx eval/gramatica.ts"`. En el `package.json` de la raíz: `"gramatica": "npm run gramatica --workspace @umbral/server"`.

- [ ] **Paso 3: ejecutarlo.** `npm run gramatica`. Esperado: `Director (…): cabe` y `Extracción (…): cabe`.

- [ ] **Paso 4: commit.** `F7b: npm run gramatica comprueba los esquemas estrictos contra la API`

---

### Tarea 2: el calendario puro

**Archivos:**
- Crear: `packages/server/src/engine/calendario.ts`
- Crear: `packages/server/tests/calendario.test.ts`

**Interfaces:**
- Consume: `momentoDe`, `formatearHora` y `formatearMomento` de `engine/reloj.ts`; `Calendario` de `@umbral/shared`.
- Produce:
  - `type Cuando = 'hoy' | 'manana' | 'pasado_manana' | 'en_dias'`
  - `type Franja = 'manana' | 'mediodia' | 'tarde' | 'noche' | 'sin_hora'`
  - `minutoDeIso(calendario, iso: string): number`
  - `minutoRelativo(calendario, ahora: number, cuando: Cuando, dias: number, franja: Franja): { minuto: number; sinHora: boolean }`
  - `describirCuando(calendario, ahora: number, minuto: number, sinHora: boolean): string`
  - `diasEntre(calendario, a: number, b: number): number`, que cuenta medianoches de calendario, no bloques de 24 horas

- [ ] **Paso 1: escribir las pruebas que fallan**

```ts
import { describe, expect, it } from 'vitest';
import { CALENDARIO_POR_DEFECTO as C } from '../src/engine/reloj.js';
import { describirCuando, diasEntre, minutoDeIso, minutoRelativo } from '../src/engine/calendario.js';

// El calendario por defecto empieza el martes 7 de abril a las 08:20: el minuto 0.
const HOY_10 = 100; // 10:00 del día 1

describe('minutoDeIso', () => {
  it('cuenta los minutos desde el inicio del calendario', () => {
    expect(minutoDeIso(C, '2026-04-07T08:20')).toBe(0);
    expect(minutoDeIso(C, '2026-04-08T09:20')).toBe(25 * 60);
  });
  it('rechaza una fecha mal escrita', () => {
    expect(() => minutoDeIso(C, '8 de abril')).toThrow();
  });
});

describe('minutoRelativo', () => {
  it('mañana por la tarde son las 17:00 del día siguiente', () => {
    const { minuto, sinHora } = minutoRelativo(C, HOY_10, 'manana', 0, 'tarde');
    expect(minuto).toBe(minutoDeIso(C, '2026-04-08T17:00'));
    expect(sinHora).toBe(false);
  });
  it('en_dias usa los días, y sin_hora deja el mediodía marcado como sin hora', () => {
    const r = minutoRelativo(C, HOY_10, 'en_dias', 3, 'sin_hora');
    expect(r.minuto).toBe(minutoDeIso(C, '2026-04-10T12:00'));
    expect(r.sinHora).toBe(true);
  });
  it('hoy con una franja que ya pasó cae dentro de un rato, no en el pasado', () => {
    const r = minutoRelativo(C, minutoDeIso(C, '2026-04-07T23:30'), 'hoy', 0, 'noche');
    expect(r.minuto).toBe(minutoDeIso(C, '2026-04-08T00:30'));
  });
  it('en_dias acota los días entre 3 y 60', () => {
    expect(minutoRelativo(C, HOY_10, 'en_dias', 1, 'manana').minuto).toBe(minutoDeIso(C, '2026-04-10T09:00'));
    expect(minutoRelativo(C, HOY_10, 'en_dias', 400, 'manana').minuto).toBe(minutoDeIso(C, '2026-06-06T09:00'));
  });
});

describe('describirCuando', () => {
  const m = (iso: string) => minutoDeIso(C, iso);
  it('hoy, mañana, pasado mañana y dentro de n días', () => {
    expect(describirCuando(C, HOY_10, m('2026-04-07T18:00'), false)).toBe('hoy a las 18:00');
    expect(describirCuando(C, HOY_10, m('2026-04-08T09:00'), false)).toBe('mañana a las 09:00');
    expect(describirCuando(C, HOY_10, m('2026-04-09T12:00'), true)).toBe('pasado mañana');
    expect(describirCuando(C, HOY_10, m('2026-04-12T12:00'), true)).toBe('dentro de 5 días (Domingo 12 de abril)');
  });
  it('lo que ya pasó', () => {
    expect(describirCuando(C, HOY_10, m('2026-04-07T09:00'), false)).toBe('hoy, a las 09:00 (ya pasó la hora)');
    expect(describirCuando(C, m('2026-04-09T10:00'), m('2026-04-07T18:00'), false)).toBe('hace 2 días');
  });
});

describe('diasEntre', () => {
  it('cuenta medianoches, no bloques de 24 horas', () => {
    expect(diasEntre(C, m0('2026-04-07T23:50'), m0('2026-04-08T00:10'))).toBe(1);
    expect(diasEntre(C, m0('2026-04-07T00:10'), m0('2026-04-07T23:50'))).toBe(0);
  });
});
function m0(iso: string) { return minutoDeIso(C, iso); }
```

- [ ] **Paso 2: comprobar que fallan.** `npx vitest run packages/server/tests/calendario.test.ts`. Esperado: fallan porque no existe el módulo.

- [ ] **Paso 3: implementar**

```ts
/**
 * El calendario de la partida: fechas que el modelo dice en palabras y el
 * motor convierte en minutos. Puro.
 *
 * El modelo nunca escribe una hora ni cuenta días: elige una expresión de una
 * lista cerrada («mañana», «por la tarde») y aquí se hace la cuenta, igual que
 * con las bandas de avance del reloj.
 */
import type { Calendario } from '@umbral/shared';
import { formatearHora, momentoDe } from './reloj.js';

export type Cuando = 'hoy' | 'manana' | 'pasado_manana' | 'en_dias';
export type Franja = 'manana' | 'mediodia' | 'tarde' | 'noche' | 'sin_hora';

export const CUANDO: readonly Cuando[] = ['hoy', 'manana', 'pasado_manana', 'en_dias'];
export const FRANJAS: readonly Franja[] = ['manana', 'mediodia', 'tarde', 'noche', 'sin_hora'];

/** La hora de cada franja, en minutos desde medianoche. `sin_hora` cae a mediodía. */
const HORA_DE_FRANJA: Record<Franja, number> = {
  manana: 9 * 60,
  mediodia: 13 * 60,
  tarde: 17 * 60,
  noche: 21 * 60,
  sin_hora: 12 * 60,
};

const MIN_DIA = 24 * 60;

/** Minutos desde el inicio del calendario. Se lee en UTC, como el reloj. */
export function minutoDeIso(calendario: Calendario, iso: string): number {
  const inicio = Date.parse(`${calendario.inicio}:00.000Z`);
  const fecha = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(iso) ? Date.parse(`${iso}:00.000Z`) : NaN;
  if (Number.isNaN(inicio) || Number.isNaN(fecha)) throw new Error(`Fecha inválida: ${iso}`);
  return Math.round((fecha - inicio) / 60_000);
}

/** El minuto de la medianoche del día en que cae `minuto`. */
function medianocheDe(calendario: Calendario, minuto: number): number {
  const m = momentoDe(calendario, minuto);
  return minuto - (m.hora * 60 + m.minuto);
}

/** Cuántas medianoches hay entre a y b (negativo si b es antes). */
export function diasEntre(calendario: Calendario, a: number, b: number): number {
  return Math.round((medianocheDe(calendario, b) - medianocheDe(calendario, a)) / MIN_DIA);
}

export function minutoRelativo(
  calendario: Calendario,
  ahora: number,
  cuando: Cuando,
  dias: number,
  franja: Franja,
): { minuto: number; sinHora: boolean } {
  const adelante =
    cuando === 'hoy' ? 0 : cuando === 'manana' ? 1 : cuando === 'pasado_manana' ? 2 : Math.min(60, Math.max(3, Math.round(dias)));
  const minuto = medianocheDe(calendario, ahora) + adelante * MIN_DIA + HORA_DE_FRANJA[franja];
  // «Hoy por la noche» dicho a las 23:30: no puede quedar en el pasado.
  return { minuto: minuto < ahora ? ahora + 60 : minuto, sinHora: franja === 'sin_hora' };
}

const DIAS_ES = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
const MESES_ES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

function fechaCorta(calendario: Calendario, minuto: number): string {
  const m = momentoDe(calendario, minuto);
  const dia = (calendario.diasSemana ?? DIAS_ES)[m.diaSemana] ?? '';
  const mes = (calendario.meses ?? MESES_ES)[m.mes - 1] ?? '';
  return `${dia} ${m.diaDelMes} de ${mes}`;
}

/** «hoy a las 18:00», «mañana», «dentro de 5 días (Domingo 12 de abril)», «hace 2 días». */
export function describirCuando(calendario: Calendario, ahora: number, minuto: number, sinHora: boolean): string {
  const d = diasEntre(calendario, ahora, minuto);
  const hora = sinHora ? '' : ` a las ${formatearHora(calendario, minuto)}`;
  if (d === 0) return minuto >= ahora ? `hoy${hora}` : `hoy,${hora} (ya pasó la hora)`;
  if (d === 1) return `mañana${hora}`;
  if (d === 2) return `pasado mañana${hora}`;
  if (d > 2) return `dentro de ${d} días (${fechaCorta(calendario, minuto)})`;
  return d === -1 ? 'ayer' : `hace ${-d} días`;
}
```

`DIAS_ES` y `MESES_ES` repiten los de `reloj.ts`. Expórtalos desde allí e impórtalos aquí, en lugar de duplicarlos.

- [ ] **Paso 4: comprobar que pasan.** El mismo comando; esperado: todo en verde. Si una cifra esperada de la prueba no cuadra con el calendario por defecto, revisa primero la cuenta de la prueba a mano y corrige la que esté mal, sin tocar la regla.

- [ ] **Paso 5: commit.** `F7b: el calendario puro (expresiones a minutos y minutos a palabras)`

---

### Tarea 3: las fechas del mundo

**Archivos:**
- Modificar: `packages/shared/src/types/mundo.ts` (tipo `FechaDelMundo` y campo `fechas` en `Mundo`)
- Modificar: `packages/server/src/worlds/loader.ts` (esquema, validación)
- Modificar: `worlds/la-septima-invocacion/mundo.json`
- Probar: `packages/server/tests/mundo.test.ts`

**Interfaces:**
- Produce:
  - `interface FechaDelMundo { id: string; titulo: string; cuando: string; sinHora: boolean; publica: boolean; descripcion: string }`, donde `cuando` va en ISO `AAAA-MM-DDTHH:MM`, con el mismo formato que `calendario.inicio`;
  - `Mundo.fechas: FechaDelMundo[]`, que vale `[]` por defecto.

- [ ] **Paso 1: las pruebas que fallan,** en `mundo.test.ts`:
  - un mundo con `fechas` válidas se carga y las conserva;
  - se rechaza al cargar: un `cuando` mal escrito (usa `minutoDeIso`), un `cuando` anterior a `calendario.inicio` o dos fechas con el mismo `id`;
  - un mundo sin `fechas` se carga con `[]`;
  - para cada fecha de los mundos reales: `publica: false` ⇒ el `titulo` no contiene ningún nombre de personaje (con `velarNombres`, como en la prueba de nombres-palabra de F7).

- [ ] **Paso 2: implementar.** En el esquema del cargador:

```ts
const FechaDelMundoEsquema = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  titulo: z.string().min(1),
  cuando: z.string(),
  sinHora: z.boolean().default(false),
  /** false: solo la conoce el Director, y solo el día en que ocurre. */
  publica: z.boolean().default(true),
  descripcion: z.string().default(''),
});
// en el esquema del mundo:
fechas: z.array(FechaDelMundoEsquema).default([]),
```

Después de parsear, valida con `minutoDeIso(calendario, f.cuando)`: si lanza, o si sale negativo, es un error fatal que nombra el mundo y la fecha. Haz lo mismo con los ids repetidos, igual que con los epítetos repetidos de F7.

- [ ] **Paso 3: los datos del isekai.** Añade a `worlds/la-septima-invocacion/mundo.json` tres fechas, sin contradecir `biblia.md`. Antes de escribirlas, lee la biblia entera. El calendario empieza el `1021-03-14T23:10` (mes 3 = Siembra).
  - `audiencia-invocados` (pública), el 1021-03-16 a las 11:00, «La audiencia de los invocados ante la corte»: la regente y el consejo reciben a los invocados en la galería.
  - `campanas-torre-vieja` (pública, sin hora), el 1021-03-21: el día en que la Iglesia de la Balanza bendice la tablilla de cada invocado. Si la biblia no permite este acto, sustitúyelo por otro acto público de la Iglesia que sí encaje y anótalo en el informe.
  - `marea-pueblo` (`publica: false`), el 1021-03-19 a las 06:00, «La Marea se traga un pueblo de las Marcas». La biblia dice que «se traga un pueblo cada pocas semanas».

  Ningún título ni descripción nombra a un personaje: usa sus cargos («la regente», «el sumo sacerdote»).

- [ ] **Paso 4: comprobar.** `npx vitest run packages/server/tests/mundo.test.ts`; esperado, todo en verde.

- [ ] **Paso 5: commit.** `F7b: fechas del mundo en mundo.json; tres en La séptima invocación`

---

### Tarea 4: el lugar del protagonista

El Director no siempre corta cuando el jugador cambia de sitio. En la partida de prueba siguió en «Pasillo» con la prosa ya en las cocinas. La extracción dirá dónde acaba el protagonista cada pasaje, y ese dato sirve a la cabecera y al Director. El esquema del Director no cambia.

**Archivos:**
- Modificar: `packages/server/src/engine/postproceso.ts` (`ExtraccionEsquema.lugarDelProtagonista`, guardado)
- Modificar: `packages/server/src/engine/prompts/extractor.ts` (instrucción)
- Modificar: `packages/server/src/db/schema.sql` (`ALTER TABLE turno ADD COLUMN IF NOT EXISTS lugar_final text;`)
- Modificar: `packages/server/src/db/repos/turno.ts` (`fijarLugarFinal`, `lugarFinal` en `Turno` y `aTurno`)
- Modificar: `packages/shared/src/types/historia.ts` (`Turno.lugarFinal: string | null`)
- Modificar: `packages/shared/src/types/director.ts` (`EntradaDirector.escenaActual.lugarDelJugador: string | null`), `packages/server/src/engine/precarga.ts` y `packages/server/src/engine/prompts/director.ts`
- Probar: `packages/server/tests/validador-postproceso.test.ts`, `packages/server/tests/director.test.ts`, `packages/server/tests/prompt-extractor.test.ts`

**Interfaces:**
- Produce:
  - `ExtraccionEsquema.lugarDelProtagonista: string`, con `.default('')`. Vale `''` si no consta;
  - `fijarLugarFinal(db, turnoId: string, lugar: string): Promise<void>`;
  - `Turno.lugarFinal: string | null`;
  - `mismoLugar(a: string, b: string): boolean`, exportada de `engine/calendario.ts` o de un `engine/lugar.ts` nuevo; compara normalizando con `normalizar` de `validar-hechos.ts` y quitando artículos iniciales;
  - `EntradaDirector.escenaActual.lugarDelJugador: string | null`.

- [ ] **Paso 1: las pruebas que fallan**
  - **Post-proceso:** con una extracción simulada que trae `lugarDelProtagonista: 'Cocinas del palacio'`, el turno queda con `lugarFinal = 'Cocinas del palacio'`. Con `''`, queda `null`. Si `fijarLugarFinal` lanza, el resto del post-proceso sigue (prueba con un `db` que falla solo en ese UPDATE, como las pruebas existentes de fallos parciales).
  - **`mismoLugar`:** `mismoLugar('Cocinas del palacio', 'las cocinas del Palacio')` es true; `mismoLugar('Cocinas', 'Capilla alta')` es false.
  - **Mensaje del Director:** con `escenaActual.lugar = 'Pasillo'` y `lugarDelJugador = 'Cocinas del palacio'`, el mensaje volátil contiene «El protagonista está ahora en Cocinas del palacio, no en Pasillo». Si son el mismo lugar (`mismoLugar`) o `null`, no sale.
  - **Mensaje de la extracción:** contiene la instrucción de `lugarDelProtagonista`.

- [ ] **Paso 2: implementar**
  - **Esquema y prompt de la extracción.** Añade a `ExtraccionEsquema`, tras `siguientePasoDelHilo`:

    ```ts
    /** Dónde está el protagonista al ACABAR el pasaje: nombre corto, como un lugar de escena. '' si no consta. */
    lugarDelProtagonista: z.string().default(''),
    ```

    En el prompt de la extracción, junto a la instrucción de `estados`, añade:

    ```
    - En **lugarDelProtagonista**, el sitio donde está el protagonista al terminar el pasaje, con un nombre corto y concreto como los de una escena ("Cocinas del palacio", "Capilla alta"). Vacío si el pasaje no lo deja claro. Es un lugar, nunca una persona.
    ```

  - **Guardado.** En el post-proceso, después de los `estados` y en su propio try/catch con `console.error`: `if (extraccion.lugarDelProtagonista.trim()) await fijarLugarFinal(db, turnoId, extraccion.lugarDelProtagonista.trim())`. Rebobinar no necesita `registrarCambio`, porque el dato es del propio turno, como `fijarMemoria`.
  - **`precarga.ts`.** Al construir `escenaActual`, toma el último turno de la rama. Si pertenece a la escena abierta y tiene `lugarFinal`, ese es `lugarDelJugador`; si no, `null`.
  - **Prompt del Director.** En `mensajeVolatilDirector`, debajo de la línea `${e.titulo} — ${e.lugar}`, si `e.lugarDelJugador && !mismoLugar(e.lugarDelJugador, e.lugar)`:

    ```
    **El protagonista está ahora en ${e.lugarDelJugador}, no en ${e.lugar}.** Si se ha movido, corta en este turno: escena nueva en ese sitio, salto vacío y 'laPideElJugador'.
    ```

    `lugarDelJugador` va también en `CAMPOS_DE_TEXTO`, por si viaja en alguna respuesta.

- [ ] **Paso 3: comprobar.** `npx vitest run packages/server/tests/validador-postproceso.test.ts packages/server/tests/director.test.ts packages/server/tests/prompt-extractor.test.ts packages/server/tests/turno.test.ts`, y después `npm run typecheck` y `npm run gramatica` (la extracción tiene que seguir cabiendo).

- [ ] **Paso 4: commit.** `F7b: la extracción dice dónde acaba el protagonista; el Director lo ve`

---

### Tarea 5: las fechas de la partida

**Archivos:**
- Modificar: `packages/server/src/db/schema.sql` (tabla `fecha`)
- Crear: `packages/server/src/db/repos/fecha.ts`
- Modificar: `packages/server/src/db/repos/efecto.ts` (`fecha: ['id']`)
- Modificar: `packages/server/src/engine/postproceso.ts` (`ExtraccionEsquema.fechas`, validación, guardado)
- Modificar: `packages/server/src/engine/prompts/extractor.ts`
- Crear: `packages/server/tests/fecha.test.ts`

**Interfaces:**
- Consume: `minutoRelativo`, `CUANDO` y `FRANJAS` (Tarea 2); `registrarCambio`; `normalizar` (validar-hechos.ts); las marcas de F7 (`aliasAMarcas` → `marcasAIds` → `resolverMarcasEn`, que ya se aplican a toda la extracción).
- Produce:
  - la tabla `fecha (id text PK, historia_id text NOT NULL, turno_id text NOT NULL, titulo text NOT NULL, minuto integer NOT NULL, sin_hora boolean NOT NULL, quienes jsonb NOT NULL DEFAULT '[]', cita text NOT NULL, creado_en timestamptz NOT NULL DEFAULT now())`;
  - `interface FechaDePartida { id; historiaId; turnoId; titulo; minuto; sinHora; quienes: string[]; cita }`;
  - `guardarFecha(db, turnoId, f: Omit<FechaDePartida,'id'|'turnoId'>): Promise<FechaDePartida>`, que llama a `registrarCambio(db, turnoId, 'fecha', [id])` antes del INSERT;
  - `fechasDeLaRama(db, historiaId, turnoIds: string[]): Promise<FechaDePartida[]>`, que solo devuelve las de los turnos de la rama activa, ordenadas por minuto;
  - `validarFechas(propuestas, contexto: { prosa: string; entrada: string; idsValidos: Set<string> }): { aceptadas; descartes: string[] }`.

- [ ] **Paso 1: las pruebas que fallan,** en `fecha.test.ts`, con `crearDbDePrueba` y `migrar` como las demás pruebas de repositorio:
  - `guardarFecha` y después rebobinar el turno (con la función de rebobinado que usan las pruebas existentes de rebobinado, búscala con `grep -rn "rebobinar" packages/server/tests`) deja la tabla sin esa fecha;
  - `fechasDeLaRama` no devuelve una fecha nacida en otra rama;
  - **`validarFechas`:**
    - acepta una fecha cuya cita aparece literal (normalizada) en la prosa o en la entrada;
    - descarta una con la cita inventada o vacía, con el motivo en `descartes`;
    - descarta un título vacío;
    - quita de `quienes` los ids que no están en `idsValidos` (`__jugador__` sí es válido);
  - **post-proceso:**
    - con una extracción simulada que trae `{ titulo: 'Cena con la regente', cuando: 'manana', dias: 0, franja: 'noche', quienes: ['aurelia'], cita: '<un trozo literal de la prosa>' }`, se guarda una fecha con `minuto = minutoRelativo(...)` del reloj del turno;
    - si `guardarFecha` lanza, el turno sigue siendo válido.

- [ ] **Paso 2: implementar**
  - **Esquema de la extracción:**

    ```ts
    /** Citas, plazos y promesas con fecha que nacen en este pasaje. El motor calcula el día. */
    fechas: z
      .array(
        z.object({
          titulo: z.string(),
          cuando: z.enum(CUANDO as [Cuando, ...Cuando[]]),
          dias: z.number().int(),
          franja: z.enum(FRANJAS as [Franja, ...Franja[]]),
          quienes: z.array(z.string()),
          cita: z.string(),
        }),
      )
      .default([]),
    ```

  - **Prompt de la extracción:**

    ```
    - En **fechas**, solo las citas, plazos o promesas CON FECHA que se acuerdan o se anuncian en este pasaje ("mañana al amanecer en el patio", "tenéis tres días"). Nada que ya ocurrió ni planes sin fecha. 'cuando' es hoy, manana, pasado_manana o en_dias (y entonces 'dias' es cuántos; si no, 0). 'franja' es manana, mediodia, tarde, noche o sin_hora. 'quienes' son las marcas {p:...} de quienes están implicados, el protagonista incluido. 'cita' es el trozo literal del pasaje o de la entrada donde se dice. El título es corto y no lleva hora ni fecha.
    ```

  - **Post-proceso.** Después de `lugarDelProtagonista`, en su propio try/catch, para cada fecha aceptada por `validarFechas`: calcula `minutoRelativo(calendario, relojDelTurno, f.cuando, f.dias, f.franja)` y llama a `guardarFecha`. `relojDelTurno` es el minuto con el que acaba el turno (`turno.minuto`, el que ya usa el post-proceso para el reloj; búscalo en el archivo). Los descartes se registran como los de `validarHechos`.
  - **Rebobinar.** Añade `fecha: ['id']` a `CLAVES_POR_TABLA`.

- [ ] **Paso 3: comprobar.** `npx vitest run packages/server/tests/fecha.test.ts packages/server/tests/validador-postproceso.test.ts packages/server/tests/prompt-extractor.test.ts`, y después `npm run typecheck` y `npm run gramatica`.

- [ ] **Paso 4: commit.** `F7b: las fechas que nacen jugando, con cita y rebobinables`

---

### Tarea 6: el Director conoce las fechas

**Archivos:**
- Modificar: `packages/shared/src/types/director.ts` (`EntradaDirector.fechas`)
- Modificar: `packages/server/src/engine/precarga.ts`
- Modificar: `packages/server/src/engine/prompts/director.ts` (sección y bloque fijo)
- Crear: en `engine/calendario.ts`, `fechasParaDirector(...)`
- Probar: `packages/server/tests/calendario.test.ts`, `packages/server/tests/director.test.ts`

**Interfaces:**
- Consume: `Mundo.fechas` (Tarea 3), `fechasDeLaRama` (Tarea 5), `describirCuando`, `minutoDeIso`.
- Produce:
  - `EntradaDirector.fechas: { titulo: string; cuando: string; origen: 'mundo' | 'partida'; secreta: boolean }[]`, con `cuando` ya en palabras;
  - `fechasParaDirector(calendario, ahora, delMundo: FechaDelMundo[], deLaPartida: FechaDePartida[]): EntradaDirector['fechas']`.

**La regla de la ventana:**
- Una fecha pública del mundo o de la partida entra si su minuto está entre `ahora - 24 h` y `ahora + 7 días`.
- Una fecha secreta del mundo entra solo si cae hoy (`diasEntre === 0`) o ya pasó hace menos de 24 h.
- Se ordenan por minuto, con un máximo de 8.

- [ ] **Paso 1: las pruebas que fallan**
  - `fechasParaDirector`:
    - una pública a 3 días entra («dentro de 3 días (…)») y una a 10 días no;
    - una secreta a 2 días no entra, y el mismo día sí, con `secreta: true`;
    - una de la partida de ayer entra («ayer»).
  - Mensaje del Director:
    - con fechas, contiene la sección «## Fechas» con una línea por fecha;
    - sin fechas, no sale la sección.

- [ ] **Paso 2: implementar.** En `precarga.ts`, rellena `fechas` con `fechasParaDirector`, a partir de `mundo.fechas` y `fechasDeLaRama(db, historiaId, ids de la rama)`. En `mensajeVolatilDirector`, después de «## Esta escena»:

```ts
const fechas = entrada.fechas.length
  ? '## Fechas\n\n' +
    entrada.fechas
      .map((f) => `- ${f.titulo}: ${f.cuando}${f.secreta ? ' (el protagonista no lo sabe)' : ''}`)
      .join('\n') + '\n\n'
  : '';
```

En el bloque fijo del Director (el texto de reglas, junto a «# El ritmo»), añade:

```
# Las fechas

Si una fecha cae hoy, haz que ocurra: el evento empieza, la cita llega, el plazo vence. Si el protagonista falta a una cita o deja vencer un plazo, el mundo responde (alguien le espera, se enfada, sigue sin él). Una fecha que el protagonista no sabe solo la ves el día que ocurre: llega como noticia o como suceso, nunca como algo que él ya esperaba. Usa las fechas próximas para medir el ritmo: si mañana hay algo importante, la noche de hoy puede cerrarse antes.
```

Como el bloque fijo cambia, el caché del Director se reescribe una vez, y eso es esperado.

- [ ] **Paso 3: comprobar.** `npx vitest run packages/server/tests/calendario.test.ts packages/server/tests/director.test.ts packages/server/tests/motor.test.ts packages/server/tests/turno.test.ts` y `npm run typecheck`.

- [ ] **Paso 4: commit.** `F7b: el Director recibe las fechas cercanas y las hace ocurrir`

---

### Tarea 7: la cabecera y la pestaña

**Archivos:**
- Modificar: `packages/shared/src/types/api.ts` (`HistoriaCompleta.cabeceras` y `calendario`; se quita `horas`)
- Modificar: `packages/server/src/servicios/historia.ts`
- Modificar: `packages/server/src/engine/conocidos.ts` (`avisos` y `falta` en `CAMPOS_DE_TEXTO`, si no están)
- Modificar: `packages/web/src/componentes/Lector.tsx` y `packages/web/src/componentes/PanelEscena.tsx`
- Crear: `packages/web/src/componentes/Calendario.tsx`
- Modificar: `packages/web/src/estilos.css`
- Probar: `packages/server/tests/api.test.ts` (o el archivo donde se prueba `GET /api/historias/:id`)

**Interfaces:**
- Produce:
  - `HistoriaCompleta.cabeceras: Record<string, { momento: string; lugar: string; avisos: string[] }>`;
  - `HistoriaCompleta.calendario: { id: string; titulo: string; cuando: string; origen: 'mundo' | 'partida'; pasada: boolean }[]`.

**Las reglas de la cabecera** (en `servicios/historia.ts`):
- **`momento`:** `formatearMomento(calendario, inicio, '')`, sin clima, donde `inicio` es el minuto en que EMPIEZA el pasaje: el `minuto` del turno anterior, o el `minutoInicio` de su escena si es el primero.
- **`lugar`:**
  - si el turno abre escena (`escenaId` distinto del anterior), el `lugar` de su escena;
  - si no, el `lugarFinal` del turno anterior cuando existe y no es `mismoLugar` que el de la escena;
  - en otro caso, el de la escena.
- **`avisos`:** solo en el turno que abre escena o en el primero de un día nuevo, para no repetirlos en cada pasaje. Llevan las fechas conocidas (públicas del mundo y todas las de la partida) que caen ese día o el siguiente respecto a `inicio`, con un máximo de 2: «Hoy: …» o «Mañana: …».
- **`calendario`:** las fechas conocidas, públicas del mundo y de la partida de la rama, con `cuando = describirCuando(calendario, relojActual, minuto, sinHora)` y `pasada = minuto < relojActual`. Las secretas del mundo no salen nunca.

- [ ] **Paso 1: las pruebas que fallan** (API)
  - `cabeceras`:
    - con dos turnos en la misma escena, el segundo lleva el `momento` del minuto en que acabó el primero;
    - si el primero tiene `lugarFinal = 'Cocinas'` y la escena es «Pasillo», el segundo lleva `lugar: 'Cocinas'`.
  - `calendario`:
    - con una fecha secreta del mundo, no aparece ni en `calendario` ni en `avisos`;
    - una fecha pública que cae mañana sale como aviso «Mañana: …» en el turno que abre escena.
  - Velado: el título de una fecha de la partida que nombra a un personaje no presentado llega velado (epíteto), con la prueba de velado que ya usa `api.test.ts` desde F7.

- [ ] **Paso 2: implementar el servidor.** Construye `cabeceras` y `calendario` con las reglas de arriba. Quita `horas` de la respuesta y del tipo, y deja `momentos` para la marca de escena.

- [ ] **Paso 3: implementar la web.** En `Lector.tsx`, cambia el bloque de la marca y de la hora:
  - si `cambia`, pinta `MarcaDeEscena` como hoy, y debajo, si hay, los `avisos`;
  - si no, pinta `<p className="hora-pasaje">{cabecera.momento} · {cabecera.lugar}</p>` (sin el «·» si no hay lugar), y los `avisos` en otra línea `<p className="aviso-fecha">`, si los hay.

  En `PanelEscena.tsx`, añade la pestaña `'calendario'` al tipo `Pestana` y a la lista, después de `'hilos'`. `Calendario.tsx` pinta dos listas, «Próximas» y «Pasadas», con `titulo` y `cuando`, y un «Nada en el calendario todavía.» si está vacía. Los estilos siguen los de `.hora-pasaje`: pequeño, color secundario. El aviso, en cursiva.

- [ ] **Paso 4: comprobar.**
  - `npx vitest run packages/server/tests/api.test.ts` y `npm run typecheck`.
  - Mira la interfaz con un servidor propio y clave temporal (CLAUDE.md), SOLO si el del autor no está en marcha. Si lo está, no arranques nada: la Tarea 8 lo comprueba por la API.

- [ ] **Paso 5: commit.** `F7b: la línea de cada pasaje con fecha, hora y lugar; la pestaña del calendario`

---

### Tarea 8: partida real y cierre

- [ ] **Paso 1:** `npm run gramatica`; los dos esquemas tienen que caber.
- [ ] **Paso 2:** la suite completa, una vez: `npx vitest run`.
- [ ] **Paso 3: partida real.** Hazla en *La séptima invocación*, en proceso, sobre una base en memoria. Usa el script de turnos del scratchpad (`partida2.mts` de F7, con `MUNDO` y `ACCIONES`). Unos 10 turnos que:
  - cambien de sitio sin que el Director lo pida (bajar a las cocinas);
  - acuerden una cita con fecha («mañana por la tarde en el patio»);
  - y avancen hasta el día de la audiencia (2.º día, 11:00), o de la cita.

  Comprueba y apunta:
  - en cada turno, la `cabecera` de `GET /api/historias/:id` (momento y lugar) frente a la prosa: ¿sigue al protagonista?;
  - que la cita se guarda con el minuto que toca y sale en `calendario` y en `avisos`;
  - que el día de la cita o de la audiencia el Director la hace ocurrir (mira `decisionDirector.notaParaNarrador` y la prosa);
  - que la fecha secreta `marea-pueblo` no aparece en ninguna respuesta antes de su día;
  - 0 fugas de nombre (las comprobaciones de F7 del script).
- [ ] **Paso 4: DECISIONES.** Escribe la sección F7b en `docs/DECISIONES-DE-LA-NOCHE.md`: qué entra, las decisiones tomadas, las cifras de la partida y lo que queda.
- [ ] **Paso 5:** unir a `master` con fast-forward, subir a `origin` y avisar al autor.
