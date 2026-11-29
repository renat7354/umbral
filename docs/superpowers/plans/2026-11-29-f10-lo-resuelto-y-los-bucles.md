# F10, lo resuelto y los bucles: plan de implementación

> **Para agentes:** SUB-SKILL OBLIGATORIA: superpowers:subagent-driven-development (recomendada) o superpowers:executing-plans, tarea por tarea. Los pasos usan casillas (`- [ ]`).

**Objetivo:** que lo resuelto no se reabra sin causa (G11) y que la historia no se atasque (G12).

**Arquitectura:**
- Una **pasada nueva del post-proceso, «lo resuelto»** (`engine/resuelto.ts`, paso `resuelto`), corre después de guardar los hechos del extractor. Propone qué hechos nuevos superan a otros vivos, qué efectos se abren o se resuelven y qué hilo se cierra, con el hecho que lo resuelve. El código lo valida todo y lo escribe con `registrarCambio`.
- Cada turno guarda sus **señales de avance** en la decisión guardada (`senales`). `turnosSinAvance(rama)` cuenta la racha y llega al Director, que por encima de `N_bucle` tiene que romperla (`rupturaDeBucle`).

**Tecnologías:** TypeScript, Zod, PGlite, Vitest y el proveedor simulado para las pruebas.

**Diseño:** `docs/designs/umbral-e2-tu-personaje-es-tuyo.md`, §14, §15, CUJ 4 y 5, puntos 57-60, 64 (la parte de F10), y S21-S26 y S30. Las precisiones S prevalecen. **Este plan se aparta del diseño en lo que dice «Desviaciones»**, decidido por el autor el 2026-11-29.

## Desviaciones del diseño (decisión del autor, 2026-11-29)

La API rechaza por gramática (400, «compiled grammar is too large») todo lo que el diseño añade a los esquemas. Medido el 2026-11-29 con `scratchpad/f10/gramatica.mts` y `gram-ext.mts`:

- **Al extractor** no le cabe `supera` en los hechos, ni la lista `efectos`, ni las dos cosas aunque se le quite `estados[].estado`.
- **Al Director** no le caben juntos `hiloQueSeCierra {hiloId, hechoId}` y `rupturaDeBucle {tipo, descripcion}`, en ninguna forma de objeto (anulable, obligatorio o array). Sí cabe `rupturaDeBucle` como enum.

**Lo que decidió el autor:**
1. `supera`, `efectos` y el cierre de hilos van a **una pasada aparte**, con `modeloDirector`, después del extractor. El hilo se cierra en el mismo turno del hecho, no en el siguiente.
2. El Director **solo** gana `rupturaDeBucle: z.enum(['ninguna', 'pnj', 'hilo', 'decision'])`. La descripción de la ruptura va en `notaParaNarrador`. `hiloQueSeCierra` no existe en el Director.
3. Como `causa` apunta a un hecho ya guardado, deja de ser un índice de la extracción y pasa a ser el **id de un hecho nuevo de este turno**. Si el validador descarta un hecho, ese hecho no existe y el efecto que lo cite se descarta solo.

## Restricciones globales

