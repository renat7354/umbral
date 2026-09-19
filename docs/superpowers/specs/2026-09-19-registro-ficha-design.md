# El registro: ficha de personaje evolutiva — Diseño

**Fecha:** 2026-09-19
**Estado:** aprobado, pendiente de plan de implementación
**Amplía:** `2026-09-17-motor-rol-narrativo-design.md`

---

## 1. Objetivo

Que cada personaje —el jugador incluido— tenga una ficha que registre quién es,
qué sabe hacer, qué lleva encima y con quién se lleva bien, y que esa ficha
**evolucione sola a partir de lo que ocurre en la narración**.

Tres cosas que esto tiene que conseguir, en orden de importancia:

1. **Objetivar la mejora.** Ver el progreso, no intuirlo.
2. **Hacer legible la escala de poder.** Que se note cuándo alguien está muy por
   encima, y que eso sea consistente entre escenas.
3. **Que el débil pueda ganar siendo ingenioso.** Las stats no pueden convertir
   los desenlaces en aritmética.

### Por qué esto además ayuda a la memoria

Una stat es el mejor formato de memoria a largo plazo que existe: `Potencia 18`
son tres tokens y sobrevive intacto quinientos turnos, mientras que un párrafo
describiendo la fuerza de alguien se degrada y se reinterpreta. El registro no
es solo sabor de videojuego: **refuerza el objetivo número uno del proyecto**.

### Y un agujero que tapa

Hoy nada impide que el Narrador deje ganar a un novato contra un maestro, porque
los modelos optimizan para el drama. Las stats anclan la escala de poder.

## 2. Alcance: esta fase es el REGISTRO, no la RESOLUCIÓN

Deliberadamente partido en dos.

**Entra ahora** — el registro: título, afiliación, condición, estado, talentos,
atributos, habilidades, inventario, dinero, relaciones con intensidad, y el
conocimiento que el jugador tiene de cada personaje. Todo evoluciona con la
historia y es visible.

**No entra ahora** — la resolución: que los atributos determinen dificultad y
desenlace de un conflicto, y la regla de que el ingenio cambie qué atributo se
mide. Eso es lo que puede aplanar la prosa y merece su propia pasada de ajuste,
cuando la calidad de la narración esté validada.

En esta fase los atributos **informan** al Director para que monte escenas
coherentes, pero no arbitran nada mecánicamente.

## 3. Decisiones tomadas

| Decisión | Elección |
|---|---|
| Ejes de atributos | Los define cada mundo, no son universales |
| Visibilidad de las fichas ajenas | Se afina según el conocimiento que tengas de esa persona |
| Aviso de cambios | Marca discreta en el panel; el detalle, dentro de la ficha |
| Creación de personaje | Formulario por mundo, con botón de «decide tú» |
| Nombres visibles | **TALENTO** (1-10, fijo) y **ATRIBUTOS** (0-100 con letra) |
| Estética de la ficha | Sin barras de progreso. Número, letra y triángulo |

## 4. Defecto existente que se corrige aquí

**Los rasgos de personalidad están guardados en `personaje`, que es global al
mundo, mientras que su arco (`suceso_formativo`) es por partida.** Dos historias
abiertas en el mismo mundo comparten la evolución de personalidad de sus
personajes: el Bakugo de una partida arrastra las grietas de la otra.

No se ha notado porque solo ha habido una partida por mundo. Se corrige como
parte de este trabajo: **todo lo que evoluciona pasa a vivir por partida.**

## 5. Modelo de datos

### 5.1 Las tres capas y sus velocidades

| Capa | Escala | Cómo cambia |
|---|---|---|
| **Talento** | 1-10, media 3-5 | Fijo. Se establece al crear el personaje. Solo se mueve por sucesos excepcionales, con la regla de grieta y consolidación que ya usan los rasgos |
| **Atributos** | 0-100, mostrados con letra | Suben con esfuerzo dirigido. La subida depende del talento y del nivel actual |
| **Rango** | Nombre propio de cada mundo | **Derivado.** No se otorga: se alcanza al cruzar el umbral que el mundo define |

