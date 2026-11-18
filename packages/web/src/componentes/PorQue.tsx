import type { Turno } from '@umbral/shared';

/**
 * Lo que decidió el Director, presentado como uno de los avisos
 * mecanografiados del señor Pell.
 *
 * Es la herramienta con la que se afina el motor: cuando una escena salga rara,
 * aquí se ve si el fallo fue del reparto, de la memoria elegida o de la prosa.
 */
export function PorQue({ turno }: { turno: Turno }) {
  const d = turno.decisionDirector;

  if (!d) {
    return (
      <div className="porque">
        <h4>Decisión del Director</h4>
        <p style={{ margin: 0 }}>
          Este pasaje es la escena de apertura del mundo: no lo decidió nadie.
        </p>
      </div>
    );
  }

  const coste = turno.coste;
  const total = coste
    ? coste.tokensEntradaDirector +
      coste.tokensSalidaDirector +
      coste.tokensEntradaNarrador +
      coste.tokensSalidaNarrador +
      (coste.tokensEscrituraCache ?? 0)
    : 0;

  return (
    <div className="porque">
      <h4>Decisión del Director</h4>
      <dl>
        <dt>compás</dt>
        <dd>{d.compas}</dd>

        <dt>en escena</dt>
        <dd>
          {d.enEscena.length
            ? d.enEscena.map((e) => `${e.personajeId} (${e.motivo})`).join(' · ')
            : 'nadie'}
        </dd>

        {d.entran.length ? (
          <>
            <dt>entran</dt>
            <dd>
              {d.entran.map((e) => `${e.personajeId} — ${e.motivoDiegetico}`).join(' · ')}
            </dd>
          </>
        ) : null}

        {d.salen.length ? (
          <>
            <dt>salen</dt>
            <dd>{d.salen.map((e) => `${e.personajeId} (${e.motivo})`).join(' · ')}</dd>
          </>
        ) : null}

        <dt>memorias</dt>
        <dd>
          {d.memoriasUsadas.length
            ? `${d.memoriasUsadas.length} hecho${d.memoriasUsadas.length === 1 ? '' : 's'} recuperado${d.memoriasUsadas.length === 1 ? '' : 's'}`
            : 'ninguna'}
        </dd>

        {d.hiloQueAvanza ? (
          <>
            <dt>hilo</dt>
            <dd>{d.hiloQueAvanza.paso}</dd>
          </>
        ) : null}

        {d.formativo.length ? (
          <>
            <dt>marca a</dt>
            <dd>
              {d.formativo
                .map((f) => `${f.personajeId}: ${f.rasgo} ${f.direccion}`)
                .join(' · ')}
            </dd>
          </>
        ) : null}

        {d.personajeNuevoNecesario ? (
          <>
            <dt>pide</dt>
            <dd>
              un personaje nuevo — {d.personajeNuevoNecesario.papel} (
              {d.personajeNuevoNecesario.justificacion})
            </dd>
          </>
        ) : null}

        <dt>nota</dt>
        <dd>{d.notaParaNarrador}</dd>

        {total > 0 ? (
          <>
            <dt>coste</dt>
            <dd>
              {total.toLocaleString('es')} tokens
              {coste && coste.tokensCacheados > 0
                ? ` · ${coste.tokensCacheados.toLocaleString('es')} desde caché`
                : ''}
            </dd>
          </>
        ) : null}
      </dl>
    </div>
  );
}
