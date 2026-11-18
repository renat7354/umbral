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
      suma de `llamada_modelo` tiene que coincidir, con una tolerancia del 5 %,
      con el uso que muestra la consola de Anthropic en la misma ventana de
      tiempo.
*   **G2. Ningún fallo del post-proceso pasa en silencio.**
    - Un error o una extracción vacía deja una línea en el log del servidor, y
      la extracción se repite una vez, en el mismo post-proceso.
    - Si vuelve a fallar, el turno queda con `turno.memoria = 'perdida'` y una
      línea en el log del servidor. No hay ninguna repetición posterior.
    - Un turno se guarda con `memoria` null («sin terminar»), y el post-proceso
      lo pasa a `ok` o a `perdida`. Si el post-proceso no llega a terminar
      (el servidor se cierra, o falla antes de guardar los hechos), el turno se
      queda en null.
    - `npm run coste` muestra cuántos turnos tienen la memoria perdida y
      cuántos están sin terminar. En E1 la marca no se muestra en la interfaz;
      eso queda para E3.
    - *Se comprueba* con pruebas que simulan un fallo del modelo: el turno queda
      marcado, el fallo queda en el log y nada se duplica.
*   **G3. La memoria no guarda invenciones verificables.**
    - Todo hecho pasa por un validador en código antes de guardarse.
    - Cada hecho trae la cita de la que sale, y la cita tiene que estar en el
      pasaje o en lo que escribió el lector.
    - Cada nombre, alias, número y palabra de parentesco del hecho tiene que
      aparecer también en su cita (regla 2 de §6). Así se validan los nombres.
      El protagonista es la excepción: basta con que la cita lo mencione, y la
      segunda persona cuenta como mención.
    - La edad, los alias y los parentescos *declarados* salen solo de los datos
      del mundo, y un hecho que los contradiga se descarta. Un parentesco nuevo
      puede guardarse si la cita lo afirma y no contradice el mundo.
    - *Se comprueba* con el banco ampliado. Los tres casos reales de Sonnet son
      pruebas de regresión, y hay un conjunto reservado de casos de invención
      que no se usa para ajustar reglas. Criterio: 0 hechos inventados guardados
      en unos 50 casos con 3 repeticiones. «Inventado» es lo que coincide con
      un patrón prohibido del caso (`patronesProhibidos`).
*   **G4. Inventar y olvidar se miden por separado.**
    - El banco del extractor cuenta aparte los hechos inventados (coinciden con
      un patrón prohibido del caso) y los olvidados (algo que el caso exige y no
      aparece). Los hechos que no están entre los permitidos del caso van en una
      columna aparte, «fuera de la lista», que se revisa a mano.
    - Los inventados se cuentan dos veces: los *propuestos* por el modelo y los
      *guardados* tras el validador. También se cuentan los hechos verdaderos
      que el validador descarta (falsos positivos).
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
    - Las reglas que no dependen del juicio del modelo se aplican en código: el
      alcance íntimo exige que en la escena haya exactamente un personaje aparte
      del protagonista; si hay más, pasa a «reservado».
*   **G6. El límite con menores está en el código.**
    - Cada personaje de los tres mundos declara en sus datos si es menor o
      adulto, y la extracción no puede cambiarlo. Si falta el dato, cuenta como
      menor.
    - Cada relación y cada vínculo llevan un campo `tipo` (amistad,
      rivalidad, familia, profesional, `romantico` u otro) que el modelo tiene
      que elegir. El código rechaza el tipo `romantico` siempre que alguno de
      los implicados es menor, sin depender de palabras.
    - Cada rumor que propone la pasada lleva un campo obligatorio
      `romantico: boolean`. El código lo rechaza si es true y alguno de los
      implicados es menor. Los implicados de un rumor son el emisor, el
      receptor y las entidades del hecho de origen.
    - Como segunda red, una lista de palabras completas revisa las naturalezas
      y las versiones de los rumores, por si el modelo etiqueta mal el tipo o
      la marca.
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
*   **El sistema de romance entre adultos.** E1 solo pone el límite con
    menores, para que el romance de una etapa posterior se apoye en él desde el
    principio. En E1, un vínculo `romantico` entre adultos se guarda y el
    Director y el Narrador lo ven como dato, pero no tiene ninguna mecánica
    propia (ni ritmo ni tope).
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
*   **Then**:
    - Si el servidor está en marcha, el comando consulta `GET /api/coste`. Si
      no, abre la base directamente. `crearDb` toma el cerrojo de instancia
      única y lanza `BaseDeDatosOcupada` si el servidor está activo; por eso
      el comando prueba primero el endpoint.
    - Ve el coste real medio por turno y el desglose por paso, con tokens y
      lecturas y escrituras de caché, y aparte el coste de los reintentos y el
      de las repeticiones.
    - Ve también lo gastado hoy y este mes, y cuántos turnos al día caben en
      50 USD a ese ritmo.
    - Ve cuántos turnos tienen la memoria perdida y cuántos están sin
      terminar (n y %).
    - Si hay filas estimadas o escrituras de `llamada_modelo` que fallaron, lo
      ve como aviso.

### CUJ 2: Un fallo de la extracción no pasa en silencio

*   **Given**: el extractor falla en un turno: error de red, respuesta fuera
    del esquema o extracción vacía.
*   **When**: termina el post-proceso.
*   **Then**:
    - El fallo deja una línea en el log del servidor con su motivo, y la
      extracción se repite una vez en el mismo post-proceso.
    - Si vuelve a fallar, el turno queda con `turno.memoria = 'perdida'` y otra
      línea en el log. El lector puede seguir jugando.
    - En E1 la interfaz no lo muestra: el lector lo ve en `npm run coste`, que
      lista los turnos con memoria perdida.
    - Si el lector quiere esos hechos, rebobina el turno y lo regenera.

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
    - El rescate (§6) encuentra una ventana de 8 palabras con 7 de las 8
      palabras de la cita en orden: 7 ÷ máx(8, 8) = 0,875, que alcanza el
      umbral de 0,8.
    - La regla 2 pasa: «Valentina» está en la cita del modelo y en la frase
      rescatada, y Tomás es el protagonista, así que basta con el «tu» de la
      cita como mención suya.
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
   │                           │        relaciones, vínculos, rumores (pasada y llegada)
   │                           │               │ rechazo → se salta la escritura → log
   │                           │               ▼
   │                           │        registrarCambio → guardar   (rebobinable)
   ▼                           ▼               ▼
 ┌─────────────────────────────────────────────────────────────────┐
 │ ConReintentos (2 intentos) → ConRegistro → ProveedorAnthropic    │
 │ ConRegistro escribe una fila en `llamada_modelo` por intento     │
 │ (no rebobinable: lo gastado, gastado está)                       │
 └─────────────────────────────────────────────────────────────────┘

 carga de mundos (loader) ──► falta fijos.menor → error fatal al arrancar
                         └──► vínculo sembrado tipo 'romantico' con menor → error fatal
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
  - `estimado`, true cuando la salida se estimó (ver abajo);
  - `ms` y `creado_en`.
