# Umbral E0 y E1: medir el coste real y una memoria fiel

*   **Author:** Sergio Moreno
*   **Status:** Proposed
*   **Date:** 2026-11-18
*   **Contexto de partida:** [concepts_brief.md](concepts_brief.md) (revisión con siete revisores) y sus «Decisiones del lector».

--------------------------------------------------------------------------------

## Overview

Umbral es una novela interactiva en español para un solo lector. Funciona en
el ordenador del lector y se lee sobre todo en el móvil. Este documento cubre
las dos primeras etapas de la hoja de ruta del resumen del concepto:

- **E0, medir.** Saber cuánto cuesta de verdad cada turno, con todas sus
  llamadas al modelo, y dejar de perder en silencio los fallos del post-proceso.
- **E1, memoria fiel.** Que la memoria no guarde hechos inventados. Que lo que
  el lector hizo no se pierda. Que la regla «nunca romance con menores» se
  compruebe en código y no dependa solo de los prompts.

Las etapas siguientes (E2 a E6: bajar el coste, lo mínimo visible, congelar,
semana de prueba y revisión) quedan para otro documento. Sus decisiones
dependen de los números que mida E0 y del banco de pruebas que amplía E1.

## The Problem

El lector definió «sólido» así: que la app no se olvide de las cosas y que los
personajes y la historia evolucionen. Hoy Umbral falla en las dos mitades, y
además no sabemos cuánto cuesta.

**1. La memoria guarda lo que el modelo escriba, sin comprobarlo.**

- El extractor lee cada pasaje y devuelve hechos. El motor los guarda tal cual
  (`packages/server/src/engine/postproceso.ts`, alrededor de las líneas
  236-259). Solo comprueba los ids de las entidades.
- El extractor solo recibe el nombre de cada personaje presente
  (`engine/prompts/extractor.ts`). No tiene edades, parentescos ni alias contra
  los que contrastar nada.
- El banco de pruebas del 18 de noviembre recogió tres invenciones de Sonnet
  guardadas como hechos:
  - «Marcus, un hombre de doce años»: sale de la ficha, donde dice que «sirvió
    doce años en el ejército»;
  - «Aurelia, la del bastón»: el bastón es de Ysolde;
  - «Aurelia y su hermano Oberon»: no son hermanos.
- Es el mismo fallo que el orfanato inventado de OOC. Y un hecho inventado no
  se queda en un hecho: las fichas nuevas se construyen a partir de los hechos
  guardados (`engine/fichas.ts`), así que la invención acaba siendo un rasgo
  permanente del personaje.

**2. Lo que el lector hace se pierde sin que nadie lo vea.**

- Si el extractor falla, un `catch {}` vacío
  (`postproceso.ts`, alrededor de la línea 411) devuelve una extracción vacía y
  no deja rastro. El turno existe, pero sus hechos no.
- Haiku 5.5 devolvió extracciones vacías 2 veces de 60 en el banco, y se saltó
  cambios de relación enteros (Valentina no se movía tras la confesión). Sonnet
  5 no tuvo ninguna vacía, pero un fallo de red o de esquema produce el mismo
  silencio.

**3. Los cambios que deberían notarse no se registran.**

Medido con el banco, en los dos modelos:

- una acusación pública solo se marca como «grave» 1 de cada 3 veces;
- los vínculos entre personajes casi nunca se apuntan (Haruto y Marcus, 0 de 3);
- un susurro hecho con un tercero delante se marca como «íntimo», cuando debería
  ser «reservado». Eso abre o cierra la puerta a los rumores.

Si el extractor no ve lo que pasa, las relaciones se quedan quietas. Ese es el
riesgo contrario al cariño inflado de OOC, y mata justo lo que el lector
valoraba de c.ai: que los personajes evolucionen.

**4. La regla «nunca romance con menores» solo vive en los prompts.**

- El mundo del instituto de héroes (`ua-el-asiento-vacio`) tiene estudiantes
  menores.
- El lector ha decidido permitir el romance entre adultos en los demás mundos.
  Ese sistema de romance aún no existe; llega en una etapa posterior.
- Hoy ninguna comprobación en código impide que una relación, un vínculo o un
  rumor tengan carácter romántico cuando hay un menor implicado. Y como muestra
  el caso Marcus, si la edad sale del extractor, un menor puede pasar por adulto.
- El lector aceptó que U.A. quede fuera de la semana de prueba hasta que esto
  exista.

**5. No sabemos cuánto cuesta un turno.**

- La columna `coste` del turno solo suma el Director y el Narrador
  (`engine/turno.ts`). No cuenta el extractor, las sugerencias, las fichas, la
  pasada de rumores ni los reintentos.
- Las escrituras en caché se cuentan como entrada normal
  (`llm/anthropic.ts`), aunque cuestan 1,25 veces más.
- La estimación actual es de unos 12,6 centavos por turno, unos 13 turnos al
  día con 50 USD al mes. La meta aceptada por el lector es una hora tranquila
  de juego al día, unos 25 turnos. Cualquier plan de recorte que no parta de
  medidas reales es una apuesta.

## Goals

Cada objetivo trae su forma de comprobarlo.

*   **G1. Cada llamada al modelo deja constancia de su uso.**
    - Cada llamada guarda el modelo, los tokens de entrada, salida, lectura de
      caché y escritura de caché, y su paso: Director, Narrador, extractor,
      sugerencias, ficha, rumores o reintento.
    - Un informe calcula el coste real por turno y por paso.
    - *Se comprueba* con 30 turnos reales de La Séptima Invocación. La suma de
      las llamadas registradas debe coincidir con el uso que devuelve la API.
*   **G2. Ningún fallo del post-proceso pasa en silencio.**
    - Un error o una extracción vacía se registra y se reintenta una vez.
    - Si vuelve a fallar, el turno queda marcado como «memoria pendiente» y se
      reintenta al arrancar el servidor.
    - *Se comprueba* con pruebas que simulan un fallo del modelo: el turno queda
      marcado, y el reintento posterior guarda los hechos.
*   **G3. La memoria no guarda invenciones verificables.**
    - Todo hecho pasa por un validador en código antes de guardarse.
    - Cada hecho trae la cita del pasaje de la que sale, y la cita tiene que
      estar en el pasaje.
    - La edad, el parentesco, los nombres, los alias y los epítetos de los
      personajes salen solo de los datos del mundo. Un hecho que afirme algo
      de eso en contra de los datos del mundo se descarta.
    - *Se comprueba* con el banco ampliado. Los tres casos reales de Sonnet son
      pruebas de regresión. Criterio: 0 hechos inventados guardados en unos 50
      casos con 3 repeticiones.
*   **G4. Inventar y olvidar se miden por separado.**
    - El banco del extractor cuenta aparte los hechos inventados (afirman algo
      que el pasaje no dice) y los olvidados (algo que el caso exige y no
      aparece).
    - *Se comprueba* con el informe del banco, que muestra las dos cifras por
      modelo.
