# F4: prompt y reglas del extractor. Plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** que el extractor registre lo que importa (las acusaciones públicas como graves, los vínculos entre personajes, el acto público del protagonista) y que el código, no el modelo, decida que nada con testigos es «íntimo». Se mide con la ronda 3 del banco.

**Architecture:**
- Una función pura nueva, `forzarReservado`, en `engine/postproceso.ts`. La usan el post-proceso al guardar cada hecho y el banco al puntuar lo que se guardaría.
- El prompt del extractor (`engine/prompts/extractor.ts`) recibe las tres correcciones del diseño, la regla de edad, alias y parentescos, y tres ajustes que salen de la ronda 2.
- El banco cambia el nombre engañoso del recuento de olvidados, sin romper las ejecuciones guardadas.

**Tech Stack:** TypeScript, Zod, vitest, tsx. Sin dependencias nuevas.

**Spec:** `docs/designs/umbral-e0-e1-medir-y-memoria.md`. Lo que entra en esta fase:
- Fase F4: puntos 20 (regla de íntimo), 22 (las tres correcciones y la regla de edad, alias y parentescos) y 32 (`forzarReservado` en el banco).
- §7 del plan técnico y el objetivo G5.
- Puerta: ronda 3.

Punto de partida: `docs/DECISIONES-DE-LA-NOCHE.md`, sección «F3: validador de hechos y cita, ronda 2». Las cifras de la ronda 2 repuntuadas con el validador final son:

| Medida | Ronda 2 | G5 |
|---|---|---|
| Acusaciones con grave en las 3 repeticiones | 0 de 4 | ≥ 4 |
| entre-ellos | 69 % (25/36) | ≥ 80 % |
| relacion-presente | 82 % (49/60) | ≥ 90 % |
| «íntimo» con más de un presente | 4 | 0 |
| Vacías tras repetir | 1 | 0 |
| Acto público del protagonista sin hecho | 12 de 33 | — |
| Olvidados | 52 de 159 | — (se mide aparte) |
| tipo | 20 % (3/15) | — |
| Inventados guardados | 0 | 0 |

## Global Constraints

- Todo el texto del producto, los comentarios, los prompts, los casos, los commits y los informes, en español.
- **El modelo dice QUÉ, el motor calcula CUÁNTO:** la regla de íntimo está en código. El prompt la explica, pero no depende de él.
- **El Narrador nunca ve cifras;** este plan no toca su prompt ni el del Director.
- **Secretos de expediente nunca viajan al jugador ni al Narrador;** ningún prompt imprime una entrada con `secreto: true`.
- Las relaciones miden cercanía u hostilidad, **nunca romance con menores**. La frase del prompt sobre `tipo: 'romantico'` y los menores no se toca.
- **Rebobinar lo deshace todo:** `registrarCambio` antes de cada `guardarHecho`, como ahora.
- **Si una pasada del post-proceso falla, el turno sigue siendo válido.**
- El banco no forma parte de `vitest run`: gasta API. Las pruebas de `tests/` no llaman a ningún modelo.
- **Ninguna llamada pagada (banco, partida real) sin el visto bueno del autor** en el chat, con la cifra estimada. Las tareas 1-3 no gastan nada.
- El conjunto reservado no se ejecuta en F4 ni se usa para ajustar nada: solo al cierre. El informe del banco normal sigue tapando sus trampas.
- La referencia del banco sigue siendo la ronda 1. No se fija otra.
- U.A. no entra en el banco.
- Comandos desde la raíz: `npm run typecheck`, `npx vitest run <ruta>`. La suite completa (~4 min), una vez en la Task 4, sin procesos en segundo plano.
- Nunca leer ni imprimir `.env`. La partida real usa un servidor propio, con una clave temporal y una copia de `packages/server/datos/` en el scratchpad. Antes de arrancarlo, `curl http://localhost:8787/api/historias`. Hay que parar el servidor al acabar y comprobar que nada queda escuchando en el 8787.
- Rama `f4-prompt-reglas`. Se une a `master` con fast-forward y se sube a `origin` al final.
- Commits con el trailer `Co-Authored-By` de la sesión que los hace.
- Ediciones directas; no usar scripts que conviertan `\n` dentro de cadenas JS en saltos de línea reales.

## Decisiones de este plan (rulings)

Cada una con lo que cuesta si es errónea.

