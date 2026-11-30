# La puerta con juez — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Que la puerta de salida pueda cortar de verdad. Un juez barato decide, en cada frase que el léxico marca por R1, si el Narrador *ejecuta lo pedido* o *decide algo nuevo* por el protagonista. Si un corte deja el pasaje corto, se pide una continuación. Después, el corte se activa en producción.

**Architecture:**
- **El juez** (`engine/puerta/juez.ts`): una llamada JSON con el modelo rápido (`modelo: 'rapido'`, Haiku), paso nuevo `'puerta'`. Solo ve las frases que ya rechazó R1 por léxico; R2 (nombres) no pasa por él.
- **`PuertaDeSalida`** pasa a ser asíncrona (`añadir` y `cerrar` devuelven `Promise`) y recibe el juez como tercer argumento opcional. Sin juez, se porta como hoy.
- **La continuación** (`narrarContinuacion` en `engine/narrador.ts`): el mismo prompt del Narrador, con el texto ya soltado y una orden de no decidir por el protagonista. Pasa por una puerta nueva que hereda el estado, con un solo intento.

**Tech Stack:** TypeScript, Zod, Vitest, PGlite. Proveedor simulado en las pruebas.

**Spec:**
- `docs/designs/umbral-e2-tu-personaje-es-tuyo.md`: §13, G9, Open Questions «Plan B».
- Decisiones del autor del 2026-11-30, que mandan sobre el diseño:
  1. **juez barato** solo en las frases marcadas;
  2. **negaciones**: cuentan solo si contradicen lo que escribió el jugador o responden por él a una pregunta directa;
  3. **pasaje corto** (< 120 palabras) tras el corte: continuación en una segunda llamada al Narrador, que pasa otra vez por la puerta, con un intento;
  4. después, activar el corte.

## Global Constraints

- Todo el texto, los prompts, los comentarios y los commits van en español. Los commits terminan con `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- **El modelo dice QUÉ, el motor calcula CUÁNTO:** el juez solo absuelve o confirma un rechazo que ya hizo el léxico. Nunca crea un rechazo.
- **Si el juez falla, la frase pasa** (no se corta) y se anota `juez: 'fallo'`. El turno nunca cae por la puerta.
- **Cada llamada al modelo lleva su paso:** el juez usa `etiqueta.paso = 'puerta'`. El paso nuevo va en `PASOS_LLAMADA` (`llm/provider.ts`) y en el CHECK de `llamada_modelo` (`db/schema.sql`); `tests/llamada.test.ts` lo comprueba.
- **Campos que rellena un modelo: obligatorios** en el esquema Zod.
- **Una sola versión del texto:** lo que se muestra, se guarda, lee el extractor y vuelve al prompt es lo soltado (pasaje recortado más continuación).
- `turno.puerta` nunca viaja al jugador.
- `M_PALABRAS = 120`.
- Comandos desde la raíz: `npm run typecheck`, `npx vitest run <ruta>`. **No lanzar la suite completa** en las tareas: la lanza el controlador una vez al final.
- Ediciones directas; no usar scripts que conviertan `\n` dentro de cadenas JS en saltos de línea reales.

---

### Task 1: El juez y el paso `'puerta'`

**Files:**
- Create: `packages/server/src/engine/puerta/juez.ts`
- Create: `packages/server/src/engine/prompts/juez-puerta.ts`
- Modify: `packages/server/src/llm/provider.ts:28-30` (`PASOS_LLAMADA`)
- Modify: `packages/server/src/db/schema.sql` (el CHECK `llamada_modelo_paso_check`, hacia la línea 413)
- Modify: `packages/server/src/llm/simulado.ts` (la opción `alJuzgarPuerta` y el caso `paso === 'puerta'`, junto a `alArbitrar`)
- Test: `packages/server/tests/juez-puerta.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export interface CasoJuez { entrada: string; acto: string | null; frase: string; contexto: string; motivo: string }
  export type VeredictoJuez = 'decide' | 'ejecuta';
  export type JuezPuerta = (caso: CasoJuez) => Promise<VeredictoJuez | null>; // null = el juez falló
  export function crearJuez(proveedor: ProveedorModelo, etiqueta: EtiquetaLlamada): JuezPuerta;
  export const JuezEsquema: z.ZodObject<...>; // { razon: string, veredicto: 'ejecuta' | 'decide' }
  ```
- En `OpcionesSimulado`: `alJuzgarPuerta?: (opciones: OpcionesJson<unknown>) => unknown;`. Por defecto `{ razon: '', veredicto: 'decide' }`, para que las pruebas de corte que ya existen sigan cortando igual.

- [ ] **Step 1: Escribir las pruebas que fallan**

```ts
// packages/server/tests/juez-puerta.test.ts
import { describe, expect, it } from 'vitest';
import { crearJuez, JuezEsquema, type CasoJuez } from '../src/engine/puerta/juez.js';
import { SISTEMA_JUEZ_PUERTA, mensajeJuezPuerta } from '../src/engine/prompts/juez-puerta.js';
import { ProveedorSimulado } from '../src/llm/simulado.js';
import { PASOS_LLAMADA, type ProveedorModelo } from '../src/llm/provider.js';

