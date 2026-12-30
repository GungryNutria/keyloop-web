import { expect, test, type Page } from '@playwright/test'
import { abrirAltaPorCobrar } from './alta-por-cobrar'
import { ApiFalsa, CONTRASENA, PERSONAS } from './api-falsa'
import { elegirMetodo } from './metodo'

// SCRUM-54: con el ticket en camino, o sin saber si se guardó, salir del cobro pregunta antes. API simulada y datos ficticios.

const TICKETS = /^POST \/api\/v1\/tickets$/
const pregunta = (page: Page) => page.getByRole('dialog', { name: '¿Salir sin saber si se guardó?' })
const seguir = (page: Page) => pregunta(page).getByRole('button', { name: 'Seguir aquí' })
const talon = (page: Page) => page.getByRole('region', { name: 'Vista previa del cobro' })
const reintentar = (page: Page) => talon(page).getByRole('button', { name: /^Reintentar/ })

async function abrir(page: Page, usuario = 'super.norte') {
  const api = new ApiFalsa()
  await api.instalar(page)
  const llaves: string[] = []
  page.on('request', (r) => { if (r.method() === 'POST' && r.url().endsWith('/api/v1/tickets')) llaves.push(r.headers()['idempotency-key'] ?? '') })
  await page.goto('/entrar')
  await page.getByLabel('Usuario').fill(usuario)
  await page.getByLabel('Contraseña').fill(CONTRASENA)
  await page.keyboard.press('Enter')
  if (usuario === 'caja.ambas') await page.getByRole('button', { name: /^Entrar a/ }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Caja' })).toBeVisible()
  await page.goto('/titular/maria')
  await page.getByRole('button', { name: /^Cobrar/ }).first().click()
  await expect(page).toHaveURL('/titular/maria/cobrar')
  await elegirMetodo(page)
  return { api, llaves }
}
async function perder(page: Page, api: ApiFalsa) {
  api.pierdeRespuesta = TICKETS
  await talon(page).getByRole('button', { name: /^Confirmar/ }).click()
  await expect(reintentar(page)).toBeEnabled()
  api.pierdeRespuesta = null
}

test('sin saber si se guardó: Atrás, el riel y Cancelar preguntan; «Seguir aquí» conserva Reintentar con la misma llave', async ({ page }) => {
  const { api, llaves } = await abrir(page)
  await perder(page, api)
  const salidas: (() => Promise<unknown>)[] = [
    () => page.evaluate(() => history.back()),
    () => page.getByRole('navigation', { name: 'Principal' }).getByRole('link', { name: /^Reportes/ }).click(),
    () => page.getByRole('button', { name: 'Cancelar', exact: true }).click(),
  ]
  for (const salir of salidas) {
    await salir()
    await expect(pregunta(page)).toContainText('revisa los tickets de María Ejemplo antes de volver a cobrar')
    await expect(seguir(page)).toBeFocused()
    await seguir(page).click()
    await expect(pregunta(page)).toHaveCount(0)
    await expect(page).toHaveURL('/titular/maria/cobrar')
  }
  await reintentar(page).click()
  await expect(page).toHaveURL(/\/ticket\//)
  await expect(pregunta(page)).toHaveCount(0)
  expect(llaves).toHaveLength(2)
  expect(llaves[1]).toBe(llaves[0])
  expect(api.tickets).toHaveLength(1)
})

test('si la cajera cambia algo sigue en duda; «Salir del cobro» sale, y sin duda no se pregunta', async ({ page }) => {
  const { api } = await abrir(page)
  await perder(page, api)
  await page.getByRole('button', { name: 'Un porta tag más' }).first().click()
  await expect(page.getByText(/^No sabemos si el ticket se guardó/)).toBeVisible()
  await page.getByRole('button', { name: 'Cancelar', exact: true }).click()
  if (process.env.CAPTURAS_54) { await page.waitForTimeout(400); await page.screenshot({ path: `${process.env.CAPTURAS_54}/salida-54.png` }) }
  await pregunta(page).getByRole('button', { name: 'Salir del cobro' }).click()
  await expect(page).toHaveURL('/titular/maria')
  await page.getByRole('button', { name: /^Cobrar/ }).first().click()
  await elegirMetodo(page)
  await page.getByRole('button', { name: 'Cancelar', exact: true }).click()
  await expect(page).toHaveURL('/titular/maria')
  await expect(pregunta(page)).toHaveCount(0)
})

test('mientras se envía también pregunta; si llega el ticket con la pregunta abierta, se abre', async ({ page }) => {
  await abrir(page)
  let soltar = () => {}
  const espera = new Promise<void>((ok) => { soltar = ok })
  await page.route('**/api/v1/tickets', async (r) => { await espera; await r.fallback() })
  await talon(page).getByRole('button', { name: /^Confirmar/ }).click()
  await page.evaluate(() => history.back())
  await expect(pregunta(page)).toContainText('El ticket se está guardando.')
  soltar()
  await expect(page).toHaveURL(/\/ticket\//)
  await expect(pregunta(page)).toHaveCount(0)
})

test('recargar o cerrar: lo pregunta el navegador solo con la duda', async ({ page }) => {
  const { api } = await abrir(page)
  const seDetiene = () => page.evaluate(() => !window.dispatchEvent(new Event('beforeunload', { cancelable: true })))
  expect(await seDetiene()).toBe(false)
  await perder(page, api)
  expect(await seDetiene()).toBe(true)
  await reintentar(page).click()
  // La dirección cambia antes de que se quite el cobro: se espera a ver el ticket.
  await expect(page.getByText('Ticket guardado')).toBeVisible()
  await expect(page).toHaveURL(/\/ticket\//)
  expect(await seDetiene()).toBe(false)
})

test('cambiar de privada pregunta una sola vez, con la verdad, y sale', async ({ page }) => {
  const { api } = await abrir(page, 'caja.ambas')
  await perder(page, api)
  await page.getByTestId('privada-activa').click()
  await page.getByRole('menuitem').filter({ hasNotText: 'Activa ahora' }).first().click()
  const dialogo = page.getByRole('dialog')
  await expect(dialogo).toContainText('No sabemos si el ticket de María Ejemplo se guardó. Si sales, revisa sus tickets')
  await dialogo.getByRole('button', { name: 'Cambiar y descartar' }).click()
  await expect(page).toHaveURL('/')
  await expect(page.getByRole('dialog')).toHaveCount(0)
})

const cerrarSesion = (page: Page) => page.getByRole('navigation', { name: 'Principal' }).getByRole('button', { name: 'Salir', exact: true })
const cierres = (api: ApiFalsa) => api.peticiones.filter((p) => /^DELETE \/api\/v1\/sesion$/.test(p)).length

test('«Salir» en duda pregunta antes de cerrar la sesión; «Seguir aquí» conserva la llave y queda un solo ticket', async ({ page }) => {
  const { api, llaves } = await abrir(page)
  await perder(page, api)
  await cerrarSesion(page).click()
  await expect(pregunta(page)).toContainText('Si sales, revisa los tickets de María Ejemplo')
  expect(cierres(api)).toBe(0)
  await seguir(page).click()
  await expect(pregunta(page)).toHaveCount(0)
  await reintentar(page).click()
  await expect(page).toHaveURL(/\/ticket\//)
  expect(cierres(api)).toBe(0)
  expect(llaves).toHaveLength(2)
  expect(llaves[1]).toBe(llaves[0])
  expect(api.tickets).toHaveLength(1)
})

test('«Salir» en duda y aceptado cierra la sesión sin preguntar otra vez', async ({ page }) => {
  const { api } = await abrir(page)
  await perder(page, api)
  await cerrarSesion(page).click()
  await pregunta(page).getByRole('button', { name: 'Salir del cobro' }).click()
  await expect(page).toHaveURL('/entrar')
  expect(cierres(api)).toBe(1)
  await expect(page.getByRole('dialog')).toHaveCount(0)
})

test('«Salir» sin duda, con el cobro a medias, sale directo', async ({ page }) => {
  const { api } = await abrir(page)
  await cerrarSesion(page).click()
  await expect(page).toHaveURL('/entrar')
  expect(cierres(api)).toBe(1)
})

test('en el celular, «Salir» del menú en duda también pregunta', async ({ page }) => {
  const { api } = await abrir(page)
  await perder(page, api)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.getByRole('button', { name: /^Abrir menú/ }).click()
  await cerrarSesion(page).click()
  await expect(pregunta(page)).toBeVisible()
  await expect(page.getByRole('navigation', { name: 'Principal' })).toHaveCount(0)
  await seguir(page).click()
  await expect(pregunta(page)).toHaveCount(0)
  await expect(page.getByRole('group', { name: 'Total y confirmar' }).getByRole('button', { name: /^Reintentar/ })).toBeEnabled()
  expect(cierres(api)).toBe(0)
})

// Con SCRUM-74 lo capturado se guarda aparte y el historial lleva solo una referencia.
const guardado = (page: Page) => page.evaluate(() => ({ historial: JSON.stringify(history.state), pestana: JSON.stringify({ ...sessionStorage }) }))

async function altaPorCobrar(page: Page) {
  const api = new ApiFalsa()
  await api.instalar(page)
  await page.goto('/entrar')
  await page.getByLabel('Usuario').fill('caja.norte')
  await page.getByLabel('Contraseña').fill(CONTRASENA)
  await page.keyboard.press('Enter')
  await expect(page.getByRole('heading', { level: 1, name: 'Caja' })).toBeVisible()
  await abrirAltaPorCobrar(page, 'Rosa Ficticia', '10000777')
  await elegirMetodo(page)
  return api
}

test('un alta sin duda: «Cancelar» sale sin preguntar y borra lo capturado', async ({ page }) => {
  await altaPorCobrar(page)
  expect((await guardado(page)).pestana).toContain('Rosa Ficticia')
  await page.getByRole('button', { name: 'Cancelar', exact: true }).click()
  await expect(page).toHaveURL('/')
  await expect(page.getByRole('heading', { level: 1, name: 'Caja' })).toBeVisible()
  await expect(pregunta(page)).toHaveCount(0)
  const despues = await guardado(page)
  expect(despues.pestana + despues.historial).not.toContain('Rosa Ficticia')
})

test('un alta en duda: «Seguir aquí» conserva lo capturado, «Salir del cobro» lo borra y el historial nunca trae a la persona', async ({ page }) => {
  const api = await altaPorCobrar(page)
  await perder(page, api)
  const cancelar = page.getByRole('button', { name: 'Cancelar', exact: true })
  await cancelar.click()
  await expect(pregunta(page)).toContainText('revisa los tickets de Rosa Ficticia')
  await seguir(page).click()
  await expect(pregunta(page)).toHaveCount(0)
  const antes = await guardado(page)
  expect(antes.pestana).toContain('Rosa Ficticia')
  expect(antes.historial).not.toContain('Rosa Ficticia')
  await cancelar.click()
  await pregunta(page).getByRole('button', { name: 'Salir del cobro' }).click()
  await expect(page).toHaveURL('/')
  await expect(page.getByRole('heading', { level: 1, name: 'Caja' })).toBeVisible()
  const despues = await guardado(page)
  expect(despues.pestana).not.toContain('Rosa Ficticia')
  expect(despues.historial).not.toContain('Rosa Ficticia')
})

test('en duda y en otra pestaña entra otra persona en la misma privada: esta va a Caja sin detenerse', async ({ page }) => {
  const { api } = await abrir(page, 'caja.norte')
  await perder(page, api)
  api.persona = PERSONAS['super.norte']!
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
  await expect(page).toHaveURL('/')
  await expect(page.getByText('super.norte').first()).toBeVisible()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.getByRole('button', { name: /^(Confirmar|Reintentar)/ })).toHaveCount(0)
})
