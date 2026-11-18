# Umbral, siguiente etapa: memoria fiel, coste y versión congelada

**Autor:** Sergio Moreno
**Fecha:** 2026-11-18
**Fuente:** revisión en modo BRAINSTORM con siete revisores que solo tenían `docs/brainstorm/contexto-umbral.md` y lectura del código.

| Revisor | Estado |
| --- | --- |
| egm-design | completado |
| egm-codebase-details (con cálculo de coste) | completado |
| egm-zoom-out | completado |
| egm-comprehension | completado |
| egm-implementation-readiness | completado |
| egm-structural | completado |
| egm-inventive-catalyst | completado |

---

## Overview

Umbral es una novela interactiva en español para un solo lector. Se lee sobre todo en el móvil, entre 1 y 2 horas al día, con un tope de 50 USD al mes. El lector prefiere jugar menos turnos antes que leer peor prosa. Para él, «sólido» significa que la app no olvida ni inventa recuerdos y que los personajes y la historia cambian de forma visible. El romance entre adultos está permitido, con un ritmo que depende del peso emocional, y nunca con menores.

La etapa que se propone tiene tres prioridades:
1. memoria fiel;
2. bajar el coste sin tocar la prosa;
3. una versión congelada durante una semana de prueba real.

**Conclusión de la revisión:** el orden es correcto, pero tal como está escrito el plan no se puede cumplir. Hay cuatro motivos:
- El presupuesto no da para la cantidad de juego que se describe.
- Hoy la memoria guarda lo que el modelo escriba, sin ninguna comprobación.
- El límite con menores depende solo del texto de los prompts.
- «Congelada» no está definido.

El lector todavía no ha jugado las últimas tres fases. Por eso la prueba de una semana debería ser el objetivo de la etapa, no el último paso.

---

## Analysis

Primero van los riesgos, ordenados por gravedad. Después, lo que ya funciona.

### Bloqueante 1. La memoria guarda hechos sin comprobarlos

- Lo encontraron design, codebase-details e implementation-readiness.
- En `packages/server/src/engine/postproceso.ts` (aprox. líneas 236-259), la salida de `extraer()` va directa a `guardarHecho`. El código solo filtra `entidades` contra ids válidos y fija los testigos. El texto del hecho se guarda tal como lo escribió el modelo.
- `superadoPor` siempre vale null (línea 249), así que no hay control de duplicados ni de contradicciones.
- El extractor solo recibe `[id] nombre` de cada personaje (`prompts/extractor.ts:192-197`). No ve edades, alias ni parentescos, así que no tiene contra qué comprobar.
- Ejemplo: el caso «Marcus, de doce años» confunde atributos. En `worlds/la-septima-invocacion/personajes.json`, Marcus «sirvió doce años en el ejército», y esa cifra acabó como su edad. Es el mismo fallo que el orfanato inventado de OOC.
- El error se contagia: `fichas.ts:108-126` construye fichas nuevas a partir de hechos guardados. Un hecho inventado se convierte en un rasgo permanente.
- El propio prompt del extractor lo reconoce: «lo que capture mal, contamina la partida para siempre».
- **Cambiar de modelo no lo arregla.** Sonnet inventa y Haiku olvida (se salta cambios de relación enteros y dos veces devolvió vacío). Con cualquiera de los dos, «sólido» falla.

### Bloqueante 2. Los fallos del extractor se pierden sin aviso

- `postproceso.ts:411` atrapa el error con un `catch {}` vacío y devuelve un resultado vacío sin dejar registro.
- Si falla el post-proceso después del Narrador, el turno existe pero sus hechos no. Es un olvido que nadie ve.
- Una respuesta vacía del extractor debe contar como fallo y reintentarse, no leerse como «no pasó nada».

### Bloqueante 3. El límite con menores solo está en los prompts

