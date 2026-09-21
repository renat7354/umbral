# El tiempo, la escena y el pulso — Diseño

**Fecha:** 2026-09-20
**Estado:** aprobado, pendiente de plan de implementación
**Amplía:** `2026-09-17-motor-rol-narrativo-design.md`
**Precede a:** `2026-09-19-registro-ficha-design.md` (se implementa antes)

---

## 1. El problema

Tres quejas del jugador tras usar la aplicación, en sus palabras:

1. «Paso mucho tiempo en la misma escena, leyendo muchos datos que después no
   importan. Siento que la escena dura mucho y sin un propósito que justifique
   lo que dura.»
2. Falta un sistema de tiempo que deje ver que el mundo avanza, y que ponga
   límite a las escenas: «una clase tiene un tiempo límite y no me pasó tres
   cuartos de la sesión en la clase».
3. Faltan frases o acciones sugeridas, tres, para no tener que escribir siempre.

### El diagnóstico

No es que las escenas sean largas. Es que **el motor no sabe cortar**.

Hoy cada turno es el instante siguiente al anterior, sin excepción. El prompt
del Narrador ordena «no resumas lo que podrías dramatizar» y «termina dentro de
la escena»: nunca cierra nada. El Director no tiene noción de cuánto lleva la
escena —no existe el concepto de escena, solo turnos sueltos y una cadena de
texto libre (`relojNarrativo`) que dice «Primera noche».

Una novela avanza sobre todo por lo que **no** cuenta. «Para cuando sonó el
timbre, ya...». Eso hoy es inconstruible: **Umbral no tiene elipsis**.

La segunda mitad de la queja —los datos que no importan— tiene la misma raíz.
El Narrador recibe los expedientes completos de todos los presentes y entre
cinco y quince hechos, con instrucción de ser concreto y **ninguna noción de
para qué sirve la escena**. Con eso, decora. La `notaParaNarrador` es una frase
de intención, no un objetivo.

### La tesis

El reloj hace que el tiempo sea **honesto**. El propósito de la escena hace que
la historia se **mueva**. Uno sin el otro no sirve: si diez turnos de charla en
un pasillo suman veinte minutos, el reloj es correcto y la escena es la que
sobra. Lo proporcional no se arregla inflando cada turno, se arregla cerrando la
escena al cuarto y cortando a la tarde. En una novela casi todo el tiempo
transcurrido ocurre en el blanco entre escenas.

## 2. Alcance

**Entra ahora** — la escena como unidad con propósito y condición de salida; el
reloj diegético; el corte y el salto con autoridad repartida; los cambios de
densidad en la prosa; las sugerencias de acción.

**No entra ahora** — la vista de capítulos (los datos quedan listos para ella,
pero no se ha pedido y la cabecera de escena ya hace de marca); calendarios
inventados con aritmética propia; clima autónomo.

**Se implementa antes que el registro** (`2026-09-19`). Dos razones: el registro
sin tiempo es una foto («Espadas: D») y con tiempo es una historia —entrenas
tres semanas y la cifra sube porque han pasado tres semanas—; y el problema de
hoy es que jugar se hace lento, así que añadir fichas a un ritmo que todavía no
engancha es el orden equivocado.

## 3. Decisiones tomadas

| Decisión | Elección |
|---|---|
| Cabecera de tiempo | Solo cuando algo cambia, no en cada turno |
| Quién lleva el reloj | El motor. El modelo elige banda, nunca escribe una hora |
| Representación | Un entero: minutos transcurridos desde el inicio |
| Autoridad sobre el corte | Híbrida: el Director corta libre dentro del día; cruzar de día se propone |
| Calendario | Aritmética gregoriana; el mundo renombra meses, días y año |
| Clima | Lo guarda el motor, lo cambia el Director. Nunca aleatorio |
| Avance de los hilos | Por tiempo transcurrido, no por número de turnos |
| Sugerencias: al pulsar | Entran en la caja, editables. No se envían |
| Sugerencias: cuándo | En el post-proceso, con Haiku, en paralelo con el extractor |
| La escena | Tabla propia con identidad, no campos sueltos en el turno |

## 4. La escena

Una escena es una fila con identidad propia. Cada turno apunta a la suya.

```
titulo            "El asiento vacío"
lugar             "Aula 1-A"
proposito         "Que descubras que Kaede miente sobre esa noche"
condicionSalida   "Cuando suene el timbre, o cuando ella se levante"
minutoInicio      1340
minutoFin         null   (mientras sigue abierta)
```

`proposito` y `condicionSalida` son notas de trabajo del Director, no prosa.
Son la pieza que arregla los datos que no importan: con un objetivo delante, el
detalle que no apunta a él sobra y se nota que sobra.

### Las dos acciones

