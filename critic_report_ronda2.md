# Informe de revisión Goldfish — Fase 7, ronda 2 (revisión tras los arreglos)

**Documento:** `C:\Users\renat\Searches\Claude skills\docs\designs\umbral-e0-e1-medir-y-memoria.md` (líneas 1-844, sin el «Detailed Implementation Plan»)
**Normas:** `egm-design` y `egm-structural` contra `resources/document_standards/feature-spec-standard.md`; `egm-style` con los criterios de su persona.
**Contexto:** `concepts_brief.md`, `CLAUDE.md`, `docs/brainstorm/contexto-umbral.md`; informe de la ronda 1: `goldfish_review_report.md`.

No se reabren los puntos ya cerrados ([24]-[32]). El «nunca romance» de CLAUDE.md no cuenta como hallazgo, porque el punto 40 del plan lo cambia.

## Estado de los revisores

| Revisor | Estado | Hallazgos propios |
| --- | --- | --- |
| `egm-design` | completed | 1 🔴, 8 🟡, 5 🟢 |
| `egm-structural` | completed | 2 🟡, 6 🟢 |
| `egm-style` | completed | 6 🟡, 11 🟢 |

Ningún revisor falló, así que no hizo falta repetir ninguno.

## Resultado

Tras quitar duplicados quedan **1 🔴 Bloqueante, 15 🟡 Mayores y 19 🟢 Menores**.

- **Regresiones de arreglos de la ronda 1:**
  - [4]: regla 1b frente a G3, el formato de la lista de reglas y el CUJ 4.
  - [16]: dónde están colocadas las alternativas L y M.
  - [13]/[1]: quedan restos del uso de «reintento».
- **Arreglos de la ronda 1 que siguen bien:** la estructura obligatoria, el orden de las secciones (arreglo [22]), el glosario, el mapa del mundo, la tabla de riesgos y la aritmética del CUJ 4 (7/8).

---

## 🔴 Bloqueante

### R2-1 · El CUJ 4 incumple su propia regla 1b, y la regla 1b, tal como está escrita, descarta los hechos sobre el protagonista
- **Ids:** design-2-1, style-2-2 (REGRESSION de [4]/[8])
- **Líneas:** 284-294 (CUJ 4), 163-164, 489-493 (regla 1b)
- **Qué falla:**
  - El hecho «Valentina aceptó la chaqueta de Tomás» nombra a Tomás, pero la cita rescatada («valentina se echa la chaqueta sobre los hombros») no lo nombra. Según la regla 1b, el hecho se descarta; el CUJ dice que se guarda.
  - Tomás es el protagonista (`worlds/la-septima-invocacion/mundo.json:12`) y la prosa va en segunda persona (`eval/prosas.ts:220`). Los hechos reales lo nombran constantemente (`eval/resultados/informe.md:82`).
  - Si la regla 1b también se aplica al nombre del protagonista, se pierden casi todos los hechos sobre lo que hizo el lector. Eso agrava el olvido e impide cumplir G4/G5.
  - Además, el CUJ deja pasar una paráfrasis («aceptó») sin decirlo.
- **Qué hacer:**
  - Decir en la regla 1b que el protagonista (`JUGADOR`, su nombre, «tú/te») está exento, o que cuenta como presente si la cita lo nombra en segunda persona.
  - Corregir el CUJ 4 para que cuadre con la regla.
  - Añadir al banco un caso de hecho sobre el protagonista sacado de prosa en segunda persona.

---

## 🟡 Mayores

### R2-2 · G3 contradice la regla 3 sobre los parentescos — REGRESSION de [4]
- **Ids:** design-2-8, style-2-1
- **Líneas:** 165-166 frente a 497-501
- **Qué falla:**
  - G3 dice que el parentesco sale «solo de los datos del mundo». En cambio, la regla 3 acepta un parentesco nuevo si la cita lo afirma.
  - Fuera del rango revisado, la línea 1113 le dice al extractor que el parentesco «nunca se deduce». Con esa orden, las revelaciones del Narrador nunca llegan a extraerse.
