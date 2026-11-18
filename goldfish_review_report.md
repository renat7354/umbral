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

---

# Fase 9

**Fuente:** [implementation_readiness_report.md](implementation_readiness_report.md) (etapa 9, ronda 1). Cada hallazgo se ha comprobado contra el código antes de clasificarlo. Las propuestas cambian el plan (puntos 1-40 y Verification Plan); el documento no se ha tocado.

Recuento: **PROPOSE FIX 47 · CONTEST 1 · ESCALATE 1 · DECLINE 11**.

## ESCALATE

### [F9-E1] ¿Las partidas que ya existen reciben el `tipo` de sus vínculos sembrados? — Severidad: Blocker (parte de B-5)
*   **Ids:** codebase-details-1-14, implementation-readiness-1-6.
*   **Discrepancia:** `sembrarVinculosEnPartidasExistentes` usa `ON CONFLICT DO NOTHING` (`worlds/loader.ts`), así que las tres partidas del lector se quedarían con todos sus vínculos en `'otro'` aunque el mundo ya diga su tipo.
*   ***AI Suggestion:*** ESCALATE.
*   **Pregunta:** ¿se rellena el `tipo` de los vínculos sembrados en tus partidas actuales?
    - **A (recomendada). Sí, solo donde siga en `'otro'`.** El sembrado pasa a `ON CONFLICT (historia_id, de_id, a_id) DO UPDATE SET tipo = EXCLUDED.tipo WHERE relacion.tipo = 'otro'`. Las filas sembradas se reconocen por su id `${historiaId}__${de}__${a}`. Pro: el Director ve el tipo correcto también en las partidas viejas. Contra: toca datos de tus partidas reales (solo esa columna), y un `'otro'` que el extractor haya puesto a propósito en una fila sembrada se sustituiría por el del mundo.
    - **B. No; se quedan en `'otro'`.** Se dice de forma explícita en el punto 26 y en Riesgos. Pro: no toca tus partidas. Contra: en ellas el campo no sirve hasta que el extractor lo vaya cambiando, y la etapa de romance partiría de datos vacíos.

## Blockers

### [F9-1] El plan no tiene fases ni puntos de control — Severidad: Blocker
*   **Ids:** implementation-readiness-1-1.
*   **Discrepancia:** los puntos 1-40 son una lista plana; E0 mediría código de E1 y las rondas del banco no tendrían línea base.
*   ***AI Suggestion:*** PROPOSE FIX.
*   ***Justification:*** el propio documento depende del orden («Orden y dependencias», líneas 663-681), pero el plan detallado no lo traslada.
*   ***Proposed change:*** añadir al principio del Detailed Implementation Plan una subsección «Fases» y una línea «Fase: Fn» en cada punto. Cada fase termina con `npm run typecheck` y `npx vitest run <las pruebas de la fase>`, y no se empieza la siguiente sin pasar su puerta:
    - **F0, E0:** puntos 6 y 7 solo en `llamada_modelo` y `turno.memoria`; 8; 11-17; 18-20 solo en etiqueta, `memoria`, repetición y espera del post-proceso; 29 solo `GET /api/coste` y la espera; 31; 35; 38. **Puerta:** los 30 turnos de E0 y el cuadre de `npm run coste` con la consola (±5 %). Después, fuera de la ventana, el punto 34.
    - **F1, datos fijos:** puntos 1-4 en `fijos`, `protagonista`, `protagonistaMenor` y `tipo`; 5; 6 y 7 en sus columnas; el arreglo de `efecto.ts` de [F9-3]; 9-10; 26-28; 30. **Puerta:** los mundos cargan y las pruebas de la migración y del rebobinado pasan.
    - **F2, banco:** puntos 32 y 33. **Puerta:** ronda 1 del banco (línea base, sin validador).
    - **F3, validador y cita:** puntos 1 (`cita`), 6 (`hecho.cita`), 9, 20 (validador y `cita`), 21, 36. **Puerta:** ronda 2.
    - **F4, prompt y reglas:** puntos 20 (regla de íntimo) y 22. **Puerta:** ronda 3.
    - **F5, guardia de menores:** puntos 23-25 y 37.
    - **Cierre:** `--reservados`, la partida real ([F9-34]), lo que quede del punto 39 y el punto 40.

### [F9-2] El relleno `turno.memoria = 'ok'` no puede ir en `schema.sql` — Severidad: Blocker
*   **Ids:** implementation-readiness-1-2, codebase-details-1-4 (parte), style-1-3.
*   **Discrepancia:** `migrar()` ejecuta `schema.sql` entero en cada arranque (`db/migrate.ts:12-13`), así que cada reinicio marcaría `ok` los turnos sin terminar.
*   ***AI Suggestion:*** PROPOSE FIX.
*   ***Justification:*** comprobado en `migrate.ts`; el patrón correcto ya existe (`aplicarUnaVez`, como `relacion-intensidad-100`). La razón que da el plan apoyaría un estado «desconocido», no `ok`.
*   ***Proposed change:*** en el punto 6 queda solo el `ALTER TABLE turno ADD COLUMN IF NOT EXISTS memoria text CHECK (...)`. En el punto 7: `aplicarUnaVez(db, 'turno-memoria-ok', "UPDATE turno SET memoria = 'ok' WHERE memoria IS NULL")`, que corre una sola vez, en el primer arranque tras la migración, cuando no hay ningún turno en curso. Razón que se da: «para que `npm run coste` no cuente como sin terminar los turnos anteriores a E0». La misma nota va a la tabla de estados de §3. Prueba nueva en `tests/migracion.test.ts`: un turno con `memoria` null creado después del primer `migrar` sigue en null tras un segundo `migrar`.

