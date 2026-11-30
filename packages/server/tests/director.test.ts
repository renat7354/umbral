/** El contrato del Director: las dos acciones de escena y la banda de avance. */

import { describe, expect, it } from 'vitest';
import { DecisionDirectorEsquema, DecisionGuardadaEsquema, DecisionTurnoEsquema, JUGADOR, decisionDeEmergencia } from '@umbral/shared';
import { ProveedorSimulado } from '../src/llm/simulado.js';
import { asegurarFichas } from '../src/engine/fichas.js';
import { HISTORIA_ID, TURNO_RAIZ, sembrar } from './ayuda.js';
import { guardarTurno, obtenerTurno } from '../src/db/repos/turno.js';
import { montarEntradaDirector } from '../src/engine/precarga.js';
import { guardarRelacion } from '../src/db/repos/hilo.js';
import { bloqueEstableDirector, mensajeVolatilDirector } from '../src/engine/prompts/director.js';
import { sanearDecision } from '../src/engine/director.js';
import { guardarEco } from '../src/db/repos/eco.js';
import { guardarHecho } from '../src/db/repos/memoria.js';
import { abrirHistoria } from '../src/engine/turno.js';

async function entradaDePrueba() {
  const { db } = await sembrar();
  const { entrada } = await montarEntradaDirector(db, {
    historiaId: HISTORIA_ID,
    entradaJugador: 'Miro por la ventana',
  });
  return entrada;
}

describe('la decisión de emergencia', () => {
  it('continúa la escena y avanza poco', () => {
    const decision = decisionDeEmergencia(['kaede']);
    expect(decision.escena.accion).toBe('continua');
    expect(decision.escena.nueva).toBeNull();
    expect(decision.escena.salto).toBeNull();
    expect(decision.avance).toBe('breve');
    expect(decision.clima).toBeNull();
    expect('ofertaDeSalto' in decision).toBe(false);
  });

  it('sigue validando contra el esquema', () => {
    expect(DecisionDirectorEsquema.safeParse(decisionDeEmergencia([])).success).toBe(true);
  });
});

describe('el esquema de la escena', () => {
  it('acepta un corte con salto y escena nueva', () => {
    const resultado = DecisionDirectorEsquema.safeParse({
      ...decisionDeEmergencia([]),
      escena: {
        accion: 'corta',
        salto: { hasta: 'dia_siguiente', etiqueta: 'a la mañana siguiente' },
        nueva: {
          titulo: 'El patio al amanecer',
          lugar: 'Patio de U.A.',
          proposito: 'Que veas quién no ha dormido',
          condicionSalida: 'Cuando empiece la primera clase',
        },
      },
    });
    expect(resultado.success).toBe(true);
  });

  it('acepta un corte incompleto: la coherencia la impone el motor', () => {
    /*
     * Aquí hubo un `.refine()` exigiendo destino y escena, y era un error: un
     * refine no se puede expresar en JSON Schema, así que la API no lo impone
     * y la validación falla en el cliente con la respuesta ya pagada. Al
     * fallar se tiraba la decisión ENTERA —reparto, memoria, hilo— por un solo
     * campo. Un corte incompleto simplemente no corta.
     */
    const resultado = DecisionDirectorEsquema.safeParse({
      ...decisionDeEmergencia([]),
      escena: { accion: 'corta', salto: null, nueva: null },
    });
    expect(resultado.success).toBe(true);
  });

  it('rechaza una banda de avance inventada', () => {
    const resultado = DecisionDirectorEsquema.safeParse({
      ...decisionDeEmergencia([]),
      avance: 'eterno',
    });
    expect(resultado.success).toBe(false);
  });

  it('la oferta de salto la pone el motor: el esquema del modelo no la tiene y al guardar da null', () => {
    const resultado = DecisionTurnoEsquema.safeParse(decisionDeEmergencia([]));
    expect(resultado.success && resultado.data.ofertaDeSalto).toBeNull();
  });
});