const CASO: CasoJuez = {
  entrada: 'Le pregunto al exmilitar qué esconde en la mochila.',
  acto: null,
  frase: '—Entonces me voy —dices, y te levantas.',
  contexto: 'El exmilitar te mira.\n\n—Nada que te importe —dice.',
  motivo: 'decide por el protagonista: «levantas»',
};

describe('el juez de la puerta', () => {
  it('pide el modelo rápido, con el paso puerta, y devuelve el veredicto', async () => {
    let vistas: any = null;
    const p = new ProveedorSimulado({ alJuzgarPuerta: (o) => { vistas = o; return { razon: 'se levanta sin que lo pidiera', veredicto: 'decide' }; } });
    expect(await crearJuez(p, { paso: 'puerta', historiaId: 'h', turnoId: 't' })(CASO)).toBe('decide');
    expect(vistas.modelo).toBe('rapido');
    expect(vistas.etiqueta.paso).toBe('puerta');
    expect(vistas.usuario).toContain(CASO.entrada);
    expect(vistas.usuario).toContain(CASO.frase);
    expect(vistas.usuario).toContain('Nada que te importe');
  });

  it('«ejecuta» absuelve', async () => {
    const p = new ProveedorSimulado({ alJuzgarPuerta: () => ({ razon: 'es lo que pidió', veredicto: 'ejecuta' }) });
    expect(await crearJuez(p, { paso: 'puerta' })(CASO)).toBe('ejecuta');
  });

  it('si el modelo falla, devuelve null y no lanza', async () => {
    const roto = { nombre: 'roto', esReal: true, generarJson: async () => { throw new Error('caído'); }, generarStream: async function* () {} } as unknown as ProveedorModelo;
    expect(await crearJuez(roto, { paso: 'puerta' })(CASO)).toBeNull();
  });

  it('el esquema pide la razón y el veredicto, los dos obligatorios', () => {
    expect(JuezEsquema.safeParse({ veredicto: 'decide' }).success).toBe(false);
    expect(JuezEsquema.safeParse({ razon: 'x', veredicto: 'otro' }).success).toBe(false);
  });

  it('el prompt lleva la regla de las negaciones y la de ejecutar lo pedido', () => {
    const t = SISTEMA_JUEZ_PUERTA.replace(/\s+/g, ' ');
    expect(t).toContain('Una negación («no contestas», «no te mueves») solo es decidir');
    expect(t).toContain('si contradice lo que escribió el jugador');
    expect(t).toContain('o si responde por él a una pregunta directa');
    expect(t).toContain('aunque use otro verbo');
    expect(mensajeJuezPuerta({ ...CASO, acto: 'le echo arena' })).toContain('le echo arena');
  });

  it('puerta es un paso de llamada', () => {
    expect(PASOS_LLAMADA).toContain('puerta');
  });
});
```

- [ ] **Step 2: Comprobar que fallan.** Run: `npx vitest run packages/server/tests/juez-puerta.test.ts`. Expected: FAIL, el módulo no existe.

- [ ] **Step 3: El prompt**

```ts
// packages/server/src/engine/prompts/juez-puerta.ts
/**
 * El prompt del juez de la puerta de salida. Solo ve frases que el léxico ya
 * marcó por R1; su trabajo es separar «ejecuta lo pedido» de «decide algo nuevo».
 */
