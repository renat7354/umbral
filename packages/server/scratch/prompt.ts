/** Comprueba que el salto del jugador llega al prompt del Director. Descartable. */
import { crearDbDePrueba } from '../src/db/client.js';
import { migrar } from '../src/db/migrate.js';
import { guardarMundo } from '../src/db/repos/mundo.js';
import { guardarPersonaje } from '../src/db/repos/personaje.js';
import { crearHistoria } from '../src/db/repos/historia.js';
import { abrirHistoria } from '../src/engine/turno.js';
import { montarEntradaDirector } from '../src/engine/precarga.js';
import { mensajeVolatilDirector } from '../src/engine/prompts/director.js';
import { mundoDePrueba, personajeDePrueba, historiaDePrueba, MUNDO_ID, HISTORIA_ID } from '../tests/ayuda.js';

const db = await crearDbDePrueba();
await migrar(db);
await guardarMundo(db, mundoDePrueba());
await guardarPersonaje(db, personajeDePrueba('kaede', 'Kaede'));
await crearHistoria(db, historiaDePrueba());
await abrirHistoria(db, HISTORIA_ID, 'Arranca.', { lugar: 'vagón 3', proposito: 'X', condicionSalida: 'Y' });

const { entrada } = await montarEntradaDirector(db, {
  historiaId: HISTORIA_ID,
  entradaJugador: '',
  saltoPedido: { hasta: 'dia_siguiente', etiqueta: 'a la mañana siguiente' },
});

console.log('saltoPedido en la entrada:', JSON.stringify(entrada.saltoPedido));
const msg = mensajeVolatilDirector(entrada);
const i = msg.indexOf('El jugador ha pedido saltar');
console.log(i >= 0 ? '\nEN EL PROMPT:\n' + msg.slice(i - 2, i + 320) : '\nNO APARECE EN EL PROMPT');
void MUNDO_ID;
