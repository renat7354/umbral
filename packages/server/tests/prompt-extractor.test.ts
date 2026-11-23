/** Lo que el prompt del extractor tiene que decir (y dejar de decir) tras F4. */

import { describe, expect, it } from 'vitest';
import { decisionDeEmergencia } from '@umbral/shared';
import { bloqueEstableExtractor, mensajeExtractor } from '../src/engine/prompts/extractor.js';
import type { PersonajeNombrable } from '../src/engine/nombres.js';
import { aliasOpaco } from '../src/engine/conocidos.js';

const texto = bloqueEstableExtractor().replace(/\s+/g, ' ');

describe('el prompt del extractor', () => {
  it('la acusación pública es grave para el acusado', () => {
    expect(texto).toContain('Acusar a alguien delante de otros es siempre');
  });

  it('no frena los vínculos entre personajes', () => {
    // «casi siempre ninguno» sigue valiendo para los esfuerzos; aquí solo se comprueba entreEllos.
    expect(texto).not.toContain('Como mucho tres, y casi siempre ninguno');
    expect(texto).toContain('Registra cada vínculo que la prosa enseña');
  });

  it('íntimo nunca con testigos, y lo dice el motor', () => {
    expect(texto).toContain('nunca hay testigos');
    expect(texto).toContain('el motor lo pasa a');
  });

  it('la edad, los alias y los parentescos salen de los datos', () => {
    expect(texto).toContain('La edad y los alias nunca se deducen');
    expect(texto).toContain('Los parentescos que te doy son la verdad');
  });

  it('el acto público del protagonista es un hecho', () => {
    expect(texto).toContain('casi siempre es un hecho');
  });

  it('las cifras y los incisos de la cita', () => {
    expect(texto).toContain('Cada cifra del hecho tiene que estar en su cita');
    expect(texto).toContain('no te saltes un inciso');
  });

  it('«otro» solo si ninguna clase encaja', () => {
    expect(texto).not.toContain("Ante la duda, 'otro'");
    expect(texto).toContain("'otro' solo si ninguna encaja");
  });

  it('un acercamiento pequeño también cuenta', () => {
    expect(texto).toContain('Un acercamiento pequeño también cuenta');
  });

  it('la acusación a solas es normal', () => {
    expect(texto).toContain("Si la acusación es a solas, sin nadie más delante, es 'normal'");
  });

  it('entre ellos se registran los dos sentidos', () => {
    expect(texto).toContain('registra los dos sentidos');
  });

  it('guía rápida del tipo de vínculo', () => {
    expect(texto).toContain("Guía rápida: quien se enfrenta, acusa, desafía o compite → 'rivalidad'");
  });

  it('se mantiene la frase de los menores', () => {
    expect(texto).toContain("'romantico' nunca con un menor, el protagonista incluido");
  });
});