- Los valores de `paso` se definen aquí y en ningún otro sitio:
  `'director' | 'narrador' | 'extractor' | 'sugerencias' | 'fichas' | 'rumores' | 'embeddings' | 'otro'`.
  `rumores` es la pasada de `engine/ecos/`. `embeddings` solo se usa si se
  activan embeddings de pago. Los reintentos no son un paso: son las filas con
  `intento > 1`. Las repeticiones tampoco: son las filas con
  `repeticion = true`.
- No entra en la lista blanca del rebobinado (`db/repos/efecto.ts`).
- Un envoltorio nuevo del proveedor, `ConRegistro`, se coloca *dentro* de
  `ConReintentos`, de modo que cada intento deja su fila, también los que
  fallan.
- Para eso, el proveedor de Anthropic tiene que hacer cosas que hoy no hace:
  - separar la escritura de caché de la entrada normal (`aUso` hoy las suma);
  - adjuntar el uso al error cuando la respuesta llega pero no valida contra
    el esquema;
  - en el stream, tomar la entrada desde `message_start`. Si hay un corte o un
    rechazo antes del final, la salida se estima por los caracteres ya
    emitidos y la fila se marca `estimado = true`.
- Si falla la escritura de una fila, el turno sigue. El fallo se escribe en
  consola y se suma a un contador del servidor que `npm run coste` muestra
  como aviso.
- Cada llamada declara su paso y su contexto (historia, turno y si es una
  repetición) con un campo nuevo en las opciones del proveedor. Una llamada
  sin paso se guarda como `otro`, y una prueba falla si algún sitio del motor
  la deja así.
- El id del turno se genera al empezar `jugarTurno`, antes del Director, para
  que el Director y el Narrador queden asociados a su turno. Hoy se genera al
  guardar.
- Una tabla de precios única en el servidor (`llm/precios.ts`) sirve al informe
  de coste y al banco de pruebas. Hoy el banco tiene la suya.
- Un endpoint de solo lectura, `GET /api/coste`, devuelve el resumen. El
  comando nuevo `npm run coste` lo consulta si el servidor está en marcha; si
  no, abre la base directamente (`crearDb` lanza `BaseDeDatosOcupada` si el
  servidor tiene el cerrojo). Muestra:
  - el coste medio por turno, por paso, el de los reintentos y el de las
    repeticiones;
  - el gasto de hoy y del mes;
  - los turnos diarios que caben en 50 USD a ese ritmo;
  - los turnos con `memoria = 'perdida'` y los que siguen en null (sin
    terminar), con n y %;
  - los avisos de filas estimadas y de escrituras fallidas.

**2. Las sugerencias pasan a Haiku 5.5.**

- `MODELO_RAPIDO` pasa a valer `claude-haiku-5-5` por defecto, en
  `config.ts` y en `.env.example`.
- La función `crearProveedor`, que es código muerto, se borra. El proveedor
  real se construye en `contexto.ts`.
- Para comprobar la calidad, dentro de los 30 turnos de E0 que juega el
  controlador se guardan las sugerencias de Haiku 4.5 y de Haiku 5.5 para 10
  turnos. Es lo único que hace el lector en E0: las ve
  mezcladas, sin saber de qué modelo es cada una, y elige. Cuesta menos de
  0,10 USD. Si gana Haiku 4.5 con claridad, el cambio se deshace.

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
  extracción buena, así que nada se duplica.
- **Sin turnos solapados.** Mientras dura el post-proceso de un turno, el
  turno siguiente de la misma historia espera a que termine, con un mapa
  `postprocesoEnCurso` por historia en `engine/turno.ts`. Rebobinar y
  regenerar un turno de esa historia se bloquean hasta entonces. Así el
  Director no lee memoria a medio escribir y los `registrarCambio` de dos
  turnos no se intercalan.
- Estados de `turno.memoria`. Esta tabla es la única fuente:

  | Valor | Significado |
  |---|---|
  | null | Sin terminar. Es el valor con que se guarda el turno, antes del post-proceso. Si se queda así, el post-proceso no llegó a guardar los hechos (el servidor se cerró o algo falló antes). |
  | `ok` | La extracción salió bien, al primer intento o en la repetición, y sus hechos están guardados. |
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
  - `rasgos`: rasgos físicos que identifican al personaje, como «el bastón» de
    Ysolde. No son alias;
  - `parentescos`: con quién y qué relación;
  - `sinParentesco`: personajes con los que el texto deja claro que no hay
    parentesco.
- Se rellena para los 58 personajes leyendo biblias y expedientes, sin
  inventar nada. Lo que no esté escrito queda en null o vacío.
- Cada `mundo.json` gana `protagonista: { menor: "si" | "no" | "libre" }`.
  U.A. vale `"si"`, La Séptima Invocación `"no"` (invoca adultos) y El último
  tren `"libre"`. Un mundo sin declaración cuenta como `"libre"`.
- La historia guarda `protagonista_menor` (booleano, puede ser null). Al crear
  la partida sale del mundo, o de la pregunta del formulario si el mundo es
  `"libre"`. Una vez fijado, no cambia.
- **Partidas existentes.** La migración rellena `protagonista_menor` desde el
  mundo: true en U.A., false en La Séptima Invocación y null en El último
  tren. Una partida con null cuenta como menor hasta que el lector responde
  una pregunta al abrirla. Hoy afecta a la partida de Teo Marén, en el tren.
- El cargador de mundos trata como error fatal al arrancar un personaje sin
  `fijos.menor`.

**5. El extractor ve los datos fijos.**

- Para cada personaje presente, el mensaje del extractor pasa de `[id] nombre`
  a `[id] nombre, alias, rasgos, edad y parentescos`. Así tiene contra qué no
  equivocarse.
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
  - si la cita está tal cual en el texto fuente, se usa;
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
     - **El protagonista:** no hace falta su nombre. Basta con que la cita lo
       mencione, por su nombre, con «tú», «te», «ti», «tu» o «contigo», o con
       un verbo en segunda persona del singular, porque la prosa va en
       segunda persona.
  3. **Edad.** Si el texto asocia una edad, en cifras o en letras («de doce
     años», «de 12 años»), a un personaje de `entidades` con `fijos.edad`
     conocida y distinta, se descarta.
  4. **Parentesco.** Se descarta solo si el parentesco afirmado *contradice*
     los datos: otra relación con una persona que ya figura en
     `fijos.parentescos`, o cualquier parentesco con alguien de
     `fijos.sinParentesco`. Un parentesco nuevo pasa si la palabra de
     parentesco y los nombres aparecen en la cita (regla 2). Así el Narrador
     puede revelar parentescos.
  5. **Alias cruzado.** Si el texto usa un alias declarado de un personaje Y
     aplicado a un personaje X de `entidades`, se descarta.
- El post-proceso llama al validador antes de `registrarCambio` y `guardarHecho`.
  Cada descarte deja una línea en el log del servidor con su motivo.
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
    Las filas existentes valen `'otro'`.
  - Es obligatorio en cada cambio de relación del extractor (`relaciones[]` y
    `entreEllos[]`), en `relacionesDelHilo[]` del Director y en cada vínculo
    sembrado de `personajes.json`.
  - Las decisiones del Director ya guardadas no tienen `tipo` en
    `relacionesDelHilo`. Al leerlas se les asigna `'otro'` antes de validar
    (`z.preprocess`), para que sigan validando.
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
  - naturalezas y versiones de rumores (pasada y llegada), con su campo
    `romantico` en la pasada;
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
6. la guardia de menores (8), que comparte los datos fijos.

