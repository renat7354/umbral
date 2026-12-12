import { useEffect, useState } from 'react';
import type { FichaPersonaje, Hecho, HistoriaCompleta, RegistroVisible } from '@umbral/shared';
import { api } from '../lib/api.js';
import { VistaRegistro } from './Registro.js';
import { Ecos } from './Ecos.js';
import { Calendario } from './Calendario.js';
import { Retrato } from './Retrato.js';

export type Pestana = 'escena' | 'hilos' | 'memoria' | 'registro' | 'ecos' | 'calendario';

export function PanelEscena({
  historia,
  historiaId,
  alRecargar,
  pestanaInicial = 'escena',
}: {
  historia: HistoriaCompleta;
  historiaId: string;
  alRecargar: () => void;
  pestanaInicial?: Pestana;
}) {
  const [pestana, setPestana] = useState<Pestana>(pestanaInicial);
  const [ficha, setFicha] = useState<{ datos: FichaPersonaje; alias: string } | null>(null);

  if (ficha) {
    return <Ficha ficha={ficha.datos} alias={ficha.alias} historiaId={historiaId} alCerrar={() => setFicha(null)} />;
  }

  return (
    <>
      <div className="panel__pestanas" role="tablist">
        {(['escena', 'hilos', 'calendario', 'memoria', 'registro', 'ecos'] as const).map((p) => (
          <button
            key={p}
            role="tab"
            aria-selected={pestana === p}
            className="panel__pestana etiqueta"
            onClick={() => setPestana(p)}
          >
            {p === 'ecos' ? historia.tituloEcos : p}
            {/* El único aviso que existe: nada aparece nunca sobre el pasaje. */}
            {p === 'registro' && historia.registroNovedad && pestana !== 'registro' ? (
              <span className="punto-laton" role="img" aria-label="hay algo nuevo" />
            ) : null}
            {p === 'ecos' && historia.ecosNovedad && pestana !== 'ecos' ? (
              <span className="punto-laton" role="img" aria-label="hay algo nuevo" />
            ) : null}
          </button>
        ))}
      </div>

      <div className="panel__cuerpo">
        {pestana === 'escena' ? (
          <Escena historia={historia} historiaId={historiaId} alAbrirFicha={setFicha} />
        ) : null}
        {pestana === 'hilos' ? <Hilos historia={historia} /> : null}
        {pestana === 'calendario' ? <Calendario historia={historia} /> : null}
        {pestana === 'memoria' ? (
          <Memoria historiaId={historiaId} alRecargar={alRecargar} />
        ) : null}
        {pestana === 'registro' ? <Registro historia={historia} historiaId={historiaId} /> : null}
        {pestana === 'ecos' ? <Ecos historia={historia} historiaId={historiaId} /> : null}
      </div>
    </>
  );
}

function Escena({
  historia,
  historiaId,
  alAbrirFicha,
}: {
  historia: HistoriaCompleta;
  historiaId: string;
  alAbrirFicha: (f: { datos: FichaPersonaje; alias: string }) => void;
}) {
  if (historia.enEscena.length === 0) {
    return <p className="vacio">No hay nadie contigo ahora mismo.</p>;
  }

  return (
    <>
      {/* La escena en curso y la hora viva. Dentro de una escena la cabecera
          no vuelve a salir en la novela, así que el reloj corre aquí. */}
      <p className="etiqueta" style={{ marginBottom: 'var(--paso-2)' }}>
        {historia.escenas.find((e) => e.estado === 'abierta')?.titulo ?? 'Sin escena'}
      </p>
      <p className="etiqueta" style={{ marginBottom: 'var(--paso-4)' }}>
        {historia.momentoActual}
      </p>
      {historia.enEscena.map((p) => (
        <div key={p.id} className="ficha">
          <Retrato
            historiaId={historiaId}
            alias={p.id}
            retrato={p.retrato}
            tamano="panel"
            nombre={p.nombre}
          />
          <button
            className="ficha__nombre"
            onClick={() => {
              void api
                .personaje(historiaId, p.id)
                .then((datos) => alAbrirFicha({ datos, alias: p.id }));
            }}
          >
            {p.nombre}
          </button>
          <p className="ficha__linea">{p.resena}</p>
          {p.situacionActual ? <p className="ficha__linea">{p.situacionActual}</p> : null}
          {p.motivo ? <p className="ficha__motivo">{p.motivo}</p> : null}
        </div>
      ))}
    </>
  );
}

