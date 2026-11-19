import { useEffect, useState, type FormEvent } from 'react';
import type { HistoriaResumen, MundoResumen } from '@umbral/shared';
import { ErrorApi, api } from '../lib/api.js';

export function Biblioteca({
  alAbrir,
  alternarTema,
}: {
  alAbrir: (historiaId: string) => void;
  alternarTema: () => void;
}) {
  const [mundos, setMundos] = useState<MundoResumen[]>([]);
  const [historias, setHistorias] = useState<HistoriaResumen[]>([]);
  const [empezando, setEmpezando] = useState<MundoResumen | null>(null);
  const [cargando, setCargando] = useState(true);
  const [sinServidor, setSinServidor] = useState(false);

  /*
   * Hay que distinguir "no hay mundos" de "no hay servidor".
   *
   * Sin esta distinción, abrir la aplicación antes de arrancar el servidor
   * —o durante un reinicio— mostraba "no hay ningún mundo cargado, añade una
   * carpeta en worlds/", que es un diagnóstico falso y manda a mirar al sitio
   * equivocado.
   */
  const recargar = () =>
    Promise.all([api.mundos(), api.historias()])
      .then(([m, h]) => {
        setMundos(m);
        setHistorias(h);
        setSinServidor(false);
      })
      // Solo "no hay motor" enciende ese panel. Un fallo del propio servidor
      // -vivo y roto por dentro- diciendo "arranca el servidor" manda a mirar
      // al sitio equivocado, que es el error que este panel venia a evitar.
      .catch((e: unknown) => setSinServidor(e instanceof ErrorApi ? e.sinServidor : true))
      .finally(() => setCargando(false));

  useEffect(() => {
    void recargar();
  }, []);

  if (empezando) {
    return (
      <Empezar
        mundo={empezando}
        alCancelar={() => setEmpezando(null)}
        alCrear={alAbrir}
      />
    );
  }

  return (
    <>
      <header className="cabecera">
        <h1 className="cabecera__titulo">Umbral</h1>
        <div className="cabecera__acciones">
          <button onClick={alternarTema} title="Cambiar entre día y noche">
            día / noche
          </button>
        </div>
      </header>

      <div className="biblioteca">
        {sinServidor ? (
          <section className="biblioteca__seccion">
            <h2 className="biblioteca__titulo">No hay servidor</h2>
            <p className="vacio">
              El lector está en pie pero no encuentra al motor. Arráncalo con{' '}
              <code>npm run dev</code> y vuelve a cargar esta página.
            </p>
            <button
              className="boton-marco"
              style={{ marginTop: 'var(--paso-4)' }}
              onClick={() => {
                setCargando(true);
                void recargar();
              }}
            >
              reintentar
            </button>
          </section>
        ) : null}

        {/* Sin servidor no se sabe nada, y afirmar "no has empezado ninguna
            historia" seria mentir al lado mismo del aviso de que no hay motor. */}
        <section className="biblioteca__seccion" hidden={sinServidor}>
          <h2 className="biblioteca__titulo">Donde lo dejaste</h2>
          {cargando ? (
            <p className="vacio">Buscando…</p>
          ) : historias.length === 0 ? (
            <p className="vacio">
              Todavía no has empezado ninguna historia. Elige un mundo aquí abajo.
            </p>
          ) : (
            historias.map((h) => (
              <button key={h.id} className="tarjeta" onClick={() => alAbrir(h.id)}>
                <p className="tarjeta__nombre">{h.titulo}</p>
                <p className="tarjeta__premisa">
                  {h.ultimoFragmento ? `${h.ultimoFragmento}…` : 'Sin empezar.'}
                </p>
                <div className="tarjeta__datos">
                  <span>{h.mundoNombre}</span>
                  <span>{h.nombreJugador}</span>
                  <span>{h.momento}</span>
                  <span>
                    {h.totalTurnos} {h.totalTurnos === 1 ? 'pasaje' : 'pasajes'}
                  </span>
                </div>
              </button>
            ))
          )}
        </section>

        <section className="biblioteca__seccion" hidden={sinServidor}>
          <h2 className="biblioteca__titulo">Mundos</h2>
          {mundos.length === 0 && !cargando && !sinServidor ? (
            <p className="vacio">
              No hay ningún mundo cargado. Añade una carpeta en <code>worlds/</code> y reinicia el
              servidor.
            </p>
          ) : (
            mundos.map((m) => (
              <button key={m.id} className="tarjeta" onClick={() => setEmpezando(m)}>
                <p className="tarjeta__nombre">{m.nombre}</p>
                <p className="tarjeta__premisa">{m.premisa}</p>
                <div className="tarjeta__datos">
                  <span>{m.totalPersonajes} personajes</span>
                  <span>
                    {m.historiasAbiertas}{' '}
                    {m.historiasAbiertas === 1 ? 'partida' : 'partidas'}
                  </span>
                </div>
              </button>
            ))
          )}
        </section>
      </div>
    </>
  );
}

