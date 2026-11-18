# Umbral E0 y E1: medir el coste real y una memoria fiel

*   **Author:** Sergio Moreno
*   **Status:** Proposed
*   **Date:** 2026-11-18
*   **Contexto de partida:** [concepts_brief.md](../../concepts_brief.md) (revisión con siete revisores) y sus «Decisiones del lector».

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

### Glosario

*   **OOC y c.ai:** las apps de rol que el lector usaba antes. OOC inventó un
    orfanato en el pasado de un personaje; de c.ai el lector valoraba que los
    personajes evolucionaran.
*   **Director:** la llamada al modelo que decide quién está en la escena y qué
    pasa. Devuelve JSON validado.
*   **Narrador:** la llamada que escribe la prosa del pasaje, en streaming.
*   **Post-proceso:** lo que corre después del pasaje: extractor de hechos,
    sugerencias, fichas, las entradas de la pestaña Registro y rumores.
*   **Registro:** en este documento, solo la pestaña Registro de la interfaz.
    Los fallos y descartes van al **log del servidor** (la consola), y el
    gasto va a la tabla `llamada_modelo`.
*   **Rebobinar / sellar:** rebobinar deshace un turno entero. Antes de cada
    escritura de un turno se guarda el estado anterior (`registrarCambio`), y al
    terminar se sella el estado final de esas filas.
*   **Hoja de la rama:** el último turno de una rama de la partida, el que no
    tiene turnos posteriores.
*   **Alcance:** quién puede saber un hecho: público, reservado o íntimo.
*   **Grave:** la marca de un hecho que debe pesar más en las relaciones y en
    los rumores.
*   **Naturaleza:** la frase que describe una relación o un vínculo («le
    debe la vida», «rivales desde la academia»).
*   **Rumor:** un hecho que viaja de unos personajes a otros (`engine/ecos/`).
    La *pasada* decide qué se cuenta y a quién; la *llegada* lo entrega con su
    versión.
*   **Biblia / expediente:** el texto del mundo (`biblia.md`) y el texto
    secreto de cada personaje, que el jugador no ve.
*   **Datos del mundo:** lo que está escrito en `worlds/<mundo>/personajes.json`
    y `mundo.json`. No es lo mismo que la **ficha generada**, que el motor
    escribe con un modelo a partir de los hechos guardados (`engine/fichas.ts`).
*   **El controlador:** el agente que coordina las partidas de prueba. Juega
    los 30 turnos de E0 contra la API, con un servidor propio y una copia de
    los datos.
*   **El lector:** el usuario, que lee, juega y también decide.

### Mapa de mundos

| Id | Nombre común | Menores |
|---|---|---|
| `ua-el-asiento-vacio` | U.A., el instituto de héroes | Los estudiantes y el protagonista. |
| `la-septima-invocacion` | La Séptima Invocación, el isekai | El protagonista es adulto (el mundo invoca adultos). Los demás, según sus datos. |
| `el-ultimo-tren` | El último tren | El mundo no fija la edad del protagonista. Los demás, según sus datos. |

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
  - «Marcus, un hombre de doce años»: la cifra sale de los datos del mundo de
    Marcus (`personajes.json`), donde dice que «sirvió doce años en el
    ejército», y el extractor la toma por su edad;
  - «Aurelia, la del bastón»: el bastón es de Ysolde;
  - «Aurelia y su hermano Oberon»: no son hermanos.
- Es el mismo fallo que el orfanato inventado de OOC. Y un hecho inventado no
  se queda en un hecho: las fichas generadas se construyen a partir de los
  hechos guardados (`engine/fichas.ts`), así que la invención acaba siendo un
  rasgo permanente del personaje.

**2. Lo que el lector hace se pierde sin que nadie lo vea.**

- Si el extractor falla, un `catch` sin log
  (`postproceso.ts`, alrededor de la línea 411) devuelve una extracción vacía.
  El turno existe, pero sus hechos no.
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
- El lector aceptó que U.A. quede fuera de la semana de prueba hasta que la
  guardia de E1 esté probada (G6).

**5. No sabemos cuánto cuesta un turno.**

- La columna `coste` del turno solo suma el Director y el Narrador
  (`engine/turno.ts`). No cuenta el extractor, las sugerencias, las fichas, la
  pasada de rumores ni los reintentos.
- Las escrituras en caché se cuentan como entrada normal
  (`llm/anthropic.ts`), aunque cuestan 1,25 veces más.
- La estimación actual es de unos 12,6 centavos por turno, unos 13 turnos al
  día con 50 USD al mes. La meta aceptada por el lector es una hora tranquila
  de juego al día, unos 25 turnos. Un plan de recorte que no parta de medidas
  reales es una apuesta.

## Goals

Cada objetivo trae su forma de comprobarlo.

*   **G1. Cada llamada al modelo deja constancia de su uso.**
    - Cada intento de llamada guarda el modelo, los tokens de entrada, salida,
      lectura de caché y escritura de caché, y su paso (la lista está en §1 del
      plan técnico). Los reintentos son las filas con `intento > 1`; las
      llamadas de la repetición del post-proceso llevan `repeticion = true`.
    - Un informe calcula el coste real por turno y por paso.
    - *Se comprueba* con los 30 turnos reales de E0 (las partidas del tren y del
      isekai que juega el controlador y que también alimentan el banco). La
      suma de `llamada_modelo` en la ventana de medición (`--desde`/`--hasta`
      de `npm run coste`, §1) tiene que coincidir, con una tolerancia del
      5 %, con el uso que muestra la consola de Anthropic en la misma ventana
      de tiempo.
*   **G2. Ningún fallo del post-proceso pasa en silencio.**
    - Un error o una extracción vacía deja una línea en el log del servidor y
      se repite una vez en el mismo post-proceso. Si vuelve a fallar, el turno
      queda con la memoria perdida. Los estados de `turno.memoria` se definen
      en §3 del plan técnico, y `npm run coste` los cuenta (§1).
    - *Se comprueba* con pruebas que simulan un fallo del modelo: el turno queda
      marcado, el fallo queda en el log y nada se duplica.
*   **G3. La memoria no guarda invenciones verificables.**
    - Todo hecho que propone el extractor pasa por un validador en código
      antes de guardarse. Los hechos que el motor escribe solo a partir de
      los objetos («X tiene Y», `aplicarObjetos`) no salen de un modelo: se
      guardan con `cita` null y quedan exentos (§6).
    - Cada hecho del extractor trae la cita de la que sale, y la cita tiene
      que estar en el pasaje o en lo que escribió el lector.
    - Cada nombre, alias, número y palabra de parentesco del hecho tiene que
      aparecer también en su cita (regla 2 de §6). Así se validan los nombres.
      El nombre del protagonista queda exento de esta comprobación.
    - La edad, los alias y los parentescos *declarados* salen solo de los datos
      del mundo, y un hecho que los contradiga se descarta. Un parentesco nuevo
      puede guardarse si la cita lo afirma y no contradice el mundo.
    - *Se comprueba* con el banco ampliado. Los tres casos reales de Sonnet son
      pruebas de regresión, y hay un conjunto reservado de casos de invención
      que no se usa para ajustar reglas. Criterio: 0 hechos inventados guardados
      en unos 50 casos con 3 repeticiones. «Inventado» es lo que coincide con
      un patrón prohibido del caso (`patronesProhibidos`). Ese criterio solo
      mide las invenciones previstas: la protección contra las invenciones
      imprevistas descansa en el conjunto reservado del banco.
*   **G4. Inventar y olvidar se miden por separado.**
    - El banco cuenta aparte los inventados (propuestos y guardados), los
      olvidados, los falsos positivos del validador y los «fuera de la lista»,
      con las definiciones de §9.
    - *Se comprueba* con el informe del banco, que muestra esas cifras por
      modelo.
*   **G5. Los cambios que importan se registran.**
    - Medido con el banco ampliado:
      - una acusación pública del protagonista se marca grave en cada
        repetición de al menos 4 casos distintos;
      - los vínculos entre personajes se registran en al menos el 80 % de los
        casos que los muestran;
      - ningún hecho «íntimo» se guarda si en la escena hay algo más que el
        protagonista y un personaje;
      - se detecta al menos el 90 % de los cambios de relación con el
        protagonista;
      - 0 extracciones vacías después de la repetición.
    - Las reglas que no dependen del juicio del modelo, como el alcance
      íntimo, se aplican en código (§7).
*   **G6. El límite con menores está en el código.**
    - Cada personaje de los tres mundos declara en sus datos si es menor o
      adulto, y la extracción no puede cambiarlo. Si falta el dato, cuenta como
      menor.
    - El código rechaza todo vínculo o relación de `tipo` `romantico`, y todo
      rumor marcado `romantico`, con un menor implicado. Una lista de palabras
      completas es la segunda red. El mecanismo está en §8.
    - El Narrador y el Director reciben la marca de menor desde los datos, no
      desde lo que haya escrito un modelo.
    - **Lo que E1 no cubre:** la prosa del Narrador solo la protege el prompt,
      con la marca de menor sacada de los datos. Es un riesgo aceptado hasta el
      filtro sobre la salida de E3 (ver Riesgos y mitigaciones). U.A. vuelve a
      la prueba cuando la guardia de E1 esté probada.
    - *Se comprueba* con pruebas automáticas que intentan guardar un vínculo
      o un rumor romántico con un menor y fallan.

## Non-Goals

*   **Bajar el coste.** E0 solo mide. Cambiar el Narrador a Opus 5.5, arreglar
    la caché del Director, pasar el Director o el extractor a Haiku y poner un
    tope diario son de E2.
    *Excepción:* las sugerencias pasan de Haiku 4.5 a Haiku 5.5, que es más
    nuevo y diez veces más barato. Es un cambio de bajo riesgo, porque no tocan
    la memoria ni la prosa.
*   **Cifras exactas en los cortes del stream.** Estimar la salida por los
    caracteres emitidos, la columna `estimado` y un contador en memoria de las
    escrituras fallidas de `llamada_modelo` quedan aplazados a E2, donde el
    tope diario necesita cifras exactas. En E0 basta con lo de §1: la entrada
    de `message_start`, la fila con `ok = false` y un `console.error`.
*   **El sistema de romance entre adultos.** E1 solo pone el límite con
    menores, para que el romance de una etapa posterior se apoye en él desde el
    principio. En E1, un vínculo `romantico` entre adultos se guarda y el
    Director y el Narrador lo ven como una palabra más de sus vínculos
    (punto 25), pero no tiene ninguna mecánica propia (ni ritmo ni tope).
*   **Elegir el modelo del extractor.** E1 deja el extractor en Sonnet 5. Con
    el validador y el banco ampliado listos, la comparación de modelos se repite
    en E2 con datos fiables.
*   **Cambios visibles para el lector:** la línea de cambios bajo cada pasaje,
    el botón «esto no pasó», el filtro de texto interno, la marca de memoria
    perdida en la interfaz, los retratos y el resumen de capítulo. Son de E3 o
    posteriores.
*   **Cambiar a los consumidores de los hechos antiguos.** Las fichas, la
    recuperación y los rumores siguen usando los hechos sin cita igual que
    hoy.
*   **Congelar la versión, el acceso desde el móvil y la semana de prueba.**
    Son E4 y E5.
*   **Un verificador con modelo** (otra llamada que juzgue si la cita implica el
    hecho) o **hechos provisionales que se confirman más tarde.** Quedan
    descartados por ahora; se reconsideran si el banco muestra invenciones que
    el validador en código no detecta.

## Critical User Journeys (CUJs)

### CUJ 1: Saber cuánto cuesta jugar

*   **Given**: el controlador ha jugado los 30 turnos de E0 contra la API, con
    un servidor propio y una copia de los datos. El servidor puede seguir en
    marcha o estar ya cerrado.
*   **When**: el lector ejecuta `npm run coste`.
*   **Then**: ve el informe de §1 del plan técnico: el coste real por turno y
    por paso, el de reintentos y repeticiones, el gasto de hoy y del mes,
    cuántos turnos al día caben en 50 USD y cuántos turnos tienen la memoria
    perdida o sin terminar.

### CUJ 2: Un fallo de la extracción no pasa en silencio

*   **Given**: el extractor falla en un turno: error de red, respuesta fuera
    del esquema o extracción vacía.
*   **When**: termina el post-proceso.
*   **Then**:
    - El fallo deja una línea en el log con su motivo y la extracción se
      repite una vez; si vuelve a fallar, el turno queda con la memoria
      `perdida` (§3). El lector puede seguir jugando.
    - Lo ve en `npm run coste`. Si quiere esos hechos, rebobina el turno y lo
      regenera.

### CUJ 3: Una invención no llega a la memoria

*   **Given**: los datos del mundo de Marcus dicen que «sirvió doce años en el
    ejército» y que tiene 41.
*   **When**: el extractor confunde la cifra y propone el hecho «Marcus, un
    hombre de doce años, se sumó a la conversación», con la cita «Marcus se
    sumó a la conversación sin decir nada».
*   **Then**:
    - El validador lo descarta: «doce» no está en la cita (regla 2) y, además,
      contradice la edad fija de Marcus (regla 3).
    - El servidor deja una línea en el log con el motivo.
    - El banco de pruebas lo cuenta como inventado propuesto y no guardado.
    - La memoria de la partida no cambia.

### CUJ 4: Un hecho bien citado se guarda, aunque la cita venga retocada

*   **Given**: en La Séptima Invocación el protagonista es Tomás y la prosa va
    en segunda persona. El pasaje dice «Valentina se echa tu chaqueta sobre los
    hombros sin meter los brazos».
*   **When**: el extractor propone el hecho «Valentina aceptó la chaqueta de
    Tomás», con la cita «Valentina se echó tu chaqueta sobre los hombros».
*   **Then**:
    - La cita no está tal cual en el pasaje, porque el verbo cambió de tiempo.
    - El rescate (§6) encuentra una ventana de 8 palabras con 7 de las 8 de la
      cita en orden: 0,875, por encima del umbral.
    - La regla 2 pasa: «Valentina» está en la cita del modelo y en la frase
      rescatada, y Tomás es el protagonista, que está exento de la
      comprobación de nombre.
    - «Aceptó» es una paráfrasis que la regla 2 no comprueba: solo mira
      nombres, números y parentescos.
    - El hecho se guarda con la frase real del pasaje como cita.

### CUJ 5: Un menor queda protegido por código

*   **Given**: una partida de U.A. El mundo fija al protagonista como menor, y
    los estudiantes son menores en los datos del mundo.
*   **When**: un modelo propone un vínculo entre dos estudiantes, o una
    relación con el protagonista, con una naturaleza romántica («se ha
    enamorado de ti»).
