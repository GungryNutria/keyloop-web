import AxeBuilder from '@axe-core/playwright'
import { expect, type Page } from '@playwright/test'

// Las E2E de e2e/real/ corren contra keyloop-api de verdad (Postgres 17 con F1 sembrado).
// Ver README, "E2E con la API real". La contraseña es la de F1, ficticia.
export const CONTRASENA_F1 = 'demo-f1-no-real'

export async function entrarComo(page: Page, usuario: string, privada?: string) {
  await page.goto('/entrar')
  await page.getByLabel('Usuario').fill(usuario)
  await page.getByLabel('Contraseña').fill(CONTRASENA_F1)
  await page.keyboard.press('Enter')
  if (privada) {
    await expect(page.getByRole('heading', { name: 'Elegir privada' })).toBeVisible()
    await page.getByRole('radio', { name: new RegExp(privada) }).click()
    await page.keyboard.press('Enter')
  }
  await expect(page.getByRole('navigation', { name: 'Principal' })).toBeVisible()
}

export async function sinViolacionesGraves(page: Page) {
  const r = await new AxeBuilder({ page }).analyze()
  const graves = r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')
  expect(graves, JSON.stringify(graves.map((v) => ({ id: v.id, nodos: v.nodes.map((n) => [n.html.slice(0, 140), n.any[0]?.message?.slice(0, 160)]) })))).toEqual([])
}

export const unico = (base: string) => `${base} ${Date.now().toString(36)}`
