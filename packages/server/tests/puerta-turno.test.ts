/** La puerta de salida dentro del turno (F9, Task 5): medida por defecto, corte construido y probado. */

import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { DecisionDirector, Turno } from '@umbral/shared';
import type { Db } from '../src/db/client.js';
import { HISTORIA_ID, fijosDePrueba, mundoDePrueba, personajeDePrueba, sembrar } from './ayuda.js';
import { ProveedorSimulado } from '../src/llm/simulado.js';
import { ConRegistro } from '../src/llm/con-registro.js';
import { USO_CERO, type FragmentoStream } from '../src/llm/provider.js';
import { abrirHistoria, jugarTurno, type EventoMotor } from '../src/engine/turno.js';
import { montarEntradaDirector } from '../src/engine/precarga.js';
import { listarLlamadas } from '../src/db/repos/llamada.js';
import { presentadosDe } from '../src/db/repos/conocidos.js';
import { guardarPersonaje } from '../src/db/repos/personaje.js';
import { guardarMundo } from '../src/db/repos/mundo.js';
import { obtenerTurno } from '../src/db/repos/turno.js';
import { MODO_PUERTA, PuertaDeSalida, type ModoPuerta } from '../src/engine/puerta/puerta.js';
import type { EstadoPuerta } from '../src/engine/puerta/validar-pasaje.js';
import type { PersonajeNombrable } from '../src/engine/nombres.js';

let db: Db;

beforeEach(async () => {
  ({ db } = await sembrar());
  await abrirHistoria(db, HISTORIA_ID, 'Despiertas con el traqueteo bajo la nuca.');
});

afterEach(async () => {
  await db.cerrar();
});

function decision(parcial: Partial<DecisionDirector> = {}): DecisionDirector {
  return {
    enEscena: [{ personajeId: 'kaede', motivo: 'sigue en el vagón' }],
    entran: [],
    salen: [],
    memoriasUsadas: [],
    hiloQueAvanza: null,
    compas: 'tension',
    reacciones: [],
    relacionesDelHilo: [],
    formativo: [],
    notaParaNarrador: 'Breve y tensa.',
    escena: { accion: 'continua' as const, salto: null, nueva: null },
    avance: 'breve' as const,
    clima: null,
    ecoAlJugador: null,
    pidePersonaje: null, rupturaDeBucle: 'ninguna',
    presenta: [],
    ...parcial,
  };
}

const EXTRACCION_VACIA = {
  hechos: [], estados: [], siguientePasoDelHilo: null, esfuerzos: [], relaciones: [],
  objetos: [], dinero: [], conocido: [],
};

const PRIMERA = 'Hay un silencio largo en el vagón.';
const FRASE_R1 = '—Entonces me voy —dices, y te levantas.';
const PROSA_R1 = `${PRIMERA} ${FRASE_R1} El tren sigue.`;

interface Jugada {
  eventos: EventoMotor[];
  turno: Turno;
  fila: { puerta: unknown };
  extractorVio: string[];
  /** El mensaje de usuario de cada stream del Narrador, en orden. */
  narradorVio: string[];
  simulado: ProveedorSimulado;
}

