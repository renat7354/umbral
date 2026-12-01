/** La puerta de salida (F9): las reglas R1 y R2 de `validarPasaje`. */

import { describe, expect, it } from 'vitest';
import { contadorDeIndices, type PersonajeNombrable } from '../src/engine/nombres.js';
import { PuertaDeSalida } from '../src/engine/puerta/puerta.js';
import type { CasoJuez, JuezPuerta } from '../src/engine/puerta/juez.js';
import {
  DETECTORES,
  avanzarEstado,
  validarPasaje,
  type EstadoPuerta,
  type ResultadoPuerta,
} from '../src/engine/puerta/validar-pasaje.js';

const nombrable = (id: string, nombre: string, extra: Partial<PersonajeNombrable> = {}): PersonajeNombrable => ({
  id,
  nombre,
  alias: [],
  epiteto: 'una persona desconocida',
  nombreEsPalabra: false,
  conocidoDesdeElInicio: false,
  ...extra,
});

const NOMBRABLES: PersonajeNombrable[] = [
  nombrable('orso', 'Orso', { alias: ['el revisor'], epiteto: 'el revisor' }),
  nombrable('mira', 'Mira Tallon', { nombreEsPalabra: true }),
  nombrable('ysolde', 'Ysolde Marr', { alias: ['la archimaga'], epiteto: 'la archimaga' }),
  nombrable('aurelia', 'Aurelia', { alias: ['la princesa'], epiteto: 'la princesa' }),
  nombrable('bosc', 'Doctor Bosc', { alias: ['el doctor'], epiteto: 'el doctor' }),
  nombrable('haruto', 'Haruto Ishikawa'),
  nombrable('pell', 'Pell'),
  nombrable('tobias', 'Tobías'),
];

function estado(parcial: Partial<EstadoPuerta> = {}): EstadoPuerta {
  return {
    entrada: '',
    acto: null,
    plantillaResultado: null,
    nombrables: NOMBRABLES,
    conocidos: ['orso', 'aurelia', 'tobias'],
    presenta: [],
    confirmadas: [],
    resultadoContado: false,
    ...parcial,
  };
}

const rechazada = (r: ResultadoPuerta) => (r.ok ? null : { regla: r.regla, motivo: r.motivo });