El Director devuelve por turno **`continua`** o **`corta`**. No existe «cerrar» a
secas: un corte siempre aterriza en algún sitio, porque una escena nunca se
cierra hacia la nada. El primer turno de una historia es un `corta` implícito.

### La presión

En cada turno, arriba del todo del mensaje volátil del Director:

```
## Esta escena
El asiento vacío — Aula 1-A
Propósito: que descubras que Kaede miente sobre esa noche
Se cierra cuando: suene el timbre, o ella se levante
Lleva 6 turnos y 22 minutos.
```

Y la regla, en las instrucciones estables:

> Una escena típica dura entre tres y seis turnos. Si el propósito ya se
> cumplió, córtala aunque el jugador siga cómodo. Si pasa de ocho turnos,
> necesitas una razón concreta y tienes que nombrarla.

El propósito puede cumplirse antes de tiempo o quedar anulado por lo que haga
el jugador. El Director puede cortar en cualquier momento.

## 5. El reloj

### Representación

`historia.reloj_minuto`: minutos transcurridos desde el inicio de la historia.
Un entero y nada más. Día, fecha, día de la semana y hora se derivan de él y del
calendario del mundo. Rebobinar restaura un número, así que el reloj no puede
desincronizarse de la narración.

### El modelo elige banda; el motor calcula

El Director devuelve `avance`, nunca una hora:

| banda | cubre | avanza |
|---|---|---|
| `instante` | un golpe, una puerta que se abre | 1–2 min |
| `breve` | un cruce de frases | 3–6 min |
| `escena` | una conversación entera, un trayecto | 12–25 min |
| `largo` | una clase, una comida, entrenar | 45–90 min |

Dentro de cada banda el motor aplica variación, para que no salgan siempre
cifras redondas y se vea la maquinaria por debajo.

### El suelo

Dos reglas del motor, no del prompt:

- Ningún turno avanza nunca cero minutos. `instante` es como mínimo uno.
- Al cuarto `instante` consecutivo, el motor lo sube a `breve`.

De ahí sale el suelo duro del peor caso posible: diez turnos seguidos, todos
`instante`, suman **doce minutos como mínimo** (tres unos, un tres, tres unos,
un tres, dos unos). Diez turnos de pelea son unos quince minutos, que es
honesto. Diez turnos de charla son media hora larga, y a esa altura el Director
ya habrá cortado.

### El calendario vive en el mundo

Por dentro siempre es aritmética gregoriana. El mundo puede renombrar meses,
días de la semana y la etiqueta del año, lo que cubre la mayoría de calendarios
de fantasía sin escribir un motor de calendarios:

```json
"calendario": {
  "inicio": "2026-04-07T08:20",
  "etiquetaAno": null,
  "meses": null,
  "diasSemana": null
}
```

MHA usa calendario real empezando en abril, que es cuando arranca el curso
japonés. Un mundo de fantasía puede decir «Año 412 / 1 de marzo».

### El clima

Lo guarda el motor en `historia.clima` y lo cambia el Director cuando la escena
lo pide (campo opcional en su decisión). **No hay clima aleatorio**: un chaparrón
que contradice la prosa es peor que un cielo que no cambia.

### La cabecera

Se pinta solo cuando cambia la escena, el lugar o el día:

```
─────────────────────────────────────────
D3 · Jueves 9 de abril · 15:20 · despejado
Pasillo del ala oeste
```

En Courier Prime, bajo el filete de latón. Dentro de la escena la hora corre en
el panel lateral, sin interrumpir la lectura.

### Qué pasa con `relojNarrativo`

Deja de ser la verdad. El extractor deja de emitirlo; los prompts reciben el
reloj formateado. Las historias existentes arrancan el contador en la época del
mundo: no se rompe nada, el reloj simplemente empieza a contar desde ahora.

## 6. El corte y el salto

### Autoridad repartida

El Director devuelve `corta` con un destino y la escena que abre. El destino es
semántico, nunca una hora:

| destino | aterriza en | ¿se ejecuta? |
|---|---|---|
| `mas_tarde` | +2 a +4 h, mismo día | sí |
| `esa_tarde` | 15:00–17:00 | sí |
| `esa_noche` | 20:00–22:00 | sí |
| `dia_siguiente` | día siguiente, 07:30–09:00 | **se propone** |
| `dias_despues` | +2 a +4 días, 08:00–10:00 | **se propone** |
| `semana_despues` | +7 a +9 días | **se propone** |

La regla es declarativa a propósito: los tres primeros destinos son del mismo
día y se ejecutan; los tres últimos cruzan y se proponen. Sin aritmética de
bordes. Un caso límite: si `mas_tarde` cruzara medianoche, el motor lo degrada a
`dia_siguiente` y por tanto pasa a proponerse.

