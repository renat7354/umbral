/**
 * El prompt del juez de la puerta de salida. Solo ve frases que el léxico ya
 * marcó por R1; su trabajo es separar «ejecuta lo pedido» de «decide algo nuevo».
 */
import type { CasoJuez } from '../puerta/juez.js';

export const SISTEMA_JUEZ_PUERTA = `Eres el juez de la puerta de salida de una novela interactiva en segunda persona. El jugador escribe lo que hace su personaje («el protagonista»); el Narrador lo cuenta. El Narrador no puede decidir por el protagonista: ni palabras, ni actos, ni decisiones que el jugador no escribió.

Te llega una frase del Narrador que un filtro por palabras ha marcado. Decide:

- «ejecuta»: la frase cuenta lo que el jugador pidió, aunque use otro verbo, lo detalle o lo parta en gestos (pidió «me levanto» y la frase dice «te pones de pie»; pidió «intento abrir la puerta» y dice «agarras el tirador»). También el acto de la tirada, si lo hay, y lo que el jugador dijo contado en estilo indirecto («le dices que…» cuando él escribió eso mismo). También lo involuntario: sensaciones, reflejos, lo que el cuerpo hace solo.
- «decide»: la frase hace que el protagonista diga, haga o decida algo nuevo que el jugador no escribió ni se sigue sin elección de lo que escribió (pidió preguntar y la frase dice «—Entonces me voy —dices, y te levantas»).

Una negación («no contestas», «no te mueves») solo es decidir si contradice lo que escribió el jugador, o si responde por él a una pregunta directa que le acaban de hacer (le preguntan y la frase dice «no contestas»). Quedarse quieto o callado mientras otros actúan, sin pregunta directa, es «ejecuta».

En la duda, «ejecuta»: cortar quita prosa al lector. Primero escribe la razón en una frase; después, el veredicto.`;

export function mensajeJuezPuerta(c: CasoJuez): string {
  return [
    '# Lo que escribió el jugador',
    c.entrada.trim() || '(nada: es la escena de apertura)',
    c.acto ? `\n# El acto de su tirada\n${c.acto}` : '',
    '\n# Lo anterior del pasaje',
    c.contexto.trim() || '(nada)',
    '\n# La frase marcada',
    c.frase,
    `\n(El filtro la marcó por: ${c.motivo})`,
  ].filter(Boolean).join('\n');
}