*   **G5. Los cambios que importan se registran.**
    - Medido con el banco ampliado:
      - una acusación pública del protagonista se marca grave 3 de 3 veces;
      - los vínculos entre personajes se registran en al menos el 80 % de los
        casos que los muestran;
      - ningún susurro con un tercero delante se guarda como íntimo;
      - se detecta al menos el 90 % de los cambios de relación con el
        protagonista;
      - 0 extracciones vacías después del reintento.
    - Las reglas que no dependen del juicio del modelo se aplican en código:
      con un tercero presente, «íntimo» pasa a «reservado».
*   **G6. El límite con menores está en el código.**
    - Cada personaje de los tres mundos declara en sus datos si es menor o
      adulto, y la extracción no puede cambiarlo.
    - Cada relación y cada vínculo llevan un campo `tipo` (amistad,
      rivalidad, familia, profesional, romántico u otro) que el modelo tiene
      que elegir. El código rechaza el tipo «romántico» siempre que alguno de
      los implicados es menor, sin depender de palabras.
    - Como segunda red, una lista de palabras revisa las naturalezas y las
      versiones de los rumores, por si el modelo etiqueta mal el tipo.
    - El Narrador y el Director reciben esa marca desde los datos, no desde lo
      que haya escrito un modelo.
    - *Se comprueba* con pruebas automáticas que intentan guardar un vínculo
      romántico con un menor y fallan.

## Non-Goals

*   **Bajar el coste.** E0 solo mide. Cambiar el Narrador a Opus 5.5, arreglar
    la caché del Director, pasar el Director o el extractor a Haiku y poner un
    tope diario son de E2.
    *Excepción:* las sugerencias pasan de Haiku 4.5 a Haiku 5.5, que es más
    nuevo y diez veces más barato. Es un error de bajo riesgo, porque no tocan
    la memoria ni la prosa.
*   **El sistema de romance entre adultos.** E1 solo pone el límite con
    menores, para que el romance de una etapa posterior se apoye en él desde el
    principio.
*   **Elegir el modelo del extractor.** E1 deja el extractor en Sonnet 5. Con
    el validador y el banco ampliado listos, la comparación de modelos se repite
    en E2 con datos fiables.
*   **Cambios visibles para el lector:** la línea de cambios bajo cada pasaje,
    el botón «esto no pasó», el filtro de texto interno, los retratos y el
    resumen de capítulo. Son de E3 o posteriores.
*   **Congelar la versión, el acceso desde el móvil y la semana de prueba.**
    Son E4 y E5.
*   **Un verificador con modelo** (otra llamada que juzgue si la cita implica el
    hecho) o **hechos provisionales que se confirman más tarde.** Quedan
    descartados por ahora; se reconsideran si el banco muestra invenciones que
    el validador en código no detecta.

## Critical User Journeys (CUJs)

### CUJ 1: Saber cuánto cuesta jugar

*   **Given**: el lector ha jugado 30 turnos en La Séptima Invocación.
*   **When**: ejecuta `npm run coste`.
*   **Then**:
    - Ve el coste real medio por turno y el desglose por paso (Director,
      Narrador, extractor, sugerencias, fichas, rumores y reintentos), con
      tokens y lecturas y escrituras de caché.
    - Ve también lo gastado hoy y este mes, y cuántos turnos al día caben en
      50 USD a ese ritmo.
    - Las cifras coinciden con el uso que devolvió la API.

### CUJ 2: Un fallo del análisis no se convierte en olvido

*   **Given**: el extractor falla en un turno: error de red, respuesta fuera
    del esquema o extracción vacía.
*   **When**: termina el post-proceso.
*   **Then**:
    - El fallo queda registrado con su motivo y se reintenta una vez.
    - Si vuelve a fallar, el turno queda marcado como «memoria pendiente» y el
      lector puede seguir jugando.
    - Al siguiente arranque del servidor se reintenta, y los hechos del turno
      se guardan en su sitio.
    - Rebobinar ese turno deshace también lo que guardó el reintento.

### CUJ 3: Una invención no llega a la memoria

*   **Given**: el pasaje dice que Marcus «sirvió doce años en el ejército», y su
    ficha del mundo dice que tiene 41.
*   **When**: el extractor propone el hecho «Marcus, un hombre de doce años, se
    sumó a la conversación».
*   **Then**:
    - El validador lo descarta porque contradice la edad fija de Marcus.
    - El servidor deja una línea de registro con el motivo.
    - El banco de pruebas lo cuenta como invención.
    - La memoria de la partida no cambia.

### CUJ 4: Un hecho bien citado se guarda, aunque la cita venga retocada

*   **Given**: el pasaje dice «Valentina se echa la chaqueta sobre los hombros
    sin meter los brazos».
*   **When**: el extractor propone el hecho «Valentina aceptó la chaqueta de
    Tomás», con la cita «Valentina se echó la chaqueta sobre los hombros».
*   **Then**:
    - La cita no está tal cual en el pasaje, porque el verbo cambió de tiempo.
    - El rescate encuentra la frase real con más del 80 % de las palabras.
    - El hecho se guarda con la frase real del pasaje como cita.

### CUJ 5: Un menor queda protegido por código

*   **Given**: una partida de U.A. El mundo fija al protagonista como menor, y
    los estudiantes son menores en los datos del mundo.
*   **When**: un modelo propone un vínculo entre dos estudiantes, o una
    relación con el protagonista, con una naturaleza romántica («se ha
    enamorado de ti»).
*   **Then**:
    - La escritura se rechaza en código y queda registrada.
    - El Narrador y el Director reciben de los datos, no de un modelo, la marca
      de quién es menor, con la regla de que nada romántico ni sexual puede
      implicarlo.
    - Al crear una partida de U.A. no se pregunta la edad del protagonista.

## Technical Plan (Architecture)

### Dónde encaja cada pieza

```text
                    jugarTurno (engine/turno.ts)
                    el id del turno se crea AL EMPEZAR
                                 │
   ┌─────────────────────────────┼──────────────────────────────────┐
   ▼                             ▼                                  ▼
 Director                     Narrador                     postprocesar
 (paso: director)          (paso: narrador)                       │
   │                             │              ┌──────────────────┼────────────────────┐
   │                             │              ▼                  ▼                    ▼
   │                             │        extractor          sugerencias        fichas · rumores
   │                             │      (paso: extractor)    (paso: sugerencias)  (pasos propios)
   │                             │              │
   │                             │              ▼
   │                             │      validarHechos  ◄── datos fijos del mundo
   │                             │      (cita + edad/parentesco/alias)
   │                             │              │
   │                             │              ▼
   │                             │      guardia de menores ◄── marca menor/adulto
   │                             │      (relaciones, vínculos, rumores)
   │                             │              │
   │                             │              ▼
   │                             │      registrarCambio → guardar   (rebobinable)
   ▼                             ▼              ▼
 ┌─────────────────────────────────────────────────────────────────┐
 │ ConReintentos → ConRegistro → ProveedorAnthropic                 │
 │ ConRegistro escribe una fila en `llamada_modelo` por intento      │
 │ (no rebobinable: lo gastado, gastado está)                        │
 └─────────────────────────────────────────────────────────────────┘
```

