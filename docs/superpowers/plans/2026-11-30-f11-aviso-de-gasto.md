# F11: el aviso de gasto — plan de implementación

> **Para agentes:** SUB-SKILL OBLIGATORIA: superpowers:subagent-driven-development (recomendada) o superpowers:executing-plans, tarea a tarea. Los pasos usan casillas (`- [ ]`).

**Objetivo:** que el lector avise con una línea, una sola vez por umbral y periodo, cuando el gasto del día pase de 2 USD o el del mes de 30 USD, y deje seguir jugando.

**Arquitectura:** todo pasa en el cliente (§16). El servidor ya da `hoyUsd` y `mesUsd` en `GET /api/coste`, y la columna `estimado` de los streams cortados ya existe desde F9. Una función pura en `packages/web/src/lib/aviso-gasto.ts` decide qué avisar a partir del gasto, lo ya visto y la fecha. El componente `AvisoGasto.tsx` pinta la línea. `Lector.tsx` consulta el coste al abrir la historia y tras cada `listo`.

**Stack:** React 19, Vite, Vitest (entorno `node`, sin DOM: la lógica se prueba como función pura y la vista en el navegador).

**Diseño:** `docs/designs/umbral-e2-tu-personaje-es-tuyo.md`: G13, CUJ 6, §16, puntos 61 y 62. Las «Precisiones finales» no tocan F11.

## Restricciones globales

- Todo el texto del producto, los comentarios, las pruebas y los commits van en español.
- **El servidor no cambia** (punto 61).
- Umbrales por defecto: **2 USD al día y 30 USD al mes**, en la configuración del cliente.
- Avisa **una vez por umbral cruzado en cada periodo**, y **deja seguir**: nunca bloquea nada.
- Se consulta `GET /api/coste` **tras cada evento `listo` y al abrir la historia**.
- Lo último visto se guarda en `localStorage`, **con try/catch** en cada lectura y escritura. Sin `localStorage`, el lector funciona igual (como mucho, repite un aviso).
- El aviso es **una línea en la esquina inferior**, se cierra solo **a los 8 segundos o al tocarlo**, y **a 375 px no tapa el texto**.
- El texto del CUJ 6: «Hoy llevas 2,03 USD». Las cifras van con coma decimal y dos decimales.
- Un fallo al consultar el coste no se enseña al jugador ni rompe el turno: se ignora.
- Commits que terminan con `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Pruebas desde la raíz: `npx vitest run <ruta>`, y `npm run typecheck`.

## Desviaciones y decisiones del plan

- **El periodo.** El diseño dice que el día se cuenta en la hora local del servidor, y el cliente no la conoce. Se toma como clave la fecha local del cliente (`AAAA-MM-DD` y `AAAA-MM`), que en la práctica coincide porque el servidor corre en el portátil del autor. Además, si el gasto del periodo **baja** respecto al último visto, se trata como periodo nuevo: el servidor ya cambió de día aunque el cliente no.
- **Los dos umbrales a la vez.** Si en la misma consulta se cruzan el del día y el del mes, sale una sola línea con los dos: «Hoy llevas 2,03 USD · este mes, 30,40 USD».
- **La configuración del cliente:** las variables de Vite `VITE_AVISO_DIA_USD` y `VITE_AVISO_MES_USD`, con 2 y 30 por defecto si faltan o no son números positivos. Sirven también para probar en el navegador con umbrales bajos.

---

### Tarea 1: la lógica del aviso y la consulta del coste

**Archivos:**
- Crear: `packages/web/src/lib/aviso-gasto.ts`
- Modificar: `packages/web/src/lib/api.ts` (añadir `coste`)
- Pruebas: `packages/web/tests/aviso-gasto.test.ts` (crear) y `packages/web/tests/api.test.ts` (una prueba más)

**Interfaces que produce:**

```ts
// packages/web/src/lib/aviso-gasto.ts
export interface Umbrales { diaUsd: number; mesUsd: number }
export const UMBRALES_POR_DEFECTO: Umbrales; // { diaUsd: 2, mesUsd: 30 }
/** Lee VITE_AVISO_DIA_USD / VITE_AVISO_MES_USD; si faltan o no son > 0, el valor por defecto. */
export function umbralesDe(entorno: Record<string, unknown>): Umbrales;

/** Lo que ya se avisó, por periodo. Es lo que se guarda en localStorage. */
export interface AvisosVistos {
  dia: { clave: string; usd: number; avisado: boolean } | null;
  mes: { clave: string; usd: number; avisado: boolean } | null;
}
export const AVISOS_VACIOS: AvisosVistos; // { dia: null, mes: null }