### 5.2 Tablas nuevas

Todas por partida (`historia_id`), sin excepción.

- **`atributo`** — `historia_id`, `personaje_id`, `clave`, `valor` (0-100),
  `base` (el de partida), `evidencia` (cómo lo sabe el jugador), `ultimo_cambio`
  (índice de turno). Tabla y no JSON porque el ranking necesita comparar entre
  personajes.
- **`talento`** — `historia_id`, `personaje_id`, `clave`, `valor` (1-10).
- **`habilidad`** — `id`, `historia_id`, `personaje_id`, `nombre`,
  `descripcion`, `valor` (0-100, para mostrar letra igual que un atributo),
  `procedencia` (*"cuatro años de kendo"*), `adquirida_en_turno`.
- **`objeto`** — `id`, `historia_id`, `poseedor_id`, `nombre`, `descripcion`,
  `cantidad`, `obtenido_en_turno`, `perdido_en_turno` (nulo mientras se tenga).
  No se borran al perderlos: se marcan, para que el rebobinado los recupere y
  para que la ficha pueda contar qué tuviste.

### 5.3 Tablas que se amplían

- **`personaje_estado`** gana: `titulo`, `afiliacion`, `estado` (etiqueta corta:
  *entera*, *herida*, *agotada*), `dinero` (entero), `conocimiento` (0-100:
  cuánto sabe el jugador de esta persona) y `rasgos` (que se mudan aquí desde
  `personaje`).
- **`relacion`**: `intensidad` pasa de 0-10 a **0-100**. Con diez escalones no se
  aprecia el movimiento; con cien, sí. `naturaleza` sigue siendo texto libre e
  **independiente del número**: una relación de intensidad 14 puede ser *amistosa*
  y una de 18 solo *conocida*. Son dos cosas distintas.
- **`mundo`** gana `sistema` (jsonb), que define todo lo específico del mundo:

```jsonc
sistema: {
  atributos: [{ clave: "control", nombre: "Control", descripcion: "..." }],
  talentos:  [{ clave: "instinto", nombre: "Instinto", descripcion: "..." }],

  // Ocho bandas de F a S. Cada una se parte en tres (F-, F, F+) por posición
  // dentro del tramo, así que hay 24 escalones visibles sobre 100 puntos.
  bandas: [
    { letra: "F", hasta: 20 },  { letra: "E", hasta: 35 },
    { letra: "D", hasta: 50 },  { letra: "C", hasta: 65 },
    { letra: "B", hasta: 78 },  { letra: "A", hasta: 89 },
    { letra: "S", hasta: 97 },  { letra: "SS", hasta: 100 }
  ],

  // El rango se deriva de la media de atributos, o del máximo si el mundo
  // premia destacar en una sola cosa en vez de estar equilibrado.
  rangos: {
    base: "media",
    escalones: [
      { nombre: "Sin licencia", umbral: 0 },
      { nombre: "Provisional",  umbral: 30 },
      { nombre: "Profesional",  umbral: 60 }
    ]
  },

  moneda: { nombre: "yenes", simbolo: "¥" },

  // Preguntas del formulario de creación. Ver §9.
  creacion: {
    puntosDeTalento: 20,          // a repartir entre los talentos del mundo
    elecciones: [
      { clave: "via", etiqueta: "Departamento",
        opciones: [{ valor: "heroes", nombre: "Curso de Héroes" }] },
      { clave: "origen", etiqueta: "De dónde vienes",
        opciones: [
          { valor: "recomendado", nombre: "Por recomendación",
            atributosDeSalida: 18 },
          { valor: "examen", nombre: "Por examen de ingreso",
            atributosDeSalida: 10 }
        ] }
    ]
  }
}
```

Un sistema de atributos universal sería sosería aplicada a mundos que no se
parecen en nada: U.A. necesita *potencia, control, aguante, instinto*; El último
tren necesita *nervio, maña, labia, resistencia*.