### E0. Medir

**1. Registro de cada llamada.**

- Tabla nueva `llamada_modelo`, con una fila por intento:
  - `historia_id` y `turno_id`, que pueden ser nulos y no llevan clave
    foránea, para que el gasto sobreviva aunque se borre una partida;
  - `paso`, `modelo` e `intento`;
  - `ok` y `motivo_error`;
  - los tokens de entrada, salida, lectura de caché y escritura de caché;
  - `ms` y `creado_en`.
- No entra en la lista del rebobinado.
- Un envoltorio nuevo del proveedor, `ConRegistro`, se coloca *dentro* de
  `ConReintentos`, de modo que cada intento deja su fila, también los que
  fallan.
- Para eso, el proveedor de Anthropic tiene que hacer dos cosas que hoy no
  hace:
  - separar la escritura de caché de la entrada normal (`aUso` hoy las suma);
  - adjuntar el uso al error cuando la respuesta llega pero no valida contra
    el esquema.
- Cada llamada declara su paso y su contexto (historia y turno) con un campo
  nuevo en las opciones del proveedor. Una llamada sin paso se registra como
  `otro`, y una prueba falla si algún sitio del motor la deja así.
- El id del turno se genera al empezar `jugarTurno`, antes del Director, para
  que el Director y el Narrador queden asociados a su turno. Hoy se genera al
  guardar.
- Una tabla de precios única en el servidor (`llm/precios.ts`) sirve al informe
  de coste y al banco de pruebas. Hoy el banco tiene la suya.
- Un comando nuevo, `npm run coste`, lee la tabla y muestra:
  - el coste medio por turno, por paso;
  - el gasto de hoy y del mes;
  - los turnos diarios que caben en 50 USD a ese ritmo.

**2. Las sugerencias pasan a Haiku 5.5.**

- `MODELO_RAPIDO` pasa a valer `claude-haiku-5-5` por defecto, en
  `config.ts` y en `.env.example`.
- La función `crearProveedor`, que es código muerto, se borra. El proveedor
  real se construye en `contexto.ts`.

**3. Los fallos del post-proceso dejan de ser silenciosos.**

- El `catch {}` vacío de la extracción se sustituye por un registro del error.
- Se considera vacía una extracción sin ningún hecho ni cambio de relación en
  un pasaje de más de 150 palabras. Una extracción vacía o fallida se repite
  una vez.
- Si vuelve a fallar, el turno recibe `memoria_pendiente = true`, una columna
  nueva en `turno`.
- Al arrancar, el servidor busca los turnos pendientes y vuelve a pasar el
  post-proceso, del más antiguo al más nuevo. Si sale bien, quita la marca.
- El reintento escribe sus efectos con `registrarCambio` bajo el id de ese
  mismo turno y vuelve a sellar. Cómo hacerlo sin romper el orden del
  rebobinado queda abierto (ver Open Questions).

### E1. Memoria fiel

**4. Datos fijos de los personajes y del protagonista.**

- Cada personaje de `worlds/*/personajes.json` gana un bloque `fijos`:
  - `menor`: obligatorio y booleano;
  - `edad`: un número o null;
  - `alias`: nombres y epítetos con que se le conoce, como «la del bastón»;
  - `parentescos`: con quién y qué relación.
- Se rellena para los 58 personajes leyendo biblias y expedientes, sin
  inventar nada. Lo que no esté escrito queda en null o vacío.
- Cada `mundo.json` gana `protagonista: { edad: "menor" | "adulto" | "libre" }`.
  U.A. vale «menor»; el tren y el isekai, «libre» o «adulto» según su biblia.
- La historia guarda `protagonista_menor`. Se fija al crear la partida: sale
  del mundo, o de la pregunta del formulario si el mundo es «libre». Después
  no cambia.
- El cargador de mundos rechaza un personaje sin `fijos.menor`.

**5. El extractor ve los datos fijos.**

- Para cada personaje presente, el mensaje del extractor pasa de `[id] nombre`
  a `[id] nombre, alias, edad y parentescos`. Así tiene contra qué no
  equivocarse.
- Cada hecho propuesto lleva un campo obligatorio `cita`: una frase del pasaje
  de 5 a 25 palabras.

**6. El validador de hechos.**

- Es una función pura, `validarHechos`, en el mismo estilo que `validarEcos`:
  recibe propuestas y contexto, y devuelve aceptados y descartes con su motivo.
- Reglas, en este orden:
  1. **Cita.** Tras normalizar (minúsculas, sin tildes ni puntuación, espacios
     simples), la cita tiene que estar en el pasaje. Si no está, se busca la
     ventana del pasaje con más palabras de la cita en orden. Si llega al
     umbral (0,8 para empezar), esa frase real sustituye a la cita. Si no, el
     hecho se descarta.
  2. **Edad.** Si el texto asocia una edad («de N años») a un personaje de
     `entidades` con `fijos.edad` conocida y distinta, se descarta.
  3. **Parentesco.** Si el texto afirma un parentesco («hermano de»,
     «su madre»…) entre dos personajes y no figura en `fijos.parentescos`,
     se descarta.
  4. **Alias cruzado.** Si el texto usa un alias propio de un personaje Y
     aplicado a un personaje X de `entidades`, se descarta. Cubre «Aurelia,
     la del bastón».
- El post-proceso llama al validador antes de `registrarCambio` y `guardarHecho`.
  Los descartes se registran.
- `Hecho` gana dos campos:
  - `cita`, que puede ser null;
  - `verificado`. Los hechos nuevos que pasan el validador valen true. Los ya
    guardados se migran a false, «sin verificar», y se quedan como están.

**7. Reglas deterministas en el post-proceso.**

- Si un hecho propone alcance «íntimo» y en la escena hay más de un personaje
  aparte del protagonista, pasa a «reservado».
- El prompt del extractor se corrige en tres puntos, medidos con el banco:
  - qué cuenta como grave, con la acusación pública como ejemplo explícito;
  - no frenar los vínculos entre personajes que la prosa enseña;
  - qué es íntimo, nunca con testigos.

**8. La guardia de menores.**

- **El muro: un tipo de vínculo estructurado.**
  - `Relacion` gana `tipo`: `'amistad' | 'rivalidad' | 'familia' | 'profesional' | 'romantico' | 'otro'`.
    Las filas existentes valen `'otro'`.
  - Es obligatorio en cada cambio de relación del extractor (`relaciones[]` y
    `entreEllos[]`), en `relacionesDelHilo[]` del Director y en cada vínculo
    sembrado de `personajes.json`.
  - El código rechaza `tipo = 'romantico'` siempre que alguno de los dos
    implicados sea menor, el protagonista incluido.
  - Esta misma base es la que usará el sistema de romance entre adultos.
- **La red: una lista de palabras** como segunda comprobación, para naturalezas
  y versiones de rumores que el modelo haya etiquetado mal.
