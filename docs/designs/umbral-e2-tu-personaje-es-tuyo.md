# Umbral E2: tu personaje es tuyo y puede fallar

*   **Autor:** Sergio Moreno
*   **Estado:** revisado (EGM, etapas 5 a 9 y segunda ronda de la 9); listo para planificar F6
*   **Fecha:** 2026-11-21
*   **Predecesores:**
    *   [umbral-e0-e1-medir-y-memoria.md](umbral-e0-e1-medir-y-memoria.md): E0 y E1, cerrados.
    *   [concepts_brief.md](../../concepts_brief.md): la lluvia de ideas de E2.
    *   [referencia-ooc.md](../brainstorm/referencia-ooc.md): lo que gustó y lo que falló en las partidas del autor en OOC (ooc.ai) y en c.ai (character.ai).

Este documento continúa la numeración del de E0-E1: secciones desde la §10, objetivos desde G7, fases desde F6 y puntos del plan detallado desde el 41. A diferencia de E0-E1, aquí los títulos de las secciones técnicas llevan su número.

--------------------------------------------------------------------------------

## Overview

Umbral es una novela interactiva en español para un solo lector, el autor. Se juega sobre todo en el móvil, de 5 a 8 turnos en un día normal, a unos 0,10 USD por turno. Eso son entre 15 y 24 USD al mes, por debajo de los 50 de presupuesto, así que en E2 el coste no manda: manda la calidad.

E0 midió el coste. E1 dejó una memoria fiel: un validador de hechos con cita literal, datos fijos de los personajes y la guardia de menores en código.

E2 ataca lo que más decepcionó al autor en sus 14 partidas de OOC y sus 6 de c.ai, y conserva lo que le gustó. Tiene cuatro partes:

1. **El código protege al protagonista.** La prosa no decide lo que dice ni lo que hace el personaje del jugador, y nadie usa un nombre que el protagonista no ha oído.
2. **El código decide si una acción sale bien o mal**, con un dado ajustado al atributo y a una dificultad sacada de los datos, con factores tácticos y con costes que duran.
3. **Lo resuelto no se reabre y la historia no se atasca.** Un hecho superado queda superado, un estado curado no vuelve sin causa, un hilo cerrado no se reabre, y varios turnos seguidos sin avance obligan a que pase algo en el mundo.
4. **Un aviso de gasto**, diario y mensual, que avisa y deja seguir.

Antes de construir, E2 mide en las partidas de Umbral cuánto ocurre cada fallo, porque las frecuencias que se conocen son de OOC y c.ai.

**Las fases:**
*   F6, medir (sin API);
*   F7, conocidos del protagonista (§11);
*   F7b, la cabecera de cada turno y el calendario (§11b);
*   F8, la tirada (§12);
*   F8b, personajes nuevos (§12b);
*   F9, la puerta de salida (§13);
*   F10, lo resuelto y los bucles (§14 y §15);
*   F11, el aviso de gasto (§16).

Cada fase tiene su criterio de paso en el plan detallado. Los datos completos de E2 se escriben para un mundo, *La séptima invocación* (decisión del autor). Los otros dos reciben lo mínimo para no romperse.

### Cómo funciona hoy un turno

Cada turno pasa por estas piezas, en este orden (todas en `packages/server/src/engine/`):

1. **Precarga** (`precarga.ts`): reúne lo que necesita el turno, que es la escena, los presentes, los hechos recuperados de la memoria y los hilos.
2. **Director** (`director.ts`): un modelo que devuelve un JSON validado con Zod. Decide quién está, qué pasa, qué hilo empuja y quién sale. Ve cifras (relaciones, atributos), pero no escribe prosa.
3. **`sanearDecision`**: una función pura que descarta de la decisión lo imposible, como un personaje que no está o un hilo que no existe.
4. **Narrador** (`narrador.ts`): otro modelo, que escribe la prosa en segunda persona y en streaming. Nunca ve cifras: le llegan en palabras. Su prompt tiene dos partes:
   *   un **bloque estable**, cacheado, con la **biblia** del mundo (`worlds/<mundo>/biblia.md`), la premisa, el tono y las reglas narrativas;
   *   una **parte volátil**, que cambia en cada turno, con la escena, los presentes y los últimos turnos.
5. **`guardarTurno`**: guarda la prosa en la tabla `turno`.
6. **Post-proceso** (`postproceso.ts`): una serie de pasadas que, si fallan, no invalidan el turno.
   *   El **extractor**, un modelo, lee la prosa y propone hechos con su cita literal. `validarHechos` los comprueba antes de guardarlos.
   *   El extractor también propone el **estado de cada ficha** («herida», «agotada»…) y su **situación actual**, las dos en texto libre, y nombra los **esfuerzos** de cada personaje, que suben sus atributos.
   *   Le siguen las sugerencias para el siguiente turno, los ecos y la pestaña Registro.

**Historias, ramas y rebobinado.** Una historia es un árbol de turnos, y la rama activa es el camino que se está leyendo. Rebobinar vuelve a un turno anterior y deshace todo lo que pasó después. «Regenerar» un turno lo rebobina y lo vuelve a jugar; el turno descartado sigue existiendo como hermano.

Para que esto funcione, cada escritura dentro de un turno llama antes a `registrarCambio(db, turnoId, tabla, claves)`, que guarda el valor anterior de la fila en `efecto_turno`. Rebobinar recorre esos registros hacia atrás y restaura los valores. Solo se pueden registrar las tablas de la lista blanca de `db/repos/efecto.ts` (`CLAVES_POR_TABLA`), y `efecto_turno.turno_id` exige que el turno ya exista. La única excepción conocida es la deriva de urgencia de los hilos (`postproceso.ts:395-397`), que no se deshace.

**Atributos y rangos.** Cada atributo de una ficha es un valor de 0 a 100. `letraDe` lo traduce a una letra según las bandas del mundo, de F, la peor, a S o SS, la mejor. Cada letra se parte en tres tercios: «-», sin signo y «+». Así, 22 puede ser «E-».

Cuando el extractor nombra un esfuerzo, `subidaAtributo(talento, valor)` calcula cuánto sube el valor: menos cuanto más alto es y más cuanto más talento tiene el personaje.

**Mundos.** Hay tres:
*   *El último tren*, con los ejes nervio, maná, labia y resistencia;
*   *La séptima invocación*, un isekai, con cuerpo, destreza, maná y espíritu;
*   U.A. (`ua-el-asiento-vacio`), con potencia, control, aguante e instinto. Aquí los estudiantes son menores.

### Glosario

*   **QUÉ y CUÁNTO:** el primer principio del proyecto. Los modelos dicen qué pasa; el código decide cuánto y comprueba que sea posible.
*   **Apoderarse del protagonista:** que la prosa decida cómo responde de palabra o haga una acción por él. Se admiten, aunque conviene evitarlas, las reacciones o los gestos pequeños coherentes con el personaje («se te escapa una risa», «te tiemblan las manos»). *(Definición del autor.)*
*   **Presentado:** un personaje queda presentado para el protagonista cuando dice su nombre delante de él, o cuando otro lo dice refiriéndose a él. Hasta entonces, el protagonista solo lo conoce por un epíteto («el hombre del jubón verde»). *(Definición del autor.)*
*   **Conocidos:** los personajes presentados al protagonista en la rama activa.
*   **Alias:** en los datos actuales (`fijos.alias`) conviven dos cosas:
    *   un alias en minúscula o con artículo («el doctor», «la archimaga») es un epíteto;
    *   un alias con mayúscula («All Might», «Eraser Head») es un nombre.
*   **Eje:** un atributo del sistema de un mundo (cuerpo, maná…), definido en `mundo.json`.
*   **Clave:** el eje con el que se resuelve una tirada.
*   **Banda y paso de banda:** cada tercio de letra («E-», «E», «E+») es una banda. La distancia entre dos bandas se cuenta en pasos: de E- a D+ hay cinco.
*   **Rango:** la letra con su signo, por ejemplo «E-». Ya existe en `engine/economia.ts`.
*   **Oposición:** contra qué se tira. Es un personaje presente con bandas fijas, un obstáculo con nombre del mundo o, si no hay ninguno, la clase `normal`.
*   **Obstáculo:** una entrada del catálogo `sistema.obstaculos` de `mundo.json`, ligada a un lugar (la puerta del archivo, el paso helado), con su clase de dificultad. Cada clase tiene una banda de referencia: `facil` = E, `normal` = D, `dificil` = C, `extremo` = B *(propuesta)*.
*   **Tirada:** la resolución en código de una acción con resultado incierto que declara el jugador. Usa 2d6 ajustados por la diferencia de bandas y por los factores tácticos, y es determinista con un modificador final de ±5 o más. *(Decisión del autor.)*
*   **Factor táctico:** una ventaja o desventaja de una lista cerrada (preparación, debilidad conocida, fortaleza anulada, terreno, sorpresa, número), apoyada en un hecho guardado o en una cita de lo que escribió el jugador.
*   **Coste:** lo que deja un éxito con coste o un fallo: un efecto, un cambio de relación o un objeto perdido. Lo elige el código según la clave (§12).
*   **Efecto:** un estado con tipo de un personaje que se abre y se resuelve: enfermo, herido, cansado, delatado, maldito… Se guarda en la tabla `condicion`. Puede nacer de una tirada (como coste) o de la historia, si lo propone el extractor con su cita y su causa. Un efecto resuelto no se reabre sin causa.
*   **Entrada normalizada:** la entrada del jugador en minúsculas, sin puntuación y sin espacios repetidos.
*   **Puerta de salida:** el punto entre el Narrador y el móvil donde el código comprueba cada frase antes de mostrarla. Sus reglas son R1 (el protagonista) y R2 (los nombres), en §13.
*   **Puerta de entrada:** el punto donde se monta cada mensaje hacia un modelo que escribe texto visible y cada respuesta de la API (JSON y eventos del stream), y donde se sustituyen los nombres de los no presentados (§11).
*   **Señal de avance:** un cambio que hace avanzar la historia. Cuentan estos:
    *   un hilo que se mueve o se cierra;
    *   una tirada;
    *   un efecto que nace o se resuelve;
    *   un cambio de relación grave;
    *   una escena nueva;
    *   una presentación.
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

En las 14 partidas de OOC y las 6 de c.ai que leyeron los agentes se repiten siete decepciones. Aquí van ordenadas por la prioridad que les da E2, no por frecuencia. Entre paréntesis, el número que tienen en [referencia-ooc.md](../brainstorm/referencia-ooc.md) y su frecuencia allí.

1. **Se apodera del protagonista** (fallo 3 de la referencia; más de 10 veces en cada partida larga). Le escribe discursos, decide qué compra o qué bebe, resuelve horas de práctica por él y salta el tiempo sin preguntar.
   *   En Psychic Academy NOVA el autor pegó 19 veces «Never describe the Renat actions, dialogues, or feelings predictively», y la propia app inyecta una nota parecida tras cada respuesta. Aun así se incumplía: **pedirlo en el prompt no basta.**
2. **Todo sale irrealmente bien** (fallo 4). En unos 60 turnos de Lumencia Academy no hay ni un fracaso del protagonista: todo es «prodigio» y la afinidad solo sube.
3. **Sabe lo que no se ha presentado** (fallo 2; de 3 a 8 veces por partida). La narración nombra a personajes antes de que se presenten.
   *   Umbral tiene el mismo fallo: el conjunto reservado de E1 guardó 5 invenciones de este tipo, como «Orso» para un revisor que aún no se había presentado.
4. **Olvida lo resuelto** (fallo 7). Hay un solo caso documentado, pero es el más dañino para el autor: en NOVA, la profesora Elena se cura en el turno 73-75 y vuelve a estar enferma en el 98, porque el resumen que escribió el modelo la dejó como pendiente.
5. **La historia no avanza** (fallo 5). Ganchos que nunca se retoman, la misma escena repetida y un «¿qué quieres hacer?» al final de cada turno. El autor abandonó las partidas cortas tras 5 a 9 turnos sin consecuencias.
6. **Inventa hechos y los da por ciertos** en la prosa (fallo 1; de 7 a 12 veces por partida): colores, aulas, fechas y cifras que cambian. Es el más frecuente, pero la memoria ya está protegida desde E1. En la prosa se mide antes de decidir nada (R3 y R4, en Open Questions).
7. **Inventa hechos del protagonista** (fallo 6): promesas o conversaciones de «ayer» que nunca ocurrieron.

**Dónde está Umbral hoy:**
*   **El fallo 1** solo lo frena el prompt del Narrador. Además, la prosa sale al móvil fragmento a fragmento según llega (`engine/turno.ts:207-215`): un recorte posterior llegaría cuando el lector ya ha leído la frase.
*   **El fallo 2** no lo frena nada. El Narrador decide al escribir si una acción sale bien, y luego el extractor sube el atributo leyendo la prosa. Los rangos existen, pero no hay tirada.
*   **El fallo 3:** no existe el estado de «presentado». El nombre de cada personaje llega por muchos sitios:
    *   al Narrador, por campos con id (cabeceras, salidas, reacciones, relaciones, «Ha oído», hechos) y por texto libre (el bloque estable, los expedientes, los hilos, las naturalezas de los vínculos y los motivos que escribe el Director);
    *   al extractor, como `[id] nombre`;
    *   al jugador, por las respuestas de la API, por los eventos del stream y por la pantalla del «por qué» (`PorQue.tsx`).
*   **El fallo 4** solo parece cubierto. `marcarSuperado` existe pero nadie la llama, ningún código cierra un hilo y `superado_por` vale siempre null. El caso de Elena ni siquiera es un hilo: es el estado de su ficha y su situación actual, textos libres que el extractor reescribe (la situación se arrastra de turno en turno si no se renueva, `postproceso.ts:333`).
*   **Los fallos 5, 6 y 7** tienen mitigaciones parciales: hilos con urgencia, presión de escena y el validador de E1 para la memoria. Nada frena la prosa ni mide los turnos sin avance.

**La solución propuesta:** que los modelos describan y que el código sea dueño de las fronteras que cubre E2.
*   El código calcula el resultado de las acciones, los nombres que conoce el protagonista y lo que ya está resuelto.
*   El código comprueba cada frase antes de que llegue al móvil.
*   El texto que se muestra es el mismo que se guarda, el que se extrae y el que vuelve al siguiente prompt.

## Goals

Cada objetivo trae su forma de comprobarlo. Los umbrales marcados *(propuesta)* están pendientes de que el autor los confirme (ver Open Questions).

*   **G7. Antes de construir, medir en Umbral** (§17).
    *   Sin llamar a la API, sobre copias de las partidas guardadas, se miden cuatro cosas:
        1. cuántas frases deciden palabras o actos del protagonista que el jugador no escribió, con una versión reducida de R1 (punto 41), y sus falsos positivos en una muestra revisada a mano;
        2. cuántos nombres aparecen antes de su primera presentación;
        3. las rachas de turnos sin señales de avance;
        4. cuántas entradas del jugador tienen un verbo de tentativa («intento», «trato de», «ataco»).
    *   Después, el autor juega una sesión corta.
    *   *Se comprueba* con un informe resumido en `docs/DECISIONES-DE-LA-NOCHE.md` antes de empezar F7. Debe incluir, para cada fase, «se construye entera» o «se reduce a X».
