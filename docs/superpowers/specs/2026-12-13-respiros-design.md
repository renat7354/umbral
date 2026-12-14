# Respiros (E3) — diseño

Aprobado por el autor el 2026-12-13 (opción A).

## Para qué

En Psykers al autor le agotó que la historia no aflojara nunca. Umbral ya tiene
el compás `respiro`, pero lo elige el Director y el único freno es un aviso
suave («tres iguales seguidos es una señal»). En las partidas guardadas eso no
bastó: U.A. llegó a 25 tensiones con un solo respiro en medio y El último tren
encadenó 11 tensiones seguidas.

Lo que pide el autor, con sus palabras: no un respiro obligatorio, sino **una
sugerencia de alta prioridad**. Varios turnos de tensión están bien si la trama
los pide, pero **cuando se resuelve un conflicto importante tiene que haber
descanso, si es lógico que lo haya**.

## Objetivos

- El motor detecta en código que acaba de resolverse un conflicto importante.
  No depende de que el modelo se dé cuenta.
- El Director recibe entonces un aviso destacado, con la causa en palabras, que
  le pide un respiro si la historia lo permite.
- Quien decide sigue siendo el Director: el aviso no cambia el compás por él.
- Se puede medir si el Director acepta el aviso o lo aplaza.

## No objetivos

- Forzar el compás desde el motor, o contar compases para imponer un respiro.
- Pedir al Director que justifique por qué no respira (opción B): el esquema del
  Director está lleno.
- Mostrar el respiro en la interfaz. Se nota en la prosa, no en un cartel.
- Cambiar qué escribe el Narrador en un respiro: eso ya lo marca el compás.

## Antiobjetivos

Sería un fracaso aunque funcione:

- Que un respiro corte una trama en marcha: aparece en medio de un combate o
  justo cuando el jugador sale corriendo detrás de alguien.
- Que el aviso se quede pegado turno tras turno y el Director acabe ignorándolo,
  como pasó con el aviso de los compases.
- Que la prosa decida por el protagonista para conseguir el respiro («te
  sientas a descansar»). La entrada del jugador manda.

## Enfoques considerados

- **A. Aviso con su causa (elegida).** El código detecta el cierre y el
  mensaje del Director lleva un aviso destacado durante unos pocos turnos. No
  toca el esquema del Director. Se eligió porque respeta que decida la trama y
  la señal sale de los datos.
- **B. Aviso y justificación obligatoria.** Más estricta y deja ver las razones
  del Director, pero añade un campo a un esquema que ya está en el límite de la
  gramática.
- **C. Solo prompt.** Es lo que hay ahora y no basta.

## Diseño

### Qué cuenta como conflicto importante (lo calcula el motor)

1. **Se cierra un hilo.** Lo cierra la pasada «lo resuelto» (`cerrarHilo`, con
   el hecho que lo causa en `cerrado_por`). Todos los hilos cuentan, porque son
   la trama. La causa en palabras es el título del hilo.
2. **Termina un combate.** Un turno tuvo una tirada contra alguien presente (la
   misma regla que `hayCombate` en `postproceso.ts`) y el turno siguiente ya no
   la tiene. La causa en palabras es «el enfrentamiento con …», con el nombre
   canónico de la oposición (el Director ve nombres canónicos).

Los efectos que se resuelven (una herida que cura) no cuentan: no son el final
de un conflicto. *Decisión del diseñador.*

### Cuándo se avisa y cuándo deja de avisarse

Se calcula con una función pura sobre la rama, al preparar el turno
(`precarga.ts`), y así rebobinar lo deshace sin hacer nada más.

- El aviso aparece en el turno siguiente al cierre.
- Se repite como mucho **tres turnos** seguidos.
- Se apaga antes si:
  - el Director elige `respiro`;
  - empieza otro combate (una tirada nueva contra alguien presente);
  - se cierra otro conflicto. En ese caso la ventana vuelve a empezar, con la
    causa más reciente.

### El aviso

Va lo primero del mensaje volátil del Director, igual que la presión de
escena. Lleva la causa y lo que suele ser un respiro, y deja claro que es una
sugerencia de alta prioridad:

> **Respiro pendiente.** Acaba de cerrarse «<causa>». Si la historia lo
> permite, este turno debería ser un `respiro`: sin amenazas nuevas, con una o
> dos personas y tiempo para hablar, comer o curarse. Si la trama pide seguir
> (el jugador persigue algo, hay un peligro que no ha terminado), sigue, y el
> motor te lo volverá a proponer.

El aviso que ya existe sobre los compases repetidos se mantiene como
recordatorio suave.

### Esquema y gramática

El esquema del Director no cambia. Si hace falta guardar en qué turno se
cerró un hilo y no se puede deducir de `cerrado_por` (el hecho tiene su turno),
va en la decisión guardada, como `senales`, con `.default([])`. Nunca va en
el esquema que rellena el modelo. Se comprueba con `npm run gramatica`.

### Medición

- La línea del turno en la consola del servidor añade «respiro sugerido
  (causa) → elegido / aplazado».
- `npm run coste` no cambia: no hay llamadas nuevas al modelo.

## Pruebas y validación

- Función pura con pruebas:
  - un cierre de hilo abre la ventana;
  - el fin de un combate abre la ventana;
  - la ventana dura tres turnos;
  - la apaga un `respiro`;
  - la apaga un combate nuevo;
  - un cierre nuevo la reinicia;
  - una rama rebobinada no ve los cierres de la rama abandonada.
- El mensaje del Director lleva el aviso cuando hay ventana y no lo lleva
  cuando no la hay.
- Partida real contra la API, sobre una copia de los datos, con un combate que
  termina y un hilo que se cierra. Hay que comprobar que el Director respira
  después, salvo que la trama siga, y que el aviso no se queda pegado.

## Lo que queda a quien lo construya

- El nombre y el sitio de la función pura. Sugerido: `engine/respiro.ts`.
- La redacción exacta del aviso, en el tono de los demás bloques del Director.
- Cómo sacar de la rama el turno en que se cerró cada hilo: por `cerrado_por`,
  o apuntándolo en la decisión guardada.
