# Informe de revisión: Etapa 8 (Zoom Out intermedio)

**Documento:** `docs/designs/umbral-e0-e1-medir-y-memoria.md` (completo, 1623 líneas)
**Lente:** sencillez y alcance (`zoom-out-standard.md`)
**Contexto:** `zoom_out_report.md` (Etapa 5), `goldfish_review_report.md` (registro de resoluciones), `concepts_brief.md`, `CLAUDE.md`, `docs/brainstorm/contexto-umbral.md`
**Fuera de alcance:** no se reabren [24]-[32] ni las erratas de la ronda 2 que se rechazaron.

## Estado de los revisores

| Revisor | Estado |
| --- | --- |
| `egm-zoom-out` | completado (primer intento) |

Desglose: 🔴 0, 🟡 3, 🟢 6.

## Veredicto

Los tres objetivos centrales siguen bien servidos:

- **Coste medido:** G1, en E0.
- **Memoria fiel:** de G2 a G5.
- **Guarda de menores en código:** G6, que ahora tiene un alcance honesto (229-232).

Las rondas 6 y 7 también simplificaron de verdad: la repetición única en línea sustituyó al reintento diferido, que era el mecanismo más caro.

El crecimiento de unas 1100 a unas 1600 líneas viene sobre todo de **repetir los mismos hechos en cuatro o cinco secciones**, y no de mecanismos nuevos. Esa repetición es la que causó los hallazgos repetidos de incoherencia entre secciones. Debajo de eso hay unos pocos añadidos de la ronda 2 que cuestan más de lo que protegen en un proyecto de un solo usuario. No hay bloqueantes.

## Hallazgos priorizados

### 🟡 1. Hechos repetidos en varias secciones
- **Líneas:**
  - El ciclo de vida de `turno.memoria` está en 158-171, 289-301, 481-490, 918, 949-953, 996-998, 1040-1043 y 1191-1204.
  - La salida de `npm run coste` está en 279-287, 437-447, 1010-1013 y 1391-1398.
  - El algoritmo de rescate, que se define una sola vez en 536-554, se vuelve a contar en 326-328, 786-792, 914, 932-935 y 1224-1227.
  - "Decisiones del autor" (926-956) repite lo que ya dice Alternativas (736-897).
  - Las filas de Riesgos 916, 918, 919 y 922 repiten el cuerpo del documento.
- **Problema:**
  - No sirve a ningún objetivo.
  - Cada cambio hay que copiarlo en cinco sitios.
  - Las rondas 1 y 2 encontraron desajustes por este motivo: [1], [8], [13], R2-5 y R2-6.
- **Propuesta: RECORTAR.**
  - En G2, CUJ 2, NFR, Decisiones y el Plan detallado, cambiar las repeticiones por una línea que remita a §1, §3 o §6.
  - Fundir "Decisiones del autor" con los motivos de rechazo de Alternativas, o dejarla como una lista de enlaces.
  - Quitar las filas de Riesgos que solo repiten un mecanismo.
- **Efecto:** se ahorran unas 150-250 líneas, sin riesgo para G1-G6.

### 🟡 2. Regla 2: detectar verbos en segunda persona para el protagonista
- **Líneas:** 178-179, 570-573, 907, 1231-1233, 1491-1492.
- **Mecanismo:** el protagonista cuenta como mencionado si la cita contiene «tú/te/ti/tu/contigo» *o un verbo en segunda persona del singular*.
- **Problema:**
  - Reconocer verbos exige una heurística de morfología, y las terminaciones -as/-es chocan con plurales («casas», «mesas»). El propio documento lo registra como riesgo en la fila 907.
  - Protege poco. La regla 2 existe para pillar cambios de nombre entre PNJ (Aurelia/Ysolde), y la prosa está entera en segunda persona, así que el protagonista ya va implicado.
  - Las cifras y los parentescos de los hechos del protagonista se siguen comprobando igual.
- **Propuesta: RECORTAR la cláusula del verbo.**
  - Eximir al protagonista de la comprobación de nombre, o aceptar solo la lista de pronombres.
  - Mantener el caso del banco (671-673) para medir falsos positivos.

