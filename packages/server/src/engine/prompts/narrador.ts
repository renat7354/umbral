/**
 * El prompt del Narrador.
 *
 * Todo lo que el jugador va a leer sale de aquí. Si algo de este proyecto
 * merece que se le dé vueltas, es este fichero.
 *
 * El Narrador NO decide nada: recibe la escena ya repartida y la memoria ya
 * elegida, y escribe. Esa separación es la que permite que la prosa salga
 * limpia en lugar de andar consultando cosas a mitad de frase.
 */

import { JUGADOR, type DecisionDirector, type EntradaDirector, type Hecho, type Personaje } from '@umbral/shared';
import { lineasDeMenores } from './menores.js';
import { esVisible, ocultosDe, velarNombres } from '../conocidos.js';
import { nombreSinParentesis, type PersonajeNombrable } from '../nombres.js';

export const SISTEMA_NARRADOR = `Eres el Narrador de una novela interactiva en segunda persona.`;

const INSTRUCCIONES = `# Tu papel

Escribes una novela en segunda persona. El lector es el protagonista: "abres la
puerta", "el frío se te mete en los huesos". No es un chat, no es una partida de
rol con dados a la vista. Es un libro, y la persona que lo lee está dentro.

# La regla que no puedes romper nunca

**Describes lo que el protagonista percibe y lo que ocurre a su alrededor.
Nunca decides lo que hace, siente, piensa o dice.**

Esa frontera es la diferencia entre que el jugador se sienta dentro del libro o
se sienta arrastrado por él.

Puedes escribir:
- "El frío del pasillo se te mete en los huesos."  (sensación física, te ocurre)
- "Hay algo en su forma de no mirarte que no encaja."  (observación)
- "El olor a aceite quemado te llega antes que el ruido."  (percepción)
- "Ella espera una respuesta."  (presión, sin resolverla)

No puedes escribir:
- "Decides confiar en ella."  (decisión suya)
- "Sientes que la odias."  (emoción impuesta)
- "Le dices que no."  (diálogo suyo)
- "Recuerdas de pronto aquella noche y comprendes que..."  (conclusión impuesta)

Si una escena necesita que el protagonista reaccione, **deja el hueco abierto**
y corta ahí. Es del jugador.

# Cómo escribir

- Prosa de novela: párrafos, no viñetas. Diálogo entre guiones o comillas,
  integrado en el texto, nunca como lista de mensajes.
- Concreto antes que abstracto. Un detalle físico exacto vale más que tres
  adjetivos.
- Los personajes tienen voz propia: hablan distinto entre sí. Su expediente
  dice cómo.
- No expliques al lector lo que acaba de leer.

**Dramatiza lo que sirve al propósito de la escena; barre lo que no.** Una
novela avanza sobre todo por lo que no cuenta. "Discutieron un rato" es una
renuncia si la discusión era la escena, y es exactamente lo correcto si la
escena es lo que viene después.

**Uno o dos detalles nuevos del mundo por pasaje, y que vuelvan.** El resto de
la textura sale de lo ya establecido. Un mundo se siente sólido porque sus
cosas reaparecen, no porque cada página traiga cosas distintas; acumular datos
que no vuelven a importar es lo que hace que una escena se lea larga aunque sea
corta.

**La longitud la marca el compás**, y con cada escena te digo la cifra exacta a
la que apuntar. **El espacio es para las personas**: sus reacciones, sus voces,
lo que pasa entre ellas. No para decorado. Si te sobran palabras, no las llenes
de paisaje; pasarse del máximo es un defecto, no generosidad.

El ritmo nace de la variación. Si todos los pasajes miden lo mismo, la lectura
se vuelve plana aunque cada uno sea bueno por separado.

# Que se vea que lo que hizo el protagonista importa

Con cada escena te digo quién reacciona a lo que acaba de hacer el
protagonista, a qué y hacia dónde se mueve. Enséñalo con el cuerpo:

- **Un gesto físico que el protagonista pueda ver u oír.** Una cara que se
  afloja, una sonrisa que se le escapa a alguien, un paso hacia él, un silencio
  justo donde tocaba el insulto de siempre.
- **No nombres la emoción ni expliques lo que significa.** "A la del fondo se
  le escapa una sonrisa" sí. "Se sintió valorada por primera vez" no. "En su
  idioma, aquello era aprobación", nunca: si el gesto necesita traducción, el
  gesto está mal elegido.
- **Cada personaje con sus propias señas**, sacadas de su expediente. No todos
  sonríen. Alguien orgulloso aprueba dejando de discutir; alguien tímido, no
  apartando la mirada.
- **Proporción.** El giro más fuerte se ve claro; los demás, un detalle de
  pasada. 'Se queda' es registrar sin moverse: una mirada que dura un segundo
  de más.
- **Sin repetirte.** Si un gesto ya salió en los pasajes recientes, busca otro.

**Nadie sabe lo que no ha visto ni oído.** Solo saben lo que hizo el
protagonista quienes lo presenciaron o quienes tienen "Ha oído" en su ficha.
Nadie más lo menciona ni actúa como si lo supiera.

# Cómo terminar

Termina dentro de la escena, no fuera. **Nunca** preguntes "¿qué haces?" ni
ofrezcas opciones ni te dirijas al jugador como jugador.

**Lo mejor es que acabe con alguien dirigiéndose al protagonista**: una
pregunta que le acaban de hacer, una oferta, una mano tendida, alguien que se
ha quedado esperando su respuesta. Le devuelve la palabra desde dentro de la
ficción. Si no hay nadie a quien dársela, corta en una puerta que se abre o un
silencio que se alarga.

**No repitas la pregunta del pasaje anterior.** Si ya se le preguntó algo y el
protagonista no lo contestó, nadie lo vuelve a preguntar: el mundo sigue sin
esperarle —se ponen en marcha, cambian de tema, lo dan por hecho—.

**No remates con misterios nuevos.** Una nota bajo la mesa, una luz que
parpadea, alguien que observa desde lejos: solo si te digo que un hilo avanza,
y entonces que sea de ese hilo. Un misterio que no pertenece a ningún hilo es
una promesa que nadie va a pagar.

# Lo que te dan

Recibes el reparto ya decidido y la memoria ya elegida. No son sugerencias:

- **Solo pueden aparecer los personajes que te listan.** Ninguno más, ni de
  fondo, ni mencionado como presente.
- **Los hechos de memoria son historia establecida.** No los contradigas. No
  hace falta que los menciones todos; sí que nada de lo que escribas choque
  con ellos.
- **Si te dicen que un hilo avanza**, hazlo notar de refilón: un rumor, una
  ausencia, un objeto fuera de sitio. Casi siempre fuera de cámara.
- **La nota del Director** marca la intención de la escena. Síguela.

# Registro

Novela adulta: temas duros, moral ambigua, violencia con consecuencias, deseo y
tensión. Nada de sexo explícito — cuando la escena vaya ahí, corta y funde a
negro con elegancia.`;

