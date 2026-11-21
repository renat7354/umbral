# Etapa 9: prueba de preparación para implementar (ronda 1)

**Documento:** `docs/designs/umbral-e2-tu-personaje-es-tuyo.md`, líneas 703-1009 (DetailedRange), del commit 91b9884.

**Revisores:** egm-implementation-readiness (IR), egm-codebase-details (CB) y egm-style (E). Los tres trabajaron cada uno en un contexto limpio y terminaron. Tenían el informe de la etapa 8 como hallazgos ya aceptados, así que no lo repiten.

**Veredicto:** el plan no está listo para implementar. Aún deja demasiadas decisiones al implementador y no lista todos los archivos que hay que tocar.

**Comprobado y correcto:** las líneas que cita el plan en `turno.ts` (:175, :187, :207-215, :279), en `postproceso.ts` (:321-337, :363, :395-397), en `rutas.ts` (:294-295) y en `narrador.ts` (:218); `marcarSuperado` en `memoria.ts:198`, y los cuatro nombres de U.A.

## 🔴 Bloqueantes

**R1. `tirada` y `senales` se pierden al leer el turno** (CB-B1, IR-7).
- `leerDecision` valida con `DecisionGuardadaEsquema`, un `z.object` que descarta las claves que no conoce (`db/repos/turno.ts:34-38`).
- Falta decidir:
  - en qué esquema se declaran, sin que el modelo pueda rellenarlas;
  - qué función de repo escribe `senales` (sobre el patrón de `guardarSugerencias`);
  - qué valen en los turnos anteriores a E2.

**R2. Una clase de obstáculo no tiene banda, y falta el valor del protagonista** (IR-1, CB-M13).
- No se dice qué banda vale `facil`, `normal`, `dificil` o `extremo`.
- No se dice cómo se cuentan los pasos: `letraDe` devuelve una cadena y `tramo` es privada.
- No se dice de dónde sale el atributo del protagonista ni qué pasa si todavía no tiene ficha.
- El Director y el Narrador ven la ficha que genera el modelo (`resumirFicha`, `escalaFrenteA`), que puede contradecir las bandas fijas. Propuesta: sembrarla desde `fijos.bandas`.

**R3. El coste está sin especificar** (IR-2, CB-M8).
- Falta una tabla cerrada con:
  - la familia, la duración y las claves de cada coste;
  - la magnitud según el resultado (éxito con coste o fallo);
  - qué coste social hay cuando no hay oponente;
  - quién redacta el rumor (`eco` exige `version`, `medio`… y un `hecho_id` NOT NULL);
  - cómo se detecta el objeto;
  - la plantilla del texto para el Narrador.
- `aplicarObjetos` y `aplicarRelaciones` son privadas y reciben un `Extraccion`.
- `aplicarIntento` no tiene archivo.
- No se dice cómo se aplica la progresión.

**R4. Las marcas `{p:id}` y el velado** (IR-3, IR-4, CB-M7, CB-M15).
- Falta una tabla «consumidor → nombre, epíteto o marca», que incluya los embeddings y el banco del extractor.
- Falta la política para una marca desconocida.
- Las contracciones («a el», «de el») y la mayúscula a inicio de frase rompen la gramática.
- `onSend` sobre JSON serializado puede tocar claves y URLs: hay que parsearlo y recorrer solo los campos de texto.
- **Los `alias` actuales ya son epítetos** («el doctor», `mundo.ts:130-131`). Velarlos o cortarlos con R2 sería un error.
- El buscador de nombres de `validar-hechos.ts` (`formasDe`, `conContracciones`, `menciones`, la detección de réplicas) es privado. Hay que exportarlo y reutilizarlo, no duplicarlo. Además, `tokens()` pasa todo a minúsculas.

## 🟡 Mayores

**R5. `sanearDecision` no tiene los datos que necesita** (IR-8, CB-M1).
- Es una función pura y síncrona, y no ve ni las bandas, ni el catálogo, ni los hechos vivos, ni `turnosSinAvance`, ni los hilos cerrados. Hay que ampliar `EntradaDirector`.
- El reintento tiene que ir en `dirigir()`, y hay que decir cómo convive con `ConReintentos`.
- `director.ts` falta en los puntos 45 y 48.
- Faltan reglas: qué es un aliado para el factor «número», y qué factor queda cuando hay dos apoyados solo en una cita.

