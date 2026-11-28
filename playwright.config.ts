import { defineConfig, devices } from '@playwright/test'

const URL_BASE = process.env.KEYLOOP_URL ?? 'http://localhost:5173'

// E2E en tres medidas (UX-D7): `chromium` a 1366 x 768 (la caja, donde corren todos los e2e), `movil` a
// 360 x 740 y `tableta` a 768 x 1024, que solo corren e2e/responsivo.spec.ts (AC-UX-80 a AC-UX-91).
// Sin KEYLOOP_URL levanta el servidor de desarrollo; las pruebas del shell usan una API simulada
// (e2e/api-falsa.ts), así que no necesitan keyloop-api.
export default defineConfig({
  testDir: './e2e',
  use: { baseURL: URL_BASE, locale: 'es-MX', timezoneId: 'America/Monterrey' },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1366, height: 768 } } },
    { name: 'movil', testMatch: /responsivo\.spec\.ts/, use: { ...devices['Desktop Chrome'], viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 } },
    { name: 'tableta', testMatch: /responsivo\.spec\.ts/, use: { ...devices['Desktop Chrome'], viewport: { width: 768, height: 1024 }, hasTouch: true, deviceScaleFactor: 2 } },
  ],
  webServer: process.env.KEYLOOP_URL
    ? undefined
    : { command: 'npm run dev -- --port 5173 --strictPort', url: URL_BASE, reuseExistingServer: true },
})
