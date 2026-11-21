# Umbral E2: tu personaje es tuyo y puede fallar

*   **Autor:** Sergio Moreno
*   **Estado:** borrador (revisión EGM: etapas 5, 6 y 7 resueltas)
*   **Fecha:** 2026-11-21
*   **Predecesores:**
    *   [umbral-e0-e1-medir-y-memoria.md](umbral-e0-e1-medir-y-memoria.md): E0 y E1, cerrados.
    *   [concepts_brief.md](../../concepts_brief.md): la lluvia de ideas de E2.
    *   [referencia-ooc.md](../brainstorm/referencia-ooc.md): lo que gustó y lo que falló en las partidas del autor en OOC (ooc.ai) y c.ai (character.ai).

Este documento continúa la numeración del de E0-E1: secciones desde la §10, objetivos desde G7, fases desde F6 y puntos del plan detallado desde el 41. A diferencia de E0-E1, aquí los títulos de las secciones técnicas llevan su número.

--------------------------------------------------------------------------------

## Overview

Umbral es una novela interactiva en español para un solo lector, el autor. Se juega sobre todo en el móvil, de 5 a 8 turnos en un día normal, a unos 0,10 USD por turno. Eso son entre 15 y 24 USD al mes, por debajo de los 50 de presupuesto, así que en E2 el coste no manda: manda la calidad.

E0 midió el coste. E1 dejó una memoria fiel: un validador de hechos con cita literal, datos fijos de los personajes y la guardia de menores en código.

E2 ataca lo que más decepcionó al autor en sus 14 partidas de OOC y sus 6 de c.ai, y conserva lo que le gustó. Tiene cuatro partes:

1. **El código protege al protagonista.** La prosa no decide lo que dice ni lo que hace el personaje del jugador, y nadie usa un nombre que el protagonista no ha oído.
2. **El código decide si una acción sale bien o mal**, con un dado ajustado al atributo y a una dificultad sacada de los datos, con factores tácticos y con costes que duran.
3. **Lo resuelto no se reabre y la historia no se atasca.**
   *   Un hecho superado queda superado.
   *   Un estado curado no vuelve sin una causa.
   *   Un hilo cerrado no se reabre.
   *   Varios turnos seguidos sin avance obligan a que pase algo en el mundo.
4. **Un aviso de gasto**, diario y mensual, que avisa y deja seguir.

Antes de construir, E2 mide en las partidas de Umbral cuánto ocurre cada fallo, porque las frecuencias que se conocen son las de OOC y c.ai.

**Las fases:**
*   **F6:** medir, sin API.
*   **F7:** conocidos del protagonista (§11).
*   **F8:** la tirada (§12).
*   **F9:** la puerta de salida (§13).
*   **F10:** lo resuelto y los bucles (§14 y §15).
*   **F11:** el aviso de gasto (§16).

Cada fase tiene su criterio de paso en el plan detallado.

### Cómo funciona hoy un turno

Cada turno pasa por estas piezas, en este orden (todas en `packages/server/src/engine/`):

1. **Precarga** (`precarga.ts`): reúne lo que necesita el turno, que es la escena, los presentes, los hechos recuperados de la memoria y los hilos.
2. **Director** (`director.ts`): un modelo que devuelve un JSON validado con Zod. Decide quién está, qué pasa, qué hilo empuja y quién sale. Ve cifras (relaciones, atributos), pero no escribe prosa.
3. **`sanearDecision`**: el código descarta de esa decisión lo imposible, por ejemplo un personaje que no está o un hilo que no existe.
4. **Narrador** (`narrador.ts`): otro modelo, que escribe la prosa en segunda persona y en streaming. Nunca ve cifras: le llegan en palabras. Su prompt tiene dos partes:
   *   un **bloque estable**, cacheado, con la **biblia** del mundo (`worlds/<mundo>/biblia.md`), la premisa, el tono y las reglas narrativas;
   *   una **parte volátil**, que cambia en cada turno, con la escena, los presentes y los últimos turnos.
5. **`guardarTurno`**: guarda la prosa en la tabla `turno`.
6. **Post-proceso** (`postproceso.ts`): una serie de pasadas que, si fallan, no invalidan el turno.
   *   El **extractor**, un modelo, lee la prosa y propone hechos con su cita literal. `validarHechos` los comprueba antes de guardarlos.
   *   El mismo extractor propone, en texto libre, el **estado de cada ficha** («herida», «agotada»…) y su **situación actual**, y nombra los **esfuerzos** de cada personaje, que suben sus atributos.
   *   Le siguen las sugerencias para el siguiente turno, los ecos y la pestaña Registro.

**Historias, ramas y rebobinado.** Una historia es un árbol de turnos; la rama activa es el camino que se está leyendo. Rebobinar vuelve a un turno anterior y deshace todo lo que pasó después. «Regenerar» un turno lo rebobina y lo vuelve a jugar; el turno descartado sigue existiendo como hermano.

Para que esto funcione, cada escritura dentro de un turno llama antes a `registrarCambio(db, turnoId, tabla, claves)`, que guarda el valor anterior de la fila en `efecto_turno`. Rebobinar recorre esos registros hacia atrás y restaura los valores. Solo se pueden registrar las tablas de la lista blanca de `db/repos/efecto.ts` (`CLAVES_POR_TABLA`).

La única excepción conocida es la deriva de urgencia de los hilos (`postproceso.ts:395-397`), que no se deshace.

**Atributos y rangos.** Cada atributo de una ficha es un valor de 0 a 100. `letraDe` lo traduce a una letra según las bandas del mundo, de F (la peor) a S o SS (la mejor), y cada letra se parte en tres tercios: «-», sin signo y «+». Por ejemplo, 22 puede ser «E-».

Cuando el extractor nombra un esfuerzo, `subidaAtributo(talento, valor)` calcula cuánto sube el valor: menos cuanto más alto es, y más cuanto más talento tiene el personaje.

**Mundos.** Hay tres:
*   *El último tren*;
*   *La séptima invocación*, un isekai;
*   U.A. (`ua-el-asiento-vacio`), donde los estudiantes son menores.

### Glosario

*   **QUÉ y CUÁNTO:** el primer principio del proyecto. Los modelos dicen qué pasa, y el código decide cuánto y comprueba que sea posible.
*   **Apoderarse del protagonista:** que la prosa decida cómo responde de palabra o haga una acción por él. Se admiten, aunque conviene evitarlas, las reacciones o los gestos pequeños coherentes con el personaje («se te escapa una risa», «te tiemblan las manos»). *(Definición del autor.)*
*   **Presentado:** un personaje queda presentado para el protagonista cuando dice su nombre delante de él, o cuando otro lo dice refiriéndose a él. Hasta entonces, el protagonista solo lo conoce por un epíteto («el hombre del jubón verde»). *(Definición del autor.)*
*   **Conocidos:** los personajes presentados al protagonista en la rama activa.
*   **Eje:** un atributo del sistema de un mundo (Cuerpo, Mente…), definido en `mundo.json`.
*   **Clave:** el eje con el que se resuelve una tirada.
*   **Banda y paso de banda:** cada tercio de letra («E-», «E», «E+») es una banda. La distancia entre dos bandas se cuenta en pasos: de E- a D+ hay cinco.
*   **Rango:** la letra con su signo, por ejemplo «E-». Ya existe en `engine/economia.ts`.
*   **Oposición:** contra qué se tira. Es un personaje presente con bandas fijas, o un obstáculo del catálogo del mundo.
*   **Obstáculo:** una entrada del catálogo `obstaculos` de `mundo.json` (una puerta cerrada, una caída, un guardia cualquiera), con su clase de dificultad (`facil`, `normal`, `dificil` o `extremo`) y las claves que admite.
*   **Tirada:** la resolución en código de una acción con resultado incierto que declara el jugador. Usa 2d6 ajustados por la diferencia de bandas y por los factores tácticos, y es determinista con un modificador final de ±5 o más. *(Decisión del autor.)*
*   **Factor táctico:** una ventaja o una desventaja de una lista cerrada (preparación, debilidad conocida, fortaleza anulada, posición o terreno, sorpresa, número), apoyada en un hecho guardado o en una cita de lo que escribió el jugador.
*   **Coste:** lo que deja un éxito con coste o un fallo: un efecto (herida, cansancio), un cambio de relación, un rumor o un objeto perdido. Lo elige el código según la clave.
*   **Efecto:** un estado con tipo de un personaje que se abre y se resuelve: enfermo, herido, cansado, desaparecido, maldito… Puede nacer de una tirada (como coste) o de la historia (lo propone el extractor, con su cita y su causa). Un efecto resuelto no se reabre sin causa.
*   **Entrada normalizada:** la entrada del jugador en minúsculas, sin puntuación y sin espacios repetidos.
*   **Puerta de salida:** el punto entre el Narrador y el móvil donde el código comprueba cada frase antes de mostrarla. Sus reglas son R1 (el protagonista) y R2 (los nombres), en §13.
*   **Puerta de entrada:** el punto donde se monta cada mensaje hacia un modelo que escribe texto visible y cada respuesta de la API, y donde se sustituyen los nombres de los no presentados (§11).
*   **Señal de avance:** un cambio que hace avanzar la historia, de esta lista:
    *   un hilo que se mueve o se cierra;
    *   una tirada;
    *   un efecto que nace o se resuelve;
    *   un cambio de relación grave;
    *   una escena nueva;
    *   una presentación;
    *   una ruptura de bucle aplicada.
*   **Bucle:** una racha de más de `N_bucle` turnos seguidos sin ninguna señal de avance.
*   **Parámetros** *(propuesta)*:
    *   `N_bucle` = 4;
    *   `M_palabras` = 120, el mínimo de palabras de un pasaje recortado antes de que cuente como corto;
    *   `K` = 3 turnos, el plazo para comprobar que un coste sigue activo.
*   **Regla 2 del validador** (`engine/memoria/validar-hechos.ts`): un hecho solo puede nombrar a personajes que aparecen en su cita. Exime al protagonista, a los presentes en escena y a los nombres del contexto del diálogo.
*   **Rescate de citas:** el validador acepta una cita que casi coincide con el texto (cambios de puntuación o de mayúsculas) y la sustituye por la frase literal.
*   **Conjunto reservado:** los casos de un banco que no se usan para ajustar y solo se pasan al cerrar una etapa. Los casos «nombre» del banco del extractor comprueban que no se nombra a quien el protagonista no conoce.
*   **Criterio de paso:** lo que una fase tiene que cumplir antes de unirse a `master`.

## The Problem

