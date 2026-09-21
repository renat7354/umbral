/**
 * Tres aperturas para no escribir desde cero.
 *
 * Al pulsar una, **entra en la caja y no se envía**. Cuesta un gesto más, y es
 * deliberado: en cuanto enviar cuesta un solo toque, ese se vuelve el camino
 * por defecto —es más barato que pensar— y a los veinte turnos el jugador está
 * eligiendo entre tres opciones que escribió el modelo en vez de estar dentro
 * de un libro.
 *
 * Obligar a que la frase pase por la caja mantiene la autoría suya aunque no
 * cambie ni una coma, porque la lee como algo que va a decir y no como un
 * botón que resuelve el turno.
 */
export function Sugerencias({
  opciones,
  alElegir,
}: {
  opciones: string[];
  alElegir: (texto: string) => void;
}) {
  if (opciones.length === 0) return null;

  return (
    <div className="sugerencias" aria-label="Formas de seguir">
      {opciones.map((texto) => (
        <button key={texto} className="sugerencias__opcion" onClick={() => alElegir(texto)}>
          {texto}
        </button>
      ))}
    </div>
  );
}