**R6. El esquema Zod de `intento`, `hiloQueSeCierra` y `rupturaDeBucle`** (IR-6).
- Hay que decidir si el enum se construye por mundo o si se usa `string` y se valida al sanear.
- Faltan los nombres exactos de los factores y el formato del apoyo.
- Hay que ampliar `DecisionGuardadaEsquema` con `.default(null)` y `.default([])`.

**R7. Los literales y la infraestructura de pruebas que se rompen** (CB-M2). Afecta a `decisionDeEmergencia`, `llm/demo.ts`, unas 20 pruebas con literales de decisión, `fijosDesconocidos`, `tests/ayuda.ts` y `eval/contexto.ts`. Falta un punto como el 39 de E0-E1.

**R8. El cargador y la BD descartan los datos nuevos** (CB-M3).
- `loader.ts` (`SistemaEsquema`, `MundoEsquema`, `FijosEsquema`) descarta las claves que no conoce.
- `SistemaMundo` está en `shared/src/types/registro.ts`.
- `obstaculos` y el catálogo de efectos necesitan una columna en `mundo` y entrar en `guardarMundo`/`aMundo`, o bien ir dentro de `sistema`.

**R9. La cancelación del stream y el gasto estimado** (CB-M4, IR-16).
- La fila la escribe `ConRegistro.generarStream` (`llm/con-registro.ts:65-95`).
- `thinking_delta` se descarta en `anthropic.ts:196`.
- Hay que tocar `provider.ts` (`FragmentoStream`, `OpcionesStream`), `simulado.ts`, `registrarLlamada` y `schema.sql`.
- **Reutilización:** un `break` en el `for await` ya llama a `return()` y el SDK aborta la petición, así que quizá no haga falta un `AbortController`.
- Falta la conversión de caracteres a tokens.

**R10. La tabla nueva necesita `efecto.ts` (`CLAVES_POR_TABLA`) y `migrate.ts` (`TABLAS_ESPERADAS`)** (CB-M5).

**R11. El relleno de presentaciones no puede ir en la migración** (IR-5, CB-M6).
- `migrar()` corre antes de cargar los mundos, así que el relleno tiene que ser una función TS llamada desde `index.ts`, como `rellenarProtagonistaMenor`.
- Falta decidir qué turno se escribe, si se registra el cambio, qué pasa con las ramas no activas y si el nombre tiene que ir dentro de una réplica o basta con que aparezca.

**R12. Los esfuerzos, las señales y el post-proceso** (CB-M9).
- Los esfuerzos se aplican en `aplicarEsfuerzos` (`engine/registro.ts:80-136`).
- `postprocesar` no recibe la tirada, ni las presentaciones, ni la escena nueva, así que hay que ampliar `OpcionesPostproceso`.

**R13. `cabecera.estado` y el contexto del Narrador** (CB-M10, IR-12).
- Faltan `aplicarCabeceras` (`engine/registro.ts:342-376`), `montarContextoNarracion` y `estadoNotable` (`engine/narrador.ts`) y el campo del resultado en `ContextoNarracion`.
- Hay que definir cómo se calcula el estado, cómo se marca «sin verificar» y qué deja de pedírsele al extractor.

**R14. El extractor no ve ids, así que no puede rellenar `supera`** (CB-M11).
- Hay que mostrarle los ids de los hechos y decir cuáles se le ofrecen.
- Falta decir qué pasa si se descarta el hecho al que apunta una `causa`.
- Para la cita de un efecto basta `rescatarCita`.

**R15. `cerrarHilo` no existe** (CB-M12). Es una función nueva, con su firma.

**R16. El orden de las fases** (IR-11). El criterio de F8 (un coste activo K turnos después) necesita la caducidad y los efectos en el Narrador, que llegan en F10. Hay que pasarlos a F8, cosa fácil si la caducidad se calcula al leer (Z8-2), o rebajar el criterio.

**R17. Las partidas antiguas arrancan en bucle** (IR-13). Los turnos sin `senales` tienen que parar el recorrido del contador. `turnosSinAvance` debe ser pura sobre `rama`, como `instantesSeguidosEn`, y llegar al Director por `EntradaDirector`.

