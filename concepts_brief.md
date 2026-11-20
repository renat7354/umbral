# Umbral E2: tu personaje es tuyo y puede fallar

* **Autor:** Sergio Moreno
* **Fecha:** 2026-11-20
* **Fuente:** lluvia de ideas en modo BRAINSTORM con siete revisores (design, codebase-details, zoom-out, comprehension, implementation-readiness, structural, inventive-catalyst). Leyeron `docs/brainstorm/referencia-ooc.md`, el diseño E0-E1, `DECISIONES-DE-LA-NOCHE.md`, `CLAUDE.md` y el código.

| Revisor | Estado |
| --- | --- |
| `egm-design` | completado |
| `egm-codebase-details` | completado |
| `egm-zoom-out` | completado |
| `egm-comprehension` | completado |
| `egm-implementation-readiness` | completado |
| `egm-structural` | completado |
| `egm-inventive-catalyst` | completado |

## Overview

E2 busca que Umbral deje de fallar donde fallaban OOC y character.ai y que conserve lo que gustó de ellos. La hipótesis tiene cuatro partes:

1. El código decide si una acción sale bien o mal, con atributos, habilidades y rangos que suben (F, F+, E-…). Los fallos dejan costes que duran.
2. El código protege al protagonista. Recorta la prosa que decide sus palabras o actos, y nadie sabe lo que el protagonista no ha visto, tampoco nombres que no se han presentado.
3. Los personajes cambian por actos concretos del jugador y queda guardada la causa. Vuelven los apodos y los chistes del jugador. Las promesas quedan como deudas. Siempre hay una pregunta abierta, los bucles se rompen y lo resuelto no se reabre.
4. Un aviso de gasto pequeño, diario y mensual, que avisa y deja seguir. Para ahorrar, solo la caché de la parte volátil.

El lector es uno solo, el autor. Juega en el móvil, de 5 a 8 turnos al día, a unos 10 céntimos por turno. Eso son entre 15 y 24 USD al mes, frente a un presupuesto de 50. El coste no aprieta: lo primero es la calidad.

Los siete revisores coinciden en el veredicto: **así escrito no es una etapa, son tres**, y dos de las piezas que la referencia da por cubiertas no funcionan hoy en el código.

## Analysis

### Lo que ya existe y lo que solo existe en apariencia

- **Los rangos con letra ya están.** `letraDe` y `letraAproximada` (`engine/economia.ts:94-106`) dan F-, F, F+. La subida con rendimiento decreciente es `subidaAtributo` (`:20-23`). Los esfuerzos están limitados a uno por persona y turno (`engine/registro.ts:80-136`). La pestaña Registro ya enseña las letras con el triángulo del «por qué».
  - **Lo que falta es la tirada.** Hoy el éxito lo decide el Narrador al escribir, y después el extractor cobra la subida leyendo la prosa. No hay ninguna fase de resolución.
  - **Ya hay una costura probada para meterla:** `resolverRitmo`, pura, entre `dirigir` y `montarContextoNarracion` (`engine/turno.ts:175-185`), y `aplicarRitmo`, que escribe después de `guardarTurno` (`:280`). La tirada sigue el mismo patrón.
- **Ya hay piezas para que los personajes cambien por un acto:**
  - `reacciones` con `aQue`, `desde` y `hacia` (`shared/src/types/director.ts:54-61`);
  - `formativo` con grieta y consolidación, y la grieta que se cierra a los 12 turnos (`engine/postproceso.ts:559-698`);
  - `cambioRelacion` con peso grave.
  - **Pero la causa se pierde:** `notaReciente` y `evidencia` se sobrescriben en cada cambio (`registro.ts:251`), y las habilidades no tienen `evidencia`.
