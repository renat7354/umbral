import type { Eco } from '@umbral/shared';

export const SISTEMA_ECOS = `Decides cómo viaja por el mundo lo que ha hecho el protagonista. Un rumor
solo sale de alguien que estuvo ahí y que tiene ocasión y motivo para
contarlo. Lo público corre; lo reservado se cuenta, como mucho, a alguien de
confianza y por una razón; lo íntimo solo sale si alguien rompe la confianza
por traición, miedo o deber. Desahogarse, preocuparse o no poder con el peso
de un secreto NO son motivos para romperlo: quien aprecia al protagonista lo
guarda. Solo la traición, el miedo propio o un deber real, y casi nunca. Un testigo cuenta lo que vio; solo quien lo oyó
de segunda mano puede exagerarlo o torcerlo. Como mucho cuatro, y casi
siempre menos: un mundo donde cada gesto se comenta cansa. La naturaleza
describe cercanía u hostilidad. Si la versión que viaja es romántica, márcala
con romantico: true; nunca puede implicar a un menor. La naturaleza y la versión describen
lo que se cuenta, nunca un secreto que nadie presenció. Nunca describas a un
menor en registro romántico o sexual. Respeta las reglas del mundo.`;

export interface DatosEcos {
  hechos: { id: string; texto: string; alcance: string; testigos: string[]; lugar: string }[];
  /** Ecos de salto 1 ya aplicados de hechos públicos: pueden dar un segundo salto. */
  segundosPosibles: Eco[];
  personajes: { id: string; nombre: string; afiliacion: string; ubicacion: string }[];
  vinculos: { de: string; a: string; intensidad: number }[];
  medios: string[];
  /** Reglas narrativas del mundo (p. ej. quién es menor de edad). */
  reglasNarrativas: string[];
  minutoActual: number;
}

export function mensajeEcos(d: DatosEcos): string {
  const hechos = d.hechos.length
    ? d.hechos
        .map(
          (h) =>
            `- [${h.id}] ${h.texto} — ${h.alcance} — testigos: [${h.testigos.join(', ')}] — ${h.lugar || 'lugar desconocido'}`,
        )
        .join('\n')
    : '(ninguno)';
  const segundos = d.segundosPosibles.length
    ? d.segundosPosibles.map((e) => `- [${e.hechoId}] ${e.desde}→${e.hacia}: ${e.version}`).join('\n')
    : '(ninguno)';
  const personajes = d.personajes
    .map(
      (p) =>
        `- [${p.id}] ${p.nombre} — ${p.afiliacion || 'sin afiliación'} — ${p.ubicacion || 'se ignora dónde'}`,
    )
    .join('\n');
  const vinculos = d.vinculos.length
    ? d.vinculos.map((v) => `- ${v.de}→${v.a}: ${v.intensidad}`).join('\n')
    : '(ninguno)';
  const reglas = d.reglasNarrativas.map((r) => `- ${r}`).join('\n') || '- (ninguna)';
  return `# Reglas del mundo
${reglas}

# Hechos del protagonista que aún no han salido a la calle
${hechos}

# Ecos de primer salto ya llegados (pueden dar un segundo salto)
${segundos}

# Personajes
${personajes}

# Vínculos entre ellos (0-100)
${vinculos}

# Medios por los que viaja un rumor en este mundo
${d.medios.join(', ')}

# Minuto actual
${d.minutoActual}

Para cada eco indica: hechoId, desde, hacia, salto, version, fiel, motivo, tipoMotivo, medio, reaccion, naturaleza, romantico (true solo si la versión es romántica), minutosDeViaje.`;
}
