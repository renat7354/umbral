# Informe de revisión Goldfish: Etapa 7 (Critic Review), ronda 1

**Documento:** `C:\Users\renat\Searches\Claude skills\docs\designs\umbral-e0-e1-medir-y-memoria.md` (líneas 1-631, hasta antes de «## Detailed Implementation Plan»)
**Estándar:** `resources/document_standards/feature-spec-standard.md` para egm-design y egm-structural; egm-style usó el suyo por defecto.
**Contexto:** `concepts_brief.md`, `CLAUDE.md` y `docs/brainstorm/contexto-umbral.md`. El código se consultó solo en modo lectura.

## Estado de los revisores

| Revisor | Estado | Hallazgos que entregó (sin deduplicar) |
| --- | --- | --- |
| `egm-design` | completed | 2 Blocker, 14 Major, 9 Nit |
| `egm-structural` | completed | 2 Blocker, 7 Major, 6 Nit |
| `egm-style` | completed | 2 Blocker, 12 Major, 16 Nit |

Una vez deduplicados quedan **4 Blocker, 20 Major y 18 Nit**. Cuando varios revisores dieron el mismo hallazgo, se conserva el id del primero y se citan los demás en «Coincide con».

Los revisores comprobaron en el código las afirmaciones principales del documento y se cumplen:
- el `catch` de `postproceso.ts:411`;
- `aUso` suma la escritura de caché a la entrada (`anthropic.ts:51`);
- el id del turno se crea al guardar el turno (`turno.ts:240`);
- `crearProveedor` está en `llm/index.ts:59`;
- hay unos 58 personajes.

Sobre el `catch` hay una discrepancia menor, que se recoge en style-1-6.

---

## 🔴 Blocker

### design-1-1. El reintento de la memoria se describe de formas que se contradicen
- **Revisores:** design (B1). Coincide con structural (3 y 4) y style (B2).
- **Líneas:** 109-114 (G2), 194-205 (CUJ 2), 319-331 (§3), 595-603 (Open Questions), 620-622 (Latencia).
- **Discrepancia:**
  - G2, CUJ 2 y §3 dicen que el turno se marca «memoria pendiente» y se reintenta al arrancar el servidor.
  - En la línea 331, §3 deja el cómo «abierto (ver Open Questions)».
  - Open Questions lo da por «Resuelta» con reglas que no aparecen en ningún otro sitio:
    - solo se reintenta mientras el turno sea la hoja de su rama;
    - también se reintenta antes del turno siguiente;
    - existe un estado final, «memoria perdida».
  - El modelo de datos solo tiene `memoria_pendiente = true`.
  - CUJ 2 promete que los hechos se guardarán en el siguiente arranque, y eso es falso si el lector ya ha jugado más allá de ese turno.
  - La línea de Latencia da por hecho el reintento antes del turno siguiente.
  - No queda claro cuántas llamadas hay. `ConReintentos` (`llm/index.ts:26-52`) ya hace 2 intentos, así que «se reintenta una vez» puede significar 4 llamadas o más. Tampoco se sabe a qué intento se refiere «el segundo intento» de la línea 602.
- **Sugerencia:**
  - Escribir una sola tabla de estados (`ok → pendiente → recuperada | perdida`) que diga qué dispara cada transición: el reintento en línea, el reintento antes del turno siguiente o el arranque.
  - Modelar el estado como una columna enumerada (`memoria_estado`) en lugar de un booleano.
  - Decir cómo se apila el reintento sobre `ConReintentos` y dar el máximo de llamadas y el coste por turno fallido.
  - Alinear G2, CUJ 2, §3 y Latencia con esa tabla, quitar «queda abierto» y pasar el párrafo «Resuelta» a «Decisiones del autor».

### design-1-2. No está definido qué se vuelve a ejecutar en el reintento ni con qué datos
- **Revisor:** design (B2).
- **Líneas:** 327-331, 595-601.
- **Discrepancia:**
  - `postprocesar` (`postproceso.ts:184-385`) hace mucho más que extraer: sugerencias, fichas, estados, formativos, grietas, urgencia de hilos, llegada de rumores (`aplicarEcosLlegados`) y la posible `pasadaDeEcos` (`turnosEnEscena % 8`).
  - Si se «vuelve a pasar el post-proceso» entero, todo eso se aplica dos veces y se paga dos veces.
  - Además faltan entradas que la fila `turno` no guarda (`turno.ts:239-255`): `EntradaDirector`, `minutosTranscurridos`, `escenaCerrada`, `proposito` y `turnosEnEscena`.
- **Sugerencia:**
  - Reintentar solo la parte que depende de la extracción: extraer, validar, escribir hechos, relaciones, entreEllos y registro, y volver a sellar.
  - Guardar en el turno pendiente las entradas exactas del extractor, o explicar cómo se reconstruyen.
  - Añadir un test que compruebe que un turno recuperado no duplica la urgencia ni los rumores.

### structural-1-1. Falta la sección de Riesgos y mitigaciones
- **Revisores:** structural (1). Coincide con design (M14).
- **Líneas:** todo el documento. Los riesgos que hay están repartidos en 176-178, 421-424 y 609-628.
- **Discrepancia:** el estándar exige recoger los modos de fallo, la seguridad, los límites y sus mitigaciones. Hay riesgos sin mitigación:
  - la guardia depende de que el modelo etiquete bien `tipo`;
  - la lista de palabras dará falsos positivos y falsos negativos;
  - el validador puede descartar hechos verdaderos, es decir, olvidar más;
  - el banco puede quedar ajustado de más a los casos de regresión;
  - los datos de los 58 personajes pueden copiarse mal de las biblias;
  - el rescate al 0,8 puede volver a admitir ediciones del tipo «Aurelia, la del bastón»;
  - el cargador de mundos puede fallar sin avisar;
  - los reintentos cuestan dinero sin que el lector lo sepa;
  - nadie comprueba la calidad de las sugerencias con Haiku 5.5.
- **Sugerencia:** añadir `## Risks & Mitigations` como tabla con las columnas Riesgo, Impacto, Mitigación y Señal de detección, y llevar ahí el párrafo «Límite conocido» (421-424).

### structural-1-2. La Alternativa K rechaza justo el diseño que se eligió
- **Revisores:** structural (2). Coincide con style (B1) y design (M8).
- **Líneas:** 559-566, frente a 145-148 (G6), 393-403 (§8) y 585-587 (Decisiones).
- **Discrepancia:**
  - K se rechaza con «la red de palabras ahora, y el muro estructural con el sistema de romance», es decir, aplaza el campo estructural.
  - Pero G6, §8 y las Decisiones meten el muro `tipo` en E1 y dejan la lista de palabras como segunda red.
  - Los Pros de K defienden lo que se adoptó, y parte de sus Contras («siguen sin ninguna comprobación») ya no es cierta.
- **Sugerencia:** convertir K en «solo lista de palabras, sin campo `tipo`», rechazada por los falsos positivos y negativos y porque el sistema de romance futuro necesita un campo estructurado. La otra opción es presentarla como un aplazamiento que se descartó al decidir `tipo`.

---

## 🟡 Major

### design-1-3. El umbral de rescate de citas se define de tres formas
- **Revisores:** design (M1). Coincide con structural (7) y style (M9).
- **Líneas:** 227 (CUJ 4), 364-368 (§6), 591-593.
- **Discrepancia:** las tres definiciones no coinciden.

  | Dónde | Cómo se mide | Unidad | Comparación |
  | --- | --- | --- | --- |
  | §6 | palabras «en orden» (subsecuencia) | ventana | «llega al umbral» (≥) |
  | Open Questions | palabras «seguidas» (contigua) | frase | sin precisar |
  | CUJ 4 | sin precisar | sin precisar | «más del 80 %» (>) |

  Según la regla, CUJ 4 cambia de resultado. Como «echó» no es «echa», el tramo contiguo más largo es «la chaqueta sobre los hombros»: 5 de 8 palabras, un 62 %, y la cita se rechaza. Con subsecuencia son 7 de 8, un 87 %, y pasa.
- **Sugerencia:** fijar el algoritmo una sola vez en §6 (unidad, métrica, denominador, ≥ 0,8 y desempate), resolver CUJ 4 con él y hacer que CUJ 4 y Open Questions remitan a §6.

### design-1-4. El rescate no evita el cambio de una palabra clave
- **Revisores:** design (M2). Coincide con structural (8, en lo que dice de la alternativa E).
- **Líneas:** 497-505, 364-368, 207-228, 115.
- **Discrepancia:**
  - La cita «Aurelia se apoyó en el bastón», frente al pasaje «Ysolde se apoyó en el bastón», llega al 80 % y se rescata, pero el texto del hecho sigue diciendo Aurelia.
  - La cita nunca limita el texto del hecho. En CUJ 4 se guarda «aceptó la chaqueta de Tomás» sin que la cita contenga «aceptó» ni «Tomás».
  - Ese es justo el riesgo con el que se rechazó la alternativa E.
- **Sugerencia:**
  - Tras un rescate, exigir que cada nombre, número y parentesco del hecho aparezca en la frase real; si no, descartar el hecho.
  - Añadir el cambio Aurelia/Ysolde como test.
  - Reescribir G3 para que no dé a entender que se coteja la cita con el hecho.

### design-1-5. La métrica de «inventado» es circular
- **Revisores:** design (M3). Coincide con style (M1).
- **Líneas:** 115-127 (G3 y G4), 428-438 (§9).
- **Discrepancia:**
  - G4 define inventado como lo que «afirma algo que el pasaje no dice».
  - §9 lo define como «un hecho que el validador descartaría».
  - El banco pasa el validador antes de medir, así que, con la definición de §9, «0 inventados guardados» se cumple siempre por construcción.
- **Sugerencia:**
  - Usar una sola definición basada en una lista de verdad por caso, independiente del validador.
  - Contar por separado los inventados propuestos y los guardados.
  - Añadir casos de invención reservados que no se usaron para ajustar las reglas, por ejemplo uno del tipo del orfanato.

### design-1-6. Las reglas de edad, parentesco y alias están ajustadas a los casos y no documentan cómo fallan
- **Revisores:** design (M4). Coincide con style (M8).
- **Líneas:** 342, 369-376, 492-495.
- **Discrepancia:**
  - **Alias:** solo detecta «la del bastón» si esa frase exacta es alias de Ysolde. «Aurelia, apoyada en su bastón» pasa. Además, escribir el alias choca con «sin inventar nada», porque la biblia describe un bastón, no un apodo.
  - **Parentesco:** descarta cualquier parentesco que no esté en `fijos.parentescos`, incluidas las revelaciones del Narrador que la alternativa D dice proteger.
  - **Edad:** «de N años» no detecta «de doce años» si N solo admite cifras.
- **Sugerencia:**
  - Documentar los falsos positivos y negativos de cada regla.
  - Admitir un parentesco cuando la propia cita lo afirme.
  - Decir que N incluye números escritos con letras.
  - Medir en el banco los descartes de hechos verdaderos.

### design-1-7. La cita tiene que salir del pasaje, pero el extractor también ve la entrada del jugador
- **Revisor:** design (M5).
- **Líneas:** 116-118, 356-357.
- **Discrepancia:** `prompts/extractor.ts:256` incluye `entradaJugador`. Los hechos que solo están en lo que escribió el lector se descartarían, y eso reproduce el problema 2 («lo que el lector hizo se pierde»).
- **Sugerencia:** decir si la cita puede coincidir con `entradaJugador` y añadir al banco un caso de un hecho que solo aparece en la entrada.

### design-1-8. Marcar un hecho «sin verificar» no cambia nada para quien lo usa
- **Revisor:** design (M6).
- **Líneas:** 379-382, 536-547.
- **Discrepancia:**
  - No se dice si los hechos con `verificado = false` quedan fuera de las fichas, de la recuperación para el Director y el Narrador, o de las versiones de rumor (`ecos/validar.ts:113` copia `hecho.texto`).
  - Las fichas que ya se hicieron con hechos inventados siguen igual.
- **Sugerencia:** definir el efecto de `verificado` en cada consumidor (excluir, rebajar peso o mostrar), o hacer la revisión gratuita de la alternativa I sobre los 86 turnos.

### design-1-9. `tipo = 'romantico'` contradice CLAUDE.md y adelanta un Non-Goal
- **Revisores:** design (M7). Coincide con structural (5).
- **Líneas:** 145-148, 158-160, 395-403.
- **Discrepancia:**
  - CLAUDE.md (línea 43) dice: «Las relaciones y los vínculos miden cercanía u hostilidad, nunca romance».
  - Desde E1, el modelo podría etiquetar como románticas relaciones entre adultos en los mundos del tren y del isekai, sin ninguna regla de ritmo (decisión 5 del brief).
- **Sugerencia:**
  - Decidir si `romantico` se rechaza, o se guarda y se ignora hasta la etapa de romance.
  - Decir qué hace en E1 en los mundos de adultos.
  - Recoger en el diseño el cambio de la regla de CLAUDE.md y su nueva redacción.

### design-1-10. La lista de palabras tiene falsos positivos concretos, también en los datos de los mundos
- **Revisores:** design (M9). Coincide con style (N11).
- **Líneas:** 404-418, 421-424.
- **Discrepancia:**
  - «íntim-» encaja con «intimida»; está en `worlds/la-septima-invocacion/personajes.json:132`.
  - «bes-» encaja con «bestia».
  - «novi-» encaja con «noviembre» y «novicio».
  - «pareja» encaja con «en pareja», y «deseo» con «deseo de venganza».
  - En U.A., donde casi todos son menores, la lista bloquearía rumores y vínculos reales.
- **Sugerencia:**
  - Usar lemas con límite de palabra y excepciones.
  - Probar la lista contra todas las naturalezas, vínculos y versiones de rumor que ya existen.
  - Decidir qué hace un acierto de la lista al cargar (avisar o fallar) y al escribir (descartar o quitar la naturaleza).
  - Documentarlo en «Límite conocido».

### design-1-11. La guardia de menores falla dejando pasar, y faltan valores por fijar
- **Revisores:** design (M10). Coincide con style (M10) y structural (14, en lo que dice del tren y el isekai).
- **Líneas:** 337-349, 406-408, 624.
- **Discrepancia:**
  - El cargador (`worlds/loader.ts:213-233`) solo registra el error por mundo. Si se rechaza un personaje sin `fijos.menor`, la base sigue con la copia vieja del mundo, sin `fijos`.
  - No se da el valor por defecto de `protagonista_menor` para las partidas que ya existen.
  - «el tren y el isekai, «libre» o «adulto» según su biblia» deja los valores sin decidir.
  - `menor` es obligatorio, pero la edad desconocida es `null`, y no se dice qué poner en un caso como Aizawa («Treinta y tantos»).
- **Sugerencia:**
  - Que `esMenor` trate lo desconocido como menor.
  - Que la falta de `fijos.menor` sea un error fatal al arrancar.
  - Fijar el valor de cada mundo.
  - Rellenar `protagonista_menor` en las partidas existentes a partir de `mundo.protagonista.edad`, y tratar «libre» como menor hasta que el lector responda.

### design-1-12. «El límite con menores está en el código» promete más de lo que cubre
- **Revisor:** design (M11).
- **Líneas:** 142-154, 230-242, 419-420.
- **Discrepancia:**
  - Solo se protegen las escrituras en memoria. La prosa del Narrador, que es lo que más se ve, sigue protegida solo por el prompt.
  - La marca de menor se envía solo por cada menor presente, pero el Director ve todo el reparto (`precarga.ts:7-9`) y mueve relaciones fuera de escena con `relacionesDelHilo`.
- **Sugerencia:** declarar el hueco de la prosa como límite conocido y remitir al filtro de salida de E3. Enviar la marca de cada menor del reparto del Director.

### design-1-13. El registro de uso tiene huecos y la comprobación de G1 es circular
- **Revisores:** design (M12). Coincide con style (M3) y structural (14).
- **Líneas:** 102-108, 192, 291-298.
- **Discrepancia:**
  - En el Narrador en streaming, el uso solo llega con el fragmento `fin` (`anthropic.ts:166`).
  - Un rechazo lanza el error antes de ese punto (`anthropic.ts:161-164`), y un corte de conexión nunca llega a él. En esos casos no se registran tokens.
  - G1 compara el registro con «el uso que devuelve la API», que es la misma fuente de la que se escribe el registro.
- **Sugerencia:** decir cómo se recupera el uso en errores, rechazos y cortes, por ejemplo con el uso de `message_start` más una cuenta de lo ya emitido. Comprobar G1 contra la consola de Anthropic en la misma ventana de tiempo, con una tolerancia.

### design-1-14. `npm run coste` choca con el cerrojo del servidor en marcha
- **Revisor:** design (M13).
- **Líneas:** 184-192 (CUJ 1), 307-310.
- **Discrepancia:** PGlite bloquea el directorio de datos (`db/client.ts:124-144`, `db/cerrojo.ts`), y CLAUDE.md pide consultar solo una copia de `packages/server/datos/`. En CUJ 1 el lector ejecuta el comando justo después de jugar, seguramente con el servidor todavía abierto.
- **Sugerencia:** servir el informe desde un endpoint de solo lectura del servidor, o hacer que el comando copie los datos primero. Reflejarlo en CUJ 1.

### structural-1-3. El modelo de `paso` y de los reintentos es incoherente
- **Revisores:** structural (6). Coincide con style (M2 y M4) y design (N1).
- **Líneas:** 102-105, 186-189, 258-259, 283-286, 299-301, 572-573.
- **Discrepancia:**
  - G1 incluye «reintento» como valor de `paso`, pero §1 tiene una columna `intento` aparte.
  - Falta `otro` en G1.
  - No se dice qué `paso` usa el reintento de memoria al arrancar.
  - El nombre varía entre «ficha» y «fichas».
  - Las Decisiones dicen «una fila por llamada» y §1 dice «una fila por intento».
- **Sugerencia:**
  - Definir el enum una vez en §1: `'director' | 'narrador' | 'extractor' | 'sugerencias' | 'fichas' | 'rumores' | 'otro'`.
  - Decir que los reintentos son `intento > 1` y que el reintento de memoria usa `paso=extractor` con su `turno_id`.
  - Corregir 572-573 a «una fila por intento».

### structural-1-4. Los rechazos de alternativas no dan una contrapartida concreta
- **Revisores:** structural (8). Coincide con style (N13 y N14) y design (N9).
- **Líneas:** 465, 476, 485, 494, 504-505, 515, 521-523, 533-534, 546-547, 556-557, 565.
- **Discrepancia:**
  - G y H repiten la decisión sin dar razones, y «más frágil en un servidor futuro» (G) no explica por qué.
  - I («con 86 turnos, basta») no da una contrapartida.
  - E no explica por qué el rescate al 0,8 es más seguro que la coincidencia parcial.
  - J se apoya en «los siete revisores» sin enlace.
  - «Rejected by author» atribuye la decisión a una persona sin dar fuente.
- **Sugerencia:** dar una razón técnica o de alcance en cada rechazo y enlazar `concepts_brief.md` (Bloqueante 3, Decisiones del lector). En G, por ejemplo: la agregación SQL del tope diario y que el registro quede en la misma copia de seguridad que la base. En I: el riesgo acotado y que el lector puede borrar hechos desde la pestaña Memoria.

### structural-1-5. Faltan alternativas que estaban en el brief
- **Revisor:** structural (9).
- **Líneas:** 455-566, 582-584.
- **Discrepancia:**
  - La alternativa (f) del brief, «Haiku primero y Sonnet si falla», no aparece.
  - El brief decía «acusación pública → grave en código», y el diseño lo pasa a solo prompt sin recogerlo como alternativa.
- **Sugerencia:** añadir «Alternativa L: escalado Haiku → Sonnet», aplazada a E2, y otra para la heurística de la acusación en código, rechazada por los falsos positivos con «acusa».

### style-1-1. «E0 no cambia el comportamiento del juego» no es cierto
- **Revisores:** style (M5). Coincide con design (N4).
- **Líneas:** 442-443.
- **Discrepancia:** E0 cambia el modelo de las sugerencias (312-315), añade reintentos y `memoria_pendiente` (319-331) y cambia cuándo se crea el id del turno (302-304).
- **Sugerencia:** decir «E0 no cambia la prosa ni la memoria guardada; añade registro, un reintento y cambia el modelo de las sugerencias».

### style-1-2. El ejemplo de la Alternativa F contradice §3
- **Revisor:** style (M6).
- **Líneas:** 512-514, 329.
- **Discrepancia:** F pone «los reintentos al arrancar» como ejemplo de llamadas sin turno, pero §3 los registra con el id de ese mismo turno.
- **Sugerencia:** usar un ejemplo de llamada que de verdad no tenga turno, o quitar el paréntesis y quedarse con el argumento del rebobinado.

### style-1-3. Dos fuentes distintas para «doce años»
- **Revisor:** style (M7).
- **Líneas:** 42-43, 209-210.
- **Discrepancia:** The Problem dice que la edad sale de la ficha (`personajes.json`), y el Given de CUJ 3 dice que está en el pasaje.
- **Sugerencia:** elegir una de las dos o marcar CUJ 3 como hipotético.

### style-1-4. El coste total no se deduce de los datos que se dan
- **Revisores:** style (M11). Coincide con structural (13) y design (N3).
- **Líneas:** 299-301, 434-435, 614-619.
- **Discrepancia:**
  - 5 + 4 + 3,30·N solo llega a 15-20 USD si N vale 2 o 3, y N no se dice.
  - Se dan «unos 5 USD» y «unos 4 USD» para 30 turnos cada uno, sin explicar la diferencia.
  - No se registran los embeddings de pago (`embeddings/index.ts`), y el coste por ronda no cuenta los tokens extra de la cita y de `fijos`.
  - «Hay que decírselo» es una instrucción, no un requisito.
- **Sugerencia:**
  - Decir el número de rondas del banco.
  - Conciliar el coste por turno.
  - Registrar o al menos mencionar los embeddings.
  - Llevar el aviso de gasto al paso en que el lector lo aprueba.

### style-1-5. La puerta a E2 deja fuera G6 (y G2)
- **Revisores:** style (M12). Coincide con design (N7).
- **Líneas:** 452-453.
- **Discrepancia:** la puerta es «G3 a G5». Ni la guardia de menores (G6) ni la memoria fiable (G2) controlan el paso a E2.
- **Sugerencia:** añadir «y las pruebas de G2 y G6 pasan», o decir explícitamente dónde se controlan.

---

## 🟢 Nit

| Id | Revisores | Líneas | Discrepancia | Sugerencia |
| --- | --- | --- | --- | --- |
| structural-1-6 | structural (10) | 248-277 | El diagrama solo pasa la guardia de menores por el extractor. Faltan los caminos de `relacionesDelHilo`, de rumores y de la carga del mundo, y el flujo del reintento. El borde de la línea 273 está descuadrado. | Añadir esas flechas y una caja para el reintento, y alinear los bordes. |
| structural-1-7 | structural (11) | 589-631 | Los NFR van después de Open Questions, entre reglas `----`, y parecen un apéndice. | Ordenar así: Plan técnico, NFR, Alternativas, Riesgos, Decisiones, Open Questions. Quitar las reglas de 605 y 630. |
| structural-1-8 | structural (12) | 35, 37, 48, 54, 88-92, 315-317 | Las rutas mezclan formas completas y parciales, y las líneas se citan de maneras distintas. | Usar rutas desde la raíz del repo o fijar la base `packages/server/src/` una vez, y citar como `archivo.ts:NN`. |
| structural-1-9 | structural (15) | 1-6 | CLAUDE.md (18-19) pone los diseños en `docs/superpowers/specs`, y este está en `docs/designs/`. | Moverlo o explicar por qué está ahí. |
| structural-1-10 | structural (14) | 316-317 | Se borra `crearProveedor` sin que ningún objetivo lo cubra. | Anotarlo como limpieza dentro de G1. |
| style-1-6 | style (N1) | 53-54, 321 | «un `catch {}` vacío» no es literal: `postproceso.ts:411` tiene un comentario y devuelve una extracción vacía. El revisor design lo dio por correcto. | Decir «un `catch` sin registro que devuelve una extracción vacía». |
| style-1-7 | style (N2), structural (14) | 161-163 | «Es un error de bajo riesgo» parece decir que el cambio es un error. | Cambiarlo por «Es un cambio de bajo riesgo». |
| style-1-8 | style (N3) | 46, 70-72, 495, 539 | «OOC», «c.ai» y «el orfanato» no se definen. | Explicar cada término la primera vez que aparece. |
| style-1-9 | style (N4-N8) | 6, 16, 67-68, 71, 354-355, 437-438 | Hay frases emotivas («mata justo lo que…»), vagas («abre o cierra la puerta»), de relleno («de verdad»), redundantes («revisión con siete revisores») o torpes («contra qué no equivocarse»). | Usar las redacciones que propone style, por ejemplo «El alcance decide si el hecho puede propagarse como rumor» y «Así puede contrastar lo que extrae». |
| style-1-10 | style (N9) | 89, 258, 415 | El documento dice «rumores» y el código dice `ecos`. | Escribir la primera vez «la pasada de rumores (`ecos/pasada.ts`)». |
| style-1-11 | style (N10) | 410-411 | «e íntim- usado sobre la relación» no se entiende. | Decir la condición directamente. |
| style-1-12 | style (N12) | 175-178, 476-477 | La Alternativa B figura como «Rejected», pero el texto dice que se aplaza. | Etiquetarla como «Aplazada», con el motivo para reconsiderarla. |
| style-1-13 | style (N15) | 620-622 | «unos milisegundos» y «unos 10 segundos» no están medidos. | Marcarlos como estimaciones y decir en qué se basan. |
| style-1-14 | style (N16) | 338, 344 | `edad` es un número en `personajes.json` y una categoría en `mundo.json`. | Renombrar el campo del mundo, por ejemplo `protagonista.menor: "si" \| "no" \| "libre"`. |
| design-1-15 | design (N2) | 396-400 | Un `tipo` obligatorio en `relacionesDelHilo` rompe la validación de las decisiones guardadas (`tests/director.test.ts:91-97`). Además, rellenar `tipo` en todos los vínculos de los personajes no se cuenta como trabajo. | Convertir lo antiguo a `'otro'` antes de validarlo y contar ese relleno. |
| design-1-16 | design (N5) | 161-163 | Se pasan las sugerencias a Haiku 5.5 sin comprobar la calidad. | Comparar con unos cuantos turnos reales. |
| design-1-17 | design (N6) | 388, 445-450 | Los arreglos de prompt (paso 7) se miden con un banco que no se separa hasta el paso 9, y el validador (paso 6) va antes de las citas (paso 5). | Adelantar la separación entre inventar y olvidar, o decir qué versión del banco mide el paso 7. |
| design-1-18 | design (N8) | 133, 582-584 | «3 de 3» sobre un solo caso de acusación pública no demuestra casi nada. | Exigir varios casos distintos de acusación. |
