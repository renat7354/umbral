# F8b: personajes nuevos — plan de implementación

> **Para agentes:** SUB-SKILL OBLIGATORIA: superpowers:subagent-driven-development (recomendada) o superpowers:executing-plans. Los pasos usan casillas (`- [ ]`).

**Objetivo:** el Director puede pedir un personaje nuevo con un papel (un rival, un aliado, la princesa del reino vecino) por la escena, por el mundo o por lo que hace el jugador. Una llamada de reparto despierta a alguien del elenco que encaje o inventa uno dentro de la biblia. El personaje entra en la escena por su epíteto, es solo de esa partida, se queda para siempre y rebobinar lo deshace.

**Arquitectura:**
- El Director gana `pidePersonaje: { papel, motivo } | null`.
- **Medido el 2026-11-23:** cabe en la gramática, porque F8 sacó `ofertaDeSalto`. §12b decía «un valor de enum, o el campo que se elija al planear»: se elige el campo, que no sobrecarga `compas`.
- Cuando viene, una llamada de reparto (paso `reparto`, modelo del Director) elige un `existenteId` del elenco o propone uno `nuevo`.
- El motor valida y guarda el personaje con `historia_id`. Los personajes pasan a ser del mundo (`historia_id` null) o de una partida.
- Todo ocurre antes del Narrador, para que el personaje aparezca en este mismo turno.

**Tecnología:** TypeScript, Zod, PGlite, Fastify, React, Vitest.

**Diseño:** `docs/designs/umbral-e2-tu-personaje-es-tuyo.md` §12b, más §11 (conocidos y epítetos) y `engine/menores.ts`.

## Restricciones globales

