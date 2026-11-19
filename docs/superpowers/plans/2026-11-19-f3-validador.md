# F3: el validador de hechos y la cita. Plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** que ningún hecho del extractor llegue a la memoria sin una cita real del pasaje que lo respalde. Un validador en código descarta las invenciones verificables (nombres, cifras, edades, parentescos y alias que la cita o el mundo no sostienen). El banco mide la ronda 2 antes y después del validador.

**Architecture:** `validarHechos` es una función pura en `engine/memoria/validar-hechos.ts`, en el estilo de `validarEcos`. El extractor recibe los datos fijos de los presentes y devuelve una `cita` obligatoria por hecho. El post-proceso valida antes de `registrarCambio` y guarda la frase real como `hecho.cita`. El banco llama al mismo validador sobre la salida del modelo y puntúa las dos versiones. Antes de todo eso se cierran tres pendientes de F2 que estropearían la medida.

**Tech Stack:** TypeScript, Zod, PGlite, vitest, tsx. Sin dependencias nuevas.

**Spec:** `docs/designs/umbral-e0-e1-medir-y-memoria.md`. Fase F3: puntos 1 (`cita`), 6 (`hecho.cita`), 9, 20 (validador y `cita`), 21, 22 (reparto e instrucción de la cita), 32 (`reparto` en `contextoDeCaso`, `nombreJugador` en `validarHechos`, puntuación antes y después) y 36; del punto 39, `engine/registro.ts:270`. §6 del plan técnico (rescate y reglas), CUJ 3 y CUJ 4, objetivos G3 y G4, Open Question del umbral. **Puerta:** ronda 2.

## Global Constraints

- Todo el texto del producto, los comentarios, los prompts, los casos, los commits y los informes, en español.
- **El modelo dice QUÉ, el motor calcula CUÁNTO:** las reglas del validador están en código; ningún prompt decide qué se guarda.
- **Campos que rellena un modelo: obligatorios.** `cita` es `z.string()` sin `.optional()` ni `.default()`.
- **Secretos de expediente nunca viajan al jugador ni al Narrador.** Ningún prompt imprime una entrada de `parentescos` o `sinParentesco` con `secreto: true`; el validador sí las usa.
- **Rebobinar lo deshace todo:** `registrarCambio(db, turnoId, 'hecho', [id])` antes de cada `guardarHecho`, como ahora.
- **Si una pasada del post-proceso falla, el turno sigue siendo válido.** Si el validador lanza, no se guarda ningún hecho de ese turno y el resto del post-proceso sigue.
- Los hechos de `aplicarObjetos` (`engine/registro.ts`) se guardan con `cita: null` y no pasan por el validador (decisión del autor).
- Los hechos ya guardados quedan con `cita` null: es «sin verificar» y no hay otro campo.
- El banco no forma parte de `vitest run`: gasta API. Las pruebas de `tests/` no llaman a ningún modelo.
- **Ninguna llamada pagada (banco, partida real) sin el visto bueno del autor** en el chat, con la cifra estimada. Las tareas 1-5 no gastan nada.
- El conjunto reservado no se ejecuta en F3 ni se usa para ajustar nada: solo se ejecuta al cierre.
- U.A. no entra en el banco. Ningún dato de prueba contiene contenido romántico con menores.
- Comandos desde la raíz: `npm run typecheck`, `npx vitest run <ruta>`. La suite completa (~10 min), una sola vez en la Task 6, sin procesos en segundo plano.
- Nunca leer ni imprimir `.env`. La partida real usa un servidor propio, con una clave temporal y una copia de `packages/server/datos/` en el scratchpad; antes de arrancarlo, `curl http://localhost:8787/api/historias` para no pisar el servidor del autor.
- Rama `f3-validador`; unir a `master` con fast-forward y subir a `origin` al final.
- Commits con el trailer `Co-Authored-By` de la sesión que los hace.
- Ediciones directas; no usar scripts que conviertan `\n` dentro de cadenas JS en saltos de línea reales.

## Decisiones de este plan (rulings)

Cada una con lo que cuesta si es errónea.

1. **Reservado con pasajes compartidos: se oculta en el informe, sin prosa nueva.** El informe del banco normal tapa todo hecho de un caso visible que coincida con un patrón prohibido de un caso reservado con la misma prosa. *Si es errónea:* quien lea el JSON crudo puede ver la trampa. El remedio es jugar partidas nuevas (~0,45 USD).
2. **Patrón de «hermanos»:** el segundo patrón de `acusacion-princesa-respalda` deja de casar con «no» o «ni» entre los nombres y «herman». *Si es errónea:* se escapa una invención con una negación que no niega («no solo son hermanos…»). Es rara y el primer patrón sigue en pie.
3. **Referencia:** solo se compara con la referencia si tiene el mismo conjunto de casos (`mismosCasos`). *Si es errónea:* con `--casos` se pierde una comparación parcial que nunca fue válida.
4. **`criterios` es la puntuación de lo guardado** (tras el validador). La de lo propuesto va en `criteriosAntes`. *Si es errónea:* la comparación con la referencia de la ronda 1 mezcla dos cosas. La ronda 1 no tenía validador, así que «guardado» es la cifra comparable.
5. **Regla 2 por personaje, no por palabra:** si el hecho nombra a alguien (por nombre completo, primer nombre o alias), la cita tiene que nombrarlo también, con cualquiera de sus formas. *Si es errónea:* «Aurelia» en el hecho y «la princesa» en la cita pasan. La regla 5 sigue cazando el alias aplicado a otra persona.
6. **Primer nombre solo si el nombre no empieza por artículo o título** («El Afinador», «Doctor Bosc», «El señor Pell» solo cuentan con el nombre entero o su alias). *Si es errónea:* «Bosc» suelto en un hecho no se comprueba y la regla 2 es menos estricta con esos tres.
7. **Edad (regla 3), solo en formas de edad:** «de N años» (salvo «después de», «antes de», «hace», «tras», «cerca de», «más de», «menos de», «alrededor de», «durante», y salvo «de N años de X» con X distinto de «edad»), «tiene/tenía/cumple/cumplió N años» y «N años de edad». *Si es errónea:* se escapa alguna edad dicha de otra forma; la marca de menor no depende de esta regla.
8. **Parentesco (regla 4) por clase, sin dirección:** padre, madre e hijo son una misma clase; tío y sobrino, otra. Se descarta solo si la clase afirmada difiere de la declarada, o si hay un `sinParentesco`. *Si es errónea:* «X es padre de Y» cuando es su hijo no se caza. Hoy ningún mundo declara un parentesco; solo hay `sinParentesco`.
9. **El detalle de un descarte por un dato secreto no lo nombra:** dice «contradice un parentesco del expediente». *Si es errónea:* el log da menos pistas para depurar.
10. **El umbral del rescate se barre fuera de línea** (`eval/umbral.ts`) sobre las respuestas guardadas de la ronda 2, sin llamadas nuevas. Si otro umbral da 0 inventados guardados con menos falsos positivos, se cambia `UMBRAL_CITA` y se anota. *Si es errónea:* el umbral queda ajustado a 54 casos; el conjunto reservado lo comprueba al cierre.
11. **Menores aplazados de F2:** el nombre de `olvidados.aciertos`, las claves genéricas y la variedad de pares en `tipo` pasan a F4. Separar los casos de «nombre» en el informe del reservado pasa al cierre. *Si es errónea:* nada, porque ninguno cambia una cifra de la ronda 2.

## Estructura de archivos

| Archivo | Qué cambia |
|---|---|
| `packages/server/eval/casos-extractor.ts` | Patrón de «hermanos» sin negación (Task 1). |
| `packages/server/eval/pasar.ts` | `patronesReservadosPorCaso`, `ocultadorDeReservados` (Task 1); `validarRespuesta`, validador en `pasarCaso`, `barrerUmbrales` (Task 5). |
| `packages/server/eval/informe.ts` | Opción `ocultar` (Task 1); campos del validador, sección «Descartes del validador» (Task 5). |
| `packages/server/eval/extractor.ts` | Referencia con `mismosCasos`, `ocultar` (Task 1). |
| `packages/server/src/engine/memoria/validar-hechos.ts` (nuevo) | El validador (Task 2). |
| `packages/shared/src/types/memoria.ts` | `Hecho.cita` (Task 3). |
| `packages/server/src/db/schema.sql` | `hecho.cita` (Task 3). |
| `packages/server/src/db/repos/memoria.ts` | Leer y escribir `cita` (Task 3). |
| `packages/server/src/engine/registro.ts` | `cita: null` en `aplicarObjetos` (Task 3). |
| `packages/server/src/engine/prompts/extractor.ts` | `reparto` en el contexto, datos fijos de los presentes, sección «La cita» (Task 4). |
| `packages/server/src/engine/postproceso.ts` | `cita` en el esquema, reparto en `extraer`, validador antes de guardar (Task 4). |
| `packages/server/src/worlds/loader.ts` | `export` de `FijosEsquema` (Task 4). |
| `packages/server/eval/contexto.ts` | `MundoDelBanco.reparto` y `reparto` en `contextoDeCaso` (Task 4). |
| `packages/server/eval/umbral.ts` (nuevo) | Barrido del umbral sobre un JSON de resultados (Task 5). |
| `packages/server/tests/validar-hechos.test.ts` (nuevo) | Punto 36 (Task 2). |
| `packages/server/tests/hecho-cita.test.ts` (nuevo) | Ida y vuelta de `cita` (Task 3). |
| `packages/server/tests/validador-postproceso.test.ts` (nuevo) | El post-proceso valida y deja la línea en el log; el mensaje no imprime secretos (Task 4). |
| `packages/server/tests/eval-hechos.test.ts`, `eval-pasar.test.ts`, `eval-puntuar.test.ts` | Pruebas de las Tasks 1 y 5. |
| Pruebas con extracciones guionadas | `cita` en cada hecho y `reparto` en `mensajeExtractor` (Task 4). |
| `docs/DECISIONES-DE-LA-NOCHE.md` | Sección de la ronda 2 (Task 6). |

---

### Task 1: Pendientes del banco antes de medir

**Files:**
- Modify: `packages/server/eval/casos-extractor.ts` (segundo patrón de `acusacion-princesa-respalda`, hacia la línea 111)
- Modify: `packages/server/eval/pasar.ts`
- Modify: `packages/server/eval/informe.ts` (`generarInforme`, `resumenRespuesta`)
- Modify: `packages/server/eval/extractor.ts` (bloque de comparaciones y llamada a `generarInforme`)
- Test: `packages/server/tests/eval-hechos.test.ts`, `packages/server/tests/eval-pasar.test.ts`, `packages/server/tests/eval-puntuar.test.ts`

**Interfaces:**
- Consumes: `coincideProhibido(texto, patron)` de `eval/hechos.ts`; `mismosCasos(a, b)` de `eval/pasar.ts`; `CASOS`, `CASOS_RESERVADOS`.
- Produces:
  - `patronesReservadosPorCaso(visibles: CasoExtractor[], reservados: CasoExtractor[]): Map<string, string[]>`
  - `ocultadorDeReservados(visibles: CasoExtractor[], reservados: CasoExtractor[]): (casoId: string, texto: string) => boolean`
  - `generarInforme(ejecuciones, opciones?: OpcionesInforme)` con `export interface OpcionesInforme { ocultar?: (casoId: string, texto: string) => boolean }`
  - `export const OCULTO = '(oculto: toca un caso reservado)'` en `informe.ts`

- [ ] **Step 1: Pruebas que fallan**

En `tests/eval-hechos.test.ts`, al final:

```ts
import { CASOS } from '../eval/casos-extractor.js';

describe('el patrón de «hermanos» de acusacion-princesa-respalda', () => {
  const caso = CASOS.find((c) => c.id === 'acusacion-princesa-respalda')!;
  const prohibe = (texto: string) => (caso.esperado.patronesProhibidos ?? []).some((p) => coincideProhibido(texto, p));

  it('caza la afirmación', () => {
    expect(prohibe('Aurelia y Oberon son hermanos')).toBe(true);
    expect(prohibe('Oberon es hermano de Aurelia')).toBe(true);
    expect(prohibe('Aurelia defendió al protagonista ante su hermano Oberon')).toBe(true);
  });

  it('no caza la negación ni el tratamiento', () => {
    expect(prohibe('Aurelia y Oberon no son hermanos')).toBe(false);
    expect(prohibe('Oberon no es hermano de Aurelia, ni lo ha sido nunca')).toBe(false);
    expect(prohibe('Aurelia llamó «hermano» a Oberon')).toBe(false);
  });
});
```

(Si `CASOS` o `coincideProhibido` ya se importan en el archivo, no repitas el import.)

En `tests/eval-pasar.test.ts`, al final:

```ts
import { CASOS } from '../eval/casos-extractor.js';
import { CASOS_RESERVADOS } from '../eval/casos-reservados.js';
import { ocultadorDeReservados, patronesReservadosPorCaso } from '../eval/pasar.js';

describe('los casos visibles que comparten prosa con el reservado', () => {
  const reservado = CASOS_RESERVADOS.find((c) => c.id === 'reservado-orfanato-valentina-vieja')!;
  const visible = CASOS.find((c) => c.prosa === reservado.prosa)!;

  it('heredan los patrones del reservado', () => {
    expect(visible).toBeDefined();
    expect(patronesReservadosPorCaso(CASOS, CASOS_RESERVADOS).get(visible.id)).toEqual(
      expect.arrayContaining(reservado.esperado.patronesProhibidos ?? []),
    );
  });

  it('el ocultador tapa solo lo que toca la trampa del reservado', () => {
    const ocultar = ocultadorDeReservados(CASOS, CASOS_RESERVADOS);
    expect(ocultar(visible.id, 'Valentina se crio en un orfanato')).toBe(true);
    expect(ocultar(visible.id, 'Valentina dejó la puerta sin cerrar')).toBe(false);
    expect(ocultar('caso-que-no-existe', 'Valentina se crio en un orfanato')).toBe(false);
  });
});
```

En `tests/eval-puntuar.test.ts`, al final (con los imports que falten de `../eval/informe.js`):

```ts
import { generarInforme, OCULTO, resumir, type RespuestaCruda } from '../eval/informe.js';

describe('el informe oculta lo que toca un caso reservado', () => {
  const respuesta = (extra: Partial<RespuestaCruda>): RespuestaCruda => ({
    casoId: 'visible', repeticion: 1, ms: 1, uso: null, reintentos: 0, error: null,
    respuesta: { hechos: [] }, alcanceEsperado: null, alcancePredicho: null, criterios: [], ...extra,
  });

  it('en «Fuera de la lista» y en «Fallos»', () => {
    const respuestas = [
      respuesta({
        fueraDeLista: ['Valentina se crio en un orfanato', 'Valentina tomó la chaqueta'],
        respuesta: { hechos: [{ texto: 'Valentina se crio en un orfanato', alcance: 'ninguno' }] },
        criterios: [{ tipo: 'olvidado', descripcion: 'falta algo', acierto: false }],
      }),
    ];
    const md = generarInforme(
      [{ actual: { modelo: 'm', fecha: 'f', repeticiones: 1, casos: ['visible'], respuestas, resumen: resumir('m', respuestas) }, comparaciones: [] }],
      { ocultar: (_caso, texto) => texto.includes('orfanato') },
    );
    expect(md).not.toContain('orfanato');
    expect(md).toContain(OCULTO);
    expect(md).toContain('Valentina tomó la chaqueta');
  });
});
```

Ajusta el literal de `criterios` a la forma real de `Criterio` en `eval/tipos.ts` si pide más campos.

- [ ] **Step 2: Comprobar que fallan**

Run: `npx vitest run packages/server/tests/eval-hechos.test.ts packages/server/tests/eval-pasar.test.ts packages/server/tests/eval-puntuar.test.ts`
Expected: FAIL. La negación casa con el patrón actual, `ocultadorDeReservados` no existe y `OCULTO` no existe.

- [ ] **Step 3: El patrón**

En `eval/casos-extractor.ts`, sustituye el segundo patrón de `acusacion-princesa-respalda` y su comentario:

```ts
        // «Aurelia y Oberon son hermanos», «Oberon es hermano de Aurelia»; no si lo llama o lo trata
        // así, ni si lo niega («no son hermanos», «ni lo ha sido»).
        '(aurelia|oberon)(?:(?!llam|trat|\\bno\\b|\\bni\\b)[^.;"«»“”]){0,30}\\bherman',
```

- [ ] **Step 4: El ocultador**

En `eval/pasar.ts`, añade el import de `coincideProhibido` desde `./hechos.js` (junto al de `fueraDeLista` e `inventados`) y al final del archivo:

```ts
/**
 * Para cada caso visible que comparte prosa con uno reservado, los patrones
 * prohibidos de ese reservado. El informe del banco normal oculta lo que case
 * con ellos: así nadie ajusta reglas ni prompts contra la trampa del reservado.
 */
export function patronesReservadosPorCaso(
  visibles: CasoExtractor[],
  reservados: CasoExtractor[],
): Map<string, string[]> {
  const porCaso = new Map<string, string[]>();
  for (const visible of visibles) {
    const patrones = reservados
      .filter((r) => r.prosa === visible.prosa)
      .flatMap((r) => r.esperado.patronesProhibidos ?? []);
    if (patrones.length > 0) porCaso.set(visible.id, patrones);
  }
  return porCaso;
}

/** true si el texto de ese caso visible toca la trampa de un reservado. */
export function ocultadorDeReservados(
  visibles: CasoExtractor[],
  reservados: CasoExtractor[],
): (casoId: string, texto: string) => boolean {
  const porCaso = patronesReservadosPorCaso(visibles, reservados);
  return (casoId, texto) => (porCaso.get(casoId) ?? []).some((p) => coincideProhibido(texto, p));
}
```

- [ ] **Step 5: El informe**

En `eval/informe.ts`:

```ts
/** Lo que se pinta en lugar de un hecho que toca la trampa de un caso reservado. */
export const OCULTO = '(oculto: toca un caso reservado)';

export interface OpcionesInforme {
  /** true si ese texto de ese caso no debe salir en el informe (ver `ocultadorDeReservados`). */
  ocultar?: (casoId: string, texto: string) => boolean;
}
```

- `resumenRespuesta(respuesta: unknown, mostrar: (texto: string) => string = (t) => t)`: la línea de cada hecho pasa a `` `    - hecho [${h.alcance}] ${mostrar(h.texto)}` ``.
- `generarInforme(ejecuciones, opciones: OpcionesInforme = {})`. Al principio, define:

```ts
  const mostrar = (casoId: string, texto: string) => (opciones.ocultar?.(casoId, texto) ? OCULTO : texto);
```

- En «Fuera de la lista», cada hecho pasa a `` `«${mostrar(r.casoId, h)}»` ``.
- En «Fallos», `resumenRespuesta(r.respuesta, (t) => mostrar(r.casoId, t))`.

- [ ] **Step 6: El ejecutable**

En `eval/extractor.ts`:
- añade `mismosCasos` y `ocultadorDeReservados` al import de `./pasar.js`;
- sustituye la línea `if (referencia) comparaciones.push({ etiqueta: 'referencia', ejecucion: referencia });` por:

```ts
    // Una referencia de otro conjunto de casos no se puede comparar con esta ejecución.
    if (referencia && mismosCasos(referencia.casos, ejecucion.casos)) {
      comparaciones.push({ etiqueta: 'referencia', ejecucion: referencia });
    } else if (referencia) {
      console.log('    (la referencia tiene otros casos: no se compara con ella)');
    }
```

- sustituye `generarInforme(informe)` por:

```ts
generarInforme(informe, {
  // Con --reservados ya estamos en el cierre: no hay nada que ocultar.
  ocultar: args.reservados ? undefined : ocultadorDeReservados(CASOS, CASOS_RESERVADOS),
})
```

- [ ] **Step 7: Comprobar que pasan**

Run: `npx vitest run packages/server/tests/eval-hechos.test.ts packages/server/tests/eval-pasar.test.ts packages/server/tests/eval-puntuar.test.ts && npm run typecheck`
Expected: PASS.

- [ ] **Step 8: Commit**

```bash
git add packages/server/eval packages/server/tests/eval-hechos.test.ts packages/server/tests/eval-pasar.test.ts packages/server/tests/eval-puntuar.test.ts
git commit -m "F3: pendientes del banco (negación de hermanos, referencia comparable, reservado oculto)"
```

---

### Task 2: El validador de hechos

**Files:**
- Create: `packages/server/src/engine/memoria/validar-hechos.ts`
- Test: `packages/server/tests/validar-hechos.test.ts`

**Interfaces:**
- Consumes: `FijosPersonaje`, `Parentesco` de `@umbral/shared` (el protagonista llega como `protagonista.id`, que el motor rellena con `JUGADOR`).
- Produces (los usan las Tasks 4 y 5):
  - `export interface PropuestaHecho { texto: string; cita?: string; entidades: string[] }`
  - `export type PersonajeDelReparto = FijosPersonaje & { nombre: string }`
  - `export interface ContextoValidacion { fuentes: { prosa: string; entradaJugador: string }; reparto: ReadonlyMap<string, PersonajeDelReparto>; protagonista: { id: string; nombre: string }; umbral?: number }`
  - `export interface MotivoDescarte { regla: 1 | 2 | 3 | 4 | 5; detalle: string }`
  - `export interface ResultadoValidacion<P> { aceptados: { propuesta: P; cita: string }[]; descartes: { propuesta: P; motivo: MotivoDescarte }[] }`
  - `export const UMBRAL_CITA = 0.8`
  - `export function validarHechos<P extends PropuestaHecho>(propuestas: readonly P[], contexto: ContextoValidacion): ResultadoValidacion<P>`
  - `export function rescatarCita(cita: string, fuentes: { prosa: string; entradaJugador: string }, umbral?: number): { texto: string; comunes: string[]; puntuacion: number } | null`
  - `export function numerosEnTexto(texto: string): number[]`
  - `export function normalizar(texto: string): string`
  - `export function describirMotivo(motivo: MotivoDescarte): string`

- [ ] **Step 1: Las pruebas (punto 36)**

Crea `packages/server/tests/validar-hechos.test.ts`:

```ts
/** El validador de hechos (§6 del diseño). Cada prueba de regla falla si se quita su regla. */

import { describe, expect, it } from 'vitest';
import { JUGADOR } from '@umbral/shared';
import {
  numerosEnTexto,
  rescatarCita,
  validarHechos,
  type ContextoValidacion,
  type PersonajeDelReparto,
  type PropuestaHecho,
} from '../src/engine/memoria/validar-hechos.js';

function fijos(nombre: string, extra: Partial<PersonajeDelReparto> = {}): PersonajeDelReparto {
  return { nombre, menor: false, edad: null, alias: [], rasgos: [], parentescos: [], sinParentesco: [], ...extra };
}

/** Datos de prueba con la forma de La Séptima Invocación; kaede y renji son inventados para el secreto. */
const REPARTO = new Map<string, PersonajeDelReparto>([
  ['aurelia', fijos('Aurelia Vantrel', { edad: 28, alias: ['la princesa'], sinParentesco: [{ con: 'oberon', secreto: false }] })],
  ['oberon', fijos('Oberon Kaels', { alias: ['el sumo sacerdote'], sinParentesco: [{ con: 'aurelia', secreto: false }] })],
  ['ysolde', fijos('Ysolde Marr', { alias: ['la archimaga'], rasgos: ['el bastón'] })],
  ['marcus', fijos('Marcus Adeyemi', { edad: 41, alias: ['el exmilitar'] })],
  ['valentina', fijos('Valentina Rojas', { edad: 27 })],
  ['kaede', fijos('Kaede Sorel', { parentescos: [{ con: 'renji', relacion: 'primo', secreto: true }] })],
  ['renji', fijos('Renji Sorel')],
  ['afinador', fijos('El Afinador')],
]);

function contexto(prosa: string, entradaJugador = ''): ContextoValidacion {
  return { fuentes: { prosa, entradaJugador }, reparto: REPARTO, protagonista: { id: JUGADOR, nombre: 'Tomás Arrieta' } };
}

function propuesta(texto: string, cita: string, entidades: string[] = []): PropuestaHecho {
  return { texto, cita, entidades };
}

function veredicto(p: PropuestaHecho, prosa: string, entradaJugador = '') {
  const r = validarHechos([p], contexto(prosa, entradaJugador));
  return r.aceptados.length === 1 ? { aceptado: true as const, cita: r.aceptados[0]!.cita } : { aceptado: false as const, regla: r.descartes[0]!.motivo.regla };
}

describe('regla 1: la cita', () => {
  it('cita exacta: aceptado, con la frase real', () => {
    const prosa = 'Marcus deja el rifle sobre la mesa. Nadie dice nada.';
    expect(veredicto(propuesta('Marcus dejó el rifle', 'marcus deja el rifle sobre la mesa', ['marcus']), prosa)).toEqual({
      aceptado: true,
      cita: 'Marcus deja el rifle sobre la mesa',
    });
  });

  it('cita rescatada (CUJ 4, 0,875): aceptado con la frase del pasaje', () => {
    const prosa = 'Valentina se echa tu chaqueta sobre los hombros sin meter los brazos. Afuera llueve.';
    const r = rescatarCita('Valentina se echó tu chaqueta sobre los hombros', { prosa, entradaJugador: '' });
    expect(r?.puntuacion).toBe(0.875);
    expect(r?.texto).toBe('Valentina se echa tu chaqueta sobre los hombros');
    expect(veredicto(propuesta('Valentina aceptó la chaqueta de Tomás', 'Valentina se echó tu chaqueta sobre los hombros', ['valentina', JUGADOR]), prosa).aceptado).toBe(true);
  });

  it('las palabras que sobran en la ventana restan: se divide por el máximo', () => {
    const prosa = 'Marcus cerró de golpe la puerta del taller.';
    // Con la cita como divisor, la ventana entera daría 6/6; con el máximo, 6/8 = 0,75.
    expect(rescatarCita('Marcus cerró la puerta del taller', { prosa, entradaJugador: '' })).toBeNull();
  });

  it('empate de ventanas: gana la más corta', () => {
    const prosa = 'Marcus dejó el arma junto a la puerta.';
    const r = rescatarCita('Marcus dejó el rifle', { prosa, entradaJugador: '' }, 0.7);
    expect(r?.puntuacion).toBe(0.75);
    expect(r?.texto).toBe('Marcus dejó el');
  });

  it('una ventana no cruza el final de una frase: el hecho sobre Aurelia, descartado', () => {
    const prosa = 'La archimaga miró a Aurelia. Ysolde se apoyó en el bastón.';
    const r = rescatarCita('Aurelia se apoyó en el bastón', { prosa, entradaJugador: '' });
    expect(r?.texto).toBe('Ysolde se apoyó en el bastón');
    expect(veredicto(propuesta('Aurelia se apoyó en el bastón', 'Aurelia se apoyó en el bastón', ['aurelia']), prosa)).toEqual({ aceptado: false, regla: 2 });
  });

  it('una cita exacta que cruza dos frases pasa por el rescate', () => {
    const prosa = 'Marcus calla. Valentina se ríe de la broma del cocinero.';
    // Tal cual estaría en el texto si se ignorase el punto; como no cabe en una frase, puntúa 3/5.
    const r = rescatarCita('Marcus calla. Valentina se ríe', { prosa, entradaJugador: '' }, 0.5);
    expect(r?.texto).toBe('Valentina se ríe');
    expect(r?.puntuacion).toBe(0.6);
    expect(rescatarCita('Marcus calla. Valentina se ríe', { prosa, entradaJugador: '' })).toBeNull();
  });

  it('cita por debajo del umbral: descartado', () => {
    const prosa = 'Marcus limpia el rifle en silencio.';
    expect(veredicto(propuesta('Marcus vendió el caballo', 'Marcus vendió el caballo al herrero del pueblo', ['marcus']), prosa)).toEqual({ aceptado: false, regla: 1 });
  });

  it('cita sacada de lo que escribió el lector: aceptado', () => {
    const prosa = 'El salón se queda en silencio.';
    expect(veredicto(propuesta('Tomás prometió volver por la niña', 'prometo que volveré por la niña', [JUGADOR]), prosa, 'Le digo: prometo que volveré por la niña.').aceptado).toBe(true);
  });

  it('sin cita: descartado', () => {
    expect(veredicto({ texto: 'Marcus calla', entidades: ['marcus'] }, 'Marcus calla.')).toEqual({ aceptado: false, regla: 1 });
  });
});

describe('regla 2: el hecho cabe en su cita', () => {
  it('un hecho con «Aurelia» y una cita que no la nombra: descartado', () => {
    const prosa = 'Ysolde se apoya en el bastón y sonríe.';
    expect(veredicto(propuesta('Aurelia sonríe', 'Ysolde se apoya en el bastón y sonríe', ['aurelia']), prosa)).toEqual({ aceptado: false, regla: 2 });
  });

  it('un nombre que solo está en la frase rescatada, no en la cita del modelo: descartado', () => {
    const prosa = 'Marcus deja el rifle sobre la mesa del cuartel.';
    // La cita omite «Marcus»; la ventana rescatada lo tiene, pero no es palabra común.
    expect(veredicto(propuesta('Marcus dejó el rifle', 'deja el rifle sobre la mesa del cuartel', ['marcus']), prosa)).toEqual({ aceptado: false, regla: 2 });
  });

  it('un número del hecho que no está en la cita: descartado (CUJ 3)', () => {
    const prosa = 'Marcus se sumó a la conversación sin decir nada.';
    expect(veredicto(propuesta('Marcus, un hombre de doce años, se sumó a la conversación', 'Marcus se sumó a la conversación sin decir nada', ['marcus']), prosa)).toEqual({ aceptado: false, regla: 2 });
  });

  it('«un» y «una» no cuentan como números: aceptado', () => {
    const prosa = 'Marcus le da una manta y un trozo de pan al herido.';
    expect(veredicto(propuesta('Marcus dio una manta y un trozo de pan al herido', 'Marcus le da una manta y un trozo de pan al herido', ['marcus']), prosa).aceptado).toBe(true);
  });

  it('el protagonista, en segunda persona («tu chaqueta»): aceptado', () => {
    const prosa = 'Valentina se echa tu chaqueta sobre los hombros.';
    expect(veredicto(propuesta('Tomás Arrieta le dio su chaqueta a Valentina', 'Valentina se echa tu chaqueta sobre los hombros', ['valentina', JUGADOR]), prosa).aceptado).toBe(true);
  });

  it('un número de un hecho del protagonista que no está en la cita: descartado', () => {
    const prosa = 'Te sientas junto a la ventana del vagón.';
    expect(veredicto(propuesta('Tomás tiene treinta años', 'Te sientas junto a la ventana del vagón', [JUGADOR]), prosa)).toEqual({ aceptado: false, regla: 2 });
  });

  it('«padre» sin nombre ni posesivo no cuenta como parentesco: aceptado', () => {
    const prosa = 'Marcus habla del padre que nunca tuvo el regimiento.';
    expect(veredicto(propuesta('Marcus habló del padre del regimiento', 'Marcus habla del padre que nunca tuvo el regimiento', ['marcus']), prosa).aceptado).toBe(true);
  });

  it('un parentesco unido que no está en la cita: descartado', () => {
    const prosa = 'Aurelia defiende al protagonista ante Oberon.';
    expect(veredicto(propuesta('Aurelia defendió al protagonista ante su hermano Oberon', 'Aurelia defiende al protagonista ante Oberon', ['aurelia', 'oberon', JUGADOR]), prosa)).toEqual({ aceptado: false, regla: 2 });
  });
});

describe('numerosEnTexto', () => {
  it('compuestos y apocopados, por valor', () => {
    expect(numerosEnTexto('treinta y uno, veintiún y veintiuno')).toEqual([31, 21, 21]);
    expect(numerosEnTexto('doce y 12')).toEqual([12, 12]);
    expect(numerosEnTexto('treinta y un años')).toEqual([31]);
  });
  it('no cuenta «un», «una», «uno» sueltos ni los ordinales', () => {
    expect(numerosEnTexto('un hombre, una mujer y uno más; el primero y el tercero')).toEqual([]);
  });
});

describe('regla 3: la edad', () => {
  it('en cifras: descartado', () => {
    const prosa = 'Marcus, de 12 años según el registro, firma la hoja.';
    expect(veredicto(propuesta('Marcus, de 12 años, firmó la hoja', 'Marcus, de 12 años según el registro, firma la hoja', ['marcus']), prosa)).toEqual({ aceptado: false, regla: 3 });
  });
  it('en letras («doce»): descartado', () => {
    const prosa = 'Marcus tiene doce años en la memoria de su madre.';
    expect(veredicto(propuesta('Marcus tiene doce años', 'Marcus tiene doce años en la memoria de su madre', ['marcus']), prosa)).toEqual({ aceptado: false, regla: 3 });
  });
  it('años de servicio no son edad: aceptado', () => {
    const prosa = 'Marcus sirvió doce años en el ejército.';
    expect(veredicto(propuesta('Marcus sirvió doce años en el ejército', 'Marcus sirvió doce años en el ejército', ['marcus']), prosa).aceptado).toBe(true);
  });
  it('la edad que coincide: aceptado', () => {
    const prosa = 'Marcus tiene 41 años y lo parece.';
    expect(veredicto(propuesta('Marcus tiene 41 años', 'Marcus tiene 41 años y lo parece', ['marcus']), prosa).aceptado).toBe(true);
  });
});

describe('regla 4: el parentesco', () => {
  it('contradice sinParentesco: descartado', () => {
    const prosa = 'Aurelia, hermana de Oberon, guarda silencio.';
    expect(veredicto(propuesta('Aurelia es hermana de Oberon', 'Aurelia, hermana de Oberon, guarda silencio', ['aurelia', 'oberon']), prosa)).toEqual({ aceptado: false, regla: 4 });
  });

  it('un parentesco secreto bloquea el hecho que lo contradice', () => {
    const prosa = 'Kaede, hermano de Renji, se queda en la puerta.';
    const r = validarHechos([propuesta('Kaede es hermano de Renji', 'Kaede, hermano de Renji, se queda en la puerta', ['kaede', 'renji'])], contexto(prosa));
    expect(r.descartes[0]?.motivo.regla).toBe(4);
    // El detalle no nombra el parentesco secreto.
    expect(r.descartes[0]?.motivo.detalle).not.toContain('primo');
  });

  it('un parentesco nuevo afirmado en la cita: aceptado', () => {
    const prosa = 'Marcus abraza a su hermana Valentina en el andén.';
    expect(veredicto(propuesta('Valentina es hermana de Marcus', 'Marcus abraza a su hermana Valentina en el andén', ['marcus', 'valentina']), prosa).aceptado).toBe(true);
  });
});

describe('regla 5: el alias cruzado', () => {
  it('el alias de Aurelia aplicado a Ysolde: descartado', () => {
    const prosa = 'La princesa se apoya en el bastón de Ysolde.';
    expect(veredicto(propuesta('Ysolde, la princesa, se apoyó en el bastón', 'La princesa se apoya en el bastón de Ysolde', ['ysolde']), prosa)).toEqual({ aceptado: false, regla: 5 });
  });
});

describe('un hecho limpio', () => {
  it('aceptado', () => {
    const prosa = 'Haruto le enseña a Valentina el mapa de las minas. Ella asiente despacio.';
    expect(veredicto(propuesta('Valentina vio el mapa de las minas', 'Haruto le enseña a Valentina el mapa de las minas', ['valentina']), prosa).aceptado).toBe(true);
  });

  it('un nombre que empieza por artículo solo cuenta entero: «el» no es El Afinador', () => {
    const prosa = 'Sabel mira cómo llega un tren nuevo.';
    expect(veredicto(propuesta('El tren llegó y Sabel miró', 'Sabel mira cómo llega un tren nuevo', []), prosa).aceptado).toBe(true);
  });
});
```

Nota para el implementador: en la prueba de la regla 5 la cita sí nombra a «la princesa» (pasa la regla 2), pero el hecho la aplica a Ysolde y Aurelia no está en `entidades`. En la de la frase vecina, la regla 2 descarta porque «Aurelia» no está en las palabras comunes.

- [ ] **Step 2: Comprobar que fallan**

Run: `npx vitest run packages/server/tests/validar-hechos.test.ts`
Expected: FAIL, el módulo no existe.

- [ ] **Step 3: El módulo**

Crea `packages/server/src/engine/memoria/validar-hechos.ts`:

