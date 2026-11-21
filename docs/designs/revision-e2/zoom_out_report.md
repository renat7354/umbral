# Etapa 5: zoom out inicial

**Documento:** `docs/designs/umbral-e2-tu-personaje-es-tuyo.md` (líneas 1-604).

**Revisores:** egm-zoom-out (alcance y simplicidad) y egm-inventive-catalyst (compromisos falsos), cada uno en un contexto limpio.

**Contexto de los revisores:** `concepts_brief.md`, `docs/brainstorm/referencia-ooc.md` y `docs/designs/umbral-e0-e1-medir-y-memoria.md`. Del diseño de E0-E1 leyeron una parte: el primero hasta la línea 1500 y el segundo hasta la 850.

## Veredicto

No se aprueba todavía.

Los dos revisores coinciden en que el contexto basta y en que la arquitectura de fondo se sostiene: la puerta de salida que retiene la prosa frase a frase, una sola versión del texto, la semilla fija y el contador derivado de la rama. Los problemas están en cómo encajan las piezas con el código actual y con los números del propio diseño.

Ninguno de los dos revisores pone en duda:
- que la semilla haga que regenerar no vuelva a tirar;
- que el contador se derive de la rama;
- que «ya avisado» quede fuera del rebobinado;
- la entrega por fases;
- que al cortar no se reescriba ni se salte ninguna frase.

## Hallazgos consolidados

Prioridad: 🔴 bloqueante, 🟡 mayor, 🟢 menor.

### 🔴 1. El contador de bucles casi nunca pasa de 0 (B1, H1)

**Alcance:** §15, G12, el Glosario y el punto 59.

**El problema:**
- §15 cuenta como consecuencia cualquier escritura en `efecto_turno`. Pero `postproceso.ts:321-337` registra `personaje_estado` en cada turno, porque `ultimaAparicion` siempre cambia.
- Además, E0 repite la extracción cuando un pasaje de más de 150 palabras sale sin hechos (`postproceso.ts:173-177` y `:527-528`), así que casi todos los turnos dejan algún hecho.
- Los bucles de OOC tenían hechos en cada turno; lo que les faltaba era avance. Con esta definición, la condición «racha ≤ N» de G12 se cumple sin medir nada.

**El remedio también falla.** Pedir al Director que «plantee un `intento`» contradice §12, porque un intento es una acción del protagonista. Si el jugador no la declaró, el Director tendría que inventarla, que es apoderarse del protagonista.

**Propuesta:**
- Que solo cuenten las señales de avance: un hilo que se mueve o se cierra, una tirada, un efecto con tipo, un cambio de relación grave, una escena nueva o una presentación.
- Romper el bucle con presión del mundo, no con un intento: un PNJ actúa, un hilo avanza fuera de escena, o aparece una decisión con su coste avisado.

### 🔴 2. El caso de Elena no queda cubierto (B2, H7)

**Alcance:** G11, CUJ 4, §14 y los puntos 58 y 60.

**El problema:**
- El propio documento sitúa el fallo en el estado de la ficha, que es texto libre y que el extractor reescribe en cada turno (`postproceso.ts:87-93`).
- La guardia, en cambio, está en `sanearDecision`, que sanea al Director. El Director no tiene ningún campo de estado, así que no puede reabrir nada.
- §14 calcula el estado a partir de los efectos con tipo, pero esos efectos solo nacen de los costes de una tirada. Una enfermedad o una cura narradas no generan ningún efecto.
- «Rechazar un cambio contrario» sobre texto libre es un problema de semántica que el diseño no resuelve.
- La prueba del punto 60 comprueba los hechos y los hilos, no la causa del fallo.

**Propuesta:** una de dos.
- (a) Sacar los estados que se resuelven (enfermo o curado, herido, desaparecido) del texto libre y convertirlos en efectos con tipo, que el extractor propone con su cita. El código aplica la regla de no reabrir donde se escribe, en el post-proceso, y `cabecera.estado` pasa a calcularse.
- (b) Reducir G11 a hechos superados e hilos cerrados, y nombrar el estado de la ficha como un hueco abierto.

### 🟡 3. CUJ 3 no cuadra con la fórmula, y el tope anula la regla táctica (H2)

**Alcance:** §12 y CUJ 3.

