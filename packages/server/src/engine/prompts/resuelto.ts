/**
 * El prompt de la pasada de lo resuelto (F10): qué hecho nuevo deja viejo a
 * otro, qué efecto del catálogo empieza o termina, qué hilo se cierra.
 *
 * El mensaje se vela como el del extractor (F7): el modelo no ve el nombre de
 * nadie que no se haya presentado. Los personajes van con `marcaPara` (el alias
 * opaco para un oculto: los ids son nombres de pila). A la vuelta, quien llama
 * aplica `aliasAMarcas` y `marcasAIds`, como en `postproceso.ts` con el
 * extractor, y después `traducirEtiquetas`.
 *
 * Los ids de los hilos del mundo son legibles y pueden llevar un nombre
 * («h1__billete-de-mira»): en el mensaje cada hilo va con una etiqueta por
 * posición (`hilo-1`, `hilo-2`…), y `traducirEtiquetas` la devuelve a su id.
 * Los ids de hecho no se etiquetan: los genera `nuevoId('hecho')` y son opacos
 * (`hecho_` y 16 hexadecimales). Se vela texto a texto para que los ids de
 * hecho vuelvan intactos. El pasaje y la entrada del jugador van literales:
 * las citas se copian de ahí y `rescatarCita` las busca tal cual.
 */

import { JUGADOR, type CondicionMundo, type Hilo } from '@umbral/shared';
import type { Condicion } from '../../db/repos/condicion.js';
import type { PropuestaResuelto } from '../resuelto.js';
import { esVisible, marcaPara, nombreVisible, ocultosDe, velarNombres } from '../conocidos.js';
import type { PersonajeNombrable } from '../nombres.js';

export const SISTEMA_RESUELTO = `Juzgas qué cambia en la memoria de una novela tras un pasaje. No escribes ficción.`;

const INSTRUCCIONES = `# Tu trabajo

Acabas de leer un pasaje de una novela interactiva y los hechos que se
extrajeron de él. Juzgas **solo lo que el pasaje muestra**: tres listas, y casi
siempre las tres van vacías. Vacío es la respuesta correcta en la mayoría de
los pasajes.

# superados

Un hecho nuevo hace falso o viejo a uno anterior: «está curada» supera a «está
enferma»; «el puente se reparó» supera a «el puente está roto». 'nuevoId' es el
id de un hecho nuevo y 'antiguoId' el de un hecho anterior; los dos tratan de
la misma persona o cosa. Un hecho que solo añade algo no supera a nadie.

# efectos

Un estado con un tipo del catálogo que empieza ('abre') o termina ('resuelve')
en el pasaje. Solo tipos del catálogo que te doy, escritos tal cual.

- 'entidad' es la marca del personaje tal como te la doy ({p:...}), o
  {p:__jugador__} para el protagonista.
- 'cita' es la frase copiada **literalmente** del pasaje o de lo que hizo el
  protagonista que muestra el cambio. Sin cambiar tiempos ni juntar frases. El
  motor descarta el efecto si la cita no está en el texto.
- 'causa' es el id de un hecho nuevo que lo provoca, y trata de la misma
  persona. Si ningún hecho nuevo lo provoca, null.
- 'resuelve' solo un efecto que está activo.
- No abras uno que ya está activo sobre la misma persona.
- **No se reabre** un efecto resuelto sin causa: si ya se resolvió y vuelve,
  tiene que haber un hecho nuevo que lo provoque.

# hilosQueSeCierran

Solo si el pasaje resuelve el hilo de verdad: la pregunta que planteaba tiene
respuesta, o lo que amenazaba ya no puede pasar. 'hechoId' es el id del hecho,
nuevo o anterior, que lo dice. Que un hilo avance no lo cierra.

Usa solo ids que te haya dado; no inventes ninguno.`;

/** Las instrucciones fijas, idénticas en todos los turnos: van en el bloque cacheado. */
export function bloqueEstableResuelto(): string {
  return INSTRUCCIONES;
}

/** Cuántos hechos vivos van en el mensaje, como mucho: los más recientes. */
export const MAX_HECHOS_VIVOS = 40;

export interface HechoParaResuelto {
  id: string;
  /** El texto guardado, con los nombres canónicos: el mensaje lo vela. */
  texto: string;
  entidades: string[];
}

export interface ContextoMensajeResuelto {
  prosa: string;
  entradaJugador: string;
  nombreJugador: string;
  /** Ids de quien estuvo en escena (sin el protagonista). */
  enEscena: string[];
  catalogo: CondicionMundo[];
  /** Las mismas que `ContextoResuelto.activas`. */
  activas: Condicion[];
  /** Las mismas que `ContextoResuelto.resueltas`. */
  resueltas: Condicion[];
  /** Los hechos que el validador aceptó y se guardaron en este turno. */
  hechosNuevos: HechoParaResuelto[];
  /**
   * Vivos y anteriores a este turno, del más antiguo al más reciente. El mensaje
   * se queda con los de los presentes y el protagonista, y como mucho los
   * `MAX_HECHOS_VIVOS` más recientes (`vivosDelMensaje`).
   */
  hechosVivos: HechoParaResuelto[];
  /** Los hilos con estado distinto de 'cerrado'. */
  hilosAbiertos: Pick<Hilo, 'id' | 'titulo' | 'descripcion' | 'siguientePaso'>[];
  /** Igual que en el extractor: a quién conoce el protagonista. */
  conocidos: { nombrables: PersonajeNombrable[]; conocidos: ReadonlySet<string>; historiaId: string };
  /** Las variantes con imagen de cada presente (E3). Sin ninguna, no hay sección de emociones. */
  variantes?: ReadonlyMap<string, ReadonlySet<string>>;
}