El motor garantiza que todo salto avanza: si el minuto calculado no es posterior
al actual, empuja al siguiente hueco válido.

### Cuando se propone

El turno se queda en la escena actual. Al Narrador se le pide que **la cierre**
—que escriba el compás final, que las escenas deben terminar en un latido de
todos modos— y bajo el pasaje aparece, en voz baja:

```
La noche se acaba aquí.              a la mañana siguiente →
```

Si el jugador lo toma, el turno siguiente ejecuta el salto sin que escriba nada.
Si sigue escribiendo, la escena continúa y el Director volverá a proponerlo.

La propuesta viaja **dentro de `decisionDirector`**, que ya se guarda con el
turno. No hace falta columna nueva, es seguro frente al rebobinado, y desaparece
sola cuando se escribe el turno siguiente. El lector muestra la oferta si el
último turno de la rama lleva una.

### El corte del jugador

Un control discreto junto a la caja de escribir, con tres o cuatro destinos:
*más tarde*, *esta noche*, *mañana*. Pasa por el mismo camino que el corte del
Director; solo cambia quién lo pidió. No requiere que el jugador escriba nada.

Esto importa porque la queja de fondo no es que las escenas sean largas: es que
el jugador no controla el ritmo. Que el Director sepa cortar está bien; que el
jugador pueda cortar es mejor.

### Lo que ocurre en el hueco

Conviene separar dos cosas que hoy están pegadas. El **paso narrativo** de un
hilo (`hiloQueAvanza`) sigue funcionando igual que ahora: como mucho uno por
turno, elegido por el Director, casi siempre fuera de cámara. Lo que cambia es
la **urgencia**, que hoy solo la mueve el extractor y que pasa a acumularse
**por tiempo transcurrido**:

```
subida = min(3, floor(minutosTranscurridos / 240))
```

Cuatro horas suben uno; doce, tres; tope en 10. Un salto de catorce horas les da
un empujón grande a todos, y al abrir la escena siguiente el Director recibe
«han pasado 14 horas; estos hilos han tenido tiempo de moverse». **Es el único
momento en que puede avanzar más de un hilo** (hasta dos, en saltos de más de
seis horas).

Y al Narrador, en un pasaje que abre después de un salto, se le pide que **entre
barriendo**: una o dos frases que cubran el hueco y luego aterrizar.

> La tarde se te fue en el gimnasio y en las excusas de Ashido. Para cuando
> cruzas el patio ya casi no hay luz.

Eso es la elipsis que el motor hoy no sabe hacer, y es lo que más va a cambiar
cómo se siente jugar.

## 7. La densidad de la prosa

Cuatro cambios en el prompt del Narrador.

**El propósito de la escena le llega.** Con un objetivo delante, el detalle que
no apunta a él sobra y se le nota que sobra.

**Permiso explícito para comprimir.** Hoy dice «no resumas lo que podrías
dramatizar». Para un novelista es buen consejo; en un motor por turnos significa
*no elidas nunca*. Pasa a: dramatiza lo que sirve al propósito, barre lo que no.

**Uno o dos detalles nuevos por pasaje, y que vuelvan.** El resto de la textura
sale de lo ya establecido. Ataca la acumulación de datos que nunca vuelven a
importar, y de paso hace que el mundo se sienta sólido en vez de infinitamente
nuevo.

**Largo variable según el compás.** Hoy todo mide 150–350 palabras y por eso se
lee plano; el ritmo nace de la variación.

| compás | palabras |
|---|---|
| `transicion` | 80–150 |
| `accion` | 120–250 |
| `respiro`, `tension` | 150–300 |
| `revelacion` | 200–400 |

## 8. Las sugerencias de acción

**Cuándo.** En el post-proceso, en paralelo con el extractor, con Haiku. Cero
latencia añadida a la lectura: aparecen mientras el jugador sigue leyendo el
pasaje. Coste en céntimos partidos.

**Qué.** Tres frases cortas —ocho palabras o menos—, **aperturas y no
resoluciones**: «Preguntarle por la carta», nunca «Le dices que no confías en
ella». Una de las tres, obligatoriamente **fuera de eje**; sin esa regla salen
«acepto / me niego / pregunto» todos los turnos.

**Al pulsar, entran en la caja y son editables. No se envían.** En cuanto enviar
cuesta un solo toque, ese se vuelve el camino por defecto —es más barato que
pensar— y a los veinte turnos el jugador está eligiendo entre tres opciones que
escribió el modelo, no dentro de un libro. Obligar a que la frase pase por la
caja mantiene la autoría aunque no cambie ni una coma, porque se lee como algo
que uno va a decir y no como un botón.

**Dónde.** Solo en el último pasaje, nunca en los antiguos. Se apagan en cuanto
el jugador empieza a escribir: la caja manda.

