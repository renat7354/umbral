# Umbral E2: tu personaje es tuyo y puede fallar

*   **Author:** Sergio Moreno
*   **Status:** Draft (revisión EGM: etapas 5 y 6 resueltas)
*   **Date:** 2026-11-21
*   **Predecesores:**
    - `docs/designs/umbral-e0-e1-medir-y-memoria.md`: E0 y E1, cerrados.
    - `concepts_brief.md`: la lluvia de ideas de E2.
    - `docs/brainstorm/referencia-ooc.md`: lo que gustó y lo que falló en las partidas del autor en OOC (ooc.ai) y en c.ai (character.ai).

Este documento sigue la numeración del de E0-E1: secciones desde la §10, objetivos desde G7, fases desde F6 y puntos del plan detallado desde el 41.

--------------------------------------------------------------------------------

## Overview

Umbral es una novela interactiva en español para un solo lector, el autor. Se juega sobre todo en el móvil: de 5 a 8 turnos en un día normal, a unos 10 céntimos por turno. Eso son entre 15 y 24 USD al mes, por debajo del presupuesto de 50, así que en E2 el coste no manda: manda la calidad.

E0 midió el coste. E1 dejó una memoria fiel: un validador de hechos con cita literal, datos fijos de los personajes y la guardia de menores en código.

E2 ataca lo que más decepcionó al autor en sus 14 partidas de OOC y sus 6 de c.ai, y conserva lo que le gustó. Tiene cuatro partes:

1. **El código protege al protagonista.** La prosa no decide lo que dice ni lo que hace el personaje del jugador, y nadie sabe lo que el protagonista no ha visto, nombres no presentados incluidos.
2. **El código decide si una acción sale bien o mal**, con un dado ajustado al atributo y a la dificultad, factores tácticos y costes que duran.
3. **Lo resuelto no se reabre y la historia no se atasca.** Un hecho superado queda superado, un estado curado no vuelve sin causa, un hilo cerrado no se reabre, y varios turnos seguidos sin avance obligan a que pase algo en el mundo.
4. **Un aviso de gasto**, diario y mensual, que avisa y deja seguir.

Antes de construir, E2 mide en las partidas de Umbral cuánto ocurre cada fallo, porque las frecuencias que se conocen son las de OOC y c.ai.

### Cómo funciona hoy un turno

Cada turno pasa por estas piezas, en este orden (todas en `packages/server/src/engine/`):

1. **Precarga** (`precarga.ts`): reúne lo que hace falta del turno. Son la escena, los presentes, los hechos recuperados de la memoria y los hilos.
2. **Director** (`director.ts`): un modelo que devuelve un JSON validado con Zod. Decide quién está en escena, qué pasa, qué hilo empuja y qué personajes salen. Ve cifras (relaciones, atributos), pero no escribe prosa.
3. **`sanearDecision`**: el código descarta de esa decisión lo imposible, por ejemplo un personaje que no está o un hilo que no existe.
4. **Narrador** (`narrador.ts`): otro modelo, que escribe la prosa en segunda persona y en streaming. Nunca ve cifras: le llegan en palabras. Su prompt tiene dos partes:
   - un **bloque estable**, cacheado, con la **biblia** del mundo (`worlds/<mundo>/biblia.md`) y las reglas;
   - una **parte volátil**, que cambia en cada turno, con la escena, los presentes y los últimos turnos.
5. **`guardarTurno`**: guarda la prosa en la tabla `turno`.
6. **Post-proceso** (`postproceso.ts`): una serie de pasadas que, si fallan, no invalidan el turno.
   - El **extractor**, un modelo, lee la prosa y propone hechos con su cita literal. `validarHechos` los comprueba antes de guardarlos.
   - El mismo extractor propone el **estado de cada ficha** («herida», «agotada»…) como texto libre, y los **esfuerzos** de cada personaje, que suben sus atributos.
   - Después vienen las sugerencias para el siguiente turno, los ecos y el registro.

**Historias, ramas y rebobinado.** Una historia es un árbol de turnos, y la rama activa es el camino que se está leyendo. Rebobinar vuelve a un turno anterior y deshace todo lo que pasó después.

Para que eso funcione, cada escritura dentro de un turno llama antes a `registrarCambio(db, turnoId, tabla, claves)`, que guarda el valor anterior de la fila en `efecto_turno`. Rebobinar recorre esos registros hacia atrás y restaura los valores. Solo se pueden registrar las tablas de la lista blanca de `db/repos/efecto.ts` (`CLAVES_POR_TABLA`).

La única excepción conocida es la deriva de urgencia de los hilos (`postproceso.ts:395-397`), que no se deshace.

**Atributos y rangos.** Cada atributo de una ficha es un valor de 0 a 100. `letraDe` lo traduce a una letra según las bandas del mundo (de F, la peor, a S o SS, la mejor), y cada letra se parte en tres tercios: «-», sin signo y «+». Así, 22 puede ser «E-».

Cuando el extractor nombra un esfuerzo, `subidaAtributo(talento, valor)` calcula cuánto sube el valor. Sube menos cuanto más alto es el valor y más cuanto más talento tiene el personaje.

**Mundos.** Hay tres:
- *El último tren*;
- *La séptima invocación*, un isekai;
- U.A. (`ua-el-asiento-vacio`), donde los estudiantes son menores.

### Glosario

*   **Apoderarse del protagonista:** que la prosa decida cómo responde de palabra o haga una acción por él. Se admiten, aunque conviene evitarlas, las reacciones o los gestos pequeños coherentes con el personaje («se te escapa una risa», «te tiemblan las manos»). *(Definición del autor, 2026-11-20.)*
*   **Presentado:** un personaje queda presentado para el protagonista cuando dice su nombre delante de él, o cuando otro lo dice refiriéndose a él. Hasta entonces, el protagonista solo lo conoce por un epíteto («el hombre del jubón verde»). *(Definición del autor.)*
*   **Conocidos:** los personajes presentados al protagonista en la rama activa.
*   **Tirada:** la resolución en código de una acción con resultado incierto que declara el jugador. Usa 2d6 ajustados por la diferencia entre el atributo y la dificultad y por los factores tácticos, y es determinista cuando la diferencia es grande. *(Decisión del autor.)*
*   **Factor táctico:** una ventaja o desventaja de una lista cerrada (preparación, debilidad conocida, fortaleza anulada, posición o terreno, sorpresa, número). Tiene que apoyarse en un hecho guardado o en una cita de lo que escribió el jugador.
*   **Efecto:** un estado con tipo de un personaje que se abre y se resuelve: enfermo, herido, cansado, desaparecido, maldito… Nace de una tirada (como coste) o de la historia (lo propone el extractor con su cita). Un efecto resuelto no se reabre sin causa.
*   **Puerta de salida:** el punto entre el Narrador y el móvil donde el código comprueba cada frase antes de enseñarla.
*   **Puerta de entrada:** el punto donde se monta cada mensaje hacia un modelo o hacia el jugador, y donde se sustituyen los nombres de los no presentados.
*   **Señal de avance:** un cambio que hace avanzar la historia, de esta lista: un hilo que se mueve o se cierra, una tirada, un efecto que nace o se resuelve, un cambio de relación grave, una escena nueva o una presentación.
*   **Bucle:** una racha de más de `N_bucle` turnos seguidos sin ninguna señal de avance.
*   **Regla 2 del validador** (`engine/memoria/validar-hechos.ts`): un hecho solo puede nombrar a personajes que aparecen en su cita. Exime al protagonista, a los presentes en escena y a los nombres del contexto del diálogo.
*   **Rescate de citas:** el validador acepta una cita que casi coincide con el texto (cambios de puntuación o de mayúsculas) y la sustituye por la frase literal.
*   **Conjunto reservado:** casos del banco del extractor que no se usan para ajustar los prompts y solo se pasan al cerrar una etapa. Los casos «nombre» comprueban que el extractor no nombra a quien el protagonista no conoce.
*   **Criterio de paso:** lo que una fase tiene que cumplir antes de unirse a `master`. No hay que confundirlo con la puerta de salida.

