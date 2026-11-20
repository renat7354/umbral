/**
 * Validador de ecos: función pura que impone el realismo de los rumores.
 *
 * El modelo propone qué se cuenta; aquí se decide qué es posible. Un rumor
 * solo sale de quien estuvo allí, los secretos necesitan motivo, y viajar
 * lleva tiempo. Nada de esto se delega al modelo.
 */
import type { AlcanceHecho, Eco, TipoMotivoEco } from '@umbral/shared';
import { JUGADOR, MULTITUD } from '@umbral/shared';
import { romanceProhibidoCon } from '../menores.js';

export interface PropuestaEco {
  hechoId: string;
  desde: string;
  hacia: string;
  salto: 1 | 2;
  version: string;
  fiel: boolean;
  motivo: string;
  tipoMotivo: TipoMotivoEco;
  medio: string;
  reaccion: 'sube' | 'baja';
  naturaleza: string;
  /** La marca del modelo: si la versión que viaja es romántica. Con un menor implicado, se descarta. */
  romantico: boolean;
  minutosDeViaje: number;
}

export interface ContextoValidacion {
  minutoActual: number;
  hechos: Map<
    string,
    { texto: string; alcance: AlcanceHecho; testigos: string[]; importancia: number; lugar: string; entidades: string[] }
  >;
  /** Ecos ya guardados de esta historia. */
  existentes: Eco[];
  /** Intensidad de desde → hacia entre personajes, si existe. Clave `${de}→${a}`. */
  vinculos: Map<string, number>;
  /** Afiliación de cada personaje con ficha. */
  afiliaciones: Map<string, string>;
  /** Intensidad de cada personaje hacia el protagonista. Clave: id del personaje. */
  relacionConJugador: Map<string, number>;
  /** Dónde está ahora cada personaje (personaje_estado.ubicacion). */
  ubicaciones: Map<string, string | null>;
  /** Ids de personajes que pueden recibir ecos (no retirados). */
  validos: Set<string>;
  /** Ids de los menores entre los implicados posibles (esMenor, calculado por la pasada). */
  menores: ReadonlySet<string>;
}

export interface Aceptado {
  propuesta: PropuestaEco;
  llegaEn: number;
}
export interface ResultadoValidacion {
  aceptados: Aceptado[];
  descartes: string[];
}

export const MAX_ECOS_POR_PASADA = 4;
export const VIAJE_MINIMO = { mismoLugar: 30, otroLugar: 180, segundoSalto: 720 } as const;

const SIMPATIA_MINIMA = 55; // primer valor del nivel Simpatía
const RECELO_MAXIMO = 34; // último valor del nivel Recelo
const MOTIVO_MINIMO = 12; // caracteres: "porque sí" no es un motivo
const RUPTURA: TipoMotivoEco[] = ['traicion', 'miedo', 'deber'];
const SALTOS_MAX: Record<AlcanceHecho, 1 | 2> = { publico: 2, reservado: 1, intimo: 1 };

