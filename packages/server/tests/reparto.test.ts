import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { JUGADOR } from '@umbral/shared';
import type { Db } from '../src/db/client.js';
import { listarLlamadas } from '../src/db/repos/llamada.js';
import {
  elegirExistente,
  repartir,
  resolverEleccion,
  romanceEnPapel,
  validarPersonajeNuevo,
  type ContextoReparto,
  type PersonajeNuevoPropuesto,
} from '../src/engine/reparto.js';
import { INSTRUCCIONES_REPARTO, mensajeReparto } from '../src/engine/prompts/reparto.js';
import type { PersonajeNombrable } from '../src/engine/nombres.js';
import { ConRegistro } from '../src/llm/con-registro.js';
import { ProveedorSimulado } from '../src/llm/simulado.js';
import type { ProveedorModelo } from '../src/llm/provider.js';
import { sembrar } from './ayuda.js';

const nombrable = (extra: Partial<PersonajeNombrable> & { id: string; nombre: string }): PersonajeNombrable => ({
  alias: [],
  epiteto: `el de ${extra.id}`,
  nombreEsPalabra: false,
  conocidoDesdeElInicio: false,
  ...extra,
});

const NOMBRABLES: PersonajeNombrable[] = [
  nombrable({ id: 'gorm', nombre: 'Gorm Halvard', epiteto: 'el guardia del portón' }),
  nombrable({ id: 'luz', nombre: 'Luz Marín', alias: ['Lucecita'], epiteto: 'la boticaria' }),
];

function nuevo(extra: Partial<PersonajeNuevoPropuesto> = {}): PersonajeNuevoPropuesto {
  return {
    nombre: 'Ilse Varga',
    epiteto: 'la mujer del abrigo remendado',
    edad: 34,
    papel: 'una mensajera del puerto',
    resena: 'Mensajera del puerto, de paso rápido y mirada desconfiada.',
    expediente: 'Lleva cartas que no son suyas y vende lo que lee.',
    rasgos: ['desconfianza', 'astucia'],
    anclaVisual: 'abrigo gris remendado, pelo corto',
    afiliacion: 'el gremio de mensajeros',
    ...extra,
  };
}

const ctx = (extra: Partial<Parameters<typeof validarPersonajeNuevo>[1]> = {}) => ({
  nombrables: NOMBRABLES,
  epitetos: ['el guardia del portón', 'la boticaria', 'el forastero de la capa roja'],
  mundoId: 'mundo-prueba',
  textoComun: '',
  ...extra,
});