*   **G8. Nadie usa un nombre que el protagonista no ha oído.**
    *   Hasta que un personaje queda presentado, lo nombran por su epíteto la prosa, las sugerencias, la API y los mensajes que reciben los modelos que escriben texto visible o citable (el Narrador, el extractor y las sugerencias).
    *   El Director, las fichas y los rumores ven los nombres canónicos a propósito, porque deciden pero no escriben texto que vea el jugador.
    *   *Se comprueba* con 0 nombres no presentados en la prosa mostrada, en esos mensajes, en las respuestas de la API y en los eventos del stream, y con 0 inventados guardados en los casos «nombre» del conjunto reservado de E1.
*   **G9. La prosa no decide por el protagonista.**
    *   Cada frase pasa por la puerta de salida antes de llegar al móvil. Si decide las palabras o los actos del protagonista más allá de lo que escribió el jugador y del acto de su tirada, el pasaje termina antes de esa frase.
    *   Lo que se muestra, lo que se guarda, lo que lee el extractor y lo que vuelve al siguiente prompt es el mismo texto recortado.
    *   *Se comprueba:*
        *   en el banco de la puerta (al menos 240 frases, 80 de ellas etiquetadas `bloquear`; un reservado de 60 con al menos 20 `bloquear`), con precisión ≥ 95 % y sensibilidad (*recall*) ≥ 80 % *(propuesta)*;
        *   en la partida real, con el porcentaje de pasajes recortados, el de pasajes por debajo de `M_palabras` y el de cortes previos al resultado de la tirada.
*   **G10. Las acciones pueden fallar, y fallar cuesta.**
    *   Una acción con resultado incierto que declara el jugador se resuelve en código: 2d6, ajustados por la diferencia de bandas con una dificultad que sale de los datos y por los factores tácticos. Es determinista con un modificador final de ±5 o más.
    *   Hay tres resultados: éxito, éxito con coste y fallo con coste. El coste dura hasta que se recupera y resta en las tiradas siguientes.
    *   El Narrador recibe el resultado en palabras, nunca en cifras.
    *   *Se comprueba:*
        *   la fórmula, con una simulación pura de 10 000 tiradas por modificador (±1 punto por resultado);
        *   en la partida, con la distribución de claves, de oposiciones y de factores (y su tipo de apoyo), el porcentaje de costes que siguen activos `K` turnos después y 0 cifras en el contexto que recibe el Narrador.
*   **G11. Lo resuelto no se reabre.**
    *   Un hecho que supera a otro lo marca como superado en código, y un hilo se cierra con la cita del hecho que lo resuelve.
    *   Los estados que se resuelven son efectos con tipo. El código rechaza reabrir un efecto resuelto, o un hilo cerrado, sin un hecho nuevo, con cita, que lo cause.
    *   *Se comprueba* con 0 hilos que pasan de cerrado a abierto, 0 efectos resueltos que vuelven sin causa, y una prueba que reproduce el caso de Elena.
*   **G12. La historia no se atasca.**
    *   El motor cuenta los turnos sin señales de avance de la rama activa y se los pasa al Director. Al llegar a `N_bucle`, le avisa. Por encima de esa cifra, le obliga a romper el bucle con presión del mundo, nunca con una acción del protagonista.
    *   *Se comprueba* con una racha máxima de `N_bucle` + 1 en la partida real del cierre, y con que cada ruptura venga acompañada de otra señal de avance en el mismo turno.
*   **G13. El lector sabe lo que gasta.**
    *   Un aviso de una línea, en la esquina inferior del lector, cuando el gasto del día o del mes pasa de un umbral (2 y 30 USD por defecto). Avisa una vez por umbral cruzado en cada periodo, y deja seguir.
    *   Los turnos cortados por la puerta cuentan con su salida estimada.
    *   *Se comprueba* con una prueba que dispara cada umbral una sola vez, y con el aviso visto en el móvil a 375 px sin tapar el texto.

## Non-Goals

*   **Bajar el coste.** El antiguo «E2 = bajar el coste» del diseño de E0-E1 queda aparcado por decisión del autor: el gasto real está por debajo del presupuesto.
    *   No se pasan el Director, el Narrador ni el extractor a modelos más baratos.
    *   La caché de la parte volátil espera a que `npm run coste` muestre que hace falta y a que se midan los intervalos entre turnos.
    *   El aviso de G13 sustituye al tope diario de E0-E1.
*   **Lo que se sabe sin testigo, salvo los nombres.** Que un personaje sepa algo privado sin haberlo presenciado ya lo cubren los testigos y ecos de E0-E1. E2 solo añade los nombres.
*   **Personajes vivos, que pasan a E3:**
    *   los apodos y chistes que vuelven;
    *   las promesas como deudas;
    *   siempre una pregunta abierta;
    *   el cambio de un personaje con un testigo que lo comenta;
    *   los pactos con reglas escritas;
    *   el contrapeso que no cede;
    *   los rumores como coste de una tirada.

    La definición de «cambio» del autor (según la personalidad, por sucesos graves y por tiempo compartido) se recoge aquí para que E3 parta de ella.
*   **El filtro de prosa de menores**, que sigue en E3. La puerta de salida deja el enchufe preparado.
*   **Los restos de E1:** los huecos de G5, las extracciones vacías en pasajes de tránsito y las flexiones fuera de la lista. Son trabajo del banco del extractor, en un plan propio después de F7, porque F7 cambia el mensaje del extractor.
*   **Los datos completos de los tres mundos.** Las bandas, los obstáculos, el catálogo de efectos y los costes por clave se escriben solo para *La séptima invocación*, el mundo de la partida de cierre (decisión del autor). *El último tren* y U.A. reciben los epítetos y la clase `normal` sin bandas, y U.A., además, el bloque neutro.
*   **Tiradas de los personajes entre sí.** En E2 solo tira el protagonista.
*   **Tiradas sobre habilidades.** En E2 la clave es siempre un eje.
*   **Un cuarto resultado, «fallo que hace avanzar».** Vuelve en E3, cuando existan las deudas y las promesas que lo sostengan.
*   **Cambiar la curva de `subidaAtributo`.** Con la curva actual la barra casi no se mueve con valores altos (con talento 5, un esfuerzo sube +1 a 80 y +0 a 85), pero cambiarla no es necesario para que fallar cueste.
*   **Una interfaz nueva de rangos con barras.** Basta con una línea en la pestaña Registro.
*   **Un sistema de rol completo:** árbol de habilidades, críticos y modificadores por equipo.
*   **Las muletillas y la estructura repetida de cada turno.** Se miden si aparecen en G7, pero no se corrigen en E2.

## Critical User Journeys (CUJs)

Los CUJ siguen el orden de los objetivos (G8 a G13).

### CUJ 1: Un desconocido sigue siendo un desconocido (G8)

*   **Given**: en *La séptima invocación*, Ysolde Marr todavía no ha dicho su nombre delante del protagonista ni nadie la ha llamado así. Su alias, «la archimaga», es un epíteto.
*   **When**: la archimaga le cierra el paso al protagonista.
*   **Then**:
    *   Todo lo que recibe el Narrador, incluidos el bloque estable y los motivos que escribió el Director, dice «la archimaga». Si aun así la prosa dice «Ysolde», la puerta corta.
    *   El extractor recibe a Ysolde como `{p:ysolde} la archimaga` y guarda «{p:ysolde} le cerró el paso». En la pestaña Memoria, el jugador ve «La archimaga le cerró el paso». Ningún id de personaje llega al lector: en su lugar viaja un alias opaco (§11).
    *   En un turno posterior, el Director propone presentarla y alguien le dice «—Gracias, Ysolde». La puerta ve el nombre dentro de una réplica y lo deja pasar, y desde ese turno el personaje queda presentado.
    *   Desde entonces, el mismo hecho se muestra como «Ysolde le cerró el paso», y su expediente dice «Conocido antes como: la archimaga». Rebobinar ese turno deshace la presentación.

### CUJ 2: La prosa no habla por ti (G9)

*   **Given**: el jugador escribe «Le pregunto al exmilitar qué esconde en la mochila».
*   **When**: el Narrador escribe la escena y, tras la respuesta, añade «—Entonces me voy —dices, y te levantas».
*   **Then**:
    *   La puerta de salida retiene esa frase y detecta dos cosas que el jugador no escribió: una réplica atribuida a «tú» y un acto («te levantas»). Termina el pasaje justo antes.
    *   El lector ve la escena hasta la respuesta, y al recargar ve el mismo texto.
    *   Lo que se guarda, lo que lee el extractor y lo que vuelve al siguiente prompt es el texto recortado. La prosa cruda y el corte quedan guardados aparte, para medir.

### CUJ 3: Fallar cuesta, y un buen plan cambia las cosas (G10)

*   **Given**: el protagonista, con Cuerpo en E-, quiere derribar a un guardia veterano que tiene Cuerpo D+ en sus bandas fijas. Entre E- y D+ hay cinco pasos.
*   **When**: en una rama lo intenta de frente. En otra, el jugador escribe «le echo arena a los ojos y le barro la pierna mala», y ya hay un hecho guardado sobre el guardia: cojea.
*   **Then**:
    *   **De frente:** el modificador es -5, así que el resultado es fallo con coste, sin tirar. Por la tabla de costes, un fallo de cuerpo deja `herido` durante 4 turnos, con -1 en Cuerpo. El Narrador lo cuenta en palabras, sin cifras.
    *   **Con el plan:**
        *   El Director nombra «debilidad conocida», apoyada en el hecho de la cojera (que tiene al guardia entre sus entidades), y «sorpresa», apoyada en la cita «le echo arena a los ojos».
        *   La debilidad apoyada en un hecho impide que la ventaja del guardia baje el modificador de base por debajo de -2.
        *   La debilidad suma +1, y la sorpresa otro +1, así que el modificador final es 0.
        *   El código tira 2d6: un 58 % de salir adelante (17 % de éxito y 42 % de éxito con coste) y un 42 % de fallo con coste.
    *   La prosa puede contar que lanzas la arena, porque es el acto que declaró el jugador, aunque use otro verbo. El resultado se cuenta en el primer párrafo. Si la puerta corta antes, el motor añade bajo el pasaje la línea «Fallas: quedas herido».
    *   Regenerar el turno vuelve a tirar *(decisión del autor)*: el resultado puede cambiar.

### CUJ 4: Lo resuelto se queda resuelto (G11)

*   **Given**: la profesora está enferma. Hay un efecto `enfermo` abierto sobre ella, con su cita, y un hilo abierto. Cinco turnos después, el protagonista la cura y la prosa lo muestra.
*   **When**:
    *   En el post-proceso de ese turno, el extractor resuelve el efecto `enfermo` con la cita de la cura y propone el hecho «La profesora está curada», que supera al hecho de la enfermedad.
    *   En el turno siguiente, el Director cierra el hilo citando ese hecho. Antes no puede, porque decide antes de que el extractor cree el hecho.
    *   Veinte turnos después, el extractor vuelve a proponer `enfermo` para ella, sin que la prosa cuente nada que lo cause.
*   **Then**:
    *   El efecto queda resuelto, el hecho antiguo superado y el hilo cerrado. Rebobinar deshace los tres cambios.
    *   El post-proceso rechaza el nuevo `enfermo`, porque no trae una `causa`, y deja una línea en el log.
    *   Su situación actual tampoco puede decir que «llega con fiebre»: el extractor ya no describe ahí estados físicos, y la situación no se arrastra si no se renueva.
    *   El Narrador recibe sus efectos activos: ninguno.

### CUJ 5: La historia no se atasca (G12)

*   **Given**: el protagonista lleva cuatro turnos hablando con su compañera en la posada. En ese tiempo no se ha movido ningún hilo, no ha habido tiradas ni efectos nuevos, y no ha empezado ninguna escena.
*   **When**: empieza el quinto turno.
*   **Then**:
    *   En el cuarto turno, el Director recibe «la historia lleva 4 turnos sin avanzar».
    *   En el quinto, el esquema le exige una `rupturaDeBucle`, por ejemplo de tipo `pnj`: «un mensajero del duque entra preguntando por el protagonista». El mismo turno abre además una escena nueva.
    *   La escena nueva es una señal de avance, así que el contador vuelve a 0. Rebobinar el turno devuelve el contador a 4.
    *   Si el jugador hubiera estado entrenando con tiradas, no habría bucle, porque cada tirada es una señal de avance.

### CUJ 6: Un aviso de gasto, y a seguir (G13)

*   **Given**: el umbral diario es de 2 USD y, tras un turno, el gasto del día llega a 2,03 USD.
*   **When**: llega el evento `listo` de ese turno, o el lector vuelve a abrir la historia si la conexión se cerró antes.
*   **Then**: el lector consulta `GET /api/coste`, lo compara con el último aviso que vio y muestra en la esquina inferior una línea, «Hoy llevas 2,03 USD», una sola vez ese día. Se puede seguir jugando.

## Technical Plan (Architecture)

### §10. Dónde encaja cada pieza

```text
entrada del jugador
     │
     ▼
precarga ──► (§15) turnos sin avance de la rama ── (§14) condiciones activas (calculadas al leer)
     │
     ▼
Director (JSON) ── propone: intento (§12), presenta (§11), cierra hilo (§14), rupturaDeBucle (§15)
     │             dirigir() comprueba hechos vivos y reintenta una vez si falta la ruptura
     ▼
sanearDecision (pura) ── descarta claves, oposiciones y factores sin apoyo, e hilos cerrados
     │
     ▼
resolverIntento (§12, puro, semilla del turno nuevo)
     │
     ▼
puerta de entrada (§11) ── vela los nombres en el mensaje volátil
     │
     ▼
Narrador (stream) ──► puerta de salida (§13), frase a frase ──► evento SSE (velado) ──► lector
     │                     corta en la primera frase prohibida
     │                     confirma las presentaciones dentro de una réplica
     ▼
guardarTurno (texto recortado; la prosa cruda y el corte, aparte)
     │── aplicarIntento (coste, §12) ── aplicarPresentaciones (§11)
     ▼
post-proceso (el extractor lee el texto velado: hechos que superan,
              efectos con causa, §14; señales del turno, §15)
     │
     ▼
respuestas JSON ──► puerta de entrada (onSend) ──► lector ── aviso de gasto en el cliente (§16)
```

### §11. Conocidos del protagonista (F7)

**Datos:**
*   **Columna `presentado_en_turno`** en `personaje_estado` (null o el id de un turno). `personaje_estado` ya es por partida y por personaje, y ya está en `CLAVES_POR_TABLA`, así que rebobinar deshace la presentación sin tabla nueva.
*   **Epíteto por personaje,** en `fijos.epiteto` de `personajes.json` («el guardián del archivo»).
    *   Si falta, vale el primer alias que sea epíteto («la archimaga»).
    *   Se escriben a mano para los 58 personajes de los tres mundos, sin contradecir la biblia. En U.A. son neutros y no aluden al físico.
    *   El cargador da un error fatal si dos epítetos de un mundo coinciden.
*   **Nombres que son palabras comunes:** `fijos.nombreEsPalabra`. Por ejemplo, «Mira» es también un imperativo. Para estos personajes solo se reconoce el nombre completo, o el nombre con mayúscula fuera del inicio de frase.
*   **Alias:** los que son epítetos ni se velan ni los corta R2. Los que son nombres se tratan como el nombre.
*   **Presentados desde el inicio:** los que el protagonista conoce por la premisa del mundo (`fijos.conocidoDesdeElInicio`, false por defecto). En U.A. son los compañeros de la 1-A que la premisa da por conocidos.

