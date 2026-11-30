/**
 * El narrador de mentira.
 *
 * Solo sirve para que la aplicación se pueda abrir y explorar sin clave de API:
 * reparte personajes con una heurística, elige memorias y escribe prosa de
 * relleno. La mecánica entera —reparto, memoria, rebobinado, evolución— se
 * comporta de verdad; lo único falso es la calidad de la escritura.
 *
 * Para saber qué le están pidiendo, lee el propio prompt. Es un apaño, y lo es
 * a propósito: mantiene la interfaz del proveedor limpia y este fichero es el
 * único sitio del proyecto que lo hace. Nada de aquí corre cuando hay clave.
 */

import type { OpcionesJson, OpcionesStream } from './provider.js';

interface PersonajeLeido {
  id: string;
  nombre: string;
  turnosAusente: number;
}

function leerEnEscena(prompt: string): { id: string; nombre: string }[] {
  const bloque = prompt.match(/## Ahora mismo en escena\n\n([\s\S]*?)\n\n/)?.[1] ?? '';
  const encontrados: { id: string; nombre: string }[] = [];
  for (const linea of bloque.split('\n')) {
    const m = linea.match(/^- \[([^\]]+)\]\s+([^(\n]+)/);
    if (m && m[1] && m[2]) encontrados.push({ id: m[1], nombre: m[2].trim() });
  }
  return encontrados;
}

function leerAusencias(prompt: string): PersonajeLeido[] {
  const bloque =
    prompt.match(/## Ausencias del resto del elenco\n\n([\s\S]*?)\n\n##/)?.[1] ?? '';
  const encontrados: PersonajeLeido[] = [];
  for (const linea of bloque.split('\n')) {
    const m = linea.match(/^- \[([^\]]+)\]\s+([^:]+):\s*(\d+)\s+turnos sin aparecer/);
    if (m && m[1] && m[2] && m[3]) {
      encontrados.push({ id: m[1], nombre: m[2].trim(), turnosAusente: Number(m[3]) });
    }
  }
  return encontrados;
}

function leerMemorias(prompt: string): { id: string; anclado: boolean }[] {
  const bloque = prompt.match(/## Candidatos de memoria[\s\S]*?\n\n([\s\S]*?)\n\n##/)?.[1] ?? '';
  const encontrados: { id: string; anclado: boolean }[] = [];
  for (const linea of bloque.split('\n')) {
    const m = linea.match(/^- \[([^\]]+)\]/);
    if (m && m[1]) encontrados.push({ id: m[1], anclado: linea.includes('ANCLADO') });
  }
  return encontrados;
}

function leerAccion(prompt: string): string {
  return (prompt.match(/# Lo que acaba de hacer el (?:jugador|protagonista)\n\n([\s\S]*?)$/)?.[1] ?? '')
    .split('\n---')[0]!
    .trim();
}

const COMPASES = ['tension', 'respiro', 'accion', 'revelacion', 'transicion'] as const;

/** Reparto por heurística: es lo que el Director hace de verdad, pero a lo bruto. */
export function decisionDeDemostracion(opciones: OpcionesJson<unknown>): unknown {
  const prompt = opciones.usuario;
  const enEscena = leerEnEscena(prompt);
  const ausentes = leerAusencias(prompt);
  const memorias = leerMemorias(prompt);
  const accion = leerAccion(prompt);

  const dentro = new Set(enEscena.map((p) => p.id));

  // Regla prestada del Director real: la ausencia sube prioridad, y la escena
  // tiene un tamaño. Solo entra alguien si hay hueco y lleva rato fuera.
  const candidato = ausentes
    .filter((p) => !dentro.has(p.id) && p.turnosAusente >= 3)
    .sort((a, b) => b.turnosAusente - a.turnosAusente)[0];

  const entran =
    candidato && dentro.size < 3
      ? [
          {
            personajeId: candidato.id,
            motivoDiegetico: `${candidato.nombre} pasaba por aquí haciendo su ronda de siempre`,
          },
        ]
      : [];

  const elegidas = [
    ...memorias.filter((m) => m.anclado),
    ...memorias.filter((m) => !m.anclado),
  ]
    .slice(0, 5)
    .map((m) => m.id);

  const compas = COMPASES[(accion.length + enEscena.length) % COMPASES.length];

  // El simulado lee la presión de escena del propio prompt, igual que hace con
  // todo lo demás: si la escena lleva cinco turnos o más, corta. Con eso las
  // pruebas de ritmo ven escenas abrirse y cerrarse sin el modelo real.
  const turnosDeEscena = Number(prompt.match(/Lleva (\d+) turnos/)?.[1] ?? 0);
  const cortaAhora = turnosDeEscena >= 5;

  return {
    enEscena: enEscena.map((p) => ({ personajeId: p.id, motivo: 'continúa en la escena' })),
    entran,
    salen: [],
    memoriasUsadas: elegidas,
    hiloQueAvanza: null,
    compas,
    formativo: [],
    notaParaNarrador: 'Narrador simulado: escena de relleno.',
    escena: cortaAhora
      ? {
          accion: 'corta' as const,
          salto: { hasta: 'mas_tarde' as const, etiqueta: 'un rato después' },
          nueva: {
            titulo: 'Otro sitio del tren',
            lugar: 'vagón 4',
            proposito: 'Que el trayecto siga y algo cambie de sitio',
            condicionSalida: 'Cuando alguien vuelva a hablar',
          },
        }
      : { accion: 'continua' as const, salto: null, nueva: null },
    avance: (['instante', 'breve', 'escena', 'largo'] as const)[accion.length % 4]!,
    clima: null,
    presenta: [],
    pidePersonaje: null, rupturaDeBucle: 'ninguna',
  };
}

function extraccionDeDemostracion(prompt: string): unknown {
  const accion = (prompt.match(/# Lo que hizo el protagonista\n\n([\s\S]*?)\n\n#/)?.[1] ?? '').trim();

  return {
    hechos:
      accion && accion !== '(la escena arrancó sola)'
        ? [
            {
              texto: `El protagonista: ${accion.slice(0, 160)}`,
              // Literal de lo que escribió el jugador: el validador la busca en su entrada.
              cita: accion.slice(0, 160),
              importancia: 3,
              anclado: false,
              entidades: ['__jugador__'],
              alcance: 'reservado',
            },
          ]
        : [],
    estados: [],
    siguientePasoDelHilo: null,
  };
}

export function jsonDeDemostracion(opciones: OpcionesJson<unknown>): unknown {
  if (opciones.etiqueta?.paso === 'arbitro') return { intento: null };
  // El juez de la puerta: la demo no corta nada.
  if (opciones.etiqueta?.paso === 'puerta') return { razon: '', veredicto: 'ejecuta' };
  // La pasada de lo resuelto (F10): la demo no juzga nada.
  if (opciones.etiqueta?.paso === 'resuelto') return { superados: [], efectos: [], hilosQueSeCierran: [] };
  return opciones.usuario.includes('Extrae la memoria')
    ? extraccionDeDemostracion(opciones.usuario)
    : decisionDeDemostracion(opciones);
}

const APERTURAS = [
  'El vagón cabecea bajo tus pies y el metal se queja en algún sitio detrás de ti.',
  'La luz del pasillo parpadea una vez y vuelve, un poco más amarilla que antes.',
  'Fuera, la oscuridad corre en sentido contrario. Dentro, nadie ha dicho nada en un rato.',
  'Huele a aceite quemado y a ropa que lleva días sin airearse.',
];

const CIERRES = [
  'El silencio se alarga hasta volverse una pregunta.',
  'Alguien espera. Tú también.',
  'La puerta del fondo sigue entornada, igual que antes.',
  'Nada se mueve, y eso es exactamente lo que resulta raro.',
];

/** Prosa de relleno: en segunda persona y nombrando a quien está, pero sin alma. */
export function textoDeDemostracion(opciones: OpcionesStream): string {
  const prompt = opciones.usuario;
  const nombres = [...prompt.matchAll(/^## ([^\n*]+?)(?:\s+\*\(entra en escena ahora\)\*)?$/gm)]
    .map((m) => m[1]?.trim())
    .filter((n): n is string => Boolean(n));
  const accion = (prompt.match(/# Lo que acaba de hacer el protagonista\n\n([\s\S]*?)\n\n#/)?.[1] ?? '')
    .trim();

  const semilla = accion.length + nombres.join('').length;
  const apertura = APERTURAS[semilla % APERTURAS.length];
  const cierre = CIERRES[(semilla + 1) % CIERRES.length];

  const medio =
    nombres.length > 0
      ? `${nombres.join(' y ')} ${nombres.length > 1 ? 'están' : 'está'} ahí, y notas que ${nombres.length > 1 ? 'ninguno' : 'no'} ha terminado de decir lo que iba a decir.`
      : 'Estás solo, y el vagón entero parece saberlo.';

  const eco = accion ? `\n\nLo que acabas de hacer —${accion.toLowerCase()}— deja algo flotando en el aire.` : '';

  return `${apertura}\n\n${medio}${eco}\n\n${cierre}\n\n_(Narrador simulado: esto es relleno. Pon tu clave de Anthropic en .env para que escriba de verdad.)_`;
}
