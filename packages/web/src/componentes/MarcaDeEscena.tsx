/**
 * La cabecera de escena.
 *
 * Aparece SOLO cuando algo cambia: una escena nueva, otro sitio, otro día.
 * Dentro de una escena la hora sigue corriendo en el panel, sin interrumpir la
 * lectura.
 *
 * Que no salga en cada turno es deliberado: seis cabeceras casi idénticas en
 * una conversación de seis turnos se vuelven ruido sobre la prosa, y esto
 * existe justo para lo contrario — marcar que el libro ha pasado página.
 */
export function MarcaDeEscena({ momento, lugar }: { momento: string; lugar: string }) {
  return (
    <div className="marca-escena" role="separator" aria-label={`${momento}. ${lugar}`}>
      <span className="marca-escena__momento">{momento}</span>
      {lugar ? <span className="marca-escena__lugar">{lugar}</span> : null}
    </div>
  );
}
