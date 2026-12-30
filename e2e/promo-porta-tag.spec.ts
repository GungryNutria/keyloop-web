import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { ApiFalsa, CONTRASENA } from './api-falsa'
import { elegirMetodo } from './metodo'
import { quieto } from './quieto'

// Spec 033 (T-2, AC-15 a AC-23): promo «Porta TAG gratis» en Configuración y en la caja, con la API simulada (contrato keyloop-api
// PR #127, 674b13d). Datos ficticios; precios: mes $90, TAG $200, porta TAG $30. Solo local (el e2e no corre en Actions).
// Con CAPTURAS_033=<carpeta> guarda las capturas de cada ancho.

const VIGENTE = { activa: true, inicio: null, fin: null }
const ALTO = { 1366: 768, 360: 740 } as const

async function entrar(page: Page, usuario: string, preparar?: (api: ApiFalsa) => void) {
  const api = new ApiFalsa()
  preparar?.(api)
  await api.instalar(page)
  await page.goto('/entrar')
  await page.getByLabel('Usuario').fill(usuario)
  await page.getByLabel('Contraseña').fill(CONTRASENA)
  await page.getByRole('button', { name: /^Entrar/ }).click()
  if (usuario === 'admin.demo') await page.getByRole('button', { name: /^Entrar a/ }).click()
  await expect(page).toHaveURL('/')
  return api
}

/**
 * AC-23: axe sin violaciones graves y sin desborde horizontal. Se excluye solo el botón «Abrir menú» del encabezado, que en pantalla
 * chica ya falla `label-content-name-mismatch` en cualquier pantalla (previo; ver cierre.spec).
 */
async function revisarPantalla(page: Page) {
  await quieto(page)
  const r = await new AxeBuilder({ page }).exclude('button[aria-controls="cajon-principal"]').analyze()
  expect(r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'), JSON.stringify(r.violations.map((v) => v.id))).toEqual([])
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0)
}

async function captura(page: Page, nombre: string) {
  const carpeta = process.env.CAPTURAS_033
  if (!carpeta) return
  // El `main` es el que desplaza: la ventana crece a su alto y luego vuelve.
  const antes = page.viewportSize()!
  const alto = await page.evaluate(() => (document.querySelector('main')?.scrollHeight ?? 0) + (document.querySelector('header')?.clientHeight ?? 0) + 120)
  await page.setViewportSize({ width: antes.width, height: Math.max(antes.height, alto) })
  await page.waitForTimeout(300)
  await page.screenshot({ path: `${carpeta}/${nombre}-${antes.width}.png`, fullPage: true })
  await page.setViewportSize(antes)
}

const talon = (page: Page) => page.getByRole('region', { name: 'Vista previa del cobro' })
const calculado = (page: Page) => expect(talon(page).locator('[aria-busy]')).toHaveAttribute('aria-busy', 'false')
/** Cada importe del talón cabe en una sola línea: antes, a 360, «$90.00» se partía en «$90.0 / 0». */
async function importesEnteros(page: Page) {
  const importes = talon(page).getByText(/^−?\$[\d,]+\.\d{2}$/)
  const lineas = await importes.evaluateAll((els) => els.map((e) => {
    const r = document.createRange()
    r.selectNodeContents(e)
    return { texto: e.textContent, lineas: new Set(Array.from(r.getClientRects(), (c) => Math.round(c.top))).size }
  }))
  expect(lineas.length).toBeGreaterThan(3)
  expect(lineas.filter((l) => l.lineas !== 1)).toEqual([])
}
const nuevoN = (page: Page, n: number) => page.getByRole('group', { name: `TAG nuevo ${n}`, exact: true })
const casilla = (page: Page, n: number) => nuevoN(page, n).getByRole('checkbox', { name: /^Porta tag/ })
const confirmar = (page: Page) => page.getByRole('button', { name: /^Confirmar/ })

async function venderTagNuevo(page: Page) {
  await page.goto('/titular/maria/cobrar')
  await page.getByRole('button', { name: 'Agregar TAG nuevo' }).click()
  await nuevoN(page, 1).getByLabel('Número del TAG nuevo (8 dígitos)').fill('10000888')
  await expect(talon(page)).toContainText('TAG nuevo 10000888')
}

// Configuración pide al menos 600 px (`SoloEscritorio`): abajo de eso sale el aviso de escritorio, no la tarjeta.
for (const ancho of [1366, 600]) {
  test(`Configuración › Promos a ${ancho}: encenderla manda el PUT a su tipo y no borra lo editado en la otra (AC-22, AC-23)`, async ({ page }) => {
    await page.setViewportSize({ width: ancho, height: 768 })
    const api = await entrar(page, 'admin.demo', (a) => { a.hoyPrivada = '2026-12-21'; a.regaladosMes = 7 })
    await page.goto('/configuracion/promos')
    const porta = page.getByRole('region', { name: 'Porta TAG gratis' })
    const mes = page.getByRole('region', { name: '1 mes de regalo en la anualidad' })
    await expect(porta.getByRole('switch', { name: 'Porta TAG gratis' })).not.toBeChecked()
    await expect(porta).toContainText('Regalados este mes: 7')
    await revisarPantalla(page)
    await captura(page, '02-promo-apagada')

    await mes.getByLabel('Hasta (opcional)').fill('2027-01-31')
    await porta.getByRole('switch', { name: 'Porta TAG gratis' }).click()
    await porta.getByRole('button', { name: 'Revisar cambio' }).click()
    await revisarPantalla(page)
    await page.getByRole('region', { name: 'Confirmar cambio: promo de apagada a activa' }).getByRole('button', { name: /^Confirmar/ }).click()
    await expect(porta.getByRole('status')).toContainText('Aplica hoy')
    expect(api.promosPortaGuardadas).toEqual([VIGENTE])
    expect(api.promosGuardadas).toEqual([])
    await expect(mes.getByLabel('Hasta (opcional)')).toHaveValue('2027-01-31')

    await mes.getByLabel('Hasta (opcional)').fill('')
    await expect(page.getByText('Promo guardada. Los tickets ya emitidos no cambian.')).toBeHidden({ timeout: 15_000 })
    await captura(page, '01-promo-encendida')
  })
}