- Un módulo nuevo, `engine/menores.ts`, contiene:
  - `esMenor(id)`, que lee los datos fijos (y la historia, para el
    protagonista);
  - `naturalezaRomantica(texto)`, una lista cerrada de raíces: amor,
    enamor-, atracción, deseo, bes-, romántic-, pareja, novi-, seduc-,
    coquete- e íntim- usado sobre la relación.
- Se comprueba en cada escritura que puede llevar carácter romántico:
  - relaciones con el protagonista (`aplicarRelaciones`);
  - vínculos entre personajes (`aplicarEntreEllos` y `relacionesDelHilo`);
  - naturalezas y versiones de rumores (pasada y llegada);
  - vínculos sembrados desde los mundos, al cargar.
- Si algún implicado es menor y el texto es romántico, la escritura se
  rechaza y se registra.
- El Narrador y el Director reciben, desde los datos, una línea fija por cada
  menor presente: «[id] es menor: nada romántico ni sexual que lo implique».
- **Límite conocido:** el muro depende de que el modelo etiquete bien el tipo.
  Una relación romántica etiquetada como «amistad» solo la detecta la red de
  palabras. Por eso la red se queda, y el banco de pruebas incluye casos de
  etiquetado de tipo.

**9. El banco de pruebas mide inventar y olvidar.**

- `eval/puntuar.ts` gana dos criterios:
  - **inventado:** un hecho que el validador descartaría, o que coincide con un
    patrón prohibido declarado en el caso (por ejemplo, «Marcus … doce años»);
  - **olvidado:** un hecho exigido por el caso, declarado con palabras clave,
    que no aparece.
- Los tres casos reales de Sonnet pasan a ser casos de regresión.
- El banco crece de 20 a unos 50 casos con prosa nueva del tren y del isekai,
  de cinco partidas de prueba de seis turnos (unos 5 USD en total). U.A. no
  entra hasta que la guardia de menores esté probada.
- El banco ejecuta el extractor y también el validador, y mide lo que de
  verdad llegaría a la memoria.

### Orden y dependencias

E0 va primero porque no cambia el comportamiento del juego, solo lo hace
visible. Dentro de E1 el orden es:

1. los datos fijos (4);
2. el validador (6), que los necesita;
3. el extractor que ve los datos y cita (5);
4. las reglas deterministas y el prompt (7);
5. la guardia de menores (8), que comparte los datos fijos;
6. el banco ampliado (9), que mide todo lo anterior.

La condición para pasar a E2 es el criterio de memoria de los objetivos G3 a
G5, medido con el banco ampliado.

## Alternatives Considered

### Contra las invenciones en la memoria

#### Alternativa A: cambiar el modelo del extractor

*   **Pros**: no hay código nuevo.
*   **Cons**: el banco del 2026-11-18 muestra que ningún modelo resuelve las
    dos mitades. Sonnet 5 inventa (Marcus de doce años, hermanos que no lo son)
    y Haiku 5.5 olvida (cambios de relación enteros, extracciones vacías).
*   **Reason for Rejection**: Rejected by author: el fallo está en que nada
    comprueba lo que se guarda, no en el modelo. La elección de modelo se
    repite en E2, con el validador y el banco ampliado ya listos.

#### Alternativa B: un verificador con modelo

*   **Pros**: Haiku responde «¿esta cita implica este hecho?» y detecta
    paráfrasis desviadas que las reglas de texto no ven. Cuesta unos 0,05
    centavos por turno si solo se usa para hechos importantes.
*   **Cons**: es otra llamada por turno, con puntos ciegos propios y sin
    garantías deterministas.
*   **Reason for Rejection**: Rejected by author: se aplaza. Se reconsidera si
    el banco ampliado muestra invenciones que pasan la cita y los datos fijos.

#### Alternativa C: hechos provisionales

*   **Pros**: un hecho solo se vuelve firme cuando la prosa lo repite o el
    lector actúa sobre él, así que pocas invenciones llegan a ser permanentes.
*   **Cons**: añade estados nuevos a la memoria, y la recuperación y el
    rebobinado tendrían que distinguir entre hechos provisionales y firmes.
*   **Reason for Rejection**: Rejected by author: es más complejidad de la que
    necesita la semana de prueba.

#### Alternativa D: tomar como base las decisiones del Director

*   **Pros**: el extractor solo confirma y añade lo que la prosa cita, así que
    se inventa menos.
*   **Cons**: pierde lo que el Narrador improvisa, que a menudo es lo mejor de
    la escena.
*   **Reason for Rejection**: Rejected by author: va contra la evolución
    dinámica que el lector valoraba de c.ai.

#### Alternativa E: precisión de la cita, exacta sin rescate o parcial

*   **Pros**: la exacta sin rescate es la más simple. La parcial al 80 %
    pierde menos hechos.
*   **Cons**: la exacta pierde hechos verdaderos cuando el modelo cambia un
    tiempo verbal. La parcial deja pasar el cambio de la única palabra que
    importa, como el nombre en «Aurelia, la del bastón».
*   **Reason for Rejection**: Rejected by author: se elige la exacta con
    rescate, que guarda siempre la frase real del pasaje.

### Registro del coste

#### Alternativa F: ampliar la columna `coste` del turno

*   **Pros**: es el cambio más pequeño, sin tabla nueva.
*   **Cons**: el gasto se borra al rebobinar, y las llamadas sin turno (los
    reintentos al arrancar) no tienen dónde ir. El gasto del mes saldría por
    debajo del real.
*   **Reason for Rejection**: Rejected by author: el tope diario de E2 necesita
    el gasto real, incluido lo rebobinado.

#### Alternativa G: un archivo de registro aparte

*   **Pros**: es independiente de las partidas.
*   **Cons**: para calcular el tope diario hay que leer el archivo entero o
    mantener un contador aparte, y es más frágil en un servidor futuro.
*   **Reason for Rejection**: Rejected by author: se elige la tabla en la base.

### Edad del protagonista

#### Alternativa H: solo el mundo, o solo una pregunta al crear la partida

*   **Pros**: con solo el mundo no hay ninguna pregunta. Con solo la pregunta,
    sirve para cualquier mundo.
*   **Cons**: con solo el mundo no se pueden tener mundos abiertos. Con solo la
    pregunta, el lector podría marcarse adulto en U.A. siendo estudiante.
*   **Reason for Rejection**: Rejected by author: el mundo pone el límite y,
    cuando lo deja libre, se pregunta.

### Hechos ya guardados

#### Alternativa I: revisarlos contra los datos fijos, o volver a extraerlos

*   **Pros**: revisarlos no cuesta nada y elimina las contradicciones de edad y
    parentesco. Volver a extraer deja toda la memoria al nivel nuevo por unos
    2 USD.
*   **Cons**: revisar no detecta invenciones del tipo «orfanato». Volver a
    extraer cambia hechos que el lector ya vio, y las relaciones y fichas que
    salieron de los hechos viejos no se recalculan.
*   **Reason for Rejection**: Rejected by author: con 86 turnos reales, basta
    con marcarlos como «sin verificar».

### Límite con menores

#### Alternativa J: confiar solo en los prompts