- Todo en español: código, prompts y commits. Los commits terminan con `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- **El modelo dice QUÉ, el motor comprueba:**
  - el nombre es único en la partida y no choca con las formas del nombre de nadie;
  - el epíteto es obligatorio, único y no contiene el nombre;
  - la edad sale del dato que da el modelo: si falta o no es un número, cuenta como **menor**;
  - el expediente no viaja nunca al jugador.
- **Contenido:** nunca romance con un menor (`engine/menores.ts`). En U.A. los estudiantes son menores. El personaje nuevo no puede contradecir la biblia.
- **El jugador solo ve lo que su personaje podría saber:** el nuevo entra como desconocido, con su epíteto, igual que cualquier otro.
- **Rebobinar lo deshace todo:** la creación pasa por `registrarCambio(db, turnoId, 'personaje', [id])` y `registrarCambio(db, turnoId, 'personaje_estado', …)`. Las dos tablas ya están en la lista blanca.
- **Si el reparto falla, el turno sigue siendo válido,** sin personaje nuevo.
- **Un personaje de una partida nunca aparece en otra,** aunque sea del mismo mundo.
- **Presupuesto de gramática:** el esquema del Director cambia (gana `pidePersonaje`) y cabe. `npm run gramatica` tiene que dar «cabe» en los siete esquemas (el de reparto incluido) antes de cada commit que toque un esquema. Actualiza la prueba del presupuesto.
- `reparto` entra en `PASOS_LLAMADA` y en el `CHECK` de `llamada_modelo`.
- Nunca leer `.env`. No arrancar servidores. Pruebas sueltas; la suite completa, una vez, en la Tarea 5.

---

### Tarea 1: personajes de la partida

**Archivos:**
- Modificar: `packages/server/src/db/schema.sql` (`ALTER TABLE personaje ADD COLUMN IF NOT EXISTS historia_id text;` y un índice por `(mundo_id, historia_id)`)
- Modificar: `packages/server/src/db/repos/personaje.ts`, más todos los que listan personajes de un mundo (búscalos con grep: `listarPersonajes`, `FROM personaje`, `nombrablesDe`, `repartoDelMundo`, `elenco`…)
- Modificar: `packages/shared/src/types/mundo.ts` (`Personaje.historiaId: string | null`)
- Probar: `packages/server/tests/personajes-partida.test.ts` (nuevo)

**Interfaces:**
- Produce:
  - `listarPersonajes(db, mundoId, historiaId: string | null)`, que devuelve los del mundo más los de esa partida; con `null`, solo los del mundo;
  - `crearPersonajeDePartida(db, turnoId, historiaId, p: Omit<Personaje,'historiaId'>)`, que llama a `registrarCambio(db, turnoId, 'personaje', [p.id])` antes del INSERT.
- Todo lo que monta el contexto de una partida (precarga, Director, Narrador, extractor, conocidos, rutas de la historia y su ficha) pasa el `historiaId`.
- `/api/mundos/:id/personajes` sigue mostrando solo los del mundo.

- [ ] **Paso 1: las pruebas que fallan**
  - Un personaje creado en la partida A sale en el elenco de A y no en el de B, del mismo mundo.
  - Rebobinar el turno que lo creó lo borra.
  - `/api/mundos/:id/personajes` no lo lista.
  - `nombrablesDe` de A lo incluye (para el velado de F7).
- [ ] **Paso 2: implementar.** Cambia cada llamada a la versión con `historiaId`. Comprueba con `npm run typecheck` que no queda ninguna sin el argumento: hazlo obligatorio en la firma.
- [ ] **Paso 3: comprobar** las pruebas nuevas, `turno.test.ts`, `motor.test.ts`, `api.test.ts`, `conocidos-repo.test.ts` y `repos.test.ts`, y `npm run typecheck`.
- [ ] **Paso 4: commit.** `F8b: los personajes pueden ser de una partida; cada partida ve solo los suyos`

---

### Tarea 2: el Director pide un personaje

**Archivos:**
- Modificar: `packages/shared/src/types/director.ts` (`pidePersonaje`), `packages/shared/tests/director.test.ts` (el presupuesto)
- Modificar: `packages/server/src/engine/prompts/director.ts` (la regla)
- Modificar: `packages/server/src/engine/director.ts` (`sanearDecision`)
- Modificar: `packages/web/src/componentes/PorQue.tsx` (muestra el papel y el motivo)
- Modificar: `decisionDeEmergencia`, `llm/demo.ts` y los literales de las pruebas (`pidePersonaje: null`)

**Interfaces:**
- Produce: `DecisionDirectorEsquema.pidePersonaje: z.object({ papel: z.string(), motivo: z.enum(['escena','mundo','jugador']) }).nullable()`. En `DecisionGuardadaEsquema`, con `.default(null)`.

**La regla del prompt** (en el bloque fijo, junto al reparto):

```
# Personajes nuevos

