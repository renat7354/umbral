/**
 * Comparación a ciegas de las sugerencias: Haiku 4.5 contra Haiku 5.5.
 *
 * Toma 10 turnos reales de las partidas de prueba de la medición (dos por
 * partida, de partidas distintas), monta el mismo `ContextoSugerencias` que el
 * post-proceso y pide las tres sugerencias a cada modelo con la misma llamada
 * (`SISTEMA_SUGERENCIAS` + `mensajeSugerencias`, mismo esquema). Por turno
 * sortea cuál sale como A y cuál como B, y escribe:
 *
 *   <salida>/sugerencias-ciegas.md     lo que lee el usuario (sin nombres de modelo)
 *   <salida>/sugerencias-claves.json   qué modelo es A en cada turno
 *
 * Solo LEE la copia de los datos: no escribe filas ni migra. Gasta API.
 *
 *   npm run eval:sugerencias -- --datos <copia>/umbral --salida <carpeta>
 *
 * Opciones:
 *   --datos <ruta>    copia del directorio PGlite (nunca packages/server/datos)
 *   --salida <ruta>   carpeta donde dejar el .md y el .json
 *   --turnos <n>      turnos a comparar (por defecto 10)
 */

import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { z } from 'zod';
import type { DecisionDirector } from '@umbral/shared';
import { cargarConfig } from '../src/config.js';
import { crearDb, type Db } from '../src/db/client.js';
import { confiarEnCertificadosDelSistema } from '../src/util/certificados.js';
import { ConReintentos, ProveedorAnthropic, type Uso } from '../src/llm/index.js';
import { costeUsd } from '../src/llm/precios.js';
import { elencoTrasDecision } from '../src/engine/escena.js';
import {
  SISTEMA_SUGERENCIAS,
  mensajeSugerencias,
  type ContextoSugerencias,
} from '../src/engine/prompts/sugerencias.js';

const MODELO_VIEJO = 'claude-haiku-4-5-20251001';
const MODELO_NUEVO = 'claude-haiku-5-5';
const MODELOS = [MODELO_VIEJO, MODELO_NUEVO] as const;
const MUNDO_PROHIBIDO = 'ua-el-asiento-vacio';
const PALABRAS_DE_PROSA = 120;

const SugerenciasEsquema = z.object({ sugerencias: z.array(z.string()) });

function fallar(mensaje: string): never {
  console.error(`\n  ✗ ${mensaje}\n`);
  process.exit(1);
}

function leerArgumentos(argv: string[]): { datos: string; salida: string; turnos: number } {
  let datos = '';
  let salida = '';
  let turnos = 10;
  for (let i = 0; i < argv.length; i++) {
    const valor = argv[i + 1];
    switch (argv[i]) {
      case '--datos':
        if (!valor) fallar('--datos necesita una ruta.');
        datos = valor;
        i++;
        break;
      case '--salida':
        if (!valor) fallar('--salida necesita una carpeta.');
        salida = valor;
        i++;
        break;
      case '--turnos': {
        const n = Number(valor);
        if (!Number.isInteger(n) || n < 1) fallar('--turnos necesita un entero positivo.');
        turnos = n;
        i++;
        break;
      }
      default:
        fallar(`Argumento desconocido: ${argv[i]}`);
    }
  }
  if (!datos) fallar('Falta --datos <copia del directorio PGlite>.');
  if (!salida) fallar('Falta --salida <carpeta>.');
  if (/packages[\\/]server[\\/]datos/i.test(resolve(datos))) {
    fallar('--datos apunta a las partidas reales: usa una copia.');
  }
  return { datos: resolve(datos), salida: resolve(salida), turnos };
}

interface TurnoElegido {
  historiaId: string;
  titulo: string;
  mundo: string;
  turnoId: string;
  indice: number;
  contexto: ContextoSugerencias;
}

function barajar<T>(lista: T[]): T[] {
  const copia = [...lista];
  for (let i = copia.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copia[i], copia[j]] = [copia[j]!, copia[i]!];
  }
  return copia;
}

/**
 * Las partidas de la medición: las más recientes con llamadas registradas.
 * (Las del usuario no tienen `llamada_modelo` o son más antiguas.)
 */