### [F9-3] Rebobinar con instantáneas anteriores a la migración rompe `relacion` y pone a NULL `protagonista_menor` — Severidad: Blocker
*   **Ids:** codebase-details-1-1, implementation-readiness-1-4.
*   **Discrepancia:** `ponerFilaEn` (`db/repos/efecto.ts:84-108`) restaura con `INSERT … SELECT * FROM jsonb_populate_record(NULL::tabla, $1)` y `ON CONFLICT DO UPDATE` sobre todas las columnas de `columnasDe`: una clave que falta en el JSON se vuelve NULL y el DEFAULT no se aplica.
*   ***AI Suggestion:*** PROPOSE FIX.
*   ***Justification:*** comprobado. Las instantáneas se toman con `to_jsonb(t)` (`efecto.ts:129, 174`), así que una instantánea antigua no tiene las columnas nuevas. Pasa con `relacion.tipo` (es NOT NULL: el rebobinado lanza un error), con `historia.protagonista_menor` (`ritmo.ts` registra `historia` en cada turno: la partida adulta de Teo Marén volvería a contar como menor) y también con `personaje.fijos`, que el revisor no menciona (los adultos pasarían a menores y el validador se quedaría sin datos hasta el siguiente arranque). Parchear `efecto_turno` arregla solo estas columnas y reescribe el historial de tus partidas; arreglar `ponerFilaEn` vale para cualquier columna futura y no toca datos.
*   ***Proposed change:*** punto nuevo en «Base de datos», «`packages/server/src/db/repos/efecto.ts` (Modify)», en F1:
    - `ponerFilaEn` usa solo las columnas presentes en el objetivo: `const presentes = columnas.filter((c) => Object.hasOwn(objetivo, c))`.
    - SQL: `INSERT INTO t (<presentes>) SELECT <presentes> FROM jsonb_populate_record(NULL::t, $1::jsonb) ON CONFLICT (<claves>) DO UPDATE SET` solo las presentes que no son clave.
    - Efecto: una columna que no existía cuando se tomó la instantánea toma su DEFAULT si la fila se vuelve a crear (`tipo = 'otro'`), y conserva su valor actual si la fila existe (`protagonista_menor`, `fijos`). `to_jsonb` incluye las columnas que valen null, así que con las instantáneas nuevas nada cambia: un null guardado se sigue restaurando como null.
    - Se quita del punto 6 la frase «así que el campo viaja con la fila» y se remite a este punto.
    - Pruebas en `tests/efecto.test.ts`, cada una con una instantánea escrita a mano sin la columna: (a) deshacer y rehacer la creación de una `relacion` sin `tipo` no lanza error y deja `'otro'`; (b) deshacer un turno cuya instantánea de `historia` no tiene `protagonista_menor` conserva `false`; (c) lo mismo con `personaje.fijos`; (d) una instantánea nueva con un null explícito sigue restaurando null.

### [F9-4] `ConRegistro` no puede saber `intento` ni `modelo` — Severidad: Blocker
*   **Ids:** implementation-readiness-1-3, codebase-details-1-6, codebase-details-1-7.
*   **Discrepancia:** `ConReintentos` pasa las mismas `opciones` en cada intento (`llm/index.ts:38-52`), y el id del modelo solo existe dentro de `ProveedorAnthropic` (`anthropic.ts:87-90`); `OpcionesJson.modelo` es `'director' | 'rapido'` (`provider.ts:39`).
*   ***AI Suggestion:*** PROPOSE FIX.
*   ***Justification:*** comprobado en los tres archivos.
*   ***Proposed change:***
    - Punto 11: la etiqueta pasa a ser un tipo con nombre, `EtiquetaLlamada { paso; historiaId?; turnoId?; repeticion?; intento? }`. `ResultadoJson`, el fragmento `fin` del stream y `ErrorDeModelo` ganan `modelo: string`.
    - Punto 12: `ProveedorAnthropic` calcula el id del modelo una vez por llamada y lo pone en el resultado, en `fin` y en cualquier `ErrorDeModelo` que lance.
    - Punto 15: `ConReintentos` llama al interno con `{ ...opciones, etiqueta: { ...opciones.etiqueta, intento: n + 1 } }`. El stream no tiene reintentos: `ConRegistro` usa `intento = 1` si falta.
    - Punto 13: `ConRegistro` toma `modelo` del resultado o del error; si no viene (un error de red antes de la respuesta), guarda `'desconocido'`.
    - El simulado devuelve `modelo: 'simulado'`.

### [F9-5] `relacion.tipo` de los vínculos sembrados no tiene por dónde llegar a la base — Severidad: Blocker
*   **Ids:** codebase-details-1-14, implementation-readiness-1-6.
*   **Discrepancia:** `VinculoEsquema` (`loader.ts:32-36`), `VinculoInicial` y su mapeo no tienen `tipo`, y el INSERT de `sembrarVinculosIniciales` usa una lista de columnas explícita sin `tipo`: todo quedaría en `'otro'` sin aviso.
*   ***AI Suggestion:*** PROPOSE FIX (el caso de las partidas existentes va en [F9-E1]).
*   ***Justification:*** comprobado en `loader.ts`.
*   ***Proposed change:*** el punto 26 enumera: `VinculoEsquema` gana `tipo: z.enum(TIPOS_VINCULO)`, obligatorio; `VinculoInicial` gana `tipo`; el mapeo de `leerMundoDeDisco` lo copia; el INSERT de `sembrarVinculosIniciales` añade la columna `tipo` y su parámetro. Las partidas existentes siguen la respuesta a [F9-E1].

## Majors

### [F9-6] El relleno de `protagonista_menor` no cabe en `migrar` — Severidad: Major
*   **Ids:** codebase-details-1-3, implementation-readiness-1-5.
*   **Discrepancia:** `migrar` corre en `crearContexto` (`contexto.ts:29`), antes de `cargarMundosDeDisco` (`index.ts:60`).
*   ***AI Suggestion:*** PROPOSE FIX.
*   ***Justification:*** comprobado en `contexto.ts` e `index.ts`.
*   ***Proposed change:*** el punto 7 exporta `rellenarProtagonistaMenor(db)` desde `migrate.ts`, y un punto nuevo, «`packages/server/src/index.ts` (Modify)», la llama en `arrancar()` justo después de `cargarMundosDeDisco`. Es idempotente sin `aplicarUnaVez`: solo toca filas con `protagonista_menor IS NULL`, cruzando con `mundo.protagonista->>'menor'`. Si falla, se escribe en el log y el servidor arranca: el null cuenta como menor, que es el lado seguro. La prueba de la migración del punto 37 llama a esta función.

### [F9-7] El turno de apertura quedaría siempre «sin terminar» — Severidad: Major
*   **Ids:** codebase-details-1-4, implementation-readiness-1-8.
*   **Discrepancia:** `abrirHistoria` (`engine/turno.ts:332-348`) guarda el turno de apertura sin post-proceso.
*   ***AI Suggestion:*** PROPOSE FIX.
*   ***Justification:*** comprobado; ese turno no tiene extracción y no se puede regenerar (`rutas.ts:275`).
*   ***Proposed change:*** el punto 18 añade: «`abrirHistoria` guarda el turno de apertura con `memoria = 'ok'`, porque no tiene extracción». Además, `resumenPorPaso` excluye `indice = 0` de los recuentos de turnos.

### [F9-8] Los errores del cargador no son fatales hoy — Severidad: Major
*   **Ids:** codebase-details-1-13, implementation-readiness-1-6.
*   **Discrepancia:** `cargarMundosDeDisco` captura el error de cada mundo y solo lo escribe en el log (`loader.ts:217-231`).
*   ***AI Suggestion:*** PROPOSE FIX.
*   ***Justification:*** comprobado.
*   ***Proposed change:*** el punto 26 dice: «`cargarMundosDeDisco` relanza el error de cualquier carpeta que tenga `mundo.json`, con el mundo y el id en el mensaje, y `arrancar()` falla. Las carpetas sin `mundo.json` se siguen ignorando». `hilosInicialesDe` y `vinculosInicialesDe` conservan su `catch`, porque un mundo roto ya habría parado el arranque. Se corrige igual el diagrama de la línea 358.

