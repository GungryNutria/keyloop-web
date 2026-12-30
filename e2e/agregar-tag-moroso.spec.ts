import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { ApiFalsa, CONTRASENA } from './api-falsa'
import { elegirMetodo } from './metodo'
import { quieto } from './quieto'

// Spec 026 (R1): a quien tiene pagos vencidos solo se le vende otro TAG si los paga en el mismo cobro. "Agregar TAG" desde la ficha
// trae lo vencido, como "Cobrar". API simulada (con el 422 ADEUDO_VENCIDO de keyloop-api) y datos ficticios; hoy es 5 dic 2026.

const NUEVO = '10000888'
const BASE = 'Un ticket es de un solo titular.'
const subtitulo = (page: Page) => page.getByText(/^Un ticket es de un solo titular\./)
const confirmar = (page: Page) => page.getByRole('button', { name: /^Confirmar/ })
const tarjeta = (page: Page, numero: string) => page.getByRole('group', { name: `TAG ${numero}`, exact: true })

async function abrir(page: Page, preparar?: (api: ApiFalsa) => void) {
  const api = new ApiFalsa()
  preparar?.(api)
  await api.instalar(page)
  await page.goto('/entrar')
  await page.getByLabel('Usuario').fill('caja.norte')
  await page.getByLabel('Contraseña').fill(CONTRASENA)
  await page.keyboard.press('Enter')
  await expect(page.getByRole('heading', { level: 1, name: 'Caja' })).toBeVisible()
  await page.goto('/titular/maria')
  return api
}
async function agregarTag(page: Page) {
  await page.getByRole('button', { name: 'Agregar TAG', exact: true }).click()
  await page.getByLabel('Número de TAG 1 (8 dígitos)').fill(NUEVO)
  await page.getByRole('button', { name: /^Cobrar/ }).click()
  await expect(page.getByRole('heading', { name: 'Venta de TAG nuevo', level: 1 })).toBeVisible()
}
/** Elige el método y espera el total: `null` si la API no lo da. */
async function conMetodo(page: Page, total: string | null) {
  await elegirMetodo(page)
  if (total) { await expect(page.getByRole('status', { name: `Total ${total}` })).toBeVisible(); await expect(confirmar(page)).toBeEnabled() }
}
const renglones = (api: ApiFalsa) => (api.borradores.at(-1) as { renglones: unknown[] }).renglones
const NUEVO_1_MES = { tagIndiceAlta: 0, esquema: 'mensual', meses: 1 }

