Status: resolved

# Informe de resolución (etapas 5 y 6)

**Documento:** `docs/designs/umbral-e2-tu-personaje-es-tuyo.md`, completo.

**Fuentes:**
- `zoom_out_report.md`: hallazgos Z1 a Z16;
- `comprehension_report.md`: hallazgos C1 a C14.

**Decisiones del autor (2026-11-21), ya incluidas en las propuestas:**
- los estados que se resuelven pasan a ser efectos;
- la tirada tiene tres resultados;
- anular una fortaleza acota la ventaja del rival.

No hay ningún hallazgo ESCALATE ni CONTEST: todos se pueden comprobar en el código o en el propio documento.

## Hallazgos priorizados y propuestas

### [1] Contador de bucles [zoom-out B1, catalyst H1]: bloqueante

*   **Alcance:** §15, G12, el Glosario y el punto 59.
*   **Discrepancia:** cualquier escritura cuenta como consecuencia. Pero `personaje_estado` se escribe en cada turno (`postproceso.ts:321-337`) y E0 fuerza que haya hechos en casi todos los turnos, así que la racha sale 0. Además, el remedio («plantear un intento») haría que el Director inventara acciones del protagonista.
*   ***Sugerencia:*** PROPOSE FIX.
*   ***Cambio:***
    - Un turno tiene consecuencia si deja al menos una señal de avance: un hilo que se mueve o se cierra, una tirada, un efecto que nace o se resuelve, un cambio de relación grave, una escena nueva o una presentación. `personaje_estado` y los hechos corrientes no cuentan.
    - Por encima de N, el Director tiene que romper el bucle con presión del mundo (un PNJ que actúa por su cuenta, un hilo que avanza fuera de escena o una decisión con su coste avisado), nunca con un `intento`. El intento sigue siendo solo para acciones que declara el jugador.
    - G7 mide cuántas veces salta la ruptura y si el hilo cambió de verdad.

### [2] Caso de Elena [zoom-out B2, catalyst H7, comprensión C5]: bloqueante

*   **Alcance:** G11, CUJ 4, §14 y los puntos 58 y 60.
*   **Discrepancia:** el fallo viene de `cabecera.estado`, que es texto libre que escribe el extractor. La guardia estaba en `sanearDecision`, que sanea al Director.
*   ***Sugerencia:*** PROPOSE FIX, según la decisión del autor (estados como efectos).
*   ***Cambio:***
    - **Una tabla `efecto`** para dos cosas: los estados que se resuelven (enfermo, herido, desaparecido, maldito, cansado…) y los costes de las tiradas. Cada efecto lleva tipo, entidad, desde, resuelto en, la cita y las claves a las que resta. Entra en el rebobinado.
    - **El extractor** gana `efectos`: abrir un efecto, o resolverlo con el id y la cita del efecto que resuelve.
    - **El código**, en el post-proceso y no en `sanearDecision`, no reabre un efecto resuelto del mismo tipo sobre la misma entidad salvo que llegue con un hecho nuevo, con cita, que lo cause.
    - **`cabecera.estado`** pasa a calcularse a partir de los efectos activos.
    - **El catálogo de tipos** está en `mundo.json`.
    - **Partidas existentes:** su texto libre actual se queda como «sin verificar» hasta el primer efecto.
    - **CUJ 4 y punto 60** se reescriben: quien intenta volver a ponerla enferma es el extractor, y el código lo rechaza.

### [3] CUJ 3 no cuadra y el tope anula la táctica [catalyst H2, comprensión C3]: mayor

*   **Alcance:** §12 y CUJ 3.
*   ***Sugerencia:*** PROPOSE FIX, según la decisión del autor (acotar la ventaja).
*   ***Cambio:*** cuando «fortaleza anulada» o «debilidad conocida» se apoyan en un hecho guardado y vivo, la ventaja de base del rival se acota a -2 como mucho. Después se suman los demás factores (±1 cada uno, ±3 en total). Así, CUJ 3 queda así:
    - **De frente:** E- contra D+ son -5, así que el resultado es fallo con coste, sin tirar.
    - **Con el plan:** la cojera es una debilidad conocida, así que la base queda en -2. La arena es sorpresa (+1), así que el modificador final es -1. Con 2d6-1 hay un 42 % de salir adelante (un 8 % de éxito limpio). Si además el jugador usa el terreno, el modificador queda en 0 y la probabilidad sube al 58 %.
    - Se explica también la escala: las letras van de F a S, de peor a mejor; cada letra tiene tres bandas (-, sin signo, +), y cada banda es un paso.

### [4] La dificultad sale de fichas que escribe un modelo [zoom-out M5, catalyst H6]: mayor

*   **Alcance:** §12 y los puntos 48 y 49.
*   ***Sugerencia:*** PROPOSE FIX.
*   ***Cambio:***
    - `fijos.bandas`: una banda por eje en los datos fijos de cada personaje, escrita a mano sin contradecir la biblia. La ficha generada no cuenta como dato fijo.
    - Sin banda fija, la oposición es una clase de obstáculo.
    - En E2, `clave` es solo un eje: las habilidades son texto libre (`fichas.ts:49-55`) y se dejan para más adelante.

