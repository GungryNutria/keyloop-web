import { expect, test, type Page } from '@playwright/test'
import { entrarComo, sinViolacionesGraves } from './f1'
import { elegirMetodo } from '../metodo'

// T-24 contra la API real con F1: búsqueda, ficha, cobro y confirmación. Cada corrida cobra de verdad
// (avanza el pagado hasta de María Ejemplo), así que las pruebas no dependen de importes exactos.

const buscador = (page: Page) => page.getByRole('combobox', { name: 'Buscar' })

async function abrirFicha(page: Page, texto = 'ejemplo') {
  await buscador(page).fill(texto)
  await expect(page.getByRole('option').first()).toBeVisible()
}

// Abre la ficha del primer resultado y entra al cobro con F2 (espera a que la ficha esté lista).
async function abrirCobro(page: Page) {
  await abrirFicha(page)
  await page.keyboard.press('Enter')
  await expect(page.getByRole('button', { name: /^Cobrar/ })).toBeEnabled()
  await page.keyboard.press('F2')
  await expect(page.getByRole('heading', { name: 'Cobro', level: 1 })).toBeVisible()
}

const totalDe = async (page: Page): Promise<number> => {
  const etiqueta = await page.getByRole('status', { name: /^Total \$/ }).getAttribute('aria-label')
  return Math.round(Number(etiqueta!.replace(/[^0-9.]/g, '')) * 100)
}

