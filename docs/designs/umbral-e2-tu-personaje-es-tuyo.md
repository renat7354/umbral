# Umbral E2: tu personaje es tuyo y puede fallar

*   **Author:** Sergio Moreno
*   **Status:** Draft
*   **Date:** 2026-11-20
*   **Predecesores:** `docs/designs/umbral-e0-e1-medir-y-memoria.md` (E0 y E1, cerrados), `concepts_brief.md` (lluvia de ideas de E2), `docs/brainstorm/referencia-ooc.md` (lo que gustó y lo que falló en las partidas del autor en OOC y c.ai).

Este documento sigue la numeración del de E0-E1: secciones desde la §10, objetivos desde G7, fases desde F6 y puntos del plan detallado desde el 41.

--------------------------------------------------------------------------------

## Overview

Umbral es una novela interactiva en español para un solo lector, el autor. Se juega sobre todo en el móvil, de 5 a 8 turnos en un día normal, a unos 10 céntimos por turno. Eso son entre 15 y 24 USD al mes, por debajo de los 50 de presupuesto, así que en E2 el coste no manda: manda la calidad.

E0 midió el coste y E1 dejó una memoria fiel: un validador de hechos con cita literal, datos fijos de los personajes y la guardia de menores en código. E2 ataca lo que más decepcionó al autor en OOC y character.ai, según sus 14 partidas de OOC y 6 de c.ai, y conserva lo que le gustó:

1. **El código protege al protagonista.** La prosa no decide lo que dice ni lo que hace el personaje del jugador, y nadie sabe lo que el protagonista no ha visto, tampoco los nombres que no se han presentado.
2. **El código decide si una acción sale bien o mal**, con un dado ajustado a los atributos, las habilidades con rango y la dificultad, con factores tácticos, y con costes que duran.
3. **Lo resuelto no se reabre y la historia no se atasca.** Un hecho superado queda superado, un hilo cerrado no vuelve, y unos cuantos turnos sin consecuencias obligan a que pase algo.
4. **Un aviso de gasto**, diario y mensual, que avisa y deja seguir.

Antes de construir, E2 mide en las partidas de Umbral cuánto ocurre cada fallo, porque las frecuencias que se conocen son de OOC y c.ai.

### Glosario

*   **Apoderarse del protagonista:** que la prosa decida cómo responde de palabra o haga una acción por él. Se admiten, aunque conviene evitarlas, las reacciones o los gestos pequeños coherentes con el personaje («se te escapa una risa», «te tiemblan las manos»). *(Definición del autor, 2026-11-20.)*
*   **Presentado:** un personaje queda presentado para el protagonista cuando dice su nombre delante de él, o cuando otro lo dice refiriéndose a él. Hasta entonces, el protagonista solo lo conoce por un epíteto («el hombre del jubón verde»). *(Definición del autor.)*
*   **Tirada:** la resolución en código de una acción con resultado incierto del protagonista. Usa un dado ajustado por el atributo o la habilidad, la dificultad y los factores tácticos, y se vuelve determinista cuando la diferencia es grande. *(Decisión del autor.)*
*   **Factor táctico:** una ventaja o desventaja de una lista cerrada (preparación, debilidad conocida, fortaleza anulada, posición o terreno, sorpresa, número), apoyada en un hecho establecido o en una preparación que declaró el jugador. Cada factor suma un modificador fijo.
*   **Coste duradero:** una consecuencia con tipo que escribe el motor tras un fallo (herida con reloj de recuperación, cansancio, objeto perdido, relación dañada, rumor) y que se lee en las tiradas siguientes.
*   **Rango:** la letra de un atributo o una habilidad (F-, F, F+, E-…). Ya existe en `engine/economia.ts`.
*   **Puerta de salida:** el punto entre el Narrador y el móvil donde el código comprueba cada frase antes de enseñarla.
*   **Turno sin consecuencia:** un turno que no deja ningún hecho nuevo, ni cambio de relación o de estado, ni avance de un hilo.
*   **Bucle:** una racha de turnos sin consecuencia por encima de un umbral.
*   **Conocidos:** los personajes presentados al protagonista en la rama activa. A los demás se les nombra por su epíteto.
*   **Pregunta abierta:** un hilo de tipo pregunta que la historia todavía no ha contestado. Al cerrarlo, se abre otra.

## The Problem

En las 14 partidas de OOC y las 6 de c.ai que leyeron los agentes, se repiten siete decepciones. Las cuatro primeras son las más frecuentes:

1. **Se apodera del protagonista.** Más de 10 veces por partida larga: le escribe discursos, decide qué compra o qué bebe, resuelve horas de práctica por él, salta el tiempo sin preguntar. En Psychic Academy NOVA el autor pegó 19 veces «Never describe the Renat actions, dialogues, or feelings predictively», y la propia app inyecta una nota parecida tras cada respuesta. Aun así se incumplía: **pedirlo en el prompt no basta.**
2. **Todo sale irrealmente bien.** En unos 60 turnos de Lumencia Academy no hay ni un fracaso del protagonista; todo es «prodigio» y la afinidad solo sube.
3. **Sabe lo que no se ha presentado.** La narración nombra a personajes antes de que se presenten y otros saben cosas privadas sin testigo. Umbral tiene el mismo fallo: el conjunto reservado de E1 guardó 5 invenciones de este tipo («Orso» para un revisor que aún no se había presentado).
4. **Olvida lo resuelto.** En NOVA la profesora Elena se cura en el turno 73-75 y vuelve a estar enferma en el 98, porque el resumen que escribió el modelo la dejó como pendiente.
5. **La historia no avanza:** ganchos que nunca se retoman, la misma escena repetida, «¿qué quieres hacer?» al final de cada turno. Las partidas cortas el autor las abandonó tras 5 a 9 turnos sin consecuencias.
6. **Inventa hechos y los da por ciertos**, en la prosa: colores, aulas, fechas, cifras que cambian.
7. **Inventa hechos del protagonista:** promesas o conversaciones de «ayer» que nunca ocurrieron.

