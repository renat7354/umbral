import { useState } from 'react';
import type { TurnoDelJugador } from '@umbral/shared';
import { PorQue } from './PorQue.js';
import { lineaDelMotor } from '../lib/eventos.js';

/** La prosa llega con saltos de línea: se pinta como párrafos, no como un bloque. */
function parrafos(texto: string) {
  return texto
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);
}

/** Cursiva de markdown: la usa el narrador simulado en su aviso. */
function conEnfasis(linea: string) {
  return linea.split(/(_[^_]+_)/g).map((trozo, i) =>
    trozo.startsWith('_') && trozo.endsWith('_') && trozo.length > 2 ? (
      <em key={i}>{trozo.slice(1, -1)}</em>
    ) : (
      <span key={i}>{trozo}</span>
    ),
  );
}

export interface AccionesPasaje {
  rebobinar: (turnoId: string) => void;
  regenerar: (turnoId: string, nota?: string) => void;
  activar: (turnoId: string) => void;
}

export function Pasaje({
  turno,
  esActual,
  variantes,
  acciones,
  ocupado,
  etiquetas,
}: {
  turno: TurnoDelJugador;
  esActual: boolean;
  variantes?: { total: number; posicion: number; ids: string[] } | undefined;
  acciones: AccionesPasaje;
  ocupado: boolean;
  /** De id o alias a lo que el jugador puede leer; lo trae la historia. */
  etiquetas?: Record<string, string> | undefined;
}) {
  const [porQueVisible, setPorQueVisible] = useState(false);
  const [notaVisible, setNotaVisible] = useState(false);
  const [nota, setNota] = useState('');

  const esApertura = turno.padreId === null;

  return (
    <article className="pasaje" data-actual={esActual ? 'si' : 'no'}>
      {turno.entradaJugador ? (
        <p className="pasaje__accion">{turno.entradaJugador}</p>
      ) : null}

      <div className="pasaje__prosa">
        {parrafos(turno.prosa).map((p, i) => (
          <p key={i}>{conEnfasis(p)}</p>
        ))}
      </div>

      {lineaDelMotor(turno) ? <p className="aviso-motor">{lineaDelMotor(turno)}</p> : null}

      {turno.notaDelJugador ? (
        <p className="ficha__motivo" style={{ marginTop: 'var(--paso-3)' }}>
          Dirigido: {turno.notaDelJugador}
        </p>
      ) : null}

      {!esApertura ? (
        <div className="pasaje__pie">
          <button onClick={() => acciones.rebobinar(turno.id)} disabled={ocupado}>
            volver aquí
          </button>
          <button onClick={() => acciones.regenerar(turno.id)} disabled={ocupado}>
            otra vez
          </button>
          <button onClick={() => setNotaVisible((v) => !v)} disabled={ocupado}>
            así no
          </button>
          <button onClick={() => setPorQueVisible((v) => !v)}>por qué</button>

          {variantes && variantes.total > 1 ? (
            <span className="variantes">
              <button
                aria-label="Variante anterior"
                disabled={ocupado || variantes.posicion === 0}
                onClick={() => acciones.activar(variantes.ids[variantes.posicion - 1]!)}
              >
                ‹
              </button>
              <span>
                variante {variantes.posicion + 1} de {variantes.total}
              </span>
              <button
                aria-label="Variante siguiente"
                disabled={ocupado || variantes.posicion === variantes.total - 1}
                onClick={() => acciones.activar(variantes.ids[variantes.posicion + 1]!)}
              >
                ›
              </button>
            </span>
          ) : null}
        </div>
      ) : null}

      {notaVisible ? (
        <div className="porque">
          <h4>Dile al Director qué falla</h4>
          <textarea
            rows={2}
            value={nota}
            autoFocus
            placeholder="Kaede no haría eso: es demasiado orgullosa."
            onChange={(e) => setNota(e.target.value)}
          />
          <div className="componer__fila" style={{ marginTop: 'var(--paso-3)' }}>
            <button
              className="boton-solido"
              disabled={!nota.trim() || ocupado}
              onClick={() => {
                acciones.regenerar(turno.id, nota.trim());
                setNota('');
                setNotaVisible(false);
              }}
            >
              Repetir con esta indicación
            </button>
            <button onClick={() => setNotaVisible(false)}>cancelar</button>
          </div>
        </div>
      ) : null}

      {porQueVisible ? <PorQue turno={turno} etiquetas={etiquetas} /> : null}
    </article>
  );
}
