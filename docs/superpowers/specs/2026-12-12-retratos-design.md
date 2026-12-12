# E3 · Retratos por emoción

Fecha: 2026-12-12. Estado: borrador para aprobación del autor.

## Para qué

El autor quiere ver reaccionar a los personajes mientras lee, como en OOC
(ooc.ai): una ilustración del personaje que cambia según lo que siente en la
escena. Es lo que más le enganchó de OOC. No copiamos su bloque de cifras
visible: el retrato es la única señal.

Éxito: al leer una escena de La Séptima, junto a cada personaje presente se ve
su retrato con la emoción que muestra el pasaje, cambia cuando el pasaje lo
justifica, y al abrir su ficha se ve en grande. Todos parecen la misma persona
en las 12 imágenes y todos parecen de la misma galería.

## Objetivos

- Retratos en el estilo de la galería OOC jhh
  (`w-img.org/ooc/jhh/htmls/character_gallery.html`), aprobado por el autor
  tras el piloto de Valentina (2026-12-12, `.retratos-piloto/valentina-ooc2/`).
- 12 variantes comunes por personaje y las propias de cada mundo.
- Mixto: los personajes del mundo se generan con un comando y el autor los
  revisa antes de que salgan en una partida. Los que nacen en partida se
  generan solos, en segundo plano.
- La emoción de cada turno la propone la pasada «lo resuelto» y la valida el
  código.

## Alcance de esta etapa

Decidido por el autor: **solo La Séptima**. Son sus 15 personajes, todos
adultos, por unos 13 USD, más los que nazcan en sus partidas. La partida real
de validación y la unión a `master` se hacen con ella. El último tren y U.A.
vienen después, con sus fondos y el piloto de menores. Hasta entonces, sus
personajes se ven como silueta, y eso tampoco rompe nada.

## No objetivos

- Retrato del protagonista. Nunca.
- Escenas con varios personajes en una imagen. Un personaje por imagen.
- Animación, voz o imágenes de lugares.
- «Respiros» (compás forzado por el motor): va después, en su propio diseño.
- Generar retratos mientras se escribe la prosa: el retrato cambia al terminar
  el pasaje (ver Enfoques).

## Antiobjetivos

Sería un fracaso aunque funcione:

- Que un retrato revele lo que el protagonista no sabe: un nombre, un id, o un
  personaje que aún no ha visto.
- Cualquier imagen sexualizada o romántica de un menor, o «enamorado» con un
  menor implicado.
- Que el personaje cambie de cara entre variantes, o que el estilo se vaya al
  anime genérico o al semirrealista, los dos rechazados por el autor.
- Que la imagen copie al personaje de la galería: su ropa, boina, flor, arnés,
  armas, ciudad o texto.
- Que un fallo de generación rompa un turno o deje la partida sin poder seguir.
- Gastar sin que `npm run coste` lo vea.

## Restricciones

- **Datos del prompt:** solo `anclaVisual`, la edad, `estiloVisual` y el
  bloque `retratos` del mundo. Nunca `expediente` ni nada que el jugador no
  pueda ver.
- **Alias opaco:** al lector llega una ruta con `aliasOpaco(id, historiaId)`
  (`engine/conocidos.ts`), nunca el id ni el nombre.
- **Filtrado en el servidor:** la ruta de la imagen solo sirve retratos de
  personajes que el protagonista ha visto en escena. Lo que no se manda no se
  puede pintar.
- **Rebobinar lo deshace:** la emoción de cada turno se escribe con
  `registrarCambio`, y su tabla entra en la lista blanca de
  `db/repos/efecto.ts`.
- **Gramática llena:** el campo nuevo de «lo resuelto» se comprueba con
  `npm run gramatica`. Si no cabe, se reduce, no se crea una llamada nueva.
- **Campos obligatorios:** en el esquema de «lo resuelto», los campos de cada
  objeto son obligatorios y el array nuevo lleva `.default([])`.
- **El post-proceso puede fallar:** si falla la emoción o la generación, el
  turno sigue siendo válido y el retrato se queda como estaba.
- **Coste visible:** cada imagen generada se registra en `llamada_modelo` con
  `etiqueta.paso = 'retrato'` y su precio, para que la cuente `npm run coste`.
- **Fuera de git:** las imágenes y las referencias de la galería, nunca en el
  repositorio.
