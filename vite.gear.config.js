import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { fileURLToPath } from 'url'
import { dirname, resolve } from 'path'

// Separate build for the gear register. Output is dist-gear/ with asset
// URLs under /gear/, so it can sit on GitHub Pages beside the live app
// and the Safe Intelligence beta without replacing either.
const root = dirname(fileURLToPath(import.meta.url))

export default defineConfig({
  root: resolve(root, 'gear'),
  base: '/gear/',
  publicDir: resolve(root, 'gear/public'),
  plugins: [react()],
  build: {
    outDir: resolve(root, 'dist-gear'),
    emptyOutDir: true,
  },
  server: {
    port: 5175,
    strictPort: true,
    fs: { allow: [root] },
  },
  preview: {
    port: 4175,
    strictPort: true,
  },
})
