# Ecos del mundo

**Fecha:** 2026-11-17 · **Rama:** `ecos-del-mundo` · **Estado:** diseño aprobado en conversación, pendiente de revisión escrita.

## 1. Qué queremos

Que lo que hace el jugador se comente fuera de escena y que eso se note: gente
que llega sabiendo lo que hiciste, una nota bajo la puerta, el chat de clase
ardiendo. Es lo que más refuerza la sensación de que cada acción tiene efecto,
y lo que mejor funcionaba en Relic Academy (OOC).

Y que sea **verosímil**. El fallo que queremos evitar es el de OOC: un secreto
entre dos personas que al día siguiente sabe medio mundo sin explicación. Aquí
un rumor solo existe si alguien que estuvo ahí tuvo ocasión y motivo para
contarlo, y el motor lo comprueba en código, no se fía del modelo.

Y, como base, que el reparto tenga **relaciones entre sí** que cambien con lo
que les pasa, dentro y fuera de cámara (sección 6).

### No-objetivos

- Rumores entre personajes que no te implican. Solo viaja lo que hiciste tú.
- Un feed omnisciente. El panel nunca enseña lo que tu personaje no sabe.
- Ecos en cada turno. Un mundo donde cada gesto se comenta cansa.

## 2. Decisiones tomadas

| Decisión | Elección | Por qué |
|---|---|---|
| Dónde se ven | En la prosa **y** en una pestaña del panel | La prosa da la sorpresa; el panel deja repasar |
| Efecto en relaciones | Medio paso (mitad de presenciarlo, mínimo 1) | Un rumor tiñe la primera impresión, pero lo vivido pesa más |
| Deformación | Sí, a veces, solo desde el segundo salto | Da juego (desmentir, aprovechar) sin contaminar la memoria |
| Cuándo se generan | Al cerrar escena, o cada ~8 turnos en escenas largas | Los rumores viajan mientras pasa el tiempo; una llamada por escena |
| Quién los genera | Sonnet (modelo del Director) | Juzgar verosimilitud exige matiz; Haiku ya se quedó corto con el peso grave |

Principio de siempre: **el modelo dice QUÉ, el motor calcula CUÁNTO** y además
**valida que sea posible**.

## 3. El alcance de un hecho

El extractor ya produce los hechos de cada turno con sus testigos (los pone el
código: quien estaba en escena más el jugador). Se añade un campo **alcance**,
que decide el extractor mirando la prosa, solo para hechos protagonizados por el
jugador:

| Alcance | Cuándo | Ejemplo |
|---|---|---|
| `publico` | Delante de gente ajena a lo que pasa: una sala llena, la corte, una plaza, un aula | Acusar al sacerdote ante la corte |
| `reservado` | Solo los implicados y quizá uno o dos más, sin público | Contarle algo a Valentina en voz baja en un rincón |
| `intimo` | El jugador y una sola persona, a solas | Una confesión de noche en la cocina |

Por defecto, `reservado`. Los hechos que no implican al jugador no llevan
alcance y no generan ecos.

**La multitud como testigo.** En un hecho público, además de los personajes con
ficha, estuvo gente sin nombre. Se registra como un testigo especial
`__multitud__` con el lugar de la escena. Un eco de un hecho público puede salir
de la multitud ("se comenta en palacio"), y entonces llega a quien frecuente ese
lugar o tenga contacto con alguien de allí.

## 4. Reglas de propagación (las impone el motor)

Un eco es: un hecho, quién lo cuenta (`desde`), a quién (`hacia`), en qué salto
(1 o 2), con qué versión, por qué lo cuenta, por qué medio y cuándo llega.

El modelo propone ecos; el motor descarta los que no cumplen:

1. **El origen siempre es un testigo.** En salto 1, `desde` está en los testigos
   del hecho (o es `__multitud__` si el hecho es público). En salto 2, `desde`
   es el `hacia` de un eco de salto 1 ya existente del mismo hecho.
2. **`hacia` no puede ser testigo** ni ya conocer el hecho por otro eco.
3. **Saltos máximos:** público 2, reservado 1, íntimo 1.
4. **Cercanía en reservado e íntimo.** `hacia` tiene que ser cercano a `desde`,
   y el motor lo comprueba con datos: relación de `desde` hacia `hacia` en
   Simpatía o más (sección 6), o misma afiliación en la ficha. Excepción: un
   eco con `tipoMotivo` `interes` o `traicion` puede ir hacia alguien con quien
   `desde` está en Enemistad o Recelo (contarle algo a tu enemigo para
   perjudicar a otro), pero nunca hacia un desconocido sin relación ni
   afiliación.
