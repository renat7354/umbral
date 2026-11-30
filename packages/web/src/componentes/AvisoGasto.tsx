import { useEffect } from 'react';

/** Una línea en la esquina inferior. Se va sola a los 8 s o al tocarla. Nunca bloquea. */
export function AvisoGasto({ mensaje, alCerrar }: { mensaje: string | null; alCerrar: () => void }) {
  useEffect(() => {
    if (!mensaje) return;
    const t = setTimeout(alCerrar, 8000);
    return () => clearTimeout(t);
  }, [mensaje, alCerrar]);
  if (!mensaje) return null;
  return (
    <button type="button" className="aviso-gasto" role="status" aria-live="polite" onClick={alCerrar}>
      {mensaje}
    </button>
  );
}