**Quién propone la presentación** (decisión del autor): el Director, con un campo obligatorio `presenta` en `DecisionDirector` (array de ids de presentes, `.default([])`). No cuesta ninguna llamada más.
*   En ese turno, la parte volátil sigue nombrando a esos personajes por su epíteto. Después del velado, se le añade una línea con el nombre y la instrucción de que se diga dentro de una réplica.
*   **La puerta de salida confirma la presentación.** Para un id de `presenta`, la primera aparición del nombre tiene que ir dentro de una réplica. Esa frase pasa, y desde ella el nombre queda libre en el resto del pasaje. Si aparece antes fuera de una réplica, R2 corta. La puerta no comprueba quién dice la réplica, porque atribuirla frase a frase no es fiable.
*   Tras `guardarTurno`, `aplicarPresentaciones` guarda las presentaciones confirmadas, con `registrarCambio`. Una propuesta sin confirmar se descarta y deja una línea en el log.
*   **Limitaciones aceptadas:**
    *   una presentación espontánea del Narrador, sin `presenta`, se corta;
    *   las formas indirectas («todos la llaman X») no se confirman.

**La puerta de entrada.** `velarNombres(texto, conocidos, personajes)` sustituye, por coincidencia de texto, el nombre y los alias que son nombres de cada no presentado, con sus formas, por su epíteto. Respeta `nombreEsPalabra`.
*   **El buscador:** reutiliza el de `validar-hechos.ts` (`formasDe`, `conContracciones`, `menciones` y la detección de réplicas), que se exporta para no tener dos.
*   **La gramática al sustituir:** «a el» pasa a «al», «de el» a «del», y el epíteto lleva mayúscula a principio de frase.
*   **Dónde se aplica:**
    *   a la parte volátil del Narrador ya montada, con todo su texto libre: expedientes, hilos, naturalezas de vínculos y lo que escribe el Director (`motivo`, `motivoDiegetico`, `salen[].motivo`, `hiloQueAvanza.paso`);
    *   al mensaje de las sugerencias;
    *   a las respuestas JSON de `/api/historias/*` y `/api/turnos/*`, en un gancho `onSend` de Fastify que parsea el JSON y recorre solo los campos de texto de una lista blanca. Así no toca claves, ids ni URLs;
    *   a los eventos del stream (`decision`, `fin`, `listo`), dentro de `enviar()` de `transmitirTurno`. Ese stream se secuestra con `hijack()` y no pasa por `onSend`;
    *   a `GET /api/historias`, que da el `ultimoFragmento` de cada historia, con los conocidos de cada una;
    *   a `/api/mundos/:id/personajes`, antes de crear la partida: el nombre, los alias y la reseña solo salen para los `conocidoDesdeElInicio`, y el resto lleva el epíteto.

**Los ids, opacos.** Los ids de los personajes son su nombre de pila en minúscula (`ysolde`), así que un id que llega al lector es un nombre.
*   Al salir hacia el jugador, `onSend` y `enviar()` sustituyen cada id por un alias opaco y estable por partida (`px-` más 4 caracteres de un hash del id y de la historia).
*   Las rutas con `:personajeId` aceptan el id o su alias.
*   La pantalla del «por qué» muestra el epíteto o el nombre, nunca el id.
*   Las marcas `{p:<id>}` se resuelven antes de cualquier tokenización.

**El bloque estable, neutro.** El bloque estable no puede cambiar con cada presentación sin romper la caché. Por eso se reescribe una vez, en F7, en forma neutra: la biblia, la premisa, el tono, `reglasNarrativas` y las instrucciones y ejemplos nombran a los personajes por su papel o su epíteto, salvo los `conocidoDesdeElInicio`.
*   Las `reglasNarrativas` de U.A. hoy nombran a cuatro personajes (`mundo.json:27,30`).
*   Los nombres de los presentados viajan en la parte volátil. Cada presentado lleva en su expediente la línea «Conocido antes como: <epíteto>», para que el Narrador sepa que son la misma persona.

**El extractor y los hechos, con marcas.** El extractor recibe a cada personaje como `{p:id}` seguido de su epíteto o, si está presentado, de su nombre, y escribe las menciones como `{p:id}`. Cada consumidor recibe la forma que le toca:

| Consumidor | Recibe |
|---|---|
| Director | el nombre canónico |
| Narrador | el nombre de los conocidos y el epíteto del resto |
| Extractor | las marcas |
| API, `PorQue.tsx` y el banco del extractor | `mostrarMenciones` (nombre o epíteto, con la gramática de arriba) |
| Embeddings del hecho | el texto con el nombre canónico |
| `validarHechos` | las marcas, resueltas a id; la regla 2 compara por id |

*   Si la cita describe a la persona con otras palabras («el hombre del bastón»), basta con que el id esté entre los presentes.
*   Una marca con un id desconocido se quita, y el hecho se queda sin esa entidad.
*   `PATCH /api/hechos/:id`, la edición manual, pasa el texto por `marcarMenciones` antes de guardarlo.
*   Los hechos antiguos, sin marcas, solo pasan por `velarNombres`.

**Partidas existentes.** Después de cargar los mundos, un relleno idempotente marca como presentados a los personajes cuyo nombre sale dentro de una réplica en la prosa mostrada de la rama activa. Escribe el primer turno en que sale. Es un relleno histórico, sin `registrarCambio`, como `rellenarProtagonistaMenor`, e ignora las ramas no activas.

### §11b. La cabecera de cada turno y el calendario (F7b)

Propuesta del autor tras jugar F7 (2026-11-22). Las transiciones de lugar no quedaban claras, y una cabecera fija ayuda a marcar el paso del tiempo y las fechas importantes. El modelo de referencia es la cabecera de Lumencia Academy en OOC.

*   **Lo que ya se arregló antes de esta fase** (commit de `arreglo-cortes`):
    *   el motor ignoraba los cambios de sitio sin salto;
    *   de noche, convertía el «más tarde» de un jugador que se movía en una oferta de salto que nadie aceptaba.

    Sin eso, la cabecera habría mostrado el lugar viejo.
*   **La cabecera** (decisión del autor). Una línea pequeña encima de cada pasaje, por ejemplo «D2 · Lunadía 15 de Deshielo · 23:12 · Cocinas del palacio». Al cambiar de escena se mantiene además la marca grande de hoy (`MarcaDeEscena`).
    *   La fecha y la hora salen del reloj del motor (`formatearMomento`), nunca del modelo.
    *   El lugar es el de la escena del turno.
    *   **Hueco medido:** el Director no siempre corta cuando el jugador cambia de sitio (en la partida de prueba siguió en «Pasillo» con la prosa ya en las cocinas). Al planear la fase hay que decidir cómo se mantiene el lugar al día: un lugar por turno, o una comprobación del motor sobre la prosa. Cualquier campo nuevo del Director respeta el presupuesto de gramática.
*   **El calendario** (decisión del autor) lleva dos clases de fechas:
    *   **las del mundo:** festivales, un torneo, la próxima Marea. Van en los datos del mundo y no contradicen la biblia;
    *   **las de la partida:** una cita para mañana, un plazo de tres días. Nacen jugando y van a una tabla propia que entra en `CLAVES_POR_TABLA`, así que rebobinar las deshace. De dónde salen (extractor o Director) se decide al planear.
*   **Cómo se ven.** En una pestaña del lector, y la cabecera avisa cuando se acerca una fecha («mañana: el Juicio de los Invocados»). El jugador solo ve las fechas que su personaje conoce, con el mismo velado de §11.
*   **El Director las conoce** (decisión del autor). Recibe las fechas cercanas: al llegar el día, el evento ocurre, y una cita se cumple o se incumple con consecuencias. Las fechas también le ayudan a medir el ritmo. El motor calcula cuánto falta; el modelo no hace cuentas de fechas.

### §12. La tirada (F8)

> **Cambio del 2026-11-23 (decisión del autor). Prevalece sobre lo que dice esta sección y sobre los puntos 48 y 64 del plan.**
> `intento` no cabe en la gramática de salida del Director. Se probó contra la API en 8 variantes: con `ofertaDeSalto`, `clima` y `formativo` quitados, y con `enEscena`, `entran` y `salen` fusionados en un solo array. Solo cabe como esquema propio. Por eso:
> - **El árbitro.** Lo propone una llamada aparte, con el paso `arbitro` y el modelo del Director (Sonnet). Corre **en paralelo** con el Director, así que no añade espera.
>   - Recibe la entrada del jugador, los presentes con sus bandas, los ejes, los obstáculos, los hechos candidatos con su id y los aliados.
>   - Devuelve `{ intento }`, con la forma de esta sección, o `null` si no hay acción incierta.
>   - Las comprobaciones de `sanearDecision` pasan a `sanearIntento`, también pura. Comprueba la presencia del oponente con el reparto ya decidido por el Director: los presentes del turno más los que entran.
> - **Los campos que escribe el motor salen del esquema del modelo.** `ofertaDeSalto` y `tirada` (y `senales` en F10) van en el esquema de la decisión guardada, con `.default(null)`, nunca en la gramática del Director. Esto deja además sitio para F8b y F10.
> - **Coste:** una llamada más por turno, que casi siempre devuelve `null` y cuesta alrededor de un céntimo.
**Lo que propone el Director.** Un campo obligatorio y nullable en `DecisionDirector`, `intento`. Vale null si el jugador no ha declarado ninguna acción incierta. Si la ha declarado, es `{ clave, oposicion, acto, factores[] }`:
*   **`clave`:** una cadena que tiene que ser un eje del mundo. El esquema es fijo y lo comprueba `sanearDecision`.
*   **`oposicion`:** el id de un personaje presente con bandas fijas, el id de un obstáculo del mundo o `normal`.
*   **`acto`:** la cita de la entrada del jugador que declara la acción.
*   **`factores`:** cada uno es `{ tipo, a_favor, apoyo }`:
    *   `tipo` sale de un enum fijo: `preparacion`, `debilidad_conocida`, `fortaleza_anulada`, `terreno`, `sorpresa` o `numero`;
    *   `apoyo` es `{ hechoId, cita }`, con uno de los dos no nulo.

**Lo que comprueba el código:**
*   **En `dirigir()`, que es asíncrona,** que los hechos de apoyo están guardados y vivos.
*   **En `sanearDecision`, que es pura y recibe en `EntradaDirector` las bandas, los obstáculos, los ejes, los hilos cerrados y `turnosSinAvance`:**
    *   que la clave es un eje del mundo;
    *   que el oponente está presente y tiene bandas, o que el obstáculo existe;
    *   que el `acto` está en la entrada del jugador;
    *   que cada factor tiene un apoyo real:
        *   el hecho que apoya `fortaleza_anulada` o `debilidad_conocida` tiene al oponente entre sus `entidades`;
        *   como mucho un factor se apoya solo en una cita (si hay más, se queda el primero);
        *   `numero` exige al menos dos aliados presentes, es decir, presentes con una relación de amistad o familia ≥ 55 con el protagonista.

Un factor que no cumple se descarta y deja una línea en el log.

**Lo que calcula el código** en `resolverIntento`, una función pura:
1. **La dificultad** sale de los datos, nunca de un modelo:
   *   de la banda fija del oponente en esa clave (`fijos.bandas`);
   *   o de la banda de referencia de la clase del obstáculo (`facil` = E, `normal` = D, `dificil` = C, `extremo` = B *(propuesta)*);
   *   o, si no hay oponente con bandas ni obstáculo, de `normal`.

   La ficha que genera un modelo no cuenta como dato fijo. La tirada nunca llama a `asegurarFicha`, porque es una llamada al modelo y añadiría latencia. Para que el Director y el Narrador vean lo mismo que la tirada, el post-proceso escribe, en los ejes con banda fija de cada PNJ, el valor central del tercio de esa banda, sin tocar los demás ejes.
2. **El valor del protagonista** sale de su atributo en esa clave (`listarAtributos`). Si todavía no tiene ficha, vale 50.
3. **La diferencia de base** se cuenta en pasos de banda:
   *   `bandaIndice(valor, bandas)` da el índice en la lista ordenada de letras por tercios;
   *   `indiceDeLetra("D+", bandas)` da el de una letra (una letra que no existe en el mundo es un error del cargador);
   *   los pasos son la resta. E- contra E es -1; E- contra D+, -5.
4. **La táctica que anula** (decisión del autor). Si `fortaleza_anulada` o `debilidad_conocida` se apoyan en un hecho sobre el oponente, la ventaja de este no puede bajar el modificador de base por debajo de -2.
5. **Los factores** (también los que anulan) suman ±1 cada uno, con un tope de ±3 en total.
6. **Los efectos activos del protagonista** que tocan esa clave restan su `resta` (casi siempre 1), fuera de ese tope.
7. **Lo que se puede esperar de un buen plan.** Contra alguien muy superior, el mejor modificador posible es -2 + 3 = +1, que da un 72 % de salir adelante. Un buen plan contra un fuerte llega a ser probable, pero nunca seguro. Contra un rival parecido, los factores sí pueden llevar el resultado a seguro.
8. **El dado: 2d6 en campana** (decisión del autor). Los tres resultados están decididos; los cortes son *(propuesta)*:

   | Resultado | 2d6 + modificador | Con modificador 0 |
   |---|---|---|
   | Éxito | 10 o más | 6/36 (16,7 %) |
   | Éxito con coste | 7 a 9 | 15/36 (41,7 %) |
   | Fallo con coste | 6 o menos | 15/36 (41,7 %) |

   *   **El margen determinista:** con un modificador final de +5 o más, éxito sin tirar; con -5 o menos, fallo con coste sin tirar.
   *   Los cortes, el margen, los topes y las bandas de las clases están en `sistema.tirada`, en `mundo.json`.
9. **La semilla** es `sha256(id del turno nuevo + clave)`, que alimenta un generador mulberry32. Sirve para reproducir la tirada en las pruebas y en el registro.
10. **Rebobinar y regenerar vuelven a tirar** (decisión del autor). Regenerar crea un turno nuevo, con su propio id, así que tira con otra semilla, también si se regenera con nota.

**La tirada se guarda** en `turno.decisionDirector.tirada`: clave, oposición, acto, factores aceptados, modificador, dados, resultado y la línea del motor si hizo falta (§13).
*   Sigue el precedente de `ofertaDeSalto`: va en `DecisionDirectorEsquema` con `.default(null)`, el prompt del Director no la menciona, y el motor la rellena antes de `guardarTurno` (`turno.ts:269`) y sobrescribe cualquier valor del modelo.
*   Así viaja en el evento `fin`, y rebobinar la descarta con su turno.

**El coste lo elige el código según la clave,** con la tabla `sistema.costesPorClave` de cada mundo. Esta es la de *La séptima invocación* *(propuesta)*:

| Clave | Éxito con coste | Fallo con coste |
|---|---|---|
| cuerpo | `cansado`, 2 turnos, -1 en cuerpo | `herido`, 4 turnos, -1 en cuerpo y destreza |
| destreza | `cansado`, 2 turnos, -1 en destreza | `herido`, 3 turnos, -1 en destreza |
| mana | `agotado`, 2 turnos, -1 en mana | `agotado`, 4 turnos, -2 en mana |
| espiritu | `turbado`, 2 turnos, -1 en espiritu | `turbado`, 4 turnos, -1 en espiritu y mana |