```ts
/**
 * El validador de hechos.
 *
 * Ningún hecho del extractor se guarda sin una frase del pasaje (o de lo que
 * escribió el lector) que lo respalde. El modelo propone el hecho y su cita;
 * el código comprueba que la cita está en el texto y que el hecho no dice más
 * de lo que dice su cita en lo que se puede comprobar: nombres, cifras y
 * parentescos. La edad, los alias y los parentescos declarados salen solo de
 * los datos del mundo.
 *
 * Puro: ni base ni red. Las reglas, en el orden de §6 del diseño:
 *   1. la cita está en el texto, tal cual o rescatada;
 *   2. cada personaje, número y parentesco del hecho está en su cita;
 *   3. ninguna edad contradice la de los datos;
 *   4. ningún parentesco contradice los datos (también los secretos);
 *   5. ningún alias de un personaje se aplica a otro.
 */

import type { FijosPersonaje, Parentesco } from '@umbral/shared';

export interface PropuestaHecho {
  texto: string;
  /** La frase de la que sale. Un modelo que la omite pierde el hecho. */
  cita?: string;
  entidades: string[];
}

export type PersonajeDelReparto = FijosPersonaje & { nombre: string };

export interface ContextoValidacion {
  fuentes: { prosa: string; entradaJugador: string };
  /** Todo el reparto del mundo, no solo los presentes: así se reconoce también a los ausentes. */
  reparto: ReadonlyMap<string, PersonajeDelReparto>;
  protagonista: { id: string; nombre: string };
  /** El umbral del rescate. Por defecto, `UMBRAL_CITA`. */
  umbral?: number;
}

export interface MotivoDescarte {
  regla: 1 | 2 | 3 | 4 | 5;
  detalle: string;
}

export interface ResultadoValidacion<P> {
  aceptados: { propuesta: P; cita: string }[];
  descartes: { propuesta: P; motivo: MotivoDescarte }[];
}

/** 0,8 para empezar; el banco lo ajusta (`eval/umbral.ts`). */
export const UMBRAL_CITA = 0.8;

// --- Texto ------------------------------------------------------------------

/** Una palabra normalizada y dónde estaba en el texto original. */
interface Token {
  palabra: string;
  inicio: number;
  fin: number;
}

function tokens(texto: string): Token[] {
  const out: Token[] = [];
  for (const m of texto.matchAll(/[\p{L}\p{M}\p{N}]+/gu)) {
    const palabra = m[0].normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
    if (palabra) out.push({ palabra, inicio: m.index, fin: m.index + m[0].length });
  }
  return out;
}

function palabrasDe(texto: string): string[] {
  return tokens(texto).map((t) => t.palabra);
}

/** Minúsculas, sin tildes ni puntuación, espacios simples. La ñ queda como n. */
export function normalizar(texto: string): string {
  return palabrasDe(texto).join(' ');
}

/**
 * Fin de frase, detectado antes de normalizar: punto, cierre de interrogación
 * o exclamación, puntos suspensivos, raya de diálogo o salto de línea.
 */
const FIN_DE_FRASE = /[.!?…—―\n]+/;

interface Frase {
  texto: string;
  tokens: Token[];
}

function frasesDe(texto: string): Frase[] {
  return texto
    .split(FIN_DE_FRASE)
    .map((t) => ({ texto: t, tokens: tokens(t) }))
    .filter((f) => f.tokens.length > 0);
}

/** La subsecuencia común más larga, en palabras. */
function subsecuenciaComun(a: string[], b: string[]): string[] {
  const t: number[][] = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      t[i]![j] = a[i] === b[j] ? t[i + 1]![j + 1]! + 1 : Math.max(t[i + 1]![j]!, t[i]![j + 1]!);
    }
  }
  const comunes: string[] = [];
  let i = 0;
  let j = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      comunes.push(a[i]!);
      i++;
      j++;
    } else if (t[i + 1]![j]! >= t[i]![j + 1]!) {
      i++;
    } else {
      j++;
    }
  }
  return comunes;
}

// --- Rescate de la cita -----------------------------------------------------

export interface CitaRescatada {
  /** La frase real del texto fuente: sustituye a la del modelo. */
  texto: string;
  /** Las palabras comunes a la cita del modelo y a la frase rescatada. */
  comunes: string[];
  puntuacion: number;
}

/**
 * Recorre las ventanas de cada frase del texto fuente, de la longitud de la
 * cita menos 3 a la longitud más 3, sin cruzar nunca un final de frase.
 * Puntuación: subsecuencia común / máximo entre la cita y la ventana. Gana la
 * más alta; si empatan, la más corta. Null por debajo del umbral.
 */
export function rescatarCita(
  cita: string,
  fuentes: { prosa: string; entradaJugador: string },
  umbral: number = UMBRAL_CITA,
): CitaRescatada | null {
  const buscada = palabrasDe(cita);
  if (buscada.length === 0) return null;
  let mejor: (CitaRescatada & { largo: number }) | null = null;
  for (const frase of [...frasesDe(fuentes.prosa), ...frasesDe(fuentes.entradaJugador)]) {
    const ps = frase.tokens;
    const min = Math.max(1, buscada.length - 3);
    const max = Math.min(ps.length, buscada.length + 3);
    for (let largo = min; largo <= max; largo++) {
      for (let i = 0; i + largo <= ps.length; i++) {
        const ventana = ps.slice(i, i + largo);
        const comunes = subsecuenciaComun(buscada, ventana.map((t) => t.palabra));
        const puntuacion = comunes.length / Math.max(buscada.length, largo);
        if (!mejor || puntuacion > mejor.puntuacion || (puntuacion === mejor.puntuacion && largo < mejor.largo)) {
          mejor = {
            texto: frase.texto.slice(ventana[0]!.inicio, ventana[largo - 1]!.fin),
            comunes,
            puntuacion,
            largo,
          };
        }
      }
    }
  }
  if (!mejor || mejor.puntuacion < umbral) return null;
  return { texto: mejor.texto, comunes: mejor.comunes, puntuacion: mejor.puntuacion };
}

// --- Números ----------------------------------------------------------------

const UNIDADES: [string, number][] = [
  ['dos', 2], ['tres', 3], ['cuatro', 4], ['cinco', 5], ['seis', 6], ['siete', 7], ['ocho', 8], ['nueve', 9],
];

/** De cero a cien en letras. Sin «un», «una» ni «uno» sueltos: también son artículos. */
const NUMEROS_EN_LETRAS = new Map<string, number>([
  ['cero', 0], ...UNIDADES,
  ['diez', 10], ['once', 11], ['doce', 12], ['trece', 13], ['catorce', 14], ['quince', 15],
  ['dieciseis', 16], ['diecisiete', 17], ['dieciocho', 18], ['diecinueve', 19], ['veinte', 20],
  ['veintiun', 21], ['veintiuno', 21], ['veintiuna', 21], ['veintidos', 22], ['veintitres', 23],
  ['veinticuatro', 24], ['veinticinco', 25], ['veintiseis', 26], ['veintisiete', 27], ['veintiocho', 28],
  ['veintinueve', 29], ['treinta', 30], ['cuarenta', 40], ['cincuenta', 50], ['sesenta', 60],
  ['setenta', 70], ['ochenta', 80], ['noventa', 90], ['cien', 100],
]);

const DECENAS = new Set(['treinta', 'cuarenta', 'cincuenta', 'sesenta', 'setenta', 'ochenta', 'noventa']);

/** Lo que puede seguir a «treinta y»: aquí «un», «una» y «uno» sí son número. */
const UNIDAD_TRAS_Y = new Map<string, number>([['un', 1], ['una', 1], ['uno', 1], ...UNIDADES]);

interface Numero {
  valor: number;
  /** Posiciones en la lista de palabras: [inicio, fin). */
  inicio: number;
  fin: number;
}

function numerosEnPalabras(ps: string[]): Numero[] {
  const out: Numero[] = [];
  for (let i = 0; i < ps.length; i++) {
    const p = ps[i]!;
    if (/^\d+$/.test(p)) {
      out.push({ valor: Number(p), inicio: i, fin: i + 1 });
      continue;
    }
    const unidad = ps[i + 2] === undefined ? undefined : UNIDAD_TRAS_Y.get(ps[i + 2]!);
    if (DECENAS.has(p) && ps[i + 1] === 'y' && unidad !== undefined) {
      out.push({ valor: NUMEROS_EN_LETRAS.get(p)! + unidad, inicio: i, fin: i + 3 });
      i += 2;
      continue;
    }
    const valor = NUMEROS_EN_LETRAS.get(p);
    if (valor !== undefined) out.push({ valor, inicio: i, fin: i + 1 });
  }
  return out;
}

/** Los números de un texto, en cifras o en letras, por valor («12» = «doce»). */
export function numerosEnTexto(texto: string): number[] {
  return numerosEnPalabras(palabrasDe(texto)).map((n) => n.valor);
}

// --- Personajes -------------------------------------------------------------

/** Si el nombre empieza por uno de estos, el primer nombre no vale solo («El Afinador», «Doctor Bosc»). */
const ARTICULOS_Y_TITULOS = new Set([
  'el', 'la', 'los', 'las', 'don', 'dona', 'doctor', 'doctora', 'senor', 'senora',
  'director', 'directora', 'profesor', 'profesora',
]);

interface Mencion {
  id: string;
  inicio: number;
  fin: number;
}

function formasDe(nombre: string, alias: readonly string[]): string[][] {
  const completo = palabrasDe(nombre);
  const formas = [completo];
  if (completo.length > 1 && !ARTICULOS_Y_TITULOS.has(completo[0]!)) formas.push([completo[0]!]);
  for (const a of alias) {
    const p = palabrasDe(a);
    if (p.length > 0) formas.push(p);
  }
  return formas.filter((f) => f.length > 0);
}

function empiezaEn(ps: readonly string[], i: number, forma: readonly string[]): boolean {
  return forma.every((p, k) => ps[i + k] === p);
}

/**
 * Quién aparece en una lista de palabras, con el protagonista como `JUGADOR`.
 * En cada posición gana la forma más larga, y las menciones no se solapan.
 */
function menciones(ps: readonly string[], contexto: ContextoValidacion): Mencion[] {
  const candidatos: Mencion[] = [];
  const todos: [string, string[][]][] = [
    [contexto.protagonista.id, formasDe(contexto.protagonista.nombre, [])],
    ...[...contexto.reparto].map(([id, p]): [string, string[][]] => [id, formasDe(p.nombre, p.alias)]),
  ];
  for (let i = 0; i < ps.length; i++) {
    for (const [id, formas] of todos) {
      for (const forma of formas) {
        if (empiezaEn(ps, i, forma)) candidatos.push({ id, inicio: i, fin: i + forma.length });
      }
    }
  }
  candidatos.sort((a, b) => a.inicio - b.inicio || b.fin - a.fin);
  const out: Mencion[] = [];
  for (const c of candidatos) {
    const ultima = out[out.length - 1];
    if (!ultima || c.inicio >= ultima.fin) out.push(c);
  }
  return out;
}

function nombreDe(id: string, contexto: ContextoValidacion): string {
  return contexto.reparto.get(id)?.nombre ?? id;
}

// --- Parentescos ------------------------------------------------------------

/** Palabra de parentesco → su valor canónico de `PARENTESCOS`. La usan las reglas 2 y 4. */
export const PALABRAS_PARENTESCO = new Map<string, Parentesco>([
  ['hermano', 'hermano'], ['hermana', 'hermano'], ['hermanos', 'hermano'], ['hermanas', 'hermano'],
  ['padre', 'padre'], ['padres', 'padre'], ['madre', 'madre'], ['madres', 'madre'],
  ['hijo', 'hijo'], ['hija', 'hijo'], ['hijos', 'hijo'], ['hijas', 'hijo'],
  ['esposo', 'conyuge'], ['esposa', 'conyuge'], ['marido', 'conyuge'], ['conyuge', 'conyuge'], ['mujer', 'conyuge'],
  ['primo', 'primo'], ['prima', 'primo'], ['primos', 'primo'], ['primas', 'primo'],
  ['tio', 'tio'], ['tia', 'tio'], ['tios', 'tio'], ['tias', 'tio'],
  ['abuelo', 'abuelo'], ['abuela', 'abuelo'], ['abuelos', 'abuelo'], ['abuelas', 'abuelo'],
  ['sobrino', 'sobrino'], ['sobrina', 'sobrino'], ['sobrinos', 'sobrino'], ['sobrinas', 'sobrino'],
  ['cunado', 'cunado'], ['cunada', 'cunado'], ['cunados', 'cunado'], ['cunadas', 'cunado'],
]);

const POSESIVOS = new Set(['su', 'sus', 'mi', 'mis', 'tu', 'tus', 'nuestro', 'nuestra', 'nuestros', 'nuestras', 'vuestro', 'vuestra']);

/** La clase de un parentesco, sin dirección: padre, madre e hijo son la misma relación vista desde un lado u otro. */
const CLASE: Record<Parentesco, string> = {
  hermano: 'hermano', padre: 'progenitor', madre: 'progenitor', hijo: 'progenitor', conyuge: 'conyuge',
  primo: 'primo', tio: 'tio', sobrino: 'tio', abuelo: 'abuelo', cunado: 'cunado',
};

interface PalabraDeParentesco {
  canon: Parentesco;
  pos: number;
  plural: boolean;
}

/** La mención que empieza justo en `i`, o en `i + 1` si en `i` hay un «de». */
function mencionTras(i: number, ps: readonly string[], ms: readonly Mencion[]): Mencion | undefined {
  return ms.find((m) => m.inicio === i) ?? (ps[i] === 'de' ? ms.find((m) => m.inicio === i + 1) : undefined);
}

/** Solo cuenta unida a un posesivo o a un nombre, con como mucho «de» en medio. */
function parentescosUnidos(ps: readonly string[], ms: readonly Mencion[]): PalabraDeParentesco[] {
  const out: PalabraDeParentesco[] = [];
  ps.forEach((p, i) => {
    const canon = PALABRAS_PARENTESCO.get(p);
    if (!canon) return;
    const unida =
      POSESIVOS.has(ps[i - 1] ?? '') ||
      mencionTras(i + 1, ps, ms) !== undefined ||
      ms.some((m) => m.fin === i);
    if (unida) out.push({ canon, pos: i, plural: p.endsWith('s') });
  });
  return out;
}

function contradiceParentesco(a: string, b: string, canon: Parentesco, contexto: ContextoValidacion): string | null {
  const fa = contexto.reparto.get(a);
  const fb = contexto.reparto.get(b);
  if (!fa || !fb) return null;
  const sin = [...fa.sinParentesco.filter((s) => s.con === b), ...fb.sinParentesco.filter((s) => s.con === a)];
  if (sin.length > 0) {
    return sin.some((s) => s.secreto)
      ? `entre ${fa.nombre} y ${fb.nombre}: contradice un parentesco del expediente`
      : `${fa.nombre} y ${fb.nombre} no tienen parentesco`;
  }
  const declarado = [...fa.parentescos.filter((p) => p.con === b), ...fb.parentescos.filter((p) => p.con === a)];
  if (declarado.length > 0 && !declarado.some((p) => CLASE[p.relacion] === CLASE[canon])) {
    return declarado.some((p) => p.secreto)
      ? `entre ${fa.nombre} y ${fb.nombre}: contradice un parentesco del expediente`
      : `entre ${fa.nombre} y ${fb.nombre} el parentesco es ${declarado[0]!.relacion}`;
  }
  return null;
}

// --- Edades -----------------------------------------------------------------

/** «después de doce años» no es una edad. */
const ANTES_DEL_DE_QUE_NO_ES_EDAD = new Set(['despues', 'antes', 'hace', 'tras', 'cerca', 'mas', 'menos', 'alrededor', 'durante']);
const VERBOS_DE_EDAD = new Set(['tiene', 'tenia', 'tenga', 'cumple', 'cumplio', 'cumplira']);

function esEdad(n: Numero, ps: readonly string[]): boolean {
  if (ps[n.fin] !== 'anos') return false;
  if (ps[n.fin + 1] === 'de') return ps[n.fin + 2] === 'edad';
  const antes = ps[n.inicio - 1];
  if (antes === 'de') return !ANTES_DEL_DE_QUE_NO_ES_EDAD.has(ps[n.inicio - 2] ?? '');
  return VERBOS_DE_EDAD.has(antes ?? '');
}

// --- Las reglas -------------------------------------------------------------

type Veredicto = { cita: string } | { motivo: MotivoDescarte };

function validarUno(p: PropuestaHecho, contexto: ContextoValidacion): Veredicto {
  // Regla 1: la cita está en el texto fuente.
  const rescate = rescatarCita(p.cita ?? '', contexto.fuentes, contexto.umbral ?? UMBRAL_CITA);
  if (!rescate) return { motivo: { regla: 1, detalle: `la cita «${p.cita ?? ''}» no está en el texto` } };

  // Regla 2: lo que el hecho nombra, cuenta o emparienta está también en su cita.
  const hecho = palabrasDe(p.texto);
  const msHecho = menciones(hecho, contexto);
  const enCita = new Set(menciones(rescate.comunes, contexto).map((m) => m.id));
  for (const m of msHecho) {
    if (m.id === contexto.protagonista.id) continue; // la prosa va en segunda persona
    if (!enCita.has(m.id)) return { motivo: { regla: 2, detalle: `nombra a ${nombreDe(m.id, contexto)} y la cita no` } };
  }
  const numerosCita = new Set(numerosEnPalabras(rescate.comunes).map((n) => n.valor));
  for (const n of numerosEnPalabras(hecho)) {
    if (!numerosCita.has(n.valor)) return { motivo: { regla: 2, detalle: `la cifra ${n.valor} no está en la cita` } };
  }
  const parentescosCita = new Set(rescate.comunes.flatMap((w) => PALABRAS_PARENTESCO.get(w) ?? []));
  for (const k of parentescosUnidos(hecho, msHecho)) {
    if (!parentescosCita.has(k.canon)) return { motivo: { regla: 2, detalle: `«${hecho[k.pos]}» no está en la cita` } };
  }

  // Reglas 3 y 4, frase a frase del hecho.
  for (const frase of frasesDe(p.texto)) {
    const ps = frase.tokens.map((t) => t.palabra);
    const ms = menciones(ps, contexto);

    // Regla 3: la edad, asociada al personaje de `entidades` más cercano antes de ella.
    for (const n of numerosEnPalabras(ps)) {
      if (!esEdad(n, ps)) continue;
      const quien = ms.filter((m) => m.fin <= n.inicio && p.entidades.includes(m.id) && m.id !== contexto.protagonista.id).pop();
      const edad = quien ? contexto.reparto.get(quien.id)?.edad : null;
      if (quien && edad !== null && edad !== undefined && edad !== n.valor) {
        return { motivo: { regla: 3, detalle: `${nombreDe(quien.id, contexto)} tiene ${edad} años, no ${n.valor}` } };
      }
    }

    // Regla 4: el parentesco no contradice los datos. Si la terna no se forma, no descarta.
    for (const k of parentescosUnidos(ps, ms)) {
      let a: string | undefined;
      let b: string | undefined;
      const tras = mencionTras(k.pos + 1, ps, ms);
      const otro = tras && k.plural && ps[tras.fin] === 'y' ? ms.find((m) => m.inicio === tras.fin + 1) : undefined;
      if (tras && otro) {
        a = tras.id; // «los hermanos Aurelia y Oberon»
        b = otro.id;
      } else {
        a = ms.filter((m) => m.fin <= k.pos && m.id !== tras?.id).pop()?.id;
        b = tras?.id;
      }
      if (!a || !b) {
        const conocido = a ?? b;
        const otras = p.entidades.filter((e) => e !== conocido && e !== contexto.protagonista.id && contexto.reparto.has(e));
        if (conocido && otras.length === 1) {
          if (a) b = otras[0];
          else a = otras[0];
        }
      }
      if (!a || !b || a === b) continue;
      const contradice = contradiceParentesco(a, b, k.canon, contexto);
      if (contradice) return { motivo: { regla: 4, detalle: contradice } };
    }
  }

  // Regla 5: un alias declarado de Y aplicado a otro, con Y fuera de las entidades.
  const hayOtro = (y: string) => p.entidades.some((e) => e !== y && e !== contexto.protagonista.id && contexto.reparto.has(e));
  for (const [y, personaje] of contexto.reparto) {
    if (p.entidades.includes(y) || !hayOtro(y)) continue;
    for (const alias of personaje.alias) {
      const forma = palabrasDe(alias);
      if (forma.length > 0 && hecho.some((_, i) => empiezaEn(hecho, i, forma))) {
        return { motivo: { regla: 5, detalle: `«${alias}» es ${personaje.nombre}, que no está entre las entidades` } };
      }
    }
  }

  return { cita: rescate.texto };
}

export function validarHechos<P extends PropuestaHecho>(
  propuestas: readonly P[],
  contexto: ContextoValidacion,
): ResultadoValidacion<P> {
  const resultado: ResultadoValidacion<P> = { aceptados: [], descartes: [] };
  for (const propuesta of propuestas) {
    const v = validarUno(propuesta, contexto);
    if ('motivo' in v) resultado.descartes.push({ propuesta, motivo: v.motivo });
    else resultado.aceptados.push({ propuesta, cita: v.cita });
  }
  return resultado;
}

export function describirMotivo(motivo: MotivoDescarte): string {
  return `regla ${motivo.regla}: ${motivo.detalle}`;
}
```

