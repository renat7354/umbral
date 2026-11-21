Status: resolved (auto accept; el autor cambió C2: rebobinar y regenerar vuelven a tirar)

# Informe de resolución, etapa 7 (ronda 1)

**Documento:** `docs/designs/umbral-e2-tu-personaje-es-tuyo.md`, líneas 1-517.

**Hallazgos:** los de `critic_report.md`, C1 a C25 y los menores.

**Clasificación:**
- No hay ningún CONTEST: los hallazgos que se podían comprobar están confirmados. Regenerar rebobina antes de jugar (`rutas.ts:294-295`), y `reglasNarrativas` de U.A. nombra a cuatro personajes (`mundo.json:27,30`).
- Hay un ESCALATE parcial, en el C22: qué hacer con los restos de E1 es una decisión de alcance del autor.

## Propuestas

### C1. Riesgos y requisitos no funcionales (bloqueante): PROPOSE FIX

Dos secciones nuevas antes de Detailed Implementation Plan, con el formato de E0-E1.

**Requisitos no funcionales:**
- **Latencia:** retener una frase añade como mucho la duración de una frase al primer fragmento, y no hay llamadas extra salvo el plan B.
- **Coste:**
  - unos 0,10 USD por turno, como hoy, más la parte de `--reservados` (alrededor de 1 USD);
  - de 6 a 10 turnos por fase en las partidas F7-F11, unos 5 USD;
  - la partida de cierre de 30 turnos, unos 3 USD.

  En total, unos 10 USD con aprobación por fase.
- **Compatibilidad:** las decisiones guardadas siguen validando, porque los arrays nuevos llevan `.default([])` y los campos nullable son opcionales al leer. Las partidas existentes reciben el relleno de presentaciones, y su `cabecera.estado` queda «sin verificar».
- **Vuelta atrás:** las migraciones solo añaden, cada fase se une a `master` por separado, y las biblias neutras se versionan en git.
- **Seguridad:** los costes sociales y de rumor pasan por `rechazoDeMenores` y por las comprobaciones de ecos (`postproceso.ts:363`).

**Tabla de riesgos** (riesgo, señal de detección y mitigación):
1. **El Director es generoso con los factores.** Señal: la distribución de factores y del tipo de apoyo en G10. Mitigación: C10.
2. **R1 corta de más.** Señal: los pasajes por debajo de `M_palabras`. Mitigación: el banco y el plan B.
3. **R2 corta de más en U.A.** Señal: los cortes de R2 por mundo. Mitigación: C13.
4. **La ruptura de bucle con un paso vacío.** Señal: rupturas sin una señal de avance distinta. Mitigación: C14.
5. **La migración de `cabecera.estado`.** Señal: fichas «sin verificar» que nunca reciben un efecto. Mitigación: el extractor propone efectos para los presentes.
6. **El aviso de gasto infravalora.** Señal: la diferencia con la consola en F9. Mitigación: C17.
7. **Fallar puede frustrar.** Señal: la tasa de fallos frente a la sensación del autor tras jugar. Mitigación: los cortes van en `mundo.json`.

### C2. Regenerar borra la tirada (bloqueante): PROPOSE FIX

- La tirada resuelta se guarda en `turno.decisionDirector.tirada`, como `ofertaDeSalto`.
- Al regenerar, `jugarTurno` recibe el id del turno que se descarta. Ese turno hermano sigue existiendo (`rebobinado.ts:85-86`), así que su tirada se reutiliza si la entrada normalizada coincide.
- Regenerar con nota (`rutas.ts:282`: «el jugador está dirigiendo») también la reutiliza: la nota cambia la prosa, no el dado.
- `intento` deja de ser una tabla aparte. El punto 51 pierde la tabla `intento`, y la prueba pasa a ser de punta a punta sobre `/regenerar`.

### C3. La clase de obstáculo la elige el Director (bloqueante): PROPOSE FIX

