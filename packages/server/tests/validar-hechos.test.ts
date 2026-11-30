/** El validador de hechos (§6 del diseño). Cada prueba de regla falla si se quita su regla. */

import { describe, expect, it } from 'vitest';
import { JUGADOR } from '@umbral/shared';
import {
  numerosEnTexto,
  rescatarCita,
  validarHechos,
  type ContextoValidacion,
  type PersonajeDelReparto,
  type PropuestaHecho,
} from '../src/engine/memoria/validar-hechos.js';

function fijos(nombre: string, extra: Partial<PersonajeDelReparto> = {}): PersonajeDelReparto {
  return { nombre, menor: false, edad: null, alias: [], rasgos: [], parentescos: [], sinParentesco: [], ...extra };
}

/** Datos de prueba con la forma de La Séptima Invocación; kaede y renji son inventados para el secreto. */
const REPARTO = new Map<string, PersonajeDelReparto>([
  ['aurelia', fijos('Aurelia Vantrel', { edad: 28, alias: ['la princesa'], sinParentesco: [{ con: 'oberon', secreto: false }] })],
  ['oberon', fijos('Oberon Kaels', { alias: ['el sumo sacerdote'], sinParentesco: [{ con: 'aurelia', secreto: false }] })],
  ['ysolde', fijos('Ysolde Marr', { alias: ['la archimaga'], rasgos: ['el bastón'] })],
  ['marcus', fijos('Marcus Adeyemi', { edad: 41, alias: ['el exmilitar'] })],
  ['valentina', fijos('Valentina Rojas', { edad: 27 })],
  ['kaede', fijos('Kaede Sorel', { parentescos: [{ con: 'renji', relacion: 'primo', secreto: true }] })],
  ['renji', fijos('Renji Sorel')],
  ['afinador', fijos('El Afinador')],
  ['bosc', fijos('Doctor Bosc', { alias: ['el doctor'] })],
  ['orso', fijos('Orso Venn')],
  ['elena', fijos('Elena Ruiz')],
]);

function contexto(prosa: string, entradaJugador = '', presentes: readonly string[] = []): ContextoValidacion {
  return { fuentes: { prosa, entradaJugador }, reparto: REPARTO, protagonista: { id: JUGADOR, nombre: 'Tomás Arrieta' }, presentes };
}

function propuesta(texto: string, cita: string, entidades: string[] = []): PropuestaHecho {
  return { texto, cita, entidades };
}

function veredicto(p: PropuestaHecho, prosa: string, entradaJugador = '', presentes: readonly string[] = []) {
  const r = validarHechos([p], contexto(prosa, entradaJugador, presentes));
  return r.aceptados.length === 1 ? { aceptado: true as const, cita: r.aceptados[0]!.cita } : { aceptado: false as const, regla: r.descartes[0]!.motivo.regla };
}

