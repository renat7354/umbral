import { describe, expect, it } from 'vitest';
import { crearJuez, JuezEsquema, type CasoJuez } from '../src/engine/puerta/juez.js';
import { SISTEMA_JUEZ_PUERTA, mensajeJuezPuerta } from '../src/engine/prompts/juez-puerta.js';
import { ProveedorSimulado } from '../src/llm/simulado.js';
import { PASOS_LLAMADA, type ProveedorModelo } from '../src/llm/provider.js';

const CASO: CasoJuez = {
  entrada: 'Le pregunto al exmilitar qué esconde en la mochila.',
  acto: null,
  frase: '—Entonces me voy —dices, y te levantas.',
  contexto: 'El exmilitar te mira.\n\n—Nada que te importe —dice.',
  motivo: 'decide por el protagonista: «levantas»',
};

describe('el juez de la puerta', () => {
  it('pide el modelo rápido, con el paso puerta, y devuelve el veredicto', async () => {
    let vistas: any = null;
    const p = new ProveedorSimulado({ alJuzgarPuerta: (o) => { vistas = o; return { razon: 'se levanta sin que lo pidiera', veredicto: 'decide' }; } });
    expect(await crearJuez(p, { paso: 'puerta', historiaId: 'h', turnoId: 't' })(CASO)).toBe('decide');
    expect(vistas.modelo).toBe('rapido');
    expect(vistas.etiqueta.paso).toBe('puerta');
    expect(vistas.usuario).toContain(CASO.entrada);
    expect(vistas.usuario).toContain(CASO.frase);
    expect(vistas.usuario).toContain('Nada que te importe');
  });

  it('«ejecuta» absuelve', async () => {
    const p = new ProveedorSimulado({ alJuzgarPuerta: () => ({ razon: 'es lo que pidió', veredicto: 'ejecuta' }) });
    expect(await crearJuez(p, { paso: 'puerta' })(CASO)).toBe('ejecuta');
  });

  it('si el modelo falla, devuelve null y no lanza', async () => {
    const roto = { nombre: 'roto', esReal: true, generarJson: async () => { throw new Error('caído'); }, generarStream: async function* () {} } as unknown as ProveedorModelo;
    expect(await crearJuez(roto, { paso: 'puerta' })(CASO)).toBeNull();
  });

  it('si el modelo no responde a tiempo, devuelve null: la frase no se queda retenida (revisión final, I1)', async () => {
    const colgado = { nombre: 'colgado', esReal: true, generarJson: () => new Promise(() => {}), generarStream: async function* () {} } as unknown as ProveedorModelo;
    expect(await crearJuez(colgado, { paso: 'puerta' }, 20)(CASO)).toBeNull();
  });

  it('el esquema pide la razón y el veredicto, los dos obligatorios', () => {
    expect(JuezEsquema.safeParse({ veredicto: 'decide' }).success).toBe(false);
    expect(JuezEsquema.safeParse({ razon: 'x', veredicto: 'otro' }).success).toBe(false);
  });

  it('el prompt lleva la regla de las negaciones y la de ejecutar lo pedido', () => {
    const t = SISTEMA_JUEZ_PUERTA.replace(/\s+/g, ' ');
    expect(t).toContain('Una negación («no contestas», «no te mueves») solo es decidir');
    expect(t).toContain('si contradice lo que escribió el jugador');
    expect(t).toContain('o si responde por él a una pregunta directa');
    expect(t).toContain('aunque use otro verbo');
    expect(mensajeJuezPuerta({ ...CASO, acto: 'le echo arena' })).toContain('le echo arena');
  });

  it('puerta es un paso de llamada', () => {
    expect(PASOS_LLAMADA).toContain('puerta');
  });
});
