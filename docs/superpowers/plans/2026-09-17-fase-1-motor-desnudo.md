# Fase 1 — El motor desnudo · Plan de implementación

> **Nota sobre el formato:** este plan lo ejecuta la misma sesión que lo escribe,
> con el diseño entero en contexto. Por eso es exhaustivo en **estructura de
> ficheros, interfaces y criterios de prueba** —lo que fija la corrección— y no
> duplica línea por línea el código que va a escribirse acto seguido. Si se
> retoma en una sesión nueva, léase junto con la especificación.

**Objetivo:** un motor de rol narrativo jugable de punta a punta —Director +
Narrador, memoria de cuatro capas, rebobinado en árbol— con un lector web usable
en móvil y PC, y un mundo de pruebas de doce personajes.

**Arquitectura:** monorepo npm con tres paquetes (`shared`, `server`, `web`). El
servidor orquesta cada turno en dos pasadas contra un proveedor de modelo
intercambiable; el post-proceso corre después de responder. La base de datos es
Postgres, embebida en desarrollo (PGlite) y gestionada en producción (Neon), con
**el mismo SQL en ambos casos**.

**Stack:** TypeScript en todo. Node 24 + Fastify. React 19 + Vite. PGlite 0.2.17
(dev/test) / `pg` (prod). Vitest. Zod para los contratos.

**Spec:** `docs/superpowers/specs/2026-09-17-motor-rol-narrativo-design.md`

---

## Restricciones globales

- **Narración en segunda persona.** El narrador describe lo que el jugador
  percibe; **nunca decide por él lo que hace, siente o dice.** Regla verificada
  por prueba.
- **La reseña de todos los personajes va siempre en el contexto.** El expediente,
  solo de quien actúa.
- **Nadie entra en escena sin motivo diegético.** La decisión del Director incluye
  el motivo, y se guarda.
- **Antes de inventar un personaje, buscar en el elenco.**
- **El post-proceso nunca bloquea la respuesta al jugador.**
- **Rebobinar deshace también los efectos en memoria**, de forma exacta.
- **Cada hecho registra sus testigos.** Fase 1 los almacena; la fase 2 los aplica
  al filtrar lo que cada personaje sabe.
- **Todo texto de cara al usuario, en español.**
- **Todo debe funcionar sin clave de API** mediante el proveedor simulado, y
  funcionar de verdad al poner una clave.
- **Se verifica en 375px y 1920px** antes de dar por cerrada la fase.

---

## Estructura de ficheros

### `packages/shared` — contratos compartidos

| Fichero | Responsabilidad |
|---|---|
| `src/types/mundo.ts` | `Mundo`, `Personaje` (reseña + expediente), `Rasgo`, `EstiloVisual` |
| `src/types/historia.ts` | `Historia`, `Turno`, `Escena`, `EntradaJugador` |
| `src/types/memoria.ts` | `Hecho`, `Hilo`, `Relacion`, `SucesoFormativo` |
| `src/types/director.ts` | **`DecisionDirector` + su esquema Zod.** El contrato central |
| `src/types/api.ts` | DTOs de entrada/salida de la API |
| `src/index.ts` | Reexporta todo |

### `packages/server`

| Fichero | Responsabilidad |
|---|---|
| `src/config.ts` | Lectura y validación de variables de entorno |
| `src/db/client.ts` | Adaptador: PGlite o `pg` tras una misma interfaz `Db` |
| `src/db/schema.sql` | Esquema completo, un solo fichero |
| `src/db/migrate.ts` | Aplica el esquema; idempotente |
| `src/db/repos/*.ts` | Un repositorio por entidad. Sin lógica de negocio |
| `src/llm/provider.ts` | Interfaz `ProveedorModelo` (generar / generarJson / generarStream) |
| `src/llm/anthropic.ts` | Implementación real, con caché de prompts |
| `src/llm/simulado.ts` | Implementación determinista para pruebas y demo sin clave |
| `src/embeddings/*.ts` | Interfaz + implementación determinista local |
| `src/engine/precarga.ts` | Monta la entrada del Director. **Sin IA** |
| `src/engine/director.ts` | Pasada 1 → `DecisionDirector` validada |
| `src/engine/narrador.ts` | Pasada 2 → prosa en streaming |
| `src/engine/postproceso.ts` | Extrae hechos, actualiza estados, mueve hilos |
| `src/engine/turno.ts` | Orquesta el turno completo |
| `src/engine/rebobinado.ts` | Árbol de turnos y deshacer efectos |
| `src/engine/recuperacion.ts` | Las cuatro fuentes de memoria + anclados |
| `src/engine/prompts/*.ts` | Los prompts, aislados y versionados |
| `src/routes/*.ts` | HTTP. Sin lógica |
| `src/worlds/loader.ts` | Carga mundos desde `/worlds` a la base de datos |

