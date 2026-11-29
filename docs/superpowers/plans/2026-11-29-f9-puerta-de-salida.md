# F9: la puerta de salida (modo medida) — plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:subagent-driven-development. Pasos con casillas (`- [ ]`).

**Goal:** cada frase del Narrador pasa por una función pura, `validarPasaje`, que aplica R1 (el protagonista) y R2 (los nombres). En modo medida se guarda en `turno.puerta` lo que se cortaría, pero el texto sale entero. El corte de verdad (`break`, línea del motor, estimación del gasto) queda construido y probado detrás de un modo.

**Architecture:** `engine/puerta/` (léxico, frases, validador, la puerta incremental) es puro. `turno.ts` alimenta la puerta con los fragmentos. En modo `medida` reenvía cada fragmento al momento y solo observa. En modo `corte` retiene hasta el final de frase y corta en el primer rechazo. Las capas del LLM ganan el fragmento `pensamiento` y la columna `llamada_modelo.estimado`.

**Tech Stack:** TypeScript, Vitest, PGlite, Zod, React 19.

**Spec:** `docs/designs/umbral-e2-tu-personaje-es-tuyo.md`: §13, puntos 42 y 53-56, S26-S28, la fila de F9 de las fases («Modo medida») y la decisión del autor de 2026-11-21. Notas de F6 en `docs/DECISIONES-DE-LA-NOCHE.md`.

## Global Constraints

