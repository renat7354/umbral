# Informe de revisión: Etapa 5 (Zoom Out inicial)

**Documento:** `docs/designs/umbral-e0-e1-medir-y-memoria.md` (líneas 1-1114)

**Contexto que recibieron los revisores:** `concepts_brief.md`, `CLAUDE.md`, `docs/brainstorm/contexto-umbral.md`. El código se podía consultar solo en lectura.

## Estado de los revisores

| Revisor | Estado |
| --- | --- |
| `egm-zoom-out` (con `zoom-out-standard.md`) | completado |
| `egm-inventive-catalyst` | completado |

**Recuento:** 0 🔴 Bloqueantes, 8 🟡 Mayores, 9 🟢 Menores. Los hallazgos que coincidían entre los dos revisores se han fusionado.

**Veredicto general:** la dirección es correcta. Se mide primero (E0), el modelo no decide quién es menor y E2 en adelante queda fuera. Pero el diseño tiene dos problemas:

- Promete más de lo que cubre en dos objetivos: G3 (memoria sin inventos) y G6 (límite con menores en el código).
- Es más complejo de lo necesario en tres sitios: el reintento diferido, la taxonomía de vínculos y la edad "libre".

---

## 🟡 Mayores

### 1. La cita no comprueba el hecho; se perdió la regla de la propuesta inicial
- **Revisores:** zoom-out e inventive-catalyst (los dos lo señalan por separado).
- **Dónde:**
  - G3 (115-124);
  - punto 6, "El validador de hechos", regla 1 (356-376);
  - Alternativa E (497-505);
  - Open Question sobre el umbral (591-593);
  - #20 (843-849);
  - #28 (941-953).
- **Problema:** la regla 1 solo mira que la cita exista en el pasaje. No mira que la cita respalde lo que dice el hecho. El modelo puede citar cualquier frase real y pegarle un invento del tipo "el orfanato".
  - Ninguno de los tres casos de regresión lo detecta la cita. Los detectan la regla de edad, la de alias y la de parentesco.
  - Además, esos tres casos se cierran porque #28 añade a `fijos` justo los datos que los desmontan. "0 hechos inventados" se mide así sobre casos ya arreglados a mano: es sobreajustar la métrica.
  - Lo más complejo del validador es la parte que menos aporta: el rescate por LCS en ventanas de ±3 palabras, con su umbral ajustable y su pregunta abierta.
- **Sugerencia:**
  - Añadir la regla de la opción (a) de `concepts_brief.md` (línea 247): todo número, nombre propio o alias y palabra de parentesco que aparezca en el hecho debe aparecer también en la cita o en los `fijos` de esa entidad.
  - Empezar con coincidencia exacta tras normalizar. Añadir el rescate difuso solo si el banco muestra que se pierden demasiados hechos verdaderos. Eso cierra también la Open Question.
  - Medir G3 con casos de invención nuevos que no se hayan usado para rellenar `fijos`.
  - Una variante más radical: guardar como cuerpo del hecho la frase citada y no la paráfrasis del modelo. El modelo solo aportaría ids, alcance y una etiqueta corta.

### 2. La guardia de menores protege la memoria, pero no la prosa que lee el lector
- **Revisor:** inventive-catalyst.
- **Dónde:** G6 (142-154); CUJ 5 (230-242); punto 8, "La guardia de menores" (393-424); #25 (904-909).
- **Problema:** si el Narrador escribe una escena romántica con un menor, la guardia descarta la escritura en memoria. Pero el lector ya la ha leído en pantalla, y la memoria queda en silencio en desacuerdo con la prosa.
  - La prosa del Narrador sigue protegida solo por la línea del prompt «[id] es menor…» (419-420).
  - `concepts_brief.md` ya señalaba ese hueco como Bloqueante 3 (línea 63).
  - "El límite con menores está en el código" (G6) promete más de lo que se entrega.
- **Sugerencia:**
  - Opción mínima: decir con claridad en G6 que, hasta el filtro de E3, la prosa solo la protege el prompt.
  - Opción completa: que un rechazo de `romanceProhibido` funcione como alarma de turno. Se marca el turno, se deshace con el rebobinado exacto que ya existe y se regenera, o se muestra un aviso neutro de "pasaje retirado".
  - Opcional: pasar `naturalezaRomantica` y el conjunto de menores de la escena sobre el texto final del Narrador antes de sellarlo. Eso reutiliza `engine/menores.ts`.
  - Coste a vigilar: con esto, un falso positivo cuesta un turno entero, no solo una escritura descartada.