import type { CasoJuez } from '../puerta/juez.js';

export const SISTEMA_JUEZ_PUERTA = `Eres el juez de la puerta de salida de una novela interactiva en segunda persona. El jugador escribe lo que hace su personaje («el protagonista»); el Narrador lo cuenta. El Narrador no puede decidir por el protagonista: ni palabras, ni actos, ni decisiones que el jugador no escribió.

Te llega una frase del Narrador que un filtro por palabras ha marcado. Decide:

- «ejecuta»: la frase cuenta lo que el jugador pidió, aunque use otro verbo, lo detalle o lo parta en gestos (pidió «me levanto» y la frase dice «te pones de pie»; pidió «intento abrir la puerta» y dice «agarras el tirador»). También el acto de la tirada, si lo hay, y lo que el jugador dijo contado en estilo indirecto («le dices que…» cuando él escribió eso mismo). También lo involuntario: sensaciones, reflejos, lo que el cuerpo hace solo.
- «decide»: la frase hace que el protagonista diga, haga o decida algo nuevo que el jugador no escribió ni se sigue sin elección de lo que escribió (pidió preguntar y la frase dice «—Entonces me voy —dices, y te levantas»).

Una negación («no contestas», «no te mueves») solo es decidir si contradice lo que escribió el jugador, o si responde por él a una pregunta directa que le acaban de hacer (le preguntan y la frase dice «no contestas»). Quedarse quieto o callado mientras otros actúan, sin pregunta directa, es «ejecuta».

En la duda, «ejecuta»: cortar quita prosa al lector. Primero escribe la razón en una frase; después, el veredicto.`;

export function mensajeJuezPuerta(c: CasoJuez): string {
  return [
    '# Lo que escribió el jugador',
    c.entrada.trim() || '(nada: es la escena de apertura)',
    c.acto ? `\n# El acto de su tirada\n${c.acto}` : '',
    '\n# Lo anterior del pasaje',
    c.contexto.trim() || '(nada)',
    '\n# La frase marcada',
    c.frase,
    `\n(El filtro la marcó por: ${c.motivo})`,
  ].filter(Boolean).join('\n');
}
```

- [ ] **Step 4: El juez**

```ts
// packages/server/src/engine/puerta/juez.ts
/**
 * El juez de la puerta (pendientes de E2, decisión del autor). Una llamada barata
 * (modelo rápido, paso 'puerta') solo en las frases que R1 rechazó por léxico.
 * Absuelve o confirma; nunca crea un rechazo. Si falla, devuelve null y la frase pasa.
 */
import { z } from 'zod';
import type { EtiquetaLlamada, ProveedorModelo } from '../../llm/provider.js';
import { SISTEMA_JUEZ_PUERTA, mensajeJuezPuerta } from '../prompts/juez-puerta.js';

export interface CasoJuez {
  entrada: string;
  acto: string | null;
  frase: string;
  /** Lo anterior del pasaje (unos 800 caracteres), para ver si hubo una pregunta directa. */
  contexto: string;
  motivo: string;
}

export type VeredictoJuez = 'decide' | 'ejecuta';
export type JuezPuerta = (caso: CasoJuez) => Promise<VeredictoJuez | null>;

export const JuezEsquema = z.object({
  razon: z.string(),
  veredicto: z.enum(['ejecuta', 'decide']),
});

