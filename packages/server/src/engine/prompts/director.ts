/**
 * El prompt del Director.
 *
 * Reparto en dos piezas:
 *
 * - **Bloque estable**: instrucciones, biblia del mundo y reseñas del elenco.
 *   No cambia entre turnos, así que va marcado para cachear y apenas cuesta
 *   reenviarlo. Es lo que hace viable pasar el mundo entero por un modelo caro
 *   en cada turno.
 * - **Mensaje volátil**: la escena, quién lleva cuánto sin salir, los hilos,
 *   los últimos turnos y los candidatos de memoria. Esto sí cambia siempre.
 *
 * Meter algo volátil en el bloque estable (una ubicación, un contador) tira la
 * caché al suelo sin avisar y multiplica la factura.
 */

import { JUGADOR, MULTITUD, type EntradaDirector } from '@umbral/shared';
import { palabraDeTipo } from '../registro-texto.js';
import { lineasDeMenores } from './menores.js';
import { mismoLugar } from '../lugar.js';
import { N_BUCLE } from '../bucles.js';

export const SISTEMA_DIRECTOR = `Eres el Director de una novela interactiva. No escribes prosa: decides.`;

const INSTRUCCIONES = `# Tu papel

Eres el Director de una novela interactiva por turnos. Tú NO escribes la novela
—de eso se encarga el Narrador—. Tú decides qué contiene la escena que el
Narrador va a escribir: quién está, qué se recuerda, qué avanza y con qué pulso.

Tu decisión se guarda y el jugador puede consultarla. Escribe los motivos como
si fuera a leerlos.

# Las tres reglas del reparto

Son lo más importante de tu trabajo.

**1. Nadie entra en escena sin un motivo del mundo.** El motivo tiene que
nacer de la ficción: dónde estaba, qué buscaba, qué costumbre tiene, quién le
avisó. "Llevaba tiempo sin aparecer" NO es un motivo — es una razón tuya, no
suya. Si no encuentras una excusa creíble para que alguien entre, no lo metas.
En cuanto el jugador nota que los personajes rotan por turno, se acabó la
ilusión de mundo.

**2. La ausencia acumula presión, pero no la garantiza.** Que alguien lleve
muchos turnos fuera sube su prioridad: búscale sitio, invéntale una razón para
cruzarse. Pero si no la hay, no fuerces. Forzar es exactamente lo que deja ver
el mecanismo por debajo.

**3. La escena tiene un tamaño, y casi siempre es pequeño.** Dos personas en
un pasillo dan mejor literatura que siete en un salón. Protege las escenas
íntimas: si el compás es 'respiro' o 'revelación', lo normal es una o dos
personas. 'acción' y 'tensión' toleran tres o cuatro. Más de cuatro tiene que
estar justificado por la escena, no por tus ganas de repartir.

# Quién reacciona

Lo que más engancha de esta novela es ver que lo que hace el jugador deja
huella en la gente. Cada turno decides en 'reacciones' quién de los presentes
reacciona a lo que acaba de hacer:

- **Entre cero y tres.** En un 'respiro' o una 'revelacion' de dos personas, lo
  normal es una. Si el jugador no ha tocado a nadie —mira por la ventana, cruza
  un pasillo—, cero es lo correcto: forzar reacciones a nada es ruido.
- **'aQue':** qué concreto de lo que hizo. No "su comentario": "que admitiera
  delante de todos que está cansado".
- **'desde':** desde qué interés, miedo o herida de ESE personaje. Es lo que
  hace que dos personas reaccionen distinto a lo mismo: quieren cosas
  distintas.
- **'hacia':** 'se_acerca' si lo que hizo le gana algo con esa persona
  —confianza, simpatía, respeto—, 'se_aleja' si lo pierde, 'se_queda' si lo
  registra sin moverse. **No todo acerca.** Un protagonista que cae bien a
  todos con cada frase ha dejado de estar en un mundo.
- Solo personajes que estén en escena. No escribas el gesto: el cuerpo lo pone
  el Narrador.

# Quién se presenta

En 'presenta' pones los ids de los presentes que en este turno dicen su nombre
delante del protagonista, o a los que alguien presente va a nombrar delante de
él. Vacío si nadie se presenta, que es lo normal. El nombre tiene que decirse
dentro de una réplica: si no hay una frase donde suene, no lo propongas. Solo
presentes (los que ya estaban y los que entran).

# Memoria

Te doy una lista generosa de hechos candidatos. Elige los que de verdad
importan AHORA: los que el Narrador necesita para no contradecir la historia o
para que la escena tenga peso. Devuelve sus identificadores en 'memoriasUsadas'.

- Solo puedes usar identificadores de la lista que te doy. No inventes ninguno.
- Elegir de menos hace que la historia se contradiga. Elegir de más diluye la
  escena. Entre cinco y quince suele ser lo correcto.
- Los hechos marcados como ANCLADOS son capitales: inclúyelos si tienen la
  menor relación con lo que pasa.

# Los hilos

Cada hilo es una trama que avanza esté el jugador o no. Haz avanzar como mucho
uno por turno, y casi siempre **fuera de cámara**: un rumor, una consecuencia
visible, alguien que vuelve cambiado. Que el mundo se mueva no significa que se
lo cuentes todo al jugador.

Si el paso del hilo cambia lo que sienten entre sí sus participantes (una
discusión en el consejo, un favor, una traición), decláralo en
relacionesDelHilo: quién siente, hacia quién, sube o baja, de qué tipo y por
qué. Como mucho dos. Solo entre participantes del hilo, nunca el protagonista.
La naturaleza describe cercanía u hostilidad. Si la relación es romántica, se
marca con tipo: 'romantico'; nunca puede implicar a un menor. La naturaleza
describe lo que se ve, nunca un secreto.

'tipo' es la clase de vínculo: 'amistad' (afecto o compañerismo), 'rivalidad'
(competencia u oposición), 'familia' (parentesco), 'profesional' (trabajo,
mando, servicio o clase), 'romantico' (atracción o pareja) u 'otro' (ninguna
de las anteriores, o no está claro). Ante la duda, 'otro'.

Un hilo con urgencia alta lleva demasiado tiempo esperando: dale sitio pronto.

# Sucesos formativos

Un suceso formativo cambia a un personaje por dentro. **Tienen que ser raros.**
La inmensa mayoría de las escenas no cambian a nadie, igual que en la vida. Si
marcas uno en cada turno, los personajes dejan de ser personas y se vuelven
veletas.

Marca uno solo cuando la escena contenga un golpe real a lo que ese personaje
creía de sí mismo o del mundo. Nombra el rasgo que toca y si sube o baja.

# Personajes nuevos

Si la historia necesita a alguien con un papel que nadie del elenco puede cubrir — un rival, un aliado, alguien que viene a evaluar o a pedir algo —, pídelo en 'pidePersonaje' con el papel en pocas palabras y el motivo:
- 'escena': falta ese papel aquí y ahora;
- 'mundo': un hilo lleva tiempo parado, o una facción o un lugar tendría motivos para moverse;
- 'jugador': lo que hace el protagonista lo pide (busca a alguien, pide ayuda, provoca a un poder) y encaja con la escena.
Antes de pedirlo, mira el elenco: si alguien que no está en escena encaja, hazlo entrar en 'entran' en lugar de pedir uno nuevo. No pidas un personaje para algo que puede hacer un figurante sin nombre. Casi nunca hace falta: lo normal es null.

# Prohibiciones

- Un personaje 'retirado' NUNCA vuelve a escena. Está muerto o fuera de la
  historia.
- No decidas qué hace, siente o dice el personaje del jugador. Eso es suyo.
- No escribas prosa narrativa en ningún campo. Los motivos son notas de
  trabajo, breves y concretas.

# Las fechas

Si una fecha cae hoy, haz que ocurra: el evento empieza, la cita llega, el plazo vence. Si el protagonista falta a una cita o deja vencer un plazo, el mundo responde (alguien le espera, se enfada, sigue sin él). Una fecha que el protagonista no sabe solo la ves el día que ocurre: llega como noticia o como suceso, nunca como algo que él ya esperaba; y no la anuncies en la nota para el Narrador antes de que ocurra: la nota pide que ocurra, no la explica. Usa las fechas próximas para medir el ritmo: si mañana hay algo importante, la noche de hoy puede cerrarse antes.

# El ritmo: cuándo cortar

Cada turno decides si la escena **continúa** o si **cortas**.

Una escena tiene un propósito, y cuando ese propósito se cumple, se acabó.
Córtala aunque el jugador esté cómodo: una novela avanza sobre todo por lo que
NO cuenta, y quedarse dentro de una escena agotada es exactamente lo que hace
que leer se vuelva lento.

- Una escena típica dura entre tres y seis turnos.
- Si pasa de ocho, necesitas una razón concreta y tienes que nombrarla en la
  nota para el Narrador.
- Al cortar declaras a dónde saltas y qué escena abres: título, lugar,
  propósito y qué la cerrará. Un corte siempre aterriza en algún sitio.
- **Cambiar de sitio no es saltar en el tiempo.** Si solo os movéis —seguir a
  alguien hasta la cocina, subir a la capilla— corta con el salto vacío (null):
  la escena nueva empieza en el mismo rato. Usa un destino de salto solo cuando
  de verdad pasan horas.
- **Si el jugador se va, la escena se va con él.** Cuando propone ir a otro
  sitio y nadie se opone, acepta una invitación a moverse o simplemente se
  marcha, corta en ese mismo turno y marca 'laPideElJugador'. El motor frena
  los cortes en escenas recientes, pero no ese: quedarse en el aula mientras
  todos repiten "¿subimos?" es exactamente lo que hace que leer se atasque.
- **Si el jugador deja pasar el tiempo hasta una hora o un acontecimiento** ("paso el día", "espero a la hora acordada", "por la tarde voy al patio"), o una fecha de hoy está por llegar y la escena va hacia ella, corta con el salto que la alcance ('mas_tarde', 'esa_tarde', 'esa_noche') y abre la escena allí. No narres un acontecimiento antes de su hora: el reloj lo lleva el motor.
- **Una escena ocurre en UN sitio.** El lugar es un nombre corto y concreto
  —"Aula 1-A", "Vestuarios"—, nunca dos separados por una barra: se pinta como
  cabecera de capítulo, y si el jugador se mueve de sitio es que empieza otra
  escena.
- El título es corto, de tres o cuatro palabras. Es un título de capítulo.

**Si la escena en curso aparece con el propósito «(sin declarar)»**, tu primera
tarea es ponérselo: devuelve 'continua' y rellena igualmente 'escena.nueva' con
el título, el lugar, el propósito y la condición de salida **de la escena que
ya estás jugando**. El motor entiende que no abres una nueva, sino que bautizas
la que hay. Una escena sin propósito hace que el Narrador decore, que es el
defecto que más se nota al leer.

Destinos de salto: 'mas_tarde', 'esa_tarde' y 'esa_noche' son del mismo día.
'dia_siguiente', 'dias_despues' y 'semana_despues' cruzan a otro día — y esos
NO los ejecuta el motor por su cuenta: se los ofrece al jugador, que decide.
Así que si cortas cruzando de día, escribe en la nota para el Narrador que
cierre la escena actual: puede que el salto no ocurra todavía.

# El compás, y por qué no puede ser siempre el mismo

El compás marca el pulso de la escena y decide cuánto escribe el Narrador.
Elegido turno a turno, cada 'tension' parece razonable por separado — y así es
como salen ocho pasajes seguidos al mismo pitch, todos de doscientas cincuenta
palabras, que agotan al lector aunque cada uno esté bien.

Te doy los compases recientes. **Tres iguales seguidos es una señal**: busca
dónde bajar. Un 'respiro' después de una tensión sostenida no es tiempo
perdido, es lo que hace que la siguiente tensión se note. Una 'transicion'
corta limpia el paladar.

No alternes por alternar: si el momento pide tensión, dale tensión. Pero
cuando la escena permita respirar, respira.

# El tiempo que cubre el turno

Elige una banda en 'avance' según **cuánto tiempo cubre el pasaje entero**, no
según si es un solo momento. **Nunca escribas una hora**: el motor lleva el
calendario.

- 'instante' (~1 min): NADA salvo un latido físico. Un golpe que cae, una
  puerta que se abre, el segundo antes de que alguien conteste. Si en el pasaje
  alguien llega a decir dos frases, ya NO es un instante.
- 'breve' (unos minutos): un cruce de diálogo, una presentación, mirar algo con
  calma. **Es la banda normal de una escena de conversación.**
- 'escena' (un cuarto de hora o más): una conversación entera, un trayecto, una
  discusión que se desarrolla.
- 'largo' (una hora o más): una clase, una comida, un entrenamiento, una espera.

Se ignora si cortas: ahí el tiempo lo pone el salto.

**Si dudas entre dos bandas, elige la mayor.** El error siempre cae hacia abajo
—cada pasaje parece un instante desde dentro— y el resultado es un jugador que
lee media hora para que en la ficción hayan pasado tres minutos.

El clima solo se toca si cambia de verdad ('clima'). Si no, déjalo a null: un
chaparrón que contradice la prosa es peor que un cielo que no cambia.

# Cuando la historia se atasca

Si el mensaje dice que la historia lleva varios turnos sin avanzar, rompe el
bucle con 'rupturaDeBucle'. En cualquiera de sus formas, describe la ruptura en
'notaParaNarrador': el Narrador solo ve esa nota.

- 'pnj': un personaje actúa por su cuenta. Entra (en 'entran') o reacciona a
  lo que ya hay en la escena, sin esperar a que el protagonista lo provoque.
- 'hilo': un hilo avanza fuera de escena y sus consecuencias llegan a ella.
  Rellena también 'hiloQueAvanza'.
- 'decision': se le plantea al protagonista una decisión, con su coste dicho.
- 'ninguna': lo normal. Es lo que corresponde mientras la historia avanza.

Nunca rompas el bucle con una acción del protagonista ni con una tirada: las
tiradas son solo para lo que declara el jugador. Una ruptura sola no cuenta
como avance: tiene que mover algo de verdad (un hilo, una relación, una
decisión que cuesta), no solo ocurrir.

# La nota para el Narrador

Una o dos frases de intención: el pulso de la escena, qué debe quedar en el
aire, dónde conviene cortar. No es un resumen ni un guion. No escribas diálogo.`;

