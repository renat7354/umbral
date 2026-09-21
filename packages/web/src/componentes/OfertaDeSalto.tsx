/**
 * La oferta de corte.
 *
 * El Director cierra escenas dentro del mismo día por su cuenta —eso es solo
 * saber narrar—, pero un salto que cruza de día se ofrece en vez de
 * ejecutarse. Ahí es donde el jugador podría perder algo que le importaba: una
 * conversación a medias, alguien a quien todavía quería preguntar.
 *
 * Va en voz baja a propósito. Es una salida, no una llamada a la acción: si
 * grita, deja de ser una oferta y se convierte en lo que toca hacer.
 */
export function OfertaDeSalto({
  etiqueta,
  ocupado,
  alAceptar,
}: {
  etiqueta: string;
  ocupado: boolean;
  alAceptar: () => void;
}) {
  return (
    <div className="oferta-salto">
      <span className="oferta-salto__nota">La escena se acaba aquí.</span>
      <button className="oferta-salto__boton" disabled={ocupado} onClick={alAceptar}>
        {etiqueta} →
      </button>
    </div>
  );
}