### 5.4 Personajes dormidos

**No llevan atributos escritos.** Se les generan al despertar, igual que el
expediente, a partir de su reseña y de la biblia del mundo. Escribir treinta
fichas completas a mano rompería justo lo que hace barato tener elencos grandes.

### 5.5 El ranking se calcula, no se guarda

*"De 1-A, solo dos te superan en Control"* sale de comparar con el elenco del
mundo en el momento de mirar. Guardarlo sería tener el mismo dato dos veces y
verlo desincronizarse.

Solo se muestra en la ficha propia, donde motiva. En las ajenas sería ruido.

## 6. La economía: cómo suben las cosas

### 6.1 La regla que impide la inflación

**El modelo dice QUÉ se movió y por qué. El motor calcula CUÁNTO.**

Si se le deja elegir la magnitud a un modelo, todo sube cada turno y en treinta
turnos los números no significan nada. El extractor devuelve *"Control subió,
porque aguantó el eco tres segundos más de lo que creía poder"*; el incremento
lo calcula el código.

### 6.2 La fórmula

```
subida = max(0, redondear( 6 × (talento / 5) × (1 − valor/100)^1.5 ))
```

De ahí sale, sin trucos, todo lo que se pedía:

| Situación | Sube |
|---|---|
| Talento medio (5), partiendo de 0 | 6 |
| Prodigio (8), partiendo de 0 | 10 |
| Talento bajo (3), ya en 60 | 1 |
| Prodigio (8), ya en 80 | 1 |

Los débiles mejoran rápido. Los fuertes se estancan. El talento explica a los
prodigios sin que parezca arbitrario. Y un plebeyo con talento 8 que empieza en
F acaba pasando a un noble con talento 3 que empezó en E−: **la historia es ese
«acaba»**.

Llegar a 0 es deliberado y significa algo: has tocado tu techo por ese camino.

### 6.3 Contra el farmeo

Dos frenos, y hacen falta los dos:

1. El extractor solo marca esfuerzo dirigido **cuando la escena lo justifica**.
   Escribir «entreno» no es entrenar.
2. Los rendimientos decrecientes hacen que repetir lo mismo deje de dar casi
   nada. Entrenar en bucle se vuelve tan improductivo como en la vida.

### 6.4 Relaciones, conocimiento e inventario

- **Relaciones**: suben o bajan según cómo se actúe. El extractor da dirección y
  motivo; la magnitud la calcula el motor con la misma forma que los atributos,
  midiendo la distancia al extremo hacia el que se mueve:

  ```
  cambio = max(1, redondear( 8 × (1 − distanciaAlExtremo/100)^1.5 ))
  ```

  Ganarse a alguien indiferente es rápido; ganarse a quien te odia, lento. Y
  perder una amistad muy sólida cuesta más de un desaire. El mínimo de 1 existe
  porque una relación siempre debe poder moverse: un techo en las relaciones
  sería mucho más frustrante que en los atributos.
- **Conocimiento**: sube al ver a alguien actuar, fallar, entrenar o abrirse. Es
  lo que afina lo que su ficha enseña.
- **Inventario**: los objetos se ganan y se pierden en la narración. **Cada
  objeto obtenido crea además un hecho anclado**, así que la llave del vagón once
  queda sostenida por dos sistemas a la vez.

### 6.5 El rebobinado sale gratis

Todo esto lo escribe el post-proceso, que ya registra cada cambio en
`efecto_turno`. **Rebobinar deshace también las subidas de atributos, los objetos
y las relaciones**, con el mismo mecanismo ya probado. No hay que construir nada.

## 7. Quién ve qué

La sección que protege que esto siga siendo una novela.

**El Director lee los números. El extractor los escribe. El Narrador no los ve
nunca.**

