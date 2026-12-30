import { expect, test, type Page } from '@playwright/test'
import { ApiFalsa, CONTRASENA } from './api-falsa'
import { abrirAltaPorCobrar } from './alta-por-cobrar'
import { elegirMetodo } from './metodo'

// Un doble clic o un doble Enter manda UN envío. Se cuentan los POST que salen y sus llaves, no solo los tickets: la API que frena el
// segundo por otra regla esconde el fallo. API simulada y datos ficticios; hoy es 5 dic 2026.

const SIN_SABER = 'No sabemos si el ticket se guardó. Toca Reintentar: si ya se guardó, se abre; si no, se guarda ahora. No se cobra dos veces.'
const NUEVO = '10000888'
const confirmar = (page: Page) => page.getByRole('button', { name: /^Confirmar/ })
const talon = (page: Page) => page.getByRole('region', { name: 'Vista previa del cobro' })
const reintentar = (page: Page) => talon(page).getByRole('button', { name: /^Reintentar/ })
const tarjeta = (page: Page, numero: string) => page.getByRole('group', { name: `TAG ${numero}`, exact: true })
const metodo = (page: Page, nombre: string) => page.getByRole('group', { name: /^Método/ }).getByRole('button', { name: nombre, exact: true })

async function entrar(page: Page, preparar?: (api: ApiFalsa) => void) {
  const api = new ApiFalsa()
  api.deudaDePropuesta = [{ tagId: 'tm2', estado: 'SUSPENDER', desde: '2026-10', meses: 3 }]
  preparar?.(api)
  await api.instalar(page)
  const envios: string[] = []
  page.on('request', (r) => { if (r.method() === 'POST' && r.url().endsWith('/api/v1/tickets')) envios.push(r.headers()['idempotency-key'] ?? '') })
  await page.goto('/entrar')
  await page.getByLabel('Usuario').fill('caja.norte')
  await page.getByLabel('Contraseña').fill(CONTRASENA)
  await page.keyboard.press('Enter')
  await expect(page.getByRole('heading', { level: 1, name: 'Caja' })).toBeVisible()
  return { api, envios }
}

const COBROS: Record<string, (page: Page) => Promise<void>> = {
  mensualidad: async (page) => { await page.goto('/titular/maria/cobrar') },
  anualidad: async (page) => {
    await page.goto('/titular/maria/cobrar')
    await tarjeta(page, '10000002').getByRole('button', { name: 'Anualidad' }).click()
  },
  alta: async (page) => {
    await abrirAltaPorCobrar(page, 'Nora Ejemplo', NUEVO)
    await expect(page.getByRole('heading', { level: 1, name: 'Alta y cobro de Nora Ejemplo' })).toBeVisible()
  },
  'ficha → Agregar TAG': async (page) => {
    await page.goto('/titular/maria')
    await page.getByRole('button', { name: 'Agregar TAG', exact: true }).click()
    await page.getByLabel('Número de TAG 1 (8 dígitos)').fill(NUEVO)
    await page.getByRole('button', { name: /^Cobrar/ }).click()
    await expect(page.getByRole('heading', { name: 'Venta de TAG nuevo', level: 1 })).toBeVisible()
  },
}

/** Dos clics en la misma tarea: el segundo llega antes de que React repinte. */
const dosClics = (page: Page, nombre = /^Confirmar/) => talon(page).getByRole('button', { name: nombre }).evaluate((b: HTMLElement) => { b.click(); b.click() })
const GESTOS: Record<string, (page: Page) => Promise<void>> = {
  'dos clics seguidos': (page) => dosClics(page),
  'doble clic con la máquina trabada': async (page) => {
    const c = (await confirmar(page).boundingBox())!
    await page.mouse.move(c.x + c.width / 2, c.y + c.height / 2)
    await page.evaluate(() => { setTimeout(() => { const fin = performance.now() + 700; while (performance.now() < fin); }, 0) })
    await Promise.all([page.mouse.down(), page.mouse.up(), page.mouse.down(), page.mouse.up()])
  },
  'doble Enter': (page) => page.evaluate(() => {
    ;(document.activeElement as HTMLElement | null)?.blur()
    for (let i = 0; i < 2; i++) document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }))
  }),
}

for (const [cobro, abrir] of Object.entries(COBROS)) for (const [gesto, hacer] of Object.entries(GESTOS)) {
  test(`${cobro}, ${gesto}: un envío y un ticket`, async ({ page }) => {
    const { api, envios } = await entrar(page)
    await abrir(page)
    await elegirMetodo(page)
    await expect(confirmar(page)).toBeEnabled()
    await hacer(page)
    await expect(page).toHaveURL(/\/ticket\/t1/)
    await page.waitForTimeout(500)
    expect(envios).toHaveLength(1)
    expect(api.tickets).toHaveLength(1)
  })
}