**Dónde está Umbral hoy:**
*   **El fallo 1 solo lo frena el prompt del Narrador.** Además, la prosa sale al móvil fragmento a fragmento según llega (`engine/turno.ts:207-215`): un recorte posterior llegaría cuando el lector ya ha leído la frase.
*   **El fallo 2 no lo frena nada.** El Narrador decide al escribir si una acción sale bien; luego el extractor cobra la subida del atributo leyendo la prosa. Los rangos existen, pero no hay tirada.
*   **El fallo 3:** no existe el estado de «presentado». El nombre de cada personaje llega al Narrador por al menos siete vías, al extractor con `[id] nombre`, y al jugador por la API y la pantalla del «por qué».
*   **El fallo 4:** solo parece cubierto. La función `marcarSuperado` existe pero nadie la llama, ningún código cierra un hilo y `superado_por` vale siempre null. El caso de Elena ni siquiera es un hilo: es el estado de su ficha, que el extractor reescribe cada turno.
*   **Los fallos 5, 6 y 7:** Umbral tiene mitigaciones parciales (hilos con urgencia, presión de escena, el validador de E1 para la memoria), pero nada frena la prosa ni mide los turnos sin consecuencia.

**La solución propuesta:** que los modelos solo describan y el código sea dueño de cada frontera. El código calcula los resultados de las acciones, los nombres que conoce el protagonista y lo que ya está resuelto; comprueba cada frase antes de que llegue al móvil; y el texto que se enseña es el mismo que se guarda, se extrae y vuelve al siguiente prompt.

## Goals

Cada objetivo trae su forma de comprobarlo. Los umbrales marcados *(propuesta)* están pendientes de que el autor los confirme (ver Open Questions).

*   **G7. Antes de construir, medir en Umbral.**
    - Sin llamar a la API, sobre copias de las partidas guardadas: cuántos pasajes contienen palabras o actos del protagonista que el jugador no escribió (con el detector de G9 en modo solo medida), cuántas rachas de turnos sin consecuencia hay, y cuántos turnos habrían pedido una tirada.
    - Una sesión corta de juego del autor, con las mismas medidas, para ordenar las fases siguientes con datos propios.
    - *Se comprueba* con un informe escrito en `docs/DECISIONES-DE-LA-NOCHE.md` antes de empezar F7.
*   **G8. Nadie sabe un nombre que el protagonista no ha oído.**
    - Hasta que un personaje queda presentado, el protagonista, la prosa, el extractor y todo lo que llega al jugador lo nombran por su epíteto.
    - *Se comprueba* con 0 nombres no presentados en la prosa mostrada, en los hechos guardados, en las fichas, en las sugerencias y en las respuestas de la API, y con 0 inventados guardados en los dos casos de «nombre» del conjunto reservado de E1.
*   **G9. La prosa no decide por el protagonista.**
    - Cada frase pasa por la puerta de salida antes de llegar al móvil. Si decide las palabras o los actos del protagonista más allá de lo que escribió el jugador, el pasaje termina antes de esa frase.
    - Lo que se enseña, lo que se guarda, lo que lee el extractor y lo que vuelve al siguiente prompt es el mismo texto recortado.
    - *Se comprueba* en un banco de pasajes de Umbral etiquetados a mano: precisión ≥ 95 % y recall ≥ 80 % *(propuesta)*; y en partida real, el porcentaje de pasajes recortados y de pasajes que quedan por debajo de N palabras.
*   **G10. Las acciones pueden fallar, y fallar cuesta.**
    - Una acción con resultado incierto del protagonista se resuelve en código: un dado ajustado por el atributo o la habilidad, la dificultad sacada de los datos y los factores tácticos. Se vuelve determinista cuando la diferencia es grande.
    - Hay cuatro resultados: éxito, éxito con coste, fallo que hace avanzar y fallo. Un fallo deja un coste con tipo que se lee en las tiradas siguientes y dura hasta que se recupera.
    - El Narrador recibe el resultado en palabras, nunca en cifras.
    - *Se comprueba* con la tasa de fallos por banda de dificultad frente a la probabilidad de la fórmula (diferencia ≤ 10 puntos *(propuesta)*), con el porcentaje de fallos cuyo coste sigue activo K turnos después, y con 0 cifras en el contexto que recibe el Narrador.
*   **G11. Lo resuelto no se reabre.**
    - Un hecho que supera a otro lo marca como superado en código; un hilo se cierra con la cita del hecho que lo resuelve; el código rechaza reabrir un hilo cerrado y cambiar un estado resuelto sin un hecho nuevo, con cita, que lo cause.
    - *Se comprueba* con 0 hilos que pasan de cerrado a abierto, y con un caso de banco y una prueba que reproducen el de Elena.
*   **G12. La historia no se atasca.**
    - El motor cuenta los turnos sin consecuencia de la rama activa y se los pasa al Director. Por encima de N, el Director tiene que hacer avanzar un hilo o plantear una acción.
    - *Se comprueba* con una racha máxima de turnos sin consecuencia ≤ N en la partida real del cierre (N = 4 *(propuesta)*).
*   **G13. El lector sabe lo que gasta.**
    - Un aviso pequeño en una esquina del lector cuando el gasto del día o del mes pasa de un umbral. Avisa una vez por umbral y deja seguir.
    - *Se comprueba* con una prueba que dispara cada umbral una sola vez, y con el aviso visto en el móvil a 375 px.

## Non-Goals

*   **Bajar el coste.** El antiguo «E2 = bajar el coste» del diseño E0-E1 queda aparcado por decisión del autor: el gasto real está por debajo del presupuesto. No se cambian el Director, el Narrador ni el extractor a modelos más baratos. La caché de la parte volátil espera a que `npm run coste` muestre que hace falta, y a medir antes los intervalos entre turnos (con 5 minutos de vida de caché y pausas largas al leer en el móvil, podría costar más de lo que ahorra). El aviso de G13 sustituye al tope diario de E0-E1.
*   **Personajes vivos, que pasan a E3:** los apodos y chistes que vuelven, las promesas como deudas, el cambio de un personaje con un testigo que lo comenta, los pactos con reglas escritas y el contrapeso que no cede. La definición de «cambio» del autor (según la personalidad, por sucesos graves y por tiempo compartido) se recoge aquí para que E3 parta de ella.
*   **El filtro de prosa de menores**, que sigue en E3. La puerta de salida de G9 deja el enchufe preparado.
*   **Tiradas de los personajes entre sí.** En E2 solo tira el protagonista.
*   **Una interfaz nueva de rangos con barras.** Basta con una línea en Registro.
*   **Un sistema de rol completo:** árbol de habilidades, críticos, modificadores por equipo.
*   **Las muletillas y la estructura repetida de cada turno.** Se miden si aparecen en G7, pero no se corrigen en E2.

