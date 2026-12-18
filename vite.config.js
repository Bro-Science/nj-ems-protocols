import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// The site is served from "/" by default. To serve it from a folder instead
// (e.g. GitHub Pages at /nj-ems-protocols/), build with: npm run build -- --base=/nj-ems-protocols/
export default defineConfig({
  plugins: [react()],
})
