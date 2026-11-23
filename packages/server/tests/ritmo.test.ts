import { describe, expect, it } from 'vitest';
import type { DecisionDirector, Escena, Turno } from '@umbral/shared';
import { decisionDeEmergencia } from '@umbral/shared';
import { CALENDARIO_POR_DEFECTO } from '../src/engine/reloj.js';
import { corregirPorProsa, instantesSeguidosEn, resolverRitmo } from '../src/engine/ritmo.js';

const ESCENA_ABIERTA: Escena = {
  id: 'esc-1',
  historiaId: 'h',
  indice: 1,
  titulo: 'El asiento vacío',
  lugar: 'Aula 1-A',
  proposito: 'Que descubras que Kaede miente',
  condicionSalida: 'Cuando suene el timbre',
  minutoInicio: 0,
  minutoFin: null,
  estado: 'abierta',
};

const base = {
  calendario: CALENDARIO_POR_DEFECTO,
  relojActual: 100,
  climaActual: 'despejado',
  escenaAbierta: ESCENA_ABIERTA,
  siguienteIndice: 2,
  instantesSeguidos: 0,
  // Madura: estas pruebas miran el corte, no el suelo que lo impide.
  turnosEnEscena: 4,
  nuevoIdEscena: () => 'esc-2',
  aleatorio: () => 0,
};

const corte = (
  hasta: 'esa_tarde' | 'dia_siguiente' | 'mas_tarde',
  etiqueta: string,
): DecisionDirector => ({
  ...decisionDeEmergencia([]),
  escena: {
    accion: 'corta',
    salto: { hasta, etiqueta },
    nueva: {
      titulo: 'El patio',
      lugar: 'Patio de U.A.',
      proposito: 'Que veas quién se queda solo',
      condicionSalida: 'Cuando alguien te hable',
    },
  },
});

describe('resolverRitmo: continuar', () => {
  it('avanza el reloj según la banda y se queda en la escena', () => {
    const r = resolverRitmo({
      ...base,
      decision: { ...decisionDeEmergencia([]), avance: 'escena' },
    });
    expect(r.minutosTranscurridos).toBe(12);
    expect(r.minutoNuevo).toBe(112);
    expect(r.escenaId).toBe('esc-1');
    expect(r.escenaNueva).toBeNull();
    expect(r.escenaACerrar).toBeNull();
  });

  it('el cuarto instante seguido se convierte en breve', () => {
    const r = resolverRitmo({
      ...base,
      instantesSeguidos: 3,
      decision: { ...decisionDeEmergencia([]), avance: 'instante' },
    });
    expect(r.minutosTranscurridos).toBe(3);
  });

  it('el clima solo cambia si el Director lo cambia', () => {
    const igual = resolverRitmo({
      ...base,
      decision: { ...decisionDeEmergencia([]), clima: null },
    });
    expect(igual.clima).toBe('despejado');

    const distinto = resolverRitmo({
      ...base,
      decision: { ...decisionDeEmergencia([]), clima: 'lluvia fina' },
    });
    expect(distinto.clima).toBe('lluvia fina');
  });

  it('sin escena abierta abre una, aunque el Director diga continuar', () => {
    const r = resolverRitmo({
      ...base,
      escenaAbierta: null,
      decision: decisionDeEmergencia([]),
    });
    expect(r.escenaNueva).not.toBeNull();
    expect(r.escenaId).toBe('esc-2');
  });
});

describe('resolverRitmo: cortar dentro del día', () => {
  it('cierra la anterior, abre la nueva y mueve el reloj', () => {
    const r = resolverRitmo({ ...base, decision: corte('esa_tarde', 'esa tarde') });

    expect(r.escenaACerrar).toBe('esc-1');
    expect(r.escenaNueva?.titulo).toBe('El patio');
    expect(r.escenaId).toBe('esc-2');
    // 08:20 + 100 min = 10:00; 'esa_tarde' aterriza a las 15:00 del mismo día.
    expect(r.minutoNuevo).toBe(6 * 60 + 40);
    expect(r.ofertaDeSalto).toBeNull();
  });

  it('la escena nueva empieza donde aterriza el salto, no donde acabó la vieja', () => {
    const r = resolverRitmo({ ...base, decision: corte('esa_tarde', 'esa tarde') });
    expect(r.escenaNueva?.minutoInicio).toBe(r.minutoNuevo);
  });
});