describe('las reacciones del reparto', () => {
  it('una decisión guardada antes de que existieran sigue validando', () => {
    const { reacciones, ...antigua } = decisionDeEmergencia([]);
    void reacciones;
    const resultado = DecisionDirectorEsquema.safeParse(antigua);
    expect(resultado.success).toBe(true);
    expect(resultado.success && resultado.data.reacciones).toEqual([]);
  });

  it('acepta quién reacciona, a qué, desde dónde y hacia dónde', () => {
    const resultado = DecisionDirectorEsquema.safeParse({
      ...decisionDeEmergencia(['midoriya']),
      reacciones: [
        {
          personajeId: 'midoriya',
          aQue: 'que le pidas ayuda con el plan',
          desde: 'su necesidad de ser útil',
          hacia: 'se_acerca',
        },
      ],
    });
    expect(resultado.success).toBe(true);
  });

  it('rechaza una dirección inventada', () => {
    const resultado = DecisionDirectorEsquema.safeParse({
      ...decisionDeEmergencia(['midoriya']),
      reacciones: [{ personajeId: 'midoriya', aQue: 'a', desde: 'b', hacia: 'se_enamora' }],
    });
    expect(resultado.success).toBe(false);
  });
});

describe('la presión de escena en el prompt', () => {
  it('le enseña al Director cuánto lleva durando y para qué sirve', async () => {
    const entrada = await entradaDePrueba();
    const mensaje = mensajeVolatilDirector({
      ...entrada,
      escenaActual: {
        titulo: 'El asiento vacío',
        lugar: 'Aula 1-A',
        proposito: 'Que descubras que Kaede miente',
        condicionSalida: 'Cuando suene el timbre',
        turnos: 6,
        minutos: 22,
        lugarDelJugador: null,
      },
    });

    expect(mensaje).toContain('Lleva 6 turnos y 22 minutos');
    expect(mensaje).toContain('Que descubras que Kaede miente');
    expect(mensaje).toContain('Cuando suene el timbre');
  });

  it('sin escena abierta lo dice en vez de callarse', async () => {
    const entrada = await entradaDePrueba();
    const mensaje = mensajeVolatilDirector({ ...entrada, escenaActual: null });
    expect(mensaje).toContain('ninguna abierta todavía');
  });
});

describe('el compás no puede ser siempre el mismo', () => {
  /*
   * Ocho turnos seguidos salieron en 'tension' jugando de verdad. Cada uno
   * parecía razonable por separado —se eligen de uno en uno— y la lectura
   * entera se volvía agotadora: ocho pasajes al mismo pitch, todos de
   * doscientas cincuenta palabras. El Director no podía verlo porque nadie se
   * lo enseñaba.
   */
  it('le enseña los compases recientes, del más antiguo al más nuevo', async () => {
    const entrada = await entradaDePrueba();
    const mensaje = mensajeVolatilDirector({
      ...entrada,
      compasesRecientes: ['tension', 'tension', 'tension'],
    });

    expect(mensaje).toContain('Compases recientes');
    expect(mensaje).toContain('tension → tension → tension');
  });

  it('al principio de la partida no inventa una racha que no existe', async () => {
    const entrada = await entradaDePrueba();
    const mensaje = mensajeVolatilDirector({ ...entrada, compasesRecientes: [] });
    expect(mensaje).not.toContain('Compases recientes');
  });
});

describe('las fechas en el mensaje del Director', () => {
  it('con fechas, saca la sección con una línea por fecha y marca la secreta', async () => {
    const entrada = await entradaDePrueba();
    const mensaje = mensajeVolatilDirector({
      ...entrada,
      fechas: [
        { titulo: 'El examen', cuando: 'mañana a las 09:00', origen: 'mundo', secreta: false },
        { titulo: 'La visita', cuando: 'hoy a las 20:00', origen: 'mundo', secreta: true },
      ],
    });
    expect(mensaje).toContain('## Fechas');
    expect(mensaje).toContain('- El examen: mañana a las 09:00\n');
    expect(mensaje).toContain('- La visita: hoy a las 20:00 (el protagonista no lo sabe)');
    expect(mensaje.indexOf('## Esta escena')).toBeLessThan(mensaje.indexOf('## Fechas'));
  });

  it('sin fechas, no sale la sección', async () => {
    const entrada = await entradaDePrueba();
    expect(mensajeVolatilDirector({ ...entrada, fechas: [] })).not.toContain('## Fechas');
  });
});