export interface Decision { mensaje: string | null; vistos: AvisosVistos }
/**
 * Pura. `ahora` da las claves de periodo (fecha local: AAAA-MM-DD y AAAA-MM).
 * Un periodo es nuevo si su clave cambió o si el gasto bajó respecto al visto.
 */
export function decidirAviso(
  gasto: { hoyUsd: number; mesUsd: number },
  vistos: AvisosVistos,
  umbrales: Umbrales,
  ahora: Date,
): Decision;

/** «2,03 USD»: coma decimal, dos decimales. */
export function formatoUsd(usd: number): string;

export const CLAVE_ALMACEN = 'umbral.avisoGasto';
/** try/catch; con algo ilegible o sin almacén, AVISOS_VACIOS. */
export function leerVistos(almacen: Pick<Storage, 'getItem'> | null): AvisosVistos;
/** try/catch; si falla, no hace nada. */
export function guardarVistos(almacen: Pick<Storage, 'setItem'> | null, v: AvisosVistos): void;
```

```ts
// packages/web/src/lib/api.ts, dentro de `api`
coste: () => pedir<ResumenCoste>('/api/coste'),
```

(`ResumenCoste` se importa de `@umbral/shared`; ya tiene `hoyUsd` y `mesUsd`.)

**Reglas de `decidirAviso`**, para cada periodo (día con `hoyUsd` y `diaUsd`; mes con `mesUsd` y `mesUsd`):
1. `clave` = la del periodo en `ahora`.
2. Si no hay visto, o la clave es otra, o `gasto < visto.usd - 0.0001`, el periodo empieza de cero: `avisado = false`.
3. Si `gasto >= umbral` y no está avisado, se avisa y `avisado = true`.
4. En `vistos` se guarda siempre `{ clave, usd: gasto, avisado }`.
5. El mensaje: solo el día, «Hoy llevas X USD»; solo el mes, «Este mes llevas Y USD»; los dos, «Hoy llevas X USD · este mes, Y USD»; ninguno, `null`.

- [ ] **Paso 1: escribir las pruebas que fallan** en `packages/web/tests/aviso-gasto.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import {
  AVISOS_VACIOS,
  UMBRALES_POR_DEFECTO,
  decidirAviso,
  formatoUsd,
  guardarVistos,
  leerVistos,
  umbralesDe,
  CLAVE_ALMACEN,
} from '../src/lib/aviso-gasto.js';

const U = UMBRALES_POR_DEFECTO;
const dia1 = new Date(2026, 10, 30, 21, 0); // 30 nov, hora local
const dia2 = new Date(2026, 11, 1, 9, 0); // 1 dic: otro día y otro mes

describe('decidirAviso', () => {
  it('por debajo de los umbrales no avisa', () => {
    const d = decidirAviso({ hoyUsd: 1.5, mesUsd: 10 }, AVISOS_VACIOS, U, dia1);
    expect(d.mensaje).toBeNull();
    expect(d.vistos.dia).toEqual({ clave: '2026-11-30', usd: 1.5, avisado: false });
    expect(d.vistos.mes).toEqual({ clave: '2026-11', usd: 10, avisado: false });
  });

  it('CUJ 6: al pasar de 2 USD en el día avisa una vez', () => {
    const a = decidirAviso({ hoyUsd: 1.9, mesUsd: 10 }, AVISOS_VACIOS, U, dia1);
    const b = decidirAviso({ hoyUsd: 2.03, mesUsd: 10.13 }, a.vistos, U, dia1);
    expect(b.mensaje).toBe('Hoy llevas 2,03 USD');
    const c = decidirAviso({ hoyUsd: 2.4, mesUsd: 10.5 }, b.vistos, U, dia1);
    expect(c.mensaje).toBeNull();
  });

  it('el umbral del mes avisa una vez al mes', () => {
    const a = decidirAviso({ hoyUsd: 0.5, mesUsd: 30.1 }, AVISOS_VACIOS, U, dia1);
    expect(a.mensaje).toBe('Este mes llevas 30,10 USD');
    const b = decidirAviso({ hoyUsd: 0.9, mesUsd: 30.5 }, a.vistos, U, dia1);
    expect(b.mensaje).toBeNull();
  });

  it('los dos a la vez salen en una sola línea', () => {
    const d = decidirAviso({ hoyUsd: 2.03, mesUsd: 30.4 }, AVISOS_VACIOS, U, dia1);
    expect(d.mensaje).toBe('Hoy llevas 2,03 USD · este mes, 30,40 USD');
  });

  it('un día nuevo vuelve a avisar del día, y un mes nuevo del mes', () => {
    const a = decidirAviso({ hoyUsd: 2.5, mesUsd: 31 }, AVISOS_VACIOS, U, dia1);
    expect(a.mensaje).not.toBeNull();
    const b = decidirAviso({ hoyUsd: 2.1, mesUsd: 2.1 }, a.vistos, U, dia2);
    expect(b.mensaje).toBe('Hoy llevas 2,10 USD');
  });

  it('si el gasto baja, el servidor ya cambió de periodo aunque la fecha del cliente no', () => {
    const a = decidirAviso({ hoyUsd: 2.5, mesUsd: 12 }, AVISOS_VACIOS, U, dia1);
    const b = decidirAviso({ hoyUsd: 0.2, mesUsd: 12.2 }, a.vistos, U, dia1);
    expect(b.mensaje).toBeNull();
    expect(b.vistos.dia?.avisado).toBe(false);
    const c = decidirAviso({ hoyUsd: 2.2, mesUsd: 14.2 }, b.vistos, U, dia1);
    expect(c.mensaje).toBe('Hoy llevas 2,20 USD');
  });

  it('justo en el umbral avisa', () => {
    expect(decidirAviso({ hoyUsd: 2, mesUsd: 5 }, AVISOS_VACIOS, U, dia1).mensaje).toBe('Hoy llevas 2,00 USD');
  });
});

