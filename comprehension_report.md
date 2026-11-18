# Fase 6 — Prueba de comprensión

Documento revisado: `docs/designs/umbral-e0-e1-medir-y-memoria.md` (FeatureRange 1-631, DetailedRange 632-1114), leído sin ningún otro contexto.

**What this proposes**

El documento propone las dos primeras etapas de Umbral, una novela interactiva para un solo lector.

**E0 (medir)**
- Registra cada llamada al modelo en una tabla nueva, `llamada_modelo`, con una fila por intento que el rebobinado no borra.
- Para eso mete un envoltorio `ConRegistro` dentro de `ConReintentos` y separa la escritura de caché de la entrada normal.
- Añade el comando `npm run coste`, que muestra el coste real por turno y por paso.
- Los fallos del extractor dejan de perderse en silencio: se reintenta una vez y, si vuelve a fallar, el turno queda pendiente y se reintenta más tarde.

**E1 (memoria fiel)**
- Cada personaje gana unos datos fijos: si es menor, edad, alias y parentescos.
- Cada hecho tiene que traer una cita del pasaje. Si la cita es aproximada, hay un «rescate».
- Todos los hechos pasan por un validador en código, `validarHechos`, con cuatro reglas: cita, edad, parentesco y alias cruzado.
- Una regla fija convierte «íntimo con testigos» en «reservado», y se corrige el prompt.
- La guardia de menores tiene dos capas:
  - el «muro»: un campo `tipo` estructurado en relaciones y vínculos, que bloquea «romántico» si hay un menor;
  - la segunda red: una lista de palabras.
- El banco de pruebas crece a unos 50 casos y mide por separado lo inventado y lo olvidado.
- Pasar a E2 depende de cumplir los criterios de G3 a G5.

**How the existing system works, per this document**

- **El turno.** Cada turno (`jugarTurno`) llama a un Director, después a un Narrador que escribe el pasaje, y después a un post-proceso.
- **El post-proceso.** Lanza un extractor (Sonnet 5) que saca hechos y cambios de relación. También genera sugerencias, fichas y una pasada de rumores («ecos»).
- **Lo que falla hoy en la memoria:**
  - los hechos se guardan sin más control que el de los ids;
  - el extractor solo ve el nombre de cada personaje;
  - un fallo del extractor cae en un `catch {}` vacío y el turno se queda sin hechos;
  - las fichas nuevas se construyen a partir de los hechos guardados, así que una invención acaba siendo un rasgo permanente.
- **Rebobinado.** Los cambios se escriben con `registrarCambio` y se pueden rebobinar. Hay ramas.
- **Coste.** La columna `coste` solo suma Director y Narrador, y cuenta la escritura de caché como entrada normal.
- **Menores.** La regla de no romance con menores solo vive en los prompts.
- **Mundos.** Hay tres mundos y 58 personajes. U.A. tiene estudiantes menores.

---

## Hallazgos

### 🟡 Major

**1. La alternativa K contradice el plan en el centro de la guardia de menores** (líneas 559-566 frente a 142-150, 395-403 y 585-587).
- K se rechaza con «la red de palabras ahora, y el muro estructural con el sistema de romance».
- G6, el punto 8 y las «Decisiones del autor» ponen el muro (`tipo`) en E1.
- *Sugerencia:* reescribir K para que rechace «esperar al sistema de romance» y deje claro que el muro y la red entran los dos en E1, o eliminarla.

**2. El ciclo de reintento de memoria se cuenta de tres formas incompatibles** (líneas 109-114, 194-205, 325-331, 595-603, 661, 688 y 871-881).
- La línea 325 habla de `memoria_pendiente = true`. El detalle usa `turno.memoria` con tres valores: `'ok'`, `'pendiente'` y `'perdida'`.
- G2 y CUJ 2 dicen «al arrancar el servidor». La resolución dice «antes del turno siguiente», y solo si el turno es hoja.
- La línea 331 dice «queda abierta», pero las preguntas abiertas la dan por resuelta.
- «Memoria perdida» no aparece en ningún objetivo ni CUJ.
- No queda claro cuántos intentos hay en total.
- *Sugerencia:* describir una sola vez el ciclo de estados y alinear con él G2, CUJ 2 y el punto 3.

**3. No se entiende en qué se diferencia el rescate de cita de la cita «parcial al 80 %» que se rechazó** (líneas 497-505, 364-368 y 846-849).
- *Sugerencia:* explicar qué gana el rescate (la cita guardada es siempre texto real, y los cambios de nombre los caza la regla 4), o reconocer que contra ese caso las dos opciones protegen igual.

**4. Los nombres de los pasos no coinciden** (líneas 104-105, 188-189 y 741).
- G1 y CUJ 1 dicen «rumores» y «reintento». `PasoLlamada` dice `'ecos'` y no tiene `'reintento'`.
- *Sugerencia:* unificar los nombres, o explicar la equivalencia.

**5. Las historias de U.A. que ya existen quedarían marcadas como adulto** (líneas 693, 346-348 y 577-579).
- `historia.protagonista_menor` vale `DEFAULT false`.
- *Sugerencia:* rellenarlo en la migración según `protagonista.edad` del mundo, o afirmar que no hay partidas de U.A.

**6. Términos sin definir:**
- OOC y c.ai;
- Director y Narrador;
- rebobinar, sellar y «hoja de su rama»;
- alcance íntimo y reservado;
- «grave»;
- naturaleza y versión, y la pasada y la llegada de los rumores;
- formativos;
- biblias y expedientes;
- «el controlador»;
- «86 turnos reales».

*Sugerencia:* un glosario corto después del Overview.

**7. No se dice qué nombre corresponde a qué mundo** (líneas 107, 344, 434 y 941-959).
- *Sugerencia:* una línea por mundo, con su id, su nombre común y si tiene menores.

### 🟢 Nit

8. **La regla íntimo→reservado no coincide con G5** (líneas 141 y 386 frente a 830). Con un susurro entre dos personajes y el protagonista como testigo, la regla no se aplica.
9. **«Ficha» tiene dos sentidos:** los datos del mundo y la ficha que se genera.
10. **La lista de palabras está descrita de forma contradictoria:** raíces frente a palabra completa, y un «cerca» sin definir. Además, «íntim-» se confunde con el alcance «íntimo».
11. **El coste total no se puede reconstruir** sin saber cuántas rondas del banco hay.
12. **«Es un error de bajo riesgo»** (línea 162): está mal formulado.
13. **G3 promete validar los «nombres», pero ninguna regla lo hace.**
14. **«Decisiones del lector» es ambiguo:** el lector es también quien decide.