- Todo en español: código, comentarios, prompts, mensajes de log y commits. Los commits acaban con `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- **El modelo dice QUÉ, el motor calcula CUÁNTO:** toda regla (entidad compartida, hecho vivo, efecto resuelto, causa válida, hilo cerrado) se comprueba en código.
- **Rebobinar lo deshace todo:** `registrarCambio(db, turnoId, tabla, claves)` antes de cada escritura dentro de un turno, con la tabla en `CLAVES_POR_TABLA` (`db/repos/efecto.ts`). `hecho`, `hilo`, `condicion` y `ficha` ya están en la lista.
- **Campos que rellena un modelo: obligatorios** dentro de cada objeto. Los campos nuevos de la decisión guardada llevan `.default(...)`, para que las decisiones antiguas sigan validando.
- **Si una pasada del post-proceso falla, el turno sigue siendo válido.** La pasada de lo resuelto va en su propio try/catch.
- **Cada llamada al modelo lleva su paso:** `resuelto` se añade a `PASOS_LLAMADA` (`llm/provider.ts`).
- **El Narrador nunca ve cifras. Nada de lo nuevo viaja al jugador:** ni `senales`, ni `rupturaDeBucle`, ni los rechazos. Si un campo nuevo llega a un evento o a una respuesta, va en la lista blanca de `onSend` (S8) o se quita.
- **La pasada de lo resuelto recibe un mensaje velado**, como el extractor (F7): `velarNombres`, y a la vuelta `aliasAMarcas` y `marcasAIds`. Escribe citas, y las citas tienen que ser literales del pasaje.
- **Presupuesto de gramática:** tras tocar un esquema, `npm run gramatica`, que gasta céntimos. Ningún esquema del Director ni del extractor crece fuera de lo que dice este plan.
- `N_BUCLE = 4`.
- Comandos desde la raíz: `npm run typecheck` y `npx vitest run <ruta>`. La suite completa se pasa una sola vez, al final, y la lanza el controlador.
- **No leer ni imprimir `.env`.** Las partidas reales del usuario están en `packages/server/datos/`; las pruebas nunca lo tocan.
- Ediciones directas, sin scripts que conviertan `\n` dentro de cadenas JS en saltos de línea.

---

### Tarea 1: Datos, tipos y repositorios

**Archivos:**
- Modificar: `packages/server/src/db/schema.sql`, `packages/server/src/db/migrate.ts`, `packages/server/src/db/repos/hilo.ts`, `packages/server/src/db/repos/condicion.ts`, `packages/server/src/db/repos/turno.ts`, `packages/server/src/db/repos/registro.ts`, `packages/shared/src/types/director.ts`, `packages/shared/src/types/registro.ts`, `packages/shared/src/types/memoria.ts` (Hilo), `packages/server/src/worlds/loader.ts`, `worlds/la-septima-invocacion/mundo.json`, y los literales de decisión de las pruebas existentes (punto 64).
- Prueba: `packages/server/tests/resuelto-repos.test.ts` (nueva).

**Interfaces que produce** (las usan las tareas 2-4; los nombres y las firmas son exactos):

```ts
// packages/shared/src/types/director.ts
export const SENALES_AVANCE = ['hilo', 'tirada', 'efecto', 'relacion_grave', 'escena', 'presentacion'] as const;
export type SenalAvance = (typeof SENALES_AVANCE)[number];
export const RupturaDeBucleEsquema = z.enum(['ninguna', 'pnj', 'hilo', 'decision']);
export type RupturaDeBucle = z.infer<typeof RupturaDeBucleEsquema>;
// En DecisionDirectorEsquema, al final: rupturaDeBucle: RupturaDeBucleEsquema   (obligatorio, sin default)
// En DecisionTurnoEsquema:
//   rupturaDeBucle: RupturaDeBucleEsquema.default('ninguna'),
//   senales: z.union([z.array(z.enum(SENALES_AVANCE)), z.literal('desconocido')]).nullable().default(null),
// EntradaDirector gana: turnosSinAvance: number
// decisionDeEmergencia: rupturaDeBucle: 'ninguna'

// packages/server/src/db/repos/hilo.ts
export async function cerrarHilo(db: Db, turnoId: string, hiloId: string, hechoId: string): Promise<void>;
// registrarCambio(db, turnoId, 'hilo', [hiloId]) y después UPDATE hilo SET estado = 'cerrado', cerrado_por = $hechoId

// packages/server/src/db/repos/condicion.ts
export async function condicionesResueltas(db: Db, historiaId: string, entidad: string, turnoIds: string[]): Promise<Condicion[]>;
// las de la rama con indice_fin IS NOT NULL
export async function resolverCondicion(db: Db, turnoId: string, id: string, indice: number): Promise<void>;
// registrarCambio(db, turnoId, 'condicion', [id]) y después UPDATE condicion SET indice_fin = $indice