- **Qué hacer:**
  - Reescribir G3 así: «La edad, los alias y los epítetos salen solo de los datos del mundo. Un parentesco que contradiga los datos se descarta; uno nuevo solo se guarda si la cita lo nombra (regla 1b).»
  - Alinear el prompt del extractor con esa frase.

### R2-3 · La regla «1b» no se muestra como regla propia en Markdown — REGRESSION de [4]
- **Ids:** structural-2-1, style-2-17 (parcial)
- **Líneas:** 486-503
- **Qué falla:** `1b.` no es un marcador de lista ordenada válido, y la línea tiene 2 espacios de sangría. CommonMark la pega al párrafo de la regla 1, aunque la 1b es la regla más citada del documento (líneas 278, 329, 501, 656, 685, 796-802).
- **Qué hacer:** elegir una de estas opciones:
  - renumerar las reglas del 1 al 5 y actualizar las referencias;
  - convertir la 1b en un párrafo propio dentro del punto 1, separado por una línea en blanco y con 5 espacios de sangría;
  - pasar las reglas a una lista de viñetas con etiquetas en negrita.

### R2-4 · Las alternativas L y M están en grupos equivocados — REGRESSION de [16]
- **Ids:** structural-2-2, style-2-7
- **Líneas:** 722-729, 781-787
- **Qué falla:**
  - L (subir el extractor a Sonnet) está bajo «Registro del coste».
  - M (marcar como grave en código una acusación pública) está bajo «Límite con menores».
- **Qué hacer:**
  - Mover L junto a A, bajo «Contra las invenciones en la memoria», o a un grupo nuevo «Coste por modelo».
  - Mover M a un grupo nuevo, por ejemplo «Cambios que importan (G5)».
  - Ver también R2-N1 sobre las letras.

### R2-5 · «Reintento» y «repetición» se mezclan, y la repetición no se distingue en `llamada_modelo`
- **Ids:** structural-2-6, style-2-3 (resto de los arreglos [1]/[13])
- **Líneas:** 146, 156, 191, 253, 350, 366, 393, 417-418, 804
- **Qué falla:**
  - Las líneas 191 y 350 llaman «reintento» a la repetición del post-proceso.
  - La repetición vuelve a pasar por `ConReintentos`, así que su primera llamada queda con `intento = 1`. Por eso el «coste de los reintentos» del CUJ 1 no la cuenta.
  - Aun así, la línea 418 dice que las 4 llamadas «salen así en `npm run coste`».
- **Qué hacer:**
  - Usar «reintento» solo para `intento > 1` y «repetición» para la del post-proceso; cambiar las líneas 191 y 350.
  - Explicar en §1 cómo se marca una repetición en `llamada_modelo` (por ejemplo, el contador sigue en `intento` 3-4, o una columna `repeticion`) y si el CUJ 1 la cuenta.

### R2-6 · «Memoria perdida» queda «visible en el registro», que es ambiguo, y el lector nunca la ve
- **Ids:** design-2-7, style-2-4
- **Líneas:** 35, 153-156, 264-269, 393-396, 427, 698-701, 832-835
- **Qué falla:**
  - «Registro» tiene al menos cuatro sentidos: el paso del post-proceso, el log del servidor, la tabla `llamada_modelo` y la pestaña Registro de la interfaz.
  - El recurso del CUJ 2 («rebobina y regenera») depende de una señal que el lector no ve.
  - La alternativa N se reconsidera «si `npm run coste` muestra pérdidas frecuentes», pero ese comando no cuenta los turnos `perdida`.
- **Qué hacer:**
  - Añadir «turnos con memoria perdida (n y %)» al resumen de §1 y al CUJ 1.
  - Nombrar el medio exacto, por ejemplo: «`turno.memoria = 'perdida'` y una línea en el log del servidor; en E1 no se muestra en la interfaz».
  - Reservar «registro» para un solo sentido.