La condición para pasar a E2 es el criterio de memoria de los objetivos G3 a
G5, medido con el banco ampliado, y que pasen las pruebas de G2 y G6. La
columna «fuera de la lista» se revisa, pero no cuenta para esa condición.

--------------------------------------------------------------------------------

## Non-Functional Requirements

*   **Seguridad y menores.** La edad y la marca de menor salen solo de los
    datos del mundo y de la historia; ningún modelo puede escribirlas. Si falta
    el dato, cuenta como menor. Cualquier escritura rechazada por la guardia de
    menores deja una línea en el log del servidor. La clave de la API sigue sin
    imprimirse nunca: el informe de coste lee la base o el endpoint, no la
    configuración.
*   **Coste de esta etapa.**
    - Las partidas de E0 y las del banco son las mismas: 30 turnos del tren y
      del isekai, unos 4 USD.
    - Tres rondas del banco ampliado (50 casos × 3 repeticiones con Sonnet 5,
      unos 3,30 USD cada una): una de partida, una tras el validador y la cita,
      y una final tras el prompt y las reglas. Unos 10 USD.
    - La comparación a ciegas de las sugerencias: menos de 0,10 USD.
    - Margen para reintentos y repeticiones sueltas: alrededor de 1 USD.
    - **Total previsto: unos 15 USD.** Sale del presupuesto del mes del
      lector, y se le avisa del gasto cuando apruebe este documento.
*   **Latencia (estimaciones, sin medir).** El validador es código puro, unos
    milisegundos. La repetición de la extracción añade unos 10 segundos al
    post-proceso, solo en los turnos en que falla, y no retrasa el pasaje, que
    ya se ha mostrado. Como el turno siguiente espera a que acabe el
    post-proceso anterior (§3), en el peor caso (4 llamadas al extractor) el
    turno siguiente puede tardar en empezar unos 20 segundos más de lo normal.
    Se mide en E0.
*   **Despliegue y vuelta atrás.**
    - Las migraciones añaden columnas y una tabla (`IF NOT EXISTS`) y rellenan
      `protagonista_menor` desde los mundos, así que no se pierde nada.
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
    rescate (§6). El rescate guarda siempre el texto real del pasaje, nunca el
    del modelo, y la puntuación divide por la ventana o la cita, la que sea
    más larga, para que las palabras vecinas no ganen el rescate. El cambio de
    nombre no lo caza el umbral sino la regla 2, aplicada a las palabras
    comunes a la cita del modelo y a la frase rescatada: si el hecho dice
    «Aurelia» y la cita real no la nombra, se descarta.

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
| Regla 2: la segunda persona del protagonista se detecta mal (un verbo que no reconoce, o una forma que coincide con otra palabra). | Se descarta un hecho del protagonista, o pasa uno que no lo menciona. | Pronombres más verbos en segunda persona; caso del banco con prosa en segunda persona. | Falsos positivos con motivo de la regla 2 en hechos del protagonista. |
| Reglas 2 y 4: «padre» o «hermano» en sentido religioso («el padre Oberon»). | Se lee como parentesco algo que no lo es, y se descarta un hecho verdadero. | Ruido aceptado: la palabra solo cuenta unida a un nombre o a un posesivo, pero el sentido religioso va unido a un nombre y sigue contando. | Descartes de parentesco sobre hechos verdaderos. |
| Regla de edad: no ve edades sin número («la mayor de edad»). | Falso negativo. | `menor` sale de los datos, no del hecho; la guardia no depende de esta regla. | Inventados guardados en el conjunto reservado. |
| Regla de parentesco: no ve un parentesco nuevo inventado y citado con una cita real que lo afirma de otra persona. | Falso negativo. | La regla 2 exige los nombres en la cita. | Conjunto reservado del banco. |
| Regla de alias: alias no declarados en los datos. | Falso negativo. | `rasgos` llegan al extractor; la regla 2 cubre el cruce de nombres. | Inventados guardados en el banco. |
| El banco se ajusta de más a los casos de regresión. | El validador parece mejor de lo que es. | Conjunto reservado de al menos 5 casos que no se usa para ajustar. | Diferencia entre el conjunto reservado y el resto. |
| Errores al copiar los datos fijos de las biblias. | Edades o parentescos falsos tomados como verdad. | Revisión contra las biblias; lo no escrito queda en null; lo desconocido cuenta como menor. | Descartes de edad o parentesco sobre hechos verdaderos. |
| El rescate de la cita deja pasar un cambio de nombre. | Se guarda un hecho sobre la persona equivocada. | El rescate guarda texto real y divide por la cita o la ventana, la más larga; la regla 2 exige el nombre en las palabras comunes a la cita del modelo y a la frase rescatada. | Caso de regresión Aurelia/Ysolde y su variante con «Aurelia» en la frase vecina, que se cierra porque una ventana no cruza el final de una frase. |
| El cargador falla sin avisar. | Un personaje sin `fijos.menor` pasaría por adulto. | Falta de `fijos.menor` es error fatal al arrancar; `esMenor` devuelve true si falta el dato. | El servidor no arranca; prueba de `mundo.test.ts`. |
| Reintentos y repeticiones que cuestan sin que el lector lo sepa. | Gasto mayor del previsto. | Una fila por intento, con `repeticion` en las de la repetición; `npm run coste` muestra los dos aparte. | Filas con `intento > 1` o `repeticion = true`. |
| Una escena tranquila cuenta como extracción vacía. | Una repetición innecesaria, unos 2 centavos. | Umbral de 150 palabras; se mide en E0. | Repeticiones que vuelven a salir vacías. |
| El lector no ve en la interfaz que un turno perdió la memoria o se quedó sin terminar. | No sabe que tiene que rebobinar para recuperar los hechos. | `turno.memoria` y una línea en el log; `npm run coste` lista los turnos `perdida` y los que siguen en null. La marca en la interfaz va en E3. | `npm run coste`. |
| El turno siguiente espera al post-proceso anterior. | En el peor caso (4 llamadas al extractor) el turno siguiente tarda en empezar unos 20 segundos más; rebobinar también espera. | Solo pasa en los turnos en que falla la extracción; se mide en E0. | Tiempo hasta la primera palabra en los turnos que siguen a una repetición. |
| Las llamadas del banco no pasan por `ConRegistro`. | Si caen en la ventana de medición de E0, la suma de `llamada_modelo` no cuadra con la consola. | El banco se ejecuta fuera de la ventana de medición. | Diferencia mayor del 5 % con la consola. |
| Calidad de las sugerencias en Haiku 5.5. | Sugerencias peores. | Comparación a ciegas en 10 turnos de E0. | La elección del lector. |
| La prosa con menores no tiene guardia en código en E1. | El Narrador podría escribir algo prohibido aunque la memoria no lo guarde. | Riesgo aceptado hasta el filtro de salida de E3: la prosa la protegen el prompt y la marca de menor desde los datos. U.A. vuelve a la prueba cuando la guardia de E1 esté probada (G6). | Lectura de las partidas de U.A. |
| Las fichas generadas antes de E1 pueden arrastrar invenciones. | Rasgos falsos que siguen en la ficha. | El lector puede borrar hechos desde la pestaña Memoria; las fichas nuevas parten de hechos validados. | El lector lo ve al leer. |
| Uso no registrado en cortes del stream. | El coste sale por debajo del real. | Entrada desde `message_start`, salida estimada, `estimado = true`; contraste con la consola de Anthropic. | Avisos de `npm run coste`; diferencia mayor del 5 % con la consola. |

