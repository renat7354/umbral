# Referencia: lo que gustó y lo que falló en las partidas de OOC

**Fecha:** 2026-11-20.

**Fuente:** las 14 partidas del autor en ooc.ai, unos 2,4 MB de texto en total. Las más largas son:
- Lumencia Academy, unos 155 turnos;
- Psychic Academy NOVA, unos 110 turnos;
- The Student Council President, unos 115 turnos;
- Heros Chronicle, unos 77 turnos.

Nueve agentes leyeron las partidas, cada uno su parte. Sus notas están en el scratchpad de la sesión del 2026-11-20 y no se versionan. Este documento las resume.

**Para qué sirve:** es la base para diseñar E2. Recoge lo que hay que conservar de OOC y los siete fallos que el autor no quiere volver a ver.

## Lo que hay que conservar

1. **Cada personaje tiene su propia voz y la mantiene.** Tiene un tic verbal, un gag o una manía fija: Rena duerme y solo se mueve por dulces; Chloe habla en jerga de mercader; Han lo huele todo; Kai habla de sí mismo en tercera persona. La personalidad se nota más en cómo reacciona al protagonista que en lo que cuenta de sí. Funciona mejor cuando cada personaje presente reacciona a su manera, en vez de una reacción de grupo.
2. **Los personajes empujan la escena con ideas propias:** un trato, una apuesta, un pacto, una técnica que enseñan. Casi siempre dejan una decisión abierta para el jugador.
3. **Lo que se aprende de un personaje se usa después.** La red hexagonal, el golpe «dos pulgadas por debajo del glifo» o el brazalete contra el retroceso reaparecen como solución en escenas posteriores.
4. **Los costes avisados se cumplen.** El profesor explica qué precio tiene el guante, y el precio llega dos veces después. Es lo que más se acerca a un fracaso con sentido.
5. **El progreso es visible.** Hay estadísticas con rango y barra, por ejemplo F, F+, E- con 0-100, y el rango sube al llegar a 100. Hay avisos de mejora en la propia prosa («[INT ha mejorado un poco]») y números tangibles («once intentos», «45 segundos»).
6. **El arranque.** Las partidas que funcionaron empiezan con un personaje que quiere algo del jugador y le hace una pregunta directa. Las que se abandonaron empiezan con trámites y menús.
7. **Un resumen con «Recuerda».** El /Recap de OOC tiene acontecimientos, relaciones en los dos sentidos, cosas a recordar y asuntos pendientes. Es buena idea, pero en OOC lo escribe el modelo y mete errores.

## Los siete fallos (con lo que pasó en OOC)

1. **Inventa hechos y los da por ciertos.** Pasa en todas las partidas largas, entre 7 y 12 veces en cada una:
   - colores, habitaciones y aulas que cambian;
   - fechas y días de la semana que no cuadran;
   - cifras que se contradicen: requisitos de rango, años de enfermedad, cuentas de pociones.
2. **Da por hecho que el personaje sabe cosas que nunca se le mostraron.** Pasa en todas, entre 3 y 8 veces en cada una:
   - la narración nombra a alguien antes de que se presente;
   - el panel enseña nombres y rangos que el personaje no conoce;
   - un personaje sabe algo privado sin haber estado delante y sin que nadie se lo contara.
3. **Se apodera del protagonista.** Es el fallo más frecuente: más de 10 veces en cada partida larga.
   - Le escribe discursos enteros, decide qué bebe, qué compra y cuánto estudia, y resuelve horas de práctica por él.
   - Salta el tiempo sin preguntar.
   - En Psychic Academy el autor pegó 19 veces «(Never describe the Renat actions, dialogues, or feelings predictively)». El propio servicio inyecta una nota parecida después de cada respuesta. Aun así se incumple: **pedirlo en el prompt no basta.**
4. **Todo sale irrealmente bien.** En unos 60 turnos de Lumencia hay 0 fracasos del protagonista. Todo es «prodigio» y «milagro». Las heridas se curan con una poción y la afinidad solo sube. En una partida llega a «enamorado/a» en siete días sin ninguna escena que lo justifique.
5. **La historia no avanza.** Se plantan ganchos que nunca se retoman: la frontera del este, el fragmento de cebo de miasma, la Fase 4 del antagonista, amenazada durante 20 turnos. Casi todas las respuestas acaban en «¿qué quieres hacer?», y una misma escena de práctica se repite cuatro o cinco veces. En las partidas cortas el abandono es silencioso: el autor las deja tras 5 a 9 turnos sin consecuencias.
6. **Inventa hechos del protagonista que nunca ocurrieron:** promesas, conversaciones de «ayer», datos que el jugador nunca entregó, pensamientos que se le atribuyen.
7. **Olvida algo ya resuelto.** En Psychic Academy NOVA la profesora Elena se cura en el turno 73-75, y la clase lo confirma. En el turno 98, 25 turnos y cuatro días de juego después, vuelve a estar enferma y se repite la escena de la cura. La causa probable es que el /Recap escrito por el modelo la dejó como «Unresolved», y la historia se reconstruyó desde ese resumen.

## Otros defectos