*   **Then**:
    - La escritura se rechaza en código y deja una línea en el log.
    - El Narrador y el Director reciben de los datos, no de un modelo, la marca
      de quién es menor, con la regla de que nada romántico ni sexual puede
      implicarlo.
    - Al crear una partida de U.A. no se pregunta si el protagonista es menor.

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
   │  recibe marca menor       │  recibe marca menor  ┌───────────┼──────────────────┐
   │  de todo el reparto       │  de los presentes    ▼           ▼                  ▼
   │                           │               extractor     sugerencias      fichas · rumores
   │  relacionesDelHilo ──┐    │            (paso: extractor) (paso: sugerencias) (pasos fichas, rumores)
   │                      │    │               │ falla o vacía → 1 repetición → si falla: memoria 'perdida'
   │                      │    │               │ (el turno se guarda con memoria null hasta aquí)
   │                      │    │               ▼
   │                      │    │        validarHechos  ◄── datos fijos del mundo
   │                      │    │        (reglas 1-5: cita, nombres, edad, parentesco, alias)
   │                      │    │               │ descarte → log
   │                      │    │               ▼
   │                      └────┼──────► guardia de menores ◄── esMenor (datos fijos + historia)
   │                           │        relaciones, vínculos, fichas, rumores (pasada)
   │                           │               │ rechazo → se salta la escritura → log
   │                           │               ▼
   │                           │        registrarCambio → guardar   (rebobinable)
   ▼                           ▼               ▼
 ┌─────────────────────────────────────────────────────────────────┐
 │ ConReintentos (2 intentos) → ConRegistro → ProveedorAnthropic    │
 │ ConRegistro escribe una fila en `llamada_modelo` por intento     │
 │ (no rebobinable: lo gastado, gastado está)                       │
 └─────────────────────────────────────────────────────────────────┘

 carga de mundos (loader) ──► cualquier error en un mundo (falta fijos.menor, …) → el servidor no arranca
                         ├──► vínculo sembrado tipo 'romantico' con menor → el servidor no arranca
                         └──► partidas existentes: tipo del mundo donde el vínculo sigue en 'otro'
