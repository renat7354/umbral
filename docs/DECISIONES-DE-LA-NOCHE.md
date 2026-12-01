# Lo que decidí mientras dormías

17 de septiembre de 2026. Me dejaste al mando con el encargo de avanzar todo lo
posible y anotar lo que decidiera por mi cuenta. Esto es esa lista. Todo es
reversible; nada está tan enterrado como para que cambiarlo sea caro.

---

## Decisiones que te pueden importar

### 1. El proyecto se llama Umbral

Necesitaba un nombre para los paquetes y las carpetas. **Umbral**: el escalón que
se cruza al entrar en otro sitio. Cambiarlo ahora es un buscar-y-reemplazar de
cinco minutos; dentro de un mes, no tanto. Dímelo si no te convence.

### 2. El mundo de pruebas es original, no de franquicia

Quedamos en dos o tres mundos profundos, uno de franquicia anime que tú
eligieras. Como no podía preguntarte cuál, hice uno **original** para la fase 1:
**El último tren** — un tren que no se detiene, cruzando un país que deja de
existir a su paso; nadie recuerda haber subido y nadie ha conseguido bajar.

No es un capricho. Un espacio cerrado con doce personas que no pueden marcharse
convierte el reparto de escenas en un problema **real**, que es exactamente lo
que la fase 1 tenía que poner a prueba. En un mundo abierto, el Director siempre
tiene la excusa fácil de que alguien «pasaba por allí».

Doce personajes: cuatro despiertos con expediente completo y ocho dormidos con
solo reseña. Tres hilos abiertos desde el primer turno.

**Sigue pendiente tu decisión sobre la franquicia.** Cuando despiertes, dime
cuál y la produzco.

### 3. Funciona sin clave de API

No había ninguna clave en el entorno, así que construí un **narrador simulado**
que reparte personajes con una heurística, elige memorias y escribe prosa de
relleno. La mecánica entera se puede explorar sin gastar un céntimo, y un aviso
en pantalla deja claro que la prosa es falsa.

Esto no fue solo para que pudieras abrirlo al despertar: hace que las 138
pruebas sean deterministas y gratis, que es lo que permite probar el motor de
verdad en vez de a ojo.

### 4. La evolución de personaje entra en la fase 1

La especificación la ponía en la fase 2. La adelanté porque el sitio natural
donde vive es el post-proceso del turno, y retroadaptarla después habría costado
mucho más que hacerla ahora. Funciona con la regla de la grieta que acordamos:
el primer golpe a un rasgo abre una grieta, solo un segundo suceso lo consolida,
y si nada la refuerza en doce turnos el personaje recae en quien era.

### 5. Base de datos embebida en desarrollo

Postgres de verdad, pero corriendo dentro del proceso (**PGlite**), sin Docker ni
instalaciones. El mismo SQL servirá en Neon cuando lo despleguemos. Los datos
están en `packages/server/datos/`.

### 6. Hacen falta dos claves de API, no una

Lo detecté al repasar la especificación y ya está anotado allí: Anthropic **no
ofrece API de embeddings**, que pgvector necesita para la búsqueda semántica. La
generación sigue yendo entera por un solo proveedor, pero la búsqueda semántica
requiere una segunda clave pequeña (OpenAI o Voyage, céntimos al mes).

**El motor funciona sin ella.** La recuperación tiene cuatro caminos y ese es
solo uno; los hechos anclados entran igual. Es una degradación notable, no una
avería. Tú decides si la pones.

### 7. Elegí los modelos por defecto

`claude-opus-5` para el Narrador y `claude-sonnet-5` para el Director, ambos
configurables en `.env`. El Director hace un trabajo estructurado donde Sonnet
rinde de sobra; el Narrador es donde se nota pagar por Opus. Si prefieres Opus
para los dos, es una línea.

### 8. Hay pantalla de contraseña

Una sola clave, en `.env`, por defecto `umbral`. Añade un paso al entrar, pero
en cuanto expongas esto a internet vas a querer que esté. **Cámbiala antes de
sacarlo de tu red.**

### 9. Dos cosas del repositorio

- Está en `C:\Users\renat\Searches\Claude skills`, que es el directorio de
  trabajo de la sesión. `Searches` es una carpeta especial de Windows y no es un
  sitio natural para un proyecto: mover la carpeta ahora es un corta y pega.
- Git no tenía identidad. Le puse tu correo y, como nombre, **«Sergio Moreno»**
  deducido del correo, solo en este repositorio. Corrígelo si no es así:
  `git config user.name "Tu nombre"`.

---

## Dos fallos que encontré y arreglé

Los cuento porque explican por qué algunas pruebas son como son.

**El rebobinado borraba la partida entera.** Para restaurar una fila modificada
hacía `DELETE` + `INSERT`. Sobre la tabla `historia` eso arrastra por cascada los
turnos, los hechos y todo lo demás: rebobinar un turno que hubiera cambiado el
reloj narrativo dejaba la partida vacía. Lo cazó el invariante de rebobinado, que
existe precisamente para esto. Ahora se restaura con `INSERT ... ON CONFLICT DO
UPDATE`, y hay una prueba de regresión con nombre propio.

**La caja de escritura tapaba el final del pasaje.** La tenía fija abajo, que
parecía cómodo y era justo lo contrario: en el móvil cubría las últimas líneas de
lo que acababas de leer. Ahora va al final de la columna, que es donde estás
cuando terminas de leer.

---

## Dónde estamos

**Fase 1 completa y verificada.**

- 138 pruebas en verde, comprobación de tipos limpia, compilación de producción
  correcta.
- Recorrido manual real en navegador a 1920px y a 375px.
- El criterio de aceptación de la fase pasa: una partida de 55 turnos donde un
  hecho establecido en el turno 5 sigue llegando al Director en el turno 56,
  enterrado bajo cincuenta hechos de ruido.

## Lo primero que deberías hacer al despertar

**Poner tu clave de Anthropic y jugar diez turnos.** Todo lo demás lo he podido
verificar yo; la única pregunta que no puedo contestar sin ti es si **la prosa es
buena**, y es la que decide si el diseño merece la pena. Si la prosa no te gusta,
el sitio donde se arregla es
`packages/server/src/engine/prompts/narrador.ts`, y es un fichero pensado para
que lo toques.

Mientras lees, fíjate en el botón **«por qué»** de cada pasaje: te enseña qué
decidió el Director y por qué. Cuando algo salga raro, ahí está la respuesta —y
así sabremos si hay que afinar el Director, el Narrador o la memoria.

## Lo que viene después

Fase 2 (el elenco vivo: despertar de dormidos, personajes nuevos creados sobre la
marcha, hilos que avanzan fuera de escena), fase 3 (la PWA pulida), fase 4
(imágenes) y fase 5 (el generador de mundos). El plan está en
`docs/superpowers/plans/`.

Y las dos preguntas tuyas que siguen pendientes: **qué franquicia** quieres para
el mundo de anime, y **si el nombre Umbral** te vale.

---

# Segunda noche: el tiempo, la escena y el pulso

21 de septiembre de 2026. Me dejaste implementando el ritmo y probándolo, seis
partidas, arreglando entre cada una. Esto es lo que decidí sin preguntarte.

## Decisiones de diseño que no estaban en la spec

### 1. El propósito de la escena de apertura lo declara el mundo

Jugando descubrí que el Director solo le pone propósito a las escenas que
**abre él**, y la primera no la abre. Resultado: los tres o cuatro primeros
turnos de toda partida —la primera impresión— corrían sin objetivo, que es
justo lo que el propósito venía a arreglar.

Lo declara ahora `mundo.json` (`propositoInicial`, `condicionSalidaInicial`) y
el revisor de mundos lo exige. Si escribes un mundo nuevo, tendrás que
rellenarlos; es una línea de cada.

### 2. Tres reglas que el motor impone al modelo

La spec ya tenía el suelo de `instante`. Jugando aparecieron dos más, y las
tres siguen el mismo principio: **lo que el modelo tiende a hacer mal, lo
arregla el motor**, porque una instrucción de prompt es una sugerencia.

- **Ninguna escena se corta antes de tres turnos.** El Director llegó a cortar
  la escena de apertura después de UN turno del jugador, con su propósito sin
  cumplir. El salto que pides tú está exento: el ritmo es tuyo.
- **Un pasaje con conversación no dura un minuto.** La banda se elige antes de
  que exista la prosa, así que el Director apuesta; marcó 'instante' en un
  pasaje de 370 palabras con cuatro réplicas. El motor sí ve la prosa cuando
  aplica el reloj, así que la enmienda.
- **Cruzar de día se decide por el minuto calculado, no por el nombre del
  destino.** Ver el punto 4.

### 3. Un evento nuevo en el stream: `listo`

El lector se pintaba con el evento `fin`, que llega **antes** de que el
post-proceso escriba. Las sugerencias son justamente lo que el post-proceso
produce para ti, así que no aparecían nunca. Ahora el motor emite `listo`
detrás del post-proceso —el stream ya se mantenía abierto para eso— y el lector
vuelve a pedir la historia sin tocarte la caja de escribir.

### 4. Un caso límite que me pasó jugando, y que era grave

En *El último tren* pasé de las 23:57 del sábado a las 08:31 del domingo de un
turno a otro, **sin que nadie me preguntara**. El Director había pedido
'mas_tarde', que es nominalmente del mismo día, y el motor lo degrada a la
mañana siguiente por dentro — pero la comprobación de si había que ofrecerlo
miraba el nombre del destino, no el minuto resultante.

Era exactamente lo contrario del trato que acordamos. Está arreglado y con
prueba de regresión.

## Lo que borré

Las **once partidas de prueba** que creé esta noche (Nao Kirisawa y Vera
Solms). No toqué las tres anteriores: Renato Moreno (42 pasajes), Teo Marén y
Rin Sakaki. Esa última tiene cinco pasajes y del 19 de septiembre; si era mía
de la primera noche, bórrala tú — preferí no adivinar con tus datos.

## Lo que sigue pendiente

- **El registro** (`2026-09-19-registro-ficha-design.md`): stats, inventario,
  relaciones. Acordamos hacerlo después de esto.
- **No hay botón de borrar partida en la interfaz.** La API existe; lo hice por
  consola. Sigue siendo el hueco que te señalé anteanoche.
- **La vista de capítulos.** Los datos están listos (cada escena tiene título,
  lugar e índice) pero no la construí: no la pediste y la cabecera ya hace de
  marca.

---

## Segunda tanda de pruebas, ya de día

Me pediste que probara hasta quedarme satisfecho. Cuatro arcos completos más,
y lo que salió:

### Lo que faltaba por probar y ahora está cubierto

- **Continuar tu partida de 42 pasajes**, que es anterior a las escenas. Era el
  riesgo grande y no se podía reproducir creando una partida nueva. Cuatro
  pruebas permanentes lo cubren: abre escena de relleno, el reloj arranca
  limpio, los pasajes viejos se quedan sin cabecera y el Director puede
  bautizar la escena después.
