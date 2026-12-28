import { defineConfig, devices } from '@playwright/test'

// Los números de TAG de las e2e reales (`e2e/real/f1.ts`): los comparten la preparación y todos los procesos de la corrida, que heredan esta variable.
process.env.TANDA_TAGS ??= String(1000 + (Math.floor(Date.now() / 10_000) % 9000))

const URL_BASE = process.env.KEYLOOP_URL ?? 'http://localhost:5173'

// E2E en tres medidas (UX-D7): `chromium` a 1366 x 768 (la caja, donde corren todos los e2e), `movil` a
// 360 x 740 y `tableta` a 768 x 1024, que solo corren e2e/responsivo.spec.ts (AC-UX-80 a AC-UX-91).
// Sin KEYLOOP_URL levanta el servidor de desarrollo; las pruebas del shell usan una API simulada
// (e2e/api-falsa.ts), así que no necesitan keyloop-api.
export default defineConfig({
  testDir: './e2e',
  use: { baseURL: URL_BASE, locale: 'es-MX', timezoneId: 'America/Monterrey' },
  projects: [
    // Las reales registran antes sus bloques de TAGs.
    { name: 'preparacion', testMatch: /real[\\/]preparacion\.setup\.ts/, use: { ...devices['Desktop Chrome'], viewport: { width: 1366, height: 768 } } },
    { name: 'real', testMatch: /real[\\/].*\.spec\.ts/, dependencies: ['preparacion'], use: { ...devices['Desktop Chrome'], viewport: { width: 1366, height: 768 } } },
    { name: 'chromium', testIgnore: /[\\/]real[\\/]/, use: { ...devices['Desktop Chrome'], viewport: { width: 1366, height: 768 } } },
    { name: 'movil', testMatch: /responsivo\.spec\.ts/, use: { ...devices['Desktop Chrome'], viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 } },
    { name: 'tableta', testMatch: /responsivo\.spec\.ts/, use: { ...devices['Desktop Chrome'], viewport: { width: 768, height: 1024 }, hasTouch: true, deviceScaleFactor: 2 } },
  ],
  webServer: process.env.KEYLOOP_URL
    ? undefined
    : { command: 'npm run dev -- --port 5173 --strictPort', url: URL_BASE, reuseExistingServer: true },
})