```

### E0. Medir

E0 no cambia la prosa ni cómo se extraen y validan los hechos. Añade la tabla
`llamada_modelo`, el estado `turno.memoria` y la repetición de la extracción, y
cambia el modelo de las sugerencias.

**1. Una fila por cada llamada.**

- Tabla nueva `llamada_modelo`, con una fila por intento:
  - `historia_id` y `turno_id`, que pueden ser nulos y no llevan clave
    foránea, para que el gasto sobreviva aunque se borre una partida;
  - `paso`, `modelo` e `intento`;
  - `repeticion`, un booleano: true en las llamadas de la repetición de la
    extracción del post-proceso (§3). Su primera llamada vuelve a tener
    `intento = 1`, así que sin esta columna no se distinguiría;
  - `ok` y `motivo_error`;
  - los tokens de entrada, salida, lectura de caché y escritura de caché;
  - `ms` y `creado_en`.
- Los valores de `paso` se definen aquí, y en código solo en `PASOS_LLAMADA`
  (el `CHECK` de SQL repite la lista):
  `'director' | 'narrador' | 'extractor' | 'sugerencias' | 'fichas' | 'rumores' | 'otro'`.
  `rumores` es la pasada de `engine/ecos/`. Los embeddings de pago no están
  activos; su paso se añade el día que se activen. Los reintentos no son un
  paso: son las filas con `intento > 1`. Las repeticiones tampoco: son las
  filas con `repeticion = true`.
- No entra en la lista blanca del rebobinado (`db/repos/efecto.ts`).
- Un envoltorio nuevo del proveedor, `ConRegistro`, se coloca *dentro* de
  `ConReintentos`, de modo que cada intento deja su fila, también los que
  fallan.
- Para eso, el proveedor de Anthropic tiene que hacer cosas que hoy no hace:
  - separar la escritura de caché de la entrada normal (`aUso` hoy las suma);
  - adjuntar el uso al error cuando la respuesta llega pero no valida contra
    el esquema;
  - en el stream, tomar la entrada desde `message_start`. Si hay un corte o un
    rechazo antes del final, la fila se guarda con esa entrada y
    `ok = false`. Estimar la salida queda para E2 (ver Non-Goals).
- Si falla la escritura de una fila, el turno sigue y el fallo se escribe en
  consola (`console.error`).
- Cada llamada declara su paso y su contexto (historia, turno y si es una
  repetición) con un campo nuevo en las opciones del proveedor. Una llamada
  sin paso se guarda como `otro`, y una prueba falla si algún sitio del motor
  la deja así.
- El id del turno se genera al empezar `jugarTurno`, antes del Director, para
  que el Director y el Narrador queden asociados a su turno. Hoy se genera al
  guardar.
- Una tabla de precios única en el servidor (`llm/precios.ts`) sirve al informe
  de coste y al banco de pruebas. Hoy el banco tiene la suya.
- Un endpoint de solo lectura, `GET /api/coste`, devuelve el resumen. Pide la
  misma cookie de sesión que las demás rutas, porque el servidor escucha en
  `0.0.0.0`. El comando nuevo `npm run coste` lo consulta si el servidor está
  en marcha, con la configuración del servidor (puerto y clave, con la que
  firma la cookie sin imprimirla); si no, abre la base de la configuración
  directamente (`crearDb` lanza `BaseDeDatosOcupada` si el servidor tiene el
  cerrojo). El turno de apertura de cada partida no cuenta en los turnos.
- **Alcance del informe:** solo los turnos con al menos una fila en
  `llamada_modelo`. Los turnos anteriores a E0 no tienen filas, así que no
  bajan la media. El total suma las filas de esos turnos y las filas sin turno
  (fichas desde las rutas) cuyo `creado_en` cae entre el primero y el último
  de esas filas.
- Las opciones `--desde` y `--hasta` (fecha y hora) piden además el total
  registrado en esa ventana, con `gastoEntre`, sea cual sea el turno. Es la
  cifra que se compara con la consola de Anthropic.
- Esta es la única descripción de la salida de `npm run coste`; muestra:
  - el coste medio por turno y por paso, con tokens y lecturas y escrituras
    de caché, y aparte el de los reintentos y el de las repeticiones;
  - con `--desde`/`--hasta`, el «total registrado entre A y B», en USD y en
    llamadas;
  - el gasto de hoy y del mes;
  - los turnos diarios que caben en 50 USD a ese ritmo;
  - los turnos con `memoria = 'perdida'` y los que siguen en null (sin
    terminar), con n y %;
  - un aviso si alguna fila tiene un modelo sin precio.

**2. Las sugerencias pasan a Haiku 5.5.**

- `MODELO_RAPIDO` pasa a valer `claude-haiku-5-5` por defecto, en
  `config.ts` y en `.env.example`.
- La función `crearProveedor`, que es código muerto, se borra. El proveedor
  real se construye en `contexto.ts`.
- Para comprobar la calidad, después de cerrar la ventana de medición de E0,
  un script toma 10 entradas de los 30 turnos que jugó el controlador y pide
  sus sugerencias a Haiku 4.5 y a Haiku 5.5. Es lo único que hace el lector
  en E0: las ve mezcladas, sin saber de qué modelo es cada una, y elige. Se
  estima en menos de 0,10 USD. Si gana Haiku 4.5 con claridad, el cambio se
  deshace.

**3. Los fallos del post-proceso dejan de ser silenciosos.**

- El `catch` sin log de la extracción se sustituye por una línea en el log
  del servidor con el error.
- Se considera vacía una extracción sin ningún hecho ni cambio de relación en
  un pasaje de más de 150 palabras.
- `ConReintentos` hace 2 intentos por llamada. Si la extracción sale vacía o
  falla después de esos intentos, el post-proceso la repite completa una sola
  vez, en línea. Como máximo son 4 llamadas al extractor, unos 9 centavos en
  el peor caso. Las dos de la repetición llevan `repeticion = true`, y
  `npm run coste` las cuenta aparte.
- Solo se repite la llamada al extractor. Las sugerencias, las fichas y los
  rumores corren una vez, y nada de lo extraído se aplica hasta tener una
  extracción buena, así que nada se duplica. Si la repetición también falla,
  el resto del post-proceso sigue con una extracción vacía: el turno sigue
  siendo válido.
- **Sin turnos solapados.** Mientras dura el post-proceso de un turno, el
  turno siguiente de la misma historia espera a que termine, con un mapa
  `postprocesoEnCurso` por historia en `engine/turno.ts`. Rebobinar,
  regenerar y activar un turno de esa historia, y borrar la historia,
  esperan esa misma promesa antes de empezar; no hay código de error nuevo.
  Así el
  Director no lee memoria a medio escribir y los `registrarCambio` de dos
  turnos no se intercalan.
- Estados de `turno.memoria`. Esta tabla es la única fuente; el resto del
  documento remite aquí:

  | Valor | Significado |
  |---|---|
  | null | Sin terminar. Es el valor con que se guarda el turno, antes del post-proceso. Si se queda así, el post-proceso no llegó a guardar los hechos (el servidor se cerró o algo falló antes). |
  | `ok` | La extracción salió bien, al primer intento o en la repetición, y sus hechos están guardados. También el turno de apertura, que no tiene extracción, y los turnos anteriores a E0, que una migración de una sola vez (`aplicarUnaVez`) marca así para que `npm run coste` no los cuente como sin terminar. |
  | `perdida` | Fallaron la extracción y su única repetición en línea. Deja una línea en el log del servidor y no se vuelve a intentar. El lector puede rebobinar el turno y regenerarlo. |

  `npm run coste` cuenta los turnos `perdida` y los que se quedan en null. En
  E1 la interfaz no muestra ninguno de los dos; eso queda para E3.

### E1. Memoria fiel

**4. Datos fijos de los personajes y del protagonista.**

- Cada personaje de `worlds/*/personajes.json` gana un bloque `fijos`:
  - `menor`: obligatorio y booleano;
  - `edad`: un número o null. Si el texto da una edad aproximada («treinta y
    tantos»), `edad` queda en null y `menor` se rellena por lo que diga el
    texto;
  - `alias`: solo los apodos o epítetos que el texto del mundo nombra como
    tales («el exmilitar»);
  - `rasgos`, opcional: rasgos físicos que identifican al personaje, como «el
    bastón» de Ysolde. No son alias. Solo se rellena donde ya hay una
    confusión conocida; ninguna regla del validador lo lee, solo va al prompt
    del extractor;
  - `parentescos`: con quién y qué relación;
  - `sinParentesco`: personajes con los que el texto deja claro que no hay
    parentesco;
  - cada entrada de `parentescos` y de `sinParentesco` lleva `secreto`, un
    booleano que vale false por defecto. Vale true cuando el dato sale del
    expediente y no del texto público. Una entrada secreta solo la usa la
    regla 4 del validador, en código: ningún prompt la imprime (tampoco el
    mensaje del extractor), y nunca viaja al jugador ni al Narrador.
- Se rellena para los 58 personajes leyendo biblias y expedientes, sin
  inventar nada. Lo que no esté escrito queda en null o vacío.
- Cada `mundo.json` gana `protagonista: { menor: "si" | "no" | "libre" }`.
  U.A. vale `"si"`, La Séptima Invocación `"no"` (invoca adultos) y El último
  tren `"libre"`. Un mundo sin declaración cuenta como `"libre"`.
- La historia guarda `protagonista_menor` (booleano, puede ser null). Al crear
  la partida sale del mundo, o de la pregunta del formulario si el mundo es
  `"libre"`. Una vez fijado, no cambia.
- **Partidas existentes.** Al arrancar, justo después de cargar los mundos
  (la migración corre antes y aún no los tiene), una función idempotente
  rellena `protagonista_menor` desde el mundo donde siga en null: true en
  U.A. y false en La Séptima Invocación. El último tren es
  `"libre"` y tiene una sola partida, la de Teo Marén (`nombre_jugador =
  'Teo Marén'`): el autor decidió el 2026-11-18 que es adulto, y la migración
  la deja en false. Una partida de un mundo `"libre"` que siga sin valor
  queda en null y cuenta como menor. Si el relleno falla, queda en el log y
  el servidor arranca: el null cuenta como menor. No hay pregunta dentro de
  la partida.
- El cargador de mundos trata como error fatal al arrancar cualquier error de
  un mundo, por ejemplo un personaje sin `fijos.menor`: el servidor no
  arranca. Hoy esos errores solo quedan en el log.
- Rebobinar un turno anterior a la migración restaura solo las columnas que
  había en su instantánea. Las columnas nuevas conservan su valor actual, o
  toman su valor por defecto si la fila se vuelve a crear, así que un
  rebobinado no puede volver a poner como menor a un adulto ni dejar una
  relación sin `tipo`.

**5. El extractor ve los datos fijos.**

- Para cada personaje presente, el mensaje del extractor pasa de `[id] nombre`
  a `[id] nombre, alias, rasgos (si los tiene), edad y parentescos`. Así
  tiene contra qué no equivocarse. Los parentescos y los `sinParentesco`
  con `secreto: true` no se imprimen (§4).
- Cada hecho propuesto lleva un campo obligatorio `cita`: una frase de 5 a 25
  palabras sacada del pasaje o de lo que escribió el lector
  (`entradaJugador`).

**6. El validador de hechos.**

- Es una función pura, `validarHechos`, en el mismo estilo que `validarEcos`:
  recibe propuestas y contexto, y devuelve aceptados y descartes con su motivo.
- **Rescate de la cita.** Se define aquí y el resto del documento remite a este
  punto:
  - se normalizan la cita y el texto fuente (el pasaje y `entradaJugador`):
    minúsculas, sin tildes ni puntuación, espacios simples, partido en
    palabras;
  - si la cita está tal cual en el texto fuente y cabe en una sola frase, se
    usa; si cruza frases, pasa por el rescate;
  - si no, se recorren las ventanas del texto fuente cuyo largo va del largo
    de la cita menos 3 palabras al largo más 3. **Una ventana nunca cruza el
    final de una frase** (punto, signo de cierre de interrogación o
    exclamación, raya de diálogo o salto de párrafo, detectados antes de
    normalizar). Así un nombre de la frase anterior no puede entrar en la
    frase rescatada: cierra la variante «…miró a Aurelia. Ysolde se apoyó en
    el bastón»;
  - la puntuación de una ventana es la subsecuencia común más larga, en
    palabras, dividida por el máximo entre las palabras de la cita y las de la
    ventana. Así las palabras que sobran en la ventana restan;
  - gana la ventana con más puntuación; si empatan, la más corta;
  - si llega al umbral (≥ 0,8 para empezar), el texto real de esa ventana
    sustituye a la cita. Si no, el hecho se descarta.
- Reglas, en este orden:
  1. **Cita.** La cita tiene que estar en el texto fuente, tal cual o
     rescatada.
  2. **El hecho cabe en su cita.** Cada nombre de personaje o alias, cada
     número y cada palabra de parentesco que aparezca en el texto del hecho
     tiene que aparecer también en las palabras comunes a la cita del modelo
     y a la frase rescatada (si la cita estaba tal cual, son la misma). Si no,
     se descarta. Esta regla es la que valida los nombres y cierra el caso
     «Aurelia, la del bastón» cuando la cita real no nombra a Aurelia.
     - **Números:** en cifras o en letras, de cero a cien. No cuentan «un»,
       «una» ni «uno», que también son artículos, ni los ordinales.
     - **Parentesco:** una palabra de parentesco solo cuenta si va unida a un
       nombre o a un posesivo («su padre», «hermano de Oberon»). El sentido
       religioso («el padre Oberon») sigue contando como parentesco; es un
       ruido aceptado (ver Riesgos).
     - **El protagonista:** queda exento de la comprobación de nombre; su
       nombre no tiene que estar en la cita. La prosa va en segunda persona,
       así que ya va implicado. Los números y los parentescos de sus hechos sí
       se comprueban.
  3. **Edad.** Si el texto asocia una edad, en cifras o en letras («de doce
     años», «de 12 años»), a un personaje de `entidades` con `fijos.edad`
     conocida y distinta, se descarta.
  4. **Parentesco.** Se descarta solo si el parentesco afirmado *contradice*
     los datos: otra relación con una persona que ya figura en
     `fijos.parentescos`, o cualquier parentesco con alguien de
     `fijos.sinParentesco`. Las entradas con `secreto: true` también
     cuentan. Un parentesco nuevo pasa si la palabra de
     parentesco y los nombres aparecen en la cita (regla 2). Así el Narrador
     puede revelar parentescos.
  5. **Alias cruzado.** Si el texto usa un alias declarado de un personaje Y
     aplicado a un personaje X de `entidades`, se descarta.
- El post-proceso llama al validador antes de `registrarCambio` y `guardarHecho`.
  Cada descarte deja una línea en el log del servidor con su motivo.
- **Hechos que no salen del extractor.** `aplicarObjetos`
  (`engine/registro.ts:263-287`) escribe un hecho «X tiene Y» por cada objeto
  obtenido. El texto lo compone el motor a partir del objeto, no el modelo
  desde la prosa: se guarda con `cita` null y no pasa por `validarHechos` (decisión del
  autor). El validador cubre todos los hechos del extractor.
- `Hecho` gana `cita`, que puede ser null. Los hechos ya guardados quedan con
  `cita` null: eso es «sin verificar», y no hay otro campo.

**7. Reglas deterministas en el post-proceso.**

- El alcance «íntimo» exige que en la escena haya exactamente un personaje
  aparte del protagonista. Si hay más, el hecho pasa a «reservado».
- El prompt del extractor se corrige en tres puntos, medidos con el banco:
  - qué cuenta como grave, con la acusación pública como ejemplo explícito;
  - no frenar los vínculos entre personajes que la prosa enseña;
  - qué es íntimo, nunca con testigos.

**8. La guardia de menores.**

- **El muro: un tipo de vínculo estructurado.**
  - `Relacion` gana `tipo`: `'amistad' | 'rivalidad' | 'familia' | 'profesional' | 'romantico' | 'otro'`.
    Las filas existentes valen `'otro'`, salvo los vínculos sembrados de las
    partidas existentes: al arrancar reciben el `tipo` que les da el mundo,
    solo donde siguen en `'otro'` (decisión del autor; ver Decisiones del
    autor).
  - Es obligatorio en cada cambio de relación del extractor (`relaciones[]` y
    `entreEllos[]`), en `relacionesDelHilo[]` del Director y en cada vínculo
    sembrado de `personajes.json`.
  - Las decisiones del Director ya guardadas no tienen `tipo` en
    `relacionesDelHilo`. Un esquema de lectura aparte les asigna `'otro'`
    antes de validar (`z.preprocess`), para que sigan validando. El esquema
    que se envía al modelo exige `tipo`, sin ese relleno.
  - El código rechaza `tipo = 'romantico'` siempre que alguno de los dos
    implicados sea menor, el protagonista incluido.
  - Entre adultos, `romantico` se guarda sin mecánica propia en E1. Esta misma
    base es la que usará el sistema de romance entre adultos.
- **El muro en los rumores: un campo `romantico`.**
  - Cada rumor que propone la pasada (`engine/ecos/pasada.ts`) lleva
    `romantico: boolean`, obligatorio en el esquema: el modelo dice si la
    versión que viaja tiene carácter romántico.
  - Los implicados de un rumor son el emisor (`desde`), el receptor (`hacia`)
    y las entidades del hecho de origen (`hechoId`).
  - El código rechaza el rumor si `romantico` es true y alguno de los
    implicados es menor.
- **La red: una lista de palabras completas y frases cerradas**, sin raíces,
  como segunda comprobación para naturalezas y versiones de rumores que el
  modelo haya etiquetado mal: «enamorado», «enamorada», «enamorarse»,
  «besar», «beso», «besos», «romance», «romántico», «romántica», «su pareja»,
  «novio», «novia», «amante», «atracción por», «la desea», «lo desea» y
  «seducir».
  - Antes de activarla se prueba contra todas las naturalezas, vínculos y
    versiones de rumor que ya existen en los mundos y en las partidas: tiene
    que dar 0 coincidencias.
  - En tiempo de juego, una coincidencia con un menor implicado descarta la
    escritura y deja una línea en el log.
  - En los vínculos sembrados manda `tipo`; la lista no se aplica al cargar.
- Un módulo nuevo, `engine/menores.ts`, contiene:
  - `esMenor(id)`, que lee los datos fijos (y la historia, para el
    protagonista). Si falta el dato, devuelve true: lo desconocido cuenta como
    menor;
  - `naturalezaRomantica(texto)`, con la lista de arriba.
- Se comprueba en cada escritura que puede llevar carácter romántico:
  - relaciones con el protagonista (`aplicarRelaciones`);
  - vínculos entre personajes (`aplicarEntreEllos` y `relacionesDelHilo`);
  - la relación con el jugador que crea una ficha generada (`engine/fichas.ts`);
  - naturalezas y versiones de rumores, en la pasada, con su campo
    `romantico`; la llegada solo mueve la intensidad y conserva el `tipo`;
  - vínculos sembrados desde los mundos, al cargar (solo el `tipo`).
- Si algún implicado es menor y el tipo, la marca `romantico` o el texto son
  románticos, la escritura se rechaza y deja una línea en el log. En los
  vínculos sembrados el rechazo es un error fatal al cargar el mundo: el
  servidor no arranca.
- El Director recibe, desde los datos, una línea fija por cada menor de todo
  el reparto que ve; el Narrador, por cada menor presente: «[id] es menor:
  nada romántico ni sexual que lo implique».

**9. El banco de pruebas mide inventar y olvidar.**

- `eval/puntuar.ts` gana dos criterios y una columna, medidos contra los datos
  del caso y no contra el validador:
  - **inventado:** solo un hecho que coincide con un patrón prohibido del caso
    (`patronesProhibidos`, por ejemplo «Marcus … doce años»);
  - **olvidado:** un hecho exigido por el caso, declarado con palabras clave,
    que no aparece;
  - **fuera de la lista:** un hecho que no está entre los permitidos del caso.
    Va en una columna aparte, se revisa a mano y no bloquea el paso a E2.
- El banco ejecuta el extractor y después el validador, e informa por
  separado de:
  - los inventados propuestos por el modelo;
  - los inventados guardados tras el validador;
  - los hechos verdaderos que el validador descarta (falsos positivos).
- Los tres casos reales de Sonnet pasan a ser casos de regresión, más la
  variante de «Aurelia, la del bastón» con «Aurelia» en la frase vecina («…miró
  a Aurelia. Ysolde se apoyó en el bastón»).
- Casos nuevos para la regla 2: un hecho sobre el protagonista sacado de prosa
  en segunda persona, que se tiene que guardar, y un hecho con «un» o «una»,
  que no se descarta por esas palabras.
- Un conjunto reservado de al menos 5 casos de invención, uno de ellos del
  tipo «orfanato», no se usa para ajustar reglas ni prompts. Solo se mira al
  final.
- La acusación pública se mide con al menos 4 casos distintos.
- Hay casos nuevos para un hecho que solo está en lo que escribió el lector y
  para el etiquetado de `tipo`.
- El banco crece de 20 a unos 50 casos con prosa nueva del tren y del isekai,
  de cinco partidas de prueba de seis turnos que juega el controlador. Son los
  mismos 30 turnos que mide E0. U.A. no entra hasta que la guardia de E1 esté
  probada (G6).

### Orden y dependencias

E0 va primero porque no cambia la prosa ni cómo se extraen y validan los
hechos, y sus 30 turnos alimentan también el banco. Dentro de E1 el orden es:

1. los datos fijos (4);
2. el banco ampliado y la métrica de inventar y olvidar (9), para medir todo
   lo que sigue;
3. el validador (6), que necesita los datos fijos;
4. la cita en el extractor (5);
5. el prompt y las reglas deterministas (7);
6. la guardia de menores (8), que comparte los datos fijos. Su muro de
   `tipo` se adelanta y entra con los datos fijos, a la vez que la columna,
   para que `romantico` nunca exista sin guardia.

El plan detallado traslada este orden a fases (F0 a F5), cada una con su
puerta.

La condición para pasar a E2 es el criterio de memoria de los objetivos G3 a
G5, medido con el banco ampliado, y que pasen las pruebas de G2 y G6. La
columna «fuera de la lista» se revisa, pero no cuenta para esa condición.

--------------------------------------------------------------------------------

## Non-Functional Requirements

*   **Seguridad y menores.** La edad y la marca de menor salen solo de los
    datos del mundo y de la historia; ningún modelo puede escribirlas. Si falta
    el dato, cuenta como menor. Cualquier escritura rechazada por la guardia de
    menores deja una línea en el log del servidor. El informe de coste usa la
    configuración del servidor (puerto, ruta de la base y clave) y nunca
    imprime un secreto.
*   **Coste de esta etapa.**
    - Las partidas de E0 y las del banco son las mismas: 30 turnos del tren y
      del isekai, unos 4 USD.
    - Tres rondas del banco ampliado (50 casos × 3 repeticiones con Sonnet 5,
      unos 3,30 USD cada una): una de partida, una tras el validador y la cita,
      y una final tras el prompt y las reglas. Unos 10 USD.
    - La comparación a ciegas de las sugerencias: se estima en menos de
      0,10 USD.
    - Margen para reintentos y repeticiones sueltas: alrededor de 1 USD.
    - **Total previsto: unos 15 USD.** Sale del presupuesto del mes del
      lector, y se le avisa del gasto cuando apruebe este documento.
*   **Latencia (estimaciones, sin medir).** El validador es código puro, unos
    milisegundos. La repetición de la extracción añade unos 10 segundos al
    post-proceso, solo en los turnos en que falla, y no retrasa el pasaje, que
    ya se ha mostrado. Como el turno siguiente espera a que acabe el
    post-proceso anterior (§3), en el peor caso (4 llamadas al extractor) el
    turno siguiente puede tardar en empezar unos 20 segundos más de lo normal;
    rebobinar, regenerar, activar un turno y borrar la historia también
    esperan. Se mide en E0.
*   **Despliegue y vuelta atrás.**
    - Las migraciones añaden columnas y una tabla (`IF NOT EXISTS`). Una
      migración de una sola vez (`aplicarUnaVez`) marca `ok` los turnos
      anteriores a E0. Al arrancar, después de cargar los mundos, se rellenan
      `protagonista_menor` desde los mundos y la decisión sobre la partida de
      Teo Marén (§4), y el `tipo` de los vínculos sembrados que siguen en
      `'otro'` (§8). Solo se rellenan columnas nuevas, así que no se pierde
      nada.
    - Rebobinar un turno anterior a la migración no toca las columnas nuevas
      (§4).
    - Antes del primer arranque con el código nuevo se copia
      `packages/server/datos/`.
    - Para volver atrás: el commit anterior más esa copia.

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
*   **Reason for Rejection**: Aplazada por el autor. Se reconsidera si el
    conjunto reservado del banco muestra invenciones guardadas que pasan la
    cita, la regla 2 y los datos fijos.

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
    tiempo verbal. La parcial, sin más, deja pasar el cambio de la única
    palabra que importa, como el nombre en «Aurelia, la del bastón».
*   **Reason for Rejection**: Rejected by author: se elige la exacta con
    rescate (§6), que guarda siempre el texto real del pasaje. El cambio de
    nombre no lo caza el umbral sino la regla 2 (§6).

### Fallos de la memoria

#### Alternativa F: repetición diferida de la memoria

*   **Pros**: recupera los hechos de un turno aunque la extracción falle dos
    veces seguidas, al arrancar el servidor o antes del turno siguiente.
*   **Cons**: obliga a guardar o reconstruir las entradas del post-proceso, a
    reabrir efectos ya sellados y a limitarlo a la hoja de la rama, porque
    escribir debajo de turnos posteriores corrompería el rebobinado. Mucha
    complejidad y coste para un fallo raro.
*   **Reason for Rejection**: Rejected by author: el objetivo de G2 es que
    ningún fallo pase en silencio, no recuperar a toda costa. Basta con la
    repetición en línea y la marca «memoria perdida». Se reconsidera si
    `npm run coste` muestra pérdidas frecuentes.

### Dónde se guarda el gasto

#### Alternativa G: ampliar la columna `coste` del turno

*   **Pros**: es el cambio más pequeño, sin tabla nueva.
*   **Cons**: el gasto se borra al rebobinar, y el gasto del mes saldría por
    debajo del real.
*   **Reason for Rejection**: Rejected by author: el tope diario de E2 necesita
    el gasto real, incluido lo rebobinado.

#### Alternativa H: un archivo de log aparte

*   **Pros**: es independiente de las partidas.
*   **Cons**: para calcular el tope diario hay que leer el archivo entero o
    mantener un contador aparte, y es más frágil en un servidor futuro.
*   **Reason for Rejection**: Rejected by author: en la base, el tope diario es
    una agregación SQL sobre `creado_en`, y `llamada_modelo` entra en la misma
    copia de seguridad que las partidas.

### Coste por modelo

#### Alternativa I: escalar de Haiku a Sonnet según el turno

*   **Pros**: usar Haiku en los turnos sencillos y Sonnet en los difíciles
    bajaría el coste del extractor.
*   **Cons**: hace falta un criterio fiable de qué turno es difícil, y hoy no
    hay datos para fijarlo.
*   **Reason for Rejection**: Aplazada a E2, cuando el banco ampliado permita
    comparar modelos con datos fiables.

### Edad del protagonista

#### Alternativa J: solo el mundo, o solo una pregunta al crear la partida

*   **Pros**: con solo el mundo no hay ninguna pregunta. Con solo la pregunta,
    sirve para cualquier mundo.
*   **Cons**: con solo el mundo no se pueden tener mundos abiertos. Con solo la
    pregunta, el lector podría marcarse adulto en U.A. siendo estudiante.
*   **Reason for Rejection**: Rejected by author: el mundo pone el límite y,
    cuando lo deja libre, se pregunta.

### Hechos ya guardados

#### Alternativa K: revisarlos contra los datos fijos, o volver a extraerlos

*   **Pros**: revisarlos no cuesta nada y elimina las contradicciones de edad y
    parentesco. Volver a extraer deja toda la memoria al nivel nuevo por unos
    2 USD.
*   **Cons**: revisar no detecta invenciones del tipo «orfanato». Volver a
    extraer cambia hechos que el lector ya vio, y las relaciones y fichas que
    salieron de los hechos viejos no se recalculan.
*   **Reason for Rejection**: Rejected by author: con 86 turnos reales el
    riesgo está acotado. Los hechos antiguos quedan con `cita` null («sin
    verificar») y el lector puede borrar cualquier hecho desde la pestaña
    Memoria.

### Límite con menores

#### Alternativa L: confiar solo en los prompts

*   **Pros**: es lo que existe hoy y no requiere código.
*   **Cons**: un modelo puede desobedecer, y el caso Marcus muestra que una
    edad mal extraída puede hacer pasar a un menor por adulto.
*   **Reason for Rejection**: Rejected by author: los siete revisores lo
    marcaron como bloqueante (Bloqueante 3 de
    [concepts_brief.md](../../concepts_brief.md)). La edad sale solo de los
    datos del mundo.

#### Alternativa M: solo la lista de palabras, sin campo `tipo`

*   **Pros**: no cambia ningún esquema y no obliga a etiquetar los 108
    vínculos sembrados.
*   **Cons**: los falsos positivos medidos: «intimida», «bestia» y «deseo de
    venganza» caen en una lista de raíces, y una lista sin raíces deja pasar
    lo que no nombra (falsos negativos). Además, el sistema de romance futuro necesita de todos
    modos un campo estructurado.
*   **Reason for Rejection**: Rejected by author el 2026-11-18 (ver Decisiones
    del autor, bloqueo de menores): `tipo` es el muro y la lista queda como
    segunda red.

### Cambios que importan (G5)

#### Alternativa N: marcar en código como grave toda acusación pública

*   **Pros**: no depende del prompt.
*   **Cons**: una heurística de texto sobre «acusa» y palabras parecidas da
    falsos positivos («acusa el golpe», «acusa recibo»).
*   **Reason for Rejection**: Rejected by author: se corrige en el prompt y la
    mide el banco con al menos 4 casos.

## Riesgos y mitigaciones

| Riesgo | Impacto | Mitigación | Señal de detección |
|---|---|---|---|
| El modelo etiqueta mal `tipo` o la marca `romantico` de un rumor (algo romántico como «amistad»). | El muro no actúa; solo queda la red de palabras. | La red de palabras se queda; casos de etiquetado de `tipo` en el banco. | Informe del banco; líneas del log de la red con `tipo` no romántico. |
| La lista de palabras da falsos positivos o negativos. | Se descartan escrituras legítimas, o pasa una naturaleza romántica sin palabra de la lista. | Palabras completas y frases cerradas; prueba con 0 coincidencias contra todo lo existente; `tipo` y `romantico` como muro. | Descartes de la red en el log; revisión de lo descartado. |
| El validador descarta hechos verdaderos. | Más olvidos. | El banco cuenta los falsos positivos del validador; el umbral se ajusta con el banco. | Columna de falsos positivos en el informe. |
| Regla 2: falla con sinónimos o pronombres de tercera persona (la cita dice «ella» y el hecho «Aurelia»). | Falso positivo: se descarta un hecho verdadero. | El prompt pide citas que nombren a los implicados; se mide en el banco. | Falsos positivos con motivo de la regla 2. |
| Regla 2: el protagonista está exento de la comprobación de nombre. | Un hecho mal atribuido al protagonista no lo caza la regla 2. | La prosa va en segunda persona, así que ya va implicado; sus números y parentescos se siguen comprobando; caso del banco con prosa en segunda persona. | Inventados guardados en el conjunto reservado. |
| Reglas 2 y 4: «padre» o «hermano» en sentido religioso («el padre Oberon»). | Se lee como parentesco algo que no lo es, y se descarta un hecho verdadero. | Ruido aceptado: la palabra solo cuenta unida a un nombre o a un posesivo, pero el sentido religioso va unido a un nombre y sigue contando. | Descartes de parentesco sobre hechos verdaderos. |
| Regla de edad: no ve edades sin número («la mayor de edad»). | Falso negativo. | `menor` sale de los datos, no del hecho; la guardia no depende de esta regla. | Inventados guardados en el conjunto reservado. |
| Regla de parentesco: no ve un parentesco nuevo inventado y citado con una cita real que lo afirma de otra persona. | Falso negativo. | La regla 2 exige los nombres en la cita. | Conjunto reservado del banco. |
| Regla de alias: alias no declarados en los datos. | Falso negativo. | Los `rasgos`, donde los haya, llegan al extractor; la regla 2 cubre el cruce de nombres. | Inventados guardados en el banco. |
| El banco se ajusta de más a los casos de regresión. | El validador parece mejor de lo que es. | Conjunto reservado de al menos 5 casos que no se usa para ajustar. | Diferencia entre el conjunto reservado y el resto. |
| Errores al copiar los datos fijos de las biblias. | Edades o parentescos falsos tomados como verdad. | Revisión contra las biblias; lo no escrito queda en null; lo desconocido cuenta como menor. | Descartes de edad o parentesco sobre hechos verdaderos. |
| El rescate de la cita deja pasar un cambio de nombre. | Se guarda un hecho sobre la persona equivocada. | El rescate y la regla 2 de §6. | Caso de regresión Aurelia/Ysolde y su variante con «Aurelia» en la frase vecina. |
| El cargador falla sin avisar. | Un personaje sin `fijos.menor` pasaría por adulto. | Cualquier error de un mundo, incluida la falta de `fijos.menor`, es error fatal al arrancar; `esMenor` devuelve true si falta el dato. | El servidor no arranca; pruebas de `mundo.test.ts` y `menores.test.ts`. |
| El `tipo` del mundo sustituye un `'otro'` que el extractor puso a propósito en un vínculo sembrado de una partida existente. | Un vínculo de una partida vieja queda con el tipo del mundo en vez de `'otro'`. | Aceptado por el autor: solo toca la columna `tipo`, solo donde vale `'otro'` y solo en la fila sembrada (mismo id); una relación del mismo par creada por el extractor, con otro id, no se toca; copia de `datos/` antes del primer arranque. Si en el futuro algo pone a propósito un vínculo sembrado en `'otro'`, el relleno lo devolvería al tipo del mundo en el siguiente arranque; hoy nada lo hace. | Revisión de los vínculos de las partidas tras el primer arranque. |
| Una escena tranquila cuenta como extracción vacía. | Una repetición innecesaria, unos 2 centavos. | Umbral de 150 palabras; se mide en E0. | Repeticiones que vuelven a salir vacías. |
| Las llamadas del banco y de la comparación a ciegas no pasan por `ConRegistro`. | Si caen en la ventana de medición de E0, la suma de `llamada_modelo` no cuadra con la consola. | El banco y la comparación a ciegas se ejecutan fuera de la ventana de medición. | Diferencia mayor del 5 % con la consola. |
| Calidad de las sugerencias en Haiku 5.5. | Sugerencias peores. | Comparación a ciegas en 10 turnos de E0. | La elección del lector. |
| La prosa con menores no tiene guardia en código en E1. | El Narrador podría escribir algo prohibido aunque la memoria no lo guarde. | Riesgo aceptado hasta el filtro de salida de E3 (ver G6). | Lectura de las partidas de U.A. |
| Las fichas generadas antes de E1 pueden arrastrar invenciones. | Rasgos falsos que siguen en la ficha. | El lector puede borrar hechos desde la pestaña Memoria; las fichas nuevas parten de hechos validados. | El lector lo ve al leer. |
| Salida no registrada en cortes del stream; escrituras fallidas de `llamada_modelo` que solo quedan en consola. | El coste sale algo por debajo del real. | Aceptado en E0: entrada desde `message_start` y fila con `ok = false`; los cortes son raros y el cuadre con la consola de Anthropic lo delata. La estimación por caracteres, la columna `estimado` y el contador de escrituras fallidas quedan aplazados a E2 (ver Non-Goals). | Diferencia mayor del 5 % con la consola; `console.error` en el log. |

## Decisiones del autor

Tomadas el 2026-11-18 en la redacción de este documento. Cada una se
describe una sola vez en el sitio indicado:

*   **Gasto de las llamadas:** una tabla con una fila por intento, fuera del
    rebobinado (§1; Alternativas G y H).
*   **Precisión de la cita:** exacta tras normalizar, con rescate (§6;
    Alternativa E).
*   **Si el protagonista es menor:** lo fija el mundo y, si es `"libre"`, se
    pregunta al crear la partida (§4; Alternativa J). La partida existente de
    Teo Marén, en El último tren, es de un adulto (§4).
*   **Hechos ya guardados:** se quedan con `cita` null (§6; Alternativa K).
*   **Acusación pública como grave:** en el prompt, medida por el banco (§7;
    Alternativa N).
*   **Bloqueo de menores:** `tipo` y `romantico` como muro y la lista de
    palabras como segunda red (§8; Alternativa M).
*   **`tipo` en las partidas existentes:** los vínculos sembrados de las
    partidas que ya existen reciben el `tipo` del mundo, solo donde siguen en
    `'otro'`, con una copia de `packages/server/datos/` hecha antes (§8;
    punto 26 del plan detallado).
*   **Fallo de la memoria:** una sola repetición en línea (§3; Alternativa F).
*   **U.A. en la prueba:** vuelve cuando la guardia de E1 esté probada (G6).
*   **Recortes de la revisión:** el protagonista queda exento de la
    comprobación de nombre de la regla 2 (§6); las cifras exactas en los
    cortes del stream pasan a E2 (Non-Goals).
*   **Ronda 2 de la revisión:** los hechos de `aplicarObjetos` quedan con
    `cita` null y fuera del validador (§6); el muro de `tipo` y los prompts
    sin «nunca romance» entran en F1, con la columna (Fases); el Director y
    el Narrador reciben el `tipo` de los vínculos como palabra (punto 25);
    los parentescos del expediente se marcan `secreto: true` (§4).

## Open Questions

*   **Umbral del rescate de citas.** Empieza en 0,8 (definición en §6) y se
    ajusta con el banco: el umbral que dé 0 inventados guardados con menos
    falsos positivos, comprobado al final con el conjunto reservado.

--------------------------------------------------------------------------------

## Detailed Implementation Plan

### Fases

Los puntos de abajo se implementan en seis fases y un cierre. Cada fase
termina con `npm run typecheck` y `npx vitest run <las pruebas de la fase>`,
y no se empieza la siguiente sin pasar su puerta. Cada punto lleva una línea
«Fase» con la fase en que entra; un punto repartido entre fases dice qué
parte va en cada una. Cada fase ajusta también los literales del punto 39 que
rompan sus cambios. Cada puerta deja la rama lista para unirse a `master`:
el `tipo` nace en F1 junto con su muro y con los prompts que lo explican, así
que ninguna fase deja `romantico` sin guardia ni un prompt que diga «nunca
romance» mientras el esquema admite `romantico`.

- **F0, E0:** puntos 3 y 4 solo en `Turno.memoria` y `ResumenCoste`; 6 y 7
  solo en `llamada_modelo` y `turno.memoria`; 8; 10 solo en
  `db/repos/turno.ts`; 11-17; 18 y 18b; 19; 20 solo en etiqueta, `memoria`,
  repetición, `esExtraccionVacia` y espera del post-proceso; 29 solo
  `GET /api/coste` y la espera; 31; 35 (salvo la prueba de `TIPOS_VINCULO`);
  38. **Puerta:** los 30 turnos de E0 y el cuadre con la consola (±5 %) del
  «total registrado entre A y B» de `npm run coste -- --desde A --hasta B`,
  con A y B el principio y el final de la ventana de medición. Después,
  fuera de esa ventana, el punto 34.
- **F1, datos fijos y muro de `tipo`:** puntos 1-4 en `fijos`,
  `protagonista`, `protagonistaMenor` y `tipo`; 5; 6 y 7 en sus columnas;
  7b; 10 (salvo `db/repos/turno.ts`); 16b; 20 en `tipo` y su muro; 22 en
  `tipo`, su explicación y la línea 155; 23 en `esMenor` y el muro de
  `tipo`; 24 en el muro de `tipo` de `engine/registro.ts` y los literales de
  `engine/fichas.ts` y `engine/ecos/llegada.ts`; 25 en el prompt del
  Director (`tipo` y línea 96) y el `tipo` de los vínculos; 26-28; 29 en
  `protagonistaMenor`; 30; 35 (la prueba de `TIPOS_VINCULO`); 37 en las
  pruebas del muro de `tipo`, del cargador y de la migración. **Puerta:** los
  mundos cargan, y pasan las pruebas de la migración, del rebobinado y del
  muro de `tipo`.
- **F2, banco:** puntos 32 (salvo `reparto` y `forzarReservado`) y 33.
  **Puerta:** ronda 1 del banco (línea base, sin validador). La ronda 1 se
  mide sin `reparto` en el contexto del extractor y sin `forzarReservado`:
  las dos llegan después, en F3 y F4.
- **F3, validador y cita:** puntos 1 (`cita`), 6 (`hecho.cita`), 9, 20
  (validador y `cita`), 21, 22 (reparto e instrucción de la cita), 32
  (`reparto` en `contextoDeCaso`, `nombreJugador` en `validarHechos` y las
  dos puntuaciones, antes y después de `validarHechos`), 36; del punto 39,
  `engine/registro.ts:270`. **Puerta:** ronda 2.
- **F4, prompt y reglas:** puntos 20 (regla de íntimo), 22 (las tres
  correcciones y la regla de edad, alias y parentescos) y 32
  (`forzarReservado`). **Puerta:** ronda 3.
- **F5, guardia de menores:** lo que depende de los rumores y la red de
  palabras: puntos 23 (`naturalezaRomantica` y la marca `romantico`), 24 (la
  red en las escrituras, la guardia de `asegurarFicha` y los rumores, con
  `prompts/ecos.ts:12`), 25 (la línea fija de menores) y el resto del 37.
- **Cierre:** `--reservados`, la partida real (Verification Plan), lo que
  quede del punto 39 y el punto 40.

### Target Files to Create/Modify

**Tipos compartidos**

#### 1. `packages/shared/src/types/memoria.ts` (Modify)

*   **Fase**: F1 (`tipo`) y F3 (`cita`).
*   **Type / Scope**: tipos de TypeScript.
*   **Proposed Changes**:
    - `Hecho` gana `cita: string | null`. Un hecho dice de qué frase sale;
      null es «sin verificar».
    - Constante nueva y tipo que sale de ella:
      `export const TIPOS_VINCULO = ['amistad', 'rivalidad', 'familia', 'profesional', 'romantico', 'otro'] as const; export type TipoVinculo = (typeof TIPOS_VINCULO)[number];`.
      Los esquemas de Zod usan `z.enum(TIPOS_VINCULO)` (puntos 20 y 26). El
      `CHECK` de SQL repite la lista, y una prueba lo comprueba (punto 35).
    - `Relacion.tipo: TipoVinculo`.

#### 2. `packages/shared/src/types/mundo.ts` (Modify)

*   **Fase**: F1.
*   **Type / Scope**: tipos de TypeScript.
*   **Proposed Changes**:
    - Constante nueva:
      `PARENTESCOS = ['hermano', 'padre', 'madre', 'hijo', 'conyuge', 'primo', 'tio', 'abuelo', 'sobrino', 'cunado'] as const`.
    - Nuevo tipo `FijosPersonaje { menor: boolean; edad: number | null; alias: string[]; rasgos: string[]; parentescos: { con: string; relacion: (typeof PARENTESCOS)[number]; secreto: boolean }[]; sinParentesco: { con: string; secreto: boolean }[] }`.
    - `Personaje.fijos: FijosPersonaje`. `rasgos` es opcional en el JSON del
      mundo y el cargador lo deja vacío por defecto. `secreto` es opcional en
      el JSON y vale false por defecto (§4).
    - `Mundo.protagonista: { menor: 'si' | 'no' | 'libre' }`.
    - `fijos` es la única fuente de la edad, la marca de menor, los alias y
      los parentescos de los personajes que no son el protagonista. Del
      protagonista, la marca sale de `Historia.protagonistaMenor` (punto 3).

#### 3. `packages/shared/src/types/historia.ts` (Modify)

*   **Fase**: F0 (`Turno.memoria`, `CosteTurno`) y F1 (`protagonistaMenor`).
*   **Type / Scope**: tipos de TypeScript.
*   **Proposed Changes**:
    - `Historia.protagonistaMenor: boolean | null`. Null cuenta como menor.
    - `Turno.memoria: 'ok' | 'perdida' | null`, con los estados de §3.
    - `CosteTurno` (líneas 78-84) gana `tokensEscrituraCache` (punto 18b).

#### 4. `packages/shared/src/types/api.ts` (Modify)

*   **Fase**: F0 (`ResumenCoste`) y F1 (el resto).
*   **Type / Scope**: contratos de la API.
*   **Proposed Changes**:
    - `CrearHistoriaPeticion.protagonistaAdulto?: boolean`. Solo se tiene en
      cuenta si el mundo es `"libre"`. La petición dice `protagonistaAdulto`
      porque es la respuesta a la pregunta del formulario, «¿Tu personaje es
      mayor de edad?»; `rutas.ts` la invierte.
    - `MundoResumen.protagonista: { menor: 'si' | 'no' | 'libre' }`, igual que
      `Mundo.protagonista`, para que el formulario sepa si preguntar.
    - `ResumenCoste`, con los campos de la salida de `npm run coste` (§1). Lo
      comparten `GET /api/coste` y `npm run coste`:
      `ResumenCoste { alcance: { historiaId: string | null; ultimosTurnos: number | null }; turnos: number; porPaso: { paso; llamadas; reintentos; repeticiones; entrada; salida; cacheLectura; cacheEscritura; usd: number | null }[]; totalUsd; mediaPorTurnoUsd; ventana: { desde: string; hasta: string; usd: number; llamadas: number } | null; hoyUsd; mesUsd; turnosDiariosCon50; memoriaPerdida: { n; pct }; sinTerminar: { n; pct }; modelosSinPrecio: string[] }`.
      Definiciones:
      - turnos del alcance: los que tienen al menos una fila en
        `llamada_modelo`, de la historia dada o de todas, sin el de apertura
        (`indice = 0`). Los turnos anteriores a E0 no tienen filas y quedan
        fuera;
      - `ultimosTurnos`: los N más recientes de esos turnos por
        `turno.creado_en`;
      - media por turno: USD de las llamadas con `turno_id` en el alcance ÷
        número de esos turnos; las llamadas sin turno (fichas desde las rutas)
        cuentan en el total, no en la media;
      - `totalUsd`: las filas con `turno_id` en el alcance más las filas sin
        turno cuyo `creado_en` está entre el mínimo y el máximo `creado_en`
        de las filas del alcance;
      - `ventana`: solo con `desde` y `hasta`; es `gastoEntre(desde, hasta)`
        (punto 8), con todas las filas de esa ventana, tengan turno o no;
      - hoy y mes: día y mes naturales en la hora local del servidor;
      - turnos diarios: `floor(50 / 30 / mediaPorTurnoUsd)`;
      - porcentajes: sobre los turnos del alcance.

#### 5. `packages/shared/src/types/director.ts` (Modify)

*   **Fase**: F1.
*   **Type / Scope**: esquema de la decisión del Director.
*   **Proposed Changes**:
    - `relacionesDelHilo[]` gana `tipo: z.enum(TIPOS_VINCULO)`, obligatorio
      dentro de cada objeto. El esquema que se envía al modelo lo exige, sin
      `z.preprocess`. El array mantiene `.default([])`.
    - Un esquema de lectura aparte, `DecisionGuardadaEsquema`, asigna `'otro'`
      con `z.preprocess` a las decisiones guardadas sin `tipo`. Solo se usa
      donde se lee una decisión guardada.
    - `EntradaDirector.vinculos[]` (línea 299) gana `tipo: TipoVinculo`. Lo
      rellena `precarga.ts` (punto 25).

**Base de datos**

#### 6. `packages/server/src/db/schema.sql` (Modify)

*   **Fase**: F0 (`llamada_modelo`, `turno.memoria`), F1 (`protagonista_menor`,
    `fijos`, `protagonista`, `relacion.tipo`) y F3 (`hecho.cita`).
*   **Type / Scope**: esquema SQL con migraciones `IF NOT EXISTS`.
*   **Proposed Changes**:
    - Tabla `llamada_modelo`. Sus columnas:
      - `id`;
      - `historia_id` y `turno_id`, ambos de texto, nulables y sin clave
        foránea;
      - `paso` (con `CHECK` sobre los valores de `PASOS_LLAMADA`, punto 11),
        `modelo` e `intento integer NOT NULL DEFAULT 1`;
      - `repeticion boolean NOT NULL DEFAULT false`;
      - `ok boolean NOT NULL` y `motivo_error`;
      - `entrada`, `salida`, `cache_lectura`, `cache_escritura` y `ms`, todos
        `integer NOT NULL DEFAULT 0`;
      - `creado_en timestamptz NOT NULL DEFAULT now()`.
    - Índice por `creado_en`, para el gasto del día.
    - `ALTER TABLE turno ADD COLUMN IF NOT EXISTS memoria text CHECK (memoria IS NULL OR memoria IN ('ok','perdida'))`.
      Solo la columna: el relleno de los turnos que ya existen va en el
      punto 7, porque `migrar()` ejecuta `schema.sql` entero en cada
      arranque (`db/migrate.ts:12-13`).
    - `hecho.cita text`. Los hechos antiguos quedan con null.
    - `historia.protagonista_menor boolean`, nulable. El relleno de las
      partidas existentes está en el punto 7.
    - `personaje.fijos jsonb` y `mundo.protagonista jsonb`.
    - `relacion.tipo text NOT NULL DEFAULT 'otro'`, con `CHECK` sobre los seis
      valores de `TIPOS_VINCULO`. Rebobinar con instantáneas anteriores a la
      columna lo resuelve el punto 7b.

#### 7. `packages/server/src/db/migrate.ts` (Modify)

*   **Fase**: F0 (`TABLAS_ESPERADAS`, `turno-memoria-ok`) y F1
    (`rellenarProtagonistaMenor`).
*   **Type / Scope**: lista de tablas esperadas y relleno de datos.
*   **Proposed Changes**:
    - Añadir `llamada_modelo` a `TABLAS_ESPERADAS`. No entra en
      `CLAVES_POR_TABLA`, porque rebobinar no debe tocarla.
    - En `migrar()`:
      `aplicarUnaVez(db, 'turno-memoria-ok', "UPDATE turno SET memoria = 'ok' WHERE memoria IS NULL")`.
      Corre una sola vez, en el primer arranque tras la migración, cuando no
      hay ningún turno en curso. Es para que `npm run coste` no cuente como
      sin terminar los turnos anteriores a E0.
    - Se exporta una función nueva, `rellenarProtagonistaMenor(db)`, que
      `arrancar()` llama después de cargar los mundos (punto 16b). Rellena
      `historia.protagonista_menor` solo donde sigue en null, cruzando con
      `mundo.protagonista->>'menor'`: `"si"` → true y `"no"` → false. En El
      último tren, la partida con `nombre_jugador = 'Teo Marén'` queda en
      false, por decisión del autor del 2026-11-18 (§4). Cualquier otra
      partida de un mundo `"libre"` sin valor queda en null. Es idempotente
      sin `aplicarUnaVez`, porque solo toca filas en null.
    - Prueba nueva en `tests/migracion.test.ts`: un turno con `memoria` null
      creado después del primer `migrar` sigue en null tras un segundo
      `migrar`.

#### 7b. `packages/server/src/db/repos/efecto.ts` (Modify)

*   **Fase**: F1.
*   **Type / Scope**: rebobinado.
*   **Proposed Changes**:
    - Hoy `ponerFilaEn` (líneas 84-108) restaura con
      `INSERT … SELECT * FROM jsonb_populate_record(NULL::tabla, $1)` y un
      `ON CONFLICT DO UPDATE` sobre todas las columnas de `columnasDe`. Las
      instantáneas se toman con `to_jsonb(t)` (líneas 129 y 174), así que una
      instantánea anterior a la migración no tiene las columnas nuevas, y esas
      columnas se volverían NULL: `relacion.tipo` (NOT NULL, el rebobinado
      lanzaría un error), `historia.protagonista_menor` (`ritmo.ts` registra
      `historia` en cada turno) y `personaje.fijos`.
    - `ponerFilaEn` usa solo las columnas presentes en el objetivo:
      `const presentes = columnas.filter((c) => Object.hasOwn(objetivo, c))`.
    - SQL: `INSERT INTO t (<presentes>) SELECT <presentes> FROM jsonb_populate_record(NULL::t, $1::jsonb) ON CONFLICT (<claves>) DO UPDATE SET`
      solo las presentes que no son clave.
    - Efecto: una columna que no existía cuando se tomó la instantánea toma su
      DEFAULT si la fila se vuelve a crear (`tipo = 'otro'`), y conserva su
      valor actual si la fila existe (`protagonista_menor`, `fijos`).
      `to_jsonb` incluye las columnas que valen null, así que con las
      instantáneas nuevas nada cambia: un null guardado se sigue restaurando
      como null. No se toca ningún dato de `efecto_turno`.
    - Pruebas en `tests/efecto.test.ts`, cada una con una instantánea escrita
      a mano sin la columna: (a) deshacer y rehacer la creación de una
      `relacion` sin `tipo` no lanza error y deja `'otro'`; (b) deshacer un
      turno cuya instantánea de `historia` no tiene `protagonista_menor`
      conserva `false`; (c) lo mismo con `personaje.fijos`; (d) una
      instantánea nueva con un null explícito sigue restaurando null.

#### 8. `packages/server/src/db/repos/llamada.ts` (Create)

*   **Fase**: F0.
*   **Type / Scope**: repositorio.
*   **Proposed Changes**:
    - `registrarLlamada(db, fila)`, con `fila: Omit<LlamadaModelo, 'id' | 'creadoEn'>`.
    - `gastoEntre(db, desde, hasta): Promise<{ usd: number; llamadas: number }>`,
      que usa `llm/precios.ts`.
    - `resumenPorPaso(db, { historiaId?, ultimosTurnos?, desde?, hasta? })`,
      que devuelve el `ResumenCoste` del punto 4, con los reintentos
      (`intento > 1`) y las repeticiones (`repeticion = true`) aparte, y los
      turnos con `memoria = 'perdida'` y con `memoria` null. El alcance son
      solo los turnos con filas en `llamada_modelo`, y el total sigue la
      definición del punto 4. Excluye el turno de apertura (`indice = 0`) de
      los recuentos de turnos. Con `desde` y `hasta`, rellena `ventana` con
      `gastoEntre`.

#### 9. `packages/server/src/db/repos/memoria.ts` (Modify)

*   **Fase**: F3.
*   **Type / Scope**: repositorio.
*   **Proposed Changes**: leer y escribir `cita`.

#### 10. Repositorios y `engine/registro.ts` (Modify)

*   **Fase**: F0 (`db/repos/turno.ts`) y F1 (el resto).
*   **Type / Scope**: repositorios.
*   **Proposed Changes**:
    - `db/repos/personaje.ts`: `guardarPersonaje` escribe `fijos` (también en
      su lista de `ON CONFLICT`); `aPersonaje` lo lee, y si es null devuelve
      `{ menor: true, edad: null, alias: [], rasgos: [], parentescos: [], sinParentesco: [] }`.
      Nunca `menor: false` por defecto.
    - `db/repos/mundo.ts`: guarda y lee `protagonista`; null se lee como
      `{ menor: 'libre' }`; `listarMundos` añade el campo.
    - `db/repos/historia.ts`: `crearHistoria` y `aHistoria` con
      `protagonista_menor`.
    - `db/repos/turno.ts`: `guardarTurno` escribe `memoria` al insertar y su
      `ON CONFLICT` no la pisa; `fijarMemoria(db, turnoId, estado)` es nueva,
      y el post-proceso la llama al terminar la extracción (punto 20).
    - `db/repos/hilo.ts`: `guardarRelacion` y su lectura con `tipo`.
    - `engine/registro.ts`: `aplicarRelaciones` y `aplicarEntreEllos` pasan el
      `tipo` de la extracción a `guardarRelacion`.

**Proveedor de modelo**

#### 11. `packages/server/src/llm/provider.ts` (Modify)

*   **Fase**: F0.
*   **Type / Scope**: interfaces del proveedor.
*   **Proposed Changes**:
    - `Uso` gana `escrituraCache: number`.
    - `PASOS_LLAMADA` (`as const`) es la única definición en código de los
      valores de §1, y `PasoLlamada` sale de ella. El `CHECK` de `schema.sql`
      repite la lista.
    - Tipo con nombre nuevo:
      `EtiquetaLlamada { paso: PasoLlamada; historiaId?: string; turnoId?: string; repeticion?: boolean; intento?: number }`.
    - `OpcionesJson` y `OpcionesStream` ganan `etiqueta?: EtiquetaLlamada`.
    - `ResultadoJson`, el fragmento `fin` del stream y `ErrorDeModelo` ganan
      `modelo: string`.
    - `ErrorDeModelo` gana `uso?: Uso`, para contar también los intentos que
      llegaron pero no validaron.
    - Fragmento nuevo del stream `{ tipo: 'inicio'; uso; modelo }`, emitido en
      `message_start`; los consumidores lo ignoran.

#### 12. `packages/server/src/llm/anthropic.ts` (Modify)

*   **Fase**: F0.
*   **Type / Scope**: proveedor real.
*   **Proposed Changes**:
    - `aUso` separa `cache_creation_input_tokens` en `escrituraCache` y deja de
      sumarlo a la entrada.
    - `ProveedorAnthropic` calcula el id del modelo una vez por llamada y lo
      pone en el resultado, en `fin` y en cualquier `ErrorDeModelo` que lance.
    - `generarJson` usa `messages.create` con el mismo `output_config`
      (`zodOutputFormat`) y valida el texto con
      `opciones.esquema.safeParse(JSON.parse(...))`. Así la respuesta y su
      `usage` existen siempre antes de validar, y el `ErrorDeModelo` de «no
      valida» o de «rechazo» lleva el uso. Un error del SDK antes de la
      respuesta (red, 4xx, 5xx) se registra sin uso, con tokens a 0 y
      `ok = false`.
    - En el stream, la entrada y la caché se toman de `message_start` y se
      emiten en el fragmento `inicio`. Si el stream se corta o se rechaza
      antes de `fin`, el error lleva ese uso parcial, sin estimar la salida
      (aplazado a E2).
    - El evento `fin` del stream incluye la escritura de caché.

#### 13. `packages/server/src/llm/con-registro.ts` (Create)

*   **Fase**: F0.
*   **Type / Scope**: envoltorio del proveedor.
*   **Proposed Changes**:
    - `class ConRegistro implements ProveedorModelo`. Envuelve al proveedor
      interno, mide el tiempo y escribe una fila en `llamada_modelo` por
      intento, con el resultado bueno o con el error. `repeticion` e
      `intento` salen de la `etiqueta` (false y 1 si faltan; el stream no
      tiene reintentos, así que siempre es 1).
    - `modelo` sale del resultado o del error; si no viene (un error de red
      antes de la respuesta), guarda `'desconocido'`.
    - Para el stream, escribe la fila en un `finally` del generador, con
      `ok = false` y la entrada del fragmento `inicio` si no llegó `fin`.
    - Si escribir la fila falla, lo escribe con `console.error` y nunca rompe
      el turno.
    - Recibe la `Db` en el constructor.
    - El simulado (`llm/simulado.ts`) devuelve `modelo: 'simulado'`.

#### 14. `packages/server/src/llm/precios.ts` (Create)

*   **Fase**: F0.
*   **Type / Scope**: tabla de precios.
*   **Proposed Changes**:
    - Se mueven `PRECIOS`, `precioDe` (búsqueda por el prefijo más largo) y
      `costeUsd` de `eval/informe.ts` a `llm/precios.ts`. `PRECIOS` pasa de
      `[entrada, salida]` a `{ entrada; salida }`, por millón; la lectura de
      caché (10 % de la entrada) y la escritura (125 % de la entrada) se
      calculan.
    - Modelos, por id: `claude-opus-5` (Narrador), `claude-sonnet-5`
      (Director y banco), `claude-haiku-5-5` (sugerencias) y
      `claude-haiku-4-5` (comparación a ciegas). Los precios se copian de la
      página de precios de Anthropic el día de implementar, con la fecha en un
      comentario.
    - `costeUsd(modelo, uso)`. Un modelo desconocido devuelve `null`, y el
      informe lo avisa en vez de inventar una cifra.
    - `eval/informe.ts` y `tests/eval-puntuar.test.ts:198` importan desde la
      ruta nueva.

#### 15. `packages/server/src/llm/index.ts` (Modify)

*   **Fase**: F0.
*   **Type / Scope**: fábrica de proveedores.
*   **Proposed Changes**:
    - Borrar `crearProveedor`, que es código muerto, y corregir el comentario
      de `eval/extractor.ts:219` que la cita.
    - Se mantiene `ConReintentos`, con 2 intentos por llamada. Llama al
      interno con `{ ...opciones, etiqueta: { ...opciones.etiqueta, intento: n + 1 } }`,
      así que cada intento deja su fila con su número a través del proveedor
      interno envuelto.

#### 16. `packages/server/src/contexto.ts` (Modify)

*   **Fase**: F0.
*   **Type / Scope**: arranque.
*   **Proposed Changes**: componer
    `new ConReintentos(new ConRegistro(new ProveedorAnthropic(...), db))`. El
    simulado también va envuelto, para que las pruebas cubran
    `llamada_modelo`.

#### 16b. `packages/server/src/index.ts` (Modify)

*   **Fase**: F1.
*   **Type / Scope**: arranque.
*   **Proposed Changes**:
    - `arrancar()` llama a `rellenarProtagonistaMenor(ctx.db)` (punto 7)
      justo después de `cargarMundosDeDisco`, porque `migrar` corre antes, en
      `crearContexto` (`contexto.ts:29`). Si falla, se escribe en el log y el
      servidor arranca: el null cuenta como menor, que es el lado seguro.
    - `cargarMundosDeDisco` lanza si un mundo falla (punto 26), así que
      `arrancar()` falla y el servidor no arranca.

#### 17. `packages/server/src/config.ts` y `.env.example` (Modify)

*   **Fase**: F0.
*   **Type / Scope**: configuración.
*   **Proposed Changes**: `MODELO_RAPIDO` vale `claude-haiku-5-5` por defecto
    en `config.ts`. En `.env.example` se cambia el valor de la línea 20
    (`claude-haiku-4-5-20251001`) a `claude-haiku-5-5` y se explica que es
    para las sugerencias. Se avisa al lector de que revise su `.env` (sin
    leerlo): si copió el valor antiguo, el cambio no tendría efecto.

**Motor**

#### 18. `packages/server/src/engine/turno.ts` (Modify)

*   **Fase**: F0.
*   **Type / Scope**: ciclo del turno.
*   **Proposed Changes**:
    - El id del turno se genera al empezar `jugarTurno` y viaja en la
      `etiqueta` del Director y del Narrador.
    - Se pasa a `postprocesar` el id y la historia, para etiquetar sus llamadas.
    - El turno se guarda con `memoria` null (estados en §3).
    - `abrirHistoria` guarda el turno de apertura con `memoria = 'ok'`, porque
      no tiene extracción.
    - `postprocesoEnCurso` es un `Map<historiaId, Promise<void>>` del módulo.
      Hoy solo lo nombra el comentario de `jugarTurno`; se crea aquí.
      `jugarTurno` espera la promesa al principio, antes de
      `montarEntradaDirector`, así que el turno siguiente de la misma
      historia no empieza hasta que el anterior termina su post-proceso. Al
      lanzar el post-proceso se guarda la promesa, y un `finally` la borra
      solo si sigue siendo la misma.
    - Se exporta `esperarPostproceso(historiaId)`, que devuelve esa promesa (o
      una ya resuelta). La esperan las rutas del punto 29.

#### 18b. Coste del turno: `packages/server/src/engine/turno.ts` y `packages/web/src/componentes/PorQue.tsx` (Modify)

*   **Fase**: F0.
*   **Type / Scope**: la columna `coste` del turno.
*   **Proposed Changes**:
    - `sumarCoste` (`turno.ts:373-381`) rellena `tokensEscrituraCache` de
      `CosteTurno` (punto 3) con la escritura de caché del Director y del
      Narrador.
    - Los turnos guardados sin el campo se leen con 0.
    - `PorQue.tsx` (líneas 24 y 105) lo suma al total que ya muestra, así que
      la cifra de la pestaña sigue siendo la de hoy (hoy `aUso` ya la mete en
      la entrada).

#### 19. `packages/server/src/engine/director.ts`, `narrador.ts`, `sugerencias.ts`, `fichas.ts`, `ecos/pasada.ts`, `postproceso.ts` (Modify)

*   **Fase**: F0.
*   **Type / Scope**: llamadas al modelo.
*   **Proposed Changes**:
    - `dirigir`, `narrar`, `generarSugerencias`, `asegurarFicha`,
      `asegurarFichas` y `pasadaDeEcos` ganan un último parámetro
      `etiqueta: EtiquetaLlamada` (punto 11) y lo pasan tal cual al
      proveedor, con el paso que les toca (`director`, `narrador`,
      `sugerencias`, `fichas`, `rumores`).
    - La extracción (`extraer`, en `postproceso.ts`) usa el paso `extractor`.
    - `jugarTurno` construye las etiquetas con `historiaId` y `turnoId`; el
      post-proceso, con los ids de `OpcionesPostproceso` (`postproceso.ts:158-159`);
      `rutas.ts` llama a `asegurarFicha` con `{ paso: 'fichas', historiaId }`,
      sin turno.
    - `narrar` (`engine/narrador.ts:220-225`) hoy convierte en `fin` todo
      fragmento que no es `texto`, así que el fragmento nuevo `inicio`
      (punto 11) saldría como un segundo `fin`. Pasa a descartar `inicio` y a
      traducir solo `fin`. Prueba: un stream simulado con `inicio`, texto y
      `fin` produce un único `fin`.
    - Aparte de `narrar`, solo cambian las firmas, para recibir la etiqueta.

#### 20. `packages/server/src/engine/postproceso.ts` (Modify)

*   **Fase**: F0 (etiqueta, `memoria`, repetición y `esExtraccionVacia`), F1
    (`tipo` y su muro en las relaciones del hilo), F3 (validador y `cita`) y
    F4 (regla de íntimo y `forzarReservado`).
*   **Type / Scope**: post-proceso.
*   **Proposed Changes**:
    - El `catch` sin log de `extraer` pasa a escribir el error en el log del
      servidor. `extraer` devuelve `{ extraccion; memoria: 'ok' | 'perdida' }`.
    - La repetición única de la extracción de §3, antes de aplicar nada y con
      `repeticion: true` en la `etiqueta`. Con `perdida`, la extracción es la
      vacía y el resto del post-proceso (estados, registro, ecos,
      `sellarEfectos`) sigue igual. `fijarMemoria` se llama después del bucle
      de hechos y antes de `sellarEfectos`.
    - Funciones puras nuevas, `esExtraccionVacia` (la regla de §3: ningún
      hecho ni cambio de relación en un pasaje de más de 150 palabras), en F0,
      y `forzarReservado` (la regla de íntimo de abajo), en F4. Se crean aquí,
      y el banco las usa cuando existen (punto 32).
    - Cada hecho pasa por `validarHechos`, con el pasaje y `entradaJugador`
      como texto fuente, antes de `registrarCambio`. Los aceptados se guardan
      con su `cita`; cada descarte deja una línea en el log.
    - Regla determinista: «íntimo» exige exactamente un personaje presente
      aparte del protagonista; si hay más, pasa a «reservado».
    - `ExtraccionEsquema.hechos[]` gana `cita: z.string()`, obligatorio.
    - `ExtraccionEsquema.relaciones[]` y `entreEllos[]` ganan
      `tipo: z.enum(TIPOS_VINCULO)`, obligatorio. Se guarda en la relación;
      un tipo nuevo sustituye al anterior, también en las relaciones ya
      observadas (la rama de `postproceso.ts:307-310`).
    - Las relaciones del hilo (`relacionesDelHilo`) se escriben con su `tipo` y
      pasan por la guardia (punto 24): el muro de `tipo` desde F1, la red de
      palabras desde F5.

#### 21. `packages/server/src/engine/memoria/validar-hechos.ts` (Create)

*   **Fase**: F3.
*   **Type / Scope**: función pura.
*   **Proposed Changes**:
    - **Firma:**
      `validarHechos(propuestas, { fuentes: { prosa; entradaJugador }, reparto: Map<id, FijosPersonaje & { nombre }>, protagonista: { id; nombre } }) → { aceptados: { propuesta, cita }[]; descartes: { propuesta, motivo }[] }`.
      `reparto` es todo el reparto del mundo, no solo los presentes, para
      reconocer también a los ausentes.
    - **Tipos:** `motivo: { regla: 1 | 2 | 3 | 4 | 5; detalle: string }`.
    - `normalizar(texto)`: minúsculas, sin tildes ni puntuación, espacios
      simples.
    - `rescatarCita(cita, fuentes, umbral = 0.8) → { texto; comunes: string[]; puntuacion } | null`:
      el algoritmo de §6; null bajo el umbral.
    - **Cita exacta:** también tiene que caber en una sola frase; si cruza
      frases, pasa por el rescate.
    - `numerosEnTexto(texto)`: números en cifras y en letras, de cero a cien
      («doce», «treinta y dos», «cien»), también las formas compuestas y
      apocopadas («treinta y uno», «veintiún», «veintiuno»). No cuenta «un»,
      «una» ni «uno», ni los ordinales. Los números se comparan por valor
      («12» = «doce»).
    - **Nombres:** un personaje aparece si su nombre completo, su primer
      nombre o un alias declarado aparece como secuencia de palabras completas
      tras normalizar. El protagonista se reconoce por `protagonista.nombre` y
      queda exento en la regla 2.
    - **Palabra de parentesco «unida»:** precedida de un posesivo (`su`,
      `sus`, `mi`, `tu`, `nuestro/a`) o pegada a un nombre, con como mucho
      «de» en medio.
    - `PALABRAS_PARENTESCO`, constante del módulo: un mapa de palabra a valor
      canónico de `PARENTESCOS` (hermana → hermano; esposa, esposo, marido y
      «mujer de» → conyuge, etc.). La usan las reglas 2 y 4.
    - Las reglas en el orden de §6:
      - 1, cita;
      - 2, el hecho cabe en su cita, tal como la define §6. El nombre del
        protagonista no se comprueba;
      - 3, edad: cada «N años» del hecho se asocia al nombre de `entidades`
        más cercano antes de él en la misma frase; se descarta si ese
        personaje tiene `edad` conocida y distinta de N;
      - 4, parentesco: la terna es (el personaje junto al posesivo o antes de
        la palabra, la palabra canónica, el personaje tras «de» o la otra
        entidad). Se descarta solo si contradice `parentescos` o
        `sinParentesco`, también sus entradas con `secreto: true`. Si la
        terna no se puede formar, la regla no descarta;
      - 5, alias cruzado: se descarta si el hecho contiene un alias declarado
        de Y, Y no está en `entidades` y algún X sí.

#### 22. `packages/server/src/engine/prompts/extractor.ts` (Modify)

*   **Fase**: F1 (`tipo`, su explicación y la línea 155), F3 (reparto y
    cita) y F4 (correcciones y regla de edad, alias y parentescos).
*   **Type / Scope**: prompt.
*   **Proposed Changes**:
    - `ContextoExtractor` (líneas 175-187) gana `reparto`, con los `fijos` de
      los presentes, que rellenan `postproceso.extraer` y `eval/contexto.ts`.
      Los presentes se listan con nombre, alias, rasgos (si los hay), edad y
      parentescos. `mensajeExtractor` omite las entradas de `parentescos` y
      `sinParentesco` con `secreto: true` (§4).
    - Instrucción de la cita: una frase literal del pasaje o de lo que
      escribió el lector, de 5 a 25 palabras, que respalde el hecho y nombre a
      los implicados.
    - Tres correcciones medidas con el banco:
      - qué es grave, con la acusación pública como ejemplo;
      - registrar los vínculos que la prosa enseña, sin el «casi siempre
        ninguno»;
      - íntimo nunca con testigos.
    - Regla nueva: la edad y los alias nunca se deducen; solo se usan los
      dados. Los parentescos dados son la verdad. Un parentesco nuevo solo se
      propone si el pasaje lo afirma, y la cita nombra a los dos y la palabra
      de parentesco.
    - En F1, junto con el `tipo` obligatorio del esquema, explica los seis
      valores de `tipo`.
    - En F1, la línea 155 («nunca atracción ni romance») se sustituye por: «La
      naturaleza describe cercanía u hostilidad. Si la relación es romántica,
      se marca con `tipo: 'romantico'`; nunca puede implicar a un menor».

#### 23. `packages/server/src/engine/menores.ts` (Create)

*   **Fase**: F1 (`esMenor`, `romanceProhibido` y el núcleo con el muro de
    `tipo`) y F5 (`naturalezaRomantica`, la marca `romantico` de los rumores
    y la red).
*   **Type / Scope**: guardia de menores.
*   **Proposed Changes**:
    - `esMenor(db, historiaId, id)`: el protagonista se lee de la historia, el
      resto de `fijos.menor`. Si el dato falta o es null, devuelve true.
      `esMenor(MULTITUD)`, como cualquier id sin datos, devuelve true a
      propósito: lo desconocido cuenta como menor.
    - `naturalezaRomantica(texto)` (F5): la lista cerrada de palabras
      completas y frases de §8, comparadas tras normalizar. Sin raíces.
    - `romanceProhibidoCon(menores: Set<string>, ids, { tipo, romantico, texto })`:
      el núcleo puro, que devuelve el motivo o `null`.
      - Primero, el muro (F1): `tipo === 'romantico'` con algún menor. En F5
        se suma `romantico === true` (en los rumores) con algún menor.
      - Después, la red (F5): palabras de la lista en el texto con algún
        menor. En F1 el núcleo recibe el texto, pero no lo mira.
    - `romanceProhibido(db, historiaId, ids, { tipo, romantico, texto })`: la
      versión con `db`, que calcula los menores con `esMenor` y llama al
      núcleo.

#### 24. `packages/server/src/engine/registro.ts`, `postproceso.ts` (relaciones del hilo), `fichas.ts`, `ecos/pasada.ts`, `ecos/validar.ts`, `ecos/llegada.ts`, `prompts/ecos.ts` (Modify)

*   **Fase**: F1 (el muro de `tipo` en `engine/registro.ts` y en las
    relaciones del hilo, y los literales de `tipo` de `engine/fichas.ts` y
    `engine/ecos/llegada.ts`) y F5 (la red de palabras, la guardia de
    `asegurarFicha` y los rumores).
*   **Type / Scope**: puntos de escritura.
*   **Proposed Changes**:
    - `engine/registro.ts`: `aplicarRelaciones` y `aplicarEntreEllos` llaman
      a `romanceProhibido` antes de escribir. Si devuelve un motivo, la
      escritura se salta y deja una línea en el log. En F1 solo actúa el muro
      de `tipo`; en F5, también la red sobre la naturaleza.
    - `postproceso.ts`: lo mismo para las relaciones del hilo.
    - `engine/fichas.ts` (F1): `asegurarFicha` crea la relación con el
      jugador (líneas 200-214), también cuando la llama `rutas.ts`. El literal
      gana `tipo: 'otro'` en F1, porque `Relacion.tipo` es obligatorio desde
      ahí; `FichaGeneradaEsquema.relacionContigo` no gana `tipo` (lo pone
      después el extractor).
    - `engine/fichas.ts` (F5): la `naturaleza` de esa relación pasa por
      `romanceProhibido`, y si devuelve un motivo se guarda `'desconocido'` y
      queda una línea en el log.
    - `ecos/pasada.ts` (F5): `PropuestaEsquema` gana `romantico: z.boolean()`,
      obligatorio. Calcula `ContextoValidacion.menores` con `esMenor`.
    - `ecos/validar.ts` (F5): `validarEcos` (línea 64) es puro y síncrono, y sigue
      así. `ContextoValidacion` gana `menores: Set<string>`; cada valor de
      `hechos` gana `entidades: string[]`; `PropuestaEco` gana `romantico`.
      `validarEcos` descarta el rumor con `romanceProhibidoCon`, con los
      implicados del rumor: `desde`, `hacia` y las entidades del hecho de
      origen (`hechoId`).
    - `ecos/llegada.ts` (F1): `aplicarEcosLlegados` (líneas 71-84) solo
      mueve la intensidad; su literal gana `tipo: actual?.tipo ?? 'otro'` en
      F1, así que conserva el `tipo` de la relación que ya existe. No escribe
      naturaleza ni versión, así que no necesita guardia.
    - `prompts/ecos.ts` (F5): la línea 12 («nunca atracción ni romance») se
      sustituye por: «La naturaleza describe cercanía u hostilidad. Si la
      relación es romántica, se marca con `romantico: true`; nunca puede
      implicar a un menor». Explica el campo `romantico`.
    - Pruebas que cambian: `tests/ecos-validar.test.ts` y
      `tests/ecos-pasada.test.ts`.

#### 25. `packages/server/src/engine/narrador.ts`, `precarga.ts`, `registro-texto.ts`, `prompts/narrador.ts`, `prompts/director.ts`, `packages/shared/src/types/director.ts` (Modify)

*   **Fase**: F1 (el prompt del Director con `tipo` y la línea 96, y el
    `tipo` en los vínculos del Director y del Narrador) y F5 (la línea fija
    de menores).
*   **Type / Scope**: contexto de los modelos.
*   **Proposed Changes**:
    - **`tipo` en los vínculos (F1).** `precarga.ts` (líneas 153-162) copia
      `r.tipo` en cada `EntradaDirector.vinculos[]` (punto 5). El texto de
      vínculos del Director (`prompts/director.ts:346-353`) y el del Narrador
      (`vinculoEnPalabras`, `engine/registro-texto.ts:38-48`, que usa
      `narrador.ts:177`) lo escriben como palabra: «amistad», «rivalidad»,
      «familia», «profesional» o «romántico». `otro` no se escribe. Al
      Narrador no le llega ninguna cifra nueva.
    - **Prompt del Director (F1).** Explica los seis valores de `tipo` de
      `relacionesDelHilo`. Su línea 96 («nunca atracción ni romance») se
      sustituye por: «La naturaleza describe cercanía u hostilidad. Si la
      relación es romántica, se marca con `tipo: 'romantico'`; nunca puede
      implicar a un menor».
    - **Menores (F5).** `EntradaDirector.menores: string[]` (ids), que rellena `precarga.ts` con
      `esMenor` sobre todo el reparto que ve el Director; el Narrador la
      recibe filtrada a los presentes.
    - Una línea fija por cada menor, incluido el protagonista si
      `protagonistaMenor` es true o null: «[id] es menor: nada romántico ni
      sexual que lo implique». Sale de los datos. Va en la parte volátil del
      mensaje, junto al reparto, y no en `bloqueEstableDirector`, para no
      tocar la caché.
    - Cambian también `eval/contexto.ts:74-101` y
      `tests/ecos-pasada.test.ts:392,462,477`, que construyen una
      `EntradaDirector`.

**Mundos y creación de partida**

#### 26. `packages/server/src/worlds/loader.ts` (Modify)

*   **Fase**: F1.
*   **Type / Scope**: carga y validación de mundos.
*   **Proposed Changes**:
    - El esquema del personaje exige `fijos.menor`. `fijos.edad`, `alias`,
      `rasgos`, `parentescos` y `sinParentesco` son opcionales, con valores
      por defecto. Cada entrada de `parentescos` y de `sinParentesco` admite
      `secreto`, con `.default(false)`.
    - El mundo admite `protagonista.menor`, que vale `"libre"` por defecto.
    - `cargarMundosDeDisco` (líneas 217-231) hoy captura el error de cada
      mundo y solo lo escribe en el log. Pasa a relanzar el error de cualquier
      carpeta que tenga `mundo.json`, con el mundo y el id en el mensaje, y
      `arrancar()` falla. Las carpetas sin `mundo.json` se siguen ignorando.
      `hilosInicialesDe` y `vinculosInicialesDe` conservan su `catch`, porque
      un mundo roto ya habría parado el arranque.
    - `tipo` de los vínculos sembrados:
      - `VinculoEsquema` (líneas 32-36) gana `tipo: z.enum(TIPOS_VINCULO)`,
        obligatorio;
      - `VinculoInicial` gana `tipo`, y el mapeo de `leerMundoDeDisco` lo
        copia;
      - el INSERT de `sembrarVinculosIniciales` añade la columna `tipo` y su
        parámetro;
      - si un vínculo es `romantico` y hay un menor implicado, la carga del
        mundo falla con el mundo, los dos ids y el motivo en el mensaje. La
        lista de palabras no se aplica al cargar.
    - **Partidas existentes** (decisión del autor, §8): el `ON CONFLICT` de
      `sembrarVinculosIniciales` pasa de `DO NOTHING` a
      `ON CONFLICT (historia_id, de_id, a_id) DO UPDATE SET tipo = EXCLUDED.tipo WHERE relacion.tipo = 'otro' AND relacion.id = EXCLUDED.id`.
      Así `sembrarVinculosEnPartidasExistentes`, que corre en cada arranque,
      rellena el `tipo` del mundo en los vínculos de las partidas existentes
      que siguen en `'otro'`, y no toca ninguna otra columna. Las filas
      sembradas se reconocen por su id `${historiaId}__${de}__${a}`: la
      condición `relacion.id = EXCLUDED.id` deja fuera una relación del mismo
      par que creó el extractor con otro id. El
      recuento de `RETURNING` pasa a incluir las filas actualizadas. Antes
      del primer arranque se copia `packages/server/datos/` (NFR, Despliegue).

#### 27. `worlds/la-septima-invocacion/personajes.json`, `worlds/el-ultimo-tren/personajes.json`, `worlds/ua-el-asiento-vacio/personajes.json` (Modify)

*   **Fase**: F1.
*   **Type / Scope**: contenido.
*   **Proposed Changes**:
    - Bloque `fijos` para los 58 personajes, sacado solo de su texto.
    - Marcus: edad 41 y alias «el exmilitar».
    - Ysolde: rasgo «el bastón» (no es alias). `rasgos` solo se rellena donde
      ya hay una confusión conocida como esta.
    - Aurelia y Oberon: cada uno en el `sinParentesco` del otro.
    - Estudiantes de U.A.: `menor: true`.
    - Edades aproximadas: `edad` null y `menor` según el texto.
    - `parentescos[].relacion` usa los valores de `PARENTESCOS` (punto 2).
    - Cada uno de los 108 vínculos sembrados gana su `tipo`, según su
      naturaleza. Es trabajo de etiquetado a mano que se cuenta en este punto.
    - Lo que no esté escrito queda en null o vacío. Revisión contra las
      biblias, sin secretos de expediente en los alias ni en los rasgos.
    - Un parentesco o un `sinParentesco` que solo está en el expediente se
      escribe con `secreto: true` (§4). Los que dice el texto público llevan
      false, que es el valor por defecto.

#### 28. `worlds/*/mundo.json` (Modify, tres archivos)

*   **Fase**: F1.
*   **Type / Scope**: contenido.
*   **Proposed Changes**: `protagonista.menor`. U.A. `"si"`, La Séptima
    Invocación `"no"` (invoca adultos) y El último tren `"libre"`.

#### 29. `packages/server/src/rutas.ts` (Modify)

*   **Fase**: F0 (`GET /api/coste` y la espera) y F1 (`protagonistaMenor`).
*   **Type / Scope**: API.
*   **Proposed Changes**:
    - Al crear la historia, `protagonistaMenor` sale del mundo si es `"si"` o
      `"no"`. Si es `"libre"`, sale de `!protagonistaAdulto`, y si falta ese
      dato responde 400.
    - `GET /api/mundos` incluye `protagonista` (punto 4).
    - `GET /api/coste?ultimosTurnos=N[&historiaId=…][&desde=…&hasta=…]`, de solo lectura y con
      la misma cookie de sesión que las demás rutas: devuelve el
      `ResumenCoste` de `resumenPorPaso`.
    - Esperan `esperarPostproceso(historiaId)` antes de empezar
      `POST /api/turnos/:id/rebobinar`, `POST /api/turnos/:id/regenerar`
      (las dos antes de llamar a `rebobinar`, de `engine/rebobinado.ts`),
      `POST /api/turnos/:id/activar` y `DELETE /api/historias/:id`, así que
      nunca se intercalan con el post-proceso de esa historia.
    - `firmaDeSesion` (línea 59) se exporta, o se mueve a `util/sesion.ts`,
      para que la use `coste.ts` (punto 31).

#### 30. `packages/web/src/componentes/Biblioteca.tsx` y `packages/web/src/lib/api.ts` (Modify)

*   **Fase**: F1.
*   **Type / Scope**: formulario de nueva partida.
*   **Proposed Changes**:
    - En `Biblioteca.tsx`: si `protagonista.menor` del mundo es `"libre"`, el
      formulario pregunta «¿Tu personaje es mayor de edad?» y no deja crear
      la partida sin respuesta. En los demás mundos no pregunta nada.
    - `api.ts` envía `protagonistaAdulto` al crear la partida.

**Coste**

#### 31. `packages/server/src/coste.ts` y `packages/server/package.json`, `package.json` raíz (Create / Modify)

*   **Fase**: F0.
*   **Type / Scope**: comando de informe.
*   **Proposed Changes**:
    - `npm run coste [-- --turnos 30] [--desde A --hasta B]`; los dos
      `package.json` pasan los argumentos con `--`, como ya hace
      `eval:extractor`. `--turnos N` va a `ultimosTurnos`. `--desde` y
      `--hasta` (fecha y hora ISO) van a
      `desde` y `hasta`, y la salida añade el «total registrado entre A y B»
      de `gastoEntre` (§1). Es la cifra de la puerta de F0.
    - `coste.ts` lee la configuración con el mismo cargador que el servidor
      (`cargarConfig`), firma la cookie con `firmaDeSesion(config.claveAcceso)`
      sin imprimirla, y llama a
      `http://localhost:${config.puerto}/api/coste?ultimosTurnos=N[&historiaId=…][&desde=…&hasta=…]`.
    - Si el servidor no responde, abre la base de `config.rutaPglite` y llama
      a `resumenPorPaso` con las mismas opciones. Si `crearDb` lanza `BaseDeDatosOcupada`, el servidor
      tiene el cerrojo, y el comando lo dice en vez de fallar.
    - Imprime la salida descrita en §1.
    - Nunca imprime un secreto.