### R2-7 · El rescate de la cita se puede «comprar» añadiendo palabras vecinas, y la regla 1b deja pasar justo el cambio de nombre que debía frenar
- **Ids:** design-2-2 (relacionado con style-2-6)
- **Líneas:** 479-485, 489-493, 683-686, 802
- **Qué falla:**
  - La puntuación es la LCS (subsecuencia común más larga) dividida por las palabras de la cita, así que las palabras sobrantes de la ventana no restan.
  - Ejemplo: la cita es «Aurelia se apoyó en el bastón» y el pasaje es «…miró a Aurelia. Ysolde se apoyó en el bastón». La ventana que incluye «Aurelia» puntúa 6/6 y gana. Con ella, la regla 1b encuentra «Aurelia» y guarda «Aurelia, la del bastón».
- **Qué hacer:**
  - Penalizar las palabras sobrantes: dividir por el máximo entre las palabras de la cita y las de la ventana, o usar una puntuación tipo F1.
  - O aplicar la regla 1b a la intersección entre la cita del modelo y el texto rescatado.
  - Añadir esta variante como caso de regresión.

### R2-8 · Los números «en letras» de la regla 1b incluyen «un/una/uno», y algunas palabras de parentesco son ambiguas
- **Id:** design-2-3
- **Líneas:** 163-164, 489-491
- **Qué falla:**
  - «Un/una» es a la vez número y artículo indefinido. Leída al pie de la letra, la regla descarta casi cualquier hecho.
  - «Padre» y «hermano/a» también tienen sentido religioso.
- **Qué hacer:**
  - Excluir «un/una/uno» y los ordinales.
  - Decir que una palabra de parentesco solo cuenta cuando va unida a una persona, o asumir ese ruido y apuntarlo en la tabla de riesgos.
  - Añadir al banco un caso con «un/una».

### R2-9 · Los rumores (ecos) quedan fuera del límite «en código» de G6
- **Id:** design-2-4
- **Líneas:** 195-211, 533-544, 553
- **Qué falla:**
  - Los ecos no tienen `tipo`, así que solo los protege la lista de palabras, que el documento reconoce que tiene falsos negativos (línea 775).
  - En U.A., un rumor como «dicen que X e Y se gustan» entre estudiantes pasaría.
  - Tampoco se define quiénes son los «implicados» de un rumor.
- **Qué hacer:**
  - O dar al eco un campo estructurado obligatorio (`romantico: boolean`).
  - O listar los rumores en «Lo que E1 no cubre», con su propia fila de riesgo.
  - En ambos casos, definir quiénes son los implicados.

### R2-10 · No está definido cómo se compara un hecho con los «hechos permitidos» del banco
- **Id:** design-2-5
- **Líneas:** 167-171, 563-567
- **Qué falla:**
  - El paso a E2 exige 0 hechos inventados guardados, y «inventado» incluye «no estar entre los permitidos».
  - No se dice cómo se compara un texto libre con esa lista.
  - Si la lista no es exhaustiva, el criterio es inalcanzable; si la comparación es laxa, la métrica no mide nada.
- **Qué hacer:**
  - Definir la comparación, por ejemplo: N palabras clave de un hecho permitido; si no llega, revisión manual.
  - O llamar «inventado» solo a lo que coincide con `patronesProhibidos`, y mostrar «fuera de la lista» en una columna aparte que se revisa a mano.

### R2-11 · La repetición del post-proceso alarga una ventana en la que nada impide que se solapen turnos
- **Id:** design-2-6
- **Líneas:** 415-421, 622-625
- **Qué falla:**
  - El cliente libera la entrada al recibir `fin` (`packages/web/src/componentes/Lector.tsx:144-158`), y `postprocesar` corre después (`turno.ts:264`) sin cola ni cerrojo.
  - Con hasta 4 llamadas al extractor, en esa ventana pueden pasar tres cosas: el Director del siguiente turno lee memoria todavía sin escribir, los `registrarCambio` de los dos turnos se intercalan, o el lector rebobina un turno que aún está escribiendo.