## Critical User Journeys (CUJs)

### CUJ 1: La prosa no habla por ti

*   **Given**: el jugador escribe «Le pregunto a Kaede qué esconde en el abrigo».
*   **When**: el Narrador escribe la escena y, tras la respuesta de Kaede, añade «—Entonces me voy —dices, y te levantas».
*   **Then**:
    - La puerta de salida retiene esa frase y detecta dos cosas que el jugador no escribió: una réplica atribuida a «tú» y un acto («te levantas»). Termina el pasaje justo antes de esa frase.
    - El lector ve la escena hasta la respuesta de Kaede, y al recargar ve el mismo texto.
    - Lo que se guarda, lo que lee el extractor y lo que vuelve al siguiente prompt es el texto recortado. La prosa cruda y el corte quedan guardados aparte, para medir.

### CUJ 2: Un desconocido sigue siendo un desconocido

*   **Given**: el revisor del tren, Orso, todavía no ha dicho su nombre delante del protagonista ni nadie lo ha llamado así.
*   **When**: Orso pide el billete al protagonista.
*   **Then**:
    - El Narrador recibe a Orso como «el revisor del chaleco gris» y la prosa no puede decir «Orso»: si lo hace, la puerta corta.
    - El extractor guarda «El revisor pidió el billete», no «Orso pidió el billete».
    - Si en un turno posterior alguien dice «Gracias, Orso», el personaje queda presentado desde ese turno. Rebobinar ese turno deshace la presentación.

### CUJ 3: Fallar cuesta, y un buen plan cambia las cosas

*   **Given**: el protagonista, con Cuerpo en E-, quiere derribar a un guardia veterano con Cuerpo D+.
*   **When**: en una rama lo intenta de frente. En otra, el jugador declara que le echa arena a los ojos y aprovecha que el guardia cojea, un hecho que ya está guardado.
*   **Then**:
    - **De frente:** el código tira el dado con la diferencia en contra y sale un fallo con coste: una «herida leve» que dura varios turnos y resta en las tiradas físicas. El Narrador lo cuenta en palabras, sin cifras.
    - **Con el plan:** el Director nombra dos factores tácticos de la lista cerrada, sorpresa y debilidad conocida, cada uno con su apoyo. El código los suma y la acción pasa a ser probable, o segura si la suma basta.
    - Regenerar el turno con la misma acción da el mismo resultado; solo cambia la prosa.

### CUJ 4: Lo resuelto se queda resuelto

*   **Given**: la profesora está enferma, y eso consta como un hecho y como un hilo abierto. Cinco turnos después, el protagonista la cura y la prosa lo muestra.
*   **When**:
    - El extractor propone el hecho «La profesora está curada» y marca que supera al hecho de la enfermedad.
    - El Director cierra el hilo citando ese hecho.
    - Veinte turnos después, el Director intenta volver a ponerla enferma sin que haya pasado nada.
*   **Then**:
    - El hecho antiguo queda superado y el hilo cerrado. Rebobinar deshace los dos cambios.
    - `sanearDecision` descarta el intento de reabrir el hilo y deja una línea en el log. La enfermedad solo puede volver con un hecho nuevo, con cita, que la cause.

### CUJ 5: Un aviso de gasto, y a seguir

*   **Given**: el umbral diario es de 2 USD y, tras un turno, el gasto del día llega a 2,03 USD.
*   **When**: termina el post-proceso de ese turno.
*   **Then**: aparece un aviso pequeño en una esquina del lector («Hoy llevas 2,03 USD»), una sola vez ese día, y el lector puede seguir jugando.

## Technical Plan (Architecture)

### §10. Dónde encaja cada pieza

```text
entrada del jugador
     │
     ▼
precarga ──► (§11) conocidos del protagonista: los no presentados van con epíteto
     │       (§15) contador de turnos sin consecuencia
     ▼
Director (JSON) ── propone: intento + factores (§12), cierra hilo (§14)
     │
     ▼
sanearDecision ── descarta claves, oponentes y factores sin apoyo, e hilos cerrados
     │
     ▼
resolverIntento (§12, puro, con semilla) ── resultado y coste, en palabras para el Narrador
     │
     ▼
Narrador (stream) ──► puerta de salida (§13), frase a frase ──► lector
     │                     corta el pasaje en la primera frase prohibida
     ▼
guardarTurno (texto recortado; la prosa cruda y el corte, aparte)
     │── aplicarIntento (coste, §12) ── aplicarPresentaciones (§11)
     ▼
post-proceso (el extractor lee el texto recortado; superaciones, §14) ── aviso de gasto (§16)
```

### §11. Conocidos del protagonista (F7)

**Datos:**
*   **Tabla `presentacion`** `(historia_id, personaje_id, turno_id)`: el personaje está presentado desde ese turno. Entra en la lista blanca de `db/repos/efecto.ts`, así que rebobinar deshace la presentación.
*   **Epíteto por personaje**, fijo en los datos del mundo: `fijos.epiteto` en `personajes.json` («el revisor del chaleco gris»). Si falta, se compone a partir de `fijos.rasgos` o del papel en la reseña. Se rellena para los personajes de los tres mundos sin contradecir la biblia.
*   **Presentados desde el inicio:** los personajes que el protagonista ya conoce por la premisa del mundo (`fijos.conocidoDesdeElInicio`, false por defecto).

**Quién marca la presentación** (decisión del autor, 2026-11-21): el Director, con un campo obligatorio `presenta` en `DecisionDirector` (array de ids de personajes presentes, `.default([])`). Así no cuesta ninguna llamada más.
- El Director lo decide antes de que exista la prosa, así que es solo una propuesta.
- Tras `guardarTurno`, `aplicarPresentaciones` comprueba que el nombre, o un alias declarado, aparece en la prosa recortada. Solo entonces guarda la presentación, con `registrarCambio`.
- Si el Narrador no llegó a decir el nombre, la propuesta se descarta y deja una línea en el log.
- Mientras el personaje no está presentado, el Narrador recibe su epíteto, salvo en el turno en que el Director propone presentarlo. En ese turno le llega el nombre con la instrucción de que lo diga el propio personaje o alguien presente.