describe('validarPersonajeNuevo', () => {
  it('uno válido pasa, despierto, con las fijos del motor', () => {
    const { personaje, descartes } = validarPersonajeNuevo(nuevo(), ctx());
    expect(descartes).toEqual([]);
    expect(personaje).not.toBeNull();
    expect(personaje!.nombre).toBe('Ilse Varga');
    expect(personaje!.situacion).toBe('despierto');
    expect(personaje!.mundoId).toBe('mundo-prueba');
    expect(personaje!.expediente).toBe('Lleva cartas que no son suyas y vende lo que lee.');
    expect(personaje!.fijos).toMatchObject({
      edad: 34,
      menor: false,
      epiteto: 'la mujer del abrigo remendado',
      alias: [],
      parentescos: [],
      sinParentesco: [],
      conocidoDesdeElInicio: false,
      nombreEsPalabra: false,
    });
    expect(personaje!.rasgos.map((r) => r.nombre)).toEqual(['desconfianza', 'astucia']);
  });

  it('el id es pp- y ocho hexadecimales, sin el nombre', () => {
    const { personaje } = validarPersonajeNuevo(nuevo(), ctx());
    expect(personaje!.id).toMatch(/^pp-[0-9a-f]{8}$/);
    expect(personaje!.id).not.toMatch(/ilse|varga/i);
  });

  it('si el id choca con uno existente, genera otro', () => {
    const salidas = ['aaaaaaaa', 'aaaaaaaa', 'bbbbbbbb'];
    const nombrables = [...NOMBRABLES, nombrable({ id: 'pp-aaaaaaaa', nombre: 'Otro Nuevo' })];
    const { personaje } = validarPersonajeNuevo(nuevo(), ctx({ nombrables, hex: () => salidas.shift()! }));
    expect(personaje!.id).toBe('pp-bbbbbbbb');
  });

  it('un nombre vacío se descarta', () => {
    const r = validarPersonajeNuevo(nuevo({ nombre: '  ' }), ctx());
    expect(r.personaje).toBeNull();
    expect(r.descartes[0]).toMatch(/nombre/i);
  });

  it('un nombre repetido, o que comparte una forma con otro, se descarta', () => {
    for (const nombre of ['Gorm Halvard', 'Gorm', 'Pedro Halvard', 'Lucecita', 'luz marin']) {
      const r = validarPersonajeNuevo(nuevo({ nombre }), ctx());
      expect(r.personaje, nombre).toBeNull();
      expect(r.descartes[0]).toMatch(/nombre/i);
    }
  });

  it('un nombre que también es palabra común se descarta (I1)', () => {
    // De la lista corta: nombres que son palabras.
    for (const nombre of ['Clara Ruiz', 'Luz', 'Rosa Ferrer', 'Mar Ibáñez']) {
      const r = validarPersonajeNuevo(nuevo({ nombre }), ctx({ nombrables: [] }));
      expect(r.personaje, nombre).toBeNull();
      expect(r.descartes[0], nombre).toMatch(/palabra común/);
    }
    // Una palabra que el texto del mundo usa en minúscula.
    const conTexto = ctx({ textoComun: 'Cuando la marea sube, el puerto calla. Varga es un apellido del norte.' });
    expect(validarPersonajeNuevo(nuevo({ nombre: 'Marea Ruiz' }), conTexto).personaje).toBeNull();
    // Con mayúscula no es palabra común: «Varga» pasa.
    expect(validarPersonajeNuevo(nuevo(), conTexto).personaje).not.toBeNull();
  });

  it('las instrucciones piden un nombre que no sea una palabra corriente', () => {
    expect(INSTRUCCIONES_REPARTO).toContain('que no sea una palabra corriente');
  });

  it('un epíteto vacío o repetido se descarta', () => {
    for (const epiteto of ['', 'La boticaria', 'el forastero de la capa roja']) {
      const r = validarPersonajeNuevo(nuevo({ epiteto }), ctx());
      expect(r.personaje, epiteto).toBeNull();
      expect(r.descartes[0]).toMatch(/epíteto/i);
    }
  });

  it('un epíteto que contiene el nombre se descarta', () => {
    for (const epiteto of ['la mensajera Ilse', 'la señora Varga del puerto']) {
      const r = validarPersonajeNuevo(nuevo({ epiteto }), ctx());
      expect(r.personaje, epiteto).toBeNull();
      expect(r.descartes[0]).toMatch(/epíteto/i);
    }
  });

  it('la edad null da menor; menos de dieciocho, menor; dieciocho, mayor', () => {
    expect(validarPersonajeNuevo(nuevo({ edad: null }), ctx()).personaje!.fijos).toMatchObject({ edad: null, menor: true });
    expect(validarPersonajeNuevo(nuevo({ edad: 17 }), ctx()).personaje!.fijos.menor).toBe(true);
    expect(validarPersonajeNuevo(nuevo({ edad: 18 }), ctx()).personaje!.fijos.menor).toBe(false);
  });

  it('una edad imposible cuenta como desconocida: menor', () => {
    for (const edad of [-3, 500, 12.5]) {
      expect(validarPersonajeNuevo(nuevo({ edad }), ctx()).personaje!.fijos, String(edad)).toMatchObject({ edad: null, menor: true });
    }
  });

  it('en U.A., un estudiante es menor aunque el modelo diga dieciocho', () => {
    const r = validarPersonajeNuevo(
      nuevo({ edad: 19, papel: 'un estudiante de otra clase', resena: 'Un alumno de la clase B, callado.' }),
      ctx({ mundoId: 'ua-el-asiento-vacio' }),
    );
    expect(r.personaje!.fijos.menor).toBe(true);
  });

  it('una reseña con cifras no descarta al personaje; un rasgo con cifras se cae', () => {
    const r = validarPersonajeNuevo(nuevo({ resena: 'Mensajera de unos 40 años.' }), ctx());
    expect(r.personaje).not.toBeNull();
    expect(r.personaje!.resena).toBe('Mensajera de unos 40 años.');

    const s = validarPersonajeNuevo(nuevo({ rasgos: ['astucia', 'fuerza 8', ''] }), ctx());
    expect(s.personaje!.rasgos.map((x) => x.nombre)).toEqual(['astucia']);
    expect(s.descartes).toHaveLength(1);
  });

  it('en U.A., la afiliación «clase 1-A» con edad dieciocho da menor', () => {
    const r = validarPersonajeNuevo(
      nuevo({ edad: 18, papel: 'una chica callada', resena: 'Lleva el uniforme del instituto.', afiliacion: 'clase 1-A' }),
      ctx({ mundoId: 'ua-el-asiento-vacio' }),
    );
    expect(r.personaje!.fijos.menor).toBe(true);
  });

  it('en U.A., el expediente que dice «compañero de clase» o «curso» da menor', () => {
    for (const expediente of ['Es compañero de clase del protagonista.', 'Repite curso y lo esconde.', 'Va a la 1-B.']) {
      const r = validarPersonajeNuevo(
        nuevo({ edad: 18, papel: 'un chico serio', resena: 'Siempre llega tarde.', afiliacion: 'nadie', expediente }),
        ctx({ mundoId: 'ua-el-asiento-vacio' }),
      );
      expect(r.personaje!.fijos.menor, expediente).toBe(true);
    }
  });

  it('fuera de U.A., «clase» no cambia la edad', () => {
    const r = validarPersonajeNuevo(nuevo({ edad: 30, afiliacion: 'clase alta' }), ctx());
    expect(r.personaje!.fijos.menor).toBe(false);
  });

  it('un menor con un papel romántico se descarta entero', () => {
    const r = validarPersonajeNuevo(
      nuevo({ nombre: 'Aiko Mori', epiteto: 'la chica del lazo rojo', edad: null, papel: 'la novia de Kaito' }),
      ctx({ mundoId: 'ua-el-asiento-vacio' }),
    );
    expect(r.personaje).toBeNull();
    expect(r.descartes[0]).toMatch(/menor/);
  });

  it('la red de un menor mira también los rasgos y el ancla visual (M4)', () => {
    const r = validarPersonajeNuevo(nuevo({ edad: 16, rasgos: ['timidez', 'romántica'] }), ctx());
    expect(r.personaje).toBeNull();
    expect(r.descartes[0]).toMatch(/menor/);
    const s = validarPersonajeNuevo(nuevo({ edad: null, anclaVisual: 'un beso pintado en la mejilla' }), ctx());
    expect(s.personaje).toBeNull();
  });

  it('la lista de papeles: un nuevo menor con el rasgo «seductora» se descarta', () => {
    const r = validarPersonajeNuevo(nuevo({ edad: 15, rasgos: ['seductora'] }), ctx());
    expect(r.personaje).toBeNull();
    expect(r.descartes[0]).toMatch(/menor.*seductora/);
  });

  it('la lista de papeles: «un pretendiente» con un protagonista menor no se reparte, sin marca', () => {
    const r = resolverEleccion({ existenteId: null, nuevo: nuevo(), motivo: '', papelRomantico: false }, ELENCO, ctx(), {
      papel: 'un pretendiente para el protagonista',
      menores: new Set([JUGADOR]),
    });
    expect(r.personaje).toBeNull();
    expect(r.descartes.join(' ')).toMatch(/pretendiente.*protagonista es menor/);
  });

  it('la lista de papeles reconoce amor, esposos, enamorarse, «le gusta», citas y compañía', () => {
    for (const t of [
      'el primer amor del protagonista',
      'la esposa de Kaito',
      'alguien de quien se enamora',
      'la chica que le gusta',
      'una cita para el baile',
      'una cita romántica en la azotea',
      'su prometida desde niños',
      'alguien que le atraiga',
      'el marido de Luz',
      'las novias del capitán',
    ]) {
      expect(romanceEnPapel(t), t).not.toBeNull();
    }
  });

  it('la lista de papeles no caza «ha prometido» ni «atrae la atención»', () => {
    expect(romanceEnPapel('ha prometido vengar a su hermano')).toBeNull();
    expect(romanceEnPapel('atrae la atención de todos')).toBeNull();
    expect(romanceEnPapel('la cita del médico')).toBeNull();
  });

  it('un papel romántico que nombra al epíteto de un menor se rechaza, fuera de U.A. también', () => {
    const nombrables = [...NOMBRABLES, nombrable({ id: 'kaito', nombre: 'Kaito Sato', epiteto: 'la chica del pupitre' })];
    const r = resolverEleccion(
      { existenteId: null, nuevo: nuevo(), motivo: '', papelRomantico: false },
      ELENCO,
      ctx({ nombrables }),
      { papel: 'el pretendiente de la chica del pupitre', menores: new Set(['kaito']) },
    );
    expect(r.personaje).toBeNull();
    expect(r.descartes.join(' ')).toMatch(/nombra a un menor/);
  });

  it('con el protagonista menor, un adulto nuevo con el rasgo «seductora» se descarta', () => {
    const r = resolverEleccion(
      { existenteId: null, nuevo: nuevo({ rasgos: ['seductora'] }), motivo: '', papelRomantico: false },
      ELENCO,
      ctx(),
      { papel: 'una vecina del barrio', menores: new Set([JUGADOR]) },
    );
    expect(r.personaje).toBeNull();
    expect(r.descartes.join(' ')).toMatch(/seductora.*protagonista es menor/);
  });

  it('un adulto con un papel romántico pasa', () => {
    expect(validarPersonajeNuevo(nuevo({ papel: 'la antigua amante del capitán' }), ctx()).personaje).not.toBeNull();
  });

  it('si el id choca siempre, lanza un error claro', () => {
    const nombrables = [...NOMBRABLES, nombrable({ id: 'pp-aaaaaaaa', nombre: 'Otro Nuevo' })];
    expect(() => validarPersonajeNuevo(nuevo(), ctx({ nombrables, hex: () => 'aaaaaaaa' }))).toThrow(/id/);
  });

  it('sin reseña o sin expediente se descarta', () => {
    expect(validarPersonajeNuevo(nuevo({ resena: '' }), ctx()).personaje).toBeNull();
    expect(validarPersonajeNuevo(nuevo({ expediente: ' ' }), ctx()).personaje).toBeNull();
  });
});