En las 14 partidas de OOC y las 6 de c.ai que leyeron los agentes se repiten siete decepciones. Están ordenadas por la prioridad que les da E2, no por frecuencia. Entre paréntesis va el número que tienen en [referencia-ooc.md](../brainstorm/referencia-ooc.md) y su frecuencia allí.

1. **Se apodera del protagonista** (fallo 3 de la referencia; más de 10 veces por partida larga). Le escribe discursos, decide qué compra o qué bebe, resuelve horas de práctica por él y salta el tiempo sin preguntar.
   *   En Psychic Academy NOVA el autor pegó 19 veces «Never describe the Renat actions, dialogues, or feelings predictively», y la propia app inyecta una nota parecida tras cada respuesta. Aun así se incumplía: **pedirlo en el prompt no basta.**
2. **Todo sale irrealmente bien** (fallo 4). En unos 60 turnos de Lumencia Academy no hay ni un fracaso del protagonista: todo es «prodigio» y la afinidad solo sube.
3. **Sabe lo que no se ha presentado** (fallo 2; de 3 a 8 veces por partida). La narración nombra a personajes antes de que se presenten.
   *   Umbral tiene el mismo fallo: el conjunto reservado de E1 guardó 5 invenciones de este tipo, como «Orso» para un revisor que aún no se había presentado.
4. **Olvida lo resuelto** (fallo 7; un caso documentado, pero el más dañino para el autor). En NOVA, la profesora Elena se cura en el turno 73-75 y vuelve a estar enferma en el 98, porque el resumen que escribió el modelo la dejó como pendiente.
5. **La historia no avanza** (fallo 5). Hay ganchos que nunca se retoman, escenas que se repiten y un «¿qué quieres hacer?» al final de cada turno. El autor abandonó las partidas cortas tras 5 a 9 turnos sin consecuencias.
6. **Inventa hechos y los da por ciertos** en la prosa (fallo 1; de 7 a 12 veces por partida): colores, aulas, fechas y cifras que cambian. Es el más frecuente, pero la memoria ya está protegida desde E1, y en la prosa se mide antes de decidir (R3 y R4, en Open Questions).
7. **Inventa hechos del protagonista** (fallo 6): promesas o conversaciones de «ayer» que nunca ocurrieron.

**Dónde está Umbral hoy:**
*   **El fallo 1** solo lo frena el prompt del Narrador. Además, la prosa sale al móvil fragmento a fragmento según llega (`engine/turno.ts:207-215`): un recorte posterior llegaría cuando el lector ya ha leído la frase.
*   **El fallo 2** no lo frena nada. El Narrador decide al escribir si una acción sale bien, y luego el extractor sube el atributo leyendo la prosa. Los rangos existen, pero no hay tirada.
*   **El fallo 3:** no existe el estado de «presentado». El nombre de cada personaje llega por muchos sitios:
    *   al Narrador, por campos con id (cabeceras, salidas, reacciones, relaciones, «Ha oído», hechos) y por texto libre (el bloque estable, los expedientes, los hilos, las naturalezas de los vínculos y los motivos que escribe el Director);
    *   al extractor, como `[id] nombre`;
    *   al jugador, por la API y por la pantalla del «por qué» (`PorQue.tsx`).
*   **El fallo 4** solo parece cubierto. `marcarSuperado` existe pero nadie la llama, ningún código cierra un hilo y `superado_por` vale siempre null. El caso de Elena ni siquiera es un hilo: es el estado de su ficha y su situación actual, textos libres que el extractor reescribe en cada turno.
*   **Los fallos 5, 6 y 7** tienen mitigaciones parciales (hilos con urgencia, presión de escena, el validador de E1 para la memoria), pero nada frena la prosa ni mide los turnos sin avance.

**La solución propuesta:** que los modelos describan y el código sea dueño de las fronteras que cubre E2.
*   El código calcula el resultado de las acciones.
*   El código decide qué nombres conoce el protagonista.
*   El código decide qué está resuelto.
*   El código comprueba cada frase antes de que llegue al móvil.
*   El texto que se muestra es el mismo que se guarda, se extrae y vuelve al siguiente prompt.

## Goals

Cada objetivo trae su forma de comprobarlo. Los umbrales marcados *(propuesta)* están pendientes de que el autor los confirme (ver Open Questions).

*   **G7. Antes de construir, medir en Umbral** (§17).
    *   Sin llamar a la API y sobre copias de las partidas guardadas, se miden cuatro cosas:
        1. cuántas frases deciden palabras o actos del protagonista que el jugador no escribió, con una versión reducida de R1, y sus falsos positivos en una muestra revisada a mano;
        2. cuántos nombres aparecen antes de su primera presentación;
        3. las rachas de turnos sin señales de avance;
        4. cuántas entradas del jugador tienen un verbo de tentativa («intento», «trato de», «ataco»).
    *   Después, el autor juega una sesión corta.
    *   *Se comprueba* con un informe en `docs/DECISIONES-DE-LA-NOCHE.md` antes de empezar F7.
*   **G8. Nadie usa un nombre que el protagonista no ha oído.**
    *   Hasta que un personaje queda presentado, lo nombran por su epíteto la prosa, las sugerencias, la API y los mensajes que reciben los modelos que escriben texto visible o citable (el Narrador, el extractor y las sugerencias).
    *   El Director, las fichas y los rumores ven los nombres canónicos a propósito: deciden, pero no escriben texto que vea el jugador.
    *   *Se comprueba* con 0 nombres no presentados en la prosa mostrada, en esos mensajes y en las respuestas de la API, y con 0 inventados guardados en los casos «nombre» del conjunto reservado de E1.
*   **G9. La prosa no decide por el protagonista.**
    *   Cada frase pasa por la puerta de salida antes de llegar al móvil. Si decide las palabras o los actos del protagonista más allá de lo que escribió el jugador y del acto de su tirada, el pasaje termina antes de esa frase.
    *   Lo que se muestra, lo que se guarda, lo que lee el extractor y lo que vuelve al siguiente prompt es el mismo texto recortado.
    *   *Se comprueba:*
        *   en el banco de la puerta (al menos 240 frases, 80 de ellas positivas, con un reservado de 60 y 20 positivas), con una precisión ≥ 95 % y una sensibilidad (*recall*) ≥ 80 % *(propuesta)*;
        *   en la partida real, con el porcentaje de pasajes recortados, el de pasajes por debajo de `M_palabras` y el de cortes que llegan antes de contar el resultado de la tirada.
*   **G10. Las acciones pueden fallar, y fallar cuesta.**
    *   Una acción con resultado incierto que declara el jugador se resuelve en código: 2d6 ajustados por la diferencia de bandas con una dificultad que sale de los datos, y por los factores tácticos. Con un modificador final de ±5 o más, el resultado es determinista.
    *   Hay tres resultados: éxito, éxito con coste y fallo con coste. El coste dura hasta que se recupera y resta en las tiradas siguientes.
    *   El Narrador recibe el resultado en palabras, nunca en cifras.
    *   *Se comprueba:*
        *   la fórmula, con una simulación pura de 10 000 tiradas por modificador;
        *   en la partida, con la distribución de claves, obstáculos y factores (y su tipo de apoyo), el porcentaje de costes que siguen activos `K` turnos después, y 0 cifras en el contexto que recibe el Narrador.
*   **G11. Lo resuelto no se reabre.**
    *   Un hecho que supera a otro lo marca como superado en código, y un hilo se cierra con la cita del hecho que lo resuelve.
    *   Los estados que se resuelven son efectos con tipo. El código rechaza reabrir un efecto resuelto, o un hilo cerrado, sin un hecho nuevo, con cita, que lo cause.
    *   *Se comprueba* con 0 hilos que pasan de cerrado a abierto, 0 efectos resueltos que vuelven sin causa (por la ficha o por la situación actual), y una prueba que reproduce el caso de Elena.
*   **G12. La historia no se atasca.**
    *   El motor cuenta los turnos sin señales de avance de la rama activa y se los pasa al Director. Al llegar a `N_bucle` le avisa, y por encima le obliga a romper el bucle con presión del mundo, nunca con una acción del protagonista.
    *   *Se comprueba* con una racha máxima de `N_bucle` + 1 en la partida real del cierre, y con que cada ruptura deje una señal de avance distinta de un paso vacío de hilo.
*   **G13. El lector sabe lo que gasta.**
    *   Un aviso de una línea, en la esquina inferior del lector, cuando el gasto del día o del mes pasa de un umbral (2 y 30 USD por defecto). Avisa una vez por umbral y deja seguir.
    *   Los turnos cortados por la puerta cuentan con su salida estimada.
    *   *Se comprueba* con una prueba que dispara cada umbral una sola vez, y con el aviso visto en el móvil a 375 px sin tapar el texto.

## Non-Goals

*   **Bajar el coste.** El antiguo «E2 = bajar el coste» del diseño de E0-E1 queda aparcado por decisión del autor: el gasto real está por debajo del presupuesto.
    *   No se pasan el Director, el Narrador ni el extractor a modelos más baratos.
    *   La caché de la parte volátil espera a que `npm run coste` muestre que hace falta, y a que se midan los intervalos entre turnos. Con 5 minutos de vida de caché y pausas largas al leer en el móvil, podría costar más de lo que ahorra.
    *   El aviso de G13 sustituye al tope diario de E0-E1.
*   **Lo que se sabe sin testigo,** salvo los nombres. Que un personaje sepa algo privado sin haberlo presenciado ya lo cubren los testigos y los ecos de E0-E1. E2 solo añade los nombres.
*   **Personajes vivos, que pasan a E3:** los apodos y chistes que vuelven, las promesas como deudas, que siempre haya una pregunta abierta, el cambio de un personaje con un testigo que lo comenta, los pactos con reglas escritas y el contrapeso que no cede.
    *   La definición de «cambio» del autor (según la personalidad, por sucesos graves y por tiempo compartido) se recoge aquí para que E3 parta de ella.
*   **El filtro de prosa de menores**, que sigue en E3. La puerta de salida deja el enchufe preparado.
*   **Los restos de E1** (los huecos de G5, las extracciones vacías en pasajes de tránsito y las flexiones fuera de la lista): son trabajo del banco del extractor, en un plan propio después de F7. F7 cambia el mensaje del extractor, así que conviene medirlos sobre el mensaje nuevo.
*   **Tiradas de los personajes entre sí.** En E2 solo tira el protagonista.
*   **Tiradas sobre habilidades.** En E2 la clave de una tirada es siempre un eje. Las habilidades son texto libre por personaje y se comparan más adelante.
*   **Un cuarto resultado, «fallo que hace avanzar».** Vuelve en E3, cuando existan las deudas y las promesas que lo sostengan.
*   **Cambiar la curva de `subidaAtributo`.** Con la curva actual, la barra casi no se mueve con valores altos (con talento 5, un esfuerzo sube +1 a 80 y +0 a 85), pero no hace falta cambiarla para que fallar cueste.
*   **Una interfaz nueva de rangos con barras.** Basta con una línea en la pestaña Registro.
*   **Un sistema de rol completo:** árbol de habilidades, críticos y modificadores por equipo.
*   **Las muletillas y la estructura repetida de cada turno.** Se miden si aparecen en G7, pero no se corrigen en E2.