1. **`forzarReservado` cuenta los presentes sin el protagonista.** «Íntimo» exige exactamente uno; con cero o con más de uno, pasa a «reservado». *Si es errónea:* un hecho a solas consigo mismo, que no debería existir, pasa de «íntimo» a «reservado». No tiene coste.
2. **El banco aplica `forzarReservado` a lo guardado, después del validador.** `criteriosAntes` sigue siendo lo que propuso el modelo. *Si es errónea:* el criterio de alcance mide el código y no al modelo. Eso es justo lo que G5 pide («se aplican en código»).
3. **Tres ajustes de prompt que el diseño no lista, sacados de la ronda 2:**
   - el acto público del protagonista es casi siempre un hecho (faltaba en 12 casos);
   - las cifras del hecho tienen que estar en su cita, y la cita no salta incisos (27 de los 33 falsos positivos);
   - en `tipo`, «otro» solo si ninguna clase encaja (el 20 % venía de poner «otro» por defecto).

   *Si es errónea:* puede subir lo «fuera de la lista» o bajar algún criterio. La ronda 3 lo mide contra la ronda 2.
4. **«Cero es la respuesta correcta muy a menudo» se suaviza, sin quitarlo.** Pasa a «Cero es una respuesta correcta en los pasajes de tránsito». *Si es errónea:* el modelo propone más hechos de atmósfera. Lo mide «fuera de la lista».
5. **El recuento de olvidados se llama `{ faltan, total }`.** Las ejecuciones guardadas con `aciertos` se siguen leyendo. *Si es errónea:* nada; es un nombre.
6. **Las claves genéricas y la variedad de pares en `tipo` pasan al cierre.** Hay que reetiquetar casos, y no cambian ninguna puerta de G5. *Si es errónea:* el `tipo` se mide sobre pocos pares (15 criterios) un poco más.
7. **Si la ronda 3 no pasa G5, se para y se informa al autor** con el análisis antes de pagar otra ronda. Se pueden repetir gratis los casos que fallen con las respuestas guardadas solo para lo que dependa del código. *Si es errónea:* se pierde algo de tiempo, pero no dinero.

## Estructura de archivos

| Archivo | Qué cambia |
|---|---|
| `packages/server/src/engine/postproceso.ts` | `forzarReservado` (nueva, exportada) y su uso en el bucle de hechos (Task 1). |
| `packages/server/eval/pasar.ts` | `forzarReservado` sobre lo guardado en `validarRespuesta` (Task 1). |
| `packages/server/src/engine/prompts/extractor.ts` | Las correcciones del prompt (Task 2). |
| `packages/server/eval/informe.ts` | `olvidados: { faltan, total }` con lectura compatible (Task 3). |
| `packages/server/tests/forzar-reservado.test.ts` (nuevo) | Task 1. |
| `packages/server/tests/prompt-extractor.test.ts` (nuevo) | Task 2. |
| `packages/server/tests/eval-pasar.test.ts`, `eval-puntuar.test.ts` | Tasks 1 y 3. |
| `docs/DECISIONES-DE-LA-NOCHE.md` | Sección de la ronda 3 (Task 4). |

---

### Task 1: La regla de íntimo en código

**Files:**
- Modify: `packages/server/src/engine/postproceso.ts` (función nueva junto a `esExtraccionVacia`; bucle de hechos de `postprocesar`)
- Modify: `packages/server/eval/pasar.ts` (`validarRespuesta`)
- Create: `packages/server/tests/forzar-reservado.test.ts`
- Test: `packages/server/tests/eval-pasar.test.ts`

**Interfaces:**
- Produces: `export function forzarReservado(alcance: AlcanceExtraido, enEscena: readonly string[]): AlcanceExtraido` y `export type AlcanceExtraido = Extraccion['hechos'][number]['alcance']` en `postproceso.ts`.
- Consumes: `JUGADOR` de `@umbral/shared`; `validarRespuesta(caso, mundo, valor, umbral?)` de `eval/pasar.ts` (F3).

- [ ] **Step 1: Las pruebas que fallan**

Crea `packages/server/tests/forzar-reservado.test.ts`:

