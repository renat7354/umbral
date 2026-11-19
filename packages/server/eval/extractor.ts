/**
 * Banco de pruebas del extractor.
 *
 * Pasa los casos fijos de `casos-extractor.ts` por la llamada REAL del
 * extractor —el mismo sistema, el mismo mensaje, el mismo esquema y el mismo
 * carril (el del Director, esfuerzo bajo) que usa el post-proceso— y puntúa
 * lo que devuelve. Gasta API: no forma parte de `vitest run`.
 *
 *   npm run eval:extractor -- --modelo claude-sonnet-5 --modelo claude-haiku-5-5 --repeticiones 3
 *
 * Opciones:
 *   --modelo <id>         modelo a probar (repetible; por defecto MODELO_DIRECTOR)
 *   --repeticiones <n>    veces que se pasa cada caso (por defecto 3)
 *   --casos <id,id>       solo esos casos
 *   --concurrencia <n>    llamadas a la vez (por defecto 4)
 *   --reservados          solo el conjunto reservado (por defecto se excluye; se ejecuta al cierre de E1)
 *   --fijar-referencia    guarda esta ejecución como referencia-<modelo>.json
 *                         (solo con el banco normal entero: ni --reservados ni --casos)
 *
 * Deja en `eval/resultados/` el crudo de cada modelo (`<fecha>-<modelo>.json`)
 * y un `informe.md`.
 */

import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cargarConfig } from '../src/config.js';
import { confiarEnCertificadosDelSistema } from '../src/util/certificados.js';
import { ConReintentos, ProveedorAnthropic } from '../src/llm/index.js';
import { CASOS } from './casos-extractor.js';
import { CASOS_RESERVADOS } from './casos-reservados.js';
import { cargadorDeMundos, MUNDO_POR_DEFECTO } from './contexto.js';
import {
  mismosCasos,
  motivoParaNoFijarReferencia,
  ocultadorDeReservados,
  pasarCaso,
  precargarCasos,
  seleccionarCasos,
} from './pasar.js';
import { generarInforme, resumir, type Comparacion, type Ejecucion } from './informe.js';

const DIR_RESULTADOS = join(dirname(fileURLToPath(import.meta.url)), 'resultados');

interface Argumentos {
  modelos: string[];
  repeticiones: number;
  casos: string[] | null;
  concurrencia: number;
  fijarReferencia: boolean;
  reservados: boolean;
}

function fallar(mensaje: string): never {
  console.error(`\n  ✗ ${mensaje}\n`);
  process.exit(1);
}

function leerArgumentos(argv: string[]): Argumentos {
  const args: Argumentos = {
    modelos: [],
    repeticiones: 3,
    casos: null,
    concurrencia: 4,
    fijarReferencia: false,
    reservados: false,
  };
  const entero = (valor: string | undefined, nombre: string) => {
    const n = Number(valor);
    if (!Number.isInteger(n) || n < 1) fallar(`${nombre} necesita un entero positivo.`);
    return n;
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const valor = argv[i + 1];
    switch (a) {
      case '--modelo':
        if (!valor || valor.startsWith('--')) fallar('--modelo necesita un id de modelo.');
        args.modelos.push(valor);
        i++;
        break;
      case '--repeticiones':
        args.repeticiones = entero(valor, '--repeticiones');
        i++;
        break;
      case '--concurrencia':
        args.concurrencia = entero(valor, '--concurrencia');
        i++;
        break;
      case '--casos':
        if (!valor || valor.startsWith('--')) fallar('--casos necesita ids separados por comas.');
        args.casos = valor.split(',').map((s) => s.trim()).filter(Boolean);
        i++;
        break;
      case '--reservados':
        args.reservados = true;
        break;
      case '--fijar-referencia':
        args.fijarReferencia = true;
        break;
      default:
        fallar(`Opción desconocida: ${a}`);
    }
  }
  return args;
}

