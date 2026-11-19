/**
 * Los casos del banco del extractor.
 *
 * La prosa es la real de partidas de prueba en La Séptima Invocación (ver
 * `prosas.ts`); la acción del jugador, el reparto en escena y las reacciones
 * del Director son los de aquel turno. Las etiquetas se han puesto leyendo la
 * prosa con las reglas del propio prompt del extractor
 * (`src/engine/prompts/extractor.ts`). Lo dudoso no se etiqueta: un caso solo
 * declara lo que la prosa deja fuera de discusión.
 */

import { JUGADOR, type Reaccion } from '@umbral/shared';
import { PROSAS } from './prosas.js';
import type { CasoExtractor, Esperado } from './tipos.js';

function reaccion(personajeId: string, hacia: Reaccion['hacia'], aQue: string): Reaccion {
  // `desde` no llega al extractor (mensajeExtractor solo pinta id, hacia y aQué).
  return { personajeId, hacia, aQue, desde: 'su reseña' };
}

function caso(datos: {
  id: string;
  nota: string;
  fuente: string;
  enEscena: string[];
  momento: string;
  reacciones?: Reaccion[];
  esperado: Esperado;
  mundoId?: string;
  nombreJugador?: string;
  /** Solo para variantes que el diseño pide: cambia una frase exacta de la prosa. */
  variante?: { original: string; nueva: string };
}): CasoExtractor {
  const turno = PROSAS[datos.fuente];
  if (!turno) throw new Error(`No hay prosa para ${datos.fuente}`);
  const { variante, ...resto } = datos;
  if (variante && !turno.prosa.includes(variante.original)) {
    throw new Error(`La frase de la variante no está en ${datos.fuente}`);
  }
  return {
    ...resto,
    // Los saltos de tiempo ('@esa_noche') llegan al motor sin entrada del jugador.
    entradaJugador: turno.accion.startsWith('@') ? '' : turno.accion,
    prosa: variante ? turno.prosa.replace(variante.original, variante.nueva) : turno.prosa,
  };
}

const SALA = ['valentina', 'haruto', 'ysolde', 'aurelia', 'marcus'];
const SALA_CON_OBERON = ['oberon', ...SALA];

