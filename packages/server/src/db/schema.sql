-- ---------------------------------------------------------------------------
-- Umbral — esquema
--
-- El mismo SQL corre en PGlite (desarrollo, Postgres embebido) y en Neon
-- (producción). Todo es idempotente: aplicarlo dos veces no rompe nada.
-- ---------------------------------------------------------------------------

CREATE EXTENSION IF NOT EXISTS vector;

-- --- El mundo -------------------------------------------------------------

CREATE TABLE IF NOT EXISTS mundo (
  id                text PRIMARY KEY,
  nombre            text NOT NULL,
  premisa           text NOT NULL,
  biblia            text NOT NULL,
  tono              text NOT NULL,
  estilo_visual     jsonb NOT NULL DEFAULT '{}'::jsonb,
  escena_inicial    text NOT NULL,
  ejemplo_jugador   jsonb NOT NULL DEFAULT '{"nombre":"","descripcion":""}'::jsonb,
  elenco_inicial    jsonb NOT NULL DEFAULT '[]'::jsonb,
  lugar_inicial     text NOT NULL DEFAULT '',
  reglas_narrativas jsonb NOT NULL DEFAULT '[]'::jsonb,
  calendario        jsonb
);

-- La ficha en dos niveles: `resena` siempre viaja en el contexto del Director,
-- `expediente` solo se carga para quien actúa. Un personaje dormido tiene
-- reseña y no expediente: existe y el Director lo ve, pero no ha costado nada.
CREATE TABLE IF NOT EXISTS personaje (
  id           text PRIMARY KEY,
  mundo_id     text NOT NULL REFERENCES mundo(id) ON DELETE CASCADE,
  nombre       text NOT NULL,
  resena       text NOT NULL,
  expediente   text,
  situacion    text NOT NULL DEFAULT 'dormido'
               CHECK (situacion IN ('dormido', 'despierto', 'retirado')),
  rasgos       jsonb NOT NULL DEFAULT '[]'::jsonb,
  ancla_visual text
);

CREATE INDEX IF NOT EXISTS idx_personaje_mundo ON personaje(mundo_id);

-- --- La partida -----------------------------------------------------------

CREATE TABLE IF NOT EXISTS historia (
  id                  text PRIMARY KEY,
  mundo_id            text NOT NULL REFERENCES mundo(id) ON DELETE CASCADE,
  titulo              text NOT NULL,
  nombre_jugador      text NOT NULL,
  descripcion_jugador text NOT NULL,
  -- Hoja de la rama activa. Sin clave foránea: sería circular con `turno`.
  turno_actual_id     text,
  reloj_narrativo     text NOT NULL DEFAULT '',
  creada_en           timestamptz NOT NULL DEFAULT now()
);