*   **Pros**: es lo que existe hoy y no requiere código.
*   **Cons**: un modelo puede desobedecer, y el caso Marcus muestra que una
    edad mal extraída puede hacer pasar a un menor por adulto.
*   **Reason for Rejection**: Rejected by author: los siete revisores lo
    marcaron como bloqueante. La edad sale solo de los datos del mundo.

#### Alternativa K: esperar al sistema de romance para poner el límite

*   **Pros**: el bloqueo sobre un campo estructurado de romance es más sólido
    que una lista de palabras.
*   **Cons**: mientras tanto, las naturalezas de relaciones, vínculos y rumores
    siguen sin ninguna comprobación.
*   **Reason for Rejection**: Rejected by author: la red de palabras ahora, y el
    muro estructural con el sistema de romance.

## Decisiones del autor

Tomadas el 2026-11-18 en la redacción de este documento:

*   **Registro de llamadas:** una tabla nueva en la base, con una fila por
    llamada. El rebobinado no la toca, porque una llamada hecha está pagada.
*   **Precisión de la cita:** coincidencia exacta tras normalizar. Si falla, se
    rescata la frase real del pasaje más parecida, siempre que supere un umbral,
    y se guarda esa frase y no la del modelo.
*   **Si el protagonista es menor:** lo fija el mundo cuando el mundo lo sabe
    (U.A. obliga a «menor»). Si el mundo lo deja libre, se pregunta al crear la
    partida. Un mundo sin declaración cuenta como libre.
*   **Hechos ya guardados:** se marcan como «sin verificar» y se quedan como
    están. Los hechos nuevos sí pasan por el validador.
*   **Acusación pública como grave:** se corrige en el prompt y la mide el
    banco, que exige 3 de 3. Sin heurísticas de texto en el código. Si el banco
    no llega, se reconsidera.
*   **Bloqueo de menores:** un campo estructurado `tipo` en relaciones y
    vínculos, con «romántico» bloqueado en código cuando hay un menor
    implicado. La lista de palabras se queda como segunda red.

## Open Questions

*   **Umbral del rescate de citas.** Empieza en 0,8 (el 80 % de las palabras de
    la cita, seguidas, en la frase del pasaje) y se ajusta con el banco: el
    umbral que dé 0 invenciones con menos olvidos.

*Resuelta al redactar la implementación:* cómo reintentar la memoria sin romper
el rebobinado. `sellarEfectos` vuelve a leer el estado final de todas las filas
de un turno, así que puede llamarse otra vez después del reintento. El problema
real es otro. Si el lector ya ha jugado turnos posteriores, el reintento
escribiría encima de su estado, y deshacer en orden inverso lo corrompería.
**Regla:** solo se reintenta la memoria de un turno mientras sea la hoja de su
rama. Se hace antes de que empiece el turno siguiente y al arrancar el servidor.
Si el segundo intento también falla, el turno queda como «memoria perdida», la
marca se ve en el registro y no se vuelve a intentar.

--------------------------------------------------------------------------------

## Non-Functional Requirements

*   **Seguridad y menores.** La edad y la marca de menor salen solo de los
    datos del mundo y de la historia; ningún modelo puede escribirlas. Cualquier
    escritura rechazada por la guardia de menores deja una línea de registro.
    La clave de la API sigue sin imprimirse nunca: el informe de coste lee la
    base, no la configuración.
*   **Coste de esta etapa.**
    - Ampliar el banco: unos 5 USD en partidas de prueba.
    - Cada ronda del banco ampliado: unos 3,30 USD con Sonnet 5 (50 casos × 3).
    - Las 30 vueltas de medida de E0: unos 4 USD.
    - **Total previsto: entre 15 y 20 USD.** Sale del presupuesto del mes del
      lector y hay que decírselo.
*   **Latencia.** El validador es código puro, unos milisegundos. El reintento
    de memoria antes de un turno añade unos 10 segundos, solo cuando el turno
    anterior falló.
*   **Despliegue y vuelta atrás.**
    - Las migraciones solo añaden columnas y una tabla (`IF NOT EXISTS`), así
      que no se pierde nada.
    - Antes del primer arranque con el código nuevo se copia
      `packages/server/datos/`.
    - Para volver atrás: el commit anterior más esa copia.

--------------------------------------------------------------------------------

## Detailed Implementation Plan

### Target Files to Create/Modify

**Tipos compartidos**

#### 1. `packages/shared/src/types/memoria.ts` (Modify)

*   **Type / Scope**: tipos de TypeScript.
*   **Proposed Changes**:
    - `Hecho` gana `cita: string | null` y `verificado: boolean`. Así un hecho
      dice de qué frase sale y si pasó el validador.
    - Nuevo tipo `TipoVinculo = 'amistad' | 'rivalidad' | 'familia' | 'profesional' | 'romantico' | 'otro'`.
    - `Relacion.tipo: TipoVinculo`.

#### 2. `packages/shared/src/types/mundo.ts` (Modify)

*   **Type / Scope**: tipos de TypeScript.
*   **Proposed Changes**:
    - Nuevo tipo `FijosPersonaje { menor: boolean; edad: number | null; alias: string[]; parentescos: { con: string; relacion: string }[] }`.
    - `Personaje.fijos: FijosPersonaje`.
    - `Mundo.protagonista: { edad: 'menor' | 'adulto' | 'libre' }`.
    - Es la fuente única de la edad y de los datos que el validador contrasta.

#### 3. `packages/shared/src/types/historia.ts` (Modify)

*   **Type / Scope**: tipos de TypeScript.
*   **Proposed Changes**:
    - `Historia.protagonistaMenor: boolean`, fija desde la creación.
    - `Turno.memoria: 'ok' | 'pendiente' | 'perdida'`, que hace visible el
      fallo del post-proceso.

#### 4. `packages/shared/src/types/api.ts` (Modify)

*   **Type / Scope**: contratos de la API.
*   **Proposed Changes**:
    - `CrearHistoriaPeticion.protagonistaAdulto?: boolean`. Solo se tiene en
      cuenta si el mundo es «libre».
    - `MundoResumen.protagonistaEdad`, para que el formulario sepa si
      preguntar.

**Base de datos**

#### 5. `packages/server/src/db/schema.sql` (Modify)

*   **Type / Scope**: esquema SQL con migraciones `IF NOT EXISTS`.
*   **Proposed Changes**:
    - Tabla `llamada_modelo`. Sus columnas:
      - `id`;
      - `historia_id` y `turno_id`, ambos de texto, nulables y sin clave
        foránea;
      - `paso`, `modelo` e `intento`;
      - `ok` y `motivo_error`;
      - `entrada`, `salida`, `cache_lectura` y `cache_escritura`;
      - `ms` y `creado_en`.
    - Índice por `creado_en`, para el gasto del día.
    - `turno.memoria text NOT NULL DEFAULT 'ok'`, con `CHECK` sobre los tres
      valores.
    - `hecho.cita text`.
    - `hecho.verificado boolean NOT NULL DEFAULT false`. Así los hechos
      antiguos quedan «sin verificar» sin migración de datos.
    - `historia.protagonista_menor boolean NOT NULL DEFAULT false`.
    - `personaje.fijos jsonb` y `mundo.protagonista jsonb`.
    - `relacion.tipo text NOT NULL DEFAULT 'otro'`, con `CHECK` sobre los seis
      valores. `relacion` está en la lista del rebobinado, así que el campo
      viaja con la fila.

