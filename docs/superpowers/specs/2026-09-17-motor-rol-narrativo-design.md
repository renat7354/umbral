# Motor de rol narrativo personal — Diseño

**Fecha:** 2026-09-17
**Estado:** aprobado, pendiente de plan de implementación

---

## 1. Objetivo

Una aplicación personal de rol narrativo, usable en PC y móvil, que produzca la
experiencia de leer una novela en la que participas. Tres cualidades la definen,
y las tres son la respuesta a defectos concretos observados en Character.ai:

1. **No olvida.** Los detalles de la historia siguen disponibles y precisos tras
   meses de uso.
2. **El elenco entero vive.** Todos los personajes del mundo pueden aparecer, no
   solo los cuatro de siempre, y lo hacen por motivos del mundo y no por turno
   rotatorio.
3. **El mundo avanza solo.** Las tramas progresan fuera de escena; los personajes
   cambian por lo que les ocurre.

Usuario único (el autor del proyecto). No es un producto para terceros.

## 2. Decisiones tomadas

| Decisión | Elección | Motivo |
|---|---|---|
| Motor de IA | Una sola API potente (Claude) para toda la generación | Máxima calidad de prosa y coherencia; caché de prompts para contener el coste |
| Clasificación | Adulto narrativo, sin sexo explícito | Registro de novela adulta seria; compatible con las políticas del proveedor |
| Plataforma | Web app propia + PWA instalable | Un solo código; la partida vive en el servidor, así que la sincronización PC↔móvil es gratis |
| Formato de salida | Segunda persona | El registro más inmersivo; ancla al lector dentro de la escena |
| Mundo vivo | Avance fuera de escena en tiempo narrativo | Mundo vivo sin penalizar las ausencias del jugador |
| Contenido inicial | 2-3 mundos profundos | Valida memoria y elenco antes de producir en masa |
| Imágenes | Retratos fijos + ilustrar bajo demanda (con modo automático opcional) | Coherencia visual de los rostros y control del gasto |
| Motor de turnos | Director + Narrador (dos pasadas) | Convierte memoria y casting en decisiones explícitas, afinables y depurables |

## 3. No-objetivos

- Multiusuario, cuentas, compartir historias o cualquier función social.
- Voz, audio o vídeo.
- Aplicaciones nativas de tienda (Android/iOS).
- Compatibilidad con proveedores de IA locales o sin filtro.
- Contenido sexual explícito.

## 4. Arquitectura y stack

- **Frontend:** React + TypeScript (Vite), PWA instalable.
- **Backend:** Node + TypeScript.
- **Base de datos:** PostgreSQL con la extensión **pgvector** (necesaria para la
  búsqueda semántica de memoria).
- **Repositorio único**, con los tipos compartidos entre cliente y servidor.
- **Autenticación:** contraseña única y cookie de sesión. Sin OAuth ni registro.
- **Hospedaje:** Fly.io para la aplicación, Neon para Postgres (pgvector incluido
  y nivel gratuito suficiente para un usuario).

### Proveedores de modelo

- **Generación (Director y Narrador):** Claude, por calidad de prosa y por su
  caché de prompts, que es la palanca principal de coste en este diseño. Se accede
  a través de un **adaptador delgado**, de forma que cambiar de proveedor sea
  cuestión de una implementación nueva y no de tocar el motor.
- **Embeddings:** los necesita pgvector para la búsqueda semántica de hechos, y
  Anthropic **no ofrece API de embeddings**. Requieren por tanto un segundo
  proveedor, pequeño y barato (Voyage u OpenAI: céntimos al mes a esta escala).
  No contradice la decisión de "una sola API potente" —la generación sigue yendo
  entera por un único proveedor—, pero conviene tenerlo presente: son dos claves,
  no una.
- **Imágenes (fase 4):** proveedor por decidir al llegar a esa fase, evaluando
  calidad de estilo anime y soporte de referencia visual. No condiciona nada de
  las fases 1 a 3.

### Regla de coste