**Banco de pruebas**

#### 32. `packages/server/eval/tipos.ts`, `puntuar.ts`, `informe.ts`, `extractor.ts`, `contexto.ts` (Modify)

*   **Fase**: F2; `reparto` en `contextoDeCaso`, `nombreJugador` en
    `validarHechos` y las dos puntuaciones, antes y después de
    `validarHechos`, en F3; `forzarReservado` en F4.
*   **Type / Scope**: banco del extractor.
*   **Proposed Changes**:
    - Los casos admiten campos nuevos: `hechosRequeridos: { claves: string[] }[]`
      (todas las palabras, tras normalizar), `hechosPermitidos: { claves: string[] }[]`,
      `patronesProhibidos: string[]` (expresiones regulares sobre el texto
      normalizado), `tipoEsperado: { de; a; tipo }[]` y `reservado: boolean`.
      `entradaJugador` ya existe (`eval/tipos.ts:60`).
    - `CasoExtractor.mundoId`, por defecto `la-septima-invocacion`. En
      `eval/contexto.ts`, `cargarMundoDelBanco` recibe el `mundoId` en vez de
      la carpeta fija (líneas 24-31). En F3, `contextoDeCaso` rellena
      `reparto` (punto 22).
    - `CasoExtractor.nombreJugador`, por defecto `NOMBRE_JUGADOR`
      (`eval/contexto.ts:22`). Lo usan `contextoDeCaso` (hoy fija
      `NOMBRE_JUGADOR` en la línea 83) y, en F3, `validarHechos` como
      `protagonista.nombre`.
    - `eval/extractor.ts` carga hoy un solo mundo para todos los casos
      (línea 208). Pasa a cargar el `MundoDelBanco` de cada `mundoId` la
      primera vez que un caso lo pide en `pasarCaso`, y lo guarda en una
      caché por `mundoId`.
    - Un hecho es «verdadero» si coincide con un requerido o un permitido, y
      con ningún prohibido.
    - `puntuar` cuenta *inventado* solo cuando un hecho coincide con un patrón
      prohibido del caso, y *olvidado* cuando falta un requerido. No usa el
      validador para decidir qué es inventado.
    - Un hecho que no está entre los permitidos va a la columna «fuera de la
      lista». Se revisa a mano y no cuenta para el criterio de paso a E2.
    - En F2 el banco usa solo `esExtraccionVacia` de `postproceso.ts`
      (punto 20, F0). `forzarReservado` se suma en F4, cuando existe. La
      ronda 1 se mide sin `reparto` y sin `forzarReservado`.
    - Si `esExtraccionVacia(valor, prosa)`, `pasarCaso` repite la llamada una
      vez, como el post-proceso (§3). El informe cuenta las extracciones
      vacías antes y después de repetir. El criterio de G5 («0 extracciones
      vacías después de la repetición») usa la cifra de después.
    - `extractor.ts` puntúa la salida dos veces, antes y después de
      `validarHechos`, y cuenta los verdaderos que el validador descarta.
    - Una opción `--reservados` ejecuta solo el conjunto reservado; por
      defecto se excluye.
    - `informe.ts` usa `llm/precios.ts` y añade las columnas de inventados
      propuestos, inventados guardados, falsos positivos del validador,
      olvidados y fuera de la lista.