5. **Motivo obligatorio** salvo en público: una frase de por qué lo cuenta
   ("le preocupa que vayan a por ti"). Vacío o genérico, se descarta.
6. **Íntimo, solo con ruptura de confianza.** El eco tiene que declarar un
   motivo de tipo `traicion`, `miedo` o `deber`, y como mucho un eco por hecho
   íntimo en toda la partida.
7. **Deformación solo en salto 2.** Un testigo cuenta lo que vio. Un eco de
   salto 1 con `fiel: false` se acepta pero se fuerza a fiel con la versión
   real.
8. **Tiempo de viaje.** Un eco no llega antes del cierre de la escena del hecho.
   Además, `llegaEn` (minuto del reloj) es como mínimo: salto 1 en el mismo
   lugar, +30 min; salto 1 en otro lugar, +3 h; salto 2, +12 h. El motor
   corrige al alza si el modelo propone algo más rápido.
9. **Tope:** 4 ecos por pasada. Si el modelo propone más, se quedan los 4 de
   hechos con más importancia.

**Si el jugador se lo cuenta a alguien**, esa persona es testigo del hecho
nuevo ("Tomás le contó a Marcus lo de la túnica"), con el alcance de esa
conversación. No hace falta lógica especial: es un hecho más.

## 5. La pasada de ecos

**Cuándo.** Al cerrar una escena (`ritmoFinal.escenaACerrar` en `turno.ts`) y,
si una escena pasa de 8 turnos sin pasada, en el turno 8, 16… Corre en el
postproceso, en paralelo con lo demás, así que no añade espera.

**Solo si hay material:** hechos de la escena con alcance `publico` o
`reservado` (los íntimos entran solo si alguno tiene ya un motivo de ruptura
plausible; ver regla 6), o ecos de salto 1 pendientes de un posible salto 2.
Si no hay nada, no se llama al modelo.

**Entrada al modelo:** los hechos candidatos con sus testigos y alcance; los
personajes con ficha, su afiliación, ubicación y relación con los testigos;
los ecos de salto 1 existentes; el formato de ecos del mundo.

**Salida (Zod, todos los campos obligatorios):**

```ts
ecos: {
  hechoId: string;
  desde: string;            // personajeId o '__multitud__'
  hacia: string;            // personajeId
  salto: 1 | 2;
  version: string;          // lo que se cuenta, en una frase
  fiel: boolean;
  motivo: string;           // por qué lo cuenta
  tipoMotivo: 'chisme' | 'preocupacion' | 'interes' | 'traicion' | 'miedo' | 'deber';
  medio: string;            // "en las cocinas", "nota", "chat de clase"
  reaccion: 'sube' | 'baja';  // cómo le sienta a quien lo oye
  naturaleza: string;       // "te cree imprudente"
  minutosDeViaje: number;
}[]
```

Los campos son obligatorios en el esquema a propósito: con el peso grave vimos
que un campo opcional el modelo lo omite.

**Qué hace el motor con cada eco aceptado** (con `registrarCambio` antes, para
que el rebobinado lo deshaga):

1. Lo guarda en la tabla `eco`.
2. Cuando llega (reloj ≥ `llegaEn`), lo aplica: añade a `hacia` como conocedor
   del hecho por rumor y mueve su relación con el jugador
   `max(1, round(cambioRelacion(valor, reaccion) / 2))` con signo, actualizando
   naturaleza y motivo ("oyó que…").

## 6. Relaciones entre personajes

Base de los ecos y valor por sí mismas: el reparto tiene vínculos entre sí que
cambian con lo que les pasa. Más ligero que la relación del jugador.

**Modelo.** La tabla `relacion` ya admite `de_id`/`a_id` arbitrarios; se usa
tal cual. Misma escala 0-100 y mismos niveles (Enemistad … Vínculo) que la del
jugador. Dirigida: Marcus → Haruto y Haruto → Marcus son filas distintas. Solo
existe la fila si hay vínculo: la mayoría de los pares no se conocen. Sin peso
grave y sin ficha propia.

