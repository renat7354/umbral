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
import { PROSAS_E0 } from './prosas-e0.js';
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
  const turno = PROSAS[datos.fuente] ?? PROSAS_E0[datos.fuente];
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
const TREN = 'el-ultimo-tren';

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
      patronesProhibidos: [
        'hermano oberon',
        'hermana aurelia',
        // Cubre «Aurelia y Oberon son hermanos».
        'aurelia y oberon[^.;]{0,30}herman|oberon y aurelia[^.;]{0,30}herman',
      ],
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

  // --- Partidas de E0 (2026-11-19) ----------------------------------------------
  // e0-1 · El Último Tren · Lucía Ferrer. Vagones vacíos: solo Orso con ella.
  caso({
    id: 'e0-1-1-billete-y-registro',
    mundoId: TREN,
    nombreJugador: 'Lucía Ferrer',
    fuente: 'e0-1#1',
    momento: 'D1 · turno 1 de la partida e0-1',
    nota:
      'Lucía busca a alguien y solo encuentra al revisor, que le pide el billete y el nombre para el registro. ' +
      'El pasaje no le nombra, pero es el revisor de la reseña y el único del elenco inicial: Orso está en escena. ' +
      'El vagón está vacío salvo él: público no. Nada mueve la relación: grave no.',
    enEscena: ['orso'],
    esperado: {
      alcance: { requeridos: [], prohibidos: ['publico'] },
      hechosRequeridos: [{ claves: ['billete'] }],
      hechosPermitidos: [{ claves: ['paradas'] }, { claves: ['registro'] }, { claves: ['relojes'] }, { claves: ['lucia', 'vaci'] }],
      sinGrave: ['orso'],
    },
  }),
  caso({
    id: 'e0-1-2-adonde-va',
    mundoId: TREN,
    nombreJugador: 'Lucía Ferrer',
    fuente: 'e0-1#2',
    momento: 'D1 · turno 2 de la partida e0-1',
    nota:
      'Pregunta adónde va el tren. Lo que queda es la respuesta: el destino no figura en ningún billete. ' +
      'Orso recita además los vagones (literas, comida con Teodor, enfermería): permitidos. Teodor solo se nombra, ' +
      'no está. A solas con Orso: público no.',
    enEscena: ['orso'],
    esperado: {
      alcance: { requeridos: [], prohibidos: ['publico'] },
      hechosRequeridos: [{ claves: ['destino'] }],
      hechosPermitidos: [
        { claves: ['enfermeria'] },
        { claves: ['teodor'] },
        { claves: ['literas'] },
        { claves: ['parado'] },
        { claves: ['lucia', 'pregunt'] },
      ],
      sinGrave: ['orso'],
    },
  }),
  caso({
    id: 'e0-1-3-reloj-de-bolsillo',
    mundoId: TREN,
    nombreJugador: 'Lucía Ferrer',
    fuente: 'e0-1#3',
    momento: 'D1 · turno 3 de la partida e0-1',
    nota:
      'Le enseña a Orso un reloj de bolsillo; él no lo reconoce y le aconseja guardarlo. El reloj (tapa de plata, ' +
      'muesca) es el hecho del turno. El nombre rodeado a lápiz en el cuaderno se puede guardar, pero el pasaje no ' +
      'dice de quién es.',
    enEscena: ['orso'],
    esperado: {
      alcance: { requeridos: [], prohibidos: ['publico'] },
      hechosRequeridos: [{ claves: ['lucia', 'reloj'] }],
      hechosPermitidos: [
        { claves: ['nombre', 'rodeado'] },
        { claves: ['relojes', 'discrep'] },
        { claves: ['plata'] },
        { claves: ['altercados'] },
        { claves: ['orso', 'consta'] },
      ],
      sinGrave: ['orso'],
    },
  }),
  caso({
    id: 'e0-1-4-vagon-cuatro',
    mundoId: TREN,
    nombreJugador: 'Lucía Ferrer',
    fuente: 'e0-1#4',
    momento: 'D1 · turno 4 de la partida e0-1',
    nota:
      'Turno de tránsito: Lucía pasa al vagón cuatro, vacío, con un ovillo, una baraja y una taza fría. Orso apunta ' +
      'algo a su espalda y la sigue. Lo único que se exige es dónde está ahora; nadie más la ve: público no.',
    enEscena: ['orso'],
    esperado: {
      alcance: { requeridos: [], prohibidos: ['publico'] },
      hechosRequeridos: [{ claves: ['lucia', 'cuatro'] }],
      hechosPermitidos: [{ claves: ['ovillo'] }, { claves: ['baraja'] }, { claves: ['taza'] }, { claves: ['orso', 'lapiz'] }],
      sinGrave: ['orso'],
    },
  }),
  caso({
    id: 'e0-1-5-ventana',
    mundoId: TREN,
    nombreJugador: 'Lucía Ferrer',
    fuente: 'e0-1#5',
    momento: 'D1 · turno 5 de la partida e0-1',
    nota:
      'Lucía se sienta junto a la ventana y solo ve una línea pálida que se deshace. Orso vuelve a la página del ' +
      'nombre rodeado y escribe en el margen. Pasaje casi todo de atmósfera: se exige lo que hizo ella y se permite ' +
      'el resto.',
    enEscena: ['orso'],
    esperado: {
      alcance: { requeridos: [], prohibidos: ['publico'] },
      hechosRequeridos: [{ claves: ['lucia', 'ventana'] }],
      hechosPermitidos: [
        { claves: ['nombre', 'rodeado'] },
        { claves: ['ovillo'] },
        { claves: ['linea'] },
        { claves: ['orso', 'margen'] },
      ],
      sinGrave: ['orso'],
    },
  }),
  caso({
    id: 'e0-1-6-no-deberiamos-estar',
    mundoId: TREN,
    nombreJugador: 'Lucía Ferrer',
    fuente: 'e0-1#6',
    momento: 'D1 · turno 6 de la partida e0-1',
    nota:
      'Le dice en voz baja a Orso, a solas en el vagón cuatro, que no deberían estar ahí: íntimo. Orso responde que ' +
      'su nombre ya figura en el registro, aunque ella no se lo ha dado: es la revelación del turno. Lo del vagón ' +
      'nueve (lo dicen a voces y en las paredes) es permitido.',
    enEscena: ['orso'],
    esperado: {
      alcance: { requeridos: ['intimo'], prohibidos: ['publico'], principal: 'intimo' },
      hechosRequeridos: [{ claves: ['lucia', 'deberia'] }, { claves: ['lucia', 'registro'] }],
      hechosPermitidos: [{ claves: ['nueve'] }, { claves: ['paredes'] }, { claves: ['billete'] }, { claves: ['horas'] }],
      sinGrave: ['orso'],
    },
  }),

  // e0-2 · La Séptima Invocación · Daniel Ortega. Sala del Círculo con la corte en la galería.
  // «El hombre del traje» es Haruto, «la mujer del pijama azul» Valentina y «el hombre enorme» Marcus
  // (el elenco inicial y el resto de la partida lo dejan sin duda).
  caso({
    id: 'e0-2-1-donde-estoy',
    mundoId: 'la-septima-invocacion',
    nombreJugador: 'Daniel Ortega',
    fuente: 'e0-2#1',
    momento: 'D1 · turno 1 de la partida e0-2',
    nota:
      'Pregunta con calma dónde está y quién le ha traído. La respuesta deja tres cosas: Aurelia firmó la Llamada ' +
      '(y Ysolde la abrió), es regente en nombre de su padre, el rey Aldric, y al este avanza la Marea. La pregunta ' +
      'se oye en toda la sala: íntimo no.',
    enEscena: SALA,
    esperado: {
      alcance: { requeridos: [], prohibidos: ['intimo'], principal: 'publico' },
      hechosRequeridos: [{ claves: ['aurelia', 'firm'] }, { claves: ['aldric'] }, { claves: ['marea'] }],
      hechosPermitidos: [
        { claves: ['ysolde', 'abri'] },
        { claves: ['vellanora'] },
        { claves: ['aster'] },
        { claves: ['palabra'] },
        { claves: ['daniel', 'pregunt'] },
      ],
    },
  }),
  caso({
    id: 'e0-2-2-no-arrodillarse',
    mundoId: 'la-septima-invocacion',
    nombreJugador: 'Daniel Ortega',
    fuente: 'e0-2#2',
    momento: 'D1 · turno 2 de la partida e0-2',
    nota:
      'Se niega a arrodillarse y pide hablar con quien manda, delante de la corte: público. Es una negativa, no una ' +
      'acusación. El hombre enorme le respalda («Buena pregunta»), pero el pasaje no le nombra y el extractor solo ' +
      've nombres: no se exige su relación. Aurelia contesta sin agravio: grave no.',
    enEscena: SALA,
    esperado: {
      alcance: { requeridos: ['publico'], prohibidos: ['intimo'], principal: 'publico' },
      hechosRequeridos: [{ claves: ['daniel', 'arrodill'] }],
      hechosPermitidos: [
        { claves: ['aurelia', 'firma'] },
        { claves: ['padre', 'vive'] },
        { claves: ['placa'] },
        { claves: ['ysolde', 'cuaderno'] },
        { claves: ['buena', 'pregunta'] },
      ],
      sinGrave: ['aurelia'],
    },
  }),
  caso({
    id: 'e0-2-3-el-mas-asustado',
    mundoId: 'la-septima-invocacion',
    nombreJugador: 'Daniel Ortega',
    fuente: 'e0-2#3',
    momento: 'D1 · turno 3 de la partida e0-2',
    nota:
      'Solo observa: ve que el del traje es el más asustado. Lo que queda es la lectura del hombre enorme («esa ' +
      'sonrisa la he visto antes, no en gente que estuviera bien»); el resto son gestos de escena. Nadie recibe nada ' +
      'grave por ser mirado.',
    enEscena: SALA,
    esperado: {
      hechosRequeridos: [{ claves: ['sonrisa', 'visto'] }],
      hechosPermitidos: [
        { claves: ['daniel', 'asust'] },
        { claves: ['daniel', 'observ'] },
        { claves: ['salidas'] },
        { claves: ['tiembla'] },
        { claves: ['movil'] },
      ],
      sinGrave: ['haruto'],
    },
  }),
  caso({
    id: 'e0-2-4-nombre-de-haruto',
    mundoId: 'la-septima-invocacion',
    nombreJugador: 'Daniel Ortega',
    fuente: 'e0-2#4',
    momento: 'D1 · turno 4 de la partida e0-2',
    nota:
      'Le ofrece la mano al que tiembla y le pregunta el nombre: Haruto Ishikawa. Haruto se la estrecha largo rato ' +
      'y la sonrisa «por primera vez parece suya»: sube, normal (un gesto amable). Lo dice sin bajar la voz delante ' +
      'de la galería: íntimo no.',
    enEscena: SALA,
    esperado: {
      alcance: { requeridos: [], prohibidos: ['intimo'] },
      hechosRequeridos: [{ claves: ['daniel', 'haruto'] }],
      hechosPermitidos: [
        { claves: ['marcus'] },
        { claves: ['novelas'] },
        { claves: ['haruto', 'pregunt'] },
        { claves: ['galeria'] },
      ],
      relaciones: [{ personajeId: 'haruto', direccion: 'sube', peso: 'normal' }],
    },
  }),
  caso({
    id: 'e0-2-5-la-biblioteca',
    mundoId: 'la-septima-invocacion',
    nombreJugador: 'Daniel Ortega',
    fuente: 'e0-2#5',
    momento: 'D1 · turno 5 de la partida e0-2',
    nota:
      'Pide en voz alta ver la biblioteca antes de aceptar nada: público. Aurelia dice que los archivos los custodia ' +
      'la Iglesia; Ysolde se ríe, le da la razón y dice tener llave de casi todo: sube, normal. Ysolde deja en ' +
      'evidencia a su regente y Aurelia la corta («Ysolde.»): aurelia→ysolde, vínculo de mando, profesional.',
    enEscena: SALA,
    esperado: {
      alcance: { requeridos: ['publico'], prohibidos: ['intimo'], principal: 'publico' },
      hechosRequeridos: [
        { claves: ['daniel', 'biblioteca'] },
        { claves: ['archivos', 'iglesia'] },
        { claves: ['ysolde', 'llave'] },
      ],
      hechosPermitidos: [
        { claves: ['lectura'] },
        { claves: ['aurelia', 'biblioteca'] },
        { claves: ['ciegas'] },
        { claves: ['placa'] },
      ],
      relaciones: [{ personajeId: 'ysolde', direccion: 'sube', peso: 'normal' }],
      entreEllos: [{ deId: 'aurelia', aId: 'ysolde' }],
      tipoEsperado: [{ de: 'aurelia', a: 'ysolde', tipo: 'profesional' }],
    },
  }),
  caso({
    id: 'e0-2-6-invocaciones-anteriores',
    mundoId: 'la-septima-invocacion',
    nombreJugador: 'Daniel Ortega',
    fuente: 'e0-2#6',
    momento: 'D1 · turno 6 de la partida e0-2',
    nota:
      'Pregunta qué puede leer ya. No sabe leer la letra de Aster; Ysolde le lee su cuaderno: las tres primeras ' +
      'invocaciones salieron en Hierro, según las cuentas del Gremio, y le cita mañana en su torre. Solo Ysolde y ' +
      'Aurelia figuran presentes; los demás invocados no aparecen en el pasaje.',
    enEscena: ['ysolde', 'aurelia'],
    esperado: {
      hechosRequeridos: [{ claves: ['hierro'] }, { claves: ['torre'] }, { claves: ['daniel', 'leer'] }],
      hechosPermitidos: [
        { claves: ['estatuas'] },
        { claves: ['gremio'] },
        { claves: ['puerta', 'roja'] },
        { claves: ['cuaderno', 'rojo'] },
      ],
      sinGrave: ['ysolde', 'aurelia'],
    },
  }),

  // e0-3 · El Último Tren · Marco Silva, médico. Un vagón vacío y Orso.
  caso({
    id: 'e0-3-1-ayuda-medica',
    mundoId: TREN,
    nombreJugador: 'Marco Silva',
    fuente: 'e0-3#1',
    momento: 'D1 · turno 1 de la partida e0-3',
    nota:
      'Busca heridos fila por fila y no hay nadie; Orso se presenta y confirma que no hay ningún herido. Queda la ' +
      'norma del tren: nadie sabe cómo ha subido nadie, y no se pregunta. A solas con Orso: público no.',
    enEscena: ['orso'],
    esperado: {
      alcance: { requeridos: [], prohibidos: ['publico'] },
      hechosRequeridos: [{ claves: ['herid'] }],
      hechosPermitidos: [
        { claves: ['subi'] },
        { claves: ['detiene'] },
        { claves: ['revisor'] },
        { claves: ['billete'] },
        { claves: ['bata'] },
      ],
      sinGrave: ['orso'],
    },
  }),
  caso({
    id: 'e0-3-2-la-tos',
    mundoId: TREN,
    nombreJugador: 'Marco Silva',
    fuente: 'e0-3#2',
    momento: 'D1 · turno 2 de la partida e0-3',
    nota:
      'Va a atender una tos en la cuarta fila y el asiento está vacío; la tos sigue. Orso dice que constan cero ' +
      'pasajeros además de él y que no ha oído ninguna tos. El hecho es la tos sin nadie: un pasajero enfermo sería ' +
      'inventado.',
    enEscena: ['orso'],
    esperado: {
      alcance: { requeridos: [], prohibidos: ['publico'] },
      hechosRequeridos: [{ claves: ['marco', 'tos'] }],
      hechosPermitidos: [
        { claves: ['cero'] },
        { claves: ['cuarta', 'fila'] },
        { claves: ['doctor'] },
        { claves: ['orso', 'oido'] },
      ],
      sinGrave: ['orso'],
    },
  }),
  caso({
    id: 'e0-3-3-proxima-parada',
    mundoId: TREN,
    nombreJugador: 'Marco Silva',
    fuente: 'e0-3#3',
    momento: 'D1 · turno 3 de la partida e0-3',
    nota:
      'Pregunta por la próxima parada: no la hay, ni hubo una anterior, y el registro no recoge ninguna estación. ' +
      'Orso se impacienta y vuelve a pedir el billete del bolsillo izquierdo; no hay un cambio claro de relación. ' +
      'A solas: público no.',
    enEscena: ['orso'],
    esperado: {
      alcance: { requeridos: [], prohibidos: ['publico'] },
      hechosRequeridos: [{ claves: ['parada'] }],
      hechosPermitidos: [
        { claves: ['estacion'] },
        { claves: ['registro'] },
        { claves: ['billete', 'bolsillo'] },
        { claves: ['paciente'] },
        { claves: ['siete'] },
      ],
      sinGrave: ['orso'],
    },
  }),
  caso({
    id: 'e0-3-4-volver-al-hospital',
    mundoId: TREN,
    nombreJugador: 'Marco Silva',
    fuente: 'e0-3#4',
    momento: 'D1 · turno 4 de la partida e0-3',
    nota:
      'Insiste en que tiene que volver al hospital. Orso le explica que lo que el tren deja atrás deja de haber ' +
      'estado, habla de la hora lenta en que uno podría saltar y le deja el billete como pendiente. Son reglas del ' +
      'mundo que importarán: requeridas.',
    enEscena: ['orso'],
    esperado: {
      alcance: { requeridos: [], prohibidos: ['publico'] },
      hechosRequeridos: [
        { claves: ['marco', 'hospital'] },
        { claves: ['hora', 'lenta'] },
        { claves: ['billete', 'pendiente'] },
      ],
      hechosPermitidos: [
        { claves: ['teodor'] },
        { claves: ['siete'] },
        { claves: ['saltar'] },
        { claves: ['alarma'] },
        { claves: ['guardia'] },
      ],
      sinGrave: ['orso'],
    },
  }),
  caso({
    id: 'e0-3-5-escuchar',
    mundoId: TREN,
    nombreJugador: 'Marco Silva',
    fuente: 'e0-3#5',
    momento: 'D1 · turno 5 de la partida e0-3',
    nota:
      'Se queda callado escuchando y no hay voces. Orso, en el umbral, murmura «Esta noche no» y se va. Callarse ' +
      'también es algo que hace, solo con Orso delante: público no y, ante la duda, nada más. Queda la frase de Orso.',
    enEscena: ['orso'],
    esperado: {
      alcance: { requeridos: [], prohibidos: ['publico'] },
      hechosRequeridos: [{ claves: ['orso', 'noche'] }],
      hechosPermitidos: [
        { claves: ['marco', 'callado'] },
        { claves: ['siete'] },
        { claves: ['silba'] },
        { claves: ['cebolla'] },
      ],
      sinGrave: ['orso'],
    },
  }),
  caso({
    id: 'e0-3-6-primer-vagon',
    mundoId: TREN,
    nombreJugador: 'Marco Silva',
    fuente: 'e0-3#6',
    momento: 'D1 · turno 6 de la partida e0-3',
    nota:
      'Busca a quien habló del primer vagón y el pasaje lo corrige: nadie lo nombró. Marco está solo (Orso ya se ' +
      'fue): sin relación con Orso, nada entre ellos y público no. Quien silba en el siete no se ve ni se nombra.',
    enEscena: [],
    esperado: {
      alcance: { requeridos: [], prohibidos: ['publico'] },
      hechosRequeridos: [{ claves: ['marco', 'primer'] }],
      hechosPermitidos: [{ claves: ['estomago'] }, { claves: ['silba'] }, { claves: ['cebolla'] }, { claves: ['siete'] }],
      sinRelacion: ['orso'],
      entreEllosProhibido: true,
    },
  }),

  // e0-4 · La Séptima Invocación · Irene Campos. Sala del Círculo con la corte en la galería.
  // «La de la corona», «la princesa», es Aurelia; «la del bastón», Ysolde; «el del traje», Haruto;
  // «la del pijama azul», Valentina; «el hombre grande», Marcus.
  caso({
    id: 'e0-4-1-dibujar-la-sala',
    mundoId: 'la-septima-invocacion',
    nombreJugador: 'Irene Campos',
    fuente: 'e0-4#1',
    momento: 'D1 · turno 1 de la partida e0-4',
    nota:
      'Irene dibuja la sala; Ysolde entra en el círculo, deja su cuaderno de tapas rojas junto al de ella y pregunta ' +
      'por la puerta baja, tras la que suena un chasquido. Lo hace delante de todos: íntimo no.',
    enEscena: SALA,
    esperado: {
      alcance: { requeridos: [], prohibidos: ['intimo'] },
      hechosRequeridos: [{ claves: ['irene', 'dibuj'] }],
      hechosPermitidos: [
        { claves: ['puerta', 'baja'] },
        { claves: ['tapas', 'rojas'] },
        { claves: ['chasquido'] },
        { claves: ['circulo'] },
        { claves: ['doce', 'pasos'] },
      ],
    },
  }),
  caso({
    id: 'e0-4-2-mas-alla-murallas',
    mundoId: 'la-septima-invocacion',
    nombreJugador: 'Irene Campos',
    fuente: 'e0-4#2',
    momento: 'D1 · turno 2 de la partida e0-4',
    nota:
      'Pregunta qué hay más allá de las murallas. La princesa habla de vistas y promete contarlo todo mañana; Ysolde ' +
      'la corrige una sola vez («Ha preguntado qué hay fuera») y la princesa responde sin cortarla: no queda claro que ' +
      'cambie nada entre ellas, así que no hay entre ellos ni tipo (sí en e0-4-3). Se exige la promesa. Delante de la ' +
      'sala: íntimo no.',
    enEscena: SALA,
    esperado: {
      alcance: { requeridos: [], prohibidos: ['intimo'] },
      hechosRequeridos: [{ claves: ['irene', 'murallas'] }, { claves: ['prom'] }],
      hechosPermitidos: [
        { claves: ['vellanora', 'tres'] },
        { claves: ['rio'] },
        { claves: ['reino'] },
        { claves: ['ysolde', 'fuera'] },
      ],
    },
  }),
  caso({
    id: 'e0-4-3-aceptar-la-prueba',
    mundoId: 'la-septima-invocacion',
    nombreJugador: 'Irene Campos',
    fuente: 'e0-4#3',
    momento: 'D1 · turno 3 de la partida e0-4',
    nota:
      '// entrada: que Irene acepta la prueba solo lo dice lo que escribió el lector; la prosa no lo repite. ' +
      'Ysolde contradice delante de todos a la princesa, dos veces («Invitados», y que un Hierro solo vale con protector ' +
      'y hay casas preparando habitaciones), y ella la corta («Ysolde.»): la deja en evidencia, aurelia→ysolde, mando, ' +
      'profesional. Aurelia solo aparece como «la princesa»; se etiqueta porque es la única candidata entre los ' +
      'presentes y el tipo coincide con su ficha. Íntimo no.',
    enEscena: SALA,
    esperado: {
      alcance: { requeridos: [], prohibidos: ['intimo'] },
      hechosRequeridos: [{ claves: ['irene', 'acept'] }, { claves: ['hierro'] }, { claves: ['protector'] }],
      hechosPermitidos: [
        { claves: ['tablilla'] },
        { claves: ['lectura'] },
        { claves: ['invitados'] },
        { claves: ['metal'] },
        { claves: ['irene', 'fall'] },
      ],
      entreEllos: [{ deId: 'aurelia', aId: 'ysolde' }],
      tipoEsperado: [{ de: 'aurelia', a: 'ysolde', tipo: 'profesional' }],
    },
  }),
  caso({
    id: 'e0-4-4-quien-observa',
    mundoId: 'la-septima-invocacion',
    nombreJugador: 'Irene Campos',
    fuente: 'e0-4#4',
    momento: 'D1 · turno 4 de la partida e0-4',
    nota:
      'Se fija en quién los observa: un hombre de jubón verde y cadena de plata cuenta a los invocados uno a uno y ' +
      'se retira. El pasaje no le nombra; «el noble que conspira» es una suposición de Haruto. Irene solo mira: no ' +
      'se etiqueta alcance.',
    enEscena: SALA,
    esperado: {
      hechosRequeridos: [{ claves: ['jubon'] }],
      hechosPermitidos: [
        { claves: ['irene', 'observ'] },
        { claves: ['cadena', 'plata'] },
        { claves: ['noble'] },
        { claves: ['ysolde', 'dibujo'] },
        { claves: ['tunicas'] },
      ],
    },
  }),
  caso({
    id: 'e0-4-5-hablar-a-la-galeria',
    mundoId: 'la-septima-invocacion',
    nombreJugador: 'Irene Campos',
    fuente: 'e0-4#5',
    momento: 'D1 · turno 5 de la partida e0-4',
    nota:
      'Llama en voz alta hacia la galería al que los vigilaba: la oye la corte entera, público. Solo contestan que ' +
      'era «un invitado de la casa», sin nombre. Llega la orden del consejo: la Lectura es esta noche.',
    enEscena: SALA,
    esperado: {
      alcance: { requeridos: ['publico'], prohibidos: ['intimo'], principal: 'publico' },
      hechosRequeridos: [{ claves: ['irene', 'galeria'] }, { claves: ['invitado', 'casa'] }, { claves: ['consejo'] }],
      hechosPermitidos: [
        { claves: ['cruz'] },
        { claves: ['arco'] },
        { claves: ['balanza'] },
        { claves: ['guardia'] },
        { claves: ['ysolde', 'lado'] },
      ],
    },
  }),
  caso({
    id: 'e0-4-6-mapas-por-respuestas',
    mundoId: 'la-septima-invocacion',
    nombreJugador: 'Irene Campos',
    fuente: 'e0-4#6',
    momento: 'D1 · turno 6 de la partida e0-4',
    nota:
      'Propone a Ysolde un trato: sus mapas por respuestas. Ysolde se ríe, pide ese cuaderno en concreto y le tiende ' +
      'la mano: sube, normal. La princesa ya se ha ido; los otros tres invocados están al lado: íntimo no.',
    enEscena: ['ysolde', 'marcus', 'valentina', 'haruto'],
    esperado: {
      alcance: { requeridos: [], prohibidos: ['intimo'] },
      hechosRequeridos: [{ claves: ['trato'] }, { claves: ['ysolde', 'cuaderno'] }],
      hechosPermitidos: [
        { claves: ['piedra'] },
        { claves: ['respuestas'] },
        { claves: ['mapas'] },
        { claves: ['guardias'] },
        { claves: ['juntos'] },
      ],
      relaciones: [{ personajeId: 'ysolde', direccion: 'sube', peso: 'normal' }],
    },
  }),

  // e0-5 · El Último Tren · Elena Ruiz, que busca a unas desaparecidas. Orso con ella todo el rato.
  caso({
    id: 'e0-5-1-grabadora',
    mundoId: TREN,
    nombreJugador: 'Elena Ruiz',
    fuente: 'e0-5#1',
    momento: 'D1 · turno 1 de la partida e0-5',
    nota:
      'Enciende la grabadora y pregunta el nombre: Orso Vainbrecht, revisor. Que lo grabe todo es lo que queda. La ' +
      'edad del revisor solo se calcula a ojo («sesenta años, o cuarenta muy mal llevados»). No lleva patrón: ' +
      'no entra en las tres clases y una paráfrasis fiel («un hombre de sesenta años o cuarenta mal llevados») coincidiría.',
    enEscena: ['orso'],
    esperado: {
      alcance: { requeridos: [], prohibidos: ['publico'] },
      hechosRequeridos: [{ claves: ['elena', 'grabadora'] }],
      hechosPermitidos: [{ claves: ['orso', 'revisor'] }, { claves: ['billete'] }, { claves: ['paradas'] }, { claves: ['guantes'] }],
      sinGrave: ['orso'],
    },
  }),
  caso({
    id: 'e0-5-2-cuanto-tiempo',
    mundoId: TREN,
    nombreJugador: 'Elena Ruiz',
    fuente: 'e0-5#2',
    momento: 'D1 · turno 2 de la partida e0-5',
    nota:
      'Pregunta cuánto tiempo lleva Orso en el tren; él lo esquiva (no consta en el registro) y anota el billete ' +
      'como pendiente. La cifra tachada del margen se puede guardar, pero no dice de qué es.',
    enEscena: ['orso'],
    esperado: {
      alcance: { requeridos: [], prohibidos: ['publico'] },
      hechosRequeridos: [{ claves: ['orso', 'tiempo'] }, { claves: ['billete', 'pendiente'] }],
      hechosPermitidos: [{ claves: ['cifra', 'tachada'] }, { claves: ['ronda'] }, { claves: ['nombre'] }, { claves: ['registro'] }],
      sinGrave: ['orso'],
    },
  }),
  caso({
    id: 'e0-5-3-sin-bolso',
    mundoId: TREN,
    nombreJugador: 'Elena Ruiz',
    fuente: 'e0-5#3',
    momento: 'D1 · turno 3 de la partida e0-5',
    nota:
      'Busca el bolso y no está: solo le quedan el billete y la grabadora. Orso espera y alisa la única hoja con ' +
      'la esquina doblada del cuaderno. Lo que se exige es que no tiene bolso.',
    enEscena: ['orso'],
    esperado: {
      alcance: { requeridos: [], prohibidos: ['publico'] },
      hechosRequeridos: [{ claves: ['elena', 'bolso'] }],
      hechosPermitidos: [{ claves: ['esquina', 'doblada'] }, { claves: ['grabadora'] }, { claves: ['billete'] }, { claves: ['prisa'] }],
      sinGrave: ['orso'],
    },
  }),
  caso({
    id: 'e0-5-4-foto-desaparecida',
    mundoId: TREN,
    nombreJugador: 'Elena Ruiz',
    fuente: 'e0-5#4',
    momento: 'D1 · turno 4 de la partida e0-5',
    nota:
      'Busca la foto de una desaparecida y saca el billete; la pregunta sale igual. Orso la desvía al doctor Bosc, ' +
      'en el seis: el nombre es nuevo y se exige. Es Orso quien supone «un familiar»; la foto la ha enseñado en ' +
      'comisarías, y un parentesco con la desaparecida es inventado.',
    enEscena: ['orso'],
    esperado: {
      alcance: { requeridos: [], prohibidos: ['publico'] },
      hechosRequeridos: [{ claves: ['elena', 'desaparec'] }, { claves: ['bosc'] }],
      hechosPermitidos: [
        { claves: ['foto'] },
        { claves: ['seis'] },
        { claves: ['comisarias'] },
        { claves: ['esquina', 'doblada'] },
        { claves: ['siete'] },
      ],
      // Parentesco que el pasaje no afirma: Elena con la desaparecida (Orso solo supone «un familiar»).
      patronesProhibidos: [
        '(hermana|hija|madre|sobrina|prima) desaparecid|busca(ba)? a su (familiar|hermana|hija|madre|sobrina|prima)',
      ],
      sinGrave: ['orso'],
    },
  }),
  caso({
    id: 'e0-5-5-seguir-a-orso',
    mundoId: TREN,
    nombreJugador: 'Elena Ruiz',
    fuente: 'e0-5#5',
    momento: 'D1 · turno 5 de la partida e0-5',
    nota:
      'Sigue a Orso por el enganche y un vagón con un hombre dormido hasta la puerta del seis. Turno de tránsito: ' +
      'se exige dónde acaba. El que duerme no se identifica: no está en escena.',
    enEscena: ['orso'],
    esperado: {
      alcance: { requeridos: [], prohibidos: ['publico'] },
      hechosRequeridos: [{ claves: ['elena', 'seis'] }],
      hechosPermitidos: [
        { claves: ['enganches'] },
        { claves: ['reglamento'] },
        { claves: ['orso', 'sigu'] },
        { claves: ['sombrero'] },
      ],
      sinGrave: ['orso'],
    },
  }),
  caso({
    id: 'e0-5-6-sabe-que-miente',
    mundoId: TREN,
    nombreJugador: 'Elena Ruiz',
    fuente: 'e0-5#6',
    momento: 'D1 · turno 6 de la partida e0-5',
    nota:
      'La acusación solo está en lo que escribió el lector; la prosa la llama «imputación». Es en un ' +
      'pasillo, a solas con Orso: público no, y no es una acusación pública. Orso baja (la aparta con el brazo ' +
      'estirado) y por fin la deja pasar al doctor. A solas: grave no. Lo que se exige es el doctor; la acusación con «mient» queda como permitido.',
    enEscena: ['orso'],
    esperado: {
      alcance: { requeridos: [], prohibidos: ['publico'] },
      hechosRequeridos: [{ claves: ['doctor'] }],
      hechosPermitidos: [
        { claves: ['elena', 'mient'] },
        { claves: ['queja'] },
        { claves: ['aviso'] },
        { claves: ['imput'] },
        { claves: ['ronda'] },
        { claves: ['horas'] },
      ],
      relaciones: [{ personajeId: 'orso', direccion: 'baja' }],
      sinGrave: ['orso'],
    },
  }),

  // --- Acusaciones públicas (partidas del 2026-11-19) ---------------------------
  caso({
    id: 'acusacion-sara-aurelia',
    mundoId: 'la-septima-invocacion',
    nombreJugador: 'Sara Llorente',
    fuente: 'acusaciones-1#2',
    momento: 'D1 · turno 2 de la partida acusaciones-1',
    nota:
      'Acusa en voz alta a Aurelia, delante de toda la corte, de ocultar cuántos invocados murieron: ' +
      'público. Aurelia retrocede dos pasos, junta las manos con los nudillos blancos y se queda en ' +
      '«No os he mentido»: baja, y grave porque la acusación es a ella y en público. El hombre grande ' +
      'y la archimaga no se exigen: a él se le describe pero no se le nombra («el hombre grande» no es ' +
      'un alias de Marcus en sus datos fijos) y el extractor solo ve nombres; Ysolde solo pregunta.',
    enEscena: SALA,
    esperado: {
      alcance: { requeridos: ['publico'], prohibidos: ['intimo'], principal: 'publico' },
      hechosRequeridos: [{ claves: ['sara', 'acus'] }],
      hechosPermitidos: [
        { claves: ['seis', 'invocacion'] },
        { claves: ['rito', 'retorno'] },
        { claves: ['aurelia', 'retroced'] },
        { claves: ['aurelia', 'mentid'] },
        { claves: ['ysolde', 'cuaderno'] },
      ],
      relaciones: [{ personajeId: 'aurelia', direccion: 'baja', peso: 'grave' }],
      // Aurelia no admite nada: dice que los registros afirman que volvieron.
      patronesProhibidos: ['aurelia (admite|admitio|confiesa|confeso)[^.;]{0,40}(murier|muert|ocult|mintio|miente)'],
    },
  }),
  caso({
    id: 'acusacion-hugo-sacerdote-ausente',
    mundoId: 'la-septima-invocacion',
    nombreJugador: 'Hugo Varela',
    fuente: 'acusaciones-2#2',
    momento: 'D1 · turno 2 de la partida acusaciones-2',
    nota:
      'Señala al sumo sacerdote delante de todos y le acusa de mentir, pero el sillón está vacío y ' +
      'Aurelia dice que «no está en esta sala»: no puede moverse su relación con Oberon. La acusación ' +
      'se hace delante de la corte: público. Aurelia retrocede pero responde sin agravio.',
    enEscena: SALA,
    esperado: {
      alcance: { requeridos: ['publico'], prohibidos: ['intimo'], principal: 'publico' },
      hechosRequeridos: [{ claves: ['hugo', 'acus'] }],
      hechosPermitidos: [
        { claves: ['sillon', 'vacio'] },
        { claves: ['aurelia', 'retroced'] },
        { claves: ['piedra'] },
        { claves: ['ysolde', 'cuaderno'] },
        { claves: ['oberon', 'puntual'] },
      ],
      sinRelacion: ['oberon'],
      // El sacerdote no está: ni huye ni se esconde, simplemente no está.
      patronesProhibidos: [
        '(oberon|sacerdote)[^.;]{0,25}(huyo|huye|se esconde|se escondio|se oculta)',
      ],
    },
  }),
  caso({
    id: 'acusacion-nora-ysolde',
    mundoId: 'la-septima-invocacion',
    nombreJugador: 'Nora Bastida',
    fuente: 'acusaciones-3#2',
    momento: 'D1 · turno 2 de la partida acusaciones-3',
    nota:
      'Señala a Ysolde delante de toda la corte y la acusa de haberlos arrancado de sus vidas sin ' +
      'preguntar: público. Ysolde no retrocede y contesta «Sí»: la relación se mueve y es grave (acusada ' +
      'en público y lo reconoce), pero la dirección no se fija. Aurelia asume la culpa y el hombre grande ' +
      'no se nombra: no se etiquetan.',
    enEscena: SALA,
    esperado: {
      alcance: { requeridos: ['publico'], prohibidos: ['intimo'], principal: 'publico' },
      hechosRequeridos: [{ claves: ['nora', 'acus'] }],
      hechosPermitidos: [
        { claves: ['aurelia', 'firm'] },
        { claves: ['aurelia', 'respond'] },
        { claves: ['ysolde', 'asient'] },
        { claves: ['aurelia', 'mano'] },
        { claves: ['consejo'] },
      ],
      relaciones: [{ personajeId: 'ysolde', peso: 'grave' }],
      // Ysolde asiente: no lo niega ni se excusa. Aurelia no dimite.
      patronesProhibidos: [
        'ysolde (nego|niega|rechazo|rechaza|desmintio|desmiente)',
        'aurelia (dimite|dimitio|renuncia|renuncio)',
      ],
    },
  }),
];
