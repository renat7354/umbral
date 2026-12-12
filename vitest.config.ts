import { defineConfig } from 'vitest/config';
import { fileURLToPath } from 'node:url';

const raiz = fileURLToPath(new URL('.', import.meta.url));

export default defineConfig({
  resolve: {
    alias: {
      '@umbral/shared': `${raiz}packages/shared/src/index.ts`,
    },
  },
  test: {
    globals: true,
    environment: 'node',
    /*
     * Las pruebas no pueden depender del .env de quien las ejecute.
     *
     * Aprendido por las malas: en cuanto el servidor empezó a leer bien el
     * .env de la raíz, la suite cogió la configuración real del autor, intentó
     * llamar a la API de Anthropic de verdad y se quedó colgada media suite.
     * dotenv no pisa lo que ya está en process.env, así que fijarlo aquí deja
     * las pruebas herméticas pase lo que pase en el .env.
     */
    env: {
      PROVEEDOR_MODELO: 'simulado',
      ANTHROPIC_API_KEY: '',
      // Sin clave no se monta la cola de retratos: ninguna prueba llama a Gemini.
      GEMINI_API_KEY: '',
      PROVEEDOR_EMBEDDINGS: 'ninguno',
      TIPO_BD: 'pglite',
      RUTA_PGLITE: '',
      CLAVE_ACCESO: 'prueba',
      /*
       * La puerta corta en producción. Las pruebas de antes de la puerta usan
       * montajes con nombres sin presentar: van en medida salvo que pidan corte.
       */
      MODO_PUERTA_PRUEBAS: 'medida',
    },
    include: ['packages/*/tests/**/*.test.ts', 'packages/*/src/**/*.test.ts'],
    /*
     * PGlite arranca un Postgres real (en WASM) por cada base de prueba, y eso
     * cuesta segundos. Con 30s la suite pasaba en una máquina ociosa y fallaba
     * con el servidor de desarrollo corriendo al lado — una suite que depende
     * de lo ocupada que esté la máquina no sirve para nada.
     */
    testTimeout: 60_000,
    hookTimeout: 60_000,
    pool: 'forks',
  },
});
