# Etapa 9, ronda 2: preparación para implementar (segunda revisión)

**Documento:** `docs/designs/umbral-e2-tu-personaje-es-tuyo.md`, líneas 777-1160, en el commit 41335a9.

**Revisores:** egm-implementation-readiness (IR2), egm-codebase-details (CB2) y egm-style (E2). Los tres trabajaron cada uno en un contexto limpio. Dos se cortaron al llegar al límite de uso, se reanudaron y terminaron.

**Veredicto:** el plan todavía no está listo. Ha mejorado mucho desde la ronda 1 (de 4 bloqueantes se pasa a 1), pero quedan decisiones abiertas, sobre todo en F7 (el velado), F8 (el coste y la ficha) y F9 (la réplica y el aviso). Esta es la única segunda revisión que permite el proceso.

**Lo que los revisores comprobaron y encontraron correcto:**
- todas las líneas citadas de `turno.ts`, `rutas.ts`, `postproceso.ts`, `schema.sql`, `registro.ts`, `narrador.ts` y del resto;
- los 58 personajes;
- las probabilidades de 2d6;
- los tests del punto 64;
- que el turno nuevo tiene su id antes de que actúe el Director, así que la semilla es viable.

## 🔴 Bloqueante

**S1. Los ids de los personajes son sus nombres** (CB2-B1).
- Los ids son el nombre de pila en minúscula (`ysolde`, `haruto`…). Viajan en el evento `decision`, en `rama[].decisionDirector`, en las URL y en el «por qué» (`PorQue.tsx:43-82`).
- El buscador de nombres normaliza mayúsculas y tildes, así que «ysolde» casa con «Ysolde». Si el velado mira los ids, los rompe. Si no los mira, G8 no se cumple.
- `{p:ysolde}` además se parte en los tokens «p» y «ysolde».
- **Propuesta:** el jugador nunca ve un id.
  - El gancho `onSend` y `enviar()` sustituyen cada id de un no presentado por un alias opaco y estable por partida (por ejemplo, `px-3f9a`).
  - Las rutas con `:personajeId` aceptan los dos.
  - La pantalla del «por qué» muestra el epíteto, nunca el id.
  - Las marcas usan `{p:<id>}` y se resuelven antes de cualquier tokenización.

## 🟡 Mayores

**F7, conocidos:**
- **S2. `esReplica` no existe** (IR2-M14, CB2-1). La detección actual marca el párrafo entero, inciso incluido, así que en «—Pasa —dice Ysolde» el nombre contaría como dicho dentro de la réplica. Hay que escribirla como función nueva: cuentan los segmentos entre rayas o entre «», sin los incisos del narrador.
- **S3. `menciones` y `tokens` trabajan en minúsculas y por índice de palabra** (CB2-2). El velado necesita posiciones en el texto original. Hay que exportar `tokens` y añadir una función que devuelva los tramos del texto original.
- **S4. Dos definiciones de fin de frase** (IR2-M13, CB2-3). `FIN_DE_FRASE` no coincide con §13. Se elige la de §13, en una función nueva, y el validador conserva la suya.
- **S5. Las marcas rompen las reglas 3 a 5 del validador** (CB2-4). Hay que resolver las marcas a nombres antes de aplicarlas.
- **S6. Faltan consumidores de los hechos:** las fichas, «Ha oído», la memoria del Narrador, el Director y los ecos (CB2-5). En todos, `mostrarMenciones` con el nombre canónico o con el epíteto, según la tabla de §11.
- **S7. El mensaje del extractor también lleva texto libre** (`aQue`, `paso`, `version`, `datosFijos`) (CB2-6). Se vela entero, igual que el del Narrador.
- **S8. La lista blanca de `onSend` está abierta** (IR2-M15, CB2-7, E2-M2). Se cierra con los campos que enumera CB2-7, incluidos `descartes`, que hoy llevan `${p.nombre}`.
- **S9. `enviar()` no sabe de qué historia es** (CB2-8). `transmitirTurno` recibe `historiaId` y lee los conocidos al emitir cada evento. El `fin` se emite después de aplicar las presentaciones del turno.
- **S10. Los fragmentos en F7** (CB2-9). Hasta F9 la prosa sale sin R2. El criterio de F7 se limita a los mensajes y la API. Los fragmentos entran en el criterio de F9.
- **S11. Sugerencias** (CB2-10). Hacen falta `ContextoSugerencias` con ids y conocidos, `engine/sugerencias.ts` y la llamada de `postproceso.ts:243-250`.
- **S12. Los hechos no se ven en `PorQue.tsx`, sino en la pestaña Memoria** (`PanelEscena.tsx:163-195`) (CB2-11, IR2-M16). Hay que corregir CUJ 1 y aplicar `mostrarMenciones` en `GET /memoria`.
- **S13. El banco del extractor** (CB2-12). `CasoExtractor` gana `conocidos`, y los casos «nombre» comprueban que el epíteto no se cambia por el nombre al mostrar.

**F8, la tirada:**
- **S14. Firmas incompletas** (IR2-M1, CB2-13, CB2-14, CB2-18).
  - `resolverIntento` no recibe `costesPorClave`, el inventario, el tipo de oposición ni las claves sociales.
  - `aplicarIntento` no recibe el intento.
  - `dirigir()` no recibe la BD. Propuesta: comprobar los hechos contra `memoriasCandidatas`, que ya trae `superadoPor`.
  - `EntradaDirector` no trae las relaciones con `__jugador__` que necesita `numero`.
  - Falta la función `indiceDeLetra("D+", bandas)`, y hay que fijar que `dificultad` es un índice.