- **«Hechos superados» e «hilos cerrados» solo existen al leer.** El Director y la interfaz ya no ven los hilos cerrados (`prompts/director.ts:280`), y las consultas excluyen los hechos superados. Pero:
  - nadie llama a `marcarSuperado` (`db/repos/memoria.ts:198`);
  - ningún camino del motor pone un hilo en `cerrado`, y los hilos solo nacen del cargador del mundo (`worlds/loader.ts:247-264`);
  - `superado_por` se escribe siempre a `null` (`postproceso.ts:308`, `registro.ts:326`);
  - el Director solo puede avanzar hilos (`hiloQueAvanza`, `director.ts:113`); no puede abrirlos ni cerrarlos.

  Por tanto la tabla de `referencia-ooc.md` da por frenado el fallo 7 y hoy no lo está. Además, el caso de Elena no es un hilo: es `cabecera.estado` o `situacionActual`, que el extractor reescribe cada turno a partir de la prosa.
- **No existe en ningún sitio el estado de «presentado».** Los nombres llegan al Narrador por al menos siete vías:
  - la cabecera `## ${p.nombre}` (`prompts/narrador.ts:240`);
  - quién sale de la escena (`:264`);
  - las reacciones (`:287`);
  - las líneas de menores (`:226`);
  - `entreEllos` (`narrador.ts:177`);
  - «Ha oído» (`:188`);
  - los textos de los hechos (`prompts/narrador.ts:268`).

  Al extractor le llega `[id] nombre` de todos los presentes (`prompts/extractor.ts:273-276`). Y la regla 2 del validador deja libres a los presentes de la comprobación de nombres (`validar-hechos.ts:636`). Esa es la causa del fallo del conjunto reservado de E1 (Orso, «el hombre del jubón verde»). Los nombres también llegan al jugador:
  - por `servicios/historia.ts:142,222`;
  - por `/api/historias/:id/memoria` (`rutas.ts:311`);
  - por el evento `decision` y la pantalla del «por qué», que mandan el `DecisionDirector` entero (`turno.ts:133`).
- **El gasto ya se mide casi entero.** `llamada_modelo`, `resumenPorPaso` (que ya da `hoyUsd` y `mesUsd`) y `GET /api/coste` existen. El aviso es casi solo interfaz. Lo que falta: los streams cortados solo cuentan la entrada (`llm/anthropic.ts:189-195`), algo aplazado a E2 desde E0.
- **La caché lleva un solo breakpoint**, en el bloque estable (`llm/anthropic.ts:83-94`). La parte volátil va entera en un mensaje sin caché.

### Contradicciones y cómo resolverlas

**(a) La prosa va en directo al móvil, pero hay que recortar lo que el lector ya habría visto.** Lo señalan los siete revisores, en todos como bloqueante. Hoy `turno.ts:207-215` emite cada fragmento en cuanto llega. Un recorte en el post-proceso solo limpiaría la memoria, y además el texto cambiaría delante del lector al recargar (`Lector.tsx:144-158`).

- **Solución, una puerta de salida:** entre `narrar()` y el `yield`, retener el texto hasta que acaba la frase (o el párrafo) y pasarle el detector en código antes de soltarlo. La latencia es de una frase y no hay coste de API.
- **Cuando hay violación, el pasaje termina antes de la frase culpable.** No se reescribe nada: se aborta la generación, y eso también ahorra tokens de salida. Quitar solo la frase dejaría réplicas que contestan a palabras borradas. Ese corte es justo donde empieza el turno del jugador, y es lo que el prompt ya pide («deja el hueco abierto y corta ahí», `prompts/narrador.ts:43-44`).
- **Efectos secundarios:**
  - la prosa llega a trozos;
  - si se corta muy pronto, el pasaje queda corto y hace falta un plan B (por ejemplo, retener el primer párrafo y regenerar en silencio si quedan menos de N palabras);
  - hay que registrar el uso parcial con `ok=false`.
- **Lo que se guarda, lo que lee el extractor y lo que vuelve a `ultimosTurnos` tiene que ser el texto recortado.** Todo eso tiene que pasar antes de `turno.ts:220`. Si no, el Narrador relee prosa con el protagonista manejado y aprende el vicio por imitación, y el extractor puede guardar con cita válida un acto inventado (fallo 6).
- **Se guarda aparte la prosa cruda y los cortes**, para poder medir.
- **La misma puerta sirve al filtro de prosa de menores que E3 tiene prometido.** Hay que construirla una vez, con detectores enchufables.