## The Problem

En las 14 partidas de OOC y las 6 de c.ai que leyeron los agentes se repiten siete decepciones. Las cuatro primeras son las más frecuentes:

1. **Se apodera del protagonista.** Pasa más de 10 veces en cada partida larga: le escribe discursos, decide qué compra o qué bebe, resuelve horas de práctica por él y salta el tiempo sin preguntar.
   - En Psychic Academy NOVA, el autor pegó 19 veces «Never describe the Renat actions, dialogues, or feelings predictively», y la propia app inyecta una nota parecida tras cada respuesta. Aun así se incumplía: **pedirlo en el prompt no basta.**
2. **Todo sale irrealmente bien.** En unos 60 turnos de Lumencia Academy no hay ni un fracaso del protagonista: todo es «prodigio» y la afinidad solo sube.
3. **Sabe lo que no se ha presentado.** La narración nombra a personajes antes de que se presenten, y otros saben cosas privadas sin haber tenido testigo.
   - Umbral tiene el mismo fallo: el conjunto reservado de E1 guardó 5 invenciones de este tipo, como «Orso» para un revisor que aún no se había presentado.
4. **Olvida lo resuelto.** En NOVA, la profesora Elena se cura en el turno 73-75 y vuelve a estar enferma en el 98, porque el resumen que escribió el modelo la dejó como pendiente.
5. **La historia no avanza.** Hay ganchos que nunca se retoman, la misma escena se repite y cada turno acaba con «¿qué quieres hacer?». El autor abandonó las partidas cortas tras 5 a 9 turnos sin consecuencias.
6. **Inventa hechos y los da por ciertos** en la prosa: colores, aulas, fechas y cifras que cambian.
7. **Inventa hechos del protagonista:** promesas o conversaciones de «ayer» que nunca ocurrieron.

**Dónde está Umbral hoy:**
*   **El fallo 1** solo lo frena el prompt del Narrador. Además, la prosa sale al móvil fragmento a fragmento según llega (`engine/turno.ts:207-215`): un recorte posterior llegaría cuando el lector ya ha leído la frase.
*   **El fallo 2** no lo frena nada. El Narrador decide al escribir si una acción sale bien, y después el extractor sube el atributo leyendo la prosa. Los rangos existen, pero no hay tirada.
*   **El fallo 3:** no existe el estado de «presentado». El nombre de cada personaje llega por muchos sitios:
    - al Narrador, por campos con id (cabeceras, salidas, reacciones, relaciones, «Ha oído», hechos) y por texto libre (la biblia, los expedientes, los hilos, las naturalezas de los vínculos y los motivos que escribe el Director);
    - al extractor, como `[id] nombre`;
    - al jugador, por la API y por la pantalla del «por qué» (`PorQue.tsx`).
*   **El fallo 4** solo parece cubierto:
    - `marcarSuperado` existe pero nadie la llama, ningún código cierra un hilo y `superado_por` vale siempre null.
    - El caso de Elena ni siquiera es un hilo: es el estado de su ficha, un texto libre que el extractor reescribe en cada turno.
*   **Los fallos 5, 6 y 7:** hay mitigaciones parciales (hilos con urgencia, presión de escena y el validador de E1 para la memoria), pero nada frena la prosa ni mide los turnos sin avance.

**La solución propuesta:** que los modelos solo describan y el código sea dueño de cada frontera.
- El código calcula el resultado de las acciones, los nombres que conoce el protagonista y lo que ya está resuelto.
- El código comprueba cada frase antes de que llegue al móvil.
- El texto que se enseña es el mismo que se guarda, el que se extrae y el que vuelve al siguiente prompt.

## Goals

Cada objetivo trae su forma de comprobarlo. Los umbrales marcados *(propuesta)* están pendientes de que el autor los confirme (ver Open Questions).

*   **G7. Antes de construir, medir en Umbral.**
    - Sin llamar a la API y sobre copias de las partidas guardadas, se miden cuatro cosas:
      1. cuántas frases deciden palabras o actos del protagonista que el jugador no escribió, con una versión simple de R1, y sus falsos positivos, revisados a mano en una muestra;
      2. cuántos nombres aparecen antes de su primera presentación;
      3. las rachas de turnos sin señales de avance;
      4. cuántas entradas del jugador tienen un verbo de tentativa («intento», «trato de», «ataco»), para estimar cuántas tiradas habrá.
    - Después, el autor juega una sesión corta.
    - *Se comprueba* con un informe en `docs/DECISIONES-DE-LA-NOCHE.md` antes de empezar F7.
*   **G8. Nadie sabe un nombre que el protagonista no ha oído.**
    - Hasta que un personaje queda presentado, la prosa, las sugerencias, la API y todo lo que leen los modelos lo nombran por su epíteto.
    - Los hechos se guardan con el nombre canónico y se sustituyen al salir.
    - *Se comprueba* con 0 nombres no presentados en la prosa mostrada, en los mensajes que montan los modelos, en las sugerencias y en las respuestas de la API, y con 0 inventados guardados en los casos «nombre» del conjunto reservado de E1.
*   **G9. La prosa no decide por el protagonista.**
    - Cada frase pasa por la puerta de salida antes de llegar al móvil. Si decide las palabras o los actos del protagonista más allá de lo que escribió el jugador y del resultado de su tirada, el pasaje termina antes de esa frase.
    - Lo que se enseña, lo que se guarda, lo que lee el extractor y lo que vuelve al siguiente prompt es el mismo texto recortado.
    - *Se comprueba* en un banco de frases de Umbral etiquetadas a mano, con precisión ≥ 95 % y recall ≥ 80 % *(propuesta)*. En la partida real se miden además el porcentaje de pasajes recortados y el de pasajes que quedan por debajo de `M_palabras`.
*   **G10. Las acciones pueden fallar, y fallar cuesta.**
    - Una acción con resultado incierto que declara el jugador se resuelve en código: 2d6 ajustados por la diferencia de bandas entre el atributo y la dificultad, que sale de los datos, y por los factores tácticos. Cuando la diferencia es grande, el resultado es determinista.
    - Hay tres resultados: éxito, éxito con coste y fallo con coste. El coste dura hasta que se recupera y resta en las tiradas siguientes.
    - El Narrador recibe el resultado en palabras, nunca en cifras.
    - *Se comprueba* con tres medidas:
      - la tasa de cada resultado por modificador frente a la de la fórmula (diferencia ≤ 10 puntos *(propuesta)*), separada por tipo de apoyo de los factores;
      - el porcentaje de costes que siguen activos K turnos después;
      - 0 cifras en el contexto que recibe el Narrador.
*   **G11. Lo resuelto no se reabre.**
    - Un hecho que supera a otro lo marca como superado en código, y un hilo se cierra con la cita del hecho que lo resuelve.
    - Los estados que se resuelven son efectos con tipo. El código rechaza reabrir un efecto resuelto, o un hilo cerrado, sin un hecho nuevo, con cita, que lo cause.
    - *Se comprueba* con 0 hilos que pasan de cerrado a abierto, 0 efectos resueltos que vuelven sin causa, y una prueba que reproduce el caso de Elena por la vía del extractor.
*   **G12. La historia no se atasca.**
    - El motor cuenta los turnos sin señales de avance de la rama activa y se los pasa al Director. Por encima de `N_bucle`, el Director tiene que romper el bucle con presión del mundo, nunca con una acción del protagonista.
    - *Se comprueba* con una racha máxima ≤ `N_bucle` en la partida real del cierre (`N_bucle` = 4 *(propuesta)*), y con la revisión a mano de que cada ruptura cambió algo.
*   **G13. El lector sabe lo que gasta.**
    - Un aviso pequeño en una esquina del lector cuando el gasto del día o del mes pasa de un umbral. Avisa una vez por umbral y deja seguir.
    - Los turnos cortados por la puerta cuentan con su salida estimada.
    - *Se comprueba* con una prueba que dispara cada umbral una sola vez, y con el aviso visto en el móvil a 375 px.

## Non-Goals

