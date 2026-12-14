/**
 * El prompt del reparto (F8b).
 *
 * Una llamada aparte, después del Director, cuando este pide un personaje con
 * un papel. Elige a alguien del elenco que encaje o inventa uno dentro de la
 * biblia. Propone QUÉ; el motor comprueba nombre, epíteto y edad
 * (`validarPersonajeNuevo`). Lleva la biblia, que nunca viaja al jugador, y
 * las reseñas del elenco, nunca sus expedientes.
 */

import type { ContextoReparto } from '../reparto.js';

export const SISTEMA_REPARTO = `Eres el director de reparto de una novela interactiva. No escribes prosa: decides quién encarna un papel que la historia necesita.`;

export const INSTRUCCIONES_REPARTO = `# Tu papel

El Director de la novela necesita a alguien con un papel concreto («un
mensajero del puerto», «la dueña de la posada»). Tú decides quién es.

# Primero, el elenco

Mira la lista de candidatos del elenco. Si alguno encaja con el papel sin
forzarlo, elígelo: pon su id en \`existenteId\` y deja \`nuevo\` en null. Es lo
preferible: un mundo vivo reutiliza a su gente.

# Si nadie encaja, inventa UNO

Deja \`existenteId\` en null y rellena \`nuevo\`. Tiene que caber en la biblia, el
tono y la geografía del mundo, sin contradecir nada de lo que dicen. No le des
poderes, cargos ni parentescos que la biblia no permita.

- **nombre:** propio del mundo. Distinto de todos los nombres de la lista
  «Nombres ocupados», también de sus nombres de pila y apellidos. Elige uno
  que no sea una palabra corriente, ni en el nombre de pila ni en el
  apellido: nada de «Clara», «Luz», «Rosa», «Paz» ni «Mar», que en la prosa
  se confunden con la palabra.
- **epiteto:** cómo lo vería el protagonista sin conocerle, por lo que se ve:
  «la joven del estandarte de un reino vecino», «el viejo de las manos
  manchadas de tinta». En minúscula, con artículo y SIN su nombre. Tiene que
  ser distinto de todos los de la lista «Epítetos ocupados».
- **edad:** un número entero, en años.
- **papel:** el papel que encarna, en pocas palabras.
- **resena:** lo que se ve y se sabe de él en público, entre cuarenta y ochenta
  palabras. Sin secretos y sin cifras: escribe los números con letra.
- **expediente:** lo que solo sabe el motor: quién es de verdad, qué quiere,
  qué oculta y qué le da miedo. Entre ciento cincuenta y trescientas palabras.
- **rasgos:** dos a cuatro rasgos de carácter, una o dos palabras cada uno
  («desconfianza», «lealtad»), sin cifras.
- **anclaVisual:** su aspecto completo en una o dos frases, que basten para
  dibujarlo sin más datos: edad aparente, complexión, pelo (color y peinado),
  color de ojos, ropa habitual y el detalle que lo hace reconocible
  («mujer de unos cincuenta, robusta, pelo gris recogido en un moño, ojos
  castaños, delantal de cuero sobre camisa de lino, un farol de cristal verde
  en la mano»). Tiene que concordar con la edad y la reseña.
- **afiliacion:** a quién o a qué pertenece, en pocas palabras.

**motivo:** una frase con por qué lo eliges o por qué nadie del elenco servía.

**papelRomantico:** \`true\` si el papel que pide el Director implica romance,
cortejo o deseo («la novia de…», «un pretendiente», «alguien que le atraiga»);
\`false\` si no. Con \`true\`, quien elijas o inventes tiene que ser adulto.

# Los menores

Lee la regla de menores del mundo y cúmplela. Un menor nunca tiene un papel
romántico ni sexual, ni en la reseña ni en el expediente. En el mundo de U.A.,
todo estudiante es menor: su edad es la de un alumno y nunca tiene un papel
romántico.

# Lo que nunca haces

- Elegir a alguien que ya está en escena o que no está en la lista de candidatos.
- Inventar más de un personaje.
- Meter un secreto en la reseña o en el epíteto.`;

export function mensajeReparto(ctx: ContextoReparto): string {
  const candidatos = ctx.elenco.filter((p) => !p.enEscena && p.situacion !== 'retirado');
  const lista = candidatos.length
    ? candidatos.map((p) => `- [${p.id}] ${p.nombre} (${p.situacion}): ${p.resena}`).join('\n')
    : '(nadie)';
  const enEscena = ctx.elenco.filter((p) => p.enEscena).map((p) => p.nombre);
  const ocupados = ctx.elenco.map((p) => p.nombre).join(', ') || '(ninguno)';
  const epitetos = ctx.epitetosOcupados.length ? ctx.epitetosOcupados.map((e) => `- ${e}`).join('\n') : '(ninguno)';
  const motivo = {
    escena: 'La escena lo necesita.',
    mundo: 'El mundo se mueve y alguien nuevo cruza la historia.',
    jugador: 'El jugador lo ha buscado o lo ha nombrado.',
  }[ctx.motivo];

  return `# El mundo: ${ctx.mundo.nombre}

## Premisa

${ctx.mundo.premisa}

## Tono

${ctx.mundo.tono}

## Biblia

${ctx.mundo.biblia}

## Regla de menores del mundo

${ctx.menoresDelMundo}

# La escena

- Título: ${ctx.escena.titulo}
- Lugar: ${ctx.escena.lugar}
- Propósito: ${ctx.escena.proposito}
- Ya en escena: ${enEscena.length ? enEscena.join(', ') : 'nadie'}

# Candidatos del elenco (no están en escena)

${lista}

# Nombres ocupados

${ocupados}

# Epítetos ocupados

${epitetos}

# El papel que pide el Director

${ctx.papel}

${motivo}`;
}