### `packages/web`

| Fichero | Responsabilidad |
|---|---|
| `src/App.tsx` | Rutas: biblioteca ↔ lector |
| `src/lib/api.ts` | Cliente HTTP + consumo del stream |
| `src/componentes/Lector.tsx` | La novela: lista de pasajes |
| `src/componentes/Pasaje.tsx` | Un turno + sus acciones |
| `src/componentes/Componer.tsx` | Caja de entrada del jugador |
| `src/componentes/PanelEscena.tsx` | Elenco presente, hilos, memoria |
| `src/componentes/PorQue.tsx` | "Ver qué decidió el Director" |
| `src/componentes/Biblioteca.tsx` | Portada: mundos e historias |
| `src/estilos/tipografia.css` | El lector. **Aquí se gana la inmersión** |

### `worlds/el-ultimo-tren/`

Mundo original de pruebas: un tren que no se detiene, cruzando un mundo que se
borra a su paso. Doce personajes. **Elegido a propósito por ser un espacio
cerrado**: nadie puede irse, lo que convierte el reparto de escenas en un problema
real y hace del mundo un buen banco de pruebas para el casting.

---

## Tareas

### Tarea 1 — Andamiaje del monorepo

**Ficheros:** `package.json`, `tsconfig.base.json`, `.gitignore`, `.env.example`,
`packages/*/package.json`, `vitest.config.ts`

- [ ] Workspaces npm con los tres paquetes; TypeScript estricto
- [ ] Vitest configurado en la raíz, capaz de ver los tres paquetes
- [ ] Una prueba trivial que pase, para validar el arnés
- [ ] `npm test` en verde
- [ ] Commit

### Tarea 2 — Contratos compartidos

**Ficheros:** `packages/shared/src/types/*.ts`

**Produce:** todos los tipos que consumen las tareas siguientes. El más
importante:

```ts
DecisionDirector = {
  enEscena:      { personajeId: string; motivo: string }[]
  entran:        { personajeId: string; motivoDiegetico: string }[]
  salen:         { personajeId: string; motivo: string }[]
  memoriasUsadas: string[]          // ids de hechos, elegidos entre los candidatos
  hiloQueAvanza:  { hiloId: string; paso: string } | null
  compas:        'respiro' | 'tension' | 'revelacion' | 'accion' | 'transicion'
  formativo:     { personajeId: string; suceso: string; rasgo: string;
                   direccion: 'sube' | 'baja' }[]
  personajeNuevoNecesario: { papel: string; justificacion: string } | null
  notaParaNarrador: string
}
```

- [ ] Pruebas del esquema Zod: acepta una decisión válida, rechaza compás inválido,
      rechaza `entran` sin `motivoDiegetico`
- [ ] Implementar tipos y esquemas
- [ ] Pruebas en verde
- [ ] Commit

### Tarea 3 — Capa de base de datos

**Ficheros:** `src/db/client.ts`, `src/db/schema.sql`, `src/db/migrate.ts`

**Produce:** `interface Db { query, exec, transaction }`, `crearDb(config)`

Tablas: `mundo`, `personaje`, `personaje_estado`, `rasgo`, `suceso_formativo`,
`historia`, `turno`, `escena`, `hecho`, `hecho_testigo`, `hilo`, `relacion`,
`efecto_turno`.

`efecto_turno` es la clave del rebobinado exacto: registra, por turno, cada fila
que ese turno creó o modificó y su valor anterior.

- [ ] Prueba: migrar sobre una PGlite en memoria crea todas las tablas
- [ ] Prueba: migrar dos veces es idempotente
- [ ] Prueba: búsqueda vectorial devuelve el vecino más próximo
- [ ] Prueba: consulta recursiva reconstruye la rama desde una hoja
- [ ] Implementar
- [ ] Pruebas en verde
- [ ] Commit