for (const ancho of [1366, 360] as const) {
  test.describe(`a ${ancho}`, () => {
    test.use({ viewport: { width: ancho, height: ALTO[ancho] } })

    test('TAG nuevo con porta TAG gratis; con el suelto, dos renglones, y el ticket los dice igual (AC-15)', async ({ page }) => {
      const api = await entrar(page, 'caja.norte', (a) => { a.promoPorta = VIGENTE; a.revisaTotal = true })
      await venderTagNuevo(page)
      await expect(casilla(page, 1)).toBeChecked()
      await expect(talon(page)).toContainText('Porta tag (promo)$0.00')
      await calculado(page)
      await revisarPantalla(page)
      await captura(page, '03-caja-tag-nuevo-gratis')

      // Spec 040 (A3): el suelto se elige por cantidad; el gratis del TAG nuevo no cambia.
      const sueltos = page.getByRole('group', { name: 'Porta tag suelto', exact: true })
      await sueltos.getByRole('button', { name: 'Un porta tag más' }).click()
      await expect(talon(page)).toContainText('Porta tag$30.00')
      await sueltos.getByRole('button', { name: 'Un porta tag más' }).click()
      await expect(talon(page)).toContainText('Porta tag × 2$60.00')
      await expect(talon(page)).toContainText('Porta tag (promo)$0.00')
      await calculado(page)
      await importesEnteros(page)
      await captura(page, '05-talon-gratis-y-suelto')

      await elegirMetodo(page)
      await confirmar(page).click()
      await expect(page).toHaveURL(/\/ticket\/t1/)
      expect((api.tickets[0] as { extras: unknown }).extras).toEqual({ nuevoTag: 1, portaTagNuevo: 1, portaTag: 2 })
      const ticket = page.getByRole('region', { name: /^Ticket / })
      await expect(ticket).toContainText('Porta tag (promo)$0.00')
      await expect(ticket).toContainText('Porta tag × 2$60.00')
      await revisarPantalla(page)
      await captura(page, '06-ticket-gratis-y-suelto')
    })

    test('alta de un titular con 3 TAGs: una casilla para todos (AC-21)', async ({ page }) => {
      const api = await entrar(page, 'caja.norte', (a) => { a.promoPorta = VIGENTE })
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
      for (const n of [1, 2, 3]) {
        await page.getByRole('button', { name: 'Agregar TAG' }).click()
        await page.getByLabel(new RegExp(`^Número de TAG ${n}`)).fill(`1000088${n}`)
      }
      await page.getByRole('button', { name: /^Siguiente/ }).click()
      await page.getByRole('button', { name: /^Cobrar el alta/ }).click()

      const todos = page.getByRole('checkbox', { name: 'Porta tag de los 3 TAGs nuevos: gratis (promo)' })
      await expect(todos).toBeChecked()
      await expect(talon(page)).toContainText('Porta tag × 3 (promo)$0.00')
      await calculado(page)
      await revisarPantalla(page)
      await importesEnteros(page)
      await captura(page, '04-alta-varios-tags')
      expect(api.borradores.at(-1)).toMatchObject({ extras: { nuevoTag: 3, portaTagNuevo: 3 } })
      await todos.uncheck()
      await expect(talon(page)).not.toContainText('Porta tag')
      expect(api.borradores.at(-1)!.extras).toEqual({ nuevoTag: 3 })
    })
  })
}

test('AC-19: configuración vieja que dice vigente; la vista previa la corrige y no cobra el porta TAG que nadie pidió', async ({ page }) => {
  const api = await entrar(page, 'caja.norte', (a) => { a.portaEnConfiguracion = true; a.revisaTotal = true })
  await venderTagNuevo(page)
  await expect(casilla(page, 1)).not.toBeChecked()
  await expect(talon(page)).not.toContainText('Porta tag')
  await calculado(page)
  await elegirMetodo(page)
  await confirmar(page).click()
  await expect(page).toHaveURL(/\/ticket\/t1/)
  expect((api.tickets[0] as { extras: unknown }).extras).toEqual({ nuevoTag: 1 })
})

test('AC-20: la promo se apaga antes de confirmar: 409, se recalcula y no se confirma solo', async ({ page }) => {
  const api = await entrar(page, 'caja.norte', (a) => { a.promoPorta = VIGENTE; a.revisaTotal = true })
  await venderTagNuevo(page)
  await expect(talon(page)).toContainText('Porta tag (promo)$0.00')
  await calculado(page)
  api.promoPorta = { activa: false, inicio: null, fin: null }
  await elegirMetodo(page)
  await confirmar(page).click()
  await expect(talon(page).getByRole('alert')).toContainText('El total cambió.')
  await expect(casilla(page, 1)).not.toBeChecked()
  await expect(talon(page)).not.toContainText('Porta tag')
  await calculado(page)
  await expect(page).toHaveURL(/\/cobrar$/)
  expect(api.tickets).toHaveLength(1)
})