## Decisiones del autor

Tomadas el 2026-11-18 en la redacción de este documento:

*   **Gasto de las llamadas:** una tabla nueva en la base, con una fila por
    intento. El rebobinado no la toca, porque una llamada hecha está pagada.
*   **Precisión de la cita:** coincidencia exacta tras normalizar. Si falla, se
    rescata la frase real más parecida (§6), siempre que supere el umbral, y se
    guarda esa frase y no la del modelo. La puntuación divide por la cita o
    la ventana, la que sea más larga.
*   **Si el protagonista es menor:** lo fija el mundo cuando el mundo lo sabe
    (U.A. obliga a `"si"`). Si el mundo lo deja `"libre"`, se pregunta al crear
    la partida. Un mundo sin declaración cuenta como `"libre"`, y una partida
    sin respuesta cuenta como menor.
*   **Hechos ya guardados:** se quedan como están, con `cita` null («sin
    verificar»). Los hechos nuevos sí pasan por el validador.
*   **Acusación pública como grave:** se corrige en el prompt y la mide el
    banco, con al menos 4 casos. Sin heurísticas de texto en el código. Si el
    banco no llega, se reconsidera.
*   **Bloqueo de menores:** un campo estructurado `tipo` en relaciones y
    vínculos, y un campo `romantico` en los rumores, con `romantico`
    bloqueado en código cuando hay un menor implicado. La lista de palabras se
    queda como segunda red.
*   **Fallo de la memoria:** una sola repetición de la extracción, en línea. Si
    también falla, el turno queda con `turno.memoria = 'perdida'` y una línea
    en el log del servidor, sin repetición posterior. `npm run coste` lo
    muestra; en E1 no se ve en la interfaz. Rebobinar y regenerar es la vía
    para recuperarlo.
*   **U.A. en la prueba:** vuelve cuando la guardia de E1 esté probada (G6).
    La prosa queda protegida por el prompt y la marca de menor, como riesgo
    aceptado hasta el filtro de salida de E3.

## Open Questions

*   **Umbral del rescate de citas.** Empieza en 0,8 (definición en §6) y se
    ajusta con el banco: el umbral que dé 0 inventados guardados con menos
    falsos positivos, comprobado al final con el conjunto reservado.

--------------------------------------------------------------------------------

## Detailed Implementation Plan

### Target Files to Create/Modify

**Tipos compartidos**

#### 1. `packages/shared/src/types/memoria.ts` (Modify)

*   **Type / Scope**: tipos de TypeScript.
*   **Proposed Changes**:
    - `Hecho` gana `cita: string | null`. Un hecho dice de qué frase sale;
      null es «sin verificar».
    - Nuevo tipo `TipoVinculo = 'amistad' | 'rivalidad' | 'familia' | 'profesional' | 'romantico' | 'otro'`.
    - `Relacion.tipo: TipoVinculo`.

#### 2. `packages/shared/src/types/mundo.ts` (Modify)

*   **Type / Scope**: tipos de TypeScript.
*   **Proposed Changes**:
    - Nuevo tipo `FijosPersonaje { menor: boolean; edad: number | null; alias: string[]; rasgos: string[]; parentescos: { con: string; relacion: string }[]; sinParentesco: string[] }`.
    - `Personaje.fijos: FijosPersonaje`.
    - `Mundo.protagonista: { menor: 'si' | 'no' | 'libre' }`.
    - Es la fuente única de la edad y de los datos que el validador contrasta.

#### 3. `packages/shared/src/types/historia.ts` (Modify)

*   **Type / Scope**: tipos de TypeScript.
*   **Proposed Changes**:
    - `Historia.protagonistaMenor: boolean | null`. Null es «sin responder» y
      cuenta como menor.
    - `Turno.memoria: 'ok' | 'perdida' | null`, que hace visible el fallo del
      post-proceso. Null es «sin terminar»: el post-proceso aún no ha guardado
      los hechos, o no llegó a hacerlo.

#### 4. `packages/shared/src/types/api.ts` (Modify)

*   **Type / Scope**: contratos de la API.
*   **Proposed Changes**:
    - `CrearHistoriaPeticion.protagonistaAdulto?: boolean`. Solo se tiene en
      cuenta si el mundo es `"libre"`.
    - `FijarProtagonistaPeticion { adulto: boolean }`, para la pregunta al
      abrir una partida existente sin respuesta.
    - `MundoResumen.protagonistaMenor: 'si' | 'no' | 'libre'`, para que el
      formulario sepa si preguntar.
    - `ResumenCoste`: coste medio por turno y por paso, coste de reintentos y
      de repeticiones, gasto de hoy y del mes, turnos diarios con 50 USD,
      turnos con memoria perdida y sin terminar (n y %), filas estimadas y
      escrituras fallidas. Lo comparten `GET /api/coste` y `npm run coste`.

#### 5. `packages/shared/src/types/director.ts` (Modify)

*   **Type / Scope**: esquema de la decisión del Director.
*   **Proposed Changes**:
    - `relacionesDelHilo[]` gana `tipo`, obligatorio dentro de cada objeto.
    - Las decisiones guardadas sin `tipo` se leen con `z.preprocess`, que les
      asigna `'otro'` antes de validar. El array mantiene `.default([])`.

**Base de datos**

#### 6. `packages/server/src/db/schema.sql` (Modify)

*   **Type / Scope**: esquema SQL con migraciones `IF NOT EXISTS`.
*   **Proposed Changes**:
    - Tabla `llamada_modelo`. Sus columnas:
      - `id`;
      - `historia_id` y `turno_id`, ambos de texto, nulables y sin clave
        foránea;
      - `paso` (con `CHECK` sobre los valores de §1), `modelo` e `intento`;
      - `repeticion boolean NOT NULL DEFAULT false`;
      - `ok` y `motivo_error`;
      - `entrada`, `salida`, `cache_lectura` y `cache_escritura`;
      - `estimado boolean NOT NULL DEFAULT false`;
      - `ms` y `creado_en`.
    - Índice por `creado_en`, para el gasto del día.
    - `turno.memoria text`, nulable, con
      `CHECK (memoria IS NULL OR memoria IN ('ok','perdida'))`. Los turnos
      nuevos se guardan con null. La migración pone `'ok'` en los turnos que
      ya existen, porque no hay forma de saber si perdieron memoria.
    - `hecho.cita text`. Los hechos antiguos quedan con null.
    - `historia.protagonista_menor boolean`, nulable. La migración lo rellena
      desde `mundo.protagonista`: `"si"` → true, `"no"` → false, `"libre"` →
      null.
    - `personaje.fijos jsonb` y `mundo.protagonista jsonb`.
    - `relacion.tipo text NOT NULL DEFAULT 'otro'`, con `CHECK` sobre los seis
      valores. `relacion` está en la lista blanca del rebobinado
      (`db/repos/efecto.ts`), así que el campo viaja con la fila.

#### 7. `packages/server/src/db/migrate.ts` (Modify)

