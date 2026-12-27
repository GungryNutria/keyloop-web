import { expect, test } from '@playwright/test'
import { abrirFicha, altaCobrada, cambiarA, entrarComo, numeroTag } from './f1'
import { elegirMetodo } from '../metodo'

// T-23 contra la API real con F1: TAG nuevo con número en el cobro de un titular existente (AC-21, AC-22, AC-27).

test.describe('T-23: TAG nuevo (API real)', () => {
  test('el sistema pide el número, dice a quién pertenece, confirma y la anulación cancela el TAG nuevo', async ({ page }) => {
    await entrarComo(page, 'caja.norte')
    const { nombre, tag } = await altaCobrada(page)
    await abrirFicha(page, nombre)
    await page.getByRole('button', { name: /^Cobrar/ }).click()
    await page.getByRole('button', { name: 'Agregar TAG nuevo' }).click()
    const campo = page.getByLabel('Número del TAG nuevo (8 dígitos)')
    await expect(campo).toBeFocused()
    // Vacío o corto: no confirma. Existente: dice de quién es.
    // AC-UX-8 (B-1): sin número o a medias el talón sigue completo, con su total.
    const talon = page.getByRole('region', { name: 'Vista previa del cobro' })
    await expect(talon).toContainText('TAG nuevo (sin número)')
    await expect(page.getByRole('status', { name: /^Total \$/ })).toBeVisible()
    await campo.fill('1234')
    await expect(talon).toContainText('TAG nuevo (sin número)')
    await expect(page.getByRole('status', { name: /^Total \$/ })).toBeVisible()
    await campo.fill('')
    await campo.press('Enter')
    await expect(page.getByRole('alert').filter({ hasText: 'Escriba el número del TAG nuevo' })).toBeVisible()
    await campo.fill('1234567')
    await elegirMetodo(page)
    await expect(page.getByRole('button', { name: /^Confirmar/ })).toBeEnabled()
    await campo.press('Enter')
    await expect(page.getByRole('alert').filter({ hasText: 'Faltan dígitos' })).toBeVisible()
    await campo.fill(tag)
    await expect(page.getByRole('alert').filter({ hasText: `Este TAG ya es de ${nombre}` })).toBeVisible()
    // Libre: confirma, queda activo y entra en la siguiente carga.
    const nuevo = numeroTag('4')
    await campo.fill(nuevo)
    await expect(page.getByRole('region', { name: 'Vista previa del cobro' })).toContainText(`TAG nuevo ${nuevo}`)
    await expect(page.getByRole('status', { name: /^Total \$/ })).toBeVisible()
    await page.getByRole('button', { name: /^Confirmar/ }).click()
    const que = page.getByRole('region', { name: 'Qué pasó con cada TAG' })
    await expect(que).toContainText(`${nuevo} · TAG nuevo · activo`)
    await expect(que).toContainText('entra en la siguiente carga')
    const folio = Number((await page.getByRole('heading', { name: /^Folio \d+/ }).textContent())!.replace(/\D/g, ''))

    // AC-27: anulado el ticket, el TAG nuevo queda cancelado.
    await page.getByRole('button', { name: 'Solicitar anulación' }).click()
    const panel = page.getByRole('region', { name: /^Solicitar anulación del ticket/ })
    await expect(panel).toContainText(`${nuevo} se cancelará`)
    await panel.getByLabel('Motivo (obligatorio)').fill('TAG nuevo cobrado por error')
    await panel.getByRole('radio', { name: 'No' }).check()
    await panel.getByRole('button', { name: 'Solicitar anulación' }).click()
    await cambiarA(page, 'super.norte')
    await page.keyboard.press('F8')
    await page.getByRole('option', { name: new RegExp(`Anulación del ticket ${folio}`) }).click()
    await expect(page.getByRole('region', { name: 'Detalle de la solicitud' })).toContainText(`${nuevo} se cancelará`)
    await page.keyboard.press('Enter')
    await expect(page.getByRole('option', { name: new RegExp(`Anulación del ticket ${folio}`) })).toHaveCount(0)
    await abrirFicha(page, nombre)
    await page.getByRole('button', { name: /^Dados de baja/ }).click()
    await expect(page.getByText(nuevo).last()).toBeVisible()
  })
})