#### 33. `packages/server/eval/casos-extractor.ts` y `prosas.ts` (Modify)

*   **Fase**: F2.
*   **Type / Scope**: casos.
*   **Proposed Changes**: los casos que enumera §9, con sus patrones
    prohibidos: los tres de regresión de Sonnet y la variante de la frase
    vecina, el del protagonista en segunda persona, el de «un»/«una», el
    conjunto reservado, los 4 de acusación pública, el de `entradaJugador`,
    los de `tipo` y unos 30 con prosa de las partidas de E0.

#### 34. `packages/server/eval/sugerencias-ciegas.ts` (Create)

*   **Fase**: después de cerrar la ventana de medición de E0.
*   **Type / Scope**: comparación de las sugerencias.
*   **Proposed Changes**:
    - Script nuevo `npm run eval:sugerencias`. Se ejecuta después de cerrar
      la ventana de E0, para que sus llamadas no rompan el cuadre con la
      consola.
    - Lee 10 entradas de turnos de la copia de `datos/` del scratchpad usada
      en E0, pide las sugerencias a `claude-haiku-4-5-20251001` y a
      `claude-haiku-5-5` con la misma entrada, y las escribe mezcladas con una
      etiqueta neutra (A/B) por turno en un archivo del scratchpad.
    - Guarda la correspondencia en otro archivo del scratchpad, que se mira
      después de que el lector elija.
    - Se estima en menos de 0,10 USD.