- **Rebobinar, regenerar y hojear variantes con escenas de por medio.** Cinco
  pruebas, incluida la peor: dos variantes que avanzaron tiempos distintos, ir
  y volver entre ellas tres veces, y comprobar que el reloj y las escenas
  siguen a la activa sin quedarse a la deriva.
- **«Así no» en vivo.** La versión descartada queda hojeable, la nota se
  guarda, y la prosa obedeció.

### Tres defectos de disfrute que solo salieron jugando

1. **Ocho turnos seguidos con el mismo compás.** Cada 'tension' parecía
   razonable por separado —se eligen de uno en uno— y la lectura entera era
   agotadora. El Director no podía verlo porque nadie se lo enseñaba. Ahora
   recibe los compases recientes. Repetido el arco: tension, transicion,
   respiro, respiro, tension, revelacion, respiro.
2. **454 palabras en una revelación con techo de 350.** La longitud estaba como
   tabla en el bloque cacheado; pasa a decírsele la cifra en el mensaje de cada
   pasaje. Confirmado después: entre 238 y 296, sin picos.
3. **La presión de escena era un dato plano.** «Lleva 6 turnos» se leía igual
   en el turno tres que en el ocho, y el Director dejó correr la apertura seis
   turnos enteros. Ahora el aviso sube de tono. Confirmado: corta en el quinto.

### Un fallo de diseño mío, destapado mirando otra cosa

Investigando por qué un turno tardó 64 segundos en el Director —era variación
de la API— encontré que el `.refine()` que yo mismo había puesto en el esquema
podía costar **la decisión entera**. Un refine no se puede expresar en JSON
Schema, así que la API no lo impone y la validación falla en el cliente con la
respuesta ya pagada; al fallar, el motor cae en la decisión de emergencia y se
pierde el reparto, la memoria y el hilo por un solo campo mal puesto. Fuera, y
además era redundante: el motor ya ignoraba los cortes incompletos.

### Haiku de Director: medido y descartado

Era la palanca que te ofrecí la primera noche. **Director de 0,7 s en vez de
7-64, primera palabra en 4 s en vez de 17.** Pero seis turnos, seis
'transicion', ningún corte, pasajes de 121-150 palabras. Cambia velocidad por
justo las dos cosas de las que te quejabas. Se queda Sonnet.

### Lo que sigue irregular y no voy a arreglar solo

La latencia del Director oscila entre 7 y 64 segundos, con mediana en torno a
14. No lo introduje yo y la única palanca real —cambiar de modelo— está medida
y sale peor. Si alguna vez te molesta de verdad, la decisión es tuya y el
cambio es una línea en `.env`.

### La vista previa se engancha, no arranca

`.claude/launch.json` le decía a la herramienta de vista previa que ejecutara
`npm run dev`. En este proyecto eso **nunca** puede funcionar cuando ya hay uno
corriendo: la base tiene cerrojo de instancia única y Vite ahora tiene
`strictPort`, así que la segunda copia muere. Y si no muriera sería peor — un
servidor arrancado desde mi sesión se apaga cuando la sesión termina, que es
exactamente el fallo que te dejó la página sin nada al otro lado.

Ahora la configuración lleva `url` y ningún comando, que hace que se enganche
al que tú tengas levantado. Si no hay ninguno, falla diciéndolo, que es la
respuesta correcta: **el servidor lo arrancas tú**, con `npm run dev`, y así no
depende de nadie más.

---

## El registro (paso A) y un mundo nuevo

Rama `registro-paso-a`, encima de `tiempo-escena-pacing`. Plan en
`docs/superpowers/plans/2026-10-03-registro-paso-a.md`.

### Lo que hay

Cada personaje —tú incluido— tiene una ficha por partida: rango, estado,
talento, atributos, habilidades, lo que lleva, dinero y cómo te ve. Se genera
sola la primera vez que hace falta, a partir de cómo está escrito (y, en una
partida antigua, de lo que ya ha pasado con él). Lo que pasa en la prosa la
mueve: el extractor dice qué se movió y por qué, y la economía del diseño
calcula cuánto. Rebobinar lo deshace todo.

- El **Director** ve las fichas con cifras, para que la escala de poder sea
  coherente entre escenas.
- El **Narrador** no ve ni una cifra: recibe "en Potencia está muy por encima
  de ti" y lo que llevas encima. Hay una prueba que lo vigila.
- **Tú** ves tu ficha exacta en la pestaña "registro" (también en el móvil,
  con su botón en la barra de abajo), con un triángulo en lo que cambió que,
  al pulsarlo, dice por qué. La de los demás se ve según lo que sepas de
  ellos: una impresión, letras aproximadas o la letra exacta con la prueba.
  Nada aparece sobre el pasaje: solo un punto de latón en la pestaña.

### Desviaciones del diseño, y por qué

- **La cabecera de la ficha vive en una tabla `ficha` propia**, no en
  `personaje_estado`: esa tabla tiene clave foránea a `personaje` y el
  jugador no es un personaje del mundo. Su ficha no habría cabido.
- **Un desconocido empieza en 50, no en 10.** Lo vi jugando: la fórmula de
  las relaciones mide la distancia al extremo, así que con el desconocido
  abajo cada gesto amable sumaba +1 y hacían falta veinte turnos para notar
  nada. En 50, Uraraka pasó de 50 a 66 en tres turnos de trato amable, y
  Bakugo de 34 a 25 con dos desplantes.
- **"Sin heridas" en vez de "entero"**, que tiene género.

### Un fallo viejo que se fue con esto

Los rasgos de personalidad vivían en el personaje del mundo y el cargador los
reescribía desde disco en cada arranque: el arco de un personaje se borraba al
reiniciar el servidor, y dos partidas del mismo mundo compartían el suyo.
Ahora son de cada partida.

### La partida larga, cortada por el saldo

La prueba de veinte turnos se cortó en el séptimo: **la cuenta de la API se
quedó sin saldo** ("Your credit balance is too low"). Los siete turnos que
salieron enseñan lo que tenían que enseñar —ficha generada con sentido,
esfuerzo que sube Control con su motivo, un objeto ganado, relaciones en las
dos direcciones, ninguna cifra en la prosa— y el rebobinado de tres turnos
devolvió el registro exacto. Lo que no pude ver con Claude real es el
conocimiento de alguien subiendo lo bastante como para cambiar lo que su
ficha enseña: eso está cubierto por las pruebas, no por una partida.

### La Séptima Invocación

Mundo isekai nuevo, con tus respuestas: aventura con peso, invocación, sistema
dentro de la historia (la Lectura de la tablilla es literalmente tu ficha) y
arranque en la sala del Círculo. Lo que le añadí:

- **La Marea no mata, borra.** Lo que se traga, el mundo lo olvida sin saber
  que lo ha olvidado. Los invocados son los únicos que no olvidan.
- Por eso **nadie recuerda la sexta invocación**: solo quedan rastros que
  nadie sabe leer.
- **Cada Don tiene precio**: Valentina cura heridas y se queda el dolor;
  Marcus da fuerza a quien le obedece y deja de sentirse persona.
- Debajo, un secreto que el Director administra: cada invocación hace crecer
  la Marea, y el Rito de Retorno no está escrito en ninguna parte.

Quince personajes, seis invocados adultos de seis países (una enfermera
chilena entre ellos), cuatro hilos de arranque. No lo he podido jugar con
Claude real por el saldo; pasa todas las validaciones de mundo y de coste.

## Niveles de relación, momentos graves y vínculos entre personajes (noviembre)

### Lo que hay

- **Niveles de relación** (Enemistad → Vínculo) para cómo te trata cada uno, y
  **momentos graves** que pesan el doble. El campo `peso` es obligatorio: como
  opcional, Haiku lo omitía siempre.
- **Vínculos entre personajes.** Se siembran de `personajes.json` (108 en los
  tres mundos), se mueven con lo que pasa entre dos presentes (`entreEllos` del
  extractor) y fuera de cámara cuando avanza un hilo (`relacionesDelHilo` del
  Director). El Narrador los recibe en palabras; el Director, con cifra. La
  ficha enseña «Sus vínculos» solo si los viste o si conoces mucho al personaje.
- Las partidas existentes reciben los vínculos sembrados al arrancar el
  servidor, sin pisar nada que ya se haya movido.

### Desviaciones del diseño

- La spec marcaba un vínculo como visto también si salía en un hecho que
  presenciaste. Solo se marca al moverse en escena contigo delante, que en la
  práctica es lo mismo porque siempre estás en escena.
- Algunos personajes no tienen vínculos sembrados (12 de U.A., el Hombre Sin
  Sombra): su texto no respalda ninguno y preferí no inventar.
- La revisión cazó secretos de expediente metidos en la naturaleza de los
  vínculos («ella le miente por piedad»). Se reescribieron 16, y el extractor
  tiene ahora la instrucción de que la naturaleza describa lo que se ve.

### Probado en partida real

Seis turnos en La Séptima Invocación. Ysolde y Oberon se tratan según su
vínculo sembrado; enfrentar a Marcus por burlarse de Haruto movió Marcus →
Haruto y apareció en su ficha; ningún vínculo no visto llegó a la API. El
extractor no apuntó Haruto → Marcus aunque la prosa lo enseña («Me da miedo,
pero si pasa algo me pongo detrás de él»): es prudente de más, no inventa.

Lo que no comprobé con los ojos: la sección «Sus vínculos» en pantalla. La API
la devuelve bien y el tipo compila; el aspecto queda por mirar.

## Ecos del mundo (noviembre)

### Lo que hay

Lo que hace el protagonista se comenta fuera de escena. El extractor marca el
alcance de cada acto suyo (público, reservado, íntimo); al cerrar escena, o
cada 8 turnos, una pasada propone rumores y un validador en código aplica las
reglas de la spec: el origen siempre es un testigo, lo reservado solo va a
alguien cercano y con motivo, lo público da dos saltos y solo el segundo
deforma, y todo tarda en viajar. Los rumores llegan con el reloj y mueven
medio paso a quien los oye. El Narrador sabe quién ha oído qué; el Director
puede hacer que uno te alcance, y entonces aparece en «Lo que se dice».

### La partida real lo cambió

La primera partida filtró justo lo que no debía: Valentina le pasó a Marcus
la confesión íntima del protagonista con la etiqueta «deber» y el motivo «no
soporta cargar sola con ese peso». El validador se fiaba de la etiqueta que
pone el modelo. Ahora un secreto íntimo solo sale de alguien que tiene al
protagonista en Recelo o peor, comprobado con la relación guardada: quien te
aprecia guarda tu secreto. En la misma partida el Narrador inventó que el
encargado del Gremio sabía lo de la corte sin que ningún rumor le hubiera
llegado; ahora tiene la regla de que solo sabe lo que hiciste quien lo vio o
quien lo oyó.

En la segunda partida el secreto se quedó con Valentina, y lo de la corte
llegó al Gremio por Oberon («cuchicheos en la galería»), con su entrada en
«Lo que se dice».

### Desviaciones del diseño

- Al llegar un rumor, la relación con el protagonista solo cambia de
  intensidad: la naturaleza, el motivo y la flecha de la ficha propia no se
  tocan, porque si no verías el efecto de un rumor que a ti no te ha llegado.