### [5] Los nombres también llegan en texto libre [catalyst H3, zoom-out M4]: mayor

*   **Alcance:** §11, CUJ 2, los puntos 46 y 47 y G8.
*   ***Sugerencia:*** PROPOSE FIX.
*   ***Cambio:***
    - **Una «puerta de entrada»** en la frontera donde se monta cada mensaje volátil (Narrador, extractor, sugerencias) y cada respuesta de la API. Sustituye por texto los nombres y alias de los no presentados, con sus formas, por su epíteto. Cubre también los textos libres del Director, los hilos y las naturalezas de los vínculos.
    - **Los hechos** se guardan con el nombre canónico y solo se sustituyen al salir. La regla 2 acepta el epíteto como alias de un presente no presentado.
    - **La biblia** se reescribe una vez en forma neutra (por papel o epíteto), así que el bloque estable sigue siendo estable.
    - CUJ 2 se corrige en consecuencia.

### [6] R2 y el turno de la presentación [catalyst H4, comprensión C4, zoom-out N6]: mayor

*   **Alcance:** §11, §13 y CUJ 2.
*   ***Sugerencia:*** PROPOSE FIX.
*   ***Cambio:***
    - **La puerta confirma la presentación en el stream.** Para los ids de `presenta`, la primera aparición del nombre tiene que ir dentro de una réplica del propio personaje o de alguien que se dirige a él. Desde esa frase, R2 deja pasar el nombre; antes, lo corta.
    - **`aplicarPresentaciones`** guarda lo que registró la puerta.
    - **Los nombres que son palabras comunes** («Mira») llevan una marca en los datos fijos y solo se detectan con mayúscula fuera del inicio de frase, o como nombre completo.
    - **Alternativa descartada:** sustituir el nombre por el epíteto en vez de cortar. Se descarta por el riesgo gramatical («a el», mayúsculas) y porque deja dos formas para la misma persona en el mismo pasaje.

### [7] R1 corta el resultado de la tirada cuando hay sinónimos [zoom-out M6]: mayor

*   **Alcance:** §13 y CUJ 3.
*   ***Sugerencia:*** PROPOSE FIX.
*   ***Cambio:***
    - `resolverIntento` devuelve el acto declarado (la cita de la entrada).
    - R1 deja pasar las frases en segunda persona que cuentan ese acto: comparten con la cita una palabra de contenido, como «arena», aunque el verbo cambie.
    - El banco lleva casos con sinónimos.

### [8] Plan B, aborto del stream y coste de los cortes [catalyst H5, H8]: mayor

*   **Alcance:** §13, Alternativas, Open Questions y los puntos 54 y 61.
*   ***Sugerencia:*** PROPOSE FIX.
*   ***Cambio:***
    - **El plan B** suma una tercera opción: una segunda llamada al Narrador con el texto recortado como contexto («continúa sin decidir por el protagonista»). Esa continuación pasa otra vez por la puerta, con un máximo de un intento. Lo activa G7.
    - **El punto 54** deja claro que hay que construir la cancelación del stream en `llm/anthropic.ts`, porque no existe ningún `AbortController`.
    - **Al abortar,** la salida se estima a partir de los caracteres recibidos y la fila se marca con `estimado`, para que el aviso de gasto la cuente.

### [9] El catálogo de costes duplica escrituras existentes [zoom-out M1]: mayor

*   **Alcance:** §12 y los puntos 50 y 51.
*   ***Sugerencia:*** PROPOSE FIX.
*   ***Cambio:***
    - Los costes de herida y cansancio son efectos de la tabla de [2].
    - El objeto, la relación y el rumor reutilizan `aplicarObjetos`, `cambioRelacion` y `eco`.
    - Desaparecen `efecto_activo` y el catálogo de costes aparte.

### [10] El fallo que hace avanzar y la elección del coste [zoom-out M2, comprensión C7]: mayor

*   **Alcance:** G10, §12 y el punto 49.
*   ***Sugerencia:*** PROPOSE FIX, según la decisión del autor (tres resultados).
*   ***Cambio:***
    - **Tres resultados:** éxito (10 o más), éxito con coste (7-9) y fallo con coste (6 o menos). Con modificador 0 salen un 17 %, un 42 % y un 42 %. Con ±5 o más el resultado es seguro y no se tira.
    - **El coste lo elige el código según la clave:** las claves físicas dan herida o cansancio; las sociales, un cambio de relación; las de sigilo, un rumor; y la pérdida de un objeto sale cuando el acto usaba ese objeto.
    - **Los efectos activos** restan -1 cada uno en las claves que tocan, fuera del tope de los factores.

### [11] «Siempre una pregunta abierta» sin capacidad que la sostenga [zoom-out M3]: mayor

