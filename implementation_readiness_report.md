# Informe de revisión Goldfish: Etapa 9 (prueba de preparación para implementar), ronda 1

**Objetivo:** `C:\Users\renat\Searches\Claude skills\docs\designs\umbral-e0-e1-medir-y-memoria.md`. El rango auditado (DetailedRange) va de la línea 929 («## Detailed Implementation Plan») a la 1538, el final del archivo. Las líneas 1-928 solo se leyeron como contexto.

**No se reabre:** los ítems [24]-[32], los nits de la ronda 2 que se declinaron y los recortes de la etapa 8 de `goldfish_review_report.md`. Tampoco el «nunca romance» de CLAUDE.md, que cambia el punto 40.

## Estado de los revisores

| Revisor | Estándar | Estado | Lo que reportó |
| --- | --- | --- | --- |
| `egm-implementation-readiness` | `implementation-readiness-standard.md` | completed | 3 🔴, 17 🟡, 9 🟢 |
| `egm-codebase-details` | `implementation-readiness-standard.md` | completed | 2 🔴, 17 🟡, 9 🟢 |
| `egm-style` | el de su persona | completed | 0 🔴, 17 🟡, 32 🟢 (su resumen dice «15 Major», pero lista 17) |

Ningún revisor falló, así que no hizo falta reintentar ninguno.

**Cómo se numeran los ids.** Cada id es `<revisor>-1-<n>`, donde `n` sigue el orden del informe original de cada revisor:
- implementation-readiness: 1-3 son sus Blocker B1-B3; 4-20, sus Major M1-M17; 21-29, sus Nit N1-N9.
- codebase-details: 1-2 son sus Blocker B1-B2; 3-19, sus Major M1-M17; 20-28, sus Nit N1-N9.
- style: 1-17 son sus Major M1-M17; 18-49, sus Nit N1-N32.

Cuando varios revisores encontraron lo mismo, el hallazgo aparece una sola vez y lleva todos sus ids.

**Tras deduplicar quedan 5 🔴 Blocker, 30 🟡 Major y unos 40 🟢 Nit agrupados.**

**Veredicto:** el plan todavía no está listo para implementarse.

---

## 🔴 Blocker

### B-1. El plan no tiene fases ni puntos de control, y E0 acabaría midiendo código de E1
* **Ids:** `implementation-readiness-1-1`
* **Líneas:** 929-1506 y 1508-1538
* **Discrepancia:** los puntos 1-40 forman una sola lista plana que mezcla E0 y E1. Pero el propio documento depende del orden:
  - E0 se mide «sin cambiar cómo se extraen y validan los hechos» (línea 364).
  - Los 30 turnos de E0 alimentan los puntos 33 y 34 (líneas 1359 y 1364).
  - Las rondas 1, 2 y 3 del banco necesitan una línea base anterior al validador y al prompt (líneas 668-674 y 1530-1531).
  - El punto 32 ya da por hecho que existe `validarHechos` (línea 1344).
* **Sugerencia:** añadir fases numeradas. Cada fase lleva sus puntos, un punto de control (typecheck más las pruebas que se nombren) y una puerta:
  - F0: código de E0 (puntos 6 y 7 en la parte de `llamada_modelo`/`turno.memoria`, 8, 11-20 solo en etiqueta, memoria y repetición, 29, 31, 35 y 38). Después, los 30 turnos y el cuadre de `npm run coste` con la consola de Anthropic.
  - F1: datos fijos (puntos 2, 26-28 y 30).
  - F2: banco ampliado (puntos 32 y 33) más la ronda 1.
  - F3: validador y cita (puntos 1, 9, 21, 36) más la ronda 2.
  - F4: prompt y reglas deterministas más la ronda 3.
  - F5: guardia de menores (puntos 23-25 y 37).
  - Al final: `--reservados`, la partida real y la documentación (punto 40).

### B-2. El relleno `turno.memoria = 'ok'` está en `schema.sql`, que se ejecuta en cada arranque
* **Ids:** `implementation-readiness-1-2`, `codebase-details-1-4`. Relacionado: `style-1-3`.
* **Líneas:** 996-999
* **Discrepancia:** `migrar()` ejecuta el `schema.sql` entero en cada arranque (`packages/server/src/db/migrate.ts:12-13`). Si el `UPDATE … WHERE memoria IS NULL` se pone ahí, cada reinicio marcaría como `ok` los turnos sin terminar. Eso borra justo la señal que miden §3, E0 y la prueba 38 (líneas 1462-1463).
  - Style añade otro problema: la razón que da el plan («no hay forma de saber si perdieron memoria») apoya un estado «desconocido», no `ok`.
* **Sugerencia:**
  - Moverlo a `migrate.ts` como `aplicarUnaVez(db, 'turno-memoria-ok', …)` y probarlo en `migracion.test.ts`.
  - Dar la razón verdadera: «para que `npm run coste` no cuente los turnos antiguos como sin terminar».
  - Añadir esa misma nota a la tabla de §3.

### B-3. Las instantáneas de rebobinado anteriores a la migración rompen `relacion` y ponen a NULL `historia.protagonista_menor`
* **Ids:** `codebase-details-1-1`, `implementation-readiness-1-4`
* **Líneas:** 1001-1006 (el plan afirma que «el campo viaja con la fila») y 996-1000
* **Discrepancia:** `ponerFilaEn` restaura las filas con `jsonb_populate_record(NULL::tabla, json)` y `ON CONFLICT DO UPDATE` sobre todas las columnas (`db/repos/efecto.ts:102-107`). Una clave que falta en el JSON se convierte en NULL, y los DEFAULT no se aplican.
  - Las instantáneas de `relacion` que ya existen no tienen `tipo` (vienen de `registro.ts:161,199`, `postproceso.ts:305` y `ecos/llegada.ts:70`). Deshacer o rehacer un turno antiguo violaría el `NOT NULL` de `relacion.tipo`, y el rebobinado lanzaría un error.
  - `ritmo.ts:343` registra `historia` en cada turno. Al restaurar una instantánea antigua, `protagonista_menor` vuelve a NULL, y la partida adulta de Teo Marén y las de La Séptima Invocación pasarían a contar como de menor. Esto contradice la línea 491 y las líneas 1017-1018.
* **Sugerencia:** elegir una de estas dos soluciones:
  - un `aplicarUnaVez` que parchee `efecto_turno.valor_anterior` y `valor_nuevo`. Para `tabla='relacion'`, añadir `'{"tipo":"otro"}'` donde falte la clave. Para `tabla='historia'`, añadir el `protagonista_menor` ya rellenado, después del relleno;
  - o que `ponerFilaEn` tome la fila actual como base para las columnas que falten.

  En los dos casos, añadir una prueba en `efecto.test.ts` que rebobine un turno cuya instantánea es anterior a la columna.

### B-4. `ConRegistro` no tiene forma de saber `intento` ni `modelo`
* **Ids:** `implementation-readiness-1-3`, `codebase-details-1-6`, `codebase-details-1-7`
* **Líneas:** 990, 1056-1059, 1079-1083, 1102-1104 y 1377
* **Discrepancia:**
  - `ConRegistro` va dentro de `ConReintentos`, y `ConReintentos` pasa las mismas `opciones` en cada intento (`llm/index.ts:38-52`). La etiqueta no lleva `intento`, pero la prueba 35 exige `intento = 2`.
  - El id real del modelo solo existe en las `opciones` privadas de `ProveedorAnthropic` (`anthropic.ts:63, 88-91, 144`). `OpcionesJson.modelo` solo vale `'director' | 'rapido'` (`provider.ts:39`). `OpcionesStream` no lleva modelo, y `ProveedorSimulado` no tiene ninguno.
* **Sugerencia:**
  - `etiqueta.intento?: number`, que rellena `ConReintentos` con `{...opciones, etiqueta: {...opciones.etiqueta, intento: n + 1}}`.
  - `modelo: string` en `ResultadoJson`, en el fragmento `fin` y en `ErrorDeModelo`, o bien un `modeloDe(carril)` en `ProveedorModelo`.
  - El simulado registra `'simulado'`.

### B-5. Nada dice dónde se guarda `relacion.tipo` para las relaciones sembradas
* **Ids:** `codebase-details-1-14`, `implementation-readiness-1-6`
* **Líneas:** 1266 y 1281
* **Por qué es Blocker:** sin este cambio, todo el etiquetado de vínculos del punto 28 se pierde sin que nada avise.
* **Discrepancia:**
  - `VinculoEsquema` (`worlds/loader.ts:32-36`), `VinculoInicial` (`:130-135`) y el mapeo de `:176` no tienen `tipo`.
  - El INSERT de `sembrarVinculosIniciales` (`:264-271`) usa una lista de columnas explícita sin `tipo`, así que todos los vínculos quedarían en `'otro'`.
  - `sembrarVinculosEnPartidasExistentes` usa `ON CONFLICT DO NOTHING`, así que las partidas existentes tampoco reciben el `tipo`.
* **Sugerencia:**
  - Enumerar los cambios en `loader.ts`.
  - Decidir si las filas ya sembradas reciben su `tipo` (sus ids siguen el patrón `${historiaId}__${de}__${a}`) o si se acepta de forma explícita que se quedan en `'otro'`.

---

## 🟡 Major

### Datos, migración y arranque

**M-1. El relleno de `protagonista_menor` no puede ejecutarse dentro de `migrate.ts`**
* **Ids:** `codebase-details-1-3`, `implementation-readiness-1-5`
* **Líneas:** 1008-1019
* **Discrepancia:** el plan quiere hacerlo «después de cargar los mundos», pero `migrar` se ejecuta en `crearContexto` (`contexto.ts:29`). Eso ocurre antes de `cargarMundosDeDisco`, en `index.ts:60`.
* **Sugerencia:**
  - Exportar `rellenarProtagonistaMenor(db)` y llamarla desde `arrancar()` justo después de la línea 60, junto a `sembrarVinculosEnPartidasExistentes`.
  - Decir si va con `aplicarUnaVez` o si es idempotente.
  - Añadir `index.ts` a la lista de archivos, y hacer que la prueba de la línea 1450 llame a esa función.

**M-2. El turno raíz de cada partida contaría siempre como sin terminar**
* **Ids:** `codebase-details-1-4`, `implementation-readiness-1-8`
* **Discrepancia:** `abrirHistoria` (`engine/turno.ts:332-348`) guarda el turno raíz sin post-proceso, así que su `memoria` queda en null para siempre.
* **Sugerencia:** guardarlo como `'ok'`, o hacer que `resumenPorPaso` excluya `indice = 0`.

**M-3. Los errores del cargador no son fatales hoy**
* **Ids:** `codebase-details-1-13`, `implementation-readiness-1-6`
* **Líneas:** 1261-1268 y el diagrama de la línea 358
* **Discrepancia:** `cargarMundosDeDisco` captura el error de cada mundo y solo lo escribe en el log (`loader.ts:229-231`). `hilosInicialesDe` y `vinculosInicialesDe` se tragan sus errores (`:248-250` y `:289-291`).
* **Sugerencia:** decir que se quita el `catch` (o que se relanza el `ZodError`) para que `arrancar()` falle.

**M-4. La lista de archivos de los repositorios es incorrecta o incompleta**
* **Ids:** `codebase-details-1-15`, `implementation-readiness-1-13`, `style-1-4`
* **Líneas:** 1038-1047
* **Discrepancia:**
  - `fijos` se lee y se escribe en `db/repos/personaje.ts` (`guardarPersonaje`/`aPersonaje`, `:15-51`), no en `mundo.ts`. La lista de `ON CONFLICT` (`:33-39`) tiene que incluir `fijos`.
  - «El repositorio de historia/turno» no es una ruta. Son `db/repos/historia.ts` (`crearHistoria :31-47`, `aHistoria :17-29`) y `db/repos/turno.ts`. El `ON CONFLICT` de `guardarTurno` (`:52-58`) no debe pisar `memoria`.
  - `listarMundos` (`mundo.ts:116-125`) tiene que añadir el campo nuevo.
  - Ningún punto nombra la función que guarda el `tipo` del extractor. Está en `engine/registro.ts` (`aplicarRelaciones :181-218` y `aplicarEntreEllos :140-178`).
  - «que usa el post-proceso» admite las dos lecturas.
* **Sugerencia:**
  - Dar una viñeta por archivo, con su verbo.
  - Decir qué devuelve `aPersonaje` cuando `fijos` es null. Nunca debe devolver `menor: false`.
  - Escribir «`fijarMemoria(...)`, que el post-proceso llama al terminar la extracción».

**M-5. Hacer obligatorios los campos nuevos rompe archivos que el plan no lista**
* **Ids:** `codebase-details-1-8`, `codebase-details-1-19`, `implementation-readiness-1-13`, `style-1-44` (línea 1471)
* **Líneas:** 1055 y 1471-1484
* **Discrepancia:** los literales que se rompen por campo:
  - `Uso.escrituraCache`: `provider.ts:19` (`USO_CERO`), `llm/simulado.ts:59-65`, `engine/turno.ts:182`, `eval/informe.ts:78-85`, `tests/sugerencias.test.ts:18` y `tests/eval-puntuar.test.ts:198,206`.
  - `Turno`, `Historia`, `Mundo` y `Relacion`:
    - `tests/ayuda.ts` (`:21-45`, `:66-78`, `:95-108`);
    - `ecos-pasada.test.ts:40,76,194`, `efecto.test.ts:23`, `motor.test.ts:100,130,159,309,329,344` y `repos.test.ts:114,286`;
    - `coste-contexto.test.ts:44`, `memoria-larga.test.ts:42` y `turno.test.ts:271,320`.
  - Además, `sumarCoste` (`turno.ts:373-381`) y `CosteTurno` (`shared/src/types/historia.ts:78-84`) se quedarían cortos cuando `aUso` deje de sumar la escritura de caché, y `PorQue.tsx:24,105` lo muestra.
* **Sugerencia:**
  - Listarlos todos con su ruta. «Los literales de `Hecho`» no es una ruta.
  - Decidir si `CosteTurno` gana `tokensEscrituraCache`.

**M-6. `z.enum([...TipoVinculo])` no compila**
* **Ids:** `style-1-6`, `implementation-readiness-1-22`
* **Líneas:** 941 y 1162
* **Discrepancia:** `TipoVinculo` es una unión de tipos, y un tipo no se puede expandir dentro de un array.
* **Sugerencia:**
  - En el punto 1, definir `TIPOS_VINCULO = [...] as const` y `type TipoVinculo = typeof TIPOS_VINCULO[number]`.
  - Escribir `z.enum(TIPOS_VINCULO)`.

**M-7. Un mismo identificador tiene dos tipos y la marca cambia de polaridad**
* **Ids:** `style-1-2`
* **Líneas:** 958, 965-967, 1297, 1299 y 1435
* **Discrepancia:** `MundoResumen.protagonistaMenor` es `'si'|'no'|'libre'`, mientras que `Historia.protagonistaMenor` es `boolean|null`. Además, la petición usa `protagonistaAdulto`.
* **Sugerencia:** renombrar uno de los dos (por ejemplo, `MundoResumen.protagonista.menor`) y explicar en una línea por qué la petición habla de «adulto».

**M-8. La frase de la línea 952 no tiene sujeto claro y contradice §4 y §8**
* **Ids:** `style-1-1`
* **Líneas:** 952 y 958
* **Discrepancia:** la marca de menor del protagonista sale de `Historia.protagonistaMenor`, no de `fijos`. Y el validador no contrasta `rasgos`.
* **Sugerencia:** «`fijos` es la única fuente de la edad, la marca de menor, los alias y los parentescos de los personajes no protagonistas. Del protagonista, la marca sale de `Historia.protagonistaMenor` (punto 3).»

**M-9. Dos afirmaciones del plan sobre `PASOS_LLAMADA` chocan con lo que escribe el mismo plan**
* **Ids:** `style-1-5`
* **Líneas:** 990 y 1056-1057
* **Discrepancia:** el plan dice que los valores se definen «una sola vez», pero el `CHECK` de SQL los repite. Además, «el esquema» puede ser el de Zod o el de SQL.
* **Sugerencia:** decir que `PASOS_LLAMADA` es la única definición en código, que el `CHECK` la repite, y que una prueba comprueba que coinciden.

**M-10. `aPersonaje` y la forma de los vínculos de parentesco no están cerradas**
* **Ids:** `implementation-readiness-1-10` (la parte de datos)
* **Líneas:** 948 y 1186-1188
* **Discrepancia:** `parentescos.relacion` es una cadena libre, pero la regla 4 trabaja con una lista cerrada.
* **Sugerencia:** convertirlo en una unión tomada de esa lista, con una regla para las variantes de género.

### Capa de modelos y registro de llamadas

**M-11. Reutilizar el código de precios que ya existe y dar sus valores**
* **Ids:** `codebase-details-1-9`, `implementation-readiness-1-17`, `style-1-25`
* **Líneas:** 1090-1097 y 1348
* **Discrepancia:**
  - `eval/informe.ts:17-40` ya tiene `PRECIOS`, `precioDe` (que busca por el prefijo más largo) y `costeUsd`, y `eval-puntuar.test.ts:198` los prueba.
  - Una búsqueda exacta devolvería null para `claude-haiku-4-5-20251001`, que es el `MODELO_RAPIDO` actual.
  - `claude-opus-5`, el narrador por defecto (`config.ts:80`), no está en la tabla.
  - «Los modelos en uso» es un conjunto abierto.
* **Sugerencia:**
  - Mover `PRECIOS`, `precioDe` y `costeUsd` a `llm/precios.ts`, conservando la búsqueda por prefijo, y añadir la escritura de caché al 125 %.
  - Listar los modelos con sus precios.
  - Actualizar el import de la prueba.

**M-12. Las firmas que llevan la etiqueta no están definidas, y falta el paso `extractor`**
* **Ids:** `implementation-readiness-1-14`, `codebase-details-1-21`, `style-1-7`
* **Líneas:** 1126-1144
* **Discrepancia:**
  - `dirigir`, `narrar`, `generarSugerencias`, `asegurarFicha`/`asegurarFichas` y `pasadaDeEcos` no reciben ni `historiaId` ni `turnoId`. `asegurarFicha` además se llama desde `rutas.ts`, fuera de cualquier turno.
  - La lista de pasos omite `extractor`, aunque la prueba 35 exige que ninguna llamada quede como `otro`.
  - «Ninguna otra lógica cambia» es falso, porque `narrador.ts` y `ecos/pasada.ts` también cambian.
  - `OpcionesPostproceso` ya tiene los dos ids (`postproceso.ts:158-159`).
* **Sugerencia:** dar las firmas nuevas, añadir `extractor` a la lista y corregir la frase.

**M-13. El plan no dice qué uso se registra cuando falla el esquema**
* **Ids:** `implementation-readiness-1-18`
* **Líneas:** 1069-1070
* **Discrepancia:** si `messages.parse` lanza un error, el `usage` se pierde.
* **Sugerencia:** elegir el mecanismo: capturar el error del SDK y leer su uso, o usar `messages.create` con un `safeParse` manual.

### Post-proceso y concurrencia

**M-14. No está claro dónde va la espera del post-proceso ni qué rutas cubre**
* **Ids:** `implementation-readiness-1-7`, `codebase-details-1-16`, `style-1-29`
* **Líneas:** 1130-1137 y 1302-1305
* **Discrepancia:**
  - `montarEntradaDirector` lee la memoria antes del Director (`turno.ts:96-102`).
  - `POST /api/turnos/:id/activar` (`rutas.ts:255-262`) también deshace y rehace efectos, y no espera.
* **Sugerencia:**
  - Esperar al principio de `jugarTurno`, antes de la precarga.
  - Registrar la promesa y borrarla en un `finally`, en un `Map<historiaId, Promise<void>>`.
  - Añadir `activar` a las rutas que esperan y a la prueba 38, y decidir qué pasa con `DELETE /api/historias/:id`.

**M-15. No está definido qué pasa después de `perdida`**
* **Ids:** `implementation-readiness-1-9`, `style-1-30`
* **Líneas:** 1150-1154
* **Discrepancia:** el plan no dice si el resto del post-proceso sigue (estados, registro, ecos, `sellarEfectos`), ni qué forma tiene el «fallo explícito», ni cuándo se llama a `fijarMemoria`.
* **Sugerencia:**
  - `extraer` devuelve `{ extraccion; memoria: 'ok'|'perdida' }`.
  - Con `perdida`, el post-proceso sigue con la extracción vacía.
  - `fijarMemoria` se llama después del bucle de hechos y antes de `sellarEfectos`.

**M-16. Los términos «reintento» y «repetición» se confunden en las pruebas**
* **Ids:** `style-1-16`
* **Líneas:** 1457-1461
* **Discrepancia:** «falla dos veces» y «falla una vez» no distinguen un intento de `ConReintentos` de la repetición de §3. Estos términos se fijaron en R2-5.
* **Sugerencia:** escribir «falla en la llamada original (sus 2 intentos) y en la repetición».

### Validador, cita y extractor

**M-17. `validarHechos` deja al implementador decisiones de algoritmo y de contrato**
* **Ids:** `implementation-readiness-1-10`, `style-1-8`, `style-1-9`, `codebase-details-1-27`
* **Líneas:** 1171-1190
* **Discrepancia:**
  - No se dice si `fijos` cubre todo el reparto del mundo o solo a los presentes (la regla 2 también tiene que reconocer a los ausentes).
  - Faltan el tipo de `motivo` (el banco necesita el número de regla) y lo que devuelve `rescatarCita` por debajo del umbral.
  - Las reglas 3-5 no tienen definición operativa: qué es «asocia», cómo se saca la terna de parentesco, qué es «aplicado a X» y cuánta distancia admite «unida a un nombre o posesivo».
  - No se dice si «12» y «doce» cuentan como el mismo número.
  - No se dice cómo casan los nombres de varias palabras y los alias.
  - No se dice si una cita exacta puede cruzar frases.
  - La lista de palabras de parentesco aparece dentro de la regla 4, pero la regla 2 también la usa.
  - El protagonista no tiene entrada en `fijos`, así que `protagonistaId` no basta para eximir su nombre.
* **Sugerencia:**
  - `rescatarCita(...) → { texto; comunes: string[]; puntuacion } | null`.
  - `motivo: { regla: 1|2|3|4|5; detalle }`.
  - Una constante `PALABRAS_PARENTESCO` compartida por las reglas 2 y 4.
  - Pasar `nombreJugador`.
  - Una definición operativa por regla.

**M-18. El extractor y el banco no tienen por dónde recibir `fijos`, y el banco solo admite un mundo**
* **Ids:** `codebase-details-1-17`, `implementation-readiness-1-11`
* **Líneas:** 1196-1197 y 1332-1359
* **Discrepancia:**
  - `ContextoExtractor` (`prompts/extractor.ts:175-187`) y `ResenaEnContexto` no llevan `fijos`.
  - `eval/contexto.ts` no está en la lista de archivos y tiene fijo `la-septima-invocacion` (líneas 24-31), pero el punto 33 añade casos de El último tren.
* **Sugerencia:**
  - `ContextoExtractor.fijos`, que rellenan `postproceso.extraer` (`:395-406`) y `eval/contexto.ts`.
  - `CasoExtractor.mundoId`, y que `cargarMundoDelBanco` cargue por mundo.

**M-19. Tres prompts siguen diciendo «nunca atracción ni romance»**
* **Ids:** `codebase-details-1-12`
* **Discrepancia:** `engine/prompts/extractor.ts:155-156`, `engine/prompts/director.ts:96` y `engine/prompts/ecos.ts:12` contradicen el nuevo `tipo: 'romantico'`.
* **Sugerencia:** citar cada línea en los puntos 22, 24 y 25 y dar el texto que la sustituye.

### Guardia de menores

**M-20. `validarEcos` es puro y síncrono, pero el plan llama dentro a una guardia asíncrona con `db`**
* **Ids:** `codebase-details-1-11`, `implementation-readiness-1-12`, `style-1-10`
* **Líneas:** 1221 y 1236-1239
* **Discrepancia:**
  - `validarEcos` está en `ecos/validar.ts:64`.
  - `ContextoValidacion.hechos` (`:28-31`) no tiene `entidades`.
  - `PropuestaEco` (`:11-24`) también necesita `romantico`.
  - «Gana lo necesario» no define nada.
  - Los archivos `engine/registro.ts` y `ecos/llegada.ts` aparecen en el encabezado sin ninguna viñeta.
* **Sugerencia:**
  - `ContextoValidacion.menores: Set<string>`, calculado en `pasada.ts` con `esMenor`.
  - `hechos` con `entidades: string[]`.
  - Un núcleo puro de `romanceProhibido`.
  - Listar `tests/ecos-validar.test.ts` y `tests/ecos-pasada.test.ts`.

**M-21. `engine/fichas.ts` escribe la `naturaleza` de una relación y queda fuera de la guardia**
* **Ids:** `codebase-details-1-10`
* **Líneas:** 1227-1232
* **Discrepancia:** `asegurarFicha` inserta una relación con el jugador (`fichas.ts:200-214`), también desde `rutas.ts:340`. Esa escritura se salta `romanceProhibido`, y ese literal deja de compilar en cuanto `tipo` sea obligatorio.
* **Sugerencia:**
  - Añadir `fichas.ts` al punto 24 y decidir su `tipo`.
  - Decidir si `FichaGeneradaEsquema.relacionContigo` gana `tipo`.

**M-22. No está decidido de dónde sale la línea fija «es menor» del Director**
* **Ids:** `codebase-details-1-18`, `implementation-readiness-1-12`
* **Líneas:** 1243-1251
* **Discrepancia:** ni `EntradaDirector` ni `ResenaEnContexto` llevan la marca de menor.
* **Sugerencia:**
  - `EntradaDirector.menores: string[]`, que rellena `precarga.ts`.
  - Listar `shared/src/types/director.ts` y los literales de `eval/contexto.ts:74-101` y `ecos-pasada.test.ts:392,462,477`.
  - Decir si la línea va en el bloque cacheado (`bloqueEstableDirector`) o en el volátil.

**M-23. «Si no ha respondido» reintroduce la pregunta que la etapa 8 eliminó**
* **Ids:** `style-1-11`
* **Líneas:** 1247-1249
* **Sugerencia:** escribir «si `protagonistaMenor` es true o null».

### Coste y E0

**M-24. `npm run coste` choca con la autenticación, el puerto y la configuración**
* **Ids:** `codebase-details-1-5`, `implementation-readiness-1-16`, `style-1-12`, `style-1-13`
* **Líneas:** 688-689, 1028, 1300-1301 y 1322-1328
* **Discrepancia:**
  - Todas las rutas `/api/*` salvo `entrar` y `salud` exigen la cookie firmada (`rutas.ts:83-91`), así que el comando recibiría un 401.
  - El puerto 8787 está fijo en el código.
  - El NFR dice «no lee la configuración», y el punto 31 dice «usa la misma configuración».
  - No se dice cómo llega `--turnos` al endpoint.
* **Sugerencia:**
  - Firmar la cookie con `firmaDeSesion(config.claveAcceso)` sin imprimirla, o hacer la ruta pública.
  - Tomar el puerto de `config.puerto` y respetar `RUTA_PGLITE`.
  - Usar `GET /api/coste?ultimosTurnos=30[&historiaId=…]`.
  - Igualar el texto del NFR.

**M-25. `ResumenCoste` y `resumenPorPaso` no tienen forma concreta**
* **Ids:** `implementation-readiness-1-15`, `style-1-22`
* **Líneas:** 969-970 y 1025-1031
* **Discrepancia:** faltan:
  - la interfaz de TypeScript y el tipo de `fila`;
  - los tipos SQL y sus valores por defecto;
  - la definición de «coste medio por turno»;
  - el alcance y el orden de `ultimosTurnos`;
  - qué es un «mes» y en qué zona horaria;
  - la fórmula de los turnos diarios en 50 USD;
  - la base de los porcentajes.
* **Sugerencia:** dar la interfaz y definir cada uno de esos términos.

**M-26. No está claro cuándo se ejecuta la comparación a ciegas, ni si contamina G1**
* **Ids:** `style-1-15`, `implementation-readiness-1-25`
* **Líneas:** 427-429, 892 y 1361-1368
* **Sugerencia:**
  - «Se ejecuta después de cerrar la ventana de medición de E0», y añadir el script a la fila de riesgos.
  - Darle un script de npm, su fuente de datos (qué copia), las rutas de salida y el id de Haiku 4.5.
  - Marcar los 0,10 USD como estimación.

### Banco y verificación

**M-27. Las métricas del banco no se pueden calcular tal como están escritas**
* **Ids:** `implementation-readiness-1-19`, `style-1-14`, `style-1-40`, `codebase-details-1-20`
* **Líneas:** 1335-1350 y 1529-1536
* **Discrepancia:**
  - `hechosRequeridos`, `hechosPermitidos`, `patronesProhibidos` y `tipoEsperado` no tienen forma.
  - No se define qué es un «verdadero».
  - «0 vacías tras la repetición» y «ningún íntimo con testigos» necesitan lógica de `postproceso` que `eval/extractor.ts` no ejecuta.
  - `entradaJugador` ya existe (`eval/tipos.ts:60`).
* **Sugerencia:**
  - Dar los formatos de esos campos.
  - Definir: «verdadero = coincide con requeridos o permitidos y con ningún prohibido».
  - Extraer funciones puras compartidas (`esExtraccionVacia` y `forzarReservado`).
  - Quitar `entradaJugador` de los campos nuevos.

**M-28. La validación con partida real no sigue CLAUDE.md**
* **Ids:** `implementation-readiness-1-20`, `style-1-49`
* **Líneas:** 1519-1528 y 1537-1538
* **Discrepancia:** «una partida real de 6 turnos» no nombra mundo ni criterio de terminado. Tampoco nombra el procedimiento obligatorio:
  - comprobar antes con `curl :8787/api/historias`;
  - arrancar un servidor propio con una clave temporal;
  - copiar `datos/` al scratchpad;
  - poner el script de turnos en el scratchpad;
  - borrar las partidas de prueba y parar el servidor al terminar.
* **Sugerencia:**
  - Dar las comprobaciones: filas por `paso` y ninguna `otro`, `memoria = 'ok'`, hechos con `cita`, descartes en el log, y que rebobinar y regenerar siguen funcionando.
  - Indicar si la suma que debe cuadrar está en tokens o en USD.
  - Decir que durante la ventana de E0 no se hace ninguna otra llamada.

**M-29. El plan de verificación contradice `tsconfig.json`**
* **Ids:** `codebase-details-1-2` (el revisor lo marcó 🔴), `style-1-48`
* **Líneas:** 1514-1515
* **Discrepancia:** `tsconfig.json:13` tiene `"exactOptionalPropertyTypes": false`.
* **Por qué se rebaja a 🟡:** es una afirmación falsa en el plan, pero no impide implementar.
* **Sugerencia:** citar `strict` y `noUncheckedIndexedAccess`, que son las opciones activas, y decir «no hay análisis estático aparte del typecheck estricto».

**M-30. El resultado esperado de una prueba admite dos lecturas**
* **Ids:** `style-1-17`
* **Líneas:** 1406-1407
* **Sugerencia:** «un hecho cuyo nombre solo está en la frase rescatada, y no en la cita del modelo, se descarta».

---

## 🟢 Nit (agrupados)

### Datos y código
- **Número de vínculos.** `codebase-details-1-24` y `implementation-readiness-1-21` (líneas 854 y 1281): en disco hay 95 vínculos, no 108 (UA 28, tren 28 y Séptima 39). Los 58 personajes sí cuadran.
- **`.env.example`.** `codebase-details-1-23` (líneas 1117-1118): `.env.example:20` fija `MODELO_RAPIDO=claude-haiku-4-5-20251001`. Hay que cambiar ese valor y avisar al usuario de que actualice su `.env`.
- **Comentario obsoleto.** `codebase-details-1-22` (línea 1102): el comentario de `eval/extractor.ts:219` cita `crearProveedor`.
- **Uso de entrada en streams cortados.** `codebase-details-1-25` y `implementation-readiness-1-26` (líneas 1084-1085 y 1371-1384): `FragmentoStream` no expone el uso de `message_start`. Hace falta un fragmento `inicio`, y `ConRegistro` debe escribir en un `finally` cuando se abandona el stream.
- **Relaciones del hilo ya observadas.** `codebase-details-1-26` (líneas 1160-1165): decidir si estas relaciones (`postproceso.ts:307-310`) actualizan su `tipo`.
- **Ruta ambigua.** `codebase-details-1-28` (línea 1471): `director.test.ts` existe en `server/tests` y en `shared/tests`. Dar la ruta completa.
- **`z.preprocess`.** `implementation-readiness-1-23` (líneas 977-978): las decisiones guardadas no se vuelven a parsear (`turno.ts:36`). Decir dónde se aplica, para no rellenar en silencio un `tipo` que el modelo omitió.
- **Comprobación de las partidas.** `implementation-readiness-1-25` y `style-1-44` (líneas 1439-1440): §8 pide 0 coincidencias también en las partidas. Hace falta un script puntual sobre una copia de `datos/`.
- **Números en palabras.** `implementation-readiness-1-27` (líneas 1176-1178): «treinta y uno» y «veintiún».
- **Detalles de la API y de los scripts.** `implementation-readiness-1-28` (líneas 1296-1299 y 1318): el texto del 400, el mapeo de `listarMundos` y las líneas exactas de `package.json`.
- **Ids que no son personajes.** `implementation-readiness-1-29` (línea 1217): `esMenor(MULTITUD)` devuelve true. Confirmar que es intencionado.

### Estilo y redacción
- **Referencias cruzadas.** `style-1-18`: definir una vez «§N» frente a «punto N».
- **Nombres SQL y TypeScript.** `style-1-19`: dar el mapeo entre `cache_escritura` y `escrituraCache`.
- **Frases figuradas o torpes.** `style-1-20`, `style-1-21` y `style-1-23`: «el campo viaja con la fila», la fecha de la decisión del autor (línea 1018) y el evento `fin`, que se usa antes de presentarlo (líneas 1071-1074).
- **Términos vagos o sin definir.** `style-1-24`, `style-1-26`, `style-1-27`, `style-1-28` y `style-1-30`: «con el resultado bueno o con el error», «lo escribe», «proveedor interno envuelto», «el simulado», «Se pasa … el id y la historia» y el «fallo explícito».
- **Referencias y dependencias poco claras.** `style-1-31` a `style-1-35`:
  - «la guardia» aparece antes de definirse;
  - el mismo cambio se repite en los puntos 20 y 24;
  - `protagonistaId` debería ir en la firma;
  - el formato «1, cita;»;
  - falta el «salvo al protagonista».
- **Afirmaciones sin calibrar y frases opacas.** `style-1-35` y `style-1-36`: «correcciones medidas» (todavía no se han medido), «sin el “casi siempre ninguno”», «un mensaje claro» y «error fatal», que no siempre usa la misma redacción.
- **Alcance de la guardia.** `style-1-37` (líneas 1231-1232): escribir «de relación, vínculo o rumor».
- **Nombres repetidos.** `style-1-38`: `llm/registro.ts` y `engine/registro.ts` se llaman igual, y el glosario reserva «Registro» para la pestaña. Considerar `llm/con-registro.ts`.
- **Más frases ambiguas.** `style-1-39`: «sacado solo de su texto» y «que se cuenta en este punto».
- **Cobertura de las pruebas.** `style-1-41` y `style-1-42`:
  - decir qué pasos cubre el turno simulado de la prueba 35;
  - terminar cada prueba con «aceptado» o «descartado»;
  - corregir «cada una falla si se quita su regla», que no encaja con las pruebas del rescate.
- **Orden de la frase.** `style-1-43` (líneas 1429-1430).
- **Lectura doble y referencias vagas.** `style-1-45` a `style-1-47`: «ningún hecho, sugerencia ni rumor duplicado», «cada llamada lleva su paso» y «en las notas» (debería decir `docs/DECISIONES-DE-LA-NOCHE.md`).

---

## Lo que codebase-details comprobó y encontró correcto

- **Tipos compartidos:** las rutas y las formas actuales de `Hecho`, `Relacion`, `Personaje`, `Mundo`, `Historia`, `Turno`, `CrearHistoriaPeticion`, `MundoResumen` y `relacionesDelHilo` (que ya lleva `.default([])`).
- **Esquema y migración:** la sección `ALTER … IF NOT EXISTS`, `TABLAS_ESPERADAS` y `aplicarUnaVez`.
- **Lista blanca de rebobinado:** `CLAVES_POR_TABLA` incluye `relacion`, `hecho`, `historia` y `personaje`. Dejar fuera `llamada_modelo` y `turno` es correcto.
- **Capa de modelos:**
  - `aUso` suma `cache_creation` a `entrada`;
  - `ConReintentos` hace 2 intentos;
  - `crearProveedor` es código muerto;
  - el `catch` del extractor no deja log;
  - `postprocesoEnCurso` solo aparece en un comentario.
- **Rutas:** las de rebobinar, regenerar y mundos existen, y `BaseDeDatosOcupada` también.
- **Web y eval:** los archivos de web y eval existen.
- **Mundos:** los tres mundos existen, con los ids `aurelia`, `ysolde`, `marcus` y `oberon`.
- **Typecheck:** cubre `eval` y `tests`.