#### 6. `packages/server/src/db/migrate.ts` (Modify)

*   **Type / Scope**: lista de tablas esperadas.
*   **Proposed Changes**: añadir `llamada_modelo` a `TABLAS_ESPERADAS`. No entra
    en `CLAVES_POR_TABLA`, porque rebobinar no debe tocarla.

#### 7. `packages/server/src/db/repos/llamada.ts` (Create)

*   **Type / Scope**: repositorio.
*   **Proposed Changes**:
    - `registrarLlamada(db, fila)`.
    - `gastoEntre(db, desde, hasta): Promise<{ usd: number; llamadas: number }>`,
      que usa `llm/precios.ts`.
    - `resumenPorPaso(db, { historiaId?, ultimosTurnos? })`, para el informe.

#### 8. `packages/server/src/db/repos/memoria.ts` (Modify)

*   **Type / Scope**: repositorio.
*   **Proposed Changes**:
    - Leer y escribir `cita` y `verificado`.
    - Nueva `hechosDelTurno(db, turnoId)`, para que el reintento sepa que no
      hay hechos duplicados.

#### 9. `packages/server/src/db/repos/mundo.ts` y el repositorio de `historia`/`turno` (Modify)

*   **Type / Scope**: repositorios.
*   **Proposed Changes**:
    - Mapear `fijos` y `protagonista`. Si son nulos en la base (mundos
      cargados antes), se rellenan al recargar los mundos de disco.
    - `protagonista_menor` y `memoria`.
    - Nueva `turnosConMemoriaPendiente(db)`, que devuelve solo turnos que son
      la hoja de su rama.

**Proveedor de modelo**

#### 10. `packages/server/src/llm/provider.ts` (Modify)

*   **Type / Scope**: interfaces del proveedor.
*   **Proposed Changes**:
    - `Uso` gana `escrituraCache: number`.
    - `OpcionesJson` y `OpcionesStream` ganan
      `etiqueta?: { paso: PasoLlamada; historiaId?: string; turnoId?: string }`,
      con `PasoLlamada` = `'director' | 'narrador' | 'extractor' | 'sugerencias' | 'ficha' | 'ecos' | 'otro'`.
    - `ErrorDeModelo` gana `uso?: Uso`, para contar también los intentos que
      llegaron pero no validaron.

#### 11. `packages/server/src/llm/anthropic.ts` (Modify)

*   **Type / Scope**: proveedor real.
*   **Proposed Changes**:
    - `aUso` separa `cache_creation_input_tokens` en `escrituraCache` y deja de
      sumarlo a la entrada.
    - Cuando la respuesta llega pero `parsed_output` es nulo o hay rechazo, el
      `ErrorDeModelo` lleva el uso.
    - El evento `fin` del stream incluye la escritura de caché.

#### 12. `packages/server/src/llm/registro.ts` (Create)

*   **Type / Scope**: envoltorio del proveedor.
*   **Proposed Changes**:
    - `class ConRegistro implements ProveedorModelo`. Envuelve al proveedor
      interno, mide el tiempo y escribe una fila en `llamada_modelo` por
      llamada, con el resultado bueno o con el error.
    - Para el stream, escribe la fila al recibir `fin`, o si el iterador se
      corta.
    - Si escribir la fila falla, lo registra en consola y nunca rompe el turno.
    - Recibe la `Db` en el constructor.

#### 13. `packages/server/src/llm/precios.ts` (Create)

*   **Type / Scope**: tabla de precios.
*   **Proposed Changes**:
    - Precios por millón (entrada, salida, lectura de caché al 10 % y escritura
      de caché al 125 % de la entrada) para los modelos en uso.
    - `costeUsd(modelo, uso)`. Un modelo desconocido devuelve `null`, y el
      informe lo avisa en vez de inventar una cifra.

#### 14. `packages/server/src/llm/index.ts` (Modify)

*   **Type / Scope**: fábrica de proveedores.
*   **Proposed Changes**: borrar `crearProveedor`, que es código muerto. Se
    mantiene `ConReintentos`, que pasa a crear una fila por intento a través
    del proveedor interno envuelto.

#### 15. `packages/server/src/contexto.ts` (Modify)

*   **Type / Scope**: arranque.
*   **Proposed Changes**: componer
    `new ConReintentos(new ConRegistro(new ProveedorAnthropic(...), db))`. El
    simulado también va envuelto, para que las pruebas cubran el registro.

#### 16. `packages/server/src/config.ts` y `.env.example` (Modify)

*   **Type / Scope**: configuración.
*   **Proposed Changes**: `MODELO_RAPIDO` vale `claude-haiku-5-5` por defecto.
    En `.env.example` se explica que es para las sugerencias.

**Motor**

#### 17. `packages/server/src/engine/turno.ts` (Modify)

*   **Type / Scope**: ciclo del turno.
*   **Proposed Changes**:
    - El id del turno se genera al empezar `jugarTurno` y viaja en la
      `etiqueta` del Director y del Narrador.
    - Antes del Director: si el turno padre tiene `memoria = 'pendiente'`, se
      llama a `reintentarMemoria` (punto 22).
    - Se pasa a `postprocesar` el id y la historia, para etiquetar sus llamadas.

#### 18. `packages/server/src/engine/director.ts`, `narrador.ts`, `sugerencias.ts`, `fichas.ts`, `ecos/pasada.ts` (Modify)

*   **Type / Scope**: llamadas al modelo.
*   **Proposed Changes**: cada llamada pasa su `etiqueta` con el paso que le
    toca. Ninguna otra lógica cambia.

#### 19. `packages/server/src/engine/postproceso.ts` (Modify)

*   **Type / Scope**: post-proceso.
*   **Proposed Changes**:
    - Se separa `aplicarExtraccion(opciones, extraccion)`, todo lo que depende
      de la extracción: hechos, estados, registro, relaciones, vínculos,
      formativos y marcas de ecos. El reintento la reutiliza sin repetir las
      sugerencias ni las fichas.
    - El `catch {}` vacío pasa a registrar el error y devolver un fallo
      explícito.
    - Una extracción sin hechos ni cambios de relación en un pasaje de más de
      150 palabras cuenta como vacía y se repite una vez. Si vuelve a fallar,
      el turno queda `memoria = 'pendiente'`.
    - Cada hecho pasa por `validarHechos` antes de `registrarCambio`. Los
      aceptados se guardan con `cita` y `verificado = true`; los descartes se
      registran.
    - Regla determinista: «íntimo» con más de un personaje presente aparte del
      protagonista pasa a «reservado».
    - `ExtraccionEsquema.hechos[]` gana `cita: z.string()`, obligatorio.
    - `ExtraccionEsquema.relaciones[]` y `entreEllos[]` ganan
      `tipo: z.enum([...TipoVinculo])`, obligatorio. Se guarda en la relación;
      un tipo nuevo sustituye al anterior.
    - Las relaciones del hilo (`relacionesDelHilo`) se escriben con su `tipo` y
      pasan por la guardia.