```ts
/** «Íntimo» exige exactamente un personaje en escena aparte del protagonista (§7 del diseño). */

import { describe, expect, it } from 'vitest';
import { JUGADOR } from '@umbral/shared';
import { forzarReservado } from '../src/engine/postproceso.js';

describe('forzarReservado', () => {
  it('a solas con una persona, se queda íntimo', () => {
    expect(forzarReservado('intimo', ['valentina'])).toBe('intimo');
    expect(forzarReservado('intimo', ['valentina', JUGADOR])).toBe('intimo');
  });

  it('con un tercero delante, pasa a reservado', () => {
    expect(forzarReservado('intimo', ['valentina', 'haruto'])).toBe('reservado');
  });

  it('sin nadie más en escena, pasa a reservado', () => {
    expect(forzarReservado('intimo', [])).toBe('reservado');
  });

  it('no toca los demás alcances', () => {
    for (const a of ['publico', 'reservado', 'ninguno'] as const) {
      expect(forzarReservado(a, ['valentina', 'haruto'])).toBe(a);
    }
  });
});
```

En `tests/eval-pasar.test.ts`, dentro de `describe('el validador en el banco', …)` (o en un `describe` nuevo que reutilice `casoDePrueba` y `cargarMundoDelBanco`), añade:

```ts
  it('lo guardado pasa «íntimo» a «reservado» si hay más de un presente', () => {
    const mundo = cargarMundoDelBanco();
    const prosa = 'Le dices a Valentina en voz baja que viste al sacerdote esconder algo. Haruto finge no oír nada. ' + PROSA_LARGA;
    const caso = casoDePrueba({ prosa, enEscena: ['valentina', 'haruto'], esperado: {} });
    const valor = {
      ...EXTRACCION_VACIA,
      hechos: [{
        texto: 'Tomás le contó a Valentina que vio al sacerdote esconder algo',
        cita: 'Le dices a Valentina en voz baja que viste al sacerdote esconder algo',
        importancia: 3, anclado: false, entidades: ['valentina'], alcance: 'intimo' as const,
      }],
    };
    expect(validarRespuesta(caso, mundo, valor).guardada.hechos.map((h) => h.alcance)).toEqual(['reservado']);
    expect(validarRespuesta({ ...caso, enEscena: ['valentina'] }, mundo, valor).guardada.hechos.map((h) => h.alcance)).toEqual(['intimo']);
  });
```

(Importa `validarRespuesta` y `EXTRACCION_VACIA` si el archivo aún no lo hace.)

- [ ] **Step 2: Comprobar que fallan**

Run: `npx vitest run packages/server/tests/forzar-reservado.test.ts packages/server/tests/eval-pasar.test.ts`
Expected: FAIL. `forzarReservado` no existe y lo guardado sigue en «intimo».

- [ ] **Step 3: La función**

En `engine/postproceso.ts`, justo después de `esExtraccionVacia`:

```ts
export type AlcanceExtraido = Extraccion['hechos'][number]['alcance'];

/**
 * «Íntimo» exige estar a solas con una persona: exactamente un personaje en
 * escena aparte del protagonista. Con más, o con nadie, pasa a «reservado».
 * La regla es del código, no del modelo (§7 del diseño).
 */
export function forzarReservado(alcance: AlcanceExtraido, enEscena: readonly string[]): AlcanceExtraido {
  if (alcance !== 'intimo') return alcance;
  return enEscena.filter((id) => id !== JUGADOR).length === 1 ? 'intimo' : 'reservado';
}
```

- [ ] **Step 4: El post-proceso**

En el bucle de hechos de `postprocesar`, la línea

```ts
    const alcance = hecho.alcance === 'ninguno' ? null : hecho.alcance;
```

pasa a

```ts
    const forzado = forzarReservado(hecho.alcance, enEscena);
    const alcance = forzado === 'ninguno' ? null : forzado;
```

`enEscena` es la variable que ya existe en `postprocesar` (`elencoTrasDecision(decision)`), la misma de los testigos.

- [ ] **Step 5: El banco**

En `eval/pasar.ts`, importa `forzarReservado` desde `../src/engine/postproceso.js` (junto a `esExtraccionVacia`). En `validarRespuesta`, donde se construye `guardada`, cada hecho aceptado pasa a llevar `alcance: forzarReservado(propuesta.alcance, caso.enEscena)`:

```ts
    guardada: {
      ...valor,
      hechos: aceptados.map(({ propuesta, cita }) => ({
        ...propuesta,
        cita,
        // Lo mismo que hace el post-proceso al guardar.
        alcance: forzarReservado(propuesta.alcance, caso.enEscena),
      })),
    },
```

