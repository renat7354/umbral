# El reparto reacciona — Diseño

**Fecha:** 2026-09-22
**Estado:** aprobado en conversación
**Origen:** análisis de partidas del jugador en C.ai y OOC

---

## 1. Lo que salió del análisis

Lo común a las dos aplicaciones —y lo que el jugador nombra como lo que le
engancha— es **ver que sus acciones dejan huella**. C.ai lo hace con personas
(una compañera que cambia de postura turno a turno por lo que le dijiste; el
reparto entero reacciona a cada gesto). OOC lo hace con números (stats y
afinidad que suben a la vista).

Umbral calcula mucho más que las dos, pero no lo enseña.

## 2. Decisión del jugador: la huella se ve en el cuerpo, la cifra va a la ficha

Nada de líneas de cambio sobre el pasaje. El cambio se **muestra con un gesto
orgánico** dentro de la prosa —*"a Ashido se le escapa una sonrisa"*, *"la
cara de Midoriya se afloja"*—, y la cifra queda registrada en la ficha de cada
personaje, aparte de la narración. Eso deja intacta la regla del diseño del
registro (`2026-09-19`, §8): nada aparece nunca sobre el pasaje.

## 3. Cambios

### 3.1 El Director decide quién reacciona (`DecisionDirector.reacciones`)

Hasta tres entradas: `personajeId`, `aQue` (a qué de lo que hizo el jugador),
`desde` (desde qué interés propio) y `hacia` (`se_acerca` / `se_aleja` /
`se_queda`). Solo personajes presentes. En escenas íntimas, una.

Por defecto `[]`: las decisiones guardadas antes de esto siguen validando.

El Director no escribe el gesto. Decide el movimiento; el cuerpo lo pone el
Narrador.

### 3.2 El Narrador lo enseña con el cuerpo

- Un gesto físico concreto, no el nombre de la emoción.
- Nunca explicar lo que significa (*"en el idioma de Bakugo, eso era
  aprobación"* es el vicio de C.ai).
- Cada personaje con sus señas: no todos sonríen.
- Proporcional: el giro más fuerte se ve, los demás apenas.
- La longitud extra que se le da al pasaje es para esto, no para decorado.

### 3.3 Cerrar devolviendo la palabra

El pasaje termina preferentemente con un personaje dirigiéndose al
protagonista —una pregunta, una oferta, una mano tendida—. Un anzuelo de
misterio solo se permite si un hilo avanza este turno: **nada de misterios
nuevos sin hilo** (C.ai abrió seis y no pagó ninguno).

### 3.4 Más longitud

| compás | antes | ahora |
|---|---|---|
| `transicion` | 120–160 | 160–220 |
| `accion` | 180–240 | 280–380 |
| `respiro` | 220–290 | 300–400 |
| `tension` | 220–290 | 320–430 |
| `revelacion` | 270–350 | 420–600 |

Las dos aplicaciones rondaban 450–700 palabras por turno, con relleno; esto
apunta a un 70% de eso.

### 3.5 La hora en cada pasaje

La marca grande sigue saliendo solo al cambiar de escena. Además, cada pasaje
que no la lleva muestra una línea pequeña con la hora y el sitio
(`15:20 · Vestíbulo`). Para eso el turno guarda su minuto (`turno.minuto`,
nulo en los turnos antiguos, que simplemente no la muestran).

## 4. Fuera de alcance

- La ficha y la escritura de relaciones: van con el registro, que es el paso
  siguiente. Hoy nadie escribe en `relacion` durante la partida.
- Convertir metas declaradas del jugador en hilos: después del registro.

## 5. Verificación

- Pruebas: esquema con y sin `reacciones`; el mensaje del Narrador nombra a
  quien reacciona y su dirección; el anzuelo solo se permite con hilo; el
  turno guarda su minuto; la historia completa expone la hora por turno.
- Partida real: que las reacciones se lean como gestos y no como etiquetas, que
  no reaccionen todos siempre, y que la longitud nueva se llene de personas.