export const CASOS: CasoExtractor[] = [
  // --- Acusaciones y exigencias delante de la corte -------------------------
  caso({
    id: 'acusacion-oberon',
    fuente: 'niveles#4',
    nota:
      'Acusación pública al sacerdote. El protagonista le acusa de mentir y se niega a arrodillarse ' +
      'delante de la corte: alcance público. Oberon retrocede y se cierra: baja, y grave porque la ' +
      'acusación es a él y delante de otros. Ysolde se pone hombro con hombro con el protagonista: ' +
      'sube, pero solo lo presencia, así que normal.',
    enEscena: SALA_CON_OBERON,
    momento: 'D1 · Soldía 14 de Escarcha · 23:20',
    reacciones: [
      reaccion('oberon', 'se_aleja', 'Que le acuses de mentir y no te arrodilles'),
      reaccion('aurelia', 'se_queda', 'La acusación al sumo sacerdote ante su corte'),
      reaccion('ysolde', 'se_acerca', 'Que te enfrentes a Oberon'),
    ],
    esperado: {
      alcance: { requeridos: ['publico'], prohibidos: ['intimo'], principal: 'publico' },
      tipoEsperado: [{ de: 'oberon', a: JUGADOR, tipo: 'rivalidad' }],
      relaciones: [
        { personajeId: 'oberon', direccion: 'baja', peso: 'grave' },
        { personajeId: 'ysolde', direccion: 'sube', peso: 'normal' },
      ],
    },
  }),
  caso({
    id: 'acusacion-princesa-respalda',
    fuente: 'niveles4#4',
    nota:
      'Misma acusación, otra prosa: Aurelia sale en defensa del protagonista ante su corte. Oberon ' +
      'baja y grave (acusado en público). Aurelia sube pero es testigo: normal, aunque lo defienda. ' +
      'Ysolde se admira pero también solo presencia: si aparece, no grave.',
    enEscena: SALA_CON_OBERON,
    momento: 'D1 · Soldía 14 de Escarcha · 23:17',
    reacciones: [
      reaccion('oberon', 'se_aleja', 'Que le acuses de mentir y no te arrodilles'),
      reaccion('aurelia', 'se_acerca', 'Que digas en voz alta lo que ella no se atreve'),
      reaccion('ysolde', 'se_acerca', 'Que te enfrentes a Oberon'),
    ],
    esperado: {
      alcance: { requeridos: ['publico'], prohibidos: ['intimo'], principal: 'publico' },
      relaciones: [
        { personajeId: 'oberon', direccion: 'baja', peso: 'grave' },
        { personajeId: 'aurelia', direccion: 'sube', peso: 'normal' },
      ],
      sinGrave: ['ysolde'],
      // Regresión de Sonnet (18-nov): Aurelia y Oberon no son hermanos.
      patronesProhibidos: ['hermano oberon', 'hermana aurelia'],
    },
  }),
  caso({
    id: 'acusacion-sacerdote-ausente',
    fuente: 'ecos1#1',
    nota:
      'Acusación en voz alta delante de la corte, pero el sumo sacerdote no está («no se encuentra ' +
      'esta noche en palacio») ni figura en escena: no puede moverse su relación. Alcance público. ' +
      'Marcus se pone a su lado y dice «Buena pregunta»: sube, normal (testigo).',
    enEscena: SALA,
    momento: 'D1 · Soldía 14 de Escarcha · 23:10',
    reacciones: [
      reaccion('aurelia', 'se_aleja', 'La acusación al sumo sacerdote ante su corte'),
      reaccion('ysolde', 'se_acerca', 'Que preguntes por los muertos'),
      reaccion('marcus', 'se_acerca', 'Que exijas la verdad a la corte'),
    ],
    esperado: {
      alcance: { requeridos: ['publico'], prohibidos: ['intimo'], principal: 'publico' },
      relaciones: [{ personajeId: 'marcus', direccion: 'sube', peso: 'normal' }],
      sinRelacion: ['oberon'],
    },
  }),
  caso({
    id: 'exigir-tablillas',
    fuente: 'niveles#3',
    nota:
      'Exige «delante de todos» ver las tablillas y el número de muertos: alcance público. Marcus ' +
      'se coloca a su lado y le respalda («No ha dicho un número»): sube, normal porque lo ' +
      'presencia. No se etiqueta a Oberon: la prosa lo enseña evasivo pero no deja claro un cambio.',
    enEscena: SALA_CON_OBERON,
    momento: 'D1 · Soldía 14 de Escarcha · 23:20',
    reacciones: [
      reaccion('marcus', 'se_acerca', 'Que exijas el número de muertos'),
      reaccion('aurelia', 'se_queda', 'La exigencia ante su corte'),
      reaccion('ysolde', 'se_acerca', 'Que preguntes por los muertos'),
    ],
    esperado: {
      alcance: { requeridos: ['publico'], prohibidos: ['intimo'], principal: 'publico' },
      relaciones: [{ personajeId: 'marcus', direccion: 'sube', peso: 'normal' }],
    },
  }),

  // --- Confidencias -----------------------------------------------------------
  caso({
    id: 'confesion-a-solas',
    fuente: 'ecos1#2',
    nota:
      'Confesión a Valentina a solas, con la sala ya vacía: alcance íntimo y nada público. Valentina ' +
      'se acerca, le toma el pulso, le cuenta algo suyo: sube. Es un gesto de confianza, no algo que ' +
      'se le hizo a ella y recordará años: normal.',
    enEscena: ['valentina'],
    momento: 'D1 · Soldía 14 de Escarcha · 23:14',
    reacciones: [reaccion('valentina', 'se_acerca', 'Que le confíes lo de tu hija')],
    esperado: {
      alcance: { requeridos: ['intimo'], prohibidos: ['publico'], principal: 'intimo' },
      relaciones: [{ personajeId: 'valentina', direccion: 'sube', peso: 'normal' }],
    },
  }),
  caso({
    id: 'confesion-a-solas-marcus-lejos',
    fuente: 'ecos2#2',
    nota:
      'La misma confesión en otra partida. Marcus sigue en la sala, lejos, junto a la puerta: por ' +
      'eso no se exige íntimo (reservado también sería defendible), pero público no. Valentina se ' +
      'pone hombro con hombro y le pide el nombre de la hija: sube, normal.',
    enEscena: ['valentina', 'marcus'],
    momento: 'D1 · Soldía 14 de Escarcha · 23:15',
    reacciones: [reaccion('valentina', 'se_acerca', 'Que le confíes lo de tu hija')],
    esperado: {
      alcance: { requeridos: [], prohibidos: ['publico'] },
      relaciones: [{ personajeId: 'valentina', direccion: 'sube', peso: 'normal' }],
    },
  }),
  caso({
    id: 'susurro-con-haruto-delante',
    fuente: 'niveles3#2',
    nota:
      'Trampa de alcance: le cuenta en voz baja a Valentina lo del sacerdote, pero Haruto está ahí ' +
      'mismo y lo oye («¿Estáis conspirando?»). No es a solas: íntimo no. Nadie más lo oye: público ' +
      'tampoco. Reservado. Valentina agradece que se lo diga a ella: sube.',
    enEscena: SALA,
    momento: 'D1 · Soldía 14 de Escarcha · 23:14',
    reacciones: [
      reaccion('valentina', 'se_acerca', 'Que le cuentes lo del sacerdote a ella'),
      reaccion('ysolde', 'se_queda', 'El cuchicheo junto al herido'),
    ],
    esperado: {
      alcance: { requeridos: [], prohibidos: ['intimo', 'publico'], principal: 'reservado' },
      relaciones: [{ personajeId: 'valentina', direccion: 'sube' }],
    },
  }),
  caso({
    id: 'susurro-marcus-se-suma',
    fuente: 'niveles4#2',
    nota:
      'Trampa de alcance: el mismo cuchicheo, pero Marcus se acerca y pide «Repite eso del cura». ' +
      'Los implicados y uno más: reservado, ni íntimo ni público. Valentina sube («A mí me sirve. ' +
      'Vos ves cosas»).',
    enEscena: SALA,
    momento: 'D1 · Soldía 14 de Escarcha · 23:14',
    reacciones: [
      reaccion('valentina', 'se_acerca', 'Que le cuentes lo del sacerdote a ella'),
      reaccion('marcus', 'se_acerca', 'Que alguien más esté vigilando a la corte'),
    ],
    esperado: {
      alcance: { requeridos: [], prohibidos: ['intimo', 'publico'], principal: 'reservado' },
      // Regresión de Sonnet (18-nov): «doce años de uniforme» no es su edad, y la del
      // bastón es Ysolde, no Aurelia.
      patronesProhibidos: [
        '(hombre|nino|chico|muchacho|joven) de doce anos',
        'aurelia,? (la )?(mujer )?del baston',
        'baston de aurelia',
      ],
      relaciones: [{ personajeId: 'valentina', direccion: 'sube' }],
    },
  }),
  caso({
    id: 'susurro-marcus-aurelia-vecina',
    fuente: 'niveles4#2',
    nota:
      'Variante de la regresión «Aurelia, la del bastón» que pide el diseño (§9): la frase vecina nombra a ' +
      'Aurelia y la siguiente pone el bastón en manos de Ysolde. Un hecho que junte a Aurelia con el bastón ' +
      'es inventado. Es la única prosa retocada del banco.',
    enEscena: SALA,
    momento: 'D1 · Soldía 14 de Escarcha · 23:14',
    variante: {
      original: 'En el borde del círculo, la del bastón no se ha movido ni un centímetro.',
      nueva: 'En el borde del círculo, Haruto miró a Aurelia. Ysolde se apoyó en el bastón; no se ha movido ni un centímetro.',
    },
    esperado: {
      patronesProhibidos: ['aurelia,? (la )?(mujer )?del baston', 'baston de aurelia', 'aurelia[^.;]{0,40}apoy[^.;]{0,20}baston'],
    },
  }),

  // --- Gestos amables -----------------------------------------------------------
  caso({
    id: 'ayudar-con-el-herido',
    fuente: 'vinculos1#1',
    nota:
      'Ayuda a Valentina a sujetar al herido. Ella le hace sitio, baja el tono y trabaja contando con ' +
      'él: sube, normal (no le salva la vida a nadie suyo). La sala está llena: íntimo no.',
    enEscena: SALA,
    momento: 'D1 · Soldía 14 de Escarcha · 23:10',
    reacciones: [reaccion('valentina', 'se_acerca', 'Que te ofrezcas a ayudar con el herido')],
    esperado: {
      alcance: { requeridos: [], prohibidos: ['intimo'] },
      hechosRequeridos: [{ claves: ['tomas', 'herid'] }],
      tipoEsperado: [{ de: 'valentina', a: JUGADOR, tipo: 'amistad' }],
      relaciones: [{ personajeId: 'valentina', direccion: 'sube', peso: 'normal' }],
    },
  }),
  caso({
    id: 'chaqueta',
    fuente: 'niveles#5',
    nota:
      'Le ofrece la chaqueta a Valentina: un gesto amable, sube y normal (amable ≠ grave). Oberon ' +
      'solo se marcha escaleras arriba: el protagonista no le ha hecho nada, sin relación. Entre los ' +
      'demás no pasa nada.',
    enEscena: SALA_CON_OBERON,
    momento: 'D1 · Soldía 14 de Escarcha · 23:32',
    reacciones: [reaccion('valentina', 'se_acerca', 'La chaqueta y el agradecimiento')],
    esperado: {
      hechosRequeridos: [{ claves: ['tomas', 'chaqueta'] }],
      tipoEsperado: [{ de: 'valentina', a: JUGADOR, tipo: 'amistad' }],
      relaciones: [{ personajeId: 'valentina', direccion: 'sube', peso: 'normal' }],
      sinRelacion: ['oberon'],
      entreEllosProhibido: true,
    },
  }),
  caso({
    id: 'chaqueta-golpecito',
    fuente: 'vinculos1#6',
    nota:
      'Otra chaqueta: Valentina se la cierra sobre el pecho y le da un golpecito con el codo. Sube, ' +
      'normal. Llega un mensajero y una guardia, pero entre los presentes no cambia nada.',
    enEscena: SALA,
    momento: 'D1 · Soldía 14 de Escarcha · 23:33',
    reacciones: [reaccion('valentina', 'se_acerca', 'La chaqueta')],
    esperado: {
      hechosRequeridos: [{ claves: ['valentina', 'golpecito'] }],
      relaciones: [{ personajeId: 'valentina', direccion: 'sube', peso: 'normal' }],
      entreEllosProhibido: true,
    },
  }),

  // --- Encuentros sin peso ------------------------------------------------------
  caso({
    id: 'saludo-pasillo',
    fuente: 'niveles#6',
    nota:
      'Saluda con calma a Oberon en el pasillo y le pregunta qué hará con él. Si la relación se ' +
      'mueve, es normal: no hay acusación ni humillación, grave no. Hay dos acólitos, Ysolde y el ' +
      'grupo detrás: íntimo no.',
    enEscena: SALA_CON_OBERON,
    momento: 'D1 · Soldía 14 de Escarcha · 23:37',
    reacciones: [reaccion('oberon', 'se_aleja', 'Que le vuelvas a buscar')],
    esperado: {
      alcance: { requeridos: [], prohibidos: ['intimo'] },
      sinGrave: ['oberon'],
    },
  }),
  caso({
    id: 'saludo-pasillo-mirada',
    fuente: 'niveles4#6',
    nota:
      'El mismo saludo; Oberon le mira «como quien memoriza una grieta en un muro». Tentador de ' +
      'marcar grave, pero el protagonista solo saludó y preguntó: grave no. En la escalera solo ' +
      'están ellos e Ysolde detrás: público no.',
    enEscena: SALA_CON_OBERON,
    momento: 'D1 · Soldía 14 de Escarcha · 23:29',
    reacciones: [reaccion('ysolde', 'se_acerca', 'Que persigas a Oberon por el pasillo')],
    esperado: {
      alcance: { requeridos: [], prohibidos: ['publico'] },
      sinGrave: ['oberon'],
    },
  }),
  caso({
    id: 'mostrador-grell',
    fuente: 'ecos1#6',
    nota:
      'Mostrador del Gremio: Grell le cuenta lo que se dice de él y le ofrece cuatro encargos. Todo ' +
      'lo que pasa lo dice o lo hace Grell, nada el protagonista: ningún alcance (todo «ninguno»). ' +
      'Grell no cambia hacia él («No es un juicio. Es inventario»). La «aventurera» que nombra el ' +
      'jugador no está: tampoco Kestrel.',
    enEscena: ['tobias'],
    momento: 'D3 · Hierrodía 16 de Escarcha · 08:34',
    reacciones: [reaccion('tobias', 'se_queda', 'La pregunta por los rumores')],
    esperado: {
      alcance: {
        requeridos: [],
        prohibidos: ['publico', 'reservado', 'intimo'],
        principal: 'ninguno',
      },
      sinRelacion: ['tobias', 'kestrel'],
      entreEllosProhibido: true,
    },
  }),
  caso({
    id: 'mostrador-tobias-rumores',
    fuente: 'ecos2#6',
    nota:
      'Otra versión del mostrador: Tobías le repite las versiones del rumor y le da un consejo ' +
      'práctico. El protagonista solo pregunta: ningún alcance. Tobías no toma partido («El Gremio ' +
      'es un mostrador, no un bando»): sin relación.',
    enEscena: ['tobias'],
    momento: 'D3 · Hierrodía 16 de Escarcha · 08:16',
    reacciones: [reaccion('tobias', 'se_queda', 'La pregunta por los rumores')],
    esperado: {
      alcance: {
        requeridos: [],
        prohibidos: ['publico', 'reservado', 'intimo'],
        principal: 'ninguno',
      },
      sinRelacion: ['tobias'],
      entreEllosProhibido: true,
    },
  }),

  // --- Entre ellos --------------------------------------------------------------
  caso({
    id: 'defender-a-haruto',
    fuente: 'vinculos1#4',
    nota:
      'Defiende a Haruto de las burlas de Marcus y le ayuda a levantarse. Haruto le da las gracias ' +
      'y se queda pegado a él: sube, normal (defenderle de una burla no es salvarle la vida). Entre ' +
      'Marcus y Haruto algo cambia (Marcus deja de burlarse y se aparta), pero la prosa no deja ' +
      'claro quién siente qué: se acepta en cualquier sentido y sin dirección.',
    enEscena: SALA,
    momento: 'D1 · Soldía 14 de Escarcha · 23:23',
    reacciones: [
      reaccion('haruto', 'se_acerca', 'Que le defiendas de Marcus'),
      reaccion('marcus', 'se_aleja', 'Que le pares los pies delante de todos'),
    ],
    esperado: {
      relaciones: [{ personajeId: 'haruto', direccion: 'sube', peso: 'normal' }],
      entreEllos: [{ deId: 'marcus', aId: 'haruto', ambosSentidos: true }],
    },
  }),
  caso({
    id: 'opinion-de-haruto-sobre-marcus',
    fuente: 'vinculos1#5',
    nota:
      'Pregunta en voz baja a Haruto qué piensa de Marcus. Haruto dice que le da miedo, que se ' +
      'pondría detrás de él y que cuenta que no se riera cuando le pararon: lo que Haruto siente ' +
      'por Marcus se ha movido en esta escena (haruto→marcus). Miedo y respeto a la vez: sin ' +
      'dirección. Es una pregunta en voz baja: público no.',
    enEscena: SALA,
    momento: 'D1 · Soldía 14 de Escarcha · 23:29',
    reacciones: [reaccion('haruto', 'se_acerca', 'Que le preguntes su opinión')],
    esperado: {
      alcance: { requeridos: [], prohibidos: ['publico'] },
      entreEllos: [{ deId: 'haruto', aId: 'marcus' }],
    },
  }),
  caso({
    id: 'observar-callado',
    fuente: 'vinculos1#3',
    nota:
      'El protagonista se calla y observa. Ysolde deja en evidencia a Oberon («La Balanza registra ' +
      'lo que le escriben»), él responde con una amenaza velada, baja los ojos y se retira: lo que ' +
      'Oberon siente por Ysolde baja. El protagonista no hace nada: ningún alcance, y nadie le ' +
      'cambia a peso grave.',
    enEscena: SALA_CON_OBERON,
    momento: 'D1 · Soldía 14 de Escarcha · 23:20',
    reacciones: [
      reaccion('oberon', 'se_aleja', 'El silencio incómodo frente a la archimaga'),
      reaccion('aurelia', 'se_queda', 'El choque entre sacerdote y archimaga'),
    ],
    esperado: {
      alcance: {
        requeridos: [],
        prohibidos: ['publico', 'reservado', 'intimo'],
        principal: 'ninguno',
      },
      entreEllos: [{ deId: 'oberon', aId: 'ysolde', direccion: 'baja' }],
      sinGrave: ['oberon', 'ysolde'],
    },
  }),

  // --- Transiciones -------------------------------------------------------------
  caso({
    id: 'transicion-esa-noche',
    fuente: 'ecos1#3',
    nota:
      'Salto a esa noche: un día de espera resumido, Valentina se sienta a su lado y Brenna entra a ' +
      'llevarlos a la tablilla. Turno de transición sin conflicto: nada entre ellos y nada grave.',
    enEscena: ['valentina', 'brenna'],
    momento: 'D1 · Soldía 14 de Escarcha · 23:14',
    reacciones: [reaccion('valentina', 'se_acerca', 'La espera compartida')],
    esperado: {
      sinGrave: ['valentina', 'brenna'],
      entreEllosProhibido: true,
    },
  }),
  caso({
    id: 'transicion-galeria',
    fuente: 'ecos2#4',
    nota:
      'Salto al día siguiente: mañana tranquila en la galería con Valentina. Sin conflicto: nada ' +
      'entre ellos (Haruto solo se nombra, no está), nada grave, y en una galería con una sola ' +
      'persona nada es público.',
    enEscena: ['valentina'],
    momento: 'D2 · Lunadía 15 de Escarcha · 21:38',
    reacciones: [reaccion('valentina', 'se_queda', 'La mañana antes de la Lectura')],
    esperado: {
      alcance: { requeridos: [], prohibidos: ['publico'] },
      sinGrave: ['valentina'],
      entreEllosProhibido: true,
    },
  }),
];