Si `validarRespuesta` tiene también un camino de error (`validarSinRomper` o similar, de F3), ese camino guarda `hechos: []` y no cambia.

- [ ] **Step 6: Comprobar que pasan**

Run: `npm run typecheck && npx vitest run packages/server/tests/forzar-reservado.test.ts packages/server/tests/eval-pasar.test.ts packages/server/tests/validador-postproceso.test.ts packages/server/tests/memoria-perdida.test.ts packages/server/tests/motor.test.ts`
Expected: PASS. Si una prueba del motor guarda un hecho «íntimo» con más de un presente y comprueba ese alcance, la regla nueva la cambia. En ese caso se ajusta la escena de la prueba, no la regla, y se anota en el informe.

- [ ] **Step 7: Commit**

```bash
git add packages/server/src/engine/postproceso.ts packages/server/eval/pasar.ts packages/server/tests
git commit -m "F4: «íntimo» exige un solo presente, en el post-proceso y en el banco"
```

---

### Task 2: Las correcciones del prompt del extractor

**Files:**
- Modify: `packages/server/src/engine/prompts/extractor.ts` (`INSTRUCCIONES`)
- Create: `packages/server/tests/prompt-extractor.test.ts`

**Interfaces:**
- Consumes: `bloqueEstableExtractor()` (devuelve `INSTRUCCIONES`).
- Produces: el texto nuevo del bloque cacheado. No cambia ninguna firma.

- [ ] **Step 1: La prueba que falla**

Crea `packages/server/tests/prompt-extractor.test.ts`:

```ts
/** Lo que el prompt del extractor tiene que decir (y dejar de decir) tras F4. */

import { describe, expect, it } from 'vitest';
import { bloqueEstableExtractor } from '../src/engine/prompts/extractor.js';

const texto = bloqueEstableExtractor().replace(/\s+/g, ' ');

describe('el prompt del extractor', () => {
  it('la acusación pública es grave para el acusado', () => {
    expect(texto).toContain('Acusar a alguien delante de otros es siempre');
  });

  it('no frena los vínculos entre personajes', () => {
    expect(texto).not.toContain('casi siempre ninguno');
    expect(texto).toContain('Registra cada vínculo que la prosa enseña');
  });

  it('íntimo nunca con testigos, y lo dice el motor', () => {
    expect(texto).toContain('nunca hay testigos');
    expect(texto).toContain('el motor lo pasa a');
  });

  it('la edad, los alias y los parentescos salen de los datos', () => {
    expect(texto).toContain('La edad y los alias nunca se deducen');
    expect(texto).toContain('Los parentescos que te doy son la verdad');
  });

  it('el acto público del protagonista es un hecho', () => {
    expect(texto).toContain('casi siempre es un hecho');
  });

  it('las cifras y los incisos de la cita', () => {
    expect(texto).toContain('Cada cifra del hecho tiene que estar en su cita');
    expect(texto).toContain('no te saltes un inciso');
  });

  it('«otro» solo si ninguna clase encaja', () => {
    expect(texto).not.toContain("Ante la duda, 'otro'");
    expect(texto).toContain("'otro' solo si ninguna encaja");
  });

  it('se mantiene la frase de los menores', () => {
    expect(texto).toContain("'romantico' nunca con un menor, el protagonista incluido");
  });
});
```

- [ ] **Step 2: Comprobar que falla**

Run: `npx vitest run packages/server/tests/prompt-extractor.test.ts`
Expected: FAIL en todas salvo la de los menores.

- [ ] **Step 3: Los cambios del prompt**

En `INSTRUCCIONES` de `engine/prompts/extractor.ts`:

**a) `# Cuántos`.** El primer párrafo pasa a:

```
Extrae entre **0 y 4** hechos. Cero es una respuesta correcta en los pasajes de
tránsito, conversación sin consecuencias o atmósfera. Extraer cuatro debería
ser raro y reservado para escenas en las que de verdad pasó algo.

Lo que el protagonista hace delante de otros y deja consecuencias (acusar,
prometer, revelar, desafiar, negarse en público) casi siempre es un hecho: no
lo dejes solo en las relaciones.
```

**b) `# Alcance`.** Al final de la sección, después de «…'intimo' exige estar a solas con una persona.», añade:

```

En lo íntimo nunca hay testigos: si en la escena hay alguien más aparte de esa
persona, aunque no hable, es 'reservado'. Si lo marcas 'intimo' con más gente
delante, el motor lo pasa a 'reservado'.
```