/** Corre las tareas con un máximo de `limite` a la vez, conservando el orden. */
async function conLimite<T>(tareas: (() => Promise<T>)[], limite: number): Promise<T[]> {
  const resultados: T[] = new Array(tareas.length);
  let siguiente = 0;
  async function trabajador() {
    while (siguiente < tareas.length) {
      const i = siguiente++;
      resultados[i] = await tareas[i]!();
    }
  }
  await Promise.all(Array.from({ length: Math.min(limite, tareas.length) }, trabajador));
  return resultados;
}

function nombreSeguro(modelo: string): string {
  return modelo.replace(/[^A-Za-z0-9._-]/g, '_');
}

/**
 * La ejecución anterior más reciente de este modelo con el mismo conjunto de
 * casos, si la hay: comparar con otra selección no dice nada.
 */
function ejecucionAnterior(modelo: string, excepto: string, casos: string[]): Ejecucion | null {
  if (!existsSync(DIR_RESULTADOS)) return null;
  const sufijo = `-${nombreSeguro(modelo)}.json`;
  const ficheros = readdirSync(DIR_RESULTADOS)
    .filter((f) => /^\d{4}-\d{2}-\d{2}T/.test(f) && f.endsWith(sufijo) && f !== excepto)
    // La fecha tiene longitud fija: el resto del nombre tiene que ser exactamente el modelo.
    .filter((f) => f.slice(20) === sufijo.slice(1))
    .sort()
    .reverse();
  for (const f of ficheros) {
    const e = leerEjecucion(join(DIR_RESULTADOS, f));
    if (e && Array.isArray(e.casos) && mismosCasos(e.casos, casos)) return e;
  }
  return null;
}

function leerEjecucion(ruta: string): Ejecucion | null {
  try {
    return JSON.parse(readFileSync(ruta, 'utf8')) as Ejecucion;
  } catch {
    return null;
  }
}

