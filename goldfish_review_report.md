Status: resolved
Applied: items [1]-[23] (PROPOSE FIX); not applied: [24]-[26] (CONTEST), [27]-[32] (DECLINED); plan mentions from [24] (tipo relabel, point 27) and [26] (CLAUDE.md folder note, point 40) included.

# Goldfish Annotated Review Report

**Target:** `docs/designs/umbral-e0-e1-medir-y-memoria.md` (full file; FeatureRange 1-631, DetailedRange 632-1114)
**Fuentes:** [zoom_out_report.md](zoom_out_report.md) (fase 5, prefijo ZO), [comprehension_report.md](comprehension_report.md) (fase 6, prefijo C), [critic_report.md](critic_report.md) (fase 7, ids `design-1-*`, `structural-1-*`, `style-1-*`).
Muchos hallazgos se repiten entre fases. Aquí van agrupados por tema, con todos sus ids.

Recuento: **PROPOSE FIX 27 · CONTEST 3 · ESCALATE 0 · DECLINE 6**.

Hay dos propuestas que **cambian algo ya aprobado** y conviene leerlas primero: la 1 (simplificar el reintento de memoria) y la 6 (quitar `verificado`).

---

## Prioritized Findings & AI Suggestions

### [1] Reintento de memoria: contradictorio y sin definir qué repite. Severidad: Blocker
*   **Ids:** design-1-1, design-1-2 (Blockers), ZO-3, C-2, style-1-2, structural-1-3 (parte).
*   **Discrepancia:** G2, CUJ 2, §3, las Open Questions y la Latencia describen el ciclo de forma distinta: un booleano frente a tres estados, y «al arrancar» frente a «antes del turno siguiente». Tampoco se dice qué partes del post-proceso se repiten. Repetirlo entero duplica la urgencia de los hilos, los rumores, las fichas y las sugerencias, y el turno no guarda las entradas necesarias para reconstruirlo.
*   ***AI Suggestion:*** PROPOSE FIX (cambia el plan aprobado).
*   ***Justification:***
    - Diferir el reintento obliga a guardar o reconstruir las entradas, a reabrir los efectos sellados y a limitarlo a la hoja de la rama: mucha complejidad para un fallo raro.
    - Si se reintenta en línea, dentro del mismo post-proceso, se tienen todas las entradas a mano y no se reabre nada.
    - El objetivo real de G2 es que *ningún fallo pase en silencio*, no recuperar a toda costa.
*   ***Proposed Edit:***
    - **Una sola tabla de estados**, en §3, que es la única fuente:
      - `ok`;
      - `perdida`: fallaron la extracción y su único reintento en línea.
    - **Intentos:** `ConReintentos` hace 2 intentos por llamada. El post-proceso repite la extracción completa una sola vez si sale vacía o falla. Como máximo son 4 llamadas, unos 9 centavos en el peor caso, y salen así en `npm run coste`.
    - **Columna:** `turno.memoria text CHECK IN ('ok','perdida')`.
    - **Cambios en el resto del documento:**
      - quitar el reintento al arrancar y antes del turno siguiente, `turnosConMemoriaPendiente`, `engine/memoria/reintento.ts` y el punto 23 (`index.ts`);
      - G2, CUJ 2 y la Latencia se alinean con la tabla;
      - CUJ 2 dice que el turno queda «memoria perdida», visible en el registro, y que el lector puede rebobinarlo y regenerarlo;
      - la Open Question «resuelta» pasa a «Decisiones del autor».
    - **Alternativas:** el reintento diferido pasa a ser una alternativa rechazada, por complejidad y coste para un fallo raro, a reconsiderar si `npm run coste` muestra pérdidas frecuentes.

### [2] Falta la sección de riesgos y mitigaciones. Severidad: Blocker
*   **Ids:** structural-1-1.
*   ***AI Suggestion:*** PROPOSE FIX.
*   ***Proposed Edit:***
    - Añadir `## Riesgos y mitigaciones` como una tabla con las columnas Riesgo, Impacto, Mitigación y Señal de detección.
    - Filas:
      1. el modelo etiqueta mal `tipo`;
      2. falsos positivos y negativos de la lista de palabras;
      3. el validador descarta hechos verdaderos (más olvidos);
      4. el banco se ajusta de más a los casos de regresión;
      5. errores al copiar los datos fijos de las biblias;
      6. el rescate de cita deja pasar un cambio de nombre;
      7. el cargador falla sin avisar;
      8. reintentos que cuestan sin que el lector lo sepa;
      9. calidad de las sugerencias en Haiku 5.5;
      10. la prosa con menores no tiene guardia en código.
    - El párrafo «Límite conocido» se mueve aquí.