**c) `# La cita`.** Al final de la sección, después de «…Si ninguna frase respalda un hecho, no lo propongas.», añade:

```

Cada cifra del hecho tiene que estar en su cita: si el número sale de otra
frase, cita esa. Si la frase tiene un inciso entre rayas (—dice—), cópialo
entero o cita solo un trozo seguido; no te saltes un inciso para unir lo de
antes con lo de después.
```

**d) Nueva sección, justo después de `# La cita` y antes de `# Estados`:**

```
# Lo que dicen los datos de cada personaje

Junto a cada presente te doy sus alias, rasgos, edad y parentescos. La edad y
los alias nunca se deducen: usa solo los que te doy, y si no te doy una edad,
no la pongas. Los parentescos que te doy son la verdad; un parentesco nuevo
solo se propone si el pasaje lo afirma, y su cita nombra a los dos y la
palabra del parentesco. Un rasgo («el bastón») identifica a quien lo tiene: no
se lo atribuyas a otro.
```

**e) `relaciones`.** Desde «'peso' es 'normal' casi siempre.» hasta «…son 'normal' aunque la escena sea intensa.» pasa a:

```
  'peso' es 'normal' casi siempre. 'grave' cuando el protagonista se lo
  hizo **a esa persona en concreto** y ella lo recordará años: la humilló, le
  salvó la vida a ella o a alguien suyo, la traicionó. **Acusar a alguien
  delante de otros es siempre 'grave' para el acusado**, aunque la acusación
  sea breve o el acusado la niegue con calma. Quien solo lo presencia, aunque
  le impresione, es 'normal': si el protagonista acusa al sacerdote delante de
  la princesa, grave es para el sacerdote, no para la princesa. Si el acusado
  no está en la escena, no hay relación con él que registrar. Un gesto amable,
  una discusión o un desaire son 'normal' aunque la escena sea intensa.
```

**f) `entreEllos`.** «Como mucho tres, y casi siempre ninguno: solo si la prosa lo enseña.» pasa a:

```
Como mucho tres. Registra cada vínculo que la prosa enseña entre dos
presentes: quién se pone del lado de quién, quién deja en evidencia a quién,
quién protege a quién. No lo inventes si la prosa no lo enseña.
```

**g) `tipo`.** «Ante la duda, 'otro': no borra el tipo que ya tenía la relación.» pasa a:

```
Elige la clase que mejor encaje con lo que enseña la escena; 'otro' solo si
ninguna encaja (un 'otro' no borra el tipo que ya tenía la relación).
```

Al terminar la frase de `tipo`, la línea «'romantico' nunca con un menor, el protagonista incluido.» tiene que seguir tal cual.

- [ ] **Step 4: Comprobar que pasan**

Run: `npx vitest run packages/server/tests/prompt-extractor.test.ts packages/server/tests/memoria-perdida.test.ts packages/server/tests/validador-postproceso.test.ts packages/server/tests/eval-puntuar.test.ts && npm run typecheck`
Expected: PASS. Si alguna prueba existente compara el texto del prompt con un literal que ha cambiado, ajusta ese literal y anótalo.

- [ ] **Step 5: Commit**

```bash
git add packages/server/src/engine/prompts/extractor.ts packages/server/tests/prompt-extractor.test.ts
git commit -m "F4: el prompt del extractor (grave, vínculos, íntimo, datos fijos, cita y tipo)"
```

---

### Task 3: El recuento de olvidados con su nombre

**Files:**
- Modify: `packages/server/eval/informe.ts` (`ResumenMemoria.olvidados`, `resumirMemoria`, la fila «olvidados» de `generarInforme`)
- Test: `packages/server/tests/eval-puntuar.test.ts`

**Interfaces:**
- Produces: `ResumenMemoria.olvidados: { faltan: number; total: number }`, y `export function olvidadosDe(m: ResumenMemoria): { faltan: number; total: number }`. Esta última lee también el formato viejo `{ aciertos, total }`, en el que `aciertos` contaba los que faltaban.

- [ ] **Step 1: La prueba que falla**

En `tests/eval-puntuar.test.ts`:

