// Piloto v2: Valentina en 3:2, estilo de la galería OOC jhh y una referencia de pose por variante.
// Uso: node piloto-pose.mjs <ruta-al-.env> <carpeta .retratos-piloto>   (SOLO=a,b limita variantes)
// La clave se lee del .env y nunca se imprime.
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const [rutaEnv, aqui] = process.argv.slice(2);
const SOLO = process.env.SOLO?.split(',');
const linea = readFileSync(rutaEnv, 'utf8').split(/\r?\n/).find((l) => l.startsWith('GEMINI_API_KEY='));
const clave = linea?.slice('GEMINI_API_KEY='.length).trim().replace(/^["']|["']$/g, '');
if (!clave) throw new Error('Falta GEMINI_API_KEY en el .env');

const API = 'https://generativelanguage.googleapis.com/v1beta';
const MODELO = 'gemini-3.1-flash-image';
const cab = { 'x-goog-api-key': clave, 'content-type': 'application/json' };
const salida = join(aqui, 'valentina-ooc2');
mkdirSync(salida, { recursive: true });

const img = (ruta) => ({
  inline_data: { mime_type: ruta.endsWith('webp') ? 'image/webp' : ruta.endsWith('png') ? 'image/png' : 'image/jpeg', data: readFileSync(ruta).toString('base64') },
});
const pose = (f) => img(join(aqui, 'ref-ooc', 'pose', f));

const ESTILO =
  'Art style: match the gallery reference illustrations as closely as possible: polished modern anime gacha key art, thin clean lineart, soft minimal cel shading, very bright high-key daylight, white and pale blue palette with iridescent accents, glossy hair with sharp light streaks blowing in the wind, almond eyes with thick upper lashes and soft highlights, light blush, dramatic low camera angle looking up at her with a slight dutch tilt, like the references, strongly blurred background, landscape composition. No text, no logos, no watermark, no other people, no guns.';
const PERSONA =
  'The character: Valentina, a 27-year-old Chilean nurse, clearly an adult woman: adult face shape with a defined jaw and cheekbones, but the SAME large glossy anime eyes with layered highlights and thick lashes as the gallery references, faint tired under-eye shadows, slim build with modest natural proportions. Brown skin, dark brown eyes, black hair in a messy loose ponytail with loose strands, blue hospital scrubs with a coffee stain, a stethoscope around her neck and a pen tucked behind her ear.';
const AVISO =
  'Reference images other than Valentina are STYLE AND POSE references only: copy their rendering, camera and body pose, never their character, face, hair color, beret, flower, outfit, harness, weapons, city or any text.';
const MISMA = 'The LAST attached image is Valentina: keep her identical face, hair, skin tone, eye color, scrubs and stethoscope.';
// Emociones: la composición manda desde la imagen de la galería; la base solo aporta la identidad.
const EMOCIONES = ['alegria', 'tristeza', 'enfado', 'sorpresa', 'miedo', 'enamorada', 'riendo', 'pensativa-noche'];
const RECOMPONER =
  'Redraw the FIRST attached image: keep its exact composition, framing, camera angle, tilt and body pose, but replace its character entirely with Valentina. The LAST image is only a close-up of her face for identity: ignore its framing. Never copy the first image character, face, hair color, beret, flower, outfit, harness, weapons, city or any text.';
const FONDO ='Background: a blurred fantasy palace of pale stone and stained glass under a bright sky.';

const BASE = {
  texto: `Waist-up portrait, looking at the viewer, neutral expression, tired but alert, one hand adjusting the stethoscope. ${FONDO}`,
  refs: ['a-02.jpg', 'a-03.jpg', 'd-02.webp'],
};

// Cada variante: la imagen de la galería con la misma emoción como pose.
const VARIANTES = {
  alegria: ['a-02.jpg', `Smile. Camera low and tilted 15 degrees, she is off-center to the right, body turned three-quarters, one hand lifting her hair behind her head, warm relieved smile, hair streaming in the wind. ${FONDO}`],
  tristeza: ['a-06.jpg', `Sad. Camera slightly above her looking down, tilted, she is off-center to the left, head bowed, eyes lowered and glistening, both hands pressed to her chest over the stethoscope. ${FONDO}`],
  enfado: ['a-08.jpg', `Angry. Low camera, strong dutch tilt, her body turned sideways, glaring at the viewer over her shoulder, frowning, jaw set. ${FONDO}`],
  sorpresa: ['a-09.jpg', `Surprised. Waist-up, camera slightly low and tilted, she stands upright with natural anatomy and normal torso length, shoulders pulled back a little, eyes wide, eyebrows raised, mouth open, one hand raised near her collarbone. ${FONDO}`],
  miedo: ['a-10.jpg', `Afraid. Camera close and slightly above, tilted, she shrinks back toward the edge of the frame, wide trembling eyes, sweat drop, hands near her mouth. ${FONDO}`],
  enamorada: ['a-05.jpg', `Shy and smitten. Close-up, face turned to the side, glancing at the viewer from the corner of her eye, deep blush, shy half-smile, arms folded loosely. Fully clothed, tasteful. ${FONDO}`],
  'pensativa-noche': ['a-03.jpg', 'Serious and pensive at night. Camera low and tilted, body turned three-quarters, off-center, one hand at her chin, gazing past the viewer, moonlight and stained-glass colors falling on her face. Background: blurred palace window at night, deep blue.'],
  riendo: ['d-02.webp', `Laughing out loud. Camera tilted, she leans toward the viewer from one side of the frame, eyes crinkled shut with laughter, one hand pressed to her stomach, the other hand empty and relaxed; nothing in her hands, no cups, no objects. She wears ONLY her blue scrubs and stethoscope: no jacket, no coat, no bag, no straps. ${FONDO}`],
  combate: ['a-12.jpg', 'Close combat: dynamic lunge toward the viewer, gripping with BOTH hands one single tall wrought-iron candlestick (one long shaft, one candle cup at the top, a wide base at the bottom) swung like a staff, fierce look. Only that one object, clearly readable. She wears ONLY her blue scrubs: no white dress, no skirt, no cape, no floating fabric. Background: blurred dark palace corridor at night with flying sparks. No blood.'],
  herida: ['a-14.jpg', 'Hit in combat: staggered, head tilted, wincing, sweat, a scrape on her cheek and a bandaged forearm. Background: blurred dark stone palace corridor at night, gothic arches, a few embers; no modern buildings. No gore.'],
  'magia-ataque': ['a-13.jpg', 'Attacking with magic, like a ranged combat shot: dynamic three-quarter stance, one arm thrust forward with the palm open toward the side of the frame, firing a beam of blue stained-glass light and sharp glowing shards, the other arm pulled back for balance, fierce focused look, hair whipping. Hands anatomically correct with five fingers, not in extreme foreground. She wears ONLY her blue scrubs. Background: blurred dark stone palace hall at night; no modern buildings, no guns.'],
  magia: ['a-13.jpg', 'Casting: three-quarter view, waist-up, one hand raised at shoulder height palm up, small in the frame and anatomically correct with five fingers, blue stained-glass light rising from her palm in glowing shards, her face lit blue, astonished. Background: blurred dark stone palace hall at night with stained glass; no modern buildings.'],
};

async function generar(nombre, texto, refs) {
  const ruta = join(salida, `${nombre}.png`);
  if (existsSync(ruta)) return ruta;
  const cuerpo = {
    contents: [{ parts: [{ text: texto }, ...refs] }],
    generationConfig: { responseModalities: ['IMAGE'], imageConfig: { aspectRatio: '3:2' } },
  };
  const inicio = Date.now();
  const r = await (await fetch(`${API}/models/${MODELO}:generateContent`, { method: 'POST', headers: cab, body: JSON.stringify(cuerpo) })).json();
  if (r.error) throw new Error(`${nombre}: ${r.error.status} ${r.error.message}`);
  const parte = r.candidates?.[0]?.content?.parts?.find((p) => p.inlineData || p.inline_data);
  if (!parte) throw new Error(`${nombre}: sin imagen (${r.candidates?.[0]?.finishReason ?? 'sin candidato'})`);
  writeFileSync(ruta, Buffer.from((parte.inlineData ?? parte.inline_data).data, 'base64'));
  console.log(`${nombre}: ok en ${((Date.now() - inicio) / 1000).toFixed(1)} s`);
  return ruta;
}

const base = await generar('base', `${AVISO} ${PERSONA} ${BASE.texto} ${ESTILO}`, BASE.refs.map(pose));
for (const [nombre, [ref, texto]] of Object.entries(VARIANTES)) {
  if (SOLO && !SOLO.includes(nombre)) continue;
  try {
    await generar(nombre, `${EMOCIONES.includes(nombre) ? RECOMPONER : AVISO} ${MISMA} ${PERSONA} ${texto} ${ESTILO}`, [pose(ref), img(EMOCIONES.includes(nombre) ? join(salida, 'cara.png') : base)]);
  } catch (e) {
    console.log(String(e.message));
  }
}
console.log('Imágenes en', salida);