### [F9-9] La lista de archivos de los repositorios es incorrecta — Severidad: Major
*   **Ids:** codebase-details-1-15, implementation-readiness-1-13, style-1-4.
*   **Discrepancia:** `fijos` vive en `db/repos/personaje.ts`, no en `mundo.ts`; «el repositorio de historia/turno» no es una ruta; falta quién guarda el `tipo` del extractor.
*   ***AI Suggestion:*** PROPOSE FIX.
*   ***Justification:*** comprobado: `guardarPersonaje` (`personaje.ts:28`), `crearHistoria` (`historia.ts:31`), `guardarTurno` (`turno.ts:46`), `listarMundos` (`mundo.ts:106`), `guardarRelacion` (`hilo.ts:155`).
*   ***Proposed change:*** el punto 10 se reescribe con una viñeta por archivo:
    - `db/repos/personaje.ts`: `guardarPersonaje` escribe `fijos` (también en su lista de `ON CONFLICT`); `aPersonaje` lo lee, y si es null devuelve `{ menor: true, edad: null, alias: [], rasgos: [], parentescos: [], sinParentesco: [] }`. Nunca `menor: false` por defecto.
    - `db/repos/mundo.ts`: guarda y lee `protagonista`; null se lee como `{ menor: 'libre' }`; `listarMundos` añade el campo.
    - `db/repos/historia.ts`: `crearHistoria` y `aHistoria` con `protagonista_menor`.
    - `db/repos/turno.ts`: `guardarTurno` escribe `memoria` al insertar y su `ON CONFLICT` no la pisa; `fijarMemoria(db, turnoId, estado)` es nueva, y el post-proceso la llama al terminar la extracción.
    - `db/repos/hilo.ts`: `guardarRelacion` y su lectura con `tipo`.
    - `engine/registro.ts`: `aplicarRelaciones` y `aplicarEntreEllos` pasan el `tipo` de la extracción a `guardarRelacion`.

### [F9-10] Hacer obligatorios los campos nuevos rompe archivos que el plan no lista — Severidad: Major
*   **Ids:** codebase-details-1-8, codebase-details-1-19, implementation-readiness-1-13, style-1-44.
*   **Discrepancia:** los literales de `Uso`, `Turno`, `Historia`, `Mundo` y `Relacion` en `provider.ts:19`, `llm/simulado.ts`, `engine/turno.ts:182`, `eval/informe.ts`, `tests/ayuda.ts` y otras pruebas dejan de compilar; `sumarCoste` y `CosteTurno` se quedan cortos.
*   ***AI Suggestion:*** PROPOSE FIX.
*   ***Justification:*** el typecheck los encontraría, pero el plan tiene que decir qué valor lleva cada literal.
*   ***Proposed change:*** el punto 39 sustituye «los literales de `Hecho`» por la lista de rutas del informe (M-5), con el valor de cada campo: `escrituraCache: 0`, `memoria: 'ok'`, `protagonistaMenor: false`, `protagonista: { menor: 'no' }`, `tipo: 'otro'`, `cita: null`. Y un punto nuevo para el coste del turno: `CosteTurno` (`shared/src/types/historia.ts:78-84`) gana `tokensEscrituraCache`, que `sumarCoste` (`turno.ts:373-381`) rellena; los turnos guardados sin el campo se leen con 0. `PorQue.tsx` lo suma al total que ya muestra, así que la cifra de la pestaña sigue siendo la de hoy (hoy `aUso` ya la mete en la entrada).

### [F9-11] `z.enum([...TipoVinculo])` no compila — Severidad: Major
*   **Ids:** style-1-6, implementation-readiness-1-22.
*   **Discrepancia:** un tipo de unión no se puede expandir dentro de un array.
*   ***AI Suggestion:*** PROPOSE FIX.
*   ***Justification:*** es un error de TypeScript.
*   ***Proposed change:*** punto 1: `export const TIPOS_VINCULO = ['amistad', 'rivalidad', 'familia', 'profesional', 'romantico', 'otro'] as const; export type TipoVinculo = (typeof TIPOS_VINCULO)[number];`. Los puntos 20 y 26 usan `z.enum(TIPOS_VINCULO)`. El `CHECK` de SQL repite la lista y lo prueba [F9-14].

### [F9-12] `protagonistaMenor` con dos tipos, y la petición con la polaridad contraria — Severidad: Major
*   **Ids:** style-1-2.
*   **Discrepancia:** `MundoResumen.protagonistaMenor` es `'si'|'no'|'libre'` y `Historia.protagonistaMenor` es `boolean|null`; la petición usa `protagonistaAdulto`.
*   ***AI Suggestion:*** PROPOSE FIX.
*   ***Justification:*** el mismo nombre con dos tipos invita a errores en `rutas.ts`.
*   ***Proposed change:*** punto 4: `MundoResumen.protagonista: { menor: 'si' | 'no' | 'libre' }`, igual que `Mundo.protagonista`; los puntos 29 y 30 se ajustan. Una línea en el punto 4: «la petición dice `protagonistaAdulto` porque es la respuesta a la pregunta del formulario, “¿Tu personaje es mayor de edad?”; `rutas.ts` la invierte».

### [F9-13] La frase de la línea 952 no tiene sujeto y contradice §4 y §8 — Severidad: Major
*   **Ids:** style-1-1.
*   **Discrepancia:** la marca de menor del protagonista sale de `Historia`, no de `fijos`.
*   ***AI Suggestion:*** PROPOSE FIX.
*   ***Justification:*** comprobado contra §4.
*   ***Proposed change:*** sustituir la línea 952 por: «`fijos` es la única fuente de la edad, la marca de menor, los alias y los parentescos de los personajes que no son el protagonista. Del protagonista, la marca sale de `Historia.protagonistaMenor` (punto 3)».

### [F9-14] `PASOS_LLAMADA`, «una sola vez» y el `CHECK` — Severidad: Major
*   **Ids:** style-1-5.
*   **Discrepancia:** el `CHECK` de SQL repite los valores, y «el esquema» es ambiguo.
*   ***AI Suggestion:*** PROPOSE FIX.
*   ***Justification:*** SQL no puede importar una constante de TypeScript.
*   ***Proposed change:*** punto 11: «`PASOS_LLAMADA` (`as const`) es la única definición en código, y `PasoLlamada` sale de ella. El `CHECK` de `schema.sql` repite la lista». Punto 35: una prueba inserta una fila por cada valor de `PASOS_LLAMADA` y otra con un valor inventado, que tiene que fallar. Lo mismo para `TIPOS_VINCULO` en `relacion`.