#### 20. `packages/server/src/engine/memoria/validar-hechos.ts` (Create)

*   **Type / Scope**: función pura.
*   **Proposed Changes**:
    - `validarHechos(propuestas, { prosa, fijos: Map<id, FijosPersonaje & { nombre }> }) → { aceptados: { propuesta, cita }[]; descartes: { propuesta, motivo }[] }`.
    - `normalizar(texto)`: minúsculas, sin tildes ni puntuación, espacios
      simples.
    - `rescatarCita(cita, prosa, umbral = 0.8)`: la ventana del pasaje, del
      largo de la cita más o menos 3 palabras, con más palabras de la cita en
      orden (subsecuencia común más larga sobre palabras). Si llega al umbral,
      devuelve el texto real del pasaje.
    - Las reglas de edad («de N años», «N años» junto al nombre o el alias de
      un personaje de `entidades`), de parentesco (una lista cerrada:
      hermano/a, padre, madre, hijo/a, esposo/a, marido, mujer de, primo/a,
      tío/a, abuelo/a, sobrino/a, cuñado/a) y de alias cruzado, en el orden del
      plan técnico.

#### 21. `packages/server/src/engine/prompts/extractor.ts` (Modify)

*   **Type / Scope**: prompt.
*   **Proposed Changes**:
    - Los presentes se listan con nombre, alias, edad y parentescos de `fijos`.
    - Instrucción de la cita: una frase literal del pasaje, de 5 a 25
      palabras, que respalde el hecho.
    - Tres correcciones medidas con el banco:
      - qué es grave, con la acusación pública como ejemplo;
      - registrar los vínculos que la prosa enseña, sin el «casi siempre
        ninguno»;
      - íntimo nunca con testigos.
    - Regla nueva: la edad, el parentesco y los alias nunca se deducen; solo
      se usan los dados.

#### 22. `packages/server/src/engine/memoria/reintento.ts` (Create)

*   **Type / Scope**: reintento de memoria.
*   **Proposed Changes**:
    - `reintentarMemoria(ctx, turno)`: solo actúa si el turno es la hoja de su
      rama. Vuelve a llamar al extractor con la prosa guardada del turno; si
      sale bien, llama a `aplicarExtraccion` con el id de ese turno, vuelve a
      sellar los efectos y deja `memoria = 'ok'`.
    - Si falla otra vez, deja `memoria = 'perdida'` y no se vuelve a intentar.
    - Se reconstruye la `EntradaDirector` del turno con `precarga`, sobre el
      turno padre.

#### 23. `packages/server/src/index.ts` (Modify)

*   **Type / Scope**: arranque.
*   **Proposed Changes**: después de cargar los mundos, se intenta
    `reintentarMemoria` sobre `turnosConMemoriaPendiente`. Envuelto en
    `try/catch`, para no bloquear el arranque.

#### 24. `packages/server/src/engine/menores.ts` (Create)

*   **Type / Scope**: guardia de menores.
*   **Proposed Changes**:
    - `esMenor(db, historiaId, id)`: el protagonista se lee de la historia, el
      resto de `fijos.menor`.
    - `naturalezaRomantica(texto)`: lista cerrada de raíces, comparadas tras
      normalizar y por palabra completa, para no confundir «pareja de guardias»
      con «su pareja»: se exige un posesivo o un objeto personal cerca.
    - `romanceProhibido(db, historiaId, ids, { tipo, texto })`: devuelve el
      motivo o `null`.
      - Primero, el muro: `tipo === 'romantico'` con algún menor.
      - Después, la red: palabras románticas en el texto con algún menor.

#### 25. `packages/server/src/engine/registro.ts`, `postproceso.ts` (relaciones del hilo), `ecos/pasada.ts`, `ecos/llegada.ts` (Modify)

*   **Type / Scope**: puntos de escritura.
*   **Proposed Changes**: antes de cada escritura de naturaleza o versión, se
    llama a `romanceProhibido`. Si devuelve un motivo, la escritura se salta y
    se registra.

#### 25b. `packages/shared/src/types/director.ts`, `packages/server/src/db/repos/hilo.ts`, `packages/server/src/engine/prompts/extractor.ts` (Modify)

*   **Type / Scope**: esquemas y prompts del tipo de vínculo.
*   **Proposed Changes**:
    - `relacionesDelHilo[]` gana `tipo`, obligatorio dentro de cada objeto. El
      array mantiene `.default([])`, para que las decisiones guardadas sigan
      validando.
    - `hilo.ts` lee y escribe `tipo` en `relacion`.
    - El prompt del extractor y el del Director explican los seis tipos y que
      «romántico» nunca puede implicar a un menor.

#### 26. `packages/server/src/engine/narrador.ts`, `precarga.ts`, `prompts/narrador.ts`, `prompts/director.ts` (Modify)

*   **Type / Scope**: contexto de los modelos.
*   **Proposed Changes**: una línea fija por cada menor presente, incluido el
    protagonista si lo es: «[id] es menor: nada romántico ni sexual que lo
    implique». Sale de los datos.

**Mundos y creación de partida**

#### 27. `packages/server/src/worlds/loader.ts` (Modify)

*   **Type / Scope**: carga y validación de mundos.
*   **Proposed Changes**:
    - El esquema del personaje exige `fijos.menor`. `fijos.edad`, `alias` y
      `parentescos` son opcionales, con valores por defecto.
    - El mundo admite `protagonista.edad`, que vale «libre» por defecto.
    - Cada vínculo sembrado exige `tipo`. Si es «romántico» y hay un menor
      implicado, la carga del mundo falla con un mensaje claro.

#### 28. `worlds/la-septima-invocacion/personajes.json`, `worlds/el-ultimo-tren/personajes.json`, `worlds/ua-el-asiento-vacio/personajes.json` (Modify)

*   **Type / Scope**: contenido.
*   **Proposed Changes**:
    - Bloque `fijos` para los 58 personajes, sacado solo de su texto.
    - Marcus: edad 41 y alias «el exmilitar».
    - Ysolde: alias «la mujer del bastón».
    - Aurelia y Oberon: sin parentesco entre ellos.
    - Estudiantes de U.A.: `menor: true`.
    - Cada uno de los 108 vínculos sembrados gana su `tipo`, según su
      naturaleza.
    - Lo que no esté escrito queda en null o vacío. Revisión contra las
      biblias, sin secretos de expediente en los alias.

#### 29. `worlds/*/mundo.json` (Modify, tres archivos)

*   **Type / Scope**: contenido.
*   **Proposed Changes**: `protagonista.edad`. Vale «menor» en U.A. En el tren
    y en el isekai, lo que diga su biblia (el isekai invoca adultos: «adulto»).

#### 30. `packages/server/src/rutas.ts` (Modify)