**El problema:**
- E- contra D+ son 5 pasos de banda, así que el modificador es -5 y el resultado es fallo sin tirar. CUJ 3 dice, en cambio, que se tira.
- «Fallo con coste» no es ninguno de los cuatro resultados de G10.
- Con los dos factores tácticos el modificador queda en -3: un 0 % de éxito y un 17 % de éxito con coste. No es «probable», como dice CUJ 3.
- Con un tope de ±3, ninguna diferencia de 6 pasos o más puede darse la vuelta, y eso contradice la regla del autor de que restringir las fortalezas del fuerte puede hacer evidente su derrota.

**Propuesta:**
- Que «fortaleza anulada» y «debilidad conocida», apoyadas en un hecho, acoten la ventaja de base del oponente (por ejemplo, a -2 como mucho) en lugar de sumar.
- Un tope más alto para los factores apoyados en hechos guardados, y ±3 para los que solo citan la entrada del jugador.
- Reescribir CUJ 3 con los números reales.

### 🟡 4. La dificultad sigue saliendo de un modelo, y no hay caso para la primera aparición (M5, H6)

**Alcance:** §12 y los puntos 48 y 49.

**El problema:**
- Las fichas de los PNJ las escribe un modelo en `asegurarFicha` (`fichas.ts:120-174`). Si el modelo no da el valor, queda en 10, y en el primer turno de un personaje no hay ficha.
- Las habilidades son texto libre (`fichas.ts:49-55`): no existe el «enum cerrado» de habilidades que pide §12.

**Propuesta:**
- Una banda por eje en los datos fijos de cada personaje. Mientras falte, se usa una clase de obstáculo.
- Decir de forma explícita que la ficha generada no cuenta como dato fijo.
- En E2, que `clave` sea solo un eje.

### 🟡 5. Los nombres también llegan en texto libre que ninguna vía sustituye (H3, M4)

**Alcance:** §11, CUJ 2, los puntos 46 y 47 y G8.

**El problema:**
- Los nombres van dentro del expediente o la reseña (`prompts/narrador.ts:255`), de la biblia (`biblia.md:29,54,60` nombra a Orso), de los hilos de `mundo.json`, de las naturalezas de los vínculos y de los textos libres del Director: `motivo`, `motivoDiegetico`, `salen[].motivo` y `hiloQueAvanza.paso`.
- Si los hechos se guardan con el epíteto, se quedan así para siempre aunque el personaje quede presentado más tarde.

**Propuesta:**
- Una «puerta de entrada» única, simétrica a la de salida, que sustituya por texto los nombres y alias de los no presentados al montar cada mensaje volátil y cada respuesta de la API.
- Guardar los hechos con el nombre canónico y sustituirlo solo en los bordes de salida.
- Para el bloque estable, una biblia que nombre a los personajes por su papel o su epíteto.

### 🟡 6. R2 choca con nombres que son palabras, y se bloquea a sí misma en el turno de la presentación (H4)

**Alcance:** §13 (R2), §11 y CUJ 2.

**El problema:**
- «Mira» (Mira Tallon) es también el imperativo de mirar. Y nombres como «El Afinador», «Doctor Bosc» o «El señor Pell» ya funcionan como epítetos.
- En el turno que presenta a un personaje, la puerta todavía no sabe que está presentado, así que cortaría la misma frase que lo presenta.
- Si la excepción vale para todo el turno, el Narrador puede usar el nombre antes de que nadie lo diga.

**Propuesta:**
- Que la puerta confirme la presentación en el stream: la primera aparición del nombre tiene que ir en una réplica del propio personaje o de alguien que se dirige a él. Desde esa frase el nombre queda libre.
- Para los nombres ambiguos, una marca en los datos fijos o un emparejamiento más estricto.
- Como alternativa a valorar (N6): sustituir el nombre por el epíteto en vez de cortar el pasaje.

### 🟡 7. R1 corta el resultado de la tirada cuando la prosa usa un sinónimo (M6)

**Alcance:** §13 y CUJ 3.

**El problema:** el jugador escribe «le echo arena» y la prosa dice «lanzas la arena». Los lemas no coinciden, así que R1 corta justo el pasaje que cuenta el resultado.

**Propuesta:** que `resolverIntento` devuelva el acto declarado, y que R1 permita las frases que lo cuentan sin exigir el mismo lema. Hay que añadir al banco casos con sinónimos.

### 🟡 8. Al plan B le falta una opción, y el aborto del stream no existe (H5, H8)