### [F9-15] `parentescos.relacion` es texto libre y la regla 4 usa una lista cerrada — Severidad: Major
*   **Ids:** implementation-readiness-1-10 (la parte de datos).
*   **Discrepancia:** no se puede comparar una cadena libre con la lista de la regla 4.
*   ***AI Suggestion:*** PROPOSE FIX.
*   ***Justification:*** la regla 4 necesita igualdad exacta.
*   ***Proposed change:*** punto 2: `PARENTESCOS = ['hermano', 'padre', 'madre', 'hijo', 'conyuge', 'primo', 'tio', 'abuelo', 'sobrino', 'cunado'] as const` y `parentescos: { con: string; relacion: (typeof PARENTESCOS)[number] }[]`. Punto 21: `PALABRAS_PARENTESCO`, un mapa de palabra a valor canónico (hermana → hermano; esposa, esposo, marido y «mujer de» → conyuge, etc.), que comparten las reglas 2 y 4 ([F9-22]).

### [F9-16] Reutilizar los precios que ya existen y nombrar los modelos — Severidad: Major
*   **Ids:** codebase-details-1-9, implementation-readiness-1-17, style-1-25.
*   **Discrepancia:** `eval/informe.ts:17-40` ya tiene `PRECIOS`, `precioDe` (por prefijo) y `costeUsd`; una búsqueda exacta no encontraría `claude-haiku-4-5-20251001`, y «los modelos en uso» es un conjunto abierto.
*   ***AI Suggestion:*** PROPOSE FIX.
*   ***Justification:*** comprobado. Coincide con lo que se dijo al declinar ZO-13: `llm/precios.ts` es esa misma tabla, movida.
*   ***Proposed change:*** punto 14: «se mueven `PRECIOS`, `precioDe` (búsqueda por el prefijo más largo) y `costeUsd` de `eval/informe.ts` a `llm/precios.ts`; `PRECIOS` pasa de `[entrada, salida]` a `{ entrada; salida }`, y la lectura de caché (10 %) y la escritura (125 % de la entrada) se calculan». Los modelos se nombran por id: los de `config.ts` por defecto (`claude-opus-5` del Narrador, el del Director y `claude-haiku-5-5`), `claude-haiku-4-5` (comparación a ciegas) y `claude-sonnet-5` (banco). Los precios se copian de la página de precios de Anthropic el día de implementar, con la fecha en un comentario. `eval/informe.ts` y `tests/eval-puntuar.test.ts:198` importan desde la ruta nueva.

### [F9-17] Las firmas que llevan la etiqueta no están definidas, y falta `extractor` — Severidad: Major
*   **Ids:** implementation-readiness-1-14, codebase-details-1-21, style-1-7.
*   **Discrepancia:** `dirigir`, `narrar`, `generarSugerencias`, `asegurarFicha(s)` y `pasadaDeEcos` no reciben ids; `asegurarFicha` también se llama desde `rutas.ts`; el punto 19 omite `extractor`.
*   ***AI Suggestion:*** PROPOSE FIX.
*   ***Justification:*** sin firmas, cada implementador inventa una.
*   ***Proposed change:*** punto 19: cada una de esas funciones gana un último parámetro `etiqueta: EtiquetaLlamada` ([F9-4]) y lo pasa tal cual al proveedor. `jugarTurno` las construye con `historiaId` y `turnoId`; el post-proceso, con los ids de `OpcionesPostproceso` (`postproceso.ts:158-159`); `rutas.ts` llama a `asegurarFicha` con `{ paso: 'fichas', historiaId }`, sin turno. Se añade `extractor` (`postproceso.extraer`) a la lista de pasos. «Ninguna otra lógica cambia» pasa a «solo cambian las firmas, para recibir la etiqueta».

### [F9-18] Qué uso se registra cuando la respuesta no valida — Severidad: Major
*   **Ids:** implementation-readiness-1-18.
*   **Discrepancia:** si `messages.parse` lanza al validar, el `usage` se pierde.
*   ***AI Suggestion:*** PROPOSE FIX.
*   ***Justification:*** hoy cualquier error que no sea `ErrorDeModelo` se envuelve sin uso (`anthropic.ts:134-136`).
*   ***Proposed change:*** punto 12: `generarJson` usa `messages.create` con el mismo `output_config` (`zodOutputFormat`) y valida el texto con `opciones.esquema.safeParse(JSON.parse(...))`. Así la respuesta y su `usage` existen siempre antes de validar, y el `ErrorDeModelo` de «no valida» o de «rechazo» lleva el uso. Un error del SDK antes de la respuesta (red, 4xx, 5xx) se registra sin uso, con tokens a 0 y `ok = false`.

### [F9-19] Dónde se espera el post-proceso y qué rutas lo esperan — Severidad: Major
*   **Ids:** implementation-readiness-1-7, codebase-details-1-16, style-1-29.
*   **Discrepancia:** `montarEntradaDirector` lee la memoria antes del Director (`turno.ts:96-102`); `POST /api/turnos/:id/activar` y `DELETE /api/historias/:id` no esperan.
*   ***AI Suggestion:*** PROPOSE FIX.
*   ***Justification:*** comprobado en `turno.ts` y `rutas.ts:182, 255-262`.
*   ***Proposed change:*** punto 18: «`postprocesoEnCurso` es un `Map<historiaId, Promise<void>>` del módulo. `jugarTurno` espera la promesa al principio, antes de `montarEntradaDirector`. Al lanzar el post-proceso se guarda la promesa, y un `finally` la borra solo si sigue siendo la misma». Punto 29: esperan `esperarPostproceso` las rutas de rebobinar, regenerar, activar y borrar la historia. Punto 38: un caso para `activar`.

### [F9-20] Qué pasa después de `perdida` — Severidad: Major
*   **Ids:** implementation-readiness-1-9, style-1-30.
*   **Discrepancia:** no se dice si sigue el resto del post-proceso, qué forma tiene el «fallo explícito» ni cuándo se llama a `fijarMemoria`.
*   ***AI Suggestion:*** PROPOSE FIX.
*   ***Justification:*** CLAUDE.md: «si una pasada del post-proceso falla, el turno sigue siendo válido».
*   ***Proposed change:*** punto 20: «`extraer` devuelve `{ extraccion; memoria: 'ok' | 'perdida' }`. Con `perdida`, la extracción es la vacía y el resto del post-proceso (estados, registro, ecos, `sellarEfectos`) sigue igual. `fijarMemoria` se llama después del bucle de hechos y antes de `sellarEfectos`».

### [F9-21] «Reintento» y «repetición» mezclados en las pruebas — Severidad: Major
*   **Ids:** style-1-16.
*   **Discrepancia:** «falla dos veces» y «falla una vez» no distinguen los términos fijados en R2-5.
*   ***AI Suggestion:*** PROPOSE FIX.
*   ***Justification:*** contradice el vocabulario acordado.
*   ***Proposed change:*** punto 38: «un extractor que falla en la llamada original (sus 2 intentos) y en la repetición (sus 2 intentos)…» y «un extractor que falla en la llamada original y acierta en la repetición…».