/** Tu ficha. Se vuelve a pedir cada vez que la novela avanza un pasaje. */
function Registro({ historia, historiaId }: { historia: HistoriaCompleta; historiaId: string }) {
  const [registro, setRegistro] = useState<RegistroVisible | null>(null);
  const [error, setError] = useState(false);
  const ultimo = historia.rama[historia.rama.length - 1]?.id;

  useEffect(() => {
    let vigente = true;
    setError(false);
    api.registro(historiaId).then(
      (r) => vigente && setRegistro(r),
      () => vigente && setError(true),
    );
    return () => {
      vigente = false;
    };
  }, [historiaId, ultimo]);

  if (error) return <p className="vacio">No se pudo abrir tu expediente.</p>;
  if (!registro) return <p className="vacio">Abriendo tu expediente…</p>;
  return <VistaRegistro registro={registro} />;
}

function Hilos({ historia }: { historia: HistoriaCompleta }) {
  if (historia.hilos.length === 0) {
    return <p className="vacio">Todavía no se cuece nada. Dale tiempo.</p>;
  }

  return (
    <>
      {historia.hilos.map((h) => (
        <div key={h.id} className="ficha">
          <p className="ficha__nombre" style={{ cursor: 'default' }}>
            {h.titulo}
            <Urgencia nivel={h.urgencia} />
          </p>
          <p className="ficha__linea">{h.descripcion}</p>
          <p className="ficha__motivo">{h.siguientePaso}</p>
        </div>
      ))}
    </>
  );
}

/** La urgencia de un hilo, en cinco muescas. Sube sola si se le ignora. */
function Urgencia({ nivel }: { nivel: number }) {
  const encendidas = Math.round(nivel / 2);
  return (
    <span className="urgencia" title={`Urgencia ${nivel} de 10`}>
      {[0, 1, 2, 3, 4].map((i) => (
        <span key={i} data-encendida={i < encendidas ? 'si' : 'no'} />
      ))}
    </span>
  );
}

function Memoria({ historiaId, alRecargar }: { historiaId: string; alRecargar: () => void }) {
  const [hechos, setHechos] = useState<Hecho[] | null>(null);
  const [filtro, setFiltro] = useState('');

  const cargar = () => api.memoria(historiaId).then((r) => setHechos(r.hechos));

  useEffect(() => {
    void cargar();
  }, [historiaId]);

  if (!hechos) return <p className="vacio">Buscando…</p>;
  if (hechos.length === 0) {
    return (
      <p className="vacio">
        Todavía no hay memoria. Se va llenando sola a medida que pasan cosas.
      </p>
    );
  }

  const visibles = filtro
    ? hechos.filter((h) => h.texto.toLowerCase().includes(filtro.toLowerCase()))
    : hechos;

  return (
    <>
      <input
        value={filtro}
        placeholder="Buscar en la memoria"
        onChange={(e) => setFiltro(e.target.value)}
        style={{ marginBottom: 'var(--paso-4)' }}
      />
      <p className="etiqueta" style={{ marginBottom: 'var(--paso-3)' }}>
        {visibles.length} de {hechos.length} · el ancla fija un hecho para siempre
      </p>

      {visibles.map((h) => (
        <div key={h.id} className="hecho" data-anclado={h.anclado ? 'si' : 'no'}>
          <button
            className="hecho__ancla"
            title={h.anclado ? 'Soltar: podrá caerse con el tiempo' : 'Anclar: no se perderá nunca'}
            aria-label={h.anclado ? 'Soltar este hecho' : 'Anclar este hecho'}
            onClick={async () => {
              await api.anclar(h.id, !h.anclado);
              await cargar();
            }}
          >
            {h.anclado ? '◆' : '◇'}
          </button>
          <span className="hecho__texto">{h.texto}</span>
          <button
            className="hecho__ancla"
            title="Borrar este hecho"
            aria-label="Borrar este hecho"
            onClick={async () => {
              await api.borrarHecho(h.id);
              await cargar();
              alRecargar();
            }}
          >
            ×
          </button>
        </div>
      ))}
    </>
  );
}

