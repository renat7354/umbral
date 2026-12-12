# Umbral

Motor de rol narrativo personal en español: una novela que el usuario lee y en
la que participa. Un solo usuario (el autor). Todo el texto del producto, los
prompts, los commits y las conversaciones van en español.

## Arquitectura en una línea

Cada turno: **Director** (decide quién está, qué pasa; JSON validado con Zod)
→ **Narrador** (escribe la prosa en streaming) → **post-proceso** (extractor de
hechos, sugerencias, fichas, registro, ecos), todo en
`packages/server/src/engine/`.

- `packages/shared` — tipos y esquemas compartidos.
- `packages/server` — Fastify 5, PGlite (Postgres embebido), el motor.
- `packages/web` — React 19 + Vite, el lector.
- `worlds/<mundo>/` — `mundo.json`, `biblia.md`, `personajes.json`.
- `docs/superpowers/specs` y `docs/superpowers/plans` — diseños y planes;
  `docs/DECISIONES-DE-LA-NOCHE.md` — qué se probó y qué salió.

## Principios de diseño que no se negocian

- **El modelo dice QUÉ, el motor calcula CUÁNTO** y valida que sea posible.
  Las reglas que importan (quién sabe qué, cuánto se mueve una relación,
  de dónde sale un rumor) se comprueban en código, nunca se delegan al modelo.
- **El Narrador nunca ve cifras.** Relaciones, atributos y niveles le llegan en
  palabras. El Director sí ve cifras.
- **El jugador solo ve lo que su personaje podría saber.** Se filtra en el
  servidor, no en la interfaz: lo que no se manda no se puede pintar por error.
  Secretos de expediente nunca viajan al jugador ni al Narrador.
- **Nadie sabe lo que hizo el protagonista** salvo quien lo presenció o lo oyó
  por un eco registrado.
- **Rebobinar lo deshace todo:** `registrarCambio(db, turnoId, tabla, claves)`
  antes de cada escritura dentro de un turno; la tabla tiene que estar en la
  lista blanca de `db/repos/efecto.ts`.
- **Campos que rellena un modelo: obligatorios** dentro de cada objeto del
  esquema (un campo opcional, el modelo lo omite casi siempre). Los arrays nuevos llevan
  `.default([])` para que las decisiones guardadas sigan validando.
- **Si una pasada del post-proceso falla, el turno sigue siendo válido.**
- **Ningún hecho del extractor se guarda sin pasar por `validarHechos`** (`engine/memoria/validar-hechos.ts`): cita literal y reglas de nombres, cifras, edad, parentescos y alias. Los de `aplicarObjetos` van con `cita` null y quedan exentos.
- **Cada llamada al modelo lleva su paso** (`etiqueta.paso`): así se registra en `llamada_modelo` y `npm run coste` la cuenta.
- **Nadie usa un nombre que el protagonista no ha oído** (puerta de entrada, `engine/conocidos.ts`). Hasta que un personaje queda presentado (`personaje_estado.presentado_en_turno`), el Narrador, el extractor, las sugerencias y la API lo ven por su epíteto. Los modelos que escriben texto citable lo reciben como `{p:id} epíteto` y al lector viaja un alias opaco, nunca el id. El Director, las fichas y los rumores ven los nombres canónicos porque no escriben texto visible.
- **La prosa no decide por el protagonista** (puerta de salida, `engine/puerta/`). Lo que se muestra, se guarda, lee el extractor y vuelve al prompt es **una sola versión del texto**. La puerta corta (`MODO_PUERTA = 'corte'`): el léxico marca, y un juez barato (paso `puerta`, `engine/puerta/juez.ts`) confirma o absuelve solo los rechazos de R1. Si el juez falla, la frase pasa. Si el corte deja menos de 120 palabras, se pide una continuación que vuelve a pasar por la puerta, un solo intento. Las negaciones solo cuentan si contradicen lo que escribió el jugador o responden por él a una pregunta directa.
- **El dado lo tira el código, y la dificultad sale de los datos** (`engine/arbitro.ts`, `engine/tirada.ts`, `engine/intento.ts`). El árbitro solo nombra la clave, la oposición y los factores. Cada factor necesita un apoyo (un hecho o una cita de la entrada), y sin él se descarta. Las bandas, el modificador y los 2d6 los pone el motor. Al jugador le llegan solo la clave, el resultado y el coste, y al Narrador, en palabras.
- **Los estados son condiciones y no se reabren sin causa** (`condicion`, `engine/resuelto.ts`). Un efecto resuelto o un hilo cerrado no vuelve sin un hecho nuevo con cita que lo cause. El estado de una ficha verificada se calcula al leerlo (`engine/estado-ficha.ts`).
- **Las gramáticas están llenas.** La API rechaza con un 400 un esquema del Director o del extractor que crezca, y las pruebas no lo ven. Comprobar cada cambio de esquema con `npm run gramatica`. Lo que no quepa en el extractor va a la pasada «lo resuelto» (paso `resuelto`), no a una llamada nueva.