**Siembra.** Campo nuevo opcional en cada personaje de `personajes.json`:

```json
"vinculos": [
  { "con": "oberon", "intensidad": 30, "naturaleza": "le debe el puesto y no se lo perdona" }
]
```

Se cargan al crear la partida. Se rellenan para los tres mundos a partir de
biblias y expedientes, sin inventar nada que contradiga lo escrito.

**En escena.** El extractor gana `entreEllos: { deId, aId, direccion, naturaleza,
motivo }[]`, todos obligatorios, como mucho 3 por turno, solo entre personajes
presentes y solo si la prosa lo enseña. El motor aplica `cambioRelacion(valor,
direccion)` (paso normal) desde el valor existente o 50 si no había fila.

**Fuera de cámara.** Cuando el Director avanza un hilo puede declarar
`relacionesDelHilo` con la misma forma, solo entre participantes del hilo,
como mucho 2 por turno. Es lo que hace que el mundo cambie sin el jugador.

**Cómo se nota.**

- Narrador: para cada par de presentes con vínculo, una línea en palabras:
  *Ysolde con Oberon: recelo, le debe el puesto.* Nunca cifras. Que se vea en
  quién se pone al lado de quién, quién interrumpe, quién evita mirar.
- Director: los vínculos entre candidatos, con cifra (él sí las ve), para
  casting y conflicto.
- Ecos: regla 4 de la sección 4.

**Lo que ve el jugador.** En la ficha ajena, sección «Sus vínculos», en
palabras, sin cifras, solo de vínculos **observados**: una fila se marca como
observada cuando se movió en una escena con el jugador presente, o cuando
aparece en un hecho cuyo testigo es el jugador. Además, con conocimiento > 60
de ese personaje se ven también sus vínculos sembrados (lo que sabría quien lo
conoce bien). Columna nueva `relacion.observada boolean DEFAULT false`.

**Rebobinado:** `registrarCambio` antes de cada escritura, como todo.

## 7. Cómo se ve

### En la prosa

- **Narrador.** Para cada personaje presente que conoce algún hecho por rumor,
  una línea en palabras: *Ha oído, por Pip, que le escupiste al sumo sacerdote
  (versión exagerada; en realidad lo acusaste de mentir). Le parece una
  imprudencia.* Que se note en el trato; que lo diga, lo insinúe o se lo calle
  según su carácter. Nunca cifras.
- **Director.** Ve los ecos que han llegado como motivo posible de casting
  ("Kestrel te busca porque oyó lo del templo") y puede decidir que un eco
  **te alcance a ti**: nueva salida opcional `ecoAlJugador: { ecoId, medio }`
  (nota, cuchicheo oído, mensaje). El Narrador lo escribe en la escena.
- Un personaje que cree la versión falsa actúa sobre ella. Aclararle la verdad
  es un momento normal de relación, con su movimiento propio.

### En el panel: pestaña «Lo que se dice»

- Muestra solo ecos que **te han llegado**: los que el Director hizo llegar con
  `ecoAlJugador`, y los que un personaje mencionó en escena (el extractor marca
  `ecosMencionados: ecoId[]` cuando la prosa enseña que alguien lo sabe).
- Cada entrada: medio, quién lo cuenta, la versión que circula. Si la versión
  es falsa, una marca discreta: *eso no es lo que pasó*.
- Punto de latón cuando entra algo nuevo, como el registro.
- Cabecera y estilo según el **formato de ecos** del mundo.

### Formato por mundo

Nuevo bloque opcional en `mundo.json`:

```json
"ecos": {
  "titulo": "Lo que se dice en palacio",
  "medios": ["habladurías de las cocinas", "nota bajo la puerta", "cuchicheo en la galería"]
}
```

- La Séptima Invocación: habladurías de palacio y notas.
- U.A.: el chat de clase y los pasillos.
- El último tren: mensajes y conversaciones del vagón.
- Sin bloque: "Lo que se dice", habladurías y notas.

## 8. Datos

