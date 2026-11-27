import { defineConfig, devices } from '@playwright/test'

const URL_BASE = process.env.KEYLOOP_URL ?? 'http://localhost:5173'

// E2E a 1366 x 768 (la caja). Sin KEYLOOP_URL levanta el servidor de desarrollo; las pruebas del
// shell usan una API simulada (e2e/api-falsa.ts), así que no necesitan keyloop-api.
export default defineConfig({
  testDir: './e2e',
  use: { baseURL: URL_BASE, locale: 'es-MX', timezoneId: 'America/Monterrey' },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1366, height: 768 } } }],
  webServer: process.env.KEYLOOP_URL
    ? undefined
    : { command: 'npm run dev -- --port 5173 --strictPort', url: URL_BASE, reuseExistingServer: true },
})
