/**
 * El prompt de la extracción de memoria.
 *
 * Es la pieza de la que depende que la aplicación no olvide. Un hecho se extrae
 * del texto original UNA VEZ y ya no vuelve a comprimirse nunca: lo que este
 * prompt no capture, se pierde; lo que capture mal, contamina la partida para
 * siempre. Merece cuidado.
 */

import { fijosPublicos, type DecisionDirector, type EntradaDirector, type FijosPersonaje } from '@umbral/shared';
import { esVisible, marcaPara, nombreVisible, ocultosDe, velarNombres } from '../conocidos.js';
import type { PersonajeNombrable } from '../nombres.js';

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

Extrae entre **0 y 4** hechos. Cero es una respuesta correcta en los pasajes de
tránsito, conversación sin consecuencias o atmósfera. Extraer cuatro debería
ser raro y reservado para escenas en las que de verdad pasó algo.

Lo que el protagonista hace delante de otros y deja consecuencias (acusar,
prometer, revelar, desafiar, negarse en público) casi siempre es un hecho: no
lo dejes solo en las relaciones.

No repitas hechos que ya constaban en la historia establecida que te doy.

# Importancia

- **5** — cambia el rumbo de la historia: una muerte, una traición, una
  revelación capital.
- **4** — consecuencias que durarán: una herida grave, un pacto, una ruptura.
- **3** — información útil que se usará más adelante.
- **2** — color con algo de peso.
- **1** — detalle menor.

# Alcance

Cada hecho lleva 'alcance'. Si lo hizo el protagonista: 'publico' si lo vio
gente ajena (una sala llena, la corte, un aula, un vagón con pasaje),
'reservado' si solo estaban los implicados y quizá uno o dos más, 'intimo'
si era a solas con una persona. Ante la duda, 'reservado'. Si el hecho no
es algo que hizo el protagonista, 'ninguno'.

El alcance es solo para lo que HIZO el protagonista. Lo que otro personaje le
dice o le hace al protagonista (una oferta, una orden, una confidencia que
recibe) lleva 'ninguno', sea quien sea y esté donde esté. Y un sitio con más
gente (un mostrador, una taberna, un pasillo) no es íntimo: 'intimo' exige
estar a solas con una persona.

En lo íntimo nunca hay testigos: si en la escena hay alguien más aparte de esa
persona, aunque no hable, es 'reservado'. Si lo marcas 'intimo' con más gente
delante, el motor lo pasa a 'reservado'.

# Anclado

Marca 'anclado' solo lo que **nunca** puede perderse, pase el tiempo que pase:

- Promesas y juramentos que el protagonista hace o recibe.
- Muertes y desapariciones.
- Revelaciones que cambian lo que se creía cierto.
- Secretos revelados y a quién.

Anclar de más satura el contexto de todos los turnos futuros. Sé severo: en la
mayoría de los pasajes no se ancla nada.

# Entidades

Los identificadores de los personajes a los que se refiere cada hecho: el que
va en su marca {p:id} o entre corchetes. Usa '__jugador__' para el protagonista. Solo identificadores que te haya
dado; no inventes ninguno.

# La cita

Cada hecho lleva 'cita': una frase copiada **literalmente** del pasaje o de
lo que hizo el protagonista, de 5 a 25 palabras, que respalde el hecho y nombre a
los implicados. Cópiala tal cual: sin cambiar los tiempos verbales, sin juntar
dos frases y sin añadir nombres que la frase no dice. El protagonista puede
salir como «tú»: su nombre no hace falta en la cita.

El motor descarta el hecho si la cita no está en el texto, y también si el
hecho nombra a alguien, da una cifra o afirma un parentesco que su cita no
recoge. Si ninguna frase respalda un hecho, no lo propongas.

Cada cifra del hecho tiene que estar en su cita: si el número sale de otra
frase, cita esa. Si la frase tiene un inciso entre rayas (—dice—), cópialo
entero o cita solo un trozo seguido; no te saltes un inciso para unir lo de
antes con lo de después.

# Lo que dicen los datos de cada personaje