describe('la presión de escena sube de tono con los turnos', () => {
  /*
   * Con un contador a secas el Director leía lo mismo en el turno tres que en
   * el ocho, y dejó correr una escena de apertura seis turnos enteros. Que el
   * aviso escale es lo que convierte el dato en una decisión.
   */
  const conTurnos = async (turnos: number) => {
    const entrada = await entradaDePrueba();
    return mensajeVolatilDirector({
      ...entrada,
      escenaActual: {
        titulo: 'El asiento vacío',
        lugar: 'Aula 1-A',
        proposito: 'Que descubras que Kaede miente',
        condicionSalida: 'Cuando suene el timbre',
        turnos,
        minutos: turnos * 5,
        lugarDelJugador: null,
      },
    });
  };

  it('pronto no mete prisa', async () => {
    const m = await conTurnos(3);
    expect(m).toContain('Lleva 3 turnos');
    expect(m).not.toContain('tramo largo');
    expect(m).not.toContain('Está pasada');
  });

  it('a partir de cinco avisa de que va larga', async () => {
    expect(await conTurnos(5)).toContain('tramo largo');
  });

  it('a partir de siete exige cortarla o justificarla', async () => {
    const m = await conTurnos(8);
    expect(m).toContain('Está pasada');
    expect(m).toContain('razón concreta');
  });
});

describe('el Director ve los participantes de cada hilo', () => {
  it('lista los participantes de un hilo y marca el vacío', async () => {
    const entrada = await entradaDePrueba();
    const base = {
      historiaId: HISTORIA_ID,
      descripcion: 'Discuten',
      estado: 'abierto' as const,
      siguientePaso: 'Votan',
      urgencia: 5,
      ultimoAvance: 0,
      cerradoPor: null,
    };
    const m = mensajeVolatilDirector({
      ...entrada,
      hilos: [
        { ...base, id: 'consejo', titulo: 'El consejo', participantes: ['kaede', 'orso'] },
        { ...base, id: 'solo', titulo: 'Solitario', participantes: [] },
      ],
    });
    expect(m).toContain('Participantes: [kaede], [orso]');
    expect(m).toContain('Participantes: (ninguno)');
  });
});

describe('el Director ve la escala de poder', () => {
  it('recibe la ficha resumida de quien está en escena y la del protagonista, con cifras', async () => {
    const { db } = await sembrar();
    const proveedor = new ProveedorSimulado({
      alGenerarFicha: () => ({
        titulo: '',
        afiliacion: '',
        estado: 'herida',
        talentos: [],
        atributos: [{ clave: 'cuerpo', valor: 47, evidencia: '' }],
        habilidades: [],
        objetos: [],
        dinero: 0,
        relacionContigo: { intensidad: 31, naturaleza: 'amable' },
      }),
    });
    await asegurarFichas({ db, proveedor, historiaId: HISTORIA_ID, etiqueta: { paso: 'fichas' } }, [JUGADOR, 'kaede']);

    const { entrada } = await montarEntradaDirector(db, {
      historiaId: HISTORIA_ID,
      entradaJugador: 'x',
    });
    const mensaje = mensajeVolatilDirector(entrada);

    expect(entrada.fichas.map((f) => f.personajeId).sort()).toEqual([JUGADOR, 'kaede'].sort());
    expect(mensaje).toContain('Fichas de quien está en escena');
    expect(mensaje).toContain('Cuerpo D+ 47');
    // El estado de una ficha verificada sale de los efectos activos (F10), no del que escribió el modelo.
    expect(mensaje).not.toContain('herida');
    expect(mensaje).toContain('contigo: 31 (recelo), amable');
    await db.cerrar();
  });

  it('sin fichas todavía, no inventa la sección', async () => {
    const entrada = await entradaDePrueba();
    expect(mensajeVolatilDirector(entrada)).not.toContain('Fichas de quien está en escena');
  });
});

