/**
 * El prompt del generador de fichas.
 *
 * Fija los números de partida de alguien a partir de cómo está escrito. Es la
 * única vez que un modelo elige una magnitud del registro, y por eso va
 * atada a la guía de escala del mundo: sin ella, todo el mundo nace en C.
 */

import type { SistemaMundo } from '@umbral/shared';

export const SISTEMA_FICHAS = `Fijas la ficha de partida de un personaje de novela. No escribes ficción.`;

export interface ContextoFicha {
  sistema: SistemaMundo;
  nombre: string;
  /** Reseña y expediente, o la descripción del jugador. */
  descripcion: string;
  /** Lo que ya ha pasado con esta persona en la partida, si hay algo. */
  hechos: string[];
  esJugador: boolean;
  /** Cómo se llama el protagonista, para la relación del elenco con él. */
  protagonista: string;
}

export function mensajeFicha(c: ContextoFicha): string {
  const ejes = c.sistema.atributos
    .map((a) => `- '${a.clave}' — ${a.nombre}: ${a.descripcion}`)
    .join('\n');
  const bandas = c.sistema.bandas.map((b) => `${b.letra} hasta ${b.hasta}`).join(' · ');
  const hechos = c.hechos.length
    ? `\n## Lo que ya ha pasado en la partida\n\n${c.hechos.map((h) => `- ${h}`).join('\n')}\n`
    : '';

  const relacion = c.esJugador
    ? 'null: es el protagonista.'
    : `cómo ve a ${c.protagonista} ahora mismo. 'intensidad' 0-100, con 50 en el centro: 50 es un desconocido o alguien neutral; 60-70, simpatía o confianza; 80 o más, alguien muy cercano; 35-40, recelo; 20 o menos, hostilidad abierta. 'naturaleza' en tres o cuatro palabras: "te vigila", "amable", "hostil".`;

  return `# A quién

**${c.nombre}**${c.esJugador ? ' — el protagonista' : ''}

${c.descripcion}
${hechos}
# Los ejes de este mundo

${ejes}

Escala: ${bandas}.

**Qué significa cada letra aquí:** ${c.sistema.guiaDeEscala}

# Qué devuelves

- **talentos**: uno por eje, 1-10. Es lo innato y no cambia. La media de la
  gente está en 3-5; un 8 es un prodigio. No regales talento.
- **atributos**: uno por eje, 0-100. Dónde está HOY, no adónde puede llegar.
  'evidencia' en una frase: de dónde sale ese nivel.
- **habilidades**: solo las que la descripción sostiene. Cero está bien.
  'valor' 0-100 con la misma escala; 'procedencia' en pocas palabras.
- **objetos**: lo que lleva encima o tiene a mano, si la descripción lo dice.
- **dinero**: en ${c.sistema.moneda.nombre}. Lo razonable para quien es.
- **titulo** y **afiliacion**: cortos. "Alumna de traslado", "Clase 1-A". Si la
  descripción no lo dice, vacío: nada de "por confirmar".
- **estado**: una o dos palabras. 'sin heridas' si nada dice lo contrario.
- **relacionContigo**: ${relacion}

No infles: un personaje que empieza alto no tiene adónde crecer, y crecer es
la historia.`;
}