### Tarea 4 — Repositorios

**Ficheros:** `src/db/repos/*.ts`

Acceso a datos puro, sin reglas de negocio. Cada repositorio con sus pruebas
contra PGlite real (no simulada: la base de datos embebida es tan barata que no
hay excusa para simularla).

- [ ] Pruebas por repositorio: alta, consulta, actualización
- [ ] Prueba específica: `personajeRepo.listarResenas(mundoId)` devuelve **todos**
      los personajes, dormidos incluidos
- [ ] Implementar
- [ ] Pruebas en verde
- [ ] Commit

### Tarea 5 — Proveedor de modelo

**Ficheros:** `src/llm/provider.ts`, `anthropic.ts`, `simulado.ts`, `index.ts`

```ts
interface ProveedorModelo {
  generarJson<T>(opts: { sistema: string; usuario: string;
                         esquema: ZodSchema<T>; bloqueCacheado?: string }): Promise<T>
  generarStream(opts: { sistema: string; usuario: string;
                        bloqueCacheado?: string }): AsyncIterable<string>
}
```

El simulado lee guiones desde el propio test y produce salida determinista; sin
guion, genera prosa de relleno coherente y una decisión de Director válida, para
que la interfaz sea explorable sin clave.

- [ ] Prueba: el simulado devuelve lo que se le guionó
- [ ] Prueba: `generarJson` reintenta una vez si el JSON no valida contra el esquema
- [ ] Prueba: el adaptador de Anthropic marca el bloque cacheado correctamente
      (verificada sobre la petición construida, sin llamar a la red)
- [ ] Implementar
- [ ] Pruebas en verde
- [ ] Commit

### Tarea 6 — Recuperación de memoria

**Ficheros:** `src/engine/recuperacion.ts`, `src/embeddings/*`

Cuatro fuentes unidas y deduplicadas: semántica, por entidad en escena, recencia,
importancia. **Más los anclados, que se añaden siempre y sin pasar por la unión.**

- [ ] Prueba: un hecho anclado aparece aunque no case con nada de la escena
- [ ] Prueba: los hechos de un personaje en escena aparecen entre los candidatos
- [ ] Prueba: sin proveedor de embeddings, las otras tres fuentes siguen
      funcionando (degradación elegante)
- [ ] Prueba: no hay duplicados en el resultado
- [ ] Implementar
- [ ] Pruebas en verde
- [ ] Commit

### Tarea 7 — Pre-carga

**Ficheros:** `src/engine/precarga.ts`

Monta la entrada del Director sin llamar a ninguna IA: reseñas del elenco
completo, escena, hilos, últimos turnos literales, candidatos de memoria.

- [ ] Prueba: incluye las reseñas de **todos** los personajes del mundo
- [ ] Prueba: incluye los expedientes de **ninguno**
- [ ] Prueba: incluye los últimos N turnos en literal, en orden
- [ ] Prueba: marca cuántas escenas lleva ausente cada personaje
- [ ] Implementar
- [ ] Pruebas en verde
- [ ] Commit

### Tarea 8 — El Director

**Ficheros:** `src/engine/director.ts`, `src/engine/prompts/director.ts`

- [ ] Prueba: un personaje marcado como muerto nunca aparece en `entran`
- [ ] Prueba: toda entrada trae `motivoDiegetico` no vacío
- [ ] Prueba: las memorias elegidas son un subconjunto de las candidatas
- [ ] Prueba: si el modelo devuelve basura, se reintenta y luego se degrada a una
      decisión mínima válida (seguir con quien ya está en escena)
- [ ] Implementar
- [ ] Pruebas en verde
- [ ] Commit

### Tarea 9 — El Narrador

**Ficheros:** `src/engine/narrador.ts`, `src/engine/prompts/narrador.ts`

- [ ] Prueba: recibe los expedientes de quien actúa y de nadie más
- [ ] Prueba: el prompt contiene la prohibición de decidir por el jugador
- [ ] Prueba: el stream emite fragmentos y se acumula al texto completo
- [ ] Implementar
- [ ] Pruebas en verde
- [ ] Commit

### Tarea 10 — Post-proceso