### [F9-22] `validarHechos` deja al implementador decisiones de algoritmo — Severidad: Major
*   **Ids:** implementation-readiness-1-10, style-1-8, style-1-9, codebase-details-1-27.
*   **Discrepancia:** faltan el alcance de `fijos`, el tipo de `motivo`, lo que devuelve `rescatarCita` bajo el umbral, y una definición operativa de las reglas 3-5, de los nombres y del protagonista.
*   ***AI Suggestion:*** PROPOSE FIX.
*   ***Justification:*** §6 dice qué comprueba cada regla, pero no cómo se reconoce cada cosa.
*   ***Proposed change:*** punto 21:
    - **Firma:** `validarHechos(propuestas, { fuentes: { prosa; entradaJugador }, reparto: Map<id, FijosPersonaje & { nombre }>, protagonista: { id; nombre } })`. `reparto` es todo el reparto del mundo, no solo los presentes, para reconocer también a los ausentes.
    - **Tipos:** `motivo: { regla: 1 | 2 | 3 | 4 | 5; detalle: string }`; `rescatarCita(...) → { texto; comunes: string[]; puntuacion } | null`, null bajo el umbral.
    - **Cita exacta:** también tiene que caber en una sola frase; si cruza frases, pasa por el rescate.
    - **Nombres:** un personaje aparece si su nombre completo, su primer nombre o un alias declarado aparece como secuencia de palabras completas tras normalizar. El protagonista se reconoce por `protagonista.nombre` y queda exento en la regla 2.
    - **Números:** se comparan por valor («12» = «doce»).
    - **Palabra de parentesco «unida»:** precedida de un posesivo (`su`, `sus`, `mi`, `tu`, `nuestro/a`) o pegada a un nombre, con como mucho «de» en medio.
    - **Regla 3:** cada «N años» del hecho se asocia al nombre de `entidades` más cercano antes de él en la misma frase; se descarta si ese personaje tiene `edad` conocida y distinta de N.
    - **Regla 4:** la terna es (el personaje junto al posesivo o antes de la palabra, la palabra canónica, el personaje tras «de» o la otra entidad). Si la terna no se puede formar, la regla no descarta.
    - **Regla 5:** se descarta si el hecho contiene un alias declarado de Y, Y no está en `entidades` y algún X sí.
    - `PALABRAS_PARENTESCO` es una constante del módulo que usan las reglas 2 y 4 ([F9-15]).

### [F9-23] El extractor y el banco no reciben `fijos`, y el banco solo admite un mundo — Severidad: Major
*   **Ids:** codebase-details-1-17, implementation-readiness-1-11.
*   **Discrepancia:** `ContextoExtractor` (`prompts/extractor.ts:175-187`) no lleva `fijos`, y `eval/contexto.ts:24-31` tiene fijo `la-septima-invocacion`.
*   ***AI Suggestion:*** PROPOSE FIX.
*   ***Justification:*** comprobado en `eval/contexto.ts:30`.
*   ***Proposed change:*** punto 22: `ContextoExtractor.reparto`, con los `fijos` de los presentes, que rellenan `postproceso.extraer` y `eval/contexto.ts`. Punto 32: `CasoExtractor.mundoId` (por defecto `la-septima-invocacion`) y `cargarMundoDelBanco(mundoId)`; `eval/contexto.ts` entra en la lista de archivos.

### [F9-24] Tres prompts siguen diciendo «nunca atracción ni romance» — Severidad: Major
*   **Ids:** codebase-details-1-12.
*   **Discrepancia:** `prompts/extractor.ts:155`, `prompts/director.ts:96` y `prompts/ecos.ts:12` contradicen `tipo: 'romantico'`.
*   ***AI Suggestion:*** PROPOSE FIX.
*   ***Justification:*** comprobado.
*   ***Proposed change:*** los puntos 22, 24 y 25 citan su línea y la sustituyen por: «La naturaleza describe cercanía u hostilidad. Si la relación es romántica, se marca con `tipo: 'romantico'` (en los rumores, `romantico: true`); nunca puede implicar a un menor».

### [F9-25] `validarEcos` es puro y síncrono — Severidad: Major
*   **Ids:** codebase-details-1-11, implementation-readiness-1-12, style-1-10.
*   **Discrepancia:** `validarEcos` (`ecos/validar.ts:64`) es síncrono y no tiene `db`, pero el plan le mete `romanceProhibido(db, …)`; `ContextoValidacion.hechos` no tiene `entidades`.
*   ***AI Suggestion:*** PROPOSE FIX.
*   ***Justification:*** comprobado.
*   ***Proposed change:*** punto 23: `romanceProhibido` se parte en un núcleo puro, `romanceProhibidoCon(menores: Set<string>, ids, { tipo, romantico, texto })`, y la versión con `db` que lo envuelve. Punto 24: `ContextoValidacion.menores: Set<string>`, calculado en `pasada.ts` con `esMenor`; `hechos[]` gana `entidades: string[]`; `PropuestaEco` gana `romantico`; se quita «gana lo necesario». Se dan viñetas para `engine/registro.ts` y `ecos/llegada.ts` (o se quitan del encabezado si no cambian), y se listan `tests/ecos-validar.test.ts` y `tests/ecos-pasada.test.ts`.

### [F9-26] `engine/fichas.ts` escribe una relación sin guardia — Severidad: Major
*   **Ids:** codebase-details-1-10.
*   **Discrepancia:** `asegurarFicha` crea la relación con el jugador (`fichas.ts:200-214`), también desde `rutas.ts`, sin `romanceProhibido` y sin `tipo`.
*   ***AI Suggestion:*** PROPOSE FIX.
*   ***Justification:*** comprobado; ese literal deja de compilar con `tipo` obligatorio.
*   ***Proposed change:*** el punto 24 añade `engine/fichas.ts`: la relación nace con `tipo: 'otro'`; `FichaGeneradaEsquema.relacionContigo` no gana `tipo` (lo pone después el extractor); su `naturaleza` pasa por `romanceProhibido`, y si devuelve un motivo se guarda `'desconocido'` y queda una línea en el log.

### [F9-27] De dónde sale la línea fija «es menor» del Director — Severidad: Major
*   **Ids:** codebase-details-1-18, implementation-readiness-1-12.
*   **Discrepancia:** ni `EntradaDirector` ni `ResenaEnContexto` llevan la marca de menor.
*   ***AI Suggestion:*** PROPOSE FIX.
*   ***Justification:*** sin el dato en la entrada, el prompt no puede escribir la línea.
*   ***Proposed change:*** punto 25: `EntradaDirector.menores: string[]` (ids), que rellena `precarga.ts` con `esMenor` sobre todo el reparto que ve el Director; el Narrador la recibe filtrada a los presentes. La línea va en la parte volátil del mensaje, junto al reparto, y no en `bloqueEstableDirector`, para no tocar la caché. Entran en la lista `shared/src/types/director.ts`, `eval/contexto.ts:74-101` y `tests/ecos-pasada.test.ts:392,462,477`.