**(b) Un detector estricto que no marque los gestos pequeños.**

- **La gramática española separa los casos:**
  - el cuerpo involuntario va en dativo («se te escapa», «te tiembla», «se te seca la boca») y se permite;
  - la percepción (ves, oyes, notas) se permite;
  - los verbos de voluntad en segunda persona (dices, respondes, aceptas, compras, bebes, prometes) se bloquean;
  - los verbos de mente («decides», «piensas», «sabes que», «sientes que» seguido de oración) son lista cerrada y se bloquean;
  - una línea de diálogo atribuida a «tú» se bloquea.
- **Inversión: la lista de permitidos sale del turno del jugador.** Un verbo bloqueado pasa si su lema está en `entradaJugador` («abro la puerta» permite «empujas la puerta»). Una réplica del protagonista pasa si casi coincide con lo que escribió el jugador, y para eso se reutiliza el rescate de citas de `validar-hechos.ts`. El Narrador puede representar lo que el jugador declaró, nunca más.
- **Como el corte llega hasta el final del pasaje, pesa más la precisión que el recall.**
- **Efectos secundarios:**
  - hace falta un léxico de verbos o un lematizador pequeño;
  - los sinónimos («voy» frente a «caminas») dan falsos positivos, aunque un falso positivo solo cuesta un corte temprano;
  - el corpus de OOC está en inglés y no vale como banco; hay que etiquetar pasajes de Umbral.

**(c) El modelo dice QUÉ, pero si elige la dificultad también decide CUÁNTO.**

- **Extracción:** el Director solo devuelve el intento, la clave de habilidad o eje (un enum cerrado del sistema del mundo) y la oposición (un id de personaje o una clase de obstáculo del mundo).
- **La dificultad la saca el código** de la ficha del oponente o de los datos del mundo. Con un enum de dificultad libre, el modelo tiende a poner «fácil».
- **`sanearDecision` rechaza las claves y los oponentes que no existen.**
- **Problema aparte:** las fichas de los PNJ las genera un modelo en el post-proceso (`asegurarFichas`, `postproceso.ts:253-256`). En el primer turno de un personaje no hay datos para una tirada enfrentada. El mínimo es una dificultad por banda sin oposición.

**(d) Rebobinar lo deshace todo, pero el fallo tiene que costar.** Si regenerar vuelve a tirar, cada fallo se convierte en una repetición gratis.

- **Acción previa:** la semilla sale de `hash(turno padre + clave + entrada normalizada)`. Regenerar con la misma acción da el mismo resultado y solo prosa nueva. Rebobinar y elegir otra acción tira de nuevo, que es jugar con todo derecho.
- **La nota del «Así no» no debería cambiar la tirada.**
- **Lo decide el autor, pero tiene que quedar decidido de forma explícita.**

**(e) Un fallo que dura, pero un juego que no castiga.**

- **Resultados graduados:** éxito, éxito con coste, fallo que hace avanzar y fallo. El fallo da más progreso de habilidad que el éxito y abre una vía: un testigo, una deuda, un hilo.
- **El coste cae sobre cosas que el juego deja recuperar:**
  - una herida con reloj de recuperación al estilo grieta;
  - tiempo;
  - un objeto;
  - una relación.

  Nunca cae sobre la capacidad de actuar.
- **El coste se avisa antes de la tirada.** Es el «coste avisado que se cumple» de OOC, lo que más se acercaba a un fracaso con sentido.
- **Los costes usan escrituras que ya existen y que ya se rebobinan:**
  - `cabecera.estado`;
  - `aplicarObjetos`;
  - `cambioRelacion` grave;
  - la urgencia de un hilo.

  El coste lo escribe el motor (`aplicarIntento`), no el extractor, y va con `cita` null, exento de `validarHechos` como los objetos.
