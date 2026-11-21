Status: resolved (auto accept; el autor eligió La séptima invocación para los datos completos)

# Resolución de las etapas 8 y 9

**Documento:** `docs/designs/umbral-e2-tu-personaje-es-tuyo.md`, el archivo completo. Los arreglos de la etapa 8 tocan el diseño y los de la 9, el plan.

**Hallazgos:**
- Z8-1 a Z8-13, de `intermediate_zoom_out_report.md`;
- R1 a R24 y los menores, de `implementation_readiness_report.md`.

**Clasificación:** todos los hallazgos se comprobaron en el código y se confirman, así que no hay ningún CONTEST ni ningún ESCALATE.

Un dato que cambia el enfoque de R4: los `alias` mezclan dos cosas distintas. Unos son epítetos con artículo («el doctor», «la archimaga») y otros son nombres de héroe («Eraser Head», «All Might»).

## Arreglos en el diseño (etapa 8)

### La puerta de entrada (Z8-1)
- Tiene dos enganches: el gancho `onSend` para las respuestas JSON y la función `enviar()` de `transmitirTurno` para los eventos SSE.
- `/api/turnos/*` entra también en el gancho.
- La prueba recorre además los eventos SSE.

### La caducidad de los efectos (Z8-2)
- No se escribe nada. Un efecto con duración está activo mientras `indice < indice_inicio + duracion`, y se calcula al leer.
- La tabla guarda índices, no ids de turno.
- La «resolución» de un efecto caducado se calcula de la misma forma, al leer.

### `situacionActual` (Z8-3)
Opción (b):
- deja de heredarse del turno anterior si el extractor no la renueva (`postproceso.ts:333`);
- el prompt del extractor prohíbe describir en ella los estados físicos, porque ya son efectos.

Se elimina el filtro por palabras. El CUJ 4 se reescribe para que use esta vía.

### Bucles (Z8-4)
- Se quita «ruptura aplicada» de las señales de avance.
- Una ruptura solo pone el contador a cero si el turno deja otra señal real. Si no la deja, se registra en el log y el aviso sigue.

### Deuda de narración (Z8-5)
Desaparece. Si el corte llega antes del resultado, el motor escribe bajo el pasaje la línea de `textoDeResultado`, en un estilo de aviso del motor y no en prosa. No queda estado pendiente entre turnos.

### Obstáculos (Z8-6, R2)
- En E2 la oposición es un personaje con `fijos.bandas`, o un obstáculo con nombre ligado a un lugar del mundo, o `normal`.
- Se elimina el «tipo de acto».
- Cada clase tiene una banda de referencia en `sistema.tirada.clases`: `facil` = E, `normal` = D, `dificil` = C, `extremo` = B *(propuesta)*.

### Datos escritos a mano (Z8-7)
- Datos completos solo en el mundo de la partida de cierre, *El último tren* *(propuesta)*.
- En los otros dos, los epítetos y `normal`, sin bandas.
- En U.A., además, el bloque neutro.
- Se añade un presupuesto: unos 50 epítetos y tres bloques neutros.

### F6 (Z8-8)
El informe de G7 incluye, para cada fase, «se construye entera» o «se reduce a X», con un ejemplo concreto para F7.

### El aviso de gasto (Z8-9)
Lo resuelve solo el cliente, con `GET /api/coste` tras cada `listo` y al abrir la historia, comparándolo con `localStorage`. Se quitan el campo `aviso` y el gasto de la historia.

### Edición manual de hechos (Z8-10)
`PATCH /api/hechos/:id` pasa el texto por `marcarMenciones` antes de guardarlo. Los hechos antiguos, sin marcas, solo pasan por `velarNombres`.

### Nombre de la tabla nueva (Z8-11)
La tabla se llama `condicion`. «Efecto» sigue siendo el concepto en el glosario, y `condicion` es la tabla.

### Datos del motor dentro de la decisión (Z8-12, R1)
- `tirada` y `senales` van en `DecisionGuardadaEsquema`, nunca en el esquema que recibe el modelo.
- Se escriben con `guardarResultadoMotor(db, turnoId, {tirada?, senales?})`, sobre el patrón de `guardarSugerencias`.
- Los turnos anteriores a E2 no tienen `senales`, y el contador se para en el primero que no las tenga (R17).
- Si el post-proceso falla, `senales` queda como `desconocido` y no cuenta como turno sin avance.

### La línea del nombre (Z8-13)
La línea que le da al Narrador el nombre del personaje que se presenta se añade después del velado.

## Arreglos en el plan (etapa 9)

### Alias y marcas (R4)
**Alias:**
- Un alias en minúscula o con artículo («el doctor») es un epíteto: no se vela, R2 no lo corta, y sirve de `fijos.epiteto` por defecto.
- Un alias con mayúscula («All Might») es un nombre: se vela.

**Marcas `{p:id}`.** Cada consumidor recibe una forma distinta:

| Consumidor | Recibe |
|---|---|
| Director | nombre canónico |
| Narrador | nombre de los conocidos y epíteto del resto |
| Extractor | marcas |
| API, `PorQue` y banco | `mostrarMenciones` |
| Embeddings | el texto con el nombre canónico |
| `validarHechos` | marcas resueltas a id |

- Una marca de un id desconocido se quita y el hecho queda sin esa entidad.

**Gramática al mostrar:** «a el» pasa a «al», «de el» pasa a «del», y la primera letra va en mayúscula a principio de frase.

**`onSend`:**
- parsea el JSON y recorre solo los campos de texto de una lista blanca, con `JSON.parse` y un recorrido de los campos;
- velar nombres reutiliza el buscador de `validar-hechos.ts`, que se exporta: `formasDe`, `conContracciones`, `menciones` y la detección de réplicas;
- se añade `mencionesConMayuscula` para `nombreEsPalabra`.

### El coste (R3)
Una tabla cerrada en §12, con las magnitudes *(propuesta)*:

| Familia de claves | Éxito con coste | Fallo |
|---|---|---|
| Físicas | `cansado`, 2 turnos, -1 | `herido`, 4 turnos, -1 |
| Sociales, con oponente | relación -5 | relación -10 grave |
| Sociales, sin oponente | `cansado` | `cansado` |
| Sigilo / engaño | `delatado`, 3 turnos, -1 en esas claves | `delatado`, 3 turnos, -1 en esas claves |

Sigilo y engaño usan el efecto nuevo `delatado`, sin un rumor que redactar; los rumores como coste se aplazan a E3.

**El objeto:** se pierde solo si el `acto` contiene el nombre de un objeto del inventario y el resultado es fallo, y entonces sustituye a la familia.

**Detalles:**
- `textoDeResultado` usa una plantilla por tipo de efecto («te deja herido», «quedas agotado»), y el Narrador pone el detalle.
- `aplicarIntento` vive en `engine/intento.ts`.
- `aplicarObjetos` y `aplicarRelaciones` se exportan, y aceptan entradas sueltas además de un `Extraccion`.
- La progresión llama a `subidaAtributo` con el talento de la clave, la redondea hacia abajo y, en un fallo, multiplica por 1,5 y redondea hacia arriba. Va en `engine/intento.ts`.

### El valor del protagonista y los pasos (R2)
- `bandaIndice(valor, bandas)` se exporta desde `economia.ts`, reutilizando `tramo`.
- `pasos(a, b)` es la diferencia de índices.
- El protagonista toma su atributo de `listarAtributos`. Si todavía no tiene ficha, se usa `asegurarFicha` antes de tirar, o 50 si falla.
- `asegurarFicha` siembra los atributos de los PNJ desde `fijos.bandas`, para que el Director y el Narrador vean lo mismo que la tirada.

### Saneado y esquemas (R5, R6)
- `EntradaDirector` gana bandas, obstáculos, ejes, hilos cerrados y `turnosSinAvance`, y la precarga los rellena.
- Los hechos vivos se comprueban en `dirigir()`, que es asíncrona, antes de `sanearDecision`, que sigue siendo pura.
- El reintento por falta de ruptura va en `dirigir()`, una sola vez, con la etiqueta `director` y el paso `reintento-ruptura`.
- **Esquema Zod completo:** `clave` y `oposicion` son `z.string()` y se validan al sanear. Los factores son un enum fijo (`preparacion`, `debilidad_conocida`, `fortaleza_anulada`, `terreno`, `sorpresa`, `numero`). El apoyo es `{hechoId: string|null, cita: string|null}`, con uno de los dos obligatorio.
- **Aliado:** un presente con relación de amistad o familia ≥ 55.
- **Dos factores apoyados solo en una cita:** se queda el primero.

### Literales y pruebas que se rompen (R7)
Un punto nuevo, el 64, con:
- `decisionDeEmergencia`, `llm/demo.ts` y `fijosDesconocidos`;
- `tests/ayuda.ts`, `eval/contexto.ts` y los literales de unas 20 pruebas;
- `DecisionGuardadaEsquema` con `.default(null)` y `.default([])`.

### Cargador y base de datos (R8, R10)
- `loader.ts` acepta los campos nuevos de `FijosEsquema` y `SistemaEsquema`.
- `obstaculos` y `condiciones` van dentro de `sistema`, así que no hace falta una columna nueva. Los tipos están en `shared/src/types/registro.ts`.
- `condicion` entra en `CLAVES_POR_TABLA` (`db/repos/efecto.ts`) y en `TABLAS_ESPERADAS` (`db/migrate.ts`).

### El stream (R9)
- Se corta con un `break` en el `for await`, que llama a `return()` y hace que el SDK aborte la petición. No hay `AbortController`.
- `FragmentoStream` gana `{tipo: 'pensamiento', caracteres}`.
- `ConRegistro.generarStream` estima la salida en su `finally`, a razón de 4 caracteres por token *(propuesta)*, y marca la fila con `estimado`.
- Hay que tocar `provider.ts`, `anthropic.ts`, `con-registro.ts`, `simulado.ts`, `demo.ts`, `llamada.ts` y `schema.sql`.

