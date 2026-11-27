import { expect, test, type Page } from '@playwright/test'
import { abrirFicha, altaCobrada, buscador, cambiarA, entrarComo, numeroTag, sinViolacionesGraves } from './f1'

// T-26 contra la API real con F1: solicitar la anulación de un ticket, la bandeja del supervisor
// (aprobar, rechazar con motivo), la activación de una reposición y "Ver ticket" desde la ficha.

async function pedirAnulacion(page: Page, folio: number, motivo: string) {
  await page.getByRole('button', { name: `Ver ticket ${folio}` }).click()
  await expect(page.getByRole('heading', { name: `Folio ${folio}` })).toBeVisible()
  await page.getByRole('button', { name: 'Solicitar anulación' }).click()
  const panel = page.getByRole('region', { name: `Solicitar anulación del ticket ${folio}` })
  await expect(panel).toContainText('Si se autoriza, cada TAG regresa a')
  const enviar = panel.getByRole('button', { name: 'Solicitar anulación' })
  await expect(enviar).toBeDisabled() // el motivo es obligatorio
  await panel.getByLabel('Motivo (obligatorio)').fill(motivo)
  await enviar.click()
  await expect(page.getByRole('note').filter({ hasText: 'Anulación pendiente' })).toBeVisible()
}

test.describe('T-26: bandeja, anulación y activación de reposición (API real)', () => {
  test('AC-UX-37/38/19: solicitar la anulación, rechazarla con motivo, pedirla de nuevo y aprobarla', async ({ page }) => {
    await entrarComo(page, 'caja.norte')
    const { nombre, tag, folio } = await altaCobrada(page)
    await abrirFicha(page, nombre)
    await pedirAnulacion(page, folio, 'cobro duplicado')
    await expect(page.getByRole('button', { name: 'Solicitar anulación' })).toHaveCount(0) // ya hay una pendiente

    // El cajero ve su solicitud en "Mis solicitudes"; la bandeja es del supervisor.
    await page.keyboard.press('F8')
    await expect(page.getByRole('heading', { name: /^Mis solicitudes/ })).toBeVisible()
    await expect(page.getByRole('list', { name: 'Mis solicitudes' })).toContainText(`Anulación del ticket ${folio}`)
    await expect(page.getByRole('list', { name: 'Mis solicitudes' })).toContainText('Pendiente')

    // El supervisor la ve en el contador, en cualquier pantalla, y la rechaza solo con motivo.
    await cambiarA(page, 'super.norte')
    await expect(page.getByRole('link', { name: /Solicitudes/ })).toContainText(/\d+ por autorizar/)
    await page.keyboard.press('F8')
    await expect(page.getByRole('heading', { name: /^Solicitudes por autorizar/ })).toBeVisible()
    await page.getByRole('option', { name: new RegExp(`Anulación del ticket ${folio}`) }).click()
    await expect(page.getByRole('option', { name: new RegExp(`Anulación del ticket ${folio}`) })).toHaveAttribute('aria-selected', 'true')
    await sinViolacionesGraves(page)
    await page.keyboard.press('KeyR') // R rechaza: el foco va al motivo
    await expect(page.getByLabel('Rechazar siempre pide motivo')).toBeFocused()
    await expect(page.getByRole('button', { name: 'Confirmar rechazo' })).toBeDisabled()
    await page.keyboard.type('el cobro es correcto')
    await page.getByRole('button', { name: 'Confirmar rechazo' }).click()
    await expect(page.getByRole('option', { name: new RegExp(`Anulación del ticket ${folio}`) })).toHaveCount(0)

    // El cajero ve el rechazo con su motivo, y vuelve a pedirla.
    await cambiarA(page, 'caja.norte')
    await page.keyboard.press('F8')
    await expect(page.getByRole('list', { name: 'Mis solicitudes' })).toContainText('Motivo del rechazo: el cobro es correcto')
    await abrirFicha(page, nombre)
    await pedirAnulacion(page, folio, 'se cobró al titular equivocado')

    // Aprobada solo con teclado: el ticket queda ANULADO y el TAG vuelve a su pagado hasta anterior.
    await cambiarA(page, 'super.norte')
    await page.keyboard.press('F8')
    await expect(page.getByRole('listbox', { name: 'Solicitudes pendientes' })).toBeFocused()
    await page.getByRole('option', { name: new RegExp(`Anulación del ticket ${folio}`) }).click()
    await expect(page.getByRole('region', { name: 'Detalle de la solicitud' })).toContainText(`${tag} regresa a pagado hasta sin pago`)
    await page.keyboard.press('Enter')
    await expect(page.getByRole('option', { name: new RegExp(`Anulación del ticket ${folio}`) })).toHaveCount(0)

    await buscador(page).click()
    await buscador(page).fill(nombre)
    await expect(page.getByRole('listbox', { name: 'Resultados' }).getByRole('option').first()).toBeVisible()
    await page.keyboard.press('Enter')
    await expect(page.getByRole('table', { name: 'Últimos tickets' })).toContainText('ANULADO')
    await page.getByRole('button', { name: `Ver ticket ${folio}` }).click()
    const nota = page.getByRole('note').filter({ hasText: 'ANULADO' })
    await expect(nota).toContainText('Solicitó caja.norte')
    await expect(nota).toContainText('autorizó super.norte')
    await expect(nota).toContainText('Motivo: se cobró al titular equivocado')
    await sinViolacionesGraves(page)
  })

  test('AC-UX-18: la reposición queda pendiente; el supervisor la rechaza con motivo y luego la aprueba', async ({ page }) => {
    await entrarComo(page, 'caja.norte')
    const { nombre, tag } = await altaCobrada(page)
    await abrirFicha(page, nombre)

    const reponer = async (numero: string) => {
      await page.getByRole('button', { name: `Reponer el TAG ${tag}` }).click()
      await page.getByLabel(new RegExp(`Número del TAG nuevo que repone al ${tag}`)).fill(numero)
      await expect(page.getByRole('button', { name: /^Confirmar/ })).toBeEnabled()
      await page.getByRole('button', { name: /^Confirmar/ }).click()
      await expect(page.getByRole('note')).toContainText(`El TAG ${numero} queda pendiente de activar`)
      await page.getByRole('button', { name: /^Siguiente/ }).click()
    }
    const primero = numeroTag('6')
    await reponer(primero)
    await abrirFicha(page, nombre)
    await expect(page.getByRole('table', { name: 'TAGs del titular' })).toContainText('PENDIENTE DE ACTIVAR')
    await expect(page.getByRole('note').filter({ hasText: 'pendiente de activar hasta que un supervisor' })).toBeVisible()
    await sinViolacionesGraves(page)

    await cambiarA(page, 'super.norte')
    await page.keyboard.press('F8')
    await page.getByRole('option', { name: new RegExp(`Activación del TAG repuesto ${primero}`) }).click()
    const detalle = page.getByRole('region', { name: 'Detalle de la solicitud' })
    await expect(detalle).toContainText('Cobro de la reposición: folio')
    await page.keyboard.press('KeyR')
    await page.keyboard.type('el TAG no es del titular')
    await page.getByRole('button', { name: 'Confirmar rechazo' }).click()
    await expect(page.getByRole('option', { name: new RegExp(`Activación del TAG repuesto ${primero}`) })).toHaveCount(0)

    // Tras rechazar, el TAG anterior sigue activo; se repone otra vez y esta se aprueba.
    await cambiarA(page, 'caja.norte')
    await abrirFicha(page, nombre)
    const segundo = numeroTag('5')
    await reponer(segundo)
    await cambiarA(page, 'super.norte')
    await page.keyboard.press('F8')
    await page.getByRole('option', { name: new RegExp(`Activación del TAG repuesto ${segundo}`) }).click()
    await page.keyboard.press('Enter')
    await expect(page.getByRole('option', { name: new RegExp(`Activación del TAG repuesto ${segundo}`) })).toHaveCount(0)
    await abrirFicha(page, nombre)
    const tabla = page.getByRole('table', { name: 'TAGs del titular' })
    await expect(tabla.getByRole('row', { name: new RegExp(segundo) })).not.toContainText('PENDIENTE')
    await expect(tabla.getByRole('row', { name: new RegExp(tag) })).toContainText('CANCELADO')
  })

  test('Lo que pidió el propio supervisor no lo autoriza él', async ({ page }) => {
    await entrarComo(page, 'super.norte')
    const { nombre, folio } = await altaCobrada(page)
    await abrirFicha(page, nombre)
    await pedirAnulacion(page, folio, 'prueba')
    await page.keyboard.press('F8')
    const fila = page.getByRole('option', { name: new RegExp(`Anulación del ticket ${folio}`) })
    await expect(fila).toContainText('Lo autoriza el administrador')
    await fila.click()
    await expect(page.getByRole('button', { name: 'Aprobar' })).toHaveCount(0)
    await sinViolacionesGraves(page)
  })
})