- **Efecto secundario:** hoy `estado` es texto libre que nada vuelve a leer. Para que el coste pese, la tirada tiene que leer un efecto con tipo.

**(f) Hay que mostrar números al jugador, el Narrador no los ve, y al autor le gustaban las cifras concretas en la prosa.**

- **Tres canales separados:**
  - las cifras viven en el código y en la interfaz (letra y barra en Registro);
  - el Narrador recibe el resultado en palabras, con el patrón de `registro-texto.ts`;
  - el aviso de subida («la Destreza ha mejorado») lo escribe el motor bajo el pasaje, nunca el modelo.
- **Las cuentas dentro de la historia, que el código conoce, sí pueden llegar en palabras** («el undécimo intento», sacado de las tiradas guardadas). Son verdad por construcción y además frenan el fallo 1.
- **Hay que ampliar la prueba de `tests/motor.test.ts:863`** para que cubra el contexto de la tirada.

**(g) Siempre una pregunta abierta, pero nunca reabrir lo resuelto.**

- **Un ciclo de vida en código:** `abierta` pasa a `resuelta`, y `resuelta` es final salvo que se rebobine.
- **Al marcar una resuelta, el esquema exige la siguiente**, sembrada a ser posible desde la propia respuesta, como en c.ai.
- **`sanearDecision` (`director.ts:121-125`) ya descarta los hilos que no existen.** Se amplía para que descarte también los cerrados.
- **La superación de un hecho se hace en código:** el extractor propone «este hecho supera al id X», y el código comprueba que es la misma entidad y que X sigue vivo, y llama a `marcarSuperado` con `registrarCambio`.
- **Un estado contrario sobre una entidad resuelta necesita un hecho nuevo, con cita, que lo cause.** Si no lo hay, se rechaza.

**(h) La caché de la parte volátil puede costar más de lo que ahorra.**

- **Por qué:**
  - la caché dura 5 minutos;
  - `ultimosTurnos` es una ventana de 6 turnos que se desliza cada turno y rompe el prefijo;
  - con 5 a 8 turnos al día leídos en el móvil, muchas pausas pasarán de 5 minutos;
  - cada escritura cuesta 1,25 veces la entrada (y 2 veces con TTL de una hora, que `precios.ts` no tiene en cuenta).
- **Antes de construir nada, medir** los intervalos entre turnos y la proporción de lecturas de caché frente a escrituras. Los datos ya están en `llamada_modelo`.
- **Si se hace:** se ordena por capas (estable, luego semiestable, que es el reparto, las fichas y las líneas de menores, luego el turno), con un breakpoint por capa y la transcripción recortada en bloques de k turnos. Exige reestructurar `llm/anthropic.ts` y la interfaz del proveedor. No basta con cambiar un parámetro.

### Resultado final ideal

Los modelos solo describen. El código es dueño de cada frontera:

- **El código calcula** los resultados (con semilla y graduados), los nombres que conoces, las obligaciones de la historia y todas las cifras que se muestran.
- **El código comprueba** cada frase antes de que llegue al móvil.
- **El Narrador solo recibe** lo que el protagonista puede saber y lo que el código ya ha decidido.
- **Es el mismo texto** el que se muestra, se guarda, se extrae y vuelve al siguiente prompt.

### Huecos de alcance

- **Los fallos 1 y 6 de la referencia no tienen parte que se ocupe de ellos:** hechos inventados en la prosa y hechos inventados del protagonista («ayer prometiste»). Son de los más frecuentes. Una sola función pura `validarPasaje`, en el estilo de `validarHechos`, puede cubrir los cuatro casos. Cada regla lleva su prueba:
  - **R1** (fallo 3): las palabras y los actos del protagonista solo salen de la entrada del jugador o del resultado de la tirada;
  - **R2** (fallo 2): un nombre no presentado no aparece;
  - **R3** (fallo 6): no se afirma nada del pasado del protagonista sin un hecho o una deuda detrás;
  - **R4** (fallo 1, en parte): no se contradicen los datos fijos ni los anclados.
