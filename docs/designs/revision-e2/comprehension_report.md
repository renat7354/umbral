**Etapa 6: prueba de comprensión.** Un revisor egm-comprehension, en un contexto limpio, leyó solo `docs/designs/umbral-e2-tu-personaje-es-tuyo.md`. Las líneas 1-355 son FeatureRange y las 356-604, DetailedRange.

## Qué propone

El documento propone la etapa E2 de Umbral, una novela interactiva en español para un solo lector. Cada error lo controla el código y no el prompt. Hay cuatro piezas, precedidas de una fase de medida (F6, sin API) sobre las partidas guardadas.

1. **Conocidos (F7).** Una tabla `presentacion` y una función `nombreVisible` hacen que un personaje no presentado aparezca con su epíteto en todo lo que llega al Narrador, al extractor y al jugador.
2. **Tirada (F8).** Cuando el protagonista intenta una acción incierta, el Director propone una clave, una oposición y factores tácticos con apoyo. El código valida esa propuesta y tira 2d6 con semilla. Hay cuatro resultados posibles y el fallo deja costes duraderos.
3. **Puerta de salida (F9).** Comprueba cada frase del stream del Narrador. Si una frase habla o actúa por el protagonista, o nombra a un no presentado, corta el pasaje antes de ella. El texto recortado es la única versión que se enseña, se guarda y se reutiliza.
4. **Lo resuelto y los bucles (F10).** Los hechos superados y los hilos cerrados se gestionan en código y no se pueden reabrir. Un contador derivado de la rama obliga al Director a mover la historia tras N turnos sin consecuencia.

Además hay un aviso de gasto opcional (F11).

## Cómo funciona el sistema actual, según este documento

Cada turno sigue esta secuencia:

1. Una precarga prepara el contexto.
2. Un Director (un modelo que devuelve JSON) decide la dirección del turno.
3. `sanearDecision` limpia esa decisión.
4. Un Narrador escribe la prosa en stream, y esa prosa llega al móvil fragmento a fragmento.
5. `guardarTurno` guarda el turno.
6. En un post-proceso, un extractor lee la prosa y propone hechos con cita literal, que valida el validador de E1. El extractor también reescribe el estado de las fichas y "cobra" la subida de atributos.

Las historias tienen ramas y se pueden rebobinar: los cambios hechos con `registrarCambio` sobre las tablas de una lista blanca (`efecto_turno`) se deshacen. Los atributos tienen rangos en letras (`economia.ts`). Existen hilos con urgencia, pero nadie los cierra, y `marcarSuperado` existe pero no se usa. El prompt del Narrador tiene un bloque estable en caché (la "biblia") y una parte volátil.

## Hallazgos

**1. Major. Las piezas centrales del motor no se definen.** Afecta a Overview, §10 y a todo el documento.
- Director, Narrador, extractor, precarga, post-proceso, hilo, rama y rebobinar se usan desde el principio sin una línea que diga qué hace cada uno.
- El papel del Director (qué decide, qué ve y qué no) solo se deduce de lo que se le añade.
- Tampoco se definen la "biblia", el "bloque estable" y el "texto volátil", y el argumento de la caché depende de ellos (§11, Alternatives).
- El diagrama de §10 muestra la secuencia, pero no las responsabilidades.
- El glosario define los términos nuevos, pero no la arquitectura existente sobre la que se apoyan.

**2. Major. No se explica el mecanismo de rebobinado.** Afecta a §11, §12, §14, §15 y los puntos 43, 51 y 61.
- Varias garantías dependen de él: "rebobinar deshace la presentación", el coste "se rebobina" y el contador "se rebobina solo". Pero no se explica `efecto_turno`, "la lista blanca de `db/repos/efecto.ts`" ni `registrarCambio`, ni por qué hay que llamarlo "antes".
- Se cita el principio "rebobinar lo deshace todo" y su excepción ("la deriva de urgencia", `postproceso.ts:395-397`) sin decir qué son.

**3. Major. El CUJ 3 no cuadra con la fórmula de §12.**
- §12 dice que la diferencia cuenta en pasos de banda y que "E- contra E es -1". Con esa escala, E- contra D+ da -5 (E-, E, E+, D-, D, D+).
- Según "Sin tirar", con -5 o menos el resultado es fallo sin tirar. El CUJ 3, en cambio, dice que "el código tira el dado con la diferencia en contra".
- Con el plan, dos factores dejan el modificador en -3. Eso no es "probable" ni "seguro", como afirma el CUJ.
- "Fallo con coste" no es ninguno de los cuatro resultados definidos (éxito, éxito con coste, fallo que hace avanzar, fallo).
- No queda claro si la escala de pasos es por subletra o por letra, ni el orden de las letras (se deduce que D+ es mejor que E-, pero nunca se dice).

