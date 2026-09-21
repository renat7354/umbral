/** Juega una partida contra el servidor vivo y cuenta lo que pasa. Descartable. */
const BASE = 'http://localhost:8787';
const CLAVE = process.env.CLAVE_ACCESO ?? 'umbral';

let cookie = '';
async function pedir(ruta: string, opciones: RequestInit = {}) {
  const r = await fetch(BASE + ruta, {
    ...opciones,
    headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}), ...(opciones.headers ?? {}) },
  });
  const set = r.headers.get('set-cookie');
  if (set) cookie = set.split(';')[0]!;
  return r;
}

await pedir('/api/entrar', { method: 'POST', body: JSON.stringify({ clave: CLAVE }) });

const mundoId = process.argv[2] ?? 'ua-el-asiento-vacio';
const crear = await pedir('/api/historias', {
  method: 'POST',
  body: JSON.stringify({
    mundoId,
    nombreJugador: 'Nao Kirisawa',
    descripcionJugador:
      'Traslado de segundo trimestre. Tu quirk, Contrapeso, aligera lo que tocas y te carga a ti el peso que quitas. Tu expediente tiene tres meses en blanco que nadie te ha preguntado.',
  }),
});
const { id } = (await crear.json()) as { id: string };
console.log('historia', id, '\n');

const acciones = process.argv.slice(3);

for (const [i, accion] of acciones.entries()) {
  const t = Date.now();
  const cuerpo = accion.startsWith('@') ? { salto: accion.slice(1) } : { entradaJugador: accion };
  const r = await pedir(`/api/historias/${id}/turnos`, { method: 'POST', body: JSON.stringify(cuerpo) });

  // Consumir el SSE entero: el evento 'listo' va detras del post-proceso.
  const texto = await r.text();
  const eventos = texto.split('\n\n').filter((b) => b.startsWith('data: ')).map((b) => JSON.parse(b.slice(6)));
  const prosa = eventos.filter((e) => e.tipo === 'fragmento').map((e) => e.texto).join('');
  const err = eventos.find((e) => e.tipo === 'error');

  const c = await (await pedir(`/api/historias/${id}`)).json() as any;
  const ultimo = c.rama[c.rama.length - 1];
  const d = ultimo.decisionDirector;
  const escena = c.escenas.find((e: any) => e.id === ultimo.escenaId);

  console.log(`--- turno ${i + 1} (${((Date.now() - t) / 1000).toFixed(1)}s) ${err ? 'ERROR: ' + err.mensaje : ''}`);
  console.log(`   > ${accion.slice(0, 70)}`);
  console.log(`   reloj ${c.momentoActual}  (min ${c.historia.relojMinuto})`);
  console.log(`   avance=${d?.avance} accion=${d?.escena?.accion} compas=${d?.compas} palabras=${prosa.split(/\s+/).filter(Boolean).length}`);
  console.log(`   escena #${escena?.indice} "${escena?.titulo}" @ ${escena?.lugar}`);
  console.log(`   proposito: ${escena?.proposito || '(sin declarar)'}`);
  if (d?.ofertaDeSalto) console.log(`   OFERTA: ${d.ofertaDeSalto.etiqueta} (${d.ofertaDeSalto.hasta})`);
  console.log(`   sugerencias: ${JSON.stringify(ultimo.sugerencias)}`);
  console.log(`   hilos: ${c.hilos.map((h: any) => `${h.titulo.slice(0,20)}(${h.urgencia})`).join(', ')}`);
  console.log();
  if (process.env.PROSA) {
    console.log(prosa);
    console.log(`
${"-".repeat(70)}
`);
  }
}