El contenido estable de cada turno —biblia del mundo, reglas del motor, reseñas
del elenco— se envía en un bloque cacheado. Solo lo variable (los últimos turnos,
las memorias seleccionadas, los expedientes de quien actúa) se paga entero.

## 5. Modelo de datos

### 5.1 Personaje — ficha en dos niveles

La decisión con más consecuencias del diseño.

| Nivel | Contenido | Presencia en el contexto |
|---|---|---|
| **Reseña** | Una línea (~20 palabras) | **Siempre, la de todos** |
| **Expediente** | 500-1000 palabras: voz, personalidad, historia, relaciones, objetivos, secretos | Solo quien entra en escena |

Sesenta reseñas son ~1.200 palabras: caben siempre. La consecuencia es que **el
Director nunca es ciego a nadie**; cuando decide el reparto tiene delante el
elenco completo. El expediente pesado se carga solo para quien va a actuar.

Además de la ficha, cada personaje lleva:

- **Estado vivo:** dónde está, qué sabe, qué le ha pasado, cómo va su relación
  con el jugador. *La ficha es quién es; el estado es en quién se ha convertido.*
- **Situación:** `dormido` | `despierto` | `retirado`.
- **Última aparición:** para que el Director sepa quién lleva tiempo fuera.

### 5.2 Resto de entidades

- **Mundo** — biblia: premisa, tono, geografía, facciones, reglas, estilo visual.
  Contenido estable → bloque cacheado.
- **Historia** — la partida: personaje del jugador, escena actual, reloj narrativo.
- **Turno** — entrada del jugador, **JSON de decisión del Director**, prosa del
  Narrador, imágenes asociadas. Guardar la decisión del Director es lo que permite
  depurar el motor y rebobinar con exactitud.
- **Hecho (memoria)** — unidad atómica extraída del texto original, con vector,
  importancia, entidades referidas, **testigos** y enlace al turno de origen.
- **Hilo** — trama abierta: participantes, estado, siguiente paso previsto, urgencia.
- **Relación** — vínculo entre dos personajes (o con el jugador): naturaleza,
  intensidad, historia reciente.

## 6. Evolución de personaje

**Antipatrón descartado:** dejar que el modelo reescriba la ficha periódicamente.
Cada reescritura es una fotocopia de una fotocopia; a las cincuenta escenas el
personaje no ha evolucionado, se ha borrado.

**Diseño: la ficha original nunca se toca y encima se acumula historial.**

- **Quién era** — expediente original, inmutable. La referencia contra la que se
  mide todo cambio.
- **Qué le ha pasado** — registro que solo crece. Cada entrada anota el suceso, el
  efecto interno y el rasgo tocado.
- **Quién es ahora** — derivado de los dos anteriores. Lo que recibe el Narrador
  es **prosa**, nunca números.

Internamente cada personaje lleva unos pocos rasgos con valor numérico, como
instrumento de medida del cambio y de su causa. Ese valor es fontanería: **no
aparece en pantalla ni llega al Narrador**. El jugador no juega a un RPG con
estadísticas y el motor no debe escribir como si las tuviera.

### Dos salvaguardas

1. **Lo formativo es raro.** Un suceso solo mueve un rasgo si el Director lo marca
   explícitamente como formativo. La mayoría de las escenas no cambian a nadie.
2. **Grieta antes que cambio.** Un solo suceso no consolida nada: abre una grieta.
   El personaje duda, se contradice, vacila — que es lo que hace un personaje real
   en mitad de su arco. El cambio se asienta solo si algo posterior lo refuerza; si
   nada lo refuerza, la grieta puede cerrarse y el personaje recae, que también es
   una historia honesta.

Un personaje puede volver a escena cambiado por algo ocurrido fuera de cámara.

**Superficie visible:** la ficha de cada personaje muestra su recorrido — quién
era, qué lo marcó, en quién se ha convertido.

## 7. Motor de turnos

### 7.1 Anatomía de un turno

1. **Pre-carga (código, sin IA).** Se monta la entrada del Director: reseñas del
   elenco completo, estado de escena, hilos abiertos, últimos turnos en literal y
   una búsqueda **deliberadamente generosa** de memorias candidatas. Filtrar es
   trabajo del Director, no del buscador.