**Sustitución del nombre en todas las vías.** Una función `nombreVisible(personajeId, conocidos)` devuelve el nombre o el epíteto. La usan:
- las siete vías hacia el Narrador: cabeceras, salidas, reacciones, líneas de menores, relaciones entre ellos, «Ha oído» y textos de hechos;
- el mensaje del extractor y las sugerencias;
- `servicios/historia.ts`, `/api/historias/:id/memoria` y el evento `decision`.

La biblia del bloque estable no se toca, para no romper la caché: el nombre solo se sustituye en el texto volátil, y la puerta vigila la prosa.

**Validador de hechos:** la regla 2 deja de eximir a los presentes no presentados; para ellos vale el epíteto.

**Partidas existentes:** al arrancar, un relleno idempotente marca como presentados a los personajes que tengan una relación observada, `conocimiento > 0`, o cuyo nombre ya haya salido en la prosa mostrada de la rama.

### §12. La tirada (F8)

**Lo que propone el Director.** Un campo obligatorio y nullable en `DecisionDirector`, `intento`. Vale null si no hay ninguna acción incierta del protagonista. Si la hay, es `{ clave, oposicion, factores[] }`:
- `clave`: un eje o una habilidad del sistema del mundo (enum cerrado).
- `oposicion`: el id de un personaje presente, o una clase de obstáculo del mundo (`facil`, `normal`, `dificil`, `extremo`, definidas en `mundo.json`).
- `factores`: de la lista cerrada (preparación, debilidad conocida, fortaleza anulada, posición o terreno, sorpresa, número). Cada uno lleva `a_favor` y `apoyo`: el id de un hecho o una cita de la entrada del jugador.

**Lo que comprueba el código** en `sanearDecision`:
- que la clave existe en el sistema;
- que el oponente está presente;
- que cada factor tiene un apoyo real: el hecho está guardado y vivo, o la cita está en la entrada del jugador. Un factor sin apoyo se descarta y deja una línea en el log.

**Lo que calcula el código** en `resolverIntento`, una función pura:
1. La dificultad sale de la ficha del oponente (su valor en la misma clave) o de la clase de obstáculo, nunca del modelo.
2. Cada factor suma o resta un modificador fijo, con un tope total.
3. Con el modificador final, el código tira **2d6 en campana** (decisión del autor, 2026-11-21: con la recomendación de que sea «relativamente consistente y de una impresión realista»).
   - **El modificador.** La diferencia entre el atributo del protagonista y la dificultad cuenta en pasos de banda de `letraDe`: E- contra E es -1. Cada factor táctico vale ±1, y los factores suman ±3 como mucho.
   - **Los cortes** *(propuesta)*: con 10 o más, éxito; de 7 a 9, éxito con coste; 5 o 6, fallo que hace avanzar; 4 o menos, fallo. Con modificador 0 eso da 17 % de éxito, 42 % de éxito con coste, 25 % de fallo que avanza y 17 % de fallo.
   - **Sin tirar.** Con un modificador de +5 o más, el resultado es éxito y no se tira; con -5 o menos, es fallo. Así se cumple que una diferencia muy grande sea determinista.
   - Los cortes y el margen viven en `mundo.json`, para ajustarlos por mundo.
4. La semilla es `hash(turno padre + clave + entrada normalizada)`: regenerar con la misma acción da el mismo resultado.

**El coste.** Un fallo, o un éxito con coste, genera un efecto con tipo, de un catálogo por mundo: herida, cansancio, objeto, relación o rumor. Cada tipo tiene su duración y su forma de recuperarse.
- Lo escribe el motor en `aplicarIntento`, después de `guardarTurno`, con `registrarCambio`.
- Las tiradas siguientes leen los efectos activos como factores en contra.
- Un hecho de coste se guarda con `cita` null y queda exento del validador, como los objetos.

**La progresión.** Para el protagonista, la tirada sustituye al esfuerzo del extractor, para no contar la subida dos veces. Un fallo da algo más de progreso que un éxito.

**El Narrador** recibe el resultado en palabras («fallas: el guardia te esquiva y te deja un corte en el antebrazo»), con el patrón de `registro-texto.ts`. Puede recibir cuentas de la historia que el código conoce («el tercer intento»), pero nunca los números de la tirada.

**El jugador** ve una línea en la pestaña Registro con la letra, la dificultad en palabras y el resultado.

### §13. La puerta de salida (F9)

**Dónde va:** entre `narrar()` y el `yield` de `turno.ts:207-215`. Retiene el texto hasta el final de cada frase, la comprueba y solo entonces la suelta. Añade la latencia de una frase y no cuesta API.

**Qué comprueba.** `validarPasaje` es una función pura, en el estilo de `validarHechos`, con detectores enchufables:
*   **R1, el protagonista.**
    - Bloquea: una réplica atribuida a «tú»; los verbos de voluntad en segunda persona (dices, respondes, aceptas, compras, bebes, prometes…); y los de mente («decides», «piensas que», «sabes que»…).
    - Permite: el cuerpo involuntario en dativo («se te escapa», «te tiembla») y la percepción (ves, oyes, notas).
    - Permite también todo lo que escribió el jugador. Un verbo bloqueado pasa si su lema está en la entrada del jugador. Una réplica pasa si casi coincide con lo que escribió, con el rescate de citas de `validar-hechos.ts`.
    - Permite el resultado de la tirada del turno (§12). Si la tirada dio «fallas», la prosa puede contar en segunda persona lo que el jugador declaró y cómo le sale («lanzas la arena, pero el guardia se aparta»). Es el contrato «acto declarado + resultado» que define F8, y F9 depende de él.
*   **R2, los nombres.** Bloquea el nombre o el alias de un personaje no presentado (§11).
*   **R3 y R4** quedan preparadas como detectores: hechos del pasado del protagonista sin respaldo, y contradicciones con los datos fijos o anclados. Entran o no según lo que mida G7 (ver Open Questions).

**Qué hace al encontrar una frase prohibida:** aborta la generación y termina el pasaje antes de esa frase. No reescribe nada ni se salta la frase, para que no queden réplicas que contestan a palabras borradas. El uso parcial se registra con `ok = false`.

**Una sola versión del texto.** Lo que se enseña es lo que se guarda en `turno.prosa`, lo que lee el extractor y lo que vuelve a `ultimosTurnos`. La prosa cruda y el motivo del corte van en una columna aparte, `turno.puerta`, que no viaja al jugador.

