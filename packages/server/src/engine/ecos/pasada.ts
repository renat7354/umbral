/**
 * La pasada de ecos: una llamada al modelo que propone rumores, el validador
 * puro que los filtra, y el almacén de los que pasan.
 *
 * Si falla, el turno sigue siendo válido: los hechos quedan sin revisar y se
 * reintentan en la siguiente pasada.
 */
import { z } from 'zod';
import { JUGADOR, MULTITUD } from '@umbral/shared';
import type { EtiquetaLlamada } from '../../llm/provider.js';
import type { OpcionesPostproceso } from '../postproceso.js';
import { hechosParaEcos, marcarEcosRevisados, obtenerHecho } from '../../db/repos/memoria.js';
import { guardarEco, listarEcos } from '../../db/repos/eco.js';
import { listarVinculosEntre, obtenerRelacion } from '../../db/repos/hilo.js';
import { listarCabeceras } from '../../db/repos/registro.js';
import { listarEstados, listarPersonajes } from '../../db/repos/personaje.js';
import { obtenerHistoria } from '../../db/repos/historia.js';
import { obtenerMundo } from '../../db/repos/mundo.js';
import { registrarCambio } from '../../db/repos/efecto.js';
import { nuevoId } from '../../util/id.js';
import { esMenor } from '../menores.js';
import { SISTEMA_ECOS, mensajeEcos } from '../prompts/ecos.js';
import { validarEcos, type ContextoValidacion } from './validar.js';

const PropuestaEsquema = z.object({
  hechoId: z.string().min(1),
  desde: z.string().min(1),
  hacia: z.string().min(1),
  salto: z.union([z.literal(1), z.literal(2)]),
  version: z.string().min(1),
  fiel: z.boolean(),
  motivo: z.string(),
  tipoMotivo: z.enum(['chisme', 'preocupacion', 'interes', 'traicion', 'miedo', 'deber']),
  medio: z.string().min(1),
  reaccion: z.enum(['sube', 'baja']),
  naturaleza: z.string().min(1),
  romantico: z.boolean(),
  minutosDeViaje: z.number(),
});
export const SalidaEcosEsquema = z.object({ ecos: z.array(PropuestaEsquema).default([]) });

export const TURNOS_ENTRE_PASADAS = 8;
/** Un rumor se enfría: pasadas 48 h de juego desde que llegó, ya no da un segundo salto. */
export const VIDA_SEGUNDO_SALTO = 2880;
/** Como mucho estos ecos de salto 1 se ofrecen a la vez para un segundo salto. */
export const MAX_SEGUNDOS_POSIBLES = 8;

