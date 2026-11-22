/**
 * La línea fija de cada menor, sacada de los datos. Va en la parte volátil del
 * mensaje del Director (todo el elenco) y del Narrador (solo los presentes).
 *
 * El Director necesita el id para cruzarlo con sus decisiones; el Narrador no,
 * y el id de un personaje que el protagonista no conoce no debe llegarle (F7):
 * para él se pasa `conId: false`.
 */
export function lineasDeMenores(
  ids: readonly string[],
  nombreDe: (id: string) => string,
  { conId = true }: { conId?: boolean } = {},
): string {
  return ids
    .map((id) => `- ${conId ? `[${id}] ` : ''}${nombreDe(id)} es menor: nada romántico ni sexual que lo implique.`)
    .join('\n');
}