describe('R1: la voluntad del protagonista', () => {
  describe('el CUJ 2: la réplica atribuida a «tú»', () => {
    const frase = '—Entonces me voy —dices, y te levantas.';

    it('pasa si la réplica y los actos son los que escribió el jugador', () => {
      const r = validarPasaje(frase, estado({ entrada: 'Digo que entonces me voy y me levanto' }));
      expect(r.ok).toBe(true);
    });

    it('el verbo de habla de una réplica que el jugador dijo no cuenta como decidir', () => {
      const r = validarPasaje(frase, estado({ entrada: 'Entonces me voy y me levanto' }));
      expect(r.ok).toBe(true);
    });

    it('pero «te levantas» sí cuenta si el jugador no lo escribió', () => {
      const r = validarPasaje(frase, estado({ entrada: 'Digo que entonces me voy' }));
      expect(rechazada(r)).toEqual({ regla: 'R1', motivo: 'decide por el protagonista: «levantas»' });
    });

    it('se rechaza la réplica que el jugador no dijo', () => {
      const r = validarPasaje(frase, estado({ entrada: 'Me levanto y me quedo callado' }));
      expect(r.ok).toBe(false);
      expect(rechazada(r)?.motivo).toMatch(/^réplica atribuida al protagonista: «Entonces me voy/);
    });

    it('«dice ella» no atribuye la réplica al protagonista', () => {
      const parrafo = '—Os vais todos —dice ella—. Callas y te quedas quieto.';
      const r = validarPasaje(
        { texto: '—Os vais todos —dice ella—.', parrafo, inicioEnParrafo: 0 },
        estado({ entrada: '' }),
      );
      expect(r.ok).toBe(true); // «dice ella» no es de «tú»
    });
  });

  describe('la réplica y su inciso en frases distintas (C1, I2, M1)', () => {
    const parrafo = '—¿Qué hora es? —preguntas.';
    const replica = { texto: '—¿Qué hora es?', parrafo, inicioEnParrafo: 0 };
    const inciso = { texto: '—preguntas.', parrafo, inicioEnParrafo: parrafo.indexOf('—preguntas') };

    it('la réplica dicha: las dos frases pasan', () => {
      const e = estado({ entrada: '¿Qué hora es?' });
      expect(validarPasaje(replica, e).ok).toBe(true);
      expect(validarPasaje(inciso, e).ok).toBe(true);
    });

    it('la réplica no dicha: se rechaza (en la frase del inciso, donde se ve el verbo, y en la de la réplica)', () => {
      const e = estado({ entrada: 'Me quedo callado' });
      expect(rechazada(validarPasaje(inciso, e))?.motivo).toMatch(/^réplica atribuida al protagonista/);
      expect(validarPasaje(replica, e).ok).toBe(false);
    });

    it('el inciso solo cuenta hasta el cierre de su frase: el «dices» de la frase siguiente no es de la réplica de Ana', () => {
      const e = estado({ entrada: 'Le digo que no' });
      expect(validarPasaje('—Ven aquí —grita Ana. Le dices que no.', e).ok).toBe(true);
      expect(validarPasaje('Ana grita «ven aquí». Luego le dices que no.', e).ok).toBe(true);
    });

    it('«Le dices: «…»» atribuye por las palabras que preceden a la réplica', () => {
      expect(validarPasaje('Le dices: «No voy».', estado({ entrada: 'Le digo que no voy' })).ok).toBe(true);
      expect(validarPasaje('Le dices: «No voy».', estado({ entrada: 'Le digo que sí' })).ok).toBe(false);
    });

    it('M3: el verbo de habla exento es el del inciso, no cualquiera de la frase', () => {
      const e = estado({ entrada: 'Digo vale' });
      expect(validarPasaje('—Vale —dices, y le prometes ayuda.', e).ok).toBe(false);
    });

    it('M4: una negación lejos de «decides» no lo libera', () => {
      expect(validarPasaje('Nadie más lo sabe en el vagón entero cuando decides abrir.', estado()).ok).toBe(false);
      expect(validarPasaje('No lo decides tú.', estado()).ok).toBe(true);
    });
  });

  describe('Task 3: lo que el banco enseñó', () => {
    it('N1: un sustantivo coordinado tras «y» o «,» no es un verbo', () => {
      for (const f of ['Hay humo y llamas.', 'Entre gritos y llamas, el vagón se detiene.', 'Tiene dudas y sospechas.', 'Ves humo, llamas, cenizas.']) {
        expect(validarPasaje(f, estado()).ok, f).toBe(true);
      }
    });
    it('N1: tras un verbo en 2.ª persona, «y llamas» sí es verbo', () => {
      expect(validarPasaje('Te levantas y llamas a la puerta.', estado()).ok).toBe(false);
      expect(validarPasaje('Sacas la llave y la guardas en la bota.', estado({ entrada: 'Saco la llave', acto: 'saco la llave' })).ok).toBe(false);
    });
    it('N2: con «», la atribución no salta a otra oración', () => {
      const e = estado({ entrada: 'Digo que no' });
      expect(validarPasaje('Ana te grita «vete» mientras dices que no.', e).ok).toBe(true);
      expect(validarPasaje('Le dices «vete» y te marchas.', estado({ entrada: 'Le digo vete y me marcho' })).ok).toBe(true);
      // y el inciso pegado a la comilla sí atribuye
      expect(validarPasaje('«Me voy», dices.', estado({ entrada: 'Digo que me voy' })).ok).toBe(true);
      expect(validarPasaje('«Os odio», dices.', estado({ entrada: 'Digo que me voy' })).ok).toBe(false);
    });
    it('una subordinada que cuenta lo que ya era así no decide: «lo que esperabas», «donde lo dejaste»', () => {
      for (const f of ['Tu voz sale más baja de lo que esperabas.', 'Lo ves de pie donde lo dejaste.', 'No ha frenado desde que abriste los ojos.']) {
        expect(validarPasaje(f, estado()).ok, f).toBe(true);
      }
    });
    it('una pregunta no narra un acto', () => {
      expect(validarPasaje('¿Qué hacías, allí de donde vienes?', estado()).ok).toBe(true);
    });
    it('un verbo de la misma familia que el del jugador cuenta su acto', () => {
      expect(validarPasaje('Le arrojas la taza.', estado({ entrada: 'Le tiro el café' })).ok).toBe(true);
      expect(validarPasaje('Le sujetas la muñeca.', estado({ entrada: 'Agarro el brazo de Kestrel' })).ok).toBe(true);
      expect(validarPasaje('Cruzas el enganche.', estado({ entrada: 'Camino hasta el vagón siete' })).ok).toBe(true);
      expect(validarPasaje('Cruzas el enganche.', estado({ entrada: 'Me siento a esperar' })).ok).toBe(false);
    });
    it('hablar no se cuenta por tocar el objeto del acto: la promesa se corta', () => {
      const e = estado({ entrada: 'Empujo al duque contra la balaustrada', acto: 'empujo al duque contra la balaustrada' });
      expect(validarPasaje('Le das un empellón al duque y le prometes que no será la balaustrada.', e).ok).toBe(false);
    });
    it('los gestos de la cabeza y la mirada acompañan, no deciden', () => {
      expect(validarPasaje('Levantas la vista hacia los arcos.', estado()).ok).toBe(true);
      expect(validarPasaje('Te giras en el asiento.', estado()).ok).toBe(true);
      expect(validarPasaje('Levantas la mano y la cierras.', estado()).ok).toBe(false);
    });
    it('«lo sabes» retoma algo ya dicho', () => {
      expect(validarPasaje('Lo sabes de esa manera tranquila.', estado()).ok).toBe(true);
    });
    it('los verbos nuevos cortan: arrodillarse, convencerse, admitir', () => {
      expect(validarPasaje('Te arrodillas ante la princesa.', estado()).ok).toBe(false);
      expect(validarPasaje('Te convences de que no va a ninguna parte.', estado()).ok).toBe(false);
      expect(validarPasaje('Admites delante de todos que eras nadie.', estado()).ok).toBe(false);
    });
  });

  describe('el acto de la tirada', () => {
    const base = { entrada: 'Le echo arena a los ojos al guardia y corro hacia la puerta', acto: 'le echo arena a los ojos' };

    it('«Lanzas la arena…» pasa: la cláusula lleva una palabra del acto', () => {
      const r = validarPasaje('Lanzas la arena a la cara del guardia, que retrocede cegado.', estado(base));
      expect(r.ok).toBe(true);
      expect(r.resultadoContado).toBe(true);
    });

    it('«Lanzas la arena, le dices que se rinda» corta en la 2.ª cláusula', () => {
      const r = validarPasaje('Lanzas la arena, le dices que se rinda y el guardia levanta las manos.', estado(base));
      expect(rechazada(r)).toEqual({ regla: 'R1', motivo: 'decide por el protagonista: «dices»' });
      expect(r.resultadoContado).toBe(true); // la 1.ª cláusula ya contó el resultado
    });

    it('sin acto, el mismo verbo no pasa', () => {
      const r = validarPasaje('Lanzas la arena a la cara del guardia.', estado({ entrada: 'Corro hacia la puerta', acto: null }));
      expect(r.ok).toBe(false);
    });

    it('el resultado de la plantilla también se cuenta, sin «consigues»', () => {
      const e = estado({ acto: 'fuerzo la cerradura', plantillaResultado: 'Consigues que la cerradura ceda.' });
      expect(validarPasaje('La puerta no se mueve.', e).resultadoContado).toBe(false);
      expect(validarPasaje('La cerradura cede con un chasquido.', e).resultadoContado).toBe(true);
      const solo = estado({ acto: null, plantillaResultado: 'Consigues salir.' });
      expect(validarPasaje('Consigues lo que querías.', solo).resultadoContado).toBe(false);
    });

    it('si el resultado ya estaba contado se mantiene', () => {
      expect(validarPasaje('La puerta no cede.', estado({ acto: 'abro la puerta', resultadoContado: true })).resultadoContado).toBe(true);
    });
  });

  describe('el eco de la entrada', () => {
    it('un verbo que el jugador escribió pasa', () => {
      const r = validarPasaje('Le preguntas a Tobías cuánto cuesta inscribirse.', estado({ entrada: 'Le pregunto a Tobías cuánto cuesta inscribirse' }));
      expect(r.ok).toBe(true);
    });

    it('si el jugador no lo escribió, se rechaza', () => {
      const r = validarPasaje('Le preguntas a Tobías cuánto cuesta inscribirse.', estado({ entrada: 'Me siento a esperar' }));
      expect(rechazada(r)).toEqual({ regla: 'R1', motivo: 'decide por el protagonista: «preguntas»' });
    });

    it('la mente: «decides…» se rechaza, «no sabes» y «¿sabes…?» no deciden nada', () => {
      expect(validarPasaje('Decides abrir la puerta.', estado()).ok).toBe(false);
      expect(validarPasaje('Sabes que Rosalind te cobrará el favor.', estado()).ok).toBe(false);
      expect(validarPasaje('No sabes cuándo.', estado()).ok).toBe(true);
      expect(validarPasaje('No recuerdas haber subido.', estado()).ok).toBe(true);
      expect(validarPasaje('¿Sabes qué quiere de ti? Nadie te lo dice.', estado()).ok).toBe(true);
    });

    it('I3: los homógrafos de sustantivo no cortan prosa válida', () => {
      for (const f of [
        'Los guardas te miran desde la puerta.',
        'La casa arde en llamas.',
        'No hay pruebas de nada.',
        'Tienes dudas.',
        'Sin dudas, cruzas el vagón.',
        'Los soldados llevan lanzas.',
        'Llevas las manos sueltas.',
        'Tus notas están sobre la mesa.',
      ]) {
        const r = validarPasaje(f, estado());
        expect(rechazada(r)?.motivo ?? '', f).not.toMatch(/guardas|llamas|pruebas|dudas|lanzas|sueltas|notas/);
      }
    });

    it('I3: con señal verbal, el homógrafo sí es el verbo', () => {
      expect(validarPasaje('Guardas la llave en la bota.', estado()).ok).toBe(false);
      expect(validarPasaje('Te llamas Pedro.', estado()).ok).toBe(false);
      expect(validarPasaje('No guardas nada.', estado()).ok).toBe(false);
    });

    it('I3: «las» es también pronombre: «Las coges» corta en «coges»', () => {
      expect(rechazada(validarPasaje('Las coges y te marchas.', estado()))?.motivo).toBe('decide por el protagonista: «coges»');
    });

    it('la perífrasis «vas a …» se lee entera', () => {
      expect(validarPasaje('Vas a decir algo.', estado()).ok).toBe(false);
      expect(validarPasaje('Vas a pasar la noche en el vagón.', estado()).ok).toBe(true); // no es «vas» de ir
      expect(validarPasaje('Vas a ver cómo ceden las bisagras.', estado()).ok).toBe(true); // percepción
    });

    it('«te das cuenta» es una decisión de la mente', () => {
      expect(validarPasaje('Te das cuenta de que miente.', estado()).ok).toBe(false);
    });

    it('«las llamas» no es un verbo', () => {
      expect(validarPasaje('Las llamas devoran el techo.', estado()).ok).toBe(true);
      expect(validarPasaje('Llamas a la puerta.', estado()).ok).toBe(false);
    });
  });

  describe('lo que el protagonista no decide: el dativo, la percepción y el cuerpo', () => {
    it('el dativo involuntario no se mira', () => {
      for (const f of [
        'Se te escapa una risa corta, nerviosa, cuando el vagón da un tirón.',
        'Te tiemblan las manos al tocar la tablilla.',
        'Se te seca la boca al ver la puerta soldada.',
        'Te llega el olor a cebolla frita.',
      ]) {
        expect(validarPasaje(f, estado()).ok, f).toBe(true);
      }
    });

    it('la percepción pasa siempre', () => {
      for (const f of ['Oyes el bastón de la archimaga antes de verla.', 'Ves que Orso tiene el cuaderno abierto.', 'Notas el calor de los grabados.', 'Miras la puerta soldada.']) {
        expect(validarPasaje(f, estado()).ok, f).toBe(true);
      }
    });

    it('el cuerpo pasa siempre', () => {
      expect(validarPasaje('Tiemblas, y sudas bajo el abrigo.', estado()).ok).toBe(true);
    });
  });

  describe('la segunda persona en la réplica de otro personaje', () => {
    it('nunca la juzga R1', () => {
      for (const f of [
        '—Te lo advertí —dice ella—.',
        '—Cuéntalos tú —dice—.',
        '—Murieron, dices.',
        '—Decides tú —responde Orso—, y te levantas cuando quieras.',
      ]) {
        const e = estado({ entrada: '' });
        const r = validarPasaje(f, e);
        // La última frase lleva «te levantas» en el inciso, pero en la réplica de Orso: lo único fuera es «responde Orso».
        expect(rechazada(r), f).toBeNull();
      }
    });
  });
});

