import { expect, test, type Page } from '@playwright/test'
import { ApiFalsa, CONTRASENA } from './api-falsa'

// Guardar un alta sin cobro: `POST /titulares` no lleva llave, así que cada envío de más es otro titular. Se cuentan los envíos.

const SIN_SABER = 'No sabemos si se guardó. Busca al titular antes de guardar otra vez.'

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
  await expect(page.getByRole('alert')).toHaveText(SIN_SABER)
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

for (const [caso, estado, codigo, mensaje, esperado] of [
  ['un 503 del servidor', 503, null, '', SIN_SABER],
  ['un 500 de la API', 500, 'ERROR_INTERNO', 'Ocurrió un error inesperado.', SIN_SABER],
  ['un rechazo de la API', 409, 'TAG_DUPLICADO', 'El TAG 10000001 ya existe.', 'El TAG 10000001 ya existe.'],
] as const) {
  test(`con ${caso}, el alta dice lo que se sabe`, async ({ page }) => {
    const { envios, guardar } = await hastaGuardar(page)
    await page.route('**/api/v1/titulares', (r) => (r.request().method() === 'POST' ? r.fulfill(codigo ? { status: estado, json: { codigo, mensaje } } : { status: estado, body: 'x' }) : r.fallback()))
    await guardar.click()
    await expect(page.getByRole('alert').first()).toHaveText(esperado)
    expect(envios).toHaveLength(1)
  })
}

test('si se guardó pero la respuesta no llegó, manda a buscar al titular', async ({ page }) => {
  const { api, guardar } = await hastaGuardar(page)
  api.pierdeRespuesta = /POST .*\/titulares$/
  await guardar.click()
  await expect(page.getByRole('alert')).toHaveText(SIN_SABER)
  expect(api.altas).toHaveLength(1)
})