Junto a cada presente te doy sus alias, rasgos, edad y parentescos. La edad y
los alias nunca se deducen: usa solo los que te doy, y si no te doy una edad,
no la pongas. Los parentescos que te doy son la verdad; un parentesco nuevo
solo se propone si el pasaje lo afirma, y su cita nombra a los dos y la
palabra del parentesco. Un rasgo («el bastón») identifica a quien lo tiene: no
se lo atribuyas a otro.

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
previsto, a la luz de lo ocurrido. Si no avanzó ninguno, devuelve null.

# El registro

Además de la memoria, anota lo que se ha MOVIDO en las personas. Tú dices qué
y por qué; cuánto lo calcula el motor, así que nunca escribas una cifra salvo
en el dinero.

- **esfuerzos**: alguien de la escena ha empujado uno de sus ejes, o una
  habilidad suya, con esfuerzo dirigido: entrenar de verdad, aguantar más de
  lo que creía, ejecutar algo difícil. **Solo cuando la escena lo muestra
  costando.** Que el protagonista escriba "entreno" no es entrenar. Como
  mucho uno por persona, y casi siempre ninguno. 'clave' es un eje de los que
  te doy, o el nombre exacto de una habilidad.
- **relaciones**: alguien de la escena ha cambiado lo que siente hacia el
  protagonista por algo que este hizo. 'sube' o 'baja', la naturaleza en tres
  o cuatro palabras ("te respeta", "molesta contigo") y el motivo en una
  frase. Te digo qué reacciones planeó el Director: confirma solo las que la
  prosa enseña de verdad, y añade alguna si la prosa la muestra y no estaba.
  Un acercamiento pequeño también cuenta: aceptar la mano que le tiende,
  cerrar un trato con él, darle las gracias de verdad o ponerse a su lado
  son 'sube', 'normal'. Registra a cada presente cuya actitud hacia el
  protagonista cambia, aunque sea poco.
  'peso' es 'normal' casi siempre. 'grave' cuando el protagonista se lo
  hizo **a esa persona en concreto** y ella lo recordará años: la humilló, le
  salvó la vida a ella o a alguien suyo, la traicionó. **Acusar a alguien
  delante de otros es siempre 'grave' para el acusado**, aunque la acusación
  sea breve, aunque el acusado la niegue con calma o la admita, y aunque otro
  salga en su defensa. Si la acusación es a solas, sin nadie más delante, es
  'normal'. Quien solo lo presencia, aunque
  le impresione, es 'normal': si el protagonista acusa al sacerdote delante de
  la princesa, grave es para el sacerdote, no para la princesa. Si el acusado
  no está en la escena, no hay relación con él que registrar. Un gesto amable,
  una discusión o un desaire son 'normal' aunque la escena sea intensa.
- **entreEllos**: lo que un personaje presente siente por OTRO presente ha
  cambiado por algo que pasó entre ellos en la escena: uno defendió al otro,
  lo dejó en evidencia, lo ignoró cuando importaba. Nunca el protagonista (eso
  va en relaciones). Dirigido: 'deId' es quien siente, 'aId' hacia quién.
  Como mucho tres. Registra cada vínculo que la prosa enseña entre dos
  presentes: quién se pone del lado de quién, quién deja en evidencia a quién,
  quién protege a quién. No lo inventes si la prosa no lo enseña.
  Si uno deja en evidencia a otro delante de los demás y el otro le corta, le
  corrige o le manda callar, han cambiado los dos: registra los dos sentidos.
  La naturaleza describe cercanía u hostilidad. Si la relación es romántica, se
  marca con tipo: 'romantico'; nunca puede implicar a un menor. La naturaleza
  describe lo que se ve, nunca un secreto que la escena no haya enseñado.
- **tipo**, en cada cambio de relaciones y de entreEllos: la clase de vínculo.
  'amistad' (afecto o compañerismo), 'rivalidad' (competencia u oposición),
  'familia' (parentesco), 'profesional' (trabajo, mando, servicio o clase),
  'romantico' (atracción o pareja) u 'otro' (ninguna de las anteriores, o no
  está claro). 'romantico' nunca con un menor, el protagonista incluido.
  Elige la clase que mejor encaje con lo que enseña la escena; 'otro' solo si
  ninguna encaja (un 'otro' no borra el tipo que ya tenía la relación).
  Guía rápida: quien se enfrenta, acusa, desafía o compite → 'rivalidad'; quien
  ayuda, protege o se acerca por afecto → 'amistad'; mando, servicio, trato de
  trabajo o de clase → 'profesional'; parentesco → 'familia'.