/** Quién era, qué lo marcó, en quién se ha convertido. */
function Ficha({
  ficha,
  alias,
  historiaId,
  alCerrar,
}: {
  ficha: FichaPersonaje;
  alias: string;
  historiaId: string;
  alCerrar: () => void;
}) {
  const { personaje, arco } = ficha;
  const movidos = personaje.rasgos.filter(
    (r) => r.actual !== r.base || r.estado === 'grieta',
  );

  return (
    <div className="panel__cuerpo">
      <button onClick={alCerrar} style={{ marginBottom: 'var(--paso-4)' }}>
        ← volver
      </button>

      <Retrato
        historiaId={historiaId}
        alias={alias}
        retrato={ficha.retrato}
        tamano="ficha"
        nombre={personaje.nombre}
      />
      <h3 className="ficha__nombre" style={{ fontSize: '1rem', cursor: 'default' }}>
        {personaje.nombre}
      </h3>
      <p className="ficha__linea">{personaje.resena}</p>

      {personaje.situacion === 'dormido' ? (
        <p className="ficha__motivo">
          Todavía no ha entrado en escena. Existe en el mundo, y el Director lo tiene presente.
        </p>
      ) : null}

      {movidos.length > 0 ? (
        <>
          <p className="etiqueta" style={{ margin: 'var(--paso-6) 0 var(--paso-2)' }}>
            En quién se ha convertido
          </p>
          {movidos.map((r) => (
            <p key={r.nombre} className="ficha__linea">
              Su <strong>{r.nombre}</strong>{' '}
              {r.estado === 'grieta'
                ? 'vacila: algo se lo movió y aún no ha cuajado'
                : r.actual < r.base
                  ? 'ha bajado, y se le nota'
                  : 'ha subido, y se le nota'}
              {r.nota ? `. ${r.nota}` : ''}
            </p>
          ))}
        </>
      ) : null}

      {ficha.registro ? (
        <>
          <p className="etiqueta" style={{ margin: 'var(--paso-6) 0 0' }}>
            Registro
          </p>
          <VistaRegistro registro={ficha.registro} />
        </>
      ) : null}

      <p className="etiqueta" style={{ margin: 'var(--paso-6) 0 var(--paso-2)' }}>
        Lo que le ha pasado
      </p>
      {arco.length === 0 ? (
        <p className="vacio">Nada lo ha marcado todavía.</p>
      ) : (
        arco.map((s, i) => (
          <div key={i} className="ficha">
            <p className="ficha__linea">{s.suceso}</p>
            <p className="ficha__motivo">
              {s.consolidado
                ? `Consolidó el cambio en su ${s.rasgo}.`
                : `Le abrió una grieta en su ${s.rasgo}: duda, pero aún no ha cambiado.`}
            </p>
          </div>
        ))
      )}

      {/*
        El expediente NO se muestra nunca. Contiene lo que el personaje calla
        —quién vio qué, qué esconde— y enseñarlo aquí revienta los misterios
        del mundo en el primer turno. Es material para el Narrador.
        Lo que sí puedes ver es lo que has presenciado tú.
      */}
      <p className="etiqueta" style={{ margin: 'var(--paso-6) 0 var(--paso-2)' }}>
        Lo que sabes
      </p>
      {ficha.loQueSabes.length === 0 ? (
        <p className="vacio">
          Nada todavía. Lo que veas y oigas de esta persona aparecerá aquí.
        </p>
      ) : (
        ficha.loQueSabes.map((h, i) => (
          <p key={i} className="ficha__linea">
            {h.anclado ? '◆ ' : ''}
            {h.texto}
          </p>
        ))
      )}
      {ficha.vinculos.length > 0 && (
        <>
          <p className="etiqueta" style={{ margin: 'var(--paso-6) 0 var(--paso-2)' }}>
            Sus vínculos
          </p>
          {ficha.vinculos.map((v, i) => (
            <p key={i} className="ficha__linea">
              Con {v.nombre}: {v.nivel.toLowerCase()}
              {v.naturaleza && v.naturaleza !== 'desconocido' ? `, ${v.naturaleza}` : ''}
              {v.cambio === 'sube' ? ' ▲' : v.cambio === 'baja' ? ' ▼' : ''}
            </p>
          ))}
        </>
      )}
    </div>
  );
}