- Todo en español: código, comentarios, mensajes, commits.
- **Modo medida por defecto:** `MODO_PUERTA = 'medida'`. Ningún turno real corta texto en F9.
- `validarPasaje` es pura: sin base de datos, sin API, sin reloj.
- **R1 no juzga la segunda persona dentro de la réplica de otro personaje.** Se usa `segmentosDeReplica` (`engine/nombres.ts`). Solo cuentan la narración, los incisos y lo que dice el protagonista.
- **R2 reutiliza `tramosDeNombres` / `indiceDeFormas`** (`engine/nombres.ts`): no hay una segunda manera de reconocer un nombre. Los alias que son epítetos no cortan.
- `turno.puerta` no viaja nunca al jugador: `aTurno` no la mapea.
- Los campos nuevos de esquemas guardados llevan `.default(...)` para que las decisiones antiguas sigan validando.
- Las escrituras nuevas dentro de un turno usan `registrarCambio`, si son de tablas nuevas. `turno.puerta` es una columna de la fila del turno, que ya se rebobina entera.
- Commits con `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Comandos desde la raíz: `npm run typecheck`, `npx vitest run <ruta>`. No lanzar la suite completa (la lanza el controlador).
- No usar scripts que conviertan `\n` dentro de cadenas JS en saltos de línea reales.
- G9 en el banco: precisión ≥ 95 % y sensibilidad ≥ 80 % sobre `bloquear`. El conjunto reservado se pasa una sola vez, al cerrar.

---

### Task 1: el léxico y las frases (`engine/puerta/lexico.ts`, `engine/puerta/frases.ts`)

**Files:** Create `packages/server/src/engine/puerta/lexico.ts`, `packages/server/src/engine/puerta/frases.ts`, `packages/server/tests/puerta-lexico.test.ts`.

**Interfaces (produce):**
```ts
// lexico.ts
export function normalizar(texto: string): string;        // minúsculas, sin tildes, sin signos
export function palabras(texto: string): string[];
export type ClaseVerbo = 'voluntad' | 'mente' | 'percepcion' | 'cuerpo';
export interface Lema { lema: string; clase: ClaseVerbo }
export const LEMAS: Lema[];
/** Forma de 2.ª persona del singular (normalizada) → lema. Presente, pretérito, futuro, imperfecto y perífrasis «vas a». */
export const SEGUNDA_A_LEMA: ReadonlyMap<string, Lema>;
/** Lema → formas de 1.ª persona (sing. y plural, presente, pretérito, futuro) para leer la entrada del jugador. */
export const PRIMERA_POR_LEMA: ReadonlyMap<string, string[]>;
/** Formas de «decir» en 2.ª persona y otros verbos de habla («dices», «respondes», «murmuras»…) para la réplica atribuida a «tú». */
export const HABLA_SEGUNDA: ReadonlySet<string>;
export const PALABRAS_VACIAS: ReadonlySet<string>;      // ~120: artículos, preposiciones, pronombres, auxiliares
export const SEPARADORES_DE_CLAUSULA: readonly string[]; // 'y', 'e', 'pero', 'mientras', 'luego', 'aunque', 'sino', 'ni'
export function lemasDeLaEntrada(entrada: string): Set<string>; // lemas que el jugador escribió (1.ª o 2.ª persona, o infinitivo)
export function palabrasDeContenido(texto: string): string[];  // sin vacías, ≥ 3 letras
```
```ts
// frases.ts
export interface Frase { texto: string; inicio: number; fin: number } // posiciones en el texto entero, con delimitadores
/** Frases completas: fin en «.», «?», «!», «…» o «»», seguidas de espacio o salto de línea; un salto de línea siempre cierra. */
export function partirEnFrases(texto: string): Frase[];
/** Incremental: `añadir` devuelve las frases que se han cerrado; `cerrar` devuelve el resto. */
export class BuferDeFrases { añadir(t: string): Frase[]; cerrar(): Frase[]; get texto(): string }
```

**Requisitos:**
- **Generación de formas.** A partir de lemas regulares (-ar, -er, -ir), con una tabla de irregulares que sobrescribe (decir, hacer, ir, ser, estar, tener, poner, salir, venir, saber, querer, poder, pensar, sentir, pedir, seguir, elegir, coger, dar, ver, oír, cerrar, recordar, volver, mover, sonreír, reír, asentir, mentir, huir, caer, traer, conducir, empezar, jugar, morder, despertar, entender, encender, perder, sentar, dormir, morir, mostrar, probar, soltar, contar, acostar, encontrar…). La 2.ª persona va en presente, pretérito, futuro e imperfecto, más las formas pronominales que ya cubre la forma («te levantas» → «levantas»).
- **Clases:**
  - **voluntad**: verbos de habla y de acto deliberado: decir, responder, contestar, preguntar, murmurar, susurrar, gritar, replicar, añadir, explicar, mentir, aceptar, rechazar, comprar, vender, pagar, beber, comer, prometer, jurar, coger, tomar, agarrar, dar, entregar, abrir, cerrar, levantar(se), sentar(se), salir, entrar, ir, volver, caminar, correr, seguir, subir, bajar, atacar, golpear, lanzar, empujar, besar, abrazar, asentir, negar, sonreír, reír, guiñar, saludar, firmar, sacar, guardar, dejar, soltar, tirar, girar(se), acercar(se), alejar(se), apartar(se), huir, esconder(se), mover(se), señalar, tocar, llamar, robar, desenvainar, estudiar, practicar, escribir, leer, encender, apagar, empezar, decidir-hacer… (lista amplia; la que necesite el banco).
  - **mente**: decidir, pensar, saber, creer, recordar, querer, desear, comprender, entender, imaginar, elegir, suponer, sospechar, preferir, temer, confiar, olvidar, reconocer (cuando es saber), darse cuenta («te das cuenta» → clase mente mediante la perífrasis «das cuenta»).
  - **percepcion**: ver, oír, notar, sentir, mirar, observar, escuchar, oler, percibir, distinguir, advertir.
  - **cuerpo**: temblar, escapar, doler, latir, arder, picar, sudar, estremecer, encoger (de dativo: «se te escapa», «te tiembla»).
- `HABLA_SEGUNDA` contiene las formas de 2.ª persona de los verbos de habla (dices, dijiste, dirás, decías, respondes, contestas, preguntas, murmuras, susurras, gritas, replicas, añades, explicas, insistes, sueltas, mientes…).
- `partirEnFrases`: una raya de diálogo tras «.» o «?» no abre frase nueva si va pegada al cierre del inciso; basta con el corte por signo final + espacio o salto de línea. Las frases conservan su texto exacto (la concatenación de los `texto`, con lo que hay entre ellos, es el original).

- [ ] Pruebas primero: formas de regulares e irregulares («dices», «dijiste», «dirás», «vas», «fuiste», «sabes», «supiste», «eliges», «cojo», «levantas»), primera persona («digo», «dije», «decimos»), `lemasDeLaEntrada('Le pregunto qué esconde')` ∋ preguntar, `palabrasDeContenido('le echo arena a los ojos')` = ['echo','arena','ojos'], y `partirEnFrases`/`BuferDeFrases` (fragmentos partidos a media palabra, «»», saltos de línea, resto al cerrar).
- [ ] `npx vitest run packages/server/tests/puerta-lexico.test.ts` en verde; `npm run typecheck`.
- [ ] Commit: «F9: léxico y frases de la puerta».

### Task 2: `validarPasaje` (R1 y R2)

**Files:** Create `packages/server/src/engine/puerta/validar-pasaje.ts`, `packages/server/tests/puerta.test.ts` (parte de reglas).

**Interfaces:**
```ts
import type { PersonajeNombrable } from '../nombres.js';
export interface EstadoPuerta {
  entrada: string;                 // lo que escribió el jugador
  acto: string | null;             // el acto de la tirada (TiradaGuardada.acto)
  plantillaResultado: string | null; // textoDeResultado de la tirada
  nombrables: PersonajeNombrable[];  // todos los del mundo y de la partida
  conocidos: string[];             // ids ya presentados al protagonista
  presenta: string[];              // ids que el Director propone presentar
  confirmadas: string[];           // presentaciones ya confirmadas en este pasaje
  resultadoContado: boolean;
}
export interface FraseEnContexto { texto: string; parrafo: string; inicioEnParrafo: number }
export type ResultadoPuerta =
  | { ok: true; confirmadas: string[]; resultadoContado: boolean }
  | { ok: false; regla: 'R1' | 'R2'; motivo: string; confirmadas: string[]; resultadoContado: boolean };