## Critical User Journeys (CUJs)

Los CUJs siguen el orden de los objetivos: G8, G9, G10, G11, G12 y G13.

### CUJ 1: Un desconocido sigue siendo un desconocido (G8)

*   **Given**: el revisor del tren, Orso, todavía no ha dicho su nombre delante del protagonista ni nadie lo ha llamado así.
*   **When**: el revisor pide el billete al protagonista.
*   **Then**:
    *   Todo lo que recibe el Narrador, incluidos el bloque estable y los motivos que escribió el Director, dice «el revisor del chaleco gris». Si aun así la prosa dice «Orso», la puerta corta.
    *   El extractor recibe al revisor como `{p:orso} el revisor del chaleco gris` y guarda «{p:orso} pidió el billete». En la pantalla del «por qué», el jugador ve «El revisor del chaleco gris pidió el billete».
    *   En un turno posterior, el Director propone presentarlo y alguien le dice «—Gracias, Orso». La puerta ve el nombre dentro de una réplica y lo deja pasar, y el personaje queda presentado desde ese turno.
    *   Desde entonces el mismo hecho se muestra como «Orso pidió el billete», y su expediente dice «Conocido antes como: el revisor del chaleco gris». Rebobinar ese turno deshace la presentación.

### CUJ 2: La prosa no habla por ti (G9)

*   **Given**: el jugador escribe «Le pregunto a Kaede qué esconde en el abrigo».
*   **When**: el Narrador escribe la escena y, tras la respuesta de Kaede, añade «—Entonces me voy —dices, y te levantas».
*   **Then**:
    *   La puerta de salida retiene esa frase y detecta dos cosas que el jugador no escribió: una réplica atribuida a «tú» y un acto («te levantas»). Termina el pasaje justo antes.
    *   El lector ve la escena hasta la respuesta de Kaede, y al recargar ve el mismo texto.
    *   Lo que se guarda, lo que lee el extractor y lo que vuelve al siguiente prompt es el texto recortado. La prosa cruda y el corte quedan guardados aparte, para medir.

### CUJ 3: Fallar cuesta, y un buen plan cambia las cosas (G10)

*   **Given**: el protagonista, con Cuerpo en E-, quiere derribar a un guardia veterano con Cuerpo D+ en sus bandas fijas. De E- a D+ hay cinco pasos.
*   **When**: en una rama lo intenta de frente. En otra, el jugador escribe «le echo arena a los ojos y le barro la pierna mala», y ya hay guardado un hecho sobre el guardia: cojea.
*   **Then**:
    *   **De frente:** el modificador es -5, así que el resultado es fallo con coste, sin tirar. El código elige el coste por la clave física: un efecto `herido` que dura varios turnos y resta -1 en las tiradas de Cuerpo. El Narrador lo cuenta en palabras, sin cifras.
    *   **Con el plan:**
        *   El Director nombra dos factores: «debilidad conocida», apoyada en el hecho de la cojera (que tiene al guardia entre sus entidades), y «sorpresa», apoyada en la cita «le echo arena a los ojos».
        *   La debilidad apoyada en un hecho impide que la ventaja del guardia baje el modificador por debajo de -2. La sorpresa suma +1, así que el modificador final es -1.
        *   El código tira 2d6-1: un 42 % de salir adelante (8 % de éxito y 33 % de éxito con coste) y un 58 % de fallo con coste.
        *   Si además el jugador usa el terreno, el modificador queda en 0 y salir adelante sube al 58 %.
    *   La prosa puede contar que lanzas la arena, porque es el acto que declaró el jugador, aunque use otro verbo. El resultado se cuenta en el primer párrafo.
    *   Regenerar el turno vuelve a tirar *(decisión del autor)*: el resultado puede cambiar.

### CUJ 4: Lo resuelto se queda resuelto (G11)

*   **Given**: la profesora está enferma: hay un efecto `enfermo` abierto sobre ella, con su cita, y un hilo abierto. Cinco turnos después, el protagonista la cura y la prosa lo muestra.
*   **When**:
    *   En el post-proceso de ese turno, el extractor resuelve el efecto `enfermo` con la cita de la cura y propone el hecho «La profesora está curada», que supera al hecho de la enfermedad.
    *   En el turno siguiente, el Director cierra el hilo citando ese hecho. No puede hacerlo antes, porque decide antes de que el extractor cree el hecho.
    *   Veinte turnos después, el extractor vuelve a proponer `enfermo` para ella, o escribe en su situación actual que «llega con fiebre», sin que la prosa cuente nada que lo cause.
*   **Then**:
    *   El efecto queda resuelto, el hecho antiguo superado y el hilo cerrado. Rebobinar deshace los tres cambios.
    *   El post-proceso rechaza el nuevo `enfermo`, porque no trae una `causa`, y descarta la situación actual que menciona un efecto resuelto. Deja una línea en el log.
    *   El Narrador recibe sus efectos activos: ninguno. La enfermedad solo puede volver con un hecho nuevo, con cita, marcado como causa.

### CUJ 5: La historia no se atasca (G12)

*   **Given**: el protagonista lleva cuatro turnos hablando con su compañera en la cantina, sin que ningún hilo se mueva, sin tiradas, sin efectos nuevos y sin escenas nuevas.
*   **When**: empieza el quinto turno.
*   **Then**:
    *   En el cuarto turno sin avance, el Director recibe «la historia lleva 4 turnos sin avanzar».
    *   En el quinto, el esquema le exige una `rupturaDeBucle`: por ejemplo, de tipo `pnj`, «el jefe de estación entra buscando al protagonista».
    *   La ruptura aplicada cuenta como señal de avance y el contador vuelve a 0. Rebobinar el turno devuelve el contador a 4.
    *   Si el jugador hubiera estado entrenando con tiradas, no habría bucle: cada tirada es una señal de avance.

### CUJ 6: Un aviso de gasto, y a seguir (G13)

*   **Given**: el umbral diario es de 2 USD y, tras un turno, el gasto del día llega a 2,03 USD.
*   **When**: termina el post-proceso de ese turno, o el lector vuelve a abrir la historia si la conexión se cerró antes.
*   **Then**: aparece en la esquina inferior del lector una línea («Hoy llevas 2,03 USD»), una sola vez ese día, y el lector puede seguir jugando.

## Technical Plan (Architecture)

### §10. Dónde encaja cada pieza

```text
entrada del jugador
     │
     ▼
precarga ──► (§15) señales de avance de la rama ── (§14) efectos que caducan
     │
     ▼
Director (JSON) ── propone: intento (§12), presenta (§11), cierra hilo (§14), rupturaDeBucle (§15)
     │
     ▼
sanearDecision ── descarta claves, obstáculos y factores sin apoyo, hilos cerrados;
     │             comprueba la ruptura obligatoria
     ▼
resolverIntento (§12, puro, semilla del turno nuevo)
     │
     ▼
puerta de entrada (§11) ── vela los nombres en el mensaje volátil
     │
     ▼
Narrador (stream) ──► puerta de salida (§13), frase a frase ──► lector
     │                     corta en la primera frase prohibida
     │                     confirma las presentaciones dentro de una réplica
     ▼
guardarTurno (texto recortado; la prosa cruda, el corte y la deuda de narración, aparte)
     │── aplicarIntento (coste, §12) ── aplicarPresentaciones (§11)
     ▼
post-proceso (el extractor lee el texto velado: hechos que superan,
              efectos con causa, §14; señales del turno, §15) ── aviso de gasto (§16)
     │
     ▼
respuestas de la API ──► puerta de entrada (gancho onSend, §11) ──► lector
```

### §11. Conocidos del protagonista (F7)

**Datos:**
*   **Columna `presentado_en_turno`** en `personaje_estado` (null o el id de un turno). `personaje_estado` ya es por partida y por personaje y ya está en `CLAVES_POR_TABLA`, así que rebobinar deshace la presentación sin tabla nueva.
*   **Epíteto por personaje,** fijo en los datos del mundo: `fijos.epiteto` en `personajes.json` («el revisor del chaleco gris»).
    *   Se escribe a mano para los personajes de los tres mundos, sin contradecir la biblia; en U.A., neutro y sin aludir al físico.
    *   El cargador da un error fatal si dos epítetos de un mundo coinciden.
    *   Los personajes cuyo nombre ya es un papel («El Afinador») usan ese papel como epíteto.
*   **Nombres que son palabras comunes:** `fijos.nombreEsPalabra`. «Mira» es también un imperativo, así que para estos personajes solo se reconoce el nombre completo, o el nombre con mayúscula fuera del inicio de frase.
*   **Presentados desde el inicio:** los personajes que el protagonista conoce por la premisa del mundo (`fijos.conocidoDesdeElInicio`, false por defecto). En U.A. son los compañeros de la 1-A que la premisa da por conocidos.

**Quién propone la presentación** (decisión del autor): el Director, con un campo obligatorio `presenta` en `DecisionDirector` (un array de ids de presentes, `.default([])`). No cuesta ninguna llamada más.
*   En ese turno, la parte volátil sigue nombrando a esos personajes por su epíteto, y una línea aparte le da al Narrador el nombre con la instrucción de que se diga dentro de una réplica.
*   **La puerta de salida confirma la presentación:** para un id de `presenta`, la primera aparición del nombre tiene que ir dentro de una réplica. Esa frase pasa, y desde ella el nombre queda libre en el resto del pasaje. Si el nombre aparece antes fuera de una réplica, R2 corta.
*   La puerta no comprueba quién dice la réplica: atribuir el hablante frase a frase no es fiable.
*   Tras `guardarTurno`, `aplicarPresentaciones` guarda las presentaciones confirmadas, con `registrarCambio`. Una propuesta sin confirmar se descarta y deja una línea en el log.
*   **Limitaciones aceptadas:**
    *   Una presentación espontánea del Narrador, sin `presenta`, se corta.
    *   Las formas indirectas («todos la llaman X») no se confirman.