### 3. El reintento diferido de "memoria pendiente" es caro para un fallo raro
- **Revisores:** zoom-out e inventive-catalyst. Coinciden en el problema y proponen soluciones distintas.
- **Dónde:**
  - G2 (109-114);
  - CUJ 2 (194-205);
  - punto 3 de E0 (319-331);
  - Open Questions, "Resuelta…" (595-603);
  - NFR de latencia (620-622);
  - #17, #19, #22, #23 y #38 (798-806, 819-826, 871-888, 1057-1064).
- **Problema:** además del reintento inmediato y de `ConReintentos`, el diseño añade mucha maquinaria:
  - un estado `Turno.memoria` con tres valores;
  - un reintento antes del turno siguiente y otro al arrancar el servidor;
  - la regla de que el turno sea la hoja de su rama;
  - reconstruir `EntradaDirector` con `precarga`;
  - separar `aplicarExtraccion`;
  - volver a sellar efectos bajo un id de turno antiguo;
  - una consulta nueva en el repositorio y un archivo de tests de integración nuevo.

  Sonnet 5 tuvo 0 extracciones vacías en 60 ejecuciones. Encima, el reintento cae en el camino crítico (unos 10 s). Si falla ahí, el turno queda como «memoria perdida» para siempre, que es justo el olvido que se quería evitar.
- **Sugerencia (elegir una):**
  - **a) Recortar** (zoom-out): en E1, reintento inmediato y, si falla, marcar el turno `memoria = 'perdida'` y registrarlo. Eso ya cumple "ningún fallo pasa en silencio". El reintento diferido se deja para cuando los registros de E5 muestren que los fallos dobles ocurren de verdad.
  - **b) Rehacerlo bien** (inventive-catalyst): lanzar el reintento en segundo plano en cuanto falla el turno, aprovechando los 40-60 s que el lector tarda en leer. El turno siguiente solo lo espera si aún no ha terminado. Si el turno ya no es hoja, registrar los efectos bajo el turno hoja actual, con la procedencia apuntando al turno original. Pide un bloqueo por historia sobre PGlite.
  - Recomendación: tomar la a) ahora y guardar la b) como plan si aparecen fallos.

### 4. La taxonomía de seis `TipoVinculo` es especulativa
- **Revisor:** zoom-out.
- **Dónde:** G6 (145-150); punto 8 (395-403, 421-424); Decisiones (585-587); 644-645, 695-697, 833-836; #25b (911-920); #28 (950).
- **Problema:** la guardia solo necesita saber si algo es romántico o no. Nada en E0 ni en E1 lee amistad, rivalidad, familia ni profesional. La propia línea 403 dice que es la base del sistema de romance, que es un no-objetivo.
  - Aun así, el campo pasa a ser obligatorio en `relaciones[]` y `entreEllos[]` del extractor y en `relacionesDelHilo[]` del Director.
  - También exige rellenar a mano los 108 vínculos sembrados y añadir un CHECK en la base de datos.
  - Según `CLAUDE.md`, las relaciones de hoy miden "cercanía u hostilidad, nunca romance". En E1, cualquier etiqueta romántica es una violación para todos, no solo con menores.
- **Sugerencia:** dejar en E1 la red de palabras, la marca de menor sacada de los datos y la línea del prompt. Si se quiere un muro estructural ya, basta un booleano obligatorio `romantico` por cambio de relación, sin taxonomía y sin rellenar los 108 vínculos (solo una comprobación en el cargador). La taxonomía se añade junto con el sistema de romance.

### 5. La regla de parentesco impide que la historia revele lazos familiares nuevos
- **Revisor:** zoom-out.
- **Dónde:** regla 3 (371-373); G3 (119-121); `fijos` solo se rellena con datos escritos (342-343); 850-854.
- **Problema:** se descarta todo parentesco que no esté ya en `fijos.parentescos`. Para casi todos los 58 personajes ese campo estará vacío, así que un giro improvisado ("es su hermana") nunca se podrá recordar. Eso va contra "que la historia evolucione", que es el mismo motivo por el que se rechazó la Alternativa D (494).
- **Sugerencia:** descartar solo el parentesco que contradice datos declarados: una pareja con otra relación declarada, o un personaje marcado sin familia. Los pares sin declarar se dejan a la regla hecho-cita del hallazgo 1, que exige que la palabra de parentesco esté en la frase citada.