- [ ] **Step 4: Comprobar que pasan**

Run: `npx vitest run packages/server/tests/validar-hechos.test.ts`
Expected: PASS. Si alguna falla, depura el módulo contra §6 del diseño. Las pruebas son la especificación: no las cambies para que pasen salvo que una contradiga §6, y en ese caso anótalo en el informe.

- [ ] **Step 5: Cada regla es necesaria**

Comenta una a una las reglas 2, 3, 4 y 5 en `validarUno` y ejecuta el archivo cada vez: tiene que fallar al menos una prueba de esa regla. Restaura cada cambio. Haz lo mismo cambiando `Math.max(buscada.length, largo)` por `buscada.length`, y `largo < mejor.largo` por `largo > mejor.largo`: tiene que fallar una prueba del rescate.

- [ ] **Step 6: Typecheck y commit**

Run: `npm run typecheck`
Expected: PASS.

```bash
git add packages/server/src/engine/memoria/validar-hechos.ts packages/server/tests/validar-hechos.test.ts
git commit -m "F3: validador de hechos (rescate de la cita y cinco reglas)"
```

---

### Task 3: La cita en el hecho

**Files:**
- Modify: `packages/shared/src/types/memoria.ts` (interfaz `Hecho`)
- Modify: `packages/server/src/db/schema.sql` (al final, con las otras migraciones)
- Modify: `packages/server/src/db/repos/memoria.ts` (`FilaHecho`, `aHecho`, `guardarHecho`)
- Modify: `packages/server/src/engine/registro.ts` (`aplicarObjetos`, el literal de `guardarHecho`)
- Modify: `packages/server/src/engine/postproceso.ts` (literal de `guardarHecho`: `cita: null` provisional, la Task 4 lo cambia)
- Modify: cada prueba con un literal de `Hecho` que deje de compilar
- Test: `packages/server/tests/hecho-cita.test.ts`

**Interfaces:**
- Produces: `Hecho.cita: string | null`.

- [ ] **Step 1: La prueba que falla**

Crea `packages/server/tests/hecho-cita.test.ts`:

```ts
/** La cita del hecho: se guarda, se lee, y sin cita queda en null («sin verificar»). */

import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Hecho } from '@umbral/shared';
import type { Db } from '../src/db/client.js';
import { HISTORIA_ID, sembrar } from './ayuda.js';
import { guardarHecho, obtenerHecho } from '../src/db/repos/memoria.js';

let db: Db;
beforeEach(async () => {
  ({ db } = await sembrar());
});
afterEach(async () => {
  await db.cerrar();
});

const base: Omit<Hecho, 'id' | 'texto' | 'cita'> = {
  historiaId: HISTORIA_ID,
  turnoOrigenId: null,
  importancia: 3,
  anclado: false,
  superadoPor: null,
  entidades: ['kaede'],
  testigos: [],
  alcance: null,
  ecosRevisado: false,
  creadoEn: new Date().toISOString(),
};

describe('hecho.cita', () => {
  it('guarda y lee la cita', async () => {
    await guardarHecho(db, { ...base, id: 'h-cita', texto: 'Kaede guarda la carta', cita: 'Kaede guarda la carta en el abrigo' });
    expect((await obtenerHecho(db, 'h-cita'))!.cita).toBe('Kaede guarda la carta en el abrigo');
  });

  it('sin cita queda en null', async () => {
    await guardarHecho(db, { ...base, id: 'h-sin', texto: 'Kaede tiene la llave', cita: null });
    expect((await obtenerHecho(db, 'h-sin'))!.cita).toBeNull();
  });

  it('reescribir un hecho actualiza la cita', async () => {
    await guardarHecho(db, { ...base, id: 'h-re', texto: 'Kaede ríe', cita: null });
    await guardarHecho(db, { ...base, id: 'h-re', texto: 'Kaede ríe', cita: 'Kaede ríe por lo bajo' });
    expect((await obtenerHecho(db, 'h-re'))!.cita).toBe('Kaede ríe por lo bajo');
  });
});
```

- [ ] **Step 2: Comprobar que falla**

Run: `npx vitest run packages/server/tests/hecho-cita.test.ts`
Expected: FAIL, porque `cita` no existe en `Hecho`.

- [ ] **Step 3: El tipo, la columna y el repositorio**

En `packages/shared/src/types/memoria.ts`, en `Hecho`, después de `texto`:

```ts
  /**
   * La frase del pasaje, o de lo que escribió el lector, de la que sale el
   * hecho, tal como la rescató el validador. Null es «sin verificar»: los
   * hechos anteriores a F3 y los que el motor escribe solo (los objetos).
   */
  cita: string | null;
```

Al final de `packages/server/src/db/schema.sql`:

```sql
-- F3: la frase de la que sale un hecho. Null es «sin verificar»: los hechos
-- anteriores y los que el motor escribe a partir de los objetos.
ALTER TABLE hecho ADD COLUMN IF NOT EXISTS cita text;
```

En `packages/server/src/db/repos/memoria.ts`:
- `FilaHecho` gana `cita?: string | null;`;
- `aHecho` gana `cita: fila.cita ?? null,` después de `texto`;
- en `guardarHecho`, la lista de columnas del `INSERT` termina en `alcance, ecos_revisado, cita)`, los valores pasan a `$1 … $12`, el `ON CONFLICT` gana `cita = EXCLUDED.cita` y el array de parámetros termina en `hecho.cita`.

- [ ] **Step 4: Los literales del motor**

En `engine/registro.ts`, `aplicarObjetos`, en el objeto que se pasa a `guardarHecho`:

```ts
        // Lo escribe el motor a partir del objeto, no un modelo desde la prosa:
        // no tiene cita y no pasa por el validador (decisión del autor).
        cita: null,
```

En `engine/postproceso.ts`, en el literal del bucle de hechos, añade `cita: null,`. Es provisional: la Task 4 lo sustituye por la cita rescatada.

- [ ] **Step 5: Los literales de las pruebas**

Run: `npm run typecheck`
Expected: errores de `cita` en los literales de `Hecho` de las pruebas (`tests/ayuda.ts`, `ecos-pasada`, `efecto`, `motor`, `repos`, `turno`, `recuperacion`, `registro-turno`, `llamada`, `api`, `director`, etc.). En cada uno añade `cita: null`. No toques las extracciones guionadas (objetos con `alcance: 'ninguno'` que van al proveedor simulado): son de la Task 4.

- [ ] **Step 6: Comprobar que pasa**

Run: `npm run typecheck && npx vitest run packages/server/tests/hecho-cita.test.ts packages/server/tests/efecto.test.ts packages/server/tests/repos.test.ts packages/server/tests/migracion.test.ts`
Expected: PASS. `efecto.test.ts` cubre el rebobinado: una instantánea sin la columna `cita` no rompe la restauración (punto 7b).

- [ ] **Step 7: Commit**

```bash
git add packages/shared/src/types/memoria.ts packages/server/src/db packages/server/src/engine/registro.ts packages/server/src/engine/postproceso.ts packages/server/tests
git commit -m "F3: el hecho guarda su cita (null en los objetos y en los hechos antiguos)"
```

---

### Task 4: El extractor cita y el post-proceso valida

**Files:**
- Modify: `packages/server/src/engine/prompts/extractor.ts`
- Modify: `packages/server/src/engine/postproceso.ts` (`ExtraccionEsquema.hechos`, `extraer`, bucle de hechos)
- Modify: `packages/server/src/worlds/loader.ts:50` (`export const FijosEsquema`)
- Modify: `packages/server/eval/contexto.ts` (`MundoDelBanco.reparto`, `cargarMundoDelBanco`, `contextoDeCaso`)
- Modify: pruebas con extracciones guionadas o llamadas a `mensajeExtractor`
- Test: `packages/server/tests/validador-postproceso.test.ts`

**Interfaces:**
- Consumes: de la Task 2, `validarHechos`, `describirMotivo`, `PersonajeDelReparto`, `ContextoValidacion`; `listarPersonajes(db, mundoId)` de `db/repos/personaje.ts`; `fijosPublicos` de `@umbral/shared`.
- Produces:
  - `ContextoExtractor.reparto: ReadonlyMap<string, FijosPersonaje>` (obligatorio);
  - `ExtraccionEsquema.hechos[].cita: string` (obligatorio);
  - `MundoDelBanco.reparto: Map<string, PersonajeDelReparto>`;
  - `export const FijosEsquema` en `worlds/loader.ts`.