- La dificultad sin oponente con bandas fijas sale de `mundo.json`: `obstaculos` por lugar o por tipo de acción, con su clase. Si no hay ninguno que encaje, vale `normal`.
- El Director ya no elige la clase: la `oposicion` es un id de personaje o un id de obstáculo del catálogo.
- La `clave` sigue siendo del Director, pero `sanearDecision` comprueba que sea una de las claves admitidas para el obstáculo o para el tipo de acto del catálogo.
- G10 mide qué claves y qué obstáculos se eligen.

### C4. Nombres en el bloque estable fuera de la biblia: PROPOSE FIX

- Todo el bloque estable (premisa, tono, `reglasNarrativas`, instrucciones y ejemplos) se reescribe en forma neutra.
- Para U.A., la premisa ya dice que el protagonista llega a la 1-A. Los compañeros que conoce desde el primer día se marcan con `conocidoDesdeElInicio`, y los demás se neutralizan.
- Una prueba recorre el bloque estable buscando nombres de personajes no conocidos desde el inicio.

### C5. Rutas de la API sin cubrir: PROPOSE FIX

Un único gancho `onSend` de Fastify para `/api/historias/*` aplica `velarNombres` a toda respuesta JSON. `/api/mundos/:id/personajes` (la Biblioteca, antes de crear la partida) devuelve solo los personajes `conocidoDesdeElInicio` y el epíteto de los demás.

### C6. G8 promete más de lo que se hace: PROPOSE FIX

- G8 se limita a las llamadas que escriben texto visible o citable: el Narrador, el extractor y las sugerencias.
- El Director, las fichas y los rumores ven los nombres canónicos a propósito, y se dice por qué: deciden, no escriben prosa.
- El Overview pasa a decir «nadie usa un nombre que el protagonista no ha oído», y lo privado sin testigo se añade a Non-Goals, porque ya lo cubren los ecos de E0-E1.
- Se corrigen «los mensajes que reciben los modelos» y «cubre todas las vías volátiles».

### C7. `situacionActual` como segunda vía del caso de Elena: PROPOSE FIX

- El Narrador recibe los efectos activos en palabras, en lugar de `cabecera.estado`.
- `situacionActual` se filtra contra los efectos resueltos: si menciona el tipo de un efecto resuelto sin uno activo, se descarta.
- La prueba de Elena cubre las dos vías.

### C8. Las decisiones se aplican aunque el corte llegue antes de narrarlas: PROPOSE FIX

- El estado del motor es la verdad: la tirada, `salen` y el cierre de un hilo se aplican igual.
- Si la puerta corta antes de que una frase cuente el acto o el resultado, el turno guarda una «deuda de narración» en `turno.puerta`. El siguiente Narrador la recibe como «queda por contar: …».
- El Narrador recibe la instrucción de contar el resultado de la tirada en el primer párrafo.
- G9 mide cuántos cortes caen antes del resultado.

### C9. El permiso del acto, por frase: PROPOSE FIX

- El permiso pasa a ser por cláusula: la frase se parte por comas y por conjunciones, y solo pasa la cláusula cuyo verbo lleva la palabra del acto.
- «Lanzas la arena, le dices que se rinda» corta en «le dices». El caso va al banco.

### C10. Los factores se validan poco: PROPOSE FIX

- El hecho que apoya «fortaleza anulada» o «debilidad conocida» tiene que tener al oponente en sus `entidades`.
- Como mucho, un factor apoyado solo en una cita del jugador.
- «Número» solo vale si hay al menos dos aliados presentes.

### C11. Sin mecanismo para la causa del efecto: PROPOSE FIX

- `efectos[]` gana `causa`: null, o el índice del hecho de la misma extracción que lo causa. Ese hecho tiene que nombrar a la entidad.
- Los efectos que escribe `aplicarIntento` quedan exentos de la regla de no reabrir: una herida nueva es otra herida.
- **Caducidad:** la precarga del turno en que vence un efecto con duración lo resuelve, con `registrarCambio` en ese turno.

### C12. Cómo vuelve el nombre canónico a un hecho: PROPOSE FIX

