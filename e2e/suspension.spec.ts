import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { ApiFalsa, CONTRASENA } from './api-falsa'

// Spec 019 (diseño docs/diseno/019, UX-4, UX-6 y UX-7): el cajero solicita la suspensión de un TAG pagado por adelantado, un
// supervisor la aprueba con un reembolso en efectivo menor que el sugerido y el reembolso aparece en /corte. API simulada
// (contrato keyloop-api #72 y #73) y datos ficticios. Con CAPTURAS_019=<carpeta> guarda una captura por paso.

/** María Ejemplo con el TAG 10000001 pagado hasta mar 2027 (hoy es 5 dic 2026): 3 meses no usados de un ticket a $90.00 por mes. */
function escenario(api: ApiFalsa) {
  api.solicitudesPendientes = 0
  const maria = api.titulares.get('maria')!
  const tm1 = (maria.tags as Record<string, unknown>[])[0]!
  Object.assign(tm1, { pagadoHasta: '2027-03', estadoCobranza: 'OK', suspension: null, mesesAtraso: 0 })
  api.sugeridos.tm1 = {
    desde: '2027-01', hasta: '2027-03', meses: 3, mesesSinTicket: 0, centavos: 27000,
    desglose: [{ ticketId: 't0', folio: 100, en: '2026-10-05T16:00:00.000Z', tipo: 'mensual', desde: '2027-01', hasta: '2027-03', meses: 3, porMesCentavos: 9000, subtotalCentavos: 27000 }],
  }
}

async function entrar(page: Page, api: ApiFalsa, usuario: string) {
  // Cambiar de persona: sin sesión, /entrar no redirige.
  api.persona = null
  await page.goto('/entrar')
  await page.getByLabel('Usuario').fill(usuario)
  await page.getByLabel('Contraseña').fill(CONTRASENA)
  await page.getByRole('button', { name: /^Entrar/ }).click()
  await expect(page).toHaveURL('/')
}