2. **Pasada del Director** → decisión estructurada (JSON): quién está en escena,
   quién entra o sale y con qué motivo diegético, qué memorias importan de verdad
   ahora, qué hilo avanza, qué compás tiene la escena, si algo resulta formativo
   para alguien, si hace falta un personaje que no existe.
3. **Pasada del Narrador** (streaming). Recibe el paquete curado más los
   expedientes completos solo de quien actúa. Escribe en segunda persona.
4. **Post-proceso asíncrono**, ya con el texto en pantalla: extraer hechos,
   actualizar estados, anotar lo formativo, mover hilos. **Nunca hace esperar al
   jugador.**

### 7.2 Regla de narración en segunda persona

El narrador describe lo que el jugador percibe y lo que ocurre a su alrededor,
pero **nunca decide por él lo que hace, siente o dice**. Va escrito en las reglas
del motor.

- Correcto: *"El frío del pasillo se te mete en los huesos."*
- Prohibido: *"Decides confiar en ella."*

### 7.3 Casting

El Director ve, de cada personaje: tiempo sin aparecer, ubicación, vínculos con
quien está en escena, e hilos propios que tiran de él. Tres reglas en sus
instrucciones:

- **Nadie entra sin un motivo del mundo.** Si Kaede aparece en la azotea es porque
  el club de kendo entrena arriba los martes. En cuanto se nota el turno rotatorio,
  se acabó la ilusión.
- **La ausencia acumula presión, pero no la garantiza.** Llevar diez escenas fuera
  sube la prioridad; no fuerza la entrada. Forzarla es exactamente lo que deja ver
  el algoritmo por debajo.
- **La escena tiene un tamaño.** El Director elige cuánta gente pide el compás y
  protege las escenas íntimas de la tentación de llenarlas.

### 7.4 Elenco dormido

Un personaje dormido tiene reseña pero no expediente: existe y el Director lo ve,
pero no ha costado escribirlo. La primera vez que entra en escena, el sistema le
genera el expediente completo en ese momento a partir de su reseña, la biblia del
mundo y lo que la narración ya haya dicho de él de pasada. Queda despierto de
forma permanente.

Esto es lo que hace viable un elenco de doscientos personajes: doscientas reseñas
son baratas, doscientos expedientes no, y nunca se necesitan todos.

### 7.5 Personajes nuevos

Cuando el Director detecta un papel vacante, lo marca y el sistema crea al
personaje encajado en la biblia del mundo.

**Regla obligatoria: antes de inventar, buscar en el elenco.** Casi siempre hay
alguien dormido que puede ocupar el hueco, y usarlo hace el mundo más cohesionado.
Inventar sin mirar primero es cómo un mundo se llena de figurantes sin significado.

### 7.6 Hilos

Cada hilo tiene un siguiente paso previsto y una urgencia que crece sola. El
Director avanza uno o dos por turno, **casi siempre fuera de cámara**: un rumor,
una consecuencia visible, alguien que vuelve distinto. Que el mundo se mueva no
significa que se le cuente todo al jugador.

## 8. Memoria

**Antipatrón descartado:** resumir la conversación y luego resumir el resumen.
Cada pasada es una fotocopia de una fotocopia y los detalles concretos mueren por
compresión sucesiva. La app no "olvida": tritura su propia memoria.

**Diseño: extraer una sola vez del texto original y conservar.**

### 8.1 Cuatro capas

- **Últimos turnos en literal.** La escena en curso jamás se resume.
- **Resúmenes de escena**, al cerrarse cada escena. **El literal no se borra**: se
  archiva y queda consultable.
- **Hechos.** Unidades atómicas con vector, importancia, entidades referidas,
  testigos y enlace al turno de origen.
- **Estado consolidado.** No es memoria de sucesos sino su resultado acumulado:
  quién está dónde, cómo va cada relación, qué sabe cada cual. Barato, siempre
  presente, siempre al día.