export function validarEcos(propuestas: PropuestaEco[], ctx: ContextoValidacion): ResultadoValidacion {
  const descartes: string[] = [];
  const aceptados: (Aceptado & { importancia: number })[] = [];
  const yaDestino = new Set(ctx.existentes.map((e) => `${e.hechoId}→${e.hacia}`));
  const intimosUsados = new Set(
    ctx.existentes.filter((e) => ctx.hechos.get(e.hechoId)?.alcance === 'intimo').map((e) => e.hechoId),
  );

  for (const original of propuestas) {
    const prop = { ...original };
    const hecho = ctx.hechos.get(prop.hechoId);
    const regla = (texto: string) => descartes.push(`${prop.hechoId} ${prop.desde}→${prop.hacia}: ${texto}`);
    if (!hecho) { regla('hecho desconocido'); continue; }
    // La guardia de menores: los implicados del rumor son quien lo cuenta, quien
    // lo oye y las entidades del hecho de origen.
    const prohibido = romanceProhibidoCon(ctx.menores, [prop.desde, prop.hacia, ...hecho.entidades], {
      romantico: prop.romantico,
      // Con un primer salto infiel, la regla 7 guarda el texto del hecho en vez de la versión:
      // la red lee las dos.
      texto: `${prop.version} ${prop.naturaleza}${prop.salto === 1 && !prop.fiel ? ` ${hecho.texto}` : ''}`,
    });
    if (prohibido) { regla(`guardia de menores, ${prohibido}`); continue; }
    if (!ctx.validos.has(prop.hacia)) { regla('destinatario no válido'); continue; }
    // El protagonista no es fuente de rumores sobre sí mismo; solo personajes con ficha o la multitud
    if (prop.desde === JUGADOR || (prop.desde !== MULTITUD && !ctx.validos.has(prop.desde))) { regla('origen no válido'); continue; }
    // Regla 2
    if (hecho.testigos.includes(prop.hacia)) { regla('ya lo presenció'); continue; }
    if (yaDestino.has(`${prop.hechoId}→${prop.hacia}`)) { regla('ya lo sabe'); continue; }
    // Regla 3
    if (prop.salto > SALTOS_MAX[hecho.alcance]) { regla(`un hecho ${hecho.alcance} no da salto ${prop.salto}`); continue; }
    // Regla 1
    if (prop.salto === 1) {
      const esMultitud = prop.desde === MULTITUD;
      if (esMultitud ? hecho.alcance !== 'publico' : !hecho.testigos.includes(prop.desde)) { regla('el origen no es testigo'); continue; }
    } else {
      const previo = ctx.existentes.find(
        (e) => e.hechoId === prop.hechoId && e.salto === 1 && e.aplicado && e.hacia === prop.desde,
      );
      if (!previo) { regla('el segundo salto no sale de quien recibió el primero'); continue; }
    }
    // Regla 4 (no público)
    if (hecho.alcance !== 'publico') {
      const v = ctx.vinculos.get(`${prop.desde}→${prop.hacia}`);
      const misma = !!ctx.afiliaciones.get(prop.desde) && ctx.afiliaciones.get(prop.desde) === ctx.afiliaciones.get(prop.hacia);
      const cercano = misma || (v !== undefined && v >= SIMPATIA_MINIMA);
      const enemigoUtil = v !== undefined && v <= RECELO_MAXIMO && (prop.tipoMotivo === 'interes' || prop.tipoMotivo === 'traicion');
      if (!cercano && !enemigoUtil) { regla('no son cercanos'); continue; }
    }
    // Regla 5
    if (hecho.alcance !== 'publico' && prop.motivo.trim().length < MOTIVO_MINIMO) { regla('sin motivo'); continue; }
    // Regla 6
    if (hecho.alcance === 'intimo') {
      if (!RUPTURA.includes(prop.tipoMotivo)) { regla('lo íntimo solo sale por traición, miedo o deber'); continue; }
      const haciaJugador = ctx.relacionConJugador.get(prop.desde);
      if (haciaJugador === undefined || haciaJugador > RECELO_MAXIMO) { regla('quien aprecia al protagonista guarda su secreto'); continue; }
      if (intimosUsados.has(prop.hechoId)) { regla('ese secreto ya salió una vez'); continue; }
    }
    // Regla 7
    if (prop.salto === 1 && !prop.fiel) { prop.fiel = true; prop.version = hecho.texto; }
    // Regla 8
    // Una ubicación vacía o desconocida cuenta como otro lugar: sin saber dónde está, el rumor tarda más
    const donde = ctx.ubicaciones.get(prop.hacia)?.trim();
    const mismoLugar = !!donde && !!hecho.lugar.trim() && donde === hecho.lugar.trim();
    const minimo = prop.salto === 2 ? VIAJE_MINIMO.segundoSalto : mismoLugar ? VIAJE_MINIMO.mismoLugar : VIAJE_MINIMO.otroLugar;
    const viaje = Number.isFinite(prop.minutosDeViaje) ? Math.round(prop.minutosDeViaje) : 0;
    const llegaEn = ctx.minutoActual + Math.max(minimo, viaje);

    aceptados.push({ propuesta: prop, llegaEn, importancia: hecho.importancia });
    yaDestino.add(`${prop.hechoId}→${prop.hacia}`);
    if (hecho.alcance === 'intimo') intimosUsados.add(prop.hechoId);
  }

  // Regla 9
  const ordenados = [...aceptados].sort((a, b) => b.importancia - a.importancia);
  for (const sobra of ordenados.slice(MAX_ECOS_POR_PASADA)) {
    descartes.push(`${sobra.propuesta.hechoId} ${sobra.propuesta.desde}→${sobra.propuesta.hacia}: pasa del tope`);
  }
  return {
    aceptados: ordenados.slice(0, MAX_ECOS_POR_PASADA).map(({ propuesta, llegaEn }) => ({ propuesta, llegaEn })),
    descartes,
  };
}