async function jugar(
  prosa: string,
  opciones: {
    modoPuerta?: ModoPuerta;
    decision?: DecisionDirector;
    arbitro?: unknown;
    entrada?: string;
    /** El veredicto del juez simulado. Sin él, la puerta va sin juez y las expectativas de antes del juez no cambian. */
    juez?: 'decide' | 'ejecuta';
    /**
     * La prosa del segundo stream del Narrador, si el turno pide continuación. Sin
     * ella, una continuación que la puerta corta en su primera frase: no suelta
     * nada y las expectativas de la prosa de antes de la continuación no cambian.
     */
    continuacion?: string;
  } = {},
): Promise<Jugada> {
  const extractorVio: string[] = [];
  const narradorVio: string[] = [];
  const simulado = new ProveedorSimulado({
    alArbitrar: () => ({ intento: opciones.arbitro ?? null }),
    alJuzgarPuerta: () => ({ razon: '', veredicto: opciones.juez ?? 'decide' }),
    alGenerarJson: (o) => {
      extractorVio.push(o.usuario);
      return EXTRACCION_VACIA;
    },
  });
  simulado.encolarJson(opciones.decision ?? decision());
  simulado.encolarTexto(prosa);
  simulado.encolarTexto(opciones.continuacion ?? FRASE_R1);
  const stream = simulado.generarStream.bind(simulado);
  simulado.generarStream = (o) => {
    narradorVio.push(o.usuario);
    return stream(o);
  };
  const proveedor = new ConRegistro(simulado, db);
  const eventos: EventoMotor[] = [];
  for await (const e of jugarTurno({
    db,
    proveedor,
    historiaId: HISTORIA_ID,
    entradaJugador: opciones.entrada ?? 'Espero.',
    // Estas pruebas se escribieron con medida por defecto: la que quiera corte lo pide.
    modoPuerta: opciones.modoPuerta ?? 'medida',
    // Con juez, el turno crea el de verdad sobre el simulado; sin él, la puerta va sola.
    ...(opciones.juez ? {} : { juezPuerta: null }),
  })) {
    eventos.push(e);
  }
  const fin = eventos.find((e) => e.tipo === 'fin');
  if (!fin || fin.tipo !== 'fin') throw new Error('el turno no terminó');
  const { rows } = await db.query<{ puerta: unknown }>(`SELECT puerta FROM turno WHERE id = $1`, [fin.turno.id]);
  // El post-proceso va detrás del 'fin': se espera a que acabe para que lo mire el extractor.
  const { esperarPostproceso } = await import('../src/engine/turno.js');
  await esperarPostproceso(HISTORIA_ID);
  return { eventos, turno: fin.turno, fila: rows[0]!, extractorVio, narradorVio, simulado };
}

describe('el modo por defecto', () => {
  it('es corte', () => {
    expect(MODO_PUERTA).toBe('corte');
  });
});

describe('modo medida: observa y no corta', () => {
  it('la prosa sale entera y el registro anota el primer rechazo como R1', async () => {
    const j = await jugar(PROSA_R1);
    expect(j.turno.prosa).toBe(PROSA_R1);
    const puerta = j.fila.puerta as { modo: string; corte: { regla: string; frase: string; palabrasAntes: number }; cruda: unknown };
    expect(puerta.modo).toBe('medida');
    expect(puerta.corte.regla).toBe('R1');
    expect(puerta.corte.frase).toBe(FRASE_R1);
    expect(puerta.corte.palabrasAntes).toBe(PRIMERA.split(' ').length);
    expect(puerta.cruda).toBeNull();
  });

  it('los fragmentos se sueltan sin retener y suman la prosa entera', async () => {
    const j = await jugar(PROSA_R1);
    const fragmentos = j.eventos.flatMap((e) => (e.tipo === 'fragmento' ? [e.texto] : []));
    expect(fragmentos.join('')).toBe(PROSA_R1);
    expect(fragmentos.length).toBeGreaterThan(5);
  });

  it('un pasaje limpio deja turno.puerta en null', async () => {
    const j = await jugar('Hay un silencio largo en el vagón. El tren sigue.');
    expect(j.fila.puerta).toBeNull();
  });
});

