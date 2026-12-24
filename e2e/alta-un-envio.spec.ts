import { expect, test, type Page } from '@playwright/test'
import { ApiFalsa, CONTRASENA } from './api-falsa'

// Guardar un alta sin cobro: `POST /titulares` no lleva llave, así que cada envío de más es otro titular. Se cuentan los envíos.

async function hastaGuardar(page: Page) {
  const api = new ApiFalsa()
  await api.instalar(page)
  const envios: string[] = []
  page.on('request', (r) => { if (r.method() === 'POST' && r.url().endsWith('/api/v1/titulares')) envios.push(r.url()) })
  await page.goto('/entrar')
  await page.getByLabel('Usuario').fill('caja.norte')
  await page.getByLabel('Contraseña').fill(CONTRASENA)
  await page.keyboard.press('Enter')
  await expect(page.getByRole('heading', { level: 1, name: 'Caja' })).toBeVisible()
  await page.goto('/alta')
  await page.getByRole('button', { name: 'Proveedor', exact: true }).click()
  await page.getByLabel('Nombre', { exact: true }).fill('Proveedor Ejemplo')
  await page.getByLabel('Teléfono').fill('5555500330')
  for (const paso of ['Vehículos de Proveedor Ejemplo', 'TAGs de Proveedor Ejemplo', 'Resumen antes de guardar']) {
    await page.getByRole('button', { name: /^Siguiente/ }).click()
    await expect(page.getByRole('heading', { name: paso })).toBeVisible()
  }
  return { api, envios, guardar: page.getByRole('button', { name: /^Guardar/ }) }
}

test('dos clics seguidos en Guardar dan de alta a un solo titular', async ({ page }) => {
  const { api, envios, guardar } = await hastaGuardar(page)
  await guardar.evaluate((b: HTMLElement) => { b.click(); b.click() })
  await expect(page).toHaveURL(/\/titular\/nuevo-/)
  await page.waitForTimeout(500)
  expect(envios).toHaveLength(1)
  expect(api.altas).toHaveLength(1)
})

test('sin red falla en el momento, no sale solo al volver la conexión, y Guardar vuelve a servir', async ({ page }) => {
  const { api, envios, guardar } = await hastaGuardar(page)
  // La API simulada contesta aun sin red: además se corta. Lo que se prueba es `navigator.onLine` en falso.
  api.sinRed = /POST .*\/titulares$/
  await page.context().setOffline(true)
  await guardar.click()
  await expect(page.getByRole('alert')).toContainText('No se pudo conectar con el servidor.')
  api.sinRed = null
  await page.context().setOffline(false)
  await page.waitForTimeout(700)
  expect(envios).toHaveLength(1)
  expect(api.altas).toEqual([])
  await guardar.evaluate((b: HTMLElement) => { b.click(); b.click() })
  await expect(page).toHaveURL(/\/titular\/nuevo-/)
  await page.waitForTimeout(500)
  expect(envios).toHaveLength(2)
  expect(api.altas).toHaveLength(1)
})