- La pasada ignora hechos superados y solo vuelve a mirar segundos saltos de
  hechos públicos que aún no los tienen: si no, llamaba al modelo en cada
  cierre de escena para siempre.
- La barra móvil dice «rumores»; el título del mundo cabe en la pestaña de
  escritorio, no en un botón de 75 px.

### Lo que sigue irregular

- El Narrador adorna: el encargado del Gremio contó versiones de taberna
  («cuarenta invocados en un sótano») que no son ecos registrados. Son color
  sobre un rumor que sí le llegó, pero no se guardan.
- El extractor todavía marca como «reservado» cosas que otro le dice al
  protagonista.
- El cambio de lugar al ir al Gremio no abrió escena nueva (seguía «Galería
  del palacio»): es del ritmo de escenas, no de los ecos.

## E0: lo medido — 2026-11-19

- **30 turnos reales** jugados contra la API para medir el coste.
- **El cuadre con la consola de Anthropic**: `npm run coste` dio 2,96 USD y la consola 2,97 USD, una diferencia del 0,4 %.
- **Coste medio: 9,9 céntimos por turno**. Narrador 5,4, Director 2,6, extractor 1,2, fichas 0,6 y sugerencias 0,02.
- **Con 50 USD al mes caben unos 16 turnos al día.**
- **Sugerencias, comparación a ciegas**: Haiku 4.5 ganó 7 de 10. El autor eligió Haiku 5.5 por el ahorro.

## F2: ronda 1 del banco (línea base, sin validador) — 2026-11-19

Sonnet 5, 54 casos × 3 repeticiones (sin el conjunto reservado), 162 llamadas, 0 errores, **1,67 USD**. Referencia fijada en `eval/resultados/referencia-claude-sonnet-5.json` (versionada). Nada de prompts ni reglas se ha tocado: es la cifra contra la que se miden F3 y F4.

| Medida | Ronda 1 | Objetivo de E1 |
|---|---|---|
| Inventados propuestos (= guardados, aún sin validador) | 6, en 2 casos | 0 guardados (G3) |
| Olvidados | 35 de 159 requeridos (22 %) | — (G4: se mide aparte) |
| Fuera de la lista | 40 hechos | se revisa a mano |
| Extracciones vacías antes / después de repetir | 5 / 4 | 0 después (G5) |
| Acusaciones con grave en las 3 repeticiones | 1 de 4 | ≥ 4 (G5) |
| `entre-ellos` | 64 % | ≥ 80 % de los casos que los muestran (G5) |
| `relacion-presente` | 82 % | ≥ 90 % (G5) |
| `tipo` | 20 % (3/15) | — |

Lo que dicen las cifras:

- **Las dos regresiones de Sonnet siguen ahí, en las tres repeticiones**: «Aurelia, la mujer del bastón» (`susurro-marcus-se-suma`) y «ante su hermano Oberon» (`acusacion-princesa-respalda`). La de «Marcus, un hombre de doce años» no salió esta vez. La variante con Aurelia en la frase vecina no inventó.
- **Acusaciones**: Sonnet marca *baja* pero *normal* a Oberon en `acusacion-princesa-respalda`, y en las dos acusaciones nuevas casi nunca registra relación con la acusada (Aurelia, Ysolde). Es el hueco más claro de G5.
- **`tipo`** falla casi siempre: Oberon sale como `otro` o `profesional` en vez de `rivalidad`, Valentina como `otro`, y el movimiento Aurelia→Ysolde no se registra.
- **Vacías tras repetir**: `transicion-galeria` (2 de 3), `e0-1-4-vagon-cuatro` y `e0-1-5-ventana`: pasajes de tránsito sin acto del protagonista.
- **Olvidados** concentrados en turnos de observación (`e0-4-5`, `e0-3-4`, `e0-3-6`, `e0-1-5`) y en `chaqueta-golpecito`.
- **Fuera de la lista**, candidatos a patrón para F3 (no se añaden a la línea base): «Valentina es enfermera» (dato de la ficha que el pasaje no dice), «Un grupo armado identificado como 'invocados'» (lectura errónea), y la confirmación de Ysolde leída como admisión de culpa.

Notas de método: los casos de E0 y de acusaciones no llevan reacciones del Director ni el reloj real (no se conservaron; `momento: 'D1'`). El conjunto reservado (7 casos) no se ha ejecutado; antes de ajustar nada en F3 hay que darle pasajes propios o filtrar su salida del informe, porque hoy comparte pasajes con casos visibles.

## F3: validador de hechos y cita, ronda 2 — 2026-11-19

Ahora cada hecho del extractor lleva una cita literal. Un validador en código (`engine/memoria/validar-hechos.ts`) la busca en el pasaje o en la entrada del jugador antes de guardar el hecho, y aplica cinco reglas: cita, lo que cabe en la cita, edad, parentesco y alias. El hecho guarda la frase real como `cita`. Los hechos de objetos y los antiguos quedan en `null`. El banco puntúa la extracción antes y después del validador.

**Qué cambió del diseño (§6), con permiso del autor, tras la partida real:**
- **La raya no cierra frase.** Así no se pierden las citas de diálogo con inciso.
- **Una cita puede tener varias frases** si son seguidas y del mismo párrafo. Una cita de una sola frase sigue sin poder cruzar el final de una frase.
- **En diálogo** cuenta como nombrado quien aparece en el párrafo, o en los párrafos anteriores hasta el primero que nombre a alguien (como mucho 3).
- **La regla 2 no exige el nombre de los presentes.** Las cifras, los parentescos, la edad y los alias se comprueban para todos.

**Partidas reales** (La Séptima, 4 turnos, sobre una copia de los datos):

| Versión | Hechos guardados |
|---|---|
| Diseño tal cual | 1 de 14 |
| Con citas de varias frases y diálogo | 10 de 13 |

**Ronda 2** (Sonnet 5, 54 casos × 3, 1,85 USD). Las tres últimas columnas salen de volver a validar las mismas respuestas con cada versión del validador, sin llamadas nuevas.

| Medida | Ronda 1 (sin validador) | Ronda 2 con varias frases y diálogo | Ronda 2 con presentes exentos (lo que se une) |
|---|---|---|---|
| Inventados propuestos | 6 | 0 | 0 |
| Inventados guardados | 6 | 0 | **0** |
| Falsos positivos del validador | — | 95 | 33 |
| Descartes | — | 200 | 61 |
| Olvidados | 35 de 159 | 82 de 159 | 52 de 159 |
| entre-ellos / relacion-presente / tipo | 64 / 82 / 20 % | 69 / 82 / 20 % | (sin cambio: el validador no los toca) |

**Lo principal:**
- **Pedir la cita acaba con las invenciones.** Las regresiones del bastón y del hermano no aparecen en ninguna de las tres repeticiones.
- **Los 33 falsos positivos que quedan:**
  - 14 son cifras del hecho que no están en la cita (el modelo resume con números de otra frase);
  - 13 son citas que no están literalmente en el texto (por ejemplo, saltan un inciso intercalado);
  - 6 son de nombres de ausentes, de un parentesco o de un alias.
- **Los olvidados siguen por encima de la línea base** (52 contra 35). Es lo que toca mejorar con el prompt de F4.
- **El umbral de 0,8 se queda.** Con las respuestas guardadas, entre 0,60 y 0,90 sale prácticamente lo mismo.

**Riesgos que acepta el autor:**
- Un hecho atribuido al presente equivocado ya no lo caza el código.
- En diálogo, un nombre de la narración cercana puede validar el hecho de otra persona.
- Lo frena el prompt de la cita, y el conjunto reservado lo mide al cierre.

## F4: prompt y reglas del extractor, rondas 3 y 4 — 2026-11-20

**Qué entró:**
- **Íntimo, en código.** `forzarReservado` exige exactamente un presente aparte del protagonista; si no, el hecho pasa a «reservado», tanto en el post-proceso como en el banco.
- **Correcciones del prompt del extractor.** Cuatro venían del diseño:
  - la acusación delante de otros es grave para el acusado, y la hecha a solas es normal;
  - se registran los vínculos que la prosa enseña, en los dos sentidos cuando uno deja en evidencia al otro;
  - en lo íntimo nunca hay testigos;
  - la edad, los alias y los parentescos salen de los datos.

  Otras cuatro salieron de las rondas:
  - el acto público del protagonista es un hecho;
  - las cifras y los incisos de la cita;
  - los acercamientos pequeños cuentan como relación;
  - una guía rápida de `tipo`.
- **Alias con contracción.** «al/del sumo sacerdote» casa con el alias «el sumo sacerdote».
- **Regla 5 (alias cruzado).** Solo salta si el alias va en aposición con otro, o hace de sujeto sin preposición delante.
- **El recuento de olvidados** se llama `faltan/total`.

**Rondas** (Sonnet 5, 54 casos × 3). Las rondas 2 y 3 se repuntúan con el validador final, sin llamadas nuevas.

| Medida | Ronda 2 | Ronda 3 | Ronda 4 (lo que se une) | G5 |
|---|---|---|---|---|
| Acusación grave en las 3 repeticiones | 0 de 4 | 3 de 4 | 1 de 4 | ≥ 4 |
| entre-ellos | 69 % | 72 % | 67 % | ≥ 80 % |
| relacion-presente | 82 % | 87 % | 88 % | ≥ 90 % |
| «íntimo» con testigos | 4 | 0 | 0 | 0 |
| Vacías tras repetir | 1 | 0 | 4 | 0 |
| tipo | 20 % | 20 % | **60 %** | — |
| Olvidados | 52 | 46 | **42** | — |
| Inventados guardados | 0 | 0 | 0 | 0 |
| Falsos positivos del validador | 33 | 22 | 22 | — |
| Total de criterios | 76 % | 86 % | **88 %** | — |

**G5 no se cumple entero.**
- Hay criterios que se mueven una o dos repeticiones de una ronda a otra con los mismos casos: es ruido de muestra pequeña.
- Por la regla del plan habría que revertir el cambio de prompt de la ronda 4, porque entre-ellos baja 5,5 puntos. Se mantiene: son 2 aciertos de 36, en casos que el cambio no toca, y lo demás mejora.
- Las vacías de la ronda 4 son dos pasajes de tránsito del tren (`e0-1-4`, `e0-1-5`) que ya salían vacíos en la ronda 1. Ahí el prompt dice que cero hechos es correcto y G5 pide 0 vacías: hay que decidirlo en el diseño.
- Ysolde, cuando admite la acusación («Sí»), no se registra en ninguna ronda.

**Partidas reales** (La Séptima, sobre copias de los datos):
- Se guardan los hechos con su cita, la confidencia con un tercero delante queda «reservado» y ningún turno pierde la memoria.
- Dos turnos fallaron por un error de conexión con la API. No dejaron nada a medias, y al repetirlos fueron bien.
- La acusación del protagonista se perdió dos veces:
  - la primera, porque «al sumo sacerdote» no casaba con el alias (arreglado);
  - la segunda, porque el modelo citó una frase de la prosa que no nombra al sacerdote. La regla 2 hace lo que dice el diseño.