**El enchufe de E3:** el filtro de prosa de menores será otro detector de la misma puerta.

### §14. Lo resuelto no se reabre (F10)

*   **Superar hechos en código.** El extractor gana un campo obligatorio por hecho, `supera`: null, o el id del hecho vivo que este sustituye. El código comprueba que los dos hechos comparten entidad y que el antiguo sigue vivo. Después llama a `marcarSuperado`, con `registrarCambio`.
*   **Cerrar hilos.** El Director gana `hiloQueSeCierra`: null, o `{ hiloId, hechoId }`. El hilo se cierra citando el hecho que lo resuelve, que tiene que existir y estar vivo. Al cerrar un hilo de tipo pregunta, el esquema exige la siguiente pregunta abierta.
*   **No reabrir.** `sanearDecision` descarta cualquier referencia a un hilo cerrado. También rechaza un cambio de estado contrario sobre una entidad con un hecho resuelto (por ejemplo, volver a estar enferma), salvo que lo acompañe un hecho nuevo, con cita, que lo cause.
*   **El estado de la ficha.** Cuando hay un efecto con tipo, activo o resuelto, el extractor deja de reescribir `cabecera.estado` a partir de la prosa: el estado se calcula a partir de los efectos.

### §15. Contra los bucles (F10)

*   **Un contador derivado de la rama,** que no se guarda aparte. La precarga recorre hacia atrás los turnos de la rama activa y cuenta los que no dejaron ningún cambio en `efecto_turno` sobre las tablas que cuentan: hecho, relación, estado, hilo e intento. Por eso se rebobina solo.
*   **Llega al Director como dato** («llevas 5 turnos sin que pase nada»). Por encima de N, el esquema le exige hacer avanzar un hilo o plantear un `intento` en ese turno.
*   **Lo que no es un bucle:** el jugador que repite a propósito (entrenar, estudiar) con tiradas que dejan progreso. Las tiradas cuentan como consecuencia.

### §16. El aviso de gasto (F11)

*   **Umbrales en la configuración:** `AVISO_GASTO_DIA_USD` y `AVISO_GASTO_MES_USD`, con valores por defecto.
*   **Se calcula al terminar el post-proceso,** con `resumenPorPaso` (que ya da `hoyUsd` y `mesUsd`), y viaja en el evento `listo`. Así incluye todas las llamadas del turno.
*   **«Ya avisado»** se guarda por día y por mes en una tabla fuera del rebobinado: rebobinar no hace que vuelva a avisar.
*   **En el lector:** un aviso pequeño en una esquina, que se cierra solo o al tocarlo y no tapa la lectura.

## Alternatives Considered

### Contra el «apoderarse» (§13)

*   **Pedirlo en el prompt del Narrador.**
    - *Pros:* no cuesta nada y ya está hecho.
    - *Contras:* en OOC se pidió 19 veces y se incumplió.
    - *Por qué no:* el prompt sigue siendo la primera barrera, pero no garantiza nada. La garantía tiene que estar en código.
*   **Recortar en el post-proceso, después del stream.**
    - *Pros:* no añade latencia.
    - *Contras:* el lector ya ha visto la frase y el texto cambia al recargar. Además, si el extractor lee la versión cruda, puede guardar actos inventados con una cita válida.
    - *Por qué no:* rompe la regla de una sola versión del texto.
*   **Quitar solo la frase culpable y seguir.**
    - *Pros:* el pasaje queda más largo.
    - *Contras:* deja réplicas que responden a palabras borradas.
    - *Por qué no:* se corta desde la primera frase culpable hasta el final.
*   **Seguir generando con prefill tras el corte.**
    - *Pros:* el pasaje no queda corto.
    - *Contras:* el Narrador lleva el pensamiento siempre activo (`narrador.ts:218`), y `prefijoRespuesta` no está implementado.
    - *Por qué no:* no es viable hoy. Queda como plan B posible (ver Open Questions).
*   **Un detector que llama a un modelo.**
    - *Pros:* entiende formas raras.
    - *Contras:* añade latencia y coste a cada frase, y su criterio es de opinión.
    - *Por qué no:* se prefiere una función pura medida en un banco, como `validarHechos`.
*   **Un detector solo léxico, que no mira la entrada del jugador.**
    - *Pros:* es más sencillo.
    - *Contras:* da un falso positivo en cada turno, porque el Narrador tiene que contar lo que el jugador escribió.
    - *Por qué no:* la lista de permitidos sale de la entrada del jugador.

### Conocidos del protagonista (§11)

*   **Que el extractor proponga la presentación.**
    - *Pros:* ya lee la prosa recortada, así que ve si el nombre se dijo.
    - *Contras:* si el post-proceso falla, la presentación se pierde.
    - *Por qué no:* el autor eligió al Director. La comprobación en código contra la prosa cubre el riesgo de que proponga antes de que exista el texto.
*   **Detectarlo solo con patrones en código.**
    - *Pros:* gratis y determinista.
    - *Contras:* se le escapan formas como «todos la llaman X».
    - *Por qué no:* el autor eligió al Director. Los patrones siguen sirviendo de comprobación.
*   **Quitar los nombres de la biblia en cada presentación.**
    - *Pros:* el Narrador nunca ve un nombre que no debe usar.
    - *Contras:* rompe la caché del bloque estable.
    - *Por qué no:* el nombre se sustituye al montar el texto volátil, y la puerta vigila la prosa.

### La tirada (§12)

*   **1d20 lineal.**
    - *Pros:* es simple de leer.
    - *Contras:* los extremos salen tan a menudo como el centro, así que da resultados poco realistas: un experto falla tanto como acierta un novato.
    - *Por qué no:* el autor pidió algo consistente y realista, y la campana de 2d6 lo da.
*   **Una tabla de probabilidades por rangos.**
    - *Pros:* se ajusta fila a fila.
    - *Contras:* cuesta leerla y razonarla, y es una tabla más que mantener por mundo.
    - *Por qué no:* 2d6 con cuatro cortes da la misma forma con menos datos.
*   **Una dificultad libre que elige el Director.**
    - *Pros:* se adapta a cualquier escena.
    - *Contras:* devuelve el CUÁNTO al modelo.
    - *Por qué no:* va contra el primer principio del proyecto.
*   **Que el extractor encuentre el coste en la prosa.**
    - *Pros:* no hace falta un catálogo.
    - *Contras:* el coste no dura y no es fiable.
    - *Por qué no:* el coste lo escribe el motor.