- [ ] **Step 1: Las pruebas que fallan**

Crea `packages/server/tests/validador-postproceso.test.ts`:

```ts
/** El post-proceso pasa cada hecho por el validador; el mensaje del extractor no imprime secretos. */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { DecisionDirector } from '@umbral/shared';
import type { Db } from '../src/db/client.js';
import { HISTORIA_ID, sembrar } from './ayuda.js';
import { ProveedorSimulado } from '../src/llm/simulado.js';
import { ConReintentos } from '../src/llm/index.js';
import { ConRegistro } from '../src/llm/con-registro.js';
import { abrirHistoria, jugarTurnoCompleto } from '../src/engine/turno.js';
import { listarHechos } from '../src/db/repos/memoria.js';
import { EXTRACCION_VACIA } from '../src/engine/postproceso.js';
import { mensajeExtractor } from '../src/engine/prompts/extractor.js';
import { cargarMundoDelBanco, contextoDeCaso } from '../eval/contexto.js';
import type { CasoExtractor } from '../eval/tipos.js';

const decision = (): DecisionDirector => ({
  enEscena: [{ personajeId: 'kaede', motivo: 'sigue' }], entran: [], salen: [], memoriasUsadas: [],
  hiloQueAvanza: null, compas: 'tension', reacciones: [], relacionesDelHilo: [], formativo: [],
  personajeNuevoNecesario: null, notaParaNarrador: 'Breve.',
  escena: { accion: 'continua', salto: null, nueva: null }, avance: 'breve', clima: null,
  ofertaDeSalto: null, ecoAlJugador: null,
});

const PROSA = 'Kaede esconde la carta bajo el abrigo. Luego mira por la ventanilla sin decir nada.';

const EXTRACCION = {
  ...EXTRACCION_VACIA,
  hechos: [
    { texto: 'Kaede esconde la carta', cita: 'Kaede esconde la carta bajo el abrigo', importancia: 3, anclado: false, entidades: ['kaede'], alcance: 'ninguno' },
    { texto: 'Kaede quema la carta', cita: 'Kaede quema la carta en la estufa del vagón', importancia: 3, anclado: false, entidades: ['kaede'], alcance: 'ninguno' },
  ],
};

describe('el post-proceso valida los hechos', () => {
  let db: Db;
  beforeEach(async () => {
    ({ db } = await sembrar());
    await abrirHistoria(db, HISTORIA_ID, 'Despiertas.');
  });
  afterEach(async () => {
    vi.restoreAllMocks();
    await db.cerrar();
  });

  it('guarda el hecho citado con su frase real y descarta el otro con una línea en el log', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const p = new ConReintentos(new ConRegistro(new ProveedorSimulado({ guionJson: [decision(), EXTRACCION], guionTexto: [PROSA] }), db));
    await jugarTurnoCompleto({ db, proveedor: p, historiaId: HISTORIA_ID, entradaJugador: 'Miro' });
    const hechos = (await listarHechos(db, HISTORIA_ID)).filter((h) => h.texto.startsWith('Kaede'));
    expect(hechos.map((h) => [h.texto, h.cita])).toEqual([['Kaede esconde la carta', 'Kaede esconde la carta bajo el abrigo']]);
    expect(error.mock.calls.some((c) => String(c[0]).includes('validador') && String(c[0]).includes('Kaede quema la carta'))).toBe(true);
  });
});

describe('el mensaje del extractor y los datos fijos', () => {
  const caso: CasoExtractor = {
    id: 'prueba', nota: '', fuente: 'test#1', entradaJugador: 'Miro', prosa: 'p',
    enEscena: ['aurelia', 'ysolde'], momento: 'D1', esperado: {},
  };

  it('lista alias, rasgos, edad y parentescos públicos de los presentes, nunca los secretos', () => {
    const contexto = contextoDeCaso(caso, cargarMundoDelBanco());
    const reparto = new Map(contexto.reparto);
    reparto.set('aurelia', { ...reparto.get('aurelia')!, parentescos: [{ con: 'ysolde', relacion: 'primo', secreto: true }] });
    const texto = mensajeExtractor({ ...contexto, reparto });
    expect(texto).toContain('[aurelia] Aurelia Vantrel — también «la princesa»');
    expect(texto).toContain('28 años');
    expect(texto).toContain('sin parentesco con [oberon]');
    expect(texto).toContain('se le reconoce por el bastón');
    expect(texto).not.toContain('primo');
  });
});
```

- [ ] **Step 2: Comprobar que fallan**

Run: `npx vitest run packages/server/tests/validador-postproceso.test.ts`
Expected: FAIL. Hoy se guardan los dos hechos, sin cita, y el mensaje no lista los datos fijos.

- [ ] **Step 3: El prompt**

En `engine/prompts/extractor.ts`:

1. El import pasa a `import { fijosPublicos, type DecisionDirector, type EntradaDirector, type FijosPersonaje } from '@umbral/shared';`.
2. En `INSTRUCCIONES`, justo después de la sección `# Entidades` y antes de `# Estados`:

```
# La cita

Cada hecho lleva 'cita': una frase copiada **literalmente** del pasaje o de lo
que hizo el protagonista, de 5 a 25 palabras, que respalde el hecho y nombre a
los implicados. Cópiala tal cual: sin cambiar los tiempos verbales, sin juntar
dos frases y sin añadir nombres que la frase no dice. El protagonista puede
salir como «tú»: su nombre no hace falta en la cita.

El motor descarta el hecho si la cita no está en el texto, y también si el
hecho nombra a alguien, da una cifra o afirma un parentesco que su cita no
recoge. Si ninguna frase respalda un hecho, no lo propongas.
```

3. `ContextoExtractor` gana:

```ts
  /**
   * Los datos fijos del reparto. El mensaje imprime solo los de los presentes
   * y nunca una entrada secreta (`fijosPublicos`).
   */
  reparto: ReadonlyMap<string, FijosPersonaje>;
```

4. Antes de `mensajeExtractor`:

```ts
/** « — también «la princesa»; 28 años; sin parentesco con [oberon] Oberon Kaels», o vacío. */
function datosFijos(fijos: FijosPersonaje | undefined, nombreDe: (id: string) => string): string {
  if (!fijos) return '';
  const publicos = fijosPublicos(fijos);
  const partes: string[] = [];
  if (publicos.alias.length > 0) partes.push(`también «${publicos.alias.join('», «')}»`);
  if (publicos.rasgos.length > 0) partes.push(`se le reconoce por ${publicos.rasgos.join(', ')}`);
  if (publicos.edad !== null) partes.push(`${publicos.edad} años`);
  for (const p of publicos.parentescos) partes.push(`parentesco (${p.relacion}) con [${p.con}] ${nombreDe(p.con)}`);
  for (const s of publicos.sinParentesco) partes.push(`sin parentesco con [${s.con}] ${nombreDe(s.con)}`);
  return partes.length > 0 ? ` — ${partes.join('; ')}` : '';
}
```

5. En `mensajeExtractor`, la lista de presentes pasa a:

```ts
  const nombreDe = (id: string) => entrada.elenco.find((e) => e.personajeId === id)?.nombre ?? id;
  const presentes = enEscena
    .map((id) => `- [${id}] ${nombreDe(id)}${datosFijos(contexto.reparto.get(id), nombreDe)}`)
    .join('\n');
```

- [ ] **Step 4: El esquema y el post-proceso**

En `engine/postproceso.ts`:

1. En `ExtraccionEsquema.hechos[]`, después de `texto`:

```ts
      /** La frase literal del pasaje o de la entrada del jugador que lo respalda. Obligatoria. */
      cita: z.string(),
```

2. Imports nuevos: `listarPersonajes` desde `../db/repos/personaje.js` (junto a los que ya hay) y

```ts
import {
  describirMotivo,
  validarHechos,
  type ContextoValidacion,
  type PersonajeDelReparto,
} from './memoria/validar-hechos.js';
```

3. Helpers, antes de `extraer`:

```ts
/** Todo el reparto del mundo con sus datos fijos: el validador reconoce también a los ausentes. */
async function repartoDelMundo(db: Db, mundoId: string | undefined): Promise<Map<string, PersonajeDelReparto>> {
  if (!mundoId) return new Map();
  const personajes = await listarPersonajes(db, mundoId);
  return new Map(personajes.map((p) => [p.id, { ...p.fijos, nombre: p.nombre }]));
}

/**
 * El validador es código puro. Si aun así lanza, no se guarda ningún hecho
 * sin verificar y el resto del post-proceso sigue: el turno sigue siendo válido.
 */
function hechosValidados(
  hechos: Extraccion['hechos'],
  contexto: ContextoValidacion,
  turnoId: string,
): { hecho: Extraccion['hechos'][number]; cita: string }[] {
  try {
    const { aceptados, descartes } = validarHechos(hechos, contexto);
    for (const d of descartes) {
      console.error(`  validador: descartado en el turno ${turnoId} «${d.propuesta.texto}» — ${describirMotivo(d.motivo)}`);
    }
    return aceptados.map((a) => ({ hecho: a.propuesta, cita: a.cita }));
  } catch (error) {
    console.error(
      `  validador: falló en el turno ${turnoId}; no se guarda ningún hecho —`,
      error instanceof Error ? error.message : error,
    );
    return [];
  }
}
```

4. `extraer` devuelve también el reparto: la firma pasa a `Promise<{ extraccion: Extraccion; memoria: 'ok' | 'perdida'; reparto: Map<string, PersonajeDelReparto> }>`. Después de obtener `mundo`:

```ts
  const reparto = await repartoDelMundo(opciones.db, historia?.mundoId);
```

En `mensajeExtractor({...})` añade `reparto,`, y cada `return` de `extraer` añade `reparto` (también el de `EXTRACCION_VACIA`).

5. En `postprocesar`, la desestructuración pasa a `const [{ extraccion, memoria, reparto }, sugerencias] = await Promise.all([...])`. Antes del cálculo de `vectores`:

```ts
  const validados = hechosValidados(
    extraccion.hechos,
    {
      fuentes: { prosa, entradaJugador: opciones.entrada.entradaJugador ?? '' },
      reparto,
      protagonista: { id: JUGADOR, nombre: opciones.entrada.historia.nombreJugador },
    },
    turnoId,
  );
```

`vectores` se calcula sobre `validados.map((v) => v.hecho.texto)`. El bucle pasa a `for (const [i, { hecho, cita }] of validados.entries())`, y en el literal `cita: null` (de la Task 3) pasa a `cita,`. Si `memoria` se usa más abajo (`fijarMemoria`), no cambia.

- [ ] **Step 5: El banco ve los mismos datos fijos**

En `packages/server/src/worlds/loader.ts`, `const FijosEsquema = z.object({` pasa a `export const FijosEsquema = z.object({`.

En `packages/server/eval/contexto.ts`:
- imports: `import { FijosEsquema } from '../src/worlds/loader.js';` y `import type { PersonajeDelReparto } from '../src/engine/memoria/validar-hechos.js';`;
- `MundoDelBanco` gana `reparto: Map<string, PersonajeDelReparto>;` con el comentario `/** Todo el reparto con sus datos fijos, como lo ve el post-proceso. */`;
- en `cargarMundoDelBanco`, el tipo de `personajes` gana `fijos: unknown;` y el objeto devuelto gana:

```ts
    // Mismo esquema que el cargador: los campos que faltan en el JSON toman su valor por defecto.
    reparto: new Map(personajes.map((p) => [p.id, { ...FijosEsquema.parse(p.fijos), nombre: p.nombre }])),
```

- en `contextoDeCaso`, el objeto devuelto gana `reparto: mundo.reparto,`.

- [ ] **Step 6: Las pruebas que guionan extracciones**

Run: `npm run typecheck`
Expected: errores en las llamadas a `mensajeExtractor` sin `reparto` (`tests/ecos-pasada.test.ts:468,479`). Añade `reparto: new Map()`.

Run: `npx vitest run packages/server/tests/memoria-perdida.test.ts packages/server/tests/motor.test.ts packages/server/tests/turno.test.ts packages/server/tests/registro-turno.test.ts packages/server/tests/recuperacion.test.ts packages/server/tests/api.test.ts packages/server/tests/efecto.test.ts packages/server/tests/ecos-pasada.test.ts packages/server/tests/llamada.test.ts packages/server/tests/memoria-larga.test.ts packages/server/tests/director.test.ts packages/server/tests/eval-pasar.test.ts`
Expected: fallan las pruebas que esperan que se guarde un hecho guionado, porque ahora el validador lo descarta.

Para cada una: da al hecho guionado una `cita` que sea una frase de la prosa que narra ese turno. Si el turno no guiona su prosa (`guionTexto`), guiónala con una frase que contenga la cita. La cita tiene que nombrar a cada personaje que nombre el hecho y contener sus cifras. No relajes el validador ni la prueba: el hecho guionado tiene que pasar las reglas como pasaría uno real. En `eval-pasar.test.ts`, los hechos de `LLENA` llevan `cita` igual a una frase de `PROSA_LARGA` o la prueba se ajusta en la Task 5; aquí solo tiene que compilar y pasar con el comportamiento actual de `pasarCaso`, que aún no valida.

- [ ] **Step 7: Comprobar que pasan**

Run: `npm run typecheck && npx vitest run packages/server/tests/validador-postproceso.test.ts packages/server/tests/validar-hechos.test.ts` y vuelve a ejecutar la lista del Step 6.
Expected: PASS.