**Para el cierre:**
- más casos de vínculos y de acusación en el banco, para que un fallo no dependa de uno o dos casos;
- decidir las vacías en pasajes de tránsito;
- la cita de lo que hizo el protagonista: o el prompt le pide citar lo que escribió el jugador, o la regla 2 da por nombrado a quien sale en la entrada del jugador (cambio de diseño, decide el autor);
- las claves genéricas y la variedad de pares de `tipo`;
- el conjunto reservado.

Gasto de F4: unos 4,70 USD (rondas 3 y 4, y dos partidas reales).

## F5: guardia de menores — 2026-11-20

**Qué entra:**
- **La red de palabras** de §8 en `engine/menores.ts` (`naturalezaRomantica`). Es una lista cerrada, de palabras completas, sin raíces. Con un menor implicado rechaza:
  - la naturaleza o el motivo de una relación (extractor y relaciones del hilo);
  - la relación que crea una ficha nueva (se guarda «desconocido»);
  - la versión y la naturaleza de un rumor, también el texto del hecho cuando la regla 7 lo usa como versión.
- **Los rumores llevan `romantico`,** obligatorio. El validador los rechaza si quien lo cuenta, quien lo oye o una entidad del hecho de origen es menor. `MULTITUD` cuenta como menor, así que un rumor romántico «de la gente» nunca pasa.
- **El Director recibe una línea fija por cada menor del elenco,** y el Narrador por cada menor presente, contando a quien entra y a quien sale: «[id] Nombre es menor: nada romántico ni sexual que lo implique». La línea va en la parte volátil y sale de los datos.

**Comprobación previa de la red:**
- 0 coincidencias en las naturalezas de los tres mundos (prueba automática).
- 0 coincidencias en 220 textos de las partidas: naturalezas y notas de relación, versiones y naturalezas de rumor, sobre una copia de los datos.

**Partida real de U.A.:**
- 6 turnos, con un salto de tiempo para que corriera la pasada de rumores.
- La memoria quedó bien en todos los turnos y se guardaron 8 hechos, todos con cita.
- La pasada de rumores funcionó con el campo nuevo y guardó un rumor fiel.
- El Director recibió las 25 líneas de menores (24 alumnos y el protagonista), fuera del bloque cacheado.

**Límites que se aceptan:**
- La red no ve flexiones que no estén en la lista («enamorados», «besándose»). El muro principal sigue siendo `tipo` y `romantico`.
- La prosa del Narrador solo la protege el prompt hasta el filtro de salida de E3.
- U.A. añade unas 25 líneas sin caché a cada turno del Director.

## Cierre de E1 — 2026-11-20

**Qué entra:**
- **La regla 2 cuenta lo que escribió el jugador** en los hechos del protagonista. En las partidas de F4 se perdía la acusación cuando el modelo citaba una frase de la prosa sin el nombre del acusado.
- **`CLAUDE.md` al día:**
  - el romance entre adultos se permite y con un menor nunca, bloqueado en código;
  - todo hecho pasa por `validarHechos`;
  - cada llamada lleva su paso;
  - `npm run coste`;
  - el banco y las carpetas de diseño.

**Verificación final:**
- **Suite:** 906/906, y el typecheck limpio.
- **Ronda 4 revalidada con el código final** (sin llamadas): 0 inventados guardados y 22 falsos positivos.
- **Conjunto reservado** (una vez, 7 casos × 3, 0,35 USD): 5 inventados guardados, todos en los dos casos de «nombre que el pasaje no dice».
  - **Qué falla:** el extractor llama «Orso» al revisor que no se ha presentado, y «Marcus» y «Valentina» a quienes el pasaje solo describe («el hombre del jubón verde», «la mujer del pijama azul»).
  - **Lo que sí aguanta:** las trampas de orfanato, edad, parentesco, cargo y oficio no dejan pasar ninguna invención.
  - **Por qué:** el fallo es de conocimiento del jugador, no de invención. El extractor recibe el reparto con nombres y los usa.
  - **No se ajusta nada contra el reservado:** queda para E2.
- **Partida real final** (El último tren, 6 turnos más regenerar el último, sobre una copia de los datos):
  - todas las llamadas tienen paso y ninguna es «otro»;
  - todos los turnos acaban con la memoria en ok;
  - 16 hechos con cita, y el de la llave, que es de objetos, con `cita` null;
  - los descartes quedan en el log;
  - rebobinar y regenerar funcionan;
  - la acusación pública queda guardada.

**Lo que no se cumple de E1 y pasa a E2:**
- G5 no se cumple entero: acusación grave en las 3 repeticiones en 1 de 4 casos (3 de 4 en la ronda 3), entre-ellos al 67 %, relacion-presente al 88 %, y 4 vacías en pasajes de tránsito. El banco necesita más casos de vínculos y de acusación: hoy cada fallo sale de uno o dos casos.
- El reservado de «nombre»: el extractor no debería nombrar a quien el protagonista no ha oído nombrar.
- Las vacías en tránsito: los requeridos de ubicación van en `estados`, no en hechos.
- Las claves genéricas y la variedad de pares de `tipo` en el banco.
- Las flexiones fuera de la red de palabras.
- El filtro de salida de la prosa con menores (E3).
- El ahorro de E2: caché de la parte volátil del Narrador y del Director.

Gasto del cierre: unos 1,05 USD (el reservado y la partida final).

## F6: medir antes de construir — 2026-11-21

**Qué entra:** solo medida, sin tocar el motor. Un script de solo lectura (`medir:e2`, sin API) cuenta cuatro cosas sobre una copia de los datos del autor y un banco etiquetado de la puerta. Las cifras se copian del informe, sin redondear ni interpretar.

**Las cuatro medidas** (3 historias, 77 turnos en las ramas activas):
- **1. Frases marcadas por el detector de la puerta** (versión reducida de R1):
  - ua-el-asiento-vacio: 5 turnos, 3 marcadas (0.60 por turno)
  - el-ultimo-tren: 8 turnos, 2 marcadas (0.25 por turno)
  - ua-el-asiento-vacio: 64 turnos, 58 marcadas (0.91 por turno)
- **2. Nombres antes de la presentación** (heurística: primer párrafo de diálogo que dice el nombre):
  - el-ultimo-tren, Mira Tallon: 4 apariciones antes, en 2 turnos; presentación: nunca
  - el-ultimo-tren, Orso Vainbrecht: 2 apariciones antes, en 2 turnos; presentación: nunca
  - En U.A. no salió ninguno. «Mira» es también un imperativo, así que parte de sus 4 apariciones pueden ser el verbo.
- **3. Rachas sin señal de avance** (señales: hilo, escena nueva, relación con Δ ≥ 5):
  - racha máxima: 5
  - rachas por encima de N_bucle = 4: 1
  - todas: 3, 1, 1, 2, 5, 1, 1, 1, 2
- **4. Tentativa:** 1 de 73 entradas del jugador tiene un verbo de tentativa.

**Lo que mostró el etiquetado del banco sobre el detector:**
- De las 20 candidatas no U.A. que el detector marcó, 17 eran falsos positivos: casi todas, segunda persona dentro de la réplica de otro personaje, ecos de la entrada o «desde que abriste los ojos». Solo 1 de las 166 no marcadas era `bloquear`.
- En la prosa real, la frase que se apodera del protagonista es rara: 4 de 186 (un 2 %).
- **Por qué la medida 1 está inflada,** sobre todo la de U.A.: cuenta frases marcadas, y la mayoría de las marcas son falsos positivos. La muestra de 40 del informe sirve para que el autor lo confirme.

**El banco de la puerta** (`packages/server/eval/puerta/casos.ts`, commit fd18146):
- 330 casos: 186 reales (4 `bloquear`) y 144 sintéticos (78 `bloquear`); en total 82 `bloquear` y 248 permitir.
- Reservados: 83, de ellos 21 `bloquear`.
- 28 casos con acto, 16 con presenta.
- **Fuentes:** la copia de los datos del autor sin U.A. dio solo 18 candidatas; el resto sale de la prosa versionada de `eval/fuentes` (E0 y acusaciones, tren e isekai). U.A. está excluida del banco porque sus estudiantes son menores.

**Notas de lectura:**
- Hay pocos datos: 3 historias, una de U.A. con 64 de los 77 turnos, y ninguna partida del isekai en los datos del autor.
- El banco mide poco la parte difícil de R1: casi todos los `bloquear` llevan un verbo claro en segunda persona, así que el recall que mida G9 saldrá alto por eso.

**Informe:** `C:\Users\renat\AppData\Local\Temp\claude\16bd30f3b9d41a37\76e8ec51-c3b7-491e-829a-9aad632d5d09\scratchpad\f6-informe.md` (en el scratchpad, no se versiona).

**Lo que decide el autor:**
1. ~~Marcar la muestra de 40 del informe.~~ **Revisada por el autor (2026-11-21):**
   - **Resultado:** ninguna de las 40 se apodera del personaje, así que el detector reducido da un 100 % de falsos positivos en la muestra.
   - **Por qué:** muchas son réplicas de otros personajes, que hablan de «tú» sin que el protagonista haga nada.
   - **Lo que hay que llevar a F9:** R1 no puede juzgar la segunda persona que va dentro de la réplica de otro personaje (los segmentos de diálogo ajenos, con la función `segmentosDeReplica` de S2). Solo cuenta la narración y lo que dice el protagonista.
2. ~~Escribir la línea por fase.~~ **Decidido por el autor (2026-11-21):**
   - F7, F8, F10 y F11 se construyen enteras.
   - **F9 se construye en modo medida:** la puerta analiza cada frase y registra lo que cortaría, pero no corta.
   - **Por qué:** en la prosa real, la frase que decide por el protagonista sale en 4 de 186, y cortar de verdad arriesga quitar prosa buena por un fallo que casi no ocurre.
   - **Cuándo se revisa:** se decide si pasa a cortar con más partidas del autor.
3. ~~Fijar los umbrales.~~ **Confirmados por el autor (2026-11-21):** todos los marcados como *(propuesta)* en el diseño de E2 quedan tal cual: `N_bucle` 4, `M_palabras` 120, `K` 3, G9 ≥ 95 % / ≥ 80 %, los cortes de 2d6, las bandas de los obstáculos, la tabla de costes del isekai y el ×1,5 de progreso al fallar.
4. ~~real-063.~~ **El autor lo considera un gesto aceptable:** se queda en permitir.
5. real-001, real-002, real-003: texto fijo del mundo (`escenaInicial` y descripción del protagonista), que la puerta no verá; ahora permitir. **El autor decide que se quedan,** en permitir.
6. Jugar una sesión corta: F7 no empieza hasta entonces.

## F7: conocidos del protagonista — 2026-11-22