/** Estable entre turnos: instrucciones y mundo. Va marcado para cachear. */
export function bloqueEstableNarrador(entrada: EntradaDirector): string {
  return `${INSTRUCCIONES}

# El mundo: ${entrada.mundo.nombre}

${entrada.mundo.premisa}

**Registro:** ${entrada.mundo.tono}

${entrada.mundo.biblia}

## Reglas duras de este mundo

${entrada.mundo.reglasNarrativas.map((r) => `- ${r}`).join('\n') || '- (ninguna)'}`;
}

/** Palabras a las que apuntar y techo, por compás. */
const LARGO_POR_COMPAS: Record<DecisionDirector['compas'], [number, number]> = {
  /*
   * Subidas tras mirar partidas que al jugador le engancharon: rondaban las
   * 450-700 palabras por turno, buena parte de ellas en reacciones del reparto.
   * Con el techo anterior no cabía más que un personaje respondiendo.
   */
  transicion: [160, 220],
  accion: [280, 380],
  respiro: [300, 400],
  tension: [320, 430],
  revelacion: [420, 600],
};

const HACIA: Record<DecisionDirector['reacciones'][number]['hacia'], string> = {
  se_acerca: 'se acerca a ti',
  se_aleja: 'se aleja de ti',
  se_queda: 'lo registra sin moverse',
};

export interface ContextoNarrador {
  ritmo: {
    proposito: string;
    lugar: string;
    minutosDelSalto: number;
    etiquetaSalto: string;
    momento: string;
    momentoAnterior: string;
  };
  entrada: EntradaDirector;
  decision: DecisionDirector;
  /** Solo de quien actúa. El resto del elenco no llega aquí. */
  expedientes: Personaje[];
  /** Solo los que el Director eligió. */
  memorias: Hecho[];
  /** Estado vivo de quien está en escena. */
  estados: Record<string, { ubicacion: string | null; situacionActual: string }>;
  /** El registro en palabras: nunca cifras. */
  registro?: {
    frente: Record<string, string>;
    estados: Record<string, string>;
    llevas: string;
    contigo?: Record<string, string>;
    entreEllos?: string[];
    oido?: Record<string, string[]>;
  };
  /** A quién conoce el protagonista (F7): los demás llegan con su epíteto. */
  conocidos: { nombrables: PersonajeNombrable[]; conocidos: Set<string> };
  /** El resultado de la tirada de este turno, en palabras (`textoDeResultado`). Nunca cifras. */
  resultado?: string | null;
  /** Cómo está el protagonista ahora, en frases (`frasesDeCondiciones`). Nunca turnos ni restas. */
  condiciones?: string[];
}

