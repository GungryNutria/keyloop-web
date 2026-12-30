import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { ApiFalsa, CONTRASENA } from './api-falsa'
import { quieto } from './quieto'

// Spec 024 (T-2): Configuración › Promos, Precios sin la anualidad y el talón de caja con la promo, con la API simulada (contrato
// keyloop-api PR #99, cb4e7a1). Datos ficticios; «hoy» de la privada: lun 21 dic 2026. Solo local (el e2e no corre en Actions).
// Con CAPTURAS_024=<carpeta> guarda las capturas con los nombres de las maquetas de docs/diseno/024/.

async function entrar(page: Page, usuario: string, preparar?: (api: ApiFalsa) => void) {
  const api = new ApiFalsa()
  api.hoyPrivada = '2026-12-21'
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

async function sinViolacionesGraves(page: Page) {
  await quieto(page)
  const r = await new AxeBuilder({ page }).analyze()
  expect(r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'), JSON.stringify(r.violations.map((v) => v.id))).toEqual([])
}

async function captura(page: Page, nombre: string) {
  const carpeta = process.env.CAPTURAS_024
  if (carpeta) await page.screenshot({ path: `${carpeta}/${nombre}.png` })
}

const tarjeta = (page: Page) => page.getByRole('region', { name: '1 mes de regalo en la anualidad' })
const interruptor = (page: Page) => tarjeta(page).getByRole('switch', { name: '1 mes de regalo en la anualidad' })

test.describe('Configuración › Promos (D-1 a D-5)', () => {
  test('pestaña después de Precios; activa sin fechas «Aplica hoy»; apagarla pide confirmar y manda el PUT', async ({ page }) => {
    const api = await entrar(page, 'admin.demo')
    await page.goto('/configuracion/promos')
    const pestanas = page.getByRole('tablist', { name: 'Configuración' }).getByRole('tab')
    await expect(pestanas.nth(0)).toHaveText('Precios')
    await expect(pestanas.nth(1)).toHaveText('Promos')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Configuración · Promos')
    await expect(interruptor(page)).toBeChecked()
    await expect(tarjeta(page).getByRole('status')).toContainText('Hoy, lun 21 dic')
    await expect(tarjeta(page).getByRole('status')).toContainText('Aplica hoy')
    await expect(tarjeta(page)).toContainText('la anualidad cuesta $990.00 en lugar de $1,080.00')
    await expect(tarjeta(page).getByRole('button', { name: 'Revisar cambio' })).toBeDisabled()
    await sinViolacionesGraves(page)
    await captura(page, '01-promos-activa-1366')

    await interruptor(page).click()
    await expect(tarjeta(page)).toContainText('Apagada')
    await expect(tarjeta(page).getByRole('status')).toContainText('Es lo guardado. Tus cambios aplican cuando los confirmes.')
    await tarjeta(page).getByRole('button', { name: 'Revisar cambio' }).click()
    const confirmar = page.getByRole('region', { name: 'Confirmar cambio: promo de activa a apagada' })
    await expect(confirmar).toContainText('Aplica a los cobros en caja desde que confirmes.')
    await confirmar.getByRole('button', { name: /^Confirmar/ }).click()
    await expect.poll(() => api.promosGuardadas).toEqual([{ activa: false, inicio: null, fin: null }])
    await expect(page.getByText('Promo guardada. Los tickets ya emitidos no cambian.')).toBeVisible()
    await expect(tarjeta(page).getByRole('status')).toContainText('Las anualidades se cobran completas: 12 meses.')
    await captura(page, '02-promos-apagada-1366')
  })

  test('activa con inicio futuro: «Empieza el …»; con el fin vencido: «Terminó el …»', async ({ page }) => {
    const api = await entrar(page, 'admin.demo', (a) => { a.promo = { activa: true, inicio: '2027-01-01', fin: '2027-01-31' } })
    await page.goto('/configuracion/promos')
    await expect(tarjeta(page).getByRole('status')).toContainText('Empieza el vie 1 ene 2027')
    await expect(tarjeta(page).getByRole('status')).toContainText('Hasta el jue 31 dic se cobran los 12 meses. Termina el dom 31 ene 2027.')
    await captura(page, '03-promos-empieza-1366')

    api.promo = { activa: true, inicio: '2026-11-01', fin: '2026-12-15' }
    await page.reload()
    await expect(tarjeta(page).getByRole('status')).toContainText('Terminó el mar 15 dic 2026')
    await expect(interruptor(page)).toBeChecked()
    await captura(page, '04-promos-termino-1366')
  })

  test('«Hasta» antes de «Desde»: el error va bajo «Hasta» y Revisar queda deshabilitado', async ({ page }) => {
    await entrar(page, 'admin.demo')
    await page.goto('/configuracion/promos')
    await tarjeta(page).getByLabel('Desde (opcional)').fill('2027-02-01')
    await tarjeta(page).getByLabel('Hasta (opcional)').fill('2027-01-15')
    await tarjeta(page).getByLabel('Desde (opcional)').focus()
    await expect(tarjeta(page).getByRole('alert')).toHaveText('La fecha «Hasta» no puede ser antes de «Desde».')
    await expect(tarjeta(page).getByRole('button', { name: 'Revisar cambio' })).toBeDisabled()
    await captura(page, '05-promos-error-1366')
  })

  test('Precios ya no tiene el campo de la anualidad y lleva a Promos', async ({ page }) => {
    await entrar(page, 'admin.demo')
    await page.goto('/configuracion/precios')
    await expect(page.getByText('La anualidad cobra los 12 meses. El mes de regalo se activa en Promos.')).toBeVisible()
    await expect(page.getByLabel(/Anualidad/)).toHaveCount(0)
    await captura(page, '07-precios-sin-anualidad-1366')
    await page.getByRole('link', { name: 'Promos', exact: true }).click()
    await expect(page).toHaveURL('/configuracion/promos')
    await expect(tarjeta(page)).toBeVisible()
  })
})

test.describe('Caja › Cobro: el talón con la promo (D-7, D-9)', () => {
  async function abrirCobro(page: Page, preparar?: (api: ApiFalsa) => void) {
    const api = await entrar(page, 'caja.norte', preparar)
    await page.goto('/titular/maria/cobrar')
    await expect(page.getByRole('group', { name: 'TAG 10000002', exact: true })).toBeVisible()
    return api
  }
  const talon = (page: Page) => page.getByRole('region', { name: 'Vista previa del cobro' })
  const anualidad = (page: Page, numero: string) =>
    page.getByRole('group', { name: `TAG ${numero}`, exact: true }).getByRole('group', { name: `Atajos de meses de ${numero}` }).getByRole('button', { name: 'Anualidad' })

  test('promo vigente: «Promo: 1 mes de regalo · 12 meses por 11» bajo cada anualidad, no bajo los vencidos; la tira pinta los 14 meses', async ({ page }) => {
    await abrirCobro(page)
    await anualidad(page, '10000001').click()
    await anualidad(page, '10000002').click()
    await expect(talon(page).locator('[aria-busy]')).toHaveAttribute('aria-busy', 'false')
    await expect(talon(page).getByText('Promo: 1 mes de regalo')).toHaveCount(2)
    await expect(talon(page).getByText('12 meses por 11')).toHaveCount(2)
    // D-9: sep–oct 2026 vencidos + nov 2026–oct 2027 de la anualidad = 14 celdas rayadas.
    const tira = page.getByRole('group', { name: 'TAG 10000002', exact: true }).getByRole('img', { name: /^Pagado hasta/ })
    // (La API simulada da el mismo «pagado hasta» anterior a todos los TAGs; aquí solo importa el rango.)
    await expect(tira).toHaveAccessibleName(/, de sep 2026 a oct 2027$/)
    await expect(tira.locator(':scope > div')).toHaveCount(14)
    await expect(page.getByRole('group', { name: 'TAG 10000001', exact: true }).getByRole('img', { name: /^Pagado hasta/ }).locator(':scope > div')).toHaveCount(12)
    await sinViolacionesGraves(page)
    await captura(page, '10-cobro-promo-dos-tags-1366')
  })

  test('sin promo vigente el talón queda como antes', async ({ page }) => {
    await abrirCobro(page, (a) => { a.promo = { activa: false, inicio: null, fin: null } })
    await anualidad(page, '10000001').click()
    await expect(talon(page).locator('[aria-busy]')).toHaveAttribute('aria-busy', 'false')
    await expect(talon(page)).toContainText('TAG 10000001 · Anualidad nov 2026–oct 2027')
    await expect(talon(page).getByText(/de regalo/)).toHaveCount(0)
    await captura(page, '09-cobro-sin-promo-1366')
  })
})