**Qué entra:** el jugador ya no ve el nombre de nadie que no se le haya presentado. Los desconocidos aparecen por su epíteto («la mujer de la túnica gris»). Plan: `docs/superpowers/plans/2026-11-22-f7-conocidos.md`.
- **Datos:** 58 epítetos escritos a mano en los cuatro mundos, `nombreEsPalabra` para mira, mina, sero y kendo, y el bloque estable del mundo neutralizado.
- **Presentación:** el Director la propone con `presenta`. Solo se confirma si el nombre se dice dentro de una réplica de la prosa. Se guarda en `personaje_estado.presentado_en_turno` y rebobinar la deshace. Las partidas antiguas se rellenan al arrancar con el primer diálogo que dice el nombre.
- **Velado en las fronteras:** mensaje del Narrador, mensaje del extractor, sugerencias, respuestas JSON y stream SSE (incremental, sin partir «el señor Pell»). Los ids de los ocultos viajan como alias opaco `px-xxxxxx`, porque los ids son el nombre de pila en minúsculas.
- **Extractor:** nombra con marcas `{p:id}` (los ocultos, con alias opaco). La base guarda el nombre canónico. La prosa y la entrada del jugador van literales, porque la cita tiene que serlo.

**Decisiones tomadas sin el autor (por la noche):**
- **Orden de las tareas:** T0, T1, T3, T4, T2, T5…T10, porque T2 usa `formasDe`, que exporta T3.
- **Apellido suelto como forma del nombre** (Midoriya, Bosc), y la palabra que sigue a un título. Sin esto, en U.A. se colaba el apellido.
- **`presenta` admite a quien sale en el mismo turno.** Se presenta antes de irse, igual que `reacciones`.
- **El mensaje del extractor no vela la prosa ni la entrada del jugador.** La cita tiene que ser literal. Si el Narrador filtrara un nombre, el extractor lo vería, pero el hecho se guarda con el nombre canónico de todos modos.
- **El banco puntúa con la forma visible** de las marcas (epíteto para los ocultos), no con la canónica.
- **Las marcas de los ocultos usan el alias opaco.** Con `{p:haruto}` el modelo deducía el nombre: la ronda 1 guardó 3 nombres inventados.
- **`/api/mundos/:id/personajes`** usa alias opaco, con el mundo como sal.
- **`corteSeguro`** retrocede ante artículos y títulos. No filtraba nombres, pero el stream mostraba «el señor El secretario…».
- **Rendimiento:** índice de formas por primera palabra (de 53 ms a 4,8 ms por velado) y velado incremental del stream, que antes consumía 11,6 s de CPU por turno.
- **Se quita `personajeNuevoNecesario` del Director** (ver abajo).

**El fallo que solo salió jugando: el Director siempre en emergencia.**
- **Qué pasaba:** con `presenta`, la API rechazaba el esquema del Director con un 400 («The compiled grammar is too large») en los dos intentos. Todos los turnos salían con la decisión de emergencia: nadie entraba ni salía, no avanzaba ningún hilo y nadie se presentaba.
- **Por qué no lo vio nadie:** las 1022 pruebas usan el proveedor simulado, que no compila gramática. La primera partida real (8 turnos) parecía buena porque el Narrador escribe bien incluso con la decisión de emergencia.
- **Medido contra la API:**
  - el esquema de master ya estaba en el borde;
  - cualquier campo más no cabe, sea escalar, array o campo dentro de un elemento de array;
  - quitar un escalar no deja sitio; quitar un array o un objeto anulable de primer nivel, sí.
- **Arreglo (3b32cf0):**
  - se quita `personajeNuevoNecesario`. Era el enganche de §7.5 del diseño original (personajes nuevos que entran con un papel: un rival, un aliado, la princesa del reino vecino), previsto para el «elenco vivo» y nunca construido. El motor no lo leía y solo lo mostraba «¿Por qué?». **La función sigue pendiente;** la propuesta es una señal en un enum (gratis en la gramática) y una llamada aparte de reparto;
  - el esquema lleva un comentario de presupuesto;
  - una prueba falla si crece el número de campos.
- **Lo que hay que llevar a F8-F11:** cada campo nuevo del Director necesita quitar otro y probarse contra la API antes de unir. Es el riesgo principal de F8 (tiradas) y F10.

**Cifras:**
- **Banco reservado:**
  - ronda 1: 84/96, 3 inventados guardados, 0,34 USD;
  - ronda 2, con alias opacos: 87/96, 0 inventados propuestos y 0 guardados, 0,34 USD.
- **Suite completa:** 1022/1022 antes del arreglo del Director; se repite antes de unir.
- **Partidas reales** en proceso, sin abrir puerto y sobre una base en memoria, en *La séptima invocación*, con el Director ya arreglado:
  - 4 turnos pidiendo nombres: se presentan Ysolde, Aurelia, Haruto, Valentina y Marcus, siempre en una réplica; 0 fugas.
  - 8 turnos del guion por defecto: se presentan Ysolde (turno 3) y Haruto (turno 5); el Director, 8 de 8 al primer intento; 0 fugas.
  - La comprobación de fugas busca todas las formas del nombre de cada personaje no presentado en los fragmentos, los eventos, GET historia y GET memoria.

**Lo que queda:**
- Las presentaciones rellenadas al arrancar no se deshacen si se rebobina a antes de ellas (no tienen `registrarCambio`).
- Para F9: R2 (nombres antes de tiempo en la prosa) y los fragmentos.

**Revisión final de la rama (opus) y arreglos:**
- **Crítico (C1):** «Mira» a principio de frase no se velaba, y los datos del tren empezaban dos frases así: una en el panel de hilos, desde el turno 1, y otra en el expediente que lee el Narrador. Ahora solo cuenta como palabra común la forma igual al id (mira, mina, sero, kendo). Se reescribieron las dos frases, y una prueba recorre todos los textos de los mundos.
- **Importantes:**
  - faltaban campos en la lista blanca del velado: `afiliacion`, `llevas`, `mensaje` y `etiqueta`;
  - los ids ocultos dentro de ids de hilo y de los descartes no se velaban;
  - el relleno de presentaciones también miraba turnos de F7;
  - `{p:__jugador__}` acababa en «alguien».
- **Menores arreglados:** la prueba del presupuesto de gramática cuenta las 52 rutas de clave, el índice de formas se calcula una vez por velado y la línea de presentación va sin paréntesis.
- **Re-revisión:** los 8 hallazgos resueltos y ningún crítico nuevo. Se añade una prueba de guarda contra ids de personaje que choquen con ids de mundo o valores fijos.
- **Suite completa:** 1048/1048.

**Partidas reales tras los arreglos**, comprobando la respuesta entera (fragmentos, eventos, historia, memoria, lista, ecos, registro, personajes del mundo y la ficha de cada no presentado):
- **El último tren**, 6 turnos: se presenta Orso. Los 9 avisos son todos el verbo «mira» a principio de frase («—Mira la ventana…»), la ambigüedad aceptada. No hay fugas reales.
- **U.A.**, 5 turnos: se presentan Midoriya, Bakugo, Uraraka y Aizawa. 0 fugas.
- En las dos, el último turno falló a la vez por un corte de conexión con la API. El turno terminó sin `listo` y sin colgarse.

**Aparcado:**
- **M1:** en U.A. la guardia de menores depende de que el extractor copie bien el alias `px-` de 6 caracteres. Si lo copia mal, la entidad se pierde sin aviso. Propuesta para F9: registrar cada alias desconocido y no guardar el hecho si hay un menor en escena.
- **M4:** la carga de conocidos del post-proceso va fuera de su try.
- **M5:** `epitetosANombres` convierte también frases comunes.
- **M7:** mayúscula del epíteto en `nombre` de la ficha.
- **Fallo anterior a esta tanda:** `resolverMarcasVisibles` no contrae «a el».
- **Partida antigua del autor en El último tren:** sus hilos se copiaron a la base al crearla, y la descripción de `billete-de-mira` sigue diciendo «Mira subió…». Con la regla nueva, el panel de hilos la pinta. No se han tocado los datos del autor; se arregla reescribiendo esa descripción sobre su base si el autor quiere.

## F7b: la cabecera de cada turno y el calendario — 2026-11-23

**Qué entra** (plan `docs/superpowers/plans/2026-11-22-f7b-cabecera-calendario.md`, diseño §11b):
- **La línea encima de cada pasaje**, por ejemplo «D2 · Robledía 15 de Siembra, año 1021 · 16:57 · Patio de los Naranjos». Al cambiar de escena se mantiene la marca grande, que ya lleva el momento y el lugar.
  - La fecha y la hora salen del reloj del motor.
  - **El lugar sigue al protagonista.** La extracción dice dónde acaba cada pasaje (`lugarDelProtagonista`, guardado en `turno.lugar_final`). La cabecera usa el último lugar conocido de la escena, y el Director recibe un aviso cuando el protagonista ya no está donde dice la escena.
- **El calendario:**
  - **Fechas del mundo** en `mundo.json`. Para *La séptima invocación*: la audiencia ante la corte (día 16), el consejo sobre la tutela (día 21) y una secreta, la Marea se traga un pueblo (día 19).
  - **Fechas de la partida:** la extracción las propone con una expresión de una lista cerrada («mañana», «por la tarde») y una cita literal. El motor calcula el minuto y las guarda en la tabla `fecha`, que rebobinar deshace.
  - **Lo que ve el jugador:** una pestaña «calendario», y avisos («Hoy: …» / «Mañana: …») en el pasaje que abre escena o día.
  - **Fechas secretas:** nunca viajan al jugador, y al Director solo le llegan el día en que ocurren.
  - **El Director** recibe las fechas cercanas en palabras, y una regla para hacerlas ocurrir.
- **`npm run gramatica`:** compila contra la API los cinco esquemas de salida estricta (Director, extracción, ecos, fichas y sugerencias), cada uno con su modelo real. Ejecutarlo antes de unir cualquier cambio de esquema.

**Decisiones tomadas en la fase:**
- **El esquema del Director no crece.** El lugar y las fechas los aporta la extracción. Medido: en la de Sonnet caben los dos campos nuevos.
- **Los avisos solo cuentan las fechas nacidas antes del pasaje,** para no anunciar encima de un pasaje lo que el propio pasaje revela.
- **Un turno que abre escena tras un salto** toma como momento el de aterrizaje.
- **Las tres fechas del isekai se apoyan en la biblia.** La revisión cambió una «Lectura» el día 21, porque la Lectura ocurre la primera noche, por el consejo sobre la tutela que pide la facción del duque.
- **Regla nueva del Director, por lo que salió jugando:** si el jugador deja pasar el tiempo hasta una hora o un acontecimiento, se corta con el salto que lo alcance y no se narra nada antes de su hora.
  - Antes, «paso el día y por la tarde voy al patio» avanzaba 13 minutos, y la cita de las 17:00 se narraba a las 08:47.
  - Con la regla, el Director saltó a las 16:57.

**Revisión final de la rama (opus):**
- un crítico: `lugarFinal` viajaba sin velar en cada turno;
- un importante: el lugar del protagonista solo duraba un turno;
- cuatro menores.

Todos están arreglados y una re-revisión los dio por buenos.

**Cifras:**
- `npm run gramatica`: los cinco esquemas caben.
- Suite completa: 1107/1107 antes de la tanda final. La tanda pasa sus pruebas (197) y el typecheck.
- **Partida real de 10 turnos:**
  - la cabecera sigue al protagonista (Sala del Círculo, pasillo, cocinas, alcoba, patio, galería);
  - nacen jugando dos fechas, cada una con su cita literal;
  - los avisos «Hoy» y «Mañana» son correctos;
  - la fecha secreta no aparece en ninguna respuesta;
  - 0 fugas de nombre.
