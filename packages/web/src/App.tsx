import { useCallback, useEffect, useState } from 'react';
import { api, ErrorApi, type Salud } from './lib/api.js';
import { Entrar } from './componentes/Entrar.js';
import { Biblioteca } from './componentes/Biblioteca.js';
import { Lector } from './componentes/Lector.js';

/** Enrutado por hash: basta para una aplicación de un solo usuario. */
function useHash(): [string, (nuevo: string) => void] {
  const [hash, setHash] = useState(() => window.location.hash || '#/');

  useEffect(() => {
    const alCambiar = () => setHash(window.location.hash || '#/');
    window.addEventListener('hashchange', alCambiar);
    return () => window.removeEventListener('hashchange', alCambiar);
  }, []);

  const ir = useCallback((nuevo: string) => {
    window.location.hash = nuevo;
  }, []);

  return [hash, ir];
}

export function App() {
  const [salud, setSalud] = useState<Salud | null>(null);
  const [dentro, setDentro] = useState<boolean | null>(null);
  const [hash, ir] = useHash();

  useEffect(() => {
    api.salud().then(setSalud).catch(() => setSalud(null));
    // Una petición cualquiera nos dice si la sesión sigue viva.
    api
      .mundos()
      .then(() => setDentro(true))
      .catch((error) => setDentro(!(error instanceof ErrorApi && error.codigo === 401)));
  }, []);

  const alternarTema = () => {
    const raiz = document.documentElement;
    const claro = raiz.dataset['tema'] === 'claro';
    if (claro) delete raiz.dataset['tema'];
    else raiz.dataset['tema'] = 'claro';
    try {
      localStorage.setItem('umbral.tema', claro ? 'oscuro' : 'claro');
    } catch {
      /* sin memoria de tema */
    }
  };

  if (dentro === null) {
    return (
      <div className="app">
        <div className="centrado">
          <p className="etiqueta">Abriendo…</p>
        </div>
      </div>
    );
  }

  if (!dentro) {
    return <Entrar alEntrar={() => setDentro(true)} />;
  }

  const historiaId = hash.startsWith('#/h/') ? hash.slice(4) : null;

  return (
    <div className="app">
      {salud && !salud.narradorReal && salud.aviso ? (
        <p className="aviso">{salud.aviso}</p>
      ) : null}

      {historiaId ? (
        <Lector
          historiaId={historiaId}
          alSalir={() => ir('#/')}
          alternarTema={alternarTema}
        />
      ) : (
        <Biblioteca alAbrir={(id) => ir(`#/h/${id}`)} alternarTema={alternarTema} />
      )}
    </div>
  );
}
