import { expect, test, type Page } from '@playwright/test'
import { abrirFicha, altaCobrada, buscador, cambiarA, entrarComo, numeroTag, sinViolacionesGraves } from './f1'
import { elegirMetodo } from '../metodo'

// T-26 contra la API real con F1: solicitar la anulación de un ticket, la bandeja del supervisor
// (aprobar, rechazar con motivo), la anulación de una reposición y "Ver ticket" desde la ficha.

async function pedirAnulacion(page: Page, folio: number, motivo: string) {
  await page.getByRole('button', { name: `Ver ticket ${folio}` }).click()
  await expect(page.getByRole('heading', { name: `Folio ${folio}` })).toBeVisible()
  await page.getByRole('button', { name: 'Solicitar anulación' }).click()
  const panel = page.getByRole('region', { name: `Solicitar anulación del ticket ${folio}` })
  await expect(panel).toContainText('Si se autoriza:')
  const enviar = panel.getByRole('button', { name: 'Solicitar anulación' })
  await expect(enviar).toBeDisabled() // el motivo es obligatorio
  await panel.getByLabel('Motivo (obligatorio)').fill(motivo)
  await panel.getByRole('radio', { name: 'No' }).check() // spec 043: sin devolver dinero
  await enviar.click()
  await expect(page.getByRole('note').filter({ hasText: 'Anulación pendiente' })).toBeVisible()
}

test.describe('T-26: bandeja, anulación y activación de reposición (API real)', () => {
  test('AC-UX-37/38/19: solicitar la anulación, rechazarla con motivo, pedirla de nuevo y aprobarla', async ({ page }) => {
    // Cinco sesiones y varias pasadas de axe: en paralelo ronda los 30 s.
    test.setTimeout(60_000)
    await entrarComo(page, 'caja.norte')
    const { nombre, tag, folio } = await altaCobrada(page)
    await abrirFicha(page, nombre)
    await pedirAnulacion(page, folio, 'cobro duplicado')
    await expect(page.getByRole('button', { name: 'Solicitar anulación' })).toHaveCount(0) // ya hay una pendiente

    // El cajero ve su solicitud en "Mis solicitudes"; la bandeja es del supervisor.
    await page.keyboard.press('F8')
    await expect(page.getByRole('heading', { name: 'Solicitudes', level: 1 })).toBeVisible()
    await expect(page.getByRole('list', { name: 'Mis solicitudes' })).toContainText(`Anulación del ticket ${folio}`)
    await expect(page.getByRole('list', { name: 'Mis solicitudes' })).toContainText('Pendiente')

    // El supervisor la ve en el contador, en cualquier pantalla, y la rechaza solo con motivo.
    await cambiarA(page, 'super.norte')
    await expect(page.getByRole('link', { name: /Solicitudes/ })).toContainText(/\d+ por autorizar/)
    await page.keyboard.press('F8')
    await expect(page.getByText('Por autorizar · ', { exact: false })).toBeVisible()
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
    await expect(page.getByRole('region', { name: 'Detalle de la solicitud' })).toContainText(`${tag} se cancelará`) // el alta creó ese TAG (003/REQ-29)
    await page.keyboard.press('Enter')
    await expect(page.getByRole('option', { name: new RegExp(`Anulación del ticket ${folio}`) })).toHaveCount(0)

    await buscador(page).click()
    await buscador(page).fill(nombre)
    await expect(page.getByRole('listbox', { name: 'Resultados' }).getByRole('option').first()).toBeVisible()
    await page.keyboard.press('Enter')
    await expect(page.getByRole('list', { name: 'Últimos tickets' })).toContainText('ANULADO')
    await page.getByRole('button', { name: `Ver ticket ${folio}` }).click()
    const nota = page.getByRole('note').filter({ hasText: 'ANULADO' })
    await expect(nota).toContainText('Solicitó caja.norte')
    await expect(nota).toContainText('autorizó super.norte')
    await expect(nota).toContainText('Motivo: se cobró al titular equivocado')
    await sinViolacionesGraves(page)
  })

  test('AC-UX-9/AC-27: la reposición queda activa; anularla cancela el TAG nuevo y devuelve el anterior', async ({ page }) => {
    await entrarComo(page, 'caja.norte')
    const { nombre, tag } = await altaCobrada(page)
    await abrirFicha(page, nombre)
    const nuevo = numeroTag('6')
    await page.getByRole('button', { name: `Reponer el TAG ${tag}` }).click()
    await page.getByLabel(new RegExp(`Número del TAG nuevo que repone al ${tag}`)).fill(nuevo)
    await elegirMetodo(page)
    await expect(page.getByRole('button', { name: /^Confirmar/ })).toBeEnabled()
    await page.getByRole('button', { name: /^Confirmar/ }).click()
    const que = page.getByRole('region', { name: 'Qué pasó con cada TAG' })
    await expect(que).toContainText(`${nuevo} · activo · Reemplaza a ${tag}`)
    const folio = Number((await page.getByRole('heading', { name: /^Folio \d+/ }).textContent())!.replace(/\D/g, ''))
    expect(await page.locator('body').innerText()).not.toMatch(/pendiente de activar/i)

    // El cajero pide la anulación desde la confirmación: el recuadro dice qué pasará con cada TAG.
    await page.getByRole('button', { name: 'Solicitar anulación' }).click()
    const panel = page.getByRole('region', { name: /^Solicitar anulación del ticket/ })
    await expect(panel).toContainText(`${nuevo} se cancelará`)
    await expect(panel).toContainText(`${tag} vuelve a activo con pagado hasta`)
    await panel.getByLabel('Motivo (obligatorio)').fill('se repuso el TAG equivocado')
    await panel.getByRole('radio', { name: 'No' }).check()
    await panel.getByRole('button', { name: 'Solicitar anulación' }).click()
    await expect(page.getByRole('note').filter({ hasText: 'Anulación pendiente' })).toContainText(`${nuevo} se cancelará`)

    // El supervisor ve el efecto por TAG en la bandeja y la aprueba.
    await cambiarA(page, 'super.norte')
    await page.keyboard.press('F8')
    await page.getByRole('option', { name: new RegExp(`Anulación del ticket ${folio}`) }).click()
    const detalle = page.getByRole('region', { name: 'Detalle de la solicitud' })
    await expect(detalle).toContainText(`${nuevo} se cancelará`)
    await expect(detalle).toContainText(`${tag} vuelve a activo con pagado hasta`)
    await page.keyboard.press('Enter')
    await expect(page.getByRole('option', { name: new RegExp(`Anulación del ticket ${folio}`) })).toHaveCount(0)
    await abrirFicha(page, nombre)
    await expect(page.getByRole('table', { name: 'TAGs del titular' }).getByRole('row', { name: new RegExp(tag) })).not.toContainText('CANCELADO')
    await page.getByRole('button', { name: /^Dados de baja/ }).click()
    await expect(page.getByText(nuevo).last()).toBeVisible()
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
    await expect(page.getByRole('button', { name: /^Aprobar/ })).toHaveCount(0)
    await sinViolacionesGraves(page)
  })
})