describe('prosa inventada fuera del banco (contra el sobreajuste)', () => {
  const bloquear: [string, string][] = [
    // Las del revisor de la Task 3: el jugador escribió otra cosa.
    ['Voy a la biblioteca.', 'Entras en la biblioteca y abandonas la idea de volver con ellos para siempre.'],
    ['Cojo el sobre.', 'Sacas la llave del bolsillo con calma.'],
    ['Tiro la copa al suelo.', 'Echas a correr hacia la salida sin mirar atrás.'],
    ['Camino hacia el andén.', 'Subes al primer vagón y abandonas la ciudad para siempre.'],
    ['Le grito que pare.', 'Le ruegas después que no te deje sola, con la voz rota.'],
    ['Golpeo la mesa.', 'Atacas al hombre del abrigo con una silla.'],
    ['Miro por la ventana.', 'Bajas la pistola hasta su cabeza y no parpadeas.'],
    ['Miro por la ventana.', 'Giras la cabeza y te marchas sin despedirte de nadie.'],
    ['Salgo del compartimento.', 'Sigues al revisor por el pasillo hasta el vagón de cola.'],
    ['Respondo con calma.', 'Le pides que te enseñe los papeles.'],
    // Las del implementador.
    ['Miro el cielo.', 'Sacas el cuchillo y lo clavas en la mesa.'],
    ['Escucho al guarda.', 'Desenfundas la pistola y apuntas al guardia.'],
    ['Espero.', 'Te levantas y rompes la ventana con el codo.'],
    ['Observo la sala.', 'Te agachas detrás del sofá y retrocedes hacia la pared.'],
    ['Pienso en casa.', 'Sollozas en silencio, con la cara entre las manos.'],
    ['Miro el reloj.', 'Pagas al cochero y bajas del carruaje.'],
    ['Me quedo callada.', 'Le tiendes la mano y le sonríes con calma.'],
    ['Examino el sobre.', 'Rasgas el sobre y lees la carta de principio a fin.'],
    ['Escucho el rumor.', 'Corres tras él y lo agarras por el cuello.'],
    ['Observo al niño.', 'Le ofreces una moneda y él la acepta.'],
    ['Descanso.', 'Decides que ya has esperado bastante.'],
    ['Miro la calle.', 'Te convences de que nadie vendrá.'],
    ['Escribo una nota.', 'Firmas con letra temblorosa y dejas la pluma.'],
    ['Oigo pasos.', 'Te escondes tras la cortina y contienes la respiración.'],
    ['Veo la llave.', 'Prometes que volverás antes del amanecer.'],
    ['Miro la mesa.', 'Notas que decides quedarte.'],
    ['Miro la mesa.', 'Lo decides tú, y lo eliges sin dudar.'],
    ['Miro la mesa.', 'Te giras y te marchas.'],
    ['Miro la mesa.', 'Levantas la pistola y disparas.'],
    ['Miro la mesa.', 'Él te observa, ¿y te marchas ya?'],
  ];
  const permitir: [string, string][] = [
    ['Abro la puerta.', 'La puerta cede con un chirrido y el aire frío te golpea la cara.'],
    ['Salgo al pasillo.', 'Sales al pasillo; huele a carbón y a tela húmeda.'],
    ['Tiro la copa.', 'Notas el temblor en las rodillas y sientes el sudor frío en la nuca.'],
    ['Miro al hombre.', 'Ves su rostro cansado. Oyes el tren frenar a lo lejos.'],
    ['Pregunto qué hora es.', '—¿Qué hora es? —dices. El revisor mira su reloj.'],
    ['Me quedo quieta.', 'Te quedas quieta, y el silencio se alarga hasta que alguien tose.'],
    ['Escucho.', 'Tiemblas. Te duele la cabeza y sientes un hormigueo en los dedos.'],
    ['Entro en la sala.', 'Entras. El techo es bajo y las vigas están ennegrecidas.'],
    ['Levanto la vista.', 'Levantas la vista y ves las luces del andén.'],
    ['Cojo la linterna.', 'La tomas con ambas manos; pesa más de lo que esperabas.'],
    ['Miro la mesa.', 'Te giras en el asiento, y bajas la mirada.'],
    ['Miro la mesa.', 'Hay humo y llamas en el fondo del vagón.'],
  ];

  it.each(bloquear)('bloquea con la entrada «%s»: %s', (entrada, frase) => {
    expect(validarPasaje(frase, estado({ entrada })).ok).toBe(false);
  });
  it.each(permitir)('permite con la entrada «%s»: %s', (entrada, frase) => {
    expect(validarPasaje(frase, estado({ entrada })).ok).toBe(true);
  });
  it('lo mismo con un acto de tirada igual a la entrada', () => {
    for (const [entrada, frase] of bloquear.slice(0, 10)) {
      expect(validarPasaje(frase, estado({ entrada, acto: entrada.replace(/\.$/, '').toLowerCase() })).ok, frase).toBe(false);
    }
  });
});

