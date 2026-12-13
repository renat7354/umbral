/**
 * Los prompts de los retratos, tal como salieron del piloto
 * (docs/superpowers/specs/2026-12-12-retratos-piloto.mjs) pero sin el personaje
 * de prueba: la identidad la ponen `anclaVisual`, la edad y `rasgosFijados`.
 * Solo reciben `DatosRetrato`: nunca el expediente.
 */

import type { RetratosMundo } from '@umbral/shared';
import { VARIANTES_COMUNES, type VarianteRetrato } from './catalogo.js';

export interface DatosRetrato {
  anclaVisual: string;
  /** null: se dice «adult» sin cifra (los adultos sin edad conocida tienen `menor: false`). */
  edad: number | null;
  rasgosFijados: string;
  retratos: RetratosMundo;
}

const ESTILO =
  'Art style: match the gallery reference illustrations as closely as possible: polished modern anime gacha key art, thin clean lineart, soft minimal cel shading, very bright high-key daylight, white and pale blue palette with iridescent accents, glossy hair with sharp light streaks blowing in the wind, almond eyes with thick upper lashes and soft highlights, light blush, dramatic low camera angle looking up at the character with a slight dutch tilt, like the references, strongly blurred background, landscape composition. No text, no logos, no watermark, no other people.';
const AVISO =
  'Reference images other than the character are STYLE AND POSE references only: copy their rendering, camera and body pose, never their character, face, hair color, beret, flower, outfit, harness, weapons, city or any text.';
const MISMA =
  'The LAST attached image is the character: keep the identical face, hair, skin tone, eye color and outfit.';
const RECOMPONER =
  'Redraw the FIRST attached image: keep its composition, framing, camera angle and tilt, take its body pose only as a starting point, and replace its character entirely with the character described below. The LAST image is only a close-up of the face for identity: ignore its framing. Never copy the first image character, face, hair color, beret, flower, outfit, harness, weapons, city or any text.';
const PROHIBICIONES =
  'Hard rules: no guns, no modern buildings, hands anatomically correct with five fingers, exactly one person, a single head and body, same clothing colors as the identity image, ONLY the outfit the character wears in the identity image: no extra jacket, bag or dress. Exactly two arms and two hands in total: when the new pose uses a hand, drop whatever that hand did in the identity image (for example a hand at the neck). Every carried object appears only once and is either held or worn: no duplicate swords, knives, phones or sticks, nothing floating; a weapon drawn into the hand is no longer in its sheath.';
const CARACTER =
  'Personality first: when the character description gives a personality, body language or magic, adapt posture, gestures, the strength of the expression and the look of any magic to it, even if that overrides the default gestures above. Never give the character a gesture that goes against that personality. Show magic effects ONLY if the pose text above asks for magic; otherwise no glow, rings, sparkles or shards at all.';
const MAGIA_POR_DEFECTO = 'Magic: soft glowing light in the colors of the scene.';
const NOCHE_FORZADA = 'at night, dark blue sky, no daylight, no modern buildings';

function persona(d: DatosRetrato): string {
  const edad = d.edad === null ? 'clearly an adult' : `${d.edad}-year-old, clearly an adult`;
  return `The character: ${d.anclaVisual}, ${edad}: adult face shape with a defined jaw and cheekbones, but the SAME large glossy anime eyes with layered highlights and thick lashes as the gallery references. ${d.rasgosFijados}${/Magic:/.test(d.rasgosFijados) ? '' : ` ${MAGIA_POR_DEFECTO}`}`.trim();
}

function fondo(v: VarianteRetrato, d: DatosRetrato): string {
  const texto = v.fondo === 'noche' ? d.retratos.fondoNoche : d.retratos.fondoDia;
  return `Background: ${texto}.${v.id === 'pensativo' ? ` ${NOCHE_FORZADA}.` : ''}`;
}

function neutral(): VarianteRetrato {
  return VARIANTES_COMUNES.find((v) => v.tipo === 'base')!;
}

/** La imagen de identidad: sin pose propia, solo estilo. */
export function promptBase(d: DatosRetrato): string {
  const v = neutral();
  return `${AVISO} ${persona(d)} ${v.prompt} ${fondo(v, d)} ${PROHIBICIONES} ${ESTILO}`;
}

/** Emoción: recompone la imagen de la galería; acción: solo pose y estilo. */
export function promptVariante(v: VarianteRetrato, d: DatosRetrato): string {
  if (v.tipo === 'base') return promptBase(d);
  const cabecera = v.tipo === 'emocion' ? RECOMPONER : AVISO;
  return `${cabecera} ${MISMA} ${persona(d)} ${v.prompt} ${CARACTER} ${fondo(v, d)} ${PROHIBICIONES} ${ESTILO}`;
}