**La puerta de entrada.** Una sola función, `velarNombres(texto, conocidos, personajes)`, sustituye por coincidencia de texto el nombre y los alias de cada no presentado, con sus formas, por su epíteto, respetando `nombreEsPalabra`.
*   **Dónde se aplica:**
    *   a la parte volátil del Narrador, ya montada, con su texto libre: expedientes, hilos, naturalezas de los vínculos y lo que escribe el Director (`motivo`, `motivoDiegetico`, `salen[].motivo`, `hiloQueAvanza.paso`);
    *   al mensaje de las sugerencias;
    *   a toda respuesta JSON de `/api/historias/*`, en un único gancho `onSend` de Fastify (incluidos `/memoria`, `/registro`, `/ecos` y el evento `decision`).
*   **Antes de crear la partida,** `/api/mundos/:id/personajes` devuelve el nombre solo de los `conocidoDesdeElInicio`, y el epíteto de los demás.
*   **El bloque estable, neutro.** El bloque estable no puede cambiar con cada presentación sin romper la caché. Por eso se reescribe una vez en F7, en forma neutra: la biblia, la premisa, el tono, `reglasNarrativas`, las instrucciones y los ejemplos nombran a los personajes por su papel o su epíteto, salvo los `conocidoDesdeElInicio`.
    *   Las `reglasNarrativas` de U.A., que hoy nombran a cuatro personajes (`mundo.json:27,30`), también se reescriben.
    *   Los nombres de los presentados viajan en la parte volátil. Cada presentado lleva en su expediente la línea «Conocido antes como: <epíteto>», para que el Narrador sepa que son la misma persona.

**El extractor y los hechos, con marcas.**
*   El extractor recibe cada personaje como `{p:id}` seguido de su epíteto (o de su nombre, si está presentado), y escribe las menciones como `{p:id}`.
*   El código guarda el texto con las marcas y pone el nombre o el epíteto al mostrarlo. Así, cuando un personaje queda presentado, la memoria pasa a mostrar su nombre sin reescribir nada.
*   La regla 2 compara por id. Si la cita describe a la persona con otras palabras («el hombre del chaleco»), basta con que el id esté entre los presentes.

**Partidas existentes:** al arrancar, un relleno idempotente marca como presentados a los personajes cuyo nombre ya salió en la prosa mostrada de la rama.

### §12. La tirada (F8)

**Lo que propone el Director.** Un campo obligatorio y nullable en `DecisionDirector`, `intento`. Vale null si el jugador no ha declarado ninguna acción incierta; si la hay, es `{ clave, oposicion, acto, factores[] }`:
*   `clave`: un eje del sistema del mundo (enum cerrado);
*   `oposicion`: el id de un personaje presente con bandas fijas, o el id de un obstáculo del catálogo `obstaculos` de `mundo.json`;
*   `acto`: la cita de la entrada del jugador que declara la acción;
*   `factores`: de la lista cerrada, cada uno con `a_favor` y `apoyo` (el id de un hecho o una cita de la entrada del jugador).

**Lo que comprueba el código** en `sanearDecision`:
*   que la clave existe en el sistema y que está entre las que admite el obstáculo, o entre las que el catálogo asigna al tipo de acto;
*   que el oponente está presente, o que el obstáculo existe en el catálogo;
*   que el `acto` está en la entrada del jugador;
*   que cada factor tiene un apoyo real:
    *   el hecho está guardado y vivo, o la cita está en la entrada del jugador;
    *   el hecho que apoya «fortaleza anulada» o «debilidad conocida» tiene al oponente entre sus `entidades`;
    *   como mucho un factor se apoya solo en una cita del jugador;
    *   «número» exige al menos dos aliados presentes.

Un factor que no cumple se descarta y deja una línea en el log.

**Lo que calcula el código** en `resolverIntento`, una función pura:
1. **La dificultad** sale de los datos, nunca de un modelo: la banda fija del oponente en esa clave (`fijos.bandas`), o la clase del obstáculo. Si el Director no encuentra un obstáculo que encaje, la clase es `normal`. La ficha que genera un modelo en el post-proceso (`asegurarFicha`) no cuenta como dato fijo.
2. **La diferencia de base** se cuenta en pasos de banda: E- contra E es -1, y E- contra D+ es -5.
3. **La táctica que anula** (decisión del autor). Si «fortaleza anulada» o «debilidad conocida» se apoyan en un hecho sobre el oponente, su ventaja no puede bajar el modificador de base por debajo de -2.
   *   Así se acerca el resultado a la regla del autor («si se le restringen las fortalezas hasta que su derrota es evidente, la derrota ocurre»). Con -2 el protagonista sale adelante un 28 %, y con más factores la derrota del fuerte llega a ser segura (+5).
4. **Los demás factores** suman ±1 cada uno, con un tope de ±3 en total. Cada efecto activo del protagonista que toca esa clave resta -1, fuera de ese tope.
5. **El dado: 2d6 en campana** (decisión del autor). Con el modificador final:
   *   Hay tres resultados *(decidido)*; los cortes son *(propuesta)*:

       | Resultado | 2d6 + modificador | Con modificador 0 |
       |---|---|---|
       | Éxito | 10 o más | 6/36 (16,7 %) |
       | Éxito con coste | 7 a 9 | 15/36 (41,7 %) |
       | Fallo con coste | 6 o menos | 15/36 (41,7 %) |

   *   **El margen determinista:** con un modificador final de +5 o más, éxito sin tirar; con -5 o menos, fallo con coste sin tirar.
   *   Los cortes, el margen y los topes viven en `mundo.json`, para ajustarlos por mundo.
6. **La semilla** es `hash(id del turno nuevo + clave)`. Hace que la tirada se pueda reproducir en las pruebas y en el registro.
7. **Rebobinar y regenerar vuelven a tirar** (decisión del autor, 2026-11-21). Regenerar crea un turno nuevo con su propio id, así que tira con otra semilla, también cuando se regenera con nota. No hay que conservar ninguna tirada al rebobinar.

**La tirada se guarda** en `turno.decisionDirector.tirada` (clave, oposición, acto, factores aceptados, modificador, dados y resultado), igual que `ofertaDeSalto`. Así viaja con su turno, y rebobinar la descarta con él sin tabla nueva.

**El coste lo elige el código según la clave,** con `sistema.costesPorClave` de `mundo.json`:
*   **claves físicas:** un efecto `herido` o `cansado` (§14), con su duración en turnos, que resta en las tiradas de esa clave;
*   **claves sociales:** un cambio de relación grave con el oponente, con `cambioRelacion`;
*   **claves de sigilo o engaño:** un rumor, con la tabla `eco` y su pasada;
*   **un objeto perdido,** cuando el `acto` nombra un objeto del protagonista, con `aplicarObjetos`.

Lo escribe el motor en `aplicarIntento`, después de `guardarTurno`, con `registrarCambio`.
*   Los cambios de relación y los rumores pasan por `rechazoDeMenores` y por las comprobaciones de ecos, como el resto de las escrituras (`postproceso.ts:363`).
*   Los hechos de coste se guardan con `cita` null y quedan exentos del validador, como los objetos.

**La progresión.** Para el protagonista, la tirada sustituye al esfuerzo del extractor, para no contar dos veces la subida: `subidaAtributo` se aplica una vez por tirada. Un fallo da un 50 % más de progreso que un éxito *(propuesta)*.

**El Narrador** recibe el resultado en palabras («fallas: el guardia te esquiva y te deja un corte en el antebrazo»), con el patrón de `registro-texto.ts`, y la instrucción de contarlo en el primer párrafo. Puede recibir cuentas que conoce el código («el tercer intento»), pero nunca los números de la tirada.

**El jugador** ve en la pestaña Registro una línea con la letra, la dificultad en palabras y el resultado.

### §13. La puerta de salida (F9)

**Dónde va:** entre `narrar()` y el `yield` de `turno.ts:207-215`. Retiene el texto hasta el final de cada frase, la comprueba y solo entonces la suelta. Añade como mucho la duración de una frase al primer fragmento, y no hace llamadas a la API.

**Qué comprueba.** `validarPasaje` es una función pura, en el estilo de `validarHechos`. Recibe la frase y un estado pequeño del turno: las presentaciones ya confirmadas y si ya se contó el acto. Sus detectores son un array: añadir otro es añadir un elemento.

*   **R1, el protagonista.** Trabaja por cláusula: la frase se parte por comas y por conjunciones, y se juzga cada verbo en segunda persona.
    *   **Bloquea:**
        *   una réplica atribuida a «tú»;
        *   los verbos de voluntad en segunda persona (dices, respondes, aceptas, compras, bebes, prometes…);
        *   los verbos de mente («decides», «piensas que», «sabes que»…).
    *   **Permite:**
        *   el cuerpo involuntario en dativo («se te escapa», «te tiembla»);
        *   la percepción (ves, oyes, notas).
    *   **Permite lo que escribió el jugador:** un verbo bloqueado pasa si su lema está en la entrada del jugador, y una réplica pasa si casi coincide con lo que escribió, con el rescate de citas.
    *   **Permite el acto de la tirada:** una cláusula en segunda persona cuyo verbo lleva una palabra de contenido del `acto` («arena», «pierna») pasa aunque el verbo sea otro: «lanzas la arena» por «le echo arena».
        *   En «Lanzas la arena, le dices que se rinda», la segunda cláusula sí corta.
        *   Es el contrato «acto declarado + resultado» que define F8 y del que depende F9. El banco lleva casos con sinónimos y con cláusulas mezcladas.
*   **R2, los nombres.** Bloquea el nombre o un alias de un personaje no presentado, con las reglas de `fijos.nombreEsPalabra`. Para los ids de `presenta`, aplica la confirmación dentro de una réplica de §11.
*   **R3 y R4** (hechos del pasado del protagonista sin respaldo, y contradicciones con los datos fijos o anclados) no se escriben en E2 salvo que G7 lo apruebe (ver Open Questions).

**Qué hace al encontrar una frase prohibida:**
*   Aborta la generación y termina el pasaje antes de esa frase. No reescribe nada ni se salta la frase, para que no queden réplicas que contestan a palabras borradas.
*   Hoy el stream no se puede cancelar: no existe ningún `AbortController` en `packages/server/src`. F9 construye la cancelación en `llm/anthropic.ts`.
*   La llamada se registra en `llamada_modelo` con `ok = false` y la columna nueva `estimado = true`. La salida se estima con los caracteres recibidos de texto y de pensamiento (`thinking_delta`). Si el pensamiento no llega en el stream, se usa como cota superior su `max_tokens`.