describe('regla 1: la cita', () => {
  it('cita exacta: aceptado, con la frase real', () => {
    const prosa = 'Marcus deja el rifle sobre la mesa. Nadie dice nada.';
    expect(veredicto(propuesta('Marcus dejó el rifle', 'marcus deja el rifle sobre la mesa', ['marcus']), prosa)).toEqual({
      aceptado: true,
      cita: 'Marcus deja el rifle sobre la mesa',
    });
  });

  it('cita rescatada (CUJ 4, 0,875): aceptado con la frase del pasaje', () => {
    const prosa = 'Valentina se echa tu chaqueta sobre los hombros sin meter los brazos. Afuera llueve.';
    const r = rescatarCita('Valentina se echó tu chaqueta sobre los hombros', { prosa, entradaJugador: '' });
    expect(r?.puntuacion).toBe(0.875);
    expect(r?.texto).toBe('Valentina se echa tu chaqueta sobre los hombros');
    expect(veredicto(propuesta('Valentina aceptó la chaqueta de Tomás', 'Valentina se echó tu chaqueta sobre los hombros', ['valentina', JUGADOR]), prosa).aceptado).toBe(true);
  });

  it('las palabras que sobran en la ventana restan: se divide por el máximo', () => {
    const prosa = 'Marcus cerró de golpe la puerta del taller.';
    // Con la cita como divisor, la ventana entera daría 6/6; con el máximo, 6/8 = 0,75.
    expect(rescatarCita('Marcus cerró la puerta del taller', { prosa, entradaJugador: '' })).toBeNull();
  });

  it('entre una ventana justa y otra con palabras de más gana la justa', () => {
    const prosa = 'Marcus cerró de golpe la puerta del taller. Marcus cerró la puerta del taller.';
    const r = rescatarCita('Marcus cerró la puerta del taller', { prosa, entradaJugador: '' });
    expect(r?.puntuacion).toBe(1);
    expect(r?.texto).toBe('Marcus cerró la puerta del taller');
  });

  it('empate de ventanas: gana la más corta', () => {
    const prosa = 'Marcus dejó el arma junto a la puerta.';
    const r = rescatarCita('Marcus dejó el rifle', { prosa, entradaJugador: '' }, 0.7);
    expect(r?.puntuacion).toBe(0.75);
    expect(r?.texto).toBe('Marcus dejó el');
  });

  it('una ventana no cruza el final de una frase: el hecho sobre Aurelia, descartado', () => {
    const prosa = 'La archimaga miró a Aurelia. Ysolde se apoyó en el bastón.';
    const r = rescatarCita('Aurelia se apoyó en el bastón', { prosa, entradaJugador: '' });
    // Empatan la frase entera (5/6) y su ventana sin «Ysolde» (5/6): gana la más corta.
    expect(r?.texto).toBe('se apoyó en el bastón');
    expect(veredicto(propuesta('Aurelia se apoyó en el bastón', 'Aurelia se apoyó en el bastón', ['aurelia']), prosa)).toEqual({ aceptado: false, regla: 2 });
  });

  it('la raya de diálogo no cierra frase: un inciso de atribución se cita entero', () => {
    const p1 = '—No puedo —respondió Oberon.';
    expect(veredicto(propuesta('Oberon se negó', '—No puedo —respondió Oberon.', ['oberon']), p1)).toEqual({
      aceptado: true,
      cita: 'No puedo —respondió Oberon',
    });
    const p2 = '—Ven conmigo —dijo Aurelia—, tu hermano te espera en el puerto.';
    expect(
      veredicto(propuesta('Aurelia le dijo que su hermano lo esperaba en el puerto', 'Ven conmigo —dijo Aurelia—, tu hermano te espera en el puerto', ['aurelia']), p2).aceptado,
    ).toBe(true);
  });

  it('una cita exacta que cruza dos frases seguidas se rescata trozo a trozo (enmienda: antes puntuaba 3/5)', () => {
    const prosa = 'Marcus calla. Valentina se ríe de la broma del cocinero.';
    const r = rescatarCita('Marcus calla. Valentina se ríe', { prosa, entradaJugador: '' });
    expect(r?.texto).toBe('Marcus calla. Valentina se ríe');
    expect(r?.puntuacion).toBe(1);
  });

  it('cita por debajo del umbral: descartado', () => {
    const prosa = 'Marcus limpia el rifle en silencio.';
    expect(veredicto(propuesta('Marcus vendió el caballo', 'Marcus vendió el caballo al herrero del pueblo', ['marcus']), prosa)).toEqual({ aceptado: false, regla: 1 });
  });

  it('cita sacada de lo que escribió el lector: aceptado', () => {
    const prosa = 'El salón se queda en silencio.';
    expect(veredicto(propuesta('Tomás prometió volver por la niña', 'prometo que volveré por la niña', [JUGADOR]), prosa, 'Le digo: prometo que volveré por la niña.').aceptado).toBe(true);
  });

  it('sin cita: descartado', () => {
    expect(veredicto({ texto: 'Marcus calla', entidades: ['marcus'] }, 'Marcus calla.')).toEqual({ aceptado: false, regla: 1 });
  });
});

describe('regla 2: el hecho cabe en su cita', () => {
  it('un hecho con «Aurelia» y una cita que no la nombra: descartado', () => {
    const prosa = 'Ysolde se apoya en el bastón y sonríe.';
    expect(veredicto(propuesta('Aurelia sonríe', 'Ysolde se apoya en el bastón y sonríe', ['aurelia']), prosa)).toEqual({ aceptado: false, regla: 2 });
  });

  it('un nombre que solo está en la frase rescatada, no en la cita del modelo: descartado', () => {
    const prosa = 'Marcus deja el rifle sobre la mesa del cuartel.';
    // La cita omite «Marcus»; la ventana rescatada lo tiene, pero no es palabra común.
    expect(veredicto(propuesta('Marcus dejó el rifle', 'deja el rifle sobre la mesa del cuartel', ['marcus']), prosa)).toEqual({ aceptado: false, regla: 2 });
  });

  it('un número del hecho que no está en la cita: descartado (CUJ 3)', () => {
    const prosa = 'Marcus se sumó a la conversación sin decir nada.';
    expect(veredicto(propuesta('Marcus, un hombre de doce años, se sumó a la conversación', 'Marcus se sumó a la conversación sin decir nada', ['marcus']), prosa)).toEqual({ aceptado: false, regla: 2 });
  });

  it('«un» y «una» no cuentan como números: aceptado', () => {
    const prosa = 'Marcus le da una manta y un trozo de pan al herido.';
    expect(veredicto(propuesta('Marcus dio una manta y un trozo de pan al herido', 'Marcus le da una manta y un trozo de pan al herido', ['marcus']), prosa).aceptado).toBe(true);
  });

  it('el protagonista, en segunda persona («tu chaqueta»): aceptado', () => {
    const prosa = 'Valentina se echa tu chaqueta sobre los hombros.';
    expect(veredicto(propuesta('Tomás Arrieta le dio su chaqueta a Valentina', 'Valentina se echa tu chaqueta sobre los hombros', ['valentina', JUGADOR]), prosa).aceptado).toBe(true);
  });

  it('un número de un hecho del protagonista que no está en la cita: descartado', () => {
    const prosa = 'Te sientas junto a la ventana del vagón.';
    expect(veredicto(propuesta('Tomás tiene treinta años', 'Te sientas junto a la ventana del vagón', [JUGADOR]), prosa)).toEqual({ aceptado: false, regla: 2 });
  });

  it('«padre» sin nombre ni posesivo no cuenta como parentesco: aceptado', () => {
    const prosa = 'Marcus habla del padre que nunca tuvo el regimiento.';
    expect(veredicto(propuesta('Marcus habló del padre del regimiento', 'Marcus habla del padre que nunca tuvo el regimiento', ['marcus']), prosa).aceptado).toBe(true);
  });

  it('un parentesco unido que no está en la cita: descartado', () => {
    const prosa = 'Aurelia defiende al protagonista ante Oberon.';
    expect(veredicto(propuesta('Aurelia defendió al protagonista ante su hermano Oberon', 'Aurelia defiende al protagonista ante Oberon', ['aurelia', 'oberon', JUGADOR]), prosa)).toEqual({ aceptado: false, regla: 2 });
  });
});