*   **Si la oposición es un personaje,** el fallo añade además un cambio de relación con él, con `direccion: 'baja'` y `peso: 'grave'` en `cambioRelacion`. Solo pasa si la clave está en `sistema.tirada.clavesSociales` (por defecto `[]`; labia, en *El último tren*). En el isekai no hay ninguna.
*   **Un objeto se pierde** solo si el `acto` contiene el nombre de un objeto del inventario del protagonista y el resultado es fallo. En ese caso, la pérdida sustituye al efecto de la tabla.
*   **Los mundos sin tabla** usan `cansado`, 2 turnos, y `herido`, 3 turnos, con -1 en la clave.
*   **Quién lo escribe:** `aplicarIntento`, en `engine/intento.ts`, después de `guardarTurno` y con `registrarCambio`.
    *   Reutiliza `aplicarObjetos` y `aplicarRelaciones`, que se exportan desde `engine/registro.ts` y aceptan entradas sueltas.
    *   Los cambios de relación pasan por `rechazoDeMenores`, como el resto de escrituras.
    *   Cada coste deja un hecho del motor con `cita` null, exento del validador como los objetos. Su texto va con marcas («{p:__jugador__} quedó herido»), su importancia es normal, y sus entidades y testigos son los presentes.

**La progresión.** Para el protagonista, la tirada sustituye al esfuerzo del extractor: `aplicarEsfuerzos` lo excluye si hubo tirada. `aplicarIntento` usa `subidaAtributo` con el talento de esa clave. Como esa función ya redondea, en un fallo la subida es `Math.ceil(subidaAtributo(...) * 1.5)` *(propuesta)*.

**El Narrador** recibe el resultado en palabras, con una plantilla por resultado y por tipo de efecto («fallas; quedas herido»). Él pone el detalle, y lo cuenta en el primer párrafo.
*   Puede recibir cuentas que el código conoce («el tercer intento»), nunca los números de la tirada.
*   Desde F8 recibe también las condiciones activas del protagonista y de los presentes, en palabras.

**El jugador** ve una línea en la pestaña Registro con la letra, la dificultad en palabras y el resultado.

### §12b. Personajes nuevos (F8b)

Retoma §7.5 del diseño original (`docs/superpowers/specs/2026-09-17-motor-rol-narrativo-design.md`), que nunca se construyó: además del elenco inicial, la historia puede necesitar a alguien nuevo con un papel propio. Por ejemplo, un rival, un aliado, o en *La séptima invocación* la princesa de un reino vecino que llega para evaluar si los invocados son una amenaza.

*   **Quién lo provoca** (decisión del autor, 2026-11-22). Siempre es el Director quien emite la señal, por uno de tres motivos:
    *   **la escena:** falta un papel que nadie presente puede cubrir;
    *   **el mundo:** un hilo lleva tiempo parado, o una facción o un lugar de la biblia tendría motivos para moverse (la princesa que viene a evaluar a los invocados);
    *   **el jugador:** lo que hace lo pide (buscar a alguien, pedir ayuda en una ciudad, provocar a un poder). El Director lo concede solo si encaja con la escena y la biblia.
    *   El motivo se guarda con la decisión y se ve en «¿Por qué?».
*   **Libre dentro de la biblia y para siempre** (decisión del autor). El modelo inventa nombre, papel y rasgos sin una lista previa del autor. El personaje entra al elenco como cualquier otro: ficha, relaciones y memoria. Puede volver, dormirse y despertarse.
*   **Sin límite fijo de frecuencia** (decisión del autor). No hay tope por escena. Se registra cada llegada y `npm run coste` y el informe de la fase cuentan cuántas hay por partida; si el mundo se llena de figurantes, se ajusta con esa cifra.
*   **La señal.** El Director lo pide con un valor nuevo de una enumeración que ya existe (`compas: 'pide_personaje'`, o el campo que se elija al planear), junto con el papel en `notaParaNarrador` o en un campo de texto ya presente.
    *   **Por qué no un campo nuevo:** el esquema del Director está en el límite de gramática de la API (comentario en `shared/src/types/director.ts`). El campo `personajeNuevoNecesario` se quitó en F7 para que cupiera `presenta`.
    *   **Medido el 2026-11-22:** tres valores más en `compas` siguen cabiendo, porque los valores de una enumeración no cuentan en la gramática.
*   **El reparto, en una llamada aparte.** Solo corre los turnos en que el Director lo pide.
    1.  **Antes de inventar, buscar en el elenco** (regla obligatoria de §7.5). Si un personaje dormido puede cubrir el papel, se despierta.
    2.  Si no, se inventa uno encajado en la biblia, el tono y la geografía del mundo, sin contradecir nada.
*   **Lo que valida el motor** (el modelo dice QUÉ, el motor comprueba):
    *   edad y marca de menor salen de los datos, y lo desconocido cuenta como menor (`engine/menores.ts`);
    *   en U.A. se aplican las mismas reglas de contenido;
    *   nombre único en el mundo;
    *   epíteto obligatorio y único, porque el personaje nuevo entra como desconocido (§11) y solo se nombra cuando se presenta;
    *   nada de secretos en los campos que ve el jugador; el expediente queda aparte.
*   **Rebobinar lo deshace todo:** la creación del personaje pasa por `registrarCambio`.
*   **Si el reparto falla, el turno sigue siendo válido.** El papel se queda pedido y el Director puede volver a pedirlo.
*   **Coste:** una llamada solo cuando se pide; se mide con `npm run coste` (paso propio).

### §13. La puerta de salida (F9)

**Dónde va:** entre `narrar()` y el `yield` de `turno.ts:207-215`. Retiene el texto hasta el final de cada frase, la comprueba y solo entonces la suelta.
*   Una frase termina en «.», «?», «!» o «»», seguidos de un espacio o de un salto de línea.
*   Cuando acaba el stream, lo que quede en el búfer se valida igual.
*   Añade como mucho la duración de una frase al primer fragmento, y no hace llamadas a la API.

**Qué comprueba.** `validarPasaje` es una función pura, en el estilo de `validarHechos`. Recibe la frase y un estado pequeño del turno: las presentaciones ya confirmadas y si ya se contó el resultado. Sus detectores son un array, así que añadir uno es añadir un elemento.

*   **R1, el protagonista.** Trabaja por cláusula: la frase se parte por comas y por «y», «pero», «mientras» y «luego». Cada verbo en segunda persona se reconoce con una lista cerrada de formas conjugadas, generada a partir de lemas en `puerta/lexico.ts`.
    *   **Bloquea:**
        *   una réplica atribuida a «tú»;
        *   los verbos de voluntad (dices, respondes, aceptas, compras, bebes, prometes…);
        *   los verbos de mente («decides», «piensas que», «sabes que»…).
    *   **Permite:**
        *   el cuerpo involuntario en dativo («se te escapa», «te tiembla»);
        *   la percepción (ves, oyes, notas);
        *   lo que escribió el jugador: un verbo bloqueado pasa si su lema está en la entrada, y una réplica pasa si casi coincide con lo que escribió, con el rescate de citas.
    *   **Permite el acto de la tirada.** Una cláusula en segunda persona cuyo verbo lleva una palabra de contenido del `acto` («arena», «pierna») pasa aunque el verbo sea otro: «lanzas la arena» por «le echo arena».
        *   En «Lanzas la arena, le dices que se rinda», la segunda cláusula sí corta.
        *   La misma comparación, con el acto o con la plantilla del resultado, marca que el resultado ya se contó.
        *   Es el contrato «acto declarado + resultado» que define F8 y del que depende F9.
*   **R2, los nombres.** Bloquea el nombre o los alias que son nombres de un no presentado, con las reglas de `fijos.nombreEsPalabra`. Para los ids de `presenta`, aplica la confirmación dentro de una réplica.
*   **R3 y R4** (hechos del pasado del protagonista sin respaldo, y contradicciones con los datos fijos o anclados) no se escriben en E2, salvo que el autor las apruebe con las cifras de G7.

**Qué hace al encontrar una frase prohibida:**
*   Termina el pasaje antes de esa frase y sale del `for await` con un `break`. Eso llama a `return()` a lo largo de la cadena de generadores, y el SDK aborta la petición. No hace falta un `AbortController`.
*   No reescribe nada ni se salta la frase, para que no queden réplicas que contestan a palabras borradas.
*   **Si el corte llega antes de contar el resultado de la tirada,** el motor escribe bajo el pasaje la línea de `textoDeResultado` («Fallas: quedas herido»), con estilo de aviso del motor y no de prosa.
    *   La línea se guarda en `tirada.lineaMotor`, así que se vuelve a pintar al recargar.
    *   No queda nada pendiente para el turno siguiente.
*   `ConRegistro.generarStream` registra la llamada con `ok = false` y `estimado = true`. La salida se estima con los caracteres recibidos de texto y de pensamiento, a 4 caracteres por token *(propuesta)*. Para eso, `FragmentoStream` gana el tipo `pensamiento`.

**Una sola versión del texto.**
*   Lo que se muestra es lo mismo que se guarda en `turno.prosa`, lo que lee el extractor, lo que reciben `corregirPorProsa` y el log, y lo que vuelve a `ultimosTurnos`.
*   La prosa cruda y el motivo del corte van en una columna aparte, `turno.puerta`, que no viaja al jugador.

**El enchufe de E3:** el filtro de prosa de menores será otro elemento del array de detectores.

### §14. Lo resuelto no se reabre (F10, con una parte en F8)

*   **Superar hechos en código.**
    *   El extractor recibe los hechos de «Historia ya establecida» con su id, y gana un campo obligatorio por hecho, `supera`: null, o el id del hecho vivo que este sustituye.
    *   El código comprueba que los dos hechos comparten entidad y que el antiguo sigue vivo. Después llama a `marcarSuperado`, con `registrarCambio`.
*   **Los estados, como efectos** (decisión del autor).
    *   **La tabla `condicion`:** id, historia, entidad, tipo, índice de turno en que nace, índice de turno en que se resuelve (null mientras dura), duración en turnos (null si no caduca sola), cita, causa y claves a las que resta. Entra en `CLAVES_POR_TABLA` y nace en F8, porque los costes ya la usan.
    *   **Activa o no, se calcula al leer.** Un efecto está activo si no se ha resuelto y, si tiene duración, si `índice actual < índice en que nace + duración`.
        *   La caducidad no escribe nada, así que no choca con la clave foránea de `efecto_turno`.
        *   Este cálculo y la llegada de los efectos al Narrador entran en F8.
    *   **Los tipos** salen de un catálogo cerrado por mundo, `sistema.condiciones`, en `mundo.json`.
    *   **El extractor** (F10) gana un campo obligatorio, `efectos` (`.default([])`). Cada elemento es `{ accion: 'abre' | 'resuelve', entidad, tipo, cita, causa }`.
        *   La cita pasa por `rescatarCita`.
        *   `causa` es null, o el índice de un hecho de la misma extracción que nombra a la entidad y causa el efecto («la fiebre vuelve tras beber del pozo»). Si `validarHechos` descarta ese hecho, el efecto también se descarta.
    *   **No reabrir.** En el post-proceso, el código rechaza que se abra un efecto de un tipo que ya se resolvió sobre la misma entidad si no trae `causa`. Los efectos que escribe `aplicarIntento` quedan exentos: una herida nueva en una tirada es otra herida.
    *   **La ficha.** En F10, cuando llegan los efectos del extractor, `aplicarCabeceras` deja de escribir `ficha.estado`. A partir de ahí, una función nueva, `estadoDesdeCondiciones`, lo calcula con las condiciones activas. `estadoNotable` (`registro-texto.ts:17`) sigue siendo el mismo predicado.
        *   En las partidas existentes, una migración `aplicarUnaVez` pone `ficha.estado_verificado = false`.
        *   El post-proceso lo pone a `true` con el primer efecto de la entidad.
    *   **La situación actual.** Deja de arrastrarse del turno anterior si el extractor no la renueva (`postproceso.ts:333`), y su prompt le prohíbe describir estados físicos, que ya son efectos.
*   **Cerrar hilos.** El Director gana `hiloQueSeCierra`: null, o `{ hiloId, hechoId }`.
    *   El hilo se cierra con `cerrarHilo(db, turnoId, hiloId, hechoId)`, una función nueva, citando el hecho que lo resuelve, que tiene que existir y estar vivo.
    *   Como el Director decide antes del post-proceso, el cierre llega a más tardar en el turno siguiente al del hecho.
*   **No reabrir hilos.** `sanearDecision` descarta cualquier referencia a un hilo cerrado.

### §15. Contra los bucles (F10)

*   **Las señales de cada turno.** Al terminar, el post-proceso escribe con `guardarResultadoMotor` la lista `senales`: las señales de avance del glosario que dejó el turno.
    *   No cuentan `personaje_estado` (se escribe en cada turno por `ultimaAparicion`, `postproceso.ts:321-337`) ni los hechos corrientes. Casi todos los turnos dejan alguno, porque desde E0 se reintenta una extracción vacía en un pasaje largo.
    *   Si el post-proceso falla, el `.catch` de `turno.ts:305` escribe `desconocido` en `senales`. Ese mismo `.catch` sella las escrituras del turno.
    *   Un cambio de relación grave es uno con `peso === 'grave'`.
*   **El contador se deriva de la rama.** `turnosSinAvance(rama)` es una función pura, como `instantesSeguidosEn` (`ritmo.ts:291`). Recorre la rama activa hacia atrás y cuenta los turnos con `senales` vacío.
    *   Se salta los que valen `desconocido`.
    *   Se para en el primer turno sin campo `senales`, que es como están las partidas anteriores a E2.
    *   Como se deriva de la rama, se rebobina solo.
*   **Llega al Director como dato,** por `EntradaDirector` («la historia lleva 4 turnos sin avanzar»).
    *   Al llegar a `N_bucle`, recibe un aviso.
    *   Por encima, tiene que rellenar `rupturaDeBucle` (obligatorio y nullable), con una de tres formas: un PNJ que actúa por su cuenta (`pnj`), un hilo que avanza fuera de escena (`hilo`) o una decisión que se le plantea al protagonista con su coste avisado (`decision`).
    *   Nunca rompe el bucle con un `intento`: las tiradas son solo para acciones que declara el jugador.
*   **El cumplimiento.**
    *   Si falta la ruptura cuando era obligatoria, `dirigir()` reintenta una vez, con `paso: 'director'` e `intento: 2`, sin tocar el enum de pasos.
        *   Ese reintento es aparte de `ConReintentos`, que solo reintenta un JSON inválido.
        *   Si vuelve a faltar, queda en los `descartes`.
    *   Una ruptura no es en sí una señal de avance: el contador solo vuelve a 0 si el turno deja otra señal real. Si no la deja, se registra en el log y el aviso sigue activo.
*   **Lo que no es un bucle:** el jugador que repite a propósito (entrenar, estudiar) con tiradas, que son señales de avance.

### §16. El aviso de gasto (F11)

*   **Los umbrales,** en la configuración del cliente: 2 USD al día y 30 al mes por defecto.
*   **Todo pasa en el cliente.** Tras cada evento `listo` y al abrir la historia, el lector consulta `GET /api/coste`, que ya da `hoyUsd` y `mesUsd` (`db/repos/llamada.ts:195-196`). Lo compara con el último aviso visto, guardado en `localStorage`.
    *   Avisa una vez por umbral cruzado en cada periodo.
    *   Cubre las conexiones cerradas antes de `listo` y las llamadas de fuera de un turno.
    *   Rebobinar no vuelve a disparar el aviso, porque `llamada_modelo` no se rebobina.
    *   El día se cuenta en la hora local del servidor.
*   **El servidor no cambia,** salvo la columna `estimado` de los streams cortados (§13).
*   **En el lector:** un aviso de una línea en la esquina inferior, que se cierra solo a los 8 segundos o al tocarlo, y que a 375 px no tapa el texto.

