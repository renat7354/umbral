import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { fileURLToPath } from 'node:url';

const raiz = fileURLToPath(new URL('../..', import.meta.url));

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      manifest: {
        name: 'Umbral',
        short_name: 'Umbral',
        description: 'Una novela en la que participas',
        lang: 'es',
        start_url: '/',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#16181c',
        theme_color: '#16181c',
        icons: [
          { src: 'icono-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icono-512.png', sizes: '512x512', type: 'image/png' },
          {
            src: 'icono-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        // La partida vive en el servidor: cachear respuestas de la API daría
        // lecturas rancias. Solo se precachea el armazón de la aplicación.
        navigateFallbackDenylist: [/^\/api/],
        globPatterns: ['**/*.{js,css,html,woff2,png,svg}'],
      },
    }),
  ],
  resolve: {
    alias: { '@umbral/shared': `${raiz}packages/shared/src/index.ts` },
  },
  server: {
    port: 5173,
    /*
     * Si el puerto está ocupado, fallar en vez de buscarse otro.
     *
     * Vite se mudaba a 5174 en silencio, y eso deja media aplicación en pie:
     * el motor no arranca porque el cerrojo de la base ya lo tiene el otro
     * proceso, pero la web sí, en otro puerto, hablando por el proxy con un
     * servidor que no es el suyo. Cuando el primero muere, la página se queda
     * sin nada al otro lado y el fallo no se parece en nada a su causa.
     *
     * Con esto, un segundo `npm run dev` muere entero y a la vista.
     */
    strictPort: true,
    // El móvil entra por la IP de la red local.
    host: true,
    proxy: {
      '/api': { target: 'http://localhost:8787', changeOrigin: true },
    },
  },
});