const FALLOS: Record<string, { falla: (page: Page, api: ApiFalsa) => Promise<unknown>; arregla: (page: Page, api: ApiFalsa) => Promise<unknown>; boton: RegExp }> = {
  'la red se corta': { falla: async (_, api) => { api.redCaida = true }, arregla: async (_, api) => { api.redCaida = false }, boton: /^Reintentar/ },
  // La API simulada contesta aun sin red: además se corta. Lo que se prueba es `navigator.onLine` en falso, con el que TanStack pondría el envío en pausa.
  'la computadora está sin red': {
    falla: async (page, api) => { api.redCaida = true; await page.context().setOffline(true) },
    arregla: async (page, api) => { api.redCaida = false; await page.context().setOffline(false) }, boton: /^Reintentar/,
  },
  'la API contesta 503': {
    falla: (page) => page.route('**/api/v1/tickets', (r) => (r.request().method() === 'POST' ? r.fulfill({ status: 503, body: 'x' }) : r.fallback())),
    arregla: (page) => page.unroute('**/api/v1/tickets'), boton: /^Reintentar/,
  },
  'la API lo rechaza': {
    falla: (page) => page.route('**/api/v1/tickets', (r) => (r.request().method() === 'POST' ? r.fulfill({ status: 422, json: { codigo: 'PRUEBA', mensaje: 'No se pudo.' } }) : r.fallback())),
    arregla: (page) => page.unroute('**/api/v1/tickets'), boton: /^Confirmar/,
  },
}
for (const [caso, { falla, arregla, boton }] of Object.entries(FALLOS)) {
  test(`si ${caso}, el botón vuelve a servir y otro doble clic también manda uno solo`, async ({ page }) => {
    const { api, envios } = await entrar(page)
    await COBROS.mensualidad!(page)
    await elegirMetodo(page)
    await expect(confirmar(page)).toBeEnabled()
    await falla(page, api)
    for (const n of [1, 2]) {
      await dosClics(page, n === 1 ? /^Confirmar/ : boton)
      await expect(talon(page).getByRole('alert')).toContainText(boton.source.includes('Reintentar') ? SIN_SABER : 'No se pudo.')
      await expect(talon(page).getByRole('button', { name: boton })).toBeEnabled()
      expect(envios).toHaveLength(n)
    }
    await arregla(page, api)
    await dosClics(page, boton)
    await expect(page).toHaveURL(/\/ticket\/t1/)
    await page.waitForTimeout(500)
    expect(envios).toHaveLength(3)
    expect(new Set(envios).size).toBe(1)
    expect(api.tickets).toHaveLength(1)
  })
}

/** Lo que se mandó no se puede cambiar: ni con el ratón, ni con el teclado, ni con los atajos. */
async function nadaCambia(page: Page) {
  const total = () => page.getByRole('main').getByText(/^(Total|A cobrar)$/).last().locator('..').innerText()
  const antes = await total()
  await expect(confirmar(page)).toHaveCount(0)
  const locales = page.locator('main [inert]')
  await expect(locales.getByText('Un ticket es de un solo titular.')).toBeVisible()
  for (const campo of await locales.locator('button, input, [role=group][tabindex]').all()) {
    await campo.evaluate((x: HTMLElement) => x.focus())
    expect(await campo.evaluate((x) => x === document.activeElement)).toBe(false)
  }
  const mas = locales.locator('button[aria-label="Un porta tag más"]')
  await mas.evaluate((x) => x.scrollIntoView({ block: 'center' }))
  const porta = (await mas.boundingBox())!
  await page.mouse.click(porta.x + porta.width / 2, porta.y + porta.height / 2)
  for (const tecla of ['Alt+a', 'Alt+m', 'Alt+s', 'ArrowUp']) await page.keyboard.press(tecla)
  await expect(page.getByRole('dialog')).toHaveCount(0)
  expect(await total()).toBe(antes)
}

