# Umbral

Una novela en la que participas.

Motor de rol narrativo personal, en segunda persona, con memoria que no se
degrada y un elenco que vive entero. Se usa en el ordenador y en el móvil, y la
partida vive en el servidor: empiezas en el portátil y sigues en el teléfono sin
hacer nada.

---

## Arrancar

```bash
npm install
cp .env.example .env
npm run dev
```

Abre **http://localhost:5173**. La clave de acceso por defecto es `umbral` y está
en tu `.env`.

Desde el móvil, en la misma red wifi, entra por la dirección `Network` que
imprime Vite al arrancar (algo como `http://192.168.1.x:5173`).

### Para que escriba de verdad

Recién instalado funciona con un **narrador simulado**: la mecánica entera
—reparto, memoria, rebobinado, evolución de personaje— se comporta igual, pero
la prosa es de relleno y lo dice en pantalla. Para jugar en serio, en tu `.env`:

```
PROVEEDOR_MODELO=anthropic
ANTHROPIC_API_KEY=sk-ant-...
```

**Las dos líneas.** Poner la clave sin cambiar `PROVEEDOR_MODELO` deja el
narrador simulado, y el aviso de la cabecera lo dice. La clave se saca en
<https://console.anthropic.com/settings/keys>. Reinicia el servidor: la
configuración se lee al arrancar.

Si algo no cuadra, hay un diagnóstico que comprueba clave, conexión y modelos
sin imprimir nunca la clave:

```bash
npm run probar --workspace @umbral/server
```

### Si sale «Connection error» o un error de certificado

Casi siempre es un antivirus con escaneo de HTTPS (Avast, Kaspersky, ESET,
Bitdefender) o un proxy corporativo: interceptan el tráfico y lo refirman con
su propio certificado raíz, que está en el almacén de Windows pero no en la
lista que trae Node.

Umbral lo resuelve solo —al arrancar añade los certificados del sistema a los
suyos—, así que lo primero es **abrir una terminal nueva**: una ventana que
lleve horas abierta no ve los cambios de entorno ni el código nuevo. Si aun así
falla:

```powershell
$env:NODE_OPTIONS="--use-system-ca"; npm run dev
```

### Búsqueda semántica (opcional)

La memoria se recupera por cuatro caminos a la vez y solo uno necesita
embeddings, que Anthropic no ofrece. Sin ellos el motor funciona; con ellos
encuentra mejor lo que viene a cuento:

```
PROVEEDOR_EMBEDDINGS=openai
OPENAI_API_KEY=sk-...
```

Cuesta céntimos al mes a esta escala.

---

## Cómo se juega

Escribes lo que haces. El motor reparte la escena y te devuelve un pasaje de
novela en segunda persona. Bajo cada pasaje hay cuatro acciones:

| Acción | Qué hace |
|---|---|
| **volver aquí** | Retrocede a ese punto. Lo que venía después no se borra: queda guardado |
| **otra vez** | Vuelve a escribir el mismo momento, otra versión |
| **así no** | Lo mismo, pero **dirigiendo**: le dices al Director qué falla y lo replantea |
| **por qué** | Te enseña la decisión del Director: quién entró y con qué excusa, qué recordó, qué le costó |

«Así no» es el que más vas a usar. No es volver a tirar el dado: es dirigir.

El panel lateral (abajo, en el móvil) tiene tres pestañas: **escena** (quién está
contigo y por qué), **hilos** (lo que se cuece en el mundo, con su urgencia) y
**memoria** (todo lo que la historia recuerda, editable por ti).

En memoria, el rombo **ancla** un hecho: los anclados entran siempre en el
contexto, sin depender de ninguna búsqueda. Es tu seguro contra el olvido.

---

## Cómo está montado

```
packages/shared    Los tipos y el esquema de la decisión del Director
packages/server    El motor y la API
packages/web       El lector
worlds/            El contenido: un mundo por carpeta
docs/superpowers/  La especificación de diseño y el plan de la fase 1
```

El turno tiene dos pasadas. El **Director** lee el estado y decide, en JSON,
quién está en escena y con qué motivo, qué memorias importan ahora y qué hilo
avanza. El **Narrador** recibe ese paquete ya curado y escribe. Después de que
el pasaje esté en tu pantalla, en segundo plano, se extrae la memoria y se
actualizan estados e hilos: eso nunca te hace esperar.

La pieza clave del modelo de datos: **cada personaje tiene una reseña de una
línea y un expediente largo**. La reseña de *todos* viaja siempre en el
contexto, así que el Director nunca es ciego a nadie; el expediente pesado solo
se carga para quien va a actuar. Por eso un elenco de doscientos personajes es
viable.

Lee `docs/superpowers/specs/2026-09-17-motor-rol-narrativo-design.md` para el
diseño completo.

---

## Añadir un mundo

Crea una carpeta en `worlds/` con tres ficheros. Se cargan en cada arranque, así
que editar y reiniciar es todo el ciclo.

```
worlds/mi-mundo/
  mundo.json       premisa, tono, escena de apertura, hilos iniciales
  biblia.md        geografía, facciones, reglas, historia
  personajes.json  el elenco
```

Copia `worlds/el-ultimo-tren/` como plantilla.

**Personajes dormidos y despiertos.** Un personaje `dormido` lleva solo reseña:
existe, el Director lo tiene presente, y no ha costado escribirlo. Uno
`despierto` lleva expediente completo (500-1000 palabras). Empieza con tres o
cuatro despiertos y el resto dormidos: es lo que hace que un mundo grande siga
siendo barato.

---

## Comandos

```bash
npm run dev         # servidor y lector a la vez
npm test            # las pruebas
npm run typecheck   # comprobación de tipos
npm run build --workspace @umbral/web   # compilar el lector
```

## Base de datos

En desarrollo se usa **PGlite**: un Postgres de verdad corriendo dentro del
proceso, sin instalar nada. Los datos quedan en `packages/server/datos/`.

**Un solo Umbral a la vez.** PGlite no se protege solo: dos procesos sobre el
mismo directorio de datos lo corrompen de forma irrecuperable, sin avisar hasta
el arranque siguiente. Por eso el servidor toma un cerrojo al abrir la base, y
un segundo arranque se niega con un mensaje claro en vez de destruir la partida.

Si ves **«Ya hay otro Umbral usando esta base de datos»**, tienes un `npm run
dev` olvidado en otra terminal. Ciérralo y vuelve a intentarlo.

Para hurgar en los datos con un script, para el servidor primero o usa una base
en memoria como hacen las pruebas.

### Si la base no abre

```bash
npm run rescatar --workspace @umbral/server -- ./datos/umbral rescate.json
```

Intenta abrirla y, si lo consigue, vuelca las historias a JSON. Antes de nada,
**copia el directorio**: cualquier intento de reparación puede empeorarlo.

Para producción, el mismo SQL corre en un Postgres gestionado:

```
TIPO_BD=postgres
DATABASE_URL=postgres://...
```

Neon va bien y trae `pgvector` de serie.