// packages/server/src/db/repos/turno.ts
export async function guardarResultadoMotor(db: Db, turnoId: string, senales: SenalAvance[] | 'desconocido'): Promise<void>;
// Solo escribe `senales` dentro de decision_director (jsonb_set). No toca nada más.
```

- [ ] **Paso 1: escribir las pruebas que fallan** en `resuelto-repos.test.ts`, con la base de pruebas de `tests/ayuda.ts`:
  - `cerrarHilo` deja el hilo `cerrado` con `cerradoPor`, y rebobinar el turno lo devuelve a `abierto` con `cerradoPor: null`;
  - `resolverCondicion` pone `indiceFin`; `condicionesActivas` ya no la devuelve y `condicionesResueltas` sí. Rebobinar la vuelve a activar;
  - `condicionesResueltas` no devuelve las de turnos que no están en `turnoIds`;
  - `guardarResultadoMotor` escribe `senales` y la decisión releída por `obtenerTurno` lo trae; el resto de la decisión queda igual;
  - una decisión guardada sin `senales` ni `rupturaDeBucle` se lee con `senales: null` y `rupturaDeBucle: 'ninguna'` (`DecisionGuardadaEsquema`);
  - `DecisionDirectorEsquema` rechaza una decisión sin `rupturaDeBucle`;
  - la migración `estado-sin-verificar` pone `estadoVerificado = false` en una ficha que ya existía, y una ficha creada después nace con `true`;
  - el cargador acepta `claves` en `sistema.condiciones` y pone `[]` si falta.
- [ ] **Paso 2:** comprobar que fallan: `npx vitest run packages/server/tests/resuelto-repos.test.ts`.
- [ ] **Paso 3: implementar.**
  - **`schema.sql`:**
    - `ALTER TABLE hilo ADD COLUMN IF NOT EXISTS cerrado_por text;`
    - `ALTER TABLE ficha ADD COLUMN IF NOT EXISTS estado_verificado boolean NOT NULL DEFAULT true;`
  - **`migrate.ts`:** `aplicarUnaVez(db, 'estado-sin-verificar', 'UPDATE ficha SET estado_verificado = false')`, junto a las demás. En una base nueva no toca ninguna fila.
  - **`Hilo`** (shared) gana `cerradoPor: string | null`. `aHilo` lo lee, y `guardarHilo` lo conserva en el upsert: el `ON CONFLICT` no lo pisa (no se incluye en el `SET`), y el INSERT lo pone a null.
  - **`CabeceraFicha`** gana `estadoVerificado: boolean`. `db/repos/registro.ts` lo lee y lo guarda. `fichas.ts` lo crea a `true`.
  - **`CondicionMundo`** gana `claves: string[]`. El cargador usa `z.array(z.string()).default([])` y comprueba que cada clave sea un eje del sistema.
  - **`mundo.json` de *La séptima invocación*:** se añade `claves` a los cuatro tipos que ya hay, con las claves de sus costes (cansado `["cuerpo","destreza"]`, herido `["cuerpo","destreza"]`, agotado `["mana"]`, turbado `["espiritu"]`). Se añaden tres tipos nuevos: `{ "tipo": "enfermo", "duracion": null, "resta": 1, "claves": ["cuerpo"] }`, `{ "tipo": "desaparecido", "duracion": null, "resta": 1, "claves": [] }` y `{ "tipo": "maldito", "duracion": null, "resta": 1, "claves": ["espiritu"] }`.
  - **Los tipos de `director.ts`**, como en las interfaces de arriba. El comentario del presupuesto de gramática se actualiza: «Medido el 2026-11-29: `rupturaDeBucle` como enum SÍ cabe; ningún objeto más cabe (ni `hiloQueSeCierra`)».
  - **Los literales de decisión de las pruebas y de `llm/demo.ts`** ganan `rupturaDeBucle: 'ninguna'`. Se buscan con `grep -rn "pidePersonaje: null" packages`. `eval/contexto.ts` y las entradas del Director de las pruebas ganan `turnosSinAvance: 0`.
- [ ] **Paso 4:** `npm run typecheck` y `npx vitest run packages/server/tests/resuelto-repos.test.ts packages/shared` pasan.
- [ ] **Paso 5: commit** («F10: datos, tipos y repositorios de lo resuelto»).

### Tarea 2: El contador de bucles y la ruptura en el Director

**Archivos:**
- Crear: `packages/server/src/engine/bucles.ts`.
- Modificar: `packages/server/src/engine/precarga.ts`, `packages/server/src/engine/prompts/director.ts`, `packages/server/src/engine/director.ts`.
- Prueba: `packages/server/tests/bucles.test.ts` (nueva).

**Interfaces:**
- Consume: `SenalAvance`, `RupturaDeBucle`, `EntradaDirector.turnosSinAvance` y `DecisionTurno.senales` (tarea 1).
- Produce:
  ```ts
  // engine/bucles.ts
  export const N_BUCLE = 4;
  export function turnosSinAvance(rama: Turno[]): number;
  export function rupturaObligatoria(turnosSinAvance: number): boolean; // turnosSinAvance > N_BUCLE
  ```

**Reglas de `turnosSinAvance`** (§15). Recorre la rama del último turno al primero:
- un turno sin decisión o con `senales === null` (anterior a E2) **para** la cuenta;
- `'desconocido'` se salta: ni cuenta ni para;
- `senales.length === 0` suma 1;
- con alguna señal, para.

**Umbral (ruling del plan).** Se siguen §15 y G12, no la redacción del CUJ 5:
- con `turnosSinAvance === N_BUCLE` llega el aviso;
- con `turnosSinAvance > N_BUCLE` la ruptura es obligatoria;
- así la racha máxima es `N_BUCLE + 1`.

- [ ] **Paso 1: escribir las pruebas que fallan** (`bucles.test.ts`). `turnosSinAvance` es pura y se prueba con ramas de `Turno` fabricadas:
  - cuatro turnos con `senales: []` dan 4; con uno más en medio con `['tirada']`, cuenta solo los posteriores;
  - un turno `'desconocido'` en medio no cuenta ni corta;
  - una rama anterior a E2 (`senales: null`) da 0, y una con dos turnos E2 vacíos al final da 2;
  - entrenar con tiradas (`['tirada']` en cada turno) da 0;
  - el rebobinado: la misma rama sin su último turno da un valor menos. Es una función de la rama: rebobinar devuelve el contador solo.

  **`dirigir()`**, con el proveedor simulado:
  - `turnosSinAvance: 5` y una primera respuesta con `rupturaDeBucle: 'ninguna'` hacen una segunda llamada registrada con `paso: 'director'` e `intento: 2`. Se toma la segunda si trae ruptura;
  - si la segunda tampoco la trae, se queda con la segunda decisión y `descartes` incluye «faltó la ruptura de bucle obligatoria»;
  - con `turnosSinAvance: 4` no hay reintento.

  **`sanearDecision`:** `hiloQueAvanza` sobre un hilo `cerrado` se anula con un descarte («el hilo está cerrado»).

  **El prompt:** con 4 dice «La historia lleva 4 turnos sin avanzar»; con 5 añade la obligación; con 0 no dice nada.
- [ ] **Paso 2:** comprobar que fallan.
- [ ] **Paso 3: implementar.**
  - **`precarga.ts`:** `turnosSinAvance: turnosSinAvance(rama)` en `EntradaDirector`. `rama` ya se calcula ahí.
  - **`prompts/director.ts`:**
    - en el mensaje volátil, cerca de la escena, una línea cuando `turnosSinAvance >= N_BUCLE`: `**La historia lleva N turnos sin avanzar.**`, y por encima de `N_BUCLE`: «Este turno tienes que romper el bucle…»;
    - en el sistema, una sección «# Cuando la historia se atasca» que explica `rupturaDeBucle`:
      - `pnj`: un personaje actúa por su cuenta; entra (con `entran`) o reacciona;
      - `hilo`: un hilo avanza fuera de escena; se rellena también `hiloQueAvanza`;
      - `decision`: se le plantea al protagonista una decisión con su coste dicho;
      - `ninguna`: lo normal;
    - en las tres formas, la ruptura se describe en `notaParaNarrador`. **Nunca** se rompe con una acción del protagonista ni con una tirada: las tiradas son solo para lo que declara el jugador;
    - una ruptura sola no cuenta como avance: tiene que mover algo de verdad.
  - **`director.ts`:**
    - en `dirigir()`, tras sanear, si `rupturaObligatoria(entrada.turnosSinAvance) && decision.rupturaDeBucle === 'ninguna'`, se repite la llamada una vez, con la etiqueta `{ ...etiqueta, intento: 2 }`;
    - se comprueba que `ConReintentos` no pisa ese `intento`; si lo pisa, se ajusta para que respete un `intento` ya dado, con su prueba. El uso de las dos llamadas se suma;
    - si la repetición lanza, se queda la primera decisión con el descarte;
    - **`sanearDecision`:** descarta `hiloQueAvanza` si el hilo de `entrada.hilos` está `cerrado`.
- [ ] **Paso 4:** `npm run typecheck` y `npx vitest run packages/server/tests/bucles.test.ts packages/server/tests/director.test.ts` pasan.
- [ ] **Paso 5: commit** («F10: contador de bucles y ruptura en el Director»).

### Tarea 3: La pasada de lo resuelto (esquema, prompt y validación pura)

**Archivos:**
- Crear: `packages/server/src/engine/resuelto.ts` y `packages/server/src/engine/prompts/resuelto.ts`.
- Modificar: `packages/server/src/llm/provider.ts` (`'resuelto'` en `PASOS_LLAMADA`), `packages/server/eval/gramatica.ts` (añadir `ResueltoEsquema`) y, si el informe de coste lista los pasos a mano, `src/coste.ts`.
- Prueba: `packages/server/tests/resuelto.test.ts` (nueva; la amplía la tarea 4).

**Interfaces:**
- Consume: `Condicion`, `CondicionMundo` (con `claves`) y `rescatarCita` (`engine/memoria/validar-hechos.ts`).
- Produce:
  ```ts
  export const ResueltoEsquema = z.object({
    superados: z.array(z.object({ nuevoId: z.string(), antiguoId: z.string() })),
    efectos: z.array(z.object({
      accion: z.enum(['abre', 'resuelve']),
      entidad: z.string(),
      tipo: z.string(),
      cita: z.string(),
      /** Id de un hecho NUEVO de este turno que causa el efecto, o null. */
      causa: z.string().nullable(),
    })),
    hilosQueSeCierran: z.array(z.object({ hiloId: z.string(), hechoId: z.string() })),
  });
  export type PropuestaResuelto = z.infer<typeof ResueltoEsquema>;

  export interface ContextoResuelto {
    fuentes: { prosa: string; entradaJugador: string };
    hechosNuevos: { id: string; entidades: string[] }[];
    /** Vivos (superadoPor null) y anteriores a este turno. */
    hechosVivos: { id: string; entidades: string[] }[];
    entidadesValidas: ReadonlySet<string>; // elenco + JUGADOR
    catalogo: CondicionMundo[];
    /** Activas en este índice, de la rama, de las entidades que se nombran. */
    activas: Condicion[];
    /** Resueltas en la rama (indiceFin no null). */
    resueltas: Condicion[];
    hilosAbiertos: ReadonlySet<string>; // estado !== 'cerrado'
  }

  export interface ResueltoValidado {
    superados: { nuevoId: string; antiguoId: string }[];
    abrir: { entidad: string; tipo: string; cita: string; causa: string | null }[];
    resolver: { condicionId: string; cita: string }[];
    cerrar: { hiloId: string; hechoId: string }[];
    rechazos: string[]; // una línea de log por rechazo, en español
  }

  export function validarResuelto(p: PropuestaResuelto, c: ContextoResuelto): ResueltoValidado;
  ```

**Reglas de `validarResuelto`** (código puro; cada regla con su prueba):
- **Superado:**
  - `nuevoId` es un hecho nuevo y `antiguoId` un hecho vivo;
  - los dos comparten al menos una entidad;
  - un antiguo se supera una sola vez, y nunca a sí mismo.
- **Efecto, en general:**
  - el `tipo` está en el catálogo y la `entidad` en `entidadesValidas`;
  - `rescatarCita(cita, fuentes)` no es null, y se guarda la cita rescatada.
- **Efecto `abre`:**
  - si ya hay uno activo del mismo tipo sobre la entidad, se rechaza por duplicado;
  - si `causa` no es null, tiene que ser un hecho nuevo cuyas `entidades` incluyan la entidad. Si no, se rechaza;
  - **no reabrir:** si hay uno resuelto del mismo tipo sobre la entidad y `causa` es null, se rechaza con «efecto «enfermo» sobre X ya resuelto: no se reabre sin causa».
- **Efecto `resuelve`:** tiene que haber uno activo del mismo tipo sobre la entidad, y se resuelve ese (el más antiguo si hay varios). Si no lo hay, se rechaza.
- **Cierre de hilo:**
  - `hiloId` está en `hilosAbiertos`;
  - `hechoId` es un hecho nuevo o vivo;
  - un hilo se cierra una sola vez.

**El prompt** (`prompts/resuelto.ts`):
- **Sistema:** se juzga solo lo que el pasaje muestra.
  - `superados`: un hecho nuevo hace falso o viejo a uno anterior («está curada» supera a «está enferma»);
  - `efectos`: un estado con tipo del catálogo que empieza o termina en el pasaje, con la frase literal. `causa` solo si un hecho nuevo lo provoca. **No se reabre** un efecto resuelto sin causa;
  - `hilosQueSeCierran`: solo si el pasaje resuelve el hilo, con el hecho que lo dice;
  - casi siempre las tres listas van vacías.
- **Mensaje:** el pasaje y la entrada del jugador; el catálogo de tipos; los efectos activos y los resueltos por entidad; los hechos nuevos con su id; los hechos vivos de las entidades presentes y del protagonista, con su id (como mucho 40, los más recientes); y los hilos abiertos con id, título, descripción y siguiente paso.
- El mensaje se vela como el del extractor (`velarNombres`, con `ocultosDe` y `visibles`), y a la vuelta se aplican `aliasAMarcas` y `marcasAIds`, como en `postproceso.ts:672`.

- [ ] **Paso 1: escribir las pruebas que fallan** de `validarResuelto` en `resuelto.test.ts`. Cada caso con su resultado:
  - un superado con otra entidad se rechaza; con el antiguo ya superado (no vivo) se rechaza;
  - un efecto de un tipo fuera del catálogo, o con una cita que no está en el pasaje, se rechaza;
  - un `abre` con la causa en un hecho nuevo de la misma entidad, sobre un tipo ya resuelto, pasa;
  - una causa que nombra a otra entidad se rechaza;
  - una causa que no es un hecho nuevo (por ejemplo, el id de un hecho descartado por el validador, que nunca se guardó) se rechaza;
  - `enfermo` resuelto y reabierto sin causa se rechaza con su línea;
  - un `resuelve` sin uno activo se rechaza;
  - un cierre de hilo con un hecho inexistente, con uno superado o sobre un hilo ya cerrado se rechaza; con un hecho nuevo pasa.

  **El prompt:** el mensaje no contiene el nombre de un no presentado, igual que la prueba equivalente del extractor.
- [ ] **Paso 2:** comprobar que fallan.
- [ ] **Paso 3:** implementar `validarResuelto`, el esquema, el prompt y `'resuelto'` en `PASOS_LLAMADA`. Añadir `ResueltoEsquema` a `eval/gramatica.ts` y al comentario de cabecera («los ocho caben»).
- [ ] **Paso 4:** `npm run typecheck` y `npx vitest run packages/server/tests/resuelto.test.ts` pasan.
- [ ] **Paso 5: commit** («F10: pasada de lo resuelto, esquema y validación»).

### Tarea 4: El post-proceso: aplicar lo resuelto, la ficha, la situación y las señales

**Archivos:**
- Modificar: `packages/server/src/engine/postproceso.ts`, `packages/server/src/engine/registro.ts` (`aplicarCabeceras`), `packages/server/src/engine/registro-texto.ts` (`estadoDesdeCondiciones`), `packages/server/src/engine/prompts/extractor.ts`, `packages/server/src/engine/turno.ts` y `packages/server/src/llm/simulado.ts`, si hace falta una respuesta por defecto para el paso `resuelto`.
- Prueba: ampliar `packages/server/tests/resuelto.test.ts` y crear `packages/server/tests/senales.test.ts`.

**Interfaces:**
- Consume:
  - `validarResuelto`, `ResueltoEsquema` y el prompt (tarea 3);
  - `cerrarHilo`, `resolverCondicion`, `condicionesResueltas` y `guardarResultadoMotor` (tarea 1);
  - `abrirCondicion`, `condicionesActivas`, `marcarSuperado` y `ramaHasta`, que ya existen.
- Produce:
  ```ts
  // registro-texto.ts
  export function estadoDesdeCondiciones(activas: { tipo: string }[]): string; // tipos únicos unidos con ', '; ESTADO_NORMAL si no hay
  // postproceso.ts, OpcionesPostproceso gana:
  //   escenaNueva: boolean;   // este turno abrió una escena (turno.ts lo sabe por resolucion/ritmoFinal)
  //   presentados: number;    // cuántos presentó de verdad aplicarPresentaciones en este turno
  ```

- [ ] **Paso 1: escribir las pruebas que fallan**, con el proveedor simulado y la base de pruebas.

  **El caso de Elena** (CUJ 4), por las dos vías (S30):
  - **el efecto:** turno A abre `enfermo` sobre un personaje y crea el hecho «X está enferma». En el turno B, la pasada lo resuelve con la cita de la cura y supera el hecho antiguo con el nuevo «X está curada». En el turno C, una propuesta de `enfermo` sin causa se rechaza;
  - **la situación:** en C el extractor no renueva la `situacionActual` de X, que queda vacía y no arrastra «con fiebre»;
  - **lo que ve el Narrador:** las condiciones activas de X en C no incluyen `enfermo`;
  - **rebobinar B** deja el efecto activo, el hecho antiguo vivo y el hilo abierto.

  **Las escrituras de la pasada:**
  - `superados` llama a `marcarSuperado` con `registrarCambio`;
  - un hilo cerrado por la pasada queda `cerrado`, con `cerradoPor` igual al hecho;
  - una `herida` de una tirada (`aplicarIntento`) después de una curada se abre igual, porque está exenta;
  - si la pasada lanza, el turno sigue, se escriben las señales y no se guarda ningún efecto.

  **La ficha:**
  - con `estadoVerificado` a true, `cabecera.estado` queda en «enfermo» tras abrirse y en «sin heridas» tras resolverse;
  - una ficha con `false` conserva su estado antiguo hasta el primer efecto de la entidad, que la pone a true;
  - `aplicarCabeceras` ya no escribe `estado`.

  **El extractor:** su esquema y su prompt ya no traen `estados[].estado`, y el prompt dice que la situación actual no describe estados físicos.

  **Las señales** (`senales.test.ts`), con la decisión releída del turno:
  - un turno con `hiloQueAvanza` aplicado da `['hilo']`; con tirada, `['tirada']`; con un efecto abierto o resuelto por la pasada, `['efecto']`; con una relación `peso: 'grave'` aplicada, `['relacion_grave']`; con escena nueva, `['escena']`; con una presentación, `['presentacion']`;
  - un turno que solo escribe `personaje_estado` y hechos corrientes da `[]`;
  - una ruptura sin otra señal da `[]` y deja una línea en el log; una ruptura con escena nueva da `['escena']` y el contador vuelve a 0;
  - si el post-proceso lanza, el `.catch` de `turno.ts` escribe `'desconocido'` y sella;
  - al final, `turnosSinAvance` sobre la rama real sube y baja con el rebobinado.
- [ ] **Paso 2:** comprobar que fallan.
- [ ] **Paso 3: implementar en `postproceso.ts`.**
  - **La rama:** al principio, `ramaIds` sale de `ramaHasta(db, turnoId)`, y las señales se juntan en un `Set<SenalAvance>`.
  - **Tras guardar los hechos**, se guardan sus ids nuevos (`{ id, entidades }`) en una lista.
  - **La pasada de lo resuelto**, en un try/catch propio y después de la sección de hilos, para que `hiloQueAvanza` ya esté aplicado:
    - se monta el contexto (`hechosVivos` con `listarHechos` filtrado a `superadoPor === null` y fuera de este turno; `activas` y `resueltas` de cada entidad presente y del protagonista; catálogo `mundo.sistema.condiciones`; `hilosAbiertos`);
    - se llama con `generarJson` (`paso: 'resuelto'`, `maxTokens: 1500`), se valida con `validarResuelto`, y cada rechazo va a `console.error` con el turno;
    - se escribe:
      - `marcarSuperado` tras `registrarCambio(db, turnoId, 'hecho', [antiguoId])`;
      - `abrirCondicion` con `duracion`, `resta` y `claves` del catálogo, `indiceInicio: indice` y `causa`;
      - `resolverCondicion(db, turnoId, id, indice)`;
      - `cerrarHilo(...)`;
    - si el catálogo está vacío, la pasada se lanza igual, por los superados y los hilos, y el prompt omite la sección de efectos.
  - **Las señales:**
    - `hilo`, si se aplicó `hiloQueAvanza` (el hilo existía) o se cerró uno;
    - `tirada`, si `opciones.tirada` no es null;
    - `efecto`, si se abrió o resolvió alguno;
    - `relacion_grave`, si `aplicarRegistro` aplicó alguna relación del extractor con `peso === 'grave'`. Si hace falta, `aplicarRegistro` devuelve cuántas graves aplicó;
    - `escena`, si `opciones.escenaNueva`;
    - `presentacion`, si `opciones.presentados > 0`.
  - **Al final**, antes de `sellarEfectos`, `guardarResultadoMotor(db, turnoId, [...senales])`. Si `decision.rupturaDeBucle !== 'ninguna'` y no hay señales, una línea en el log: «ruptura de bucle sin otra señal de avance».
  - **La ficha** (tras `aplicarRegistro` y la pasada), para `JUGADOR` y cada presente con ficha:
    - si la entidad tuvo un efecto este turno (de la pasada o de la tirada) y `estadoVerificado` es false, pasa a true;
    - si es true, `estado = estadoDesdeCondiciones(condicionesActivas(..., indice + 1, ramaIds))`;
    - solo se escribe si algo cambia, y con `registrarCambio(db, turnoId, 'ficha', [historiaId, personajeId])`.
  - **La situación actual:** `situacionActual: pedido?.situacionActual || ''`. Deja de arrastrarse.
- [ ] **Paso 4: implementar en el resto.**
  - **`registro.ts` (`aplicarCabeceras`):** ya no lee ni escribe `estado`, y `tocados` deja de incluir los estados.
  - **`prompts/extractor.ts` y `ExtraccionEsquema`:**
    - se quita `estado` de `estados`;
    - `situacionActual` es «una frase corta de dónde está y qué hace; nunca estados físicos (heridas, fiebre, cansancio): esos son efectos y los lleva el motor»;
    - se ajustan las pruebas del extractor que usen `estado`.
  - **`turno.ts`:**
    - pasa `escenaNueva` (si el ritmo final abre escena) y `presentados` (lo que confirma `aplicarPresentaciones`; si no devuelve nada, que devuelva el número de presentaciones nuevas) a `postprocesar`;
    - en el `.catch` (S25), tras `sellarEfectos`, `guardarResultadoMotor(db, turno.id, 'desconocido')` en su propio try/catch;
    - se comprueba que ningún `guardarTurno` posterior al post-proceso pisa `senales`, y si alguno lo hace, conserva el campo.
- [ ] **Paso 5:** `npm run typecheck` y `npx vitest run packages/server/tests/resuelto.test.ts packages/server/tests/senales.test.ts packages/server/tests/postproceso.test.ts packages/server/tests/turno.test.ts` pasan.
- [ ] **Paso 6: commit** («F10: aplicar lo resuelto, ficha por efectos y señales de avance»).

### Tarea 5: Gramática, documentación y cierre (la hace el controlador)

- [ ] `npm run gramatica`: los ocho esquemas caben, incluidos el Director con `rupturaDeBucle` y `ResueltoEsquema`.
- [ ] La suite completa, una vez.
- [ ] **Una partida real** de 6 a 10 turnos en *La séptima invocación*, con una base de pruebas en el scratchpad, que pase por los CUJ 4 y 5:
  - un estado que se abre y se resuelve;
  - un hilo cerrado;
  - una racha sin avance que obliga a una ruptura.

  Se miden:
  - las señales por turno;
  - la racha máxima;
  - las rupturas y si llevaron otra señal;
  - los rechazos de la pasada;
  - el coste del paso `resuelto` con `npm run coste`.
- [ ] La revisión final de toda la rama.
- [ ] Una sección F10 en `docs/DECISIONES-DE-LA-NOCHE.md`, la memoria y la unión a `master` con fast-forward, con subida a `origin`.
