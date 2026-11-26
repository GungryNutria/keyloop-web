import { defineConfig, devices } from '@playwright/test'

// Las pruebas E2E entran con las pantallas (T-23 en adelante); aquí solo queda la base.
export default defineConfig({
  testDir: './e2e',
  use: {
    baseURL: process.env.KEYLOOP_URL ?? 'http://localhost:5173',
    viewport: { width: 1366, height: 768 },
    locale: 'es-MX',
    timezoneId: 'America/Monterrey',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1366, height: 768 } } }],
})