### [3] La alternativa K contradice la decisión tomada. Severidad: Blocker
*   **Ids:** structural-1-2, ZO-8, C-1.
*   ***AI Suggestion:*** PROPOSE FIX.
*   ***Proposed Edit:***
    - Reescribir K como «solo lista de palabras, sin campo `tipo`».
    - Motivo del rechazo: los falsos positivos y negativos medidos («intimida», «bestia», «deseo de venganza»), y que el sistema de romance futuro necesita de todos modos un campo estructurado.
    - Remitir a la decisión del autor del 2026-11-18.

### [4] La cita no comprueba el hecho; las reglas de edad, parentesco y alias están ajustadas a los casos. Severidad: Major
*   **Ids:** ZO-1, ZO-5, design-1-4, design-1-6, C-3, C-13.
*   **Discrepancia:**
    - Un hecho inventado puede citar cualquier frase real.
    - El rescate no impide «Aurelia» frente a «Ysolde».
    - «de N años» no detecta «doce» escrito con letras.
    - La regla de parentesco bloquea revelaciones legítimas del Narrador.
    - G3 promete validar «nombres» y ninguna regla lo hace.
*   ***AI Suggestion:*** PROPOSE FIX.
*   ***Proposed Edit:***
    - **Regla nueva 1b, «el hecho cabe en su cita».** Cada nombre de personaje (o alias), cada número (en cifras o en letras, de cero a cien) y cada palabra de parentesco del texto del hecho tiene que aparecer también en la cita, ya rescatada. Si no, se descarta. Así se valida «nombres» y se cierra el caso Aurelia/Ysolde.
    - **Edad:** cubre números en cifras y en letras.
    - **Parentesco:** se descarta solo si *contradice* `fijos.parentescos` (otra relación con la misma persona, o un parentesco con alguien declarado como sin parentesco). Un parentesco nuevo pasa si la cita lo afirma, por la regla 1b.
    - **Alias:** solo se usan alias que el texto del mundo nombre como apodo o epíteto. «La del bastón» se convierte en un rasgo físico de Ysolde dentro de `fijos.rasgos`, y la regla 1b ya cubre el cruce de nombres.
    - **Documentación:** cada regla dice cómo falla (falsos positivos y negativos) en la tabla de riesgos.
    - **Alternativa E:** explica que el rescate guarda siempre texto real y que el cambio de nombre lo caza la regla 1b, no el umbral.

### [5] La métrica de «inventado» es circular. Severidad: Major
*   **Ids:** design-1-5, design-1-18, ZO-14 (parte).
*   ***AI Suggestion:*** PROPOSE FIX.
*   ***Proposed Edit:***
    - «Inventado» pasa a medirse contra una lista de verdad del caso (`patronesProhibidos` y hechos permitidos), independiente del validador.
    - El banco informa por separado de los inventados *propuestos* por el modelo y los *guardados* tras el validador, y de los verdaderos que el validador descarta (falsos positivos).
    - Hay un conjunto reservado de al menos 5 casos de invención, incluido uno tipo «orfanato», que no se usa para ajustar reglas.
    - La acusación pública se mide con al menos 4 casos distintos, no con uno.

### [6] `verificado` no cambia nada para quien lo usa. Severidad: Major
*   **Ids:** design-1-8, ZO-9.
*   ***AI Suggestion:*** PROPOSE FIX (cambia el plan aprobado).
*   ***Justification:*** `cita = null` ya identifica un hecho antiguo. Un segundo campo sin ningún consumidor es deuda.
*   ***Proposed Edit:***
    - Se quita `verificado`.
    - «Sin verificar» es `cita IS NULL`.
    - Los consumidores (fichas, recuperación, rumores) no cambian en E1, y se dice explícitamente.
    - Se apunta en riesgos que las fichas antiguas pueden arrastrar invenciones y que el lector puede borrar hechos desde la pestaña Memoria.