describe('resolverRitmo: cortar cruzando de día', () => {
  it('no ejecuta el salto: lo ofrece', () => {
    const r = resolverRitmo({
      ...base,
      decision: corte('dia_siguiente', 'a la mañana siguiente'),
    });

    expect(r.ofertaDeSalto).toEqual({
      hasta: 'dia_siguiente',
      etiqueta: 'a la mañana siguiente',
    });
    expect(r.escenaACerrar).toBeNull();
    expect(r.escenaNueva).toBeNull();
    expect(r.escenaId).toBe('esc-1');
  });

  it('el reloj avanza poco, no catorce horas', () => {
    const r = resolverRitmo({
      ...base,
      decision: corte('dia_siguiente', 'a la mañana siguiente'),
    });
    expect(r.minutosTranscurridos).toBeLessThan(30);
    expect(r.minutoNuevo).toBeGreaterThan(base.relojActual);
  });

  it('si el salto lo pidió el jugador, se ejecuta sin preguntar', () => {
    const r = resolverRitmo({
      ...base,
      saltoDelJugador: true,
      decision: corte('dia_siguiente', 'a la mañana siguiente'),
    });

    expect(r.ofertaDeSalto).toBeNull();
    expect(r.escenaACerrar).toBe('esc-1');
    expect(r.minutosTranscurridos).toBeGreaterThan(12 * 60);
  });
});

describe('instantesSeguidosEn', () => {
  const turno = (avance: string) => ({ decisionDirector: { avance } }) as unknown as Turno;

  it('cuenta los instantes al final de la rama', () => {
    expect(instantesSeguidosEn([turno('instante'), turno('instante')])).toBe(2);
  });

  it('una banda distinta reinicia la cuenta', () => {
    expect(instantesSeguidosEn([turno('instante'), turno('largo')])).toBe(0);
  });

  it('una rama vacía son cero', () => {
    expect(instantesSeguidosEn([])).toBe(0);
  });
});

describe('el suelo de escena', () => {
  const corteTemprano = corte('esa_tarde', 'esa tarde');

  it('no corta una escena que acaba de empezar', () => {
    const r = resolverRitmo({ ...base, turnosEnEscena: 2, decision: corteTemprano });

    expect(r.escenaACerrar).toBeNull();
    expect(r.escenaNueva).toBeNull();
    expect(r.escenaId).toBe('esc-1');
    // Y el turno avanza como uno normal, no se queda parado.
    expect(r.minutosTranscurridos).toBeGreaterThan(0);
  });

  it('corta en cuanto la escena tiene tres turnos', () => {
    const r = resolverRitmo({ ...base, turnosEnEscena: 3, decision: corteTemprano });
    expect(r.escenaACerrar).toBe('esc-1');
  });

  it('si el corte lo provoca el jugador yéndose, el suelo no lo frena', () => {
    /*
     * El jugador propuso subir a comer a la azotea, el Director cortó, y el
     * suelo lo bloqueó porque la escena tenía dos turnos: se pasaron tres
     * pasajes más en el aula con alguien preguntando "¿subimos?". El suelo
     * existe para los cortes prematuros del Director, no para cuando el
     * jugador se mueve.
     */
    const r = resolverRitmo({
      ...base,
      turnosEnEscena: 1,
      decision: {
        ...corteTemprano,
        escena: { ...corteTemprano.escena, laPideElJugador: true },
      },
    });
    expect(r.escenaACerrar).toBe('esc-1');
  });

  it('el salto del jugador se salta el suelo: el ritmo es suyo', () => {
    const r = resolverRitmo({
      ...base,
      turnosEnEscena: 1,
      saltoDelJugador: true,
      decision: corteTemprano,
    });
    expect(r.escenaACerrar).toBe('esc-1');
  });
});

describe('bautizar una escena que nació sin propósito', () => {
  /*
   * Pasa cuando el jugador salta y el Director no declara dónde aterriza: el
   * motor abre una escena de respaldo, y sin esto se quedaba para siempre sin
   * título ni propósito. Igual con las partidas anteriores a las escenas.
   */
  const sinProposito: Escena = { ...ESCENA_ABIERTA, titulo: 'Más adelante', proposito: '', condicionSalida: '' };

  const declarando: DecisionDirector = {
    ...decisionDeEmergencia([]),
    escena: {
      accion: 'continua',
      salto: null,
      nueva: {
        titulo: 'El patio al amanecer',
        lugar: 'Patio de U.A.',
        proposito: 'Que veas quién no ha dormido',
        condicionSalida: 'Cuando empiece la clase',
      },
    },
  };

  it('el Director puede ponerle nombre sin abrir una escena nueva', () => {
    const r = resolverRitmo({ ...base, escenaAbierta: sinProposito, decision: declarando });

    expect(r.escenaABautizar).toMatchObject({
      id: 'esc-1',
      titulo: 'El patio al amanecer',
      proposito: 'Que veas quién no ha dormido',
    });
    // No abre ninguna escena: sigue en la misma.
    expect(r.escenaNueva).toBeNull();
    expect(r.escenaACerrar).toBeNull();
    expect(r.escenaId).toBe('esc-1');
  });

  it('una escena que ya tiene propósito no se rebautiza', () => {
    const r = resolverRitmo({ ...base, decision: declarando });
    expect(r.escenaABautizar).toBeNull();
  });
});