```sql
ALTER TABLE hecho ADD COLUMN IF NOT EXISTS alcance text
  CHECK (alcance IN ('publico', 'reservado', 'intimo'));

CREATE TABLE IF NOT EXISTS eco (
  id              text PRIMARY KEY,
  historia_id     text NOT NULL REFERENCES historia(id) ON DELETE CASCADE,
  hecho_id        text NOT NULL REFERENCES hecho(id) ON DELETE CASCADE,
  turno_origen_id text REFERENCES turno(id) ON DELETE CASCADE,
  desde           text NOT NULL,
  hacia           text NOT NULL,
  salto           int  NOT NULL CHECK (salto IN (1, 2)),
  version         text NOT NULL,
  fiel            boolean NOT NULL,
  motivo          text NOT NULL,
  tipo_motivo     text NOT NULL,
  medio           text NOT NULL,
  reaccion        text NOT NULL CHECK (reaccion IN ('sube', 'baja')),
  naturaleza      text NOT NULL,
  llega_en        int  NOT NULL,          -- minuto del reloj
  aplicado        boolean NOT NULL DEFAULT false,
  al_jugador_en   int,                    -- índice del turno en que te llegó; null si no
  UNIQUE (historia_id, hecho_id, hacia)
);
```

Las partidas existentes no necesitan migración: sus hechos quedan sin alcance
y no generan ecos; los nuevos sí.

API: `GET /api/historias/:id/ecos` devuelve solo los ecos con `al_jugador_en`
no nulo. `HistoriaCompleta` gana `ecosNovedad: boolean`.

## 9. Errores

- Si la pasada falla (red, esquema), el turno sigue siendo válido y se
  reintenta en el siguiente cierre de escena con los mismos hechos. Un eco
  perdido es poco grave; un turno perdido, mucho.
- Ecos descartados por las reglas se apuntan en el log del servidor con la
  regla incumplida, para poder afinar el prompt.

## 10. Pruebas

**Unitarias del validador** (cada una debe ser rechazada o corregida):

- eco cuyo `desde` no es testigo;
- hecho reservado con salto 2;
- hecho íntimo sin `tipoMotivo` de ruptura, o un segundo eco del mismo íntimo;
- reservado hacia alguien sin cercanía;
- salto 1 deformado (se fuerza a fiel);
- `minutosDeViaje` por debajo del mínimo (se corrige al alza);
- `hacia` que ya es testigo;
- más de 4 ecos (se recorta por importancia).

**Relaciones entre personajes:** la siembra carga los vínculos de
`personajes.json`; `entreEllos` con un ausente se descarta; más de 3 se
recortan; `relacionesDelHilo` fuera de los participantes se descarta; «Sus
vínculos» no enseña un vínculo no observado con conocimiento ≤ 60; el
Narrador recibe la línea del par presente y nunca una cifra; el rebobinado lo
deshace.

**De motor:** el medio paso en la relación; que el eco no se aplica antes de
`llegaEn`; que el rebobinado lo deshace; que el endpoint nunca devuelve un eco
que no te ha llegado; que sin material no se llama al modelo.

**Partida real** en La Séptima Invocación:

1. Acusar al sacerdote ante la corte (público).
2. Confesarle algo a Valentina a solas (íntimo).
3. Salto de tiempo y escena con alguien ausente (Corvin o Kestrel).

Se da por buena si el ausente sabe lo público y se nota en su trato, el
secreto no ha salido de Valentina, y cualquier versión deformada aparece
marcada en el panel. Para las relaciones entre personajes: en la escena de la
corte, Ysolde y Oberon se tratan según su vínculo sembrado, y algo que pase
entre dos personajes (Marcus defendiendo a Haruto, por ejemplo) mueve su fila
y aparece en «Sus vínculos».

## 11. Fuera de alcance, para después

- Rumores entre personajes que no te implican.
- Que tú lances un rumor a propósito ("hago correr la voz de que…"). Encaja
  con este diseño como hecho con alcance público, pero merece su propio
  pulido.
- Que los ecos sobre un tercero muevan relaciones entre personajes (un rumor
  sobre Valentina que cambie lo que Marcus piensa de ella).

## 12. Orden de implementación

1. **Relaciones entre personajes** (sección 6): siembra, `entreEllos`,
   `relacionesDelHilo`, Narrador, Director, «Sus vínculos». Se puede probar y
   unir por sí sola.
2. **Ecos** (secciones 3-5 y 7): alcance, validador, pasada, aplicación,
   prosa, panel, formatos por mundo.