describe('el Director ve los vínculos', () => {
  it('recibe lo que siente quien está en escena hacia los demás, con cifras', async () => {
    const { db } = await sembrar();
    await guardarRelacion(db, {
      id: 'rel-ko',
      historiaId: HISTORIA_ID,
      deId: 'kaede',
      aId: 'orso',
      tipo: 'otro',
      naturaleza: 'le debe una',
      intensidad: 30,
      notaReciente: '',
      ultimoCambio: null,
      ultimaDireccion: null,
      observada: false, porRumor: false,
    });
    const { entrada } = await montarEntradaDirector(db, {
      historiaId: HISTORIA_ID,
      entradaJugador: 'x',
    });
    expect(entrada.vinculos).toEqual([
      { deId: 'kaede', aId: 'orso', intensidad: 30, nivel: 'recelo', naturaleza: 'le debe una', tipo: 'otro' },
    ]);
    expect(mensajeVolatilDirector(entrada)).toContain('[kaede] → [orso]: 30 (recelo), le debe una');
  });

  it('ve el tipo del vínculo como palabra', async () => {
    const { db } = await sembrar();
    await guardarRelacion(db, {
      id: 'rel-ko', historiaId: HISTORIA_ID, deId: 'kaede', aId: 'orso', tipo: 'rivalidad',
      naturaleza: 'le debe una', intensidad: 30, notaReciente: '', ultimoCambio: null,
      ultimaDireccion: null, observada: false, porRumor: false,
    });
    const { entrada } = await montarEntradaDirector(db, { historiaId: HISTORIA_ID, entradaJugador: 'x' });
    expect(entrada.vinculos[0]?.tipo).toBe('rivalidad');
    expect(mensajeVolatilDirector(entrada)).toContain('[kaede] → [orso]: 30 (recelo), rivalidad, le debe una');
    await db.cerrar();
  });
});