test.describe('Agregar TAG a un titular con pagos vencidos', () => {
  for (const ancho of [1366, 360]) {
    test(`a ${ancho}: dos TAGs vencidos llegan con sus meses y se cobran junto con el nuevo`, async ({ page }) => {
      await page.setViewportSize({ width: ancho, height: ancho === 360 ? 740 : 768 })
      const api = await abrir(page)
      await agregarTag(page)
      await expect(subtitulo(page)).toHaveText(`${BASE} Ya trae sus 2 TAGs que deben, con los meses propuestos.`)
      for (const n of ['10000001', '10000002', NUEVO]) await expect(tarjeta(page, n)).toBeVisible()
      await expect(confirmar(page)).toBeDisabled()
      // 1 + 3 + 1 meses de $90.00 y el TAG de $200.00: el total es el de la vista previa.
      await conMetodo(page, '$650.00')
      await expect(page.getByRole('alert')).toHaveCount(0)
      expect(renglones(api)).toEqual([{ tagId: 'tm1', esquema: 'mensual', desde: '2026-11', meses: 1 }, { tagId: 'tm2', esquema: 'mensual', desde: '2026-09', meses: 3 }, NUEVO_1_MES])
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0)
      await quieto(page)
      const r = await new AxeBuilder({ page }).analyze()
      expect(r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'), JSON.stringify(r.violations.map((v) => v.id))).toEqual([])
      if (process.env.CAPTURAS_026) await page.screenshot({ path: `${process.env.CAPTURAS_026}/moroso-${ancho}.png` })
      await confirmar(page).click()
      await expect(page).toHaveURL(/\/ticket\/t1/)
      expect(api.tickets).toHaveLength(1)
      expect(api.tickets[0]).toMatchObject({ titularId: 'maria', alta: { tags: [{ numero: NUEVO }] }, extras: { nuevoTag: 1 }, totalEsperadoCentavos: 65000 })
    })
  }

  test('trae lo mismo que "Cobrar" con "Agregar TAG nuevo"', async ({ page }) => {
    const api = await abrir(page)
    await agregarTag(page)
    await conMetodo(page, '$650.00')
    const deAgregar = renglones(api)
    await page.getByRole('region', { name: 'Vista previa del cobro' }).getByRole('button', { name: /^Cancelar/ }).click()
    await page.getByRole('button', { name: /^Cobrar/ }).first().click()
    await page.getByRole('button', { name: 'Agregar TAG nuevo' }).click()
    // El TAG que se agrega no es uno que deba: no se cuenta.
    await expect(subtitulo(page)).toHaveText(`${BASE} Ya trae sus 2 TAGs que deben, con los meses propuestos.`)
    await page.getByLabel('Número del TAG nuevo (8 dígitos)').fill(NUEVO)
    await conMetodo(page, '$650.00')
    expect(renglones(api)).toEqual(deAgregar)
  })

  test('si la cajera quita lo vencido, la API lo rechaza con su mensaje y Confirmar se apaga', async ({ page }) => {
    const api = await abrir(page)
    await agregarTag(page)
    await conMetodo(page, '$650.00')
    await page.getByRole('button', { name: 'Quitar el TAG 10000002 del ticket' }).click()
    await expect(page.getByRole('alert')).toHaveText('Tiene pagos vencidos: para dar de alta otro TAG, incluye en este cobro lo que debe (TAG 10000002 (3 meses)).')
    await expect(confirmar(page)).toBeDisabled()
    await expect(subtitulo(page)).toHaveText(`${BASE} Ya trae su TAG que debe, con los meses propuestos.`)
    await page.getByRole('button', { name: 'Quitar el TAG 10000001 del ticket' }).click()
    await expect(subtitulo(page)).toHaveText(BASE)
    expect(api.tickets).toEqual([])
  })

  const vencido = { tagId: 'tm2', estado: 'SUSPENDER', desde: '2026-10', meses: 3 }
  const otros = [
    ['al corriente', { tagId: 'tm1', estado: 'AVISAR', desde: '2027-01', meses: 1 }],
    ['dentro de su plazo', { tagId: 'tm1', estado: 'MOROSO', desde: '2026-12', meses: 1 }],
    ['que nunca ha pagado', { tagId: 'tm1', estado: 'SIN_PAGO', desde: '2026-12', meses: 1 }],
  ] as const
  for (const [cual, otro] of otros) {
    test(`un TAG vencido y otro ${cual}: solo trae el vencido`, async ({ page }) => {
      const api = await abrir(page, (a) => { a.deudaDePropuesta = [otro, vencido] })
      await agregarTag(page)
      await expect(subtitulo(page)).toHaveText(`${BASE} Ya trae su TAG que debe, con los meses propuestos.`)
      await expect(tarjeta(page, '10000001')).toHaveCount(0)
      await conMetodo(page, '$560.00')
      expect(renglones(api)).toEqual([{ tagId: 'tm2', esquema: 'mensual', desde: '2026-10', meses: 3 }, NUEVO_1_MES])
    })
    test(`sin nada vencido y un TAG ${cual}: el cobro sigue llevando solo el nuevo`, async ({ page }) => {
      const api = await abrir(page, (a) => { a.deudaDePropuesta = [otro] })
      await agregarTag(page)
      await expect(subtitulo(page)).toHaveText(BASE)
      await conMetodo(page, '$290.00')
      expect(renglones(api)).toEqual([NUEVO_1_MES])
    })
  }

  test('un TAG suspendido no viene (la propuesta no lo trae); el vencido sí', async ({ page }) => {
    const api = await abrir(page, (a) => {
      a.deudaDePropuesta = [vencido]
      a.avisosDePropuesta = [{ tagId: 'tm1', numero: '10000001', motivo: 'SUSPENDIDO' }]
    })
    await agregarTag(page)
    await expect(tarjeta(page, '10000001')).toHaveCount(0)
    await conMetodo(page, '$560.00')
    expect(renglones(api)).toEqual([{ tagId: 'tm2', esquema: 'mensual', desde: '2026-10', meses: 3 }, NUEVO_1_MES])
  })

  test('con la promo del porta TAG, el gratis es solo el del TAG nuevo', async ({ page }) => {
    const api = await abrir(page, (a) => { a.promoPorta = { activa: true, inicio: null, fin: null } })
    await agregarTag(page)
    await expect(page.getByRole('checkbox', { name: 'Porta tag del TAG nuevo: gratis (promo)' })).toBeChecked()
    await conMetodo(page, '$650.00')
    expect(api.borradores.at(-1)).toMatchObject({ extras: { nuevoTag: 1, portaTagNuevo: 1 } })
    expect(renglones(api)).toHaveLength(3)
  })

  test('en una privada por casa trae la cuota vencida; si se quita, el subtítulo ya no dice que la trae', async ({ page }) => {
    const api = await abrir(page, (a) => { a.modalidad = 'por_unidad'; a.pagadoCasa = '2026-09' })
    await agregarTag(page)
    await expect(subtitulo(page)).toHaveText(`${BASE} Ya trae la cuota de su casa con los meses propuestos.`)
    await elegirMetodo(page)
    await expect(confirmar(page)).toBeEnabled()
    expect(api.borradores.at(-1)).toMatchObject({ renglones: [], cuotaCasa: { meses: 3 }, extras: { nuevoTag: 1 } })
    await page.getByRole('button', { name: 'Quitar la cuota de la casa del ticket' }).click()
    await expect(subtitulo(page)).toHaveText(BASE)
  })

  test('"Cobrar" a un titular al corriente no dice que debe', async ({ page }) => {
    await abrir(page, (a) => { a.estadosDePropuesta = ['OK'] })
    await page.getByRole('button', { name: /^Cobrar/ }).first().click()
    await expect(tarjeta(page, '10000001')).toBeVisible()
    await expect(subtitulo(page)).toHaveText(BASE)
  })
})