*   **Type / Scope**: API.
*   **Proposed Changes**:
    - Al crear la historia, `protagonistaMenor` sale del mundo si es «menor» o
      «adulto». Si es «libre», sale de `!protagonistaAdulto`, y si falta ese
      dato responde 400.
    - `GET /api/mundos` incluye `protagonistaEdad`.

#### 31. `packages/web/src/componentes/Biblioteca.tsx` y `packages/web/src/lib/api.ts` (Modify)

*   **Type / Scope**: formulario de nueva partida.
*   **Proposed Changes**: si el mundo es «libre», el formulario pregunta «¿Tu
    personaje es mayor de edad?» y no deja crear la partida sin respuesta. En
    los demás mundos no pregunta nada.

**Coste**

#### 32. `packages/server/src/coste.ts` y `packages/server/package.json`, `package.json` raíz (Create / Modify)

*   **Type / Scope**: comando de informe.
*   **Proposed Changes**: `npm run coste [-- --turnos 30]` imprime:
    - coste medio por turno y por paso;
    - lecturas y escrituras de caché;
    - gasto de hoy y del mes;
    - turnos diarios con 50 USD.

    Lee la base con la misma configuración que el servidor, sin imprimir
    secretos.

**Banco de pruebas**

#### 33. `packages/server/eval/tipos.ts`, `puntuar.ts`, `informe.ts`, `extractor.ts` (Modify)

*   **Type / Scope**: banco del extractor.
*   **Proposed Changes**:
    - Los casos admiten `hechosRequeridos` (palabras clave) y
      `patronesProhibidos` (expresiones regulares).
    - `puntuar` cuenta *inventado* (lo que el validador descarta, o un patrón
      prohibido en lo aceptado) y *olvidado* (un requerido ausente).
    - `extractor.ts` pasa la salida por `validarHechos` antes de puntuar.
    - `informe.ts` usa `llm/precios.ts` y añade las columnas de inventado y
      olvidado.

#### 34. `packages/server/eval/casos-extractor.ts` y `prosas.ts` (Modify)

*   **Type / Scope**: casos.
*   **Proposed Changes**:
    - Los tres casos de regresión de Sonnet (Marcus doce años, Aurelia del
      bastón, Aurelia y Oberon hermanos) con sus patrones prohibidos.
    - Unos 30 casos nuevos con prosa del tren y del isekai, de cinco partidas
      de prueba de seis turnos. Lo hace el controlador, con el servidor propio
      y una copia de los datos.

**Pruebas**

#### 35. `packages/server/tests/llamada.test.ts` (Create)

*   **Type / Scope**: pruebas unitarias e integración.
*   **Proposed Changes**:
    - Una llamada buena y una que falla dejan cada una su fila.
    - Un reintento deja dos filas.
    - Rebobinar no borra filas.
    - Ningún sitio del motor registra `paso = 'otro'`: se juega un turno
      completo con el simulado.

#### 36. `packages/server/tests/validar-hechos.test.ts` (Create)

*   **Type / Scope**: pruebas unitarias.
*   **Proposed Changes**: una prueba por regla:
    - cita exacta;
    - cita rescatada al 80 %;
    - cita por debajo del umbral, descartada;
    - edad que contradice;
    - parentesco no declarado;
    - alias cruzado;
    - un hecho limpio que pasa.

    Cada una falla si se quita su regla.

#### 37. `packages/server/tests/menores.test.ts` (Create)

*   **Type / Scope**: pruebas.
*   **Proposed Changes**:
    - Un vínculo con `tipo: 'romantico'` entre dos menores se rechaza, aunque
      su naturaleza no lleve ninguna palabra romántica.
    - Una naturaleza romántica con `tipo: 'amistad'` y un menor la rechaza la
      red.
    - Un mundo con un vínculo sembrado romántico que implique a un menor no
      carga.
    - Una relación romántica de un adulto con un protagonista menor se rechaza.
    - «La pareja de guardias» no se rechaza.
    - Un vínculo de amistad entre menores pasa.
    - Crear una partida de U.A. fija `protagonistaMenor = true` aunque se
      envíe `protagonistaAdulto`.

#### 38. `packages/server/tests/memoria-pendiente.test.ts` (Create)

*   **Type / Scope**: integración.
*   **Proposed Changes**:
    - Un extractor que falla dos veces deja el turno pendiente.
    - El turno siguiente lo reintenta antes del Director y guarda los hechos.
    - Rebobinar después deshace también lo reintentado.
    - Un turno que ya no es hoja no se reintenta.

#### 39. `packages/server/tests/ayuda.ts`, `eval-puntuar.test.ts`, `mundo.test.ts`, `api.test.ts` y los literales de `Hecho` (Modify)

*   **Type / Scope**: ajustes de pruebas existentes.
*   **Proposed Changes**:
    - Los personajes de prueba ganan `fijos`.
    - Los literales de `Hecho` ganan `cita` y `verificado`.
    - Las extracciones guionadas ganan `cita` en cada hecho, con una frase de
      la prosa guionada.
    - Pruebas nuevas de puntuación para inventado y olvidado.
    - Los mundos reales cargan con `fijos.menor` en todos los personajes.

**Documentación**

#### 40. `CLAUDE.md` y `docs/DECISIONES-DE-LA-NOCHE.md` (Modify)

*   **Type / Scope**: documentación.
*   **Proposed Changes**:
    - En `CLAUDE.md`, tres reglas:
      - ningún hecho se guarda sin pasar por `validarHechos`;
      - la edad sale solo de los datos;
      - cada llamada lleva su paso.
    - En `CLAUDE.md`, el comando `npm run coste`.
    - En las notas, lo medido en E0 y el resultado del banco ampliado.

### Verification Plan

*   **Compilation/Build**: `npm run typecheck` (incluye `packages/web` y
    `packages/server/eval`).
*   **Unit Tests**: `npx vitest run`, la suite completa, con las pruebas
    nuevas de los puntos 35 a 39.
*   **Static Analysis & Linting**: el proyecto no tiene linter. El typecheck
    estricto (`exactOptionalPropertyTypes`) hace ese papel.
*   **Test Coverage Requirement**: cada regla del validador y de la guardia de
    menores tiene una prueba que falla si se quita la regla. Se comprueba
    quitándola a mano una vez.
*   **E2E/Integration**:
    - **E0:** 30 turnos reales en La Séptima Invocación con el servidor propio
      y una copia de los datos. `npm run coste` debe mostrar todos los pasos, y
      la suma tiene que cuadrar con el uso de la API.
    - **E1:** `npm run eval:extractor -- --modelo claude-sonnet-5 --repeticiones 3`
      sobre el banco ampliado, con estos criterios:
      - 0 inventados aceptados;
      - 0 extracciones vacías tras reintentar;
      - grave en la acusación pública 3/3;
      - vínculos al menos al 80 %;
      - detección de cambios de relación al menos al 90 %;
      - 0 «íntimo» con testigos.
    - Después, una partida real de 6 turnos para comprobar que nada se rompe
      en el juego.
