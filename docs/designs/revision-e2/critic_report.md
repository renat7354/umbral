# Etapa 7: revisión crítica (ronda 1)

**Documento:** `docs/designs/umbral-e2-tu-personaje-es-tuyo.md`, líneas 1-517 (FeatureRange). Commit 07ef7fc.

**Revisores:** egm-design (D), egm-structural (S) y egm-style (E), cada uno en un contexto limpio, con `feature-spec-standard.md` para D y S. Los tres llegaron a completarse.

**Veredicto:** no pasa. La ronda no queda limpia porque hay bloqueantes y mayores abiertos. Los tres revisores comprobaron que las cifras del CUJ 3 y de la tabla de 2d6 son correctas.

## 🔴 Bloqueantes

**C1. Faltan los riesgos y los requisitos no funcionales** (S-B1, D-B1, S-M1).
- **Hallazgo:** el estándar exige nombrar los límites, los modos de fallo y cómo se mitigan. E0-E1 tiene «Non-Functional Requirements» y «Riesgos y mitigaciones»; E2 no tiene ninguna de las dos.
- **Lo que falta:**
  - el coste de la etapa (el banco `--reservados`, las partidas por fase y la de 30 turnos);
  - la latencia por frase;
  - el despliegue y la vuelta atrás (migraciones, relleno, biblias);
  - una tabla de riesgos con su señal de detección. Por ejemplo: un Director generoso con los factores, R2 cortando de más, el paso vacío al romper un bucle y la migración de `cabecera.estado`.

**C2. Regenerar no puede reutilizar la tirada** (D-B2).
- **Hallazgo:** `/api/turnos/:id/regenerar` rebobina primero (`rutas.ts:284-306`, `rebobinado.ts:58-62`). Si `intento` está en `CLAVES_POR_TABLA`, la fila se borra antes de buscarla.
- **Propuesta:** leer la tirada del turno hermano descartado, que sigue existiendo (por ejemplo, desde `turno.decisionDirector`), y probar el regenerado de punta a punta.

**C3. La clase de obstáculo la elige el Director** (D-B3).
- **Hallazgo:** sin bandas fijas, `facil`/`normal`/`dificil`/`extremo` sale del modelo. Es la dificultad libre que el propio documento rechaza, y será el caso más frecuente. La `clave` también la elige el modelo.
- **Propuesta:** que la clase salga de los datos (obstáculos por lugar o escena en `mundo.json`) o valga `normal` por defecto. Medir en G10 qué clases y qué claves se eligen.

## 🟡 Mayores

**C4. Quedan nombres en el bloque estable fuera de la biblia** (D-M1). `reglasNarrativas` de U.A. nombra a Midoriya, Todoroki, Bakugo y Recovery Girl (`mundo.json:27,30`). Hay que neutralizar todo el bloque estable y probarlo.

**C5. La puerta de entrada no cubre todas las rutas de la API** (D-M2). Faltan `/registro`, `/ecos` y `/api/mundos/:id/personajes`. Mejor un único gancho de serialización (`onSend`) que una lista de rutas.

**C6. G8 promete más de lo que el diseño hace** (D-M3, E-M2, E-M10, E-M11).
- El Director, las fichas y los rumores ven nombres a propósito, así que el 0 de G8 hay que limitarlo a las llamadas que escriben texto visible o citable: el Narrador, el extractor y las sugerencias.
- El Overview promete «nadie sabe lo que no ha visto», pero E2 solo cubre los nombres.
- Hay que corregir «mensajes que montan los modelos» y «lo cubre todo».

**C7. `situacionActual` es otra vía de texto libre para el caso de Elena** (D-M4). El extractor la reescribe (`postproceso.ts:329-335`) y llega al Narrador como «Cómo llega». Hay que filtrarla contra los efectos resueltos, o sustituirla por ellos, y ampliar la prueba de Elena.

**C8. Las decisiones se aplican aunque el corte llegue antes de narrarlas** (D-M5). El coste de la tirada, `salen`, `reacciones`, `hiloQueSeCierra` y el ritmo se escriben aunque el pasaje se corte en la segunda frase. Hay que definir qué depende de lo narrado y medir los cortes previos al resultado.

**C9. El permiso del acto abre un agujero en R1** (D-M6). «Lanzas la arena, le dices que se rinda y decides huir» pasa entera por «arena». El permiso tiene que ser por verbo o por cláusula, y el caso va al banco.

**C10. Los factores se validan poco para lo que pesan** (D-M7).
- El hecho que apoya un factor que anula tiene que incluir al oponente en sus `entidades`.
- Los factores apoyados solo en una cita del jugador se limitan a uno.
- El riesgo de generosidad va a la tabla de C1.

**C11. «Un hecho que lo cause» no tiene mecanismo** (D-M8).
- Falta un campo `causa` en `efectos[]`.
- Los efectos que escribe el motor (`aplicarIntento`) tienen que quedar exentos de la regla.
- No se dice quién resuelve un efecto cuando caduca, ni en qué turno.

**C12. No se dice cómo vuelve el nombre canónico a un hecho** (D-M9). Las `entidades` son ids. Además, el Narrador describirá a la persona con otras palabras, así que la regla 2 descartará hechos ciertos. Propuesta: que el extractor marque las menciones con su id (`{p:id}`) y que el código ponga el nombre al mostrar.

