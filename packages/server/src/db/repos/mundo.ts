import {
  FORMATO_ECOS_POR_DEFECTO,
  SISTEMA_POR_DEFECTO,
  conTiradaPorDefecto,
  type FormatoEcos,
  type Calendario,
  type EstiloVisual,
  type FechaDelMundo,
  type Mundo,
  type MundoResumen,
  type RetratosMundo,
  type ProtagonistaMenorDelMundo,
  type SistemaMundo,
} from '@umbral/shared';
import type { Db } from '../client.js';
import { CALENDARIO_POR_DEFECTO } from '../../engine/reloj.js';

interface FilaMundo {
  id: string;
  nombre: string;
  premisa: string;
  biblia: string;
  tono: string;
  estilo_visual: EstiloVisual;
  escena_inicial: string;
  ejemplo_jugador: { nombre: string; descripcion: string };
  elenco_inicial: string[];
  lugar_inicial: string;
  proposito_inicial: string;
  condicion_salida_inicial: string;
  reglas_narrativas: string[];
  calendario: Calendario | null;
  sistema: SistemaMundo | null;
  ecos: FormatoEcos | null;
  protagonista: { menor: ProtagonistaMenorDelMundo } | null;
  fechas: FechaDelMundo[] | null;
  retratos: RetratosMundo | null;
}

function aMundo(fila: FilaMundo): Mundo {
  return {
    id: fila.id,
    nombre: fila.nombre,
    premisa: fila.premisa,
    biblia: fila.biblia,
    tono: fila.tono,
    estiloVisual: fila.estilo_visual,
    escenaInicial: fila.escena_inicial,
    ejemploJugador: fila.ejemplo_jugador ?? { nombre: '', descripcion: '' },
    elencoInicial: fila.elenco_inicial ?? [],
    lugarInicial: fila.lugar_inicial ?? '',
    propositoInicial: fila.proposito_inicial ?? '',
    condicionSalidaInicial: fila.condicion_salida_inicial ?? '',
    reglasNarrativas: fila.reglas_narrativas,
    // Las filas anteriores a esta columna vienen a null: se les da el
    // calendario por defecto en vez de dejar que reviente el formateo.
    calendario: fila.calendario ?? CALENDARIO_POR_DEFECTO,
    // Igual que el calendario: un mundo sin sistema no se queda sin ficha.
    sistema: conTiradaPorDefecto(fila.sistema ?? SISTEMA_POR_DEFECTO),
    ecos: fila.ecos ?? FORMATO_ECOS_POR_DEFECTO,
    protagonista: fila.protagonista ?? { menor: 'libre' },
    fechas: fila.fechas ?? [],
    retratos: fila.retratos ?? null,
  };
}

export async function guardarMundo(db: Db, mundo: Mundo): Promise<void> {
  await db.query(
    `INSERT INTO mundo (id, nombre, premisa, biblia, tono, estilo_visual,
                        escena_inicial, ejemplo_jugador, elenco_inicial, lugar_inicial, reglas_narrativas,
                        calendario, proposito_inicial, condicion_salida_inicial, sistema, ecos,
                        protagonista, fechas, retratos)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19)
     ON CONFLICT (id) DO UPDATE SET
       nombre = EXCLUDED.nombre,
       premisa = EXCLUDED.premisa,
       biblia = EXCLUDED.biblia,
       tono = EXCLUDED.tono,
       estilo_visual = EXCLUDED.estilo_visual,
       escena_inicial = EXCLUDED.escena_inicial,
       ejemplo_jugador = EXCLUDED.ejemplo_jugador,
       elenco_inicial = EXCLUDED.elenco_inicial,
       lugar_inicial = EXCLUDED.lugar_inicial,
       reglas_narrativas = EXCLUDED.reglas_narrativas,
       calendario = EXCLUDED.calendario,
       proposito_inicial = EXCLUDED.proposito_inicial,
       condicion_salida_inicial = EXCLUDED.condicion_salida_inicial,
       sistema = EXCLUDED.sistema,
       ecos = EXCLUDED.ecos,
       protagonista = EXCLUDED.protagonista,
       fechas = EXCLUDED.fechas,
       retratos = EXCLUDED.retratos`,
    [
      mundo.id,
      mundo.nombre,
      mundo.premisa,
      mundo.biblia,
      mundo.tono,
      JSON.stringify(mundo.estiloVisual),
      mundo.escenaInicial,
      JSON.stringify(mundo.ejemploJugador),
      JSON.stringify(mundo.elencoInicial),
      mundo.lugarInicial,
      JSON.stringify(mundo.reglasNarrativas),
      JSON.stringify(mundo.calendario),
      mundo.propositoInicial,
      mundo.condicionSalidaInicial,
      JSON.stringify(mundo.sistema),
      JSON.stringify(mundo.ecos),
      JSON.stringify(mundo.protagonista),
      JSON.stringify(mundo.fechas ?? []),
      mundo.retratos ? JSON.stringify(mundo.retratos) : null,
    ],
  );
}

export async function obtenerMundo(db: Db, id: string): Promise<Mundo | null> {
  const { rows } = await db.query<FilaMundo>(`SELECT * FROM mundo WHERE id = $1`, [id]);
  return rows[0] ? aMundo(rows[0]) : null;
}

/** Lo que pinta la biblioteca de portada. */
export async function listarMundos(db: Db): Promise<MundoResumen[]> {
  const { rows } = await db.query<
    FilaMundo & { total_personajes: string; historias_abiertas: string }
  >(
    `SELECT m.*,
            (SELECT count(*) FROM personaje p WHERE p.mundo_id = m.id AND p.historia_id IS NULL) AS total_personajes,
            (SELECT count(*) FROM historia h WHERE h.mundo_id = m.id) AS historias_abiertas
       FROM mundo m
      ORDER BY m.nombre`,
  );
  return rows.map((fila) => ({
    id: fila.id,
    nombre: fila.nombre,
    premisa: fila.premisa,
    tono: fila.tono,
    estiloVisual: fila.estilo_visual,
    ejemploJugador: fila.ejemplo_jugador ?? { nombre: '', descripcion: '' },
    protagonista: fila.protagonista ?? { menor: 'libre' },
    totalPersonajes: Number(fila.total_personajes),
    historiasAbiertas: Number(fila.historias_abiertas),
  }));
}