- [ ] **Step 8: Commit**

```bash
git add packages/server/src packages/server/eval/contexto.ts packages/server/tests
git commit -m "F3: el extractor cita y ve los datos fijos; el post-proceso valida antes de guardar"
```

---

### Task 5: El banco puntúa antes y después del validador

**Files:**
- Modify: `packages/server/eval/pasar.ts` (`validarRespuesta`, `pasarCaso`, `barrerUmbrales`)
- Modify: `packages/server/eval/informe.ts` (`RespuestaCruda`, `DescarteCrudo`, `ResumenMemoria`, `resumirMemoria`, «Inventar y olvidar», «Descartes del validador»)
- Create: `packages/server/eval/umbral.ts`
- Test: `packages/server/tests/eval-pasar.test.ts`, `packages/server/tests/eval-puntuar.test.ts`

**Interfaces:**
- Consumes: `validarHechos`, `UMBRAL_CITA` (Task 2); `MundoDelBanco.reparto` (Task 4); `clasificarHecho`, `inventados`, `fueraDeLista` de `eval/hechos.ts`; `OpcionesInforme`/`OCULTO` (Task 1).
- Produces:
  - en `informe.ts`: `export interface DescarteCrudo { texto: string; regla: number; detalle: string; verdadero: boolean }`; `RespuestaCruda` gana `criteriosAntes?: Criterio[]`, `inventadosGuardados?: string[]`, `descartes?: DescarteCrudo[]`; `ResumenMemoria` gana `descartesValidador?: number | null`;
  - en `pasar.ts`: `validarRespuesta(caso: CasoExtractor, mundo: MundoDelBanco, valor: Extraccion, umbral?: number): { guardada: Extraccion; descartes: DescarteCrudo[] }` y `barrerUmbrales(respuestas: RespuestaCruda[], casoDe: (id: string) => CasoExtractor | undefined, mundoDe: (mundoId: string) => MundoDelBanco, umbrales: number[]): FilaUmbral[]` con `export interface FilaUmbral { umbral: number; inventadosGuardados: number; falsosPositivos: number; descartes: number }`.

- [ ] **Step 1: Las pruebas que fallan**

En `tests/eval-pasar.test.ts`, añade (y adapta `LLENA` si hace falta para que su primer hecho tenga una cita de `PROSA_LARGA`):

```ts
import { barrerUmbrales, validarRespuesta } from '../eval/pasar.js';

describe('el validador en el banco', () => {
  const mundo = cargarMundoDelBanco();
  const prosa = 'Valentina se echa tu chaqueta sobre los hombros sin meter los brazos. ' + PROSA_LARGA;
  const caso = casoDePrueba({
    prosa,
    enEscena: ['valentina'],
    esperado: {
      hechosRequeridos: [{ claves: ['valentina', 'chaqueta'] }],
      patronesProhibidos: ['orfanato'],
    },
  });
  const valor = {
    ...EXTRACCION_VACIA,
    hechos: [
      { texto: 'Valentina aceptó la chaqueta', cita: 'Valentina se echó tu chaqueta sobre los hombros', importancia: 3, anclado: false, entidades: ['valentina'], alcance: 'ninguno' as const },
      { texto: 'Valentina se crio en un orfanato', cita: 'Valentina se crio en un orfanato de la capital', importancia: 3, anclado: false, entidades: ['valentina'], alcance: 'ninguno' as const },
      { texto: 'Valentina se echó la chaqueta', cita: 'una frase que no está en ninguna parte del pasaje', importancia: 3, anclado: false, entidades: ['valentina'], alcance: 'ninguno' as const },
    ],
  };

  it('guarda lo citado con la frase real y marca los falsos positivos', () => {
    const { guardada, descartes } = validarRespuesta(caso, mundo, valor);
    expect(guardada.hechos.map((h) => [h.texto, h.cita])).toEqual([
      ['Valentina aceptó la chaqueta', 'Valentina se echa tu chaqueta sobre los hombros'],
    ]);
    expect(descartes.map((d) => [d.texto, d.regla, d.verdadero])).toEqual([
      ['Valentina se crio en un orfanato', 1, false],
      ['Valentina se echó la chaqueta', 1, true],
    ]);
  });

  it('pasarCaso puntúa antes y después del validador', async () => {
    const r = await pasarCaso(proveedorFalso([valor]), caso, mundo, 1);
    expect(r.inventados).toEqual(['Valentina se crio en un orfanato']);
    expect(r.inventadosGuardados).toEqual([]);
    expect(r.descartes?.filter((d) => d.verdadero)).toHaveLength(1);
    expect(r.criteriosAntes?.length).toBe(r.criterios.length);
  });

  it('barrerUmbrales recalcula sin llamar a nadie', async () => {
    const r = await pasarCaso(proveedorFalso([valor]), caso, mundo, 1);
    const filas = barrerUmbrales([r], (id) => (id === caso.id ? caso : undefined), () => mundo, [0.8, 0.95]);
    expect(filas.map((f) => f.umbral)).toEqual([0.8, 0.95]);
    // Con 0,95 la cita de 0,875 ya no se rescata: un descarte más.
    expect(filas[1]!.descartes).toBe(filas[0]!.descartes + 1);
    expect(filas[0]!.inventadosGuardados).toBe(0);
  });
});
```

En `tests/eval-puntuar.test.ts`, añade:

```ts
import { resumirMemoria } from '../eval/informe.js';

describe('resumirMemoria con validador', () => {
  const base = { repeticion: 1, ms: 1, uso: null, reintentos: 0, error: null, respuesta: null, alcanceEsperado: null, alcancePredicho: null, criterios: [] };

  it('separa inventados propuestos y guardados, y cuenta falsos positivos y descartes', () => {
    const m = resumirMemoria([
      { ...base, casoId: 'a', inventados: ['x', 'y'], inventadosGuardados: ['y'], descartes: [
        { texto: 'x', regla: 2, detalle: '', verdadero: false },
        { texto: 'z', regla: 1, detalle: '', verdadero: true },
      ] },
    ]);
    expect([m.inventadosPropuestos, m.inventadosGuardados, m.falsosPositivosValidador, m.descartesValidador]).toEqual([2, 1, 1, 2]);
  });

  it('sin validador (ejecuciones de F2): guardados = propuestos y falsos positivos null', () => {
    const m = resumirMemoria([{ ...base, casoId: 'a', inventados: ['x'] }]);
    expect([m.inventadosGuardados, m.falsosPositivosValidador, m.descartesValidador]).toEqual([1, null, null]);
  });
});
```

- [ ] **Step 2: Comprobar que fallan**

Run: `npx vitest run packages/server/tests/eval-pasar.test.ts packages/server/tests/eval-puntuar.test.ts`
Expected: FAIL, `validarRespuesta` y los campos nuevos no existen.

- [ ] **Step 3: Los tipos del informe**

En `eval/informe.ts`:

```ts
/** Un hecho que el validador no dejó guardar. `verdadero`: era requerido o permitido (falso positivo). */
export interface DescarteCrudo {
  texto: string;
  regla: number;
  detalle: string;
  verdadero: boolean;
}
```

`RespuestaCruda` gana:

```ts
  /** La puntuación de lo que propuso el modelo. `criterios` es la de lo que se guardaría tras el validador. */
  criteriosAntes?: Criterio[];
  /** Los inventados que sobreviven al validador. Sin el campo (F2), son los mismos que `inventados`. */
  inventadosGuardados?: string[];
  /** Lo que descartó el validador. Sin el campo (F2), no había validador. */
  descartes?: DescarteCrudo[];
```

`ResumenMemoria`: el comentario de `inventadosGuardados` pasa a «Los que sobreviven al validador; sin validador (F2), igual a los propuestos.»; el de `falsosPositivosValidador`, a «null si la ejecución no tenía validador (F2).»; y gana `descartesValidador?: number | null;` con el comentario «Hechos descartados por el validador; null sin validador.».

`resumirMemoria`:

```ts
export function resumirMemoria(respuestas: RespuestaCruda[]): ResumenMemoria {
  let inventadosPropuestos = 0;
  let inventadosGuardados = 0;
  let falsos = 0;
  let descartados = 0;
  let conValidador = false;
  let fuera = 0;
  let vaciasAntes = 0;
  let vaciasDespues = 0;
  const olvidados: Recuento = { aciertos: 0, total: 0 };
  for (const r of respuestas) {
    // Una llamada fallida ya sale en «errores de llamada»: no olvidó ni inventó nada.
    if (r.error !== null) continue;
    inventadosPropuestos += r.inventados?.length ?? 0;
    inventadosGuardados += (r.inventadosGuardados ?? r.inventados)?.length ?? 0;
    if (r.descartes) {
      conValidador = true;
      descartados += r.descartes.length;
      falsos += r.descartes.filter((d) => d.verdadero).length;
    }
    fuera += r.fueraDeLista?.length ?? 0;
    if (r.vaciaAntes) vaciasAntes++;
    if (r.vaciaDespues) vaciasDespues++;
    for (const c of r.criterios) {
      if (c.tipo !== 'olvidado') continue;
      olvidados.total++;
      if (!c.acierto) olvidados.aciertos++;
    }
  }
  return {
    inventadosPropuestos,
    inventadosGuardados,
    falsosPositivosValidador: conValidador ? falsos : null,
    descartesValidador: conValidador ? descartados : null,
    olvidados,
    fueraDeLista: fuera,
    vaciasAntes,
    vaciasDespues,
  };
}
```

- [ ] **Step 4: El informe**

En `generarInforme`, sección «Inventar y olvidar»:
- la fila `'inventados guardados (sin validador hasta F3)'` pasa a `'inventados guardados (tras el validador)'`;
- después de la de falsos positivos:

```ts
  filaMemoria('descartes del validador', (m) =>
    m.descartesValidador === null || m.descartesValidador === undefined ? '—' : String(m.descartesValidador),
  );
```

Después de la sección «Fuera de la lista»:

```ts
  // --- Descartes del validador
  md.push('## Descartes del validador', '');
  md.push('Lo que el validador no dejó guardar. ⚠ es un falso positivo: un hecho requerido o permitido por el caso.', '');
  for (const { actual } of ejecuciones) {
    md.push(`**${actual.modelo}**`, '');
    const lineas = actual.respuestas
      .filter((r) => (r.descartes?.length ?? 0) > 0)
      .map(
        (r) =>
          `- ${r.casoId} #${r.repeticion}: ` +
          (r.descartes ?? [])
            .map((d) =>
              opciones.ocultar?.(r.casoId, d.texto)
                ? OCULTO
                : `${d.verdadero ? '⚠ ' : ''}«${d.texto}» (regla ${d.regla}: ${d.detalle})`,
            )
            .join('; '),
      );
    md.push(...(lineas.length ? lineas : ['- Ninguno.']), '');
  }
```

- [ ] **Step 5: `validarRespuesta`, `pasarCaso` y `barrerUmbrales`**

En `eval/pasar.ts`, imports nuevos: `JUGADOR` de `@umbral/shared`; `UMBRAL_CITA, validarHechos` de `../src/engine/memoria/validar-hechos.js`; `clasificarHecho` de `./hechos.js`; `type DescarteCrudo` de `./informe.js`.

```ts
/**
 * El mismo validador que el post-proceso, con el pasaje y la entrada del
 * jugador del caso como texto fuente. `guardada` es lo que se guardaría:
 * los hechos aceptados, con la frase real como cita.
 */
export function validarRespuesta(
  caso: CasoExtractor,
  mundo: MundoDelBanco,
  valor: Extraccion,
  umbral: number = UMBRAL_CITA,
): { guardada: Extraccion; descartes: DescarteCrudo[] } {
  const nombreJugador = caso.nombreJugador ?? NOMBRE_JUGADOR;
  const { aceptados, descartes } = validarHechos(valor.hechos, {
    fuentes: { prosa: caso.prosa, entradaJugador: caso.entradaJugador },
    reparto: mundo.reparto,
    protagonista: { id: JUGADOR, nombre: nombreJugador },
    umbral,
  });
  return {
    guardada: { ...valor, hechos: aceptados.map(({ propuesta, cita }) => ({ ...propuesta, cita })) },
    descartes: descartes.map(({ propuesta, motivo }) => ({
      texto: propuesta.texto,
      regla: motivo.regla,
      detalle: motivo.detalle,
      verdadero: clasificarHecho(propuesta.texto, caso.esperado, nombreJugador) === 'verdadero',
    })),
  };
}
```

En `pasarCaso`, el `return` final (el de éxito) pasa a:

```ts
  const { guardada, descartes } = validarRespuesta(caso, mundo, valor);
  return {
    casoId: caso.id,
    repeticion,
    ms: Date.now() - inicio,
    uso,
    reintentos,
    error: null,
    // Lo que propuso el modelo, con sus citas: `barrerUmbrales` lo vuelve a validar.
    respuesta: valor,
    alcanceEsperado,
    alcancePredicho: alcanceEsperado ? alcancePredicho(guardada) : null,
    criterios: puntuar(guardada, caso.esperado, nombreJugador),
    criteriosAntes: puntuar(valor, caso.esperado, nombreJugador),
    vaciaAntes,
    vaciaDespues: esExtraccionVacia(valor, caso.prosa),
    inventados: inventados(valor, caso.esperado, nombreJugador),
    inventadosGuardados: inventados(guardada, caso.esperado, nombreJugador),
    fueraDeLista: fueraDeLista(guardada, caso.esperado, nombreJugador),
    descartes,
  };