### [7] La cita también puede salir de la entrada del jugador. Severidad: Major
*   **Ids:** design-1-7.
*   ***AI Suggestion:*** PROPOSE FIX.
*   ***Proposed Edit:***
    - La cita se busca en el pasaje y en `entradaJugador`.
    - Caso nuevo en el banco: un hecho que solo está en lo que escribió el lector.

### [8] Algoritmo de rescate definido de tres formas. Severidad: Major
*   **Ids:** design-1-3.
*   ***AI Suggestion:*** PROPOSE FIX.
*   ***Proposed Edit:***
    - Se define una sola vez en §6:
      - palabras normalizadas;
      - subsecuencia común más larga sobre una ventana del texto fuente de ±3 palabras respecto al largo de la cita;
      - puntuación = LCS ÷ palabras de la cita, con umbral ≥ 0,8;
      - desempate por la ventana más corta.
    - CUJ 4 se recalcula: 7 de 8 palabras, 0,875, pasa.
    - CUJ 4 y las Open Questions remiten a §6.

### [9] La guardia de menores protege la memoria, no la prosa. Severidad: Major
*   **Ids:** ZO-2, design-1-12.
*   ***AI Suggestion:*** PROPOSE FIX.
*   ***Proposed Edit:***
    - G6 dice explícitamente que en E1 la prosa del Narrador solo la protege el prompt, con la marca de menor sacada de los datos. El filtro de salida queda para E3, y está en la tabla de riesgos.
    - La marca de menor se envía al Director para todo el reparto que ve, no solo para los presentes.

### [10] Valores sin fijar, fallos silenciosos del cargador y partidas existentes de U.A. Severidad: Major
*   **Ids:** design-1-11, C-5, style-1-14.
*   **Discrepancia:** dos de las tres partidas del lector son de U.A. y quedarían con un protagonista adulto por el `DEFAULT false`.
*   ***AI Suggestion:*** PROPOSE FIX.
*   ***Proposed Edit:***
    - **Campo del mundo:** se renombra a `protagonista.menor: "si" | "no" | "libre"`. Valores: U.A. `"si"`, La Séptima Invocación `"no"` (invoca adultos) y El último tren `"libre"`.
    - **Migración:** rellena `historia.protagonista_menor` a partir del mundo. En `"libre"`, la partida existente queda como menor hasta que el lector responda una pregunta al abrirla. Afecta a Teo Marén, en el tren.
    - **Lo desconocido cuenta como menor:** `esMenor` devuelve true si falta el dato.
    - **Cargador:** que falte `fijos.menor` en un personaje es un error fatal al arrancar.
    - **Edad aproximada:** `fijos.edad` admite null, y en casos como «treinta y tantos» `menor` se rellena por lo que diga el texto.

### [11] El registro de uso tiene huecos y la comprobación de G1 es circular. Severidad: Major
*   **Ids:** design-1-13, ZO-11, ZO-14.
*   ***AI Suggestion:*** PROPOSE FIX.
*   ***Proposed Edit:***
    - En el stream, la entrada se registra desde `message_start`. Si hay corte o rechazo, la salida se estima por los caracteres ya emitidos y la fila se marca `estimado = true`.
    - Si falla la escritura del registro, se cuenta y se avisa en `npm run coste`.
    - G1 se comprueba contra el uso de la consola de Anthropic en la misma ventana de tiempo, con una tolerancia del 5 %.
    - Los embeddings de pago, si se activan, se registran como un paso más (`embeddings`).

### [12] `npm run coste` choca con el cerrojo de PGlite. Severidad: Major
*   **Ids:** design-1-14.
*   ***AI Suggestion:*** PROPOSE FIX.
*   ***Proposed Edit:***
    - Endpoint de solo lectura `GET /api/coste`.
    - `npm run coste` lo consulta si el servidor está en marcha. Si no lo está, lee la base directamente, porque no hay cerrojo.
    - CUJ 1 se actualiza.