**Qué recibe el modelo.** El pasaje, el propósito de la escena, quién está
presente con su reseña, y la última acción del jugador.

**Si falla.** No hay sugerencias y ya está. Nunca bloquean ni retrasan el turno.

Se guardan en `turno.sugerencias`, así que sobreviven a recargar y a rebobinar.

## 9. Modelo de datos

Tabla nueva:

```sql
CREATE TABLE IF NOT EXISTS escena (
  id                text PRIMARY KEY,
  historia_id       text NOT NULL REFERENCES historia(id) ON DELETE CASCADE,
  indice            integer NOT NULL,
  titulo            text NOT NULL,
  lugar             text NOT NULL,
  proposito         text NOT NULL,
  condicion_salida  text NOT NULL,
  minuto_inicio     bigint NOT NULL,
  minuto_fin        bigint,
  estado            text NOT NULL DEFAULT 'abierta'
);
```

Columnas añadidas, por el bloque de `ALTER ... IF NOT EXISTS` idempotente:

- `turno.escena_id text` — **nullable solo por compatibilidad**. Todo turno nuevo
  lo lleva siempre; los turnos que ya existen se quedan sin escena y se pintan
  sin cabecera. Es más honesto y menos arriesgado que fabricarles una escena
  sintética hacia atrás.
- `turno.sugerencias jsonb`
- `historia.reloj_minuto bigint NOT NULL DEFAULT 0`
- `historia.clima text NOT NULL DEFAULT ''`

### El contrato del Director

Se añade a `DecisionDirectorEsquema`:

```ts
escena: {
  accion: 'continua' | 'corta',
  salto: { hasta: DestinoSalto, etiqueta: string } | null,
  nueva: { titulo, lugar, proposito, condicionSalida } | null,
},
avance: 'instante' | 'breve' | 'escena' | 'largo',
clima: string | null,
```

Cuando `accion` es `corta`, `avance` se ignora: el salto determina el tiempo.
`decisionDeEmergencia()` devuelve `continua` y `avance: 'breve'`.

## 10. Rebobinado

Todo lo que cambia pasa por `registrarCambio`, así que deshacer y rehacer siguen
siendo exactos:

- `historia.reloj_minuto` y `historia.clima`
- `escena.minuto_fin` y `escena.estado` al cerrarse
- `turno.escena_id`
- La fila de `escena` que un turno crea, que al deshacerse debe desaparecer
  (`ponerFilaEn` con `valor_anterior = null`)
- `hilo.urgencia`, que ahora se mueve por tiempo

## 11. Pruebas

Se escriben antes que el código. La primera es literalmente la queja del
jugador.

- Diez turnos consecutivos nunca suman menos de doce minutos, ni siquiera
  forzando `instante` en los diez.
- El reloj no retrocede jamás a lo largo de una partida.
- Cuatro `instante` seguidos: el cuarto se convierte en `breve`.
- Un corte del mismo día se ejecuta; uno que cruza de día se convierte en oferta
  y no mueve el reloj.
- Aceptar una oferta ejecuta el salto sin entrada del jugador.
- Rebobinar por encima de un borde de escena devuelve el reloj, reabre la escena
  anterior y borra la nueva.
- Un salto de doce horas mueve los hilos más que uno de diez minutos.
- Si la llamada de sugerencias falla, el turno se completa igual.
- El calendario de un mundo con meses renombrados formatea la cabecera con sus
  nombres.

## 12. Pasos de implementación

Partido para que ningún tramo se quede largo sin nada verificable.

### Paso 1 — El reloj y la escena

Modelo de datos, calendario por mundo, bandas de avance con suelo, la escena con
propósito, el contrato del Director ampliado, la presión de escena en su prompt,
y la cabecera en el lector.

**Terminado cuando:** una partida de diez turnos muestra una cabecera con fecha y
hora que avanza de forma proporcional y coherente, y rebobinar devuelve el reloj
al minuto exacto.

### Paso 2 — El corte, el salto y la densidad

Las dos acciones del Director, los destinos de salto, la oferta al cruzar de
día, el corte del jugador junto a la caja, el avance de hilos por tiempo, la
entrada barriendo del Narrador y los cuatro cambios de densidad.

**Terminado cuando:** una partida de veinte turnos atraviesa al menos dos días,
cierra escenas por propósito cumplido y no por agotamiento, y un salto nocturno
deja ver que los hilos se movieron mientras el jugador no miraba.

### Paso 3 — Las sugerencias

La llamada a Haiku en el post-proceso, el almacenamiento en el turno y la
interfaz que las carga en la caja.

**Terminado cuando:** las tres sugerencias aparecen sin retrasar el pasaje, una
de ellas es reconociblemente la opción no obvia, y pulsar una deja el texto
editable en la caja sin enviarlo.