### [F9-28] «Si no ha respondido» resucita la pregunta que quitó la fase 8 — Severidad: Major
*   **Ids:** style-1-11.
*   **Discrepancia:** la pregunta al abrir la partida se eliminó en la fase 8.
*   ***AI Suggestion:*** PROPOSE FIX.
*   ***Justification:*** consta en el registro de la fase 8 de este informe.
*   ***Proposed change:*** punto 25: «incluido el protagonista si `protagonistaMenor` es true o null».

### [F9-29] `npm run coste` choca con la autenticación, el puerto y la configuración — Severidad: Major
*   **Ids:** codebase-details-1-5, implementation-readiness-1-16, style-1-12, style-1-13.
*   **Discrepancia:** todas las rutas salvo `/api/entrar` y `/api/salud` exigen la cookie (`rutas.ts:83-91`); el puerto va fijo en el plan; el NFR y el punto 31 se contradicen; no se dice cómo llega `--turnos`.
*   ***AI Suggestion:*** PROPOSE FIX.
*   ***Justification:*** comprobado. Hacer pública la ruta no conviene, porque el servidor escucha en `0.0.0.0`.
*   ***Proposed change:*** punto 31: `coste.ts` lee la configuración con el mismo cargador que el servidor, firma la cookie con `firmaDeSesion(config.claveAcceso)` (se exporta desde `rutas.ts` o se mueve a `util/sesion.ts`) sin imprimirla, y llama a `http://localhost:${config.puerto}/api/coste?ultimosTurnos=N[&historiaId=…]`. Si el servidor no responde, abre la base de `config.rutaPglite`. El NFR pasa a: «usa la configuración del servidor (puerto, ruta de la base y clave) y nunca imprime un secreto».

### [F9-30] `ResumenCoste` y `resumenPorPaso` sin forma concreta — Severidad: Major
*   **Ids:** implementation-readiness-1-15, style-1-22.
*   **Discrepancia:** faltan la interfaz, los tipos SQL y la definición de cada cifra.
*   ***AI Suggestion:*** PROPOSE FIX.
*   ***Justification:*** estas cifras son la puerta de E0.
*   ***Proposed change:*** el punto 4 da la interfaz: `ResumenCoste { alcance: { historiaId: string | null; ultimosTurnos: number | null }; turnos: number; porPaso: { paso; llamadas; reintentos; repeticiones; entrada; salida; cacheLectura; cacheEscritura; usd: number | null }[]; totalUsd; mediaPorTurnoUsd; hoyUsd; mesUsd; turnosDiariosCon50; memoriaPerdida: { n; pct }; sinTerminar: { n; pct }; modelosSinPrecio: string[] }`. Definiciones:
    - `ultimosTurnos`: los N turnos más recientes por `turno.creado_en`, de la historia dada o de todas, sin el de apertura;
    - media por turno: USD de las llamadas con `turno_id` en el alcance ÷ número de esos turnos; las llamadas sin turno (fichas desde las rutas) cuentan en el total, no en la media;
    - hoy y mes: día y mes naturales en la hora local del servidor;
    - turnos diarios: `floor(50 / 30 / mediaPorTurnoUsd)`;
    - porcentajes: sobre los turnos del alcance.

    Punto 6: tokens y `ms` como `integer NOT NULL DEFAULT 0`, `intento integer NOT NULL DEFAULT 1`, `ok boolean NOT NULL`, `creado_en timestamptz NOT NULL DEFAULT now()`. Punto 8: `fila` es `Omit<LlamadaModelo, 'id' | 'creadoEn'>`.

### [F9-31] Cuándo se hace la comparación a ciegas y si contamina G1 — Severidad: Major
*   **Ids:** style-1-15, implementation-readiness-1-25.
*   **Discrepancia:** no se dice si corre dentro de la ventana de medición de E0.
*   ***AI Suggestion:*** PROPOSE FIX.
*   ***Justification:*** sus llamadas sumarían en la consola y romperían el cuadre del 5 %.
*   ***Proposed change:*** punto 34: «se ejecuta después de cerrar la ventana de E0»; script `npm run eval:sugerencias`; lee las 10 entradas de la copia de `datos/` del scratchpad usada en E0; escribe las sugerencias y la correspondencia en dos archivos del scratchpad; usa `claude-haiku-4-5-20251001` y `claude-haiku-5-5`. «Cuesta menos de 0,10 USD» pasa a «se estima en menos de 0,10 USD». Se añade a la fila de riesgos que pone el banco fuera de la ventana.

### [F9-32] Las métricas del banco no se pueden calcular tal como están — Severidad: Major
*   **Ids:** implementation-readiness-1-19, style-1-14, style-1-40, codebase-details-1-20.
*   **Discrepancia:** los campos nuevos no tienen forma, «verdadero» no está definido, dos criterios necesitan lógica de `postproceso`, y `entradaJugador` ya existe (`eval/tipos.ts:60`).
*   ***AI Suggestion:*** PROPOSE FIX.
*   ***Justification:*** comprobado `eval/tipos.ts:60`.
*   ***Proposed change:*** punto 32:
    - formatos: `hechosRequeridos: { claves: string[] }[]` (todas las palabras, tras normalizar), `hechosPermitidos: { claves: string[] }[]`, `patronesProhibidos: string[]` (expresiones regulares sobre el texto normalizado), `tipoEsperado: { de; a; tipo }[]`, `reservado: boolean`;
    - «verdadero» = coincide con un requerido o un permitido, y con ningún prohibido;
    - `esExtraccionVacia` y `forzarReservado` se sacan de `postproceso.ts` como funciones puras, y el banco las usa;
    - `entradaJugador` sale de la lista de campos nuevos.

### [F9-33] El plan de verificación contradice `tsconfig.json` — Severidad: Major
*   **Ids:** codebase-details-1-2, style-1-48.
*   **Discrepancia:** `tsconfig.json:13` tiene `"exactOptionalPropertyTypes": false`.
*   ***AI Suggestion:*** PROPOSE FIX.
*   ***Justification:*** comprobado; las opciones activas son `strict` y `noUncheckedIndexedAccess` (líneas 9-10).
*   ***Proposed change:*** «Static Analysis & Linting: el proyecto no tiene linter ni más análisis estático que el typecheck estricto (`strict` y `noUncheckedIndexedAccess`)». El documento deja de mencionar `exactOptionalPropertyTypes`.