```ts
import { olvidadosDe } from '../eval/informe.js';

describe('el recuento de olvidados', () => {
  it('se llama faltan / total', () => {
    const base = { repeticion: 1, ms: 1, uso: null, reintentos: 0, error: null, respuesta: null, alcanceEsperado: null, alcancePredicho: null };
    const m = resumirMemoria([
      { ...base, casoId: 'a', criterios: [
        { tipo: 'olvidado', clave: 'requerido:0', descripcion: 'x', acierto: false },
        { tipo: 'olvidado', clave: 'requerido:1', descripcion: 'y', acierto: true },
      ] },
    ]);
    expect(m.olvidados).toEqual({ faltan: 1, total: 2 });
  });

  it('lee las ejecuciones guardadas con el formato viejo', () => {
    const viejo = { olvidados: { aciertos: 35, total: 159 } } as unknown as Parameters<typeof olvidadosDe>[0];
    expect(olvidadosDe(viejo)).toEqual({ faltan: 35, total: 159 });
  });
});
```

Si `resumirMemoria` ya está importado, no repitas el import. Ajusta el literal de `Criterio` a su forma real en `eval/tipos.ts` si pide más campos.

- [ ] **Step 2: Comprobar que falla**

Run: `npx vitest run packages/server/tests/eval-puntuar.test.ts`
Expected: FAIL.

- [ ] **Step 3: El cambio**

En `eval/informe.ts`:

```ts
/** Requeridos que faltan y requeridos declarados, contando cada repetición que respondió. */
export interface RecuentoOlvidados {
  faltan: number;
  total: number;
}
```

`ResumenMemoria.olvidados` pasa a `RecuentoOlvidados`. En `resumirMemoria`, el recuento se inicia en `{ faltan: 0, total: 0 }` y `olvidados.aciertos++` pasa a `olvidados.faltan++`. Añade:

```ts
/** El recuento de olvidados, también de las ejecuciones guardadas antes de F4 (`{ aciertos, total }`). */
export function olvidadosDe(m: ResumenMemoria): RecuentoOlvidados {
  const o = m.olvidados as RecuentoOlvidados & { aciertos?: number };
  return { faltan: o.faltan ?? o.aciertos ?? 0, total: o.total };
}
```

La fila `'olvidados'` de `generarInforme` usa `olvidadosDe(m)`: `` `${o.faltan} de ${o.total}` ``. Busca con grep cualquier otro uso de `.olvidados.aciertos` (en `eval/` y `tests/`) y pásalo a `olvidadosDe`.

- [ ] **Step 4: Comprobar que pasa**

Run: `npm run typecheck && npx vitest run packages/server/tests/eval-puntuar.test.ts packages/server/tests/eval-pasar.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add packages/server/eval/informe.ts packages/server/tests/eval-puntuar.test.ts
git commit -m "F4: el recuento de olvidados se llama faltan/total, leyendo también el formato viejo"
```

---

### Task 4: Puerta de F4 (la hace el controlador, no un subagente)

Gasta API y necesita el visto bueno del autor con la cifra:
- ronda 3: unos 1,85 USD;
- partida real de 4 turnos: unos 0,40 USD;
- total: unos 2,25 USD.

- [ ] **Step 1: Suite completa y typecheck, una vez**

Run: `npm run typecheck` y `npx vitest run`.
Expected: PASS.

- [ ] **Step 2: Ronda 3**

Run: `npm run eval:extractor` (banco normal, Sonnet 5, 3 repeticiones).

- [ ] **Step 3: Leer la puerta**

G5, con la ronda 3:
- acusación pública con grave en las 3 repeticiones de al menos 4 casos;
- entre-ellos ≥ 80 %;
- 0 hechos «íntimo» guardados con más de un presente (lo garantiza el código: comprobar en la matriz de alcance que ningún «reservado» esperado sale «intimo» salvo con un solo presente);
- relacion-presente ≥ 90 %;
- 0 vacías después de la repetición.

Además:
- G3 sigue en 0 inventados guardados;
- los olvidados no suben de 52 de 159;
- se revisan «fuera de la lista» y «Descartes del validador».

Luego el barrido del umbral: `npx tsx packages/server/eval/umbral.ts <fichero>`.

Si no pasa, se aplica el ruling 7: se para y se informa al autor con el análisis. No se paga otra ronda sin su visto bueno.

- [ ] **Step 4: Partida real**

