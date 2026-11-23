/**
 * Compila contra la API los esquemas de salida estricta y dice si caben.
 *
 * La API rechaza con un 400 («The compiled grammar is too large») un esquema
 * demasiado grande, y las pruebas no lo ven porque el proveedor simulado no
 * compila nada. Ejecutarlo antes de unir cualquier cambio de esquema.
 * Gasto: una llamada de 20 tokens por esquema; un 400 no se cobra.
 */
import Anthropic from '@anthropic-ai/sdk';
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';
import { DecisionDirectorEsquema } from '@umbral/shared';
import { cargarConfig } from '../src/config.js';
import { ExtraccionEsquema } from '../src/engine/postproceso.js';

const config = cargarConfig();
const cliente = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

/*
 * La extracción pide `modelo: 'rapido'` en el post-proceso, y el proveedor lo
 * resuelve a `modeloRapido` (llm/anthropic.ts). Aquí se usa el mismo modelo
 * para que la comprobación refleje la llamada real.
 */
const esquemas = [
  { nombre: 'Director', esquema: DecisionDirectorEsquema, modelo: config.modeloDirector },
  { nombre: 'Extracción', esquema: ExtraccionEsquema, modelo: config.modeloRapido },
];

let fallos = 0;
for (const { nombre, esquema, modelo } of esquemas) {
  try {
    await cliente.messages.create({
      model: modelo,
      max_tokens: 20,
      messages: [{ role: 'user', content: 'Responde lo mínimo.' }],
      output_config: { format: zodOutputFormat(esquema as never), effort: 'low' },
    } as never);
    console.log(`  ${nombre} (${modelo}): cabe`);
  } catch (error) {
    fallos++;
    console.log(`  ${nombre} (${modelo}): NO CABE — ${String((error as Error).message).slice(0, 160)}`);
  }
}
process.exit(fallos ? 1 : 0);
