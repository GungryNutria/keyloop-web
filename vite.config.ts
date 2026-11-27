import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  plugins: [react()],
  server: {
    // En desarrollo, /api llega a la API local como lo hará nginx en producción.
    proxy: { '/api': process.env.KEYLOOP_API ?? 'http://localhost:3000' },
  },
  test: { include: ['src/**/*.test.{ts,tsx}'] },
})