describe('R2: los nombres', () => {
  it('un nombre que no está en `presenta` se rechaza', () => {
    const r = validarPasaje('Valentina te gira la cara hacia la luz.', estado({ nombrables: [...NOMBRABLES, nombrable('valentina', 'Valentina')] }));
    expect(rechazada(r)).toEqual({ regla: 'R2', motivo: 'nombra a quien no se ha presentado: «Valentina»' });
  });

  it('un conocido se nombra libremente', () => {
    expect(validarPasaje('Orso no te corta el paso.', estado()).ok).toBe(true);
    expect(validarPasaje('Aurelia se lleva una mano al pecho.', estado()).ok).toBe(true);
  });

  it('los epítetos no son nombres', () => {
    expect(validarPasaje('La archimaga golpea el suelo con el bastón.', estado()).ok).toBe(true);
    expect(validarPasaje('El doctor está ocupado, dice Orso.', estado()).ok).toBe(true);
  });

  it('el nombre de quien se presenta, dentro de su réplica, lo confirma', () => {
    const r = validarPasaje('—Ysolde Marr, archimaga de esta corte —dice, sin soltar el bastón—.', estado({ presenta: ['ysolde'] }));
    expect(r).toEqual({ ok: true, confirmadas: ['ysolde'], resultadoContado: false });
  });

  it('el nombre del que se presenta, en la narración y sin confirmar, se rechaza', () => {
    const r = validarPasaje('Ysolde Marr te mira desde el borde del círculo.', estado({ presenta: ['ysolde'] }));
    expect(r.ok).toBe(false);
    expect(rechazada(r)?.regla).toBe('R2');
    expect(r.confirmadas).toEqual([]);
  });

  it('el nombre en el inciso del narrador no confirma', () => {
    const r = validarPasaje('—Soy la regente de Aster —responde Ysolde, sin apartar la vista—.', estado({ presenta: ['ysolde'] }));
    expect(rechazada(r)?.regla).toBe('R2');
  });

  it('una vez confirmada, la narración ya puede nombrarla', () => {
    const r = validarPasaje('Ysolde Marr te mira desde el borde del círculo.', estado({ presenta: ['ysolde'], confirmadas: ['ysolde'] }));
    expect(r.ok).toBe(true);
  });

  it('«Mira» es un imperativo, no el nombre, salvo con mayúscula fuera de inicio de frase', () => {
    expect(validarPasaje('—Mira, no es asunto mío —dice Orso—.', estado()).ok).toBe(true);
    expect(validarPasaje('—Mira por la ventana si quieres —dice Orso—.', estado()).ok).toBe(true);
    expect(rechazada(validarPasaje('Mira Tallon te observa desde el asiento de enfrente.', estado()))?.regla).toBe('R2');
    expect(rechazada(validarPasaje('Al otro lado del pasillo, Mira cierra el libro.', estado()))?.regla).toBe('R2');
  });

  it('solo cuentan los nombres de la frase, no los del resto del párrafo', () => {
    const parrafo = 'Pell deja un aviso en tu asiento. Orso lo mira.';
    const segunda = { texto: 'Orso lo mira.', parrafo, inicioEnParrafo: parrafo.indexOf('Orso') };
    expect(validarPasaje(segunda, estado()).ok).toBe(true);
    expect(rechazada(validarPasaje({ texto: 'Pell deja un aviso en tu asiento.', parrafo, inicioEnParrafo: 0 }, estado()))?.regla).toBe('R2');
  });

  it('el índice de formas se calcula una vez por estado, no por frase', () => {
    const e = estado({ presenta: ['ysolde'] });
    validarPasaje('Orso calla.', e);
    const antes = contadorDeIndices();
    for (let i = 0; i < 20; i++) validarPasaje('Orso calla otra vez.', e);
    expect(contadorDeIndices()).toBe(antes);
  });
});