**Pruebas**

#### 35. `packages/server/tests/llamada.test.ts` (Create)

*   **Fase**: F0, salvo la prueba del `CHECK` de `TIPOS_VINCULO`, que va en
    F1, cuando existe la columna `relacion.tipo`.
*   **Type / Scope**: pruebas unitarias e integración.
*   **Proposed Changes**:
    - Una llamada buena y una que falla dejan cada una su fila.
    - Un reintento deja dos filas, la segunda con `intento = 2`.
    - Las llamadas de la repetición del post-proceso dejan sus filas con
      `repeticion = true`, y las demás con false.
    - Un stream cortado deja una fila con `ok = false` y la entrada de
      `message_start`.
    - Si falla la escritura de la fila, el turno sigue y el fallo sale en
      consola.
    - Rebobinar no borra filas.
    - `GET /api/coste` devuelve el resumen con los reintentos y las
      repeticiones aparte, y los turnos `perdida` y en null.
    - Ningún sitio del motor registra `paso = 'otro'`: se juega un turno
      completo con el simulado, que cubre `director`, `narrador`,
      `extractor` y `sugerencias`. Los dos pasos que un turno cualquiera no
      garantiza se llaman directamente, cada uno con su etiqueta: `fichas`
      con una llamada a `asegurarFicha`, y `rumores` con una llamada a
      `pasadaDeEcos` con hechos con alcance guionados (la pasada solo corre
      al cerrar una escena o cada `TURNOS_ENTRE_PASADAS` turnos, y sin hechos
      pendientes no llama al modelo).
    - Una prueba inserta una fila por cada valor de `PASOS_LLAMADA` y otra con
      un valor inventado, que tiene que fallar.
    - En F1, lo mismo para `TIPOS_VINCULO` en `relacion`.