**R18. El techo de la táctica que anula se contradice** (IR-9). Con un suelo de -2 y un tope de +3, el máximo es +1, así que nunca se llega al +5 que promete el texto.

**R19. F6 no está definida** (IR-14, CB-M16, E-6).
- Faltan las listas mínimas de verbos, la heurística de «primera presentación» y la correspondencia entre `efecto_turno` y las señales, con el umbral de una relación «grave».
- El informe sale en el scratchpad, mientras que G7 lo pide en DECISIONES.
- Faltan los scripts en los `package.json`.

**R20. El formato de `CasoPuerta` y los detalles de los detectores** (IR-15, IR-16).
- Falta un caso con el mundo, los conocidos, `presenta` y si el acto ya se contó.
- Falta cómo reconoce R1 una segunda persona y qué conjunciones separan las cláusulas.
- Falta cómo se detecta que una frase cuenta el resultado.
- Falta cuándo se cierra una frase en el búfer y qué se hace con el resto al acabar.
- `frasesDe` descarta los delimitadores.

**R21. La deuda de narración no se lee en ningún sitio** (CB-M18). `aTurno` descarta `puerta`. Esto queda pendiente de Z8-5, que la sustituye por una línea bajo el pasaje.

**R22. La lista de archivos no sirve como lista blanca** (IR-10, CB-M14, CB-M17, N-2).
- Faltan archivos: `director.ts`, los `package.json`, `migrate.ts`, `narrador.ts`, `servicios/registro.ts`, los tipos compartidos, `provider.ts`, `con-registro.ts`, `simulado.ts`, `demo.ts`, `validar-hechos.ts`, `engine/registro.ts`, `db/repos/registro.ts`, `index.ts`, `loader.ts` y `registro.ts` (tipos).
- Hay rutas cortas, globs y directorios en lugar de rutas completas.
- Algunas marcas «(Modify / Create)» van agrupadas en vez de ir archivo por archivo.

**R23. El plan de pruebas no cubre la línea 998** (IR, en su apartado final). Faltan:
- todas las comprobaciones de `sanearDecision`;
- las del post-proceso (`supera`, `causa`, marcas desconocidas);
- las de conocidos (rebobinado, relleno idempotente, alias, Biblioteca);
- la cancelación real del stream y `estimado`.

**R24. Criterios de paso imprecisos** (E-1 a E-5, E-10 a E-12).
- F6 y F11 no tienen partida con la API ni CUJ.
- No se dice si la sesión del autor bloquea la fase siguiente.
- Falta la unidad del 0 en F7.
- La tirada no tiene tolerancia; propuesta: ±1 punto.
- «G7 aprueba» debería ser «el autor aprueba con las cifras de G7».
- Falta el procedimiento para comprobar que una prueba falla si se quita lo que prueba (quitarlo a mano una vez), y hay un error de concordancia.
- Falta qué hacer si el autor tiene el servidor en marcha.

## 🟢 Menores

- **Algoritmos:** fijar el hash y el PRNG (sha256 de `node:crypto` y mulberry32).
- **Tipos:** dar los tipos exactos de `resolverIntento` y de `validarPasaje`.
- **Prueba de regenerar:** que compare la semilla, no el resultado.
- **Script de F6:** que reciba la ruta de salida como argumento.
- **Prosa recortada:** decir que `corregirPorProsa`, el log y `postprocesar` reciben la prosa recortada.
- **Evento `listo`:** su tipo está repetido en `web/src/lib/eventos.ts`.
- **`/api/mundos/:id/personajes`:** también devuelve `alias` y `resena`.
- **`GET /api/historias`:** devuelve `ultimoFragmento`.
- **Sellado:** `sellarEfectos` solo se ejecuta al final del post-proceso, así que si falla, `aplicarIntento` y `aplicarPresentaciones` quedan sin sellar.
- **Estilo (E-13 a E-34):** «prompt» frente a «contexto»; «positivas» frente a `bloquear`; «la puerta» sin decir cuál; fragmentos sin verbo; «viven en»; `{ ok: true }`; «los seis CUJ», y los nombres de los mundos, entre otros.