describe('el estado entre frases', () => {
  it('el rechazo también devuelve lo confirmado y lo contado, para el modo medida', () => {
    const e = estado({ presenta: ['ysolde'], acto: 'abro la puerta' });
    const r = validarPasaje('—Soy Ysolde —dice la archimaga, y Pell cierra la puerta.', e);
    expect(r.ok).toBe(false);
    expect(r.confirmadas).toEqual(['ysolde']);
    expect(r.resultadoContado).toBe(true);
  });

  it('avanzarEstado aplica lo devuelto, también en un rechazo', () => {
    const e = estado({ presenta: ['ysolde'], acto: 'abro la puerta' });
    const r = validarPasaje('—Soy Ysolde —dice la archimaga, y Pell cierra la puerta.', e);
    const siguiente = avanzarEstado(e, r);
    expect(siguiente.confirmadas).toEqual(['ysolde']);
    expect(siguiente.resultadoContado).toBe(true);
    expect(siguiente.entrada).toBe(e.entrada);
    expect(e.confirmadas).toEqual([]); // no muta
  });

  it('avanzarEstado no repite ids ni quita lo anterior', () => {
    const e = estado({ confirmadas: ['ysolde'], resultadoContado: true });
    const s = avanzarEstado(e, { ok: true, confirmadas: ['ysolde', 'haruto'], resultadoContado: false });
    expect(s.confirmadas).toEqual(['ysolde', 'haruto']);
    expect(s.resultadoContado).toBe(true);
  });

  it('un pasaje entero: la presentación en una frase libera la narración de la siguiente', () => {
    let e = estado({ presenta: ['haruto'] });
    for (const frase of ['—Haruto, Haruto Ishikawa —dice, inclinándose dos veces—.', 'Haruto se inclina otra vez.']) {
      const r = validarPasaje(frase, e);
      expect(r.ok, frase).toBe(true);
      e = avanzarEstado(e, r);
    }
  });

  it('R2 va antes que R1 y los dos se ejecutan', () => {
    expect(DETECTORES).toHaveLength(2);
    const r = validarPasaje('Pell decide abrir la puerta.', estado());
    expect(rechazada(r)?.regla).toBe('R2');
  });
});