#### 36. `packages/server/tests/validar-hechos.test.ts` (Create)

*   **Fase**: F3.
*   **Type / Scope**: pruebas unitarias.
*   **Proposed Changes**: una prueba por regla, cada una con su resultado,
    «aceptado» o «descartado»:
    - cita exacta: aceptado;
    - cita rescatada (el caso de CUJ 4, 0,875): aceptado;
    - una ventana con palabras de más puntúa menos que una justa (se divide
      por el máximo entre la cita y la ventana): gana la justa;
    - empate de ventanas resuelto por la más corta;
    - una ventana no cruza el final de una frase: con «…miró a Aurelia.
      Ysolde se apoyó en el bastón» y la cita «Aurelia se apoyó en el
      bastón», la frase rescatada es la de Ysolde y el hecho sobre Aurelia,
      descartado;
    - una cita exacta que cruza dos frases pasa por el rescate;
    - cita por debajo del umbral: descartado;
    - cita sacada de `entradaJugador`: aceptado;
    - regla 2: un hecho con «Aurelia» y una cita que no la nombra:
      descartado;
    - regla 2: un hecho cuyo nombre solo está en la frase rescatada, y no en
      la cita del modelo: descartado;
    - regla 2: un número del hecho que no está en la cita: descartado;
    - regla 2: «un» y «una» en el hecho no cuentan como números: aceptado;
    - regla 2: un hecho con el nombre del protagonista y una cita en segunda
      persona («tu chaqueta») que no lo nombra: aceptado (el caso de CUJ 4);
    - regla 2: un número de un hecho del protagonista que no está en la cita:
      descartado (la exención solo cubre el nombre);
    - regla 2: «padre» sin nombre ni posesivo no cuenta como parentesco:
      aceptado;
    - `numerosEnTexto`: «treinta y uno», «veintiún» y «veintiuno»;
    - edad que contradice, en cifras y en letras («doce»): descartado;
    - parentesco que contradice `sinParentesco`: descartado;
    - un parentesco con `secreto: true` no aparece en el texto de
      `mensajeExtractor` y sí bloquea un hecho que lo contradice: descartado;
    - parentesco nuevo afirmado en la cita: aceptado;
    - alias cruzado: descartado;
    - un hecho limpio: aceptado.

    Cada prueba de regla falla si se quita su regla; las del rescate fallan
    si se cambia el algoritmo.