*   **Bajar el coste.** El antiguo «E2 = bajar el coste» del diseño de E0-E1 queda aparcado por decisión del autor, porque el gasto real está por debajo del presupuesto.
    - No se pasan el Director, el Narrador ni el extractor a modelos más baratos.
    - La caché de la parte volátil espera a que `npm run coste` muestre que hace falta, y a que se midan antes los intervalos entre turnos. Con 5 minutos de vida de caché y pausas largas al leer en el móvil, podría costar más de lo que ahorra.
    - El aviso de G13 sustituye al tope diario de E0-E1.
*   **Personajes vivos, que pasan a E3:** los apodos y chistes que vuelven, las promesas como deudas, siempre una pregunta abierta, el cambio de un personaje con un testigo que lo comenta, los pactos con reglas escritas y el contrapeso que no cede.
    - La definición de «cambio» del autor (según la personalidad, por sucesos graves y por tiempo compartido) se recoge aquí para que E3 parta de ella.
*   **El filtro de prosa de menores**, que sigue en E3. La puerta de salida de G9 deja el enchufe preparado.
*   **Tiradas de los personajes entre sí.** En E2 solo tira el protagonista.
*   **Tiradas sobre habilidades.** En E2 la clave de una tirada es siempre un eje. Las habilidades son texto libre por personaje y se comparan más adelante.
*   **Un cuarto resultado, «fallo que hace avanzar».** Vuelve en E3, cuando existan deudas y promesas que lo sostengan.
*   **Cambiar la curva de `subidaAtributo`.** Con la curva actual, la barra casi no se mueve con valores altos (con talento 5, un esfuerzo sube +1 a 80 y +0 a 85), pero cambiarla no es necesario para que fallar cueste.
*   **Una interfaz nueva de rangos con barras.** Basta con una línea en Registro.
*   **Un sistema de rol completo:** árbol de habilidades, críticos y modificadores por equipo.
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
*   **When**: el revisor pide el billete al protagonista.
*   **Then**:
    - Todo lo que llega al Narrador, incluidos los motivos que escribió el Director, dice «el revisor del chaleco gris». La biblia lo nombra por su papel. Si aun así la prosa dice «Orso», la puerta corta.
    - El extractor también lee «el revisor del chaleco gris». El hecho se guarda con el nombre canónico, y en la pantalla del «por qué» el jugador ve «El revisor pidió el billete».
    - En un turno posterior, el Director propone presentarlo y alguien le dice «Gracias, Orso». La puerta ve que el nombre llega en una réplica dirigida a él y lo deja pasar, y el personaje queda presentado desde ese turno. Rebobinar ese turno deshace la presentación.

### CUJ 3: Fallar cuesta, y un buen plan cambia las cosas

*   **Given**: el protagonista, con Cuerpo en E-, quiere derribar a un guardia veterano con Cuerpo D+ en sus datos fijos. Entre E- y D+ hay cinco pasos de banda (E-, E, E+, D-, D, D+).
*   **When**: en una rama lo intenta de frente. En otra, el jugador escribe «le echo arena a los ojos y le barro la pierna mala», y ya hay un hecho guardado de que el guardia cojea.
*   **Then**:
    - **De frente:** el modificador es -5, así que el resultado es fallo con coste, sin tirar. El código elige el coste por la clave física: una herida leve que dura varios turnos y resta -1 en las tiradas de Cuerpo. El Narrador lo cuenta en palabras, sin cifras.
    - **Con el plan:**
      - El Director nombra «debilidad conocida», apoyada en el hecho de la cojera, y «sorpresa», apoyada en la cita «le echo arena a los ojos».
      - La debilidad apoyada en un hecho acota la ventaja de base del guardia a -2, y la sorpresa suma +1, así que el modificador final es -1.
      - El código tira 2d6-1: hay un 42 % de salir adelante (8 % de éxito y 33 % de éxito con coste) y un 58 % de fallo con coste. Si además el jugador aprovecha el terreno, el modificador queda en 0 y la probabilidad de salir adelante sube al 58 %.
    - La prosa puede contar que lanzas la arena, porque es el acto que declaró el jugador, aunque use otro verbo.
    - Regenerar el turno reutiliza la tirada ya resuelta: solo cambia la prosa.

### CUJ 4: Lo resuelto se queda resuelto

*   **Given**: la profesora está enferma. Hay un efecto `enfermo` abierto sobre ella, con su cita, y un hilo abierto. Cinco turnos después, el protagonista la cura y la prosa lo muestra.
*   **When**:
    - El extractor resuelve el efecto `enfermo`, con la cita de la cura, y propone el hecho «La profesora está curada», que supera al hecho de la enfermedad.
    - El Director cierra el hilo citando ese hecho.
    - Veinte turnos después, el extractor vuelve a proponer `enfermo` para ella, sin que la prosa cuente nada que lo cause.
*   **Then**:
    - El efecto queda resuelto, el hecho antiguo queda superado y el hilo, cerrado. Su ficha dice lo que dicen sus efectos activos. Rebobinar deshace los tres cambios.
    - El post-proceso rechaza el nuevo `enfermo`, porque falta un hecho causal con cita, y deja una línea en el log. La ficha sigue diciendo que está sana. La enfermedad solo puede volver con un hecho nuevo, con cita, que la cause.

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
precarga ──► (§15) contador de turnos sin señales de avance
     │
     ▼
Director (JSON) ── propone: intento + factores (§12), presenta (§11), cierra hilo (§14)
     │
     ▼
sanearDecision ── descarta claves, oponentes y factores sin apoyo, e hilos cerrados
     │
     ▼
resolverIntento (§12, puro) ── o reutiliza la tirada ya resuelta al regenerar
     │
     ▼
puerta de entrada (§11) ── sustituye los nombres de los no presentados en el mensaje volátil
     │
     ▼
Narrador (stream) ──► puerta de salida (§13), frase a frase ──► lector
     │                     corta el pasaje en la primera frase prohibida
     │                     confirma las presentaciones en las réplicas
     ▼
guardarTurno (texto recortado; la prosa cruda y el corte, aparte)
     │── aplicarIntento (coste, §12) ── aplicarPresentaciones (§11)
     ▼
post-proceso (el extractor lee el texto recortado, a través de la puerta de entrada:
              hechos que superan, efectos que se abren o se resuelven, §14) ── aviso de gasto (§16)