- **Se quedan fuera sin decirlo:**
  - las muletillas y la misma estructura en cada turno;
  - los pactos con reglas escritas (c.ai 4);
  - el contrapeso que no cede (c.ai 6);
  - la deriva del tono con menores, prometida para E3.

  Hay que nombrarlos, dentro del alcance o como Non-Goals.
- **«E2» significa dos cosas.** El diseño E0-E1 define E2 como «bajar el coste»: Opus 5.5, Haiku para el Director o el extractor, tope diario, volver a elegir el modelo del extractor, cifras exactas del stream. Este concepto lo cambia sin decirlo. Además, «avisa y deja seguir» contradice el «tope diario» anterior.
- **Las frecuencias son de OOC y c.ai, no de Umbral.** Umbral ya tiene mitigaciones parciales: la regla fuerte del Narrador, la presión de escena, «no repitas la pregunta» y la variedad de compás. No hay una línea base propia.

## Goals vs. Non-Goals

* **In-Scope Goals (E2, «Tu personaje es tuyo y puede fallar»):**
  - **Medir primero, sin API.** Correr el detector del protagonista en modo solo medida y el contador de turnos sin consecuencia sobre copias de las partidas guardadas, y contar los intentos que habrían pedido tirada.
  - **Nombres no presentados.** Una tabla `presentacion` que se rebobina. Un epíteto estable por personaje, a partir de `fijos.rasgos`. El nombre se sustituye en todas las vías hacia el Narrador, el extractor y el jugador. La regla 2 del validador deja de eximir a los presentes que no se han presentado. Meta: 0 nombres filtrados, y el reservado de «nombre» de E1 resuelto.
  - **La tirada mínima.** El campo `intento` del Director, nullable y con campos obligatorios. Un `resolverIntento` puro con semilla y cuatro resultados. Un coste con tipo escrito por el motor. El resultado llega al Narrador en palabras y aparece una línea en Registro. El protagonista sale de los esfuerzos del extractor, para que la subida no se cuente dos veces.
  - **La puerta de salida y el detector del protagonista,** con su banco etiquetado en español y un conjunto reservado nuevo.
  - **El lado de escritura de lo resuelto.** Superar hechos en código, cerrar hilos con la cita del hecho que los resuelve, y que el código rechace reabrirlos. Un caso de banco para Elena.
  - **Contra los bucles.** Un contador de turnos sin consecuencia derivado de la rama, como `instantesSeguidosEn`, y filtrado por tabla en `efecto_turno`. Se pasa al Director como dato, y por encima de N se le exige avance o intento.
  - **Los restos de E1 que tocan a E2:** los huecos de G5 (entre-ellos al 67 %), las extracciones vacías en pasajes de tránsito y las flexiones de palabras fuera de la lista.
* **Out-of-Scope Non-Goals (pasan a E3, «Vivos», o más tarde):**
  - Los apodos y chistes que vuelven, las promesas como deudas, el cambio visible con testigo y los pactos con reglas. Dependen de que el extractor note bromas, y G5 sigue sin cumplirse.
  - El filtro de prosa de menores (E3), aunque se enchufa en la puerta de E2.
  - Cachear la parte volátil, hasta que `npm run coste` muestre que el presupuesto aprieta y los intervalos entre turnos lo justifiquen.
  - Cambiar el Director, el Narrador o el extractor a modelos más baratos, que queda descartado.
  - Una interfaz nueva de rangos con barras, más allá de la línea en Registro.
  - Las tiradas de los PNJ entre sí; en E2 solo tira el protagonista.

## Alternatives Weighed

