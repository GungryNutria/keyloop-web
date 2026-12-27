import { expect, test, type Page } from '@playwright/test'
import { ApiFalsa, CONTRASENA } from './api-falsa'
import { elegirMetodo } from './metodo'

// Al volver la red, TanStack relee la propuesta y la configuración. Eso no debe borrar lo que la cajera ya capturó en el cobro, ni dejar
// confirmar con una propuesta que ya cambió. API simulada y datos ficticios; hoy es 5 dic 2026.

const NUEVO = '10000888'
const confirmar = (page: Page) => page.getByRole('button', { name: /^Confirmar/ })
const tarjeta = (page: Page, nombre: string) => page.getByRole('group', { name: nombre, exact: true })
const total = (page: Page, t: string) => expect(page.getByRole('status', { name: `Total ${t}`, exact: true })).toBeVisible()
const sueltos = (page: Page) => page.getByRole('group', { name: 'Porta tag suelto', exact: true })
const efectivo = (page: Page) => page.getByRole('group', { name: /^Método/ }).getByRole('button', { name: 'Efectivo', exact: true })

async function abrir(page: Page, preparar?: (api: ApiFalsa) => void) {
  const api = new ApiFalsa()
  // 10000001 está dentro de su plazo (se puede quitar); 10000002 debe desde octubre.
  api.deudaDePropuesta = [{ tagId: 'tm1', estado: 'MOROSO', desde: '2026-12', meses: 1 }, { tagId: 'tm2', estado: 'SUSPENDER', desde: '2026-10', meses: 3 }]
  preparar?.(api)
  await api.instalar(page)
  await page.goto('/entrar')
  await page.getByLabel('Usuario').fill('caja.norte')
  await page.getByLabel('Contraseña').fill(CONTRASENA)
  await page.keyboard.press('Enter')
  await expect(page.getByRole('heading', { level: 1, name: 'Caja' })).toBeVisible()
  await page.goto('/titular/maria')
  await page.getByRole('button', { name: /^Cobrar/ }).first().click()
  await expect(tarjeta(page, 'TAG 10000002')).toBeVisible()
  return api
}

/** Quita un TAG, sube el otro a 4 meses, agrega uno nuevo con su vehículo, dos porta TAG y un ajuste, y elige el método. */
async function capturar(page: Page) {
  await page.getByRole('button', { name: 'Quitar el TAG 10000001 del ticket' }).click()
  await tarjeta(page, 'TAG 10000002').getByRole('button', { name: /^Un mes más/ }).click()
  await page.getByRole('button', { name: 'Agregar TAG nuevo' }).click()
  await page.getByLabel('Número del TAG nuevo (8 dígitos)').fill(NUEVO)
  for (let i = 0; i < 2; i++) await sueltos(page).getByRole('button', { name: 'Un porta tag más' }).click()
  await page.getByLabel('Motivo del ajuste').fill('Recargo de prueba')
  await elegirMetodo(page)
  // 4 + 1 meses de $90.00, el TAG de $200.00 y dos porta TAG de $30.00.
  await total(page, '$710.00')
  await expect(confirmar(page)).toBeEnabled()
}
async function intacto(page: Page) {
  await expect(tarjeta(page, 'TAG 10000001')).toHaveCount(0)
  await expect(tarjeta(page, 'TAG 10000002')).toContainText('4 meses')
  await expect(page.getByLabel('Número del TAG nuevo (8 dígitos)')).toHaveValue(NUEVO)
  await expect(sueltos(page)).toContainText(/2.*\$60\.00/)
  await expect(page.getByLabel('Motivo del ajuste')).toHaveValue('Recargo de prueba')
  await expect(efectivo(page)).toHaveAttribute('aria-pressed', 'true')
}
const propuestas = (api: ApiFalsa) => api.peticiones.filter((p) => p.includes('/cobro/propuesta')).length