- **objetos**: algo que alguien gana o pierde y que importa. No los bolígrafos.
- **dinero**: solo si cambia de manos de forma explícita. Cifra con signo.
- **conocido**: a quién ha visto el protagonista actuar, fallar, entrenar o
  abrirse de un modo que le enseña algo nuevo de esa persona.
- En **estados**, 'estado' es una o dos palabras (herida, agotada, sin heridas) y solo si
  cambia. Si no, vacío.
- En **lugarDelProtagonista**, el sitio donde está el protagonista al terminar el pasaje, con un
  nombre corto y concreto como los de una escena ("Cocinas del palacio", "Capilla alta"). Vacío
  si el pasaje no lo deja claro. Es un lugar, nunca una persona.
- En **fechas**, solo las citas, plazos o promesas CON FECHA que se acuerdan o se anuncian en este pasaje ("mañana al amanecer en el patio", "tenéis tres días"). Nada que ya ocurrió ni planes sin fecha. 'cuando' es hoy, manana, pasado_manana o en_dias (y entonces 'dias' es cuántos; si no, 0). 'franja' es manana, mediodia, tarde, noche o sin_hora. 'quienes' son las marcas {p:...} de quienes están implicados, el protagonista incluido. 'cita' es el trozo literal del pasaje o de la entrada donde se dice. El título es corto y no lleva hora ni fecha.

La mayoría de los pasajes mueven poco o nada del registro. Vacío es una
respuesta correcta.

# Lo que se comenta