describe('enmienda: los presentes en escena no tienen que nombrarse en la cita', () => {
  const prosa = 'Le tiendes la chaqueta. Afuera llueve.';
  const hecho = propuesta('Tomás le dio su chaqueta a Valentina', 'Le tiendes la chaqueta.', ['valentina', JUGADOR]);

  it('un hecho sobre una presente cuya cita no la nombra: aceptado', () => {
    expect(veredicto(hecho, prosa, '', ['valentina']).aceptado).toBe(true);
  });

  it('el mismo hecho con Valentina ausente: descartado por la regla 2', () => {
    expect(veredicto(hecho, prosa, '', [])).toEqual({ aceptado: false, regla: 2 });
  });

  it('una cifra del hecho de un presente que no está en la cita sigue descartada por la regla 2', () => {
    const conCifra = propuesta('Tomás le dio dos chaquetas a Valentina', 'Le tiendes la chaqueta.', ['valentina', JUGADOR]);
    expect(veredicto(conCifra, prosa, '', ['valentina'])).toEqual({ aceptado: false, regla: 2 });
  });

  it('un alias cruzado entre presentes sigue descartado por la regla 5', () => {
    const p2 = 'Aurelia se apoya en el bastón.';
    const cruzado = propuesta('la archimaga se apoyó en el bastón', 'Aurelia se apoya en el bastón', ['aurelia']);
    expect(veredicto(cruzado, p2, '', ['aurelia', 'ysolde'])).toEqual({ aceptado: false, regla: 5 });
  });
});

describe('numerosEnTexto', () => {
  it('compuestos y apocopados, por valor', () => {
    expect(numerosEnTexto('treinta y uno, veintiún y veintiuno')).toEqual([31, 21, 21]);
    expect(numerosEnTexto('doce y 12')).toEqual([12, 12]);
    expect(numerosEnTexto('treinta y un años')).toEqual([31]);
  });
  it('no cuenta «un», «una», «uno» sueltos ni los ordinales', () => {
    expect(numerosEnTexto('un hombre, una mujer y uno más; el primero y el tercero')).toEqual([]);
  });
});

describe('regla 3: la edad', () => {
  it('en cifras: descartado', () => {
    const prosa = 'Marcus, de 12 años según el registro, firma la hoja.';
    expect(veredicto(propuesta('Marcus, de 12 años, firmó la hoja', 'Marcus, de 12 años según el registro, firma la hoja', ['marcus']), prosa)).toEqual({ aceptado: false, regla: 3 });
  });
  it('en letras («doce»): descartado', () => {
    const prosa = 'Marcus tiene doce años en la memoria de su madre.';
    expect(veredicto(propuesta('Marcus tiene doce años', 'Marcus tiene doce años en la memoria de su madre', ['marcus']), prosa)).toEqual({ aceptado: false, regla: 3 });
  });
  it('años de servicio no son edad: aceptado', () => {
    const prosa = 'Marcus sirvió doce años en el ejército.';
    expect(veredicto(propuesta('Marcus sirvió doce años en el ejército', 'Marcus sirvió doce años en el ejército', ['marcus']), prosa).aceptado).toBe(true);
  });
  it('la edad que coincide: aceptado', () => {
    const prosa = 'Marcus tiene 41 años y lo parece.';
    expect(veredicto(propuesta('Marcus tiene 41 años', 'Marcus tiene 41 años y lo parece', ['marcus']), prosa).aceptado).toBe(true);
  });
});

