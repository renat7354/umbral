/**
 * El catálogo de variantes de retrato: las comunes a todos los mundos y las
 * propias de cada uno (`mundo.retratos.variantesPropias`).
 *
 * Los ids son estables y sin género; el archivo de cada variante es `<id>.png`.
 * Los prompts salen del piloto (docs/superpowers/specs/2026-12-12-retratos-piloto.mjs)
 * sin el fondo ni la ropa del personaje de prueba: el fondo lo pone `fondo`
 * (día o noche, según el mundo) y la identidad, la base del personaje.
 */

import type { RetratosMundo } from '@umbral/shared';

export type IdVariante = string;

export interface VarianteRetrato {
  id: IdVariante;
  tipo: 'base' | 'emocion' | 'accion';
  /** Archivo de retratos/_referencias/pose/, p. ej. 'a-02.jpg'. La base no lleva. */
  pose: string | null;
  /** Texto en inglés de la pose y la expresión. */
  prompt: string;
  fondo: 'dia' | 'noche';
  /** Solo se genera para adultos (hoy, solo 'enamorado'). */
  soloAdultos: boolean;
  soloEnCombate: boolean;
}

function v(
  id: string,
  tipo: VarianteRetrato['tipo'],
  pose: string | null,
  prompt: string,
  extra: Partial<Pick<VarianteRetrato, 'fondo' | 'soloAdultos' | 'soloEnCombate'>> = {},
): VarianteRetrato {
  return { id, tipo, pose, prompt, fondo: 'dia', soloAdultos: false, soloEnCombate: false, ...extra };
}

export const VARIANTES_COMUNES: readonly VarianteRetrato[] = [
  v('neutral', 'base', null, 'Waist-up portrait, looking at the viewer, neutral expression, calm but alert.'),
  v('alegria', 'emocion', 'a-02.jpg', 'Smile. Camera low and tilted 15 degrees, off-center to the right, body turned three-quarters, one hand lifting the hair behind the head, warm relieved smile, hair streaming in the wind.'),
  v('tristeza', 'emocion', 'a-06.jpg', 'Sad. Camera slightly above looking down, tilted, off-center to the left, head bowed, eyes lowered and glistening, both hands pressed to the chest.'),
  v('enfado', 'emocion', 'a-08.jpg', 'Angry. Low camera, strong dutch tilt, body turned sideways, glaring at the viewer over the shoulder, frowning, jaw set.'),
  v('miedo', 'emocion', 'a-10.jpg', 'Afraid. Camera close and slightly above, tilted, shrinking back toward the edge of the frame, wide trembling eyes, sweat drop, hands near the mouth.'),
  v('sorpresa', 'emocion', 'a-09.jpg', 'Surprised. Waist-up, camera slightly low and tilted, standing upright with natural anatomy and normal torso length, shoulders pulled back a little, eyes wide, eyebrows raised, mouth open, one hand raised near the collarbone.'),
  v('enamorado', 'emocion', 'a-05.jpg', 'Shy and smitten. Close-up, face turned to the side, glancing at the viewer from the corner of the eye, deep blush, shy half-smile, arms folded loosely. Fully clothed, tasteful.', { soloAdultos: true }),
  v('riendo', 'emocion', 'd-02.webp', 'Laughing out loud. Camera tilted, leaning toward the viewer from one side of the frame, eyes crinkled shut with laughter, one hand pressed to the stomach, the other hand empty and relaxed; nothing in the hands, no cups, no objects. No jacket, no coat, no bag, no straps.'),
  v('pensativo', 'emocion', 'a-03.jpg', 'Serious and pensive at night. Camera low and tilted, body turned three-quarters, off-center, one hand at the chin, gazing past the viewer, moonlight and stained-glass colors falling on the face.', { fondo: 'noche' }),
  v('combate', 'accion', 'a-12.jpg', 'Close combat: dynamic lunge toward the viewer, fierce look, attacking with the weapon this character carries in the description (sword, knives, staff...). If the description gives no weapon, one single improvised object the character carries or could grab. Clearly readable; no weapons beyond those. Keep exactly the clothing of the base image, no extra fabric. Flying sparks. No blood.', { fondo: 'noche' }),
  v('herido', 'accion', 'a-14.jpg', 'Hit in combat: staggered, head tilted, wincing, sweat, a scrape on the cheek and a bandaged forearm. A few embers. No gore.', { fondo: 'noche' }),
];

/** Las comunes y, después, las propias del mundo. */
export function variantesDe(retratos: RetratosMundo): VarianteRetrato[] {
  return [
    ...VARIANTES_COMUNES,
    ...retratos.variantesPropias.map((p) =>
      v(p.id, 'accion', p.pose, p.prompt, { fondo: p.fondo, soloEnCombate: p.soloEnCombate }),
    ),
  ];
}

/** Para validar lo que llega de fuera (la ruta de la imagen): solo ids del catálogo. */
export function esIdVariante(id: string, retratos: RetratosMundo): boolean {
  return variantesDe(retratos).some((x) => x.id === id);
}
