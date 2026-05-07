import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

const backend = process.env.VITE_BACKEND ?? 'http://127.0.0.1:8000'
const useHttps = process.env.VITE_HTTPS === '1'

const httpsPluginPromise = useHttps
  ? import('@vitejs/plugin-basic-ssl').then(m => m.default()).catch(() => null)
  : Promise.resolve(null)

export default defineConfig(async () => {
  const httpsPlugin = await httpsPluginPromise
  return {
    plugins: [
      react(),
      ...(httpsPlugin ? [httpsPlugin] : []),
      VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg'],
      manifest: {
        name: 'FitCoach AI 实时健身教练',
        short_name: 'FitCoach',
        description: '基于深度学习的实时 AI 健身教练',
        theme_color: '#0ea5e9',
        background_color: '#0f172a',
        display: 'standalone',
        orientation: 'portrait',
        start_url: '/',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' }
        ]
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        maximumFileSizeToCacheInBytes: 10 * 1024 * 1024,
        runtimeCaching: [
          {
            urlPattern: /\/models\/.*\.(task|json|bin)$/,
            handler: 'CacheFirst',
            options: {
              cacheName: 'fitcoach-models',
              expiration: { maxEntries: 10, maxAgeSeconds: 60 * 60 * 24 * 30 },
            },
          },
          {
            urlPattern: /^https:\/\/cdn\.jsdelivr\.net\//,
            handler: 'CacheFirst',
            options: {
              cacheName: 'jsdelivr',
              expiration: { maxEntries: 30, maxAgeSeconds: 60 * 60 * 24 * 30 },
            },
          },
        ],
      }
    })
    ],
    server: {
      host: '0.0.0.0',
      port: 5173,
      proxy: {
        '/api': { target: backend, changeOrigin: true }
      }
    },
    build: { target: 'es2022' }
  }
})
