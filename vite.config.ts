import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  plugins: [react()],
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
