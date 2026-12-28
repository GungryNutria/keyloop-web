import react from '@vitejs/plugin-react'
import { fileURLToPath } from 'node:url'
import type { Connect, Plugin } from 'vite'
import { defineConfig } from 'vitest/config'

/** Spec 045: la página pública de firma es otro HTML. Aquí `/firma` la sirve como lo hace nginx en producción. */
const paginaDeFirma = (): Plugin => {
  const servir: Connect.NextHandleFunction = (req, _res, sigue) => { if (req.url && /^\/firma(\?|$)/.test(req.url)) req.url = '/firma.html'; sigue() }
  return { name: 'pagina-de-firma', configureServer: (s) => { s.middlewares.use(servir) }, configurePreviewServer: (s) => { s.middlewares.use(servir) } }
}
const html = (n: string) => fileURLToPath(new URL(n, import.meta.url))

export default defineConfig({
  plugins: [react(), paginaDeFirma()],
  build: { rollupOptions: { input: { index: html('./index.html'), firma: html('./firma.html') } } },
  // Se cargan con `import()` (spec 044): sin esto, el servidor de desarrollo las descubre al usarlas y recarga la página.
  optimizeDeps: { include: ['qrcode-generator', 'jsqr', 'pdfjs-dist/legacy/build/pdf.mjs'] },
  server: {
    // En desarrollo, /api llega a la API local como lo hará nginx en producción.
    proxy: { '/api': process.env.KEYLOOP_API ?? 'http://localhost:3000' },
  },
  test: {
    include: ['src/**/*.test.{ts,tsx}'],
    // Pintar MUI y buscar por rol en jsdom es puro CPU: con la máquina cargada pasa de los 5 s por omisión. Una prueba colgada falla a los 20 s.
    testTimeout: 20_000,
    setupFiles: ['./vitest.setup.ts'],
  },
})