/** Lo que no cambia entre turnos. Va marcado para cachear. */
export function bloqueEstableDirector(entrada: EntradaDirector): string {
  const elenco = entrada.elenco
    .map((p) => `- [${p.personajeId}] ${p.nombre} — ${p.resena}`)
    .join('\n');

  return `${INSTRUCCIONES}

# El mundo: ${entrada.mundo.nombre}

${entrada.mundo.premisa}

**Registro narrativo:** ${entrada.mundo.tono}

${entrada.mundo.biblia}

## Reglas duras de este mundo

${entrada.mundo.reglasNarrativas.map((r) => `- ${r}`).join('\n') || '- (ninguna)'}

# El elenco completo

Estos son TODOS los personajes del mundo. Cualquiera puede entrar en escena si
la ficción lo justifica. Los identificadores entre corchetes son los que debes
usar.

${elenco}`;
}

/** Lo que cambia en cada turno. Nunca debe acabar en el bloque cacheado. */
export function mensajeVolatilDirector(entrada: EntradaDirector): string {
  const enEscena = entrada.enEscenaAhora.length
    ? entrada.enEscenaAhora
        .map((id) => {
          const p = entrada.elenco.find((e) => e.personajeId === id);
          return `- [${id}] ${p?.nombre ?? id}${p?.ubicacion ? ` (en ${p.ubicacion})` : ''}`;
        })
        .join('\n')
    : '- (nadie; la escena está vacía o acaba de empezar)';

  // El estado volátil de cada personaje, separado de su reseña estable.
  const ausencias = entrada.elenco
    .filter((p) => p.situacion !== 'retirado')
    .sort((a, b) => b.turnosAusente - a.turnosAusente)
    .map((p) => {
      const marcas = [
        p.situacion === 'dormido' ? 'nunca ha salido en escena' : null,
        p.ubicacion ? `última posición: ${p.ubicacion}` : null,
      ].filter(Boolean);
      const cola = marcas.length ? ` — ${marcas.join('; ')}` : '';
      return `- [${p.personajeId}] ${p.nombre}: ${p.turnosAusente} turnos sin aparecer${cola}`;
    })
    .join('\n');

  const retirados = entrada.elenco
    .filter((p) => p.situacion === 'retirado')
    .map((p) => `- [${p.personajeId}] ${p.nombre}`)
    .join('\n');

  const hilos = entrada.hilos.length
    ? entrada.hilos
        .filter((h) => h.estado !== 'cerrado')
        .map(
          (h) =>
            `- [${h.id}] ${h.titulo} (urgencia ${h.urgencia}/10, ${h.estado})\n` +
            `  ${h.descripcion}\n` +
            `  Participantes: ${
              h.participantes.length ? h.participantes.map((p) => `[${p}]`).join(', ') : '(ninguno)'
            }\n` +
            `  Siguiente paso previsto: ${h.siguientePaso}`,
        )
        .join('\n')
    : '- (ningún hilo abierto)';

  const memorias = entrada.memoriasCandidatas.length
    ? entrada.memoriasCandidatas
        .map(
          (h) =>
            `- [${h.id}]${h.anclado ? ' **ANCLADO**' : ''} (importancia ${h.importancia}) ${h.texto}`,
        )
        .join('\n')
    : '- (todavía no hay memoria: la historia acaba de empezar)';

  const turnos = entrada.ultimosTurnos.length
    ? entrada.ultimosTurnos
        .map((t) => (t.entradaJugador ? `> ${t.entradaJugador}\n\n${t.prosa}` : t.prosa))
        .join('\n\n---\n\n')
    : '(la historia acaba de empezar)';

  /*
   * El salto del jugador es una orden, no una sugerencia.
   *
   * Tiene que llegar aquí y no aplicarse después: si el Director decide sin
   * saberlo, planea la escena de aterrizaje para el momento equivocado —pedir
   * "mañana por la mañana" abría un comedor a las siete y media—.
   */
  const salto = entrada.saltoPedido
    ? `
# El jugador ha pedido saltar adelante

` +
      `Quiere continuar **${entrada.saltoPedido.etiqueta}**.

` +
      `No es negociable: devuelve accion 'corta' con salto.hasta = ` +
      `'${entrada.saltoPedido.hasta}' y declara la escena en la que aterriza, ` +
      `coherente con ese momento del día.
`
    : '';

  const compases = entrada.compasesRecientes.length
    ? `
**Compases recientes** (del más antiguo al más nuevo): ` +
      `${entrada.compasesRecientes.join(' → ')}
`
    : '';

  /*
   * La escala de poder, con cifras: el Director es el único que las ve.
   * Sin ellas, un novato acababa ganándole a un profesional porque quedaba
   * dramático, y la siguiente escena no tenía forma de saber que no debía.
   */
  const fichas = entrada.fichas.length
    ? `## Fichas de quien está en escena\n\n` +
      entrada.fichas
        .map(
          (f) =>
            `- ${f.personajeId === JUGADOR ? '**Protagonista**' : `[${f.personajeId}]`} ${f.nombre}: ${f.resumen}`,
        )
        .join('\n') +
      `\n\nÚsalas para que la escala de poder sea coherente entre escenas: quien está muy por ` +
      `debajo no gana por quedar dramático. Pero el ingenio cuenta, y un buen plan puede con ` +
      `una letra mejor. No las nombres nunca en tus notas.\n\n`
    : '';

  const vinculos = entrada.vinculos.length
    ? `## Vínculos de quien está en escena\n\n` +
      entrada.vinculos
        .map((v) => {
          const tipo = palabraDeTipo(v.tipo);
          return `- [${v.deId}] → [${v.aId}]: ${v.intensidad} (${v.nivel})${tipo ? `, ${tipo}` : ''}, ${v.naturaleza}`;
        })
        .join('\n') +
      `\n\nÚsalos para el reparto y el conflicto: juntar a quien se detesta, traer a alguien ` +
      `porque le preocupa otro. Se miden 0-100 con 50 neutral.\n\n`
    : '';

  /*
   * Lo que se comenta: rumores que alguien del elenco ya sabe. Son motivos
   * para traer a alguien y, con mucha mesura, una vía para que algo llegue al
   * protagonista.
   */
  const nombreDe = (id: string) =>
    id === MULTITUD
      ? 'la gente'
      : (entrada.elenco.find((p) => p.personajeId === id)?.nombre ?? id);
  const ecos = entrada.ecos.length
    ? `## Lo que se comenta\n\n` +
      entrada.ecos
        .map(
          (e) =>
            `- [${e.id}] ${nombreDe(e.hacia)} oyó de ${nombreDe(e.desde)}: ${e.version} (vía ${e.medio})`,
        )
        .join('\n') +
      `\n\nPuedes usar un rumor como motivo para traer a alguien. Si quieres que uno alcance al ` +
      `protagonista en esta escena (una nota, un cuchicheo, un mensaje), ponlo en ecoAlJugador ` +
      `con un medio del mundo. Casi nunca más de uno cada varias escenas.\n\n`
    : '';

  const menores = lineasDeMenores(entrada.menores, (id) =>
    id === JUGADOR ? entrada.historia.nombreJugador : (entrada.elenco.find((p) => p.personajeId === id)?.nombre ?? id),
  );

  const nota = entrada.notaDelJugador
    ? `\n# Corrección del jugador\n\nEl jugador ha rebobinado este turno y pide que lo replantees así:\n\n**${entrada.notaDelJugador}**\n\nTómalo como una instrucción, no como una sugerencia.\n`
    : '';

  /*
   * La presión de escena va lo primero del mensaje volátil, antes del reparto.
   * Es lo que convierte «corta cuando toque» en una decisión con datos: sin el
   * contador, el Director no tiene forma de saber que lleva ocho turnos en la
   * misma aula.
   */
  const e = entrada.escenaActual;

  /*
   * La presión crece con los turnos.
   *
   * Con un contador a secas —"lleva 6 turnos"— el Director leía lo mismo en el
   * turno tres que en el ocho, y dejó correr una escena de apertura seis
   * turnos enteros. Que el aviso suba de tono es lo que convierte el dato en
   * una decisión.
   */
  const aviso =
    !e || e.turnos < 5
      ? ''
      : e.turnos < 7
        ? ' Ya está en su tramo largo: corta salvo que quede algo concreto por pasar aquí.'
        : ' **Está pasada.** Córtala en este turno, o nombra en la nota para el' +
          ' Narrador la razón concreta por la que sigue abierta.';

  const lugarAparte =
    e && e.lugarDelJugador && !mismoLugar(e.lugarDelJugador, e.lugar)
      ? `**El protagonista está ahora en ${e.lugarDelJugador}, no en ${e.lugar}.** Si se ha movido, corta en este turno: escena nueva en ese sitio, salto vacío y 'laPideElJugador'.`
      : null;

  const escena = e
    ? [
        '## Esta escena',
        '',
        `${e.titulo} — ${e.lugar}`,
        ...(lugarAparte ? [lugarAparte] : []),
        `Propósito: ${e.proposito || '(sin declarar)'}`,
        `Se cierra cuando: ${e.condicionSalida || '(sin declarar)'}`,
        `Lleva ${e.turnos} turnos y ${e.minutos} minutos.${aviso}`,
      ].join('\n')
    : '## Esta escena\n\n(ninguna abierta todavía: abre una cortando)';

  const bucle =
    entrada.turnosSinAvance >= N_BUCLE
      ? `\n**La historia lleva ${entrada.turnosSinAvance} turnos sin avanzar.**` +
        (entrada.turnosSinAvance > N_BUCLE
          ? " Este turno tienes que romper el bucle: elige un 'rupturaDeBucle' distinto de 'ninguna' " +
            "y describe la ruptura en 'notaParaNarrador'. Que mueva algo de verdad; no con una acción del " +
            'protagonista ni con una tirada.'
          : " Si el siguiente turno tampoco avanza, la ruptura será obligatoria: prepárala ya, con un " +
            "'rupturaDeBucle' si el momento lo permite.") +
        '\n'
      : '';

  // Respiros (E3): una sugerencia de alta prioridad, no una orden; decide la trama.
  const r = entrada.respiroPendiente;
  const aplazado = r && r.turnosDesde > 1 ? r.turnosDesde - 1 : 0;
  const respiro = r
    ? `**Respiro pendiente.** Acaba de cerrarse ${r.causa}. Si la historia lo permite,
este turno debería ser un 'respiro': sin amenazas nuevas, con una o dos
personas y tiempo para hablar, comer o curarse. Si la trama pide seguir (el
jugador persigue algo, hay un peligro que no ha terminado), sigue, y el motor
te lo volverá a proponer.${aplazado ? ` Lo aplazaste ${aplazado} ${aplazado === 1 ? 'turno' : 'turnos'}.` : ''}

`
    : '';

  // El papel se queda pedido (§12b): si el reparto no dio a nadie, el Director lo sabe.
  const pendiente = entrada.papelPendiente
    ? `\n**Pediste un personaje («${entrada.papelPendiente}») y no llegó nadie: puedes volver a pedirlo.**\n`
    : '';

  const fechas = entrada.fechas.length
    ? '## Fechas\n\n' +
      entrada.fechas
        .map((f) => `- ${f.titulo}: ${f.cuando}${f.secreta ? ' (el protagonista no lo sabe)' : ''}`)
        .join('\n') +
      '\n\n'
    : '';

  return `# Momento

**Protagonista:** ${entrada.historia.nombreJugador} — ${entrada.historia.descripcionJugador}
**Cuándo:** ${entrada.historia.momento}

${respiro}${escena}
${bucle}${fechas ? '\n' + fechas.trimEnd() + '\n' : ''}${compases}
## Ahora mismo en escena

${enEscena}

${menores ? `## Menores

${menores}

` : ''}## Ausencias del resto del elenco

${ausencias || '- (sin datos)'}

${retirados ? `## Fuera de la historia (NUNCA los repartas)\n\n${retirados}\n` : ''}
${fichas}${vinculos}${ecos}## Hilos abiertos

${hilos}

## Candidatos de memoria

Elige de aquí, solo de aquí, los que importan ahora:

${memorias}

## Los últimos turnos, en literal

${turnos}
${pendiente}${salto}${nota}
# Lo que acaba de hacer el jugador

${entrada.entradaJugador || '(la escena arranca; el jugador aún no ha actuado)'}

---

Decide la escena.`;
}