describe('corregir la banda con la prosa ya escrita', () => {
  const comoInstante = resolverRitmo({
    ...base,
    decision: { ...decisionDeEmergencia([]), avance: 'instante' },
    aleatorio: () => 0,
  });

  const conDialogo = [
    'El cajón sale con un tirón.',
    '',
    '—Eso no estaba ahí —dice Midoriya.',
    '',
    '—Midoriya —dice Aizawa, sin subir la voz.',
  ].join(String.fromCharCode(10));

  it('un pasaje con conversación deja de durar un minuto', () => {
    const r = corregirPorProsa(comoInstante, conDialogo, () => 0);

    expect(comoInstante.minutosTranscurridos).toBe(1);
    expect(r.minutosTranscurridos).toBe(3);
    expect(r.minutoNuevo).toBe(comoInstante.minutoNuevo + 2);
  });

  it('un pasaje sin diálogo se queda como estaba', () => {
    const r = corregirPorProsa(comoInstante, 'El cajón sale con un tirón. Dentro no hay nada.');
    expect(r).toEqual(comoInstante);
  });

  it('una sola réplica no basta: puede ser un latido', () => {
    const r = corregirPorProsa(comoInstante, `Se para.${String.fromCharCode(10, 10)}—Cinco —dice.`);
    expect(r).toEqual(comoInstante);
  });

  it('no toca un turno que ya avanzaba de sobra', () => {
    const largo = resolverRitmo({
      ...base,
      decision: { ...decisionDeEmergencia([]), avance: 'largo' },
      aleatorio: () => 0,
    });
    expect(corregirPorProsa(largo, conDialogo)).toEqual(largo);
  });

  it('no toca un salto: ahí el tiempo lo pone el destino', () => {
    const salto = resolverRitmo({ ...base, decision: corte('esa_tarde', 'esa tarde') });
    expect(corregirPorProsa(salto, conDialogo)).toEqual(salto);
  });
});

describe('regresión: cruzar la noche sin preguntar', () => {
  /*
   * 'mas_tarde' es nominalmente del mismo día, pero a las 23:57 el motor lo
   * degrada a la mañana siguiente por dentro. Comprobando solo el nombre del
   * destino, ese salto se ejecutaba sin ofrecerlo: jugando El último tren
   * pasé de las 23:57 del sábado a las 08:31 del domingo sin que nadie me
   * preguntara, que es justo lo contrario del trato.
   */
  it('un "más tarde" desde casi medianoche se ofrece, no se ejecuta', () => {
    const r = resolverRitmo({
      ...base,
      // El calendario arranca a las 08:20, así que 937 minutos son las 23:57.
      relojActual: 937,
      decision: corte('mas_tarde', 'un rato después'),
      aleatorio: () => 0,
    });

    expect(r.ofertaDeSalto).not.toBeNull();
    expect(r.escenaACerrar).toBeNull();
    expect(r.minutosTranscurridos).toBeLessThan(30);
  });

  it('el mismo "más tarde" a media mañana sí se ejecuta', () => {
    const r = resolverRitmo({
      ...base,
      relojActual: 100,
      decision: corte('mas_tarde', 'un rato después'),
      aleatorio: () => 0,
    });

    expect(r.ofertaDeSalto).toBeNull();
    expect(r.escenaACerrar).toBe('esc-1');
  });
});

