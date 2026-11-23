import type { HistoriaCompleta } from '@umbral/shared';

type Entrada = HistoriaCompleta['calendario'][number];

function Lista({ titulo, entradas }: { titulo: string; entradas: Entrada[] }) {
  if (entradas.length === 0) return null;
  return (
    <>
      <p className="etiqueta" style={{ marginBottom: 'var(--paso-2)' }}>
        {titulo}
      </p>
      {entradas.map((e) => (
        <div key={e.id} className="ficha">
          <p className="ficha__nombre" style={{ cursor: 'default' }}>
            {e.titulo}
          </p>
          <p className="hora-pasaje">{e.cuando}</p>
        </div>
      ))}
    </>
  );
}

/** Las fechas que conoce el protagonista: lo que viene y lo que ya pasó. */
export function Calendario({ historia }: { historia: HistoriaCompleta }) {
  const proximas = historia.calendario.filter((e) => !e.pasada);
  const pasadas = historia.calendario.filter((e) => e.pasada);

  if (historia.calendario.length === 0) {
    return <p className="vacio">Nada en el calendario todavía.</p>;
  }

  return (
    <>
      <Lista titulo="Próximas" entradas={proximas} />
      <Lista titulo="Pasadas" entradas={pasadas} />
    </>
  );
}
