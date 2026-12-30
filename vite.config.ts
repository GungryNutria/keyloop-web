import react from '@vitejs/plugin-react'
import { fileURLToPath } from 'node:url'
import type { Connect, Plugin } from 'vite'
import { defineConfig } from 'vitest/config'

/** Las páginas públicas son otro HTML: la firma (spec 045) y el pre-registro (spec 051). Aquí se sirven sin `.html`, como lo hace nginx en producción. */
const paginasPublicas = (): Plugin => {
  const servir: Connect.NextHandleFunction = (req, _res, sigue) => { const x = /^\/(firma|registro)(\?|$)/.exec(req.url ?? ''); if (x) req.url = `/${x[1]}.html`; sigue() }
  return { name: 'paginas-publicas', configureServer: (s) => { s.middlewares.use(servir) }, configurePreviewServer: (s) => { s.middlewares.use(servir) } }
}
const html = (n: string) => fileURLToPath(new URL(n, import.meta.url))

export default defineConfig({
  plugins: [react(), paginasPublicas()],
  build: { rollupOptions: { input: { index: html('./index.html'), firma: html('./firma.html'), registro: html('./registro.html') } } },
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