export async function pasadaDeEcos(
  o: OpcionesPostproceso,
  etiqueta: EtiquetaLlamada,
): Promise<{ guardados: number; descartes: string[] }> {
  const { db, historiaId, turnoId } = o;
  try {
    const hechos = await hechosParaEcos(db, historiaId, turnoId);
    const existentes = await listarEcos(db, historiaId);
    // Solo un eco de salto 1 ya llegado, de un hecho público y sin segundo salto aún,
    // puede seguir corriendo. Si no, el modelo se llamaría en cada cierre para siempre.
    let segundosPosibles: typeof existentes = [];
    const hechosDeSegundos = new Map<string, Awaited<ReturnType<typeof obtenerHecho>>>();
    for (const e of existentes) {
      if (e.salto !== 1 || !e.aplicado) continue;
      if (o.minutoActual - e.llegaEn > VIDA_SEGUNDO_SALTO) continue;
      const yaTiene = existentes.some(
        (x) => x.salto === 2 && x.hechoId === e.hechoId && x.desde === e.hacia,
      );
      if (yaTiene) continue;
      if (!hechosDeSegundos.has(e.hechoId)) {
        hechosDeSegundos.set(e.hechoId, await obtenerHecho(db, e.hechoId));
      }
      const h = hechosDeSegundos.get(e.hechoId);
      if (h?.alcance === 'publico' && h.superadoPor === null) segundosPosibles.push(e);
    }
    // Los más recientes primero, y no más del tope: acota el prompt y el coste
    segundosPosibles = segundosPosibles
      .sort((a, b) => b.llegaEn - a.llegaEn || a.id.localeCompare(b.id))
      .slice(0, MAX_SEGUNDOS_POSIBLES);
    if (hechos.length === 0 && segundosPosibles.length === 0) {
      return { guardados: 0, descartes: [] };
    }

    const historia = await obtenerHistoria(db, historiaId);
    const mundo = historia ? await obtenerMundo(db, historia.mundoId) : null;
    if (!historia || !mundo) return { guardados: 0, descartes: [] };

    const personajes = await listarPersonajes(db, mundo.id, historiaId);
    const validos = new Set(personajes.filter((p) => p.situacion !== 'retirado').map((p) => p.id));
    const cabeceras = await listarCabeceras(db, historiaId);
    const conFicha = cabeceras.map((c) => c.personajeId).filter((id) => id !== JUGADOR);
    const afiliaciones = new Map(cabeceras.map((c) => [c.personajeId, c.afiliacion]));
    const ubicaciones = new Map(
      (await listarEstados(db, historiaId)).map((e) => [e.personajeId, e.ubicacion]),
    );
    const relaciones = await listarVinculosEntre(db, historiaId, conFicha);
    const vinculos = new Map(relaciones.map((r) => [`${r.deId}→${r.aId}`, r.intensidad]));

    const relacionConJugador = new Map<string, number>();
    for (const id of conFicha) {
      const r = await obtenerRelacion(db, historiaId, id, JUGADOR);
      if (r) relacionConJugador.set(id, r.intensidad);
    }

    const hechosCtx: ContextoValidacion['hechos'] = new Map(
      hechos.map((h) => [
        h.id,
        {
          texto: h.texto,
          alcance: h.alcance!,
          testigos: h.testigos,
          importancia: h.importancia,
          lugar: h.lugar,
          entidades: h.entidades,
        },
      ]),
    );
    // Un segundo salto parte de un hecho que ya se revisó: el validador lo necesita.
    for (const e of segundosPosibles) {
      if (hechosCtx.has(e.hechoId)) continue;
      const h = hechosDeSegundos.get(e.hechoId);
      if (h?.alcance) {
        hechosCtx.set(h.id, {
          texto: h.texto,
          alcance: h.alcance,
          testigos: h.testigos,
          importancia: h.importancia,
          lugar: '',
          entidades: h.entidades,
        });
      }
    }

    // Los menores entre todos los implicados posibles: se calculan de los datos.
    const posibles = new Set<string>([...validos, JUGADOR, MULTITUD]);
    for (const h of hechosCtx.values()) for (const id of [...h.testigos, ...h.entidades]) posibles.add(id);
    const menores = new Set<string>();
    for (const id of posibles) if (await esMenor(db, historiaId, id)) menores.add(id);

    const ctx: ContextoValidacion = {
      minutoActual: o.minutoActual,
      hechos: hechosCtx,
      existentes,
      vinculos,
      relacionConJugador,
      afiliaciones,
      ubicaciones,
      validos,
      menores,
    };

    const { valor } = await o.proveedor.generarJson({
      sistema: SISTEMA_ECOS,
      usuario: mensajeEcos({
        hechos: hechos.map((h) => ({
          id: h.id,
          texto: h.texto,
          alcance: h.alcance!,
          testigos: h.testigos,
          lugar: h.lugar,
        })),
        segundosPosibles,
        personajes: personajes
          .filter((p) => conFicha.includes(p.id))
          .map((p) => ({
            id: p.id,
            nombre: p.nombre,
            afiliacion: afiliaciones.get(p.id) ?? '',
            ubicacion: ubicaciones.get(p.id) ?? '',
          })),
        vinculos: relaciones
          .slice(0, 30)
          .map((r) => ({ de: r.deId, a: r.aId, intensidad: r.intensidad })),
        medios: mundo.ecos.medios,
        reglasNarrativas: mundo.reglasNarrativas,
        minutoActual: o.minutoActual,
      }),
      esquema: SalidaEcosEsquema,
      nombreHerramienta: 'proponer_ecos',
      maxTokens: 3000,
      etiqueta,
    });

    const { aceptados, descartes } = validarEcos(valor.ecos, ctx);
    // Los de la guardia de menores, al log de errores antes de guardar nada.
    for (const d of descartes) if (d.includes('guardia de menores')) console.error(`[ecos] ${d}`);

    for (const { propuesta: p, llegaEn } of aceptados) {
      const id = nuevoId('eco');
      await registrarCambio(db, turnoId, 'eco', [id]);
      await guardarEco(db, {
        id,
        historiaId,
        hechoId: p.hechoId,
        turnoOrigenId: turnoId,
        desde: p.desde,
        hacia: p.hacia,
        salto: p.salto,
        version: p.version,
        fiel: p.fiel,
        motivo: p.motivo,
        tipoMotivo: p.tipoMotivo,
        medio: p.medio,
        reaccion: p.reaccion,
        naturaleza: p.naturaleza,
        llegaEn,
        aplicado: false,
        alJugadorEn: null,
        alJugadorMedio: null,
        alJugadorQuien: null,
      });
    }

    const revisados = hechos.map((h) => h.id);
    for (const id of revisados) await registrarCambio(db, turnoId, 'hecho', [id]);
    await marcarEcosRevisados(db, revisados);

    for (const d of descartes) if (!d.includes('guardia de menores')) console.log(`[ecos] descartado: ${d}`);
    return { guardados: aceptados.length, descartes };
  } catch (error) {
    console.error('[ecos] la pasada falló; se reintenta en la siguiente:', error);
    return { guardados: 0, descartes: [] };
  }
}