### [F9-34] La partida real no sigue CLAUDE.md — Severidad: Major
*   **Ids:** implementation-readiness-1-20, style-1-49.
*   **Discrepancia:** «una partida real de 6 turnos» no dice mundo, criterio de terminado ni el procedimiento obligatorio.
*   ***AI Suggestion:*** PROPOSE FIX.
*   ***Justification:*** CLAUDE.md, «Seguridad y datos del usuario» y «Cómo trabajar».
*   ***Proposed change:*** la última viñeta del Verification Plan se reescribe:
    - procedimiento: `curl http://localhost:8787/api/historias` antes; si el lector tiene un servidor en marcha, no se arranca otro; copia de `packages/server/datos/` al scratchpad; servidor propio sobre la copia, con una clave temporal; script de turnos en el scratchpad; al final se borran las partidas de prueba y se para el servidor;
    - mundo: El último tren (U.A. sigue fuera hasta probar G6);
    - comprobaciones: filas de `llamada_modelo` por paso y ninguna `otro`; todos los turnos en `memoria = 'ok'`; hechos nuevos con `cita`; descartes en el log; rebobinar y regenerar funcionan;
    - el cuadre de E0 se hace en USD, con los tokens de cada paso como apoyo; durante la ventana de E0 no se hace ninguna otra llamada con la clave.

### [F9-35] El resultado de una prueba de la regla 2 admite dos lecturas — Severidad: Major
*   **Ids:** style-1-17.
*   **Discrepancia:** líneas 1406-1407.
*   ***AI Suggestion:*** PROPOSE FIX.
*   ***Justification:*** sin el resultado no se sabe cuándo pasa la prueba.
*   ***Proposed change:*** «regla 2: un hecho cuyo nombre solo está en la frase rescatada, y no en la cita del modelo, se descarta».

## Nits que se arreglan

### [F9-36] `.env.example` fija Haiku 4.5 — Severidad: Nit
*   **Ids:** codebase-details-1-23.
*   **Discrepancia:** `.env.example:20` tiene `MODELO_RAPIDO=claude-haiku-4-5-20251001`.
*   ***AI Suggestion:*** PROPOSE FIX.
*   ***Justification:*** comprobado; si el `.env` del lector copió ese valor, el cambio del punto 17 no tendría efecto.
*   ***Proposed change:*** punto 17: se cambia el valor de `.env.example` a `claude-haiku-5-5` y se avisa al lector de que revise su `.env` (sin leerlo).

### [F9-37] Comentario obsoleto sobre `crearProveedor` — Severidad: Nit
*   **Ids:** codebase-details-1-22.
*   ***AI Suggestion:*** PROPOSE FIX.
*   ***Justification:*** el punto 15 borra la función.
*   ***Proposed change:*** punto 15: «y se corrige el comentario de `eval/extractor.ts:219` que la cita».

### [F9-38] El uso de entrada de un stream cortado no llega a `ConRegistro` — Severidad: Nit
*   **Ids:** codebase-details-1-25, implementation-readiness-1-26.
*   **Discrepancia:** `FragmentoStream` no expone el uso de `message_start`, y un iterador abandonado no avisa.
*   ***AI Suggestion:*** PROPOSE FIX.
*   ***Justification:*** sin esto no se puede cumplir la prueba del stream cortado (punto 35).
*   ***Proposed change:*** punto 11: fragmento nuevo `{ tipo: 'inicio'; uso; modelo }`, emitido en `message_start`; los consumidores lo ignoran. Punto 13: `ConRegistro` escribe la fila en un `finally` del generador, con `ok = false` si no llegó `fin`.

### [F9-39] Relaciones del hilo ya observadas y su `tipo` — Severidad: Nit
*   **Ids:** codebase-details-1-26.
*   ***AI Suggestion:*** PROPOSE FIX.
*   ***Justification:*** el punto 20 no dice qué pasa en la rama de `postproceso.ts:307-310`.
*   ***Proposed change:*** punto 20: «también en las relaciones ya observadas, el `tipo` nuevo sustituye al anterior».

### [F9-40] `director.test.ts` existe en dos paquetes — Severidad: Nit
*   **Ids:** codebase-details-1-28.
*   ***AI Suggestion:*** PROPOSE FIX.
*   ***Proposed change:*** el punto 39 da la ruta completa: `packages/shared/tests/director.test.ts` para el esquema, y `packages/server/tests/director.test.ts` si cambia el prompt.

### [F9-41] Dónde se aplica `z.preprocess` — Severidad: Nit
*   **Ids:** implementation-readiness-1-23.
*   **Discrepancia:** las decisiones guardadas no se vuelven a parsear (`turno.ts:36`); si el preprocess va en el esquema que ve el modelo, rellena en silencio un `tipo` que el modelo omitió.
*   ***AI Suggestion:*** PROPOSE FIX.
*   ***Justification:*** contradice «campos que rellena un modelo: obligatorios» (CLAUDE.md).
*   ***Proposed change:*** punto 5: el esquema que se envía al modelo exige `tipo`, sin preprocess; un esquema de lectura aparte, `DecisionGuardadaEsquema`, lo usa solo donde se lee una decisión guardada. La prueba del punto 39 usa ese esquema.

### [F9-42] Comprobar la lista de palabras sobre las partidas — Severidad: Nit
*   **Ids:** implementation-readiness-1-25, style-1-44.
*   ***AI Suggestion:*** PROPOSE FIX.
*   ***Justification:*** §8 pide 0 coincidencias también en las partidas, y la prueba del punto 37 solo mira los mundos.
*   ***Proposed change:*** Verification Plan: un script puntual en el scratchpad pasa `naturalezaRomantica` por las naturalezas y las versiones de rumor de una copia de `datos/`, y tiene que dar 0.

### [F9-43] Números compuestos en letras — Severidad: Nit
*   **Ids:** implementation-readiness-1-27.
*   ***AI Suggestion:*** PROPOSE FIX.
*   ***Proposed change:*** punto 21: `numerosEnTexto` reconoce también «treinta y uno», «veintiún» y «veintiuno», y las demás formas apocopadas; con su prueba en el punto 36.

### [F9-44] `esMenor` para ids que no son personajes — Severidad: Nit
*   **Ids:** implementation-readiness-1-29.
*   ***AI Suggestion:*** PROPOSE FIX.
*   ***Proposed change:*** punto 23: «`esMenor(MULTITUD)`, como cualquier id sin datos, devuelve true a propósito: lo desconocido cuenta como menor».

### [F9-45] `llm/registro.ts` choca con `engine/registro.ts` — Severidad: Nit
*   **Ids:** style-1-38.
*   ***AI Suggestion:*** PROPOSE FIX.
*   ***Justification:*** dos archivos con el mismo nombre, y «Registro» se reserva para la pestaña (R2-6).
*   ***Proposed change:*** punto 13: el archivo nuevo se llama `llm/con-registro.ts`.