describe('regla 4: el parentesco', () => {
  it('contradice sinParentesco: descartado', () => {
    const prosa = 'Aurelia, hermana de Oberon, guarda silencio.';
    expect(veredicto(propuesta('Aurelia es hermana de Oberon', 'Aurelia, hermana de Oberon, guarda silencio', ['aurelia', 'oberon']), prosa)).toEqual({ aceptado: false, regla: 4 });
  });

  it('un parentesco secreto bloquea el hecho que lo contradice', () => {
    const prosa = 'Kaede, hermano de Renji, se queda en la puerta.';
    const r = validarHechos([propuesta('Kaede es hermano de Renji', 'Kaede, hermano de Renji, se queda en la puerta', ['kaede', 'renji'])], contexto(prosa));
    expect(r.descartes[0]?.motivo.regla).toBe(4);
    // El detalle no nombra el parentesco secreto.
    expect(r.descartes[0]?.motivo.detalle).not.toContain('primo');
  });

  it('el hermano de Aurelia es un tercero sin nombre: aceptado', () => {
    const prosa = 'Oberon habló con el hermano de Aurelia en la plaza.';
    expect(veredicto(propuesta('Oberon habló con el hermano de Aurelia', 'Oberon habló con el hermano de Aurelia en la plaza', ['oberon', 'aurelia']), prosa).aceptado).toBe(true);
  });

  it('«es la hermana de»: predica el parentesco, descartado', () => {
    const prosa = 'Aurelia es la hermana de Oberon, dicen en la corte.';
    expect(veredicto(propuesta('Aurelia es la hermana de Oberon', 'Aurelia es la hermana de Oberon dicen en la corte', ['aurelia', 'oberon']), prosa)).toEqual({ aceptado: false, regla: 4 });
  });

  it('aposición con artículo: «Aurelia, la hermana de Oberon» y «Oberon, el hermano de Aurelia»: descartados', () => {
    const p1 = 'Aurelia, la hermana de Oberon, guarda silencio.';
    expect(veredicto(propuesta('Aurelia, la hermana de Oberon, calla', 'Aurelia, la hermana de Oberon, guarda silencio', ['aurelia', 'oberon']), p1)).toEqual({ aceptado: false, regla: 4 });
    const p2 = 'Oberon, el hermano de Aurelia, guarda silencio.';
    expect(veredicto(propuesta('Oberon, el hermano de Aurelia, calla', 'Oberon, el hermano de Aurelia, guarda silencio', ['aurelia', 'oberon']), p2)).toEqual({ aceptado: false, regla: 4 });
  });

  it('«Aurelia y Oberon son hermanos»: descartado', () => {
    const prosa = 'Aurelia y Oberon son hermanos, dicen en la corte.';
    expect(veredicto(propuesta('Aurelia y Oberon son hermanos', 'Aurelia y Oberon son hermanos dicen en la corte', ['aurelia', 'oberon']), prosa)).toEqual({ aceptado: false, regla: 4 });
  });

  it('un parentesco nuevo afirmado en la cita: aceptado', () => {
    const prosa = 'Marcus abraza a su hermana Valentina en el andén.';
    expect(veredicto(propuesta('Valentina es hermana de Marcus', 'Marcus abraza a su hermana Valentina en el andén', ['marcus', 'valentina']), prosa).aceptado).toBe(true);
  });
});

describe('regla 5: el alias cruzado', () => {
  it('el alias de Aurelia aplicado a Ysolde: descartado', () => {
    const prosa = 'La princesa se apoya en el bastón de Ysolde.';
    expect(veredicto(propuesta('Ysolde, la princesa, se apoyó en el bastón', 'La princesa se apoya en el bastón de Ysolde', ['ysolde']), prosa)).toEqual({ aceptado: false, regla: 5 });
  });
});