**Alcance:** §13, Alternativas, Open Questions, punto 54 y G13.

**El problema:**
- Hay una continuación compatible con el pensamiento que el documento no considera: una segunda llamada al Narrador con el texto recortado («continúa sin decidir por el protagonista»). Pasaría otra vez por la puerta, con un intento como mucho.
- `packages/server/src` no tiene ningún `AbortController`: el punto 54 da por hecho algo que hay que construir.
- Los streams abortados solo cuentan la entrada (`llm/anthropic.ts:189-195`), así que el aviso de gasto saldría a la baja. Hay que estimar la salida a partir de los caracteres ya recibidos y marcar esa fila como estimada.

### 🟡 9. Costes: catálogo y tabla nuevos que duplican escrituras existentes (M1)

**Alcance:** §12 y los puntos 50 y 51.

**El problema:**
- Tres de los cinco tipos ya tienen su escritura, y ya se rebobina: el objeto (`objeto.perdido_en_turno`), la relación (`cambioRelacion`) y el rumor (`eco`).
- La herida y el cansancio se solapan con `ficha.estado`.

**Propuesta:** en E2, solo herida y cansancio como efectos con reloj. Los otros tres tipos reutilizan sus escrituras. El catálogo por mundo, cuando un mundo lo necesite.

### 🟡 10. El «fallo que hace avanzar» y la elección del coste no tienen mecanismo (M2)

**Alcance:** G10, §12 y el punto 49.

**El problema:**
- No se define qué hace avanzar un fallo, y hoy ningún código abre hilos.
- Tampoco se dice quién elige el coste.

**Propuesta:** tres resultados en E2 (éxito, éxito con coste y fallo), con el coste elegido en código según la clave. O bien definir el mecanismo del cuarto resultado.

### 🟡 11. «Siempre una pregunta abierta» se cuela en E2 sin nada que lo sostenga (M3)

**Alcance:** el Glosario, §14 y el punto 58.

**El problema:** `hilo` no tiene columna `tipo` (`schema.sql:120-131`) y el Director no puede crear hilos.

**Propuesta:** en E2, solo cerrar hilos con su cita y no reabrirlos. Quitar del documento el tipo «pregunta» y la exigencia de abrir otra.

### 🟢 12. La tabla `presentacion` sobra (N1)

Basta con una columna `presentado` en `personaje_estado` o en `ficha`, que ya están en `CLAVES_POR_TABLA`.

### 🟢 13. La tabla `aviso_gasto` sobra (N2)

Se avisa cuando el gasto anterior al turno estaba por debajo del umbral y el posterior lo supera. `llamada_modelo` no se rebobina, así que rebobinar no vuelve a disparar el aviso.

### 🟢 14. R3 y R4 «preparadas» (N3)

Hay que dejar claro que no se escribe código de R3 ni de R4 salvo que G7 lo apruebe. Para el enchufe de E3 basta con un array de detectores.

### 🟢 15. F6 mide cifras que ya se conocen (N4)

La tasa de fallos es 0 por construcción, y hoy las reaperturas no se pueden medir. F6 debería medir solo lo que cambia decisiones: la frecuencia y los falsos positivos de R1, las rachas (con la definición corregida del hallazgo 1) y las acciones con verbo de tentativa.

### 🟢 16. Cambiar la curva de `subidaAtributo` desborda E2 (N5)

Conviene aplazarlo.

## Matriz de trazabilidad

| Hallazgo consolidado | zoom-out | inventive-catalyst |
|---|---|---|
| 1 Contador de bucles | B1 | H1 |
| 2 Caso de Elena | B2 | H7 |
| 3 CUJ 3 y tope táctico | — | H2 |
| 4 Dificultad y ficha | M5 | H6 |
| 5 Nombres en texto libre | M4 | H3 |
| 6 R2 léxica y turno de presentación | N6 | H4 |
| 7 R1 y sinónimos | M6 | — |
| 8 Plan B, aborto y coste | — | H5, H8 |
| 9 Catálogo de costes | M1 | — |
| 10 Fallo que avanza | M2 | — |
| 11 Pregunta abierta | M3 | — |
| 12 Tabla presentacion | N1 | — |
| 13 Tabla aviso_gasto | N2 | — |
| 14 R3 y R4 | N3 | — |
| 15 F6 | N4 | — |
| 16 Curva | N5 | — |