### [F9-46] «En las notas» — Severidad: Nit
*   **Ids:** style-1-47.
*   ***AI Suggestion:*** PROPOSE FIX.
*   ***Proposed change:*** punto 40: «En `docs/DECISIONES-DE-LA-NOCHE.md`, …».

### [F9-47] Cobertura y resultado de cada prueba — Severidad: Nit
*   **Ids:** style-1-41, style-1-42.
*   ***AI Suggestion:*** PROPOSE FIX.
*   ***Proposed change:*** punto 35: el turno simulado cubre `director`, `narrador`, `extractor`, `sugerencias` y `rumores`, y `fichas` se cubre con una llamada a `asegurarFicha`. Punto 36: cada prueba termina en «aceptado» o «descartado», y la última frase pasa a «cada prueba de regla falla si se quita su regla; las del rescate fallan si se cambia el algoritmo».

### [F9-48] Número de vínculos sembrados — Severidad: Nit
*   **Ids:** codebase-details-1-24, implementation-readiness-1-21.
*   **Discrepancia:** el revisor cuenta 95 (U.A. 28); el plan dice 108.
*   ***AI Suggestion:*** CONTEST.
*   ***Justification:*** contando los arrays `vinculos` de `worlds/*/personajes.json` salen El último tren 28, La Séptima Invocación 39 y U.A. 41 (repartidos entre 19 personajes): 108. El plan está bien.

## DECLINE

- **implementation-readiness-1-28** (texto del 400, mapeo de `listarMundos`, líneas de `package.json`): detalles que salen solos al implementar; el mapeo ya lo cubre [F9-9].
- **style-1-18** (§N frente a punto N): la convención se entiende por el contexto.
- **style-1-19** (`cache_escritura` frente a `escrituraCache`): los repositorios ya hacen ese mapeo en todas las tablas.
- **style-1-20, style-1-21, style-1-23** (frases figuradas, fecha de la decisión, `fin` antes de presentarse): la primera la quita [F9-3]; las otras son estilo.
- **style-1-24, 26, 27, 28 y 30** (términos vagos): la 30 la cubre [F9-20] y la 27 [F9-4]; el resto no cambia lo que se implementa.
- **style-1-31 a style-1-34** (orden de definiciones, repetición entre los puntos 20 y 24, firma con `protagonistaId`, formato «1, cita;»): la firma la cubre [F9-22]; lo demás es formato.
- **style-1-35 y style-1-36** («correcciones medidas», «mensaje claro», «error fatal»): estilo; [F9-8] fija el mensaje del cargador.
- **style-1-37** («de relación, vínculo o rumor»): el punto 24 ya lista los tres sitios.
- **style-1-39** («sacado solo de su texto», «que se cuenta en este punto»): se entiende.
- **style-1-43** (orden de una frase): estilo.
- **style-1-45 y style-1-46** («ningún … duplicado», «cada llamada lleva su paso»): se entienden por el contexto.

Fase 9: Status: pendiente de aplicar. Antes, el autor responde [F9-E1].

Fase 9: Status: resolved. Aplicados: [F9-E1] (opción A: `tipo` del mundo solo donde sigue en `otro`, con copia previa de `datos/`), [F9-1] a [F9-47]. No aplicados: [F9-48] (CONTEST: 108 vínculos es correcto) y los DECLINE.

# Fase 9, ronda 2

- **R2-1:** resuelto. En F2 el punto 32 usa solo `esExtraccionVacia`; `reparto` en `contextoDeCaso` pasa a F3 y `forzarReservado` a F4, y «Fases» dice que la ronda 1 se mide sin los dos.
- **R2-2:** resuelto. Los literales de `tipo` de `engine/fichas.ts:201-213` y `engine/ecos/llegada.ts:71-84` pasan a F1 (puntos 24 y 39), la prueba del `CHECK` de `TIPOS_VINCULO` pasa a F1 (punto 35) y `engine/registro.ts:270` entra en el punto 39, en F3, con `cita: null`.
- **R2-3:** resuelto con la decisión del autor (exentos): los hechos de `aplicarObjetos` se guardan con `cita` null sin pasar por `validarHechos`; lo dicen G3, §6, el punto 40 («ningún hecho del extractor…») y el Verification Plan.
- **R2-4:** resuelto con la decisión del autor (adelantar el muro a F1): en F1 entran las líneas nuevas de `prompts/extractor.ts:155` y `prompts/director.ts:96` con la explicación de `tipo`, `esMenor` y el muro de `tipo` (puntos 20, 22, 23, 24, 25 y 37); en F5 quedan la red de palabras, la marca `romantico` de los rumores y `prompts/ecos.ts:12`, y cada puerta deja la rama lista para unirse a `master`.
- **R2-5:** resuelto. El relleno usa `... WHERE relacion.tipo = 'otro' AND relacion.id = EXCLUDED.id` (punto 26), el punto 37 prueba que una fila del mismo par con otro id no se toca y el riesgo aceptado avisa de que un `otro` puesto a propósito volvería al tipo del mundo.
- **R2-6:** resuelto. El alcance de `npm run coste` son los turnos con filas en `llamada_modelo`, `totalUsd` suma también las filas sin turno de esa franja, y `--desde`/`--hasta` dan con `gastoEntre` el «total registrado entre A y B» que compara la puerta de F0 (§1, puntos 4, 8, 29 y 31, Fases y Verification Plan).
- **R2-7:** resuelto con la decisión del autor (pasárselo): `EntradaDirector.vinculos[]` gana `tipo` (punto 5), `precarga.ts` lo rellena y los textos de vínculos del Director y del Narrador (`vinculoEnPalabras`) lo escriben como palabra, en F1 (punto 25); el Non-Goal remite ahí.
- **R2-8:** resuelto. El punto 19 hace que `narrar` (`engine/narrador.ts:220-225`) descarte `inicio` y traduzca solo `fin`, con una prueba de un único `fin`.
- **R2-9:** resuelto. El punto 32 añade `CasoExtractor.nombreJugador` (por defecto `NOMBRE_JUGADOR`), que usan `contextoDeCaso` y `validarHechos`, y una caché de `MundoDelBanco` por `mundoId` en `pasarCaso`.
- **R2-10:** resuelto. En el punto 32, `pasarCaso` repite una vez si `esExtraccionVacia`, el informe cuenta las vacías antes y después y G5 usa la cifra de después.
- **R2-11:** resuelto con la decisión del autor (marcar como secretos): las entradas de `parentescos` y `sinParentesco` admiten `secreto: true` (false por defecto; §4, puntos 2, 22, 26 y 27); solo las usa la regla 4, ningún prompt las imprime, y el punto 36 prueba que no salen en `mensajeExtractor` y sí bloquean.
- **R2-12:** resuelto. El punto 35 cubre `rumores` con una llamada directa a `pasadaDeEcos` con su etiqueta, igual que ya hacía con `asegurarFicha` para `fichas`.

Fase 9 ronda 2: Status: resolved