export function crearJuez(proveedor: ProveedorModelo, etiqueta: EtiquetaLlamada): JuezPuerta {
  return async (caso) => {
    try {
      const { valor } = await proveedor.generarJson({
        sistema: SISTEMA_JUEZ_PUERTA,
        usuario: mensajeJuezPuerta(caso),
        esquema: JuezEsquema,
        modelo: 'rapido',
        maxTokens: 300,
        etiqueta: { ...etiqueta, paso: 'puerta' },
      });
      return valor.veredicto;
    } catch (error) {
      console.error('  [puerta] el juez falló; la frase pasa —', error instanceof Error ? error.message : error);
      return null;
    }
  };
}
```

- [ ] **Step 5: El paso.**
  - En `llm/provider.ts`, añadir `'puerta'` a `PASOS_LLAMADA`, antes de `'otro'`.
  - En `db/schema.sql`, añadir `'puerta'` a la lista del `CHECK (paso IN (...))` de `llamada_modelo_paso_check`, antes de `'otro'`, y `F11+: 'puerta'` al comentario de encima.
  - En `llm/simulado.ts`:
    - añadir a `OpcionesSimulado` la opción `alJuzgarPuerta?: (opciones: OpcionesJson<unknown>) => unknown;`, con un comentario «El juez de la puerta: por defecto confirma el rechazo ('decide'), como la puerta sin juez»;
    - añadir, junto al caso de `'arbitro'`, el mismo patrón para `opciones.etiqueta?.paso === 'puerta'`, con el valor por defecto `{ razon: '', veredicto: 'decide' }`.
  - Si `llm/demo.ts` responde por paso, que responda `'ejecuta'` a `'puerta'`, para que el modo demo no corte. Si hereda de `ProveedorSimulado` sin más, no se toca.

- [ ] **Step 6: Comprobar que pasan.** Run: `npx vitest run packages/server/tests/juez-puerta.test.ts packages/server/tests/llamada.test.ts` y `npm run typecheck`. Expected: PASS.

- [ ] **Step 7: Commit.** `git add` de los archivos tocados. Mensaje: `Puerta: el juez barato y el paso «puerta»`.

---

### Task 2: La puerta asíncrona, con juez

**Files:**
- Modify: `packages/server/src/engine/puerta/puerta.ts`
- Modify: `packages/server/src/engine/turno.ts:300-338` (el `await` en `añadir` y `cerrar`, y el juez)
- Modify: `packages/server/eval/puerta/medir.ts:54-75` (los rechazos absueltos no cuentan)
- Test: `packages/server/tests/puerta.test.ts`, `packages/server/tests/puerta-turno.test.ts`

**Interfaces:**
- Consumes: `JuezPuerta` y `crearJuez` (Task 1).
- Produces:
  - `new PuertaDeSalida(modo, estado, juez?: JuezPuerta)`;
  - `añadir(texto): Promise<SalidaPuerta>` y `cerrar(): Promise<SalidaPuerta>`;
  - `CortePuerta` gana `juez: 'decide' | 'ejecuta' | 'fallo' | null`, que vale `null` si no hubo juez o la regla es R2;
  - `RegistroPuerta.corte` es el primer rechazo **que cuenta**: `juez` en `null` o en `'decide'`. Los absueltos (`'ejecuta'`) y los fallos (`'fallo'`) siguen en `rechazos`, para medir, pero no cortan.
  - `opciones.juezPuerta?: JuezPuerta | null` en `jugarTurno`. Sin la opción, el turno crea `crearJuez(proveedor, { paso: 'puerta', historiaId, turnoId })`. Con `null`, va sin juez.
  - El método `paraContinuar(): PuertaDeSalida` devuelve una puerta nueva del mismo modo y con el mismo juez. Su estado es el actual: `confirmadas`, `resultadoContado` y lo demás. Lo usa la Task 3.

Comportamiento:
- **En corte:** al rechazar R1 una frase, se espera al juez antes de seguir. Con `'ejecuta'` o `null` (fallo), la frase se acepta y se suelta, el estado avanza como si hubiera pasado y el rechazo se anota con su `juez`. Con `'decide'`, se corta como hoy. R2 corta siempre, sin juez.
- **En medida:** el texto se suelta al instante, como hoy. Cada juicio se lanza sin esperar y se guarda la promesa; `cerrar()` las espera todas antes de devolver. Así el registro lleva el `juez` de cada rechazo sin añadir latencia.
- **El contexto del caso:** `todo.slice(Math.max(0, f.inicio - 800), f.inicio)`, con `entrada` y `acto` del estado inicial de la puerta.

- [ ] **Step 1: Pruebas que fallan, en `puerta.test.ts`** (un `describe('el juez', …)` nuevo):

```ts
const juezQue = (v: 'decide' | 'ejecuta' | null) => { const vistos: CasoJuez[] = []; const j: JuezPuerta = async (c) => { vistos.push(c); return v; }; return { j, vistos }; };