function Empezar({
  mundo,
  alCancelar,
  alCrear,
}: {
  mundo: MundoResumen;
  alCancelar: () => void;
  alCrear: (id: string) => void;
}) {
  const [nombre, setNombre] = useState('');
  const [descripcion, setDescripcion] = useState('');
  const [creando, setCreando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Solo se pregunta si el mundo no lo fija. En U.A. no hay pregunta: el mundo manda.
  const preguntaEdad = mundo.protagonista.menor === 'libre';
  const [adulto, setAdulto] = useState<boolean | null>(null);

  async function enviar(evento: FormEvent) {
    evento.preventDefault();
    setCreando(true);
    setError(null);
    try {
      const { id } = await api.crearHistoria({
        mundoId: mundo.id,
        nombreJugador: nombre.trim(),
        descripcionJugador: descripcion.trim(),
        ...(preguntaEdad && adulto !== null ? { protagonistaAdulto: adulto } : {}),
      });
      alCrear(id);
    } catch {
      setError('No se pudo empezar la historia. Mira el registro del servidor.');
      setCreando(false);
    }
  }

  return (
    <>
      <header className="cabecera">
        <button onClick={alCancelar}>← Biblioteca</button>
        <h1 className="cabecera__titulo">{mundo.nombre}</h1>
      </header>

      <div className="centrado">
        <form className="tarjeta-form" onSubmit={enviar}>
          <h1>¿Quién eres aquí?</h1>
          <p>{mundo.premisa}</p>

          <div className="campo">
            <label htmlFor="nombre">Tu nombre en la historia</label>
            <input
              id="nombre"
              value={nombre}
              autoFocus
              onChange={(e) => setNombre(e.target.value)}
              placeholder={mundo.ejemploJugador.nombre}
            />
          </div>

          <div className="campo">
            <label htmlFor="descripcion">Quién eres, en dos o tres frases</label>
            <textarea
              id="descripcion"
              rows={4}
              value={descripcion}
              onChange={(e) => setDescripcion(e.target.value)}
              placeholder={mundo.ejemploJugador.descripcion}
            />
          </div>

          {preguntaEdad ? (
            <fieldset className="campo">
              <legend>¿Tu personaje es mayor de edad?</legend>
              <label>
                <input type="radio" name="adulto" checked={adulto === true} onChange={() => setAdulto(true)} /> Sí
              </label>
              <label>
                <input type="radio" name="adulto" checked={adulto === false} onChange={() => setAdulto(false)} /> No
              </label>
            </fieldset>
          ) : null}

          <button
            type="submit"
            className="boton-solido"
            disabled={creando || !nombre.trim() || !descripcion.trim() || (preguntaEdad && adulto === null)}
          >
            {creando ? 'Abriendo…' : 'Empezar'}
          </button>

          {error ? <p className="error">{error}</p> : null}
        </form>
      </div>
    </>
  );
}
