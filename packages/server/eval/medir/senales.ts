/**
 * Medida 3 de G7. Antes de E2 no hay tiradas, efectos ni presentaciones, así que
 * las señales se reconstruyen con lo que sí deja `efecto_turno`: un hilo que se
 * mueve, una escena nueva (una inserción en `escena` dentro de `efecto_turno`;
 * equivale al cambio de escena de S29 con `aplicarRitmo`, no se sigue al pie de
 * la letra) o una relación que cambia 5 puntos o más
 * (`cambioRelacion` mueve como mucho 8). Un cambio sin `valor_nuevo` (turno sin
 * sellar) no se puede medir y no cuenta.
 */

export const UMBRAL_RELACION_GRAVE = 5;

export interface FilaEfecto {
  turnoId: string;
  tabla: string;
  operacion: 'insercion' | 'actualizacion';
  valorAnterior: Record<string, unknown> | null;
  valorNuevo: Record<string, unknown> | null;
}

function intensidad(v: Record<string, unknown> | null): number | null {
  const x = v?.['intensidad'];
  return typeof x === 'number' ? x : null;
}

export function senalesDelTurno(filas: FilaEfecto[]): string[] {
  const senales = new Set<string>();
  for (const f of filas) {
    if (f.tabla === 'hilo') senales.add('hilo');
    if (f.tabla === 'escena' && f.operacion === 'insercion') senales.add('escena');
    if (f.tabla === 'relacion' && f.operacion === 'actualizacion') {
      const antes = intensidad(f.valorAnterior);
      const despues = intensidad(f.valorNuevo);
      if (antes !== null && despues !== null && Math.abs(despues - antes) >= UMBRAL_RELACION_GRAVE) {
        senales.add('relacion_grave');
      }
    }
  }
  const orden = ['hilo', 'escena', 'relacion_grave'];
  return orden.filter((s) => senales.has(s));
}

export function rachasSinAvance(conSenal: boolean[]): { maxima: number; rachas: number[] } {
  const rachas: number[] = [];
  let actual = 0;
  for (const s of conSenal) {
    if (s) {
      if (actual > 0) rachas.push(actual);
      actual = 0;
    } else {
      actual += 1;
    }
  }
  if (actual > 0) rachas.push(actual);
  return { maxima: rachas.length ? Math.max(...rachas) : 0, rachas };
}