describe('modo corte: lo que no pasa no sale', () => {
  it('la prosa acaba antes de la frase rechazada y es la misma para el jugador, el extractor y la rama', async () => {
    const j = await jugar(PROSA_R1, { modoPuerta: 'corte' });
    expect(j.turno.prosa).toBe(PRIMERA);

    const puerta = j.fila.puerta as { modo: string; corte: { regla: string }; cruda: string };
    expect(puerta.modo).toBe('corte');
    expect(puerta.corte.regla).toBe('R1');
    expect(puerta.cruda).not.toBeNull();
    expect(puerta.cruda.startsWith(PRIMERA)).toBe(true);

    const fragmentos = j.eventos.flatMap((e) => (e.tipo === 'fragmento' ? [e.texto] : []));
    expect(fragmentos.join('')).toBe(PRIMERA);

    // Lo que guarda la base y lo que recibe el extractor.
    expect((await obtenerTurno(db, j.turno.id))!.prosa).toBe(PRIMERA);
    expect(j.extractorVio.some((u) => u.includes(PRIMERA))).toBe(true);
    expect(j.extractorVio.some((u) => u.includes('Entonces me voy'))).toBe(false);

    // Lo que ve el Director en el turno siguiente.
    const { entrada } = await montarEntradaDirector(db, { historiaId: HISTORIA_ID, entradaJugador: 'x' });
    expect(entrada.ultimosTurnos.at(-1)?.prosa).toBe(PRIMERA);
  });

  it('el simulado deja de entregar fragmentos tras el corte', async () => {
    const largo = `${PRIMERA} ${FRASE_R1} ${'Sigue el traqueteo. '.repeat(30)}`;
    const j = await jugar(largo, { modoPuerta: 'corte' });
    const total = largo.match(/\S+\s*/g)!.length + 3; // texto + inicio + fin
    expect(j.simulado.fragmentosPedidos).toBeLessThan(total - 20);
  });

  it('la llamada del narrador queda estimada', async () => {
    await jugar(PROSA_R1, { modoPuerta: 'corte' });
    const narrador = (await listarLlamadas(db)).filter((l) => l.paso === 'narrador');
    // La segunda es la continuación: su única frase se rechaza al cerrar, con el stream ya acabado.
    expect(narrador).toHaveLength(2);
    expect(narrador[0]!.estimado).toBe(true);
  });

  it('el coste del turno se estima al cortar: salida mayor que cero y entrada la de las llamadas', async () => {
    const j = await jugar(PROSA_R1, { modoPuerta: 'corte' });
    const narrador = (await listarLlamadas(db)).filter((l) => l.paso === 'narrador');
    expect(j.turno.coste!.tokensSalidaNarrador).toBeGreaterThan(0);
    expect(j.turno.coste!.tokensEntradaNarrador).toBeGreaterThan(0);
    expect(j.turno.coste!.tokensEntradaNarrador).toBe(narrador[0]!.entrada + narrador[1]!.entrada);
  });

  it('un pasaje limpio no corta ni queda estimado', async () => {
    const limpio = 'Hay un silencio largo en el vagón. El tren sigue.';
    const j = await jugar(limpio, { modoPuerta: 'corte' });
    expect(j.turno.prosa).toBe(limpio);
    expect(j.fila.puerta).toBeNull();
    const narrador = (await listarLlamadas(db)).filter((l) => l.paso === 'narrador');
    expect(narrador[0]!.estimado).toBe(false);
  });
});

describe('modo corte con el juez de la puerta', () => {
  type Registro = { corte: { juez: string } | null; rechazos: { regla: string; juez: string }[] };

  it('si el juez absuelve la frase de R1, el pasaje sale entero y el rechazo queda anotado', async () => {
    const j = await jugar(PROSA_R1, { modoPuerta: 'corte', juez: 'ejecuta' });
    expect(j.turno.prosa).toBe(PROSA_R1);
    const fragmentos = j.eventos.flatMap((e) => (e.tipo === 'fragmento' ? [e.texto] : []));
    expect(fragmentos.join('')).toBe(PROSA_R1);
    const puerta = j.fila.puerta as Registro;
    expect(puerta.corte).toBeNull();
    expect(puerta.rechazos.map((r) => [r.regla, r.juez])).toEqual([['R1', 'ejecuta']]);
    const juez = (await listarLlamadas(db)).filter((l) => l.paso === 'puerta');
    expect(juez).toHaveLength(1);
  });

  it('si el juez confirma, corta como sin juez', async () => {
    const j = await jugar(PROSA_R1, { modoPuerta: 'corte', juez: 'decide' });
    expect(j.turno.prosa).toBe(PRIMERA);
    const puerta = j.fila.puerta as Registro;
    expect(puerta.corte!.juez).toBe('decide');
  });
});