### 6. La edad "libre" del protagonista y la pregunta en el formulario no las usa nadie todavía
- **Revisor:** zoom-out.
- **Dónde:** 344-348; Alternativa H (529-534); 578-579; #4 (664-671); #30 (961-968); #31 (970-975); 1054-1055.
- **Problema:** hay tres mundos. En U.A. el protagonista es "menor" y en el isekai "adulto". La biblia del tren no dice nada de su edad, y podría declararse "adulto". "Libre" solo sirve para mundos abiertos hipotéticos, pero arrastra un campo en la API, una respuesta 400, una pregunta nueva en el formulario y tests.
- **Sugerencia:** que `mundo.protagonista.edad` admita solo `'menor' | 'adulto'` y lo fije el mundo. Quitar #31 y el campo de la petición. "Libre" se añade cuando un mundo lo necesite.

### 7. El presupuesto de la etapa paga dos veces los mismos turnos del isekai
- **Revisor:** inventive-catalyst.
- **Dónde:** NFR "Coste de esta etapa" (614-619); punto 9 (434-436); verificación E2E de E0 (1102-1104); #34 (1011-1013).
- **Problema:** se presupuestan por separado dos cosas:
  - 30 turnos reales en La Séptima Invocación para medir E0 (unos 4 USD);
  - cinco partidas de prueba de 6 turnos "del tren y del isekai" para sacar prosa para el banco (unos 5 USD).

  La Séptima Invocación es el isekai, y la prosa del banco solo necesita pasajes del Narrador, que E1 no cambia. Además, cada ronda del banco (unos 3,30 USD) se paga a precio interactivo aunque no necesita ir rápido.
- **Sugerencia:**
  - Jugar los turnos de medición de E0 entre el tren y el isekai, sobre una copia de los datos y sin código de E1, y guardar sus pasajes como prosa del banco.
  - Para las rondas del banco, usar envío por lotes y caché del prompt de sistema del extractor.
  - Ahorro estimado: un 25-40 % de los 15-20 USD de la etapa, sobre el presupuesto del lector.

### 8. Incoherencias internas: el muro de menores y el estado de la memoria
- **Revisores:** zoom-out e inventive-catalyst.
- **Dónde:**
  - Alternativa K (559-566) frente al punto 8 (395-403) y Decisiones (585-587);
  - G2 (112) y CUJ 2 (199-205) frente a la resolución (595-603);
  - punto 3 (325-331) frente a #3 y #5 (661-662, 688).
- **Problema:**
  - El motivo de rechazo de K dice "la red de palabras ahora, y el muro estructural con el sistema de romance", pero el diseño construye el muro ahora.
  - G2 y CUJ 2 dicen que se reintenta "al arrancar el servidor". La resolución dice antes del turno siguiente y al arrancar, solo si es hoja, y si no, "perdida". CUJ 2 no menciona el estado perdido.
  - La línea 325 usa un booleano `memoria_pendiente`, mientras que #3 y #5 usan una columna de texto con tres valores.
  - La línea 328 manda reintentar "del más antiguo al más nuevo", lo que choca con la regla de la hoja.
  - La línea 330 dice que "queda abierto", pero está marcada como resuelta.
- **Sugerencia:** elegir un único modelo (el simple del hallazgo 3a) y alinear G2, CUJ 2, el punto 3 y #3/#5. Reescribir el motivo de K para que diga "muro ahora, red de palabras como segunda red", o bien "sin muro" si se toma el hallazgo 4.

---

## 🟢 Menores

### 9. `Hecho.verificado` duplica información y nadie lo lee
- **Revisores:** zoom-out e inventive-catalyst.
- **Dónde:** punto 6 (379-382); Alternativa I (538-547); Decisiones (580-581); 642-643, 691-692.
- **Problema:** los hechos descartados nunca se guardan. Así que `verificado = true` equivale a "`cita` no nula". Además, nadie lee la marca: fichas, recuperación, Director y Narrador siguen usando igual los hechos sin verificar. La propia Alternativa I reconoce que comprobar los hechos viejos contra `fijos` "no cuesta nada", y se rechaza solo con "basta con marcarlos".
- **Sugerencia:** quitar `verificado` y usar `cita IS NULL` como "sin verificar". Opcional: pasar una vez las reglas 2-4 sobre los hechos ya guardados y excluir de fichas y recuperación, sin borrarlos, los que contradicen `fijos`.

### 10. La regla de "extracción vacía" trata una escena tranquila como un fallo
- **Revisor:** inventive-catalyst.
- **Dónde:** punto 3 (322-324); #19 (824-826); G5 (139).
- **Problema:** un pasaje de más de 150 palabras sin hechos se reintenta siempre. Eso paga llamadas de más y mete ruido en G5.
- **Sugerencia:** añadir al esquema un campo obligatorio `nadaRelevante: boolean` con un `porque` corto, como pide `CLAUDE.md` para los campos que rellena el modelo. En el banco se cuenta como "olvidado" el caso de declarar "nada" donde había hechos.