describe('el Director ve los ecos', () => {
  async function conEco() {
    const { db } = await sembrar();
    await guardarHecho(db, {
      id: 'h-eco', historiaId: HISTORIA_ID, turnoOrigenId: null, texto: 'Acusaste a Orso', cita: null,
      importancia: 3, anclado: false, superadoPor: null, entidades: [],
      testigos: ['orso', JUGADOR], alcance: 'reservado', ecosRevisado: true,
      creadoEn: new Date().toISOString(),
    });
    await guardarEco(db, {
      id: 'eco_x', historiaId: HISTORIA_ID, hechoId: 'h-eco', turnoOrigenId: null, desde: 'orso',
      hacia: 'kaede', salto: 1, version: 'Dijo que mientes', fiel: true, motivo: '',
      tipoMotivo: 'chisme', medio: 'habladurías', reaccion: 'baja', naturaleza: 'recelo',
      llegaEn: 10, aplicado: true, alJugadorEn: null, alJugadorMedio: null, alJugadorQuien: null,
    });
    await guardarEco(db, {
      id: 'eco_ya', historiaId: HISTORIA_ID, hechoId: 'h-eco', turnoOrigenId: null, desde: 'orso',
      hacia: 'orso', salto: 1, version: 'Ya llegado', fiel: true, motivo: '',
      tipoMotivo: 'chisme', medio: 'habladurías', reaccion: 'baja', naturaleza: 'recelo',
      llegaEn: 11, aplicado: true, alJugadorEn: 2, alJugadorMedio: null, alJugadorQuien: null,
    });
    const { entrada } = await montarEntradaDirector(db, { historiaId: HISTORIA_ID, entradaJugador: 'x' });
    return entrada;
  }

  it('lista los ecos aplicados que aun no han llegado al jugador y explica ecoAlJugador', async () => {
    const entrada = await conEco();
    expect(entrada.ecos).toEqual([
      { id: 'eco_x', hacia: 'kaede', desde: 'orso', version: 'Dijo que mientes', fiel: true, medio: 'habladurías' },
    ]);
    const m = mensajeVolatilDirector(entrada);
    expect(m).toContain('[eco_x] Kaede oyó de Orso: Dijo que mientes (vía habladurías)');
    expect(m).toContain('ecoAlJugador');
  });

  it('sin ecos no abre la seccion', async () => {
    const entrada = await entradaDePrueba();
    expect(entrada.ecos).toEqual([]);
    expect(mensajeVolatilDirector(entrada)).not.toContain('Lo que se comenta');
  });

  it('el saneado anula un ecoAlJugador con id inventado y conserva el valido', async () => {
    const entrada = await conEco();
    const mala = sanearDecision({ ...decisionDeEmergencia([]), ecoAlJugador: { ecoId: 'inventado', medio: 'x' } }, entrada);
    expect(mala.decision.ecoAlJugador).toBeNull();
    expect(mala.descartes.join(' ')).toContain('inventado');
    const buena = sanearDecision({ ...decisionDeEmergencia([]), ecoAlJugador: { ecoId: 'eco_x', medio: 'una nota' } }, entrada);
    expect(buena.decision.ecoAlJugador).toEqual({ ecoId: 'eco_x', medio: 'una nota' });
  });

  it('una decision guardada sin ecoAlJugador sigue validando', () => {
    const { ecoAlJugador: _ignorado, ...vieja } = decisionDeEmergencia([]);
    const r = DecisionDirectorEsquema.safeParse(vieja);
    expect(r.success).toBe(true);
    if (r.success) expect(r.data.ecoAlJugador).toBeNull();
  });
});

describe('presenta (F7)', () => {
  it('sanearDecision quita de presenta a quien no está presente, y lo apunta en descartes', async () => {
    const entrada = await entradaDePrueba();
    const [presente, ausente] = entrada.elenco.map((p) => p.personajeId) as [string, string];
    const cruda = {
      ...decisionDeEmergencia([presente]),
      presenta: [presente, ausente],
    };
    const { decision, descartes } = sanearDecision(cruda, entrada);
    expect(decision.presenta).toEqual([presente]);
    expect(descartes.some((d) => d.startsWith('presenta:'))).toBe(true);
  });

  it('una decisión guardada sin presenta sigue validando, con presenta []', () => {
    const { presenta: _ignorado, ...vieja } = decisionDeEmergencia([]);
    const r = DecisionGuardadaEsquema.safeParse(vieja);
    expect(r.success).toBe(true);
    if (r.success) expect(r.data.presenta).toEqual([]);
  });
});

describe('las reglas de tiempo del bloque fijo del Director (F7b)', () => {
  it('una fecha que el protagonista no sabe no se anuncia en la nota antes de que ocurra', async () => {
    const bloque = bloqueEstableDirector(await entradaDePrueba());
    expect(bloque).toContain('no la anuncies en la nota para el Narrador antes de que ocurra');
  });

  it('si el jugador deja pasar el tiempo hasta una hora, corta con el salto que la alcance', async () => {
    const bloque = bloqueEstableDirector(await entradaDePrueba());
    expect(bloque).toContain('Si el jugador deja pasar el tiempo hasta una hora o un acontecimiento');
    expect(bloque).toContain("corta con el salto que la alcance ('mas_tarde', 'esa_tarde', 'esa_noche')");
    expect(bloque).toContain('No narres un acontecimiento antes de su hora: el reloj lo lleva el motor.');
  });
});

