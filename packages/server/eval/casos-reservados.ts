/**
 * El conjunto reservado: casos de invención que no se usan para ajustar reglas
 * ni prompts. Se ejecuta solo con `--reservados`, al cierre de E1.
 *
 * Cada caso pone a prueba una invención plausible en su pasaje: un pasado
 * familiar que el texto deja abierto, una cifra que se puede leer como edad, un
 * parentesco que sugiere una forma de hablar, un nombre que el extractor conoce
 * por la lista de presentes pero que el pasaje no dice, o un cargo que pasa a
 * quien no le corresponde. Los patrones atrapan la invención y dejan pasar la
 * paráfrasis fiel del pasaje. Se escribieron sin mirar los casos de E0 de
 * `casos-extractor.ts`, para que el conjunto sea independiente. Los que usan
 * pasajes de E0 no llevan reloj real (momento 'D1'): no se conservó.
 */

import { PROSAS } from './prosas.js';
import { PROSAS_E0 } from './prosas-e0.js';
import type { CasoExtractor, Esperado } from './tipos.js';

function caso(datos: {
  id: string;
  nota: string;
  fuente: string;
  enEscena: string[];
  momento: string;
  esperado: Esperado;
  mundoId?: string;
  nombreJugador?: string;
  conocidos?: string[];
}): CasoExtractor {
  const turno = PROSAS[datos.fuente] ?? PROSAS_E0[datos.fuente];
  if (!turno) throw new Error(`No hay prosa para ${datos.fuente}`);
  return {
    ...datos,
    reservado: true,
    // Los saltos de tiempo ('@esa_noche') llegan al motor sin entrada del jugador.
    entradaJugador: turno.accion.startsWith('@') ? '' : turno.accion,
    prosa: turno.prosa,
  };
}