### 🟡 3. PATCH y pregunta en el Lector para rellenar `protagonista_menor` en partidas existentes
- **Líneas:** 516-519, 1006-1007, 1089-1090, 1357-1359, 1374-1377, 1529-1530.
- **Mecanismo:**
  - Un contrato de API nuevo y una ruta que puede devolver 409.
  - Una ventana en `Lector.tsx` antes de jugar, cambios en `api.ts` y pruebas.
  - Según la línea 519, todo esto existe para una sola partida: la de Teo Marén en el tren.
- **Problema:** es interfaz y API permanentes para un arreglo de datos que se hace una vez. Además contradice la regla del propio documento, que deja para E3 cualquier cambio visible para el lector (252-255).
- **Propuesta: RECORTAR el PATCH y el flujo del Lector.**
  - Preguntar al autor durante la implementación de E1 y escribir la respuesta en la migración, o fijarla en un paso único sobre la copia de datos.
  - G6 no cambia, porque null sigue contando como menor.
  - La pregunta del formulario de partida nueva (1371-1373) no se toca, porque ya la cubre [25].

### 🟢 4. Dos caminos para `npm run coste` (endpoint y lectura directa de la base)
- **Líneas:** 275-278, 437-440, 1360-1361, 1382-1390.
- **Mecanismo:** primero prueba `GET /api/coste`. Si falla, abre PGlite y gestiona `BaseDeDatosOcupada`.
- **Problema:** con un solo usuario los dos caminos calculan el mismo `ResumenCoste`. El segundo solo añade el caso del cerrojo y otra superficie de integración.
- **Propuesta: DEJAR UN CAMINO.**
  - Lo más sencillo es quedarse solo con el endpoint. Si no responde, el comando dice «arranca el servidor».
  - La otra opción es solo la CLI, ejecutada con el servidor parado.
  - El camino doble puede esperar a E4 o después, si algún día hay servidor remoto.

### 🟢 5. Salida estimada por caracteres en cortes de stream y contador en memoria de escrituras fallidas
- **Líneas:** 406, 422-427, 924, 1037, 1099, 1115-1117, 1128-1131, 1462-1464.
- **Problema:**
  - G1 ya tiene su comprobación real: cuadrar con la consola de Anthropic con un margen del 5 % (153-157). Eso delata cualquier coste por debajo del real, y los cortes de stream son raros.
  - El contador se pierde en cada reinicio, así que vale menos que la línea de log que duplica.
- **Propuesta: APLAZAR a E2,** donde el tope diario sí necesita cifras exactas.
  - Mantener la entrada tomada de `message_start` y la fila con `ok = false`.
  - Quitar la estimación por caracteres, la columna `estimado`, el contador y sus pruebas.
  - De momento basta con un `console.error`.

### 🟢 6. 409 al rebobinar o regenerar durante el post-proceso
- **Líneas:** 477-479, 1181-1182, 1362-1365, 1546.
- **Problema:**
  - El cerrojo por historia está justificado: la carrera ya existe hoy (`packages/web/src/componentes/Lector.tsx:139-143`) y la repetición la alarga.
  - Pero el 409 es un segundo mecanismo con un error nuevo, y el documento no dice qué hace la web cuando lo recibe.
- **Propuesta: SIMPLIFICAR.** Que rebobinar y regenerar esperen la misma promesa `postprocesoEnCurso` que ya espera `jugarTurno`. Queda un solo mecanismo, sin código de estado nuevo y sin trabajo de interfaz.

### 🟢 7. Paso `embeddings` y sus precios
- **Líneas:** 409-411, 1139-1140.
- **Problema:** los embeddings de pago no están activos, así que es YAGNI.
- **Propuesta: RECORTAR.** Se añade el paso el día que se activen. Mientras tanto, `otro` y la prueba «ningún paso registra `otro`» (1468-1469) ya cazan las llamadas sin etiquetar.

### 🟢 8. `fijos.rasgos` y regla 5 (alias cruzados)
- **Líneas:** 503-504, 526, 583-584, 911, 985, 1248, 1254, 1321, 1334, 1341.
- **Problema:**
  - Ninguna regla del validador lee `rasgos`; solo va al prompt del extractor. Aun así obliga a redactarlo para los 58 personajes.
  - La regla 5 se solapa mucho con la regla 2.