**4. Major. Hay un conflicto entre presentar a un personaje y la regla R2 de la puerta.** Afecta a §11, §13 y al CUJ 2.
- En el turno en que el Director propone presentar a alguien, el Narrador recibe el nombre y debe decirlo.
- Pero la presentación solo se guarda después de `guardarTurno`, en `aplicarPresentaciones`. Mientras se escribe la prosa, el personaje sigue sin estar presentado, y R2 "bloquea el nombre de un personaje no presentado".
- Si R2 no exime a los ids de `presenta`, corta la frase. Entonces el nombre nunca llega a la prosa recortada, y `aplicarPresentaciones` descarta siempre la propuesta.
- El documento no dice que R2 permita los ids propuestos en ese turno. Lo mismo pasa con el "Gracias, Orso" del CUJ 2.

**5. Major. No se dice cómo detecta el código un "cambio de estado contrario".** Afecta a §14 (No reabrir), el punto 58 y el CUJ 4.
- `sanearDecision` debe rechazar "un cambio de estado contrario sobre una entidad con un hecho resuelto (por ejemplo, volver a estar enferma)".
- No se explica cómo decide el código que un estado es "contrario", ni qué campo de `DecisionDirector` lleva cambios de estado. El documento dice que el estado de la ficha lo reescribe el extractor, no el Director.
- Así, el CUJ 4 ("el Director intenta volver a ponerla enferma") describe una vía que no aparece en ningún esquema. Es la explicación vaga de tipo "el sistema lo gestiona".

**6. Major. La progresión de los atributos da por sabido cómo funciona hoy.** Afecta a §12 (La progresión), el punto 51 y las Open Questions.
- Se usan sin definir "el esfuerzo del extractor", "cobra la subida del atributo", `subidaAtributo`, "talento 5", "la barra dentro de cada letra" y los valores numéricos ("+1 a 80 y +0 a 85").
- Un lector nuevo no sabe que bajo cada letra hay un valor numérico, ni cómo se relacionan ese valor, la letra y `letraDe`. Por eso tampoco puede valorar "un fallo da algo más de progreso que un éxito".

**7. Major. Varios resultados y mecanismos de la tirada no se definen.** Afecta a §12 y G10.
- No se dice qué es "fallo que hace avanzar" ni qué lo distingue de "fallo".
- No se dice qué es un "eje" ("un eje o una habilidad del sistema del mundo"), ni de dónde sale la lista de claves.
- §12 dice que los costes activos se leen "como factores en contra", pero los factores forman una lista cerrada de seis con un tope de ±3. No queda claro si un coste es un séptimo factor, si cuenta dentro del tope o si va aparte.

**8. Nit. La regla 2 del validador no se define.** Afecta a §11 (Validador de hechos) y el punto 47.
- "La regla 2 deja de eximir a los presentes no presentados" supone que se conoce qué dice la regla 2 y qué exención tiene ahora.
- Lo mismo ocurre con "el rescate de citas de `validar-hechos.ts`" y con "exento del validador, como los objetos".

**9. Nit. Los datos del dominio aparecen sin definir.**
- Las "siete vías" (cabeceras, salidas, reacciones, «Ha oído»…), "sugerencias", la pantalla del «por qué» y `PorQue.tsx`.
- `fijos`, "datos fijos o anclados", "relación observada", `conocimiento > 0` y "reseña".
- "Conjunto reservado" y los "casos 'nombre'".
- Los nombres de los mundos ("los tres mundos", U.A., Lumencia, "el tren") y de las partidas (NOVA, Lumencia Academy).
- OOC nunca se expande; c.ai sí (character.ai).

**10. Nit. Las cifras de la medida inicial no coinciden entre secciones.** Afecta a G7, la puerta de F6 y el punto 41.
- G7 enumera tres medidas.
- La puerta de F6 habla de "cinco cifras": apoderarse, nombres, tasa de fallos, turnos sin consecuencia y reaperturas.
- El punto 41 cuenta otras cinco, con verbos de tentativa en lugar de la tasa de fallos.

**11. Nit. La palabra "puerta" tiene dos sentidos.** Designa la puerta de salida (§13) y también el criterio para pasar de fase ("Puerta:" en cada fase, "su puerta de fase"). Además, "N" sirve a la vez para el umbral de bucle y para el mínimo de palabras del pasaje (G9 y Open Questions).

**12. Nit. La semilla no fija todo lo que decide el resultado.** Afecta a §12 y al CUJ 3. La semilla depende de la clave que elige el Director, pero no de los factores. Si al regenerar el Director elige otros factores u otra clave, el modificador cambia, así que la frase "regenerar da el mismo resultado" no queda garantizada.

**13. Nit. La alternativa del prefill supone saberes que no explica.** Afecta a Alternatives (prefill). "El Narrador lleva el pensamiento siempre activo, y `prefijoRespuesta` no está implementado" supone saber que el pensamiento activo impide el prefill en la API del modelo. Tampoco se explica "el uso parcial se registra con `ok = false`" (§13).

**14. Nit. El aviso de gasto es a la vez objetivo y opcional.** G13 es un objetivo con su propia comprobación, pero F11 está marcada como "(opcional)". No se dice si E2 puede cerrarse sin G13.

---

*Nota del controlador:* los hallazgos 3, 4 y 5 coinciden con los hallazgos 3, 6 y 2 de `zoom_out_report.md`. El 12 es nuevo y real: para que regenerar dé el mismo resultado, la semilla tiene que cubrir también la decisión del Director, o la tirada tiene que guardarse en el turno padre.