*   **Un sistema de rol completo,** con árbol de habilidades, críticos y modificadores por equipo.
    - *Pros:* más profundidad.
    - *Contras:* es demasiado para un lector que juega 5-8 turnos al día.
    - *Por qué no:* los rangos de `economia.ts` bastan.

### Lo resuelto y los bucles (§14, §15)

*   **Un contador de bucles guardado aparte, fuera del rebobinado.**
    - *Pros:* es más rápido de leer.
    - *Contras:* repetiría la excepción de la deriva de urgencia (`postproceso.ts:395-397`), que ya rompe «rebobinar lo deshace todo».
    - *Por qué no:* se deriva de la rama.
*   **Tablas separadas para apodos, deudas, preguntas y bucles.**
    - *Pros:* cada cosa tiene su esquema.
    - *Contras:* forman una máquina de estados frágil.
    - *Por qué no:* se reutiliza `hilo`. La forma final se decide en E3.

### Cómo se entrega

*   **Las cuatro partes como una sola hipótesis.**
    - *Pros:* menos fases.
    - *Contras:* si la partida decepciona, no se sabe qué parte falló.
    - *Por qué no:* cada parte tiene su meta y su puerta de fase (F6 a F11).

## Detailed Implementation Plan

### Fases

Cada fase termina con `npm run typecheck` y `npx vitest run <las pruebas de la fase>`, y la siguiente no empieza sin pasar su puerta. Cada fase deja la rama lista para unirse a `master` y se valida con una partida real contra la API antes de unir. La numeración de los puntos sigue a la de E0-E1 (desde el 41).

- **F6, medir (sin API):** puntos 41 y 42.
  - **Puerta:** el informe de G7 sobre una copia de `datos/`, con las cinco cifras de partida: frases de apoderarse, nombres no presentados, tasa de fallos (hoy 0), turnos sin consecuencia y reaperturas. El banco de la puerta, con sus casos etiquetados a mano, queda listo.
  - Con esas cifras, el autor fija los umbrales marcados como *(propuesta)*.
  - Después, el autor juega unos turnos para ordenar las fases siguientes con datos de Umbral.
- **F7, conocidos del protagonista:** puntos 43 a 47.
  - **Puerta:** G8 en las pruebas, con 0 nombres no presentados en el contexto del Narrador, del extractor y de la API. Además, los casos «nombre» del conjunto reservado a 0 (`--reservados`, con gasto aprobado).
- **F8, la tirada:** puntos 48 a 52.
  - **Puerta:** una simulación pura de 10 000 tiradas por modificador que cuadra con la fórmula, y las pruebas de la semilla y del coste.
  - En la partida real: al menos un fallo con coste que sigue activo tres turnos después, y 0 cifras en el prompt del Narrador.
- **F9, la puerta de salida:** puntos 53 a 56.
  - **Puerta:** G9 en el banco de la puerta (precisión ≥95 %, recall ≥80 % *(propuesta)*), medido también sobre su conjunto reservado. R2 se conecta a la tabla de F7.
  - En la partida real: ningún pasaje recortado por debajo del mínimo sin quedar registrado.
- **F10, lo resuelto y los bucles:** puntos 57 a 60.
  - **Puerta:** el caso de Elena reproducido en una prueba (curar, avanzar 20 turnos e intentar reabrir: se rechaza) y el contador probado con rebobinado.
- **F11, el aviso de gasto (opcional):** puntos 61 y 62. Se comprueba en el móvil, a 375 px.
  - **Puerta:** el aviso sale una vez por día y una vez por mes, y no vuelve al rebobinar.
- **Cierre de E2:** la suite completa una vez (`npx vitest run`), la partida real larga del Verification Plan y el punto 63.

### Target Files to Create/Modify

**Medir (F6)**

#### 41. `packages/server/eval/medir-e2.ts` (Create)

*   **Fase**: F6.
*   **Type / Scope**: script sin API (`npm run medir:e2 -- <copia de datos>`).
*   **Proposed Changes**:
    - Recorre la prosa guardada de las ramas activas y cuenta cinco cosas:
      - frases con verbos de voluntad o de mente en segunda persona que no salen de la entrada del jugador (una versión simple de R1);
      - nombres de personajes que aparecen antes de su primera presentación aparente;
      - turnos sin cambios en `efecto_turno`, y la racha más larga;
      - hilos que vuelven a moverse después de un hecho que los resuelve;
      - acciones con verbo de tentativa («intento», «trato de», «ataco»), para estimar cuántas tiradas habría por turno.
    - Escribe un informe en Markdown en el scratchpad. No toca la copia de origen.

#### 42. `packages/server/eval/puerta/casos.ts` y `puerta/pasar.ts` (Create)

*   **Fase**: F6 (los casos) y F9 (la pasada).
*   **Type / Scope**: banco etiquetado de la puerta.
*   **Proposed Changes**:
    - Al menos 120 frases sacadas de la prosa real, cada una con la entrada del jugador de su turno y una etiqueta: `bloquear` o `permitir`, con el motivo. Cubren los ejemplos del autor (gestos pequeños permitidos, réplicas y actos prohibidos), el dativo involuntario, la percepción y el eco de lo que escribió el jugador.
    - Una cuarta parte de los casos va a un conjunto reservado, que solo se pasa al cerrar F9.
    - `pasar.ts` pasa `validarPasaje` por los casos y da la precisión, el recall y la lista de fallos, con el formato de `eval/informe.ts`.

**Conocidos del protagonista (F7)**

#### 43. `packages/server/src/db/schema.sql`, `db/migrate.ts` y `db/repos/presentacion.ts` (Modify / Create)

*   **Fase**: F7.
*   **Proposed Changes**:
    - Tabla `presentacion (historia_id, personaje_id, turno_id)`, con clave primaria `(historia_id, personaje_id)`.
    - El repo ofrece `presentadosEnRama` y `presentar`. `presentar` llama antes a `registrarCambio`.
    - `presentacion` entra en la lista blanca de `db/repos/efecto.ts`.
    - La migración incluye el relleno idempotente de §11.

#### 44. `packages/shared/src/types/mundo.ts`, `server/src/worlds/` y `worlds/*/personajes.json` (Modify)