**La deuda de narración.** El estado del motor es la verdad: la tirada, su coste, `salen` y el cierre de un hilo se aplican aunque el pasaje se corte. Si la puerta corta antes de que una frase cuente el acto o el resultado, el turno guarda en `turno.puerta` lo que quedó sin contar, y el siguiente Narrador lo recibe como «Queda por contar: …».

**Una sola versión del texto.** Lo que se muestra es lo que se guarda en `turno.prosa`, lo que lee el extractor y lo que vuelve a `ultimosTurnos`. La prosa cruda, el motivo del corte y la deuda van en una columna aparte, `turno.puerta`, que no viaja al jugador.

**El enchufe de E3:** el filtro de prosa de menores será otro elemento del array de detectores.

### §14. Lo resuelto no se reabre (F10)

*   **Superar hechos en código.**
    *   El extractor gana un campo obligatorio por hecho, `supera`: null, o el id del hecho vivo al que este sustituye.
    *   El código comprueba que los dos hechos comparten entidad y que el antiguo sigue vivo, y después llama a `marcarSuperado` con `registrarCambio`.
*   **Los estados, como efectos** (decisión del autor).
    *   **La tabla `efecto`** tiene estas columnas: id, historia, entidad, tipo, turno en que nace, turno en que se resuelve (null mientras dura), duración en turnos (null si no caduca sola), cita, causa y claves a las que resta. Entra en `CLAVES_POR_TABLA`. Nace en F8, porque los costes físicos ya la usan.
    *   **Los tipos** salen de un catálogo cerrado por mundo, en `mundo.json`.
    *   **El extractor** gana un campo obligatorio, `efectos` (`.default([])`), de elementos `{ accion: 'abre' | 'resuelve', entidad, tipo, cita, causa }`.
        *   La cita pasa por `validarHechos`.
        *   `causa` es null, o el índice de un hecho de la misma extracción que nombra a la entidad y que causa el efecto («la fiebre vuelve tras beber del pozo»).
    *   **No reabrir.** En el post-proceso, el código rechaza abrir un efecto de un tipo que ya se resolvió sobre la misma entidad si no trae una `causa`.
        *   Los efectos que escribe `aplicarIntento` quedan exentos: una herida nueva en una tirada es otra herida.
    *   **La caducidad.** La precarga del turno en que vence un efecto con duración lo resuelve, con `registrarCambio` en ese turno.
    *   **Lo que llega al Narrador.** Recibe los efectos activos en palabras, en lugar de `cabecera.estado`.
        *   `cabecera.estado` deja de ser texto libre del extractor: se calcula a partir de los efectos.
        *   `situacionActual` se filtra: si menciona el tipo de un efecto resuelto sin que haya uno activo, se descarta.
    *   **Partidas existentes.** El estado actual se conserva, marcado «sin verificar», hasta el primer efecto de la entidad.
*   **Cerrar hilos.** El Director gana `hiloQueSeCierra`: null, o `{ hiloId, hechoId }`.
    *   El hilo se cierra citando el hecho que lo resuelve, que tiene que existir y estar vivo; como el Director decide antes del post-proceso, eso ocurre a más tardar en el turno siguiente al del hecho.
    *   `cerrarHilo` llama antes a `registrarCambio`.
*   **No reabrir hilos.** `sanearDecision` descarta cualquier referencia a un hilo cerrado.

### §15. Contra los bucles (F10)

*   **Las señales de cada turno** las guarda el post-proceso en `turno.decisionDirector.senales`: la lista de las señales de avance del glosario que dejó ese turno.
    *   No cuentan `personaje_estado`, que se escribe en cada turno por `ultimaAparicion` (`postproceso.ts:321-337`).
    *   Tampoco cuentan los hechos corrientes: casi todos los turnos dejan alguno, porque desde E0 una extracción vacía en un pasaje largo se reintenta.
*   **El contador se deriva de la rama.** La precarga recorre hacia atrás los turnos de la rama activa y cuenta los que tienen `senales` vacío. Como sale de la rama, se rebobina solo.
*   **Llega al Director como dato** («la historia lleva 4 turnos sin avanzar»). Al llegar a `N_bucle`, el Director recibe un aviso. Por encima, tiene que rellenar `rupturaDeBucle` (obligatorio y nullable), que puede ser de tres tipos:
    *   un PNJ que actúa por su cuenta (`pnj`);
    *   un hilo que avanza fuera de escena (`hilo`);
    *   una decisión que se le plantea al protagonista con su coste avisado (`decision`).

    Nunca con un `intento`: las tiradas son solo para acciones que declara el jugador.
*   **El cumplimiento** se comprueba en `sanearDecision`. Si falta la ruptura cuando era obligatoria, se reintenta una vez, como con un JSON inválido, y después se deja una línea en el log.
    *   Una ruptura aplicada cuenta como señal de avance y el contador vuelve a 0.
    *   Una ruptura de tipo `hilo` tiene que dejar además el movimiento del hilo, no un paso vacío.
*   **Lo que no es un bucle:** el jugador que repite a propósito (entrenar, estudiar) con tiradas, que son señales de avance.

### §16. El aviso de gasto (F11)

*   **Umbrales en la configuración:** `AVISO_GASTO_DIA_USD` (2 por defecto) y `AVISO_GASTO_MES_USD` (30 por defecto).
*   **Cuándo se calcula:**
    *   al terminar el post-proceso, con `gastoEntre`, y viaja en el evento `listo`. Así incluye todas las llamadas del turno, también las estimadas de los streams cortados;
    *   también en `GET /api/historias/:id`, para cubrir la conexión que se cerró antes de `listo` y las llamadas de fuera de un turno.

    El día se cuenta en la hora local del servidor.
*   **Sin estado de «ya avisado» en el servidor:**
    *   Al terminar un turno, se avisa si el gasto anterior estaba por debajo del umbral y el posterior lo supera.
    *   Al abrir la historia, el cliente compara con el último aviso visto, que guarda en `localStorage`.
    *   `llamada_modelo` no se rebobina, así que rebobinar no vuelve a disparar el aviso.
*   **En el lector:** una línea en la esquina inferior, que se cierra sola a los 8 segundos o al tocarla, y que a 375 px no tapa el texto.

### §17. La medida previa (F6)

*   **El script.** Un script sin API recorre una copia de `datos/` y mide las cuatro cosas de G7. Sus reglas son versiones reducidas de R1 y R2 y la definición de señal de avance de §15.
*   **El banco de la puerta.** F6 también etiqueta a mano el banco de la puerta, que F9 usará como criterio.
*   **Para qué sirve.** Las cifras de F6 deciden los umbrales *(propuesta)*, el plan B y si R3 y R4 entran en E2.

## Alternatives Considered

### Conocidos del protagonista (§11)

*   **Que el extractor proponga la presentación.**
    *   *Pros:* ya lee la prosa recortada, así que ve si el nombre se dijo.
    *   *Contras:* llega tarde para la puerta, que necesita saber durante el stream si el nombre es libre, y si el post-proceso falla, la presentación se pierde.
    *   *Por qué no:* el Director propone antes de la prosa y la puerta lo confirma durante el stream.
*   **Detectarlo solo con patrones en código.**
    *   *Pros:* gratis y determinista.
    *   *Contras:* tendría que descubrir presentaciones en cualquier frase, y los vocativos sueltos («Orso» dicho a otro) dan falsos positivos.
    *   *Por qué no:* el patrón solo confirma lo que propuso el Director. Se acepta que «todos la llaman X» no se confirme.
*   **Una tabla `presentacion` aparte.**
    *   *Pros:* deja explícito el turno de la presentación.
    *   *Contras:* repite lo que ya da `efecto_turno` y exige otra entrada en la lista blanca.
    *   *Por qué no:* basta una columna en `personaje_estado`.
*   **Sustituir el nombre campo a campo, en cada vía que tiene un id.**
    *   *Pros:* no toca el texto libre.
    *   *Contras:* el nombre también viaja en texto libre (expedientes, hilos, motivos del Director), y esas vías se escapan.
    *   *Por qué no:* una sola puerta de entrada, por coincidencia de texto, cubre todas las vías volátiles.
*   **Guardar los hechos con el epíteto, o con el nombre en texto.**
    *   *Pros:* no hay que cambiar el formato de los hechos.
    *   *Contras:* con el epíteto, el hecho se queda así aunque el personaje se presente. Con el nombre en texto, el extractor tendría que verlo y podría escribirlo.
    *   *Por qué no:* las marcas `{p:id}` resuelven las dos cosas.
*   **Regenerar el bloque estable en cada presentación,** con los nombres de los presentados y los epítetos de los demás.
    *   *Pros:* el bloque estable siempre está al día.
    *   *Contras:* rompe la caché del bloque estable cada vez que alguien se presenta.
    *   *Por qué no:* se reescribe una vez en forma neutra.
*   **Que R2 sustituya el nombre por el epíteto en vez de cortar.**
    *   *Pros:* no se pierde texto.
    *   *Contras:* deja errores de gramática («a el», mayúsculas, concordancias) y dos formas para la misma persona en el mismo pasaje.
    *   *Por qué no:* con la puerta de entrada, las filtraciones se esperan pocas, y F9 mide cuántas quedan por mundo.

### La tirada (§12)

*   **1d20 lineal.**
    *   *Pros:* es simple de leer.
    *   *Contras:* cada punto de modificador mueve la probabilidad un 5 % fijo, así que la diferencia entre personajes pesa igual en todo el rango. Con 2d6, un punto pesa más cerca del centro y los extremos son raros.
    *   *Por qué no:* el autor pidió algo «relativamente consistente y de una impresión realista».
*   **Una tabla de probabilidades por rangos.**
    *   *Pros:* se ajusta fila a fila.
    *   *Contras:* es una tabla más que mantener y razonar por mundo.
    *   *Por qué no:* 2d6 con dos cortes da una curva parecida con tres números.
*   **Cuatro resultados, con «fallo que hace avanzar».**
    *   *Pros:* el fallo abre puertas.
    *   *Contras:* ningún código abre hoy una vía nueva, así que sería solo una instrucción al Narrador, sin comprobar.
    *   *Por qué no:* se aplaza a E3, cuando haya deudas y promesas que lo sostengan.
*   **Un tope fijo para todos los factores.**
    *   *Pros:* limita la generosidad del modelo.
    *   *Contras:* con ±3, una diferencia de -8 o más da fallo sin tirar aunque el plan sea perfecto, contra la regla del autor.
    *   *Por qué no:* anular una fortaleza con un hecho sobre el oponente limita la ventaja a -2.
*   **Cambiar de clave cuando hay ventaja táctica.**
    *   *Pros:* se parece a cómo lo contaría una novela.
    *   *Contras:* el modelo elige la clave nueva, y eso le devuelve margen sobre el resultado.
    *   *Por qué no:* el cálculo se queda en el código.