- El extractor recibe cada personaje como `{p:id} epíteto o nombre` y escribe las menciones como `{p:id}`.
- El código guarda el texto con las marcas y pone el nombre o el epíteto al mostrar.
- La regla 2 compara por id. Si en la cita sale una descripción distinta («el hombre del chaleco»), basta con que el id esté entre los presentes.
- El banco mide los falsos positivos con prosa velada.

### C13. Correspondencia entre epíteto y nombre, y unicidad: PROPOSE FIX

- Cada presentado lleva en su expediente volátil una línea «Conocido antes como: <epíteto>».
- El cargador da un error fatal si dos epítetos de un mundo coinciden.
- F9 mide los cortes de R2 por mundo, y en U.A. el riesgo de los nombres del canon va a la tabla de C1.

### C14. Romper el bucle no resetea el contador: PROPOSE FIX

- Una `rupturaDeBucle` aplicada cuenta como señal de avance.
- El Director recibe un aviso cuando el contador llega a `N_bucle`, y la obligación cuando lo pasa. G12 pasa a decir: racha máxima ≤ `N_bucle` + 1.
- El cumplimiento se comprueba en `sanearDecision`: si falta `rupturaDeBucle` cuando era obligatoria, se reintenta una vez, como en los fallos de JSON, y después se registra en el log.
- «Cambió algo» significa que la ruptura deja una señal distinta de un `hiloQueAvanza.paso` vacío.

### C15. Las señales no se pueden contar solo por tabla: PROPOSE FIX

El post-proceso guarda las señales del turno en `turno.decisionDirector.senales`, como pedía el brief. El contador las lee de la rama, así que no hay que comparar columnas.

### C16. Muestras insuficientes: PROPOSE FIX

- El banco de la puerta pasa a tener al menos 240 frases, con al menos 80 positivas, y un reservado de 60 frases con al menos 20 positivas.
- G10 valida la fórmula con la simulación pura. En la partida solo se mide la distribución de factores, de claves y de obstáculos.

### C17. El gasto de los streams cortados y el aviso: PROPOSE FIX

- **La estimación** cuenta los `thinking_delta` si llegan, y si no, usa como cota superior el `max_tokens` de pensamiento.
- **La columna `estimado`** se añade a la migración de `llamada_modelo`.
- **El aviso** también se calcula en `GET /api/historias/:id`, comparando con el último aviso visto, que guarda el cliente en `localStorage`. Así cubre las conexiones cerradas y las llamadas de fuera de un turno.
- **El cálculo** usa `gastoEntre` en lugar de `resumenPorPaso`, con el día en la hora local del servidor.

### C18. Alternativas rechazadas por «el autor eligió»: PROPOSE FIX

- **Una sección nueva, «Decisiones del autor»,** con cada decisión y su fecha, y un enlace a `concepts_brief.md` («Decisiones ya tomadas por el autor»).
- **Cada «Por qué no» gana su motivo técnico:**
  - **El extractor propone la presentación:** el post-proceso puede fallar y, además, llega tarde para la puerta.
  - **Reducir G11 a hechos e hilos:** deja abierta la vía de la ficha.
  - **Cuatro resultados:** no hay código que sostenga el cuarto.
  - **Cambiar de clave:** devuelve el margen al modelo.
- **El rechazo de «solo patrones»** se reescribe: la diferencia está en que el patrón solo confirma lo que propuso el Director, no lo descubre. Se reconoce que «todos la llaman X» no se confirma.
- **La línea 509** pasa a «Aplazada a E3».

### C19. Referencias fuera del ámbito y secciones sin pareja: PROPOSE FIX

- Open Questions sube antes del plan detallado, como en E0-E1.
- Las fases F6-F11 se presentan en una línea al final del Overview.
- Nuevas alternativas para §16 (un tope que bloquea frente al aviso; el estado «ya avisado» frente al cruce del umbral) y para §11 (la tabla `presentacion` frente a la columna).
- Un CUJ 6 de bucles.
- Una §17 corta para la medida de G7, que remite al punto 41.