- **Clave:** `GEMINI_API_KEY` en `.env`, leída por `cargarConfig`. Sin clave
  no hay retratos y nada falla.

## Enfoques considerados

Lo que cambia es quién elige la emoción de cada turno.

1. **La pasada «lo resuelto», después de la prosa.** Elegido por el autor. Se
   añade un campo a una llamada que ya existe, y CLAUDE.md dice que lo que no
   cabe en el extractor va ahí. El código valida la emoción contra el pasaje.
   Coste: el retrato cambia uno o dos segundos después de terminar la prosa.
2. **El Director, antes de narrar.** El retrato saldría con la prosa, pero la
   gramática del Director está llena (riesgo de 400) y la emoción se decidiría
   antes de existir el texto, así que podría contradecirlo. Descartado.
3. **Léxico en código, sin modelo.** Gratis e instantáneo, pero frágil: lee
   «no sonrió» como alegría y no distingue combate ni magia. Descartado.

Para generar, el autor eligió lo mixto: comando con revisión para los del
mundo y generación automática para los que nacen en partida.

## Catálogo de variantes

Ids estables y sin género. El archivo de cada variante es `<id>.png`.

| id | Momento | Referencia de pose de la galería |
|---|---|---|
| `neutral` | base: neutral, cansado o alerta según su `anclaVisual` | Smile, Serious y otra (solo estilo) |
| `alegria` | sonrisa cálida | Smile |
| `tristeza` | triste, mirada baja | Sad |
| `enfado` | enfadado, cuerpo girado | Angry |
| `miedo` | asustado, encogido | Flustered |
| `sorpresa` | sorprendido | Surprised |
| `enamorado` | rubor y mirada de reojo (ver Reglas) | Shy |
| `riendo` | riendo, sin objetos en las manos | Smile de otro personaje |
| `pensativo` | pensativo, de noche | Serious |
| `combate` | combate cuerpo a cuerpo | Close combat |
| `herido` | herido en combate | Hit in combat |

Son 11 filas y la base cuenta como `neutral`: el catálogo común queda en 11
más las propias del mundo. Las 12 de la memoria incluían una propia del mundo.
Cada mundo añade las suyas en `mundo.json`:

```json
"retratos": {
  "fondoDia": "palacio de piedra clara y vidrieras bajo cielo luminoso",
  "fondoNoche": "nave gótica de piedra oscura de noche, vidrieras",
  "variantesPropias": [
    { "id": "magia", "prompt": "…", "pose": "13", "fondo": "noche" },
    { "id": "magia-ataque", "prompt": "…", "pose": "13", "fondo": "noche", "soloEnCombate": true }
  ]
}
```

La Séptima: `magia` (descubrir o canalizar) y `magia-ataque` (su combate a
distancia). Un mundo sin bloque `retratos` no tiene retratos: no se generan ni los
personajes del mundo ni los que nacen en sus partidas. Así quedan El último
tren y U.A. en esta etapa.

## Cómo se genera una imagen

Técnica validada en el piloto (script y prompts finales del piloto en
`docs/superpowers/specs/2026-12-12-retratos-piloto.mjs`):

- **Modelo:** `gemini-3.1-flash-image`, 3:2 como la galería, unos 12 s y unos
  0,067 USD por imagen.
- **Base (`neutral`):** se le pasan tres ilustraciones de la galería solo como
  referencia de estilo, con el aviso explícito de no copiar personaje, ropa,
  armas, ciudad ni texto. El prompt lleva el estilo común, la descripción
  traducida de `anclaVisual`, la edad y el fondo de día del mundo.
- **Rasgos adultos** (personajes de 18 años o más): «cara adulta, mandíbula y
  pómulos definidos, con los MISMOS ojos grandes y brillantes de la galería».
  Pedir ojos más pequeños saca el estilo de la galería.
- **Emociones** (`alegria` a `pensativo`): primero la imagen de la galería con
  esa emoción, y al final solo un **recorte de la cara** de la base. Se pide
  «redibuja la PRIMERA imagen con su composición, cámara y pose, sustituyendo
  al personaje». Si se pasa la base entera, el modelo la retoca y copia su
  encuadre.
- **Acción** (`combate`, `herido` y propias): la imagen de la galería como
  pose y la base entera como identidad, con el fondo de noche del mundo.