**Ficheros:** `src/engine/postproceso.ts`

Extrae hechos (con testigos = quien estaba en escena), actualiza estados, anota
sucesos formativos, mueve el hilo. **Y registra cada cambio en `efecto_turno`.**

- [ ] Prueba: los hechos extraídos quedan con los testigos correctos
- [ ] Prueba: todo cambio queda registrado en `efecto_turno` con su valor anterior
- [ ] Prueba: un suceso formativo abre grieta, no consolida
- [ ] Prueba: un segundo suceso sobre el mismo rasgo sí consolida
- [ ] Implementar
- [ ] Pruebas en verde
- [ ] Commit

### Tarea 11 — Orquestación del turno

**Ficheros:** `src/engine/turno.ts`

- [ ] Prueba: el turno devuelve la prosa **antes** de que el post-proceso termine
- [ ] Prueba: si el post-proceso falla, el turno sigue siendo válido y se registra
      el fallo
- [ ] Prueba de integración: tres turnos seguidos con el proveedor simulado dejan
      la base de datos coherente
- [ ] Implementar
- [ ] Pruebas en verde
- [ ] Commit

### Tarea 12 — Rebobinado

**Ficheros:** `src/engine/rebobinado.ts`

- [ ] **Prueba invariante:** estado → turno → rebobinar → el estado es equivalente
      al inicial (hechos, estados de personaje, hilos)
- [ ] Prueba: rebobinar y regenerar crea una rama hermana, no borra la anterior
- [ ] Prueba: se puede hojear entre variantes de un mismo turno
- [ ] Prueba: "así no" pasa la nota del jugador al Director
- [ ] Implementar
- [ ] Pruebas en verde
- [ ] Commit

### Tarea 13 — API HTTP

**Ficheros:** `src/routes/*.ts`, `src/index.ts`

`GET /api/mundos`, `POST /api/historias`, `GET /api/historias/:id`,
`POST /api/historias/:id/turnos` (SSE), `POST /api/turnos/:id/rebobinar`,
`POST /api/turnos/:id/otra-vez`, `GET /api/historias/:id/memoria`,
`GET /api/personajes/:id`

- [ ] Pruebas de cada ruta con el proveedor simulado
- [ ] Prueba: el stream SSE entrega fragmentos y cierra limpiamente
- [ ] Implementar
- [ ] Pruebas en verde
- [ ] Commit

### Tarea 14 — El mundo de pruebas

**Ficheros:** `worlds/el-ultimo-tren/*`, `src/worlds/loader.ts`

Biblia del mundo, doce personajes con reseña, de los cuales unos pocos con
expediente completo y el resto dormidos, tres hilos iniciales y la escena de
apertura.

- [ ] Prueba: el cargador importa el mundo completo sin pérdidas
- [ ] Prueba: el mundo declara al menos doce personajes
- [ ] Escribir el contenido
- [ ] Pruebas en verde
- [ ] Commit

### Tarea 15 — El lector web

**Ficheros:** `packages/web/src/**`

El principio rector manda: **esto es un lector, no un chat.**

- [ ] Biblioteca, lector con streaming, caja de composición
- [ ] Acciones por pasaje: rebobinar, otra vez, así no, ver qué decidió el Director
- [ ] Panel de escena (elenco, hilos, memoria) plegable en PC, en pestañas en móvil
- [ ] Tema claro y oscuro
- [ ] Commit

### Tarea 16 — Verificación de la fase

- [ ] `npm test` completo en verde, con la salida a la vista
- [ ] Recorrido real en navegador a **1920px**
- [ ] Recorrido real en navegador a **375px**
- [ ] Sin errores en consola de navegador ni en el log del servidor
- [ ] README con instrucciones de arranque y dónde poner la clave
- [ ] Documento de decisiones tomadas en ausencia del autor
- [ ] Commit final

---

## Criterio de aceptación de la fase

Una partida de más de cincuenta turnos donde **hechos establecidos en el turno 5
siguen recuperándose correctamente en el turno 50**, verificada en móvil y PC.

En fase 1 esta prueba se ejecuta con el proveedor simulado (valida la mecánica de
la memoria de forma determinista y sin coste). La validación de la **calidad de la
prosa** requiere clave de API y queda como primera tarea del autor al despertar.