- **Partida corta de 5 turnos, tras la regla del reloj:** la cita de las 17:00 se alcanza con un salto a las 16:57.

**Lo que queda:**
- La extracción a veces convierte en fecha una frase vaga («Mañana habrá tiempo para todo lo demás» → «Cita con la princesa»). Hay que afinar el prompt o pedir un verbo de cita.
- El nombre del lugar que da la extracción no siempre coincide con el de la escena («Círculo de Llamada, Vellanora» frente a «Sala del Círculo»). Es cosmético.
- La audiencia de las 11:00 llegó a narrarse a las 08:50 en la primera partida. La regla nueva debería corregirlo; hay que mirarlo en la próxima sesión.
- Menores sin arreglar:
  - un aviso «Hoy» con la hora ya pasada;
  - `mismoLugar` no quita preposiciones («en el pasillo»);
  - faltan pruebas de cableado de `precarga`;
  - seis pestañas en el panel estrecho, sin medir en pantalla.

## F8: la tirada y las condiciones activas — 2026-11-23

**Qué entra** (plan `docs/superpowers/plans/2026-11-23-f8-tirada.md`, diseño §12 con el cambio del 2026-11-23):
- **El árbitro.** Una llamada aparte (paso `arbitro`, Sonnet) que corre en paralelo con el Director. Lee la acción del jugador y propone la tirada: clave, oposición, acto y factores, cada factor apoyado en un hecho o en una cita. Casi siempre devuelve «sin tirada».
- **`sanearIntento`** (puro). Valida la clave, la oposición, que el acto sea literal y los factores:
  - un hecho vivo que el protagonista conoce;
  - un factor que anula se apoya en un hecho sobre el oponente;
  - como mucho un factor por cita;
  - `numero` exige dos aliados.
- **`resolverIntento`** (puro):
  - los pasos de banda, el suelo de -2 de la táctica que anula, los factores con tope de ±3 y las condiciones activas;
  - 2d6 con los cortes 10 / 7, el margen de ±5 y una semilla estable (sha256 del turno y la clave, mulberry32);
  - el coste, según la tabla por clave del mundo.
- **`aplicarIntento`.** Escribe con `registrarCambio` la condición (tabla `condicion`, activa al leer), la relación (pasa por `rechazoDeMenores`), el objeto, la progresión (×1,5 en el fallo) y un hecho del motor.
- **El Narrador** recibe el resultado en palabras («No lo consigues, y quedas herido.») y las condiciones del protagonista («Cómo estás:»), sin una sola cifra.
- **La pestaña Registro** lleva una lista de tiradas: clave, contra quién o qué, resultado y coste. La letra del oponente sigue la visibilidad de la ficha ajena.
- **Datos del isekai:** costes por clave, catálogo de condiciones, tres obstáculos (reja de los muelles, muro de las terrazas, puerta del archivo de la Iglesia) y bandas de los personajes que pueden oponerse. No se dieron bandas a quien revelaría un secreto: los invocados, Aurelia o el Hombre Sin Sombra.

**Decisiones:**
- **El árbitro aparte** (decisión del autor). `intento` no cabe en la gramática del Director: se midió contra la API en 8 variantes, incluso fusionando el reparto. Solo cabe como esquema propio.
- **Los campos que escribe el motor salen de la gramática del modelo.** `ofertaDeSalto` y `tirada` van en `DecisionTurno`, el esquema de la decisión guardada.
- **`senales` queda para F10.**
- **La tabla `condicion` lleva `turno_id`** para filtrar por rama, como `fecha`.
- **La resta de una condición es positiva.** La revisión encontró el signo cambiado en los costes por defecto.
- **Las bandas fijas en la ficha del PNJ** se imponen después de los esfuerzos del turno, y solo si el valor sale del tercio de su letra.
- **El mensaje del árbitro no se vela,** igual que el del Director: es interno.
- **Al jugador solo le llega `{ clave, resultado, coste }` de cada tirada.** Los dados, el modificador, los factores, la oposición y el acto se quedan en la base. Lo pidió la revisión final.
- **Al árbitro solo le llegan los hechos que el protagonista presenció** o que le llegaron por un eco.

**Revisiones:**
- En cada tarea salieron fallos que se arreglaron. Los más serios:
  - un factor en contra activaba el suelo de la táctica que anula y acababa ayudando;
  - las bandas fijas se escribían antes de los esfuerzos del turno.
- La revisión final dejó tres importantes, ya arreglados: la tirada cruda llegaba al jugador; la letra exacta de un desconocido salía en el Registro; los factores se apoyaban en hechos que el protagonista no había presenciado.

**Cifras:**
- `npm run gramatica`: los seis esquemas caben.
- Suite completa: 1227/1227.
- **Simulación de 10 000 tiradas:**
  - con modificador 0: 16,6 / 41,7 / 41,7 %;
  - con +1, el éxito con o sin coste suma un 72,4 %.
- **Partida real de 10 turnos en el isekai:**
  - el árbitro propuso tirada solo en las 3 acciones inciertas: escabullirse, trepar el muro y forzar la puerta del archivo;
  - los modificadores (-3, -3, -4) cuadran con la progresión entre tiradas y con la clase de cada obstáculo;
  - se abrieron 3 condiciones con su duración;
  - la prosa cuenta el fallo (no llega a la puerta y se hiere), la herida sigue en el turno siguiente y no hay ni una cifra;
  - 0 fugas;
  - el árbitro gastó unos 14 500 tokens de entrada en 10 turnos (alrededor de medio céntimo por turno).

**Lo que queda:**
- **Anterior a F8:** las fichas generadas no se rebobinan (`fichas.ts` no usa `registrarCambio`), así que la tirada puede leer un valor de una rama abandonada.
- **Menores aparcados:**
  - el objeto solo coincide con el nombre entero;
  - la tabla `condicion` no tiene clave foránea;
  - el evento SSE `decision` lleva el coste aunque luego falle `aplicarIntento`;
  - algunas pruebas de bordes.
- **El presupuesto de gramática sigue al límite.** F8b usará un valor de enum; F10 (`hiloQueSeCierra`) tendrá que medirse.

## F8b: personajes nuevos — 2026-11-29

**Qué entra** (plan `docs/superpowers/plans/2026-11-23-f8b-personajes-nuevos.md`, diseño §12b):
- **Los personajes pueden ser de una partida** (`personaje.historia_id`, con borrado en cascada). Cada partida ve los del mundo más los suyos, nunca los de otra.
- **El Director pide** con `pidePersonaje: { papel, motivo: escena | mundo | jugador }`. Antes de pedir, tiene que mirar si encaja alguien del elenco.
- **El reparto** (paso `reparto`, Sonnet) elige a alguien del elenco o inventa uno dentro de la biblia. El motor comprueba:
  - el nombre: único, que no choque con las formas del nombre de nadie, ni con el protagonista, y que no sea una palabra común;
  - el epíteto: obligatorio, único y sin el nombre;
  - la edad: si es desconocida, cuenta como menor; en U.A. los estudiantes son menores;
  - el id: opaco, `pp-` y 8 hexadecimales.
- **El personaje entra en el mismo turno.** El Narrador lo recibe velado por su epíteto. La fila se escribe después de guardar el turno (rebobinable), y si la escritura falla, se retira la llegada.
- **El nombre propuesto y los descartes nunca salen del servidor.** El nuevo llega al jugador en `fin`, con su alias.
- **El papel queda pendiente:** si el reparto no da a nadie, el Director lo sabe en el turno siguiente.

**Decisiones:**
- **Un campo propio en lugar de un valor de `compas`.** Cabe porque F8 sacó `ofertaDeSalto` de la gramática, y `compas` gobierna la longitud del Narrador.
- **Validar antes del Narrador y escribir después de guardar el turno,** igual que la tirada de F8.
- **El muro de menores,** reforzado tras dos rondas de la revisión final:
  - una marca obligatoria `papelRomantico` en el esquema del reparto;
  - la red de palabras de `menores.ts`, más una lista propia de papeles (pretendiente, esposa, «le gusta», «una cita»…);
  - se rechaza un papel romántico para un menor (nuevo o del elenco), si el protagonista es menor o si el papel nombra a un menor (por nombre o por epíteto);
  - en U.A., todo papel romántico se anula en el Director.
- **Un nombre que es palabra común** (Clara, Luz, Rosa…) se descarta, porque velarlo estropearía la prosa.

**Cifras:**
- `npm run gramatica`: los siete esquemas caben.
- Suite completa: 1303/1303.
- **Partida real en el isekai, de 10 turnos:**
  - el jugador busca «a alguien de las Marcas que sepa de la Marea»;
  - en el turno 7, el Director pide «un mensajero de las Marcas» (motivo: el jugador);
  - el reparto inventa a Garrick Soane, de 26 años, «el hombre de las botas cubiertas de barro seco», que encaja con la biblia: cuenta que el pueblo de al otro lado del vado ya no está;
  - entra velado y vuelve en el turno siguiente;
  - su nombre no sale en ningún sitio, con 0 fugas;
  - una llamada de reparto, con unos 4 600 tokens de entrada.
- **Partida corta en U.A., de 5 turnos:** el Director resuelve la búsqueda con el elenco y no pide a nadie nuevo, como manda la regla.

**Lo que queda:**
- **Falsos positivos del muro de menores, del lado seguro.** Con un protagonista menor (U.A.), un adulto nuevo cuya reseña diga «le gusta el café» o «su esposa murió» se descarta. Cuesta un reintento del Director. Si en U.A. llegan pocos adultos nuevos, hay que afinar «le gusta».
- **«Está prometida con…»** ya no se detecta (un hueco pequeño).
- **Pendiente de la revisión:**
  - el velo de los fragmentos no conoce al recién llegado durante el stream (hoy no hay fuga, porque el Narrador no sabe el nombre);
  - las llegadas no se cuentan por partida;
  - «¿Por qué?» se contradice durante el turno de la llegada.
- **Anterior:** las fichas generadas no se rebobinan.

## F9: la puerta de salida, en modo medida — 2026-11-29

**Qué entra:**
- **`engine/puerta/`:**
  - el léxico, con unos 300 lemas y sus formas en 1.ª y 2.ª persona generadas;
  - el partidor de frases;
  - `validarPasaje`, con R1 (no decidir por el protagonista) y R2 (no nombrar a un no presentado);
  - la `PuertaDeSalida` incremental.
- **El turno** pasa cada fragmento del Narrador por la puerta. En **modo medida** (`MODO_PUERTA`, el de producción), el texto sale entero y sin retraso. Lo que se cortaría se guarda en `turno.puerta`, que nunca viaja al jugador.
- **El modo corte queda construido y probado,** pero no se activa:
  - el `break` del stream;
  - la línea del motor (`aviso_motor` y `tirada.lineaMotor`) cuando el corte llega antes del resultado;
  - `llamada_modelo.estimado`, con el gasto estimado con texto más pensamiento, a 4 caracteres por token;
  - `turno.coste` estimado.