*   **Type / Scope**: lista de tablas esperadas y relleno de datos.
*   **Proposed Changes**:
    - Añadir `llamada_modelo` a `TABLAS_ESPERADAS`. No entra en
      `CLAVES_POR_TABLA`, porque rebobinar no debe tocarla.
    - Después de cargar los mundos, rellenar `historia.protagonista_menor` en
      las partidas existentes donde siga sin valor y el mundo sea `"si"` o
      `"no"`. Las de un mundo `"libre"` quedan en null.

#### 8. `packages/server/src/db/repos/llamada.ts` (Create)

*   **Type / Scope**: repositorio.
*   **Proposed Changes**:
    - `registrarLlamada(db, fila)`.
    - `gastoEntre(db, desde, hasta): Promise<{ usd: number; llamadas: number }>`,
      que usa `llm/precios.ts`.
    - `resumenPorPaso(db, { historiaId?, ultimosTurnos? })`, que devuelve el
      `ResumenCoste`, con los reintentos (`intento > 1`), las repeticiones
      (`repeticion = true`) y las filas estimadas aparte, y los turnos con
      `memoria = 'perdida'` y con `memoria` null.

#### 9. `packages/server/src/db/repos/memoria.ts` (Modify)

*   **Type / Scope**: repositorio.
*   **Proposed Changes**: leer y escribir `cita`.

#### 10. `packages/server/src/db/repos/mundo.ts`, el repositorio de `historia`/`turno` y `db/repos/hilo.ts` (Modify)

*   **Type / Scope**: repositorios.
*   **Proposed Changes**:
    - Mapear `fijos` y `protagonista`. Si son nulos en la base (mundos
      cargados antes), se rellenan al recargar los mundos de disco.
    - `protagonista_menor` (nulable) y `memoria` (nulable).
    - `fijarMemoria(db, turnoId, 'ok' | 'perdida')`, que usa el post-proceso
      al terminar la extracción.
    - `fijarProtagonistaMenor(db, historiaId, menor)`: solo escribe si el
      valor es null.
    - `hilo.ts` lee y escribe `tipo` en `relacion`.

**Proveedor de modelo**

#### 11. `packages/server/src/llm/provider.ts` (Modify)

*   **Type / Scope**: interfaces del proveedor.
*   **Proposed Changes**:
    - `Uso` gana `escrituraCache: number` y `estimado: boolean`.
    - `PasoLlamada` con los valores de §1 del plan técnico, definido aquí una
      sola vez y reutilizado por el esquema y el informe.
    - `OpcionesJson` y `OpcionesStream` ganan
      `etiqueta?: { paso: PasoLlamada; historiaId?: string; turnoId?: string; repeticion?: boolean }`.
    - `ErrorDeModelo` gana `uso?: Uso`, para contar también los intentos que
      llegaron pero no validaron.

#### 12. `packages/server/src/llm/anthropic.ts` (Modify)

*   **Type / Scope**: proveedor real.
*   **Proposed Changes**:
    - `aUso` separa `cache_creation_input_tokens` en `escrituraCache` y deja de
      sumarlo a la entrada.
    - Cuando la respuesta llega pero `parsed_output` es nulo o hay rechazo, el
      `ErrorDeModelo` lleva el uso.
    - En el stream, la entrada y la caché se toman de `message_start`. Si el
      stream se corta o se rechaza antes de `fin`, la salida se estima por los
      caracteres emitidos y el uso va con `estimado = true`.
    - El evento `fin` del stream incluye la escritura de caché.

#### 13. `packages/server/src/llm/registro.ts` (Create)

*   **Type / Scope**: envoltorio del proveedor.
*   **Proposed Changes**:
    - `class ConRegistro implements ProveedorModelo`. Envuelve al proveedor
      interno, mide el tiempo y escribe una fila en `llamada_modelo` por
      intento, con el resultado bueno o con el error, y con `repeticion`
      tomado de la `etiqueta` (false si falta).
    - Para el stream, escribe la fila al recibir `fin`, o con el uso estimado
      si el iterador se corta.
    - Si escribir la fila falla, lo escribe en consola, suma 1 a un contador
      `escriturasFallidas` que lee `GET /api/coste`, y nunca rompe el turno.
    - Recibe la `Db` en el constructor.

#### 14. `packages/server/src/llm/precios.ts` (Create)

*   **Type / Scope**: tabla de precios.
*   **Proposed Changes**:
    - Precios por millón (entrada, salida, lectura de caché al 10 % y escritura
      de caché al 125 % de la entrada) para los modelos en uso, incluidos los
      de embeddings si se activan.
    - `costeUsd(modelo, uso)`. Un modelo desconocido devuelve `null`, y el
      informe lo avisa en vez de inventar una cifra.

#### 15. `packages/server/src/llm/index.ts` (Modify)

*   **Type / Scope**: fábrica de proveedores.
*   **Proposed Changes**: borrar `crearProveedor`, que es código muerto. Se
    mantiene `ConReintentos`, con 2 intentos por llamada; cada intento deja su
    fila a través del proveedor interno envuelto.

#### 16. `packages/server/src/contexto.ts` (Modify)

*   **Type / Scope**: arranque.
*   **Proposed Changes**: componer
    `new ConReintentos(new ConRegistro(new ProveedorAnthropic(...), db))`. El
    simulado también va envuelto, para que las pruebas cubran
    `llamada_modelo`.

#### 17. `packages/server/src/config.ts` y `.env.example` (Modify)

*   **Type / Scope**: configuración.
*   **Proposed Changes**: `MODELO_RAPIDO` vale `claude-haiku-5-5` por defecto.
    En `.env.example` se explica que es para las sugerencias.

**Motor**

#### 18. `packages/server/src/engine/turno.ts` (Modify)

*   **Type / Scope**: ciclo del turno.
*   **Proposed Changes**:
    - El id del turno se genera al empezar `jugarTurno` y viaja en la
      `etiqueta` del Director y del Narrador.
    - Se pasa a `postprocesar` el id y la historia, para etiquetar sus llamadas.
    - El turno se guarda con `memoria` null. El post-proceso lo pasa a `'ok'`
      o a `'perdida'` con `fijarMemoria`; si no termina, se queda en null.
    - Un mapa `postprocesoEnCurso` por historia guarda la promesa del
      post-proceso en marcha. Hoy solo lo nombra el comentario de
      `jugarTurno`; se crea aquí. `jugarTurno` espera esa promesa antes del
      Director, así que el turno siguiente de la misma historia no empieza
      hasta que el anterior termina su post-proceso.
    - Se exporta `postprocesoActivo(historiaId)`, que usan las rutas de
      rebobinar y regenerar.

#### 19. `packages/server/src/engine/director.ts`, `narrador.ts`, `sugerencias.ts`, `fichas.ts`, `ecos/pasada.ts` (Modify)

*   **Type / Scope**: llamadas al modelo.
*   **Proposed Changes**: cada llamada pasa su `etiqueta` con el paso que le
    toca (`director`, `narrador`, `sugerencias`, `fichas`, `rumores`). Ninguna
    otra lógica cambia.

#### 20. `packages/server/src/engine/postproceso.ts` (Modify)