### §17. La medida previa (F6)

*   **El script sin API** recorre una copia de `datos/` y mide las cuatro cosas de G7, con las definiciones del punto 41.
*   **El banco.** F6 también etiqueta a mano el banco de la puerta.
*   **Lo que deciden las cifras:**
    *   los umbrales *(propuesta)*;
    *   el plan B;
    *   si R3 y R4 entran en E2;
    *   cuánto se construye de cada fase. Por ejemplo, si los nombres antes de tiempo son raros, F7 se queda en la puerta de entrada y R2, y el bloque neutro solo llega a los mundos que se juegan.

## Alternatives Considered

### Conocidos del protagonista (§11)

*   **Que el extractor proponga la presentación.**
    *   *Pros:* ya lee la prosa recortada, así que ve si el nombre se dijo.
    *   *Contras:* llega tarde para la puerta, que necesita saber durante el stream si el nombre es libre. Además, si el post-proceso falla, la presentación se pierde.
    *   *Por qué no:* el Director propone antes de la prosa y la puerta lo confirma durante el stream.
*   **Detectarlo solo con patrones en código.**
    *   *Pros:* gratis y determinista.
    *   *Contras:* tendría que descubrir presentaciones en cualquier frase, y los vocativos sueltos dan falsos positivos.
    *   *Por qué no:* el patrón solo confirma lo que propuso el Director. Se acepta que «todos la llaman X» no se confirme.
*   **Una tabla `presentacion` aparte.**
    *   *Pros:* deja explícito el turno.
    *   *Contras:* repite lo que ya da `efecto_turno` y exige otra entrada en la lista blanca.
    *   *Por qué no:* basta con una columna en `personaje_estado`.
*   **Sustituir el nombre campo a campo, en cada vía con id.**
    *   *Pros:* no toca el texto libre.
    *   *Contras:* el nombre también viaja en texto libre, y esas vías se escapan.
    *   *Por qué no:* una sola función de velado, enganchada en los mensajes, en las respuestas JSON y en los eventos del stream, cubre todas las vías volátiles.
*   **Guardar los hechos con el epíteto, o con el nombre en texto.**
    *   *Pros:* no hay que cambiar el formato de los hechos.
    *   *Contras:* con el epíteto, el hecho se queda así aunque el personaje se presente. Con el nombre en texto, el extractor tendría que verlo y podría escribirlo.
    *   *Por qué no:* las marcas `{p:id}` resuelven las dos cosas.
*   **Regenerar el bloque estable en cada presentación,** con los nombres de los presentados y los epítetos de los demás.
    *   *Pros:* siempre está al día.
    *   *Contras:* rompe la caché cada vez que alguien se presenta.
    *   *Por qué no:* se reescribe una vez en forma neutra.
*   **Que R2 sustituya el nombre por el epíteto en vez de cortar.**
    *   *Pros:* no se pierde texto.
    *   *Contras:* dos formas para la misma persona en el mismo pasaje, en prosa que ya escribió el Narrador con su propia gramática.
    *   *Por qué no:* con la puerta de entrada se esperan pocas filtraciones, y F9 mide cuántas quedan por mundo.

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
    *   *Contras:* ningún código abre hoy una vía nueva, así que sería solo una instrucción al Narrador.
    *   *Por qué no:* se aplaza a E3.
*   **Un tope fijo para todos los factores, sin acotar la ventaja.**
    *   *Pros:* limita la generosidad del modelo.
    *   *Contras:* con ±3, una diferencia de -8 o más da fallo sin tirar aunque el plan sea perfecto, contra la regla del autor.
    *   *Por qué no:* anular una fortaleza con un hecho sobre el oponente acota la ventaja a -2.
*   **Cambiar de clave cuando hay ventaja táctica.**
    *   *Pros:* se parece a cómo lo contaría una novela.
    *   *Contras:* el modelo elige la clave nueva, y eso le devuelve margen sobre el resultado.
    *   *Por qué no:* el cálculo se queda en el código.
*   **Un catálogo de obstáculos por tipo de acto, o una clase que elige el Director.**
    *   *Pros:* se adapta a cualquier escena.
    *   *Contras:* el Director elige la entrada que encaja y recupera el CUÁNTO, y el «tipo de acto» es una taxonomía más que mantener.
    *   *Por qué no:* solo hay obstáculos con nombre ligados a un lugar, y `normal` para todo lo demás. Si G10 muestra que hace falta más, se amplía.
*   **Usar la ficha que genera un modelo.**
    *   *Pros:* existe para todos los personajes.
    *   *Contras:* devuelve el CUÁNTO al modelo.
    *   *Por qué no:* la dificultad sale de las bandas fijas, y la ficha se siembra a partir de ellas.
*   **Reutilizar la tirada al regenerar.**
    *   *Pros:* un fallo no se borra regenerando.
    *   *Contras:* regenerar rebobina antes de jugar (`rutas.ts:294-295`), así que habría que guardar la tirada fuera del rebobinado o leerla del turno descartado.
    *   *Por qué no:* el autor prefiere que rebobinar y regenerar vuelvan a tirar. El riesgo de borrar fallos va a la tabla de riesgos.
*   **Un rumor como coste del sigilo o del engaño.**
    *   *Pros:* el fallo tiene eco en el mundo.
    *   *Contras:* `eco` exige un hecho y textos (`version`, `medio`, `naturaleza`) que hoy solo escribe un modelo en su pasada.
    *   *Por qué no:* se aplaza a E3, con el resto de personajes vivos.
*   **Que el extractor encuentre el coste en la prosa, o un catálogo de costes aparte.**
    *   *Pros:* no hay que decidir el coste en código.
    *   *Contras:* un coste leído de la prosa no dura ni es fiable, y un catálogo aparte duplicaría escrituras que ya existen.
    *   *Por qué no:* el código lo elige por la clave y reutiliza esas escrituras.
*   **Un sistema de rol completo,** con árbol de habilidades, críticos y modificadores por equipo.
    *   *Pros:* más profundidad.
    *   *Contras:* mucho más trabajo y más reglas que leer, para 5 a 8 turnos al día.
    *   *Por qué no:* los rangos de `economia.ts` bastan.

### Contra el «apoderarse» (§13)

*   **Pedirlo en el prompt del Narrador.**
    *   *Pros:* no cuesta nada y ya está hecho.
    *   *Contras:* en OOC se pidió 19 veces y se incumplió.
    *   *Por qué no:* el prompt sigue siendo la primera barrera, pero la garantía tiene que estar en código.
*   **Recortar en el post-proceso, después del stream.**
    *   *Pros:* no añade latencia.
    *   *Contras:* el lector ya ha visto la frase y el texto cambia al recargar. Además, si el extractor lee la versión cruda, puede guardar actos inventados con cita válida.
    *   *Por qué no:* rompe la regla de una sola versión del texto.
*   **Quitar solo la frase culpable y seguir.**
    *   *Pros:* el pasaje queda más largo.
    *   *Contras:* deja réplicas que responden a palabras borradas.
    *   *Por qué no:* se corta desde la primera frase culpable hasta el final.
*   **Seguir generando con prefill tras el corte.**
    *   *Pros:* el pasaje no queda corto.
    *   *Contras:* el Narrador lleva el pensamiento siempre activo (`narrador.ts:218`), y la API no acepta prefill con el pensamiento activado. Además, `prefijoRespuesta` no está implementado.
    *   *Por qué no:* no es viable. Una continuación en una segunda llamada sí lo es (ver Open Questions).
*   **Una deuda de narración que pase al turno siguiente.**
    *   *Pros:* el resultado se cuenta en prosa.
    *   *Contras:* el lector escribe su siguiente acción sin saber qué pasó, y queda estado entre turnos.
    *   *Por qué no:* el motor escribe el resultado bajo el pasaje.
*   **Un detector que llama a un modelo.**
    *   *Pros:* entiende formas que una lista no cubre.
    *   *Contras:* añade latencia y coste a cada frase, y no es determinista ni reproducible.
    *   *Por qué no:* se prefiere una función pura medida en un banco, como `validarHechos`.
*   **Un detector solo léxico, que no mira la entrada del jugador.**
    *   *Pros:* es más sencillo.
    *   *Contras:* cortaría cada vez que el Narrador cuenta lo que escribió el jugador, que es lo normal.
    *   *Por qué no:* lo permitido sale de la entrada del jugador y del acto de la tirada.
*   **Permitir el acto por frase entera.**
    *   *Pros:* es más simple.
    *   *Contras:* una frase que menciona el acto podría colar otros verbos bloqueados.
    *   *Por qué no:* se juzga cláusula por cláusula.

### Lo resuelto y los bucles (§14, §15)

*   **Reducir G11 a hechos e hilos.**
    *   *Pros:* es más barato.
    *   *Contras:* el caso de Elena vuelve por la ficha o por la situación actual.
    *   *Por qué no:* los estados son efectos.
*   **Filtrar el texto libre por palabras.**
    *   *Pros:* cuesta poco.
    *   *Contras:* basta un sinónimo («fiebre» por «enfermo») para saltárselo.
    *   *Por qué no:* la situación actual deja de arrastrarse y deja de describir estados físicos.
*   **Resolver en la precarga los efectos que caducan.**
    *   *Pros:* deja la resolución escrita.
    *   *Contras:* en la precarga el turno aún no existe, y `efecto_turno` exige que exista (`schema.sql:193`).
    *   *Por qué no:* la caducidad se calcula al leer.
*   **Contar como consecuencia cualquier escritura, o contar por tabla.**
    *   *Pros:* no hay que guardar nada más.
    *   *Contras:* `personaje_estado` se escribe en cada turno, casi todos los turnos dejan hechos, y una presentación o un cambio grave comparten tabla con los cambios corrientes.
    *   *Por qué no:* cada turno guarda sus señales.
*   **Que la ruptura cuente como avance por sí misma.**
    *   *Pros:* es simple.
    *   *Contras:* `pnj` y `decision` son solo texto, y el contador se pondría a cero sin que cambie nada.
    *   *Por qué no:* la ruptura tiene que dejar otra señal real.
*   **Romper el bucle con un intento.**
    *   *Pros:* fuerza una consecuencia.
    *   *Contras:* el Director tendría que inventar una acción del protagonista.
    *   *Por qué no:* el bucle se rompe con presión del mundo.
*   **Un contador guardado aparte, fuera del rebobinado.**
    *   *Pros:* es más rápido de leer.
    *   *Contras:* repetiría la excepción de la deriva de urgencia.
    *   *Por qué no:* se deriva de la rama.
*   **Tablas separadas para apodos, deudas, preguntas y bucles.**
    *   *Decisión:* aplazado a E3, con el resto de personajes vivos.

### El aviso de gasto (§16)

*   **Un tope diario que bloquea,** como proponía E0-E1.
    *   *Pros:* el gasto nunca pasa del tope.
    *   *Contras:* corta la lectura a mitad de escena, y el gasto real va muy por debajo del presupuesto.
    *   *Por qué no:* el autor pidió «que me avise y continúe igualmente».
*   **Calcular el aviso en el servidor, con un estado de «ya avisado».**
    *   *Pros:* es explícito.
    *   *Contras:* añade otra tabla fuera del rebobinado y otro campo en `listo`, y se pierde si la conexión se cierra antes.
    *   *Por qué no:* `GET /api/coste` ya da el gasto, y el cliente compara con lo que ya vio.

### Cómo se entrega

*   **Las cuatro partes como una sola hipótesis.**
    *   *Pros:* menos fases.
    *   *Contras:* si la partida decepciona, no se sabe qué parte falló.
    *   *Por qué no:* cada parte tiene su meta y su criterio de paso (F6 a F11).

## Decisiones del autor

Las decisiones del brainstorm están en [concepts_brief.md](../../concepts_brief.md), en «Decisiones ya tomadas por el autor». Las del borrador y las de la revisión se tomaron en la sesión de diseño.

| Fecha | Decisión | Dónde se aplica |
|---|---|---|
| 2026-11-20 | Definición de apoderarse y de presentado | Glosario, §11, §13 |
| 2026-11-20 | Orden de fases F6-F11; «bajar el coste» queda aparcado | Overview, Non-Goals |
| 2026-11-20 | Dado ajustado por atributos y dificultad, determinista con mucha diferencia, y factores tácticos de una lista cerrada | §12 |
| 2026-11-20 | Avisar del gasto y seguir | §16 |
| 2026-11-21 | El Director propone la presentación | §11 |
| 2026-11-21 | 2d6 en campana, «relativamente consistente y de una impresión realista» | §12 |
| 2026-11-21 | Los estados que se resuelven son efectos | §14 |
| 2026-11-21 | Tres resultados de tirada | §12 |
| 2026-11-21 | Anular una fortaleza acota la ventaja del rival | §12 |
| 2026-11-21 | Rebobinar y regenerar vuelven a tirar | §12 |
| 2026-11-21 | Tras F6: F7, F8, F10 y F11 se construyen enteras; F9 en modo medida (registra lo que cortaría, no corta) | F9, §13 |
| 2026-11-21 | Todas las cifras marcadas *(propuesta)* en este documento quedan confirmadas tal cual | Glosario, Goals, §12, §13 |
| 2026-11-21 | Los datos completos se escriben para *La séptima invocación*, que permite probar mejor las tiradas | Non-Goals, F7, F8 |
| 2026-11-23 | La tirada la propone un árbitro aparte, en paralelo con el Director (no cabe en su gramática); los campos del motor salen del esquema del modelo | §12 |
| 2026-11-22 | Cabecera en cada turno (fecha, hora y lugar); calendario con fechas del mundo y de la partida que el Director conoce; fase propia antes de F8 | §11b, F7b |
| 2026-11-22 | Recuperar los personajes nuevos con papel (§7.5 del diseño original) como fase propia después de F8 | §12b, F8b |
| 2026-11-22 | Personajes nuevos: los provocan la escena, el mundo o el jugador (si encaja); libres dentro de la biblia; se quedan en el elenco con ficha; sin límite fijo, se mide | §12b |

## Non-Functional Requirements

*   **Latencia.** La puerta de salida añade como mucho la duración de una frase al primer fragmento. La puerta de entrada y `resolverIntento` son funciones puras. Solo el plan B, si se adopta, añade una llamada, y solo en los turnos cortados.
*   **Coste de la etapa.**

    | Concepto | Coste aproximado |
    |---|---|
    | Turnos, como hoy | 0,10 USD cada uno |
    | Banco `--reservados` | 1 USD |
    | Partidas de F7 a F10 (de 6 a 10 turnos cada una) | 4 USD |
    | Partida de cierre (30 turnos) | 3 USD |
    | **Total** | **unos 8 USD** |

    Cada gasto se aprueba por fase.
*   **Trabajo a mano.** Son unos 58 epítetos en los tres mundos. A eso se suman los bloques estables neutros de *La séptima invocación* y U.A. (y el de *El último tren*, si G7 lo pide). Para *La séptima invocación* se escriben además las bandas de sus 15 personajes, sus obstáculos, el catálogo de condiciones y los costes por clave.
*   **Compatibilidad.**
    *   Las decisiones guardadas siguen validando: los arrays nuevos llevan `.default([])` y los campos nullable, `.default(null)`, en `DecisionGuardadaEsquema`.
    *   Las partidas existentes reciben el relleno de presentaciones; su `cabecera.estado` queda sin verificar, y su contador de bucles empieza en el primer turno de E2.
