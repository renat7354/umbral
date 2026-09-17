/**
 * Genera los iconos de la PWA sin dependencias.
 *
 * El icono es la muesca del raíl: un rombo de latón sobre el fondo de noche
 * del lector. Es el mismo signo que marca cada turno dentro de la aplicación.
 */

import { deflateSync } from 'node:zlib';
import { writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const FONDO = [0x16, 0x18, 0x1c];
const LATON = [0xb8, 0x95, 0x52];

const tablaCrc = (() => {
  const tabla = new Int32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    tabla[n] = c;
  }
  return tabla;
})();

function crc32(buffer) {
  let c = -1;
  for (const byte of buffer) c = tablaCrc[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ -1) >>> 0;
}

function trozo(tipo, datos) {
  const cuerpo = Buffer.concat([Buffer.from(tipo, 'ascii'), datos]);
  const longitud = Buffer.alloc(4);
  longitud.writeUInt32BE(datos.length);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(cuerpo));
  return Buffer.concat([longitud, cuerpo, crc]);
}

function png(tamano, pintar) {
  // Cada fila lleva delante un byte de filtro (0 = sin filtro).
  const filas = [];
  for (let y = 0; y < tamano; y++) {
    const fila = Buffer.alloc(tamano * 3 + 1);
    for (let x = 0; x < tamano; x++) {
      const [r, g, b] = pintar(x, y);
      fila[1 + x * 3] = r;
      fila[2 + x * 3] = g;
      fila[3 + x * 3] = b;
    }
    filas.push(fila);
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(tamano, 0);
  ihdr.writeUInt32BE(tamano, 4);
  ihdr[8] = 8; // profundidad
  ihdr[9] = 2; // color verdadero (RGB)

  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    trozo('IHDR', ihdr),
    trozo('IDAT', deflateSync(Buffer.concat(filas), { level: 9 })),
    trozo('IEND', Buffer.alloc(0)),
  ]);
}

/** Rombo centrado, con un margen generoso para que aguante el recorte maskable. */
function muesca(tamano) {
  const centro = (tamano - 1) / 2;
  const radio = tamano * 0.26;
  return (x, y) => {
    const distancia = Math.abs(x - centro) + Math.abs(y - centro);
    if (distancia > radio) return FONDO;
    // Un borde suave: el rombo no debe verse aserrado a tamaño pequeño.
    const borde = Math.min(1, (radio - distancia) / (tamano * 0.015));
    return LATON.map((c, i) => Math.round(FONDO[i] + (c - FONDO[i]) * borde));
  };
}

const destino = join(dirname(fileURLToPath(import.meta.url)), '..', 'public');
mkdirSync(destino, { recursive: true });

for (const tamano of [192, 512]) {
  writeFileSync(join(destino, `icono-${tamano}.png`), png(tamano, muesca(tamano)));
  console.log(`icono-${tamano}.png`);
}