**C13. Falta la correspondencia entre epíteto y nombre, y la unicidad de los epítetos** (D-M10).
- Hace falta una línea «Conocido como» en el expediente del presentado.
- El cargador tiene que validar que los epítetos son únicos.
- Hay que medir los cortes de R2 por mundo. En U.A., el modelo conoce el canon y deducirá los nombres.

**C14. Romper el bucle no resetea el contador** (D-M11, E-M8).
- Dos de las tres rupturas no son señales de avance, así que el contador no baja.
- La meta falla por uno: la primera racha que se rompe es de N+1 turnos.
- «El esquema exige» no se puede hacer con Zod condicional; hay que comprobarlo en `sanearDecision`.
- «Cambió algo» tiene que ser medible.

**C15. Las señales no se pueden contar solo por tabla** (D-M12). La presentación está en `personaje_estado`, que se excluye, y un cambio de relación grave está en `relacion`, junto a los corrientes. Hay que comparar por columna, o guardar las señales del turno en `decisionDirector`.

**C16. Las metas de G9 y G10 no tienen muestra suficiente** (D-M13). Con 30 casos reservados, un solo error mueve la precisión unos 7 puntos, y G10 por celda queda con n < 5. Hay que fijar tamaños mínimos y validar la fórmula de G10 con la simulación.

**C17. El gasto de los streams cortados y el aviso** (D-M14).
- La estimación ignora los tokens de pensamiento.
- La columna `estimado` no existe en `llamada_modelo`.
- El aviso puede perderse si se cierra la conexión antes de `listo`.
- Ningún turno ve el cruce si lo provocan llamadas de fuera de un turno.

**C18. Alternativas rechazadas por «el autor eligió», sin enlace ni motivo técnico** (S-M3, D-M15, E-N15).
- Afecta a las líneas 427, 431, 454, 462, 466, 470 y 489. La 509 aplaza en vez de rechazar.
- El rechazo de «solo patrones» se anula a sí mismo, porque la confirmación en réplica también es un patrón.

**C19. Las referencias salen del ámbito y hay secciones sin pareja** (S-M2, S-M4, S-M5).
- «Ver Open Questions» y las fases F6-F11 se definen después del plan.
- Faltan alternativas para §16 (tope frente a aviso) y para la tabla `presentacion` descartada.
- G12 no tiene CUJ, y G7 no tiene sección técnica.

**C20. Parámetros sin definir** (S-M6, E-M7, E-N2, E-N7). `M_palabras`, K, «diferencia grande» y «el margen».

**C21. La numeración y el orden por frecuencia de los fallos no cuadran con la fuente** (S-M7, E-M1, E-N1). Los hechos inventados son más frecuentes que lo no presentado, y de lo resuelto que vuelve solo hay un caso. Además, la numeración no coincide con la de `referencia-ooc.md`.

**C22. Faltan los restos de E1** (S-M8). G5, las extracciones vacías en pasajes de tránsito y las flexiones fuera de lista no aparecen ni en Goals ni en Non-Goals.

**C23. Faltan términos en el Glosario** (S-M9, E-M9, E-N3). Rango, coste, clave, eje, banda o paso, entrada normalizada, oposición, R1 y QUÉ/CUÁNTO.

**C24. Afirmaciones sobre la táctica y el dado** (E-M3, E-M4, E-M5, E-M6).
- «Acotar a -2 como mucho» dice lo contrario de lo que se quiere: debería ser «no baja de -2».
- «Así se cumple la regla» exagera, porque con -2 se sale adelante un 28 %.
- La razón contra 1d20 no es exacta; la propiedad correcta es que cada punto vale un 5 % fijo.
- La cifra de «6 pasos» no cuadra.

**C25. La alternativa de la biblia tiene un título que dice lo contrario** (E-M12).

## 🟢 Menores

- **Formato:** marcadores de lista inconsistentes; predecesores sin enlace; el orden de las alternativas y de los CUJs; el diagrama de §10 incompleto; la numeración § distinta de E0-E1 (S-N1, S-N2, S-N5, S-N6, S-N7).
- **La tabla de 2d6:** suma 101 % y mezcla lo propuesto con lo decidido (S-N3, S-N4, E-N5, E-N6).
- **Redacción:** «recall», «no cuesta API», el doble «por», «el señor Pell» (que filtra el nombre), la causa de E0 sin nombrar, el ejemplo dirigido al Director, mostrar o enseñar, consecuencia o señal, Registro, metadatos en dos idiomas y «céntimos» (E-N4, E-N9 a E-N14, E-N17).
- **Juicios sin calibrar:** «dueño de cada frontera», «en cada turno», «más preciso», «deberían ser raras», «la misma forma», «lo más narrativo» y «frágil» (E-N16).
- **Cantidades sin valor:** «algo más de progreso», «pequeño» y los valores por defecto (E-N8).
- **Otros (D-menores):**
  - El hilo de Elena solo puede cerrarse en el turno siguiente a la cura.
  - Hay que decir si el margen se mira sobre la diferencia de base o sobre el modificador final.
  - Falta definir la entrada normalizada.
  - Los costes sociales y de rumor tienen que pasar por la guardia de menores.
  - El relleno con `conocimiento > 0` puede presentar a alguien sin su nombre.
  - Las presentaciones espontáneas del Narrador siempre se cortarán.
  - Atribuir una réplica frase a frase no es fiable.
  - Basta `gastoEntre` en vez de `resumenPorPaso`, y hay que fijar la hora local.