test('con un envío del que no se supo no se cambia nada, y «Reintentar» abre ese mismo ticket', async ({ page }) => {
  const { api, envios } = await entrar(page)
  await COBROS.mensualidad!(page)
  await elegirMetodo(page)
  await expect(confirmar(page)).toBeEnabled()
  api.pierdeTicket = true
  // El ticket sí se guardó: lo que se debe ya es otra cosa.
  api.alCobrar = () => { api.pagadoEnOtraCaja.tm2 = '2026-12'; api.deudaDePropuesta = [{ tagId: 'tm2', estado: 'AVISAR', desde: '2027-01', meses: 1 }] }
  await confirmar(page).click()
  await expect(reintentar(page)).toBeEnabled()
  api.pierdeTicket = false
  await nadaCambia(page)
  // Al volver la red la pantalla no se rearma con lo que ahora se debe.
  await page.context().setOffline(true)
  await page.waitForTimeout(300)
  await page.context().setOffline(false)
  await page.waitForTimeout(500)
  await expect(tarjeta(page, '10000002')).not.toContainText('ene 2027')
  await expect(page.getByText(/Otra caja ya cobró/)).toHaveCount(0)
  await expect(talon(page).getByRole('alert')).toContainText(SIN_SABER)
  await dosClics(page, /^Reintentar/)
  await expect(page).toHaveURL(/\/ticket\/t1/)
  expect(envios).toHaveLength(2)
  expect(envios[1]).toBe(envios[0])
  expect(api.tickets).toHaveLength(1)
})

test('en el teléfono, el aviso y «Reintentar» quedan a la vista abajo', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 })
  const { api } = await entrar(page)
  await COBROS.mensualidad!(page)
  await elegirMetodo(page)
  await expect(confirmar(page)).toBeEnabled()
  api.redCaida = true
  await confirmar(page).click()
  const barra = page.getByRole('group', { name: 'Total y confirmar' })
  await expect(barra.getByRole('alert')).toHaveText(`${SIN_SABER} Mientras tanto no se puede cambiar nada.`)
  await expect(barra.getByRole('alert')).toBeInViewport({ ratio: 1 })
  await expect(barra.getByRole('button', { name: 'Reintentar' })).toBeInViewport({ ratio: 1 })
  // «Cancelar» solo está junto a «Reintentar», en un renglón debajo del total.
  const cancelar = page.getByRole('main').getByRole('button', { name: 'Cancelar', exact: true })
  await expect(cancelar).toHaveCount(1)
  const [total, c, x] = await Promise.all([barra.getByRole('status'), cancelar, barra.getByRole('button', { name: 'Reintentar' })].map(async (l) => (await l.boundingBox())!))
  expect(c!.y).toBeGreaterThanOrEqual(total!.y + total!.height)
  expect(c!.y).toBe(x!.y)
  expect([c!.height, x!.height]).toEqual([48, 48])
  await nadaCambia(page)
  await barra.getByRole('button', { name: 'Reintentar' }).click()
  await expect(barra.getByRole('alert')).toHaveText(`${SIN_SABER} Mientras tanto no se puede cambiar nada. Sigue sin respuesta. Revisa la conexión y reintenta.`)
  await barra.getByRole('button', { name: 'Reintentar' }).click({ trial: true })
})

test('la duda se quita cuando la API contesta que ese envío no se hizo; entonces se corrige y se cobra con otra llave', async ({ page }) => {
  const { api, envios } = await entrar(page)
  await COBROS.mensualidad!(page)
  await elegirMetodo(page)
  await expect(confirmar(page)).toBeEnabled()
  api.redCaida = true
  await confirmar(page).click()
  await expect(reintentar(page)).toBeEnabled()
  api.redCaida = false
  // Un 429 no dice si se guardó: sigue en duda.
  await page.route('**/api/v1/tickets', (r) => r.fulfill({ status: 429, json: { codigo: 'DEMASIADAS', mensaje: 'Espera un momento.' } }), { times: 1 })
  await reintentar(page).click()
  await expect(talon(page).getByRole('alert')).toContainText(`${SIN_SABER} Mientras tanto no se puede cambiar nada. Espera un momento.`)
  await nadaCambia(page)
  await FALLOS['la API lo rechaza']!.falla(page, api)
  await page.evaluate(() => { (document.activeElement as HTMLElement | null)?.blur() })
  await page.keyboard.press('Enter')
  await expect(talon(page).getByRole('alert')).toContainText('No se pudo.')
  await expect(reintentar(page)).toHaveCount(0)
  await expect(page.locator('main [inert]')).toHaveCount(0)
  expect(new Set(envios).size).toBe(1)
  await FALLOS['la API lo rechaza']!.arregla(page, api)
  await metodo(page, 'Tarjeta').click()
  await confirmar(page).click()
  await expect(page).toHaveURL(/\/ticket\/t1/)
  expect(envios).toHaveLength(4)
  expect(envios[3]).not.toBe(envios[0])
  expect(api.tickets).toHaveLength(1)
})