*   **Fase**: F7.
*   **Proposed Changes**:
    - `fijos.epiteto: string` y `fijos.conocidoDesdeElInicio: boolean` (false por defecto).
    - El cargador compone un epíteto a partir de los rasgos cuando falta.
    - Epítetos escritos a mano para los personajes de los tres mundos, sin contradecir la biblia. En U.A. son neutros y no aluden al físico.

#### 45. `packages/shared/src/types/director.ts` y `engine/prompts/director.ts` (Modify)

*   **Fase**: F7.
*   **Proposed Changes**:
    - `DecisionDirector.presenta: string[]`, obligatorio, con `.default([])`.
    - El prompt explica cuándo proponer una presentación: el personaje va a decir su nombre, o alguien presente lo va a nombrar.
    - `sanearDecision` descarta los ids que no están presentes.

#### 46. `packages/server/src/engine/conocidos.ts` (Create)

*   **Fase**: F7.
*   **Proposed Changes**:
    - `nombreVisible(personaje, conocidos, presentaAhora)` devuelve el nombre o el epíteto.
    - `aplicarPresentaciones(db, turnoId, propuestas, prosaRecortada)` guarda una presentación solo si el nombre o un alias aparece en la prosa recortada. Si no aparece, deja una línea en el log.
    - Se llama después de `guardarTurno` en `turno.ts`.

#### 47. Las vías del nombre (Modify)

*   **Fase**: F7.
*   **Proposed Changes**: `nombreVisible` se usa en:
    - `engine/prompts/narrador.ts`: las siete vías de §11;
    - `engine/prompts/extractor.ts` y `engine/prompts/sugerencias.ts`;
    - `servicios/historia.ts`, `rutas.ts` (`/memoria` y el evento `decision`) y `web/src/componentes/PorQue.tsx`, que pinta lo que llega.
    - La regla 2 de `engine/memoria/validar-hechos.ts` deja de eximir a los presentes no presentados.
    - Pruebas: `tests/conocidos.test.ts`, con un recorrido por todas las vías buscando el nombre de un personaje no presentado, que tiene que dar 0.

**La tirada (F8)**

#### 48. `packages/shared/src/types/director.ts` y `engine/prompts/director.ts` (Modify)

*   **Fase**: F8.
*   **Proposed Changes**:
    - `DecisionDirector.intento`: obligatorio, nullable, con `{ clave, oposicion, factores[] }`. Los factores salen de la lista cerrada y llevan `a_favor` y `apoyo`.
    - El prompt explica cuándo hay una acción incierta y cómo se cita el apoyo de cada factor.
    - `sanearDecision` aplica las comprobaciones de §12.

#### 49. `packages/server/src/engine/tirada.ts` (Create)

*   **Fase**: F8.
*   **Proposed Changes**:
    - `resolverIntento(intento, fichas, mundo, semilla)`: pura. Calcula la dificultad, el modificador en pasos de banda de `letraDe`, los factores con su tope, 2d6 con los cortes de `mundo.json` y el margen determinista. Devuelve `{ resultado, coste | null, modificador, dados | null }`.
    - `semillaDe(turnoPadreId, clave, entrada)` con un hash estable y un generador pseudoaleatorio con semilla. No usa `Math.random`.
    - `textoDeResultado` pone el resultado en palabras para el Narrador, sin cifras.

#### 50. `packages/shared/src/types/mundo.ts` y `worlds/*/mundo.json` (Modify)

*   **Fase**: F8.
*   **Proposed Changes**:
    - `sistema.tirada`: los cortes, el margen, el tope de los factores y las clases de obstáculo.
    - `sistema.costes`: el catálogo de costes, cada uno con su tipo, su duración en turnos, su forma de recuperarse y las claves a las que resta.

#### 51. `db/schema.sql`, `db/repos/intento.ts` y `engine/turno.ts` (Modify / Create)

*   **Fase**: F8.
*   **Proposed Changes**:
    - Tabla `intento` (turno, clave, oposición, factores, resultado y dados) y tabla `efecto_activo` (tipo, desde, hasta y claves). Las dos entran en la lista blanca de rebobinado.
    - En `turno.ts`, `resolverIntento` va entre `resolverRitmo` (:175) y `montarContextoNarracion` (:187). `aplicarIntento` va después de `guardarTurno` (:279).
    - En `postproceso.ts`, el protagonista sale de los esfuerzos del extractor cuando hubo intento en el turno.

#### 52. `engine/registro-texto.ts`, `web/src/componentes/Registro.tsx` y pruebas (Modify / Create)

*   **Fase**: F8.
*   **Proposed Changes**:
    - Una línea de Registro por cada tirada.
    - `tests/tirada.test.ts`: la simulación de 10 000 tiradas por modificador, la semilla estable, el margen determinista, los factores sin apoyo descartados, el coste que dura y se rebobina, y que no viajan cifras al Narrador.

**La puerta de salida (F9)**

#### 53. `packages/server/src/engine/puerta/validar-pasaje.ts` (Create)

*   **Fase**: F9.
*   **Proposed Changes**:
    - `validarPasaje(frase, contexto)` devuelve `{ ok } | { ok: false, regla, motivo }`. Los detectores son enchufables: R1, R2, y R3 y R4 si las aprueba G7.
    - Las listas de verbos y lemas viven en `puerta/lexico.ts`. La división en frases reutiliza la de `validar-hechos.ts`, en la que el guion de diálogo no corta la frase.

#### 54. `packages/server/src/engine/turno.ts` y `engine/narrador.ts` (Modify)

*   **Fase**: F9.
*   **Proposed Changes**:
    - Un búfer de frases entre `narrar()` y el `yield` (:207-215).
    - Al primer rechazo, aborta el stream de `narrador.ts` con su `AbortController` y deja de emitir fragmentos.
    - `guardarTurno` recibe la prosa recortada.

#### 55. `db/schema.sql` y `db/repos/turno.ts` (Modify)

*   **Fase**: F9.
*   **Proposed Changes**:
    - Columna `turno.puerta` (jsonb, null por defecto) con la prosa cruda, la regla y el motivo.
    - Ninguna consulta hacia el lector la devuelve. Una prueba lo comprueba.

#### 56. `packages/server/tests/puerta.test.ts` (Create)

*   **Fase**: F9.
*   **Proposed Changes**:
    - Una prueba por cada regla, que falla si se quita la regla.
    - El corte deja una sola versión del texto en `turno.prosa`, en el extractor y en `ultimosTurnos`.
    - CUJ 1 de punta a punta, con el Narrador simulado.

