import { useState, type ReactNode } from 'react';
import type { Cambio, LineaRegistro, RegistroVisible } from '@umbral/shared';

/**
 * El registro en pantalla.
 *
 * No es una pantalla de estado: es una página de expediente, en Courier como
 * toda la maquinaria. Un número, una letra y un triángulo; nada de barras de
 * progreso, que lo convierten en un menú de inventario.
 */
export function VistaRegistro({ registro }: { registro: RegistroVisible }) {
  const cabecera = [registro.titulo, registro.afiliacion].filter(Boolean).join(' · ');

  return (
    <div className="registro">
      {cabecera ? <p className="registro__linea">{cabecera}</p> : null}
      <p className="registro__linea">
        {registro.rango ? <>Rango: {registro.rango} · </> : null}
        Estado: {registro.estado}
      </p>

      {registro.impresion ? <p className="registro__impresion">{registro.impresion}</p> : null}

      {registro.talentos ? (
        <Seccion titulo="Talento">
          <p className="registro__linea">
            {registro.talentos.map((t) => `${t.nombre} ${t.valor}`).join(' · ')}
          </p>
        </Seccion>
      ) : null}

      {registro.atributos ? (
        <Seccion titulo="Atributos">
          {registro.atributos.map((a) => (
            <FilaLinea key={a.nombre} linea={a} />
          ))}
          {registro.ranking ? <p className="registro__nota">{registro.ranking}</p> : null}
        </Seccion>
      ) : null}

      {registro.habilidades.length ? (
        <Seccion titulo="Habilidades">
          {registro.habilidades.map((h) => (
            <FilaLinea key={h.nombre} linea={h} />
          ))}
        </Seccion>
      ) : null}

      {registro.llevas.length ? (
        <Seccion titulo={registro.propio ? 'Llevas' : 'Lleva'}>
          <p className="registro__linea">{registro.llevas.join(' · ')}</p>
        </Seccion>
      ) : null}

      {registro.relaciones.length ? (
        <Seccion titulo="Relaciones">
          {registro.relaciones.map((r) => (
            <Fila
              key={r.personajeId}
              izquierda={r.nombre}
              derecha={`${r.nivel} · ${String(r.intensidad).padStart(3)} · ${r.naturaleza}`}
              cambio={r.cambio}
              motivo={r.motivo}
            />
          ))}
        </Seccion>
      ) : null}

      {registro.tiradas.length ? (
        <Seccion titulo="Tiradas">
          {registro.tiradas.map((t) => (
            <Fila
              key={t.turnoId}
              izquierda={t.clave}
              derecha={`contra ${t.contra} · ${t.resultado}`}
              cambio={null}
              motivo={t.coste ? `${t.momento} · ${t.coste}` : t.momento}
            />
          ))}
        </Seccion>
      ) : null}

      {registro.contigo ? (
        <Seccion titulo="Contigo">
          <Fila
            izquierda={registro.contigo.nivel}
            derecha={registro.contigo.naturaleza}
            cambio={registro.contigo.cambio}
            motivo={null}
          />
        </Seccion>
      ) : null}
    </div>
  );
}

function Seccion({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <section className="registro__seccion">
      <p className="etiqueta">{titulo}</p>
      {children}
    </section>
  );
}

function FilaLinea({ linea }: { linea: LineaRegistro }) {
  const derecha =
    linea.valor !== null
      ? `${linea.letra.padEnd(3)} ${String(linea.valor).padStart(3)}/100`
      : linea.aproximada
        ? `en torno a ${linea.letra}`
        : linea.letra;
  return <Fila izquierda={linea.nombre} derecha={derecha} cambio={linea.cambio} motivo={linea.motivo} />;
}

/**
 * Una fila. Si cambió hace poco, el triángulo se pulsa y enseña el momento
 * que lo causó. Si no, el motivo —cómo lo sabes— va debajo, en voz baja.
 */
function Fila({
  izquierda,
  derecha,
  cambio,
  motivo,
}: {
  izquierda: string;
  derecha: string;
  cambio: Cambio;
  motivo: string | null;
}) {
  const [abierta, setAbierta] = useState(false);

  return (
    <>
      <div className="registro__fila">
        <span className="registro__nombre">{izquierda}</span>
        <span className="registro__valor">{derecha}</span>
        {cambio ? (
          <button
            className="registro__cambio"
            data-cambio={cambio}
            aria-expanded={abierta}
            aria-label={cambio === 'sube' ? 'Ha subido: ver por qué' : 'Ha bajado: ver por qué'}
            title={cambio === 'sube' ? 'Ha subido' : 'Ha bajado'}
            onClick={() => setAbierta((v) => !v)}
          >
            {cambio === 'sube' ? '▲' : '▼'}
          </button>
        ) : (
          <span />
        )}
      </div>
      {cambio && abierta && motivo ? <p className="registro__motivo">{motivo}</p> : null}
      {!cambio && motivo ? <p className="registro__nota">{motivo}</p> : null}
    </>
  );
}