describe('formatoUsd', () => {
  it('coma decimal y dos decimales', () => {
    expect(formatoUsd(2.034)).toBe('2,03 USD');
    expect(formatoUsd(30)).toBe('30,00 USD');
  });
});

describe('umbralesDe', () => {
  it('por defecto 2 y 30', () => {
    expect(umbralesDe({})).toEqual({ diaUsd: 2, mesUsd: 30 });
  });
  it('lee las variables de Vite y descarta lo que no es un número positivo', () => {
    expect(umbralesDe({ VITE_AVISO_DIA_USD: '0.5', VITE_AVISO_MES_USD: 'nada' })).toEqual({ diaUsd: 0.5, mesUsd: 30 });
    expect(umbralesDe({ VITE_AVISO_DIA_USD: '-1' })).toEqual({ diaUsd: 2, mesUsd: 30 });
  });
});

describe('el almacén', () => {
  it('sin almacén o con basura, vacío; y guardar no lanza aunque el almacén falle', () => {
    expect(leerVistos(null)).toEqual(AVISOS_VACIOS);
    expect(leerVistos({ getItem: () => '{roto' })).toEqual(AVISOS_VACIOS);
    expect(leerVistos({ getItem: () => { throw new Error('bloqueado'); } })).toEqual(AVISOS_VACIOS);
    expect(() => guardarVistos({ setItem: () => { throw new Error('lleno'); } }, AVISOS_VACIOS)).not.toThrow();
  });
  it('lo guardado se lee igual', () => {
    const mapa = new Map<string, string>();
    const almacen = { getItem: (k: string) => mapa.get(k) ?? null, setItem: (k: string, v: string) => void mapa.set(k, v) };
    const v = decidirAviso({ hoyUsd: 2.5, mesUsd: 3 }, AVISOS_VACIOS, U, dia1).vistos;
    guardarVistos(almacen, v);
    expect(mapa.has(CLAVE_ALMACEN)).toBe(true);
    expect(leerVistos(almacen)).toEqual(v);
  });
});
```

Y en `packages/web/tests/api.test.ts`, una prueba con el estilo de las que ya hay (`fetchQueResponde`): `api.coste()` pide `/api/coste` con `credentials: 'include'` y devuelve el cuerpo.

- [ ] **Paso 2:** `npx vitest run packages/web/tests/aviso-gasto.test.ts packages/web/tests/api.test.ts`. Esperado: fallan porque el módulo y `api.coste` no existen.
- [ ] **Paso 3: implementar** `aviso-gasto.ts` según las interfaces y las reglas de arriba, y `api.coste`. Las claves de periodo salen de `getFullYear`, `getMonth` y `getDate` (hora local), con ceros a la izquierda. `leerVistos` valida la forma de lo leído (dos campos, cada uno null o `{clave: string, usd: number, avisado: boolean}`); si no casa, `AVISOS_VACIOS`.
- [ ] **Paso 4:** las mismas pruebas pasan, y `npm run typecheck` queda limpio.
- [ ] **Paso 5: commit** «F11: lógica del aviso de gasto y consulta del coste».

---

### Tarea 2: la línea en el lector

**Archivos:**
- Crear: `packages/web/src/componentes/AvisoGasto.tsx`
- Modificar: `packages/web/src/componentes/Lector.tsx`, `packages/web/src/estilos.css`

**Consume:** de la Tarea 1, `api.coste`, `decidirAviso`, `leerVistos`, `guardarVistos`, `umbralesDe`.

**El componente:**

```tsx
// packages/web/src/componentes/AvisoGasto.tsx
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
```

**En `Lector.tsx`:**
- Un estado `avisoGasto: string | null` y un `useCallback` `mirarGasto` que, sin bloquear nada:
  1. pide `api.coste()` (con try/catch: si falla, se ignora y no se toca nada);
  2. lee lo visto con `leerVistos(almacen())`, donde `almacen()` devuelve `window.localStorage` dentro de un try/catch, o `null`;
  3. llama a `decidirAviso(coste, vistos, umbralesDe(entornoVite), new Date())`, con `const entornoVite = (import.meta as { env?: Record<string, unknown> }).env ?? {}` a nivel de módulo (el `tsconfig` raíz no carga los tipos de `vite/client`, así que `import.meta.env` a secas no compila; Vite sustituye igual las `VITE_*`);
  4. guarda `vistos` con `guardarVistos`, y si hay mensaje lo pone en el estado.
- Se llama al montar el lector (junto a la primera `recargar`) y tras cada evento `listo`, sin `await` que retrase la recarga de la historia (`void mirarGasto()`).
- `alCerrar` es un `useCallback` estable que pone el estado a `null`.
- Se pinta `<AvisoGasto mensaje={avisoGasto} alCerrar={cerrarAviso} />` una sola vez, fuera de la columna de la novela.

**El estilo** (`estilos.css`, junto a `.aviso-motor`, con las variables que ya existen: `--mono`, `--laton`, `--fondo`, `--tinta`, `--paso-*`):
- `position: fixed`, en la esquina inferior derecha; con `z-index` por debajo de la hoja (`.hoja` usa 40) y por encima de la barra.
- Una línea: `white-space: nowrap`, letra mono pequeña (0,75rem), `max-width: calc(100vw - 2 * var(--paso-4))`, `overflow: hidden` y `text-overflow: ellipsis`.
- **A 375 px no tapa el texto:** en el móvil se sitúa encima de la caja de escribir y la barra inferior, no encima de la prosa. Se coloca sobre `.componer` (el área de escribir) o sobre la barra, y se comprueba en el navegador que su caja no se cruza con ningún párrafo de `.novela` visible.
- Sin animaciones largas; un fundido corto de entrada vale.

- [ ] **Paso 1:** crear el componente y conectarlo en `Lector.tsx`.
- [ ] **Paso 2:** el estilo.
- [ ] **Paso 3:** `npm run typecheck` limpio y `npx vitest run packages/web/tests`.
- [ ] **Paso 4: commit** «F11: el aviso de gasto en el lector».

(La vista se valida en la Tarea 3: el entorno de Vitest es `node` y no hay pruebas de DOM.)

---

### Tarea 3: navegador, documentación y cierre (la hace el controlador)

- [ ] Comprobar con `curl http://localhost:8787/api/historias` que el autor no tiene un servidor en marcha. Copiar `packages/server/datos/` al scratchpad y arrancar un servidor propio sobre la copia, con una `CLAVE_ACCESO` temporal, proveedor simulado y umbrales bajos (`VITE_AVISO_DIA_USD`, `VITE_AVISO_MES_USD`) para que salte el aviso con el gasto que ya tiene la copia.
- [ ] En el navegador, a 375 px y en escritorio:
  - el aviso sale al abrir la historia, una sola vez;
  - al recargar no vuelve a salir; tras borrar `umbral.avisoGasto` del almacén, sí;
  - se cierra al tocarlo y solo a los 8 segundos;
  - su caja no se cruza con la prosa visible a 375 px (medido con `getBoundingClientRect`);
  - en tema día y noche.
- [ ] Parar el servidor y borrar la copia.
- [ ] La suite completa, una vez.
- [ ] La revisión final de la rama.
- [ ] Una sección F11 en `docs/DECISIONES-DE-LA-NOCHE.md`, la memoria, y la unión a `master` con fast-forward y subida a `origin`.