- **Prohibiciones fijas en cada prompt**, porque son los fallos que se
  repitieron en el piloto:
  - Solo la ropa del personaje, sin chaqueta, bolso, vestido ni capa de la
    referencia.
  - Fondo explícito del mundo, nunca ciudad moderna.
  - Manos pequeñas en el encuadre y con cinco dedos.
  - Objetos improvisados descritos pieza a pieza.
  - Sin armas de fuego y sin texto.
- **Color de ojos y rasgos que el `anclaVisual` no fija:** el comando los
  elige una vez y los guarda en el manifiesto del personaje, para que sean
  iguales en todas las variantes. El autor puede cambiarlos al revisar.

### Hombres

Las 14 personajes de la galería son mujeres. El piloto solo probó a una mujer.
*Decisión del diseñador:* la primera tarea del plan es un piloto con un
hombre de La Séptima, de unos 0,90 USD, antes de construir. Si las poses de
la galería lo feminizan, las emociones de los hombres se describen solo con
texto, sin «redibuja la primera imagen».

### Menores

`esMenor` sale solo de los datos y lo desconocido cuenta como menor.

**En esta etapa los menores no tienen retrato** y se ven como silueta, tanto
los del mundo como los que nacen en partida. *Decisión del diseñador:* el
estilo sin referencias de la galería no está probado, y la generación
automática no tiene revisión humana. Antes de darles retrato hace falta su
propio piloto y una revisión del autor. Las reglas siguientes quedan para
esa etapa:

- Ninguna referencia de la galería, ni de estilo ni de pose. Solo el texto de
  estilo, su `anclaVisual` y la ropa de su mundo.
- Prompt con «proporciones de su edad, ropa recatada, nada sexualizado».
- `enamorado` no se genera nunca para un menor.
- En U.A. casi todos los estudiantes son menores.

## Dónde se guardan

- **Retratos del mundo:** `retratos/<mundo>/<personajeId>/` en la raíz del
  repo, ignorada por git. Dentro va un `<variante>.png` por variante, el
  recorte de la cara (`cara.png`), la lámina (`lamina.jpg`) y un
  `manifiesto.json`. El manifiesto guarda los rasgos fijados, la fecha, el
  modelo, las variantes aprobadas y un hash del `anclaVisual` usado.
- **Referencias de la galería:** `retratos/_referencias/`, también ignorada
  (ver Nota abierta).
- **Retratos de personajes nacidos en partida:** junto a la partida, en
  `packages/server/datos/retratos/<historiaId>/<personajeId>/`, y se borran al
  borrar la partida. Si se rebobina el turno en que nació el personaje, sus
  imágenes se quedan huérfanas pero inofensivas, porque nadie las sirve. La
  limpieza se hace al borrar la partida.

## El comando para los personajes del mundo

`npm run retratos -- <mundo> [personajeId] [--paso base|variantes|rehacer <id>]`

1. `base`: genera `neutral.png`, recorta la cara, guarda los rasgos en el
   manifiesto y abre la base para que el autor la vea.
2. Si el autor la rechaza, la repite con `--paso base`. Si la aprueba, la
   marca con `--paso variantes`.
3. `variantes`: genera el resto del catálogo y las propias del mundo, monta la
   lámina y la abre.
4. `rehacer <id>`: repite una sola variante.
5. `aprobar`: marca el personaje como aprobado en el manifiesto, después de
   ver la lámina. *Decisión del diseñador:* se aprueba el personaje entero, no
   variante a variante. Lo que haya que corregir se corrige con `rehacer`
   antes de aprobar.

Antes de cada paso dice cuánto va a costar. Sin `personajeId` recorre todos
los personajes del mundo que no tienen retratos aprobados, de uno en uno. Un
retrato no se sirve en partida hasta que su manifiesto lo marca como aprobado.
Si cambia el `anclaVisual`, el hash ya no coincide y el comando lo avisa.

## Personajes que nacen en partida

Cuando un personaje nacido en partida (F8b, `engine/reparto.ts`) entra por
primera vez en escena:

- Se encola su generación en segundo plano: base y luego variantes, sin
  revisión. Es una cola en proceso, de una en una, que no bloquea turnos.