/** Corta la red del navegador y la regresa; espera a que la propuesta se relea. */
async function reconectar(page: Page, api: ApiFalsa) {
  const antes = propuestas(api)
  await page.context().setOffline(true)
  await page.waitForTimeout(300)
  await page.context().setOffline(false)
  await expect.poll(() => propuestas(api)).toBeGreaterThan(antes)
  await page.waitForTimeout(500)
}

test('al volver la red se conserva todo lo capturado y se puede cobrar', async ({ page }) => {
  const api = await abrir(page)
  await capturar(page)
  await reconectar(page, api)
  await intacto(page)
  await total(page, '$710.00')
  await confirmar(page).click()
  await expect(page).toHaveURL(/\/ticket\/t1/)
  expect(api.tickets[0]).toMatchObject({ totalEsperadoCentavos: 71000, metodo: 'efectivo', renglones: [{ tagId: 'tm2', meses: 4 }, { tagIndiceAlta: 0, meses: 1 }] })
})

test('regresar a la ventana no relee la propuesta ni cambia lo capturado', async ({ page }) => {
  const api = await abrir(page)
  await capturar(page)
  const antes = propuestas(api)
  await page.evaluate(() => { document.dispatchEvent(new Event('visibilitychange')); window.dispatchEvent(new Event('focus')) })
  await page.waitForTimeout(800)
  expect(propuestas(api)).toBe(antes)
  await intacto(page)
})

const ERROR = { status: 500, contentType: 'application/json', body: JSON.stringify({ codigo: 'ERROR_INTERNO', mensaje: 'Algo salió mal.' }) }

test('si al volver la red la propuesta no se puede releer, se conserva lo capturado, no se confirma y se puede reintentar', async ({ page }) => {
  const api = await abrir(page)
  await capturar(page)
  let falla = true
  let lecturas = 0
  await page.route('**/api/v1/cobro/propuesta*', (r) => { lecturas++; return falla ? r.fulfill(ERROR) : r.fallback() })
  await page.context().setOffline(true)
  await page.waitForTimeout(300)
  await page.context().setOffline(false)
  await expect.poll(() => lecturas).toBe(1)
  await page.waitForTimeout(500)
  await intacto(page)
  // Sin saber si la propuesta cambió, no se cobra: ni con el botón ni con Enter.
  await expect(confirmar(page)).toBeDisabled()
  await page.getByRole('heading', { level: 1 }).click()
  await page.keyboard.press('Enter')
  await page.waitForTimeout(300)
  expect(api.tickets).toEqual([])
  falla = false
  await page.getByRole('button', { name: 'Reintentar' }).click()
  await expect(page.getByRole('button', { name: 'Reintentar' })).toHaveCount(0)
  await intacto(page)
  await expect(confirmar(page)).toBeEnabled()
})

test('si al volver la red falla la configuración, se conserva lo capturado', async ({ page }) => {
  await abrir(page)
  await capturar(page)
  let lecturas = 0
  await page.route('**/api/v1/configuracion', (r) => { lecturas++; return r.fulfill(ERROR) })
  await page.context().setOffline(true)
  await page.waitForTimeout(300)
  await page.context().setOffline(false)
  await expect.poll(() => lecturas).toBeGreaterThan(0)
  await page.waitForTimeout(500)
  await intacto(page)
  await expect(confirmar(page)).toBeEnabled()
})

test('mientras se relee la propuesta no se confirma; si alguien ya cobró, el ticket se rearma con lo que queda y hay que elegir el método', async ({ page }) => {
  const api = await abrir(page)
  await capturar(page)
  let soltar: () => void = () => undefined
  const espera = new Promise<void>((ok) => { soltar = ok })
  let lecturas = 0
  await page.route('**/api/v1/cobro/propuesta*', async (r) => { lecturas++; await espera; await r.fallback() })
  await page.context().setOffline(true)
  // Mientras tanto, otra caja cobró 10000002 hasta diciembre.
  api.deudaDePropuesta = [{ tagId: 'tm1', estado: 'MOROSO', desde: '2026-12', meses: 1 }]
  await page.waitForTimeout(300)
  await page.context().setOffline(false)
  await expect.poll(() => lecturas).toBe(1)
  await page.waitForTimeout(500)
  await expect(confirmar(page)).toBeDisabled()
  await page.getByRole('heading', { level: 1 }).click()
  await page.keyboard.press('Enter')
  await page.waitForTimeout(300)
  expect(api.tickets).toEqual([])
  soltar()
  await expect(tarjeta(page, 'TAG 10000002')).toHaveCount(0)
  await expect(tarjeta(page, 'TAG 10000001')).toBeVisible()
  await expect(efectivo(page)).toHaveAttribute('aria-pressed', 'false')
  await expect(confirmar(page)).toBeDisabled()
})