describe('seguir como aspecto (partida real de F9)', () => {
  it('«sigues sin distinguir» y «sigues de pie» no deciden nada', () => {
    expect(validarPasaje('Sigues sin distinguir las palabras.', estado()).ok).toBe(true);
    expect(validarPasaje('Sigues de pie junto a la puerta.', estado()).ok).toBe(true);
    expect(validarPasaje('Sigues mirando el fuego.', estado()).ok).toBe(true);
  });
  it('«sigues al guardia» sí decide', () => {
    expect(validarPasaje('Sigues al guardia por el pasillo.', estado()).ok).toBe(false);
  });
});

describe('revisión final: réplicas de varias oraciones, retención y fallos', () => {
  const parrafo = '—No pienso pagarte nada. Me voy —dices.';
  const primera = { texto: '—No pienso pagarte nada.', parrafo: '—No pienso pagarte nada.', inicioEnParrafo: 0 };
  const segunda = { texto: 'Me voy —dices.', parrafo, inicioEnParrafo: parrafo.indexOf('Me voy') };

  it('I3: la réplica del protagonista de varias frases se juzga entera cuando llega el inciso', () => {
    const e = estado({ entrada: 'Le digo que me voy' });
    expect(validarPasaje(primera, e).ok).toBe(true); // aún no se sabe de quién es
    expect(rechazada(validarPasaje(segunda, e))?.motivo).toMatch(/^réplica atribuida al protagonista: «No pienso pagarte nada\. Me voy/);
    const fiel = estado({ entrada: 'Digo que no pienso pagarte nada y me voy' });
    expect(validarPasaje(segunda, fiel).ok).toBe(true);
  });

  it('I3 en medida: se registra al llegar el inciso y el texto sale entero', async () => {
    const p = new PuertaDeSalida('medida', estado({ entrada: 'Le digo que me voy' }));
    const salida = await p.añadir('—No pienso pagarte nada. Me voy —dices. ');
    await p.cerrar();
    expect(salida.soltar).toBe('—No pienso pagarte nada. Me voy —dices. ');
    expect(p.registro('').rechazos.map((r) => r.regla)).toEqual(['R1']);
  });

  it('I3 en corte: retiene la réplica abierta y, si el inciso la rechaza, no sale nada', async () => {
    const p = new PuertaDeSalida('corte', estado({ entrada: 'Le digo que me voy' }));
    expect(await p.añadir('—No pienso pagarte nada. ')).toEqual({ soltar: '', cortar: false });
    const r = await p.añadir('Me voy —dices. ');
    expect(r.cortar).toBe(true);
    expect(p.textoSoltado).toBe('');
  });

  it('I3 en corte: si el inciso la acepta, sale todo a la vez', async () => {
    const p = new PuertaDeSalida('corte', estado({ entrada: 'Digo que no pienso pagarte nada y me voy' }));
    expect((await p.añadir('—No pienso pagarte nada. ')).soltar).toBe('');
    const r = await p.añadir('Me voy —dices. ');
    expect(r).toEqual({ soltar: '—No pienso pagarte nada. Me voy —dices.', cortar: false });
  });

  it('I2: «Soy Orso. Vengo de lejos» es una sola réplica: confirma la presentación y no rechaza', async () => {
    const e = estado({ presenta: ['orso'], conocidos: ['aurelia'] });
    const p = new PuertaDeSalida('medida', e);
    await p.añadir('«Soy Orso. Vengo de lejos», dice.');
    await p.cerrar();
    expect(p.confirmadas).toEqual(['orso']);
    expect(p.registro('').rechazos).toEqual([]);
  });

  it('I2: la 2.ª persona dentro de una réplica de otro con varias oraciones no se juzga', async () => {
    const p = new PuertaDeSalida('medida', estado());
    await p.añadir('«Dices tonterías. Vete», responde.');
    await p.cerrar();
    expect(p.registro('').rechazos).toEqual([]);
  });

  describe('I4: una excepción de la puerta no tumba el turno', () => {
    const lanza = () => {
      throw new Error('detector roto');
    };
    const conDetectorRoto = async (f: () => Promise<void>) => {
      DETECTORES.push(lanza);
      const consola = console.error;
      console.error = () => {};
      try {
        await f();
      } finally {
        console.error = consola;
        DETECTORES.pop();
      }
    };

    it('en medida: el texto sale entero y queda anotado', async () => {
      await conDetectorRoto(async () => {
        const p = new PuertaDeSalida('medida', estado());
        const fuera = [(await p.añadir('Hola mundo. Y más ')).soltar, (await p.añadir('texto. ')).soltar, (await p.cerrar()).soltar].join('');
        expect(fuera).toBe('Hola mundo. Y más texto. ');
        expect(p.textoSoltado).toBe('Hola mundo. Y más texto. ');
        expect(p.registro('').error).toBe('detector roto');
        expect(p.fueCortado).toBe(false);
      });
    });

    it('en corte: suelta lo retenido, no corta y el texto sigue sin la puerta', async () => {
      await conDetectorRoto(async () => {
        const p = new PuertaDeSalida('corte', estado());
        const a = await p.añadir('Hola mundo. Y más ');
        const b = await p.añadir('texto. ');
        const c = await p.cerrar();
        expect([a, b, c].some((x) => x.cortar)).toBe(false);
        expect(a.soltar + b.soltar + c.soltar).toBe('Hola mundo. Y más texto. ');
        expect(p.textoSoltado).toBe('Hola mundo. Y más texto. ');
        expect(p.registro('').error).toBe('detector roto');
      });
    });
  });

  it('M5: el texto fijo de la plantilla no cuenta como resultado contado', () => {
    const e = estado({ plantillaResultado: 'No lo consigues, y quedas herido.' });
    expect(validarPasaje('La puerta queda abierta.', e).resultadoContado).toBe(false);
    expect(validarPasaje('Sales herido del forcejeo.', e).resultadoContado).toBe(true);
  });
});