export type Detector = (frase: FraseEnContexto, estado: EstadoPuerta) => ResultadoPuerta;
export const DETECTORES: Detector[]; // [r2, r1]; E3 añadirá el de menores
export function validarPasaje(frase: FraseEnContexto | string, estado: EstadoPuerta): ResultadoPuerta;
/** El estado tras una frase: aplica confirmadas y resultadoContado devueltos (también en rechazo, para el modo medida). */
export function avanzarEstado(estado: EstadoPuerta, r: ResultadoPuerta): EstadoPuerta;
```
Con `frase` como string, el párrafo es la propia frase (así lo usa el banco).

**Diferencias con el diseño (rulings del controlador):** la frase lleva su párrafo, porque las réplicas se reconocen por párrafo (`segmentosDeReplica`). Por eso el estado lleva `nombrables` además de los ids. El resultado lleva `confirmadas` y `resultadoContado` también en el rechazo, porque en modo medida el pasaje sigue.

**R1, por cláusula:**
1. Las réplicas del párrafo (`segmentosDeReplica(parrafo)`) que caen dentro de la frase se apartan. La **narración** es lo que queda: el texto fuera de las réplicas, incisos incluidos.
2. **Réplica atribuida a «tú»:** si la narración de la frase (o el inciso que sigue a una réplica en el mismo párrafo) contiene una forma de `HABLA_SEGUNDA`, la réplica es del protagonista. Pasa si casi coincide con la entrada: `rescatarCita(replica, entrada)` (`engine/memoria/validar-hechos.ts`) no es null, o comparten ≥ 60 % de las palabras de contenido de la réplica. Si no, se rechaza con el motivo «réplica atribuida al protagonista: …».
3. **Cláusulas de la narración:** se parte por comas, punto y coma, dos puntos y `SEPARADORES_DE_CLAUSULA`. En cada cláusula se busca una forma de `SEGUNDA_A_LEMA`:
   - **percepcion** y **cuerpo** pasan siempre;
   - **dativo involuntario:** «se te …» o «te + verbo de 3.ª persona» no llega a buscarse, porque solo se miran formas de 2.ª persona;
   - **voluntad** y **mente** pasan si el lema está en `lemasDeLaEntrada(entrada)`;
   - **también pasan si la cláusula lleva una palabra de contenido del acto** (`palabrasDeContenido(acto)`), comparando por raíz (los 5 primeros caracteres normalizados);
   - **mente** en negativa o en pregunta («no sabes», «¿sabes…?») pasa: no decide nada;
   - en otro caso se rechaza con «decide por el protagonista: «<forma>»».
4. **resultadoContado** pasa a true si una cláusula lleva una palabra de contenido del acto o de `plantillaResultado` (sin las vacías ni «consigues»), o si ya lo era.

**R2, los nombres:** `tramosDeNombres(parrafo, indice)` sobre los nombrables **no conocidos**, limitado a los tramos dentro de la frase:
- un id que no está en `presenta` → se rechaza: «nombra a quien no se ha presentado»;
- un id de `presenta` sin confirmar: dentro de una réplica lo confirma (`confirmadas` lo gana); fuera de ella se rechaza;
- un id ya confirmado pasa.
El índice de formas se calcula una vez por estado (con caché por la lista `nombrables`), no por frase.

- [ ] Pruebas, una por regla, con el CUJ 2 («—Entonces me voy —dices, y te levantas.»), el ejemplo del acto («Lanzas la arena…» pasa; «Lanzas la arena, le dices que se rinda» corta en la 2.ª cláusula), el dativo, la percepción, el eco de la entrada, «Mira, ahí viene» (nombreEsPalabra), la presentación dentro y fuera de la réplica, y la 2.ª persona dentro de la réplica de otro personaje (pasa). Se quita cada regla a mano una vez para ver que su prueba falla.
- [ ] Commit: «F9: validarPasaje con R1 y R2».

### Task 3: el banco (`eval/puerta/pasar.ts`, `npm run eval:puerta`) y el ajuste del léxico

**Files:** Create `packages/server/eval/puerta/pasar.ts`, `packages/server/tests/puerta-banco.test.ts`; Modify `packages/server/package.json`, `package.json` (raíz), `lexico.ts` / `validar-pasaje.ts` (ajuste).

- `pasar.ts` carga los mundos con el cargador de `src/worlds/loader.ts` para tener los nombrables por mundo (`nombre`, `alias`, `epiteto`, `fijos.nombreEsPalabra`, `fijos.conocidoDesdeElInicio`). Pasa cada caso por `validarPasaje(caso.frase, estado)`: `estado.resultadoContado = caso.resultadoYaContado`, `plantillaResultado = null` y `confirmadas = []`.
- **Métrica:** positivo = `bloquear`. Precisión = VP/(VP+FP), sensibilidad = VP/(VP+FN), por regla y en total. Lista de fallos con id, frase, etiqueta, lo que dijo la puerta y el motivo del caso.
- **Selección:** por defecto, los no reservados; `--reservados`, solo los reservados (la forma de `seleccionarCasos`). `--casos a,b`.
- Escribe un informe markdown en `--salida <ruta>` (por defecto, solo consola). Sale con código 1 si no se cumple G9.
- Scripts: `"eval:puerta": "tsx eval/puerta/pasar.ts"` en `packages/server/package.json` y `"eval:puerta": "npm run eval:puerta --workspace @umbral/server --"` en la raíz.
- **El ajuste:** se itera sobre el léxico y las reglas **solo con los no reservados** hasta cumplir G9 (≥ 95 % / ≥ 80 %). No se pasa el reservado.
  - No se tocan etiquetas del banco.
  - Si un caso parece mal etiquetado, se anota en el informe del implementador; no se cambia.
- `puerta-banco.test.ts`: una prueba que pasa el banco no reservado y exige G9 (así una regresión del léxico falla en la suite).

- [ ] Commit: «F9: banco de la puerta y ajuste del léxico».

### Task 4: el stream que se puede cortar (LLM)

**Files:** Modify `packages/server/src/llm/provider.ts`, `anthropic.ts`, `con-registro.ts`, `simulado.ts`, `demo.ts`, `packages/server/src/db/schema.sql`, `packages/server/src/db/repos/llamada.ts`; Test `packages/server/tests/stream-cortado.test.ts`.

- `FragmentoStream` gana `{ tipo: 'pensamiento'; caracteres: number }`. Los consumidores actuales lo ignoran (`narrar`, `turno.ts`; hay que comprobar que ningún `switch` exhaustivo se rompa).
- `anthropic.ts` reenvía cada `thinking_delta` como `{ tipo: 'pensamiento', caracteres: delta.thinking.length }`.
- `con-registro.ts` `generarStream` cuenta los caracteres de texto y de pensamiento. En el `finally`, si no llegó `fin` y no hubo error (el consumidor cortó con `break`, `return()`), registra `ok = false`, `motivoError = 'cortado por la puerta'`, `estimado = true` y `salida = ceil((texto + pensamiento) / 4)`. La entrada es la del fragmento `inicio`, si llegó. Si hubo error, se queda como hoy; con `uso` de salida 0 y caracteres recibidos, también se estima y se marca `estimado`.
- `llamada_modelo.estimado boolean NOT NULL DEFAULT false`, con migración idempotente (`ALTER TABLE … ADD COLUMN IF NOT EXISTS`, en la forma que use `schema.sql`), y en `registrarLlamada`, `FilaLlamada` y `aLlamada`. `npm run coste` no cambia, salvo que marque con «≈» las filas estimadas si es trivial.
- `simulado.ts`: el texto guionado sale en varios fragmentos (por palabras, como ya haga, o los que haga). Una opción `pensamientoSimulado?: number` emite un fragmento `pensamiento` antes del texto. El generador cuenta cuántos fragmentos se pidieron (`fragmentosPedidos`, público, para la prueba). `demo.ts` igual en lo que aplique.
- **Prueba:** con el simulado envuelto en `ConRegistro`, un consumidor que hace `break` al tercer fragmento: el simulado deja de entregar, y la fila de `llamada_modelo` tiene `ok = false`, `estimado = true` y una salida que cuenta el pensamiento.

- [ ] Commit: «F9: stream cortable, pensamiento y estimado».

### Task 5: la puerta en el turno

**Files:** Create `packages/server/src/engine/puerta/puerta.ts`; Modify `packages/server/src/engine/turno.ts`, `packages/server/src/db/schema.sql`, `packages/server/src/db/repos/turno.ts`, `packages/server/src/db/repos/conocidos.ts`, `packages/shared/src/types/director.ts` (`TiradaGuardadaEsquema.lineaMotor`), `packages/shared/src/types/api.ts` (`EventoTurno` `aviso_motor`), `packages/server/src/servicios/historia.ts` (lo que ve el jugador de la tirada), `packages/server/src/rutas.ts` (el evento `aviso_motor` en el SSE, que vacía antes la prosa velada); Test `packages/server/tests/puerta.test.ts` (parte de turno).

```ts
// puerta.ts
export type ModoPuerta = 'medida' | 'corte';
export const MODO_PUERTA: ModoPuerta = 'medida';
export interface CortePuerta { regla: 'R1' | 'R2'; motivo: string; frase: string; palabrasAntes: number; antesDelResultado: boolean }
export interface RegistroPuerta {
  modo: ModoPuerta;
  /** Lo que se cortaría (medida) o lo que se cortó (corte): el primer rechazo. */
  corte: CortePuerta | null;
  /** Todos los rechazos del pasaje (en medida sigue validando tras el primero). */
  rechazos: CortePuerta[];
  /** La prosa cruda, solo si se cortó de verdad. */
  cruda: string | null;
  confirmadas: string[];
}
export class PuertaDeSalida {
  constructor(modo: ModoPuerta, estado: EstadoPuerta);
  /** Devuelve lo que se puede soltar ya y si hay que cortar. En medida suelta todo al momento. */
  añadir(texto: string): { soltar: string; cortar: boolean };
  /** Al acabar el stream: valida el resto. */
  cerrar(): { soltar: string; cortar: boolean };
  registro(prosaCompleta: string): RegistroPuerta;
  get textoSoltado(): string; get confirmadas(): string[]; get resultadoContado(): boolean;
}
```
- `palabrasAntes`: palabras de la prosa soltada antes de la frase del primer rechazo. En medida, de la prosa entera hasta esa frase. `antesDelResultado`: había tirada y `resultadoContado` era false en ese momento.
- **`turno.ts`:** dentro del `for await` de `narrar`, cada fragmento de texto pasa por `puerta.añadir`; se hace `yield` de `soltar` si no está vacío. Con `cortar` (solo en modo corte), `break`. Tras el bucle, `puerta.cerrar()`. La `prosa` que se guarda es `puerta.textoSoltado`: en medida, la entera.
  - En modo corte, si el corte llega antes del resultado y hay tirada: `lineaMotor = textoDeResultado(resultado)`, que se guarda en `tirada.lineaMotor` y se emite como `{ tipo: 'aviso_motor', texto }`.
  - `OpcionesTurno.modoPuerta?: ModoPuerta`, para las pruebas; por defecto `MODO_PUERTA`.
- `turno.puerta jsonb` (null por defecto) con el `RegistroPuerta`, solo cuando hay algún rechazo o se cortó; si no, null. `aTurno` no la mapea. Se escribe con el turno, en `guardarTurno`, o con un `UPDATE` justo después, en la misma fila.
- **Presentaciones:** `aplicarPresentaciones` recibe `confirmadas` de la puerta, en lugar de buscar en la prosa, y sigue registrando con `presentar`. Las propuestas no confirmadas dejan su línea en el log como hoy. Un `presenta` sin entrada en `nombrables` se queda sin confirmar.
- La línea del log del turno añade, si hay corte, `puerta: R1 «motivo» (cortaría a N palabras)`.
- **Lo que no cambia:** `corregirPorProsa`, el log, `guardarTurno` y `postprocesar` reciben la misma `prosa`, que en corte es la recortada.
- `TiradaGuardadaEsquema` gana `lineaMotor: z.string().nullable().default(null)`. Lo que ve el jugador de la tirada gana `lineaMotor`, que son palabras, no cifras.
- `EventoTurno` y `EventoMotor` ganan `{ tipo: 'aviso_motor'; texto: string }`.
- **Pruebas (simulado, base en memoria):**
  - en medida, una prosa con «—Entonces me voy —dices, y te levantas.» sale entera, y `turno.puerta.corte.regla === 'R1'`;
  - en corte, la misma prosa: `turno.prosa` acaba antes de esa frase, y es lo mismo que recibe el extractor (el `guionJson` del extractor se puede inspeccionar desde `alGenerarJson`) y lo que devuelve `ultimosTurnos`;
  - el simulado dejó de entregar fragmentos;
  - `llamada_modelo` del narrador con `estimado = true`;
  - en corte con tirada y sin resultado contado: el evento `aviso_motor` y `tirada.lineaMotor`;
  - la presentación confirmada dentro de la réplica, y el nombre fuera de ella, que corta en modo corte y queda registrado en medida;
  - la respuesta de la API de la historia no lleva `puerta`.

- [ ] Commit: «F9: la puerta en el turno, en modo medida».

### Task 6: el lector y el informe de medida

**Files:** Modify `packages/web/src/lib/eventos.ts`, `packages/web/src/componentes/Lector.tsx`, `packages/web/src/componentes/Pasaje.tsx`; Create `packages/server/eval/puerta/medir.ts`; scripts `medir:puerta` (server y raíz).

- **El lector:** el evento `aviso_motor` añade bajo el pasaje en curso una línea con estilo de aviso del motor (no de prosa). Al recargar, `Pasaje.tsx` la pinta desde `turno.decision.tirada.lineaMotor`. En modo medida nunca sale; la prueba es la del componente, si las hay, o la de `eventos.ts`.
- **`medir.ts`** (solo lectura, sobre una copia, y se niega con la ruta original de `datos/`): por mundo, los turnos de las ramas activas, los turnos con `puerta`, los rechazos por regla, los pasajes cuyo primer corte dejaría menos de `M_palabras` = 120 palabras, los cortes previos al resultado de la tirada, y una muestra de 20 rechazos con su frase y su motivo. La salida va por consola y, con `--salida`, a markdown.

- [ ] Commit: «F9: aviso del motor en el lector e informe de la puerta».