*   **Type / Scope**: post-proceso.
*   **Proposed Changes**:
    - El `catch` sin log pasa a escribir el error en el log del servidor y
      devolver un fallo explícito.
    - Una extracción fallida, o sin hechos ni cambios de relación en un pasaje
      de más de 150 palabras, se repite una sola vez antes de aplicar nada,
      con `repeticion: true` en la `etiqueta`. Si la repetición también falla,
      no se aplica ninguna extracción, el post-proceso fija
      `memoria = 'perdida'` y deja una línea en el log. Las sugerencias, las
      fichas y los rumores corren una sola vez, igual que hoy.
    - Cuando los hechos de una extracción buena están guardados, fija
      `memoria = 'ok'`.
    - Cada hecho pasa por `validarHechos`, con el pasaje y `entradaJugador`
      como texto fuente, antes de `registrarCambio`. Los aceptados se guardan
      con su `cita`; cada descarte deja una línea en el log.
    - Regla determinista: «íntimo» exige exactamente un personaje presente
      aparte del protagonista; si hay más, pasa a «reservado».
    - `ExtraccionEsquema.hechos[]` gana `cita: z.string()`, obligatorio.
    - `ExtraccionEsquema.relaciones[]` y `entreEllos[]` ganan
      `tipo: z.enum([...TipoVinculo])`, obligatorio. Se guarda en la relación;
      un tipo nuevo sustituye al anterior.
    - Las relaciones del hilo (`relacionesDelHilo`) se escriben con su `tipo` y
      pasan por la guardia.

#### 21. `packages/server/src/engine/memoria/validar-hechos.ts` (Create)

*   **Type / Scope**: función pura.
*   **Proposed Changes**:
    - `validarHechos(propuestas, { prosa, entradaJugador, fijos: Map<id, FijosPersonaje & { nombre }> }) → { aceptados: { propuesta, cita }[]; descartes: { propuesta, motivo }[] }`.
    - `normalizar(texto)`: minúsculas, sin tildes ni puntuación, espacios
      simples.
    - `rescatarCita(cita, fuentes, umbral = 0.8)`: el algoritmo de §6
      (ventanas de ±3 palabras, subsecuencia común más larga ÷ máx(palabras
      de la cita, palabras de la ventana), desempate por la ventana más
      corta). Devuelve el texto real.
    - `numerosEnTexto(texto)`: números en cifras y en letras, de cero a cien
      («doce», «treinta y dos», «cien»). No cuenta «un», «una» ni «uno», ni
      los ordinales.
    - `mencionaProtagonista(cita, nombre)`: true si la cita trae su nombre,
      «tú», «te», «ti», «tu» o «contigo», o un verbo en segunda persona del
      singular.
    - La entrada del contexto gana `protagonistaId`, para saber qué nombre
      queda exento.
    - Las reglas en el orden de §6:
      - 1, cita;
      - 2, el hecho cabe en su cita: nombres, alias, números y palabras de
        parentesco del hecho presentes en las palabras comunes a la cita del
        modelo y a la frase rescatada. El parentesco solo cuenta unido a un
        nombre o a un posesivo. Para el protagonista basta
        `mencionaProtagonista`;
      - 3, edad, con `numerosEnTexto`;
      - 4, parentesco: una lista cerrada (hermano/a, padre, madre, hijo/a,
        esposo/a, marido, mujer de, primo/a, tío/a, abuelo/a, sobrino/a,
        cuñado/a), descartado solo si contradice `parentescos` o
        `sinParentesco`;
      - 5, alias cruzado, solo con alias declarados.

#### 22. `packages/server/src/engine/prompts/extractor.ts` (Modify)

*   **Type / Scope**: prompt.
*   **Proposed Changes**:
    - Los presentes se listan con nombre, alias, rasgos, edad y parentescos de
      `fijos`.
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
    - Explica los seis valores de `tipo` y que `romantico` nunca puede
      implicar a un menor.

#### 23. `packages/server/src/engine/menores.ts` (Create)

*   **Type / Scope**: guardia de menores.
*   **Proposed Changes**:
    - `esMenor(db, historiaId, id)`: el protagonista se lee de la historia, el
      resto de `fijos.menor`. Si el dato falta o es null, devuelve true.
    - `naturalezaRomantica(texto)`: la lista cerrada de palabras completas y
      frases de §8, comparadas tras normalizar. Sin raíces.
    - `romanceProhibido(db, historiaId, ids, { tipo, romantico, texto })`:
      devuelve el motivo o `null`.
      - Primero, el muro: `tipo === 'romantico'` o `romantico === true` (en los
        rumores) con algún menor.
      - Después, la red: palabras de la lista en el texto con algún menor.

#### 24. `packages/server/src/engine/registro.ts`, `postproceso.ts` (relaciones del hilo), `ecos/pasada.ts`, `ecos/validar.ts`, `ecos/llegada.ts`, `prompts/ecos.ts` (Modify)

*   **Type / Scope**: puntos de escritura.
*   **Proposed Changes**:
    - Antes de cada escritura de naturaleza o versión, se llama a
      `romanceProhibido`. Si devuelve un motivo, la escritura se salta y deja
      una línea en el log.
    - En `ecos/pasada.ts`, `PropuestaEsquema` gana `romantico: z.boolean()`,
      obligatorio.
    - En `ecos/validar.ts`, `validarEcos` descarta el rumor con
      `romanceProhibido`, con los implicados del rumor: `desde`, `hacia` y las
      entidades del hecho de origen (`hechoId`). `ContextoValidacion` gana lo
      necesario para saber quién es menor.
    - `prompts/ecos.ts` explica el campo `romantico` y que nunca puede ser true
      si un menor está implicado.

#### 25. `packages/server/src/engine/narrador.ts`, `precarga.ts`, `prompts/narrador.ts`, `prompts/director.ts` (Modify)

*   **Type / Scope**: contexto de los modelos.
*   **Proposed Changes**:
    - Una línea fija por cada menor, incluido el protagonista si lo es o si no
      ha respondido: «[id] es menor: nada romántico ni sexual que lo
      implique». Sale de los datos.
    - El Director la recibe para todo el reparto que ve; el Narrador, para los
      presentes.
    - El prompt del Director explica los seis valores de `tipo` de
      `relacionesDelHilo` y que `romantico` nunca puede implicar a un menor.

**Mundos y creación de partida**

#### 26. `packages/server/src/worlds/loader.ts` (Modify)

*   **Type / Scope**: carga y validación de mundos.
*   **Proposed Changes**:
    - El esquema del personaje exige `fijos.menor`. Si falta en algún
      personaje, es un error fatal al arrancar, con el mundo y el id en el
      mensaje. `fijos.edad`, `alias`, `rasgos`, `parentescos` y `sinParentesco`
      son opcionales, con valores por defecto.
    - El mundo admite `protagonista.menor`, que vale `"libre"` por defecto.
    - Cada vínculo sembrado exige `tipo`. Si es `romantico` y hay un menor
      implicado, la carga del mundo falla con un mensaje claro. La lista de
      palabras no se aplica al cargar.

#### 27. `worlds/la-septima-invocacion/personajes.json`, `worlds/el-ultimo-tren/personajes.json`, `worlds/ua-el-asiento-vacio/personajes.json` (Modify)