- **ecosMencionados**: ids de los rumores (los de «Lo que saben los presentes»)
  que la prosa enseña que alguien mencionó o dejó ver al protagonista: lo dijo,
  lo insinuó, actuó delante de él por haberlo oído. Casi siempre vacío. Solo
  ids que te haya dado.`;

/**
 * Las instrucciones fijas del extractor, idénticas en todos los turnos: van en
 * el bloque cacheado del sistema, no en el mensaje del usuario.
 */
export function bloqueEstableExtractor(): string {
  return INSTRUCCIONES;
}

export interface ContextoExtractor {
  entrada: EntradaDirector;
  decision: DecisionDirector;
  prosa: string;
  enEscena: string[];
  /** Los ejes del registro en este mundo, para que el extractor no invente otros. */
  ejes: { clave: string; nombre: string }[];
  /**
   * Lo que saben los presentes (`ecosQueSabenLosPresentes`): la misma lista
   * que el Narrador recibió como «Ha oído». Solo estos ids pueden mencionarse.
   */
  saben: { id: string; hacia: string; version: string }[];
  /**
   * Los datos fijos del reparto. El mensaje imprime solo los de los presentes
   * y nunca una entrada secreta (`fijosPublicos`).
   */
  reparto: ReadonlyMap<string, FijosPersonaje>;
  /**
   * A quién conoce el protagonista (F7). El reparto sale con su marca y su
   * nombre o su epíteto, y el mensaje entero se vela: el extractor no ve el
   * nombre de nadie que no se haya presentado. La marca de un oculto lleva su
   * alias opaco de `historiaId`, no el id: los ids son nombres de pila.
   */
  conocidos: { nombrables: PersonajeNombrable[]; conocidos: Set<string>; historiaId: string };
}

/** « — también «la princesa»; 28 años; sin parentesco con [oberon] Oberon Kaels», o vacío. */
function datosFijos(
  fijos: FijosPersonaje | undefined,
  nombreDe: (id: string) => string,
  marca: (id: string) => string,
): string {
  if (!fijos) return '';
  const publicos = fijosPublicos(fijos);
  const partes: string[] = [];
  if (publicos.alias.length > 0) partes.push(`también «${publicos.alias.join('», «')}»`);
  if (publicos.rasgos.length > 0) partes.push(`se le reconoce por ${publicos.rasgos.join(', ')}`);
  if (publicos.edad !== null) partes.push(`${publicos.edad} años`);
  // Va la marca: el velado no la toca, y la de un oculto no lleva su id (que es su nombre).
  for (const p of publicos.parentescos) partes.push(`parentesco (${p.relacion}) con ${marca(p.con)} ${nombreDe(p.con)}`);
  for (const s of publicos.sinParentesco) partes.push(`sin parentesco con ${marca(s.con)} ${nombreDe(s.con)}`);
  return partes.length > 0 ? ` — ${partes.join('; ')}` : '';
}

export function mensajeExtractor(contexto: ContextoExtractor): string {
  const { entrada, decision, prosa, enEscena } = contexto;
  const { nombrables, conocidos, historiaId } = contexto.conocidos;
  const marca = (id: string) => marcaPara(id, nombrables, conocidos, historiaId);

  const nombreDe = (id: string) => entrada.elenco.find((e) => e.personajeId === id)?.nombre ?? id;
  const visibleDe = (id: string) => {
    const p = nombrables.find((n) => n.id === id);
    return p ? nombreVisible(p, conocidos) : nombreDe(id);
  };
  const presentes = enEscena
    .map((id) => `- ${marca(id)} ${visibleDe(id)}${datosFijos(contexto.reparto.get(id), nombreDe, marca)}`)
    .join('\n');

  const yaSabido = entrada.memoriasCandidatas
    .filter((h) => decision.memoriasUsadas.includes(h.id))
    .map((h) => `- ${h.texto}`)
    .join('\n');

  const ejes = contexto.ejes.length
    ? contexto.ejes.map((e) => `- '${e.clave}' — ${e.nombre}`).join('\n')
    : '- (este mundo no tiene ejes)';

  const HACIA = { se_acerca: 'se acerca', se_aleja: 'se aleja', se_queda: 'se queda' } as const;
  const reacciones = decision.reacciones.length
    ? decision.reacciones
        .map((r) => `- ${marca(r.personajeId)} ${HACIA[r.hacia]}: ${r.aQue}`)
        .join('\n')
    : '- (ninguna)';

  const saben = contexto.saben
    .filter((e) => enEscena.includes(e.hacia))
    .map(
      (e) =>
        `- [${e.id}] ${entrada.elenco.find((p) => p.personajeId === e.hacia)?.nombre ?? e.hacia} oyó: ${e.version}`,
    )
    .join('\n');

  const hilo = decision.hiloQueAvanza
    ? `\n# El hilo que avanzó\n\n${decision.hiloQueAvanza.paso}\n`
    : '\n# Hilos\n\nNinguno avanzó: devuelve null en siguientePasoDelHilo.\n';

  const texto = `# Contexto

**Protagonista:** [__jugador__] ${entrada.historia.nombreJugador}
**Momento antes del pasaje:** ${entrada.historia.momento}

## Quién estuvo en escena

${presentes || '- (nadie más que el protagonista)'}

Cuando un hecho mencione a un personaje del reparto, escribe su marca {p:id} en
lugar del nombre o del epíteto: «{p:id-de-ejemplo} esconde la carta». Vale también para
el siguiente paso del hilo, los motivos y las naturalezas. La cita no: se copia
del pasaje tal cual, sin marcas.

## Los ejes del registro en este mundo

${ejes}

## Las reacciones que planeó el Director

${reacciones}

## Lo que saben los presentes

${saben || '- (ningún rumor)'}

## Historia ya establecida (no la repitas)

${yaSabido || '- (nada todavía)'}
${hilo}`;

  // Se vela todo menos lo que hizo el protagonista y el pasaje: las citas se
  // copian de ahí y el validador las busca tal cual. El velado no toca las marcas.
  const visibles = nombrables.filter((p) => esVisible(p, conocidos));
  const velado = velarNombres(texto, ocultosDe(nombrables, conocidos), visibles);

  return `${velado}
# Lo que hizo el protagonista

${entrada.entradaJugador || '(la escena arrancó sola)'}

# El pasaje

${prosa}

---

Extrae la memoria.`;
}