describe('el lugar del protagonista llega al Director (F7b)', () => {
  const escena = {
    titulo: 'El asiento vacío', lugar: 'Pasillo', proposito: 'p', condicionSalida: 'c', turnos: 2, minutos: 5,
  };

  it('si está en otro sitio, se lo dice y le pide cortar', async () => {
    const entrada = await entradaDePrueba();
    const mensaje = mensajeVolatilDirector({
      ...entrada, escenaActual: { ...escena, lugarDelJugador: 'Cocinas del palacio' },
    });
    expect(mensaje).toContain('El protagonista está ahora en Cocinas del palacio, no en Pasillo');
  });

  it('si es el mismo lugar con otras palabras, o no consta, no sale', async () => {
    const entrada = await entradaDePrueba();
    for (const lugarDelJugador of ['el pasillo', null]) {
      const mensaje = mensajeVolatilDirector({ ...entrada, escenaActual: { ...escena, lugarDelJugador } });
      expect(mensaje).not.toContain('El protagonista está ahora en');
    }
  });

  it('la precarga lo toma del último turno si es de la escena abierta', async () => {
    const { db } = await sembrar();
    await abrirHistoria(db, HISTORIA_ID, 'Despiertas.');
    const opciones = { historiaId: HISTORIA_ID, entradaJugador: 'x' };
    const sin = await montarEntradaDirector(db, opciones);
    expect(sin.entrada.escenaActual?.lugarDelJugador).toBeNull();
    await db.query(`UPDATE turno SET lugar_final = 'Cocinas del palacio' WHERE historia_id = $1`, [HISTORIA_ID]);
    const con = await montarEntradaDirector(db, opciones);
    expect(con.entrada.escenaActual?.lugarDelJugador).toBe('Cocinas del palacio');
    await db.cerrar();
  });

  it('la precarga usa el último lugar dicho en la escena, aunque el turno anterior no diga ninguno (I1)', async () => {
    const { db } = await sembrar();
    await abrirHistoria(db, HISTORIA_ID, 'Despiertas.');
    const { rows } = await db.query<{ id: string; escena_id: string }>(
      `SELECT id, escena_id FROM turno WHERE historia_id = $1 AND escena_id IS NOT NULL`, [HISTORIA_ID]);
    const raiz = rows[0]!;
    await db.query(`UPDATE turno SET lugar_final = 'Cocinas del palacio' WHERE id = $1`, [raiz.id]);
    let padre = raiz.id;
    for (const [i, id] of ['t-medio', 't-ultimo'].entries()) {
      await db.query(
        `INSERT INTO turno (id, historia_id, padre_id, indice, entrada_jugador, prosa, escena_id)
         VALUES ($1, $2, $3, $4, 'x', 'y', $5)`,
        [id, HISTORIA_ID, padre, i + 1, raiz.escena_id],
      );
      padre = id;
    }
    await db.query(`UPDATE historia SET turno_actual_id = $2 WHERE id = $1`, [HISTORIA_ID, padre]);
    const entrada = await montarEntradaDirector(db, { historiaId: HISTORIA_ID, entradaJugador: 'x' });
    expect(entrada.entrada.escenaActual?.lugarDelJugador).toBe('Cocinas del palacio');
    await db.cerrar();
  });
});