**Lo resuelto y los bucles (F10)**

#### 57. `engine/prompts/extractor.ts` y `engine/postproceso.ts` (Modify)

*   **Fase**: F10.
*   **Proposed Changes**:
    - Cada hecho gana el campo obligatorio `supera` (null o un id).
    - El post-proceso comprueba que los dos hechos comparten entidad y que el antiguo sigue vivo, y entonces llama a `marcarSuperado` (`db/repos/memoria.ts:198`) con `registrarCambio`.

#### 58. `shared/src/types/director.ts`, `engine/director.ts` y `db/repos/hilo.ts` (Modify)

*   **Fase**: F10.
*   **Proposed Changes**:
    - `DecisionDirector.hiloQueSeCierra`: obligatorio y nullable.
    - `cerrarHilo` llama antes a `registrarCambio`.
    - `sanearDecision` rechaza las referencias a hilos cerrados, y también los cambios de estado contrarios que no traigan un hecho causal.
    - `cabecera.estado` se calcula a partir de los efectos cuando los hay.

#### 59. `packages/server/src/engine/precarga.ts` y `engine/prompts/director.ts` (Modify)

*   **Fase**: F10.
*   **Proposed Changes**:
    - `turnosSinConsecuencia(db, rama)` se deriva de `efecto_turno`.
    - La cifra llega al Director, que sí ve cifras. Por encima de N, el esquema exige mover un hilo o plantear un intento.

#### 60. `tests/resuelto.test.ts` y `tests/bucles.test.ts` (Create)

*   **Fase**: F10.
*   **Proposed Changes**:
    - El caso de Elena (CUJ 4).
    - Rebobinar deshace la superación y el cierre del hilo.
    - El contador sube y baja con el rebobinado, y entrenar con tiradas no cuenta como bucle.

**El aviso de gasto (F11)**

#### 61. `config.ts`, `db/schema.sql`, `engine/turno.ts` y `shared/src/types/api.ts` (Modify)

*   **Fase**: F11.
*   **Proposed Changes**:
    - Umbrales `AVISO_GASTO_DIA_USD` y `AVISO_GASTO_MES_USD`.
    - Tabla `aviso_gasto (periodo, clave)` fuera de la lista blanca de rebobinado.
    - El evento `listo` gana `aviso: { periodo, usd } | null`.

#### 62. `web/src/componentes/AvisoGasto.tsx` y `Lector.tsx` (Create / Modify)

*   **Fase**: F11.
*   **Proposed Changes**: un aviso en una esquina, que se cierra solo a los 8 segundos o al tocarlo y no bloquea la lectura. Se prueba en el navegador con un servidor propio y una clave temporal.

**Cierre**

#### 63. `CLAUDE.md` y `docs/DECISIONES-DE-LA-NOCHE.md` (Modify)

*   **Fase**: cierre.
*   **Proposed Changes**:
    - En CLAUDE.md, los principios nuevos: la puerta de salida y una sola versión del texto; el dado lo tira el código; nadie conoce un nombre no presentado.
    - En DECISIONES, una sección por fase con sus cifras.

### Verification Plan

*   **Compilation/Build:** `npm run typecheck` al final de cada fase.
*   **Unit Tests:** `npx vitest run <las pruebas de la fase>` en cada fase. En el cierre, una vez, la suite completa.
*   **Test Coverage Requirement:** cada regla de la puerta, cada comprobación de `sanearDecision` y cada escritura nueva con `registrarCambio` tienen una prueba que falla si se quitan.
*   **Bancos:**
    - F9: el banco de la puerta.
    - F7: `npm run eval:extractor -- --reservados`, que gasta API y necesita la aprobación del autor.
*   **E2E/Integration:**
    - **Procedimiento:** `curl http://localhost:8787/api/historias` antes de arrancar nada. Si el autor tiene un servidor en marcha, no se arranca otro. Copia de `datos/` en el scratchpad, servidor propio con clave temporal, y borrado de las partidas de prueba al terminar.
    - **Por fase,** una partida corta contra la API (6 a 10 turnos) que pase por su CUJ.
    - **En el cierre,** una partida de 30 turnos en Lumencia o en el tren que pase por los cinco CUJs. Después, `npm run coste` para el gasto por paso.
    - **Para el autor:** que juegue unos cuantos turnos él mismo, como pidió en el brainstorm.

## Open Questions

*   **Umbrales de los objetivos (G9, G10, G12).** Las cifras marcadas *(propuesta)* necesitan la confirmación del autor, y se fijan antes de F8 con los datos de G7.
*   **Regenerar un turno y la tirada.** Por defecto, regenerar con la misma acción no vuelve a tirar (la semilla sale del turno padre y de la acción), para que un fracaso no se borre gratis. Rebobinar y elegir otra acción sí tira de nuevo. Falta que el autor lo confirme.
*   **Plan B cuando la puerta corta muy pronto.** Si el pasaje queda por debajo de N palabras: dejarlo corto, o retener el primer párrafo y regenerar en silencio. Se decide con los datos de G7.
*   **La puerta va por frase** (§13). Es la decisión del borrador, porque añade menos latencia y corta menos texto que ir por párrafo. Falta que el autor la confirme.
*   **El fallo da experiencia.** El borrador propone que un fallo dé algo más de progreso que un éxito (§12). Falta que el autor lo confirme.
*   **La barra dentro de cada letra.** Con la curva actual de `subidaAtributo`, la barra casi no se mueve con valores altos: con talento 5, un esfuerzo sube +1 a 80 y +0 a 85. Hay que decidir si se cambia en F8, y una simulación pura lo mide sin opinión.
*   **Cuánto vale N en los bucles** (G12, *propuesta* 4). Se decide con los datos de G7.
*   **El relleno de presentaciones para las partidas existentes** (§11). Falta confirmar con el autor que basta con lo que ya se sabe: relación observada, `conocimiento > 0` o el nombre dicho en la prosa.
*   **Los hechos inventados en la prosa (fallos 6 y 7).** La puerta de G9 podría cubrirlos con dos reglas más (nada sobre el pasado del protagonista sin un hecho detrás; nada que contradiga los datos fijos o los anclados). Si entran en E2 o esperan depende del coste de los falsos positivos, que se mide en G7.
