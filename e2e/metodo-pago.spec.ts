import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { ApiFalsa, CONTRASENA } from './api-falsa'
import { elegirMetodo } from './metodo'

// Spec 034 (R1): en la caja el método de pago no viene elegido y sin él no se confirma. API simulada con datos ficticios.
// Con CAPTURAS_034=<carpeta> guarda las capturas de cada ancho.

const ALTO = { 1366: 768, 360: 740 } as const
const AYUDA = 'Elige el método de pago para confirmar'

async function entrar(page: Page, preparar?: (api: ApiFalsa) => void) {
  const api = new ApiFalsa()
  api.metodosPago = { activos: ['efectivo', 'tarjeta', 'transferencia'], porOmision: 'efectivo' }
  preparar?.(api)
  await api.instalar(page)
  await page.goto('/entrar')
  await page.getByLabel('Usuario').fill('caja.norte')
  await page.getByLabel('Contraseña').fill(CONTRASENA)
  await page.getByRole('button', { name: /^Entrar/ }).click()
  await expect(page).toHaveURL('/')
  return api
}

async function abrirCobro(page: Page) {
  await page.goto('/titular/maria/cobrar')
  await calculado(page)
}

/** Alta de una residente con un TAG hasta el cobro (/alta/cobrar). */
async function abrirAlta(page: Page) {
  await page.goto('/alta')
  await page.getByLabel('Nombre', { exact: true }).fill('Rosa Pendiente')
  await page.getByLabel('Teléfono').fill('5555550102')
  await page.getByRole('combobox', { name: 'Tipo de residente' }).click()
  await page.getByRole('option', { name: 'Propietario' }).click()
  await page.getByLabel('Unidad (obligatoria)').fill('uno')
  await page.getByRole('option', { name: /UNO-A-102/ }).click()
  await page.getByRole('button', { name: /^Siguiente/ }).click()
  await expect(page.getByRole('heading', { name: 'Vehículos de Rosa Pendiente' })).toBeVisible()
  await page.getByRole('button', { name: /^Siguiente/ }).click()
  await page.getByRole('button', { name: 'Agregar TAG' }).click()
  await page.getByLabel(/^Número de TAG 1/).fill('10000881')
  await page.getByRole('button', { name: /^Siguiente/ }).click()
  await page.getByRole('button', { name: /^Cobrar el alta/ }).click()
  await expect(page).toHaveURL(/\/alta\/cobrar$/)
  await calculado(page)
}

const talon = (page: Page) => page.getByRole('region', { name: 'Vista previa del cobro' })
const total = (page: Page) => page.getByRole('status', { name: /^Total \$/ })
const calculado = async (page: Page) => {
  await expect(total(page)).toBeVisible()
  await expect(talon(page).locator('[aria-busy]')).toHaveAttribute('aria-busy', 'false')
}
const confirmar = (page: Page) => page.getByRole('button', { name: /^Confirmar/ })
const metodos = (page: Page) => page.getByRole('group', { name: /^Método/ })
const elegidos = (page: Page) => metodos(page).getByRole('button', { pressed: true })

/** axe sin violaciones graves (menos «Abrir menú», previo; ver promo-porta-tag.spec) y sin desborde horizontal. */
async function revisarPantalla(page: Page) {
  // A media transición (fondo de los botones entrando) axe da falsos «color-contrast» (ver cobro-por-casa.spec).
  await page.waitForFunction(() => document.getAnimations().every((x) => x.playState !== 'running'))
  const r = await new AxeBuilder({ page }).exclude('button[aria-controls="cajon-principal"]').analyze()
  expect(r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'), JSON.stringify(r.violations.map((v) => v.id))).toEqual([])
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0)
}

async function captura(page: Page, nombre: string) {
  const carpeta = process.env.CAPTURAS_034
  if (!carpeta) return
  const antes = page.viewportSize()!
  const alto = await page.evaluate(() => (document.querySelector('main')?.scrollHeight ?? 0) + (document.querySelector('header')?.clientHeight ?? 0) + 120)
  await page.setViewportSize({ width: antes.width, height: Math.max(antes.height, alto) })
  await page.waitForTimeout(300)
  await page.screenshot({ path: `${carpeta}/${nombre}-${antes.width}.png`, fullPage: true })
  await page.setViewportSize(antes)
}