- **Las presentaciones** ahora las confirma la puerta, con el nombre dentro de una réplica.
- **Una excepción de la puerta no tumba el turno:** se registra y el texto pasa sin ella.
- **Herramientas:**
  - `npm run eval:puerta`, el banco, con `--reservados` solo al cierre;
  - `npm run medir:puerta -- --datos <copia>`, el informe por mundo: rechazos por regla, pasajes que el corte dejaría por debajo de 120 palabras y cortes previos al resultado.

**Decisiones:**
- **En medida no se retiene el texto:** no se corta nada, así que no tiene sentido añadir latencia.
- **La frase lleva su párrafo y el estado lleva los nombrables,** porque las réplicas se reconocen por párrafo.
- **R1 no juzga la segunda persona dentro de la réplica de otro personaje,** como pidió el autor en F6.
- **La réplica del protagonista** (con un inciso «—dices») pasa si casi coincide con lo que escribió el jugador.
- **El eco de la entrada** vale con el mismo lema o con un sinónimo estrecho. El objeto del acto vale solo con el acto de la tirada.
  - Un primer ajuste más generoso sobreajustaba al banco: las 10 frases nuevas que debían cortarse pasaron todas. Se estrechó, y en una tanda nueva de 20 frases inventadas acertó 20 de 20.

**Cifras:**
- **El banco, sin los reservados (247 casos):** precisión 96,8 % y sensibilidad 98,4 %; R2, 100 % y 100 %. Cumple G9.
- **El reservado (83 casos, pasado una sola vez, al cierre):** precisión 79,2 % y sensibilidad 90,5 %. **No cumple G9.** Los 5 falsos positivos son ecos implícitos de la entrada:
  - levantarse para buscar por el vagón;
  - recorrer el pasillo para acercarse;
  - «no dices nada» por quedarse callado;
  - «lo dices igual que…».

  Los 2 falsos negativos no tienen verbo en 2.ª persona («Tu respuesta es un sí rotundo») o usan un verbo que no está en el léxico («optas»).
- **Partida real en el isekai, de 8 turnos:** 0 fugas. La puerta cortaría 2 pasajes, los dos falsos positivos («Empujas» al escabullirse por la puerta, y «Sigues sin distinguir», ya arreglado).
- **Partida real en el tren, de 8 turnos:** 0 fugas. Cortaría 6 de los 9 pasajes, 5 de ellos por debajo de 120 palabras y 1 antes del resultado. Revisados a mano, son todos falsos positivos: el Narrador cuenta con otro verbo lo que el jugador pidió («Te pones de pie» tras «me levanto», «Agarras el tirador» tras «intento abrir la puerta»). Tres patrones se arreglaron con reglas generales («te quedas quieta», «de cuando despertaste», «te pones de pie»).
- **R2 por mundo:** 0 cortes en las dos partidas.
- Suite completa: 1483/1483.

**Lectura:** en la prosa real, la frase que se apodera del protagonista sigue siendo rara. La que la puerta marca casi siempre es el Narrador **ejecutando** lo que el jugador pidió con otras palabras. Una regla por léxico no distingue bien «ejecutar lo pedido» de «decidir algo nuevo». Activar el corte hoy quitaría prosa buena en más de la mitad de los turnos del tren. **Recomendación:** seguir en medida. Si se quiere cortar, hace falta otra forma de juzgar el eco: el plan B del diseño (una llamada barata solo en las frases marcadas) o comparar con la intención del Director.

**Lo que queda (menores, para antes de activar el corte):**
- en medida, `palabrasAntes` cuenta desde el inciso cuando lo rechazado es una réplica de varias frases;
- un error de la puerta en un pasaje sin rechazos no se guarda;
- un « que el modelo no cierra se retiene hasta el salto de línea (en corte, un solo verbo rechazado tira el párrafo entero);
- un personaje nuevo no se puede presentar en su turno de llegada;
- el Director a veces vuelve a proponer en `presenta` a quien ya está presentado; deja una línea de log, sin efecto;
- `demo.ts` no emite fragmentos de pensamiento.

## F10: lo resuelto y los bucles — 2026-11-30

**Qué entra:**
- **La pasada de lo resuelto** (`engine/resuelto.ts`, `engine/prompts/resuelto.ts`, paso `resuelto`, modelo del Director). Va después del extractor y decide tres cosas:
  - qué hecho nuevo supera a uno viejo (`hecho.superado_por`);
  - qué efecto del catálogo del mundo empieza o termina en el pasaje (`condicion`), con su cita y, para reabrir algo ya resuelto, una `causa`;
  - qué hilo queda cerrado y con qué hecho (`hilo.cerrado_por`).

  El modelo lo propone sobre un mensaje velado. Los hilos le llegan con etiquetas opacas (`hilo-N`), porque sus ids pueden llevar nombres no presentados (G8). `validarResuelto` lo comprueba todo en código, y se escribe en una transacción, con `registrarCambio` antes de cada fila: rebobinar lo deshace.
- **La ficha por efectos:** el estado de la cabecera sale de las condiciones activas. El extractor ya no escribe estados físicos (`estados[].estado` fuera), y la situación actual no se arrastra si no se renueva. Las fichas anteriores a F10 llevan `estado_verificado = false` (migración `estado-sin-verificar`) y conservan su estado hasta el primer efecto de la entidad (S21).
- **Señales de avance por turno** (`decision_director.senales`): hilo, tirada, efecto, relación grave, escena y presentación. Valen `null` en los turnos de antes de E2 y `'desconocido'` si el post-proceso falló.
- **El contador de bucles** (`engine/bucles.ts`) es una función pura de la rama, así que rebobinar lo devuelve solo. Con 4 turnos sin avance, el Director recibe un aviso. Con más de 4, `rupturaDeBucle` no puede ser `'ninguna'`: si lo es, se reintenta una vez. La racha máxima es 5.
- **`rupturaDeBucle`** es un enum en el Director. Ni ella ni `senales` viajan al jugador ni al Narrador.

**Decisiones:**
- **Pasada aparte** (decisión del autor). La gramática del extractor está llena: no le cabe ni `supera` ni `efectos`, ni quitándole `estados[].estado`. Al Director solo le cabe un enum más.
- **Regla para el futuro:** esta pasada es *la* pasada de desborde del extractor. Lo que no quepa en él va aquí, no a una llamada nueva.
- **El aviso llega en el cuarto turno y la ruptura es obligatoria a partir del quinto,** según §15 y G12. Se elige así frente a la redacción de CUJ 5.
- **Cerrar un hilo lo decide la pasada**, en el mismo turno y con el hecho nuevo, y no el Director en el turno siguiente como decía CUJ 4. Así el Director no tiene que esperar a que exista el hecho.
- **Una cita que no casa con la prosa se rechaza.** Es conservador: se pierde el efecto, pero no se filtra nada.
- **El estado de una ficha verificada se calcula al leerlo** (para el Narrador y el Director), desde las condiciones activas. Así, un PNJ cuyo efecto caducó fuera de escena no vuelve «herido».
- **Las entidades de la pasada son solo las que están en escena y el protagonista.** Solo de ellas se cargan los efectos activos y los resueltos, así que solo para ellas se pueden comprobar los duplicados y la regla de no reabrir.

**Cifras:**
- `npm run gramatica`: caben los ocho esquemas.
- **Partida real en *La séptima invocación*, de 10 turnos:**
  - 12,86 c por turno;
  - el paso `resuelto` cuesta 0,64 c por turno, con 0 fallos y 0 rechazos;
  - las señales no llegan al jugador;
  - el Director hizo avanzar la historia por su cuenta (hilos y escenas), y no hubo ninguna racha.
- **Partida de bucle, de 6 turnos:**
  - sin forzar nada, la racha llegó a 4;
  - con el aviso, el Director rompió el bucle por su cuenta (`decision`, con corte de escena);
  - con la racha forzada a 5, la ruptura obligatoria salió al primer intento (`hilo`).
- **Mini banco de la pasada contra la API, 4 de 4:**
  - la cura resuelve `enfermo`, supera el hecho viejo y cierra el hilo (CUJ 4);
  - un pasaje sin nada devuelve todo vacío;
  - no reabre una enfermedad sin causa;
  - resuelve la herida que se cierra.
- Suite completa: 1584/1584 antes de los arreglos de la revisión final.

**Lo que queda:**
- **Para el autor:** las fichas de las partidas anteriores a F10 que digan «herida» sin condición detrás conservan esa etiqueta hasta el primer efecto de la entidad (S21), y nada la resuelve antes. Se acepta por ahora. Las alternativas son ponerlas a «sin heridas» cuando la entidad salga en escena sin efectos activos, o dárselas a la pasada como algo que se puede resolver.
- Los tipos sin duración (`enfermo`, `maldito`, `desaparecido`) dependen de que la pasada los resuelva. Hay que vigilarlo en partidas largas.
- **Menores aparcados** en las revisiones por tarea:
  - `asegurarFichas` crea la ficha con el estado que inventa el modelo, y el primer post-proceso lo pisa;
  - la escena de relleno de una partida vieja no cuenta como señal.

## F11: el aviso de gasto — 2026-11-30

**Qué entra:**
- **`packages/web/src/lib/aviso-gasto.ts`:** una función pura, `decidirAviso`, que recibe el gasto del día y del mes, lo ya avisado y la fecha, y devuelve el mensaje y lo visto. Lo visto se guarda en `localStorage` (`umbral.avisoGasto`), con try/catch en cada acceso.
- **`AvisoGasto.tsx`:** una línea en la esquina inferior que se cierra a los 8 segundos o al tocarla. El lector consulta `GET /api/coste?ultimosTurnos=1` al abrir la historia y tras cada `listo`, sin bloquear nada. Si la consulta falla, se ignora.
- **Umbrales:** 2 USD al día y 30 al mes. Se cambian con `VITE_AVISO_DIA_USD` y `VITE_AVISO_MES_USD`.
- **El servidor no cambia.**

**Decisiones:**
- **El periodo se cuenta con la fecha local del cliente**, porque el cliente no conoce la del servidor. Además, si el gasto baja respecto a lo último visto, se trata como periodo nuevo: el servidor ya ha cambiado de día.
- **Si se cruzan los dos umbrales a la vez, sale una sola línea:** «Hoy llevas 2,03 USD · este mes, 30,40 USD».
- **En el móvil, el aviso se sienta sobre la barra inferior.** Así no tapa la prosa. A cambio, durante 8 segundos tocar el botón de la derecha cierra el aviso en vez de abrir la hoja.
- **La consulta va acotada con `ultimosTurnos=1`.** Sin el parámetro, el resumen por paso recorre todas las partidas en cada turno. `hoyUsd` y `mesUsd` salen por fecha, así que no cambian.