async function principal() {
  const args = leerArgumentos(process.argv.slice(2));
  const noFijar = motivoParaNoFijarReferencia(args);
  if (noFijar) fallar(`${noFijar}\n    No se ha hecho ninguna llamada.`);
  const config = cargarConfig();

  if (config.proveedorModelo !== 'anthropic') {
    fallar(
      'El banco del extractor necesita el proveedor real de Anthropic y ahora mismo el servidor ' +
        `cargaría «${config.proveedorModelo}».\n` +
        '    Pon PROVEEDOR_MODELO=anthropic y ANTHROPIC_API_KEY en el .env de la raíz ' +
        '(o en el entorno) y vuelve a lanzarlo.\n' +
        '    No se ha hecho ninguna llamada.',
    );
  }

  const todos = [...CASOS, ...CASOS_RESERVADOS];
  if (args.casos) {
    const desconocidos = args.casos.filter((id) => !todos.some((c) => c.id === id));
    if (desconocidos.length) fallar(`Casos desconocidos: ${desconocidos.join(', ')}`);
  }
  const casos = seleccionarCasos(todos, { casos: args.casos, reservados: args.reservados });
  if (casos.length === 0) {
    fallar(
      `La selección no deja ningún caso (${args.reservados ? 'conjunto reservado' : 'banco normal'}` +
        `${args.casos ? `, --casos ${args.casos.join(',')}` : ''}).\n` +
        '    ¿Un caso reservado sin --reservados, o uno normal con él? No se ha hecho ninguna llamada.',
    );
  }
  const modelos = args.modelos.length ? args.modelos : [config.modeloDirector];

  const mundoDe = cargadorDeMundos();
  // Todos los mundos y mensajes antes de la primera llamada: un fallo de datos no gasta nada.
  try {
    precargarCasos(casos, mundoDe);
  } catch (error) {
    fallar(`${error instanceof Error ? error.message : String(error)}\n    No se ha hecho ninguna llamada.`);
  }

  confiarEnCertificadosDelSistema();
  mkdirSync(DIR_RESULTADOS, { recursive: true });
  const fecha = new Date().toISOString().slice(0, 19).replace(/:/g, '-');

  console.log('');
  console.log(`  Banco del extractor: ${casos.length} casos × ${args.repeticiones} repeticiones`);
  console.log(`  Modelos: ${modelos.join(', ')} · concurrencia ${args.concurrencia}`);

  const informe: { actual: Ejecucion; comparaciones: Comparacion[] }[] = [];

  for (const modelo of modelos) {
    // Igual que `contexto.ts`: el proveedor real con un reintento, y el
    // modelo a probar en el carril del Director.
    const proveedor = new ConReintentos(
      new ProveedorAnthropic({
        apiKey: config.anthropicApiKey,
        modeloNarrador: config.modeloNarrador,
        modeloDirector: modelo,
      }),
    );

    console.log(`\n  ${modelo}`);
    let hechas = 0;
    const total = casos.length * args.repeticiones;
    const tareas = casos.flatMap((caso) =>
      Array.from({ length: args.repeticiones }, (_, r) => async () => {
        const res = await pasarCaso(proveedor, caso, mundoDe(caso.mundoId ?? MUNDO_POR_DEFECTO), r + 1);
        hechas++;
        const ok = res.criterios.filter((c) => c.acierto).length;
        console.log(
          `    [${String(hechas).padStart(3)}/${total}] ${caso.id} #${r + 1}: ` +
            (res.error
              ? `error — ${res.error}`
              : `${ok}/${res.criterios.length}` +
                (res.vaciaAntes ? ' · vacía→repetida' : '') +
                (res.inventados?.length ? ` · ${res.inventados.length} inventado(s)` : '')),
        );
        return res;
      }),
    );
    const respuestas = await conLimite(tareas, args.concurrencia);

    const fichero = `${fecha}-${nombreSeguro(modelo)}.json`;
    const ejecucion: Ejecucion = {
      modelo,
      fecha,
      repeticiones: args.repeticiones,
      casos: casos.map((c) => c.id),
      respuestas,
      resumen: resumir(modelo, respuestas),
    };

    const comparaciones: Comparacion[] = [];
    const anterior = ejecucionAnterior(modelo, fichero, ejecucion.casos);
    if (anterior) comparaciones.push({ etiqueta: 'anterior', ejecucion: anterior });
    const rutaReferencia = join(DIR_RESULTADOS, `referencia-${nombreSeguro(modelo)}.json`);
    const referencia = existsSync(rutaReferencia) ? leerEjecucion(rutaReferencia) : null;
    // Una referencia de otro conjunto de casos no se puede comparar con esta ejecución.
    if (referencia && mismosCasos(referencia.casos, ejecucion.casos)) {
      comparaciones.push({ etiqueta: 'referencia', ejecucion: referencia });
    } else if (referencia) {
      console.log('    (la referencia tiene otros casos: no se compara con ella)');
    }

    writeFileSync(join(DIR_RESULTADOS, fichero), JSON.stringify(ejecucion, null, 2), 'utf8');
    if (args.fijarReferencia) {
      writeFileSync(rutaReferencia, JSON.stringify(ejecucion, null, 2), 'utf8');
    }
    informe.push({ actual: ejecucion, comparaciones });

    const { total: t, costeUsd: coste } = ejecucion.resumen;
    console.log(
      `    → ${t.aciertos}/${t.total} criterios` +
        (coste === null ? '' : ` · $${coste.toFixed(4)}`) +
        ` · ${fichero}`,
    );
  }

  const rutaInforme = join(DIR_RESULTADOS, 'informe.md');
  writeFileSync(rutaInforme, generarInforme(informe, {
      // Con --reservados ya estamos en el cierre: no hay nada que ocultar.
      ocultar: args.reservados ? undefined : ocultadorDeReservados(CASOS, CASOS_RESERVADOS),
    }), 'utf8');
  console.log(`\n  Informe: ${rutaInforme}\n`);
}

await principal();