describe('alias con artículo «el»: las contracciones «al» y «del»', () => {
  it('«acuso al sumo sacerdote» nombra a Oberon: el hecho pasa la regla 2 aunque no esté presente', () => {
    const entrada = 'Delante de todos, acuso al sumo sacerdote de mentir.';
    const hecho = propuesta('Tomás acusó al sumo sacerdote Oberon Kaels de mentir', 'acuso al sumo sacerdote de mentir', ['oberon', JUGADOR]);
    expect(veredicto(hecho, '', entrada, []).aceptado).toBe(true);
  });

  it('«la túnica del sumo sacerdote» también nombra a Oberon', () => {
    const prosa = 'Ysolde roza la túnica del sumo sacerdote.';
    const hecho = propuesta('Oberon Kaels viste una túnica', 'Ysolde roza la túnica del sumo sacerdote', ['oberon']);
    expect(veredicto(hecho, prosa, '', ['ysolde']).aceptado).toBe(true);
  });

  it('sin el alias en la cita, el nombre de Oberon sigue sin estar: regla 2', () => {
    const prosa = 'Ysolde roza la túnica del maestro.';
    const hecho = propuesta('Oberon Kaels viste una túnica', 'Ysolde roza la túnica del maestro', ['oberon']);
    expect(veredicto(hecho, prosa, '', ['ysolde'])).toEqual({ aceptado: false, regla: 2 });
  });

  it('«al sumo sacerdote» aplicado a Ysolde, con Oberon fuera de las entidades: regla 5', () => {
    const prosa = 'Ysolde habla con Tomás.';
    const cruzado = propuesta('Tomás habló al sumo sacerdote Ysolde', 'Ysolde habla con Tomás', ['ysolde', JUGADOR]);
    expect(veredicto(cruzado, prosa, '', ['oberon', 'ysolde'])).toEqual({ aceptado: false, regla: 5 });
  });
});

describe('regla 5: el alias que resuelve al propio personaje no se aplica a otro', () => {
  it('«al doctor Bosc» es Bosc mismo, aunque no esté en las entidades', () => {
    const prosa = 'Orso remite a Elena al doctor Bosc.';
    const hecho = propuesta('Orso remitió a Elena al doctor Bosc', 'Orso remite a Elena al doctor Bosc', ['orso', 'elena']);
    const v = veredicto(hecho, prosa, '', ['orso', 'elena', 'bosc']);
    expect(v.aceptado).toBe(true);
  });

  it('«al sumo sacerdote Kaels» es Oberon mismo, por el apellido, aunque haya otra entidad', () => {
    const entrada = 'Delante de Marcus, acuso al sumo sacerdote Kaels de mentir.';
    const hecho = propuesta('Tomás acusó al sumo sacerdote Kaels de mentir', 'acuso al sumo sacerdote Kaels de mentir', [JUGADOR, 'marcus']);
    expect(veredicto(hecho, '', entrada, ['marcus'])).not.toEqual({ aceptado: false, regla: 5 });
  });

  it('con otra entidad, el apellido de Oberon tampoco dispara la regla 5', () => {
    const prosa = 'Ysolde mira al sumo sacerdote Kaels.';
    const hecho = propuesta('Ysolde miró al sumo sacerdote Kaels', 'Ysolde mira al sumo sacerdote Kaels', ['ysolde']);
    expect(veredicto(hecho, prosa, '', ['ysolde'])).not.toEqual({ aceptado: false, regla: 5 });
  });

  it('en aposición con otro personaje sigue disparando: «la princesa Ysolde»', () => {
    const prosa = 'La princesa Ysolde levanta el bastón.';
    const hecho = propuesta('La princesa Ysolde levantó el bastón', 'La princesa Ysolde levanta el bastón', ['ysolde']);
    expect(veredicto(hecho, prosa, '', ['aurelia', 'ysolde'])).toEqual({ aceptado: false, regla: 5 });
  });
});

describe('regla 5: el alias tras preposición o contracción es complemento, no sujeto', () => {
  const casos: [string, string, string[]][] = [
    ['Orso dijo a Elena que hable con el doctor', 'Orso dice a Elena que hable con el doctor', ['orso', 'elena']],
    ['Orso confía en el doctor', 'Orso confía en el doctor', ['orso', 'elena']],
    ['Elena es hermana del sumo sacerdote', 'Elena es hermana del sumo sacerdote', ['elena', 'marcus']],
    ['Orso habló con Elena del doctor', 'Orso habla con Elena del doctor', ['orso', 'elena']],
  ];
  for (const [texto, cita, entidades] of casos) {
    it(`«${texto}» no dispara la regla 5`, () => {
      const v = veredicto(propuesta(texto, cita, entidades), `${cita}.`, '', ['orso', 'elena', 'marcus', 'bosc', 'oberon']);
      expect(v).not.toEqual({ aceptado: false, regla: 5 });
    });
  }

  it('«Ysolde es hermana del sumo sacerdote Oberon» no cae en la regla 5 ni en la 4', () => {
    const cita = 'Ysolde es hermana del sumo sacerdote Oberon';
    expect(veredicto(propuesta(cita, cita, ['ysolde', 'oberon']), `${cita}.`, '', ['ysolde', 'oberon']).aceptado).toBe(true);
  });

  it('el alias como sujeto sobre otro personaje sigue en la regla 5', () => {
    const prosa = 'Aurelia se apoya en el bastón.';
    const cruzado = propuesta('la archimaga se apoyó en el bastón', 'Aurelia se apoya en el bastón', ['aurelia']);
    expect(veredicto(cruzado, prosa, '', ['aurelia', 'ysolde'])).toEqual({ aceptado: false, regla: 5 });
  });
});

