import { expect, test, type Page } from '@playwright/test'
import { ApiFalsa, CONTRASENA } from './api-falsa'

// REQ-49 / AC-48 (spec 003): desde "Reponer" el ticket trae la reposición y solo los TAGs que deben. API simulada.

async function entrar(page: Page, estados: string[]) {
  const api = new ApiFalsa()
  api.estadosDePropuesta = estados
  await api.instalar(page)
  await page.goto('/entrar')
  await page.getByLabel('Usuario').fill('caja.norte')
  await page.getByLabel('Contraseña').fill(CONTRASENA)
  await page.keyboard.press('Enter')
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
}

const talon = (page: Page) => page.getByRole('region', { name: 'Vista previa del cobro' })
const tarjeta = (page: Page, n: string) => page.getByRole('group', { name: `TAG ${n}` })

async function reponerDesdeFicha(page: Page, numero: string) {
  await page.goto('/titular/maria')
  await page.getByRole('button', { name: `Reponer el TAG ${numero}` }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Reposición de TAG')
}

test.describe('AC-48: Reponer trae solo los TAGs que deben', () => {
  test('titular al corriente: el ticket trae solo la reposición', async ({ page }) => {
    await entrar(page, ['OK', 'OK', 'OK'])
    await reponerDesdeFicha(page, '10000001')
    await expect(tarjeta(page, '10000001')).toBeVisible()
    await expect(page.getByRole('group', { name: /^TAG 1000000[23]$/ })).toHaveCount(0)
    await tarjeta(page, '10000001').getByLabel(/Número del TAG nuevo que repone/).fill('10000888')
    await expect(talon(page)).toContainText('Reposición de 10000001')
    await expect(talon(page)).not.toContainText('Mensualidad')
    await expect(talon(page)).toContainText('$150.00')
  })

  test('con un deudor: la reposición y el deudor, sin los TAGs al corriente', async ({ page }) => {
    await entrar(page, ['OK', 'SUSPENDER', 'OK'])
    await reponerDesdeFicha(page, '10000001')
    await expect(tarjeta(page, '10000001')).toBeVisible()
    await expect(tarjeta(page, '10000002')).toBeVisible()
    await expect(tarjeta(page, '10000003')).toHaveCount(0)
    await tarjeta(page, '10000001').getByLabel(/Número del TAG nuevo que repone/).fill('10000888')
    await expect(talon(page)).toContainText('Reposición de 10000001')
    await expect(talon(page)).toContainText('TAG 10000002 · Mensualidad')
    await expect(talon(page)).not.toContainText('TAG 10000001 · Mensualidad')
    await expect(talon(page)).not.toContainText('10000003')
  })

  test('desde Cobrar el titular al corriente sigue con su mes siguiente', async ({ page }) => {
    await entrar(page, ['OK', 'OK', 'OK'])
    await page.goto('/titular/maria/cobrar')
    for (const n of ['10000001', '10000002', '10000003']) await expect(tarjeta(page, n)).toBeVisible()
    await expect(talon(page)).toContainText('TAG 10000001 · Mensualidad')
    await expect(talon(page)).toContainText('TAG 10000003 · Mensualidad')
  })
})