- **Pedirlo en el prompt del Narrador.** Rechazada: en OOC se pidió 19 veces y se incumplió. El prompt de Umbral ya tiene la regla y queda como primera barrera, no como garantía.
- **Recortar en el post-proceso, después del stream.** Rechazada: el lector ya ha visto la frase, el texto cambia al recargar, y si el extractor lee la versión cruda puede guardar actos inventados con cita válida.
- **Quitar solo la frase culpable y seguir.** Rechazada: deja réplicas que responden a palabras borradas. Se corta desde la primera frase culpable hasta el final.
- **Continuar la generación con prefill tras el corte.** Rechazada: el Narrador lleva el pensamiento siempre activo (`narrador.ts:218`) y `prefijoRespuesta` no está implementado.
- **Un detector que llama a un modelo.** Rechazada como mecanismo principal: añade latencia y coste a cada frase y su criterio es de opinión. Se prefiere una función pura medida en un banco, como `validarHechos`.
- **Un detector solo léxico, sin mirar la entrada del jugador.** Rechazada: daría un falso positivo en cada turno, porque el Narrador debe contar lo que el jugador escribió.
- **Limpiar los nombres de la biblia por cada presentación.** Rechazada: rompe la caché del bloque estable. El nombre se sustituye al montar el texto volátil y en la puerta.
- **Una dificultad libre que elige el Director.** Rechazada: devuelve el CUÁNTO al modelo.
- **Que el extractor encuentre el coste en la prosa.** Rechazada: así el coste no dura ni es fiable. Lo escribe el motor.
- **Un sistema de rol completo (árbol de habilidades, modificadores, críticos).** Rechazada por exceso para un lector a 5-8 turnos al día.
- **Un sistema nuevo de rangos con su interfaz.** Rechazada: los rangos ya existen en `economia.ts`.
- **Cuatro tablas separadas para apodos, deudas, preguntas y bucles.** Rechazada: una máquina de estados frágil. Se reutiliza `hilo` con un `tipo` (trama, pregunta, promesa) o un único libro de `semilla` con `clase`. Se elige en E3.
- **Un contador de bucles guardado aparte, sin rebobinado.** Rechazada: repetiría la excepción de la deriva de urgencia (`postproceso.ts:395-397`), que ya rompe «rebobinar lo deshace todo».
- **Meter las cuatro partes como una sola hipótesis.** Rechazada: si la partida decepciona, no se sabría qué parte falló. Cada parte tiene su meta y su puerta de fase.

## Key Decisions & Staging for Next Steps

**Decisiones ya tomadas por el autor (2026-11-20):**

- **Apoderarse del protagonista** es decidir cómo responde de palabra o hacer una acción por él. Se admiten, aunque conviene evitarlas lo más posible, las reacciones o los gestos pequeños coherentes con el personaje que interpreta. *(Cierra la parte de definición del punto 2 de abajo. Quedan la tabla de ejemplos y las metas de precisión y recall.)*
- **Presentado:** un personaje queda presentado cuando dice su nombre delante del protagonista, o cuando otro lo dice refiriéndose a él. *(Cierra la definición del punto 4. Quedan quién lo marca y el relleno de las partidas existentes.)*
- **Cambio de un personaje:**
  - Depende de cada personaje y de su personalidad. Un carácter fuerte o marcado cuesta más de cambiar.
  - Tiene que ser orgánico y verosímil, a partir de lo que pasa en la historia. Por ejemplo, un personaje alegre no sigue igual de alegre después de que muera alguien cercano.
  - En lo cotidiano, compartir mucho tiempo o muchos sucesos con alguien acerca la dinámica y la vuelve de más confianza. Cuánto y a qué ritmo depende de la personalidad: un personaje tímido o frío cuesta más que uno alegre y sociable.
  - *Consecuencias para el diseño:*
    - la resistencia al cambio es un dato de cada personaje (los rasgos del expediente ya existen);
    - los sucesos graves (muerte, traición, salvarle la vida) mueven el tono, no solo la relación;
    - el tiempo compartido también acerca, y no solo los actos concretos.