*   **Vuelta atrás.**
    *   Las migraciones solo añaden columnas y tablas.
    *   Cada fase se une a `master` por separado.
    *   Las biblias y los bloques neutros se versionan en git.
    *   Antes de cualquier prueba que arranque el servidor, se copia `datos/`.
*   **Seguridad.**
    *   Los costes de relación pasan por la guardia de menores.
    *   `turno.puerta` y las marcas `{p:id}` no viajan al jugador sin pasar por la puerta de entrada.

## Riesgos y mitigaciones

| Riesgo | Señal | Mitigación |
|---|---|---|
| El Director concede factores con generosidad y todo vuelve a salir bien | La distribución de factores y del tipo de apoyo en G10 | Los factores que anulan exigen un hecho sobre el oponente, y como mucho un factor puede apoyarse solo en una cita |
| R1 corta de más y deja pasajes cortos | Los pasajes por debajo de `M_palabras` | El banco con sinónimos y cláusulas; el plan B |
| R2 corta de más, sobre todo en U.A., donde el modelo conoce el canon | Los cortes de R2 por mundo en F9 | El bloque neutro; «Conocido antes como»; `conocidoDesdeElInicio` |
| El Director cumple la ruptura de bucle sin cambiar nada | Rupturas sin otra señal en el turno | La ruptura no cuenta como señal; revisión en la partida de cierre |
| Regenerar borra fallos | Regeneraciones tras un fallo, en el árbol de turnos | Decisión aceptada por el autor; se mide en el cierre |
| Fichas sin verificar que nunca reciben un efecto | Entidades sin efecto tras 10 turnos | El extractor propone efectos para los presentes |
| El aviso de gasto infravalora los streams cortados | La diferencia con la consola en F9 | Se estiman el texto y el pensamiento; la columna `estimado` |
| Fallar demasiado frustra al lector | La tasa de fallos y la impresión del autor | Los cortes están en `mundo.json` y se ajustan sin tocar código |
| El velado rompe la gramática o un JSON | Las pruebas de contracciones y de `onSend` | Reglas «al»/«del», mayúscula al inicio, recorrido solo de los campos de texto |

## Open Questions

*   ~~**Umbrales de los objetivos y magnitudes de la tabla de costes.**~~ Confirmados por el autor tras F6 (2026-11-21): las cifras marcadas *(propuesta)* quedan tal cual.
*   **Plan B cuando la puerta corta muy pronto.** Si el pasaje queda por debajo de `M_palabras`, hay tres opciones:
    *   dejarlo corto;
    *   retener el primer párrafo y regenerar en silencio;
    *   pedir una continuación en una segunda llamada al Narrador, con el texto recortado como contexto y la instrucción de no decidir por el protagonista. La continuación pasa otra vez por la puerta, con un intento como mucho.

    Se decide con los datos de G7.
*   **La puerta va por frase** (§13). Es la decisión del borrador, porque añade menos latencia y corta menos texto que ir por párrafo. Falta que el autor la confirme.
*   **El fallo da más progreso** (×1,5 *(propuesta)*, §12). Falta que el autor lo confirme.
*   **Los hechos inventados en la prosa (fallos 6 y 7).** La puerta podría cubrirlos con R3 y R4. Que entren en E2 o esperen depende del coste de los falsos positivos, que se mide en G7.

## Detailed Implementation Plan

### Fases

Cada fase termina con `npm run typecheck` y `npx vitest run <las pruebas de la fase>`, y la siguiente no empieza sin cumplir su criterio de paso. Cada fase de F7 a F10 se valida además con una partida real contra la API, en *La séptima invocación*, antes de unir. F6 se valida con su informe y F11 en el navegador. La numeración de los puntos sigue a la de E0-E1 (desde el 41).

- **F6, medir (sin API):** puntos 41 y 42.
  - **Criterio de paso:** el informe de G7 sobre una copia de `datos/`, resumido en DECISIONES con su línea por fase, y el banco de la puerta etiquetado.
  - Después, el autor fija los umbrales y juega una sesión corta. F7 no empieza hasta que la haya jugado.
- **F7, conocidos del protagonista:** puntos 43 a 47, y la parte de F7 del punto 64.
  - **Criterio de paso:** G8 en las pruebas, con 0 nombres no presentados en los mensajes del Narrador, del extractor y de las sugerencias, en las respuestas de la API y en los eventos del stream. Además, 0 inventados guardados en los casos «nombre» del conjunto reservado (`--reservados`, con gasto aprobado).
- **F7b, la cabecera y el calendario:** §11b. Los puntos se numeran al planear la fase.
  - **Criterio de paso:** en pruebas, la cabecera sale de cada turno con el momento del motor; las fechas de la partida se deshacen al rebobinar; ninguna fecha que el personaje no conoce llega al jugador.
  - **En la partida real:** la cabecera sigue al jugador cuando cambia de sitio; una fecha del mundo y otra nacida jugando aparecen, se avisan al acercarse y, al llegar, el Director las hace ocurrir.
- **F8, la tirada y las condiciones activas:** puntos 48 a 52, y la parte de F8 del punto 64.
  - **Criterio de paso:** la simulación de 10 000 tiradas por modificador dentro de ±1 punto de la fórmula, y las pruebas del punto 52.
  - **En la partida real:** al menos un coste que sigue activo `K` turnos después y llega al Narrador, y 0 cifras en el contexto del Narrador.
- **F8b, personajes nuevos:** §12b. Los puntos se numeran al planear la fase.
  - **Criterio de paso:** en pruebas, la búsqueda en el elenco dormido antes de inventar, las validaciones del motor (menores, epíteto, nombre único, sin secretos visibles) y el rebobinado de una creación.
  - **En la partida real:** al menos un personaje nuevo pedido por el Director y otro provocado por el jugador, que entran por su epíteto, juegan su papel y sin fugas de nombre; un personaje nuevo que vuelve en una escena posterior; cuántos llegan por partida; y el esquema del Director compilado por la API.
- **F9, la puerta de salida:** puntos 53 a 56.
  - **Modo medida** (decisión del autor tras F6, 2026-11-21).
    - **Qué cambia:** la puerta valida cada frase y guarda en `turno.puerta` la regla y el motivo de lo que cortaría, pero suelta el texto entero.
    - **Qué no se activa:** el `break` del stream y la línea del motor.
    - **Qué se construye igual:** la puerta, el banco y la cancelación quedan listos.
    - **Cuándo cambia:** el paso a cortar lo decide el autor con más partidas.
  - **Criterio de paso:** G9 en el banco y en su conjunto reservado.
  - **En la partida real:** todo pasaje por debajo de `M_palabras` queda registrado; se cuentan los cortes de R2 por mundo.
- **F10, lo resuelto y los bucles:** puntos 57 a 60.
  - **Criterio de paso:** el caso de Elena en una prueba por las dos vías, y el contador probado con rebobinado, con ruptura y con partidas anteriores a E2.
- **F11, el aviso de gasto:** punto 62.
  - **Criterio de paso:** el aviso sale una vez por umbral cruzado en cada periodo, no vuelve al rebobinar, sale al reabrir si se perdió y se ve en el móvil a 375 px.
- **Cierre de E2:** la suite completa una vez (`npx vitest run`), la partida real larga del Verification Plan y el punto 63.

### Target Files to Create/Modify

**Medir (F6)**

#### 41. `packages/server/eval/medir-e2.ts` (Create), `package.json` y `packages/server/package.json` (Modify)

*   **Fase**: F6.
*   **Type / Scope**: script sin API. Se ejecuta con `npm run medir:e2 -- <copia de datos> <ruta del informe>`.
*   **Proposed Changes**:
    - **Medida 1, el protagonista:**
      - Una lista mínima de 30 verbos de voluntad y 10 de mente en segunda persona.
      - Una frase cuenta si tiene uno de esos verbos y su lema no está en la entrada del jugador del turno.
      - Se saca una muestra de 40 frases para que el autor la revise a mano. Va en una tabla con la frase, la entrada y una casilla «sí/no».
    - **Medida 2, los nombres:** la primera presentación es la primera vez que el nombre aparece dentro de una réplica (`/^[—―]/`). Cuenta cada aparición del nombre antes de ella.
    - **Medida 3, las rachas:** las señales se reconstruyen a partir de `efecto_turno`:
      - una fila de `hilo`;
      - un cambio en `relacion` de 10 o más puntos entre el valor anterior y el nuevo;
      - un cambio de escena.

      Las demás señales no existían antes de E2.
    - **Medida 4, la tentativa:** una lista de 12 verbos («intento», «trato de», «ataco»…).
    - **El informe:** se escribe en la ruta que se pasa como argumento. Incluye, por fase, «se construye entera» o «se reduce a X». No toca la copia de origen.
    - **Scripts:** se añaden `medir:e2` y `eval:puerta` a `package.json` y a `packages/server/package.json`.

#### 42. `packages/server/eval/puerta/casos.ts` y `packages/server/eval/puerta/pasar.ts` (Create)

*   **Fase**: F6 (los casos) y F9 (la pasada).
*   **Type / Scope**: banco etiquetado de la puerta.
*   **Proposed Changes**:
    - **La interfaz `CasoPuerta`:** `{ id, mundo, frase, entrada, acto: string | null, conocidos: string[], presenta: string[], resultadoYaContado: boolean, etiqueta: 'bloquear' | 'permitir', motivo }`.
    - **El banco:** al menos 240 casos sacados de la prosa real, con al menos 80 `bloquear`.
    - **Lo que cubren:**
      - los ejemplos del autor;
      - el dativo involuntario y la percepción;
      - el eco de lo que escribió el jugador;
      - el acto contado con sinónimos y con cláusulas mezcladas;
      - los nombres que son palabras («Mira, ahí viene»);
      - los alias que son epítetos;
      - las presentaciones dentro y fuera de una réplica.
    - **El conjunto reservado:** 60 casos, con al menos 20 `bloquear`. Solo se pasa al cerrar F9.
    - **`pasar.ts`:** pasa `validarPasaje` por los casos y da la precisión, la sensibilidad y la lista de fallos, con el formato de `packages/server/eval/informe.ts`.

**Conocidos del protagonista (F7)**

#### 43. `packages/server/src/db/schema.sql`, `packages/server/src/db/repos/personaje.ts` (Modify)

*   **Fase**: F7.
*   **Proposed Changes**:
    - **`schema.sql`:** la columna `personaje_estado.presentado_en_turno` (text, null por defecto).
    - **`personaje.ts`:** dos funciones nuevas, `presentadosEnRama(db, historiaId)` y `presentar(db, turnoId, historiaId, personajeId)`. `presentar` llama antes a `registrarCambio`.

#### 44. Datos y cargador (Modify)

*   **Fase**: F7.
*   **Proposed Changes**:
    - **`packages/shared/src/types/mundo.ts`:** `FijosPersonaje` gana `epiteto?: string`, `nombreEsPalabra?: boolean` y `conocidoDesdeElInicio?: boolean`.
    - **`packages/server/src/worlds/loader.ts`:** `FijosEsquema` acepta los tres campos. Además:
      - da un error fatal si dos epítetos coinciden;
      - si falta `epiteto`, toma el primer alias en minúscula o con artículo;
      - clasifica los alias en epítetos y nombres.
    - **`worlds/la-septima-invocacion/personajes.json`, `worlds/el-ultimo-tren/personajes.json` y `worlds/ua-el-asiento-vacio/personajes.json`:** los 58 epítetos, escritos a mano.
    - **`worlds/la-septima-invocacion/biblia.md` y `worlds/la-septima-invocacion/mundo.json`, `worlds/ua-el-asiento-vacio/biblia.md` y `worlds/ua-el-asiento-vacio/mundo.json`:** el bloque estable neutro (premisa, tono y `reglasNarrativas`). En U.A., `mundo.json:27,30`. *El último tren*, solo si G7 lo pide.
    - **`packages/server/src/engine/prompts/narrador.ts`:** las instrucciones y los ejemplos, en forma neutra.

#### 45. `packages/shared/src/types/director.ts`, `packages/server/src/engine/prompts/director.ts`, `packages/server/src/engine/director.ts` (Modify)

*   **Fase**: F7.
*   **Proposed Changes**:
    - **`types/director.ts`:** `DecisionDirectorEsquema` gana `presenta: z.array(z.string()).default([])`.
    - **`prompts/director.ts`:** el prompt explica cuándo proponer una presentación, que es cuando el personaje va a decir su nombre o alguien presente lo va a nombrar delante del protagonista.
    - **`engine/director.ts`:** `sanearDecision` descarta los ids que no están presentes.

#### 46. `packages/server/src/engine/conocidos.ts` (Create), `packages/server/src/engine/memoria/validar-hechos.ts` e `packages/server/src/index.ts` (Modify)

*   **Fase**: F7.
*   **Proposed Changes**:
    - **`validar-hechos.ts`** exporta `formasDe`, `conContracciones`, `menciones`, `esReplica` y una variante de `frasesDe` que conserva los delimitadores. Añade `mencionesConMayuscula`, para `nombreEsPalabra`.
    - **`conocidos.ts`** contiene:
      - `velarNombres(texto, conocidos, personajes): string`, con las reglas de gramática de §11;
      - `marcarMenciones(texto, personajes): string` y `mostrarMenciones(texto, conocidos, personajes): string`, para las marcas `{p:id}`;
      - `aplicarPresentaciones(db, turnoId, historiaId, confirmadas: string[])`. En F7 confirma buscando el nombre dentro de una réplica en la prosa guardada, y en F9 pasa a usar lo que confirme la puerta de salida;
      - `rellenarPresentaciones(db)`, el relleno histórico de §11.
    - **`index.ts`** llama a `rellenarPresentaciones` después de `cargarMundosDeDisco`, como `rellenarProtagonistaMenor`.
    - **`aplicarPresentaciones`** se llama en `packages/server/src/engine/turno.ts`, después de `guardarTurno`.

#### 47. Dónde se aplica la puerta de entrada (Modify)

*   **Fase**: F7.
*   **Proposed Changes**:
    - **`packages/server/src/engine/prompts/narrador.ts` y `packages/server/src/engine/prompts/sugerencias.ts`:** `velarNombres` se aplica a la parte volátil ya montada. Después se añaden la línea de `presenta` y la línea «Conocido antes como».
    - **`packages/server/src/rutas.ts`:** se aplica en tres sitios:
      - un gancho `onSend` para `/api/historias/*` y `/api/turnos/*` que parsea el JSON y vela solo los campos de texto de una lista blanca (`texto`, `prosa`, `nombre`, `motivo`, `resena`, `ultimoFragmento`…);
      - `enviar()`, dentro de `transmitirTurno`, para los eventos del stream;
      - `/api/mundos/:id/personajes` y `PATCH /api/hechos/:id`, que pasa el texto por `marcarMenciones`.
    - **`packages/server/src/engine/prompts/extractor.ts`:** el extractor recibe y escribe marcas `{p:id}`.
    - **`packages/server/src/engine/postproceso.ts`:** guarda los hechos con sus marcas, y los embebe con `mostrarMenciones` y el nombre canónico (:540-545).
    - **`packages/server/src/engine/memoria/validar-hechos.ts`:** la regla 2 compara por id y quita las marcas con un id desconocido.
    - **`packages/server/eval/contexto.ts`, `packages/server/eval/hechos.ts` y `packages/server/eval/puntuar.ts`:** el banco del extractor pasa los hechos por `mostrarMenciones` antes de puntuar.
    - **`packages/server/tests/conocidos.test.ts` (Create)** prueba:
      - 0 nombres de no presentados en el bloque estable, en cada mensaje del Narrador, del extractor y de las sugerencias, en cada respuesta JSON y en cada evento del stream;
      - un hecho guardado antes de una presentación, que después se muestra con el nombre;
      - las contracciones «al» y «del», y la mayúscula al inicio de frase;
      - «Mira» como imperativo, que no se sustituye;
      - un alias que es epíteto, que no se vela;
      - el error del cargador con dos epítetos iguales;
      - que rebobinar deshace la presentación;
      - que el relleno es idempotente;
      - que el `PATCH` conserva las marcas;
      - que `/api/mundos/:id/personajes` solo da nombres de los `conocidoDesdeElInicio`;
      - que `onSend` no toca ids ni URLs.

