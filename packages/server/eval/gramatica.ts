/**
 * Compila contra la API los esquemas de salida estricta y dice si caben.
 *
 * La API rechaza con un 400 («The compiled grammar is too large») un esquema
 * demasiado grande, y las pruebas no lo ven porque el proveedor simulado no
 * compila nada. Ejecutarlo antes de unir cualquier cambio de esquema.
 * Gasto: una llamada de 20 tokens por esquema; un 400 no se cobra.
 *
 * Cada esquema va con el modelo que usa producción: el que pasa su
 * `generarJson` (`modelo: 'rapido'` → `modeloRapido`; sin él → `modeloDirector`).
 * El `effort` sigue la misma regla que `llm/anthropic.ts`.
 *
 * Salida: `NO CABE` si la API rechaza la gramática (400), `ERROR` si falla por
 * otra cosa. Código 0 solo si los ocho caben.
 */
import Anthropic from '@anthropic-ai/sdk';
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';
import { DecisionDirectorEsquema } from '@umbral/shared';
import { cargarConfig } from '../src/config.js';
import { admiteEsfuerzo } from '../src/llm/anthropic.js';
import { ExtraccionEsquema } from '../src/engine/postproceso.js';
import { SalidaEcosEsquema } from '../src/engine/ecos/pasada.js';
import { FichaGeneradaEsquema } from '../src/engine/fichas.js';
import { SugerenciasEsquema } from '../src/engine/sugerencias.js';
import { IntentoPropuestoEsquema } from '../src/engine/arbitro.js';
import { RepartoEsquema } from '../src/engine/reparto.js';
import { ResueltoEsquema } from '../src/engine/resuelto.js';

const config = cargarConfig();

if (!process.env.ANTHROPIC_API_KEY) {
  console.log('  falta ANTHROPIC_API_KEY en el entorno o en .env');
  process.exit(1);
}

/*
 * `rapido` indica que el generarJson del esquema pasa `modelo: 'rapido'`.
 * Solo Sugerencias lo hace; el resto (el árbitro, el reparto y lo resuelto incluidos) usa `modeloDirector`.
 */
const esquemas = [
  { nombre: 'Director', esquema: DecisionDirectorEsquema, modelo: config.modeloDirector, rapido: false },
  { nombre: 'Extracción', esquema: ExtraccionEsquema, modelo: config.modeloDirector, rapido: false },
  { nombre: 'Ecos', esquema: SalidaEcosEsquema, modelo: config.modeloDirector, rapido: false },
  { nombre: 'Fichas', esquema: FichaGeneradaEsquema, modelo: config.modeloDirector, rapido: false },
  { nombre: 'Árbitro', esquema: IntentoPropuestoEsquema, modelo: config.modeloDirector, rapido: false },
  { nombre: 'Reparto', esquema: RepartoEsquema, modelo: config.modeloDirector, rapido: false },
  { nombre: 'Lo resuelto', esquema: ResueltoEsquema, modelo: config.modeloDirector, rapido: false },
  { nombre: 'Sugerencias', esquema: SugerenciasEsquema, modelo: config.modeloRapido, rapido: true },
];

let fallos = 0;
try {
  const cliente = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
  for (const { nombre, esquema, modelo, rapido } of esquemas) {
    // Misma regla que llm/anthropic.ts: con 'rapido' y un modelo sin esfuerzo, no se manda.
    const conEsfuerzo = !(rapido && !admiteEsfuerzo(modelo));
    try {
      await cliente.messages.create({
        model: modelo,
        max_tokens: 20,
        messages: [{ role: 'user', content: 'Responde lo mínimo.' }],
        output_config: {
          format: zodOutputFormat(esquema as never),
          ...(conEsfuerzo ? { effort: 'low' } : {}),
        },
      } as never);
      console.log(`  ${nombre} (${modelo}): cabe`);
    } catch (error) {
      fallos++;
      const mensaje = String((error as Error).message ?? error);
      const esGramatica = error instanceof Anthropic.BadRequestError && /grammar/i.test(mensaje);
      if (esGramatica) {
        console.log(`  ${nombre} (${modelo}): NO CABE — ${mensaje.slice(0, 160)}`);
      } else {
        console.log(`  ${nombre} (${modelo}): ERROR: ${mensaje.slice(0, 160)}`);
      }
    }
  }
} catch (error) {
  fallos++;
  console.log(`  ERROR: ${String((error as Error).message ?? error).slice(0, 160)}`);
}
process.exit(fallos ? 1 : 0);
