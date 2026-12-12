import { useEffect, useState } from 'react';
import type { RetratoEnLector } from '@umbral/shared';
import { urlRetrato } from '../lib/api.js';

/** La emoción de la variante, en palabras, para el texto alternativo. */
const EMOCIONES: Record<string, string> = {
  neutral: 'sereno',
  alegria: 'alegre',
  tristeza: 'triste',
  enfado: 'enfadado',
  miedo: 'asustado',
  sorpresa: 'sorprendido',
  enamorado: 'enamorado',
  riendo: 'riendo',
  pensativo: 'pensativo',
  combate: 'en combate',
  herido: 'herido',
};

/** Texto alternativo: «Valentina, alegre». Sin emoción conocida, solo el nombre. */
export function altRetrato(nombre: string, variante: string): string {
  const emocion = EMOCIONES[variante];
  return emocion ? `${nombre}, ${emocion}` : nombre;
}

/**
 * El retrato del personaje. Null: no pinta nada y no deja hueco. Sin imagen
 * (o si falla al cargar): una silueta del mismo tamaño, para que nada salte.
 */
export function Retrato({
  historiaId,
  alias,
  retrato,
  tamano,
  nombre,
}: {
  historiaId: string;
  alias: string;
  retrato: RetratoEnLector | null;
  tamano: 'panel' | 'ficha';
  nombre: string;
}) {
  const [fallo, setFallo] = useState(false);
  const variante = retrato?.variante;
  // Otra variante es otra imagen: el fallo de una no condena a la siguiente.
  useEffect(() => setFallo(false), [variante]);

  if (!retrato) return null;
  if (!retrato.hay || fallo) {
    return <div className={`retrato retrato--${tamano} retrato--silueta`} aria-hidden="true" />;
  }
  return (
    <img
      key={retrato.variante}
      className={`retrato retrato--${tamano}`}
      src={urlRetrato(historiaId, alias, retrato.variante)}
      alt={altRetrato(nombre, retrato.variante)}
      loading={tamano === 'ficha' ? 'lazy' : undefined}
      onError={() => setFallo(true)}
    />
  );
}
