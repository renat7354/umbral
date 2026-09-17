import { randomUUID } from 'node:crypto';

/** Ids legibles: `turno_3f2a...`. Ayuda mucho al depurar consultas a mano. */
export function nuevoId(prefijo: string): string {
  return `${prefijo}_${randomUUID().replace(/-/g, '').slice(0, 16)}`;
}
