import tailwindcss from '@tailwindcss/vite'
import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

// https://vite.dev/config/
export default defineConfig({
  server: {
    // `npm run dev:api` поднимает Functions отдельно (wrangler pages dev,
    // порт 8788) — без этого прокси фронтенд не видит /api/*.
    proxy: {
      '/api': 'http://localhost:8788',
    },
  },
  plugins: [
    vue(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
      // Иконки манифеста системе нужны только при «На экран Домой» — это и
      // так онлайн. В офлайн-копии они её раздувают, а SW начинает отдавать
      // страницы из кэша только скачав всё целиком: на телефоне установка
      // может не успеть до того, как приложение закроют, и офлайн-запуск
      // пойдёт в сеть (на этом обожглись в fuel).
      includeManifestIcons: false,
      manifest: {
        name: 'Focus',
        short_name: 'Focus',
        description: 'Планировщик: матрица важно/срочно, задачи и направления',
        start_url: '/',
        display: 'standalone',
        background_color: '#f6f6f9',
        theme_color: '#f6f6f9',
        icons: [
          {
            src: 'icons/icon-192.png',
            sizes: '192x192',
            type: 'image/png',
          },
          {
            src: 'icons/icon-512.png',
            sizes: '512x512',
            type: 'image/png',
          },
          {
            src: 'icons/icon-512-maskable.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        navigateFallback: '/index.html',
        // /api/* — живые данные, отдавать на них index.html из кэша нельзя
        navigateFallbackDenylist: [/^\/api\//],
        globPatterns: ['**/*.{js,css,html,svg,png,jpg,jpeg,ico,woff2}'],
        // iOS сам выбирает нужный сплэш по media query и кладёт его в свой
        // системный кэш при «Добавить на экран Домой» — нашему SW эти два
        // десятка файлов не нужны, precache тащил бы их в офлайн зря.
        globIgnores: ['splash/**', 'icons/**'],
      },
    }),
  ],
})