*   **Que el Director elija la clase de dificultad, o usar la ficha que genera un modelo.**
    *   *Pros:* se adapta a cualquier escena.
    *   *Contras:* devuelve el CUÁNTO al modelo, que tiende a poner «fácil».
    *   *Por qué no:* la dificultad sale de las bandas fijas o del catálogo de obstáculos.
*   **Reutilizar la tirada al regenerar.**
    *   *Pros:* un fallo no se borra regenerando.
    *   *Contras:* regenerar rebobina antes de jugar (`rutas.ts:294-295`), así que haría falta guardar la tirada fuera del rebobinado o leerla del turno descartado.
    *   *Por qué no:* el autor prefiere que rebobinar y regenerar vuelvan a tirar. El riesgo de borrar fallos va a la tabla de riesgos.
*   **Que el extractor encuentre el coste en la prosa, o un catálogo de costes aparte.**
    *   *Pros:* no haría falta decidir el coste en código.
    *   *Contras:* un coste leído de la prosa no dura ni es fiable, y un catálogo aparte duplicaría escrituras que ya existen (objetos, relación, eco).
    *   *Por qué no:* el código elige el coste por la clave y reutiliza esas escrituras.
*   **Un sistema de rol completo,** con árbol de habilidades, críticos y modificadores por equipo.
    *   *Pros:* más profundidad.
    *   *Contras:* mucho más trabajo y más reglas que leer, para un lector que juega de 5 a 8 turnos al día.
    *   *Por qué no:* los rangos de `economia.ts` bastan.

### Contra el «apoderarse» (§13)

*   **Pedirlo en el prompt del Narrador.**
    *   *Pros:* no cuesta nada y ya está hecho.
    *   *Contras:* en OOC se pidió 19 veces y se incumplió.
    *   *Por qué no:* el prompt sigue siendo la primera barrera, pero la garantía tiene que estar en código.
*   **Recortar en el post-proceso, después del stream.**
    *   *Pros:* no añade latencia.
    *   *Contras:* el lector ya ha visto la frase y el texto cambia al recargar. Si el extractor lee la versión cruda, puede guardar actos inventados con una cita válida.
    *   *Por qué no:* rompe la regla de una sola versión del texto.
*   **Quitar solo la frase culpable y seguir.**
    *   *Pros:* el pasaje queda más largo.
    *   *Contras:* deja réplicas que responden a palabras borradas.
    *   *Por qué no:* se corta desde la primera frase culpable hasta el final.
*   **Seguir generando con prefill tras el corte.**
    *   *Pros:* el pasaje no queda corto.
    *   *Contras:* el Narrador lleva el pensamiento siempre activo (`narrador.ts:218`), y la API no acepta prefill con el pensamiento activado. Además, `prefijoRespuesta` no está implementado.
    *   *Por qué no:* no es viable. Una continuación en una segunda llamada sí lo es (ver Open Questions).
*   **Un detector que llama a un modelo.**
    *   *Pros:* entiende formas que una lista no cubre.
    *   *Contras:* añade latencia y coste a cada frase, y no es determinista ni reproducible.
    *   *Por qué no:* se prefiere una función pura medida en un banco, como `validarHechos`.
*   **Un detector solo léxico, que no mira la entrada del jugador.**
    *   *Pros:* es más sencillo.
    *   *Contras:* cortaría cada vez que el Narrador cuenta lo que el jugador escribió, que es lo normal.
    *   *Por qué no:* lo permitido sale de la entrada del jugador y del acto de la tirada.
*   **Permitir el acto por frase entera.**
    *   *Pros:* es más simple.
    *   *Contras:* una frase que menciona el acto podría colar otros verbos bloqueados.
    *   *Por qué no:* se juzga por cláusula.

### Lo resuelto y los bucles (§14, §15)

*   **Reducir G11 a hechos e hilos.**
    *   *Pros:* es más barato.
    *   *Contras:* el caso de Elena vuelve por la ficha o por la situación actual.
    *   *Por qué no:* los estados son efectos.
*   **Comparar palabras en el estado de texto libre.**
    *   *Pros:* cuesta poco.
    *   *Contras:* basta un sinónimo para saltárselo.
    *   *Por qué no:* no cubre el fallo.
*   **Contar como consecuencia cualquier escritura, o contar por tabla.**
    *   *Pros:* no hay que guardar nada más.
    *   *Contras:* `personaje_estado` se escribe en cada turno, casi todos los turnos dejan hechos, y una presentación o un cambio grave comparten tabla con los cambios corrientes.
    *   *Por qué no:* cada turno guarda sus señales.
*   **Romper el bucle con un intento.**
    *   *Pros:* fuerza una consecuencia.
    *   *Contras:* el Director tendría que inventar una acción del protagonista.
    *   *Por qué no:* el bucle se rompe con presión del mundo.
*   **Un contador de bucles guardado aparte, fuera del rebobinado.**
    *   *Pros:* es más rápido de leer.
    *   *Contras:* repetiría la excepción de la deriva de urgencia, que ya rompe «rebobinar lo deshace todo».
    *   *Por qué no:* se deriva de la rama.
*   **Tablas separadas para apodos, deudas, preguntas y bucles.**
    *   *Decisión:* aplazado a E3, con el resto de los personajes vivos.

### El aviso de gasto (§16)

*   **Un tope diario que bloquea,** como proponía E0-E1.
    *   *Pros:* el gasto nunca pasa del tope.
    *   *Contras:* corta la lectura a mitad de una escena, y el gasto real va muy por debajo del presupuesto.
    *   *Por qué no:* el autor pidió «que me avise y continúe igualmente».
*   **Un estado de «ya avisado» guardado en el servidor.**
    *   *Pros:* es explícito.
    *   *Contras:* es otra tabla fuera del rebobinado.
    *   *Por qué no:* comparar el gasto antes y después del turno, y el último aviso visto en el cliente, da lo mismo sin estado.

### Cómo se entrega

*   **Las cuatro partes como una sola hipótesis.**
    *   *Pros:* menos fases.
    *   *Contras:* si la partida decepciona, no se sabe qué parte falló.
    *   *Por qué no:* cada parte tiene su meta y su criterio de paso (F6 a F11).

## Decisiones del autor

Las decisiones del brainstorm están en [concepts_brief.md](../../concepts_brief.md), en «Decisiones ya tomadas por el autor». Las del borrador y la revisión se tomaron en la sesión de diseño.

| Fecha | Decisión | Dónde se aplica |
|---|---|---|
| 2026-11-20 | Definición de apoderarse y de presentado | Glosario, §11, §13 |
| 2026-11-20 | Orden de fases F6-F11; «bajar el coste» queda aparcado | Overview, Non-Goals |
| 2026-11-20 | Dado ajustado por atributos y dificultad, determinista con mucha diferencia, factores tácticos de lista cerrada | §12 |
| 2026-11-20 | Avisar del gasto y seguir | §16 |
| 2026-11-21 | El Director propone la presentación | §11 |
| 2026-11-21 | 2d6 en campana, «relativamente consistente y de una impresión realista» | §12 |
| 2026-11-21 | Los estados que se resuelven son efectos | §14 |
| 2026-11-21 | Tres resultados de tirada | §12 |
| 2026-11-21 | Anular una fortaleza limita la ventaja del rival | §12 |
| 2026-11-21 | Rebobinar y regenerar vuelven a tirar | §12 |

## Non-Functional Requirements

*   **Latencia.** La puerta de salida añade como mucho la duración de una frase al primer fragmento. La puerta de entrada y `resolverIntento` son funciones puras y no se notan. Solo el plan B, si se adopta, añade una llamada, y solo en los turnos cortados.
*   **Coste de la etapa.**
    *   Los turnos cuestan como hoy, unos 0,10 USD.
    *   El banco `--reservados`, alrededor de 1 USD.
    *   Las partidas de F7 a F11, de 6 a 10 turnos cada una, unos 5 USD.
    *   La partida de cierre, de 30 turnos, unos 3 USD.

    En total, unos 10 USD. Cada gasto se aprueba por fase.
*   **Compatibilidad.**
    *   Las decisiones guardadas siguen validando: los arrays nuevos llevan `.default([])`, y los campos nullable se aceptan ausentes al leer.
    *   Las partidas existentes reciben el relleno de presentaciones, y su `cabecera.estado` queda «sin verificar».
*   **Vuelta atrás.**
    *   Las migraciones solo añaden columnas y tablas.
    *   Cada fase se une a `master` por separado.
    *   Las biblias y los bloques estables neutros se versionan en git.
    *   Antes de cualquier prueba que arranque el servidor, se copia `datos/`.
*   **Seguridad.**
    *   Los costes sociales y de rumor pasan por la guardia de menores.
    *   `turno.puerta` y las marcas `{p:id}` no viajan al jugador sin pasar por la puerta de entrada.

## Riesgos y mitigaciones

| Riesgo | Señal | Mitigación |
|---|---|---|
| El Director concede factores con generosidad y todo vuelve a salir bien | La distribución de factores y del tipo de apoyo en G10 | Los factores que anulan exigen un hecho sobre el oponente; como mucho un factor por cita del jugador |
| R1 corta de más y deja pasajes cortos | Los pasajes por debajo de `M_palabras` | El banco con sinónimos y cláusulas; el plan B |
| R2 corta de más, sobre todo en U.A., donde el modelo conoce el canon | Los cortes de R2 por mundo en F9 | El bloque estable neutro; «Conocido antes como»; `conocidoDesdeElInicio` |
| El Director cumple la ruptura de bucle con un paso vacío | Rupturas sin una señal de avance distinta | La ruptura de tipo `hilo` exige movimiento; revisión en la partida de cierre |
| Regenerar borra fallos sin coste | Las regeneraciones tras un fallo, en `llamada_modelo` y en el árbol de turnos | Decisión aceptada por el autor; se mide en el cierre |
| Fichas «sin verificar» que nunca reciben un efecto | El número de entidades sin efecto tras 10 turnos | El extractor propone efectos para los presentes |
| El aviso de gasto infravalora los turnos cortados | La diferencia con la consola en F9 | Se estima el pensamiento, con cota superior |
| Fallar demasiado frustra al lector | La tasa de fallos y la impresión del autor tras jugar | Los cortes viven en `mundo.json` y se ajustan sin código |

## Open Questions