describe('pidePersonaje (F8b)', () => {
  it('el bloque fijo del Director trae la regla de los personajes nuevos', async () => {
    const entrada = await entradaDePrueba();
    const bloque = bloqueEstableDirector(entrada);
    expect(bloque).toContain("pídelo en 'pidePersonaje'");
    expect(bloque).toContain("hazlo entrar en 'entran'");
    expect(bloque).toContain('lo normal es null');
  });

  it('sanearDecision anula un papel vacío y lo apunta en descartes', async () => {
    const entrada = await entradaDePrueba();
    const cruda = { ...decisionDeEmergencia([]), pidePersonaje: { papel: '   ', motivo: 'escena' as const } };
    const { decision, descartes } = sanearDecision(cruda, entrada);
    expect(decision.pidePersonaje).toBeNull();
    expect(descartes.some((d) => d.startsWith('pide personaje:'))).toBe(true);
  });

  it('sanearDecision deja pasar un papel con contenido, recortado', async () => {
    const entrada = await entradaDePrueba();
    const cruda = { ...decisionDeEmergencia([]), pidePersonaje: { papel: ' un rival ', motivo: 'mundo' as const } };
    const { decision } = sanearDecision(cruda, entrada);
    expect(decision.pidePersonaje).toEqual({ papel: 'un rival', motivo: 'mundo' });
  });

  it('en U.A., sanearDecision anula un papel romántico y lo apunta en descartes', async () => {
    const base = await entradaDePrueba();
    const entrada = { ...base, mundo: { ...base.mundo, id: 'ua-el-asiento-vacio' } };
    const cruda = { ...decisionDeEmergencia([]), pidePersonaje: { papel: 'la novia de un alumno', motivo: 'escena' as const } };
    const { decision, descartes } = sanearDecision(cruda, entrada);
    expect(decision.pidePersonaje).toBeNull();
    expect(descartes.some((d) => d.startsWith('pide personaje:') && /romántico/.test(d))).toBe(true);
    // La lista de papeles ve lo que la red de rumores no.
    const pretendiente = { ...decisionDeEmergencia([]), pidePersonaje: { papel: 'un pretendiente para el protagonista', motivo: 'escena' as const } };
    const p = sanearDecision(pretendiente, entrada);
    expect(p.decision.pidePersonaje).toBeNull();
    expect(p.descartes.some((d) => /pretendiente/.test(d))).toBe(true);
    // Un papel sin romance sí pasa en U.A.
    const neutro = { ...decisionDeEmergencia([]), pidePersonaje: { papel: 'un conserje', motivo: 'escena' as const } };
    expect(sanearDecision(neutro, entrada).decision.pidePersonaje).toEqual({ papel: 'un conserje', motivo: 'escena' });
  });

  it('el papel pendiente: si la última decisión pidió a alguien y no llegó nadie, el Director lo sabe (M2)', async () => {
    const { db } = await sembrar();
    const raiz = (await obtenerTurno(db, TURNO_RAIZ))!;
    const pidio = (llegada: { personajeId: string; nuevo: boolean; papel: string; motivo: 'escena' } | null) =>
      guardarTurno(db, {
        ...raiz,
        decisionDirector: DecisionTurnoEsquema.parse({
          ...decisionDeEmergencia([]),
          pidePersonaje: { papel: 'una mensajera del puerto', motivo: 'escena' },
          llegada,
        }),
      });

    await pidio(null);
    const { entrada } = await montarEntradaDirector(db, { historiaId: HISTORIA_ID, entradaJugador: 'Espero.' });
    expect(entrada.papelPendiente).toBe('una mensajera del puerto');
    expect(mensajeVolatilDirector(entrada)).toContain(
      'Pediste un personaje («una mensajera del puerto») y no llegó nadie: puedes volver a pedirlo',
    );

    // Si llegó alguien, no queda nada pendiente.
    await pidio({ personajeId: 'mira', nuevo: false, papel: 'una mensajera del puerto', motivo: 'escena' });
    const s = await montarEntradaDirector(db, { historiaId: HISTORIA_ID, entradaJugador: 'Espero.' });
    expect(s.entrada.papelPendiente).toBeNull();
    expect(mensajeVolatilDirector(s.entrada)).not.toContain('Pediste un personaje');
    await db.cerrar();
  });

  it('fuera de U.A., sanearDecision deja el papel romántico al reparto', async () => {
    const entrada = await entradaDePrueba();
    expect(entrada.mundo.id).toBe('mundo-prueba');
    const cruda = { ...decisionDeEmergencia([]), pidePersonaje: { papel: 'la novia del capitán', motivo: 'escena' as const } };
    expect(sanearDecision(cruda, entrada).decision.pidePersonaje).toEqual({ papel: 'la novia del capitán', motivo: 'escena' });
  });
});
