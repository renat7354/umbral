import { useCallback, useEffect, useRef, useState } from 'react';
import type { DestinoSalto, HistoriaCompleta } from '@umbral/shared';
import { ErrorApi, api, jugarTurno } from '../lib/api.js';
import { Pasaje, type AccionesPasaje } from './Pasaje.js';
import { PanelEscena, type Pestana } from './PanelEscena.js';
import { MarcaDeEscena } from './MarcaDeEscena.js';
import { OfertaDeSalto } from './OfertaDeSalto.js';
import { Sugerencias } from './Sugerencias.js';
import { AvisoGasto } from './AvisoGasto.js';
import { decidirAviso, guardarVistos, leerVistos, umbralesDe } from '../lib/aviso-gasto.js';

// El tsconfig raíz no carga los tipos de `vite/client`; Vite sustituye igual las VITE_*.
const entornoVite = (import.meta as { env?: Record<string, unknown> }).env ?? {};

/** localStorage puede no existir o lanzar (ventana privada, datos bloqueados). */
function almacen(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function Lector({
  historiaId,
  alSalir,
  alternarTema,
}: {
  historiaId: string;
  alSalir: () => void;
  alternarTema: () => void;
}) {
  const [historia, setHistoria] = useState<HistoriaCompleta | null>(null);
  const [error, setError] = useState<string | null>(null);
  /*
   * "No hay motor" no es un error más.
   *
   * El servidor se arranca a mano, así que desaparecer a mitad de partida es
   * su fallo más probable —pasó: murió entre turnos y el lector se quedó
   * mudo—. Merece pantalla propia con qué hacer, y no una línea roja perdida
   * entre los pasajes.
   */
  const [sinServidor, setSinServidor] = useState(false);

  const [ocupado, setOcupado] = useState(false);
  const [fase, setFase] = useState<'director' | 'narrador' | null>(null);
  const [accionEnCurso, setAccionEnCurso] = useState('');
  const [prosaParcial, setProsaParcial] = useState('');
  // La línea del motor (F9), bajo la prosa en curso; solo existe si la puerta cortó.
  const [avisoMotor, setAvisoMotor] = useState('');
  const [avisoGasto, setAvisoGasto] = useState<string | null>(null);

  const [textoComponer, setTextoComponer] = useState('');
  const [panelAbierto, setPanelAbierto] = useState(true);
  const [hojaAbierta, setHojaAbierta] = useState(false);
  // Con qué pestaña se abre la hoja en el móvil: la del botón que se pulsó.
  const [pestanaHoja, setPestanaHoja] = useState<Pestana>('escena');
  const abrirHoja = (p: Pestana) => {
    setPestanaHoja(p);
    setHojaAbierta(true);
  };

  const finRef = useRef<HTMLDivElement>(null);

  const recargar = useCallback(async () => {
    try {
      setHistoria(await api.historia(historiaId));
      setSinServidor(false);
    } catch (e) {
      if (e instanceof ErrorApi && e.sinServidor) {
        setSinServidor(true);
        return;
      }
      setError('No se pudo abrir la historia.');
    }
  }, [historiaId]);

  /*
   * El aviso de gasto: consulta lo gastado y, si se cruzó un umbral, enseña una
   * línea. Un fallo se ignora: ni se le enseña al jugador ni rompe nada.
   */
  const mirarGasto = useCallback(async () => {
    try {
      const coste = await api.coste();
      const a = almacen();
      const decision = decidirAviso(coste, leerVistos(a), umbralesDe(entornoVite), new Date());
      guardarVistos(a, decision.vistos);
      if (decision.mensaje) setAvisoGasto(decision.mensaje);
    } catch {
      // sin aviso
    }
  }, []);
  const cerrarAviso = useCallback(() => setAvisoGasto(null), []);

  useEffect(() => {
    void recargar();
    void mirarGasto();
  }, [recargar, mirarGasto]);

  /*
   * Volver a mirar al recuperar el foco.
   *
   * La partida vive en el servidor, así que puede avanzar sin este lector
   * delante: si recargas a mitad de un turno, el servidor lo termina igual y
   * lo guarda —pero la página cargó antes de ese guardado y se quedaba
   * enseñando la versión vieja, como si el turno se hubiera perdido.
   *
   * Y lo mismo sostiene la promesa de empezar en el ordenador y seguir en el
   * móvil: al desbloquear el teléfono, lo primero es preguntar qué ha pasado.
   */
  useEffect(() => {
    // Nunca durante un turno en curso: recargar pisaría lo que se está
    // escribiendo en pantalla.
    const alVolver = () => {
      if (!enVuelo.current) void recargar();
    };
    // El cambio de visibilidad avisa tanto al ocultarse como al mostrarse;
    // solo interesa lo segundo. Un `focus`, en cambio, ya implica que la
    // ventana está delante, así que no necesita más comprobación.
    const alCambiarVisibilidad = () => {
      if (document.visibilityState === 'visible') alVolver();
    };
    document.addEventListener('visibilitychange', alCambiarVisibilidad);
    window.addEventListener('focus', alVolver);
    return () => {
      document.removeEventListener('visibilitychange', alCambiarVisibilidad);
      window.removeEventListener('focus', alVolver);
    };
  }, [recargar]);

  // Seguir el texto mientras se escribe, sin pelearse con quien esté releyendo
  // más arriba.
  useEffect(() => {
    if (!ocupado) return;
    finRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [prosaParcial, ocupado]);

  /**
   * Guarda contra el doble envío.
   *
   * `ocupado` es estado de React y NO se actualiza en el mismo instante en que
   * se pulsa: entre el clic y el re-render que desactiva el botón caben más
   * clics. Medido con un triple clic impaciente: tres turnos generados, tres
   * llamadas cobradas y tres variantes hermanas ensuciando el árbol.
   *
   * Un ref sí cambia de forma síncrona, así que la comprobación es fiable.
   * `ocupado` se queda solo para lo visual.
   */
  const enVuelo = useRef(false);

  function soltarInterfaz() {
    enVuelo.current = false;
    setOcupado(false);
    setFase(null);
    setAccionEnCurso('');
    setProsaParcial('');
    setAvisoMotor('');
  }

  async function consumir(ruta: string, cuerpo: unknown, accion: string) {
    if (enVuelo.current) return;
    enVuelo.current = true;
    setOcupado(true);
    setError(null);
    setAccionEnCurso(accion);
    setProsaParcial('');
    setAvisoMotor('');

    try {
      for await (const evento of jugarTurno(ruta, cuerpo)) {
        if (evento.tipo === 'pensando') setFase(evento.fase);
        if (evento.tipo === 'fragmento') setProsaParcial((p) => p + evento.texto);
        if (evento.tipo === 'aviso_motor') setAvisoMotor(evento.texto);
        if (evento.tipo === 'error') setError(evento.mensaje);
        /*
         * El post-proceso terminó: sugerencias, estados y memoria ya están
         * escritos. Se vuelve a pedir la historia sin tocar la interfaz —el
         * jugador ya puede escribir desde hace rato— para que aparezcan sin
         * que tenga que recargar.
         */
        if (evento.tipo === 'listo') {
          void mirarGasto();
          await recargar();
        }
        if (evento.tipo === 'fin') {
          /*
           * El turno ya está guardado y se puede leer, pero el servidor
           * mantiene el stream abierto mientras corre el post-proceso —lo hace
           * a propósito, para que extraer la memoria termine aunque el lector
           * se desconecte—.
           *
           * Así que hay que soltar la interfaz AQUÍ y no al cerrarse el
           * stream. Esperar al cierre dejaba el pasaje duplicado en pantalla
           * varios segundos (el turno ya recargado, más el bloque en curso) y
           * la caja de escribir bloqueada, que es justo lo que el post-proceso
           * asíncrono existía para evitar.
           */
          await recargar();
          soltarInterfaz();
        }
      }
    } catch (e) {
      if (e instanceof ErrorApi && e.sinServidor) setSinServidor(true);
      setError(e instanceof Error ? e.message : 'No se pudo generar el pasaje.');
    } finally {
      // Por si el stream acabó sin 'fin' (un error, o el turno se cortó).
      soltarInterfaz();
    }
  }

  const acciones: AccionesPasaje = {
    rebobinar: async (turnoId) => {
      if (enVuelo.current) return;
      enVuelo.current = true;
      setOcupado(true);
      try {
        await api.rebobinar(turnoId);
        await recargar();
      } catch (e) {
        setError(e instanceof Error ? e.message : 'No se pudo rebobinar.');
      } finally {
        enVuelo.current = false;
        setOcupado(false);
      }
    },
    regenerar: (turnoId, nota) =>
      consumir(
        `/api/turnos/${turnoId}/regenerar`,
        nota ? { nota } : {},
        historia?.rama.find((t) => t.id === turnoId)?.entradaJugador ?? '',
      ),
    activar: async (turnoId) => {
      if (enVuelo.current) return;
      enVuelo.current = true;
      setOcupado(true);
      try {
        await api.activar(turnoId);
        await recargar();
      } catch (e) {
        setError(e instanceof Error ? e.message : 'No se pudo cambiar de variante.');
      } finally {
        enVuelo.current = false;
        setOcupado(false);
      }
    },
  };

  /*
   * Sin motor no hay nada que hacer aquí, se haya cargado la historia o no.
   *
   * Va por delante de todo lo demás a propósito: lo que pasó de verdad es que
   * el servidor murió entre dos turnos y el lector se quedó enseñando la
   * partida como si nada, con la caja de escribir esperando una respuesta que
   * no iba a llegar nunca.
   */
  if (sinServidor) {
    return (
      <>
        <header className="cabecera">
          <button onClick={alSalir} aria-label="Volver a la biblioteca">
            ←
          </button>
          <h1 className="cabecera__titulo">{historia?.historia.titulo ?? 'Umbral'}</h1>
        </header>
        <div className="centrado">
          <h2 className="biblioteca__titulo">No hay servidor</h2>
          <p className="vacio">
            El motor no responde. Arráncalo con <code>npm run dev</code> y vuelve a
            intentarlo: la partida está guardada, no has perdido nada.
          </p>
          <button className="boton-marco" onClick={() => void recargar()}>
            Volver a intentarlo
          </button>
        </div>
      </>
    );
  }

  if (!historia) {
    return (
      <>
        <header className="cabecera">
          <button onClick={alSalir}>← Biblioteca</button>
        </header>
        <div className="centrado">
          <p className="etiqueta">{error ?? 'Abriendo la historia…'}</p>
        </div>
      </>
    );
  }

  const ultimoId = historia.rama[historia.rama.length - 1]?.id;

  /*
   * La oferta viaja dentro de la decisión del último turno, así que basta con
   * mirarla: sobrevive a recargar y desaparece sola cuando se escribe el turno
   * siguiente, sin estado que mantener aquí.
   */
  const oferta = historia.rama[historia.rama.length - 1]?.decisionDirector?.ofertaDeSalto;

  const saltar = (destino: DestinoSalto, etiqueta: string) =>
    consumir(`/api/historias/${historiaId}/turnos`, { salto: destino }, etiqueta);

  return (
    <>
      <header className="cabecera">
        <button onClick={alSalir} aria-label="Volver a la biblioteca">
          ←
        </button>
        <h1 className="cabecera__titulo">{historia.historia.titulo}</h1>
        <div className="cabecera__acciones">
          <button onClick={alternarTema}>día / noche</button>
          <button
            className="oculto-movil"
            onClick={() => setPanelAbierto((v) => !v)}
            aria-expanded={panelAbierto}
          >
            {panelAbierto ? 'ocultar panel' : 'panel'}
          </button>
        </div>
      </header>

      <div className="lector" data-panel={panelAbierto ? 'abierto' : 'cerrado'}>
        <main className="novela">
          <div className="novela__columna">
            {historia.rama.map((turno, i) => {
              const escena = historia.escenas.find((e) => e.id === turno.escenaId);
              // La marca sale al cambiar de escena, que es lo que arrastra
              // consigo el cambio de sitio y el de día.
              const cambia = Boolean(escena) && turno.escenaId !== historia.rama[i - 1]?.escenaId;
              const cabecera = historia.cabeceras?.[turno.id];

              return (
                <div key={turno.id}>
                  {cambia ? (
                    <MarcaDeEscena
                      momento={historia.momentos[turno.id] ?? ''}
                      lugar={escena?.lugar ?? ''}
                    />
                  ) : cabecera ? (
                    // Dentro de la escena, solo el momento y el sitio, en pequeño:
                    // que se vea correr el tiempo sin repetir la cabecera.
                    <p className="hora-pasaje">
                      {cabecera.momento}
                      {cabecera.lugar ? ` · ${cabecera.lugar}` : ''}
                    </p>
                  ) : null}
                  {cabecera?.avisos.map((aviso, n) => (
                    <p key={`${aviso}-${n}`} className="aviso-fecha">
                      {aviso}
                    </p>
                  ))}
                  <Pasaje
                    turno={turno}
                    esActual={turno.id === ultimoId && !ocupado}
                    variantes={historia.variantes[turno.id]}
                    acciones={acciones}
                    ocupado={ocupado}
                    etiquetas={historia.etiquetas}
                  />
                </div>
              );
            })}

            {ocupado ? (
              <article className="pasaje generando" data-actual="si">
                {accionEnCurso ? <p className="pasaje__accion">{accionEnCurso}</p> : null}
                {prosaParcial ? (
                  <div className="pasaje__prosa">
                    {prosaParcial.split(/\n{2,}/).map((p, i) => (
                      <p key={i}>{p}</p>
                    ))}
                  </div>
                ) : (
                  <p className="generando__nota">
                    {fase === 'director' ? 'repartiendo la escena…' : 'escribiendo…'}
                  </p>
                )}
                {avisoMotor ? <p className="aviso-motor">{avisoMotor}</p> : null}
              </article>
            ) : null}

            {error ? <p className="error">{error}</p> : null}

            {/* Solo en el último pasaje, y se apagan en cuanto el jugador
                empieza a escribir: la caja manda. */}
            {!ocupado && !textoComponer.trim() ? (
              <Sugerencias
                opciones={historia.rama[historia.rama.length - 1]?.sugerencias ?? []}
                alElegir={setTextoComponer}
              />
            ) : null}

            {oferta && !ocupado ? (
              <OfertaDeSalto
                etiqueta={oferta.etiqueta}
                ocupado={ocupado}
                alAceptar={() => saltar(oferta.hasta, oferta.etiqueta)}
              />
            ) : null}

            <Componer
              texto={textoComponer}
              alCambiarTexto={setTextoComponer}
              ocupado={ocupado}
              alEnviar={(texto) =>
                consumir(`/api/historias/${historiaId}/turnos`, { entradaJugador: texto }, texto)
              }
              alSaltar={saltar}
            />

            <div ref={finRef} />
          </div>
        </main>

        {panelAbierto ? (
          <aside className="panel oculto-movil">
            <PanelEscena
              historia={historia}
              historiaId={historiaId}
              alRecargar={() => void recargar()}
            />
          </aside>
        ) : null}
      </div>

      <nav className="barra-movil solo-movil">
        <button onClick={() => abrirHoja('escena')}>escena ({historia.enEscena.length})</button>
        <button onClick={() => abrirHoja('hilos')}>hilos ({historia.hilos.length})</button>
        <button onClick={() => abrirHoja('memoria')}>memoria</button>
        <button onClick={() => abrirHoja('registro')}>
          registro
          {historia.registroNovedad ? (
            <span className="punto-laton" role="img" aria-label="hay algo nuevo" />
          ) : null}
        </button>
        <button onClick={() => abrirHoja('ecos')}>
          rumores
          {historia.ecosNovedad ? (
            <span className="punto-laton" role="img" aria-label="hay algo nuevo" />
          ) : null}
        </button>
      </nav>

      {hojaAbierta ? (
        <>
          <button
            className="velo solo-movil"
            aria-label="Cerrar el panel"
            onClick={() => setHojaAbierta(false)}
          />
          <div className="hoja solo-movil" role="dialog" aria-label="Panel de escena">
            <div className="panel__pestanas">
              <span className="panel__pestana etiqueta" style={{ flex: 1 }}>
                panel
              </span>
              <button className="panel__pestana" onClick={() => setHojaAbierta(false)}>
                cerrar
              </button>
            </div>
            <div className="hoja__contenido">
              <PanelEscena
                historia={historia}
                historiaId={historiaId}
                alRecargar={() => void recargar()}
                pestanaInicial={pestanaHoja}
              />
            </div>
          </div>
        </>
      ) : null}

      <AvisoGasto mensaje={avisoGasto} alCerrar={cerrarAviso} />
    </>
  );
}

function Componer({
  texto,
  alCambiarTexto,
  ocupado,
  alEnviar,
  alSaltar,
}: {
  texto: string;
  alCambiarTexto: (texto: string) => void;
  ocupado: boolean;
  alEnviar: (texto: string) => void;
  alSaltar: (destino: DestinoSalto, etiqueta: string) => void;
}) {
  const setTexto = alCambiarTexto;

  const enviar = () => {
    const limpio = texto.trim();
    if (!limpio || ocupado) return;
    alEnviar(limpio);
    setTexto('');
  };

  return (
    <div className="componer">
      <div className="componer__caja">
        <textarea
          rows={3}
          value={texto}
          disabled={ocupado}
          placeholder="¿Qué haces?"
          aria-label="Qué haces"
          onChange={(e) => setTexto(e.target.value)}
          onKeyDown={(e) => {
            // Intro envía; Mayúsculas+Intro hace un salto de línea.
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              enviar();
            }
          }}
        />
        <div className="componer__fila">
          <span className="componer__pista">Intro envía · Mayús+Intro salta de línea</span>
          <div className="componer__acciones">
            {/* El corte del jugador. La queja de fondo no era que las escenas
                fueran largas: era no controlar el ritmo. Que el Director sepa
                cortar está bien; que puedas cortar tú es mejor. */}
            <details className="saltar">
              <summary aria-label="Saltar adelante en el tiempo" title="Saltar adelante">
                ⋯
              </summary>
              <div className="saltar__menu">
                {(
                  [
                    ['mas_tarde', 'más tarde'],
                    ['esa_noche', 'esta noche'],
                    ['dia_siguiente', 'mañana'],
                  ] as const
                ).map(([destino, etiqueta]) => (
                  <button
                    key={destino}
                    disabled={ocupado}
                    onClick={() => alSaltar(destino, etiqueta)}
                  >
                    {etiqueta}
                  </button>
                ))}
              </div>
            </details>
            <button className="boton-solido" disabled={ocupado || !texto.trim()} onClick={enviar}>
              {ocupado ? 'Escribiendo…' : 'Continuar'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