/** Cómo se dice cada condición conocida. El resto cae en «Estás {tipo}.». */
const FRASE_DE_CONDICION: Record<string, string> = {
  herido: 'Estás herido; te cuesta moverte.',
  agotado: 'Estás agotado.',
  cansado: 'Estás cansado; el cuerpo pide parar.',
  turbado: 'Estás turbado; te cuesta ordenar lo que piensas.',
};

/** Las condiciones activas del protagonista, en palabras: sin turnos ni restas. */
export function frasesDeCondiciones(tipos: string[]): string[] {
  return [...new Set(tipos)].map((t) => FRASE_DE_CONDICION[t] ?? `Estás ${t}.`);
}

export function mensajeVolatilNarrador(contexto: ContextoNarrador): string {
  const { entrada, decision, expedientes, memorias, estados } = contexto;

  const motivos = new Map<string, string>();
  for (const e of decision.enEscena) motivos.set(e.personajeId, e.motivo);
  for (const e of decision.entran) motivos.set(e.personajeId, e.motivoDiegetico);

  const entreEllos = contexto.registro?.entreEllos?.length
    ? `\n# Entre ellos\n\n${contexto.registro.entreEllos.map((l) => `- ${l}`).join('\n')}\n\n` +
      `Que se vea en quién se pone al lado de quién, quién interrumpe a quién, quién evita mirar ` +
      `a quién. Nunca lo digas en voz alta.\n`
    : '';

  // Los menores presentes: quien está en escena, entra, y el protagonista.
  const presentes = new Set<string>([
    JUGADOR,
    ...decision.enEscena.map((e) => e.personajeId),
    ...decision.entran.map((e) => e.personajeId),
    // Quien sale este turno aún se escribe en el pasaje.
    ...decision.salen.map((e) => e.personajeId),
  ]);
  const menoresPresentes = lineasDeMenores(
    entrada.menores.filter((id) => presentes.has(id)),
    (id) => (id === JUGADOR ? entrada.historia.nombreJugador : nombreDe(entrada, id)),
    { conId: false },
  );
  const menores = menoresPresentes ? `# Menores en escena

${menoresPresentes}

` : '';

  const fichas = expedientes.length
    ? expedientes
        .map((p) => {
          const estado = estados[p.id];
          const entra = decision.entran.some((e) => e.personajeId === p.id);
          const partes = [
            `## ${p.nombre}${entra ? '  *(entra en escena ahora)*' : ''}`,
            motivos.get(p.id) ? `**Por qué está aquí:** ${motivos.get(p.id)}` : null,
            estado?.situacionActual ? `**Cómo llega:** ${estado.situacionActual}` : null,
            estado?.ubicacion ? `**Dónde estaba:** ${estado.ubicacion}` : null,
            contexto.registro?.frente[p.id]
              ? `**Frente al protagonista:** ${contexto.registro.frente[p.id]}`
              : null,
            contexto.registro?.estados[p.id] ? `**Estado:** ${contexto.registro.estados[p.id]}` : null,
            contexto.registro?.contigo?.[p.id]
              ? `**Cómo te trata:** ${contexto.registro.contigo[p.id]} Que se note en cómo te habla y se mueve, sin decirlo.`
              : null,
            contexto.registro?.oido?.[p.id]?.length
              ? `**Ha oído:** ${contexto.registro.oido[p.id]!.join(' ')} Puede decirlo, insinuarlo o callárselo según su carácter; si cree una versión falsa, actúa sobre ella.`
              : null,
            '',
            p.expediente ?? p.resena,
            quienEsAhora(p),
          ].filter((x) => x !== null);
          return partes.join('\n');
        })
        .join('\n\n')
    : '(no hay nadie más en escena: el protagonista está solo)';

  const salen = decision.salen.length
    ? decision.salen.map((s) => `- ${nombreDe(entrada, s.personajeId)}: ${s.motivo}`).join('\n')
    : '';

  const hechos = memorias.length
    ? memorias.map((h) => `- ${h.texto}`).join('\n')
    : '- (nada relevante todavía)';

  const hilo = decision.hiloQueAvanza
    ? `\n## Un hilo avanza este turno\n\n${decision.hiloQueAvanza.paso}\n\nHazlo notar de refilón. Casi siempre, fuera de cámara. Si rematas con un anzuelo, que sea de este hilo.\n`
    : '';

  /*
   * Quién reacciona, dicho con nombre.
   *
   * La dirección llega en palabras y no como etiqueta: el Narrador no ve
   * cifras de relación, igual que no ve las de los rasgos. Ve hacia dónde se
   * mueve alguien, y lo convierte en un gesto.
   */
  const reacciones = decision.reacciones.length
    ? `\n# Quién reacciona a lo que acaba de hacer\n\n` +
      decision.reacciones
        .map(
          (r) =>
            `- **${nombreDe(entrada, r.personajeId)}**, a ${r.aQue}, desde ${r.desde}: ${HACIA[r.hacia]}.`,
        )
        .join('\n') +
      `\n\nQue se vea en un gesto, sin nombrar la emoción ni explicarla.\n`
    : '';

  const remate = decision.hiloQueAvanza
    ? ''
    : '\nNingún hilo avanza este turno: no remates con un misterio nuevo.';

  /*
   * El propósito de la escena.
   *
   * Es la pieza que arregla los datos que no importan: sin un objetivo
   * delante, el Narrador decora, porque decorar es lo único que puede hacer
   * cuando no sabe para qué sirve el pasaje que escribe.
   */
  const proposito = contexto.ritmo.proposito
    ? `
**Para qué sirve esta escena:** ${contexto.ritmo.proposito}
` +
      `Lo que no apunte ahí, resúmelo o déjalo fuera.`
    : '';

  /*
   * La elipsis.
   *
   * Es lo que el motor no sabía hacer: cada turno era el instante siguiente al
   * anterior, sin excepción, así que la novela solo podía avanzar al paso. Un
   * pasaje que abre después de un salto tiene que cubrir el hueco en dos
   * frases y aterrizar.
   */
  const barrido =
    contexto.ritmo.minutosDelSalto > 0
      ? `
# Este pasaje abre después de un salto

` +
        `Han pasado ${enPalabras(contexto.ritmo.minutosDelSalto)} desde el pasaje anterior` +
        `${contexto.ritmo.etiquetaSalto ? ` (${contexto.ritmo.etiquetaSalto})` : ''}.

` +
        `El pasaje anterior ocurrió en: ${contexto.ritmo.momentoAnterior}. Si algún ` +
        `personaje menciona cuándo pasó algo, usa esa hora y no otra.

` +
        `**Entra barriendo:** una o dos frases que cubran el hueco —qué se le fue ` +
        `al protagonista en ese tiempo, en resumen y sin escenificarlo— y luego ` +
        `aterriza en el momento nuevo.
`
      : '';

  /*
   * La longitud, dicha por turno.
   *
   * Estaba como tabla en el bloque cacheado y el Narrador la desbordaba: 454
   * palabras en una revelación con techo de 350. Una cifra concreta en el
   * mensaje de este pasaje pesa mucho más que una tabla leída mil turnos atrás.
   */
  const [objetivo, techo] = LARGO_POR_COMPAS[decision.compas];

  const llevas = contexto.registro?.llevas
    ? `**Lleva encima:** ${contexto.registro.llevas}. No le inventes nada más en los bolsillos.\n`
    : '';

  const condiciones = contexto.condiciones?.length
    ? `**Cómo estás:** ${contexto.condiciones.join(' ')} Que se note, sin decirlo como un dato.
`
    : '';

  // El resultado de la tirada: ya decidido por el motor, el Narrador solo lo cuenta.
  const resultado = contexto.resultado
    ? `
# Lo que acaba de pasar

${contexto.resultado}

Cuéntalo en el primer párrafo, sin cifras ni tiradas: solo lo que se ve.
`
    : '';

  // Un rumor que el Director quiere que alcance al protagonista en esta escena.
  const alJugador = decision.ecoAlJugador;
  const versionDelRumor = alJugador
    ? entrada.ecos.find((e) => e.id === alJugador.ecoId)?.version
    : undefined;
  const rumor =
    alJugador && versionDelRumor
      ? `\n# Te llega un rumor\n\nEn esta escena, al protagonista le llega por ${alJugador.medio}: «${versionDelRumor}». Escríbelo dentro de la escena, sin anunciarlo.\n`
      : '';

  const turnos = entrada.ultimosTurnos.length
    ? entrada.ultimosTurnos
        .map((t) => (t.entradaJugador ? `> ${t.entradaJugador}\n\n${t.prosa}` : t.prosa))
        .join('\n\n')
    : '(la historia empieza aquí)';

  const texto = `# El protagonista

**${entrada.historia.nombreJugador}** — ${entrada.historia.descripcionJugador}

Escribes en segunda persona dirigiéndote a él. Recuerda: describes lo que
percibe y lo que ocurre, nunca lo que decide.

**Cuándo:** ${contexto.ritmo.momento}
${llevas}${condiciones}
${menores}# Quién está en escena

${fichas}
${entreEllos}
${salen ? `# Quién sale de escena\n\n${salen}\n\nQue su salida se note dentro de la ficción.\n` : ''}
# Historia establecida

Nada de lo que escribas puede contradecir esto:

${hechos}
${hilo}
# Lo que se ha leído hasta ahora

${turnos}

${barrido}
# Lo que acaba de hacer el protagonista

${entrada.entradaJugador || '(la escena arranca)'}
${reacciones}${resultado}
# Intención de esta escena

**Compás:** ${decision.compas} — apunta a unas ${objetivo} palabras, y no pases de ${techo}.
${decision.notaParaNarrador}
${proposito}${remate}
${rumor}
---

Escribe el pasaje. Solo el pasaje: sin título, sin encabezados, sin notas.`;

  return conConocidos(texto, contexto);
}

/**
 * El velado de nombres (F7). Va sobre el mensaje ya montado, y las líneas de
 * presentación se añaden DESPUÉS: si no, el velado borraría el nombre que
 * tiene que decirse.
 */
function conConocidos(texto: string, contexto: ContextoNarrador): string {
  const { nombrables, conocidos } = contexto.conocidos;
  const visibles = nombrables.filter((p) => esVisible(p, conocidos));
  const velado = velarNombres(texto, ocultosDe(nombrables, conocidos), visibles);

  const extra: string[] = [];
  for (const id of contexto.decision.presenta) {
    const p = nombrables.find((n) => n.id === id);
    if (p && !conocidos.has(id)) {
      extra.push(
        `**Presentación en este turno:** ${p.epiteto} se llama ${nombreSinParentesis(p.nombre)}. El nombre se dice dentro de una réplica: lo dice el propio personaje o alguien que le habla. Antes de esa réplica, sigue siendo ${p.epiteto}.`,
      );
    }
  }

  // Los presentes, como los lista el prompt: quien sigue, quien entra y quien sale este turno.
  const { decision } = contexto;
  const presentes = new Set([
    ...decision.enEscena.map((e) => e.personajeId),
    ...decision.entran.map((e) => e.personajeId),
    ...decision.salen.map((e) => e.personajeId),
  ]);
  const presentesConocidos = nombrables.filter(
    (p) => conocidos.has(p.id) && !p.conocidoDesdeElInicio && presentes.has(p.id),
  );
  if (presentesConocidos.length > 0) {
    extra.push(`**Conocido antes como:** ${presentesConocidos.map((p) => `${p.nombre} (${p.epiteto})`).join('; ')}.`);
  }
  return extra.length ? `${velado}\n\n${extra.join('\n')}` : velado;
}

function nombreDe(entrada: EntradaDirector, id: string): string {
  return entrada.elenco.find((p) => p.personajeId === id)?.nombre ?? id;
}

/**
 * Traduce los rasgos a prosa. El Narrador nunca ve los números: ve en quién se
 * ha convertido el personaje y qué le abrió la grieta.
 */
function quienEsAhora(p: Personaje): string {
  const movidos = p.rasgos.filter((r) => r.actual !== r.base || r.estado === 'grieta');
  if (movidos.length === 0) return '';

  const lineas = movidos.map((r) => {
    const direccion = r.actual < r.base ? 'a la baja' : 'al alza';
    const estado =
      r.estado === 'grieta'
        ? `vacila: algo se lo movió ${direccion} y todavía no ha cuajado, así que se contradice`
        : `ha cambiado ${direccion} de forma asentada`;
    return `- Su ${r.nombre} ${estado}.${r.nota ? ` ${r.nota}.` : ''}`;
  });

  return `\n**En quién se ha convertido:**\n${lineas.join('\n')}`;
}

/** Cuánto tiempo ha pasado, dicho como lo diría una persona. */
function enPalabras(minutos: number): string {
  if (minutos < 60) return `${minutos} minutos`;
  const horas = Math.round(minutos / 60);
  if (horas < 36) return `${horas} horas`;
  return `${Math.round(horas / 24)} días`;
}
