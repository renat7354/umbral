import type { DecisionDirector } from '@umbral/shared';

/**
 * Quién queda en escena DESPUÉS de aplicar una decisión del Director.
 *
 * Es la única fuente de verdad sobre el reparto: no se guarda en ninguna tabla,
 * se deriva del turno. Así el rebobinado no tiene que deshacer también el
 * reparto — desaparece solo al desaparecer el turno.
 */
export function elencoTrasDecision(decision: DecisionDirector | null): string[] {
  if (!decision) return [];
  const salen = new Set(decision.salen.map((s) => s.personajeId));
  const dentro: string[] = [];
  const vistos = new Set<string>();

  for (const lista of [decision.enEscena, decision.entran]) {
    for (const entrada of lista) {
      const id = entrada.personajeId;
      if (!salen.has(id) && !vistos.has(id)) {
        vistos.add(id);
        dentro.push(id);
      }
    }
  }
  return dentro;
}

/** Por qué está cada uno, para el panel de escena y la pantalla del porqué. */
export function motivosDeEscena(decision: DecisionDirector | null): Record<string, string> {
  const motivos: Record<string, string> = {};
  if (!decision) return motivos;
  for (const e of decision.enEscena) motivos[e.personajeId] = e.motivo;
  for (const e of decision.entran) motivos[e.personajeId] = e.motivoDiegetico;
  return motivos;
}