Si la historia necesita a alguien con un papel que nadie del elenco puede cubrir — un rival, un aliado, alguien que viene a evaluar o a pedir algo —, pídelo en 'pidePersonaje' con el papel en pocas palabras y el motivo:
- 'escena': falta ese papel aquí y ahora;
- 'mundo': un hilo lleva tiempo parado, o una facción o un lugar tendría motivos para moverse;
- 'jugador': lo que hace el protagonista lo pide (busca a alguien, pide ayuda, provoca a un poder) y encaja con la escena.
Antes de pedirlo, mira el elenco: si alguien que no está en escena encaja, hazlo entrar en 'entran' en lugar de pedir uno nuevo. No pidas un personaje para algo que puede hacer un figurante sin nombre. Casi nunca hace falta: lo normal es null.
```

- **`sanearDecision`:** un `papel` vacío pasa a null, con su descarte.

- [ ] **Paso 1: las pruebas que fallan**
  - El esquema acepta `pidePersonaje`.
  - El presupuesto de gramática lista las rutas nuevas.
  - El prompt contiene la regla.
  - `sanearDecision` anula un papel vacío.
- [ ] **Paso 2: implementar,** y actualiza el comentario del presupuesto con la medida.
- [ ] **Paso 3: comprobar.** `npx vitest run packages/shared/tests/director.test.ts packages/server/tests/director.test.ts`, `npm run typecheck` y `npm run gramatica`.
- [ ] **Paso 4: commit.** `F8b: el Director puede pedir un personaje con un papel`

---

### Tarea 3: el reparto

**Archivos:**
- Crear: `packages/server/src/engine/reparto.ts` (esquema, `repartir`, `validarPersonajeNuevo`)
- Crear: `packages/server/src/engine/prompts/reparto.ts`
- Modificar: `packages/server/src/llm/provider.ts`, `packages/server/src/db/schema.sql` (el `CHECK`), `packages/server/src/llm/simulado.ts` y `packages/server/eval/gramatica.ts`
- Crear: `packages/server/tests/reparto.test.ts`

**Interfaces:**
- Produce:
  - `RepartoEsquema`, la forma exacta medida que cabe:
    ```ts
    z.object({ eleccion: z.object({
      existenteId: z.string().nullable(),
      nuevo: z.object({ nombre: z.string(), epiteto: z.string(), edad: z.number().int().nullable(), papel: z.string(), resena: z.string(), expediente: z.string(), rasgos: z.array(z.string()), anclaVisual: z.string(), afiliacion: z.string() }).nullable(),
      motivo: z.string(),
    }) })
    ```
  - `repartir(proveedor, contexto: ContextoReparto, etiqueta): Promise<{ eleccion | null; uso }>`. Nunca lanza;
  - `interface ContextoReparto`:
    - `mundo: { nombre, premisa, biblia, tono }`;
    - `papel: string`;
    - `motivo: 'escena' | 'mundo' | 'jugador'`;
    - `escena: { titulo, lugar, proposito }`;
    - `elenco: { id, nombre, resena, situacion, enEscena: boolean }[]`;
    - `menoresDelMundo: string`, una línea con la regla de menores del mundo;
  - `validarPersonajeNuevo(nuevo, ctx: { nombrables: PersonajeNombrable[]; epitetos: string[]; mundoId: string }): { personaje: PersonajeNuevoValido | null; descartes: string[] }`;
  - `elegirExistente(existenteId, elenco): string | null`. Lo acepta si es un personaje del elenco que no está en escena y no está `retirado`.

**Las reglas de `validarPersonajeNuevo`:**
- **Nombre:** no vacío. Ninguna de sus formas (`formasDelNombre`) coincide con una forma de otro nombrable; si coincide, se descarta.
- **Epíteto:** no vacío, distinto de todos los del mundo y de la partida, y no contiene ninguna forma del nombre nuevo; si no cumple, se descarta.
- **Edad:**
  - `menor = edad === null || edad < 18`;
  - si el mundo tiene otra regla de mayoría de edad (búscala en `menores.ts` o en los datos), úsala;
  - las fijos quedan con `edad` y `menor`, `conocidoDesdeElInicio: false` y `nombreEsPalabra: false`.
- **El id:** el nombre de pila en minúsculas y sin tildes; si choca, con sufijo `-2`, `-3`, etc.
- **Datos sin cifras:** nada de cifras de atributos en la reseña ni en los rasgos.

**El prompt del reparto** pide, en español:
- Primero, mirar el elenco: si alguien que no está en escena encaja con el papel, elegirlo (`existenteId`) y dejar `nuevo` null.
- Si no, inventar UNO dentro de la biblia, el tono y la geografía, sin contradecir nada.
- **Reseña:** lo que se ve y se sabe de él en público, 40-80 palabras, sin secretos.
- **Expediente:** lo que solo sabe el motor, incluidos sus secretos y lo que quiere.
- **Epíteto:** lo que vería el protagonista sin conocerle («la joven del estandarte de un reino vecino»).
- **Edad:** un número.
- En U.A., si es estudiante es menor, y nunca tiene un papel romántico.

- [ ] **Paso 1: las pruebas que fallan,** un caso por regla:
  - nombre repetido;
  - epíteto repetido o que contiene el nombre;
  - edad null que da menor;
  - id con sufijo;
  - `existenteId` de alguien en escena o retirado, que se descarta;
  - `repartir` con un proveedor que falla, que devuelve null;
  - el paso `reparto` en `llamada_modelo`.
- [ ] **Paso 2: implementar.**
- [ ] **Paso 3: comprobar.** `npx vitest run packages/server/tests/reparto.test.ts packages/server/tests/db.test.ts`, `npm run typecheck` y `npm run gramatica`.
- [ ] **Paso 4: commit.** `F8b: el reparto despierta a alguien del elenco o inventa uno, validado por el motor`

---

### Tarea 4: el personaje nuevo en el turno

**Archivos:**
- Modificar: `packages/server/src/engine/turno.ts`, `packages/server/src/engine/precarga.ts` (contexto del reparto)
- Probar: `packages/server/tests/turno.test.ts`, `packages/server/tests/menores-contexto.test.ts`

**El flujo,** cuando `decision.pidePersonaje` no es null, después del Director y antes del Narrador:
1. `repartir(...)`. El evento `pensando` puede llevar `fase: 'reparto'` si el tipo lo permite; si no, no hace falta.
2. **Con `existenteId` válido:** se añade a `entran`, con `motivoDiegetico` = el papel.
3. **Con `nuevo` válido:**
   - `crearPersonajeDePartida`, con `situacion: 'despierto'`, el expediente, las fijos de la validación y `historia_id`;
   - su `personaje_estado` (con `registrarCambio`);
   - se añade a `entran`.
4. **Los conocidos y el velado del Narrador** se recalculan con el personaje nuevo: no está presentado, así que el Narrador lo ve por su epíteto.
5. **La decisión guardada** (`DecisionTurno`) gana `llegada: { personajeId, nuevo: boolean, papel, motivo } | null`, con `.default(null)` y fuera de la gramática del modelo, como `tirada`. «¿Por qué?» la muestra.
6. **Si algo falla,** el turno sigue sin personaje y se registra el error.

- [ ] **Paso 1: las pruebas que fallan,** con el proveedor simulado:
  - un turno con `pidePersonaje` y un reparto `nuevo` crea el personaje, que está en escena y en la ficha de la partida, y la prosa del Narrador lo recibe velado (su epíteto, nunca el nombre);
  - rebobinar lo borra;
  - con `existenteId` entra uno del elenco y no se crea nada;
  - el reparto que falla deja un turno válido;
  - **en U.A.,** un personaje nuevo con edad null queda como menor, y un intento de romance con él lo bloquea `menores.ts`;
  - el personaje de esta partida no aparece en otra.
- [ ] **Paso 2: implementar.**
- [ ] **Paso 3: comprobar** las pruebas de `turno`, `motor`, `menores-contexto`, `conocidos-repo` y `api`, y `npm run typecheck`.
- [ ] **Paso 4: commit.** `F8b: el personaje pedido entra en el turno, velado y rebobinable`

---

### Tarea 5: partida real y cierre

- [ ] **Paso 1:** `npm run gramatica`: los siete esquemas caben.
- [ ] **Paso 2:** la suite completa, una vez.
- [ ] **Paso 3: partida real** en *La séptima invocación*, en proceso, de unos 10 turnos. Incluye una acción del jugador que pida a alguien («busco a alguien de fuera del palacio que sepa de la Marea»).

  Comprueba y apunta:
  - si el Director pide personaje y por qué motivo;
  - si el reparto eligió a alguien del elenco o inventó uno, y si el inventado encaja con la biblia (léelo);
  - que entra por su epíteto, que se presenta si llega el caso y que vuelve en un turno posterior;
  - cuántos llegan en la partida;
  - el coste del paso `reparto`;
  - 0 fugas de nombre.
- [ ] **Paso 4: DECISIONES.** Escribe la sección F8b.
- [ ] **Paso 5:** unir a `master` con fast-forward, subir a `origin` y avisar al autor.
