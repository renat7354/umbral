/** Lo que el prompt del extractor tiene que decir (y dejar de decir) tras F4. */

import { describe, expect, it } from 'vitest';
import { bloqueEstableExtractor } from '../src/engine/prompts/extractor.js';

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
