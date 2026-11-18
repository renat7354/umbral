# Contexto para la revisión: Umbral, siguiente etapa

Fecha: 2026-11-18. Autor: Sergio Moreno. Documento escrito para revisores que no
conocen la conversación. Todo lo que aparece aquí es un dato observado o una
respuesta del usuario. Los números están medidos salvo que se diga lo contrario.

## Qué es Umbral hoy

- **Para quién y qué es.** Una aplicación web personal (PWA) de **un solo usuario**: una novela interactiva en
  español. El usuario escribe lo que hace su personaje y la app responde con un
  pasaje en prosa literaria en segunda persona.
- **Cómo funciona cada turno.** Un **Director** (Claude Sonnet 5, JSON validado)
  decide quién está y qué pasa. Después un **Narrador** (Claude Opus 5, streaming)
  escribe el pasaje. Al final, un **post-proceso** extrae hechos, sugerencias,
  fichas, cambios de relación y rumores.
- **Tecnología.** TypeScript, Fastify, React, PGlite (Postgres embebido) y Vitest.
  El código está en `packages/` y los mundos en `worlds/`. Las reglas del
  proyecto están en `CLAUDE.md`.
- **Lo que ya existe:**
  - memoria de hechos con testigos (nadie sabe lo que no vio);
  - recuperación de memoria por varias fuentes;
  - escenas y reloj de la ficción;
  - fichas con atributos, habilidades y objetos;
  - niveles de relación con el protagonista;
  - momentos «graves» que pesan el doble;
  - vínculos entre personajes;
  - rumores que viajan con reglas comprobadas en código;
  - rebobinado que deshace todo lo que hizo un turno;
  - sugerencias de acción;
  - tres mundos (un tren misterioso, un mundo isekai y un instituto de héroes
    con estudiantes menores).
- **El usuario aún no ha jugado** las últimas tres fases. Todo se ha probado con
  pruebas automáticas (538) y con partidas guionadas por el desarrollador.

## Lo que el usuario dijo (respuestas literales resumidas)

- Lo jugará cuando haya «algo sólido».
- **Sólido** = que no se olvide de las cosas y que los personajes y la historia
  evolucionen.
- De c.ai le gustaba la evolución de los personajes y la historia dinámica.
- De OOC le gustaba el diseño de cada turno, la «interfaz» que da sensación de
  progreso y de que cada acción tiene efecto (entrenar y ver subir estadísticas).
- Juega 1-2 horas al día, mañana y tarde. **Presupuesto: hasta 50 USD/mes.**
  Prefiere **menos turnos antes que peor prosa**; pide optimizar costes al máximo.
- Solo para él. No piensa en otros usuarios.
- **Romance entre adultos: sí.** El ritmo debe depender del peso emocional de lo
  que pasa, de la personalidad y de la historia del personaje; se puede creer un
  enamoramiento rápido con justificación fuerte y uno lento sin ella; caso a caso.
  La prosa lo cuenta (no corta). Límite no negociable: nunca con menores. Nota:
  el Narrador es un modelo de Anthropic con su propia política de contenido; no
  se puede garantizar contenido sexual explícito.
- Prefiere jugar a crear; puede sugerir ideas de mundos.
- Lee en móvil y ordenador, **sobre todo móvil**. La prosa pesa más que las
  imágenes; las imágenes complementan.
- Le parece aceptable que un turno tarde 40-60 s (el texto empieza a salir antes).

## Lecciones de otras aplicaciones

**OOC (ooc.ai), analizado sobre una partida real de 163 turnos del usuario y otras historias:**
- Bueno: panel de información por turno; estadísticas que suben; imágenes con
  variantes de expresión (en el 94 % de los turnos, solo 63 imágenes distintas);
  un móvil dentro de la historia con chat de clase que reacciona a lo que haces;
  galería coleccionable; /Recap con relaciones en ambos sentidos; finales con
  cartas de rareza; varias introducciones por historia; libros de conocimiento
  por palabra clave.
- Malo: el cariño se infla (dos personajes eran pareja del protagonista en 9 días
  de ficción); la memoria se inventa recuerdos (un orfanato a los 8 años que
  nunca existió); respuestas recortadas con publicidad para alargarlas; se
  cuelan instrucciones internas en el texto visible; los secretos se esparcen
  sin motivo; modelo de créditos.

**c.ai:** evolución de personajes e historia dinámica (lo bueno, según el
usuario). Problemas conocidos del género (no medidos aquí): memoria corta,
personajes que se repiten o se olvidan.

## Medidas recientes

**Coste por turno (media de los 86 turnos reales guardados):**
- Director (Sonnet 5): ~9.000 tokens de entrada y ~750 de salida, unos 2,5 centavos.
- Narrador (Opus 5): ~8.000 de entrada, ~850 de salida y ~9.300 cacheados, unos 6 centavos.
- Post-proceso, no registrado en ese coste y estimado (extractor en Sonnet 5 y
  sugerencias que hoy también van en Sonnet por un fallo de configuración): unos
  3,5 centavos.
- **Total: ~12 centavos por turno.** A 25-50 turnos al día son
  **90-180 USD/mes**, entre 2 y 3,5 veces el presupuesto.
- Precios por millón de tokens (entrada/salida): Opus 5.5 4/20; Opus 5 5/25;
  Sonnet 5 y 5.5 2/10; Haiku 5.5 0,10/0,50.

**Banco de pruebas del extractor** (20 casos de prosa real, 3 repeticiones cada uno):
- Sonnet 5 acierta un 93 % y cuesta 2,2 centavos por llamada.
- Haiku 5.5 acierta un 86 % y cuesta 0,14 centavos. A veces se salta cambios de
  relación enteros y dos veces devolvió vacío.
- Fallos de prompt comunes a los dos modelos:
  - una acusación pública solo cuenta como «grave» 1 de cada 3 veces;
  - los vínculos entre personajes casi nunca se registran;
  - un susurro hecho con un tercero delante se marca como «íntimo».
- **Sonnet guarda hechos inventados en la memoria**: «Marcus, de doce años» (tiene
  41), «Aurelia, la del bastón» (es Ysolde), «Aurelia y su hermano Oberon» (no son
  hermanos). Es el mismo tipo de fallo que el orfanato de OOC, y viola el
  criterio de «sólido».

## Hipótesis que se revisa

Umbral es una novela interactiva personal, en español y pensada sobre todo para
el móvil. La lee un solo usuario de 1 a 2 horas al día, con un objetivo de
50 USD al mes. Si hay que ajustar el gasto, se juegan menos turnos antes que
empeorar la prosa.

«Sólido» significa dos cosas: que no olvida ni se inventa recuerdos, y que los
personajes y la historia evolucionan de forma visible por lo que pasa. El
romance entre adultos está permitido, con un ritmo que depende del peso
emocional de lo ocurrido y de la personalidad e historia de cada personaje, y
nunca con menores.

La siguiente etapa tiene tres prioridades:
1. una memoria fiel;
2. bajar el coste sin tocar la prosa;
3. una versión jugable que no se toque durante una semana, para que el usuario
   la pruebe.

Hay además mejoras candidatas, sacadas de OOC: retratos con expresiones,
resumen de capítulo y un panel de progreso por turno.