describe('el mensaje del extractor y los conocidos (F7)', () => {
  const orso: PersonajeNombrable = {
    id: 'orso', nombre: 'Orso Vainbrecht', alias: [], epiteto: 'el revisor del chaleco gris',
    nombreEsPalabra: false, conocidoDesdeElInicio: false,
  };
  const ysolde: PersonajeNombrable = {
    id: 'ysolde', nombre: 'Ysolde Marr', alias: [], epiteto: 'la maga del bastón',
    nombreEsPalabra: false, conocidoDesdeElInicio: false,
  };
  const entrada = {
    elenco: [
      { personajeId: 'orso', nombre: 'Orso Vainbrecht', resena: 'Orso revisa billetes.' },
      { personajeId: 'ysolde', nombre: 'Ysolde Marr', resena: 'Maga.' },
    ],
    entradaJugador: 'Le enseño el billete a Orso', historia: { nombreJugador: 'Tú', momento: 'D1' },
    memoriasCandidatas: [], ecos: [],
  } as never;
  const decision = {
    ...decisionDeEmergencia(['orso', 'ysolde']),
    reacciones: [{ personajeId: 'orso', hacia: 'se_aleja' as const, aQue: 'Orso desconfía del billete', desde: 'neutral' }],
  };
  const fijosYsolde = {
    menor: false, edad: null, alias: [], rasgos: [],
    parentescos: [], sinParentesco: [{ con: 'orso', secreto: false }],
  };
  const PROSA = '—Soy Orso —dice el revisor del chaleco gris—. Su billete. Ysolde mira.';
  const mensaje = () =>
    mensajeExtractor({
      entrada, decision, prosa: PROSA,
      enEscena: ['orso', 'ysolde'], ejes: [],
      saben: [{ id: 'e1', hacia: 'orso', version: 'Orso oyó que viajas sin billete' }],
      reparto: new Map([['ysolde', fijosYsolde]]),
      conocidos: { nombrables: [orso, ysolde], conocidos: new Set(['ysolde']), historiaId: 'h1' },
    });
  const ORSO = `{p:${aliasOpaco('orso', 'h1')}}`;
  /** El mensaje sin las dos secciones que van literales: lo que hizo el protagonista y el pasaje. */
  const sinLiterales = (m: string) => m.slice(0, m.indexOf('# Lo que hizo el protagonista'));

  it('un no presentado sale con su marca y su epíteto, y fuera de la entrada y el pasaje no se le nombra', () => {
    const m = mensaje();
    expect(m).toContain(`${ORSO} el revisor del chaleco gris`);
    expect(m).not.toContain('{p:orso}');
    expect(sinLiterales(m)).not.toContain('Orso');
    expect(m).toContain('escribe su marca {p:id}');
    expect(m).not.toContain('{p:kaede}');
  });

  it('el pasaje y la entrada del jugador van literales, aunque nombren a un oculto', () => {
    const m = mensaje();
    expect(m).toContain('# Lo que hizo el protagonista\n\nLe enseño el billete a Orso\n');
    expect(m).toContain(`# El pasaje\n\n${PROSA}\n`);
  });

  it('los ocultos llevan el alias opaco en las reacciones y los parentescos', () => {
    const m = mensaje();
    expect(m).toContain(`- ${ORSO} se aleja:`);
    expect(m).toContain(`sin parentesco con ${ORSO} el revisor del chaleco gris`);
    expect(m).not.toContain('[el revisor');
  });

  it('un presentado sale con su marca y su nombre', () => {
    expect(mensaje()).toContain('{p:ysolde} Ysolde Marr');
  });
});

describe('el id de un oculto no llega al extractor (F7)', () => {
  // Los ids son nombres de pila en minúscula: una marca {p:haruto} le daría el nombre.
  const nombrable = (id: string, nombre: string, epiteto: string): PersonajeNombrable => ({
    id, nombre, alias: [], epiteto, nombreEsPalabra: false, conocidoDesdeElInicio: false,
  });
  const haruto = nombrable('haruto', 'Haruto Sato', 'el chico de la bufanda');
  const valentina = nombrable('valentina', 'Valentina Ruiz', 'la chica del violín');
  const entrada = {
    elenco: [
      { personajeId: 'haruto', nombre: 'Haruto Sato', resena: 'Haruto calla.' },
      { personajeId: 'valentina', nombre: 'Valentina Ruiz', resena: 'Toca.' },
    ],
    entradaJugador: 'Espero', historia: { nombreJugador: 'Tú', momento: 'D1' },
    memoriasCandidatas: [], ecos: [],
  } as never;
  const decision = {
    ...decisionDeEmergencia(['haruto', 'valentina']),
    reacciones: [{ personajeId: 'haruto', hacia: 'se_acerca' as const, aQue: 'Haruto mira a Valentina', desde: 'neutral' }],
  };
  const fijosValentina = {
    menor: false, edad: null, alias: [], rasgos: [],
    parentescos: [], sinParentesco: [{ con: 'haruto', secreto: false }],
  };
  const m = mensajeExtractor({
    entrada, decision, prosa: 'El chico de la bufanda le susurra algo a Valentina.',
    enEscena: ['haruto', 'valentina'], ejes: [],
    saben: [{ id: 'e1', hacia: 'haruto', version: 'oyó que llegaste tarde' }],
    reparto: new Map([['valentina', fijosValentina]]),
    conocidos: { nombrables: [haruto, valentina], conocidos: new Set(['valentina']), historiaId: 'h-ua' },
  });

  it('ni «Haruto» ni «haruto» en ninguna parte; su marca es el alias opaco', () => {
    expect(m.toLowerCase()).not.toContain('haruto');
    expect(m).toContain(`{p:${aliasOpaco('haruto', 'h-ua')}} el chico de la bufanda`);
    expect(m).toContain('{p:px-');
  });

  it('un presentado conserva su marca con el id', () => {
    expect(m).toContain('{p:valentina} Valentina Ruiz');
  });
});

describe('el lugar del protagonista (F7b)', () => {
  it('el prompt pide dónde acaba el protagonista, y que sea un lugar', () => {
    expect(texto).toContain('**lugarDelProtagonista**');
    expect(texto).toContain('Es un lugar, nunca una persona');
  });
});