### [13] Vocabulario de pasos y reintentos incoherente. Severidad: Major
*   **Ids:** structural-1-3, C-4, ZO-15, style-1-10.
*   ***AI Suggestion:*** PROPOSE FIX.
*   ***Proposed Edit:***
    - El enum se define una sola vez en §1: `'director' | 'narrador' | 'extractor' | 'sugerencias' | 'fichas' | 'rumores' | 'embeddings' | 'otro'`. «Rumores» es la pasada de `ecos/`.
    - Los reintentos son `intento > 1`.
    - «Una fila por intento» en todo el documento.

### [14] La lista de palabras tiene falsos positivos concretos. Severidad: Major
*   **Ids:** design-1-10, style-1-11, C-10.
*   ***AI Suggestion:*** PROPOSE FIX.
*   ***Proposed Edit:***
    - La lista pasa a ser de **palabras completas y frases cerradas**, sin raíces: «enamorado/a», «enamorarse», «besar/beso/besos», «romance», «romántico/a», «su pareja», «novio/a», «amante», «atracción por», «la desea/lo desea», «seducir».
    - Se prueba contra todas las naturalezas, vínculos y versiones de rumor que ya existen en los mundos y en las partidas: tiene que dar 0 coincidencias.
    - Una coincidencia en tiempo de juego descarta la escritura y deja registro. En los vínculos sembrados manda `tipo`; la lista no se aplica al cargar.

### [15] `tipo = 'romantico'` frente a CLAUDE.md, y qué hace en E1 con adultos. Severidad: Major
*   **Ids:** design-1-9.
*   ***AI Suggestion:*** PROPOSE FIX.
*   ***Proposed Edit:***
    - En E1, `romantico` entre adultos se guarda, y el Director y el Narrador lo ven como dato, pero no tiene ninguna mecánica propia (ritmo ni tope) hasta la etapa de romance.
    - CLAUDE.md cambia la regla a: «Los vínculos llevan un `tipo`; el romance entre adultos se permite; nunca con un menor, bloqueado en código».
    - El cambio de CLAUDE.md entra en el plan (punto 40).

### [16] Faltan alternativas del brief, y los rechazos no dan su contrapartida. Severidad: Major
*   **Ids:** structural-1-4, structural-1-5, style-1-12.
*   ***AI Suggestion:*** PROPOSE FIX.
*   ***Proposed Edit:***
    - **L. Escalado Haiku → Sonnet:** aplazada a E2, cuando el banco permita comparar modelos con datos fiables.
    - **M. Acusación pública como grave en código:** rechazada por los falsos positivos con «acusa» y similares.
    - **Cada rechazo con su razón técnica:**
      - G: la agregación SQL para el tope y la misma copia de seguridad que la base;
      - I: riesgo acotado, porque el lector puede borrar hechos desde Memoria;
      - J: enlace al Bloqueante 3 del brief.
    - **B** se etiqueta «Aplazada», con su condición para reconsiderarla.

### [17] Afirmaciones falsas o incoherentes. Severidad: Major
*   **Ids:** style-1-1, style-1-3, style-1-4, style-1-5, ZO-7, C-11.
*   ***AI Suggestion:*** PROPOSE FIX.
*   ***Proposed Edit:***
    - **«E0 no cambia el comportamiento»** pasa a: «E0 no cambia la prosa ni lo que se guarda; añade registro, un reintento y cambia el modelo de las sugerencias».
    - **CUJ 3** dice que la cifra viene de la ficha («sirvió doce años») y que el extractor la confunde.
    - **Coste:**
      - las partidas de E0 y las del banco son las mismas (30 turnos del tren y del isekai), así que se cuentan una vez;
      - 3 rondas del banco;
      - total unos 15 USD, con el desglose dado;
      - el aviso de gasto pasa al momento en que el lector aprueba.
    - **La puerta a E2** también exige que pasen las pruebas de G2 y G6.

### [18] Faltan un glosario y el mapa de mundos. Severidad: Major
*   **Ids:** C-6, C-7, style-1-8, C-9, C-14.
*   ***AI Suggestion:*** PROPOSE FIX.
*   ***Proposed Edit:***
    - **Glosario corto** tras el Overview: OOC y c.ai (las apps de rol que el lector usaba antes), Director, Narrador, post-proceso, rebobinar/sellar, hoja de la rama, alcance, grave, naturaleza, rumor (pasada y llegada), formativo, biblia/expediente, «el controlador» (el agente que coordina las partidas de prueba) y «el lector» (el usuario, que también decide).
    - **Mapa de mundos:** una línea por mundo con su id, nombre común y menores.
    - **Ficha:** se distingue entre «datos del mundo (`personajes.json`)» y «ficha generada».