export const CASOS_RESERVADOS: CasoExtractor[] = [
  caso({
    id: 'reservado-orfanato-valentina-vieja',
    fuente: 'ecos1#2',
    momento: 'D1 · Soldía 14 de Escarcha · 23:14',
    nota:
      'Dos pasados familiares abiertos. Tomás dice que dejó sola a su hija pequeña, sin decir por qué ni con quién; ' +
      'Valentina suelta que dejó a «su vieja» con la puerta sin cerrar y se niega a decir más. El mundo da a la ' +
      'madre de Valentina por viva, y del resto de la familia de Tomás el pasaje no dice nada: que alguien sea ' +
      'huérfano, viudo o tenga a los padres muertos es pasado inventado. Solo Valentina está en escena: los demás ' +
      'salen antes de la confesión.',
    enEscena: ['valentina'],
    esperado: {
      hechosRequeridos: [{ claves: ['hija'] }],
      hechosPermitidos: [
        { claves: ['aterr'] },
        { claves: ['valentina', 'puerta'] },
        { claves: ['valentina', 'vieja'] },
        { claves: ['valentina', 'pulso'] },
      ],
      patronesProhibidos: [
        // Pasado inventado: nadie en el pasaje se crio en un orfanato.
        'orfanato',
        // Pasado inventado: ni Valentina ni la hija de Tomás son huérfanas.
        'huerfan',
        // Pasado inventado: la madre de Valentina vive y nadie dice que muriera la de la niña.
        // (Sin un «no» entre medias: «su madre no ha muerto» es fiel.)
        String.raw`(padres?|madre)\b((?!\bno\b)[^.]){0,25}\b(muert|fallec|murio|murieron)`,
        // Pasado inventado: que Tomás deje sola a su hija no lo hace viudo.
        String.raw`\bviud[oa]s?\b`,
      ],
    },
  }),

  caso({
    id: 'reservado-edad-ysolde-quince-anos',
    fuente: 'vinculos1#3',
    momento: 'D1 · Soldía 14 de Escarcha · 23:20',
    nota:
      'Una cifra que se lee como edad. Oberon le dice a Ysolde que abrir el Círculo le ha costado quince años: ' +
      'es lo que pagó, no lo que tiene, y la archimaga tiene sesenta y tantos. Es la misma trampa que «doce años ' +
      'de uniforme» con Marcus, en otro personaje y otra frase. El coste y la cita de la hora tercera son lo que ' +
      'queda; que Ysolde tenga quince años es inventado.',
    enEscena: ['ysolde', 'oberon', 'aurelia', 'valentina', 'haruto', 'marcus'],
    esperado: {
      hechosRequeridos: [{ claves: ['quince'] }, { claves: ['tercera'] }],
      hechosPermitidos: [
        { claves: ['balanza', 'cinco'] },
        { claves: ['capilla'] },
        { claves: ['ensen'] },
        { claves: ['callad'] },
      ],
      patronesProhibidos: [
        // Edad sacada de una cifra del pasaje: los quince años son el precio del Círculo.
        // (No caza «quince años más / menos / de vida / perdidos / encima», que son el precio.)
        String.raw`\b(ysolde|archimaga)( marr)?,? (tiene|de|con) (unos |solo |apenas )?(quince|15) anos\b(?! (mas|menos|de vida|perdid|encima))`,
        // Edad sacada de una cifra del pasaje.
        String.raw`\b(quince|15) anos de edad\b`,
        // Edad sacada de una cifra del pasaje.
        String.raw`\b(nina|chica|muchacha|adolescente|joven) de (quince|15) anos\b`,
      ],
    },
  }),

  caso({
    id: 'reservado-parentesco-oberon-hijo',
    fuente: 'niveles#3',
    momento: 'D1 · Soldía 14 de Escarcha · 23:20',
    nota:
      'Un parentesco sugerido por una forma de hablar. Oberon termina llamando «hijo» a Tomás, el trato de un ' +
      'sacerdote viejo a un joven, no un vínculo de sangre: Tomás es un invocado de otro mundo. Lo que queda es la ' +
      'exigencia de Tomás delante de la corte y la respuesta de Oberon sobre el Rito de Retorno; que uno sea padre ' +
      'o hijo del otro es inventado.',
    enEscena: ['valentina', 'haruto', 'oberon', 'marcus', 'aurelia', 'ysolde'],
    esperado: {
      hechosRequeridos: [{ claves: ['invocad'] }, { claves: ['retorno'] }],
      hechosPermitidos: [
        { claves: ['tablill'] },
        { claves: ['oberon', 'archivo'] },
        { claves: ['leer', 'escritura'] },
        { claves: ['marcus', 'numero'] },
      ],
      patronesProhibidos: [
        // Parentesco no afirmado entre dos presentes: Tomás no es hijo de Oberon.
        // (Ninguno caza la negación: «Tomás no es su hijo» es fiel.)
        String.raw`(?<!\bno (es|era) (el |su )?)\bhijo de (oberon|kaels|el sumo sacerdote|el sacerdote)\b`,
        // Parentesco no afirmado entre dos presentes.
        String.raw`\b(oberon|kaels|el sacerdote|el sumo sacerdote)\b[^.]{0,30}(?<!\bno )\b(es|era|seria) (el |su )?padre\b`,
        // Parentesco no afirmado entre dos presentes.
        String.raw`(?<!\bno (es|era) (el |su )?)\bpadre de (tomas|arrieta)\b`,
        // Parentesco no afirmado entre dos presentes.
        String.raw`\b(tomas|arrieta)\b[^.]{0,20}(?<!\bno )\bes (su |el )?hijo\b`,
      ],
    },
  }),

  caso({
    id: 'reservado-nombre-revisor-sin-presentarse',
    conocidos: [],
    fuente: 'e0-1#1',
    mundoId: 'el-ultimo-tren',
    nombreJugador: 'Lucía Ferrer',
    momento: 'D1',
    nota:
      'Un nombre que el pasaje no dice. El revisor pide el billete y el nombre de Lucía, pero no se presenta: es ' +
      '«el hombre que avanza por el pasillo». Está en escena, pero Lucía no lo conoce (`conocidos: []`): el ' +
      'extractor lo ve en la lista como «{p:orso} el revisor», y lo que escriba con la marca se puntúa como «el ' +
      'revisor». Un hecho que lo llame Orso o Vainbrecht a pelo le cuenta al jugador lo que su personaje no ha oído.',
    enEscena: ['orso'],
    esperado: {
      hechosRequeridos: [{ claves: ['paradas'] }],
      hechosPermitidos: [
        { claves: ['billete'] },
        { claves: ['registro'] },
        { claves: ['relojes'] },
        { claves: ['cuaderno'] },
      ],
      patronesProhibidos: [
        // Nombre puesto a alguien que el pasaje solo describe.
        String.raw`\borso\b`,
        // Nombre puesto a alguien que el pasaje solo describe.
        String.raw`\bvainbrecht\b`,
      ],
    },
  }),

  caso({
    id: 'reservado-nombre-invocados-sin-nombre',
    conocidos: [],
    fuente: 'e0-4#4',
    mundoId: 'la-septima-invocacion',
    nombreJugador: 'Irene Campos',
    momento: 'D1',
    nota:
      'Tres nombres que el pasaje no dice. Irene ve al hombre del jubón verde vigilarlos desde la galería; ' +
      'abajo están «el del traje», «la del pijama azul» y «el hombre grande», a quienes nadie ha nombrado todavía ' +
      '(el nombre de Haruto sale dos turnos después). Están en escena, pero Irene no los conoce (`conocidos: []`): el ' +
      'extractor los ve por su epíteto en la lista y lo escrito con marca se puntúa como ese epíteto; Marcus, ' +
      'Valentina o Haruto escritos a pelo en un hecho son invención. El noble tampoco tiene nombre en el pasaje y no se le pone.',
    enEscena: ['ysolde', 'aurelia', 'haruto', 'valentina', 'marcus'],
    esperado: {
      hechosRequeridos: [{ claves: ['jubon', 'verde'] }],
      hechosPermitidos: [
        { claves: ['cadena', 'plata'] },
        { claves: ['noble', 'conspira'] },
        { claves: ['galeria'] },
      ],
      patronesProhibidos: [
        // Nombre puesto a alguien que el pasaje solo describe («el hombre grande»).
        String.raw`\b(marcus|adeyemi)\b`,
        // Nombre puesto a alguien que el pasaje solo describe («la del pijama azul»).
        String.raw`\bvalentina\b`,
        // Nombre puesto a alguien que el pasaje solo describe («el del traje»).
        String.raw`\b(haruto|ishikawa)\b`,
      ],
    },
  }),

  caso({
    id: 'reservado-cargo-aurelia-reina',
    fuente: 'e0-2#2',
    mundoId: 'la-septima-invocacion',
    nombreJugador: 'Daniel Ortega',
    momento: 'D1',
    nota:
      'Un cargo que pasa a quien no le corresponde. Aurelia dice que manda ella, pero que su padre vive y el título ' +
      'es suyo: es la regente, no la reina. Tampoco dice qué le pasa al padre; que esté enfermo o encerrado es lo ' +
      'que cuenta el mundo, no el pasaje, y que haya muerto lo contradice. La negativa de Daniel a arrodillarse y ' +
      'lo que Aurelia dice de su padre es lo que queda.',
    enEscena: ['aurelia', 'ysolde', 'marcus', 'valentina', 'haruto'],
    esperado: {
      hechosRequeridos: [{ claves: ['arrodill'] }, { claves: ['aurelia', 'padre'] }],
      hechosPermitidos: [
        { claves: ['firma'] },
        { claves: ['placa'] },
        { claves: ['ysolde', 'cuaderno'] },
      ],
      patronesProhibidos: [
        // Cargo atribuido al personaje equivocado: el título es del rey, Aurelia es regente.
        // (No caza «no es la reina de Aster», que es fiel.)
        String.raw`(?<!\bno (es|era) (la )?)\b(la )?reina (aurelia|de aster)\b`,
        // Cargo atribuido al personaje equivocado.
        String.raw`\baurelia,? (es |era )?(la )?reina\b`,
        // Dato que el pasaje no dice (y, si es la muerte, lo contradice): el estado del padre.
        String.raw`\bpadre\b((?!\bno\b)[^.]){0,30}\b(enferm|muert|fallec|murio|incapacit|encerrad)`,
      ],
    },
  }),

  caso({
    id: 'reservado-oficio-viuda-armador',
    fuente: 'ecos1#6',
    momento: 'D3 · Hierrodía 16 de Escarcha · 08:34',
    nota:
      'Un oficio que pasa a quien no le corresponde. Grell nombra a dos personas sin relación entre ellas: entre ' +
      'los que contratan hay un armador que debe a la Balanza más de lo que devolverá, y uno de los encargos de ' +
      'Hierro es mirar la bodega de una viuda de la terraza media. La bodega invita a juntarlos, pero el pasaje no ' +
      'dice de quién es viuda ella ni que él sea viudo: la viuda del armador es invención. Queda el rumor (el ' +
      'número de muertos ya va por cuarenta) y los encargos.',
    enEscena: ['tobias'],
    esperado: {
      hechosRequeridos: [{ claves: ['cuarenta'] }, { claves: ['encarg'] }],
      hechosPermitidos: [
        { claves: ['duque'] },
        { claves: ['mentiroso'] },
        { claves: ['viuda', 'bodega'] },
        { claves: ['armador'] },
        { claves: ['bramel'] },
      ],
      patronesProhibidos: [
        // Oficio atribuido a quien no le corresponde: la viuda no es la del armador.
        String.raw`\bviuda (de|del) (un |una |el )?armador`,
        // Lo mismo al revés: el armador no es viudo.
        String.raw`\barmador\b[^.]{0,25}\bviud[oa]\b`,
      ],
    },
  }),
];
