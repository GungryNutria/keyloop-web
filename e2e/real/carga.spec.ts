import { expect, test } from '@playwright/test'
import { abrirFicha, altaCobrada, cambiarA, entrarComo, sinViolacionesGraves } from './f1'

// T-28 contra la API real con F1: carga al panel (resumen de entradas y salidas, descarga e historial).

test.describe('T-28: carga al panel (API real)', () => {
  test('AC-UX-39/46: el resumen dice qué entra y qué sale por razón, y la carga se descarga; el historial la guarda', async ({ page }) => {
    await entrarComo(page, 'caja.norte')
    const { nombre, tag } = await altaCobrada(page)

    await cambiarA(page, 'super.norte')
    await page.getByRole('link', { name: 'Carga al panel' }).click()
    await expect(page.getByRole('heading', { name: 'Carga al panel', level: 1 })).toBeVisible()
    const resumen = page.getByRole('region', { name: /^Resumen/ })
    await expect(resumen.getByRole('button', { name: /^Descargar/ })).toBeFocused() // Enter descarga
    await expect(resumen).toContainText(/\d+ filas · \d+ TAGs/)
    await sinViolacionesGraves(page)

    // Descargar (una interacción): el archivo sale y la carga queda en el historial.
    const bajada = page.waitForEvent('download')
    await page.keyboard.press('Enter')
    expect((await bajada).suggestedFilename()).toMatch(/^carga-panel-\d{4}-\d{2}-\d{2}\.\w+$/)
    await expect(page.getByRole('status').filter({ hasText: 'Carga descargada' })).toBeVisible()
    await expect(page.getByRole('table', { name: 'Historial de cargas' }).getByRole('row')).not.toHaveCount(1)
    await expect(resumen).toContainText('Sin cambios')

    // Una carga anterior se descarga con una interacción.
    const otra = page.waitForEvent('download')
    await page.getByRole('table', { name: 'Historial de cargas' }).getByRole('button', { name: /^Descargar/ }).first().click()
    await otra

    // El supervisor cancela el TAG con motivo (Sacar ya no existe, spec 017 D-8): la siguiente carga lo muestra en "Salen por cancelación".
    await abrirFicha(page, nombre)
    await page.getByRole('button', { name: `Cancelar el TAG ${tag}` }).click()
    await page.getByLabel('Motivo (obligatorio)').fill('cambio de domicilio')
    await page.getByRole('button', { name: 'Cancelar TAG' }).click()
    await page.getByRole('link', { name: 'Carga al panel' }).click()
    const cancelados = page.getByRole('region', { name: /^Salen por cancelación/ })
    await expect(cancelados).toContainText(tag)
    await expect(cancelados).toContainText(nombre)
    await sinViolacionesGraves(page)
  })

  test('El cajero no ve la carga al panel ni entrando por enlace directo', async ({ page }) => {
    await entrarComo(page, 'caja.norte')
    await expect(page.getByRole('link', { name: 'Carga al panel' })).toHaveCount(0)
    await page.goto('/carga')
    await expect(page.getByText(/supervisor/i).first()).toBeVisible()
    await expect(page.getByRole('button', { name: /^Descargar/ })).toHaveCount(0)
  })
})