*   **Umbrales de los objetivos (G9, G10, G12).** Las cifras marcadas *(propuesta)* necesitan la confirmación del autor, y se fijan antes de F8 con los datos de G7.
*   **Plan B cuando la puerta corta muy pronto.** Si el pasaje queda por debajo de `M_palabras`, hay tres opciones:
    *   dejarlo corto;
    *   retener el primer párrafo y regenerar en silencio;
    *   pedir una continuación en una segunda llamada al Narrador, con el texto recortado como contexto y la instrucción de no decidir por el protagonista. La continuación pasa otra vez por la puerta, con un intento como mucho.

    Se decide con los datos de G7.
*   **La puerta va por frase** (§13). Es la decisión del borrador, porque añade menos latencia y corta menos texto que ir por párrafo. Falta que el autor la confirme.
*   **El fallo da más progreso** (+50 % *(propuesta)*, §12). Falta que el autor lo confirme.
*   **Los hechos inventados en la prosa (fallos 6 y 7).** La puerta podría cubrirlos con R3 (nada sobre el pasado del protagonista sin un hecho detrás) y R4 (nada que contradiga los datos fijos o los anclados). Que entren en E2 o esperen depende del coste de los falsos positivos, que se mide en G7.

## Detailed Implementation Plan

### Fases

Cada fase termina con `npm run typecheck` y `npx vitest run <las pruebas de la fase>`, y la siguiente no empieza sin cumplir su criterio de paso. Cada fase deja la rama lista para unirse a `master` y se valida con una partida real contra la API antes de unir. La numeración de los puntos sigue a la de E0-E1 (desde el 41).

- **F6, medir (sin API):** puntos 41 y 42.
  - **Criterio de paso:** el informe de G7 sobre una copia de `datos/`, con sus cuatro medidas, y el banco de la puerta etiquetado.
  - Con esas cifras, el autor fija los umbrales marcados como *(propuesta)*. Después juega unos turnos.
- **F7, conocidos del protagonista:** puntos 43 a 47.
  - **Criterio de paso:** G8 en las pruebas, con 0 nombres no presentados en los mensajes del Narrador, del extractor y de las sugerencias, y en la API. Además, los casos «nombre» del conjunto reservado a 0 (`--reservados`, con gasto aprobado).
- **F8, la tirada:** puntos 48 a 52.
  - **Criterio de paso:** una simulación pura de 10 000 tiradas por modificador que cuadra con la fórmula, y las pruebas de la táctica que anula, de los factores descartados, de la tirada nueva al regenerar y del coste.
  - En la partida real: al menos un coste que sigue activo `K` turnos después, y 0 cifras en el prompt del Narrador.
- **F9, la puerta de salida:** puntos 53 a 56.
  - **Criterio de paso:** G9 en el banco de la puerta y en su conjunto reservado.
  - En la partida real: todo pasaje por debajo de `M_palabras` queda registrado, con los cortes de R2 por mundo.
- **F10, lo resuelto y los bucles:** puntos 57 a 60.
  - **Criterio de paso:** el caso de Elena reproducido en una prueba por las dos vías (el efecto y la situación actual), y el contador probado con rebobinado y con ruptura.
- **F11, el aviso de gasto:** puntos 61 y 62.
  - **Criterio de paso:** el aviso sale una vez por día y por mes, no vuelve al rebobinar, sale al reabrir si se perdió y se ve en el móvil a 375 px.
- **Cierre de E2:** la suite completa una vez (`npx vitest run`), la partida real larga del Verification Plan y el punto 63.

### Target Files to Create/Modify

**Medir (F6)**

#### 41. `packages/server/eval/medir-e2.ts` (Create)

*   **Fase**: F6.
*   **Type / Scope**: script sin API (`npm run medir:e2 -- <copia de datos>`).
*   **Proposed Changes**:
    - Recorre la prosa guardada de las ramas activas y mide las cuatro cosas de G7:
      1. las frases con verbos de voluntad o de mente en segunda persona que no salen de la entrada del jugador, con una versión reducida de R1, y una muestra de 40 para revisarla a mano;
      2. los nombres que aparecen antes de su primera presentación aparente;
      3. las rachas de turnos sin señales de avance, reconstruidas a partir de `efecto_turno` con la definición de §15;
      4. las entradas con un verbo de tentativa.
    - Escribe un informe en Markdown en el scratchpad. No toca la copia de origen.

#### 42. `packages/server/eval/puerta/casos.ts` y `puerta/pasar.ts` (Create)

*   **Fase**: F6 (los casos) y F9 (la pasada).
*   **Type / Scope**: banco etiquetado de la puerta.
*   **Proposed Changes**:
    - **Tamaño:** al menos 240 frases sacadas de la prosa real, con al menos 80 que hay que bloquear.
    - **Cada caso** lleva la entrada del jugador de su turno, el acto de la tirada si lo hay, y una etiqueta, `bloquear` o `permitir`, con su motivo.
    - **Lo que cubren:**
      - los ejemplos del autor;
      - el dativo involuntario y la percepción;
      - el eco de lo que escribió el jugador;
      - el acto contado con sinónimos y las cláusulas mezcladas;
      - los nombres que son palabras («Mira, ahí viene»);
      - las presentaciones dentro y fuera de una réplica.
    - **Conjunto reservado:** 60 frases, al menos 20 de ellas positivas, que solo se pasan al cerrar F9.
    - **`pasar.ts`** pasa `validarPasaje` y da la precisión, la sensibilidad y la lista de fallos, con el formato de `eval/informe.ts`.

**Conocidos del protagonista (F7)**

#### 43. `packages/server/src/db/schema.sql`, `db/migrate.ts` y `db/repos/personaje.ts` (Modify)

*   **Fase**: F7.
*   **Proposed Changes**:
    - Columna `personaje_estado.presentado_en_turno` (null por defecto).
    - La migración incluye el relleno idempotente de §11: el nombre dicho en la prosa mostrada.
    - `presentadosEnRama` y `presentar`. `presentar` llama antes a `registrarCambio`.

#### 44. `packages/shared/src/types/mundo.ts`, `server/src/worlds/` y `worlds/*/` (Modify)

*   **Fase**: F7.
*   **Proposed Changes**:
    - `fijos.epiteto: string`, `fijos.nombreEsPalabra: boolean` y `fijos.conocidoDesdeElInicio: boolean` (false por defecto).
    - El cargador da un error fatal si dos epítetos de un mundo coinciden.
    - Los epítetos de los tres mundos, escritos a mano sin contradecir la biblia. En U.A. son neutros y no aluden al físico.
    - El bloque estable de los tres mundos se reescribe en forma neutra, sin cambiar su contenido: la biblia, la premisa, el tono, `reglasNarrativas` (en U.A., `mundo.json:27,30`) y las instrucciones y ejemplos de `engine/prompts/narrador.ts`.

#### 45. `packages/shared/src/types/director.ts` y `engine/prompts/director.ts` (Modify)

*   **Fase**: F7.
*   **Proposed Changes**:
    - `DecisionDirector.presenta: string[]`, obligatorio, con `.default([])`.
    - El prompt explica cuándo proponer una presentación: el personaje va a decir su nombre, o alguien presente se lo va a decir.
    - `sanearDecision` descarta los ids que no están presentes.

#### 46. `packages/server/src/engine/conocidos.ts` (Create)

*   **Fase**: F7.
*   **Proposed Changes**:
    - `velarNombres(texto, conocidos, personajes)` es la puerta de entrada (§11).
    - `marcarMenciones` y `mostrarMenciones` gestionan las marcas `{p:id}`: el extractor las recibe y las escribe, y al mostrar se cambian por el nombre o el epíteto.
    - `aplicarPresentaciones(db, turnoId, confirmadas)` guarda las presentaciones confirmadas. En F7, antes de que exista la puerta, busca el nombre dentro de una réplica en la prosa guardada.
    - Se llama después de `guardarTurno` en `turno.ts`.

#### 47. Dónde se aplica la puerta de entrada (Modify)

*   **Fase**: F7.
*   **Proposed Changes**:
    - **`velarNombres`** se aplica a la parte volátil ya montada en `engine/prompts/narrador.ts` y `engine/prompts/sugerencias.ts`.
    - **Un gancho `onSend` de Fastify** en `rutas.ts` la aplica a toda respuesta JSON de `/api/historias/*`. `/api/mundos/:id/personajes` devuelve el epíteto de quien no es `conocidoDesdeElInicio`.
    - **El extractor** (`engine/prompts/extractor.ts`) recibe y escribe marcas `{p:id}`. El post-proceso guarda los hechos con sus marcas.
    - **La regla 2** de `engine/memoria/validar-hechos.ts` compara por id.
    - **El expediente de cada presentado** lleva «Conocido antes como: <epíteto>».
    - **Pruebas** (`tests/conocidos.test.ts`):
      - un recorrido por el bloque estable, por cada mensaje del Narrador, del extractor y de las sugerencias, y por cada respuesta de la API, buscando el nombre de un no presentado: tiene que dar 0;
      - un hecho guardado antes de la presentación que después se muestra con el nombre;
      - «Mira» como imperativo, que no se sustituye;
      - el error del cargador con dos epítetos iguales.

**La tirada (F8)**

#### 48. `packages/shared/src/types/director.ts` y `engine/prompts/director.ts` (Modify)

*   **Fase**: F8.
*   **Proposed Changes**:
    - `DecisionDirector.intento`: obligatorio y nullable, con `{ clave, oposicion, acto, factores[] }`.
    - El prompt explica cuándo hay una acción incierta declarada por el jugador, cómo se elige el obstáculo del catálogo y cómo se cita el apoyo de cada factor.
    - `sanearDecision` aplica las comprobaciones de §12.

#### 49. `packages/server/src/engine/tirada.ts` (Create)

*   **Fase**: F8.
*   **Proposed Changes**:
    - `resolverIntento(intento, bandas, obstaculo, efectosActivos, mundo, semilla)`: pura. Devuelve `{ resultado, coste | null, modificador, dados | null }`, y aplica en este orden:
      1. la dificultad;
      2. la diferencia en pasos;
      3. el límite de la táctica que anula;
      4. los factores con su tope;
      5. los efectos activos;
      6. 2d6 con los cortes y el margen;
      7. el coste por la clave.
    - `semillaDe(turnoId, clave)`: un hash estable sobre el id del turno nuevo y un generador pseudoaleatorio con semilla. No usa `Math.random`.
    - `textoDeResultado`: el resultado en palabras para el Narrador, sin cifras.

#### 50. `packages/shared/src/types/mundo.ts`, `worlds/*/mundo.json` y `personajes.json` (Modify)