- **Orden de E2:** se aceptan las fases F6 a F11 en el orden propuesto. Lo que quedaba del antiguo «E2 = bajar el coste» queda aparcado. *(Cierra el punto 1.)*
- **Las tiradas:**
  - **Hay azar:** un dado ajustado por los atributos y por la dificultad.
  - **Se vuelve determinista** cuando la capacidad sobra para la tarea, o cuando la diferencia entre los personajes es grande.
  - **Hay una parte táctica:**
    - Una acción eficaz (bien planeada, que ataca la debilidad del otro, o que gana porque es lo que tiene que pasar con esa acción en ese entorno) mejora el resultado.
    - Un personaje débil puede afectar a uno fuerte si le restringe sus fortalezas.
    - Si a un personaje muy poderoso se le restringen las fortalezas hasta que su derrota es evidente, la derrota ocurre.
  - *Consecuencias para el diseño:*
    - El modelo nombra los factores tácticos de una **lista cerrada** (preparación, debilidad conocida, fortaleza anulada, posición o terreno, sorpresa, número), y cada factor tiene que citar un hecho establecido o la preparación que el jugador declaró.
    - **El código suma un modificador fijo por factor**, con un tope, y la suma puede volver segura una acción o volverla imposible.
    - Así el modelo sigue diciendo QUÉ y el motor decide CUÁNTO.
    - Riesgo a vigilar: que el modelo conceda ventajas tácticas con generosidad y todo vuelva a salir bien. Se mide comparando la tasa de fallos por banda con la de la fórmula.
  - **Regenerar no vuelve a tirar** (semilla fija): es la opción por defecto que propone el brief. El autor no la ha decidido; se le confirma en el borrador.

**Decisiones que toma el autor antes del diseño** (bloquean el borrador):

1. **El nuevo mapa de etapas.** Qué queda del antiguo «E2 = bajar el coste» (el cambio a Opus 5.5, el tope diario, el modelo del extractor, las cifras del stream). Si «avisar y seguir» sustituye al tope.
2. **Qué es apoderarse del protagonista y qué es un gesto pequeño.** Una tabla de permitidos y prohibidos con ejemplos en segunda persona, a partir de los casos de (b). Si «sientes» se permite. Qué se hace con el eco de lo que escribió el jugador. Qué se hace con los saltos de tiempo. Las metas de precisión y recall.
3. **Cómo se comporta la puerta.** Si va por frase o por párrafo. Que se guarda el texto recortado y la versión cruda aparte. Que el extractor lee solo el recortado. El plan B si el corte deja el pasaje corto.
4. **Qué es «presentarse».** Si cuenta presentarse uno mismo, que lo nombre otro, oírlo, o conocerlo desde el principio (`conocidoDesdeElInicio`). Quién lo marca: el Director propone `presenta`, o el extractor propone y el código comprueba que el nombre está en la prosa. Y el relleno para las partidas existentes: presentado si tiene relación observada, `conocimiento > 0` o su nombre ya salió en prosa mostrada.
5. **La tirada.** Si hay azar. Si la semilla hace que regenerar no vuelva a tirar. Las bandas de dificultad y el catálogo de costes por mundo (herida, cansancio, objeto, relación, rumor), cada uno con su duración y su forma de recuperarse. Si un fallo da experiencia. Si se pasa a una barra dentro de cada letra, porque con la curva actual la barra se queda quieta con valores altos (talento 5: +1 a 80, +0 a 85); una simulación pura lo dice sin opinión.
6. **Qué cuenta como «cambio» para los bucles,** cuánto vale N, y qué hace el Director al romper el bucle. Distinguir entre el jugador que repite a propósito (entrenar) y el modelo que repite.
7. **Los umbrales de las metas (G7 en adelante)** y qué se hace si una no se cumple, siguiendo el precedente de F4.

**Medidas sin opinión** (cada parte con la suya):