- Lo señalaron los siete revisores.
- El mundo del instituto de héroes tiene estudiantes menores, y en otros mundos el romance está permitido.
- La única barrera es el texto de los prompts. Por ejemplo, «nunca atracción ni romance» en `entreEllos`, o `prompts/ecos.ts:14`. Ningún revisor encontró una comprobación en código en el camino del Narrador.
- El fallo de Marcus muestra el riesgo: un extractor que se equivoca de edad puede hacer pasar a un menor por adulto. La edad nunca puede salir de la extracción.

### Bloqueante 4. El presupuesto no cubre la cantidad de juego descrita

La lente de coste rehízo el cálculo con los tokens y precios del contexto. Supuso que la lectura de caché cuesta el 10 % de la entrada.

| Paso | Cálculo | Coste |
| --- | --- | --- |
| Director (Sonnet 5) | 9.000 × 2 + 750 × 10 por millón | 2,55 c |
| Narrador (Opus 5) | 8.000 × 5 + 850 × 25 + 9.300 en caché × 0,5 | 6,6 c |
| Post-proceso | estimado, no medido | ~3,5 c |
| **Total** | | **~12,6 c/turno** |

- 50 USD al mes son unos 1,67 USD al día. **Hoy eso compra unos 13-14 turnos diarios.**
- Una o dos horas de juego, a 40-60 s por turno más la lectura, son entre 25 y 90 turnos.
- Solo el Narrador ya limita el juego a unos 25-27 turnos al día, aunque todo lo demás fuera gratis.
- Con el Narrador en Opus 5.5, la salida sola cuesta 1,7 c. **Llegar a 50 turnos al día (3,3 c/turno) es imposible sin acortar la prosa.**
- El contexto dice «entre 2 y 3,5 veces» el presupuesto. Con sus propios 12 c, el rango real es de 1,8 a 3,6 veces. Con 12,6 c, de 1,9 a 3,8 veces.
- Hay cosas que no se cuentan:
  - La columna `coste` solo suma Director y Narrador (`turno.ts:250, 373-381`).
  - No se registran el extractor, las sugerencias, las fichas (`fichas.ts:118`), la pasada de ecos (`ecos/pasada.ts:136`), los reintentos ni los turnos regenerados tras un rebobinado.
  - Las escrituras en caché se cuentan como entrada normal (`llm/anthropic.ts:51`), aunque cuestan 1,25 veces más.
  - La caché de 5 minutos caduca entre la sesión de mañana y la de tarde, y en las pausas largas de lectura.
- **Sin estas mediciones, el plan de costes se apoya en estimaciones.**

Escenarios acumulativos, según la lente de coste:

| Escenario | c/turno | Turnos/día con 50 USD |
| --- | --- | --- |
| Hoy | ~12,6 | ~13 |
| A. Sugerencias en Haiku 5.5 | 11,4 | ~15 |
| B. A + Narrador en Opus 5.5 | 10,1 | ~16 |
| C. B + caché real del Director (supone 7k de 9k estables) | 8,8 | ~19 |
| D. C + extractor en Haiku 5.5 | 6,75 | ~25 |
| E. D + Director en Haiku 5.5 | 5,6 | ~30 |
| **Recomendado:** extractor sigue en Sonnet; A + B + Director en Haiku + más caché en el Narrador | ~6,2 | ~27 |

Condiciones de estos escenarios:
- D empeora la memoria si no hay antes una validación en código.
- E necesita antes un banco de pruebas con decisiones del Director.
- B cambia el modelo que escribe la prosa. Solo cuenta como «no tocar la prosa» si el lector lo elige en una comparación a ciegas con pasajes de su propia partida.

### Mayor 5. El fallo de configuración de las sugerencias no coincide con el código

- El servidor real pasa `modeloRapido` (`contexto.ts:34-39`).
- Sin `MODELO_RAPIDO` en `.env`, el valor por defecto es `claude-haiku-4-5-20251001` (`config.ts:82`). El propio repositorio le pone un precio de 1/5 (`eval/informe.ts:21`), diez veces el de Haiku 5.5.
- Las sugerencias solo caen en Sonnet a través de `crearProveedor` (`llm/index.ts:59-70`), que nadie llama.
- O la afirmación del contexto está anticuada, o confunde Haiku 4.5 con Sonnet.
- El arreglo es el mismo en los dos casos:
  - fijar `MODELO_RAPIDO=claude-haiku-5-5`;
  - arreglar o borrar `crearProveedor`;
  - guardar el id del modelo en cada llamada.