describe('modo corte con tirada', () => {
  const ENTRADA = 'Fuerzo la puerta con la ganzúa.';
  const INTENTO = { clave: 'cuerpo', oposicion: 'kaede', acto: 'Fuerzo la puerta con la ganzúa', factores: [] };

  async function kaedeImbatible() {
    await guardarPersonaje(db, { ...personajeDePrueba('kaede', 'Kaede'), fijos: { ...fijosDePrueba(), bandas: { cuerpo: 'SS' } } });
    const mundo = mundoDePrueba();
    await guardarMundo(db, { ...mundo, sistema: { ...mundo.sistema, tirada: { ...mundo.sistema.tirada, clavesSociales: [] } } });
  }

  it('si se corta antes de contar el resultado, el motor lo dice: aviso_motor y tirada.lineaMotor', async () => {
    await kaedeImbatible();
    const j = await jugar(PROSA_R1, { modoPuerta: 'corte', arbitro: INTENTO, entrada: ENTRADA });
    const aviso = j.eventos.find((e) => e.tipo === 'aviso_motor');
    expect(aviso).toBeDefined();
    expect(aviso && aviso.tipo === 'aviso_motor' ? aviso.texto : '').toBe('No lo consigues, y quedas herido.');
    expect(j.turno.decisionDirector?.tirada?.lineaMotor).toBe('No lo consigues, y quedas herido.');
    expect((await obtenerTurno(db, j.turno.id))!.decisionDirector?.tirada?.lineaMotor).toBe('No lo consigues, y quedas herido.');
    const puerta = j.fila.puerta as { corte: { antesDelResultado: boolean } };
    expect(puerta.corte.antesDelResultado).toBe(true);
  });

  it('el aviso llega después de los fragmentos y antes del fin', async () => {
    await kaedeImbatible();
    const j = await jugar(PROSA_R1, { modoPuerta: 'corte', arbitro: INTENTO, entrada: ENTRADA });
    const tipos = j.eventos.map((e) => e.tipo);
    expect(tipos.lastIndexOf('fragmento')).toBeLessThan(tipos.indexOf('aviso_motor'));
    expect(tipos.indexOf('aviso_motor')).toBeLessThan(tipos.indexOf('fin'));
  });

  it('una frase cortada que nombra el acto no cuenta como resultado contado: sigue el aviso', async () => {
    await kaedeImbatible();
    const prosa = 'Hay un silencio. La ganzúa se parte en la cerradura y decides irte.';
    const j = await jugar(prosa, { modoPuerta: 'corte', arbitro: INTENTO, entrada: ENTRADA });
    expect(j.turno.prosa).toBe('Hay un silencio.');
    expect(j.eventos.some((e) => e.tipo === 'aviso_motor')).toBe(true);
    expect(j.turno.decisionDirector?.tirada?.lineaMotor).toBe('No lo consigues, y quedas herido.');
  });

  it('sin tirada no hay aviso aunque se corte', async () => {
    const j = await jugar(PROSA_R1, { modoPuerta: 'corte' });
    expect(j.eventos.some((e) => e.tipo === 'aviso_motor')).toBe(false);
  });

  it('en medida no hay aviso aunque haya rechazo', async () => {
    await kaedeImbatible();
    const j = await jugar(PROSA_R1, { arbitro: INTENTO, entrada: ENTRADA });
    expect(j.eventos.some((e) => e.tipo === 'aviso_motor')).toBe(false);
    expect(j.turno.decisionDirector?.tirada?.lineaMotor).toBeNull();
  });
});