Un hecho se extrae del original una vez y **no vuelve a comprimirse nunca**: a un
año de juego sigue siendo tan preciso como el día que se escribió.

### 8.2 Consolidar no es comprimir

Un proceso de fondo repasa los hechos periódicamente: fusiona duplicados, resuelve
contradicciones dando la razón a lo más reciente **pero marcando lo viejo como
superado en lugar de borrarlo**, y ajusta la importancia según lo que la historia
haya demostrado. **Nada se borra por antigüedad.**

### 8.3 Recuperación

El Director recibe candidatos de cuatro fuentes simultáneas: búsqueda semántica,
todo lo referido a quien está en escena, lo reciente y lo importante.

Por encima de todas ellas, una lista de **hechos anclados** entra siempre sin
pasar por ninguna búsqueda: revelaciones capitales, promesas hechas, muertes, lo
que define la historia. Estos no dependen de que una búsqueda tenga suerte.

### 8.4 Testigos

Cada hecho registra **quién lo presenció**. Un personaje no sabe lo que ocurrió en
una escena donde no estaba, por mucho que el motor lo tenga en memoria. **La
memoria del mundo y lo que cada personaje sabe son cosas distintas.**

### 8.5 Control del autor

Pantalla de memoria: buscar, anclar un hecho a mano, corregir una extracción
errónea, borrar una consecuencia no deseada. Ningún sistema automático acierta
siempre y el autor de la historia es el jugador.

## 9. Rebobinado

La historia es un **árbol**, no una lista. Rebobinar no borra: abre una rama nueva
y lo descartado queda guardado.

- **"Otra vez"** — otra versión del mismo turno, hojeable entre variantes.
- **"Volver atrás"** — retroceder varios turnos.
- **"Así no"** — retroceder **dando una nota al Director** ("Kaede no haría eso",
  "menos acción y más tensión", "esta escena debería ser solo entre nosotros dos").
  No es volver a tirar el dado a ciegas: es dirigir. Sale casi gratis porque el
  Director ya trabaja con instrucciones estructuradas.

**Requisito crítico:** rebobinar debe deshacer también lo que el turno escribió en
la memoria — hechos extraídos, estados cambiados, hilos movidos. Si solo se borra
el texto, la partida arrastra consecuencias de algo que ya no ocurrió, y es un
fallo que la envenena sin dejar rastro visible. Como cada turno registra
exactamente qué tocó, deshacerlo es **exacto y no aproximado**.

## 10. Imágenes

- **Retrato definitivo** generado una sola vez al despertar a un personaje. De él
  se extrae un **ancla visual**: una descripción física fijada por escrito.
- Esa ancla se reinyecta en cada ilustración posterior donde el personaje aparezca.
  **Es todo el truco de que los rostros no cambien entre escenas.**
- Cada mundo lleva su **estilo visual**, para que el álbum de la partida se vea de
  una pieza.
- Botón **"ilustrar"** en cada turno. Interruptor en ajustes para **modo
  automático** (el motor ilustra los momentos clave por su cuenta).
- Las imágenes quedan pegadas a su turno: la historia acaba siendo un libro
  ilustrado hojeable.

## 11. Interfaz

**Principio rector: esto es un lector, no un chat.** Tipografía de libro, ancho de
línea cómodo, tema claro y oscuro.

- **PC:** novela al centro, panel lateral plegable con quién está en escena, hilos
  abiertos y memoria.
- **Móvil:** una sola columna; el panel pasa a pestañas inferiores; caja de
  escritura fija abajo.
- **Acciones por turno:** rebobinar, ilustrar, y **"ver qué decidió el Director"**,
  que muestra el porqué de la escena — la mejor herramienta para afinar el motor.
- **Portada:** biblioteca de mundos.
- **Ficha de personaje:** con su arco dibujado.

## 12. Estrategia de verificación

Requisito explícito del autor: **cada fase termina comprobada y usable en las dos
pantallas.** Ninguna fase se da por cerrada con un "debería funcionar".

### Definición de "terminado" (aplica a todas las fases)