async function elegirTurnos(db: Db, cuantos: number): Promise<TurnoElegido[]> {
  const { rows: historias } = await db.query<{
    id: string; titulo: string; mundo_id: string; nombre_jugador: string;
  }>(
    `SELECT h.id, h.titulo, h.mundo_id, h.nombre_jugador
       FROM historia h
      WHERE h.mundo_id <> $1
        AND EXISTS (SELECT 1 FROM llamada_modelo l WHERE l.historia_id = h.id)
      ORDER BY h.creada_en DESC
      LIMIT 5`,
    [MUNDO_PROHIBIDO],
  );
  if (historias.length === 0) fallar('No hay partidas de prueba con llamadas registradas.');

  // Candidatos por partida: turnos con prosa, no el primero, con decisión.
  const candidatos = new Map<string, TurnoElegido[]>();
  for (const h of historias) {
    const { rows: turnos } = await db.query<{
      id: string; indice: number; entrada_jugador: string; prosa: string;
      decision_director: DecisionDirector | null;
    }>(
      `SELECT id, indice, entrada_jugador, prosa, decision_director
         FROM turno
        WHERE historia_id = $1 AND indice > 0 AND prosa <> ''
          AND decision_director IS NOT NULL
        ORDER BY indice`,
      [h.id],
    );
    const { rows: escenas } = await db.query<{ proposito: string }>(
      `SELECT proposito FROM escena WHERE historia_id = $1 ORDER BY indice DESC`,
      [h.id],
    );
    const lista: TurnoElegido[] = [];
    for (const t of turnos) {
      const presentesIds = elencoTrasDecision(t.decision_director);
      const presentes = presentesIds.length
        ? (
            await db.query<{ nombre: string; resena: string }>(
              `SELECT nombre, resena FROM personaje WHERE mundo_id = $1 AND id = ANY($2)`,
              [h.mundo_id, presentesIds],
            )
          ).rows
        : [];
      lista.push({
        historiaId: h.id,
        titulo: h.titulo,
        mundo: h.mundo_id,
        turnoId: t.id,
        indice: t.indice,
        contexto: {
          prosa: t.prosa,
          // El turno no apunta a su escena: se usa el propósito de la más
          // reciente que lo declara. Vale para comparar dos modelos con el
          // mismo contexto.
          proposito: escenas.find((e) => e.proposito)?.proposito ?? '',
          presentes: presentes.map((p) => ({ nombre: p.nombre, resena: p.resena })),
          ultimaAccion: t.entrada_jugador,
          // Sin velado: compara modelos sobre los mismos turnos, como antes de F7.
          conocidos: { nombrables: [], conocidos: new Set<string>() },
        },
      });
    }
    if (lista.length > 0) candidatos.set(h.id, lista);
  }

  // Reparto: primero 2 por partida (turnos distintos al azar); si faltan,
  // se completa con los que sobren.
  const elegidos: TurnoElegido[] = [];
  const sobrantes: TurnoElegido[] = [];
  for (const lista of candidatos.values()) {
    const barajados = barajar(lista);
    elegidos.push(...barajados.slice(0, 2));
    sobrantes.push(...barajados.slice(2));
  }
  const recortados = barajar(elegidos).slice(0, cuantos);
  if (recortados.length < cuantos) {
    recortados.push(...barajar(sobrantes).slice(0, cuantos - recortados.length));
  }
  if (recortados.length < cuantos) {
    console.warn(`  Aviso: solo hay ${recortados.length} turnos disponibles.`);
  }
  return recortados;
}

function ultimasPalabras(texto: string, n: number): string {
  const palabras = texto.split(/\s+/).filter(Boolean);
  return palabras.length <= n ? palabras.join(' ') : `… ${palabras.slice(-n).join(' ')}`;
}