### Mayor 6. La caché del Director quizá no funcione

- `construirSistema` (`anthropic.ts:72-83`) pone primero el bloque cacheado y después el fijo `SISTEMA_DIRECTOR`, que queda fuera de la caché.
- Las medidas no muestran lecturas de caché del Director.
- Hay que poner primero las reglas fijas y el punto de corte de caché después del bloque estable. Luego hay que medir las lecturas del Director por separado, porque hoy se suman a las del Narrador (`turno.ts:379`).

### Mayor 7. El banco del extractor mide lo que no importa

- El 93 % frente al 86 % mezcla dos fallos distintos:
  - **inventar**, que corrompe la memoria sin que nadie lo vea;
  - **omitir**, que pierde memoria.
- Para «sólido», inventar es mucho peor.
- Con 20 casos, «cero invenciones» no prueba casi nada. Con 0 fallos en N pruebas, la cota superior del 95 % es de unos 3/N.
- Hay tres fallos de prompt que comparten los dos modelos. Estos se corrigen antes de elegir modelo:
  - una acusación pública solo se marca como «grave» 1 de cada 3 veces;
  - los vínculos entre personajes casi nunca se registran;
  - un susurro con un tercero delante se marca como «íntimo».

### Mayor 8. Riesgo contrario al de OOC: relaciones planas

- La curva contra la inflación ya existe en código (`economia.ts:28-45`), y es una buena decisión.
- El riesgo medido es el opuesto: el extractor pierde momentos graves, vínculos y cambios de relación enteros.
- Si el extractor no ve lo que pasa, las relaciones se quedan quietas. Eso mata justo lo que el lector valoraba de c.ai: que los personajes evolucionen.
- La protección contra la inflación también depende del extractor. Si «grave» se detecta 1 de cada 3 veces, el ritmo del romance no tiene base fiable.

### Mayor 9. «Congelada» no está definido y choca con las migraciones

- No se dice qué se congela: código, prompts, modelos, datos de mundo o todo.
- Tampoco se dice qué pasa con un fallo que impide jugar.
- `schema.sql` aplica ALTER en cada arranque. Cualquier build de arreglo migra la base congelada para siempre.
- Si se añade una columna de procedencia a `hecho`, los hechos antiguos quedan sin ella. Hay que decidir si se marcan como «sin verificar».
- Volver atrás exige restaurar una copia del directorio de PGlite junto con el commit etiquetado. El código solo no basta.

### Mayor 10. No está decidido cómo se accede desde el móvil

- No está decidido dónde corre el servidor. Si corre en el PC, el juego en el móvil se para cuando el PC se suspende.
- Una PWA necesita HTTPS para el service worker y la instalación, así que hace falta un túnel (por ejemplo Tailscale) o un servidor accesible.
- La clave de API se queda en el servidor.
- La primera prueba se hace en el teléfono real del lector: instalar, ver un turno en streaming y rebobinar.

### Mayor 11. El lector no puede ver si la memoria es fiel

- Un olvido no se ve: el lector no distingue una referencia que falta de un hecho perdido.
- Un recuerdo falso solo aparece cuando el texto contradice algo.
- La pestaña `Memoria` de `packages/web/src/componentes/PanelEscena.tsx` ya permite borrar y anclar hechos. El lector no lo sabe, y es su red de seguridad.
- Falta un gesto rápido de «esto no pasó» o «se olvidó de esto» sobre cada pasaje y cada hecho, guardado con el id del turno.

### Mayor 12. Instrucciones internas que se cuelan en el texto

- El Narrador va en streaming directo a la pantalla, sin filtro de salida (`narrador.ts`, `turno.ts`).
- Es un fallo conocido de OOC.
- Un rechazo del modelo por su política de contenido tampoco puede salir como metatexto dentro de la historia.

