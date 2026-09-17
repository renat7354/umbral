import { useState, type FormEvent } from 'react';
import { api } from '../lib/api.js';

export function Entrar({ alEntrar }: { alEntrar: () => void }) {
  const [clave, setClave] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  async function enviar(evento: FormEvent) {
    evento.preventDefault();
    setEnviando(true);
    setError(null);
    try {
      await api.entrar(clave);
      alEntrar();
    } catch {
      setError('Esa clave no es. Está en tu fichero .env, como CLAVE_ACCESO.');
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="app">
      <div className="centrado">
        <form className="tarjeta-form" onSubmit={enviar}>
          <h1>Umbral</h1>
          <p>Una novela en la que participas.</p>

          <div className="campo">
            <label htmlFor="clave">Clave de acceso</label>
            <input
              id="clave"
              type="password"
              value={clave}
              autoFocus
              autoComplete="current-password"
              onChange={(e) => setClave(e.target.value)}
            />
          </div>

          <button type="submit" className="boton-solido" disabled={enviando || !clave}>
            {enviando ? 'Entrando…' : 'Entrar'}
          </button>

          {error ? <p className="error">{error}</p> : null}
        </form>
      </div>
    </div>
  );
}