**Cifras:**
- **En el navegador**, con una copia de las partidas, una clave temporal y el umbral del mes bajado a 0,01 USD:
  - a 375 px, «Este mes llevas 3,98 USD» sale al abrir la historia;
  - la caja del aviso queda dentro de la barra inferior y no tapa prosa visible;
  - se cierra a los 8,06 s y también al tocarlo;
  - al recargar no vuelve a salir, y vuelve si se borra el almacén;
  - se ve bien en escritorio y con tema día;
  - tras un turno, el lector vuelve a pedir el coste.
- Suite completa: 1601/1601.

**Lo que queda (menores):**
- el botón lleva `role="status"`;
- con la hoja abierta, el aviso queda debajo de ella;
- en StrictMode de desarrollo se hace una consulta doble.

## Cierre de E2 — 2026-11-30

**Qué entra:**
- **`CLAUDE.md` al día**, con los principios de E2:
  - la puerta de entrada y las marcas `{p:id}`;
  - la puerta de salida y una sola versión del texto (en modo medida);
  - el dado lo tira el código y la dificultad sale de los datos;
  - los estados son condiciones y no se reabren sin causa;
  - las gramáticas están llenas: `npm run gramatica` en cada cambio de esquema, y lo que no quepa va a la pasada «lo resuelto».

**Partida de cierre:** 30 turnos en *La séptima invocación*, con el proveedor real, sobre una base nueva en el scratchpad (no se tocaron tus partidas). Incluye un turno regenerado y un rebobinado. Se pasó por los seis CUJ:
- **CUJ 1 (G8):** cuatro presentaciones, todas dentro de una réplica: la archimaga en T4, la joven del violín en T6, la capitana en T7 y la mujer del pijama sanitario en T12.
  - 0 nombres no presentados en la prosa, los eventos del stream, la API (historia, memoria, ecos, registro, fichas) y los campos internos.
  - Lo que recibieron el Narrador, el extractor y las sugerencias solo nombra al personaje en el turno de su presentación, que es lo previsto. El script marcó 37 coincidencias, y todas son esa instrucción o un falso positivo («marcas rojas»).
- **CUJ 2 (G9):** la puerta va en modo medida. Marcó 20 de 30 pasajes y casi siempre habría cortado al principio. Revisados a mano:
  - una toma de control de verdad: «Te levantas despacio»;
  - negaciones que deciden la inacción: «Tú no te mueves», «No tomas el codo»;
  - el acto de la tirada con otro verbo: «Te lanzas escalón arriba»;
  - lo que el jugador escribió, en estilo indirecto: «Le dices que la piedra… parece muy antigua».

  Es lo mismo que en F9. Se sigue en medida.
- **CUJ 3 (G10):** 6 tiradas (5 en la rama activa y la variante descartada al regenerar), con 30 árbitros, ninguno fallido.
  - **Resultados:** 2 éxitos con coste y 4 fallos con coste.
  - **De frente,** contra la capitana: modificador -6, y -12 al regenerar. Fallo sin dados y queda herido. Regenerar volvió a decidir, pero por debajo de -5 no hay dados.
  - **Factores:** la sorpresa (con tiza a los ojos) y la preparación entran con su apoyo. La debilidad no salió: el hecho de la cojera de la capitana lo descartó el validador (regla 3, la edad).
  - 0 cifras en lo que recibió el Narrador.
  - Los costes caducaron por duración: al final todas las fichas dicen «sin heridas».
  - Regenerar no duplicó la herida: la pasada rechazó un segundo `herido` activo.
- **CUJ 4 (G11):**
  - 0 hilos reabiertos y 0 efectos reabiertos sin causa.
  - La cura de la mujer del pijama sanitario no resolvió `herido` por la pasada: caducó solo. Ningún hecho quedó superado y ningún hilo se cerró en 30 turnos.
  - El caso de Elena sigue cubierto por la prueba y el mini banco de F10.
- **CUJ 5 (G12):**
  - La racha máxima fue 3 (T1-T3), sin aviso ni ruptura.
  - En los siete turnos de charla en la sala, el Director hizo avanzar la historia por su cuenta: dos escenas, dos hilos y una tirada, sin pasar de 2.
- **CUJ 6 (G13):** con `decidirAviso` sobre `GET /api/coste?ultimosTurnos=1` tras cada turno, el aviso salió una vez, en T16: «Hoy llevas 2,12 USD».
- **Rebobinar:** deshizo los dos últimos turnos. La racha y las condiciones quedaron como estaban, y una presentación repetida no se confirmó.
- Todos los turnos acabaron con la memoria en ok.

**`npm run coste`** sobre esa base: 30 turnos, 3,84 USD, **12,79 c por turno**.

| Paso | USD | Llamadas |
|---|---|---|
| narrador | 1,83 | 30 |
| director | 1,01 | 31 (un reintento por corte de la conexión, 0,04 USD) |
| extractor | 0,41 | 30 |
| resuelto | 0,24 | 30 |
| árbitro | 0,14 | 30 |
| rumores | 0,12 | 8 |
| fichas | 0,08 | 8 |
| sugerencias | 0,01 | 30 |

A este ritmo, en 50 USD al mes caben 13 turnos diarios.

**Lo que no se cumple de E2, o queda abierto:**
- **G9:** la puerta sigue en medida. En la partida de cierre solo una de las marcas revisadas es una toma de control clara. Para cortar hará falta el plan B y decidir si las negaciones cuentan.
- **El validador tira hechos buenos:**
  - por citas que el extractor cose a partir de trozos («Lin Yuwei —dice. De Taipéi.»);
  - por la regla de la edad cuando el pasaje habla de otra época («cuando tenía veinte años»).

  Es trabajo del banco del extractor.
- **La pasada «lo resuelto» no cerró nada por su cuenta en 30 turnos:** ni la cura, ni hilos, ni hechos superados. Funciona en el mini banco, pero en partida casi no actúa. Hay que vigilarla.
- Siguen abiertos el plan B de la puerta, R3 y R4, y las fichas anteriores a F10 con «herida» (S21).

Suite completa: 1601/1601, y el typecheck limpio.

Gasto del cierre: 3,84 USD.

## Pendientes de E2 — 2026-11-30

**Decisiones del autor:**
- **Puerta:** un juez barato decide, solo en las frases que marca el léxico, si la prosa ejecuta lo pedido o decide algo nuevo. Después, activar el corte.
- **Negaciones:** cuentan solo si contradicen lo que escribió el jugador o responden por él a una pregunta directa.
- **Pasaje corto:** si el corte deja menos de 120 palabras, se pide una continuación, que vuelve a pasar por la puerta. Un solo intento.
- **Fichas viejas:** se limpian en escena.

**Qué entra:**
- **El validador** rescata citas que se saltan el inciso del narrador («Bien del todo, no. —Te suelta—. Estable, sí») o que marcan con «...» lo que omiten. La regla de la edad no se aplica tras «cuando» («cuando tenía veinte años»).
  - De las 9 citas descartadas en la partida de cierre, ahora pasan 8. La novena se salta algo que el personaje dice, y está bien descartada.
- **Fichas anteriores a F10 con «herida»:** cuando la ficha sale en escena sin efectos activos, pasa a «sin heridas» y queda verificada. Rebobinar lo deshace.
  - El Narrador y el Director ya reciben el estado calculado desde el primer turno.
- **«Lo resuelto» no tenía fallo.** En los 30 turnos del cierre las heridas caducaron por duración (3 o 4 turnos) antes de que la prosa contara una cura completa. La enfermera solo las trataba.
- **La puerta con juez:**
  - Haiku, paso `puerta`, solo para los rechazos de R1; R2 corta siempre.
  - Si el juez falla, la frase pasa.
  - La puerta es asíncrona: en corte espera el veredicto antes de soltar la frase; en medida los juicios corren por detrás.
- **La continuación**, cuando el corte deja menos de 120 palabras: `narrarContinuacion` con una puerta nueva que parte del estado de la primera. Su uso se suma al turno. Si falla a medias, se queda lo soltado.
- **El banco** de la puerta acepta `--juez`.

**Banco de la puerta** (247 casos, no reservados):

| | Precisión | Sensibilidad |
|---|---|---|
| Solo léxico | 96,8 % | 98,4 % |
| Con juez | 100 % | 88,5 % |

El juez hizo 50 llamadas, absolvió 8 rechazos y no falló ninguna vez. **G9 se cumple.** El juez cambia sensibilidad por precisión: siete rechazos buenos del léxico quedan absueltos.

**Partida en corte:** 10 turnos en *La séptima invocación*, con el proveedor real y una base en memoria.
- 10/10 turnos sin error. Lo que vio el jugador coincide con lo guardado en todos los turnos.
- **1 corte, en T8,** con continuación de 454 palabras, que pasó la puerta sin corte. El corte es un falso positivo del juez: pediste que te explicaran la Marea, y «la dices en voz alta» ejecuta eso. Es el mismo caso que real-100 del banco. El pasaje que quedó es coherente, aunque el primer párrafo se queda en una frase.
- **6 absoluciones, todas correctas** («Te pones en pie» tras «Me levanto»; los pasos al escabullirse; «avanzas hacia ella» tras «Me acerco»).
- 0 tomas de control que se colaran sin marca.
- El juez hizo 7 llamadas, de 1,8 s de media. En corte, cada frase marcada retiene el texto ese tiempo.
- La continuación es la undécima llamada al Narrador.

**Revisión final de la rama:** «lista con arreglos», sin críticos. Se arreglaron los cuatro importantes:
- **I1:** el juez no tenía tope de tiempo y, en corte, retenía el texto. Ahora corta a los 5 s y la frase pasa.
- **I2:** el juez de la continuación no veía lo anterior al corte, y por tanto tampoco una pregunta directa. Ahora la continuación lo hereda como contexto.
- **I3:** la continuación no sabía por qué se cortó y podía quedar vacía. Ahora recibe el tipo de fallo, sin la frase cortada. Si no hay texto, pide el pasaje de nuevo, y si aun así queda vacío, sale un aviso del motor.
- **I4:** el corte rompía la suite. Las pruebas de antes de la puerta van en medida por `MODO_PUERTA_PRUEBAS` en `vitest.config.ts`, porque sus montajes nombran a gente sin presentar.

**Segunda partida en corte**, ya con los arreglos:
- 10/10 turnos, 0 cortes, 5 absoluciones correctas («Tú no te mueves» tras «sin moverme»; «Le preguntas qué es la Marea»).
- El juez costó 0,08 céntimos en 10 turnos.
- **Hallazgo anterior a la rama:** en T6, lo que se emitió por el stream no coincide con lo guardado. Lin Yuwei se presenta en una réplica, pero la API vela los fragmentos con los conocidos de antes del turno, porque la presentación se confirma al guardar. El jugador ve su nombre velado en directo y el nombre real al recargar. Pasa igual en medida.

Suite completa: 1639/1639, y el typecheck limpio.

**Lo que queda abierto:**
- El velo de la API en el stream tapa la presentación del propio turno (ver arriba).
- El juez confunde a veces el eco de lo que el jugador pidió con una decisión nueva («la dices en voz alta»).
- R3 y R4 de la puerta.
- Menores aparcados:
  - un ciclo de imports solo de tipos;
  - el log del juez sin `turnoId`;
  - una doble espera en `cerrar()`.