### Menor 13. Términos que no se definen

- «Las últimas tres fases».
- «Fichas», «sugerencias», «testigos» y «graves».
- Cómo se mide el «acierto» del banco: por hecho o por caso.
- Si las imágenes entran o no en la prueba.

### Lo que ya funciona (y conviene conservar)

- Los testigos los fija el código, no el modelo. «Nadie sabe lo que no vio» se cumple de verdad. Junto con `validarEcos` (`engine/ecos/validar.ts:64`), responde bien al fallo de OOC de los secretos que se esparcen sin motivo.
- El extractor dice qué cambió y por qué, y el motor decide cuánto (`cambioRelacion`, `economia.ts:45`). Ese diseño resiste la inflación del cariño.
- Todo cambio pasa por `registrarCambio` y `sellarEfectos`, así que el rebobinado es exacto (`db/repos/efecto.ts:212`, `engine/rebobinado.ts`). Un validador nuevo puede ir antes de `registrarCambio` sin romper eso.
- El panel ya muestra parte de la sensación de progreso de OOC:
  - Registro: estadísticas.
  - Ecos.
  - Fichas: «en quién se ha convertido» y vínculos con flechas.
  - Hilos.
  - Memoria, con búsqueda.
- Las subidas de estadística solo cuentan cuando la escena muestra el esfuerzo. Es la versión de las barras de OOC que no se infla.

### Lecciones de OOC y c.ai

**Problemas que hay que evitar, cada uno con su control:**

| Problema (origen) | Estado en Umbral | Control propuesto |
| --- | --- | --- |
| Recuerdos inventados (OOC, orfanato) | Pasa hoy con Sonnet | Validación en código antes de guardar y los 3 casos de Sonnet como pruebas de regresión |
| Cariño inflado (OOC, pareja en 9 días) | Frenado en `economia.ts` | Tope por escena y por día de ficción. El estado romántico exige un momento grave citado. Probar un romance lento sin motivo y uno rápido con motivo |
| Secretos que se esparcen (OOC) | Resuelto con testigos y `validarEcos` | Una prueba guionada en la partida real: un susurro a un solo testigo solo llega a un tercero por un rumor con causa |
| Instrucciones internas visibles (OOC) | Sin filtro | Filtro de streaming con un búfer corto para ids entre corchetes, encabezados, JSON y vocabulario del Director. Esperado: 0 |
| Respuestas recortadas y créditos (OOC) | No aplica | Cero cortes por `max_tokens`. Un indicador honesto de «turnos que quedan hoy», nunca monedas |
| Memoria corta y repetición (c.ai) | Sin medir | Un hecho del turno 5 recordado bien en el turno 60. Medir la repetición de frases entre pasajes |

**Cosas buenas que copiar y mejorar:**
- **Progreso por turno (OOC).** Hay que construirlo a partir del registro sellado de efectos del turno, sin llamada al modelo. Así no cuesta nada y siempre coincide con lo guardado. Basta una línea bajo el pasaje («Fuerza ▲», «Lyra: confía más, porque la cubriste delante del profesor»), cada una con su botón de «esto no pasó».
- **/Recap con relaciones en los dos sentidos (OOC).** Debe salir de los hechos y relaciones guardados, nunca de la prosa, y citar el momento que causó cada cambio. Así sirve además para revisar la memoria. La tabla de relaciones ya tiene `deId`/`aId`.
- **Retratos con expresiones (OOC).** OOC cubrió el 94 % de los turnos con 63 imágenes. Bastaría con un juego fijo pregenerado y que el Director elija la expresión de una lista. El coste por turno es cero, pero hace falta un proceso para crear las imágenes.
- **Libros de conocimiento por palabra clave (OOC).** Serían disparadores deterministas junto a la búsqueda por embeddings. Podrían guardar los campos fijos de cada personaje (edad, parentesco) y reducir el contexto del Director.
- **Evolución de personajes (c.ai).** Lo que la cumple es la grieta que se abre y luego se consolida o se cierra. Se acepta si, tras un momento grave, al menos un rasgo o vínculo cambia y el lector lo ve.

