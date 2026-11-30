import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'
import { viteSingleFile } from 'vite-plugin-singlefile'
import { defineConfig } from 'vite'

export default defineConfig(({ mode }) => {
  // `vite build --mode artifact`: één HTML-bestand voor de demo als Claude-artifact,
  // zonder service worker en met alle scripts en afbeeldingen ingebouwd.
  if (mode === 'artifact') {
    return {
      base: './',
      plugins: [react(), tailwindcss(), viteSingleFile()],
      build: { outDir: 'dist-artifact', assetsInlineLimit: 100_000_000, chunkSizeWarningLimit: 5000 },
    }
  }

  return {
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        registerType: 'autoUpdate',
        includeAssets: ['icon.svg', 'apple-touch-icon.png'],
        manifest: {
          name: 'Declaraties',
          short_name: 'Declaraties',
          description: 'Onkosten declareren, beoordelen en doorbelasten',
          lang: 'nl',
          start_url: '/',
          display: 'standalone',
          background_color: '#f6f7f9',
          theme_color: '#1f4e79',
          icons: [
            { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
            { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
            { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          ],
        },
        workbox: {
          // Excel-bibliotheek alleen laden als iemand exporteert
          globIgnores: ['**/exceljs*'],
          navigateFallback: '/index.html',
          // Gegevens en bonnetjes nooit cachen: altijd live van de server
          navigateFallbackDenylist: [/^\/functions\//, /^\/rest\//, /^\/storage\//, /^\/auth\//],
        },
      }),
    ],
  }
})