*   **Fase**: F8.
*   **Proposed Changes**:
    - En `mundo.json`:
      - `sistema.tirada`: los cortes, el margen, el tope de los factores y el límite de la táctica que anula (-2);
      - `sistema.costesPorClave`: qué familia de coste da cada eje;
      - `obstaculos`: id, descripción, clase y claves admitidas, por lugar o por tipo de acto;
      - el catálogo de tipos de efecto, con su duración por defecto.
    - En `personajes.json`, `fijos.bandas`: una banda por eje para cada personaje que pueda oponerse, escrita a mano sin contradecir la biblia.

#### 51. `db/schema.sql`, `db/repos/efecto-estado.ts` y `engine/turno.ts` (Modify / Create)

*   **Fase**: F8.
*   **Proposed Changes**:
    - **La tabla `efecto` de §14**, con su entrada en `CLAVES_POR_TABLA`, y su repo: `abrirEfecto`, `resolverEfecto` y `efectosActivos`.
    - **La tirada** se guarda en `turno.decisionDirector.tirada`, sin tabla nueva.
    - **En `turno.ts`**, `resolverIntento` va entre `resolverRitmo` (:175) y `montarContextoNarracion` (:187), y `aplicarIntento` después de `guardarTurno` (:279), con `rechazoDeMenores` en los costes sociales y de rumor.
    - **En `postproceso.ts`**, el protagonista sale de los esfuerzos del extractor cuando hubo tirada en el turno.

#### 52. `engine/registro-texto.ts`, `web/src/componentes/Registro.tsx` y pruebas (Modify / Create)

*   **Fase**: F8.
*   **Proposed Changes**:
    - Una línea en la pestaña Registro por cada tirada.
    - `tests/tirada.test.ts` comprueba:
      - la simulación de 10 000 tiradas por modificador;
      - la semilla estable para un mismo turno;
      - que regenerar por `/api/turnos/:id/regenerar` vuelve a tirar;
      - el margen determinista;
      - la táctica que anula con los números del CUJ 3, y que se descarta si el hecho no trata del oponente;
      - el límite de un factor por cita;
      - el coste por clave, que dura y se rebobina;
      - la guardia de menores en los costes;
      - que no viajan cifras al Narrador.

**La puerta de salida (F9)**

#### 53. `packages/server/src/engine/puerta/validar-pasaje.ts` (Create)

*   **Fase**: F9.
*   **Proposed Changes**:
    - `validarPasaje(frase, contexto)` devuelve `{ ok } | { ok: false, regla, motivo }`, junto con las presentaciones confirmadas y si se contó el acto.
    - Los detectores son un array con R1 y R2. R3 y R4 solo entran si las aprueba G7.
    - R1 parte la frase en cláusulas (por comas y conjunciones) y juzga cada verbo en segunda persona.
    - Las listas de verbos y lemas viven en `puerta/lexico.ts`. La división en frases reutiliza la de `validar-hechos.ts`, donde el guion de diálogo no corta la frase.

#### 54. `engine/turno.ts`, `engine/narrador.ts`, `llm/anthropic.ts` y `db/repos/llamada.ts` (Modify)

*   **Fase**: F9.
*   **Proposed Changes**:
    - **El búfer:** un búfer de frases entre `narrar()` y el `yield` (:207-215).
    - **La cancelación del stream, que hoy no existe:**
      - `llm/anthropic.ts` acepta una señal de cancelación;
      - `narrador.ts` la expone;
      - al primer rechazo, `turno.ts` cancela el stream y deja de emitir.
    - **El registro del gasto:**
      - columna `llamada_modelo.estimado` (boolean, false por defecto);
      - al cancelar, la salida se estima con el texto y el pensamiento recibidos, o con la cota superior del pensamiento si no llega.
    - **La deuda de narración:** si se corta antes de contar el acto o el resultado, se guarda en `turno.puerta`, y `montarContextoNarracion` la añade al turno siguiente como «Queda por contar».
    - **`guardarTurno`** recibe la prosa recortada.

#### 55. `db/schema.sql` y `db/repos/turno.ts` (Modify)

*   **Fase**: F9.
*   **Proposed Changes**:
    - Columna `turno.puerta` (jsonb, null por defecto), con la prosa cruda, la regla, el motivo y la deuda de narración.
    - Ninguna consulta hacia el lector la devuelve, y una prueba lo comprueba.

#### 56. `packages/server/tests/puerta.test.ts` (Create)

*   **Fase**: F9.
*   **Proposed Changes**:
    - Una prueba por cada regla, que falla si se quita la regla.
    - El corte deja una sola versión del texto en `turno.prosa`, en el extractor y en `ultimosTurnos`.
    - La presentación confirmada dentro de una réplica y el nombre cortado fuera de ella.
    - El permiso del acto por cláusula.
    - La deuda de narración, que llega al turno siguiente.
    - El CUJ 2 de punta a punta, con el Narrador simulado.

**Lo resuelto y los bucles (F10)**

#### 57. `engine/prompts/extractor.ts` y `engine/postproceso.ts` (Modify)

*   **Fase**: F10.
*   **Proposed Changes**:
    - **`supera`:** cada hecho lo lleva, obligatorio (null o un id). El post-proceso comprueba que los dos hechos comparten entidad y que el antiguo sigue vivo, y llama a `marcarSuperado` (`db/repos/memoria.ts:198`) con `registrarCambio`.
    - **`efectos`:** obligatorio, con `.default([])`, y cada elemento con su `causa`. Sus citas pasan por `validarHechos`. Se aplica la regla de no reabrir sin causa, y `aplicarIntento` queda exento.
    - **`cabecera.estado`** se calcula a partir de los efectos activos. En las partidas existentes, el texto libre actual se conserva marcado «sin verificar».
    - **`situacionActual`** se filtra contra los efectos resueltos.
    - **El Narrador** recibe los efectos activos en palabras (`engine/prompts/narrador.ts`).
    - **Las señales del turno** se guardan en `turno.decisionDirector.senales`.

#### 58. `shared/src/types/director.ts`, `engine/director.ts` y `db/repos/hilo.ts` (Modify)

*   **Fase**: F10.
*   **Proposed Changes**:
    - `DecisionDirector.hiloQueSeCierra`: obligatorio y nullable.
    - `DecisionDirector.rupturaDeBucle`: obligatorio y nullable, con `{ tipo: 'pnj' | 'hilo' | 'decision', descripcion }`.
    - `cerrarHilo` llama antes a `registrarCambio`.
    - `sanearDecision`:
      - rechaza las referencias a hilos cerrados;
      - comprueba que la ruptura está cuando era obligatoria, y reintenta una vez si falta.

#### 59. `packages/server/src/engine/precarga.ts` y `engine/prompts/director.ts` (Modify)

*   **Fase**: F10.
*   **Proposed Changes**:
    - `turnosSinAvance(db, rama)` cuenta los turnos con `senales` vacío.
    - La precarga resuelve los efectos que vencen en el turno, con `registrarCambio`.
    - El Director recibe la cifra, porque él sí ve cifras: un aviso al llegar a `N_bucle` y la obligación al pasarlo.

#### 60. `tests/resuelto.test.ts` y `tests/bucles.test.ts` (Create)

*   **Fase**: F10.
*   **Proposed Changes**:
    - **El caso de Elena** (CUJ 4), por las dos vías: el efecto y la situación actual.
    - **Los efectos:**
      - un efecto con `causa` válida sí se reabre;
      - un `herido` de una tirada tras una herida curada sí se abre;
      - la caducidad lo resuelve en su turno.
    - **Rebobinar** deshace el efecto resuelto, la superación y el cierre del hilo.
    - **El contador** (CUJ 5):
      - no sube con turnos que solo escriben `personaje_estado` o hechos corrientes;
      - la ruptura lo devuelve a 0;
      - sube y baja con el rebobinado;
      - entrenar con tiradas no cuenta como bucle.

**El aviso de gasto (F11)**

#### 61. `config.ts`, `engine/turno.ts`, `servicios/historia.ts` y `shared/src/types/api.ts` (Modify)

*   **Fase**: F11.
*   **Proposed Changes**:
    - Los umbrales `AVISO_GASTO_DIA_USD` (2) y `AVISO_GASTO_MES_USD` (30).
    - El evento `listo` gana `aviso: { periodo, usd } | null`, calculado con `gastoEntre` comparando el gasto antes y después del turno.
    - `GET /api/historias/:id` devuelve el gasto del día y del mes, para que el cliente detecte un umbral cruzado que no vio.

#### 62. `web/src/componentes/AvisoGasto.tsx` y `Lector.tsx` (Create / Modify)

*   **Fase**: F11.
*   **Proposed Changes**:
    - Una línea en la esquina inferior, que se cierra sola a los 8 segundos o al tocarla, y no tapa el texto a 375 px.
    - El último aviso visto se guarda en `localStorage`, dentro de un try/catch.
    - Se prueba en el navegador con un servidor propio y una clave temporal.

**Cierre**

#### 63. `CLAUDE.md` y `docs/DECISIONES-DE-LA-NOCHE.md` (Modify)

*   **Fase**: cierre.
*   **Proposed Changes**:
    - En CLAUDE.md, los principios nuevos:
      - la puerta de salida y una sola versión del texto;
      - la puerta de entrada y las marcas `{p:id}`;
      - el dado lo tira el código, y la dificultad sale de los datos;
      - los estados son efectos y no se reabren sin causa.
    - En DECISIONES, una sección por fase con sus cifras.

### Verification Plan

*   **Compilation/Build:** `npm run typecheck` al final de cada fase.
*   **Unit Tests:** `npx vitest run <las pruebas de la fase>` en cada fase. En el cierre, una vez, la suite completa.
*   **Test Coverage Requirement:** cada regla de la puerta, cada comprobación de `sanearDecision` y del post-proceso, y cada escritura nueva con `registrarCambio` tienen una prueba que falla si se quitan.
*   **Bancos:**
    *   **F9:** el banco de la puerta, con su conjunto reservado.
    *   **F7:** `npm run eval:extractor -- --reservados`, que gasta API y necesita la aprobación del autor.
*   **E2E/Integration:**
    *   **Procedimiento:**
        1. Antes de arrancar nada, `curl http://localhost:8787/api/historias`. Si el autor tiene un servidor en marcha, no se arranca otro.
        2. Se copia `datos/` en el scratchpad y se arranca un servidor propio con una clave temporal.
        3. Al terminar, se borran las partidas de prueba.
    *   **Por fase:** una partida corta contra la API (de 6 a 10 turnos) que pase por su CUJ.
    *   **En el cierre:** una partida de 30 turnos en el isekai o en el tren que pase por los seis CUJs. Después, `npm run coste` para el gasto por paso.
    *   **Para el autor:** que juegue unos cuantos turnos él mismo, como pidió en el brainstorm.
