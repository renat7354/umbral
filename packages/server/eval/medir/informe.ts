/** El informe de G7 en Markdown. Pura: recibe las medidas y devuelve el texto. */

import type { FraseMarcada } from './protagonista.js';
import type { NombreAdelantado } from './nombres.js';
import { muestraRepartida } from './protagonista.js';

export interface MedidaHistoria {
  historiaId: string;
  mundoId: string;
  turnos: number;
  frasesMarcadas: FraseMarcada[];
  entradasConTentativa: number;
  entradas: number;
  nombres: NombreAdelantado[];
  racha: { maxima: number; rachas: number[] };
}

const TAMANO_MUESTRA = 40;

function celda(texto: string): string {
  return texto.replace(/\|/g, '\\|').replace(/\n/g, ' ');
}

export function montarInforme(medidas: MedidaHistoria[], nBucle: number): string {
  const l: string[] = [];
  const turnos = medidas.reduce((s, m) => s + m.turnos, 0);
  l.push('# Informe de F6: medir antes de construir', '');
  l.push(`Historias: ${medidas.length}. Turnos de las ramas activas: ${turnos}.`, '');

  l.push('## 1. Frases que se apoderan del protagonista', '');
  l.push('Versión reducida de R1: verbo de voluntad o de mente en segunda persona que el jugador no escribió.', '');
  l.push('| Historia | Mundo | Turnos | Frases marcadas | Por turno |', '|---|---|---|---|---|');
  for (const m of medidas) {
    const porTurno = m.turnos ? (m.frasesMarcadas.length / m.turnos).toFixed(2) : '0';
    l.push(`| ${m.historiaId} | ${m.mundoId} | ${m.turnos} | ${m.frasesMarcadas.length} | ${porTurno} |`);
  }
  l.push('');

  l.push('## 2. Nombres antes de la presentación', '');
  l.push('| Mundo | Personaje | Apariciones antes | Turnos | Turno de presentación |', '|---|---|---|---|---|');
  for (const m of medidas) {
    for (const n of m.nombres) {
      l.push(
        `| ${m.mundoId} | ${n.nombre} | ${n.apariciones} | ${n.turnosConAparicion} | ${n.turnoPresentacion ?? 'nunca'} |`,
      );
    }
  }
  l.push('');

  l.push('## 3. Rachas sin señal de avance', '');
  const todas = medidas.flatMap((m) => m.racha.rachas);
  const maxima = todas.length ? Math.max(...todas) : 0;
  l.push(`- racha máxima: ${maxima}`);
  l.push(`- rachas por encima de N_bucle = ${nBucle}: ${todas.filter((r) => r > nBucle).length}`);
  l.push(`- todas las rachas: ${todas.join(', ') || 'ninguna'}`, '');

  l.push('## 4. Entradas con tentativa', '');
  const conTentativa = medidas.reduce((s, m) => s + m.entradasConTentativa, 0);
  const entradas = medidas.reduce((s, m) => s + m.entradas, 0);
  l.push(`${conTentativa} de ${entradas} entradas del jugador tienen un verbo de tentativa.`, '');

  l.push('## Muestra para revisar a mano', '');
  l.push('Marca en «¿Se apodera?» sí o no. Sirve para estimar los falsos positivos de R1.', '');
  l.push('| Frase | Entrada | Formas | ¿Se apodera? |', '|---|---|---|---|');
  const muestra = muestraRepartida(
    medidas.flatMap((m) => m.frasesMarcadas),
    TAMANO_MUESTRA,
  );
  for (const f of muestra) l.push(`| ${celda(f.frase)} | ${celda(f.entrada)} | ${f.formas.join(', ')} |  |`);
  l.push('');

  l.push('## Decisión por fase (la escribe el autor)', '');
  l.push('Para cada fase: «se construye entera» o «se reduce a …».', '');
  for (const fase of ['F7', 'F8', 'F9', 'F10', 'F11']) l.push(`- ${fase}:`);
  l.push('');
  return l.join('\n');
}
