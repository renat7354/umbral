/** Mira el estado de una historia. Descartable. */
const BASE = 'http://localhost:8787';
let cookie = '';
async function pedir(ruta: string, o: RequestInit = {}) {
  const r = await fetch(BASE + ruta, { ...o, headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}) } });
  const set = r.headers.get('set-cookie'); if (set) cookie = set.split(';')[0]!;
  return r;
}
await pedir('/api/entrar', { method: 'POST', body: JSON.stringify({ clave: 'umbral' }) });
const id = process.argv[2]!;
const c = await (await pedir(`/api/historias/${id}`)).json() as any;
console.log('pasajes:', c.rama.length, '| reloj:', c.momentoActual, '| escenas:', c.escenas.length);
for (const e of c.escenas) console.log(`  escena #${e.indice} ${e.estado} "${e.titulo}" @ ${e.lugar} [${e.minutoInicio}..${e.minutoFin ?? '—'}]`);
for (const t of c.rama) console.log(`  turno ${t.indice} escena=${t.escenaId?.slice(-6)} sug=${t.sugerencias.length} "${t.prosa.slice(0, 50)}..."`);