- El **Director** necesita los atributos para montar escenas coherentes —para no
  poner a un novato ganándole a un maestro porque queda dramático—. Su **entrada
  crece**: recibe la ficha resumida de quien está en escena. Su **salida no
  cambia en absoluto**: `DecisionDirector` se queda como está y el Director no
  escribe ni una línea del registro. Esa asimetría es deliberada; mezclarlo con
  el reparto de escena convertiría un contrato claro en un cajón de sastre.
- El **extractor** corre después y lee la prosa ya escrita, así que anota lo que
  de verdad ocurrió y no lo que se pensaba hacer.
- El **Narrador** recibe prosa derivada, jamás cifras:

  > *"Se mueve como alguien que lleva media vida haciendo esto. Tú llevas cuatro
  > años, y ahora mismo se nota."*

Es la regla que ya gobierna los rasgos de personalidad y que ya está probada.

### 7.1 Lo que ve el jugador de los demás

| Conocimiento | Lo que muestra la ficha |
|---|---|
| 0-25 | Una impresión: *"Claramente por encima de ti"* |
| 26-60 | Rango y atributos aproximados: *"Mana: en torno a D"* |
| 61-100 | Letra exacta y la prueba: *"Mana: C− — lo viste sostener el escudo veinte minutos"* |

La ficha propia, siempre exacta, con su número sobre cien.

Esto convierte **conocer a alguien en un progreso más**: que la ficha de Bakugo
pase de *"muy por encima de ti"* a *"lo viste fallar una vez"* significa algo.

### 7.2 Contra el metajuego

Las stats del rival **no se muestran antes de un enfrentamiento** como si fuera
una pantalla de combate. Están en su ficha, que se consulta si se quiere. Si el
motor avisa de que vas a perder, deja de ser una historia y pasa a ser una
calculadora.

## 8. La ficha en pantalla

Cuarta pestaña del panel, junto a escena, hilos y memoria. La ficha de cualquier
personaje ya se abre pulsando su nombre; solo hay que llenarla.

En Courier, como toda la maquinaria. No es una pantalla de estado: **es una
página de expediente**, que además es lo que el mundo tiene —Orso lleva su
registro y U.A. tiene tu ficha.

```
RIN SAKAKI
Alumna de traslado · Clase 1-A
Rango: Sin licencia (novata)            Estado: Entera

CONDICIÓN
Nudillos pelados. Sin dormir desde anteayer.

TALENTO
Potencia 4 · Control 7 · Aguante 3 · Instinto 6

ATRIBUTOS
  Potencia    F+   18/100
  Control     E-   31/100   ▲
  Aguante     F     9/100
  Instinto    F+   22/100
  De 1-A, solo dos te superan en Control.

HABILIDADES
  Lectura de intención   E-    cuatro años de kendo
  Quirk: Eco             F+    aún no sabes del todo qué hace

LLEVAS
  Un billete de tren sin destino · 340 ¥ · la libreta de Midoriya

RELACIONES
  Aizawa      sin licencia   12 · te vigila
  Midoriya    provisional    31 · amable            ▲
  Bakugo      provisional     4 · hostil            ▼
  Uraraka     provisional    26 · cordial
```

- **Los triángulos son lo único que señala un cambio**, y solo dentro de la
  ficha. Al pulsar uno se muestra el momento que lo causó: *"Control ▲ —
  aguantaste el eco tres segundos más de lo que creías poder, en el patio,
  ayer"*.
- En el panel, la pestaña lleva un punto de latón cuando hay algo nuevo. Ese es
  todo el aviso que existe. **Nada aparece nunca sobre el pasaje.**
- **Sin barras de progreso ni porcentajes de colores.** Un número, una letra y un
  triángulo. Con barritas deja de parecer un expediente y empieza a parecer un
  menú de inventario.

## 9. Creación de personaje

Hoy la partida arranca pidiendo nombre y una descripción en prosa. Con talentos,
atributos y origen, el arranque tiene que establecerlos.

**Formulario definido por cada mundo**, en `sistema.creacion`, con la forma que
ya demostró funcionar: una vía o departamento, un origen que condiciona los
atributos de salida, y un reparto de puntos de talento.