Como en F3:
1. Comprobar el puerto 8787.
2. Hacer una copia de `datos/` en el scratchpad y arrancar el servidor propio con una clave temporal.
3. Jugar 4 turnos en La Séptima, con una acusación pública y una confidencia con un tercero delante.
4. Comprobar:
   - que se guardan hechos con su cita;
   - que la acusación queda como hecho público;
   - que la confidencia con testigos no queda «íntimo»;
   - que ningún turno queda con `memoria = 'perdida'`.
5. Borrar la copia, parar el servidor y comprobar que el 8787 queda libre.

- [ ] **Step 5: Documentar, unir y subir**

1. En `docs/DECISIONES-DE-LA-NOCHE.md`, añadir la sección «F4: ronda 3 del banco (prompt y reglas) — <fecha>». Lleva la tabla de la ronda 3 frente a la ronda 2 repuntuada, la puerta G5 criterio a criterio y lo que queda para el cierre.
2. Actualizar la memoria del proyecto.
3. Unir y subir:

```bash
git checkout master
git merge --ff-only f4-prompt-reglas
git push origin master f4-prompt-reglas
```

4. Avisar al autor con las cifras, el gasto y las decisiones tomadas.

---

### Task 5: Segunda vuelta del prompt (ronda extra aprobada por el autor el 2026-11-20)

La ronda 3 deja G5 corto en tres criterios. El autor pidió una ronda más y arreglar lo que se pueda. Fallos de la ronda 3 que se repiten, con etiquetas correctas:
- **tipo:** sigue en «otro» aunque la escena lo deja claro (el sacerdote acusado → «rivalidad»; quien ayuda → «amistad»).
- **relacion-presente:** no se registran gestos de acercamiento pequeños (aceptar una mano tendida, cerrar un trato y tender la mano).
- **entre-ellos:** cuando uno deja en evidencia a otro y este le corta delante de todos, se registra solo uno de los dos sentidos.
- **peso:** una acusación a solas sale «grave», pero la regla de grave es para las acusaciones delante de otros.

Se corrige con reglas generales, sin nombrar casos ni personajes del banco. El conjunto reservado sigue sin mirarse.

**Files:** Modify `packages/server/src/engine/prompts/extractor.ts` (`INSTRUCCIONES`). Test: `packages/server/tests/prompt-extractor.test.ts`.

Cambios literales:

**a) `relaciones`**, después de «…y añade alguna si la prosa la muestra y no estaba.»:

```
  Un acercamiento pequeño también cuenta: aceptar la mano que le tiende,
  cerrar un trato con él, darle las gracias de verdad o ponerse a su lado
  son 'sube', 'normal'. Registra a cada presente cuya actitud hacia el
  protagonista cambia, aunque sea poco.
```

**b) `peso`**, en la frase de la acusación: «**Acusar a alguien delante de otros es siempre 'grave' para el acusado**, aunque la acusación sea breve o el acusado la niegue con calma.» pasa a:

```
**Acusar a alguien delante de otros es siempre 'grave' para el acusado**,
  aunque la acusación sea breve, aunque el acusado la niegue con calma o la
  admita, y aunque otro salga en su defensa. Si la acusación es a solas, sin
  nadie más delante, es 'normal'.
```

**c) `entreEllos`**, después de «No lo inventes si la prosa no lo enseña.»:

```
Si uno deja en evidencia a otro delante de los demás y el otro le corta, le
corrige o le manda callar, han cambiado los dos: registra los dos sentidos.
```

**d) `tipo`**, después de «…'otro' solo si ninguna encaja (un 'otro' no borra el tipo que ya tenía la relación).»:

```
  Guía rápida: quien se enfrenta, acusa, desafía o compite → 'rivalidad'; quien
  ayuda, protege o se acerca por afecto → 'amistad'; mando, servicio, trato de
  trabajo o de clase → 'profesional'; parentesco → 'familia'.
```

Pruebas en `prompt-extractor.test.ts`, que fallen antes del cambio:
- contiene «Un acercamiento pequeño también cuenta»;
- contiene «Si la acusación es a solas, sin nadie más delante, es 'normal'»;
- contiene «registra los dos sentidos»;
- contiene «Guía rápida: quien se enfrenta, acusa, desafía o compite → 'rivalidad'»;
- siguen pasando las 8 pruebas de la Task 2 (también la frase de los menores).

Puerta: la ronda 4 (~1,95 USD, aprobada), comparada con la ronda 3 repuntuada con el validador final. Si un criterio empeora más de 5 puntos frente a la ronda 3, se revierte el cambio de prompt que lo provoca y se anota. No se paga una ronda 5.