async function main() {
  const args = leerArgumentos(process.argv.slice(2));
  const config = cargarConfig();
  if (!config.anthropicApiKey) fallar('Falta ANTHROPIC_API_KEY en el entorno (.env).');

  confiarEnCertificadosDelSistema();

  const db = await crearDb({ tipo: 'pglite', ruta: args.datos });
  let turnos: TurnoElegido[];
  try {
    turnos = await elegirTurnos(db, args.turnos);
  } finally {
    await db.cerrar();
  }
  if (turnos.length === 0) fallar('No se encontró ningún turno utilizable.');

  const proveedores = new Map(
    MODELOS.map((modelo) => [
      modelo,
      new ConReintentos(
        new ProveedorAnthropic({
          apiKey: config.anthropicApiKey,
          modeloNarrador: config.modeloNarrador,
          modeloDirector: config.modeloDirector,
          modeloRapido: modelo,
        }),
      ),
    ]),
  );

  console.log('');
  console.log(`  Comparación a ciegas: ${turnos.length} turnos × ${MODELOS.length} modelos`);

  // Se llama a `generarJson` con el mismo prompt y esquema que
  // `generarSugerencias`, porque esa función esconde el uso.
  const pedir = async (modelo: (typeof MODELOS)[number], t: TurnoElegido) => {
    const proveedor = proveedores.get(modelo)!;
    try {
      const r = await proveedor.generarJson({
        sistema: SISTEMA_SUGERENCIAS,
        usuario: mensajeSugerencias(t.contexto),
        esquema: SugerenciasEsquema,
        modelo: 'rapido',
        maxTokens: 1500,
        etiqueta: { paso: 'sugerencias', historiaId: t.historiaId, turnoId: t.turnoId },
      });
      return {
        sugerencias: r.valor.sugerencias.map((s) => s.trim()).filter(Boolean).slice(0, 3),
        uso: r.uso,
        modeloRespuesta: r.modelo,
        error: null as string | null,
      };
    } catch (error) {
      return {
        sugerencias: [] as string[],
        uso: null as Uso | null,
        modeloRespuesta: modelo,
        error: error instanceof Error ? error.message : String(error),
      };
    }
  };

  let costeTotal = 0;
  let sinPrecio = false;
  const costePorModelo: Record<string, number> = { [MODELO_VIEJO]: 0, [MODELO_NUEVO]: 0 };
  const md: string[] = [
    '# Sugerencias a ciegas',
    '',
    'Para cada turno, elige la lista (A o B) que te parezca mejor: aperturas, no',
    'resoluciones; ocho palabras o menos; una que se salga del eje obvio; nada que',
    'decida lo que sientes. Anota solo la letra por turno.',
    '',
  ];
  const claves: Record<string, { turnoId: string; historiaId: string; A: string; B: string }> = {};

  for (const [i, t] of turnos.entries()) {
    const [r1, r2] = await Promise.all([pedir(MODELO_VIEJO, t), pedir(MODELO_NUEVO, t)]);
    for (const [modelo, r] of [[MODELO_VIEJO, r1], [MODELO_NUEVO, r2]] as const) {
      if (r.error) console.warn(`  turno ${i + 1}, ${modelo}: ${r.error}`);
      if (r.uso) {
        const c = costeUsd(r.modeloRespuesta, r.uso) ?? costeUsd(modelo, r.uso);
        if (c === null) sinPrecio = true;
        else {
          costeTotal += c;
          costePorModelo[modelo] = (costePorModelo[modelo] ?? 0) + c;
        }
      }
    }

    const viejoEsA = Math.random() < 0.5;
    const [a, b] = viejoEsA ? [r1, r2] : [r2, r1];
    const lista = (r: typeof r1) =>
      r.sugerencias.length
        ? r.sugerencias.map((s) => `- ${s}`).join('\n')
        : '- (no devolvió sugerencias)';

    claves[`turno-${i + 1}`] = {
      turnoId: t.turnoId,
      historiaId: t.historiaId,
      A: viejoEsA ? MODELO_VIEJO : MODELO_NUEVO,
      B: viejoEsA ? MODELO_NUEVO : MODELO_VIEJO,
    };

    md.push(
      `## Turno ${i + 1}`,
      '',
      `*${t.titulo} (${t.mundo}), turno ${t.indice}*`,
      '',
      `**Presentes:** ${t.contexto.presentes.map((p) => p.nombre).join(', ') || 'nadie'}`,
      '',
      `**Tu última acción:** ${t.contexto.ultimaAccion || '(la escena arranca)'}`,
      '',
      '**El pasaje (final):**',
      '',
      `> ${ultimasPalabras(t.contexto.prosa, PALABRAS_DE_PROSA)}`,
      '',
      '**Lista A**',
      '',
      lista(a),
      '',
      '**Lista B**',
      '',
      lista(b),
      '',
      '---',
      '',
    );
    console.log(`  turno ${i + 1}/${turnos.length} hecho`);
  }

  mkdirSync(args.salida, { recursive: true });
  const rutaMd = join(args.salida, 'sugerencias-ciegas.md');
  const rutaClaves = join(args.salida, 'sugerencias-claves.json');
  writeFileSync(rutaMd, md.join('\n'), 'utf8');
  writeFileSync(rutaClaves, JSON.stringify(claves, null, 2), 'utf8');

  console.log('');
  console.log(`  Coste total: ${costeTotal.toFixed(4)} USD` + (sinPrecio ? ' (alguna llamada sin precio)' : ''));
  console.log(`    ${MODELO_VIEJO}: ${costePorModelo[MODELO_VIEJO]?.toFixed(4)} USD`);
  console.log(`    ${MODELO_NUEVO}: ${costePorModelo[MODELO_NUEVO]?.toFixed(4)} USD`);
  console.log(`  Para leer:  ${rutaMd}`);
  console.log(`  Claves (no mirar hasta elegir):  ${rutaClaves}`);
  console.log('');
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