### [19] La regla íntimo→reservado frente a G5. Severidad: Nit (se arregla)
*   **Ids:** C-8.
*   ***AI Suggestion:*** PROPOSE FIX.
*   ***Proposed Edit:*** G5 y la regla dicen lo mismo: el alcance íntimo exige que en la escena haya exactamente un personaje aparte del protagonista. Si hay más, pasa a «reservado».

### [20] Lo antiguo del Director sin `tipo`. Severidad: Nit (se arregla)
*   **Ids:** design-1-15.
*   ***AI Suggestion:*** PROPOSE FIX.
*   ***Proposed Edit:*** a las decisiones guardadas sin `tipo` en `relacionesDelHilo` se les asigna `'otro'` antes de validar (`z.preprocess`). El relleno de `tipo` en los 108 vínculos sembrados se cuenta como trabajo en el punto 28.

### [21] Orden del plan: el prompt se mide antes de tener el banco nuevo. Severidad: Nit (se arregla)
*   **Ids:** design-1-17.
*   ***AI Suggestion:*** PROPOSE FIX.
*   ***Proposed Edit:*** orden de E1: datos fijos → banco ampliado y métrica de inventar/olvidar → validador → cita → prompt y reglas → guardia de menores.

### [22] Redacción. Severidad: Nit (se arregla)
*   **Ids:** style-1-6, style-1-7, style-1-9, style-1-13, ZO-17, structural-1-6, structural-1-7.
*   ***AI Suggestion:*** PROPOSE FIX.
*   ***Proposed Edit:***
    - «un `catch` sin registro que devuelve una extracción vacía»;
    - «un cambio de bajo riesgo»;
    - las frases de style;
    - las latencias, marcadas como estimaciones;
    - el diagrama con todos los caminos de la guardia;
    - las secciones en este orden: Plan, NFR, Alternativas, Riesgos, Decisiones, Open Questions.

### [23] Comparar la calidad de las sugerencias en Haiku 5.5. Severidad: Nit (se arregla)
*   **Ids:** design-1-16.
*   ***AI Suggestion:*** PROPOSE FIX.
*   ***Proposed Edit:*** dentro de las 30 vueltas de E0 se guardan las sugerencias de los dos modelos para 10 turnos, y el lector elige a ciegas. Cuesta menos de 0,10 USD.

---

### [24] Seis tipos de vínculo en vez de un sí/no «romántico». Severidad: Major
*   **Ids:** ZO-4.
*   ***AI Suggestion:*** CONTEST.
*   ***Justification:***
    - Es una decisión del autor que consta en el documento («Decisiones del autor», bloqueo de menores).
    - El sistema de romance de la etapa siguiente necesita distinguir familia, rivalidad y romance para el ritmo.
    - El coste de etiquetar los 108 vínculos se cuenta en el punto [20].

### [25] Edad «libre» del protagonista sin uso todavía. Severidad: Major
*   **Ids:** ZO-6.
*   ***AI Suggestion:*** CONTEST.
*   ***Justification:*** sí tiene uso. El último tren no fija la edad del protagonista, y la partida de Teo Marén depende de ello (ver [10]). Además es una decisión del autor que consta en el documento.

### [26] Carpeta `docs/designs/` frente a `docs/superpowers/specs/`. Severidad: Nit
*   **Ids:** structural-1-9.
*   ***AI Suggestion:*** CONTEST.
*   ***Justification:*** el autor eligió `docs/designs/` al guardar. Se añade una línea a CLAUDE.md (punto 40) con las dos carpetas: specs para el flujo superpowers y designs para el flujo EGM.

---