*   **Alcance:** el Glosario, §14 y el punto 58.
*   ***Sugerencia:*** PROPOSE FIX.
*   ***Cambio:*** se quitan el tipo «pregunta» y la exigencia de abrir otra pregunta al cerrar una. En E2 solo se cierran hilos con cita y no se reabren.

### [12] Las piezas del motor y el rebobinado no se explican [comprensión C1, C2]: mayor

*   ***Sugerencia:*** PROPOSE FIX.
*   ***Cambio:*** una subsección nueva en Overview, «Cómo funciona hoy un turno», de unas 12 líneas:
    - qué hacen la precarga, el Director, `sanearDecision`, el Narrador, el extractor, el post-proceso, los hilos y las ramas;
    - qué son la biblia, el bloque estable y la parte volátil;
    - cómo funciona el rebobinado: `registrarCambio` guarda el valor anterior en `efecto_turno` antes de escribir, solo en las tablas de la lista blanca, y la deriva de urgencia es la excepción conocida.

### [13] La progresión de los atributos no se explica [comprensión C6]: mayor

*   ***Sugerencia:*** PROPOSE FIX.
*   ***Cambio:*** tres líneas en §12:
    - cada atributo es un valor de 0 a 100, y `letraDe` lo traduce a una letra con su banda;
    - el extractor nombra un esfuerzo y `subidaAtributo(talento, valor)` calcula la subida, que es menor cuanto más alto es el valor.
    - La curva se aplaza (ver [20]).

### [14] La semilla no fija el resultado al regenerar [comprensión C12]: menor que sí se arregla

*   ***Sugerencia:*** PROPOSE FIX.
*   ***Cambio:*** al regenerar, el motor busca un intento ya resuelto con el mismo turno padre y la misma entrada normalizada, y lo reutiliza (la clave, los factores y el resultado), aunque el Director proponga otros. La semilla solo decide los dados de la primera vez.

### [15] La tabla `presentacion` sobra [zoom-out N1]: menor que sí se arregla

*   ***Sugerencia:*** PROPOSE FIX.
*   ***Cambio:*** una columna `presentado_en_turno` en `personaje_estado`, que ya está en `CLAVES_POR_TABLA`.

### [16] La tabla `aviso_gasto` sobra [zoom-out N2]: menor que sí se arregla

*   ***Sugerencia:*** PROPOSE FIX.
*   ***Cambio:*** se avisa cuando el gasto anterior al turno estaba por debajo del umbral y el posterior lo supera. Sin tabla nueva.

### [17] R3 y R4 «preparadas» [zoom-out N3]: menor que sí se arregla

*   ***Sugerencia:*** PROPOSE FIX.
*   ***Cambio:*** sin código para R3 ni R4 salvo que G7 lo apruebe. El enchufe es un array de detectores.

### [18] Las medidas de F6 no coinciden y algunas ya se saben [zoom-out N4, comprensión C10]: menor que sí se arregla

*   ***Sugerencia:*** PROPOSE FIX.
*   ***Cambio:*** G7, la puerta de F6 y el punto 41 piden las mismas cuatro medidas:
    - la frecuencia de frases que se apoderan del protagonista, con los falsos positivos de R1;
    - los nombres no presentados;
    - las rachas sin avance, con la definición de [1];
    - las acciones con verbo de tentativa.

    Se quitan la tasa de fallos (que es 0 por construcción) y las reaperturas (que hoy no se pueden medir).

### [19] El aviso de gasto es objetivo y opcional a la vez [comprensión C14]: menor que sí se arregla

*   ***Sugerencia:*** PROPOSE FIX.
*   ***Cambio:*** F11 deja de ser opcional, porque el autor pidió el aviso en el brainstorm.

### [20] La curva de `subidaAtributo` desborda E2 [zoom-out N5]: menor que sí se arregla

*   ***Sugerencia:*** PROPOSE FIX.
*   ***Cambio:*** pasa de Open Questions a Non-Goals, como aplazada.

### [21] Términos sin definir y dobles sentidos [comprensión C8, C9, C11, C13]: menor que sí se arregla

*   ***Sugerencia:*** PROPOSE FIX.
*   ***Cambio:***
    - El Glosario suma:
      - la regla 2 del validador y el rescate de citas;
      - OOC (ooc.ai);
      - los tres mundos (el tren, el isekai de Lumencia y U.A.);
      - el conjunto reservado;
      - las vías del nombre.
    - «Puerta:» en las fases pasa a llamarse «Criterio de paso:».
    - El umbral de bucle pasa a ser `N_bucle`, y el mínimo de palabras del pasaje, `M_palabras`.
    - En la alternativa del prefill se añade una frase: con el pensamiento activado, la API no acepta prefill.

### [22] Datos del dominio sueltos [comprensión C9, resto]: menor

*   ***Sugerencia:*** DECLINE.
*   ***Justificación:*** las siete vías, `fijos`, «relación observada» y similares se explican donde se usan o quedan cubiertos por [12] y [21]. No compensa añadir más.
