/**
 * `npm run retratos -- <mundo> [personajeId] --paso base|variantes|aprobar|rehacer <id>[,<id>]`
 * Genera y aprueba los retratos de los personajes del mundo. Sin lógica propia:
 * lee el mundo, construye el generador y llama a engine/retratos/generar.ts.
 */

import { spawn } from 'node:child_process';
import { writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { cargarConfig } from './config.js';
import { crearDb } from './db/client.js';
import { migrar } from './db/migrate.js';
import { BaseDeDatosOcupada } from './db/cerrojo.js';
import { DIRECTORIO_MUNDOS, leerMundoDeDisco } from './worlds/loader.js';
import { carpetaDe, carpetaReferencias, carpetasRetratos, hashAncla, leerManifiesto, montarLamina } from './engine/retratos/almacen.js';
import { variantesDe } from './engine/retratos/catalogo.js';
import { generadorGemini } from './engine/retratos/gemini.js';
import {
  aprobar, generarBase, generarVariantes, objetivosPorDefecto, puedeTenerRetrato, type Generador, type PersonajeParaRetrato,
} from './engine/retratos/generar.js';

const COSTE_IMAGEN_USD = 0.07;
const PASOS = ['base', 'variantes', 'aprobar', 'rehacer'];

function salir(mensaje: string): never {
  console.error(mensaje);
  process.exit(1);
}

const args = process.argv.slice(2);
const iPaso = args.indexOf('--paso');
const paso = iPaso >= 0 ? args[iPaso + 1] : undefined;
const resto = args.filter((_, i) => i !== iPaso && i !== iPaso + 1);
if (!paso || !PASOS.includes(paso)) salir('Uso: npm run retratos -- <mundo> [personajeId] --paso base|variantes|aprobar|rehacer <id>[,<id>]');
const [mundoId, ...demas] = resto;
if (!mundoId) salir('Falta el mundo.');
const idsRehacer = paso === 'rehacer' ? (demas.pop() ?? '').split(',').filter(Boolean) : [];
if (paso === 'rehacer' && idsRehacer.length === 0) salir('«rehacer» necesita los ids a regenerar, separados por comas.');
const personajeId = demas[0];

const enDisco = await leerMundoDeDisco(join(DIRECTORIO_MUNDOS, mundoId));
const retratos = enDisco.mundo.retratos;
if (!retratos) salir(`El mundo «${mundoId}» no tiene bloque «retratos».`);
const config = cargarConfig();
const raiz = dirname(DIRECTORIO_MUNDOS);
const refs = carpetaReferencias(raiz);
const carpetas = carpetasRetratos(raiz, config);

const todos: PersonajeParaRetrato[] = enDisco.personajes.map((c) => ({
  id: c.id, anclaVisual: c.anclaVisual ?? '', edad: c.fijos.edad ?? null, menor: c.fijos.menor !== false, retratos,
}));
const carpeta = (p: PersonajeParaRetrato) => carpetaDe(carpetas, mundoId, p.id, null);

let objetivos: PersonajeParaRetrato[];
if (personajeId) {
  const p = todos.find((x) => x.id === personajeId);
  if (!p) salir(`El mundo «${mundoId}» no tiene al personaje «${personajeId}».`);
  if (!puedeTenerRetrato(p)) salir(`«${personajeId}» no puede tener retrato (menor o sin ancla visual).`);
  objetivos = [p];
} else {
  objetivos = await objetivosPorDefecto(todos, carpeta, paso);
}
if (objetivos.length === 0) salir('No hay personajes por procesar.');

for (const p of objetivos) {
  const m = await leerManifiesto(carpeta(p));
  if (m && m.hashAncla !== hashAncla(p.anclaVisual)) {
    console.warn(`Aviso: el anclaVisual de «${p.id}» ya no coincide con el del manifiesto; sus retratos pueden estar desfasados.`);
  }
}

function abrir(ruta: string): void {
  if (process.platform === 'win32') spawn('cmd', ['/c', 'start', '', ruta], { stdio: 'ignore', detached: true }).unref();
  else console.log(`Abre: ${ruta}`);
}

if (paso === 'aprobar') {
  for (const p of objetivos) {
    const faltan = await aprobar(p, carpeta(p));
    console.log(faltan.length ? `${p.id}: no se aprueba, faltan ${faltan.join(', ')}` : `${p.id}: aprobado`);
    if (faltan.length) process.exitCode = 1;
  }
  process.exit();
}

const nVariantes = variantesDe(retratos).length - 1;
const imagenes = (p: PersonajeParaRetrato) =>
  paso === 'base' ? 1 : paso === 'variantes' ? nVariantes : idsRehacer.length;
const total = objetivos.reduce((s, p) => s + imagenes(p), 0);
console.log(`Va a costar ~${(total * COSTE_IMAGEN_USD).toFixed(2)} USD (${total} imágenes)`);
if (paso === 'rehacer' && idsRehacer.includes('neutral')) {
  console.warn('Aviso: rehacer la base invalida las variantes; vuelve a generarlas con --paso rehacer <ids> o borrándolas.');
}

if (!config.geminiApiKey) salir('Falta GEMINI_API_KEY en el .env.');
let db;
try {
  db = await crearDb({ tipo: 'pglite', ruta: config.rutaPglite });
} catch (error) {
  if (error instanceof BaseDeDatosOcupada) salir('El servidor está en marcha: páralo antes de generar retratos.');
  throw error;
}
await migrar(db);
const gen: Generador = generadorGemini(db, config);

try {
  for (const p of objetivos) {
    const dir = carpeta(p);
    console.log(`\n${p.id}`);
    // Un fallo en uno no aborta a los demás; el comando acaba con exitCode 1.
    try {
      if (paso === 'base' || idsRehacer.includes('neutral')) {
        await generarBase(p, dir, refs, gen);
        console.log(`  base: ${join(dir, 'neutral.png')}`);
        if (paso === 'base') {
          abrir(join(dir, 'neutral.png'));
          continue;
        }
      }
      const solo = paso === 'rehacer' ? idsRehacer.filter((i) => i !== 'neutral') : undefined;
      if (paso === 'rehacer' && solo!.length === 0) continue;
      const { hechas, fallidas } = await generarVariantes(p, dir, refs, gen, solo);
      console.log(`  hechas: ${hechas.join(', ') || '-'}${fallidas.length ? `; fallidas: ${fallidas.join(', ')}` : ''}`);
      if (fallidas.length) process.exitCode = 1;
      const lamina = join(dir, 'lamina.jpg');
      await writeFile(lamina, await montarLamina(dir, variantesDe(retratos).map((v) => v.id)));
      abrir(lamina);
    } catch (error) {
      console.error(`  ${p.id}: falló — ${error instanceof Error ? error.message : String(error)}`);
      process.exitCode = 1;
    }
  }
} finally {
  await db.cerrar();
}