---

## Goals vs. Non-Goals

**Objetivos de esta etapa:**
1. **Memoria sin invenciones.**
   - Ningún hecho se guarda sin pasar una validación en código.
   - La edad, los nombres, los alias y el parentesco salen solo del mundo, nunca de la extracción.
   - Inventar y omitir se miden por separado.
2. **Límite con menores en código.**
   - Cada personaje tiene un campo de edad o de menor/adulto que la extracción no puede cambiar.
   - Una comprobación en código bloquea cualquier relación o plan romántico que incluya a un menor.
   - Hay una prueba automática que lo comprueba.
3. **Coste medido y con tope.**
   - Cada llamada guarda su uso y el id del modelo.
   - Hay un tope diario en código (unos 1,65 USD), un aviso al 80 % y un contador visible del gasto del mes.
   - El tope se repite como límite de gasto en la consola de Anthropic.
   - **El presupuesto es un tope fijo. Lo que varía es el número de turnos al día.**
4. **Una semana de prueba real con una build congelada,** con criterios de éxito fijados antes de empezar.
5. **Evolución visible con lo que ya existe:** como mucho una línea de cambios por turno, sacada del registro sellado.

**Fuera de esta etapa:**
- Retratos con expresiones, galería, móvil dentro de la historia, finales con cartas, varias introducciones.
- Un panel de progreso nuevo o un resumen de capítulo, salvo que el lector los eche de menos durante la prueba.
- Mover el extractor a Haiku antes de tener la validación y el banco ampliado.
- Mover el Director a Haiku sin un banco de sus decisiones.
- Contenido sexual explícito garantizado. El Narrador tiene su propia política y puede cerrar la escena con un fundido. Hay que decírselo al lector antes de empezar.
- Promesas de 2 horas diarias con Opus narrando a 50 USD.

---

## Alternatives Weighed

### Cómo impedir que la memoria guarde invenciones

| Alternativa | A favor | En contra |
| --- | --- | --- |
| (a) Cita textual obligatoria: cada hecho trae una cita del pasaje, y el código rechaza el hecho si la cita no está o si contiene números, parentescos o nombres que no salen en la cita | Barata (unos 100 tokens más de salida) y determinista | No detecta paráfrasis desviadas. Si es demasiado estricta, rechaza paráfrasis honestas y empeora las omisiones |
| (b) Campos fijos: la edad, el parentesco, los nombres y los epítetos viven en el JSON del mundo y la extracción no los puede escribir. El extractor devuelve ids, no nombres | Cierra el caso Marcus y protege a los menores | Una invención nueva, como el orfanato, pasa igual |
| (c) Verificador barato: Haiku responde «¿esta cita implica este hecho?», solo para hechos importantes o anclados | Unos 0,05 c por turno | Otra llamada más, y un juez con puntos ciegos |
| (d) Hechos provisionales que solo se confirman cuando el texto los repite o el lector actúa sobre ellos | Pocas invenciones llegan a ser firmes | Complejidad que una semana de prueba no necesita |
| (e) Usar los beats del Director como base: el extractor confirma y añade dentro de lo citado | Menos invención | Pierde lo que el Narrador improvisa, que a menudo es lo mejor |
| (f) Haiku primero y Sonnet si falla: si Haiku devuelve vacío, no pasa la validación o hay un momento grave, se repite con Sonnet | Lo barato por defecto; el fallo de Haiku pasa a ser la señal para subir de modelo | Dos caminos que mantener; un validador ciego deja pasar el camino barato |

**Preferida:** (a) + (b) ahora, como una función pura `validarHechos` hecha sobre el modelo de `validarEcos`. Después, (c) o (f) cuando el banco lo justifique. La (d) y la (e) quedan para más tarde.

Hay reglas deterministas que se corrigen directamente en código:
- si hay más de una persona en la escena, se fuerza «reservado» en lugar de «íntimo»;
- una acusación pública del protagonista se sube a «grave».

### Cómo cuadrar el coste