- **Qué hacer:**
  - Añadir una fila de riesgo y su mitigación: que el siguiente turno de la misma historia espere al post-proceso anterior (`postprocesoEnCurso` ya aparece en `turno.ts:82`), o que no se permita rebobinar mientras dura.
  - Dar la latencia en el peor caso.

### R2-12 · G2 («ningún fallo pasa en silencio») no cubre un post-proceso que nunca termina
- **Id:** design-2-9
- **Líneas:** 152-156, 422-427
- **Qué falla:**
  - El turno se guarda antes del post-proceso (`turno.ts:257`), y el valor por defecto en el plan es `'ok'`.
  - Si se cierra el servidor después de leer, o si falla otra pasada (embeddings, fichas, ecos), el turno queda en `ok` sin hechos y nadie se entera.
- **Qué hacer:**
  - Guardar el turno con `memoria = null` («sin terminar») y que el post-proceso lo cambie a `ok` o a `perdida`; `npm run coste` cuenta los que se quedan en null.
  - O limitar G2 a «ningún fallo del extractor».

### R2-13 · No está claro quién juega los 30 turnos de E0
- **Id:** style-2-5
- **Líneas:** 55, 148, 246, 404-405, 582-583
- **Qué falla:**
  - El CUJ 1 dice que los juega el lector, pero §9 habla de «cinco partidas de prueba de seis turnos», y el glosario y el plan se las asignan al controlador.
  - La respuesta cambia el tiempo y el presupuesto del lector, y la comparación a ciegas.
- **Qué hacer:** decirlo una sola vez, por ejemplo: «las juega el controlador contra la API; el lector solo compara las sugerencias». Ajustar el Given del CUJ 1.

### R2-14 · Varias frases prometen más de lo que comprueban las reglas
- **Id:** style-2-6 (relacionado con R2-7)
- **Líneas:** 350, 492-493, 500-501, 588
- **Qué falla y cómo dejarlo:**
  - «Cierra el caso Aurelia, la del bastón» → «cierra el caso cuando la cita real no nombra a Aurelia».
  - «Un parentesco nuevo pasa si la cita lo afirma» (la regla solo comprueba que las palabras aparezcan) → «pasa si la palabra de parentesco y los nombres aparecen en la cita».
  - «E0 no cambia lo que se guarda» (E0 añade `llamada_modelo`, `turno.memoria` y la repetición) → «E0 no cambia la prosa ni cómo se extraen y validan los hechos».

### R2-15 · Incoherencia sobre cuándo vuelve U.A.
- **Id:** design-2-14 (🟢 para el revisor; se sube a 🟡 porque toca el límite con menores)
- **Líneas:** 124-125, 584 frente a 807
- **Qué falla:** el problema y §9 dejan a U.A. fuera hasta que la guardia de E1 exista o esté probada. La tabla de riesgos, en cambio, usa «U.A. fuera de la semana de prueba» como mitigación para la prosa hasta E3.
- **Qué hacer:** fijar una sola condición: o hasta el filtro de salida de E3, o basta la guardia de E1.

---

## 🟢 Menores