for (const falla of [false, true]) {
  test(`ficha → Agregar TAG: al volver la red ${falla ? 'con la propuesta caída ' : ''}se conserva lo capturado`, async ({ page }) => {
    const api = await abrir(page)
    await page.goto('/titular/maria/agregar-tag')
    await page.getByLabel('Número de TAG 1 (8 dígitos)').fill(NUEVO)
    await page.getByRole('button', { name: /^Cobrar/ }).click()
    await tarjeta(page, `TAG ${NUEVO}`).getByRole('button', { name: /^Un mes más/ }).click()
    await elegirMetodo(page)
    await total(page, '$650.00')
    let lecturas = 0
    await page.route('**/api/v1/cobro/propuesta*', (r) => { lecturas++; return falla ? r.fulfill(ERROR) : r.fallback() })
    await page.context().setOffline(true)
    await page.waitForTimeout(300)
    await page.context().setOffline(false)
    await expect.poll(() => lecturas).toBe(1)
    await page.waitForTimeout(500)
    await expect(tarjeta(page, `TAG ${NUEVO}`)).toContainText('2 meses')
    await expect(efectivo(page)).toHaveAttribute('aria-pressed', 'true')
    if (falla) await expect(confirmar(page)).toBeDisabled()
    else await expect(confirmar(page)).toBeEnabled()
    expect(api.tickets).toEqual([])
  })
}

test('si la red se corta al confirmar, el reintento tras reconectar manda la misma llave: no se cobra dos veces', async ({ page }) => {
  const api = await abrir(page)
  await capturar(page)
  const llaves: (string | undefined)[] = []
  page.on('request', (r) => { if (r.method() === 'POST' && r.url().endsWith('/api/v1/tickets')) llaves.push(r.headers()['idempotency-key']) })
  api.redCaida = true
  await confirmar(page).click()
  const reintentar = page.getByRole('region', { name: 'Vista previa del cobro' }).getByRole('button', { name: /^Reintentar/ })
  await expect(reintentar).toBeVisible()
  api.redCaida = false
  await reconectar(page, api)
  await intacto(page)
  await reintentar.click()
  await expect(page).toHaveURL(/\/ticket\/t1/)
  expect(llaves).toHaveLength(2)
  expect(llaves[1]).toBe(llaves[0])
})

test('en una privada por casa se conservan los meses de cuota y el método', async ({ page }) => {
  const api = new ApiFalsa()
  api.modalidad = 'por_unidad'
  api.pagadoCasa = '2026-10'
  await api.instalar(page)
  await page.goto('/entrar')
  await page.getByLabel('Usuario').fill('caja.norte')
  await page.getByLabel('Contraseña').fill(CONTRASENA)
  await page.keyboard.press('Enter')
  await expect(page.getByRole('heading', { level: 1, name: 'Caja' })).toBeVisible()
  await page.goto('/titular/maria/cobrar')
  await page.getByRole('button', { name: 'Un mes más de cuota' }).click()
  await elegirMetodo(page)
  await expect(confirmar(page)).toBeEnabled()
  await reconectar(page, api)
  await expect(efectivo(page)).toHaveAttribute('aria-pressed', 'true')
  await expect(confirmar(page)).toBeEnabled()
  expect(api.borradores.at(-1)).toMatchObject({ cuotaCasa: { meses: 3 } })
})