```

### §11. Conocidos del protagonista (F7)

**Datos:**
*   **Columna `presentado_en_turno`** en `personaje_estado` (null o el id de un turno). `personaje_estado` ya es por partida y por personaje y ya está en `CLAVES_POR_TABLA`, así que rebobinar deshace la presentación sin ninguna tabla nueva.
*   **Epíteto por personaje,** fijo en los datos del mundo: `fijos.epiteto` en `personajes.json` («el revisor del chaleco gris»). Se escribe a mano para los personajes de los tres mundos, sin contradecir la biblia; en U.A., neutro y sin aludir al físico.
    - Los personajes cuyo nombre ya es un título o un papel («El Afinador», «el señor Pell») usan ese título como epíteto, y su nombre propio, si lo tienen, se reserva.
*   **Nombres que son palabras comunes:** `fijos.nombreEsPalabra` («Mira» es también un imperativo). Para estos personajes, R2 y la puerta de entrada solo reconocen el nombre completo o el nombre con mayúscula fuera del inicio de frase.
*   **Presentados desde el inicio:** los personajes que el protagonista ya conoce por la premisa del mundo (`fijos.conocidoDesdeElInicio`, false por defecto).

**Quién propone la presentación** (decisión del autor, 2026-11-21): el Director, con un campo obligatorio `presenta` en `DecisionDirector`. Es un array de ids de presentes, con `.default([])`, y no cuesta ninguna llamada más.
- En ese turno, el Narrador recibe el nombre de esos personajes con la instrucción de que lo diga el propio personaje o alguien que se dirige a él.
- **La puerta de salida confirma la presentación en el stream.** Para un id de `presenta`, la primera aparición del nombre tiene que ir dentro de una réplica del propio personaje o de alguien que le habla («Gracias, Orso»). Esa frase pasa, y desde ella el nombre queda libre en el resto del pasaje. Si el nombre aparece antes fuera de una réplica, R2 corta.
- Tras `guardarTurno`, `aplicarPresentaciones` guarda las presentaciones que confirmó la puerta, con `registrarCambio`. Una propuesta que no llegó a confirmarse se descarta y deja una línea en el log.

**La puerta de entrada.** Una sola función, `velarNombres(texto, conocidos)`, en la frontera donde se monta cada mensaje: la parte volátil del Narrador, el mensaje del extractor, las sugerencias y cada respuesta de la API (`servicios/historia.ts`, `/api/historias/:id/memoria` y el evento `decision`).
- Sustituye por texto el nombre y los alias de cada personaje no presentado, con sus formas, por su epíteto.
- Cubre también el texto libre: los expedientes, los hilos, las naturalezas de los vínculos y lo que escribe el Director (`motivo`, `motivoDiegetico`, `salen[].motivo`, `hiloQueAvanza.paso`).
- Así se sustituye en un solo sitio, en vez de en cada campo.

**La biblia, neutra.** El bloque estable no puede cambiar con cada presentación sin romper la caché. Por eso la biblia de cada mundo se reescribe una vez, en F7, para nombrar a los personajes por su papel o su epíteto. Los nombres de los presentados viajan en la parte volátil.

**Los hechos,** con su nombre. El extractor lee el texto ya velado, pero el código guarda en cada hecho el nombre canónico de las entidades, que ya existen como `entidades`. Así, cuando un personaje queda presentado, la memoria no se queda con el epíteto. Al salir, el hecho pasa por la puerta de entrada.

**El validador de hechos.** La regla 2 acepta el epíteto como alias de un presente no presentado.

**Partidas existentes:** al arrancar, un relleno idempotente marca como presentados a los personajes que tengan una relación observada, `conocimiento > 0`, o cuyo nombre ya haya salido en la prosa mostrada de la rama.

### §12. La tirada (F8)

**Lo que propone el Director.** Un campo obligatorio y nullable en `DecisionDirector`, `intento`. Vale null si el jugador no ha declarado ninguna acción incierta. Si la hay, es `{ clave, oposicion, acto, factores[] }`:
- `clave`: un eje del sistema del mundo (enum cerrado).
- `oposicion`: el id de un personaje presente, o una clase de obstáculo del mundo (`facil`, `normal`, `dificil`, `extremo`, definidas en `mundo.json`).
- `acto`: la cita de la entrada del jugador que declara la acción.
- `factores`: de la lista cerrada. Cada uno lleva `a_favor` y `apoyo`, que es el id de un hecho o una cita de la entrada del jugador.

**Lo que comprueba el código** en `sanearDecision`:
- que la clave existe en el sistema;
- que el oponente está presente;
- que el `acto` está en la entrada del jugador;
- que cada factor tiene un apoyo real: el hecho está guardado y vivo, o la cita está en la entrada del jugador. Un factor sin apoyo se descarta y deja una línea en el log.

**Lo que calcula el código** en `resolverIntento`, una función pura.

1. **La dificultad** sale de los datos, nunca de un modelo:
   - de la banda fija del oponente en esa clave (`fijos.bandas`, escrita a mano en `personajes.json`);
   - o, si el oponente no tiene banda fija, de la clase de obstáculo.

   La ficha que genera un modelo en el post-proceso (`asegurarFicha`) no cuenta como dato fijo.
2. **La diferencia de base** se mide en pasos de banda de `letraDe`, cada tercio de letra un paso: E- contra E es -1, y E- contra D+ es -5.
3. **La táctica que anula** (decisión del autor, 2026-11-21). Si «fortaleza anulada» o «debilidad conocida» se apoyan en un hecho guardado y vivo, la ventaja de base del oponente se acota a -2 como mucho. Así se cumple la regla del autor: si a alguien muy fuerte se le restringen las fortalezas hasta que su derrota es evidente, la derrota ocurre.
4. **Los demás factores** suman ±1 cada uno, con un tope de ±3 en total. Los efectos activos del protagonista que tocan esa clave restan -1 cada uno, fuera de ese tope.
5. **El dado: 2d6 en campana** (decisión del autor, 2026-11-21, con la recomendación de que sea «relativamente consistente y de una impresión realista»). Con el modificador final:
   - **Los cortes** *(propuesta)* dan tres resultados (decisión del autor, 2026-11-21):

     | Resultado | 2d6 + modificador | Con modificador 0 |
     |---|---|---|
     | Éxito | 10 o más | 17 % |
     | Éxito con coste | 7 a 9 | 42 % |
     | Fallo con coste | 6 o menos | 42 % |

   - **Sin tirar:** con +5 o más, éxito; con -5 o menos, fallo con coste. Así, una diferencia grande es determinista.
   - Los cortes, el margen y los topes viven en `mundo.json`, para ajustarlos por mundo.
6. **La semilla** es `hash(turno padre + clave + entrada normalizada)`, y decide los dados la primera vez.
7. **Al regenerar,** el motor busca un intento ya resuelto con el mismo turno padre y la misma entrada normalizada, y lo reutiliza entero (clave, factores y resultado), aunque el Director proponga otros. Un fallo no se borra regenerando. Rebobinar y escribir otra acción sí tira de nuevo.

**El coste lo elige el código según la clave,** sin catálogo aparte:
- **Claves físicas:** un efecto `herido` o `cansado` (§14), con su duración en turnos, que resta en las tiradas de esa clave.
- **Claves sociales:** un cambio de relación grave con el oponente, con `cambioRelacion`.
- **Claves de sigilo o engaño:** un rumor, con la tabla `eco` y su pasada.
- **Un objeto perdido,** cuando el `acto` usaba un objeto del protagonista, con `aplicarObjetos`.

Lo escribe el motor en `aplicarIntento`, después de `guardarTurno`, con `registrarCambio`. Los hechos de coste se guardan con `cita` null y quedan exentos del validador, como los objetos.

**La progresión.** Para el protagonista, la tirada sustituye al esfuerzo del extractor, para no contar dos veces la subida: `subidaAtributo` se aplica una vez por tirada. Un fallo da algo más de progreso que un éxito *(propuesta)*.

**El Narrador** recibe el resultado en palabras («fallas: el guardia te esquiva y te deja un corte en el antebrazo»), con el patrón de `registro-texto.ts`. Puede recibir cuentas de la historia que el código conoce («el tercer intento»), pero nunca los números de la tirada.

**El jugador** ve en la pestaña Registro una línea con la letra, la dificultad en palabras y el resultado.

### §13. La puerta de salida (F9)

**Dónde va:** entre `narrar()` y el `yield` de `turno.ts:207-215`. Retiene el texto hasta el final de cada frase, la comprueba y solo entonces la suelta. Añade la latencia de una frase y no cuesta API.

**Qué comprueba.** `validarPasaje` es una función pura, en el estilo de `validarHechos`. Recibe la frase y un estado pequeño del turno: las presentaciones ya confirmadas. Sus detectores son un array, así que añadir otro es añadir un elemento.

*   **R1, el protagonista.**
    - **Bloquea:**
      - una réplica atribuida a «tú»;
      - los verbos de voluntad en segunda persona (dices, respondes, aceptas, compras, bebes, prometes…);
      - los de mente («decides», «piensas que», «sabes que»…).
    - **Permite:**
      - el cuerpo involuntario en dativo («se te escapa», «te tiembla»);
      - la percepción (ves, oyes, notas).
    - **Permite lo que escribió el jugador.** Un verbo bloqueado pasa si su lema está en la entrada del jugador. Una réplica pasa si casi coincide con lo que escribió, con el rescate de citas.
    - **Permite el acto de la tirada.** Una frase en segunda persona que comparte con el `acto` de la tirada una palabra de contenido («arena», «pierna») pasa aunque el verbo sea otro: «lanzas la arena» por «le echo arena». Es el contrato «acto declarado + resultado» que define F8 y del que depende F9. El banco lleva casos con sinónimos.
*   **R2, los nombres.** Bloquea el nombre o un alias de un personaje no presentado, con las reglas de `fijos.nombreEsPalabra`. Para los ids de `presenta`, se aplica la confirmación en réplica de §11.
*   **R3 y R4** (hechos del pasado del protagonista sin respaldo, y contradicciones con los datos fijos o anclados) no se escriben en E2 salvo que G7 lo apruebe (ver Open Questions).

**Qué hace al encontrar una frase prohibida:**
- Aborta la generación y termina el pasaje antes de esa frase. No reescribe nada ni se salta la frase, para que no queden réplicas que contestan a palabras borradas.
- Hoy el stream no se puede cancelar: no existe ningún `AbortController` en `packages/server/src`. F9 construye la cancelación en `llm/anthropic.ts`.
- La llamada se registra en `llamada_modelo` con `ok = false` (uso parcial). La salida se estima a partir de los caracteres ya recibidos y la fila se marca como `estimado`, para que el aviso de gasto la cuente.

**Una sola versión del texto.** Lo que se enseña es lo que se guarda en `turno.prosa`, lo que lee el extractor y lo que vuelve a `ultimosTurnos`. La prosa cruda y el motivo del corte van en una columna aparte, `turno.puerta`, que no viaja al jugador.

**El enchufe de E3:** el filtro de prosa de menores será otro elemento del array de detectores.

### §14. Lo resuelto no se reabre (F10)

*   **Superar hechos en código.**
    - El extractor gana un campo obligatorio por hecho, `supera`: null, o el id del hecho vivo que este sustituye.
    - El código comprueba que los dos hechos comparten entidad y que el antiguo sigue vivo, y después llama a `marcarSuperado` con `registrarCambio`.
*   **Los estados, como efectos** (decisión del autor, 2026-11-21).
    - **La tabla `efecto`** guarda el id, la historia, la entidad, el tipo, el turno en que nace, el turno en que se resuelve (null mientras dura), la duración en turnos (null si no caduca sola), la cita y las claves a las que resta. Entra en `CLAVES_POR_TABLA`.
    - **Los tipos** salen de un catálogo cerrado por mundo en `mundo.json`: enfermo, herido, cansado, desaparecido, maldito…
    - **El extractor** gana un campo obligatorio, `efectos` (`.default([])`). Cada elemento es `{ accion: 'abre' | 'resuelve', entidad, tipo, cita }`, y la cita pasa por `validarHechos`. Las tiradas abren efectos con `aplicarIntento`.
    - **El código, en el post-proceso,** rechaza que se abra un efecto de un tipo que ya se resolvió sobre la misma entidad, salvo que el mismo turno traiga un hecho nuevo, con cita, que lo cause. Por ejemplo: «la fiebre vuelve después de beber del pozo».
    - **`cabecera.estado`** deja de ser texto libre que escribe el extractor: se calcula a partir de los efectos activos. En las partidas existentes, el texto actual se conserva, marcado «sin verificar», hasta que la entidad tenga su primer efecto.
*   **Cerrar hilos.** El Director gana `hiloQueSeCierra`: null, o `{ hiloId, hechoId }`. El hilo se cierra citando el hecho que lo resuelve, que tiene que existir y estar vivo. `cerrarHilo` llama antes a `registrarCambio`.
*   **No reabrir hilos.** `sanearDecision` descarta cualquier referencia a un hilo cerrado.

### §15. Contra los bucles (F10)

*   **Un contador derivado de la rama,** que no se guarda aparte.
    - La precarga recorre hacia atrás los turnos de la rama activa y cuenta los que no dejaron ninguna señal de avance (ver Glosario).
    - No cuentan `personaje_estado` (se escribe en cada turno por `ultimaAparicion`, `postproceso.ts:321-337`) ni los hechos corrientes: E0 hace que casi todos los turnos dejen alguno.
    - Como sale de la rama, se rebobina solo.
*   **Llega al Director como dato** («llevas 5 turnos sin que la historia avance»). Por encima de `N_bucle`, el esquema le exige romper el bucle con presión del mundo:
    - un PNJ que actúa por su cuenta;
    - un hilo que avanza fuera de escena;
    - una decisión que se le plantea al protagonista, con su coste avisado.

    Nunca con un `intento`: las tiradas son solo para acciones que declara el jugador.
*   **Lo que no es un bucle:** el jugador que repite a propósito (entrenar, estudiar) con tiradas. Las tiradas cuentan como señal de avance.
*   **Contra el truco fácil:** G7 y la partida real cuentan cuántas veces salta la ruptura y si el hilo cambió de verdad, para que el Director no cumpla el esquema con un paso vacío.

### §16. El aviso de gasto (F11)

*   **Umbrales en la configuración:** `AVISO_GASTO_DIA_USD` y `AVISO_GASTO_MES_USD`, con valores por defecto.
*   **Se calcula al terminar el post-proceso,** con `resumenPorPaso` (que ya da `hoyUsd` y `mesUsd`), y viaja en el evento `listo`. Así incluye todas las llamadas del turno, también las estimadas de los streams cortados.
*   **Sin estado de «ya avisado».** Se avisa cuando el gasto anterior al turno estaba por debajo del umbral y el posterior lo supera. `llamada_modelo` no se rebobina, así que rebobinar no vuelve a disparar el aviso.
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
    - *Contras:* el Narrador lleva el pensamiento siempre activo (`narrador.ts:218`), y la API no acepta prefill con el pensamiento activado. Además, `prefijoRespuesta` no está implementado.
    - *Por qué no:* no es viable. Una continuación en una segunda llamada sí lo es (ver Open Questions).
*   **Un detector que llama a un modelo.**
    - *Pros:* entiende formas raras.
    - *Contras:* añade latencia y coste a cada frase, y su criterio es de opinión.
    - *Por qué no:* se prefiere una función pura medida en un banco, como `validarHechos`.
*   **Un detector solo léxico, que no mira la entrada del jugador.**
    - *Pros:* es más sencillo.
    - *Contras:* da un falso positivo en cada turno, porque el Narrador tiene que contar lo que el jugador escribió.
    - *Por qué no:* la lista de permitidos sale de la entrada del jugador y del acto de la tirada.

### Conocidos del protagonista (§11)

*   **Que el extractor proponga la presentación.**
    - *Pros:* ya lee la prosa recortada, así que ve si el nombre se dijo.
    - *Contras:* si el post-proceso falla, la presentación se pierde.
    - *Por qué no:* el autor eligió al Director, y la puerta confirma la propuesta en la propia réplica.
*   **Detectarlo solo con patrones en código.**
    - *Pros:* gratis y determinista.
    - *Contras:* se le escapan formas como «todos la llaman X».
    - *Por qué no:* el autor eligió al Director. La confirmación en réplica es el patrón que comprueba.
*   **Sustituir el nombre campo a campo, en cada vía que tiene un id.**
    - *Pros:* es más preciso.
    - *Contras:* el nombre también viaja en texto libre (los expedientes, los hilos y los motivos del Director), y esas vías se escapan.
    - *Por qué no:* una sola puerta de entrada que sustituye por texto lo cubre todo.
*   **Guardar los hechos con el epíteto.**
    - *Pros:* lo que se guarda ya es lo que se puede mostrar.
    - *Contras:* el hecho se queda con el epíteto para siempre, aunque el personaje quede presentado más tarde.
    - *Por qué no:* se guarda el nombre canónico y se sustituye al salir.
*   **Quitar los nombres de la biblia en cada presentación.**
    - *Pros:* la biblia sigue teniendo los nombres.
    - *Contras:* rompe la caché del bloque estable cada vez que alguien se presenta.
    - *Por qué no:* se reescribe una sola vez en forma neutra.
*   **Que R2 sustituya el nombre por el epíteto en vez de cortar.**
    - *Pros:* no se pierde texto.
    - *Contras:* deja errores de gramática («a el», mayúsculas, concordancias) y dos formas para la misma persona en el mismo pasaje.
    - *Por qué no:* con la puerta de entrada, las filtraciones deberían ser raras, y G7 mide cuántas quedan.

### La tirada (§12)

*   **1d20 lineal.**
    - *Pros:* es simple de leer.
    - *Contras:* los extremos salen tan a menudo como el centro, así que da resultados poco realistas: un experto falla tanto como acierta un novato.
    - *Por qué no:* el autor pidió algo consistente y realista, y la campana de 2d6 lo da.
*   **Una tabla de probabilidades por rangos.**
    - *Pros:* se ajusta fila a fila.
    - *Contras:* cuesta leerla y razonarla, y es una tabla más que mantener por mundo.
    - *Por qué no:* 2d6 con dos cortes da la misma forma con menos datos.
*   **Cuatro resultados, con «fallo que hace avanzar».**
    - *Pros:* el fallo abre puertas.
    - *Contras:* hoy ningún código abre una vía nueva, así que sería solo una instrucción al Narrador.
    - *Por qué no:* el autor eligió tres resultados. El cuarto, en E3.
*   **Un tope fijo para todos los factores.**
    - *Pros:* limita la generosidad del modelo.
    - *Contras:* ninguna diferencia de 6 pasos o más se podría dar la vuelta con táctica, contra la regla del autor.
    - *Por qué no:* el autor eligió que anular una fortaleza, con un hecho detrás, acote la ventaja.
*   **Cambiar de clave cuando hay ventaja táctica.**
    - *Pros:* es lo más narrativo.
    - *Contras:* el modelo elige la clave nueva, y eso le devuelve margen.
    - *Por qué no:* la decisión del autor deja el cálculo en código.
*   **Una dificultad libre que elige el Director, o la ficha que genera un modelo.**
    - *Pros:* se adapta a cualquier escena.
    - *Contras:* devuelve el CUÁNTO al modelo.
    - *Por qué no:* va contra el primer principio del proyecto. La dificultad sale de las bandas fijas o de la clase de obstáculo.
*   **Que el extractor encuentre el coste en la prosa, o un catálogo de costes aparte.**
    - *Pros:* el extractor lo haría sin código nuevo, y un catálogo tendría un tipo para cada coste.
    - *Contras:* un coste leído de la prosa no dura ni es fiable. Un catálogo aparte duplicaría escrituras que ya existen (objetos, relación, eco).
    - *Por qué no:* el coste lo elige el código por la clave y reutiliza esas escrituras, y los costes físicos son efectos.
*   **Un sistema de rol completo,** con árbol de habilidades, críticos y modificadores por equipo.
    - *Pros:* más profundidad.
    - *Contras:* es demasiado para un lector que juega 5-8 turnos al día.
    - *Por qué no:* los rangos de `economia.ts` bastan.

### Lo resuelto y los bucles (§14, §15)

*   **Reducir G11 a hechos e hilos.**
    - *Pros:* es más barato.
    - *Contras:* el caso de Elena vuelve por la ficha.
    - *Por qué no:* el autor eligió que los estados sean efectos.
*   **Comparar palabras en el estado de texto libre.**
    - *Pros:* cuesta poco.
    - *Contras:* basta un sinónimo para saltárselo.
    - *Por qué no:* no cubre el fallo.
*   **Contar como consecuencia cualquier escritura.**
    - *Pros:* es simple.
    - *Contras:* `personaje_estado` se escribe en cada turno y casi todos los turnos dejan hechos, así que la racha sale siempre 0.
    - *Por qué no:* cuentan solo las señales de avance.
*   **Romper el bucle con un intento.**
    - *Pros:* fuerza una consecuencia.
    - *Contras:* el Director tendría que inventar una acción del protagonista.
    - *Por qué no:* el bucle se rompe con presión del mundo.
*   **Un contador de bucles guardado aparte, fuera del rebobinado.**
    - *Pros:* es más rápido de leer.
    - *Contras:* repetiría la excepción de la deriva de urgencia, que ya rompe «rebobinar lo deshace todo».
    - *Por qué no:* se deriva de la rama.
*   **Tablas separadas para apodos, deudas, preguntas y bucles.**
    - *Pros:* cada cosa tiene su esquema.
    - *Contras:* forman una máquina de estados frágil.
    - *Por qué no:* la forma final se decide en E3.

### Cómo se entrega

*   **Las cuatro partes como una sola hipótesis.**
    - *Pros:* menos fases.
    - *Contras:* si la partida decepciona, no se sabe qué parte falló.
    - *Por qué no:* cada parte tiene su meta y su criterio de paso (F6 a F11).

## Detailed Implementation Plan

### Fases

Cada fase termina con `npm run typecheck` y `npx vitest run <las pruebas de la fase>`, y la siguiente no empieza sin cumplir su criterio de paso. Cada fase deja la rama lista para unirse a `master`, y se valida con una partida real contra la API antes de unir. La numeración de los puntos sigue a la de E0-E1 (desde el 41).

- **F6, medir (sin API):** puntos 41 y 42.
  - **Criterio de paso:** el informe de G7 sobre una copia de `datos/`, con sus cuatro medidas, y el banco de la puerta etiquetado a mano.
  - Con esas cifras, el autor fija los umbrales marcados como *(propuesta)*. Después juega unos turnos.
- **F7, conocidos del protagonista:** puntos 43 a 47.
  - **Criterio de paso:** G8 en las pruebas, con 0 nombres no presentados en los mensajes de los modelos y en la API. Además, los casos «nombre» del conjunto reservado a 0 (`--reservados`, con gasto aprobado).
- **F8, la tirada:** puntos 48 a 52.
  - **Criterio de paso:** una simulación pura de 10 000 tiradas por modificador que cuadra con la fórmula, y las pruebas de la semilla, de la reutilización al regenerar, de la táctica que anula y del coste.
  - En la partida real: al menos un coste que sigue activo tres turnos después, y 0 cifras en el prompt del Narrador.
- **F9, la puerta de salida:** puntos 53 a 56.
  - **Criterio de paso:** G9 en el banco de la puerta, medido también sobre su conjunto reservado. R2 se conecta a la columna de F7.
  - En la partida real: todo pasaje recortado por debajo de `M_palabras` queda registrado.
- **F10, lo resuelto y los bucles:** puntos 57 a 60.
  - **Criterio de paso:** el caso de Elena reproducido en una prueba por la vía del extractor (curar, avanzar 20 turnos e intentar reabrir: se rechaza), y el contador probado con rebobinado.
- **F11, el aviso de gasto:** puntos 61 y 62.
  - **Criterio de paso:** el aviso sale una vez por día y una vez por mes, no vuelve al rebobinar y se ve en el móvil a 375 px.
- **Cierre de E2:** la suite completa una vez (`npx vitest run`), la partida real larga del Verification Plan y el punto 63.

### Target Files to Create/Modify

**Medir (F6)**

#### 41. `packages/server/eval/medir-e2.ts` (Create)

*   **Fase**: F6.
*   **Type / Scope**: script sin API (`npm run medir:e2 -- <copia de datos>`).
*   **Proposed Changes**:
    - Recorre la prosa guardada de las ramas activas y mide las cuatro cosas de G7:
      1. las frases con verbos de voluntad o de mente en segunda persona que no salen de la entrada del jugador (una versión simple de R1). Saca una muestra de 40 para revisarla a mano;
      2. los nombres de personajes que aparecen antes de su primera presentación aparente;
      3. las rachas de turnos sin señales de avance, con la definición de §15;
      4. las entradas con un verbo de tentativa.
    - Escribe un informe en Markdown en el scratchpad. No toca la copia de origen.

#### 42. `packages/server/eval/puerta/casos.ts` y `puerta/pasar.ts` (Create)

*   **Fase**: F6 (los casos) y F9 (la pasada).
*   **Type / Scope**: banco etiquetado de la puerta.
*   **Proposed Changes**:
    - **Los casos:** al menos 120 frases sacadas de la prosa real. Cada una lleva la entrada del jugador de su turno, el acto de la tirada si lo hay, y una etiqueta, `bloquear` o `permitir`, con su motivo.
    - **Qué cubren:**
      - los ejemplos del autor: gestos pequeños permitidos, réplicas y actos prohibidos;
      - el dativo involuntario y la percepción;
      - el eco de lo que escribió el jugador;
      - el acto de la tirada contado con sinónimos;
      - los nombres que son palabras («Mira, ahí viene»).
    - **El conjunto reservado:** una cuarta parte de los casos, que solo se pasa al cerrar F9.
    - **`pasar.ts`** pasa `validarPasaje` por los casos y da la precisión, el recall y la lista de fallos, con el formato de `eval/informe.ts`.

**Conocidos del protagonista (F7)**

#### 43. `packages/server/src/db/schema.sql` y `db/migrate.ts` (Modify)

*   **Fase**: F7.
*   **Proposed Changes**:
    - Columna `personaje_estado.presentado_en_turno` (null por defecto).
    - La migración incluye el relleno idempotente de §11.
    - Un repo pequeño en `db/repos/personaje.ts` ofrece `presentadosEnRama` y `presentar`. `presentar` llama antes a `registrarCambio`.

#### 44. `packages/shared/src/types/mundo.ts`, `server/src/worlds/` y `worlds/*/` (Modify)

*   **Fase**: F7.
*   **Proposed Changes**:
    - Campos nuevos en `fijos`: `epiteto: string`, `nombreEsPalabra: boolean` y `conocidoDesdeElInicio: boolean` (false por defecto).
    - Epítetos escritos a mano para los personajes de los tres mundos, sin contradecir la biblia. En U.A. son neutros y no aluden al físico.
    - Las biblias de los tres mundos, reescritas en forma neutra (por papel o epíteto), sin cambiar nada de su contenido.

#### 45. `packages/shared/src/types/director.ts` y `engine/prompts/director.ts` (Modify)

*   **Fase**: F7.
*   **Proposed Changes**:
    - `DecisionDirector.presenta: string[]`, obligatorio, con `.default([])`.
    - El prompt explica cuándo proponer una presentación: el personaje va a decir su nombre, o alguien presente se lo va a decir.
    - `sanearDecision` descarta los ids que no están presentes.

#### 46. `packages/server/src/engine/conocidos.ts` (Create)

*   **Fase**: F7.
*   **Proposed Changes**:
    - `velarNombres(texto, conocidos, personajes)` es la puerta de entrada. Sustituye por texto el nombre y los alias de los no presentados, con sus formas, por su epíteto, respetando `nombreEsPalabra`.
    - `aplicarPresentaciones(db, turnoId, confirmadas)` guarda las presentaciones que confirmó la puerta de salida. En F7, antes de que exista la puerta, comprueba la réplica sobre la prosa ya guardada.
    - Se llama después de `guardarTurno` en `turno.ts`.

#### 47. Dónde se aplica la puerta de entrada (Modify)

*   **Fase**: F7.
*   **Proposed Changes**: `velarNombres` se aplica al texto ya montado en:
    - `engine/prompts/narrador.ts` (la parte volátil), `engine/prompts/extractor.ts` y `engine/prompts/sugerencias.ts`;
    - `servicios/historia.ts` y `rutas.ts` (`/memoria` y el evento `decision`), que alimentan `web/src/componentes/PorQue.tsx`.

    Además:
    - El post-proceso guarda en los hechos el nombre canónico de las entidades.
    - La regla 2 de `engine/memoria/validar-hechos.ts` acepta el epíteto como alias de un presente no presentado.
    - Pruebas en `tests/conocidos.test.ts`:
      - un recorrido por cada mensaje y cada respuesta buscando el nombre de un personaje no presentado, que tiene que dar 0;
      - un hecho guardado con el epíteto que se muestra con el nombre tras la presentación;
      - «Mira» como imperativo, que no se sustituye.

**La tirada (F8)**

#### 48. `packages/shared/src/types/director.ts` y `engine/prompts/director.ts` (Modify)

*   **Fase**: F8.
*   **Proposed Changes**:
    - `DecisionDirector.intento`: obligatorio y nullable, con `{ clave, oposicion, acto, factores[] }`. Los factores salen de la lista cerrada y llevan `a_favor` y `apoyo`.
    - El prompt explica cuándo hay una acción incierta declarada por el jugador y cómo se cita el apoyo de cada factor.
    - `sanearDecision` aplica las comprobaciones de §12.

#### 49. `packages/server/src/engine/tirada.ts` (Create)

*   **Fase**: F8.
*   **Proposed Changes**:
    - `resolverIntento(intento, bandas, efectosActivos, mundo, semilla)`: pura. Devuelve `{ resultado, coste | null, modificador, dados | null }`. Aplica, en este orden:
      1. la dificultad, desde `fijos.bandas` o la clase de obstáculo;
      2. la diferencia en pasos;
      3. el acotado por táctica que anula;
      4. los factores, con su tope;
      5. los efectos activos;
      6. 2d6 con los cortes de `mundo.json` y el margen determinista;
      7. el coste según la clave.
    - `semillaDe(turnoPadreId, clave, entrada)`, con un hash estable y un generador pseudoaleatorio con semilla. No usa `Math.random`.
    - `textoDeResultado` pone el resultado en palabras para el Narrador, sin cifras.

#### 50. `packages/shared/src/types/mundo.ts`, `worlds/*/mundo.json` y `personajes.json` (Modify)

*   **Fase**: F8.
*   **Proposed Changes**:
    - En `mundo.json`:
      - `sistema.tirada`: los cortes, el margen, el tope de los factores, el límite del acotado (-2) y las clases de obstáculo;
      - `sistema.costesPorClave`: qué familia de coste da cada eje.
    - En `personajes.json`, `fijos.bandas`: una banda por eje para cada personaje que pueda oponerse, escrita a mano sin contradecir la biblia.

#### 51. `db/schema.sql`, `db/repos/intento.ts` y `engine/turno.ts` (Modify / Create)

*   **Fase**: F8.
*   **Proposed Changes**:
    - **La tabla `intento`** (turno, turno padre, entrada normalizada, clave, oposición, acto, factores, resultado y dados). Entra en `CLAVES_POR_TABLA`, y `buscarIntentoResuelto(turnoPadreId, entrada)` sirve para regenerar.
    - **La tabla `efecto` de §14** nace aquí, porque los costes físicos ya la usan.
    - **En `turno.ts`**, `resolverIntento` (o la reutilización) va entre `resolverRitmo` (:175) y `montarContextoNarracion` (:187), y `aplicarIntento` va después de `guardarTurno` (:279).
    - **En `postproceso.ts`**, el protagonista sale de los esfuerzos del extractor cuando hubo intento en el turno.

#### 52. `engine/registro-texto.ts`, `web/src/componentes/Registro.tsx` y pruebas (Modify / Create)

*   **Fase**: F8.
*   **Proposed Changes**:
    - Una línea de Registro por cada tirada.
    - `tests/tirada.test.ts` comprueba:
      - la simulación de 10 000 tiradas por modificador;
      - la semilla estable y la reutilización al regenerar;
      - el margen determinista;
      - la táctica que anula, con los números de CUJ 3;
      - los factores sin apoyo, que se descartan;
      - el coste por clave, que dura y se rebobina;
      - que no viajan cifras al Narrador.

**La puerta de salida (F9)**

#### 53. `packages/server/src/engine/puerta/validar-pasaje.ts` (Create)

*   **Fase**: F9.
*   **Proposed Changes**:
    - `validarPasaje(frase, contexto)` devuelve `{ ok } | { ok: false, regla, motivo }`, y además las presentaciones confirmadas en esa frase.
    - Los detectores son un array con R1 y R2. R3 y R4 solo entran si las aprueba G7.
    - Las listas de verbos y lemas viven en `puerta/lexico.ts`. La división en frases reutiliza la de `validar-hechos.ts`, donde el guion de diálogo no corta la frase.

#### 54. `engine/turno.ts`, `engine/narrador.ts` y `llm/anthropic.ts` (Modify)

*   **Fase**: F9.
*   **Proposed Changes**:
    - Un búfer de frases entre `narrar()` y el `yield` (:207-215).
    - **La cancelación del stream, que hoy no existe:**
      - `llm/anthropic.ts` acepta una señal de cancelación;
      - `narrador.ts` la expone;
      - al primer rechazo, `turno.ts` cancela el stream y deja de emitir fragmentos.
    - Al cancelar, `llamada_modelo` registra la salida estimada a partir de los caracteres recibidos, con `estimado = true`.
    - `guardarTurno` recibe la prosa recortada.

#### 55. `db/schema.sql` y `db/repos/turno.ts` (Modify)

*   **Fase**: F9.
*   **Proposed Changes**:
    - Columna `turno.puerta` (jsonb, null por defecto) con la prosa cruda, la regla y el motivo.
    - Ninguna consulta hacia el lector la devuelve, y una prueba lo comprueba.

#### 56. `packages/server/tests/puerta.test.ts` (Create)

*   **Fase**: F9.
*   **Proposed Changes**:
    - Una prueba por cada regla, que falla si se quita la regla.
    - El corte deja una sola versión del texto en `turno.prosa`, en el extractor y en `ultimosTurnos`.
    - La confirmación de una presentación en réplica y el corte del nombre fuera de réplica.
    - CUJ 1 de punta a punta, con el Narrador simulado.

**Lo resuelto y los bucles (F10)**

#### 57. `engine/prompts/extractor.ts` y `engine/postproceso.ts` (Modify)

*   **Fase**: F10.
*   **Proposed Changes**:
    - **`supera`** (null o un id), un campo obligatorio de cada hecho. El post-proceso comprueba que los dos hechos comparten entidad y que el antiguo sigue vivo, y entonces llama a `marcarSuperado` (`db/repos/memoria.ts:198`) con `registrarCambio`.
    - **`efectos`**, un campo obligatorio con `.default([])`. Sus citas pasan por `validarHechos`. Al abrir un efecto, el código aplica la regla de no reabrir sin hecho causal.
    - **`cabecera.estado`** se calcula a partir de los efectos activos. En las partidas existentes, el texto libre actual se conserva marcado «sin verificar».
    - El catálogo de tipos de efecto se añade a `mundo.json`.

#### 58. `shared/src/types/director.ts`, `engine/director.ts` y `db/repos/hilo.ts` (Modify)

*   **Fase**: F10.
*   **Proposed Changes**:
    - `DecisionDirector.hiloQueSeCierra`: obligatorio y nullable.
    - `cerrarHilo` llama antes a `registrarCambio`.
    - `sanearDecision` rechaza las referencias a hilos cerrados.

#### 59. `packages/server/src/engine/precarga.ts` y `engine/prompts/director.ts` (Modify)

*   **Fase**: F10.
*   **Proposed Changes**:
    - `turnosSinAvance(db, rama)` se deriva de `efecto_turno` y de las tablas de las señales de avance. Ignora `personaje_estado` y los hechos corrientes.
    - La cifra llega al Director, que sí ve cifras. Por encima de `N_bucle`, el esquema exige `rupturaDeBucle` (obligatorio y nullable): `{ tipo: 'pnj' | 'hilo' | 'decision', descripcion }`. No admite un `intento`.

#### 60. `tests/resuelto.test.ts` y `tests/bucles.test.ts` (Create)

*   **Fase**: F10.
*   **Proposed Changes**:
    - El caso de Elena (CUJ 4) por la vía del extractor.
    - Rebobinar deshace el efecto resuelto, la superación y el cierre del hilo.
    - El contador:
      - no sube con turnos que solo escriben `personaje_estado` o hechos corrientes;
      - sube y baja con el rebobinado;
      - no cuenta como bucle entrenar con tiradas.

**El aviso de gasto (F11)**

#### 61. `config.ts`, `engine/turno.ts` y `shared/src/types/api.ts` (Modify)

*   **Fase**: F11.
*   **Proposed Changes**:
    - Los umbrales `AVISO_GASTO_DIA_USD` y `AVISO_GASTO_MES_USD`.
    - El evento `listo` gana `aviso: { periodo, usd } | null`, calculado comparando el gasto anterior y el posterior al turno. Sin tabla nueva.

#### 62. `web/src/componentes/AvisoGasto.tsx` y `Lector.tsx` (Create / Modify)

*   **Fase**: F11.
*   **Proposed Changes**:
    - Un aviso en una esquina, que se cierra solo a los 8 segundos o al tocarlo y no bloquea la lectura.
    - Se prueba en el navegador con un servidor propio y una clave temporal, también a 375 px.

**Cierre**

#### 63. `CLAUDE.md` y `docs/DECISIONES-DE-LA-NOCHE.md` (Modify)

*   **Fase**: cierre.
*   **Proposed Changes**:
    - En CLAUDE.md, los principios nuevos:
      - la puerta de salida y una sola versión del texto;
      - la puerta de entrada para los nombres;
      - el dado lo tira el código, y la dificultad sale de los datos fijos;
      - los estados son efectos y no se reabren sin causa.
    - En DECISIONES, una sección por fase con sus cifras.

### Verification Plan

*   **Compilation/Build:** `npm run typecheck` al final de cada fase.
*   **Unit Tests:** `npx vitest run <las pruebas de la fase>` en cada fase. En el cierre, una vez, la suite completa.
*   **Test Coverage Requirement:** cada regla de la puerta, cada comprobación de `sanearDecision` y del post-proceso, y cada escritura nueva con `registrarCambio` tienen una prueba que falla si se quitan.
*   **Bancos:**
    - F9: el banco de la puerta.
    - F7: `npm run eval:extractor -- --reservados`, que gasta API y necesita la aprobación del autor.
*   **E2E/Integration:**
    - **Procedimiento:**
      1. `curl http://localhost:8787/api/historias` antes de arrancar nada. Si el autor tiene un servidor en marcha, no se arranca otro.
      2. Copia de `datos/` en el scratchpad y servidor propio con una clave temporal.
      3. Al terminar, se borran las partidas de prueba.
    - **Por fase,** una partida corta contra la API (6 a 10 turnos) que pase por su CUJ.
    - **En el cierre,** una partida de 30 turnos en el isekai o en el tren que pase por los cinco CUJs. Después, `npm run coste` da el gasto por paso.
    - **Para el autor:** que juegue unos cuantos turnos él mismo, como pidió en el brainstorm.

