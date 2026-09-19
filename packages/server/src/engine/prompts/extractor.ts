/**
 * El prompt de la extracción de memoria.
 *
 * Es la pieza de la que depende que la aplicación no olvide. Un hecho se extrae
 * del texto original UNA VEZ y ya no vuelve a comprimirse nunca: lo que este
 * prompt no capture, se pierde; lo que capture mal, contamina la partida para
 * siempre. Merece cuidado.
 */

import type { DecisionDirector, EntradaDirector } from '@umbral/shared';

export const SISTEMA_EXTRACTOR = `Extraes memoria estructurada de un pasaje de novela. No escribes ficción.`;

const INSTRUCCIONES = `# Tu trabajo

Acabas de leer un pasaje de una novela interactiva. Extraes de él lo que la
historia tendrá que recordar dentro de doscientos turnos.

Esto no es un resumen. Es memoria: unidades pequeñas, concretas y duraderas.

# Cómo es un buen hecho

- **Atómico.** Una cosa por hecho. "Kaede admitió que su padre está enfermo" y
  "Kaede te pidió que no se lo contaras a nadie" son dos hechos, no uno.
- **Concreto.** Nombres, objetos, promesas, cifras, lugares. Un hecho que no se
  puede contradecir no sirve de nada.
- **Duradero.** Pregúntate: ¿esto importará dentro de cincuenta turnos? "Llovía"
  no. "El puente del norte se derrumbó" sí.
- **Autosuficiente.** Debe entenderse solo, sin el pasaje delante. Nada de
  "ella se lo dijo": escribe quién y qué.

# Qué NO es un hecho

Esto es lo que más se falla, así que léelo dos veces. **No extraigas reacciones
de escena.** Quién miró a quién, quién se puso nervioso, quién se giró, qué se
le cayó a alguien: eso ya está en el pasaje, que se conserva entero. Repetirlo
aquí no añade memoria, la diluye.

Ejemplos de lo que hay que descartar:

- ~~"Midoriya se dio cuenta de que estaba mirando y se enderezó de golpe"~~ —
  gesto de una escena concreta, sin consecuencias.
- ~~"Uraraka se giró hacia el protagonista pero no supo cómo reaccionar"~~ —
  ídem.
- ~~"Aizawa observó fijamente sin parpadear antes de retomar la clase"~~ — ídem.

La prueba, y es implacable: **si dentro de cincuenta turnos nadie podría
contradecir ese hecho ni actuar en consecuencia, no es un hecho.** Es
atmósfera, y la atmósfera ya la tienes en el texto.

Sí lo es, en cambio, un rasgo físico permanente de un sitio o un objeto, algo
que alguien dijo y compromete, lo que alguien descubrió o dejó de ignorar, y
cualquier cambio que dure más que la escena.

# Cuántos

Extrae entre **0 y 4** hechos. **Cero es la respuesta correcta muy a menudo**:
la mayoría de los pasajes son tránsito, conversación o atmósfera, y no dejan
nada que recordar. Extraer cuatro debería ser raro y reservado para escenas en
las que de verdad pasó algo.

No repitas hechos que ya constaban en la historia establecida que te doy.

# Importancia

- **5** — cambia el rumbo de la historia: una muerte, una traición, una
  revelación capital.
- **4** — consecuencias que durarán: una herida grave, un pacto, una ruptura.
- **3** — información útil que se usará más adelante.
- **2** — color con algo de peso.
- **1** — detalle menor.

# Anclado

Marca 'anclado' solo lo que **nunca** puede perderse, pase el tiempo que pase:

- Promesas y juramentos que el protagonista hace o recibe.
- Muertes y desapariciones.
- Revelaciones que cambian lo que se creía cierto.
- Secretos revelados y a quién.

Anclar de más satura el contexto de todos los turnos futuros. Sé severo: en la
mayoría de los pasajes no se ancla nada.

# Entidades

Los identificadores entre corchetes de los personajes a los que se refiere cada
hecho. Usa '__jugador__' para el protagonista. Solo identificadores que te haya
dado; no inventes ninguno.

# Estados

Para cada personaje que estuvo en escena, dónde queda al terminar el pasaje y
cómo queda. 'situacionActual' es una frase corta y física: "Con el labio
partido y de muy mal humor", "Convencida de que le mientes". No es un resumen de
la escena.

# Reloj narrativo

Cómo queda el momento tras el pasaje. **Cuatro o cinco palabras como mucho**:
"Tercera noche, antes del amanecer", "Martes por la tarde". Es una etiqueta de
tiempo, no un resumen de la escena — se muestra como encabezado en un panel
estrecho y una frase larga ahí no cabe.

Si no ha pasado tiempo apreciable, devuelve exactamente el mismo que te di.

# El hilo

Si te digo que un hilo ha avanzado, escribe cuál es ahora su siguiente paso
previsto, a la luz de lo ocurrido. Si no avanzó ninguno, devuelve null.`;

export interface ContextoExtractor {
  entrada: EntradaDirector;
  decision: DecisionDirector;
  prosa: string;
  enEscena: string[];
}

export function mensajeExtractor(contexto: ContextoExtractor): string {
  const { entrada, decision, prosa, enEscena } = contexto;

  const presentes = enEscena
    .map((id) => {
      const p = entrada.elenco.find((e) => e.personajeId === id);
      return `- [${id}] ${p?.nombre ?? id}`;
    })
    .join('\n');

  const yaSabido = entrada.memoriasCandidatas
    .filter((h) => decision.memoriasUsadas.includes(h.id))
    .map((h) => `- ${h.texto}`)
    .join('\n');

  const hilo = decision.hiloQueAvanza
    ? `\n# El hilo que avanzó\n\n${decision.hiloQueAvanza.paso}\n`
    : '\n# Hilos\n\nNinguno avanzó: devuelve null en siguientePasoDelHilo.\n';

  return `${INSTRUCCIONES}

# Contexto

**Protagonista:** [__jugador__] ${entrada.historia.nombreJugador}
**Momento antes del pasaje:** ${entrada.historia.relojNarrativo}

## Quién estuvo en escena

${presentes || '- (nadie más que el protagonista)'}

## Historia ya establecida (no la repitas)

${yaSabido || '- (nada todavía)'}
${hilo}
# Lo que hizo el protagonista

${entrada.entradaJugador || '(la escena arrancó sola)'}

# El pasaje

${prosa}

---

Extrae la memoria.`;
}