const ELENCO: ContextoReparto['elenco'] = [
  { id: 'gorm', nombre: 'Gorm Halvard', resena: 'Guardia.', situacion: 'despierto', enEscena: true },
  { id: 'luz', nombre: 'Luz Marín', resena: 'Boticaria.', situacion: 'dormido', enEscena: false },
  { id: 'sero', nombre: 'Sero', resena: 'Muerto en el puente.', situacion: 'retirado', enEscena: false },
];

describe('elegirExistente', () => {
  it('acepta a alguien del elenco que no está en escena', () => {
    expect(elegirExistente('luz', ELENCO)).toBe('luz');
  });

  it('descarta a quien está en escena, a un retirado, a un desconocido y null', () => {
    expect(elegirExistente('gorm', ELENCO)).toBeNull();
    expect(elegirExistente('sero', ELENCO)).toBeNull();
    expect(elegirExistente('nadie', ELENCO)).toBeNull();
    expect(elegirExistente(null, ELENCO)).toBeNull();
  });
});

describe('resolverEleccion', () => {
  const guardia = { papel: 'una mensajera del puerto', menores: new Set<string>() };

  it('un existenteId válido gana y se ignora el nuevo', () => {
    const r = resolverEleccion({ existenteId: 'luz', nuevo: nuevo(), motivo: '', papelRomantico: false }, ELENCO, ctx(), guardia);
    expect(r.existenteId).toBe('luz');
    expect(r.personaje).toBeNull();
  });

  it('en U.A., un estudiante del elenco con el papel «el novio de Kaito» se descarta y se intenta el nuevo', () => {
    const elenco: ContextoReparto['elenco'] = [
      { id: 'ren', nombre: 'Ren Aoki', resena: 'Alumno de la clase 1-A.', situacion: 'dormido', enEscena: false },
    ];
    const ua = ctx({ mundoId: 'ua-el-asiento-vacio' });
    const papel = 'el novio de Kaito';
    const r = resolverEleccion({ existenteId: 'ren', nuevo: null, motivo: '', papelRomantico: false }, elenco, ua, {
      papel,
      menores: new Set(['ren']),
    });
    expect(r.existenteId).toBeNull();
    expect(r.personaje).toBeNull();
    expect(r.descartes[0]).toMatch(/ren.*menor/);

    // Kaito es alumno, menor: ni siquiera un adulto de reserva se lleva ese papel.
    const conKaito = ctx({
      mundoId: 'ua-el-asiento-vacio',
      nombrables: [...NOMBRABLES, nombrable({ id: 'kaito', nombre: 'Kaito Sato' })],
    });
    const s = resolverEleccion(
      { existenteId: 'ren', nuevo: nuevo({ papel: 'el vecino del barrio' }), motivo: '', papelRomantico: false },
      elenco,
      conKaito,
      { papel, menores: new Set(['ren', 'kaito']) },
    );
    expect(s.existenteId).toBeNull();
    expect(s.personaje).toBeNull();
    expect(s.descartes.join(' ')).toMatch(/nombra a un menor/);
  });

  describe('un papel romántico hacia un menor no se reparte a nadie (C2)', () => {
    const conKaito = ctx({ nombrables: [...NOMBRABLES, nombrable({ id: 'kaito', nombre: 'Kaito Sato' })] });
    const elenco: ContextoReparto['elenco'] = [
      { id: 'luz', nombre: 'Luz Marín', resena: 'Boticaria.', situacion: 'dormido', enEscena: false },
    ];

    it('con el protagonista menor, ni un adulto nuevo ni uno del elenco', () => {
      // Por la red («novia»).
      const guardia = { papel: 'la novia del protagonista', menores: new Set([JUGADOR]) };
      const r = resolverEleccion({ existenteId: null, nuevo: nuevo(), motivo: '', papelRomantico: false }, elenco, ctx(), guardia);
      expect(r.personaje).toBeNull();
      expect(r.descartes.join(' ')).toMatch(/protagonista es menor/);
      const s = resolverEleccion({ existenteId: 'luz', nuevo: null, motivo: '', papelRomantico: false }, elenco, ctx(), guardia);
      expect(s.existenteId).toBeNull();
      // Por la marca, con un papel que la red no ve.
      const t = resolverEleccion({ existenteId: 'luz', nuevo: nuevo(), motivo: '', papelRomantico: true }, elenco, ctx(), {
        papel: 'un pretendiente para el protagonista',
        menores: new Set([JUGADOR]),
      });
      expect(t).toMatchObject({ existenteId: null, personaje: null });
    });

    it('con la marca papelRomantico y un papel que nombra a un menor, tampoco', () => {
      const r = resolverEleccion(
        { existenteId: 'luz', nuevo: nuevo(), motivo: '', papelRomantico: true },
        elenco,
        conKaito,
        { papel: 'alguien que se fije en Kaito', menores: new Set(['kaito']) },
      );
      expect(r).toMatchObject({ existenteId: null, personaje: null });
      expect(r.descartes.join(' ')).toMatch(/nombra a un menor/);
    });

    it('un nuevo adulto cuyo propio papel es romántico hacia un menor se descarta', () => {
      const r = resolverEleccion(
        { existenteId: null, nuevo: nuevo({ papel: 'el novio de Kaito' }), motivo: '', papelRomantico: false },
        elenco,
        conKaito,
        { papel: 'un vecino del barrio', menores: new Set(['kaito']) },
      );
      expect(r.personaje).toBeNull();
      expect(r.descartes.join(' ')).toMatch(/nombra a un menor/);
    });

    it('un papel romántico hacia un adulto, con un protagonista adulto, sí se reparte', () => {
      const r = resolverEleccion(
        { existenteId: null, nuevo: nuevo(), motivo: '', papelRomantico: true },
        elenco,
        conKaito,
        { papel: 'la antigua amante de Luz', menores: new Set(['kaito']) },
      );
      expect(r.personaje!.nombre).toBe('Ilse Varga');
    });
  });

  it('un mayor del elenco con un papel romántico sí se elige; un menor con un papel no romántico, también', () => {
    expect(
      resolverEleccion({ existenteId: 'luz', nuevo: null, motivo: '', papelRomantico: false }, ELENCO, ctx(), { papel: 'la novia del capitán', menores: new Set() })
        .existenteId,
    ).toBe('luz');
    expect(
      resolverEleccion({ existenteId: 'luz', nuevo: null, motivo: '', papelRomantico: false }, ELENCO, ctx(), { papel: 'una testigo', menores: new Set(['luz']) })
        .existenteId,
    ).toBe('luz');
  });

  it('un nuevo sin edad no se lleva el papel romántico que pidió el Director, aunque el suyo sea neutro', () => {
    const r = resolverEleccion(
      { existenteId: null, nuevo: nuevo({ edad: null, papel: 'una chica del barrio' }), motivo: '', papelRomantico: false },
      ELENCO,
      ctx(),
      { papel: 'la novia de Kaito', menores: new Set() },
    );
    expect(r.personaje).toBeNull();
    expect(r.descartes.join(' ')).toMatch(/menor/);
  });

  it('con la marca papelRomantico, el elegido tiene que ser mayor de edad seguro', () => {
    const papel = 'alguien que le haga compañía';
    // Un nuevo sin edad se descarta.
    const r = resolverEleccion(
      { existenteId: null, nuevo: nuevo({ edad: null }), motivo: '', papelRomantico: true },
      ELENCO,
      ctx(),
      { papel, menores: new Set() },
    );
    expect(r.personaje).toBeNull();
    expect(r.descartes.join(' ')).toMatch(/menor/);
    // Un existente menor se descarta.
    const s = resolverEleccion({ existenteId: 'luz', nuevo: null, motivo: '', papelRomantico: true }, ELENCO, ctx(), {
      papel,
      menores: new Set(['luz']),
    });
    expect(s.existenteId).toBeNull();
    // Un adulto, nuevo o del elenco, pasa.
    expect(
      resolverEleccion({ existenteId: null, nuevo: nuevo(), motivo: '', papelRomantico: true }, ELENCO, ctx(), { papel, menores: new Set() })
        .personaje,
    ).not.toBeNull();
    expect(
      resolverEleccion({ existenteId: 'luz', nuevo: null, motivo: '', papelRomantico: true }, ELENCO, ctx(), { papel, menores: new Set() })
        .existenteId,
    ).toBe('luz');
  });

  it('con un existenteId que no vale, se valida el nuevo', () => {
    const r = resolverEleccion({ existenteId: 'gorm', nuevo: nuevo(), motivo: '', papelRomantico: false }, ELENCO, ctx(), guardia);
    expect(r.existenteId).toBeNull();
    expect(r.personaje!.nombre).toBe('Ilse Varga');
    expect(r.descartes[0]).toMatch(/gorm/);
  });

  it('si no queda ninguno, los dos null', () => {
    const r = resolverEleccion({ existenteId: 'sero', nuevo: nuevo({ nombre: 'Gorm' }), motivo: '', papelRomantico: false }, ELENCO, ctx(), guardia);
    expect(r.existenteId).toBeNull();
    expect(r.personaje).toBeNull();
    expect(resolverEleccion({ existenteId: null, nuevo: null, motivo: '', papelRomantico: false }, ELENCO, ctx(), guardia)).toMatchObject({
      existenteId: null,
      personaje: null,
    });
  });
});

