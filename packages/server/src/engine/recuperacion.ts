/**
 * Recuperación de memoria: qué se le ofrece al Director como candidato.
 *
 * La regla que gobierna este fichero: **aquí se es generoso**. Filtrar es
 * trabajo del Director, que entiende la escena; el trabajo de la recuperación
 * es no dejarse nada importante fuera. Un candidato de más cuesta unos tokens;
 * un candidato de menos es un detalle que la historia olvida.
 *
 * Cuatro fuentes se unen y se deduplican. Por encima de todas ellas, los
 * hechos anclados entran SIEMPRE y sin pasar por ninguna búsqueda: es lo que
 * impide que una revelación capital se pierda porque la similitud tuvo un mal
 * día.
 */

import type { Hecho } from '@umbral/shared';
import type { Db } from '../db/client.js';
import type { ProveedorEmbeddings } from '../embeddings/index.js';
import {
  hechosAnclados,
  hechosDeEntidades,
  hechosImportantes,
  hechosRecientes,
  hechosSemejantes,
} from '../db/repos/memoria.js';

export interface ContextoRecuperacion {
  historiaId: string;
  /** Personajes y lugares presentes ahora mismo. */
  entidadesEnEscena: string[];
  /** Con qué comparar semánticamente: la entrada del jugador y la escena. */
  textoDeConsulta: string;
  embeddings?: ProveedorEmbeddings;
}

export interface OpcionesRecuperacion {
  porEntidad?: number;
  recientes?: number;
  importantes?: number;
  semejantes?: number;
  /** Tope global. Los anclados NO cuentan contra él: nunca se descartan. */
  maximo?: number;
}

const POR_DEFECTO: Required<Omit<OpcionesRecuperacion, 'maximo'>> & { maximo: number } = {
  porEntidad: 12,
  recientes: 10,
  importantes: 10,
  semejantes: 12,
  maximo: 40,
};

export interface ResultadoRecuperacion {
  candidatos: Hecho[];
  /** De dónde salió cada uno. Alimenta la pantalla del "porqué". */
  procedencia: Record<string, string[]>;
}

export async function recuperarCandidatos(
  db: Db,
  contexto: ContextoRecuperacion,
  opciones: OpcionesRecuperacion = {},
): Promise<ResultadoRecuperacion> {
  const cfg = { ...POR_DEFECTO, ...opciones };
  const procedencia: Record<string, string[]> = {};

  const anotar = (hechos: Hecho[], fuente: string) => {
    for (const h of hechos) {
      (procedencia[h.id] ??= []).push(fuente);
    }
    return hechos;
  };

  // Las tres primeras fuentes no dependen de nada externo.
  const [anclados, porEntidad, recientes, importantes] = await Promise.all([
    hechosAnclados(db, contexto.historiaId).then((h) => anotar(h, 'anclado')),
    hechosDeEntidades(db, contexto.historiaId, contexto.entidadesEnEscena, cfg.porEntidad).then(
      (h) => anotar(h, 'en escena'),
    ),
    hechosRecientes(db, contexto.historiaId, cfg.recientes).then((h) => anotar(h, 'reciente')),
    hechosImportantes(db, contexto.historiaId, cfg.importantes).then((h) =>
      anotar(h, 'importante'),
    ),
  ]);

  // La cuarta solo si hay proveedor. Si falla, se sigue sin ella: perder la
  // búsqueda semántica empeora la selección, pero no debe tumbar un turno.
  let semejantes: Hecho[] = [];
  if (contexto.embeddings?.activo && contexto.textoDeConsulta.trim() !== '') {
    try {
      const [vector] = await contexto.embeddings.generar([contexto.textoDeConsulta]);
      if (vector) {
        semejantes = anotar(
          await hechosSemejantes(db, contexto.historiaId, vector, cfg.semejantes),
          'semántica',
        );
      }
    } catch {
      semejantes = [];
    }
  }

  // Unir sin duplicados, respetando el orden de preferencia.
  const vistos = new Set<string>();
  const unir = (lista: Hecho[], destino: Hecho[]) => {
    for (const h of lista) {
      if (!vistos.has(h.id)) {
        vistos.add(h.id);
        destino.push(h);
      }
    }
  };

  const obligatorios: Hecho[] = [];
  unir(anclados, obligatorios);

  const resto: Hecho[] = [];
  unir(porEntidad, resto);
  unir(semejantes, resto);
  unir(recientes, resto);
  unir(importantes, resto);

  // El tope recorta el resto, nunca los anclados.
  const hueco = Math.max(0, cfg.maximo - obligatorios.length);
  const candidatos = [...obligatorios, ...resto.slice(0, hueco)];

  return { candidatos, procedencia };
}
