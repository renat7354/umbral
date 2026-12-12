import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import {
  aprobar, generarBase, generarVariantes, objetivosPorDefecto, puedeTenerRetrato, type Generador, type PersonajeParaRetrato,
} from '../src/engine/retratos/generar.js';
import { variantesDe } from '../src/engine/retratos/catalogo.js';
import { leerManifiesto } from '../src/engine/retratos/almacen.js';

const retratos = {
  fondoDia: 'dia', fondoNoche: 'noche',
  variantesPropias: [
    { id: 'magia', prompt: 'm', pose: 'a-13.jpg', fondo: 'noche' as const, soloEnCombate: false },
    { id: 'magia-ataque', prompt: 'ma', pose: 'a-13.jpg', fondo: 'noche' as const, soloEnCombate: true },
  ],
};
const p: PersonajeParaRetrato = { id: 'valentina', anclaVisual: 'pelo negro', edad: 30, menor: false, retratos };

let dir: string, refs: string, carpeta: string;
let imagen: Buffer;
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'retratos-gen-'));
  refs = join(dir, '_referencias');
  carpeta = join(dir, 'mundo', 'valentina');
  imagen = await sharp({ create: { width: 300, height: 200, channels: 3, background: '#789' } }).png().toBuffer();
  await mkdir(join(refs, 'estilo'), { recursive: true });
  await mkdir(join(refs, 'pose'), { recursive: true });
  for (const f of ['a-02.jpg', 'a-03.jpg', 'd-02.webp']) await writeFile(join(refs, 'estilo', f), 'x');
  for (const v of variantesDe(retratos)) if (v.pose) await writeFile(join(refs, 'pose', v.pose), 'x');
});
afterEach(async () => { await rm(dir, { recursive: true, force: true }); });

function falso() {
  const llamadas: { texto: string; imagenes: { mime: string; datos: Buffer }[] }[] = [];
  const gen: Generador = async (texto, imagenes) => { llamadas.push({ texto, imagenes }); return imagen; };
  return { gen, llamadas };
}

describe('generar retratos', () => {
  it('generarBase escribe neutral, cara y un manifiesto sin aprobar', async () => {
    const { gen, llamadas } = falso();
    await generarBase(p, carpeta, refs, gen);
    expect(llamadas).toHaveLength(1);
    await readFile(join(carpeta, 'neutral.png'));
    await readFile(join(carpeta, 'cara.png'));
    const m = await leerManifiesto(carpeta);
    expect(m?.aprobado).toBe(false);
    expect(m?.rasgosFijados).toBe('dark brown eyes');
  });

  it('si el ancla menciona los ojos no fija los ojos', async () => {
    await generarBase({ ...p, anclaVisual: 'ojos verdes' }, carpeta, refs, falso().gen);
    expect((await leerManifiesto(carpeta))?.rasgosFijados).toBe('');
  });

  it('rehacer la base conserva el rasgosFijados editado a mano y lo usa en el prompt', async () => {
    await generarBase(p, carpeta, refs, falso().gen);
    const m = (await leerManifiesto(carpeta))!;
    await writeFile(join(carpeta, 'manifiesto.json'), JSON.stringify({ ...m, rasgosFijados: 'green eyes, scar on the chin' }));
    const { gen, llamadas } = falso();
    await generarBase(p, carpeta, refs, gen);
    expect(llamadas[0]!.texto).toContain('green eyes, scar on the chin');
    expect((await leerManifiesto(carpeta))?.rasgosFijados).toBe('green eyes, scar on the chin');
  });

  it('objetivosPorDefecto: en el paso base salta a quien ya tiene neutral.png; en los demás, solo a los aprobados', async () => {
    const otra: PersonajeParaRetrato = { ...p, id: 'otra' };
    const aprobada: PersonajeParaRetrato = { ...p, id: 'aprobada' };
    const menor: PersonajeParaRetrato = { ...p, id: 'menor', menor: true };
    const carpetaDe = (x: PersonajeParaRetrato) => join(dir, 'mundo', x.id);
    await generarBase(p, carpetaDe(p), refs, falso().gen);
    await generarBase(aprobada, carpetaDe(aprobada), refs, falso().gen);
    await writeFile(join(carpetaDe(aprobada), 'manifiesto.json'), JSON.stringify({ ...(await leerManifiesto(carpetaDe(aprobada)))!, aprobado: true }));
    const todos = [p, otra, aprobada, menor];
    expect((await objetivosPorDefecto(todos, carpetaDe, 'base')).map((x) => x.id)).toEqual(['otra']);
    expect((await objetivosPorDefecto(todos, carpetaDe, 'variantes')).map((x) => x.id)).toEqual(['valentina', 'otra']);
  });

  it('generarVariantes hace 12 llamadas; emoción con cara, acción con neutral', async () => {
    await generarBase(p, carpeta, refs, falso().gen);
    const cara = await readFile(join(carpeta, 'cara.png'));
    const neutral = await readFile(join(carpeta, 'neutral.png'));
    const { gen, llamadas } = falso();
    const r = await generarVariantes(p, carpeta, refs, gen);
    expect(llamadas).toHaveLength(12);
    expect(r.hechas).toHaveLength(12);
    expect(r.fallidas).toEqual([]);
    const todas = variantesDe(retratos).filter((v) => v.tipo !== 'base');
    todas.forEach((v, i) => {
      const ultima = llamadas[i]!.imagenes.at(-1)!.datos;
      expect(ultima.equals(v.tipo === 'emocion' ? cara : neutral)).toBe(true);
    });
  });

  it('una segunda llamada no repite; `solo` rehace; un fallo no corta', async () => {
    await generarBase(p, carpeta, refs, falso().gen);
    await generarVariantes(p, carpeta, refs, falso().gen);
    const { gen, llamadas } = falso();
    expect((await generarVariantes(p, carpeta, refs, gen)).hechas).toEqual([]);
    expect(llamadas).toHaveLength(0);
    await generarVariantes(p, carpeta, refs, gen, ['alegria']);
    expect(llamadas).toHaveLength(1);
    const malo: Generador = async () => { throw new Error('boom'); };
    expect((await generarVariantes(p, carpeta, refs, malo, ['alegria', 'tristeza'])).fallidas).toEqual(['alegria', 'tristeza']);
  });

  it('aprobar exige neutral y todas las variantes, y dice cuáles faltan', async () => {
    await generarBase(p, carpeta, refs, falso().gen);
    expect((await aprobar(p, carpeta)).length).toBe(12);
    await generarVariantes(p, carpeta, refs, falso().gen);
    expect(await aprobar(p, carpeta)).toEqual([]);
    expect((await leerManifiesto(carpeta))?.aprobado).toBe(true);
  });

  it('puedeTenerRetrato: adulto con ancla; menor o sin ancla no', () => {
    expect(puedeTenerRetrato({ edad: null, menor: false, anclaVisual: 'x' })).toBe(true);
    expect(puedeTenerRetrato({ edad: 30, menor: true, anclaVisual: 'x' })).toBe(false);
    expect(puedeTenerRetrato({ edad: 30, menor: false, anclaVisual: ' ' })).toBe(false);
  });
});