| Medida | Cómo |
|---|---|
| Intentos omitidos | La entrada tiene un verbo de tentativa («intento», «trato de», «ataco») e `intento` es null |
| Tasa de fallos y costes que duran | Tiradas guardadas: % de fallos por banda (frente a la probabilidad de la fórmula), y % de fallos con coste aún activo K turnos después |
| Resultado contradicho | El extractor da un `resultadoNarrado` y el código lo compara con la tirada |
| Narrador sin cifras | Prueba ampliada: 0 dígitos en el contexto de la tirada |
| Detector del protagonista | Precisión y recall en el banco; en partida real, % de pasajes recortados, palabras cortadas y pasajes que quedan bajo N palabras |
| Nombres antes de tiempo | Nombres no presentados en la prosa cruda y en la recortada (tiene que ser 0), en hechos, fichas, sugerencias y en el contenido de la API |
| Reaperturas | Hilos que pasan de cerrado a abierto (0) y hechos vivos que se contradicen por entidad |
| Bucles | Racha máxima de turnos sin consecuencia ≤ N y veces que salta la ruptura |
| Caché (si se hace) | `cache_lectura / (entrada + cache_lectura + cache_escritura)` por paso, e intervalos entre turnos |
| Aviso de gasto | Prueba con fixture: salta una vez por día o mes y deja seguir; diferencia con la consola ≤ 5 % |

**Fases propuestas de E2** (cada una con su puerta; el orden respeta las dependencias):

- **F6, medir.** Sin API: el detector en modo medida, el contador de turnos sin consecuencia y los intentos sin tirada, sobre copias de `datos/`. Después, una sesión corta de juego del autor para ordenar las fases siguientes con datos de Umbral.
- **F7, conocidos del protagonista.** La tabla `presentacion`, los epítetos y la sustitución en todas las vías. La puerta es volver a correr el conjunto reservado.
- **F8, la tirada.** `intento`, `resolverIntento` con semilla, costes con tipo y la línea en Registro. Define el contrato «acto declarado + resultado» que necesita F9.
- **F9, la puerta de salida.** `validarPasaje` R1-R2 (y R3-R4 si cabe), con el banco y su conjunto reservado. Deja el enchufe para el filtro de menores de E3.
- **F10, lo resuelto y los bucles.** Escribir las superaciones, cerrar hilos, rechazar las reaperturas, el contador derivado de la rama y el caso de Elena.
- **F11, opcional, el aviso de gasto.** Un aviso emitido con `listo` (para que incluya el post-proceso), con límites en la configuración, el estado de «ya avisado» fuera del rebobinado y comprobado en el móvil a 375 px.
- **Cierre:** una partida real con guion (en el scratchpad, sobre una copia y con servidor propio):
  - una acción arriesgada que falla, y su coste N turnos después;
  - 6 turnos de «entreno»;
  - resolver un hilo y tratar de reabrirlo;
  - conocer a alguien sin su nombre.

  Al terminar, un informe SQL automático. Después, días de juego del autor.

**Requisitos de implementación que hay que arrastrar al borrador:**
- Los campos nuevos del Director son obligatorios y nullable. Los arrays llevan `.default([])`. Se amplía `DecisionGuardadaEsquema` y se prueba a recargar decisiones guardadas de una copia de `datos/`.
- Las tablas nuevas (`presentacion`, la de tiradas, el registro de causas con el modelo de `suceso_formativo`) van en la lista blanca de `efecto.ts`, cada una con su prueba de rebobinado.
- Los cambios de `CHECK` (estados de hilo, pasos nuevos de `llamada_modelo`) se hacen con `DROP/ADD CONSTRAINT` con nombre, o con `aplicarUnaVez`. Hay que actualizar `PASOS_LLAMADA`.
- Hay que exportar helpers privados que ya existen: `tramo`, `frasesDe`, `menciones` y `formasDe`.
- El evento `decision` y la pantalla del «por qué» se filtran en el servidor, porque hoy pueden filtrar nombres y pasos fuera de cámara.
- Los contadores de cada turno se guardan en `decisionDirector`, siguiendo el patrón de `ofertaDeSalto`, para que se rebobinen sin trabajo extra.
- El documento de diseño sigue el formato de E0-E1 y continúa su numeración (§10, G7, F6 y punto 41 en adelante). Lleva un glosario: tirada, rango, coste duradero, apoderarse, conocidos, pregunta abierta, bucle.