El origen da una ventaja de salida **social, no innata** —en la escuela de magia,
un noble empieza en E− y un plebeyo en F—, mientras que el talento decide la
carrera. Es buena escritura disfrazada de mecánica.

**Botón de «decide tú»**: rellena el formulario a partir de la descripción en
prosa del personaje, para cuando se tenga prisa o se quiera una sorpresa.

Un mundo sin bloque `creacion` cae en ese mismo camino automático, así que
añadir mundos nuevos no obliga a diseñarles un formulario.

## 10. Migración de partidas existentes

Todo aditivo. Nada se borra.

- `relacion.intensidad`: los valores 0-10 se multiplican por 10.
- `personaje.rasgos` → `personaje_estado.rasgos`: se copian a cada partida
  existente del mundo. La columna vieja se retira después.
- Atributos, talentos y habilidades de personajes ya creados: **se generan de
  forma perezosa** la primera vez que se necesitan, igual que el expediente de un
  dormido.
- Los mundos sin bloque `sistema` reciben uno por defecto al cargarse, para que
  una partida en curso no se quede sin ficha.

## 11. No-objetivos

- **Repartir puntos a mano fuera de la creación.** La ficha es un espejo de la
  historia, no un segundo juego que administrar. En cuanto pida decisiones fuera
  de la narración, deja de ser una novela.
- Que los atributos arbitren conflictos (fase siguiente).
- Niveles, experiencia o subidas de nivel explícitas. El rango se alcanza, no se
  otorga.
- Combate por turnos o tiradas visibles.

## 12. Verificación

Se mantiene la definición de terminado del proyecto: pruebas en verde con la
salida a la vista, recorrido manual a 1920px y a 375px, sin errores en consola,
y coste por turno medido y comparado.

Además, específicas de esta fase:

- **Economía**: simulada sobre cientos de subidas, un talento 8 partiendo de 0
  supera a un talento 3 partiendo de 35 en un número razonable de esfuerzos, y
  ningún atributo se acerca a 100 por repetición mecánica.
- **Anti-inflación**: en una partida larga con el proveedor simulado, la media de
  atributos crece de forma sublineal respecto al número de turnos.
- **Aislamiento entre partidas**: dos historias en el mismo mundo evolucionan sus
  personajes de forma independiente. Es la prueba del defecto corregido en §4.
- **El Narrador nunca ve cifras**: su prompt no contiene ningún número de
  atributo, talento ni relación.
- **Visibilidad**: con conocimiento bajo, la ficha ajena no expone letras
  exactas.
- **Rebobinado**: un turno que sube un atributo, da un objeto y mueve una
  relación se deshace sin dejar rastro.
- **Coste**: el contexto por turno no crece más de un 40% respecto a la medición
  actual, en el mundo de 31 personajes.

## 13. Orden de implementación

Dos pasos, cada uno jugable al terminar. No es una separación cosmética: el
primero se puede probar entero sin que exista el segundo.

### Paso A — El registro

Modelo de datos, migración, economía, lectura por el Director, escritura por el
extractor, y la ficha en pantalla. Los valores de partida de un personaje nuevo
se derivan automáticamente de su descripción en prosa, exactamente como hoy.

**Terminado cuando:** una partida de veinte turnos muestra atributos que han
subido por esfuerzos concretos, objetos ganados, relaciones movidas y el
conocimiento de un personaje afinando su ficha — y rebobinar lo deshace todo.

### Paso B — La creación de personaje

El formulario por mundo, el reparto de talentos, el origen que condiciona los
atributos de salida, y el botón de «decide tú». Incluye escribir el bloque
`creacion` de los dos mundos existentes.

**Terminado cuando:** dos personajes creados con talentos opuestos en el mismo
mundo divergen de forma visible tras veinte turnos de esfuerzos equivalentes.

Partirlo así evita un tramo largo sin nada verificable, y adelanta lo que más
valor tiene: ver la ficha llenarse sola.