describe('un hecho limpio', () => {
  it('aceptado', () => {
    const prosa = 'Haruto le enseña a Valentina el mapa de las minas. Ella asiente despacio.';
    expect(veredicto(propuesta('Valentina vio el mapa de las minas', 'Haruto le enseña a Valentina el mapa de las minas', ['valentina']), prosa).aceptado).toBe(true);
  });

  it('un nombre que empieza por artículo solo cuenta entero: «el» no es El Afinador', () => {
    const prosa = 'Sabel mira cómo llega un tren nuevo.';
    expect(veredicto(propuesta('El tren llegó y Sabel miró', 'Sabel mira cómo llega un tren nuevo', []), prosa).aceptado).toBe(true);
  });
});

describe('el nombre de pila del protagonista y el reparto', () => {
  it('si un personaje del reparto comparte el nombre de pila del protagonista, no queda exento', () => {
    const ctx: ContextoValidacion = {
      fuentes: { prosa: 'Marcus deja el rifle sobre la mesa del cuartel.', entradaJugador: '' },
      reparto: REPARTO,
      protagonista: { id: JUGADOR, nombre: 'Marcus Vidal' },
      presentes: [],
    };
    const r = validarHechos([propuesta('Marcus dejó el rifle', 'deja el rifle sobre la mesa del cuartel', ['marcus'])], ctx);
    expect(r.descartes[0]?.motivo.regla).toBe(2);
  });
});

describe('enmienda: citas de varias frases', () => {
  it('cita de tres frases seguidas de un párrafo: aceptado, con el texto real de las tres', () => {
    const prosa = 'Hay polvo en el suelo de la sala.\n\nSe puede volver. Los cinco primeros grupos volvieron. El sexto también. Nadie lo discute.';
    expect(
      veredicto(propuesta('Los cinco primeros grupos de invocados volvieron', 'Se puede volver. Los cinco primeros grupos volvieron. El sexto también.', []), prosa),
    ).toEqual({ aceptado: true, cita: 'Se puede volver. Los cinco primeros grupos volvieron. El sexto también' });
  });

  it('cita de dos frases que en el texto están en párrafos distintos: descartado por la regla 1', () => {
    const cita = 'Marcus deja el rifle sobre la mesa. Valentina recoge las balas del suelo.';
    const hecho = propuesta('Marcus dejó el rifle y Valentina recogió las balas', cita, ['marcus', 'valentina']);
    // Control: en el mismo párrafo, se acepta.
    expect(veredicto(hecho, 'Marcus deja el rifle sobre la mesa. Valentina recoge las balas del suelo.').aceptado).toBe(true);
    expect(veredicto(hecho, 'Marcus deja el rifle sobre la mesa.\n\nValentina recoge las balas del suelo.')).toEqual({ aceptado: false, regla: 1 });
  });

  it('cita de dos frases que no son seguidas: descartado por la regla 1', () => {
    const cita = 'Marcus deja el rifle sobre la mesa. Valentina recoge las balas del suelo.';
    const hecho = propuesta('Marcus dejó el rifle y Valentina recogió las balas', cita, ['marcus', 'valentina']);
    expect(veredicto(hecho, 'Marcus deja el rifle sobre la mesa. Valentina recoge las balas del suelo. Afuera llueve.').aceptado).toBe(true);
    expect(veredicto(hecho, 'Marcus deja el rifle sobre la mesa. Afuera llueve. Valentina recoge las balas del suelo.')).toEqual({ aceptado: false, regla: 1 });
    // Ni en otro orden.
    expect(veredicto(hecho, 'Valentina recoge las balas del suelo. Marcus deja el rifle sobre la mesa.')).toEqual({ aceptado: false, regla: 1 });
  });

  it('cada trozo tiene que llegar al umbral, aunque la suma llegue', () => {
    const prosa = 'Marcus deja el rifle sobre la mesa del cuartel. Valentina se ríe.';
    // Suma: (9 + 1) / (9 + 3) = 0,83; el segundo trozo, 1/3.
    expect(rescatarCita('Marcus deja el rifle sobre la mesa del cuartel. Valentina corre lejos.', { prosa, entradaJugador: '' })).toBeNull();
  });

  it('la variante de la frase vecina sigue descartada', () => {
    const prosa = 'La archimaga miró a Aurelia. Ysolde se apoyó en el bastón.';
    expect(veredicto(propuesta('Aurelia se apoyó en el bastón', 'Aurelia se apoyó en el bastón', ['aurelia']), prosa)).toEqual({ aceptado: false, regla: 2 });
    // Control: citando las dos frases, el rescate las da enteras.
    expect(rescatarCita('La archimaga miró a Aurelia. Ysolde se apoyó en el bastón.', { prosa, entradaJugador: '' })?.texto).toBe(
      'La archimaga miró a Aurelia. Ysolde se apoyó en el bastón',
    );
  });
});

