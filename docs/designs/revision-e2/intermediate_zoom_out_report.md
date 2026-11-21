# Etapa 8: zoom out intermedio

**Documento:** `docs/designs/umbral-e2-tu-personaje-es-tuyo.md`, completo (líneas 1-1009, commit 91b9884).

**Revisor:** egm-zoom-out, en un contexto limpio. Tenía `zoom_out_report.md` como contexto y se centró en lo que se añadió después de la etapa 5.

## Veredicto

Aprobado con cambios: no hay bloqueantes.

El revisor considera que la mayoría de los arreglos posteriores a la etapa 5 simplifican el diseño:
- las señales de avance en lugar de contar escrituras;
- los efectos con tipo;
- la táctica que anula;
- una columna en lugar de la tabla `presentacion`;
- quitar «ya avisado», la pregunta abierta y el cuarto resultado.

Según el revisor, el conjunto se sostiene como un solo diseño.

Dos arreglos se apoyan en afirmaciones falsas sobre el código, y varias piezas nuevas pesan más de lo que aportan.

## Hallazgos

### 🟡 Mayores

**Z8-1. El gancho `onSend` no cubre el stream del turno.**
- `transmitirTurno` usa `respuesta.hijack()` y escribe con `raw.write` (`rutas.ts:386-396`), así que los eventos SSE no pasan por `onSend`. Es el caso del evento `decision`, que lleva el `motivo` y `presenta`.
- Además, `regenerar`, `rebobinar` y `activar` cuelgan de `/api/turnos/*`, no de las rutas que cubre el gancho.
- **Propuesta:** un segundo enganche dentro de `enviar()`, y que la prueba recorra también los eventos SSE.

**Z8-2. Escribir la caducidad en la precarga choca con la clave foránea.**
- `efecto_turno.turno_id` es una clave foránea a `turno` (`schema.sql:193`), y en la precarga el turno todavía no existe (`ritmo.ts:303-304`).
- **Propuesta:** un efecto con duración está activo mientras el índice del turno sea menor que el de nacimiento más la duración. Se calcula al leer, sin escribir nada, como la grieta (`postproceso.ts:668-693`).

**Z8-3. Filtrar `situacionActual` por el nombre del tipo no detecta «fiebre».** Es el método que las propias Alternativas rechazan.
- **Propuesta (b):** que `situacionActual` deje de heredarse del turno anterior si el extractor no la renueva (`postproceso.ts:333`), y que el prompt del extractor prohíba describir en ella los estados físicos, que ya son efectos.
- **Alternativa (a):** una lista de palabras por cada tipo.

**Z8-4. Una ruptura `pnj` o `decision` resetea el contador sin cambiar nada.**
- **Propuesta:** quitar «ruptura aplicada» de la lista de señales. Una ruptura solo cuenta si el turno deja otra señal real.

**Z8-5. La deuda de narración deja al lector sin saber qué pasó.**
- **Propuesta:** si el corte llega antes del resultado, el motor escribe bajo el pasaje la línea de `textoDeResultado`, como pedía el apartado (f) del brief. Así desaparece el estado entre turnos.

**Z8-6. El catálogo de obstáculos «por tipo de acto» es una taxonomía sin definir.**
- El Director sigue eligiendo la entrada, y en la práctica casi siempre saldrá `normal`.
- **Propuesta:** oposición igual a un personaje con bandas fijas, o `normal` para todo lo demás. El catálogo, solo para obstáculos con nombre ligados a un lugar. Sin comprobar claves por tipo de acto.

**Z8-7. Los datos escritos a mano no tienen presupuesto.** Son unos 50 epítetos, tres bloques neutros, las bandas, los obstáculos, los efectos y `costesPorClave`.
- **Propuesta:** datos completos solo para el mundo de la partida de cierre.
- En los otros dos, lo mínimo: los epítetos y `normal` sin bandas.
- En U.A., además, el bloque neutro.

**Z8-8. F6 no decide el alcance de las piezas caras.**
- **Propuesta:** que el informe de G7 diga, para cada fase, «se construye entera» o «se reduce a X».

### 🟢 Menores

**Z8-9. El aviso de gasto, con un solo camino.** `GET /api/coste` ya da `hoyUsd` y `mesUsd`. Basta con que el cliente lo lea tras cada `listo` y al abrir la historia, y lo compare con `localStorage`. Sobran el campo `aviso` y el gasto en `GET /api/historias/:id`.

**Z8-10. `PATCH /api/hechos/:id` pierde las marcas `{p:id}`.** Tiene que convertir el texto a marcas con `marcarMenciones` antes de guardar. Los hechos antiguos no tienen marcas, y para ellos basta `velarNombres`.

**Z8-11. El nombre «efecto» choca con `efecto_turno` y con `db/repos/efecto.ts`.** Propuesta: llamar a la tabla `condicion`.

**Z8-12. `decisionDirector` mezcla lo que propone el modelo con lo que hace el motor.**
- `tirada` y `senales` se añaden después de emitir el evento `decision`.
- Si falla el post-proceso, `senales` se queda en desconocido, no en vacío, para que no cuente como turno sin avance.

**Z8-13. La línea con el nombre del turno de la presentación pasaría por `velarNombres`.** Hay que añadirla después del velado.

## Lo que se sostiene

- Las dos puertas y la única versión del texto.
- El contador derivado de la rama, como `instantesSeguidosEn`.
- Los tres resultados con el coste elegido por clave.
- La táctica que anula.
- La columna `presentado_en_turno`.
- La entrega por fases.