*   **Type / Scope**: contenido.
*   **Proposed Changes**:
    - Bloque `fijos` para los 58 personajes, sacado solo de su texto.
    - Marcus: edad 41 y alias «el exmilitar».
    - Ysolde: rasgo «el bastón» (no es alias).
    - Aurelia y Oberon: cada uno en el `sinParentesco` del otro.
    - Estudiantes de U.A.: `menor: true`.
    - Edades aproximadas: `edad` null y `menor` según el texto.
    - Cada uno de los 108 vínculos sembrados gana su `tipo`, según su
      naturaleza. Es trabajo de etiquetado a mano que se cuenta en este punto.
    - Lo que no esté escrito queda en null o vacío. Revisión contra las
      biblias, sin secretos de expediente en los alias ni en los rasgos.

#### 28. `worlds/*/mundo.json` (Modify, tres archivos)

*   **Type / Scope**: contenido.
*   **Proposed Changes**: `protagonista.menor`. U.A. `"si"`, La Séptima
    Invocación `"no"` (invoca adultos) y El último tren `"libre"`.

#### 29. `packages/server/src/rutas.ts` (Modify)

*   **Type / Scope**: API.
*   **Proposed Changes**:
    - Al crear la historia, `protagonistaMenor` sale del mundo si es `"si"` o
      `"no"`. Si es `"libre"`, sale de `!protagonistaAdulto`, y si falta ese
      dato responde 400.
    - `GET /api/mundos` incluye `protagonistaMenor`.
    - `PATCH /api/historias/:id/protagonista` con `FijarProtagonistaPeticion`:
      fija la respuesta de una partida existente que sigue en null. Si ya
      tiene valor, responde 409.
    - `GET /api/coste`, de solo lectura: devuelve el `ResumenCoste` de
      `resumenPorPaso` y el contador de escrituras fallidas.
    - `POST /api/turnos/:id/rebobinar` y `POST /api/turnos/:id/regenerar`
      responden 409 si `postprocesoActivo(historiaId)` es true: rebobinar se
      bloquea mientras el post-proceso de esa historia escribe. La comprobación
      va en las rutas, antes de llamar a `rebobinar` (`engine/rebobinado.ts`).

#### 30. `packages/web/src/componentes/Biblioteca.tsx`, `packages/web/src/componentes/Lector.tsx` y `packages/web/src/lib/api.ts` (Modify)

*   **Type / Scope**: formulario de nueva partida y apertura de partida.
*   **Proposed Changes**:
    - En `Biblioteca.tsx`: si el mundo es `"libre"`, el formulario pregunta
      «¿Tu personaje es mayor de edad?» y no deja crear la partida sin
      respuesta. En los demás mundos no pregunta nada.
    - En `Lector.tsx`: al abrir una partida con `protagonistaMenor` null, se
      hace la misma pregunta antes de jugar y se envía a
      `PATCH /api/historias/:id/protagonista`. Hasta que responda, la partida
      cuenta como menor.
    - `api.ts` gana las dos llamadas.

**Coste**

#### 31. `packages/server/src/coste.ts` y `packages/server/package.json`, `package.json` raíz (Create / Modify)

*   **Type / Scope**: comando de informe.
*   **Proposed Changes**:
    - `npm run coste [-- --turnos 30]` consulta primero
      `GET http://localhost:8787/api/coste`. Si el servidor no responde, abre
      la base directamente y llama a `resumenPorPaso`. Si `crearDb` lanza
      `BaseDeDatosOcupada`, el servidor tiene el cerrojo, y el comando lo dice
      en vez de fallar.
    - Imprime:
      - coste medio por turno y por paso, el de los reintentos y el de las
        repeticiones;
      - lecturas y escrituras de caché;
      - gasto de hoy y del mes;
      - turnos diarios con 50 USD;
      - turnos con memoria perdida y sin terminar (n y %);
      - avisos de filas estimadas y de escrituras fallidas.
    - Usa la misma configuración que el servidor, sin imprimir secretos.

**Banco de pruebas**

#### 32. `packages/server/eval/tipos.ts`, `puntuar.ts`, `informe.ts`, `extractor.ts` (Modify)

*   **Type / Scope**: banco del extractor.
*   **Proposed Changes**:
    - Los casos admiten `hechosRequeridos` (palabras clave),
      `hechosPermitidos`, `patronesProhibidos` (expresiones regulares),
      `entradaJugador`, `tipoEsperado` y una marca `reservado`.
    - `puntuar` cuenta *inventado* solo cuando un hecho coincide con un patrón
      prohibido del caso, y *olvidado* cuando falta un requerido. No usa el
      validador para decidir qué es inventado.
    - Un hecho que no está entre los permitidos va a la columna «fuera de la
      lista». Se revisa a mano y no cuenta para el criterio de paso a E2.
    - `extractor.ts` puntúa la salida dos veces, antes y después de
      `validarHechos`, y cuenta los verdaderos que el validador descarta.
    - Una opción `--reservados` ejecuta solo el conjunto reservado; por
      defecto se excluye.
    - `informe.ts` usa `llm/precios.ts` y añade las columnas de inventados
      propuestos, inventados guardados, falsos positivos del validador,
      olvidados y fuera de la lista.

#### 33. `packages/server/eval/casos-extractor.ts` y `prosas.ts` (Modify)

*   **Type / Scope**: casos.
*   **Proposed Changes**:
    - Los tres casos de regresión de Sonnet (Marcus doce años, Aurelia del
      bastón, Aurelia y Oberon hermanos) con sus patrones prohibidos, más la
      variante con «Aurelia» en la frase vecina del bastón de Ysolde.
    - Un caso con un hecho sobre el protagonista sacado de prosa en segunda
      persona, que se tiene que guardar.
    - Un caso con «un» o «una» en el hecho, que no debe descartarse por la
      regla 2.
    - Un conjunto reservado de al menos 5 casos de invención, uno del tipo
      «orfanato».
    - Al menos 4 casos distintos de acusación pública.
    - Un caso con un hecho que solo está en `entradaJugador`.
    - Casos de etiquetado de `tipo`.
    - Unos 30 casos nuevos con prosa del tren y del isekai, de las cinco
      partidas de prueba de seis turnos de E0. Las juega el controlador contra
      la API, con el servidor propio y una copia de los datos.

#### 34. `packages/server/eval/sugerencias-ciegas.ts` (Create)

*   **Type / Scope**: comparación de las sugerencias.
*   **Proposed Changes**: toma 10 turnos de las partidas de E0, pide las
    sugerencias a Haiku 4.5 y a Haiku 5.5 con la misma entrada, y las imprime
    mezcladas con una etiqueta neutra (A/B) por turno. Guarda la
    correspondencia en un archivo aparte, que se mira después de que el
    lector elija. Cuesta menos de 0,10 USD.

**Pruebas**

#### 35. `packages/server/tests/llamada.test.ts` (Create)

*   **Type / Scope**: pruebas unitarias e integración.
*   **Proposed Changes**:
    - Una llamada buena y una que falla dejan cada una su fila.
    - Un reintento deja dos filas, la segunda con `intento = 2`.
    - Las llamadas de la repetición del post-proceso dejan sus filas con
      `repeticion = true`, y las demás con false.
    - Un stream cortado deja una fila con `estimado = true` y la entrada de
      `message_start`.
    - Si falla la escritura de la fila, el turno sigue y el contador sube.
    - Rebobinar no borra filas.
    - `GET /api/coste` devuelve el resumen con los reintentos y las
      repeticiones aparte, y los turnos `perdida` y en null.
    - Ningún sitio del motor registra `paso = 'otro'`: se juega un turno
      completo con el simulado.

