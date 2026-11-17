import { useEffect, useState } from 'react';
import type { EcoVisible, HistoriaCompleta } from '@umbral/shared';
import { api } from '../lib/api.js';

/** Lo que se dice de ti y ya te ha llegado. Se vuelve a pedir en cada pasaje. */
export function Ecos({ historia, historiaId }: { historia: HistoriaCompleta; historiaId: string }) {
  const [ecos, setEcos] = useState<EcoVisible[] | null>(null);
  const [error, setError] = useState(false);
  const ultimo = historia.rama[historia.rama.length - 1]?.id;

  useEffect(() => {
    let vigente = true;
    setError(false);
    api.ecos(historiaId).then(
      (e) => vigente && setEcos(e),
      () => vigente && setError(true),
    );
    return () => {
      vigente = false;
    };
  }, [historiaId, ultimo]);

  if (error) return <p className="vacio">No se pudo abrir.</p>;
  if (!ecos) return <p className="vacio">Escuchando…</p>;
  if (ecos.length === 0) {
    return <p className="vacio">Nada todavía. Lo que se diga de ti y te llegue aparecerá aquí.</p>;
  }
  return (
    <>
      {ecos.map((e) => (
        <p key={e.id} className="ficha__linea">
          <span className="etiqueta">
            {e.medio}
            {e.quien ? ` · ${e.quien}` : ''} · {e.cuando}
          </span>
          <br />«{e.version}»
          {e.falsa ? <em className="eco__falsa"> — eso no es lo que pasó</em> : null}
        </p>
      ))}
    </>
  );
}