## Contenido

- Los vínculos llevan un `tipo`; el romance entre adultos se permite; **nunca con un menor**, bloqueado en código (`engine/menores.ts`: el `tipo`, la marca `romantico` de los rumores y una red de palabras). La edad y la marca de menor salen solo de los datos; lo desconocido cuenta como menor.
- En **U.A. (`ua-el-asiento-vacio`) los estudiantes son menores**: nunca
  contenido romántico ni sexual que los implique, en ningún prompt ni mundo.
- Al escribir contenido de mundos (vínculos, expedientes), no inventar nada que
  contradiga la biblia ni meter secretos en campos que el jugador puede ver.

## Seguridad y datos del usuario

- **Nunca leer ni imprimir `.env`** (contiene `ANTHROPIC_API_KEY`). Para
  comprobar la clave, mirar formato y longitud sin mostrarla.
- No escribir la `CLAVE_ACCESO` del usuario en la interfaz. Para ver la UI,
  arrancar un servidor propio con una clave temporal generada para esa sesión.
- `packages/server/datos/` son las partidas reales del usuario: hacer copia en
  el scratchpad antes de cualquier prueba que arranque el servidor, y consultar
  siempre sobre una copia, nunca sobre la original.
- Borrar las partidas de prueba al terminar; las del usuario no se tocan.

## Cómo trabajar

- Comandos desde la raíz: `npm run typecheck`, `npx vitest run <ruta>`; la
  suite completa (`npx vitest run`) tarda ~10 min — lanzarla una vez, sin
  duplicarla y sin dejar procesos en segundo plano.
- `npm run coste` (`-- --desde A --hasta B` para una ventana) da el gasto real por turno y por paso.
- Banco del extractor: `npm run eval:extractor` (gasta API; `--reservados` solo al cierre de una etapa). Diseños: `docs/superpowers/specs` (flujo superpowers) y `docs/designs` (flujo EGM).
- Servidor de desarrollo: `.claude/launch.json` (`umbral-arrancar`,
  puerto 5173; API en 8787). **Nunca arrancar un segundo servidor** si el
  usuario tiene uno en marcha (hay cerrojo de instancia única): comprobar antes
  con `curl http://localhost:8787/api/historias`. Pararlo al acabar.
- Las pruebas automáticas no bastan: los cambios de motor se validan con una
  **partida real** contra la API (script de turnos en el scratchpad) antes de
  unir a `master`. Varios fallos solo salieron jugando.
- Ramas por funcionalidad; unir a `master` con fast-forward y **subir a GitHub**
  (`origin`, repo privado) tras cada avance importante, avisando al usuario.
- Ediciones directas; no usar scripts que conviertan `\n` dentro de cadenas JS
  en saltos de línea reales.

## Agent skills

### Issue tracker

Los issues viven en GitHub Issues de `renat7354/umbral` (con `gh`). Ver `docs/agents/issue-tracker.md`.

### Triage labels

Las cinco etiquetas por defecto (`needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`). Ver `docs/agents/triage-labels.md`.

### Domain docs

Un solo contexto: `GLOSSARY.md` y `docs/adr/` en la raíz. Ver `docs/agents/domain.md`.