describe('las presentaciones salen de la puerta', () => {
  const conOrso = () =>
    decision({
      entran: [{ personajeId: 'orso', motivoDiegetico: 'pasa revisando billetes' }],
      presenta: ['orso'],
    });
  const REPLICA = '—Soy Orso, el revisor —dice, y te tiende la mano.';
  const FUERA = 'El vagón cabecea. Orso te tiende la mano sin decir nada.';

  it('el nombre dentro de la réplica presenta, en medida', async () => {
    const m = await jugar(REPLICA, { decision: conOrso() });
    expect(m.fila.puerta).toBeNull();
    expect((await presentadosDe(db, HISTORIA_ID)).has('orso')).toBe(true);
  });

  it('el nombre dentro de la réplica presenta también en corte', async () => {
    const j = await jugar(REPLICA, { decision: conOrso(), modoPuerta: 'corte' });
    expect(j.turno.prosa).toBe(REPLICA);
    expect((await presentadosDe(db, HISTORIA_ID)).has('orso')).toBe(true);
  });

  it('en corte, una presentación en una frase que se corta no presenta a nadie', async () => {
    const j = await jugar('—Soy Orso, el revisor —dice, y decides irte.', { decision: conOrso(), modoPuerta: 'corte' });
    expect(j.turno.prosa).toBe('');
    expect((j.fila.puerta as { corte: { regla: string } }).corte.regla).toBe('R1');
    expect((j.fila.puerta as { confirmadas: string[] }).confirmadas).toEqual([]);
    expect((await presentadosDe(db, HISTORIA_ID)).has('orso')).toBe(false);
  });

  it('el nombre fuera de la réplica queda registrado en medida y no presenta', async () => {
    const j = await jugar(FUERA, { decision: conOrso() });
    expect(j.turno.prosa).toBe(FUERA);
    const puerta = j.fila.puerta as { corte: { regla: string } };
    expect(puerta.corte.regla).toBe('R2');
    expect((await presentadosDe(db, HISTORIA_ID)).has('orso')).toBe(false);
  });

  it('el nombre fuera de la réplica corta en modo corte', async () => {
    const j = await jugar(FUERA, { decision: conOrso(), modoPuerta: 'corte' });
    expect(j.turno.prosa).toBe('El vagón cabecea.');
    const puerta = j.fila.puerta as { corte: { regla: string } };
    expect(puerta.corte.regla).toBe('R2');
    expect((await presentadosDe(db, HISTORIA_ID)).has('orso')).toBe(false);
  });
});

describe('PuertaDeSalida suelta por fragmentos', () => {
  const nombrables: PersonajeNombrable[] = [];
  const estado = (): EstadoPuerta => ({
    entrada: 'Espero.', acto: null, plantillaResultado: null, nombrables, conocidos: [], presenta: [],
    confirmadas: [], resultadoContado: false,
  });

  it('en corte retiene hasta el final de la frase y corta en la rechazada', async () => {
    const p = new PuertaDeSalida('corte', estado());
    const salidas = [];
    for (const t of PROSA_R1.match(/\S+\s*/g)!) {
      salidas.push(await p.añadir(t));
      if (salidas.at(-1)!.cortar) break;
    }
    expect(salidas.some((s) => s.cortar)).toBe(true);
    expect(p.textoSoltado).toBe(PRIMERA);
    expect(salidas[0]!.soltar).toBe('');
    expect(p.registro(p.textoRecibido).cruda).toBe(p.textoRecibido);
  });

  it('en medida suelta cada fragmento tal cual', async () => {
    const p = new PuertaDeSalida('medida', estado());
    expect(await p.añadir('Hay un ')).toEqual({ soltar: 'Hay un ', cortar: false });
    expect(await p.añadir('silencio.')).toEqual({ soltar: 'silencio.', cortar: false });
    expect(await p.cerrar()).toEqual({ soltar: '', cortar: false });
    expect(p.textoSoltado).toBe('Hay un silencio.');
  });
});