/** Los hechos vivos que ve el modelo: de los presentes o del protagonista, los 40 más recientes. */
export function vivosDelMensaje<H extends { entidades: string[] }>(vivos: H[], enEscena: readonly string[]): H[] {
  const quienes = new Set([...enEscena, JUGADOR]);
  return vivos.filter((h) => h.entidades.some((e) => quienes.has(e))).slice(-MAX_HECHOS_VIVOS);
}

/**
 * Las etiquetas opacas de los hilos, por posición: `hilo-1` → id real. Es la
 * misma numeración que usa `mensajeResuelto` con la misma lista.
 */
export function etiquetasDeHilos(hilos: readonly { id: string }[]): Map<string, string> {
  return new Map(hilos.map((h, i) => [`hilo-${i + 1}`, h.id]));
}

/**
 * Puro. Devuelve la propuesta con cada `hiloId` traducido de su etiqueta al id
 * real. Una etiqueta desconocida se queda tal cual: `validarResuelto` la
 * rechaza por no estar abierta. Va después de `aliasAMarcas` y `marcasAIds`.
 */
export function traducirEtiquetas(p: PropuestaResuelto, etiquetas: ReadonlyMap<string, string>): PropuestaResuelto {
  return {
    ...p,
    hilosQueSeCierran: p.hilosQueSeCierran.map((h) => ({ ...h, hiloId: etiquetas.get(h.hiloId.trim()) ?? h.hiloId })),
  };
}

export function mensajeResuelto(contexto: ContextoMensajeResuelto): string {
  const { nombrables, conocidos, historiaId } = contexto.conocidos;
  const marca = (id: string) => marcaPara(id, nombrables, conocidos, historiaId);
  const visibleDe = (id: string) => {
    if (id === JUGADOR) return contexto.nombreJugador;
    const p = nombrables.find((n) => n.id === id);
    return p ? nombreVisible(p, conocidos) : id;
  };
  // Se vela texto a texto, no el mensaje entero: los ids de hecho entre corchetes
  // tienen que volver tal cual. El pasaje y la entrada no se velan: las citas se
  // copian de ahí.
  const ocultos = ocultosDe(nombrables, conocidos);
  const visibles = nombrables.filter((p) => esVisible(p, conocidos));
  const velar = (t: string) => velarNombres(t, ocultos, visibles);

  const presentes = contexto.enEscena.map((id) => `- ${marca(id)} ${visibleDe(id)}`).join('\n');

  const conRetrato = contexto.enEscena
    .filter((id) => contexto.variantes?.get(id)?.size)
    .map((id) => `- ${marca(id)} ${visibleDe(id)}: ${[...contexto.variantes!.get(id)!].join(', ')}`)
    .join('\n');
  const emociones = conRetrato
    ? `## Emociones

Para cada presente, la variante que el pasaje muestra, con una cita literal; si
no se ve, no la pongas. 'entidad' es su marca tal como te la doy. La cita tiene
que mostrar a esa misma persona (su cara, su gesto, su cuerpo o lo que dice):
si la herida, el miedo o la alegría son de otro, no le toca a ella.

${conRetrato}

`
    : '';

  const catalogo = contexto.catalogo.length
    ? contexto.catalogo.map((t) => `- '${t.tipo}'`).join('\n')
    : '- (este mundo no tiene efectos: devuelve efectos vacío)';

  const porEntidad = (cs: Condicion[]) => {
    const grupos = new Map<string, string[]>();
    for (const c of cs) grupos.set(c.entidad, [...(grupos.get(c.entidad) ?? []), c.tipo]);
    return [...grupos].map(([entidad, tipos]) => `- ${marca(entidad)}: ${tipos.join(', ')}`).join('\n');
  };

  const hecho = (h: HechoParaResuelto) => `- [${h.id}] ${velar(h.texto)} — de ${h.entidades.map(marca).join(', ')}`;
  const nuevos = contexto.hechosNuevos.map(hecho).join('\n');
  const vivos = vivosDelMensaje(contexto.hechosVivos, contexto.enEscena).map(hecho).join('\n');

  // El id real no sale: el de un hilo del mundo puede llevar el nombre de un oculto.
  const hilos = contexto.hilosAbiertos
    .map((h, i) => `- [hilo-${i + 1}] ${velar(h.titulo)}: ${velar(h.descripcion)} Siguiente paso: ${velar(h.siguientePaso)}`)
    .join('\n');

  return `# Contexto

**Protagonista:** {p:${JUGADOR}} ${contexto.nombreJugador}

## Quién estuvo en escena

${presentes || '- (nadie más que el protagonista)'}

${emociones}## El catálogo de efectos

${catalogo}

## Efectos activos

${porEntidad(contexto.activas) || '- (ninguno)'}

## Efectos ya resueltos (no se reabren sin causa)

${porEntidad(contexto.resueltas) || '- (ninguno)'}

## Hechos nuevos de este pasaje

${nuevos || '- (ninguno)'}

## Hechos anteriores

${vivos || '- (ninguno)'}

## Hilos abiertos

${hilos || '- (ninguno)'}

# Lo que hizo el protagonista

${contexto.entradaJugador || '(la escena arrancó sola)'}

# El pasaje

${contexto.prosa}

---

Juzga lo resuelto.`;
}