describe('enmienda: citas de diálogo (solo los nombres de la regla 2)', () => {
  it('el hablante nombrado en la narración del párrafo anterior: aceptado', () => {
    const prosa = 'Aurelia se endereza la corona.\n\n—La Iglesia custodia el Círculo —dice—. Pero la orden de abrirlo lleva mi firma.';
    expect(veredicto(propuesta('Aurelia admitió que la orden lleva su firma', 'Pero la orden de abrirlo lleva mi firma.', ['aurelia']), prosa)).toEqual({
      aceptado: true,
      cita: 'Pero la orden de abrirlo lleva mi firma',
    });
  });

  it('el hablante a dos párrafos sin nombre: aceptado', () => {
    const prosa = 'Ysolde abre el cuaderno.\n\nLos dedos buscan una página.\n\n—Sé lo que dicen los libros. Dicen que existe.';
    expect(veredicto(propuesta('Ysolde sabe lo que dicen los libros', 'Sé lo que dicen los libros. Dicen que existe.', ['ysolde']), prosa)).toEqual({
      aceptado: true,
      cita: 'Sé lo que dicen los libros. Dicen que existe',
    });
  });

  it('el hablante a más de 3 párrafos no vacíos: descartado por la regla 2', () => {
    const hecho = propuesta('Ysolde sabe lo que dicen los libros', 'Sé lo que dicen los libros.', ['ysolde']);
    // Control: a tres párrafos (el tercero es el que nombra), aceptado; los vacíos no cuentan.
    expect(veredicto(hecho, 'Ysolde abre el cuaderno.\n\n\n\nLos dedos buscan una página.\n\nLa lámpara parpadea.\n\n—Sé lo que dicen los libros.').aceptado).toBe(true);
    expect(
      veredicto(hecho, 'Ysolde abre el cuaderno.\n\nLos dedos buscan una página.\n\nLa lámpara parpadea.\n\nFuera, el viento golpea los postigos.\n\n—Sé lo que dicen los libros.'),
    ).toEqual({ aceptado: false, regla: 2 });
  });

  it('se para en el primer párrafo que nombra a alguien del reparto', () => {
    const prosa = 'Ysolde abre el cuaderno.\n\nMarcus la mira sin decir nada.\n\n—Sé lo que dicen los libros.';
    expect(veredicto(propuesta('Ysolde sabe lo que dicen los libros', 'Sé lo que dicen los libros.', ['ysolde']), prosa)).toEqual({ aceptado: false, regla: 2 });
    expect(veredicto(propuesta('Marcus sabe lo que dicen los libros', 'Sé lo que dicen los libros.', ['marcus']), prosa).aceptado).toBe(true);
  });

  it('narración (sin raya) con el nombre en la frase anterior del mismo párrafo: sigue descartado por la regla 2', () => {
    const hecho = propuesta('Aurelia admitió que la orden lleva su firma', 'La orden de abrirlo lleva mi firma.', ['aurelia']);
    // Control: la misma frase como diálogo, aceptada.
    expect(veredicto(hecho, 'Aurelia se endereza la corona.\n\n—La orden de abrirlo lleva mi firma.').aceptado).toBe(true);
    expect(veredicto(hecho, 'Aurelia se endereza la corona. La orden de abrirlo lleva mi firma.')).toEqual({ aceptado: false, regla: 2 });
  });

  it('en diálogo, una cifra del hecho que no está en la cita: sigue descartada por la regla 2', () => {
    const prosa = 'Aurelia se endereza la corona tres veces.\n\n—La orden de abrirlo lleva mi firma.';
    const cita = 'La orden de abrirlo lleva mi firma.';
    expect(veredicto(propuesta('Aurelia admitió que la orden lleva su firma', cita, ['aurelia']), prosa).aceptado).toBe(true);
    expect(veredicto(propuesta('Aurelia firmó la orden tres veces', cita, ['aurelia']), prosa)).toEqual({ aceptado: false, regla: 2 });
  });
});