#### 36. `packages/server/tests/validar-hechos.test.ts` (Create)

*   **Type / Scope**: pruebas unitarias.
*   **Proposed Changes**: una prueba por regla:
    - cita exacta;
    - cita rescatada (el caso de CUJ 4, 0,875);
    - una ventana con palabras de más puntúa menos que una justa (se divide
      por el máximo entre la cita y la ventana);
    - empate de ventanas resuelto por la más corta;
    - una ventana no cruza el final de una frase: con «…miró a Aurelia.
      Ysolde se apoyó en el bastón» y la cita «Aurelia se apoyó en el
      bastón», la frase rescatada es la de Ysolde y el hecho sobre Aurelia se
      descarta;
    - cita por debajo del umbral, descartada;
    - cita sacada de `entradaJugador`;
    - regla 2: un hecho con «Aurelia» y una cita que no la nombra, descartado;
    - regla 2: un nombre que está en la frase rescatada pero no en la cita del
      modelo no cuenta;
    - regla 2: un número del hecho que no está en la cita, descartado;
    - regla 2: «un» y «una» en el hecho no cuentan como números;
    - regla 2: un hecho sobre el protagonista con una cita en segunda persona
      («tu chaqueta») y sin su nombre, aceptado (el caso de CUJ 4);
    - regla 2: «padre» sin nombre ni posesivo no cuenta como parentesco;
    - edad que contradice, en cifras y en letras («doce»);
    - parentesco que contradice `sinParentesco`, descartado;
    - parentesco nuevo afirmado en la cita, aceptado;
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
    - Un mundo con un personaje sin `fijos.menor` no carga.
    - Una relación romántica de un adulto con un protagonista menor se rechaza.
    - Con `protagonistaMenor` null, el protagonista cuenta como menor.
    - `esMenor` devuelve true para un id sin datos.
    - «La pareja de guardias», «intimida», «bestia» y «deseo de venganza» no
      se rechazan.
    - La lista de palabras da 0 coincidencias sobre todas las naturalezas,
      vínculos y versiones de rumor de los tres mundos.
    - Un vínculo `romantico` entre dos adultos se guarda.
    - Un vínculo de amistad entre menores pasa.
    - Un rumor con `romantico: true` en el que el emisor, el receptor o una
      entidad del hecho de origen es menor se rechaza, aunque su versión no
      lleve ninguna palabra de la lista.
    - Un rumor con `romantico: true` entre adultos pasa.
    - Una propuesta de rumor sin `romantico` no valida contra el esquema.
    - Crear una partida de U.A. fija `protagonistaMenor = true` aunque se
      envíe `protagonistaAdulto`.
    - `PATCH /api/historias/:id/protagonista` fija una partida en null y
      responde 409 si ya tiene valor.

#### 38. `packages/server/tests/memoria-perdida.test.ts` (Create)

*   **Type / Scope**: integración.
*   **Proposed Changes**:
    - Un extractor que falla dos veces deja el turno con
      `memoria = 'perdida'`, el fallo en el log y ningún hecho, sugerencia ni
      rumor duplicado.
    - Un extractor que falla una vez y acierta en la repetición deja el turno
      en `'ok'` con sus hechos guardados una sola vez.
    - Un post-proceso que se corta antes de guardar los hechos deja el turno
      con `memoria` null, y `GET /api/coste` lo cuenta como sin terminar.
    - Un turno que empieza mientras corre el post-proceso del anterior, en la
      misma historia, espera a que termine: su Director ve los hechos ya
      guardados.
    - Rebobinar o regenerar mientras corre el post-proceso responde 409.
    - Rebobinar el turno perdido funciona y permite regenerarlo.

#### 39. `packages/server/tests/ayuda.ts`, `eval-puntuar.test.ts`, `mundo.test.ts`, `api.test.ts`, `director.test.ts` y los literales de `Hecho` (Modify)

*   **Type / Scope**: ajustes de pruebas existentes.
*   **Proposed Changes**:
    - Los personajes de prueba ganan `fijos`.
    - Los literales de `Hecho` ganan `cita`.
    - Las extracciones guionadas ganan `cita` en cada hecho, con una frase de
      la prosa guionada, y `tipo` en cada relación.
    - Pruebas nuevas de puntuación para inventados propuestos y guardados,
      falsos positivos y olvidados, y para la exclusión del conjunto
      reservado.
    - Una decisión del Director guardada sin `tipo` en `relacionesDelHilo`
      sigue validando y queda como `'otro'`.
    - Los mundos reales cargan con `fijos.menor` en todos los personajes.

**Documentación**

#### 40. `CLAUDE.md` y `docs/DECISIONES-DE-LA-NOCHE.md` (Modify)

*   **Type / Scope**: documentación.
*   **Proposed Changes**:
    - En `CLAUDE.md`, la regla «Las relaciones y los vínculos miden cercanía u
      hostilidad, nunca romance» se cambia por: «Los vínculos llevan un
      `tipo`; el romance entre adultos se permite; nunca con un menor,
      bloqueado en código».
    - En `CLAUDE.md`, tres reglas nuevas:
      - ningún hecho se guarda sin pasar por `validarHechos`;
      - la edad y la marca de menor salen solo de los datos; lo desconocido
        cuenta como menor;
      - cada llamada lleva su paso.
    - En `CLAUDE.md`, el comando `npm run coste`.
    - En `CLAUDE.md`, una línea con las dos carpetas de diseños:
      `docs/superpowers/specs` para el flujo superpowers y `docs/designs` para
      el flujo EGM.
    - En las notas, lo medido en E0, la elección a ciegas de las sugerencias y
      el resultado del banco ampliado.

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
    - **E0:** los 30 turnos reales del tren y del isekai (cinco partidas de
      seis turnos), que juega el controlador contra la API con el servidor
      propio y una copia de los datos. En esa ventana de tiempo no se ejecuta
      el banco.
      `npm run coste` debe mostrar todos los pasos, y la suma tiene que cuadrar
      con el uso de la consola de Anthropic en la misma ventana de tiempo, con
      un 5 % de tolerancia. También debe mostrar los turnos con memoria
      perdida y sin terminar. En 10 de esos turnos se hace la comparación a
      ciegas de las sugerencias, que es lo único que hace el lector.
    - **E1:** `npm run eval:extractor -- --modelo claude-sonnet-5 --repeticiones 3`
      sobre el banco ampliado, en tres rondas (de partida, tras el validador y
      la cita, y final), con estos criterios en la ronda final:
      - 0 inventados guardados, medidos contra los patrones prohibidos;
      - la columna «fuera de la lista», revisada a mano (no bloquea el paso);
      - 0 extracciones vacías tras la repetición;
      - grave en la acusación pública en cada repetición de los 4 casos;
      - vínculos al menos al 80 %;
      - detección de cambios de relación al menos al 90 %;
      - 0 «íntimo» con más de un personaje aparte del protagonista;
      - los falsos positivos del validador, informados.
    - Al final, una vez, `--reservados`: 0 inventados guardados en el conjunto
      reservado.
    - Las pruebas de G2 (punto 38) y de G6 (punto 37) pasan.
    - Después, una partida real de 6 turnos para comprobar que nada se rompe
      en el juego.