- **Muletillas que se repiten decenas de veces** («We all know that…», «synergy», «exactly X seconds») y la misma estructura en cada turno: un personaje habla, después otro, y al final una pregunta.
- **Paneles generados por el modelo:** cambian de nombre de campo, se cortan a medias y llevan contadores falsos.
- **Una cifra de relación con tope:** se queda clavada en -200 % durante 20 turnos y deja de decir nada.
- **Deriva del tono con personajes de instituto:** pasa sola de hostilidad a ternura. El muro de menores tiene que vigilar el tono, no solo el contenido explícito.

## Lo que ya hace Umbral y lo que no

| Fallo | Qué lo frena hoy en Umbral | Qué falta |
|---|---|---|
| 1. Hechos inventados | En la **memoria**: el validador con cita (E1). | Nada frena la **prosa** del Narrador si contradice lo establecido. |
| 2. Conocimiento no presentado | Testigos y ecos para lo que hizo el protagonista. | Los nombres: el extractor y el Narrador reciben el reparto con nombres (falla el conjunto reservado). |
| 3. Apoderarse del protagonista | Solo el prompt del Narrador. | Una regla en código que detecte y recorte la prosa que pone palabras o actos al protagonista. |
| 4. Todo sale bien | Los esfuerzos mueven los ejes (el motor calcula cuánto). | Nada decide en código si una acción sale bien o mal. |
| 5. Sin progresión | Hilos con urgencia que crece y un Director que puede empujarlos. | Una medida de turnos sin consecuencias, y no repetir escenas. |
| 6. Hechos inventados del protagonista | El validador exige la cita literal del hecho. | Nada frena que el Narrador lo escriba en la prosa. |
| 7. Olvidar algo resuelto | Solo los hechos anclados. **Corrección (revisión EGM):** `marcarSuperado` existe pero nadie lo llama, ningún código cierra un hilo y `superado_por` vale siempre null. | Todo el lado de escritura: marcar superado, cerrar hilos y no reabrir lo resuelto. |

## c.ai: lo que hace que los personajes evolucionen

**Fuente:** seis partidas de rol del autor en character.ai, leídas por agentes el 2026-11-20:
- Superhero academy, unos 210 turnos;
- Elements RP, unos 350-400 turnos;
- Isekai Fantasy RPG, Classroom isekai, The Wrong Isekai e Isekai Classmate, de unos 25 turnos cada una.

Varias partidas largas quedaron excluidas sin analizar porque contienen contenido sexual o romántico con personajes que son alumnos de instituto, aunque la ficha dijera que eran mayores de edad: las dos de My Hero Academia, Magic school, Arcadia Nexelia, Hero Summoning, Majutsu High, Bully Cheerleader, Popular Classmate, Ex Crush y Alisa. Las copias se borraron.

**El autor dijo que con c.ai lo pasó muy bien. Esto es lo que lo explica:**

1. **Un personaje cambia por un acto concreto del jugador, y el cambio se ve.**
   - Miracle pasa de diosa distante a sonreír cuando el jugador le da las gracias por esperarlo. Un compañero lo nota: «He disarmed her».
   - Natsumi se rompe cuando el jugador la abraza y cuenta la muerte de su hermano.
   - Caspian se azora cuando el jugador lo llama «sweet».
   - En todos estos casos el cambio llega en 2 a 5 turnos, con un gesto visible y a menudo con un testigo que lo comenta. Es lo que más valoró el autor.
2. **Los chistes y apodos que siembra el jugador vuelven turnos después.** Por ejemplo, «Mr. Boring», «little bird», el reembolso que se convierte en «deuda» o el «plot armor» que el villano acepta como regla. Es lo que más hace sentir vivo a un personaje.
3. **Siempre hay una pregunta abierta,** como el destello dorado, la señal «tres cortas, una larga» que vuelve cuatro veces y se cumple al final, o la pluma negra en la ventana. Cada escena empuja a la siguiente, y cuando se resuelve una pregunta aparece otra.
4. **Los pactos tienen reglas escritas:** una noche, tres preguntas, «no interferir». Dan tensión y dejan al jugador discutir la letra. El motor podría guardarlos como reglas que se comprueban.
5. **El «nadie» del grupo:** el invocado por error, sin habilidad o «nulo». Aquí funciona que fallen los intentos de atajo («Status window» no da nada) y que el poder se descubra probando, con reglas y límites que se ganan.
6. **Un contrapeso que no se rinde,** como Elysia, frente a los personajes que acaban cediendo. Si todos se rinden, se pierde la tensión.
7. **Varios personajes en la misma escena,** cada uno con su propósito y su forma de hablar, como los reyes, los compañeros o Ren («I don't lead. I optimize.»).

**Los mismos fallos que en OOC:**
- **Se apodera del protagonista.** Es el fallo más repetido: le escribe monólogos, decide sus emociones y resuelve emboscadas enteras por él.
- **Todo sale bien:** del nivel 1 al 12 en un solo combate, semanas de entrenamiento sin una lesión.
- **Se saben cosas no presentadas,** como «Welcome… Herald. We've been expecting you».
- **Contradicciones en los datos:** compañeros que aparecen y desaparecen de la lista, o la naturaleza del poder que se reescribe.
- **Bucles:** 60 turnos de sparring sin cambiar nada.
- **Promesas de explicación que nunca se cumplen.** Una regla que proponen las notas: que una promesa de un personaje quede registrada como deuda pendiente.
