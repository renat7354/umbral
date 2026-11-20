/**
 * La línea fija de cada menor, sacada de los datos. Va en la parte volátil del
 * mensaje del Director (todo el elenco) y del Narrador (solo los presentes).
 */
export function lineasDeMenores(ids: readonly string[], nombreDe: (id: string) => string): string {
  return ids.map((id) => `- [${id}] ${nombreDe(id)} es menor: nada romántico ni sexual que lo implique.`).join('\n');
}
