/// <reference types="vitest/config" />
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { VitePWA } from 'vite-plugin-pwa'
import path from 'path'

const BACKEND_PORT = parseInt(process.env.BACKEND_PORT || '3000')
const FRONTEND_PORT = parseInt(process.env.FRONTEND_PORT || '5173')
const VHOST_DOMAIN = process.env.VHOST_DOMAIN || 'yomiru.local'

// Match /api and /api/... on a full request URL or a pathname.
const API_PATH = /\/api(?:\/|$)/

export default defineConfig({
  plugins: [
    vue(),
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: false,
      includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'Yomiru',
        short_name: 'Yomiru',
        description:
          'A simple manga/manhwa reader with reading history, bookmarks, progress tracking, and per-device profiles.',
        theme_color: '#197676',
        background_color: '#ffffff',
        display: 'standalone',
        start_url: '/',
        scope: '/',
        lang: 'en',
        icons: [
          {
            src: 'pwa-192x192.png',
            sizes: '192x192',
            type: 'image/png',
          },
          {
            src: 'pwa-512x512.png',
            sizes: '512x512',
            type: 'image/png',
          },
          {
            src: 'pwa-512x512-maskable.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        // App shell only: do not precache library preview screenshots or manga assets.
        globPatterns: [
          '**/*.{js,css,html,svg,ico,woff2,webmanifest}',
          'pwa-*.png',
          'apple-touch-icon.png',
        ],
        navigateFallback: 'index.html',
        navigateFallbackDenylist: [API_PATH],
        runtimeCaching: [
          {
            urlPattern: API_PATH,
            handler: 'NetworkOnly',
            method: 'GET',
          },
        ],
      },
      devOptions: {
        enabled: false,
      },
    }),
  ],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  server: {
    port: FRONTEND_PORT,
    host: true,
    allowedHosts: [VHOST_DOMAIN, 'localhost'],
    watch: {
      usePolling: true,
    },
    proxy: {
      '/api': {
        target: `http://backend:${BACKEND_PORT}`,
        changeOrigin: true,
      },
    },
  },
  test: {
    environment: 'happy-dom',
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.{spec,test}.ts'],
  },
})