-- Un árbol, no una lista. Rebobinar no borra: abre una rama hermana.
CREATE TABLE IF NOT EXISTS turno (
  id                text PRIMARY KEY,
  historia_id       text NOT NULL REFERENCES historia(id) ON DELETE CASCADE,
  padre_id          text REFERENCES turno(id) ON DELETE CASCADE,
  indice            integer NOT NULL,
  entrada_jugador   text NOT NULL DEFAULT '',
  prosa             text NOT NULL DEFAULT '',
  decision_director jsonb,
  nota_del_jugador  text,
  coste             jsonb,
  creado_en         timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_turno_historia ON turno(historia_id);
CREATE INDEX IF NOT EXISTS idx_turno_padre    ON turno(padre_id);

-- En quién se ha convertido, separado de quién es.
CREATE TABLE IF NOT EXISTS personaje_estado (
  personaje_id     text NOT NULL REFERENCES personaje(id) ON DELETE CASCADE,
  historia_id      text NOT NULL REFERENCES historia(id) ON DELETE CASCADE,
  ubicacion        text,
  situacion_actual text NOT NULL DEFAULT '',
  ultima_aparicion integer NOT NULL DEFAULT -1,
  PRIMARY KEY (personaje_id, historia_id)
);

-- --- La memoria -----------------------------------------------------------

-- Un hecho se extrae UNA VEZ del texto original y no vuelve a comprimirse.
CREATE TABLE IF NOT EXISTS hecho (
  id              text PRIMARY KEY,
  historia_id     text NOT NULL REFERENCES historia(id) ON DELETE CASCADE,
  turno_origen_id text REFERENCES turno(id) ON DELETE CASCADE,
  texto           text NOT NULL,
  importancia     integer NOT NULL DEFAULT 3 CHECK (importancia BETWEEN 1 AND 5),
  -- Los anclados entran siempre, sin pasar por ninguna búsqueda.
  anclado         boolean NOT NULL DEFAULT false,
  -- Contradicción resuelta: se marca, no se borra. Nada se pierde por viejo.
  superado_por    text,
  entidades       jsonb NOT NULL DEFAULT '[]'::jsonb,
  -- 1536 = text-embedding-3-small de OpenAI. Nulo mientras no haya proveedor
  -- de embeddings: las otras tres fuentes de recuperación siguen funcionando.
  embedding       vector(1536),
  creado_en       timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_hecho_historia ON hecho(historia_id);
CREATE INDEX IF NOT EXISTS idx_hecho_anclado  ON hecho(historia_id, anclado)
  WHERE anclado = true;
CREATE INDEX IF NOT EXISTS idx_hecho_turno    ON hecho(turno_origen_id);

-- Quién presenció qué. Un personaje no sabe lo que pasó donde no estaba.
CREATE TABLE IF NOT EXISTS hecho_testigo (
  hecho_id     text NOT NULL REFERENCES hecho(id) ON DELETE CASCADE,
  personaje_id text NOT NULL,
  PRIMARY KEY (hecho_id, personaje_id)
);

CREATE INDEX IF NOT EXISTS idx_testigo_personaje ON hecho_testigo(personaje_id);

-- Cómo avanza el mundo cuando el jugador no está mirando.
CREATE TABLE IF NOT EXISTS hilo (
  id             text PRIMARY KEY,
  historia_id    text NOT NULL REFERENCES historia(id) ON DELETE CASCADE,
  titulo         text NOT NULL,
  descripcion    text NOT NULL,
  participantes  jsonb NOT NULL DEFAULT '[]'::jsonb,
  estado         text NOT NULL DEFAULT 'abierto'
                 CHECK (estado IN ('abierto', 'latente', 'cerrado')),
  siguiente_paso text NOT NULL DEFAULT '',
  urgencia       integer NOT NULL DEFAULT 3 CHECK (urgencia BETWEEN 0 AND 10),
  ultimo_avance  integer NOT NULL DEFAULT -1
);

CREATE INDEX IF NOT EXISTS idx_hilo_historia ON hilo(historia_id);

CREATE TABLE IF NOT EXISTS relacion (
  id            text PRIMARY KEY,
  historia_id   text NOT NULL REFERENCES historia(id) ON DELETE CASCADE,
  de_id         text NOT NULL,
  a_id          text NOT NULL,
  naturaleza    text NOT NULL,
  intensidad    integer NOT NULL DEFAULT 5 CHECK (intensidad BETWEEN 0 AND 10),
  nota_reciente text NOT NULL DEFAULT '',
  UNIQUE (historia_id, de_id, a_id)
);

-- `consolidado = false` es una grieta: el golpe se dio, pero el cambio aún no
-- ha cuajado. Solo un suceso posterior sobre el mismo rasgo lo consolida.
CREATE TABLE IF NOT EXISTS suceso_formativo (
  id             text PRIMARY KEY,
  personaje_id   text NOT NULL REFERENCES personaje(id) ON DELETE CASCADE,
  historia_id    text NOT NULL REFERENCES historia(id) ON DELETE CASCADE,
  turno_id       text NOT NULL REFERENCES turno(id) ON DELETE CASCADE,
  suceso         text NOT NULL,
  efecto_interno text NOT NULL DEFAULT '',
  rasgo          text NOT NULL,
  direccion      text NOT NULL CHECK (direccion IN ('sube', 'baja')),
  consolidado    boolean NOT NULL DEFAULT false,
  creado_en      timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_formativo_personaje
  ON suceso_formativo(personaje_id, historia_id);
CREATE INDEX IF NOT EXISTS idx_formativo_turno ON suceso_formativo(turno_id);

-- --- La escena ------------------------------------------------------------

-- Una escena tiene identidad propia porque es la unidad de ritmo: un propósito
-- declarado, una condición de salida, y un contador de cuánto lleva durando.
-- Sin eso el motor no sabe cortar, y una conversación de pasillo se come media
-- sesión sin que nada la detenga.
CREATE TABLE IF NOT EXISTS escena (
  id                text PRIMARY KEY,
  historia_id       text NOT NULL REFERENCES historia(id) ON DELETE CASCADE,
  indice            integer NOT NULL,
  titulo            text NOT NULL DEFAULT '',
  lugar             text NOT NULL DEFAULT '',
  proposito         text NOT NULL DEFAULT '',
  condicion_salida  text NOT NULL DEFAULT '',
  minuto_inicio     bigint NOT NULL DEFAULT 0,
  minuto_fin        bigint,
  estado            text NOT NULL DEFAULT 'abierta'
                    CHECK (estado IN ('abierta', 'cerrada'))
);

CREATE INDEX IF NOT EXISTS idx_escena_historia ON escena(historia_id);

-- --- El rebobinado exacto -------------------------------------------------

-- Sin esta tabla, rebobinar borraría el texto pero la partida seguiría
-- arrastrando las consecuencias de algo que ya no ocurrió.
CREATE TABLE IF NOT EXISTS efecto_turno (
  id             text PRIMARY KEY,
  turno_id       text NOT NULL REFERENCES turno(id) ON DELETE CASCADE,
  tabla          text NOT NULL,
  fila_id        text NOT NULL,
  operacion      text NOT NULL CHECK (operacion IN ('insercion', 'actualizacion')),
  -- Estado anterior completo de la fila. Nulo si fue una inserción.
  valor_anterior jsonb,
  -- Estado posterior, sellado al cerrar el turno. Es lo que permite REHACER,
  -- y con ello hojear entre variantes: para saltar de una rama a otra se
  -- deshace hacia el ancestro común y se rehace hacia la rama destino.
  valor_nuevo    jsonb,
  orden          serial
);

CREATE INDEX IF NOT EXISTS idx_efecto_turno ON efecto_turno(turno_id);

-- ---------------------------------------------------------------------------
-- Cambios posteriores
--
-- Todo lo de arriba es CREATE TABLE IF NOT EXISTS, que sobre una base ya
-- creada no hace absolutamente nada. Una columna añadida más tarde al bloque
-- de arriba llega a las instalaciones nuevas y NO a las que ya existen, y el
-- fallo aparece más tarde y en otro sitio: un INSERT que se queja de una
-- columna que en el fichero está a la vista.
--
-- Por eso cada columna añadida después del esquema inicial se repite aquí como
-- ALTER idempotente. Se aplican en cada arranque y no cuesta nada.
-- ---------------------------------------------------------------------------

ALTER TABLE mundo ADD COLUMN IF NOT EXISTS
  elenco_inicial jsonb NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE mundo ADD COLUMN IF NOT EXISTS
  lugar_inicial text NOT NULL DEFAULT '';
ALTER TABLE mundo ADD COLUMN IF NOT EXISTS
  ejemplo_jugador jsonb NOT NULL DEFAULT '{"nombre":"","descripcion":""}'::jsonb;

ALTER TABLE efecto_turno ADD COLUMN IF NOT EXISTS valor_nuevo jsonb;

-- Cuándo empieza una partida en este mundo y cómo se llaman sus meses. Nulo en
-- las filas anteriores: el repositorio les da el calendario por defecto.
ALTER TABLE mundo ADD COLUMN IF NOT EXISTS calendario jsonb;

-- Para qué sirve la escena de apertura. Sin esto los primeros turnos de toda
-- partida corrían sin propósito, porque el Director solo se lo pone a las
-- escenas que abre él y la primera no la abre.
ALTER TABLE mundo ADD COLUMN IF NOT EXISTS proposito_inicial text NOT NULL DEFAULT '';
ALTER TABLE mundo ADD COLUMN IF NOT EXISTS condicion_salida_inicial text NOT NULL DEFAULT '';

-- El reloj diegético: un entero, los minutos desde que empezó la partida.
ALTER TABLE historia ADD COLUMN IF NOT EXISTS reloj_minuto bigint NOT NULL DEFAULT 0;
ALTER TABLE historia ADD COLUMN IF NOT EXISTS clima text NOT NULL DEFAULT '';

-- Sin clave foránea, por el mismo motivo que `historia.turno_actual_id`: la
-- escena se registra como efecto del turno que la abre, así que el turno tiene
-- que existir antes que ella, y la referencia sería circular.
ALTER TABLE turno ADD COLUMN IF NOT EXISTS escena_id text;
ALTER TABLE turno ADD COLUMN IF NOT EXISTS sugerencias jsonb;

-- El minuto del reloj al cerrar cada pasaje. El reloj de la historia es un
-- número que se mueve, y sin esto los pasajes anteriores no saben qué hora
-- era. Nulo en los turnos que se escribieron antes.
ALTER TABLE turno ADD COLUMN IF NOT EXISTS minuto integer;
-- Dónde acaba el protagonista el pasaje, según la extracción. Null = no consta.
ALTER TABLE turno ADD COLUMN IF NOT EXISTS lugar_final text;
-- F9: lo que la puerta de salida anotó del pasaje (rechazos o corte). Null = pasó limpio. Nunca sale hacia el jugador.
ALTER TABLE turno ADD COLUMN IF NOT EXISTS puerta jsonb;

CREATE INDEX IF NOT EXISTS idx_turno_escena ON turno(escena_id);

-- --- El registro ------------------------------------------------------------
--
-- Todo por partida: dos historias en el mismo mundo evolucionan a sus
-- personajes por separado. `personaje_id` no lleva clave foránea porque el
-- jugador también tiene ficha y no es una fila de `personaje`: es '__jugador__'.

CREATE TABLE IF NOT EXISTS ficha (
  historia_id  text NOT NULL REFERENCES historia(id) ON DELETE CASCADE,
  personaje_id text NOT NULL,
  titulo       text NOT NULL DEFAULT '',
  afiliacion   text NOT NULL DEFAULT '',
  -- Etiqueta corta: sin heridas, herida, agotada.
  estado       text NOT NULL DEFAULT 'sin heridas',
  dinero       integer NOT NULL DEFAULT 0 CHECK (dinero >= 0),
  -- Cuánto sabe el jugador de esta persona. Afina lo que su ficha enseña.
  conocimiento integer NOT NULL DEFAULT 0 CHECK (conocimiento BETWEEN 0 AND 100),
  PRIMARY KEY (historia_id, personaje_id)
);

-- Tabla y no JSON: el ranking compara entre personajes.
CREATE TABLE IF NOT EXISTS atributo (
  historia_id   text NOT NULL REFERENCES historia(id) ON DELETE CASCADE,
  personaje_id  text NOT NULL,
  clave         text NOT NULL,
  valor         integer NOT NULL CHECK (valor BETWEEN 0 AND 100),
  base          integer NOT NULL CHECK (base BETWEEN 0 AND 100),
  -- Cómo lo sabe el jugador: "lo viste sostener el escudo veinte minutos".
  evidencia     text NOT NULL DEFAULT '',
  -- Índice del turno del último cambio. Nulo si nunca se ha movido.
  ultimo_cambio integer,
  PRIMARY KEY (historia_id, personaje_id, clave)
);

CREATE TABLE IF NOT EXISTS talento (
  historia_id  text NOT NULL REFERENCES historia(id) ON DELETE CASCADE,
  personaje_id text NOT NULL,
  clave        text NOT NULL,
  valor        integer NOT NULL CHECK (valor BETWEEN 1 AND 10),
  PRIMARY KEY (historia_id, personaje_id, clave)
);

CREATE TABLE IF NOT EXISTS habilidad (
  id                 text PRIMARY KEY,
  historia_id        text NOT NULL REFERENCES historia(id) ON DELETE CASCADE,
  personaje_id       text NOT NULL,
  nombre             text NOT NULL,
  descripcion        text NOT NULL DEFAULT '',
  valor              integer NOT NULL CHECK (valor BETWEEN 0 AND 100),
  procedencia        text NOT NULL DEFAULT '',
  adquirida_en_turno integer NOT NULL DEFAULT 0,
  ultimo_cambio      integer
);

CREATE INDEX IF NOT EXISTS idx_habilidad_personaje ON habilidad(historia_id, personaje_id);

-- Los objetos no se borran al perderlos: se marcan. Así el rebobinado los
-- recupera y la ficha puede contar qué tuviste.
CREATE TABLE IF NOT EXISTS objeto (
  id                text PRIMARY KEY,
  historia_id       text NOT NULL REFERENCES historia(id) ON DELETE CASCADE,
  poseedor_id       text NOT NULL,
  nombre            text NOT NULL,
  descripcion       text NOT NULL DEFAULT '',
  cantidad          integer NOT NULL DEFAULT 1 CHECK (cantidad >= 1),
  obtenido_en_turno integer NOT NULL DEFAULT 0,
  perdido_en_turno  integer
);

CREATE INDEX IF NOT EXISTS idx_objeto_poseedor ON objeto(historia_id, poseedor_id);

-- Qué define cada mundo: ejes de atributos, bandas, rangos, moneda.
ALTER TABLE mundo ADD COLUMN IF NOT EXISTS sistema jsonb;

-- Los rasgos se mudan a la partida. Nulo = todavía los del mundo.
ALTER TABLE personaje_estado ADD COLUMN IF NOT EXISTS rasgos jsonb;

-- F7: el turno en que el personaje fue presentado al protagonista (nulo = aún no).
ALTER TABLE personaje_estado ADD COLUMN IF NOT EXISTS presentado_en_turno text;

-- Para los triángulos de la ficha: cuándo y hacia dónde se movió por última vez.
ALTER TABLE relacion ADD COLUMN IF NOT EXISTS ultimo_cambio integer;
ALTER TABLE relacion ADD COLUMN IF NOT EXISTS ultima_direccion text;

-- Migraciones que solo pueden correr una vez: las que transforman datos.
CREATE TABLE IF NOT EXISTS migracion (
  nombre      text PRIMARY KEY,
  aplicada_en timestamptz NOT NULL DEFAULT now()
);

-- Vínculos entre personajes: si el jugador los ha podido ver.
ALTER TABLE relacion ADD COLUMN IF NOT EXISTS observada boolean NOT NULL DEFAULT false;
CREATE INDEX IF NOT EXISTS idx_relacion_de ON relacion(historia_id, de_id);

-- Ecos: hasta dónde puede viajar lo que hizo el jugador.
ALTER TABLE hecho ADD COLUMN IF NOT EXISTS alcance text
  CHECK (alcance IN ('publico', 'reservado', 'intimo'));
ALTER TABLE hecho ADD COLUMN IF NOT EXISTS ecos_revisado boolean NOT NULL DEFAULT false;

-- Ecos: lo que se dice del jugador cuando no está delante.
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
  llega_en        int  NOT NULL,
  aplicado        boolean NOT NULL DEFAULT false,
  al_jugador_en   int,
  UNIQUE (historia_id, hecho_id, hacia)
);
CREATE INDEX IF NOT EXISTS idx_eco_historia ON eco(historia_id, aplicado, llega_en);

-- Cómo llama cada mundo a los rumores y por dónde llegan. Nulo = el formato por defecto.
ALTER TABLE mundo ADD COLUMN IF NOT EXISTS ecos jsonb;

-- Relaciones nacidas solo de un rumor: la ficha propia no las enseña hasta que algo en escena las toca.
ALTER TABLE relacion ADD COLUMN IF NOT EXISTS por_rumor boolean NOT NULL DEFAULT false;

-- Cómo le llegó el eco al protagonista (no la cadena desde→hacia).
ALTER TABLE eco ADD COLUMN IF NOT EXISTS al_jugador_medio text;
ALTER TABLE eco ADD COLUMN IF NOT EXISTS al_jugador_quien text;

-- Una fila por cada intento de llamada al modelo. Sin claves foráneas: el gasto
-- sobrevive aunque se borre la partida. Rebobinar no la toca.
CREATE TABLE IF NOT EXISTS llamada_modelo (
  id              text PRIMARY KEY,
  -- Orden de inserción: los ids son aleatorios y creado_en puede empatar.
  serie           bigserial,
  historia_id     text,
  turno_id        text,
  paso            text NOT NULL,
  modelo          text NOT NULL,
  intento         integer NOT NULL DEFAULT 1,
  repeticion      boolean NOT NULL DEFAULT false,
  ok              boolean NOT NULL,
  motivo_error    text,
  entrada         integer NOT NULL DEFAULT 0,
  salida          integer NOT NULL DEFAULT 0,
  cache_lectura   integer NOT NULL DEFAULT 0,
  cache_escritura integer NOT NULL DEFAULT 0,
  ms              integer NOT NULL DEFAULT 0,
  creado_en       timestamptz NOT NULL DEFAULT now()
);
-- Repite PASOS_LLAMADA de llm/provider.ts; una prueba lo comprueba.
-- La restricción lleva nombre para poder cambiarla en una base existente (F8: 'arbitro'; F8b: 'reparto'; F10: 'resuelto'; F11+: 'puerta'; E3: 'retrato').
ALTER TABLE llamada_modelo DROP CONSTRAINT IF EXISTS llamada_modelo_paso_check;
ALTER TABLE llamada_modelo ADD CONSTRAINT llamada_modelo_paso_check CHECK (paso IN
  ('director','narrador','extractor','sugerencias','fichas','rumores','arbitro','reparto','resuelto','puerta','retrato','otro'));
-- F9: true si la salida es una estimación (stream cortado por la puerta o sin uso final).
ALTER TABLE llamada_modelo ADD COLUMN IF NOT EXISTS estimado boolean NOT NULL DEFAULT false;
CREATE INDEX IF NOT EXISTS idx_llamada_creado ON llamada_modelo(creado_en);
CREATE INDEX IF NOT EXISTS idx_llamada_turno  ON llamada_modelo(turno_id);

-- Si el post-proceso guardó la memoria del turno. Null = sin terminar.
ALTER TABLE turno ADD COLUMN IF NOT EXISTS memoria text
  CHECK (memoria IS NULL OR memoria IN ('ok', 'perdida'));

-- E1: la clase de cada vínculo. Es el muro de la guardia de menores: el motor
-- rechaza 'romantico' con un menor implicado. Repite TIPOS_VINCULO de
-- packages/shared/src/types/memoria.ts; una prueba lo comprueba.
ALTER TABLE relacion ADD COLUMN IF NOT EXISTS tipo text NOT NULL DEFAULT 'otro'
  CHECK (tipo IN ('amistad', 'rivalidad', 'familia', 'profesional', 'romantico', 'otro'));

-- E1: lo que el mundo fija de cada personaje (edad, menor, alias,
-- parentescos). Nulo en las filas anteriores: el repositorio lo lee como menor.
ALTER TABLE personaje ADD COLUMN IF NOT EXISTS fijos jsonb;
-- E1: si el protagonista es menor en este mundo ('si', 'no', 'libre').
ALTER TABLE mundo ADD COLUMN IF NOT EXISTS protagonista jsonb;
-- F7b: las fechas fijas del mundo (festivales, actos, sucesos). Nulo = ninguna.
ALTER TABLE mundo ADD COLUMN IF NOT EXISTS fechas jsonb;
-- E3: los retratos por emoción del mundo. Nulo = el mundo no tiene retratos.
ALTER TABLE mundo ADD COLUMN IF NOT EXISTS retratos jsonb;
-- E1: si el protagonista de la partida es menor. Nulo cuenta como menor; el
-- arranque lo rellena en las partidas existentes (rellenarProtagonistaMenor).
ALTER TABLE historia ADD COLUMN IF NOT EXISTS protagonista_menor boolean;
-- F3: la frase de la que sale un hecho. Null es «sin verificar»: los hechos
-- anteriores y los que el motor escribe a partir de los objetos.
ALTER TABLE hecho ADD COLUMN IF NOT EXISTS cita text;

-- F10: el hecho que cerró un hilo. Null mientras no se ha cerrado por un hecho.
ALTER TABLE hilo ADD COLUMN IF NOT EXISTS cerrado_por text;
-- F10: false = el estado de la ficha es de antes de F10 y nadie lo ha verificado
-- contra el texto (la migración 'estado-sin-verificar' marca las existentes).
ALTER TABLE ficha ADD COLUMN IF NOT EXISTS estado_verificado boolean NOT NULL DEFAULT true;

-- F7b: las fechas que nacen jugando (una cita para mañana, un plazo de tres
-- días). El minuto lo calcula el motor; rebobinar las deshace (efecto_turno).
CREATE TABLE IF NOT EXISTS fecha (
  id          text PRIMARY KEY,
  historia_id text NOT NULL REFERENCES historia(id) ON DELETE CASCADE,
  turno_id    text NOT NULL REFERENCES turno(id) ON DELETE CASCADE,
  titulo      text NOT NULL,
  minuto      integer NOT NULL,
  sin_hora    boolean NOT NULL,
  quienes     jsonb NOT NULL DEFAULT '[]',
  cita        text NOT NULL,
  creado_en   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_fecha_historia ON fecha(historia_id, minuto);

-- F8: las condiciones activas (herido, cansado...). Activa se calcula al leer;
-- rebobinar la deshace (efecto_turno). turno_id es el turno que la abrió: no
-- está en S20, hace falta para filtrar por rama.
CREATE TABLE IF NOT EXISTS condicion (
  id            text PRIMARY KEY,
  historia_id   text NOT NULL,
  turno_id      text NOT NULL,
  entidad       text NOT NULL,
  tipo          text NOT NULL,
  indice_inicio integer NOT NULL,
  indice_fin    integer,
  duracion      integer,
  cita          text,
  causa         text,
  claves        jsonb NOT NULL DEFAULT '[]',
  resta         integer NOT NULL DEFAULT 1
);
CREATE INDEX IF NOT EXISTS idx_condicion_entidad ON condicion(historia_id, entidad);

-- F8b: los personajes que nacen jugando son de una partida. Nulo = del mundo.
-- Cada partida ve los del mundo más los suyos, nunca los de otra; rebobinar el
-- turno que lo creó lo borra (efecto_turno). Borrar la partida se los lleva.
ALTER TABLE personaje ADD COLUMN IF NOT EXISTS historia_id text
  REFERENCES historia(id) ON DELETE CASCADE;
CREATE INDEX IF NOT EXISTS idx_personaje_mundo_historia ON personaje(mundo_id, historia_id);

-- E3: la emoción vigente de cada personaje, por turno. El retrato que se
-- enseña es el de la fila más reciente de la rama; rebobinar la borra
-- (efecto_turno). Sin clave foránea a personaje: puede ser del mundo o de la partida.
CREATE TABLE IF NOT EXISTS retrato_estado (
  historia_id  text NOT NULL REFERENCES historia(id) ON DELETE CASCADE,
  turno_id     text NOT NULL REFERENCES turno(id) ON DELETE CASCADE,
  personaje_id text NOT NULL,
  variante     text NOT NULL,
  PRIMARY KEY (turno_id, personaje_id)
);