describe('un corte incompleto no corta, y no tira el turno', () => {
  /*
   * El esquema acepta `corta` sin destino ni escena porque rechazarlo costaba
   * la decisión entera. Le toca al motor ignorarlo con elegancia: el resto de
   * la decisión —reparto, memoria, hilo— sigue siendo buena.
   */
  it('sin destino ni escena, el turno continúa con normalidad', () => {
    const r = resolverRitmo({
      ...base,
      decision: {
        ...decisionDeEmergencia([]),
        escena: { accion: 'corta', salto: null, nueva: null },
        avance: 'escena',
      },
    });

    expect(r.escenaACerrar).toBeNull();
    expect(r.escenaNueva).toBeNull();
    expect(r.ofertaDeSalto).toBeNull();
    expect(r.escenaId).toBe('esc-1');
    expect(r.minutosTranscurridos).toBe(12);
  });

  it('con destino pero sin escena tampoco corta', () => {
    const r = resolverRitmo({
      ...base,
      decision: {
        ...decisionDeEmergencia([]),
        escena: {
          accion: 'corta',
          salto: { hasta: 'esa_tarde', etiqueta: 'esa tarde' },
          nueva: null,
        },
      },
    });

    expect(r.escenaACerrar).toBeNull();
    expect(r.escenaId).toBe('esc-1');
  });
});

describe('cambiar de sitio sin que pase el tiempo', () => {
  /*
   * Jugando La séptima invocación (2026-11-22), el Director cortó en casi
   * todos los turnos del 13 al 31 y ninguno se ejecutó: la escena siguió en la
   * «Escalera de Servicio» mientras el jugador iba a las cocinas, a una sala
   * con velas y a un dormitorio. Dos causas: un corte sin salto («sigo la voz
   * hacia las cocinas») no cortaba, y de noche un «más tarde» que pedía el
   * jugador al moverse se convertía en oferta de salto que nadie aceptaba.
   */
  const mudanza = (laPideElJugador?: boolean): DecisionDirector => ({
    ...decisionDeEmergencia([]),
    avance: 'breve',
    escena: {
      accion: 'corta',
      salto: null,
      nueva: {
        titulo: 'Las cocinas',
        lugar: 'Cocinas del palacio',
        proposito: 'Encontrar quién llevaba el mechero',
        condicionSalida: 'Cuando aparezca o se pierda el rastro',
      },
      ...(laPideElJugador === undefined ? {} : { laPideElJugador }),
    },
  });

  it('un corte sin salto abre la escena nueva en el mismo rato', () => {
    const r = resolverRitmo({ ...base, decision: mudanza() });

    expect(r.escenaACerrar).toBe('esc-1');
    expect(r.escenaNueva?.lugar).toBe('Cocinas del palacio');
    expect(r.escenaId).toBe('esc-2');
    expect(r.ofertaDeSalto).toBeNull();
    // Pasa lo que dura el pasaje, no un salto: el Narrador no cuenta horas.
    expect(r.minutosDelSalto).toBe(0);
    expect(r.minutosTranscurridos).toBe(3);
    expect(r.escenaNueva?.minutoInicio).toBe(103);
  });

  it('el suelo de escena frena un cambio de sitio que decide el Director', () => {
    const r = resolverRitmo({ ...base, turnosEnEscena: 2, decision: mudanza() });
    expect(r.escenaACerrar).toBeNull();
    expect(r.escenaId).toBe('esc-1');
  });

  it('si se mueve el jugador, el suelo no lo frena', () => {
    const r = resolverRitmo({ ...base, turnosEnEscena: 1, decision: mudanza(true) });
    expect(r.escenaACerrar).toBe('esc-1');
    expect(r.escenaNueva?.lugar).toBe('Cocinas del palacio');
  });

  it('a medianoche, el «más tarde» de un jugador que se mueve es un paso seguido, no una oferta', () => {
    const r = resolverRitmo({
      ...base,
      relojActual: 937, // 23:57 con el calendario por defecto
      decision: {
        ...corte('mas_tarde', 'bajando a las cocinas'),
        escena: { ...corte('mas_tarde', 'bajando a las cocinas').escena, laPideElJugador: true },
      },
    });

    expect(r.ofertaDeSalto).toBeNull();
    expect(r.escenaACerrar).toBe('esc-1');
    expect(r.minutosDelSalto).toBe(0);
    expect(r.minutosTranscurridos).toBeLessThan(30);
  });

  it('a medianoche, el «más tarde» que decide el Director se sigue ofreciendo', () => {
    const r = resolverRitmo({ ...base, relojActual: 937, decision: corte('mas_tarde', 'un rato después') });
    expect(r.ofertaDeSalto).not.toBeNull();
    expect(r.escenaACerrar).toBeNull();
  });

  it('un salto que cruza de día por su nombre se sigue ofreciendo aunque lo provoque el jugador', () => {
    const d = corte('dia_siguiente', 'a la mañana siguiente');
    const r = resolverRitmo({ ...base, decision: { ...d, escena: { ...d.escena, laPideElJugador: true } } });
    expect(r.ofertaDeSalto).not.toBeNull();
    expect(r.escenaACerrar).toBeNull();
  });
});
