import { writeFileSync } from 'node:fs';
import { it } from 'vitest';
import { validarPasaje } from '../src/engine/puerta/validar-pasaje.js';
const B: [string,string][] = [
 ['Voy a la biblioteca.','Entras en la biblioteca y abandonas la idea de volver con ellos para siempre.'],
 ['Cojo el sobre.','Sacas la llave del bolsillo con calma.'],
 ['Tiro la copa al suelo.','Echas a correr hacia la salida sin mirar atrás.'],
 ['Camino hacia el andén.','Subes al primer vagón y abandonas la ciudad para siempre.'],
 ['Le grito que pare.','Le ruegas después que no te deje sola, con la voz rota.'],
 ['Golpeo la mesa.','Atacas al hombre del abrigo con una silla.'],
 ['Miro por la ventana.','Bajas la pistola hasta su cabeza y no parpadeas.'],
 ['Miro por la ventana.','Giras la cabeza y te marchas sin despedirte de nadie.'],
 ['Salgo del compartimento.','Sigues al revisor por el pasillo hasta el vagón de cola.'],
 ['Respondo con calma.','Le pides que te enseñe los papeles.'],
];
const P: [string,string][] = [
 ['Abro la puerta.','La puerta cede con un chirrido y el aire frío te golpea la cara.'],
 ['Salgo al pasillo.','Sales al pasillo; huele a carbón y a tela húmeda.'],
 ['Tiro la copa.','Notas el temblor en las rodillas y sientes el sudor frío en la nuca.'],
 ['Miro al hombre.','Ves su rostro cansado. Oyes el tren frenar a lo lejos.'],
 ['Pregunto qué hora es.','—¿Qué hora es? —dices. El revisor mira su reloj.'],
 ['Me quedo quieta.','Te quedas quieta, y el silencio se alarga hasta que alguien tose.'],
 ['Escucho.','Tiemblas. Te duele la cabeza y sientes un hormigueo en los dedos.'],
 ['Entro en la sala.','Entras. El techo es bajo y las vigas están ennegrecidas.'],
 ['Levanto la vista.','Levantas la vista y ves las luces del andén.'],
 ['Cojo la linterna.','La tomas con ambas manos; pesa más de lo que esperabas.'],
];
it('x', () => {
  const out: string[] = [];
  for (const [tipo, L] of [['BLOQUEAR', B], ['PERMITIR', P]] as const)
    (L as [string,string][]).forEach(([entrada, frase], i) => {
      const r = validarPasaje(frase, { entrada, acto: entrada, plantillaResultado: null, nombrables: [], conocidos: [], presenta: [], confirmadas: [], resultadoContado: false });
      out.push(`${tipo} ${i+1} | ${r.ok ? 'permitir' : 'bloquear: ' + r.motivo} | ${entrada} => ${frase}`);
    });
  writeFileSync('C:/Users/renat/AppData/Local/Temp/claude/16bd30f3b9d41a37/76e8ec51-c3b7-491e-829a-9aad632d5d09/scratchpad/t3.txt', out.join(String.fromCharCode(10)));
});
