/**
 * El prompt de las sugerencias.
 *
 * Tres aperturas para que el jugador no tenga que escribir desde cero. La
 * regla que más importa está en la primera instrucción: son **aperturas**, no
 * resoluciones. «Preguntarle por la carta» deja la escena en manos del
 * jugador; «Le dices que no confías en ella» ya se la ha quitado.
 */

import { esVisible, ocultosDe, velarNombres } from '../conocidos.js';
import type { PersonajeNombrable } from '../nombres.js';

export const SISTEMA_SUGERENCIAS =
  'Propones tres formas de seguir una escena. No escribes prosa.';

export interface ContextoSugerencias {
  prosa: string;
  proposito: string;
  presentes: { nombre: string; resena: string }[];
  ultimaAccion: string;
  /** A quién conoce el protagonista (F7): el mensaje entero se vela con esto. */
  conocidos: { nombrables: PersonajeNombrable[]; conocidos: Set<string> };
}

export function mensajeSugerencias(contexto: ContextoSugerencias): string {
  const gente = contexto.presentes.length
    ? contexto.presentes.map((p) => `- ${p.nombre}: ${p.resena}`).join('\n')
    : '- (nadie: el protagonista está solo)';

  const texto = `Un jugador acaba de leer este pasaje de una novela interactiva en
segunda persona. Propón tres formas de seguir.

# Quién está delante

${gente}

# Para qué sirve esta escena

${contexto.proposito || '(sin declarar)'}

# Lo último que hizo el jugador

${contexto.ultimaAccion || '(la escena arranca)'}

# El pasaje que acaba de leer

${contexto.prosa}

---

Devuelve exactamente tres. Reglas:

1. **Aperturas, no resoluciones.** «Preguntarle por la carta», nunca «Le dices
   que no confías en ella». Propones por dónde tirar, no lo que el jugador
   siente ni cómo acaba la escena.
2. **Ocho palabras o menos cada una.** En infinitivo.
3. **Una de las tres tiene que salirse del eje obvio.** Si dos son hablar y
   callar, la tercera mira a otro sitio: un objeto, alguien que no está,
   marcharse. Sin esa regla salen «acepto / me niego / pregunto» en todos los
   turnos y el jugador deja de leerlas.
4. Nada de decidir lo que el protagonista piensa o siente. Eso es suyo.`;

  const { nombrables, conocidos } = contexto.conocidos;
  const visibles = nombrables.filter((p) => esVisible(p, conocidos));
  return velarNombres(texto, ocultosDe(nombrables, conocidos), visibles);
}