1. Pruebas automáticas en verde, ejecutadas y con la salida a la vista.
2. **Recorrido manual real en PC** (navegador de escritorio, 1920px).
3. **Recorrido manual real en móvil** (viewport de 375px como mínimo; PWA
   instalada a partir de la fase 3).
4. Sin errores en la consola del navegador ni en el registro del servidor.
5. Coste medido por turno, anotado y comparado con el de la fase anterior.

### Qué se prueba en cada capa

- **Director** — pruebas con estado fijo: dado un elenco y una escena, ¿su decisión
  es razonable? Se verifica contra casos preparados (un personaje ausente diez
  escenas debe ganar prioridad; un personaje muerto nunca entra; un personaje sin
  motivo para estar allí no entra).
- **Memoria** — la prueba decisiva: se reproduce una partida larga sintética y se
  comprueba que hechos plantados al principio siguen recuperándose al final. Es la
  prueba que valida el objetivo número uno del proyecto.
- **Rebobinado** — invariante comprobable: rebobinar un turno y volver a
  reproducirlo debe dejar la base de datos en un estado equivalente al anterior.
- **Testigos** — un personaje no puede referirse a un hecho que no presenció.
- **Interfaz** — recorridos automatizados en navegador a dos anchos (móvil y
  escritorio) sobre las pantallas principales.

## 13. Fases

Cada fase termina en algo usable.

### Fase 1 — El motor desnudo

Un mundo pequeño hecho a mano (~12 personajes) como banco de pruebas, el ciclo
Director + Narrador completo, la memoria de cuatro capas, el rebobinado. Interfaz
mínima pero ya legible en móvil y PC. Sin imágenes.

**Pregunta que decide todo:** ¿la prosa es buena y la memoria aguanta? Si la
respuesta es no, lo demás da igual — y más vale saberlo con doce personajes que
con doscientos.

**Criterio de aceptación:** partida de 50+ turnos donde hechos establecidos en el
turno 5 siguen recuperándose correctamente en el turno 50, verificada en ambas
pantallas.

### Fase 2 — El elenco vivo

Personajes dormidos y su despertar, evolución de personaje (grieta y
consolidación), hilos que avanzan fuera de escena, memoria por testigos.

**Criterio de aceptación:** en una partida larga aparecen en escena personajes que
no estaban entre los iniciales, siempre con motivo diegético; al menos un personaje
muestra un arco visible en su ficha.

### Fase 3 — La app de verdad

Interfaz cuidada, PWA instalable, biblioteca de mundos, fichas de personaje,
pantalla de memoria.

**Criterio de aceptación:** instalada como app en el móvil y usada como tal;
continuidad real de sesión entre PC y móvil.

### Fase 4 — Imágenes

Retratos, anclas visuales, ilustración de escena bajo demanda, modo automático.

**Criterio de aceptación:** el mismo personaje es reconocible en tres
ilustraciones de escenas distintas.

### Fase 5 — Los mundos

Generador de mundos a partir de una premisa (biblia, elenco, tramas iniciales), y
producción con él de los dos o tres mundos definitivos: la franquicia elegida y
los originales.

**Criterio de aceptación:** un mundo generado desde un tropo es jugable y
coherente sin retoques manuales mayores.

## 14. Riesgos

| Riesgo | Mitigación |
|---|---|
| El coste por turno se dispara con mundos grandes | Se mide desde la fase 1 y se compara en cada fase; caché agresiva del bloque estable; el Director es la palanca para recortar contexto |
| La doble pasada añade latencia perceptible | Streaming del Narrador; post-proceso asíncrono tras mostrar el texto |
| El Director toma decisiones de casting pobres | Su JSON queda guardado y visible desde la interfaz; se afina con casos de prueba preparados |
| La extracción de hechos genera ruido o duplicados | Consolidación de fondo; control manual del autor sobre la memoria |
| Producir mundos a mano resulta insostenible | El generador de la fase 5; el elenco dormido abarata el elenco amplio |
| La evolución de personaje produce veletas | Lo formativo es raro por diseño; regla de grieta antes que consolidación |