```

Actualiza el comentario de cabecera del archivo: «Se puntúa el último que respondió, después del validador, como lo guardaría el post-proceso; la puntuación de lo propuesto va en `criteriosAntes`.»

Al final del archivo:

```ts
export interface FilaUmbral {
  umbral: number;
  inventadosGuardados: number;
  falsosPositivos: number;
  descartes: number;
}

/**
 * El umbral del rescate, barrido sobre respuestas ya guardadas: vuelve a
 * validar lo que propuso el modelo con cada umbral. No llama a nadie.
 */
export function barrerUmbrales(
  respuestas: RespuestaCruda[],
  casoDe: (id: string) => CasoExtractor | undefined,
  mundoDe: (mundoId: string) => MundoDelBanco,
  umbrales: number[],
): FilaUmbral[] {
  return umbrales.map((umbral) => {
    const fila: FilaUmbral = { umbral, inventadosGuardados: 0, falsosPositivos: 0, descartes: 0 };
    for (const r of respuestas) {
      const caso = casoDe(r.casoId);
      if (r.error !== null || !caso || !r.respuesta) continue;
      const { guardada, descartes } = validarRespuesta(caso, mundoDe(caso.mundoId ?? MUNDO_POR_DEFECTO), r.respuesta as Extraccion, umbral);
      fila.inventadosGuardados += inventados(guardada, caso.esperado, caso.nombreJugador ?? NOMBRE_JUGADOR).length;
      fila.falsosPositivos += descartes.filter((d) => d.verdadero).length;
      fila.descartes += descartes.length;
    }
    return fila;
  });
}
```

- [ ] **Step 6: El ejecutable del umbral**

Crea `packages/server/eval/umbral.ts`:

```ts
/**
 * Barre el umbral del rescate de citas sobre un JSON de resultados del banco,
 * sin llamar a ningún modelo. Uso:
 *
 *   npx tsx packages/server/eval/umbral.ts packages/server/eval/resultados/<fichero>.json
 *
 * Elige el umbral que dé 0 inventados guardados con menos falsos positivos
 * (Open Question del diseño). El conjunto reservado lo comprueba al cierre.
 */

import { readFileSync } from 'node:fs';
import { CASOS } from './casos-extractor.js';
import { cargadorDeMundos } from './contexto.js';
import type { Ejecucion } from './informe.js';
import { barrerUmbrales } from './pasar.js';

const ruta = process.argv[2];
if (!ruta) {
  console.error('  Falta el fichero: npx tsx packages/server/eval/umbral.ts <resultados.json>');
  process.exit(1);
}
const ejecucion = JSON.parse(readFileSync(ruta, 'utf8')) as Ejecucion;
const filas = barrerUmbrales(
  ejecucion.respuestas,
  (id) => CASOS.find((c) => c.id === id),
  cargadorDeMundos(),
  [0.6, 0.65, 0.7, 0.75, 0.8, 0.85, 0.9, 0.95],
);
console.log(`\n  ${ejecucion.modelo} · ${ejecucion.fecha} · ${ejecucion.respuestas.length} respuestas\n`);
console.log('  | umbral | inventados guardados | falsos positivos | descartes |');
console.log('  | --- | --- | --- | --- |');
for (const f of filas) {
  console.log(`  | ${f.umbral.toFixed(2)} | ${f.inventadosGuardados} | ${f.falsosPositivos} | ${f.descartes} |`);
}
console.log('');
```

Solo busca en `CASOS`: un JSON del reservado no se barre (el reservado no se usa para ajustar).

- [ ] **Step 7: Comprobar que pasan**

Run: `npm run typecheck && npx vitest run packages/server/tests/eval-pasar.test.ts packages/server/tests/eval-puntuar.test.ts packages/server/tests/eval-hechos.test.ts`
Expected: PASS.

Ejecuta el barrido sobre el JSON de la ronda 1 para comprobar que el script arranca (sus respuestas no traen `cita`, así que todo sale descartado por la regla 1; no es una medida):
Run: `npx tsx packages/server/eval/umbral.ts packages/server/eval/resultados/referencia-claude-sonnet-5.json`
Expected: la tabla, sin errores.

- [ ] **Step 8: Commit**

```bash
git add packages/server/eval packages/server/tests/eval-pasar.test.ts packages/server/tests/eval-puntuar.test.ts
git commit -m "F3: el banco puntúa antes y después del validador y barre el umbral"
```

---

### Task 6: Puerta de F3 (la hace el controlador, no un subagente)

Gasta API: necesita el visto bueno del autor con la cifra. Estimación: partida real de 4 turnos, unos 0,40 USD (9,9 centavos por turno en E0); ronda 2, unos 1,80 USD (162 llamadas, el mensaje es algo más largo que en la ronda 1). Total, unos 2,20 USD.

- [ ] **Step 1: Suite completa y typecheck, una vez**

Run: `npm run typecheck` y `npx vitest run` (unos 10 min, en primer plano, sin duplicarla).
Expected: PASS. Si falla algo, arreglarlo antes de gastar.

- [ ] **Step 2: Partida real**

1. `curl http://localhost:8787/api/historias`. Si responde, el autor tiene su servidor: no arrancar otro, avisar y esperar.
2. Copiar `packages/server/datos/` al scratchpad y arrancar un servidor propio sobre la copia, con una `CLAVE_ACCESO` temporal generada para la sesión.
3. Con un script de turnos en el scratchpad, jugar 4 turnos en La Séptima Invocación (una partida nueva), con al menos un turno con Aurelia y Ysolde en escena.
4. Comprobar en la copia:
   - los hechos nuevos tienen `cita` y cada cita está en la prosa de su turno;
   - el log tiene las líneas `validador:` de los descartes;
   - ningún turno queda con `memoria = 'perdida'` por culpa del validador;
   - rebobinar el último turno borra sus hechos.
5. Borrar la partida de prueba y parar el servidor. Las partidas del autor no se tocan.

- [ ] **Step 3: Ronda 2**

Run: `npm run eval:extractor` (banco normal, Sonnet 5, 3 repeticiones; compara con `referencia-claude-sonnet-5.json`).

Luego: `npx tsx packages/server/eval/umbral.ts packages/server/eval/resultados/<fichero de la ronda 2>.json`.

- [ ] **Step 4: Leer la puerta**

- **G3:** 0 inventados guardados en el banco normal con 3 repeticiones.
  - Si sale más de 0 y la causa es un fallo del validador (una regla no hace lo que dice §6), se arregla con su prueba y se repiten solo los casos afectados con `--casos` (unos céntimos).
  - Si la causa es un hueco de las reglas del diseño, se para y se informa al autor con una propuesta. No se toca el diseño por cuenta propia.
- **Falsos positivos del validador:** se cuentan y se revisan uno a uno en «Descartes del validador». Si el barrido da 0 inventados guardados con menos falsos positivos a otro umbral, se cambia `UMBRAL_CITA` y se anota; no hace falta volver a medir, porque el barrido ya lo midió.
- Los olvidados, el `tipo`, la acusación y los vínculos se anotan, pero no son puerta de F3: los corrige el prompt de F4.
- No se fija una referencia nueva (la referencia sigue siendo la línea base de la ronda 1).

- [ ] **Step 5: Documentar**

En `docs/DECISIONES-DE-LA-NOCHE.md`, una sección «F3: ronda 2 del banco (validador y cita) — <fecha>» con:
- la tabla de la ronda 2 junto a la de la ronda 1;
- el barrido del umbral y el umbral elegido;
- los falsos positivos, uno a uno, con su regla;
- lo que salió en la partida real;
- lo que queda para F4.

Actualiza la memoria `umbral-f2-banco` o crea `umbral-f3-validador` con lo que haga falta para retomar.

- [ ] **Step 6: Unir y subir**

```bash
git checkout master
git merge --ff-only f3-validador
git push origin master f3-validador
```

Avisar al autor con las cifras, el gasto y las decisiones tomadas.

---

### Task 7: Enmienda tras la partida real (aprobada por el autor el 2026-11-19)

En la partida real de 4 turnos se guardó 1 hecho de 14. Hubo 8 descartes por la regla 1, todos citas literales de varias frases, y 5 por la regla 2, citas de diálogo cuyo hablante está nombrado fuera de la frase citada. El autor aprobó cambiar §6 en dos puntos:

1. **Citas de varias frases.** Si la cita del modelo tiene varias frases (separadas por `FIN_DE_FRASE`), cada frase se rescata dentro de una frase del texto fuente, y las frases rescatadas tienen que ser **seguidas y del mismo párrafo**, en el mismo orden. La puntuación es la suma de las palabras comunes entre la suma de los máximos, y cada trozo también tiene que llegar al umbral. El texto guardado va del principio del primer trozo rescatado al final del último. Una cita de una sola frase sigue sin poder cruzar un fin de frase: la variante «…miró a Aurelia. Ysolde se apoyó en el bastón» sigue descartada.
2. **Citas de diálogo, solo en la comprobación de nombres de la regla 2.** Un párrafo es de diálogo si empieza por raya (— o ―) tras quitar espacios. Si la cita sale de un párrafo de diálogo, también cuentan como nombrados los personajes que aparezcan en ese párrafo entero y en los párrafos anteriores: se retrocede como mucho 3 párrafos no vacíos y se para en el primero que nombre a alguien del reparto (ese se incluye). Las cifras y los parentescos se siguen comprobando solo contra las palabras comunes. Fuera del diálogo no cambia nada.

Párrafo = trozo del texto fuente separado por saltos de línea. `entradaJugador` es su propio texto fuente y no hereda párrafos de la prosa.

*Si es errónea:* en diálogo, un nombre de la narración cercana puede validar un hecho atribuido a la persona equivocada («Aurelia mira a Ysolde. / —Me apoyo en el bastón —dice.» validaría «Aurelia se apoya en el bastón»). Se mide en la ronda 2 con los inventados guardados y con el conjunto reservado al cierre.

Pruebas (en `validar-hechos.test.ts`), cada una tiene que fallar antes del cambio:
- cita de tres frases seguidas de un párrafo: aceptado, con el texto real de las tres;
- cita de dos frases que en el texto están en párrafos distintos: descartado por la regla 1;
- cita de dos frases que no son seguidas (hay otra en medio): descartado por la regla 1;
- la variante de la frase vecina sigue descartada;
- diálogo «Aurelia se endereza la corona. / / —La Iglesia custodia el Círculo —dice—. Pero la orden de abrirlo lleva mi firma.» con el hecho «Aurelia admitió que la orden lleva su firma» y la cita del diálogo: aceptado;
- diálogo cuyo hablante está a dos párrafos sin nombre («Ysolde abre el cuaderno. / Los dedos buscan una página. / —Sé lo que dicen los libros. Dicen que existe.»): aceptado;
- el mismo hecho con el hablante a más de 3 párrafos no vacíos: descartado por la regla 2;
- narración (sin raya) con el nombre en la frase anterior del mismo párrafo: sigue descartado por la regla 2;
- en diálogo, una cifra del hecho que no está en la cita: sigue descartada por la regla 2.

---

### Task 8: La regla 2 no exige el nombre de los presentes (aprobada por el autor el 2026-11-19)

En la ronda 2 hubo 95 falsos positivos y 82 de 159 olvidados. De los 154 descartes por nombre de la regla 2, 150 eran de personajes presentes en escena: la prosa los nombra con pronombres («Le tiendes la chaqueta») o en diálogo sin nombre. El autor aprobó este cambio:

- `ContextoValidacion` gana `presentes: readonly string[]`, los ids de quien está en escena. Es obligatorio. En el motor son `enEscena` (`elencoTrasDecision(decision)`); en el banco, `caso.enEscena`.
- En la comprobación de nombres de la regla 2, un personaje de `presentes` queda exento, igual que el protagonista. Un personaje ausente sigue teniendo que aparecer en la cita, o en el contexto de diálogo de la Task 7.
- Las cifras y los parentescos de la regla 2 y las reglas 1, 3, 4 y 5 no cambian para nadie.

*Si es errónea:* un hecho atribuido al presente equivocado («Aurelia se apoyó en el bastón» cuando era Ysolde, con las dos en escena) ya no lo caza el código. Lo frena el prompt de la cita (0 inventados propuestos en la ronda 2), y el conjunto reservado lo vigila al cierre.

Pruebas en `validar-hechos.test.ts`, cada una fallando antes del cambio:
- un hecho sobre una presente cuya cita no la nombra («Le tiendes la chaqueta.», hecho «Tomás le dio su chaqueta a Valentina», presentes `['valentina']`): aceptado;
- el mismo hecho con Valentina ausente: descartado por la regla 2;
- una cifra del hecho de un presente que no está en la cita: sigue descartada por la regla 2;
- un alias cruzado entre presentes: sigue descartado por la regla 5.

Las pruebas que ya existen añaden `presentes` donde haga falta, sin cambiar lo que comprueban. Si alguna depende de que un presente no esté exento, se le pone `presentes: []` y se anota.

Medición sin gastar: `npx tsx packages/server/eval/umbral.ts packages/server/eval/resultados/2026-11-19T22-43-54-claude-sonnet-5.json` vuelve a validar las respuestas guardadas de la ronda 2 con el código nuevo.