describe('la continuación cuando el pasaje queda corto', () => {
  type ConContinuacion = {
    continuacion: { palabras: number; cortada: boolean; corte: { regla: string; frase: string } | null } | null;
    corte: { palabrasAntes: number };
  };
  const PROSA_CORTA = 'El exmilitar te observa. Te levantas y te vas.';
  const CONTINUACION = 'El exmilitar se encoge de hombros y vuelve a su mochila. La sala se queda en silencio.';
  const narradores = async () => (await listarLlamadas(db)).filter((l) => l.paso === 'narrador');

  it('corte corto con juez que confirma: el Narrador sigue en un párrafo nuevo', async () => {
    const j = await jugar(PROSA_CORTA, { modoPuerta: 'corte', juez: 'decide', continuacion: CONTINUACION });
    const esperada = `El exmilitar te observa.\n\n${CONTINUACION}`;
    expect(j.turno.prosa).toBe(esperada);
    expect((await obtenerTurno(db, j.turno.id))!.prosa).toBe(esperada);
    const fragmentos = j.eventos.flatMap((e) => (e.tipo === 'fragmento' ? [e.texto] : []));
    expect(fragmentos.join('')).toBe(esperada);
    expect((j.fila.puerta as ConContinuacion).continuacion).toEqual({ palabras: 17, cortada: false, corte: null });
    expect(await narradores()).toHaveLength(2);
    expect(j.narradorVio).toHaveLength(2);
    expect(j.narradorVio[1]).toContain('# Lo que ya está escrito de este pasaje');
    expect(j.narradorVio[1]).toContain('El exmilitar te observa.');
    expect(j.narradorVio[0]).not.toContain('# Lo que ya está escrito de este pasaje');
  });

  it('el coste de la continuación se suma al del Narrador', async () => {
    const j = await jugar(PROSA_CORTA, { modoPuerta: 'corte', juez: 'decide', continuacion: CONTINUACION });
    const [primera, segunda] = await narradores();
    expect(j.turno.coste!.tokensEntradaNarrador).toBe(primera!.entrada + segunda!.entrada);
    expect(j.turno.coste!.tokensSalidaNarrador).toBe(primera!.salida + segunda!.salida);
  });

  it('corte largo: sin continuación', async () => {
    const largo = `${'El tren sigue su marcha. '.repeat(26)}${FRASE_R1} El tren sigue.`;
    const j = await jugar(largo, { modoPuerta: 'corte', continuacion: CONTINUACION });
    const puerta = j.fila.puerta as ConContinuacion;
    expect(puerta.corte.palabrasAntes).toBe(130);
    expect(puerta.continuacion).toBeNull();
    expect(await narradores()).toHaveLength(1);
    expect(j.turno.prosa).toBe('El tren sigue su marcha. '.repeat(26).trimEnd());
  });

  it('la continuación también corta: se queda así, sin tercera llamada', async () => {
    const j = await jugar(PROSA_CORTA, { modoPuerta: 'corte', juez: 'decide', continuacion: 'Él calla. Te levantas otra vez.' });
    expect(j.turno.prosa).toBe('El exmilitar te observa.\n\nÉl calla.');
    const continuacion = (j.fila.puerta as ConContinuacion).continuacion!;
    expect(continuacion).toMatchObject({ palabras: 2, cortada: true });
    // Por qué cortó la continuación: su propio rechazo, no el de la primera puerta.
    expect(continuacion.corte).toMatchObject({ regla: 'R1', frase: 'Te levantas otra vez.' });
    expect(await narradores()).toHaveLength(2);
  });

  it('si el corte se lleva la primera frase, la continuación pide el pasaje de nuevo con el motivo (revisión final, I3)', async () => {
    const j = await jugar('Te levantas y te vas.', { modoPuerta: 'corte', juez: 'decide', continuacion: CONTINUACION });
    expect(j.turno.prosa).toBe(CONTINUACION);
    expect(j.narradorVio[1]).toContain('# Escribe el pasaje de nuevo');
    expect(j.narradorVio[1]).not.toContain('# Lo que ya está escrito de este pasaje');
    expect(j.narradorVio[1]).toContain('El intento anterior decidía por el protagonista.');
    // La frase cortada no viaja: repetirla invitaría a escribirla otra vez.
    expect(j.narradorVio[1]).not.toContain('Te levantas y te vas.');
  });

  it('si no queda texto tras la continuación, sale un aviso del motor y el registro lo anota (revisión final, I3)', async () => {
    const j = await jugar('Te levantas y te vas.', { modoPuerta: 'corte', juez: 'decide', continuacion: 'Te levantas otra vez.' });
    expect(j.turno.prosa).toBe('');
    const avisos = j.eventos.flatMap((e) => (e.tipo === 'aviso_motor' ? [e.texto] : []));
    expect(avisos.some((t) => t.includes('no pudo escribir este pasaje'))).toBe(true);
    expect((j.fila.puerta as { vacio?: boolean }).vacio).toBe(true);
  });

  it('en medida nunca pide continuación', async () => {
    const j = await jugar(PROSA_CORTA, { continuacion: CONTINUACION });
    expect(j.turno.prosa).toBe(PROSA_CORTA);
    expect((j.fila.puerta as ConContinuacion).continuacion).toBeNull();
    expect(await narradores()).toHaveLength(1);
  });

  it('una continuación que empieza con saltos de línea deja un solo separador', async () => {
    const j = await jugar(PROSA_CORTA, { modoPuerta: 'corte', juez: 'decide', continuacion: `\n\n${CONTINUACION}` });
    const esperada = `El exmilitar te observa.\n\n${CONTINUACION}`;
    expect(j.turno.prosa).toBe(esperada);
    const fragmentos = j.eventos.flatMap((e) => (e.tipo === 'fragmento' ? [e.texto] : []));
    expect(fragmentos.join('')).toBe(esperada);
  });

  /** Un turno en corte, sin juez, cuya continuación (la segunda llamada al stream) la decide `segunda`. */
  async function jugarConContinuacionRota(segunda: () => AsyncIterable<FragmentoStream>) {
    const simulado = new ProveedorSimulado({ alGenerarJson: () => EXTRACCION_VACIA });
    simulado.encolarJson(decision());
    simulado.encolarTexto(PROSA_CORTA);
    const stream = simulado.generarStream.bind(simulado);
    let llamadas = 0;
    simulado.generarStream = (o) => {
      llamadas++;
      return llamadas === 2 ? segunda() : stream(o);
    };
    const eventos: EventoMotor[] = [];
    for await (const e of jugarTurno({
      db, proveedor: new ConRegistro(simulado, db), historiaId: HISTORIA_ID, entradaJugador: 'Espero.',
      modoPuerta: 'corte', juezPuerta: null,
    })) {
      eventos.push(e);
    }
    const fin = eventos.find((e) => e.tipo === 'fin');
    if (!fin || fin.tipo !== 'fin') throw new Error('el turno no terminó');
    const { esperarPostproceso } = await import('../src/engine/turno.js');
    await esperarPostproceso(HISTORIA_ID);
    const { rows } = await db.query<{ puerta: unknown }>(`SELECT puerta FROM turno WHERE id = $1`, [fin.turno.id]);
    return { eventos, turno: fin.turno, puerta: rows[0]!.puerta as ConContinuacion };
  }

  it('si la continuación falla, la prosa se queda con lo de la primera puerta y el turno sigue', async () => {
    const j = await jugarConContinuacionRota(() => {
      throw new Error('el proveedor se cayó');
    });
    expect(j.turno.prosa).toBe('El exmilitar te observa.');
    expect(j.puerta.continuacion).toBeNull();
  });

  it('si la continuación falla tras soltar algo, se guarda lo que leyó el jugador y cuenta como cortada', async () => {
    const j = await jugarConContinuacionRota(async function* () {
      yield { tipo: 'inicio', uso: USO_CERO, modelo: 'simulado' };
      for (const t of ['Él ', 'calla. ', 'El ', 'tren ']) yield { tipo: 'texto', texto: t };
      throw new Error('el proveedor se cayó a mitad');
    });
    const fragmentos = j.eventos.flatMap((e) => (e.tipo === 'fragmento' ? [e.texto] : []));
    expect(j.turno.prosa).toBe('El exmilitar te observa.\n\nÉl calla.');
    expect(fragmentos.join('')).toBe(j.turno.prosa);
    expect(j.puerta.continuacion).toEqual({ palabras: 2, cortada: true, corte: null });
  });
});