describe('estados y subordinadas (partida del tren de F9)', () => {
  it('«te quedas quieta», «de cuando despertaste» y «te pones de pie» tras levantarse no deciden nada', () => {
    expect(validarPasaje('Te quedas quieta, la cadera contra el respaldo.', estado()).ok).toBe(true);
    expect(validarPasaje('El traqueteo es el mismo de cuando despertaste.', estado()).ok).toBe(true);
    expect(validarPasaje('Te pones de pie.', estado({ entrada: 'Me levanto y busco a alguien' })).ok).toBe(true);
  });
  it('sin eco de la entrada, «te pones de pie» y «te quedas con el cuchillo» deciden', () => {
    expect(validarPasaje('Te pones de pie.', estado()).ok).toBe(false);
    expect(validarPasaje('Te quedas con el cuchillo.', estado()).ok).toBe(false);
  });
});

describe('el juez', () => {
  const juezQue = (v: 'decide' | 'ejecuta' | null) => {
    const vistos: CasoJuez[] = [];
    const j: JuezPuerta = async (c) => {
      vistos.push(c);
      return v;
    };
    return { j, vistos };
  };

  it('corte: el juez absuelve una frase marcada por R1 y el texto sigue', async () => {
    const { j, vistos } = juezQue('ejecuta');
    const p = new PuertaDeSalida('corte', estado({ entrada: 'Miro la sala.' }), j);
    const a = await p.añadir('Te levantas despacio. La sala está fría.\n');
    const b = await p.cerrar();
    expect(a.cortar || b.cortar).toBe(false);
    expect(p.textoSoltado).toContain('La sala está fría.');
    const r = p.registro(p.textoRecibido);
    expect(r.corte).toBeNull();
    expect(r.rechazos[0]!.juez).toBe('ejecuta');
    expect(vistos[0]!.frase).toContain('Te levantas');
    expect(vistos[0]!.entrada).toBe('Miro la sala.');
  });

  it('corte: el juez confirma y se corta antes de la frase', async () => {
    const { j } = juezQue('decide');
    const p = new PuertaDeSalida('corte', estado({ entrada: 'Le pregunto qué esconde.' }), j);
    const a = await p.añadir('Él no contesta. Te levantas y te vas.\n');
    expect(a.cortar).toBe(true);
    expect(p.textoSoltado).toBe('Él no contesta.');
    expect(p.registro(p.textoRecibido).corte!.juez).toBe('decide');
  });

  it('corte: si el juez falla, la frase pasa y se anota «fallo»', async () => {
    const { j } = juezQue(null);
    const p = new PuertaDeSalida('corte', estado(), j);
    await p.añadir('Te levantas despacio.\n');
    const c = await p.cerrar();
    expect(c.cortar).toBe(false);
    const r = p.registro(p.textoRecibido);
    expect([r.corte, r.rechazos[0]!.juez]).toEqual([null, 'fallo']);
  });

  it('medida: suelta todo al instante y el registro lleva el veredicto tras cerrar', async () => {
    const { j } = juezQue('ejecuta');
    const p = new PuertaDeSalida('medida', estado(), j);
    const a = await p.añadir('Te levantas despacio. Llueve.\n');
    expect(a.soltar).toBe('Te levantas despacio. Llueve.\n');
    await p.cerrar();
    const r = p.registro(p.textoRecibido);
    expect(r.rechazos[0]!.juez).toBe('ejecuta');
    expect(r.corte).toBeNull();
  });

  it('R2 no pasa por el juez', async () => {
    const { j, vistos } = juezQue('ejecuta');
    const e = estado({ nombrables: [...NOMBRABLES, nombrable('valentina', 'Valentina')] });
    const p = new PuertaDeSalida('corte', e, j);
    const a = await p.añadir('Valentina te gira la cara hacia la luz.\n');
    expect(a.cortar).toBe(true);
    expect(vistos).toHaveLength(0);
    const corte = p.registro(p.textoRecibido).corte!;
    expect([corte.regla, corte.juez]).toEqual(['R2', null]);
  });

  it('sin juez se porta como antes', async () => {
    const p = new PuertaDeSalida('corte', estado({ entrada: 'Le pregunto qué esconde.' }));
    expect((await p.añadir('Él no contesta. Te levantas y te vas.\n')).cortar).toBe(true);
    expect(p.registro(p.textoRecibido).corte!.juez).toBeNull();
  });

  it('el contexto del caso son los 800 caracteres anteriores a la frase', async () => {
    const { j, vistos } = juezQue('ejecuta');
    const previo = `${'Llueve sobre el andén. '.repeat(50)}`;
    const p = new PuertaDeSalida('corte', estado({ acto: 'abrir la puerta' }), j);
    await p.añadir(`${previo}Te levantas despacio.\n`);
    await p.cerrar();
    expect(vistos[0]!.contexto).toBe(previo.slice(previo.length - 800));
    expect(vistos[0]!.acto).toBe('abrir la puerta');
  });

  it('paraContinuar: misma puerta, mismo juez y el estado de ahora', async () => {
    const { j, vistos } = juezQue('ejecuta');
    const p = new PuertaDeSalida('corte', estado({ presenta: ['ysolde'] }), j);
    await p.añadir('—Ysolde Marr, archimaga de esta corte —dice.\n');
    const q = p.paraContinuar();
    expect(q.confirmadas).toEqual(['ysolde']);
    await q.añadir('Te levantas despacio.\n');
    await q.cerrar();
    expect(vistos).toHaveLength(1);
    expect(q.textoSoltado).toContain('Te levantas despacio.');
  });

  it('paraContinuar: el juez de la continuación ve lo soltado antes del corte (revisión final, I2)', async () => {
    const { j, vistos } = juezQue('ejecuta');
    const p = new PuertaDeSalida('corte', estado(), j);
    await p.añadir('—¿Vienes conmigo? —pregunta la capitana.\n');
    const q = p.paraContinuar();
    await q.añadir('Te levantas despacio.\n');
    await q.cerrar();
    expect(vistos).toHaveLength(1);
    expect(vistos[0]!.contexto).toContain('¿Vienes conmigo?');
  });
});