### C20. Parámetros sin definir: PROPOSE FIX

Se añaden al Glosario con sus valores *(propuesta)*:
- `M_palabras` = 120;
- K = 3 turnos;
- el margen determinista = ±5 sobre el modificador final.

### C21. La numeración y el orden de los fallos: PROPOSE FIX

- «Las cuatro primeras son las que E2 aborda primero.»
- Se añade la correspondencia con `referencia-ooc.md` y la frecuencia de cada fallo según la fuente.

### C22. Los restos de E1: ESCALATE parcial

- **Los hechos:** el brief los metía en E2. Son los huecos de G5, las extracciones vacías en pasajes de tránsito y las flexiones fuera de la lista.
- **La propuesta:** nombrarlos en Non-Goals como «trabajo del banco del extractor, en un plan propio después de F7», porque F7 cambia el mensaje del extractor y conviene medirlos después.
- **Lo que decide el autor:** si prefiere meterlos como fase propia de E2.

### C23. Términos que faltan en el Glosario: PROPOSE FIX

Rango, coste, clave, eje, banda y paso, entrada normalizada, oposición y obstáculo, R1 y R2, y el principio QUÉ/CUÁNTO («los modelos dicen qué pasa; el código decide cuánto»).

### C24. Afirmaciones sobre la táctica y el dado: PROPOSE FIX

- «La ventaja de base del oponente no baja el modificador por debajo de -2.»
- «Acerca el resultado a la regla del autor: con -2, el protagonista sale adelante un 28 %, y con más factores la derrota del fuerte llega a ser segura (+5 o más).»
- **El motivo contra 1d20:** «cada punto de modificador mueve la probabilidad un 5 % fijo, así que la diferencia entre personajes pesa igual en todo el rango. Con 2d6, un punto pesa más cerca del centro.»
- **El tope fijo:** «con un tope de ±3, una diferencia de -8 o más da fallo sin tirar aunque el plan sea perfecto».

### C25. El título de la alternativa de la biblia: PROPOSE FIX

El título pasa a ser «Regenerar la biblia en cada presentación, con los nombres de los presentados y los epítetos de los demás».

### Menores

**PROPOSE FIX para todos,** porque son baratos:
- **Formato:**
  - marcadores de lista uniformes (`*` en el primer nivel);
  - los predecesores como enlaces;
  - las alternativas en el orden de §11 a §16;
  - en el diagrama, la puerta de entrada también delante de las sugerencias y de la API;
  - la nota sobre la numeración §.
- **La tabla de 2d6:** con fracciones (6/36, 15/36, 15/36), y separando «tres resultados (decidido)» de «cortes (propuesta)».
- **Redacción:**
  - «sensibilidad (*recall*)» en lugar de «recall»;
  - «no hace llamadas a la API»;
  - «sustituye, por coincidencia de texto, …»;
  - «el señor Pell» pasa a «el Afinador»;
  - la causa de E0: la extracción vacía se reintenta;
  - «la historia lleva 5 turnos sin avanzar»;
  - un solo verbo, «mostrar»;
  - «señal de avance» en todo el documento;
  - «la pestaña Registro»;
  - los metadatos en español;
  - «0,10 USD».
- **Juicios:** se calibran los ocho juicios absolutos.
- **Cifras:** «algo más de progreso» pasa a +50 % *(propuesta)*; «aviso pequeño» se define (una línea, esquina inferior, sin tapar el texto a 375 px); el umbral mensual por defecto es de 30 USD.
- **Lo que señaló el revisor de diseño:**
  - el hilo de Elena se cierra en el turno siguiente a la cura, y CUJ 4 lo dice;
  - la entrada normalizada queda definida: minúsculas, sin puntuación ni espacios repetidos;
  - el relleno de presentaciones se limita al nombre dicho en la prosa mostrada;
  - se reconoce como limitación que las presentaciones espontáneas del Narrador se cortan;
  - «el nombre dentro de una réplica» (sin atribuir quién habla).
