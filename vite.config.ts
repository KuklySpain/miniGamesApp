import { defineConfig, loadEnv } from 'vite';
import { apiLocal } from './api-local';
import { VitePWA } from 'vite-plugin-pwa';

import pkg from './package.json' with { type: 'json' };

export default defineConfig(({ mode }) => {
  // Las funciones de /api leen process.env (en local, desde .env.local).
  Object.assign(process.env, loadEnv(mode, process.cwd(), ''));
  return {
    define: {
      __APP_VERSION__: JSON.stringify(pkg.version),
    },
    plugins: [
      apiLocal(),
      VitePWA({
        registerType: 'autoUpdate',
        includeAssets: ['favicon.png', 'icons/apple-touch-icon.png'],
        manifest: {
          name: 'Brindis al Sol',
          short_name: 'Brindis al Sol',
          description: 'Juegos de fiesta para toda la mesa',
          lang: 'es',
          dir: 'ltr',
          start_url: '/',
          scope: '/',
          display: 'standalone',
          orientation: 'portrait',
          background_color: '#FFF3D6',
          theme_color: '#FFF3D6',
          icons: [
            { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
            { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
            { src: '/icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          ],
        },
        workbox: {
          globPatterns: ['**/*.{js,css,html,svg,png,webp,woff2,json}'],
          // Las ilustraciones de El Camino (~1 MB) no se instalan con la app: se guardan al jugar
          globIgnores: ['**/cb-*.webp'],
          runtimeCaching: [
            {
              urlPattern: ({ url }) => /\/assets\/cb-[^/]+\.webp$/.test(url.pathname),
              handler: 'CacheFirst',
              options: { cacheName: 'camino-imagenes', expiration: { maxEntries: 30 } },
            },
          ],
          navigateFallback: '/index.html',
          navigateFallbackDenylist: [/^\/api\//],
        },
      }),
    ],
  };
});