/** Con un diálogo abierto, axe espera a que termine su fade (a media opacidad el contraste sale bajo). */
async function sinViolacionesGraves(page: Page) {
  await expect.poll(() => page.evaluate(() =>
    Array.from(document.querySelectorAll('.MuiDialog-container, .MuiBackdrop-root:not(.MuiBackdrop-invisible)'), (e) => getComputedStyle(e).opacity).every((o) => o === '1'))).toBe(true)
  const r = await new AxeBuilder({ page }).analyze()
  expect(r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'), JSON.stringify(r.violations.map((v) => v.id))).toEqual([])
}

const sinDesborde = async (page: Page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0)

async function captura(page: Page, nombre: string) {
  const carpeta = process.env.CAPTURAS_019
  if (!carpeta) return
  await page.waitForTimeout(400)
  await page.screenshot({ path: `${carpeta}/${nombre}.png`, fullPage: true })
}

test.describe('Spec 019 · suspender con solicitud y reembolso', () => {
  test('el cajero solicita, el supervisor aprueba con reembolso a la baja y el reembolso resta en /corte', async ({ page }) => {
    await page.setViewportSize({ width: 1366, height: 768 })
    const api = new ApiFalsa()
    escenario(api)
    await api.instalar(page)

    // 1. Cajero: la fila del TAG al corriente ofrece "Solicitar suspensión"; el que debe, no ("Primero paga su adeudo").
    await entrar(page, api, 'caja.norte')
    await page.goto('/titular/maria')
    const tabla = page.getByRole('table', { name: 'TAGs del titular' })
    await expect(tabla.getByRole('row', { name: /10000002/ })).toContainText('Primero paga su adeudo')
    await expect(tabla.getByRole('button', { name: 'Solicitar suspensión del TAG 10000002' })).toHaveAttribute('aria-disabled', 'true')
    const solicitar = tabla.getByRole('button', { name: 'Solicitar suspensión del TAG 10000001' })
    await expect(solicitar).not.toHaveAttribute('aria-disabled')
    await solicitar.click()
    const dialogo = page.getByRole('dialog', { name: 'Solicitar la suspensión del TAG 10000001' })
    const justificacion = dialogo.getByRole('textbox', { name: /Justificación/ })
    await expect(justificacion).toBeFocused()
    await sinViolacionesGraves(page)
    await captura(page, '01-dialogo-solicitar-1366')
    await justificacion.fill('Se va de la privada tres meses por trabajo')
    await dialogo.getByRole('button', { name: 'Enviar solicitud' }).click()
    await expect(dialogo).toHaveCount(0)
    await expect(page.getByText('Solicitud enviada. Un supervisor o administrador la revisa en Solicitudes.')).toBeVisible()
    expect(api.solicitudesSuspension).toEqual([{ id: 'tm1', cuerpo: { motivo: 'Se va de la privada tres meses por trabajo' } }])
    // La fila muestra la marca y el botón queda deshabilitado pero enfocable.
    await expect(tabla.getByRole('row', { name: /10000001/ })).toContainText('Suspensión pendiente')
    await expect(solicitar).toHaveAttribute('aria-disabled', 'true')

    // 2. Supervisor: la bandeja propone reembolsar el sugerido; se baja a $180.00 (no se puede subir).
    await entrar(page, api, 'super.norte')
    await page.goto('/solicitudes')
    const opcion = page.getByRole('option', { name: /Suspensión del TAG 10000001 · sugerido \$270\.00/ })
    await expect(opcion).toContainText('Justificación: Se va de la privada tres meses por trabajo')
    const detalle = page.getByRole('region', { name: 'Detalle de la solicitud' })
    await expect(detalle.getByRole('table', { name: 'Desglose por ticket' })).toContainText('$270.00')
    await expect(detalle.getByRole('radio', { name: 'Reembolsar' })).toBeChecked()
    const monto = detalle.getByRole('textbox', { name: 'Monto (hasta $270.00)' })
    await expect(monto).toHaveValue('$270.00')
    await expect(detalle.getByRole('radio', { name: 'Efectivo' })).toHaveAttribute('aria-checked', 'true')
    await monto.fill('300')
    await detalle.getByRole('button', { name: /^Aprobar y reembolsar \$300\.00/ }).click()
    await expect(detalle.getByText('No puede pasar de $270.00.')).toBeVisible()
    expect(api.aprobacionesSuspension).toEqual([])
    await monto.fill('180')
    await sinViolacionesGraves(page)
    await captura(page, '02-bandeja-aprobar-1366')
    await detalle.getByRole('button', { name: /^Aprobar y reembolsar \$180\.00/ }).click()
    await expect(page.getByText('Suspensión aprobada · reembolso $180.00 en efectivo.')).toBeVisible()
    expect(api.aprobacionesSuspension).toEqual([{ id: 'ss-1', cuerpo: { reembolso: { montoCentavos: 18000, metodo: 'efectivo', sugeridoCentavos: 27000 } } }])

    // 3. /corte: "− Reembolsos en efectivo" con el monto y la sección "Reembolsos del día".
    await page.goto('/corte')
    const fila = page.getByText('Reembolsos en efectivo', { exact: true }).first()
    await expect(fila).toBeVisible()
    const reembolsos = page.getByRole('region', { name: 'Reembolsos del día (1)' })
    await expect(reembolsos).toContainText('Suspensión del TAG 10000001 · María Ejemplo')
    await expect(reembolsos).toContainText('Aprobó super.norte · ticket 100')
    await expect(reembolsos).toContainText('$180.00')
    await sinDesborde(page)
    await sinViolacionesGraves(page)
    await captura(page, '03-corte-reembolsos-1366')

    // 4. La ficha: "Suspendido desde dic 2026" y, para el supervisor, Reanudar en vez de Solicitar.
    await page.goto('/titular/maria')
    const suspendido = page.getByRole('table', { name: 'TAGs del titular' }).getByRole('row', { name: /10000001/ })
    await expect(suspendido).toContainText('Suspendido desde dic 2026')
    await expect(suspendido.getByRole('button', { name: 'Reanudar el TAG 10000001' })).toBeVisible()
    await expect(suspendido.getByRole('button', { name: /^Reponer/ })).toHaveCount(0)
    await sinViolacionesGraves(page)
  })

  test('sin sugerido, Reembolsar va deshabilitada con su porqué y aprobar manda monto 0', async ({ page }) => {
    await page.setViewportSize({ width: 1366, height: 768 })
    const api = new ApiFalsa()
    escenario(api)
    api.sugeridos.tm1 = { desde: '2027-01', hasta: '2027-03', meses: 3, mesesSinTicket: 3, centavos: 0, desglose: [] }
    await api.instalar(page)
    await entrar(page, api, 'caja.norte')
    await page.goto('/titular/maria')
    await page.getByRole('button', { name: 'Solicitar suspensión del TAG 10000001' }).click()
    const dialogo = page.getByRole('dialog', { name: 'Solicitar la suspensión del TAG 10000001' })
    await dialogo.getByRole('textbox', { name: /Justificación/ }).fill('Vendió el auto')
    await dialogo.getByRole('button', { name: 'Enviar solicitud' }).click()
    await expect(dialogo).toHaveCount(0)

    await entrar(page, api, 'super.norte')
    await page.goto('/solicitudes')
    await expect(page.getByRole('option', { name: /Suspensión del TAG 10000001 · sin reembolso sugerido/ })).toBeVisible()
    const detalle = page.getByRole('region', { name: 'Detalle de la solicitud' })
    await expect(detalle.getByRole('radio', { name: 'Reembolsar' })).toBeDisabled()
    await expect(detalle.getByRole('radio', { name: 'Reembolsar' })).toHaveAccessibleDescription(/los meses vienen de la importación/)
    await expect(detalle.getByRole('radio', { name: 'Sin reembolso' })).toBeChecked()
    await sinViolacionesGraves(page)
    await detalle.getByRole('button', { name: /^Aprobar sin reembolso/ }).click()
    await expect(page.getByText('Suspensión aprobada sin reembolso.')).toBeVisible()
    expect(api.aprobacionesSuspension).toEqual([{ id: 'ss-1', cuerpo: { reembolso: { montoCentavos: 0, sugeridoCentavos: 0 } } }])
  })
})