it('corte: el juez absuelve una frase marcada por R1 y el texto sigue', async () => {
  const { j, vistos } = juezQue('ejecuta');
  const p = new PuertaDeSalida('corte', estado({ entrada: 'Miro la sala.' }), j);
  const a = await p.añadir('Te levantas despacio. La sala está fría.\n');
  const b = await p.cerrar();
  expect(a.cortar || b.cortar).toBe(false);
  expect(p.textoSoltado).toContain('La sala está fría.');
  const r = p.registro(p.textoRecibido);
  expect(r.corte).toBeNull();
  expect(r.rechazos[0]!.juez).toBe('ejecuta');
  expect(vistos[0]!.frase).toContain('Te levantas');
  expect(vistos[0]!.entrada).toBe('Miro la sala.');
});

it('corte: el juez confirma y se corta antes de la frase', async () => {
  const { j } = juezQue('decide');
  const p = new PuertaDeSalida('corte', estado({ entrada: 'Le pregunto qué esconde.' }), j);
  const a = await p.añadir('Él no contesta. Te levantas y te vas.\n');
  expect(a.cortar).toBe(true);
  expect(p.textoSoltado).toBe('Él no contesta.');
  expect(p.registro(p.textoRecibido).corte!.juez).toBe('decide');
});

it('corte: si el juez falla, la frase pasa y se anota «fallo»', async () => {
  const { j } = juezQue(null);
  const p = new PuertaDeSalida('corte', estado(), j);
  await p.añadir('Te levantas despacio.\n');
  const c = await p.cerrar();
  expect(c.cortar).toBe(false);
  const r = p.registro(p.textoRecibido);
  expect([r.corte, r.rechazos[0]!.juez]).toEqual([null, 'fallo']);
});

it('medida: suelta todo al instante y el registro lleva el veredicto tras cerrar', async () => {
  const { j } = juezQue('ejecuta');
  const p = new PuertaDeSalida('medida', estado(), j);
  const a = await p.añadir('Te levantas despacio. Llueve.\n');
  expect(a.soltar).toBe('Te levantas despacio. Llueve.\n');
  await p.cerrar();
  const r = p.registro(p.textoRecibido);
  expect(r.rechazos[0]!.juez).toBe('ejecuta');
  expect(r.corte).toBeNull();
});

it('R2 no pasa por el juez', async () => {
  const { j, vistos } = juezQue('ejecuta');
  // Usar aquí la misma frase y estado de la prueba de R2 que ya existe en este archivo (un nombre no presentado).
  // Comprobar que corta y que vistos.length === 0.
});