for (const ancho of [1366, 360] as const) {
  test.describe(`a ${ancho}`, () => {
    test.use({ viewport: { width: ancho, height: ALTO[ancho] } })

    for (const [nombre, abrir] of [['cobro', abrirCobro], ['alta', abrirAlta]] as const) {
      test(`${nombre}: el total se ve sin método, dice qué falta y Confirmar espera a que se elija`, async ({ page }) => {
        const api = await entrar(page)
        await abrir(page)
        const antes = await total(page).textContent()
        await expect(elegidos(page)).toHaveCount(0)
        await expect(confirmar(page)).toBeDisabled()
        await expect(page.getByText(AYUDA)).toBeVisible()
        await expect(page.getByText(/sin factura/)).toHaveCount(0)
        await expect(metodos(page)).toHaveAccessibleDescription('Falta elegir el método de pago.')
        await expect(page.locator('#anuncio-metodo')).toHaveText('Falta elegir el método de pago.')
        await revisarPantalla(page)
        await captura(page, `${nombre}-sin-elegir`)

        await elegirMetodo(page, 'Transferencia')
        await expect(confirmar(page)).toBeEnabled()
        await expect(total(page)).toHaveText(antes!)
        await expect(page.getByText(AYUDA)).toHaveCount(0)
        await expect(page.getByText('Falta elegir el método de pago.')).toHaveCount(0)
        await expect(page.getByText('Transferencia · sin factura').first()).toBeVisible()
        await revisarPantalla(page)
        await captura(page, `${nombre}-elegido`)
        await confirmar(page).click()
        await expect(page).toHaveURL(/\/ticket\/t1/)
        expect(api.tickets).toHaveLength(1)
        expect(api.tickets[0]).toMatchObject({ metodo: 'transferencia' })
      })
    }
  })
}

test('Enter sin método no cobra ni elige: el foco va al grupo; Alt M elige y Enter confirma', async ({ page }) => {
  const api = await entrar(page)
  await abrirCobro(page)
  for (let i = 0; i < 3; i++) {
    await page.keyboard.press('Enter')
    await expect(metodos(page)).toBeFocused()
  }
  await expect(metodos(page)).toBeInViewport()
  await captura(page, 'cobro-enter-sin-metodo')
  await expect(elegidos(page)).toHaveCount(0)
  expect(api.tickets).toHaveLength(0)
  await page.keyboard.press('Alt+KeyM')
  await expect(elegidos(page)).toHaveText('Efectivo')
  await expect(page.locator('#anuncio-metodo')).toHaveText('Método de pago: Efectivo')
  await page.keyboard.press('Alt+KeyM')
  await expect(elegidos(page)).toHaveText('Tarjeta')
  await expect(confirmar(page)).toBeEnabled()
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/\/ticket\/t1/)
  expect(api.tickets).toHaveLength(1)
  expect(api.tickets[0]).toMatchObject({ metodo: 'tarjeta' })

  // El siguiente cobro empieza otra vez sin método.
  await page.getByRole('button', { name: /^Siguiente/ }).click()
  await expect(page).toHaveURL('/')
  await page.getByRole('combobox', { name: 'Buscar' }).fill('ejemplo')
  await page.getByRole('option', { name: /Titular María Ejemplo/ }).click()
  await page.getByRole('button', { name: /^Cobrar/ }).click()
  await calculado(page)
  await expect(elegidos(page)).toHaveCount(0)
  await expect(confirmar(page)).toBeDisabled()
})

test('con el clic en el método, Enter confirma sin volver a tomar el ratón', async ({ page }) => {
  const api = await entrar(page)
  await abrirCobro(page)
  await elegirMetodo(page, 'Efectivo')
  await expect(confirmar(page)).toBeEnabled()
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/\/ticket\/t1/)
  expect(api.tickets).toHaveLength(1)
})

test('clic en Tarjeta, Alt M y Enter cobra con Transferencia, la que se ve elegida', async ({ page }) => {
  const api = await entrar(page)
  await abrirCobro(page)
  await elegirMetodo(page, 'Tarjeta')
  await page.keyboard.press('Alt+KeyM')
  await expect(elegidos(page)).toHaveText('Transferencia')
  await expect(metodos(page)).toBeFocused()
  await expect(confirmar(page)).toBeEnabled()
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/\/ticket\/t1/)
  expect(api.tickets).toHaveLength(1)
  expect(api.tickets[0]).toMatchObject({ metodo: 'transferencia' })
})

test('dos Enter seguidos sobre Efectivo, o uno sostenido, lo eligen pero no cobran', async ({ page }) => {
  const api = await entrar(page)
  await abrirCobro(page)
  await metodos(page).getByRole('button', { name: 'Efectivo' }).focus()
  await page.keyboard.down('Enter')
  await page.keyboard.down('Enter')
  await page.keyboard.up('Enter')
  await page.keyboard.press('Enter')
  await expect(elegidos(page)).toHaveText('Efectivo')
  await page.waitForTimeout(700)
  expect(api.tickets).toHaveLength(0)
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/\/ticket\/t1/)
  expect(api.tickets).toHaveLength(1)
})

test('con un solo método en la privada, ese queda elegido', async ({ page }) => {
  const api = await entrar(page, (a) => { a.metodosPago = { activos: ['transferencia'], porOmision: 'transferencia' } })
  await abrirCobro(page)
  await expect(elegidos(page)).toHaveText('Transferencia')
  await expect(page.getByText(AYUDA)).toHaveCount(0)
  await confirmar(page).click()
  await expect(page).toHaveURL(/\/ticket\/t1/)
  expect(api.tickets[0]).toMatchObject({ metodo: 'transferencia' })
})
