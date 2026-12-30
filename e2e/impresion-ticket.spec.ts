import { expect, test, type Page } from '@playwright/test'
import { ApiFalsa, CONTRASENA } from './api-falsa'
import { abrirAltaPorCobrar } from './alta-por-cobrar'
import { elegirMetodo } from './metodo'

// El ticket recién cobrado se manda a imprimir una vez, también cuando la respuesta tarda o se pierde. Datos inventados. Regresar con la flecha,
// recargar y entrar con otra persona están en `historial-privado.spec.ts`.
const TICKETS = /^POST \/api\/v1\/tickets$/
const pregunta = (page: Page) => page.getByRole('dialog', { name: '¿Salir sin saber si se guardó?' })
const confirmar = (page: Page) => page.getByRole('button', { name: /^(Confirmar|Reintentar)/ }).first()
const seguirAqui = (page: Page) => pregunta(page).getByRole('button', { name: 'Seguir aquí' }).click()
const atras = (page: Page) => page.evaluate(() => history.back())

async function entrar(page: Page) {
  const api = new ApiFalsa()
  await api.instalar(page)
  const llaves: string[] = []
  page.on('request', (r) => { if (r.method() === 'POST' && r.url().endsWith('/api/v1/tickets')) llaves.push(r.headers()['idempotency-key'] ?? '') })
  await page.goto('/entrar')
  await page.getByLabel('Usuario').fill('caja.norte')
  await page.getByLabel('Contraseña').fill(CONTRASENA)
  await page.keyboard.press('Enter')
  await expect(page.getByRole('heading', { level: 1, name: 'Caja' })).toBeVisible()
  return { api, llaves }
}
async function alCobro(page: Page) {
  await page.goto('/titular/maria')
  await page.getByRole('button', { name: /^Cobrar/ }).first().click()
  await elegirMetodo(page)
  await expect(confirmar(page)).toBeEnabled()
}
/** La respuesta del cobro no llega hasta soltarla. */
async function detener(page: Page) {
  let soltar = () => {}
  const p = new Promise<void>((ok) => { soltar = ok })
  await page.route('**/api/v1/tickets', async (r) => { if (r.request().method() === 'POST') await p; await r.fallback() })
  return () => soltar()
}
/** Cuántas veces se pidió el PDF para imprimir, ya en el ticket y pasado el momento de repetirlo. */
async function impresos(page: Page, api: ApiFalsa) {
  await expect(page).toHaveURL(/\/ticket\//)
  const cuantos = () => api.peticiones.filter((x) => /^GET \/api\/v1\/tickets\/[^/]+\/pdf$/.test(x)).length
  await expect.poll(cuantos).toBeGreaterThan(0)
  await page.waitForTimeout(600)
  return cuantos()
}

test('la respuesta tarda, con «Atrás» y «Seguir aquí»', async ({ page }) => {
  const { api } = await entrar(page)
  await alCobro(page)
  const soltar = await detener(page)
  await confirmar(page).click()
  await atras(page)
  await seguirAqui(page)
  soltar()
  expect(await impresos(page, api)).toBe(1)
})
test('la respuesta llega con la pregunta de salir abierta', async ({ page }) => {
  const { api } = await entrar(page)
  await alCobro(page)
  const soltar = await detener(page)
  await confirmar(page).click()
  await atras(page)
  await expect(pregunta(page)).toBeVisible()
  soltar()
  expect(await impresos(page, api)).toBe(1)
})
test('se pierde la respuesta y se reintenta: un ticket, la misma llave y una impresión', async ({ page }) => {
  const { api, llaves } = await entrar(page)
  await alCobro(page)
  api.pierdeRespuesta = TICKETS
  await confirmar(page).click()
  await expect(page.getByRole('button', { name: /^Reintentar/ }).first()).toBeEnabled()
  api.pierdeRespuesta = null
  await atras(page)
  await seguirAqui(page)
  await page.getByRole('button', { name: /^Reintentar/ }).first().click()
  expect(await impresos(page, api)).toBe(1)
  expect(api.tickets).toHaveLength(1)
  expect(llaves).toHaveLength(2)
  expect(new Set(llaves).size).toBe(1)
})
test('dos cobros sin recargar: cada uno se imprime una vez, y pasar por el primero con las flechas no lo repite', async ({ page }) => {
  const { api } = await entrar(page)
  await alCobro(page)
  await confirmar(page).click()
  expect(await impresos(page, api)).toBe(1)
  await page.goBack()
  await expect(page).toHaveURL('/titular/maria')
  await page.goForward()
  expect(await impresos(page, api)).toBe(1)
  await page.goBack()
  await page.getByRole('button', { name: /^Cobrar/ }).first().click()
  await elegirMetodo(page)
  await confirmar(page).click()
  await expect.poll(() => api.tickets.length).toBe(2)
  await expect.poll(() => impresos(page, api)).toBe(2)
})
test('el alta también se imprime una vez', async ({ page }) => {
  const { api } = await entrar(page)
  api.titulares.set('nuevo', { ...api.titulares.get('maria')!, id: 'nuevo', nombre: 'Rosa Ficticia' })
  await abrirAltaPorCobrar(page, 'Rosa Ficticia', '10000777')
  await elegirMetodo(page)
  await confirmar(page).click()
  expect(await impresos(page, api)).toBe(1)
})
test('si el PDF no llega, lo dice y el ticket sigue abierto', async ({ page }) => {
  const { api } = await entrar(page)
  await page.route(/\/tickets\/[^/]+\/pdf$/, (r) => r.abort('failed'))
  await alCobro(page)
  await confirmar(page).click()
  await expect(page).toHaveURL(/\/ticket\//)
  await expect(page.getByText(/La impresión no salió/).first()).toBeVisible()
  expect(api.tickets).toHaveLength(1)
})