it('sin juez se porta como antes', async () => {
  const p = new PuertaDeSalida('corte', estado({ entrada: 'Le pregunto qué esconde.' }));
  expect((await p.añadir('Él no contesta. Te levantas y te vas.\n')).cortar).toBe(true);
  expect(p.registro(p.textoRecibido).corte!.juez).toBeNull();
});
```

Notas para la prueba de R2: en `puerta.test.ts` ya hay pruebas de R2 con `estado({...})` y un nombre no presentado. Hay que copiar ese montaje en `'R2 no pasa por el juez'`, cambiando solo el juez. `estado()` es el ayudante que ya existe en el archivo.

En el mismo paso, las 14 llamadas que ya existen a `añadir(`/`cerrar()` en `puerta.test.ts` (y la de la línea 297 de `puerta-turno.test.ts`) pasan a `await`, con su `it` marcado `async`. No cambia ninguna expectativa.

- [ ] **Step 2: Comprobar que fallan.** Run: `npx vitest run packages/server/tests/puerta.test.ts`. Expected: las nuevas FAIL.

- [ ] **Step 3: Implementar en `puerta.ts`:**
  - el import de `JuezPuerta`;
  - el campo privado `juez?: JuezPuerta`, como tercer argumento del constructor;
  - `pendientes: Promise<void>[]`;
  - `añadir` y `cerrar` son `async`;
  - `juzgar(f)` es `async` y devuelve `Promise<boolean>`:
    - en corte, tras un rechazo R1 con juez, `const v = await this.juez(caso)`;
    - `juez = v ?? 'fallo'`;
    - si es `'ejecuta'` o `'fallo'`, se avanza el estado con `avanzarEstado(antes, { ...r, ok: true })` (comprobar en `validar-pasaje.ts` qué espera `avanzarEstado`: usar los `confirmadas` y `resultadoContado` que trae `r`) y se devuelve `true`;
    - en medida, `this.pendientes.push(this.juez(caso).then((v) => { rechazo.juez = v ?? 'fallo'; }))` y el resto como hoy;
    - `cerrar()` hace `await Promise.all(this.pendientes)` al principio;
  - `soltarLoAceptado` es `async` y hace `await this.juzgar(f)`;
  - `registro().corte = this.rechazos.find((r) => r.juez === null || r.juez === 'decide') ?? null`;
  - `paraContinuar()` devuelve `new PuertaDeSalida(this.modo, { ...this.estado }, this.juez)`;
  - el comentario de cabecera del archivo explica el juez y su política ante un fallo.

- [ ] **Step 4: El turno (`turno.ts`).**
  - Añadir `juezPuerta?: JuezPuerta | null` a las opciones, con su comentario.
  - Al crear la puerta, pasar `opciones.juezPuerta === undefined ? crearJuez(proveedor, { paso: 'puerta', historiaId, turnoId }) : (opciones.juezPuerta ?? undefined)`.
  - `const { soltar, cortar } = await puerta.añadir(...)` y `const cierre = await puerta.cerrar()`.
  - En `puerta-turno.test.ts`, el ayudante `jugar` pasa `juezPuerta: null` salvo que la prueba diga otra cosa, para que las expectativas de hoy no cambien.
  - Añadir dos pruebas con el juez simulado (`alJuzgarPuerta`): una en corte que absuelve, donde el pasaje sale entero, y otra que confirma, donde corta como hoy.

- [ ] **Step 5: `medir.ts`.** `tieneRechazos` y el recuento por regla solo cuentan los rechazos con `juez !== 'ejecuta'`. Añadir al informe la línea «Absueltas por el juez: N». Si hay prueba de `medir` (`tests/` con `medirMundos`), añadirle un caso con un rechazo absuelto.

- [ ] **Step 6: Comprobar.** Run: `npx vitest run packages/server/tests/puerta.test.ts packages/server/tests/puerta-turno.test.ts packages/server/tests/juez-puerta.test.ts` y `npm run typecheck`. Expected: PASS. Además, `grep -rn "\.añadir(\|\.cerrar()" packages/server/src packages/server/eval` para que no quede ningún llamador sin `await` de la puerta.

- [ ] **Step 7: Commit.** Mensaje: `Puerta: asíncrona, con el juez en las frases de R1`.

---

### Task 3: La continuación cuando el pasaje queda corto

**Files:**
- Modify: `packages/server/src/engine/narrador.ts` (`narrarContinuacion`, junto a `narrar`, hacia la línea 248)
- Modify: `packages/server/src/engine/turno.ts` (tras `const cierre = await puerta.cerrar()`)
- Modify: `packages/server/src/engine/puerta/puerta.ts` (`RegistroPuerta.continuacion`)
- Test: `packages/server/tests/puerta-turno.test.ts`

**Interfaces:**
- Consumes: `PuertaDeSalida.paraContinuar()` (Task 2), `narrar`, `mensajeVolatilNarrador`, `bloqueEstableNarrador`, `SISTEMA_NARRADOR` (ya existen en `narrador.ts`).
- Produces:
  - `export const M_PALABRAS = 120;` en `puerta.ts`. `eval/puerta/medir.ts` pasa a importarlo de ahí en vez de definirlo.
  - `export async function* narrarContinuacion(proveedor, contexto: ContextoNarracion, yaEscrito: string, etiqueta: EtiquetaLlamada): AsyncIterable<FragmentoNarracion>`.
  - `RegistroPuerta.continuacion: { palabras: number; cortada: boolean } | null`.

Comportamiento en `turno.ts`, tras cerrar la primera puerta:
- **Cuándo se pide:** solo si `puerta.fueCortado`, el texto soltado tiene menos de `M_PALABRAS` palabras y el stream no se cortó por una excepción. No se pide si el turno ya va sin puerta, por un error de esta.
- **Cómo se pide:** con `narrarContinuacion(proveedor, contexto, puerta.textoSoltado, { paso: 'narrador', historiaId, turnoId })`. Cada fragmento de texto pasa por `const p2 = puerta.paraContinuar()`.
- **Qué recibe el jugador:** antes del primer fragmento, se emite `{ tipo: 'fragmento', texto: '\n\n' }` si lo soltado no acaba en salto de línea. Luego se sueltan los fragmentos, con el mismo `break` si `p2` corta, y al final `await p2.cerrar()`. **Un solo intento:** si `p2` corta, se queda así.
- **Lo que se guarda:** `prosa = puerta.textoSoltado + separador + p2.textoSoltado`. `lineaMotor` mira `p2.resultadoContado || puerta.resultadoContado`. Las presentaciones confirmadas son las de `p2.confirmadas`, que ya incluye las de la primera puerta.
- **El coste:** el uso de la continuación se suma a `usoNarrador`, campo a campo (`entrada`, `salida`, `cacheados`, `escrituraCache`). Si la continuación no llega a su `fin`, se estima como en la primera.
- **El registro:** `continuacion = { palabras: palabras de p2.textoSoltado, cortada: p2.fueCortado }`, y el resto como hoy.
- **Si la continuación falla** (excepción del proveedor): se registra en el log, la prosa se queda con lo de la primera puerta y el turno sigue.

El mensaje de la continuación es `mensajeVolatilNarrador(contexto)` más este bloque:

```
# Lo que ya está escrito de este pasaje

<yaEscrito>

# Sigue

Continúa el pasaje justo desde ahí, en un párrafo nuevo, sin repetir nada de lo escrito. No decidas por el protagonista: ni palabras, ni actos, ni decisiones que el jugador no escribió. Cuenta lo que hacen los demás y el mundo, y termina en un momento en que le toque al jugador.
```

- [ ] **Step 1: Pruebas que fallan, en `puerta-turno.test.ts`.** Usar el ayudante `jugar` de ese archivo, ampliado para encolar un segundo stream del Narrador en el simulado; mirar cómo encola hoy la prosa (`encolarStream` o equivalente) y repetirlo.
  - **corte corto con juez que confirma:**
    - prosa 1 = `'El exmilitar te mira. Te levantas y te vas.'`;
    - continuación = `'El exmilitar se encoge de hombros y vuelve a su mochila. La sala se queda en silencio.'`;
    - se espera una prosa guardada igual a `'El exmilitar te mira.\n\nEl exmilitar se encoge de hombros y vuelve a su mochila. La sala se queda en silencio.'`;
    - `turno.puerta.continuacion` igual a `{ palabras: 17, cortada: false }`;
    - dos llamadas `narrador` en `llamada_modelo`;
    - el segundo mensaje del Narrador contiene `'# Lo que ya está escrito de este pasaje'` y `'El exmilitar te mira.'`.
  - **corte largo:** sin continuación. Con una primera frase de 130 palabras antes del rechazo, una sola llamada `narrador` y `continuacion: null`.
  - **la continuación también corta:**
    - continuación = `'Él calla. Te levantas otra vez.'`, con el juez que confirma;
    - prosa = `'El exmilitar te mira.\n\nÉl calla.'`;
    - `continuacion.cortada` igual a `true`;
    - no hay tercera llamada.
  - **medida:** nunca pide continuación.

- [ ] **Step 2: Comprobar que fallan.** Run: `npx vitest run packages/server/tests/puerta-turno.test.ts`.

- [ ] **Step 3: Implementar** `narrarContinuacion` (mismo cuerpo que `narrar`, con `usuario: mensajeVolatilNarrador(contexto) + BLOQUE`), `M_PALABRAS`, `continuacion` en el registro (con `null` por defecto en `registro()`, y que `turno.ts` lo rellene) y la rama de `turno.ts` descrita arriba.

- [ ] **Step 4: Comprobar.** Run: `npx vitest run packages/server/tests/puerta-turno.test.ts packages/server/tests/puerta.test.ts packages/server/tests/turno.test.ts` y `npm run typecheck`. Expected: PASS.

- [ ] **Step 5: Commit.** Mensaje: `Puerta: continuación cuando el corte deja el pasaje corto`.

---

### Task 4: El banco con juez

**Files:**
- Modify: `packages/server/eval/puerta/pasar.ts`

**Interfaces:**
- Consumes: `crearJuez` (Task 1).
- Produces: `npm run eval:puerta -- --juez`. Con la opción, cada caso que `validarPasaje` rechace por R1 pasa por el juez real, con el proveedor de `cargarConfig()` y el modelo rápido. Si el juez dice `'ejecuta'`, cuenta como permitido; si falla, también, igual que en el turno. El informe añade «Con juez» con la precisión, la sensibilidad, los absueltos y el número de llamadas. Sin `--juez`, nada cambia y no gasta.

- [ ] **Step 1:** Añadir la opción, con el contexto `''` y el `motivo` del rechazo. El proveedor se crea igual que en `eval/extractor.ts` (mirar cómo lo hace y copiarlo). Sin clave de API, sale con un mensaje claro.
- [ ] **Step 2:** Añadir una prueba pura de la parte de puntuar, si `pasar.ts` exporta funciones puras (`seleccionarCasos` y similares): una función `aplicarVeredictos(resultados, veredictos)` que convierte en «permitir» los rechazos absueltos, con su prueba en `packages/server/tests/` junto a las que ya haya del banco (`grep -rln "eval/puerta" packages/server/tests`).
- [ ] **Step 3:** `npm run typecheck` y la prueba. **No ejecutar `--juez`**: gasta API, y lo lanza el controlador.
- [ ] **Step 4: Commit.** Mensaje: `Puerta: el banco puede pasar por el juez`.

---

### Task 5 (controlador, sin subagente): medir y activar

- [ ] **Paso 1.** `npm run eval:puerta -- --juez`, sobre los no reservados. Anotar la precisión y la sensibilidad. G9 pide precisión ≥ 95 % y sensibilidad ≥ 80 %. El reservado ya se gastó en F9: no se vuelve a usar para ajustar, solo se pasa una vez al final para informar.
- [ ] **Paso 2.** Partida real de 10 turnos en *La séptima invocación* con `modoPuerta: 'corte'`, con el script del cierre (`scratchpad/cierre/partida.mts`) recortado. Se miden:
  - los pasajes cortados;
  - los absueltos;
  - las continuaciones y sus palabras;
  - la latencia añadida (el log por turno);
  - el coste del paso `puerta`.

  Revisar a mano cada corte.
- [ ] **Paso 3.** Si los dos cumplen, `MODO_PUERTA = 'corte'` en `puerta.ts`, con su comentario. Actualizar `CLAUDE.md` (la línea de la puerta) y `DECISIONES-DE-LA-NOCHE.md` (la sección «Pendientes de E2»). Si no cumplen, se queda en medida y se informa al autor con las cifras.
- [ ] **Paso 4.** La suite completa, una vez. Fast-forward a `master`, subir y avisar.