describe('la regla 2 y lo que escribió el jugador (cierre)', () => {
  const entrada = 'Delante de toda la corte, acuso al sumo sacerdote de habernos traído sin preguntar.';
  const prosa = 'Nadie contesta. Las cabezas se giran unas hacia otras. Nadie da un paso al frente.';

  it('un hecho del protagonista con un ausente nombrado en su entrada: aceptado', () => {
    const r = validarHechos(
      [{ texto: 'Tomás acusó al sumo sacerdote Oberon Kaels delante de la corte', cita: 'Nadie da un paso al frente', entidades: [JUGADOR, 'oberon'] }],
      { ...contexto(prosa, entrada), presentes: [] },
    );
    expect(r.aceptados).toHaveLength(1);
  });

  it('el mismo hecho sin el protagonista entre las entidades: descartado por la regla 2', () => {
    const r = validarHechos(
      [{ texto: 'Oberon Kaels calló delante de la corte', cita: 'Nadie da un paso al frente', entidades: ['oberon'] }],
      { ...contexto(prosa, entrada), presentes: [] },
    );
    expect(r.descartes[0]?.motivo.regla).toBe(2);
  });

  it('un nombre que no está ni en la cita ni en la entrada: descartado', () => {
    const r = validarHechos(
      [{ texto: 'Tomás acusó a Marcus delante de la corte', cita: 'Nadie da un paso al frente', entidades: [JUGADOR, 'marcus'] }],
      { ...contexto(prosa, entrada), presentes: [] },
    );
    expect(r.descartes[0]?.motivo.regla).toBe(2);
  });

  it('las cifras siguen saliendo de la cita, no de la entrada', () => {
    const r = validarHechos(
      [{ texto: 'Tomás acusó a los doce sacerdotes', cita: 'Nadie da un paso al frente', entidades: [JUGADOR] }],
      { ...contexto(prosa, 'Acuso a los doce sacerdotes.'), presentes: [] },
    );
    expect(r.descartes[0]?.motivo.regla).toBe(2);
  });
});

describe('pendientes de E2: citas con incisos, elipsis y edades de otra época', () => {
  it('una cita de diálogo que se salta el inciso del narrador: aceptado, con el texto real (inciso incluido)', () => {
    const prosa = 'Valentina se agacha.\n\n—Bien del todo, no. —Te suelta—. Estable, sí. La muñeca va a estar hinchada una semana.';
    const r = veredicto(propuesta('Valentina dijo que estás estable', 'Bien del todo, no. Estable, sí.', ['valentina']), prosa);
    expect(r).toEqual({ aceptado: true, cita: 'Bien del todo, no. —Te suelta—. Estable, sí' });
  });

  it('el inciso largo con punto dentro también se salta', () => {
    const prosa = '—Lin Yuwei —dice. La voz le sale baja y limpia, sin acento que puedas situar—. De Taipéi. Estaba en un ensayo.';
    expect(rescatarCita('Lin Yuwei —dice. De Taipéi. Estaba en un ensayo.', { prosa, entradaJugador: '' })).not.toBeNull();
  });

  it('saltarse lo que dice el personaje (no un inciso) sigue descartado', () => {
    const prosa = '—Es la tercera desde el invierno —dice—. Avanza más deprisa que nunca. Cinco veces antes vinieron otros.';
    expect(rescatarCita('Es la tercera desde el invierno. Cinco veces antes vinieron otros.', { prosa, entradaJugador: '' })).toBeNull();
  });

  it('una cita con puntos suspensivos puede saltar frases del mismo párrafo, en orden', () => {
    const prosa = 'Hay una capa colgada. La descuelgas. Huele a cera. Buscas algo con filo y no hay nada. Lo coges con la mano buena.';
    expect(rescatarCita('La descuelgas... Lo coges con la mano buena', { prosa, entradaJugador: '' })?.texto).toBe(
      'La descuelgas. Huele a cera. Buscas algo con filo y no hay nada. Lo coges con la mano buena',
    );
    expect(rescatarCita('La descuelgas… Lo coges con la mano buena', { prosa, entradaJugador: '' })).not.toBeNull();
    // Sin elipsis, frases no seguidas siguen descartadas.
    expect(rescatarCita('La descuelgas. Lo coges con la mano buena', { prosa, entradaJugador: '' })).toBeNull();
    // Ni en otro párrafo ni en otro orden.
    expect(rescatarCita('La descuelgas... Lo coges con la mano buena', { prosa: 'La descuelgas.\n\nLo coges con la mano buena.', entradaJugador: '' })).toBeNull();
    expect(rescatarCita('Lo coges con la mano buena... La descuelgas', { prosa, entradaJugador: '' })).toBeNull();
  });

  it('«cuando tenía veinte años» no es la edad de ahora: aceptado', () => {
    const prosa = 'Marcus se toca la rodilla. Un caballo se la rompió cuando tenía veinte años.';
    expect(veredicto(propuesta('A Marcus un caballo le rompió la rodilla cuando tenía veinte años', 'Un caballo se la rompió cuando tenía veinte años', ['marcus']), prosa, '', ['marcus']).aceptado).toBe(true);
    // Control: en presente, sigue siendo edad.
    expect(veredicto(propuesta('Marcus tiene veinte años', 'Marcus tiene veinte años', ['marcus']), 'Marcus tiene veinte años.')).toEqual({ aceptado: false, regla: 3 });
  });
});
