import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

// The site is served from "/" by default. To serve it from a folder instead
// (e.g. GitHub Pages at /nj-ems-protocols/), build with: npm run build -- --base=/nj-ems-protocols/
export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      // Our own service worker (src/sw.js); the build injects the precache list.
      strategies: 'injectManifest',
      srcDir: 'src',
      filename: 'sw.js',
      registerType: 'prompt',   // new versions wait for the reader to tap "Reload"
      injectRegister: false,    // registered in src/offline.js
      manifest: false,          // public/manifest.webmanifest
      injectManifest: {
        // Precache the app shell and protocol data only. Figures, the PDF and the
        // original-pages viewer (pdf.js) are cached on demand or from Settings.
        globPatterns: ['**/*.{js,css,html,json,webmanifest}', 'icon-192.png'],
        globIgnores: ['data/p/**', '**/PageViewer-*.js', '**/pdf.worker*', 'fig/**', '**/*.pdf'],
        maximumFileSizeToCacheInBytes: 1024 * 1024,
      },
      devOptions: { enabled: false },
    }),
  ],
  // A classic (not module) worker, so search also works on older iPhones.
  worker: { format: 'iife' },
})