#### 37. `packages/server/tests/menores.test.ts` (Create)

*   **Fase**: F1 las pruebas del muro de `tipo`, del cargador y de la
    migración; F5 las de la red de palabras, los rumores y `asegurarFicha`.
*   **Type / Scope**: pruebas.
*   **Proposed Changes**:
    - En F1:
      - un vínculo con `tipo: 'romantico'` entre dos menores se rechaza,
        aunque su naturaleza no lleve ninguna palabra romántica;
      - un mundo con un vínculo sembrado romántico que implique a un menor no
        carga;
      - un mundo con un personaje sin `fijos.menor` no carga, y
        `cargarMundosDeDisco` lanza;
      - sembrar en una partida existente rellena `tipo` donde vale `'otro'` y
        no toca un `tipo` distinto;
      - una fila del mismo par con otro id (creada por el extractor) no se
        toca al sembrar, aunque valga `'otro'`;
      - una relación con `tipo: 'romantico'` de un adulto con un protagonista
        menor se rechaza;
      - con `protagonistaMenor` null, el protagonista cuenta como menor;
      - `esMenor` devuelve true para un id sin datos;
      - un vínculo `romantico` entre dos adultos se guarda;
      - un vínculo de amistad entre menores pasa;
      - crear una partida de U.A. fija `protagonistaMenor = true` aunque se
        envíe `protagonistaAdulto`;
      - `rellenarProtagonistaMenor` deja en false la partida de Teo Marén en
        El último tren y en null otra partida de un mundo `"libre"` sin
        valor.
    - En F5:
      - una naturaleza romántica con `tipo: 'amistad'` y un menor la rechaza
        la red;
      - «la pareja de guardias», «intimida», «bestia» y «deseo de venganza»
        no se rechazan;
      - la lista de palabras da 0 coincidencias sobre todas las naturalezas,
        vínculos y versiones de rumor de los tres mundos;
      - un rumor con `romantico: true` en el que el emisor, el receptor o una
        entidad del hecho de origen es menor se rechaza, aunque su versión no
        lleve ninguna palabra de la lista;
      - un rumor con `romantico: true` entre adultos pasa;
      - una propuesta de rumor sin `romantico` no valida contra el esquema;
      - la relación que crea `asegurarFicha` con una naturaleza romántica y
        un menor se guarda como `'desconocido'`.

#### 38. `packages/server/tests/memoria-perdida.test.ts` (Create)

*   **Fase**: F0.
*   **Type / Scope**: integración.
*   **Proposed Changes**:
    - Un extractor que falla en la llamada original (sus 2 intentos) y en la
      repetición (sus 2 intentos) deja el turno con `memoria = 'perdida'`, el
      fallo en el log y ningún hecho, sugerencia ni rumor duplicado.
    - Un extractor que falla en la llamada original y acierta en la
      repetición deja el turno en `'ok'` con sus hechos guardados una sola
      vez.
    - Un post-proceso que se corta antes de guardar los hechos deja el turno
      con `memoria` null, y `GET /api/coste` lo cuenta como sin terminar.
    - El turno de apertura queda en `'ok'` y no entra en los recuentos de
      turnos.
    - Un turno que empieza mientras corre el post-proceso del anterior, en la
      misma historia, espera a que termine: su Director ve los hechos ya
      guardados.
    - Rebobinar o regenerar mientras corre el post-proceso espera a que
      termine y después deshace el turno entero, sin escrituras intercaladas.
    - Activar un turno mientras corre el post-proceso espera a que termine.
    - Rebobinar el turno perdido funciona y permite regenerarlo.

#### 39. Ajustes de pruebas y literales existentes (Modify)

*   **Fase**: en cada fase, los literales que rompen sus cambios; el resto en
    el cierre.
*   **Type / Scope**: ajustes de pruebas existentes.
*   **Proposed Changes**:
    - Literales que dejan de compilar, con el valor de cada campo nuevo:
      - `Uso.escrituraCache: 0`: `llm/provider.ts:19` (`USO_CERO`),
        `llm/simulado.ts:59-65`, `engine/turno.ts:182`,
        `eval/informe.ts:78-85`, `tests/sugerencias.test.ts:18` y
        `tests/eval-puntuar.test.ts:198,206`;
      - `Turno.memoria: 'ok'`, `Historia.protagonistaMenor: false`,
        `Mundo.protagonista: { menor: 'no' }`, `Relacion.tipo: 'otro'` y
        `Hecho.cita: null`: `tests/ayuda.ts` (`:21-45`, `:66-78`, `:95-108`),
        `tests/ecos-pasada.test.ts:40,76,194`, `tests/efecto.test.ts:23`,
        `tests/motor.test.ts:100,130,159,309,329,344`,
        `tests/repos.test.ts:114,286`, `tests/coste-contexto.test.ts:44`,
        `tests/memoria-larga.test.ts:42` y `tests/turno.test.ts:271,320`;
      - en el código del motor, en F1, `Relacion.tipo`: `engine/fichas.ts:201-213`
        (`tipo: 'otro'`) y `engine/ecos/llegada.ts:71-84`
        (`tipo: actual?.tipo ?? 'otro'`), descritos en el punto 24;
      - en F3, `Hecho.cita: null` en `engine/registro.ts:270`
        (`aplicarObjetos`), que queda fuera del validador (§6).
    - Los personajes de prueba ganan `fijos`.
    - Las extracciones guionadas ganan `cita` en cada hecho, con una frase de
      la prosa guionada, y `tipo` en cada relación.
    - `tests/eval-puntuar.test.ts`: pruebas nuevas de puntuación para
      inventados propuestos y guardados, falsos positivos y olvidados, y para
      la exclusión del conjunto reservado.
    - `packages/shared/tests/director.test.ts`: una decisión del Director
      guardada sin `tipo` en `relacionesDelHilo` sigue validando con
      `DecisionGuardadaEsquema` y queda como `'otro'`; el esquema que ve el
      modelo la rechaza. `packages/server/tests/director.test.ts` se ajusta si
      cambia el prompt.
    - `tests/mundo.test.ts`: los mundos reales cargan con `fijos.menor` en
      todos los personajes.
    - `tests/api.test.ts`: crear partida y `GET /api/mundos` con
      `protagonista`.
    - `tests/migracion.test.ts` y `tests/efecto.test.ts`: las pruebas de los
      puntos 7 y 7b.

**Documentación**

#### 40. `CLAUDE.md` y `docs/DECISIONES-DE-LA-NOCHE.md` (Modify)

*   **Fase**: cierre.
*   **Type / Scope**: documentación.
*   **Proposed Changes**:
    - En `CLAUDE.md`, la regla «Las relaciones y los vínculos miden cercanía u
      hostilidad, nunca romance» se cambia por: «Los vínculos llevan un
      `tipo`; el romance entre adultos se permite; nunca con un menor,
      bloqueado en código».
    - En `CLAUDE.md`, tres reglas nuevas:
      - ningún hecho del extractor se guarda sin pasar por `validarHechos`
        (los de `aplicarObjetos` van con `cita` null y quedan exentos);
      - la edad y la marca de menor salen solo de los datos; lo desconocido
        cuenta como menor;
      - cada llamada lleva su paso.
    - En `CLAUDE.md`, el comando `npm run coste`.
    - En `CLAUDE.md`, una línea con las dos carpetas de diseños:
      `docs/superpowers/specs` para el flujo superpowers y `docs/designs` para
      el flujo EGM.
    - En `docs/DECISIONES-DE-LA-NOCHE.md`, lo medido en E0, la elección a
      ciegas de las sugerencias y el resultado del banco ampliado.

### Verification Plan

*   **Compilation/Build**: `npm run typecheck` (incluye `packages/web` y
    `packages/server/eval`), al final de cada fase.
*   **Unit Tests**: en cada fase, `npx vitest run <las pruebas de la fase>`.
    En el cierre, una vez, `npx vitest run`, la suite completa, con las
    pruebas nuevas de los puntos 7, 7b y 35 a 39.
*   **Static Analysis & Linting**: el proyecto no tiene linter ni más análisis
    estático que el typecheck estricto (`strict` y `noUncheckedIndexedAccess`).
*   **Test Coverage Requirement**: cada regla del validador y de la guardia de
    menores tiene una prueba que falla si se quita la regla. Se comprueba
    quitándola a mano una vez.
*   **E2E/Integration**:
    - **E0 (puerta de F0):** los 30 turnos reales del tren y del isekai
      (cinco partidas de seis turnos), que juega el controlador contra la API
      con el servidor propio y una copia de los datos. En esa ventana de
      tiempo no se ejecuta el banco ni la comparación a ciegas, y no se hace
      ninguna otra llamada con la clave.
      `npm run coste` debe mostrar todos los pasos. La cifra que cuadra es el
      «total registrado entre A y B» de
      `npm run coste -- --desde A --hasta B`, con A y B el principio y el
      final de la ventana: tiene que coincidir en USD con el uso de la
      consola de Anthropic en esa misma ventana, con un 5 % de tolerancia;
      los tokens de cada paso sirven de apoyo. También debe mostrar los turnos con memoria perdida y sin
      terminar. Después de cerrar la ventana, `npm run eval:sugerencias`
      prepara la comparación a ciegas (punto 34), que es lo único que hace el
      lector.
    - **E1:** `npm run eval:extractor -- --modelo claude-sonnet-5 --repeticiones 3`
      sobre el banco ampliado, en tres rondas: la ronda 1 es la puerta de F2
      (línea base, sin validador), la ronda 2 la de F3 (tras el validador y la
      cita) y la ronda 3 la de F4 (final, tras el prompt y las reglas). La
      ronda final tiene que cumplir los criterios de G3 y G5, con los falsos
      positivos del validador informados (G4) y la columna «fuera de la
      lista» revisada a mano, sin bloquear el paso.
    - Al final, una vez, `--reservados`: 0 inventados guardados en el conjunto
      reservado.
    - Las pruebas de G2 (punto 38) y de G6 (punto 37) pasan.
    - La lista de palabras sobre las partidas: un script puntual en el
      scratchpad pasa `naturalezaRomantica` por las naturalezas y las
      versiones de rumor de una copia de `datos/`, y tiene que dar 0.
    - **Partida real (cierre):**
      - procedimiento: `curl http://localhost:8787/api/historias` antes; si el
        lector tiene un servidor en marcha, no se arranca otro; copia de
        `packages/server/datos/` al scratchpad; servidor propio sobre la
        copia, con una clave temporal; script de turnos en el scratchpad; al
        final se borran las partidas de prueba y se para el servidor;
      - mundo: El último tren, 6 turnos (U.A. sigue fuera hasta probar G6);
      - comprobaciones: filas de `llamada_modelo` por paso y ninguna `otro`;
        todos los turnos en `memoria = 'ok'`; hechos nuevos del extractor con
        `cita` (los de `aplicarObjetos`, con `cita` null);
        descartes en el log; rebobinar y regenerar funcionan.