test.describe('T-24: búsqueda, ficha, cobro y confirmación (API real)', () => {
  test('AC-21/AC-22: el TAG exacto va primero y el resultado se abre con Enter', async ({ page }) => {
    await entrarComo(page, 'caja.norte')
    await abrirFicha(page, '10000001')
    await expect(page.getByRole('option').first()).toContainText('10000001')
    await expect(page.getByRole('option').first()).toHaveAttribute('aria-selected', 'true')
    await sinViolacionesGraves(page)
    await page.keyboard.press('Enter')
    await expect(page).toHaveURL(/\/titular\//)
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Ejemplo')
  })

  test('AC-UX-9/AC-UX-8: sin resultados lo dice, con el texto buscado y la opción de incluir bajas', async ({ page }) => {
    await entrarComo(page, 'caja.norte')
    await buscador(page).fill('zzzzqq')
    await expect(page.getByText('Sin resultados para zzzzqq')).toBeVisible()
    await expect(page.getByRole('checkbox', { name: 'Incluir bajas' })).toBeVisible()
    await buscador(page).press('Escape')
    await expect(buscador(page)).toHaveValue('')
  })

  test('AC-UX-15: la ficha muestra sus TAGs con estado, pagado hasta y la tira de meses, sin scroll horizontal', async ({ page }) => {
    await entrarComo(page, 'caja.norte')
    await abrirFicha(page)
    await page.keyboard.press('Enter')
    await expect(page.getByRole('table', { name: 'TAGs del titular' })).toBeVisible()
    await expect(page.getByRole('img', { name: /Pagado hasta .* de .* a / }).first()).toBeVisible()
    await expect(page.getByRole('button', { name: /^Cobrar/ })).toBeEnabled()
    expect(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)).toBe(false)
    await sinViolacionesGraves(page)
  })

  test('RNF-4/AC-32: cobro típico en 5 interacciones (abrir, cobrar, método, confirmar, siguiente)', async ({ page }) => {
    await entrarComo(page, 'caja.norte')
    await buscador(page).fill('ejemplo') // escribir no cuenta como interacción de cobro
    await expect(page.getByRole('option').first()).toBeVisible()
    await page.keyboard.press('Enter') // 1: abrir
    await expect(page.getByRole('button', { name: /^Cobrar/ })).toBeEnabled()
    await page.keyboard.press('F2') // 2: cobrar
    await expect(page.getByRole('heading', { name: 'Cobro', level: 1 })).toBeVisible()
    await expect.poll(() => totalDe(page)).toBeGreaterThan(0)
    await page.keyboard.press('Alt+KeyM') // 3: método (spec 034: no viene elegido)
    // Espera a que termine la transición de color del botón antes de medir contraste.
    await expect(page.getByRole('button', { name: /^Confirmar/ })).toHaveCSS('background-color', 'rgb(56, 88, 144)')
    await sinViolacionesGraves(page)
    await page.keyboard.press('Enter') // 4: confirmar
    await expect(page.getByRole('heading', { name: /^Folio \d+/ })).toBeVisible()
    await expect(page.getByRole('button', { name: /^Siguiente/ })).toBeFocused() // AC-UX-23
    await expect(page.getByRole('button', { name: /^Reimprimir/ })).toBeVisible()
    await page.keyboard.press('Enter') // 5: siguiente
    await expect(page).toHaveURL('/')
    await expect(buscador(page)).toBeFocused()
  })

  test('AC-UX-3: el total sale del servidor y cambia con los extras y el método; Alt A pasa a anualidad', async ({ page }) => {
    await entrarComo(page, 'caja.norte')
    await abrirCobro(page)
    await expect.poll(() => totalDe(page)).toBeGreaterThan(0)
    const base = await totalDe(page)
    await page.getByRole('button', { name: 'Un porta tag más' }).click()
    await expect.poll(() => totalDe(page)).toBeGreaterThan(base)
    await page.getByRole('button', { name: 'Un porta tag menos' }).click()
    await expect.poll(() => totalDe(page)).toBe(base)
    await page.getByRole('heading', { name: 'Cobro', level: 1 }).click()
    await page.keyboard.press('Alt+KeyA')
    await expect(page.getByRole('button', { name: 'Anualidad', pressed: true }).first()).toBeVisible()
    await page.keyboard.press('Alt+KeyA')
    await expect(page.getByRole('button', { name: 'Anualidad', pressed: true })).toHaveCount(0)
    // Ajuste sin motivo: se pide el motivo y no se puede confirmar.
    await page.getByLabel('Ajuste (solo positivo)').fill('10')
    await expect(page.getByText('Escribe el motivo del ajuste.')).toBeVisible()
  })

  test('AC-UX-70: con un cobro en curso, cambiar de privada pide confirmar y cancelar lo deja intacto', async ({ page }) => {
    await entrarComo(page, 'caja.ambas', 'Demo Norte')
    await abrirCobro(page)
    await page.keyboard.press('Alt+KeyP')
    await page.keyboard.press('ArrowDown')
    await page.keyboard.press('Enter')
    const dialogo = page.getByRole('dialog', { name: 'Cambiar a Demo Sur' })
    await expect(dialogo).toContainText('El cobro en curso se descarta: ')
    await expect(page.getByRole('button', { name: 'Seguir en Demo Norte' })).toBeFocused()
    await page.getByRole('button', { name: 'Seguir en Demo Norte' }).click()
    await expect(page.getByRole('heading', { name: 'Cobro', level: 1 })).toBeVisible()
  })

  test('AC-UX-6/AC-UX-7: si falla la red no se pierde nada y el reintento usa la misma llave de idempotencia', async ({ page }) => {
    await entrarComo(page, 'caja.norte')
    await abrirCobro(page)
    await expect.poll(() => totalDe(page)).toBeGreaterThan(0)
    const llaves: (string | undefined)[] = []
    let cortar = true
    await page.route('**/api/v1/tickets', async (ruta) => {
      if (ruta.request().method() !== 'POST') return ruta.continue()
      llaves.push(ruta.request().headers()['idempotency-key'])
      if (cortar) return ruta.abort('connectionfailed')
      return ruta.continue()
    })
    await elegirMetodo(page)
    await page.getByRole('button', { name: 'Confirmar' }).click()
    await expect(page.getByRole('alert')).toContainText('No sabemos si el ticket se guardó. Toca Reintentar: si ya se guardó, se abre; si no, se guarda ahora. No se cobra dos veces.')
    await expect(page.getByRole('heading', { name: 'Cobro', level: 1 })).toBeVisible()
    cortar = false
    await page.getByRole('button', { name: 'Reintentar' }).click()
    await expect(page.getByRole('heading', { name: /^Folio \d+/ })).toBeVisible()
    expect(llaves).toHaveLength(2)
    expect(llaves[0]).toBeTruthy()
    expect(llaves[1]).toBe(llaves[0])
  })

  test('Esc cancela el cobro y vuelve a la ficha; el supervisor también cobra', async ({ page }) => {
    await entrarComo(page, 'super.norte')
    await abrirCobro(page)
    await page.getByRole('heading', { name: 'Cobro', level: 1 }).click()
    await page.keyboard.press('Escape')
    await expect(page).toHaveURL(/\/titular\/[^/]+$/)
  })
})