- **R2-N1 (structural-2-3, style-2-7):** las alternativas van A-E, N, F, G, L, H-K, M (líneas 637-787). Volver a ponerles letras en orden después de R2-4, o avisar de que son ids fijos.
- **R2-N2 (structural-2-4, style-2-15):** los No-Objetivos (237-240) tratan igual B y C, pero las Alternativas marcan B como aplazada y C como rechazada (654-665). Alinear las dos secciones. Además, se mezclan las etiquetas «Rejected by author» y «Aplazada por el autor»; usar un solo idioma.
- **R2-N3 (structural-2-5):** el diagrama (345) llama «error fatal» a un vínculo sembrado `romantico` con un menor, pero §8 solo dice «se rechaza y se registra». Añadir la frase a §8 o corregir el diagrama.
- **R2-N4 (structural-2-7):** las líneas 775-776 rompen el ajuste de unas 80 columnas.
- **R2-N5 (structural-2-8):** «el lector» y «el autor» se usan para la misma persona (56, 119, 136, 811). Decirlo en el glosario o usar un solo término.
- **R2-N6 (design-2-10, style-2-17):** «no hay cerrojo que lo impida» (250-251) es engañoso. `crearDb` toma el cerrojo y lanza `BaseDeDatosOcupada` si el servidor está activo. Explicarlo así.
- **R2-N7 (design-2-11):** el contador de escrituras fallidas vive en memoria. Se pierde al reiniciar y en la lectura directa, justo cuando haría falta el aviso del CUJ 1. Guardarlo en disco o reconocer la limitación.
- **R2-N8 (design-2-12):** el banco crea su propio proveedor sin `ConRegistro` (`eval/extractor.ts:221`), así que sus llamadas rompen la tolerancia del 5 % si caen en la ventana de comparación. Además, `embeddings` usa `ProveedorEmbeddings`, que `ConRegistro` no ve. Exigir una ventana sin ejecuciones del banco y decir cómo se registran los embeddings, o quitarlos del enum.
- **R2-N9 (design-2-13, style-2-11):** «Después no cambia» (452) contradice el paso de null a valor (453-456). Cambiar por «Una vez fijado, no cambia».
- **R2-N10 (style-2-8):** el valor se escribe «romántico» (200-201, 830) y `romantico` (223, 345, 521, 529, 531). Usar siempre `romantico`.
- **R2-N11 (style-2-9):** en la línea 205, «reciben esa marca» no tiene un antecedente claro. Cambiar por «reciben la marca de menor desde los datos».
- **R2-N12 (style-2-10):** la línea 308 dice «no se pregunta la edad», pero lo que se guarda es un booleano. Cambiar por «no se pregunta si el protagonista es menor».
- **R2-N13 (style-2-12):** el CUJ 3 (275-279) invoca la regla 1b sin mostrar la cita. Añadirla al When.
- **R2-N14 (style-2-13), redacción imprecisa:**
  - 97: «2 de 60 veces».
  - 253: «tokens de entrada, salida y caché».
  - 350-351: los verbos de la lista no son paralelos.
  - 463-464: «con qué contrastar».
  - 479-480: «de N−3 a N+3 palabras».
  - 494-503: «el texto del hecho».
  - 515: «registrar … que la prosa muestra».
  - 599-600: «exige el criterio».
  - 773: hay dos dos puntos en la misma frase.
- **R2-N15 (style-2-14), umbrales vagos:**
  - 406-407: «gana con claridad» → dar un margen, por ejemplo 7 de 10.
  - 827-828: «no llega» → «no alcanza el criterio de G5».
  - 293, 484, 818: cambiar «supere» y «por encima» por «alcance», igual que el «≥ 0,8» de §6.
  - 840: «con el menor número de falsos positivos».
- **R2-N16 (style-2-16), juicios sin apoyo:**
  - 672: «a menudo es lo mejor de la escena».
  - 717: «más frágil en un servidor futuro».
  - 136-137: «es una apuesta».
  - 341: «lo gastado, gastado está».
  - Matizar o quitar.
- **R2-N17 (style-2-17):** «Formativo» (49) está en el glosario y no se usa en ninguna parte del documento.
- **R2-N18 (style-2-17):** las fechas van en dos formatos: «18 de noviembre» (80) y «2026-11-18» (640).
- **R2-N19 (style-2-17), coherencia menor:**
  - «Un mundo sin declaración cuenta como libre» (822) solo aparece en Decisiones; repetirlo en §4.
  - «La lista del rebobinado» (368): nombrar `db/repos/efecto.ts`.
  - El título del CUJ 2 dice «análisis» (259); cambiarlo por «extracción».