- **S15. La clave social no tiene dato** (IR2-M2, CB2-21). Se añade `sistema.tirada.clavesSociales: string[]`, con `[]` por defecto.
- **S16. Las escrituras que se reutilizan** (IR2-M3, CB2-20).
  - `aplicarRelaciones` usa `cambioRelacion`, así que el -5 pasa a ser `direccion: 'baja', peso: 'grave'`.
  - `aplicarObjetos` busca por nombre.
  - Hacen falta las firmas nuevas.
  - Los hechos que escribe el motor llevan marcas.
- **S17. El hecho de coste no está definido** (IR2-M4). O se define (texto con marcas, importancia normal, entidades y testigos los presentes) o se quita de §12.
- **S18. Sembrar la ficha desde las bandas** (IR2-M5, CB2-17). `asegurarFicha` es una llamada al modelo, contra la NFR de latencia.
  - Propuesta: la tirada no la llama nunca; usa `fijos.bandas` y, sin bandas, `normal`.
  - El protagonista sin ficha vale 50.
  - Las bandas se escriben como el centro del tercio, en el post-proceso, sin pisar las fichas existentes salvo en los ejes con banda.
- **S19. El redondeo de la progresión** (CB2-19). `subidaAtributo` ya redondea, así que en el fallo se aplica `Math.ceil(subidaAtributo(...) * 1.5)`.
- **S20. Cuánto resta un efecto** (CB2-22, IR2-M9). `condicion` gana la columna `resta` (entero), y el paso 6 suma `resta` en lugar de -1. Falta el DDL completo, la entidad del protagonista `__jugador__` y la duración y la resta por defecto de cada tipo del catálogo, para los efectos que abre el extractor.
- **S21. `cabecera` es `ficha`** (IR2-M6, CB2-24). La columna es `ficha.estado_verificado`, y faltan la migración `aplicarUnaVez` que pone false en las existentes y `db/repos/registro.ts`.
- **S22. `estadoNotable` es un predicado de `registro-texto.ts:17`, con tres usos** (IR2-M7, CB2-25). Se crea una función nueva, `estadoDesdeCondiciones`, y `estadoNotable` se deja como está.
- **S23. F8 deja una regresión hasta F10** (IR2-M8). El corte de `estado` en `aplicarCabeceras` se mueve a F10, junto con los efectos del extractor.
- **S24. Los campos del motor sin tipo** (IR2-M17, CB2-15, CB2-16, CB2-28).
  - Siguiendo el precedente de `ofertaDeSalto`, `tirada` va en el esquema del modelo con `.default(null)` y el motor la rellena antes de `guardarTurno` (`turno.ts:269`), así que viaja en `fin`.
  - `senales: z.enum([...]).array().nullable()` se escribe en el post-proceso. Si lanza, el `.catch` de `turno.ts:305` escribe `desconocido`.
  - Una relación grave es `peso === 'grave'`.
  - `cerrarHilo` se llama tras `guardarTurno`, después de `aplicarIntento`.
- **S25. El sellado si falla el post-proceso** (CB2-23). Se sella en el `.catch` de `turno.ts:305`, lo que también cubre `aplicarRitmo`.

**F9 y F10:**
- **S26. `reintento-ruptura` no es un paso válido** (IR2-M10, CB2-26). Se registra como `paso: 'director'` con `intento: 2`, sin tocar el enum.
- **S27. `aviso_motor`** (IR2-M11, CB2-27). Le falta el tipo en `EventoMotor`, `EventoTurno` y `Lector.tsx`, y no se guarda. La propuesta es guardarlo en `tirada.lineaMotor`, que viaja con el turno y se pinta al recargar.
- **S28. El léxico de R1** (IR2-M12). Faltan las formas en primera persona para leer la entrada del jugador, la lista de palabras vacías del acto y la regla «palabra del acto en la misma cláusula que el verbo».
- **S29. La medida 3 de F6 no se dispara nunca** (CB2-29). `cambioRelacion` mueve como mucho 8 puntos. La relación grave se reconstruye como un delta ≥ 5, y la escena desde `turno.escena_id`.

**Redacción de criterios y encabezados:**
- **S30. Criterios de paso imprecisos** (E2-M1, E2-M4, E2-M6). «Por las dos vías» no dice cuáles (son el efecto y la situación actual). El registro de F9 se dice que es informativo. Hay que elegir entre `ritmo.ts` y `bucles.ts`.
- **S31. Encabezados que no coinciden con el cuerpo y pruebas sin resultado esperado** (E2-M3, E2-M5, E2-M7).

## 🟢 Menores

IR2-N1 a N7, CB2-N1 a N12 y E2-N1 a N24. Entre ellos:
- `hilosCerrados` sobra;
- las claves `mana` y `espiritu` van sin tilde;
- en *La séptima invocación*, el bloque estable ya no nombra a nadie;
- `rellenarPresentaciones` va en `prepararArranque`;
- el banco de la puerta puede reutilizar `reservado` y `seleccionarCasos`;
- `usoNarrador` queda a 0 si se corta el stream;
- el «Rango» del glosario es `letraDe`;
- los bytes de sha256 que alimentan el generador;
- el estilo.
