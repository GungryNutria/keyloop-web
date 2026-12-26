import { expect, test, type Page } from '@playwright/test'
import { ApiFalsa, CONTRASENA } from './api-falsa'

// Guardar un alta sin cobro. Spec 038 (fix A): `POST /titulares` lleva una `Idempotency-Key` atada al cuerpo: repetir lo mismo no duplica y
// editar un dato es otra alta. Se cuentan los envíos y se guarda la llave de cada uno.

// Los mismos textos de `AVISO_ALTA` (src/rutas/alta/guardarAlta.ts); e2e no importa código de la app.
const SIN_SABER = 'No sabemos si se guardó. Vuelve a darle Guardar: no se repetirá.'
const EN_CURSO = 'Esta alta todavía se está guardando. Espera un momento y vuelve a darle Guardar: no se repetirá.'
const BUSCAR = 'No sabemos si se guardó. Busca al titular antes de guardar otra vez.'

async function alResumen(page: Page, nombre: string) {
  for (const paso of [`Vehículos de ${nombre}`, `TAGs de ${nombre}`, 'Resumen antes de guardar']) {
    await page.getByRole('button', { name: /^Siguiente/ }).click()
    await expect(page.getByRole('heading', { name: paso })).toBeVisible()
  }
}

async function hastaGuardar(page: Page) {
  const api = new ApiFalsa()
  await api.instalar(page)
  /** La llave de cada envío. */
  const envios: (string | undefined)[] = []
  page.on('request', (r) => { if (r.method() === 'POST' && r.url().endsWith('/api/v1/titulares')) envios.push(r.headers()['idempotency-key']) })
  await page.goto('/entrar')
  await page.getByLabel('Usuario').fill('caja.norte')
  await page.getByLabel('Contraseña').fill(CONTRASENA)
  await page.keyboard.press('Enter')
  await expect(page.getByRole('heading', { level: 1, name: 'Caja' })).toBeVisible()
  await page.goto('/alta')
  await page.getByRole('button', { name: 'Proveedor', exact: true }).click()
  await page.getByLabel('Nombre', { exact: true }).fill('Proveedor Ejemplo')
  await page.getByLabel('Teléfono').fill('5555500330')
  await alResumen(page, 'Proveedor Ejemplo')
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
  expect(envios[1]).toBe(envios[0])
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

test('A6: si se guardó pero la respuesta no llegó, Guardar otra vez abre la misma ficha, sin otro titular', async ({ page }) => {
  const { api, envios, guardar } = await hastaGuardar(page)
  api.pierdeRespuesta = /POST .*\/titulares$/
  await guardar.click()
  await expect(page.getByRole('alert')).toHaveText(SIN_SABER)
  expect(api.altas).toHaveLength(1)
  api.pierdeRespuesta = null
  await guardar.click()
  await expect(page).toHaveURL(/\/titular\/nuevo-1$/)
  expect(envios).toHaveLength(2)
  expect(envios[0]).toBeTruthy()
  expect(envios[1]).toBe(envios[0])
  expect(api.altas).toHaveLength(1)
})

test('A7: tras un envío en duda, editar un dato manda a buscar al titular y estrena llave', async ({ page }) => {
  const { api, envios, guardar } = await hastaGuardar(page)
  api.pierdeRespuesta = /POST .*\/titulares$/
  await guardar.click()
  await expect(page.getByRole('alert')).toHaveText(SIN_SABER)
  api.pierdeRespuesta = null
  for (let i = 0; i < 3; i++) await page.getByRole('button', { name: /^Volver/ }).click()
  await page.getByLabel('Nombre', { exact: true }).fill('Proveedor Corregido')
  await alResumen(page, 'Proveedor Corregido')
  await expect(page.getByRole('alert')).toHaveText(BUSCAR)
  await guardar.click()
  await expect(page).toHaveURL(/\/titular\/nuevo-2$/)
  expect(envios[1]).toBeTruthy()
  expect(envios[1]).not.toBe(envios[0])
  // El dato corregido sí se guarda: con la llave anterior, la API habría devuelto la ficha vieja.
  expect(api.altas).toMatchObject([{ nombre: 'Proveedor Ejemplo' }, { nombre: 'Proveedor Corregido' }])
})

test('409 SOLICITUD_EN_CURSO: lo dice y el reintento lleva la misma llave', async ({ page }) => {
  const { api, envios, guardar } = await hastaGuardar(page)
  const enCurso = { codigo: 'SOLICITUD_EN_CURSO', mensaje: 'Esa alta ya se está registrando; vuelve a intentar con la misma llave.' }
  await page.route('**/api/v1/titulares', (r) => (r.request().method() === 'POST' ? r.fulfill({ status: 409, json: enCurso }) : r.fallback()), { times: 1 })
  await guardar.click()
  await expect(page.getByRole('alert')).toHaveText(EN_CURSO)
  await guardar.click()
  await expect(page).toHaveURL(/\/titular\/nuevo-1$/)
  expect(envios[1]).toBe(envios[0])
  expect(api.altas).toHaveLength(1)
})