| Alternativa | A favor | En contra |
| --- | --- | --- |
| Arreglar el modelo de las sugerencias y que solo se generen cuando el lector las pida | Ahorro limpio | Cambia un poco la interfaz |
| Arreglar la caché del Director | No toca la prosa | Hay que medir cuánto ahorra |
| Pasar más contexto del Narrador a la caché | No toca la prosa | La caché caduca entre sesiones |
| Narrador en Opus 5.5 | Unos 20 % menos en el paso más caro | Cambia la prosa; solo vale si el lector lo elige a ciegas |
| Extractor en Haiku | El mayor ahorro por paso | Peor memoria si no hay validación |
| Director en Haiku, o en código para escenas tranquilas | Gran ahorro | Una peor puesta en escena acaba llegando a la prosa |
| Acciones deterministas sin modelo (entrenar, inventario, chat de clase con plantillas) que se acumulan y alimentan el siguiente pasaje | Más sensación de progreso sin más turnos de prosa | Interfaz nueva que construir y probar antes de congelar |
| Que el lector elija el peso de la escena («tranquila» o «grande») o junte varias acciones en un pasaje | Gasta donde a él le importa | Puede parecerse al modelo de créditos de OOC |

### Panel de progreso

- **Zoom-out:** con lo que ya existe basta. Hay que observar si el lector lo echa de menos.
- **Structural:** es parte de «sólido», porque es donde la evolución se ve.
- **Solución intermedia:** una línea bajo el pasaje, sacada del registro sellado y con el porqué de cada cambio. No necesita un panel nuevo.

### Congelar o arreglar durante la semana

- **Congelación total:** la prueba queda limpia, pero un fallo que impide jugar arruina la semana.
- **Congelación con excepciones:** se congelan el esquema, el pipeline, los prompts y los modelos. Solo se admiten arreglos de cuelgues, pérdida de datos, recuerdos inventados, texto interno visible o romance con un menor. Cada arreglo sale de una rama del tag, recibe un tag nuevo, se repasa con turnos reales grabados y se anota con fecha. **Esta es la preferida.**

---

## Key Decisions & Staging for Next Steps

### Decisiones del lector (2026-11-18)

- **Presupuesto:** acepta como meta realista una hora tranquila de juego al día dentro de los 50 USD/mes. Prefiere menos turnos antes que peor prosa y pide optimizar el coste al máximo.
- **Instituto (U.A.):** queda fuera de la semana de prueba hasta que el límite con menores esté en código y probado.
- **Servidor:** de momento, en su ordenador, encendido mientras juega. A largo plazo quiere un servidor propio en internet, y el diseño no debe impedirlo (tiene un coste pequeño y obliga a cambiar la clave de acceso).
- **Romance entre adultos:** sí. La prosa no corta las escenas íntimas, dentro de lo que permita la política de contenido del modelo, que no se puede garantizar. El ritmo se decide caso a caso, por el peso emocional, la personalidad y la historia. Nunca con menores.
- **Corrección del contexto:** las sugerencias ya corren en Haiku 4.5 (`contexto.ts:34-39`). El fallo atribuido a Sonnet era un error del desarrollador; `crearProveedor` es código muerto.

### Decisiones que hay que tomar antes de empezar

1. **El presupuesto manda y los turnos varían.** Hay que decirle al lector que hoy son unos 13 turnos al día y que el objetivo realista está entre 20 y 27. Hay que decidir qué pasa al llegar al tope: bloquear con un mensaje claro y aviso previo, nunca un corte sorpresa.
2. **La memoria va antes que el coste.** Ningún cambio de modelo en la extracción sin pasar el criterio de memoria.
3. **Opus 5.5:** decidir si se hace la comparación a ciegas con pasajes de su partida. Mientras no se haga, cambiar de Narrador cuenta como tocar la prosa.
4. **Mundo para la prueba:** el tren o el isekai. El instituto solo entra si el límite con menores ya está en código y probado. Si entra, el romance queda limitado al personal adulto o desactivado.
5. **Regla de ritmo del romance:** un tope de subida por escena y por día de ficción, ajustado por la personalidad de la ficha. Un enamoramiento rápido solo con un momento grave citado.
6. **Dónde corre el servidor y cómo llega al móvil** (HTTPS y túnel).
7. **Criterios de éxito de la semana,** fijados antes y no interpretados después:
   - cero recuerdos inventados en la memoria guardada;
   - un número máximo N de contradicciones en la prosa, contadas aparte («inventado en la memoria» es un fallo del extractor; «inventado en la prosa» es un fallo del Narrador);
   - olvidos que el lector notó;
   - cambios de personaje que vio;
   - coste real al día y turnos jugados;
   - si seguiría jugando.