## Open Questions

*   **Umbrales de los objetivos (G9, G10, G12).** Las cifras marcadas *(propuesta)* necesitan la confirmación del autor, y se fijan antes de F8 con los datos de G7.
*   **Regenerar reutiliza la tirada** (§12). Es la decisión del borrador, para que un fracaso no se borre gratis. Falta que el autor la confirme.
*   **Plan B cuando la puerta corta muy pronto.** Si el pasaje queda por debajo de `M_palabras`, hay tres opciones:
    - dejarlo corto;
    - retener el primer párrafo y regenerar en silencio;
    - pedir una continuación en una segunda llamada al Narrador, con el texto recortado como contexto y la instrucción de no decidir por el protagonista. La continuación vuelve a pasar por la puerta, con un intento como mucho.

    Se decide con los datos de G7.
*   **La puerta va por frase** (§13). Es la decisión del borrador, porque añade menos latencia y corta menos texto que ir por párrafo. Falta que el autor la confirme.
*   **El fallo da experiencia.** El borrador propone que un fallo dé algo más de progreso que un éxito (§12). Falta que el autor lo confirme.
*   **Cuánto vale `N_bucle`** (G12, *propuesta* 4). Se decide con los datos de G7.
*   **El relleno de presentaciones para las partidas existentes** (§11). Falta confirmar con el autor que basta con lo que ya se sabe: relación observada, `conocimiento > 0` o el nombre dicho en la prosa.
*   **Los hechos inventados en la prosa (fallos 6 y 7).** La puerta podría cubrirlos con R3 y R4:
    - nada sobre el pasado del protagonista sin un hecho detrás;
    - nada que contradiga los datos fijos o los anclados.

    Que entren en E2 o esperen depende del coste de los falsos positivos, que se mide en G7.