- Usa las mismas reglas, incluida la de menores.
- Cada imagen se registra con paso `retrato`.
- Coste: unos 0,87 USD por personaje (13 imágenes en La Séptima).
- **Tope de 5 USD al día**, decidido por el autor. Antes de encolar, se suma
  lo gastado hoy en `llamada_modelo` con paso `retrato`. El comando del autor
  también cuenta para el tope, pero no lo bloquea. Al pasarlo, los
  personajes nuevos solo reciben la base, y sus variantes esperan al día
  siguiente, que se reanudan como tras un cierre. El tope va en `.env` con
  un valor por defecto de 5.
- Mientras no existe una variante se usa la base. Mientras no existe la base,
  se ve una silueta.
- Si el servidor se cierra a medias, al volver a arrancar se reanuda lo que
  falte, leyendo qué archivos existen.

## Cómo se elige la emoción en cada turno

Campo nuevo en `ResueltoEsquema` (`engine/resuelto.ts`):

```ts
emociones: z.array(z.object({
  entidad: z.string(),   // id de un personaje presente
  variante: z.string(),  // id del catálogo
  cita: z.string(),      // fragmento literal del pasaje que la muestra
})).default([]),
```

El prompt de «lo resuelto» recibe los presentes y las variantes que tiene cada
uno. `validarResuelto` (código, sin modelo) descarta y registra en `rechazos`
cada caso que no es posible:

- La entidad no está presente en el turno.
- La variante no existe para ese personaje, o no tiene imagen.
- La cita no es literal del pasaje, comprobado con `rescatarCita`.
- Es `enamorado` y el personaje no tiene un vínculo de tipo `romantico`
  activo, o lo prohíbe `romanceProhibidoCon` (`engine/menores.ts`).
- Es `soloEnCombate` y el turno no tiene combate. Hoy nadie marca el combate.
  *Decisión del diseñador:* cuenta como combate un turno con intento del
  árbitro cuya oposición es un personaje presente. No se toca ninguna
  gramática. Si falla, cae en `magia` o en lo vigente, que es lo prudente.
- Para `enamorado`, *decisión del diseñador:* `romanceProhibidoCon` se aplica
  al personaje, a su contraparte en el vínculo y al protagonista.

Al personaje presente que no recibe emoción válida se le aplica esta regla de
persistencia:

- Si sigue en la misma escena, conserva la emoción anterior.
- Si es una escena nueva o acaba de entrar, vuelve a `neutral`.

La emoción vigente se guarda por personaje y turno en una tabla nueva, por
ejemplo `retrato_estado (historia_id, personaje_id, turno_id, variante)`.
Se escribe con `registrarCambio` y esa tabla entra en la lista blanca.

## En el lector

- **Panel de escena** (`PanelEscena.tsx`): junto a cada presente, su retrato
  pequeño. Cambia con un fundido corto cuando llega la emoción nueva al
  terminar el post-proceso.
- **Ficha:** el retrato grande, en 3:2, con la emoción vigente.
- **Ruta:** `GET /api/historias/:id/retratos/:alias/:variante`. El servidor
  traduce el alias a id dentro de esa historia y comprueba que el personaje ha
  estado en escena. Si no existe la variante sirve la base, y si no hay nada,
  un 404 que el lector pinta como silueta.
- **Datos que viajan:** junto a cada presente, el alias, la variante y si hay
  imagen. La emoción viaja como id de variante, nunca en cifras ni en texto
  del Narrador.
- **Personaje aún no presentado:** se ve su retrato con su epíteto. La imagen
  no revela el nombre.

## Nota abierta: derechos del arte de referencia

Las ilustraciones de la galería son de terceros. Se usan solo como referencia
de estilo y pose al generar, nunca se sirven ni se suben a git, y las imágenes
generadas no copian a sus personajes. Queda abierto si este uso es aceptable
para un proyecto que no es solo personal. Si algún día deja de serlo, hay que
sustituirlas por referencias propias, por ejemplo una base aprobada de cada
mundo.

## Lo que se deja al constructor

- Los prompts exactos y la traducción de `anclaVisual` al inglés.
- La forma de la cola en segundo plano.
- El tamaño del retrato en el panel. Propuesta: la imagen 3:2 completa a unos
  160×107 px. Se revisará al verla.
- Cómo se añade el precio de la imagen a la tabla de precios de
  `npm run coste`.
- Qué tres imágenes de la galería se usan como estilo de la base. En el
  piloto fueron a/02, a/03 y d/02.
- El orden de las tareas, siempre con una partida real contra la API antes de
  unir a `master`.