### Criterio de memoria (puerta de entrada a la congelación)

- Unos 50 casos reales × 3 repeticiones.
- 0 hechos inventados.
- 0 respuestas vacías después de reintentar.
- Acusación pública marcada como grave 3/3 veces.
- Vínculos entre personajes registrados en al menos el 80 % de los casos.
- 0 susurros con testigo marcados como íntimos.
- Detección de cambios de relación de al menos el 90 %.

### Criterio de coste (go/no-go, de implementation-readiness)

- **Sí:** coste real medido de 6,7 c/turno o menos, con el criterio de memoria superado.
- **Sí con condiciones:** entre 8 y 9 c, es decir, unos 18 turnos al día con tope fijo, y el lector lo acepta.
- **No:** por encima de eso, o si la memoria no pasa el criterio, cueste lo que cueste.

### Etapas

- **E0. Medir (sin tocar la prosa):**
  - guardar el uso y el id del modelo en cada llamada, incluidos el post-proceso, los reintentos y las escrituras en caché;
  - registrar y contar los fallos y las respuestas vacías del extractor (quitar el `catch {}` vacío);
  - fijar `MODELO_RAPIDO` y arreglar `crearProveedor`;
  - medir el coste real con unos 30 turnos.
- **E1. Memoria:**
  - `validarHechos` con cita textual y campos fijos;
  - campo de menor/adulto, comprobación en código y su prueba;
  - correcciones deterministas para íntimo/reservado y para la acusación pública;
  - los tres fallos de prompt compartidos;
  - el banco dividido en inventar y omitir, y ampliado a unos 50 casos;
  - el estado «post-proceso pendiente» con reintento al arrancar.
- **E2. Coste:**
  - orden de la caché del Director;
  - más caché en el Narrador;
  - sugerencias bajo demanda;
  - tope diario y contador;
  - comparación a ciegas de Opus 5.5, si el lector la acepta.
- **E3. Lo mínimo visible:**
  - una línea de cambios por turno con su porqué y el botón «esto no pasó» (usando `superadoPor`);
  - filtro de streaming contra texto interno;
  - explicarle al lector la pestaña Memoria.
- **E4. Congelar:**
  - tag, configuración y versión de mundo fijados, y copia de la base;
  - prueba en el teléfono real;
  - reglas de excepción escritas.
- **E5. Semana de prueba:**
  - registro por turno: coste por paso, latencia, hechos, rechazos, cambios de relación, rebobinados (son datos: pueden esconder un recuerdo falso), marcas del lector y sugerencias usadas;
  - una pregunta diaria de un minuto en el móvil;
  - una entrevista de 20 minutos al final.
- **E6. Revisión:** comparar con los criterios fijados. Las marcas del lector pasan a ser casos nuevos del banco. Retratos, resumen de capítulo y panel nuevo solo si el lector los pidió.

### Preguntas abiertas

- ¿Qué parte del 93 % y del 86 % son invenciones y qué parte son omisiones? Hay que volver a puntuar el banco antes de elegir modelo.
- ~~¿Las sugerencias corren de verdad en Sonnet, o en Haiku 4.5?~~ Resuelto: Haiku 4.5.
- ¿Cuánto del prompt del Director es estable de verdad y se puede cachear?
- ¿Cómo se tratan los hechos que ya están guardados y no tienen procedencia: «sin verificar» o se vuelven a comprobar?