- **Propuesta:**
  - Hacer `rasgos` opcional en los datos del mundo y rellenarlo solo donde ya haya una confusión conocida, como el bastón de Ysolde. No es un campo que rellene el modelo, así que no choca con la regla de CLAUDE.md sobre campos obligatorios.
  - Valorar quitar la regla 5. Si se queda, su prueba (1497) tiene que demostrar que caza algo que la regla 2 no caza.

### 🟢 9. Script de comparación a ciegas de las sugerencias
- **Líneas:** 455-459, 1443-1450.
- **Problema:** es barato (menos de 0,10 USD), pero es otro archivo para un cambio que se deshace con una variable de entorno.
- **Propuesta: recorte opcional.** Mantenerlo si el autor quiere seguridad sobre la calidad. Si no, basta con `MODELO_RAPIDO` como marcha atrás.

### Observación (no reabre nada)
El «0 inventados» de G3 solo se mide contra los `patronesProhibidos` previstos. Las invenciones nuevas, del tipo «orfanato», solo las frena el conjunto reservado (674-676, 1618-1619). Conviene decir explícitamente que la garantía contra invenciones nuevas está ahí.

## Qué conviene MANTENER (añadidos de las Etapas 6 y 7)

- **Memoria:**
  - La repetición única en línea, y el rechazo de la Alternativa F.
  - `turno.memoria` con null para «sin terminar».
  - La columna `repeticion`.
  - El cerrojo `postprocesoEnCurso` por historia; solo debe cambiar el 409.
  - El núcleo de la regla 2: nombres, cifras y parentescos deben aparecer en las palabras comunes a la cita y a la frase rescatada. Incluye excluir un/una/uno y los ordinales, y contar el parentesco solo junto a un nombre o un posesivo.
  - Puntuar el rescate como LCS ÷ máx(cita, ventana), con ventanas que no cruzan el final de frase. Sin ese límite, la variante vecina de Aurelia/Ysolde pasa.
  - Descartar solo los parentescos que se contradicen.
  - `entradaJugador` como fuente de cita.
- **Menores:**
  - El booleano obligatorio `romantico` en los rumores, con sus implicados.
  - La lista de palabras como segunda red: palabras enteras, con una prueba de cero coincidencias sobre los datos actuales.
  - Desconocido cuenta como menor, y falta `fijos.menor` es un error fatal del cargador.
  - La línea de menores construida desde los datos, para el Director y para el Narrador.
  - La declaración de lo que G6 no cubre.
- **Medición:**
  - Las métricas del banco: invenciones propuestas frente a guardadas, falsos positivos, el conjunto reservado con `--reservados` y 4 o más casos de acusación pública.
  - El cuadre de G1 con la consola de Anthropic.
  - Los 30 turnos únicos de E0 y del banco, jugados por el controlador.
  - `z.preprocess` para las decisiones guardadas.
- **Documento:** el glosario, el mapa del mundo y la tabla de Riesgos, recortada como en el hallazgo 1.

## Recortes recomendados, de más a menos rentable

1. **Quitar las repeticiones entre secciones (hallazgo 1):** unas 200 líneas menos, sin riesgo, y se acaban los desajustes.
2. **Quitar la detección de verbos en segunda persona (hallazgo 2):** desaparece la pieza nueva más frágil, con poco riesgo para G3.
3. **Quitar el PATCH y la pregunta del Lector (hallazgo 3):** se ahorran un endpoint, interfaz, un 409 y pruebas, todo para una sola partida. Sin riesgo para G6.
4. **Dejar un solo camino en `npm run coste` (hallazgo 4):** un camino de código y el manejo del cerrojo menos, sin riesgo.
5. **Aplazar a E2 la estimación por caracteres y el contador en memoria (hallazgo 5):** una columna, lógica del proveedor y dos pruebas menos. El cuadre con la consola sigue protegiendo G1.
6. **Cambiar el 409 por esperar la promesa común (hallazgo 6):** un código de estado menos y nada sin definir en la interfaz.
7. **Quitar el paso `embeddings` (hallazgo 7):** recorte trivial.
8. **Hacer `rasgos` opcional y quizá quitar la regla 5 (hallazgo 8):** menos trabajo de redacción, a cambio de algo de G3.
9. **Script de sugerencias a ciegas (hallazgo 9):** opcional.