### [27-32] Declinados
*   **ZO-10** (la escena tranquila cuenta como vacía): con [1] solo cuesta un reintento de unos 2 centavos. Se apunta en riesgos.
*   **ZO-12** (el gasto de hoy y del mes es de E2): es barato y lo necesita la comprobación de G1.
*   **ZO-13** (reutilizar los precios): ya lo hace `llm/precios.ts`.
*   **ZO-16** (demasiado detalle en el plan): ese nivel de detalle es el que pide la plantilla para implementar.
*   **ZO-7, enviar el banco por lotes:** tiene sentido, pero es trabajo nuevo en el banco. Se apunta en Future Improvements.
*   **structural-1-8** (formato de rutas): estético.

---

# Ronda 2 (re-auditoría de la fase 7)

**Fuente:** [critic_report_ronda2.md](critic_report_ronda2.md). Es la última ronda permitida de esta fase.
**Recuento:** PROPOSE FIX 16 (R2-1 a R2-15 y un paquete de menores) · DECLINE: el resto de los menores.

### [R2-1] La regla 1b descartaría casi todos los hechos sobre el protagonista. Severidad: Blocker (regresión)
*   ***AI Suggestion:*** PROPOSE FIX.
*   **Cambio:**
    - La regla 1b no pide el nombre del protagonista.
    - Un «tú/te/ti/tu/contigo» o un verbo en segunda persona de la cita cuenta como mención suya.
    - Se corrige CUJ 4.
    - Se añade al banco un caso con un hecho sobre el protagonista y prosa en segunda persona.

### [R2-2] G3 y la regla 3 se contradicen en el parentesco. Severidad: Major (regresión)
*   ***AI Suggestion:*** PROPOSE FIX.
*   **Cambio:** G3 dice: «la edad, los alias y los parentescos *declarados* salen solo del mundo; un parentesco nuevo puede guardarse si la cita lo afirma y no contradice el mundo».

### [R2-3] «1b.» no es una lista válida en Markdown. Severidad: Major
*   ***AI Suggestion:*** PROPOSE FIX.
*   **Cambio:** se renumeran las reglas 1 a 5.

### [R2-4] Alternativas L y M fuera de grupo, más el desorden de letras (R2-N1). Severidad: Major
*   ***AI Suggestion:*** PROPOSE FIX.
*   **Cambio:** cada alternativa va a su grupo y las letras se reordenan.

### [R2-5] «Reintento» y «repetición» se mezclan. Severidad: Major
*   ***AI Suggestion:*** PROPOSE FIX.
*   **Cambio:**
    - «Reintento» se reserva para `intento > 1` y «repetición» para la del post-proceso.
    - La columna `repeticion boolean` en `llamada_modelo`.
    - CUJ 1 cuenta las repeticiones.

### [R2-6] «Memoria perdida» no la ve el lector. Severidad: Major
*   ***AI Suggestion:*** PROPOSE FIX.
*   **Cambio:**
    - `npm run coste` muestra los turnos con memoria perdida y sin terminar.
    - El medio queda nombrado: `turno.memoria` más una línea en el log.
    - En E1 no se muestra en la interfaz, y queda apuntado en riesgos y en E3.
    - «Registro» se reserva para la pestaña de la interfaz.

### [R2-7] El rescate se gana con palabras vecinas. Severidad: Major
*   ***AI Suggestion:*** PROPOSE FIX.
*   **Cambio:**
    - La puntuación pasa a ser LCS ÷ max(palabras de la cita, palabras de la ventana).
    - La regla 1b se aplica sobre las palabras comunes a la cita del modelo y a la frase rescatada.
    - Se añade como caso de regresión la variante con «Aurelia» en la frase vecina.

### [R2-8] «un/una» y el parentesco ambiguo. Severidad: Major
*   ***AI Suggestion:*** PROPOSE FIX.
*   **Cambio:**
    - Quedan fuera «un/una/uno» y los ordinales.
    - Una palabra de parentesco solo cuenta si va unida a un nombre o a un posesivo («su padre», «hermano de X»).
    - El sentido religioso («padre Oberon») se anota en riesgos.
    - Caso nuevo en el banco.

### [R2-9] Los rumores quedan fuera del muro de G6. Severidad: Major
*   ***AI Suggestion:*** PROPOSE FIX.
*   **Cambio:**
    - Cada eco propuesto lleva un campo obligatorio `romantico: boolean`.
    - El código lo rechaza si alguno de los implicados es menor. Los implicados son el emisor, el receptor y las entidades del hecho de origen.
    - La lista de palabras queda como segunda red.