**La tirada (F8)**

#### 48. `packages/shared/src/types/director.ts`, `packages/server/src/engine/prompts/director.ts`, `packages/server/src/engine/director.ts`, `packages/server/src/engine/precarga.ts` (Modify)

*   **Fase**: F8.
*   **Proposed Changes**:
    - **`types/director.ts`:**
      - `DecisionDirectorEsquema` gana `intento: z.object({ clave: z.string(), oposicion: z.string(), acto: z.string(), factores: z.array(z.object({ tipo: z.enum(['preparacion','debilidad_conocida','fortaleza_anulada','terreno','sorpresa','numero']), a_favor: z.boolean(), apoyo: z.object({ hechoId: z.string().nullable(), cita: z.string().nullable() }) })).default([]) }).nullable()`;
      - `DecisionDirectorEsquema` gana `tirada` (`TiradaGuardadaEsquema.nullable().default(null)`) y `senales` (`z.union([z.array(z.enum(['hilo','tirada','efecto','relacion_grave','escena','presentacion'])), z.literal('desconocido')]).nullable().default(null)`). Siguen el patrón de `ofertaDeSalto`: los escribe el motor, no el Director, y el prompt no los menciona;
      - `DecisionGuardadaEsquema` vuelve a declarar cada campo nuevo con `.default(...)`, para que las decisiones antiguas sigan validando;
      - `EntradaDirector` gana `bandas`, `obstaculos`, `ejes`, `turnosSinAvance` y las relaciones con `__jugador__` (con su `tipo`). Los hilos cerrados salen de `entrada.hilos`, que ya trae su `estado`.
    - **`prompts/director.ts`:** el prompt explica cuándo hay una acción incierta (la definición de §12), cómo se elige el obstáculo y cómo se cita el apoyo de cada factor.
    - **`engine/director.ts`:** `sanearDecision` aplica las comprobaciones de §12. Comprueba que un hecho de apoyo está vivo contra `entrada.memoriasCandidatas`, que ya trae `superadoPor`, así que `dirigir()` no necesita la BD.
    - **`precarga.ts`:** rellena los campos nuevos de `EntradaDirector`.

#### 49. `packages/server/src/engine/tirada.ts` y `packages/server/src/engine/intento.ts` (Create), `packages/server/src/engine/economia.ts` (Modify)

*   **Fase**: F8.
*   **Proposed Changes**:
    - **`economia.ts`** exporta `bandaIndice(valor, bandas): number`, que reutiliza `tramo`.
    - **`tirada.ts`** contiene funciones puras:
      - `resolverIntento(intento: IntentoSaneado, valorProtagonista: number, dificultad: number, condicionesActivas: Condicion[], tirada: ConfigTirada, semilla: number): ResultadoTirada`;
      - `ResultadoTirada = { resultado: 'exito' | 'exito_con_coste' | 'fallo', modificador: number, dados: [number, number] | null, coste: Coste | null }`, con `Coste = { tipo: 'condicion', condicion, turnos, claves, resta } | { tipo: 'relacion', con, delta } | { tipo: 'objeto', objetoId }`;
      - `resolverIntento` aplica, en este orden, la diferencia en pasos, el acotado de la táctica que anula, los factores con su tope, las condiciones activas, 2d6 con los cortes y el margen, y el coste según la tabla;
      - `semillaDe(turnoId, clave)`, con `createHash('sha256')` de `node:crypto`, y `mulberry32(semilla)`;
      - `textoDeResultado(resultado, coste)`: una plantilla por resultado y tipo, sin cifras.
    - **`intento.ts`** contiene:
      - `dificultadDe(oposicion, presentes, sistema)`;
      - `aplicarIntento(db, turnoId, historiaId, resultado)`, que escribe el coste y la progresión con `registrarCambio`.

#### 50. `packages/shared/src/types/registro.ts`, `packages/server/src/worlds/loader.ts`, `worlds/la-septima-invocacion/mundo.json`, `worlds/la-septima-invocacion/personajes.json` (Modify)

*   **Fase**: F8.
*   **Proposed Changes**:
    - **`types/registro.ts`:** `SistemaMundo` gana `tirada?` (los cortes, el margen, el tope de los factores, el suelo de la táctica que anula y las bandas de las clases), `costesPorClave?`, `obstaculos?` (id, nombre, lugar, clase) y `condiciones?` (el catálogo de tipos).
    - **`types/mundo.ts`:** `FijosPersonaje` gana `bandas?: Record<string, string>`.
    - **`loader.ts`:** `SistemaEsquema` y `FijosEsquema` aceptan los campos nuevos. Si no están, se usan los valores por defecto de §12.
    - **`la-septima-invocacion/mundo.json`:** la tabla de costes de §12, sus obstáculos y su catálogo de condiciones.
    - **`la-septima-invocacion/personajes.json`:** las bandas de cada personaje que pueda oponerse, escritas a mano sin contradecir la biblia.

#### 51. Escritura de la tirada y las condiciones (Modify / Create)

*   **Fase**: F8.
*   **Proposed Changes**:
    - **`packages/server/src/db/schema.sql` (Modify):** la tabla `condicion` de §14, con índices en lugar de ids de turno.
    - **`packages/server/src/db/repos/condicion.ts` (Create):** `abrirCondicion`, `resolverCondicion` y `condicionesActivas(db, historiaId, indice)`, que calcula la caducidad al leer.
    - **`packages/server/src/db/repos/efecto.ts` (Modify):** `condicion` entra en `CLAVES_POR_TABLA`.
    - **`packages/server/src/db/migrate.ts` (Modify):** `condicion` entra en `TABLAS_ESPERADAS`.
    - **`packages/server/src/db/repos/turno.ts` (Modify):** `guardarResultadoMotor(db, turnoId, { tirada?, senales? })`, sobre el patrón de `guardarSugerencias`.
    - **`packages/server/src/engine/turno.ts` (Modify):**
      - `resolverIntento` va entre `resolverRitmo` (:175) y `montarContextoNarracion` (:187);
      - `aplicarIntento` y `guardarResultadoMotor` van después de `guardarTurno` (:279);
      - las escrituras de `aplicarIntento` y `aplicarPresentaciones` se sellan con `sellarEfectos` aunque el post-proceso falle.
    - **`packages/server/src/engine/registro.ts` (Modify):**
      - se exportan `aplicarObjetos` y `aplicarRelaciones`, que aceptan entradas sueltas;
      - `aplicarEsfuerzos` (:80-136) excluye al protagonista si hubo tirada;
      - en F10 (no en F8), `aplicarCabeceras` (:342-376) deja de escribir `estado`.
    - **`packages/server/src/engine/postproceso.ts` (Modify):** `OpcionesPostproceso` gana `tirada`, `presentaciones` y `escenaNueva`.
    - **`packages/server/src/engine/narrador.ts` y `packages/server/src/engine/prompts/narrador.ts` (Modify):**
      - `ContextoNarracion` gana `resultado` y `condiciones`;
      - las condiciones activas llegan en palabras a los presentes y al protagonista (:149-158). El cálculo de `ficha.estado` con `estadoDesdeCondiciones` espera a F10;
      - se añade la instrucción de contar el resultado en el primer párrafo.
    - **`packages/server/src/engine/fichas.ts` (Modify):** después de `asegurarFicha`, el post-proceso escribe el valor central del tercio en los ejes con banda fija. La tirada nunca la llama.

#### 52. Registro y pruebas de la tirada (Modify / Create)

*   **Fase**: F8.
*   **Proposed Changes**:
    - **`packages/server/src/servicios/registro.ts` (Modify), `packages/shared/src/types/registro.ts` (Modify) y `packages/web/src/componentes/Registro.tsx` (Modify):** una línea en la pestaña Registro por cada tirada.
    - **`packages/server/tests/tirada.test.ts` (Create)** prueba:
      - la simulación de 10 000 tiradas por modificador, dentro de ±1 punto;
      - que la semilla es estable para un mismo turno, y que al regenerar por `/api/turnos/:id/regenerar` es otra (se compara la semilla, no el resultado);
      - el margen determinista;
      - la táctica que anula con los números de CUJ 3, el techo de +1 y el caso descartado cuando el hecho no trata del oponente;
      - el límite de un factor por cita;
      - `numero` sin dos aliados;
      - la clave que no es un eje;
      - la oposición ausente o sin bandas, que pasa a `normal`;
      - el `acto` que no está en la entrada;
      - el hecho de apoyo muerto;
      - el coste por clave, que dura `K` turnos, se calcula al leer y se rebobina;
      - el objeto perdido;
      - la guardia de menores en los costes de relación;
      - el protagonista sin ficha;
      - que no viajan cifras al Narrador.

**La puerta de salida (F9)**

#### 53. `packages/server/src/engine/puerta/validar-pasaje.ts` y `packages/server/src/engine/puerta/lexico.ts` (Create)

*   **Fase**: F9.
*   **Proposed Changes**:
    - **`validarPasaje(frase, estado: EstadoPuerta): ResultadoPuerta`**, una función pura:
      - `EstadoPuerta = { entrada, acto, plantillaResultado, conocidos, presenta, confirmadas: string[], resultadoContado: boolean }`;
      - `ResultadoPuerta = { ok: true, confirmadas: string[], resultadoContado: boolean } | { ok: false, regla: 'R1' | 'R2', motivo: string }`.
    - **Los detectores** son un array con R1 y R2.
    - **`lexico.ts`** contiene los lemas de voluntad, de mente, de percepción y de cuerpo involuntario, las formas en segunda persona generadas a partir de ellos y las conjunciones que separan las cláusulas.
    - **La división en frases** usa la variante de `frasesDe` que conserva los delimitadores.

#### 54. El corte del stream (Modify)

*   **Fase**: F9.
*   **Proposed Changes**:
    - **`packages/server/src/engine/turno.ts`:**
      - el búfer de frases entre `narrar()` y el `yield` (:207-215);
      - al primer rechazo, `break`;
      - si el corte llega antes del resultado, se emite la línea de `textoDeResultado` como evento `aviso_motor`;
      - `guardarTurno`, `corregirPorProsa` (:220), el log (:255) y `postprocesar` (:297) reciben la prosa recortada.
    - **`packages/server/src/llm/provider.ts`:** `FragmentoStream` gana `{ tipo: 'pensamiento', caracteres: number }`.
    - **`packages/server/src/llm/anthropic.ts`:** reenvía los `thinking_delta` como fragmentos de pensamiento.
    - **`packages/server/src/llm/con-registro.ts`:** en el `finally` de `generarStream`, si el stream no terminó, estima la salida (texto más pensamiento, a 4 caracteres por token) y marca `estimado`.
    - **`packages/server/src/llm/simulado.ts` y `packages/server/src/llm/demo.ts`:** soportan el corte y los fragmentos de pensamiento.
    - **`packages/server/src/db/repos/llamada.ts` y `packages/server/src/db/schema.sql`:** la columna `llamada_modelo.estimado` (boolean, false por defecto), en `registrarLlamada`, `FilaLlamada` y `aLlamada`.
    - **`packages/web/src/componentes/Pasaje.tsx` y `packages/web/src/lib/eventos.ts`:** muestran el `aviso_motor` bajo el pasaje.

#### 55. `packages/server/src/db/schema.sql` y `packages/server/src/db/repos/turno.ts` (Modify)

*   **Fase**: F9.
*   **Proposed Changes**:
    - La columna `turno.puerta` (jsonb, null por defecto), con la prosa cruda, la regla y el motivo.
    - `aTurno` no la mapea, así que ninguna respuesta de la API al lector la devuelve.

#### 56. `packages/server/tests/puerta.test.ts` (Create)

*   **Fase**: F9.
*   **Proposed Changes**:
    - Una prueba por cada regla; se comprueba que falla quitando la regla a mano una vez.
    - El corte deja una sola versión del texto en `turno.prosa`, en el extractor y en `ultimosTurnos`.
    - La presentación confirmada dentro de una réplica, y el nombre cortado fuera de ella.
    - El permiso del acto, cláusula a cláusula.
    - El `aviso_motor` cuando el corte llega antes del resultado.
    - El stream cortado de verdad, con el simulado: deja de pedir fragmentos y registra `estimado = true` con el pensamiento.
    - CUJ 2 de punta a punta, con el Narrador simulado.

**Lo resuelto y los bucles (F10)**

#### 57. Extractor, efectos y situación (Modify)

*   **Fase**: F10.
*   **Proposed Changes**:
    - **`packages/server/src/engine/prompts/extractor.ts`:**
      - la sección «Historia ya establecida» lleva los ids de los hechos (:278-281);
      - cada hecho gana `supera`, obligatorio;
      - se añaden `efectos` con su `causa`;
      - la situación actual no describe estados físicos.
    - **`packages/server/src/engine/postproceso.ts`:**
      - `supera` llama a `marcarSuperado` (`packages/server/src/db/repos/memoria.ts:198`);
      - los efectos se aplican con la regla de no reabrir sin causa;
      - `situacionActual` deja de arrastrarse (:333);
      - las `senales` del turno se escriben con `guardarResultadoMotor`, o `desconocido` si falla.
    - **`packages/server/src/db/schema.sql`:** la columna `cabecera.estado_verificado` (boolean, true por defecto; false en el relleno de las partidas existentes).
    - **`worlds/la-septima-invocacion/mundo.json`:** el catálogo de condiciones completo, con `enfermo`, `desaparecido` y `maldito`.

#### 58. Director e hilos (Modify)

*   **Fase**: F10.
*   **Proposed Changes**:
    - **`packages/shared/src/types/director.ts`:** `hiloQueSeCierra: z.object({ hiloId: z.string(), hechoId: z.string() }).nullable()` y `rupturaDeBucle: z.object({ tipo: z.enum(['pnj','hilo','decision']), descripcion: z.string() }).nullable()`, con `.default(null)` en `DecisionGuardadaEsquema`.
    - **`packages/server/src/db/repos/hilo.ts`:** una función nueva, `cerrarHilo(db, turnoId, hiloId, hechoId)`, que llama antes a `registrarCambio`.
    - **`packages/server/src/engine/director.ts`:**
      - `sanearDecision` rechaza las referencias a hilos cerrados;
      - `dirigir()` reintenta una vez si falta la ruptura obligatoria.

#### 59. `packages/server/src/engine/bucles.ts` (Create), `packages/server/src/engine/precarga.ts` y `packages/server/src/engine/prompts/director.ts` (Modify)

*   **Fase**: F10.
*   **Proposed Changes**:
    - `turnosSinAvance(rama: Turno[]): number`, una función pura con las reglas de §15.
    - La precarga la pasa en `EntradaDirector`.
    - El prompt avisa al llegar a `N_bucle` y explica la obligación de rellenar `rupturaDeBucle` cuando se pasa.

#### 60. `packages/server/tests/resuelto.test.ts` y `packages/server/tests/bucles.test.ts` (Create)