### Relleno de presentaciones (R11)
- `rellenarPresentaciones(db)` vive en `conocidos.ts` y se llama desde `index.ts`, después de cargar los mundos.
- Escribe el id del primer turno de la rama activa cuya prosa contiene el nombre dentro de una réplica.
- No pasa por `registrarCambio`: es un relleno histórico, como `rellenarProtagonistaMenor`. Las ramas no activas se ignoran.

### Post-proceso, esfuerzos y Narrador (R12, R13)
- `OpcionesPostproceso` gana `tirada`, `presentaciones` y `escenaNueva`.
- `aplicarEsfuerzos` (`engine/registro.ts`) excluye al protagonista si hubo tirada.
- `aplicarCabeceras` deja de escribir `estado`. `estadoNotable` (`engine/narrador.ts`) lo calcula a partir de las condiciones activas.
- Lo «sin verificar» se marca con la columna `estado_verificado boolean`.
- `ContextoNarracion` gana `resultado` y `condiciones`.

### Extractor (R14)
- «Historia ya establecida» muestra el id de cada hecho.
- Si se descarta el hecho al que apunta una `causa`, también se descarta el efecto.
- La cita del efecto pasa por `rescatarCita`.

### Hilos (R15)
`cerrarHilo(db, turnoId, hiloId, hechoId)` es una función nueva en `db/repos/hilo.ts`.

### Orden de las fases (R16)
El cálculo de las condiciones activas y su llegada al Narrador pasan a F8. F10 añade el resto: los efectos que propone el extractor, `causa`, `situacionActual` y `supera`.

### Contador de bucles (R17)
`turnosSinAvance(rama)` es pura, como `instantesSeguidosEn`, y viaja en `EntradaDirector`.

### Techo de la táctica (R18)
Los factores que anulan también suman +1. El máximo pasa a ser -2 + 3 = +1 sin otras ayudas, y se corrige el texto: con un suelo de -2, la derrota del fuerte nunca es segura, solo probable (un 58 % con +1). Es la lectura honesta de la regla del autor.

### F6 (R19)
- El punto 41 define:
  - las listas mínimas: 30 verbos de voluntad, 10 de mente y 12 de tentativa;
  - la heurística de la primera presentación: la primera vez que el nombre aparece dentro de una réplica;
  - las señales reconstruidas: una fila en `hilo`, un cambio de relación de 10 o más, una escena nueva.
- El informe se escribe en una ruta que se pasa como argumento, y su resumen va a DECISIONES.
- Scripts `medir:e2` y `eval:puerta`.

### Banco y detectores (R20)
- `CasoPuerta` incluye el mundo, los conocidos, `presenta`, la entrada, el acto, «ya contado» y la etiqueta.
- R1 detecta la segunda persona con una lista cerrada de formas conjugadas, generada a partir de lemas en `lexico.ts`.
- Las cláusulas se separan por comas, «y», «pero», «mientras» y «luego».
- «Cuenta el resultado» significa que la frase comparte una palabra de contenido con el acto o con la plantilla del resultado.
- El búfer cierra una frase en «.», «?», «!» o «»» seguidos de un espacio o un salto de línea. Al acabar el stream, el resto se valida igual.
- `frasesDe` se exporta con una variante que conserva los delimitadores.

### Rutas (R22)
Todas completas y relativas a la raíz, con «(Modify)» o «(Create)» en cada archivo.

### Pruebas (R23)
Cada punto de pruebas enumera las comprobaciones de la lista de IR.

### Criterios de paso (R24)
- F6 se valida con el informe, y F11 con el navegador.
- La sesión del autor bloquea F7.
- Se aclaran «0 inventados guardados», la tolerancia de ±1 punto y que «el autor aprueba R3 y R4 con las cifras de G7».
- Para comprobar que una prueba falla si se quita lo que prueba, se quita a mano una vez.
- Si el autor tiene el servidor en marcha, se le avisa y se espera.

### Menores
Todos se arreglan:
- sha256 y mulberry32;
- los tipos exactos;
- la prueba de la semilla;
- la ruta como argumento;
- la prosa recortada en `corregirPorProsa`, en el log y en `postprocesar`;
- `/api/mundos/:id/personajes` vela `alias` y `resena`;
- `GET /api/historias` vela `ultimoFragmento` con los conocidos de cada historia;
- `aplicarIntento` y `aplicarPresentaciones` se sellan en `guardarTurno`, con `sellarEfectos`, si el post-proceso falla;
- los ajustes de estilo del E-13 al E-34.

### Pendiente de confirmar

| Punto | Propuesta |
|---|---|
| R18 | Con el suelo de -2, vencer al fuerte nunca es seguro, solo probable. Es la lectura honesta del techo. |
| Z8-7 | El mundo de cierre es *El último tren*. |