const CONTEXTO: ContextoReparto = {
  mundo: { nombre: 'Mundo de prueba', premisa: 'Una ciudad portuaria.', biblia: 'BIBLIA-SECRETA del puerto.', tono: 'sobrio' },
  papel: 'una mensajera del puerto',
  motivo: 'escena',
  escena: { titulo: 'El muelle', lugar: 'el muelle viejo', proposito: 'llega una carta' },
  elenco: ELENCO,
  menoresDelMundo: 'Un personaje sin edad cuenta como menor.',
  epitetosOcupados: ['el guardia del portón', 'la boticaria'],
};

describe('repartir', () => {
  let errores: ReturnType<typeof vi.spyOn>;
  beforeEach(() => {
    errores = vi.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => errores.mockRestore());

  it('con un proveedor que lanza, devuelve null y registra el error', async () => {
    const proveedor = {
      nombre: 'roto', esReal: true,
      generarJson: async () => { throw new Error('caído'); },
      generarStream: () => (async function* () {})(),
    } as unknown as ProveedorModelo;
    const r = await repartir(proveedor, CONTEXTO, { paso: 'reparto' });
    expect(r.eleccion).toBeNull();
    expect(errores).toHaveBeenCalled();
  });

  it('devuelve la elección que propone el modelo', async () => {
    const eleccion = { existenteId: null, nuevo: nuevo(), motivo: 'nadie del elenco encaja', papelRomantico: false };
    const proveedor = new ProveedorSimulado({ alRepartir: () => ({ eleccion }) });
    expect((await repartir(proveedor, CONTEXTO, { paso: 'reparto' })).eleccion).toEqual(eleccion);
  });

  it('por defecto el simulado no elige a nadie', async () => {
    const r = await repartir(new ProveedorSimulado({}), CONTEXTO, { paso: 'reparto' });
    expect(r.eleccion).toEqual({ existenteId: null, nuevo: null, motivo: '', papelRomantico: false });
  });

  it('el mensaje lleva la biblia, el papel y el elenco, pero no a los retirados como candidatos', () => {
    const m = mensajeReparto(CONTEXTO);
    expect(m).toContain('BIBLIA-SECRETA');
    expect(m).toContain('una mensajera del puerto');
    expect(m).toContain('[luz]');
    expect(m).not.toContain('[sero]');
    expect(m).not.toContain('[gorm]');
    // Los nombres de todos, para no repetirlos.
    expect(m).toContain('Sero');
    expect(m).toContain('Gorm Halvard');
    expect(m).toContain('Un personaje sin edad cuenta como menor.');
  });

  it('el mensaje lleva los epítetos ocupados y las instrucciones piden otro distinto', () => {
    const m = mensajeReparto(CONTEXTO);
    expect(m).toContain('# Epítetos ocupados');
    expect(m).toContain('- el guardia del portón');
    expect(m).toContain('- la boticaria');
    expect(INSTRUCCIONES_REPARTO).toContain('distinto de todos los de la lista');
  });

  it('las instrucciones piden marcar papelRomantico si el papel implica romance, cortejo o deseo', () => {
    expect(INSTRUCCIONES_REPARTO).toContain('**papelRomantico:**');
    expect(INSTRUCCIONES_REPARTO).toMatch(/romance,\s+cortejo o deseo/);
  });
});

describe('el paso reparto', () => {
  let db: Db;
  beforeEach(async () => {
    ({ db } = await sembrar());
  });
  afterEach(async () => {
    await db.cerrar();
  });

  it('queda en llamada_modelo', async () => {
    const proveedor = new ConRegistro(new ProveedorSimulado({}), db);
    await repartir(proveedor, CONTEXTO, { paso: 'reparto', historiaId: 'h', turnoId: 't' });
    const filas = await listarLlamadas(db);
    expect(filas.map((f) => [f.paso, f.ok, f.historiaId, f.turnoId])).toEqual([['reparto', true, 'h', 't']]);
  });
});