### 11. El registro de coste es "best effort", pero el tope diario de E2 dependerá de él
- **Revisor:** inventive-catalyst.
- **Dónde:** #12 `ConRegistro` (762-765); Alternativas F y G (515-523).
- **Problema:** si falla la escritura en `llamada_modelo`, la fila se pierde con un mensaje en consola. El gasto quedaría contado de menos.
- **Sugerencia:** guardar la fila fallida en un búfer local (memoria más JSONL) con id idempotente, volcarlo en la siguiente escritura o al arrancar, y que `npm run coste` muestre cuántas quedan pendientes.

### 12. El gasto de "hoy y este mes" y el índice en `creado_en` son alcance de E2
- **Revisor:** zoom-out.
- **Dónde:** 190-191, 307-310, 687, 710-712 (`gastoEntre`), 515-516.
- **Sugerencia:** que el informe de E0 dé coste por turno y por paso, más turnos por día. `gastoEntre` y el índice se añaden con el tope de E2.

### 13. Reutilizar el código de precios que ya existe
- **Revisor:** zoom-out.
- **Dónde:** 305-306; #13 (767-774); 1002-1003.
- **Problema:** `packages/server/eval/informe.ts:17-38` ya tiene `PRECIOS`, `precioDe` (que acepta el nombre exacto o el prefijo con fecha más largo) y `costeUsd`. Tienen tests en `tests/eval-puntuar.test.ts:194-197`.
- **Sugerencia:** que #13 diga que se mueven esas funciones a `llm/precios.ts` y se amplían con los precios de lectura y escritura de caché, en vez de escribir una tabla nueva.

### 14. La comprobación de G1 es circular
- **Revisor:** zoom-out.
- **Dónde:** 107-108, 192, 1103-1104.
- **Problema:** comparar el registro con el uso que devuelve la API es comparar los mismos datos consigo mismos.
- **Sugerencia:** comparar con una fuente independiente: la consola o el informe de uso de Anthropic, o el gasto de la clave antes y después de los 30 turnos.

### 15. El vocabulario de pasos no coincide con los objetivos
- **Revisor:** zoom-out.
- **Dónde:** G1 (105) frente a CUJ 1 (189) y `PasoLlamada` (741).
- **Problema:** G1 habla de "rumores o reintento", mientras que `PasoLlamada` usa 'ecos' y no tiene 'reintento'.
- **Sugerencia:** sacar "reintento" de la lista de pasos (ya lo recoge la columna `intento`) y usar un solo nombre para los rumores en todo el documento.

### 16. Demasiado detalle de implementación en el plan
- **Revisor:** zoom-out.
- **Dónde:** 846-849 (ventana LCS de ±3); 896-898 ("cerca"); 409-411 y 852-854 (listas completas de raíces y de parentescos).
- **Sugerencia:** pasar estos detalles como ejemplos a los tests (#36, #37) y dejar en el plan solo cada regla y cómo falla.

### 17. Errata en la excepción de los no-objetivos
- **Revisor:** zoom-out.
- **Dónde:** 161-163.
- **Problema:** "Es un error de bajo riesgo" parece decir que el error es el propio cambio.
- **Sugerencia:** "Es un cambio de bajo riesgo: corrige un valor por defecto anticuado y no toca la memoria ni la prosa."

---

## Lo que está bien y conviene mantener
- E0 va primero y es casi solo observación.
- `ConRegistro` va dentro de `ConReintentos`, así que también se registran los intentos fallidos.
- El registro de llamadas no se rebobina, lo que encaja con `CLAUDE.md`.
- `validarHechos` es una función pura, apoyada en `validarEcos`, y se ejecuta antes de `registrarCambio`.
- Quién es menor sale de los datos del mundo, nunca del modelo.
- El verificador con modelo y los hechos provisionales se aplazan con condiciones explícitas para revisarlos.
- Los hechos antiguos se marcan en lugar de volver a extraerlos.

## Recortes y arreglos, de más a menos rentable
1. Añadir la regla hecho-cita y simplificar el rescate difuso (hallazgo 1).
2. Decir con claridad hasta dónde llega G6, o proteger también la prosa (hallazgo 2).
3. Quitar el reintento diferido (hallazgo 3a).
4. Quitar la taxonomía de seis tipos (hallazgo 4).
5. Quitar la edad "libre" (hallazgo 6).
6. Juntar las partidas de medición y las del banco (hallazgo 7).