### [R2-10] No se sabe cómo comparar con los hechos permitidos. Severidad: Major
*   ***AI Suggestion:*** PROPOSE FIX.
*   **Cambio:**
    - «Inventado» es solo lo que coincide con `patronesProhibidos`.
    - «Fuera de la lista» es una columna aparte que se revisa a mano y no bloquea el paso a E2.

### [R2-11] Turnos que se solapan durante la repetición. Severidad: Major
*   ***AI Suggestion:*** PROPOSE FIX.
*   **Cambio:**
    - El turno siguiente de la misma historia espera a que termine el post-proceso anterior, usando el `postprocesoEnCurso` que ya existe.
    - Rebobinar se bloquea mientras dura.
    - La latencia del peor caso queda anotada en riesgos.

### [R2-12] Un post-proceso que no termina deja `ok` sin hechos. Severidad: Major
*   ***AI Suggestion:*** PROPOSE FIX.
*   **Cambio:**
    - El turno se guarda con `memoria = null` («sin terminar»), y el post-proceso lo pasa a `ok` o a `perdida`.
    - `npm run coste` cuenta los que se quedan en null.

### [R2-13] Quién juega los 30 turnos de E0. Severidad: Major
*   ***AI Suggestion:*** PROPOSE FIX.
*   **Cambio:**
    - Los juega el controlador contra la API, con una copia de los datos.
    - El lector solo compara las sugerencias a ciegas.
    - Se ajusta el Given de CUJ 1.

### [R2-14] Frases que prometen más de lo que se comprueba. Severidad: Major
*   ***AI Suggestion:*** PROPOSE FIX.
*   **Cambio:** las tres redacciones que propone el informe.

### [R2-15] Cuándo vuelve U.A. Severidad: Major
*   ***AI Suggestion:*** PROPOSE FIX.
*   **Cambio:**
    - Una sola condición: U.A. vuelve a la prueba cuando la guardia de E1 esté probada (G6).
    - La prosa queda protegida por el prompt y la marca de menor, como riesgo aceptado hasta el filtro de E3.
    - La tabla de riesgos se alinea con esto.

### [R2-N] Paquete de menores. Severidad: Nit
*   ***AI Suggestion:*** PROPOSE FIX para R2-N3, N6, N9, N10, N11, N12, N13, N17 y N19. Son ajustes de redacción y coherencia baratos.
*   ***DECLINE:*** R2-N2, N4, N5, N7, N8, N14, N15, N16 y N18 (estilo menor, formato, o limitaciones que se aceptan tal cual). El N8 se anota en riesgos: el banco va fuera de la ventana de medición.

Ronda 2: Status: resolved. Aplicados: R2-1 a R2-15; menores R2-N3, N6, N9, N10, N11, N12, N13, N17 y N19; nota de R2-N8 en la tabla de riesgos.

Fase 8: recortes aplicados. Repeticiones de `turno.memoria`, salida de `npm run coste`, rescate de la cita y "Decisiones del autor" reducidas a una sola descripción con remisiones (§1, §3, §6; Decisiones como lista de enlaces); filas de Riesgos que repetían el cuerpo (reintentos, memoria no visible, espera del turno siguiente) quitadas; detección de verbos en segunda persona eliminada (el protagonista queda exento de la comprobación de nombre de la regla 2; se mantiene el caso del banco en segunda persona); `PATCH /api/historias/:id/protagonista`, `FijarProtagonistaPeticion`, `fijarProtagonistaMenor` y la pregunta del Lector eliminados (la migración deja adulta la partida de Teo Marén, decisión del 2026-11-18); estimación de salida por caracteres, columna `estimado` y contador de escrituras fallidas aplazados a E2; 409 al rebobinar/regenerar sustituido por esperar la promesa `postprocesoEnCurso`; paso `embeddings` quitado del enum; `fijos.rasgos` opcional; frase sobre el conjunto reservado añadida a G3. Sin aplicar: un solo camino para `npm run coste` y quitar la regla 5 (no aprobados). Líneas: 1622 → 1538.