*   **Fase**: F10.
*   **Proposed Changes**:
    - **El caso de Elena** (CUJ 4) por las dos vías.
    - **Efectos:**
      - un efecto con una `causa` válida se reabre;
      - una `causa` que apunta a otra entidad se rechaza;
      - si se descarta el hecho de la causa, se descarta el efecto;
      - un `herido` de una tirada después de una herida curada se abre igual.
    - **Hechos e hilos:**
      - `supera` con otra entidad, o con el hecho antiguo ya superado;
      - `hiloQueSeCierra` con un hecho inexistente o superado;
      - rebobinar deshace el efecto resuelto, la superación y el cierre del hilo.
    - **El contador** (CUJ 5):
      - no sube con turnos que solo escriben `personaje_estado` o hechos corrientes;
      - una ruptura con escena nueva lo devuelve a 0, y una ruptura sin otra señal no;
      - sube y baja con el rebobinado;
      - entrenar con tiradas no cuenta;
      - una partida anterior a E2 arranca en 0;
      - `desconocido` no cuenta;
      - falta la ruptura obligatoria, y se reintenta.

**El aviso de gasto (F11)**

#### 61. Sin cambios en el servidor

*   **Fase**: F11.
*   **Proposed Changes**: el servidor ya da `hoyUsd` y `mesUsd` en `GET /api/coste`. La única pieza de servidor, la columna `estimado`, va en el punto 54.

#### 62. `packages/web/src/componentes/AvisoGasto.tsx` (Create), `packages/web/src/componentes/Lector.tsx` y `packages/web/src/lib/api.ts` (Modify)

*   **Fase**: F11.
*   **Proposed Changes**:
    - Tras cada `listo` y al abrir la historia, el lector consulta `GET /api/coste` y lo compara con el último aviso visto en `localStorage` (con try/catch).
    - Umbrales: 2 USD al día y 30 al mes.
    - El aviso es una línea en la esquina inferior, se cierra solo a los 8 segundos o al tocarlo, y no tapa el texto a 375 px.
    - Se prueba en el navegador con un servidor propio y una clave temporal.

**Cierre**

#### 63. `CLAUDE.md` y `docs/DECISIONES-DE-LA-NOCHE.md` (Modify)

*   **Fase**: cierre.
*   **Proposed Changes**:
    - **`CLAUDE.md`**, con los principios nuevos:
      - la puerta de salida y una sola versión del texto;
      - la puerta de entrada y las marcas `{p:id}`;
      - el dado lo tira el código, y la dificultad sale de los datos;
      - los estados son condiciones y no se reabren sin causa.
    - **`docs/DECISIONES-DE-LA-NOCHE.md`**: una sección por fase, con sus cifras.

#### 64. Ajustes de literales y pruebas existentes (Modify)

*   **Fase**: F7 (los campos de `presenta` y `fijos`), F8 (`intento` y `sistema`) y F10 (`hiloQueSeCierra` y `rupturaDeBucle`).
*   **Proposed Changes**:
    - **`packages/shared/src/types/director.ts`:** `decisionDeEmergencia` (:334-356) con los campos nuevos.
    - **`packages/server/src/llm/demo.ts`** (:112) y **`packages/server/src/db/repos/personaje.ts`:** `fijosDesconocidos` (:17-19).
    - **`packages/server/tests/ayuda.ts`:** `fijosDePrueba` y `mundoDePrueba` (:22-70).
    - **`packages/server/eval/contexto.ts`**.
    - **Los literales de decisión de las pruebas existentes:** `packages/server/tests/director.test.ts`, `turno.test.ts`, `motor.test.ts`, `ramas-escena.test.ts`, `ritmo.test.ts`, `llm.test.ts` y `packages/shared/tests/director.test.ts`, entre otras. Se buscan con `grep` por `DecisionDirector` y por `fijos`.

### Precisiones finales (revisión EGM, etapa 9, ronda 2)

Estas precisiones son vinculantes y prevalecen sobre cualquier punto anterior que diga otra cosa. Cada una remite a su hallazgo en `docs/designs/revision-e2/implementation_readiness_report_ronda2.md`.

**F7, conocidos:**
*   **S1, los ids opacos.**
    *   `alias(id, historiaId)` está en `packages/server/src/engine/conocidos.ts`. `onSend` y `enviar()` lo aplican a todo campo con un id de personaje.
    *   Las rutas `:personajeId` (`packages/server/src/rutas.ts`) aceptan el id o el alias.
    *   `packages/web/src/componentes/PorQue.tsx` pinta el epíteto o el nombre que manda el servidor (`etiquetaVisible`), nunca el id.
    *   Prueba: ningún id de un no presentado en ninguna respuesta.
*   **S2, la réplica.** `segmentosDeReplica(parrafo)` es una función nueva en `validar-hechos.ts`.
    *   Devuelve los tramos que dice un personaje:
        *   entre la raya de apertura y la siguiente raya que abre un inciso del narrador;
        *   después de un inciso, el tramo que sigue a la raya que lo cierra;
        *   entre comillas «».
    *   «—Pasa —dice Ysolde.» no cuenta como dicho en la réplica.
*   **S3, tramos del texto original.** `tokens` se exporta. `tramosDeMencion(textoOriginal, formas)` devuelve posiciones en el texto original, con su mayúscula, para `velarNombres` y `mencionesConMayuscula`.
*   **S4, fin de frase.** `frasesStream(texto)`, función nueva, cierra la frase en «.», «?», «!» o «»» seguidos de un espacio o un salto de línea, y no corta en abreviaturas de una sola letra ni en números. `frasesDe` del validador no cambia.
*   **S5 y S6, las marcas.**
    *   `validarUno` recibe el texto con las marcas resueltas a nombre canónico para las reglas 3 a 5, y comprueba la regla 2 por id.
    *   El prompt de fichas, el «Ha oído», la memoria del Narrador, `memoriasCandidatas` y los ecos reciben `mostrarMenciones` según la tabla de §11.
    *   Hay que tocar `packages/server/src/engine/fichas.ts`, `packages/server/src/engine/narrador.ts`, `packages/server/src/engine/prompts/narrador.ts`, `packages/server/src/engine/precarga.ts` y `packages/server/src/engine/ecos/`.
*   **S7, el mensaje del extractor.** Se vela entero, ya montado, igual que el del Narrador. Las marcas se insertan antes del velado, en la lista del reparto.
*   **S8, la lista blanca cerrada de `onSend`:**
    *   los textos de la prosa y de los hechos: `texto`, `prosa`, `ultimoFragmento`, `expediente` y `loQueSabes[].texto`;
    *   los nombres y retratos: `nombre`, `resena`, `impresion` y `naturaleza`;
    *   los motivos: `motivo`, `motivoDiegetico`, `paso`, `notaParaNarrador`, `aQue`, `desde`, `papel`, `justificacion`, `rasgo` y `suceso`;
    *   los hilos y los ecos: `titulo`, `descripcion`, `siguientePaso`, `version` y `quien`;
    *   el resto: `efectoInterno`, `sugerencias` y `descartes`.

    Un campo nuevo con texto libre se añade a la lista y a su prueba.
*   **S9, el stream.** `transmitirTurno(respuesta, historiaId, generador)` recibe la historia, y `enviar()` lee los conocidos al emitir cada evento. El `fin` sale después de `aplicarPresentaciones`.
*   **S10, los fragmentos.** El criterio de F7 cubre los mensajes de los modelos, las respuestas JSON y los eventos `decision`, `fin` y `listo`. Los fragmentos de prosa entran en el criterio de F9, con R2.
*   **S11, las sugerencias.** `ContextoSugerencias` (`packages/server/src/engine/prompts/sugerencias.ts`) gana ids y conocidos. También hay que cambiar `packages/server/src/engine/sugerencias.ts` y la llamada de `packages/server/src/engine/postproceso.ts:243-250`.
*   **S12, la pestaña Memoria.** Los hechos se ven en la pestaña Memoria (`packages/web/src/componentes/PanelEscena.tsx:163-195`). `GET /api/historias/:id/memoria` aplica `mostrarMenciones` en la ruta.
*   **S13, el banco del extractor.** `CasoExtractor` (`packages/server/eval/tipos.ts`) gana `conocidos`. Un caso «nombre» falla si, al mostrarse, el hecho dice el nombre de alguien que no está entre los conocidos.

**F8, la tirada:**
*   **S14, las firmas:**
    *   `resolverIntento(intento, valorProtagonista, indiceDificultad, condicionesActivas, config: { tirada, costesPorClave }, contexto: { oposicionEsPersonaje, inventario }, semilla)`;
    *   `aplicarIntento(db, { turnoId, historiaId, indice, intento, resultado })`;
    *   `indiceDeLetra(letra, bandas)` en `economia.ts`.
*   **S15, las claves sociales.** `sistema.tirada.clavesSociales: string[]`, con `[]` por defecto.
*   **S16, las escrituras que se reutilizan.** Se exportan con estas firmas:
    *   `aplicarRelaciones(db, turnoId, historiaId, cambios: { con, direccion, peso }[])`;
    *   `aplicarObjetos(db, turnoId, historiaId, perdidas: { objetoId }[])`.

    Los hechos que escribe el motor llevan marcas.
*   **S17, el hecho de coste.** Su forma queda en §12.
*   **S18, la ficha.** La tirada no llama a `asegurarFicha`; sin ficha, el protagonista vale 50. Las bandas se escriben en el post-proceso.
*   **S19, el redondeo:** `Math.ceil(subidaAtributo(...) * 1.5)`.
*   **S20, la tabla `condicion`:**

    ```sql
    CREATE TABLE IF NOT EXISTS condicion (
      id text PRIMARY KEY,
      historia_id text NOT NULL,
      entidad text NOT NULL,
      tipo text NOT NULL,
      indice_inicio integer NOT NULL,
      indice_fin integer,
      duracion integer,
      cita text,
      causa text,
      claves jsonb NOT NULL DEFAULT '[]',
      resta integer NOT NULL DEFAULT 1
    );
    ```

    *   `entidad` es el id de un personaje, o `__jugador__` para el protagonista.
    *   `causa` es el id de un hecho, o null.
    *   Lleva un índice sobre `(historia_id, entidad)`.
    *   Cada tipo de `sistema.condiciones` trae su `duracion` y su `resta` por defecto, que se usan cuando el extractor abre un efecto.
*   **S21, `ficha.estado_verificado`.** Es una columna `boolean NOT NULL DEFAULT true`. Una migración `aplicarUnaVez('estado-sin-verificar')` la pone a false en las fichas existentes. Hay que tocar `packages/server/src/db/repos/registro.ts` y `CabeceraFicha`.
*   **S22, `estadoDesdeCondiciones`.** Es nueva y va en `packages/server/src/engine/registro-texto.ts`. Une los tipos activos con «, » («herida, agotada»). `estadoNotable` no cambia.
*   **S23, el estado en F10.** El corte de `estado` en `aplicarCabeceras` se hace en F10. En F8, las condiciones de las tiradas conviven con el estado que escribe el extractor.
*   **S24, `tirada` y `senales`.**
    *   El patrón es el de §12 y §15.
    *   `TiradaGuardadaEsquema` lleva `{ clave, oposicion, acto, factores, modificador, dados, resultado, lineaMotor }`.
    *   `cerrarHilo` se llama después de `aplicarIntento`.
    *   `guardarResultadoMotor` solo escribe `senales`.
*   **S25, el sellado.** El `.catch` de `turno.ts:305` llama a `sellarEfectos(db, turnoId)` y escribe `senales = 'desconocido'`.

**F9 y F10:**
*   **S26, el reintento** se registra con `paso: 'director'` e `intento: 2`.
*   **S27, `aviso_motor`.**
    *   Entra en `EventoMotor` (`turno.ts:59`), en `EventoTurno` (`packages/shared/src/types/api.ts:213`), en `packages/web/src/lib/eventos.ts` y en `packages/web/src/componentes/Lector.tsx:134-158`.
    *   Al recargar, `Pasaje.tsx` lo pinta desde `tirada.lineaMotor`.
*   **S28, el léxico de R1.**
    *   `lexico.ts` genera, para cada lema, las formas de primera persona del singular y del plural, que sirven para leer la entrada del jugador, y las de segunda persona, que sirven para la prosa.
    *   Las palabras de contenido del acto son las que quedan tras quitar una lista de unas 120 palabras vacías (artículos, preposiciones, pronombres, auxiliares).
    *   Una palabra del acto «va con» un verbo si está en su misma cláusula.
*   **S29, la medida 3 de F6.** Una relación grave es un delta ≥ 5 entre el valor anterior y el nuevo, y una escena nueva es un cambio de `turno.escena_id`.
*   **S30, criterios de paso.**
    *   «Las dos vías» del caso de Elena son el efecto `enfermo` y la situación actual.
    *   El registro de la partida real de F9 es informativo y no bloquea.
    *   El contador va en `bucles.ts`.
*   **S31, pruebas y encabezados.**
    *   Cada caso de prueba del plan se entiende con su resultado esperado: se descarta, se rechaza o pasa a la oposición `normal`, según la regla de §12 a §15 que lo motiva.
    *   Los encabezados se completan con los archivos que añaden estas precisiones.

**Menores aceptados sin cambio** (IR2-N, CB2-N y E2-N). Quedan como guía para el plan de cada fase:
*   **Datos y arranque:**
    *   las claves `mana` y `espiritu` van sin tilde;
    *   `rellenarPresentaciones` va dentro de `prepararArranque`;
    *   el bloque estable de *La séptima invocación* ya no nombra a nadie: los nombres están en la biblia y en `hilosIniciales`.
*   **El banco de la puerta** reutiliza `reservado` y `seleccionarCasos`.
*   **Cálculos que hay que fijar:**
    *   `usoNarrador` en un stream cortado se estima como en §13;
    *   la semilla de mulberry32 son los primeros 4 bytes del sha256, en big-endian.
*   **El glosario:** el «rango» es `letraDe`.
*   **El estilo** de las listas de pruebas.

### Verification Plan

*   **Compilation/Build:** `npm run typecheck` al final de cada fase.
*   **Unit Tests:** `npx vitest run <las pruebas de la fase>` en cada fase. En el cierre, una vez, la suite completa.
*   **Test Coverage Requirement:** cada regla de la puerta, cada comprobación de `sanearDecision` y del post-proceso, y cada escritura nueva con `registrarCambio` tiene una prueba que falla si se quita la regla. Se comprueba quitándola a mano una vez.
*   **Bancos:**
    *   F7: `npm run eval:extractor -- --reservados`, que gasta créditos de la API y necesita la aprobación del autor.
    *   F9: `npm run eval:puerta`, con su conjunto reservado al cerrar.
*   **E2E/Integration:**
    *   **Procedimiento:**
        1. Antes de arrancar nada, `curl http://localhost:8787/api/historias`. Si el autor tiene un servidor en marcha, no se arranca otro: se le avisa y se espera a que lo pare.
        2. Se copia `datos/` en el scratchpad y se arranca un servidor propio con una clave temporal.
        3. Al terminar, se borran las partidas de prueba y se para el servidor.
    *   **De F7 a F10:** una partida corta contra la API, de 6 a 10 turnos, en *La séptima invocación*, que pase por el CUJ de la fase.
    *   **En el cierre:** una partida de 30 turnos en *La séptima invocación* que pase por los seis CUJ. Después, `npm run coste` para el gasto por paso.
    *   **El autor** juega una sesión corta tras F6 y otra tras el cierre.
