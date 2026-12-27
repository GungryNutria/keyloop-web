import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { ApiFalsa, CONTRASENA, PERSONAS, type CierreFalso, type GastoFalso } from './api-falsa'

// Spec 011 (AC-8, D-11, D-12, D-14, Q3, Q5): cierre de caja en `/corte`. Diseño docs/diseno/010-012 (frames 06 a 13,
// spec/02-corte-cierre.md). Escenario ficticio F1 a lun 14 dic 2026 (America/Monterrey, UTC-6): el cierre del dom 13 dejó $4,215.30;
// el 14 entraron $6,850.00 en 9 tickets en efectivo y los gastos 13 (cancelado), 14, 15 y 16 ($2,325.50). Esperado: $8,739.80.
// Con CAPTURAS_011=<carpeta> guarda una captura por frame.

const HOY = '2026-12-14'
const quien = (usuario: string) => ({ id: PERSONAS[usuario]!.id, nombre: usuario })
const gasto = (folio: number, montoCentavos: number, concepto: string, horaUtc: string, usuario: string, extra: Partial<GastoFalso> = {}): GastoFalso => ({
  id: `g${folio}`, folio, montoCentavos, concepto, autorizo: null, estado: 'registrado', registradoPor: quien(usuario),
  creadoEn: `${HOY}T${horaUtc}:00.000Z`, cancelacion: null, dia: HOY, ...extra,
})
const cierre = (fecha: string, extra: Partial<CierreFalso> = {}): CierreFalso => ({
  id: `c-${fecha}`, fecha, saldoInicial: { centavos: 421530, origen: 'arrastre', desdeCierre: '2026-12-12', diasSinCerrar: [] },
  efectivoCobradoCentavos: 0, gastosEfectivoCentavos: 0, ticketsEfectivo: 0, gastosRegistrados: 0, gastosCancelados: 0,
  contadoCentavos: 421530, retiroBancoCentavos: 0, ajusteSaldoCentavos: 0, observaciones: null, cerradoPor: quien('super.norte'),
  cerradoEn: `${fecha}T23:00:00.000Z`, ajuste: null, ...extra,
})
/** El cierre del 14 del frame 08: contado $8,689.80 (faltan $50.00), retiro $6,000.00, saldo a continuar $2,739.80. */
const cierreDel14 = () => cierre(HOY, {
  saldoInicial: { centavos: 421530, origen: 'arrastre', desdeCierre: '2026-12-13', diasSinCerrar: [] },
  efectivoCobradoCentavos: 685000, gastosEfectivoCentavos: 232550, ticketsEfectivo: 9, gastosRegistrados: 3, gastosCancelados: 1,
  contadoCentavos: 868980, retiroBancoCentavos: 600000, observaciones: 'Faltan $50 de cambio; se revisa mañana con la caja.',
  cerradoEn: '2026-12-15T03:03:00.000Z',
})

function escenario(api: ApiFalsa) {
  api.hoyPrivada = HOY
  api.solicitudesPendientes = 0
  api.gastos = [
    gasto(13, 32000, 'Focos para la caseta', '14:31', 'caja.norte', {
      estado: 'cancelado', cancelacion: { en: `${HOY}T15:00:00.000Z`, solicitadaPor: quien('caja.norte'), autorizoPor: quien('super.norte'), motivo: 'Se capturó dos veces' },
    }),
    gasto(14, 18000, 'Garrafones de agua', '15:12', 'caja.norte', { autorizo: 'Administración' }),
    gasto(15, 64550, 'Material de limpieza', '18:05', 'caja.norte'),
    gasto(16, 150000, 'Pago de jardinería (quincena)', '23:40', 'super.norte', { autorizo: 'Administración' }),
  ]
  api.cobrosEfectivo = { [HOY]: { centavos: 685000, tickets: 9 } }
  api.cierres = [cierre('2026-12-13')]
}

/** Frame 08: el 14 ya cerrado, con el ticket 1287 anulado y el gasto 15 cancelado después del cierre. */
function conDiaCerrado(api: ApiFalsa) {
  api.cierres.push(cierreDel14())
  const g15 = api.gastos.find((g) => g.folio === 15)!
  g15.estado = 'cancelado'
  g15.cancelacion = { en: '2026-12-15T04:05:00.000Z', solicitadaPor: quien('caja.norte'), autorizoPor: quien('super.norte'), motivo: 'Se devolvió' }
  api.movimientos[HOY] = [
    { tipo: 'ticket_anulado', folio: 1287, metodo: 'efectivo', montoCentavos: 60000, en: '2026-12-15T03:40:00.000Z', hora: '21:40', efectoCentavos: -60000 },
    { tipo: 'gasto_cancelado', folio: 15, metodo: null, montoCentavos: 64550, en: '2026-12-15T04:05:00.000Z', hora: '22:05', efectoCentavos: 64550 },
  ]
}

async function entrar(page: Page, usuario: string, preparar?: (api: ApiFalsa) => void, api = new ApiFalsa()) {
  if (!api.persona && api.gastos.length === 0) {
    escenario(api)
    preparar?.(api)
  }
  await api.instalar(page)
  await page.goto('/entrar')
  await page.getByLabel('Usuario').fill(usuario)
  await page.getByLabel('Contraseña').fill(CONTRASENA)
  await page.getByRole('button', { name: /^Entrar/ }).click()
  if (usuario === 'admin.demo') await page.getByRole('button', { name: 'Entrar a Demo Norte' }).click()
  await expect(page).toHaveURL('/')
  return api
}

/**
 * `sinMenu`: a 360 px, el botón "Abrir menú" del encabezado ya falla `label-content-name-mismatch` para supervisor en cualquier
 * pantalla (el "0" oculto del contador queda dentro del botón); es previo a esta spec y se reporta aparte.
 */
/** Con un diálogo abierto, axe espera a que termine su fade (a media opacidad el contraste del botón sale bajo). */
async function sinFades(page: Page) {
  await expect.poll(() => page.evaluate(() =>
    Array.from(document.querySelectorAll('.MuiDialog-container, .MuiBackdrop-root:not(.MuiBackdrop-invisible)'), (e) => getComputedStyle(e).opacity).every((o) => o === '1'))).toBe(true)
}

async function sinViolacionesGraves(page: Page, { sinMenu = false } = {}) {
  await sinFades(page)
  const axe = new AxeBuilder({ page })
  const r = await (sinMenu ? axe.exclude('button[aria-controls="cajon-principal"]') : axe).analyze()
  expect(r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'), JSON.stringify(r.violations.map((v) => v.id))).toEqual([])
}

async function captura(page: Page, nombre: string) {
  const carpeta = process.env.CAPTURAS_011
  if (!carpeta) return
  await sinFades(page)
  // La pantalla desplaza su propio contenedor: la ventana crece al alto del contenido para que la captura salga completa.
  const tam = page.viewportSize()!
  const alto = await page.evaluate(() => Math.max(...Array.from(document.querySelectorAll('*'), (e) => e.scrollHeight)))
  await page.setViewportSize({ width: tam.width, height: Math.max(tam.height, alto) })
  await page.screenshot({ path: `${carpeta}/${nombre}.png` })
  await page.setViewportSize(tam)
}

const panel = (page: Page) => page.getByRole('region', { name: 'Cierre del día' })
const cifra = (page: Page, clave: string) => panel(page).getByRole('group', { name: 'Efectivo esperado en caja' }).locator(`[data-cifra="${clave}"]`)
const panelRegistrar = (page: Page) => page.getByRole('region', { name: 'Registrar gasto' })
const dialogo = (page: Page) => page.getByRole('dialog')
const aviso = (page: Page, texto: string) => page.getByRole('status').filter({ hasText: texto })
const anchoDelDocumento = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth)
const fondo = (page: Page, clave: string) => cifra(page, clave).evaluate((e) => getComputedStyle(e).backgroundColor)

async function capturar(page: Page, { contado, retiro, observaciones }: { contado: string; retiro: string; observaciones?: string }) {
  await panel(page).getByLabel('Contado antes de retirar').fill(contado)
  await panel(page).getByLabel('Retiro al banco').fill(retiro)
  if (observaciones !== undefined) await panel(page).getByLabel('Observaciones (obligatorias si hay diferencia)').fill(observaciones)
}

test.describe('Spec 011: cierre de caja en /corte', () => {
  test('AC-8, Q5 y Q3: el supervisor cierra el día con retiro; queda en solo lectura y mañana arrastra el saldo (frames 06, 07 y 08)', async ({ page }) => {
    test.slow() // tres pasos de axe y el día siguiente en el mismo test
    const api = await entrar(page, 'super.norte')
    await page.goto('/corte')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Corte de caja')
    await expect(page.getByText('Día sin cerrar', { exact: true })).toBeVisible()
    await expect(page.getByRole('link', { name: 'Ver reporte del día' })).toHaveAttribute('href', `/corte/reporte?fecha=${HOY}`)
    // Frame 06: el flujo del día en vivo.
    await expect(cifra(page, 'saldoInicial')).toHaveText(/^Saldo inicial.*\$4,215\.30$/)
    await expect(cifra(page, 'saldoInicial')).toContainText('Saldo a continuar del cierre del dom 13 dic 2026.')
    await expect(cifra(page, 'efectivo')).toContainText('Efectivo cobrado9 tickets en efectivo$6,850.00')
    await expect(cifra(page, 'gastos')).toContainText('Gastos en efectivo3 gastos (sin 1 cancelado)$2,325.50')
    // Spec 019 (UX-7): la fila de reembolsos siempre se ve, también en $0.00.
    await expect(cifra(page, 'reembolsos')).toContainText('Devoluciones en efectivoSin devoluciones$0.00')
    await expect(cifra(page, 'esperado')).toContainText('Esperado en caja$8,739.80')
    await expect(panel(page)).toContainText(/Cifras en vivo · \d\d:\d\d/)
    await expect(panel(page).getByLabel('Contado antes de retirar')).toBeFocused()
    await expect(panel(page)).toContainText('Escribe lo contado.')
    // MUI 9 no aplica la prop `color` de Typography: los textos secundarios van por `sx` (inkMuted #4A5361).
    await expect(panel(page).getByText('Escribe lo contado.')).toHaveCSS('color', 'rgb(74, 83, 97)')
    await expect(panel(page)).toContainText('Saldo a continuar = esperado − retiro. Parte del esperado, no de lo contado')

    await capturar(page, { contado: '8689.80', retiro: '6000' })
    await expect(panel(page)).toContainText('Faltan $50.00')
    await expect(panel(page)).toContainText('$2,739.80')
    // Q5: con diferencia, las observaciones son obligatorias (en cliente; sin llamar a la API).
    await panel(page).getByRole('button', { name: /^Revisar cierre/ }).click()
    const obs = panel(page).getByLabel('Observaciones (obligatorias si hay diferencia)')
    await expect(panel(page)).toContainText('Escribe observaciones: el efectivo contado no coincide con el esperado.')
    await expect(obs).toBeFocused()
    expect(api.cierresRecibidos).toHaveLength(0)
    await captura(page, '06-supervisor-abierto-1366')
    await sinViolacionesGraves(page)
    expect(await anchoDelDocumento(page)).toBe(1366)

    // Frame 07: confirmación con el resumen que se congela; foco inicial en Volver.
    await obs.fill('Faltan $50 de cambio; se revisa mañana con la caja.')
    await obs.press('Enter')
    await expect(dialogo(page).getByRole('heading', { name: 'Cerrar el día lun 14 dic 2026' })).toBeVisible()
    await expect(dialogo(page).getByRole('button', { name: 'Volver' })).toBeFocused()
    const resumen = dialogo(page).getByRole('table', { name: 'Resumen del cierre del lun 14 dic 2026' })
    await expect(resumen.getByRole('row')).toHaveText([
      'Saldo inicial$4,215.30', '+ Efectivo cobrado$6,850.00', '− Gastos en efectivo$2,325.50', '− Devoluciones en efectivo$0.00', 'Esperado en caja$8,739.80',
      'Contado$8,689.80', 'DiferenciaFaltan $50.00', '− Retiro al banco$6,000.00', 'Saldo a continuar$2,739.80',
    ])
    await expect(dialogo(page)).toContainText('Observaciones: Faltan $50 de cambio; se revisa mañana con la caja.')
    await expect(dialogo(page)).toContainText('Mañana arranca con $2,739.80 de saldo inicial.')
    await captura(page, '07-confirmar-cierre-1366')
    await sinViolacionesGraves(page)
    await dialogo(page).getByRole('button', { name: /^Cerrar el día/ }).click()
    await expect(aviso(page, 'Día 14 dic 2026 cerrado. Saldo a continuar: $2,739.80.')).toBeVisible()
    expect(api.cierresRecibidos).toEqual([{
      fecha: HOY, esperadoCentavos: 873980, contadoCentavos: 868980, retiroBancoCentavos: 600000, observaciones: 'Faltan $50 de cambio; se revisa mañana con la caja.',
    }])

    // Frame 08: solo lectura; el alta de gastos queda bloqueada (Q3).
    await expect(panel(page).getByRole('heading', { name: 'Cierre del día' })).toBeFocused()
    await expect(page.getByText('Día cerrado', { exact: true })).toHaveCount(2)
    await expect(panel(page)).toContainText('Cerró super.norte · 14 dic 2026, 21:03. Solo lectura.')
    await expect(panel(page)).toContainText('Del cierre del dom 13 dic 2026.')
    await expect(panel(page)).toContainText('DiferenciaFaltan $50.00')
    await expect(panel(page)).toContainText('Saldo calculado$2,739.80')
    await expect(panel(page)).toContainText('Ajuste de saldo$0.00')
    await expect(panel(page).getByRole('textbox')).toHaveCount(0)
    await expect(panelRegistrar(page)).toContainText('Este día ya está cerrado: no se registran gastos nuevos en él.')
    await expect(panelRegistrar(page).getByRole('textbox')).toHaveCount(0)
    await expect(panel(page).getByRole('button', { name: 'Pedir ajuste de saldo' })).toBeVisible()
    await sinViolacionesGraves(page)

    // AC-8: el día siguiente arranca con el saldo a continuar del 14.
    api.hoyPrivada = '2026-12-15'
    await page.goto('/corte')
    await expect(page.getByText('Día sin cerrar', { exact: true })).toBeVisible()
    await expect(cifra(page, 'saldoInicial')).toHaveText(/^Saldo inicial.*\$2,739\.80$/)
    await expect(cifra(page, 'saldoInicial')).toContainText('Saldo a continuar del cierre del lun 14 dic 2026.')
  })

  test('D-11: si entra un cobro mientras se revisa, la API rechaza (409) y la pantalla pide revisar las cifras nuevas', async ({ page }) => {
    const api = await entrar(page, 'super.norte')
    await page.goto('/corte')
    await capturar(page, { contado: '8689.80', retiro: '6000', observaciones: 'Faltan $50 de cambio.' })
    await panel(page).getByRole('button', { name: /^Revisar cierre/ }).click()
    await expect(dialogo(page)).toContainText('Esperado en caja$8,739.80')
    // Entra un ticket en efectivo de $300.00 entre la vista y el clic, y el supervisor vuelve a la ventana: el refresco por foco trae
    // las cifras nuevas, pero la confirmación se queda con lo revisado y manda ese esperado (si siguiera lo en vivo, cerraría sin 409).
    api.cobrosEfectivo[HOY] = { centavos: 715000, tickets: 10 }
    const consultas = () => api.peticiones.filter((x) => x === 'GET /api/v1/cierres/dia').length
    const antes = consultas()
    await page.evaluate(() => window.dispatchEvent(new Event('visibilitychange')))
    await expect.poll(consultas).toBeGreaterThan(antes)
    // Con el diálogo abierto el panel queda `aria-hidden`: se ubica la fila sin pasar por su rol.
    await expect(page.locator('[data-cifra="esperado"]')).toContainText('$9,039.80')
    await expect(dialogo(page)).toContainText('Esperado en caja$8,739.80')
    await dialogo(page).getByRole('button', { name: /^Cerrar el día/ }).click()
    await expect(dialogo(page)).toHaveCount(0)
    await expect(panel(page).getByRole('alert')).toHaveText('Entraron movimientos mientras revisabas. Revisa las cifras nuevas antes de cerrar.')
    await expect(cifra(page, 'efectivo')).toContainText('10 tickets en efectivo$7,150.00')
    await expect(cifra(page, 'esperado')).toContainText('$9,039.80')
    // Changed-Path Evidence: solo las cifras que cambiaron quedan resaltadas.
    expect(await fondo(page, 'esperado')).not.toBe('rgba(0, 0, 0, 0)')
    expect(await fondo(page, 'efectivo')).not.toBe('rgba(0, 0, 0, 0)')
    expect(await fondo(page, 'gastos')).toBe('rgba(0, 0, 0, 0)')
    expect(api.cierres.some((c) => c.fecha === HOY)).toBe(false)
    await sinViolacionesGraves(page)

    // Lo capturado se conserva; la nueva revisión manda el esperado nuevo y cierra.
    await expect(panel(page).getByLabel('Contado antes de retirar')).toHaveValue('$8,689.80')
    await expect(panel(page)).toContainText('Faltan $350.00')
    await panel(page).getByRole('button', { name: /^Revisar cierre/ }).click()
    await expect(dialogo(page)).toContainText('Esperado en caja$9,039.80')
    await dialogo(page).getByRole('button', { name: /^Cerrar el día/ }).click()
    await expect(aviso(page, 'Día 14 dic 2026 cerrado. Saldo a continuar: $3,039.80.')).toBeVisible()
    expect(api.cierresRecibidos.map((c) => c.esperadoCentavos)).toEqual([873980, 903980])
  })

  test('D-12 y D-6: movimientos posteriores; el supervisor pide el ajuste y un administrador lo autoriza en Solicitudes (frames 08 y 09)', async ({ page, browser }) => {
    test.slow() // dos sesiones en el mismo test
    const api = await entrar(page, 'super.norte', conDiaCerrado)
    await page.goto('/corte')
    const movimientos = panel(page).getByRole('note', { name: 'Movimientos después del cierre' })
    await expect(movimientos).toContainText('Ticket 1287 anulado · efectivo · 21:40-$600.00')
    await expect(movimientos).toContainText('Gasto 15 cancelado · 22:05+$645.50')
    await expect(movimientos).toContainText('Efecto en la caja+$45.50')
    await expect(movimientos).toContainText('El cierre no cambia. Con estos movimientos, el saldo a continuar sería $2,785.30; si así es, pide un ajuste de saldo.')
    await expect(panel(page)).toContainText('Observaciones: Faltan $50 de cambio; se revisa mañana con la caja.')
    // La lista de gastos sigue en vivo; el snapshot del cierre no cambia.
    await expect(page.getByText('Total del día $1,680.00 · 2 gastos')).toBeVisible()
    await expect(panel(page)).toContainText('Gastos en efectivo$2,325.50')
    await captura(page, '08-corte-cerrado-1366')
    await sinViolacionesGraves(page)

    // Frame 09: se captura el saldo correcto y la web calcula el ajuste total.
    await panel(page).getByRole('button', { name: 'Pedir ajuste de saldo' }).click()
    await expect(dialogo(page).getByRole('heading', { name: 'Pedir ajuste de saldo · cierre del lun 14 dic 2026' })).toBeVisible()
    await expect(dialogo(page)).toContainText('Un administrador autoriza el ajuste en Solicitudes. Mientras esté pendiente no se puede cerrar el día siguiente.')
    await expect(dialogo(page)).toContainText('Saldo calculado del cierre$2,739.80')
    await expect(dialogo(page).getByLabel('Saldo a continuar correcto')).toBeFocused()
    await dialogo(page).getByLabel('Saldo a continuar correcto').fill('2739.80')
    await expect(dialogo(page)).toContainText('Es igual al saldo a continuar actual: no hay nada que cambiar.')
    await expect(dialogo(page).getByRole('button', { name: 'Pedir ajuste' })).toBeDisabled()
    await dialogo(page).getByRole('button', { name: 'Usar esta cifra' }).click()
    await expect(dialogo(page).getByLabel('Saldo a continuar correcto')).toHaveValue('$2,785.30')
    await expect(dialogo(page)).toContainText('Ajuste total: +$45.50 sobre el saldo calculado.')
    await dialogo(page).getByRole('button', { name: 'Pedir ajuste' }).click()
    await expect(dialogo(page)).toContainText('Escribe el motivo del ajuste de saldo.')
    expect(api.ajustesRecibidos).toHaveLength(0)
    await dialogo(page).getByLabel('Motivo (obligatorio)').fill('Ticket 1287 anulado y gasto 15 cancelado después del cierre.')
    await expect(dialogo(page)).toContainText('60/300')
    await captura(page, '09-ajuste-saldo-1366')
    await sinViolacionesGraves(page)
    await dialogo(page).getByRole('button', { name: 'Pedir ajuste' }).click()
    await expect(aviso(page, 'Ajuste enviado a Solicitudes.')).toBeVisible()
    expect(api.ajustesRecibidos).toEqual([{ id: `c-${HOY}`, cuerpo: { ajusteCentavos: 4550, motivo: 'Ticket 1287 anulado y gasto 15 cancelado después del cierre.' } }])
    await expect(panel(page)).toContainText('Ajuste pendiente de autorizar')
    await expect(panel(page).getByRole('button', { name: 'Pedir ajuste de saldo' })).toHaveCount(0)

    // Solicitudes: el título cubre `cierre_ajuste`; el supervisor no la autoriza (D-T5) y no cuenta en su contador (`autorizable`).
    await page.goto('/solicitudes')
    const pendientes = page.getByRole('listbox', { name: 'Solicitudes pendientes' })
    await expect(pendientes).toContainText('Ajuste del saldo del cierre del 14 dic 2026 · ajuste total +$45.50')
    await expect(pendientes).toContainText('Saldo calculado $2,739.80 → $2,785.30 · Motivo: Ticket 1287 anulado y gasto 15 cancelado después del cierre.')
    await expect(pendientes).toContainText('Lo autoriza el administrador')
    await expect(page.getByText(/\d+ por autorizar/)).toHaveCount(0)

    const contexto = await browser.newContext({ locale: 'es-MX', timezoneId: 'America/Monterrey', viewport: { width: 1366, height: 768 }, baseURL: test.info().project.use.baseURL })
    const otra = await contexto.newPage()
    api.persona = null
    await entrar(otra, 'admin.demo', undefined, api)
    await expect(otra.getByText('1 por autorizar')).toHaveCount(1)
    await otra.goto('/solicitudes')
    const detalle = otra.getByRole('region', { name: 'Detalle de la solicitud' })
    await expect(detalle).toContainText('Ajuste del saldo del cierre del 14 dic 2026 · ajuste total +$45.50')
    await expect(detalle).toContainText('Saldo calculado $2,739.80 → $2,785.30')
    await sinViolacionesGraves(otra)
    await detalle.getByRole('button', { name: /^Aprobar/ }).click()
    await expect.poll(() => api.aprobadas).toEqual([`sa-c-${HOY}`])
    await otra.goto('/corte')
    await expect(panel(otra)).toContainText(/Ajuste de saldoMotivo: .*\+\$45\.50/)
    await expect(panel(otra)).toContainText('Motivo: Ticket 1287 anulado y gasto 15 cancelado después del cierre. · Autorizó admin.demo')
    await expect(panel(otra)).toContainText('Saldo a continuar$2,785.30')
    await contexto.close()
  })

  test('D-6: el administrador ajusta directo el último cierre; un cierre anterior no se ajusta', async ({ page }) => {
    const api = await entrar(page, 'admin.demo', conDiaCerrado)
    await page.goto('/corte')
    await expect(panel(page).getByRole('note', { name: 'Movimientos después del cierre' })).toContainText('si así es, ajusta el saldo.')
    await panel(page).getByRole('button', { name: 'Ajustar saldo' }).click()
    await expect(dialogo(page).getByRole('heading', { name: 'Ajustar saldo · cierre del lun 14 dic 2026' })).toBeVisible()
    await expect(dialogo(page)).toContainText('El ajuste se aplica de inmediato y cambia el saldo inicial del día siguiente.')
    await dialogo(page).getByLabel('Saldo a continuar correcto').fill('2785.30')
    await dialogo(page).getByLabel('Motivo (obligatorio)').fill('Movimientos posteriores al cierre.')
    await dialogo(page).getByRole('button', { name: 'Aplicar ajuste' }).click()
    await expect(aviso(page, 'Saldo ajustado: $2,785.30.')).toBeVisible()
    expect(api.ajustesRecibidos[0]!.cuerpo).toEqual({ ajusteCentavos: 4550, motivo: 'Movimientos posteriores al cierre.' })
    await expect(panel(page)).toContainText('Saldo a continuar$2,785.30')
    await expect(panel(page)).toContainText('Autorizó admin.demo')

    // Con un ajuste previo, el diálogo lo muestra; volver a $0.00 de ajuste es un cambio válido.
    await panel(page).getByRole('button', { name: 'Ajustar saldo' }).click()
    await expect(dialogo(page)).toContainText('Saldo a continuar actual (con ajuste de +$45.50)$2,785.30')
    await dialogo(page).getByLabel('Saldo a continuar correcto').fill('2739.80')
    await expect(dialogo(page)).toContainText('Ajuste total: $0.00 sobre el saldo calculado.')
    await expect(dialogo(page).getByRole('button', { name: 'Aplicar ajuste' })).toBeEnabled()
    await dialogo(page).getByRole('button', { name: 'Volver' }).click()

    await page.goto('/corte?dia=2026-12-13')
    await expect(panel(page)).toContainText('Solo se ajusta el último cierre.')
    await expect(panel(page).getByRole('button', { name: 'Ajustar saldo' })).toHaveCount(0)
  })

  test('D-2: arrastre con un día sin cerrar, desglosado; un día anterior al primer cierre no se cierra (frame 10)', async ({ page }) => {
    await entrar(page, 'super.norte', (api) => {
      api.hoyPrivada = '2026-12-16'
      api.cierres.push(cierreDel14())
      api.cobrosEfectivo['2026-12-15'] = { centavos: 512000, tickets: 7 }
      api.gastos.push(gasto(17, 98000, 'Pintura', '17:00', 'caja.norte', { dia: '2026-12-15' }))
    })
    await page.goto('/corte')
    await expect(page.getByRole('textbox', { name: 'Día', exact: true })).toHaveValue('2026-12-16')
    await expect(cifra(page, 'saldoInicial')).toContainText(/^Saldo inicial.*\$6,879\.80Cómo se calculó/)
    await expect(cifra(page, 'saldoInicial')).toContainText('Arrastrado: último cierre más 1 día sin cerrar.')
    const desglose = cifra(page, 'saldoInicial').getByRole('table')
    await expect(desglose.getByRole('row')).toHaveText(['Cierre del lun 14 dic 2026$2,739.80', 'mar 15 dic 2026 sin cerrar: efectivo $5,120.00 − gastos $980.00+$4,140.00'])
    await expect(cifra(page, 'efectivo')).toContainText('Sin tickets en efectivo$0.00')
    await expect(cifra(page, 'gastos')).toContainText('Sin gastos$0.00')
    await expect(cifra(page, 'esperado')).toContainText('$6,879.80')
    await expect(panel(page)).toContainText('Saldo a continuar$6,879.80')
    await captura(page, '10-corte-arrastre-1366')
    await sinViolacionesGraves(page)

    await page.goto('/corte?dia=2026-12-12')
    await expect(panel(page).getByRole('note')).toHaveText('Este día es anterior al primer cierre de Demo Norte (13 dic 2026). No se cierra: sus movimientos quedaron antes del saldo inicial que capturó el administrador.')
    await expect(panel(page).getByRole('button', { name: /^Revisar cierre/ })).toHaveCount(0)
    await expect(panel(page).getByRole('textbox')).toHaveCount(0)
  })

  test('D-6: con un ajuste pendiente no se cierra el día siguiente (frame 11)', async ({ page }) => {
    const api = await entrar(page, 'super.norte', (a) => {
      a.hoyPrivada = '2026-12-15'
      a.cierres.push(cierreDel14())
      a.ajustePendiente = { cierreId: `c-${HOY}`, ajusteCentavos: 4550, motivo: 'Movimientos posteriores', por: quien('super.norte'), en: '2026-12-15T05:00:00.000Z' }
    })
    await page.goto('/corte')
    await expect(cifra(page, 'saldoInicial')).toHaveText(/^Saldo inicial.*\$2,739\.80$/)
    const bloqueo = panel(page).getByRole('note')
    await expect(bloqueo).toContainText('No se puede cerrar este día todavía.')
    await expect(bloqueo).toContainText('El ajuste de saldo del cierre del lun 14 dic 2026 espera la autorización de un administrador.')
    await expect(bloqueo.getByRole('link', { name: 'Ver en Solicitudes' })).toHaveAttribute('href', '/solicitudes')
    const revisar = panel(page).getByRole('button', { name: /^Revisar cierre/ })
    await expect(revisar).toBeDisabled()
    await expect(revisar).toHaveAttribute('aria-describedby', 'bloqueo')
    await captura(page, '11-corte-bloqueado-1366')
    await sinViolacionesGraves(page)
    expect(api.cierresRecibidos).toHaveLength(0)
  })

  test('R-3 y D-14: primer cierre; el administrador captura el saldo inicial y el esperado lo calcula la web (frame 12)', async ({ page, browser }) => {
    const sinCierres = (api: ApiFalsa) => { api.cierres = [] }
    // El supervisor ve la nota y el flujo, sin captura.
    const api = await entrar(page, 'super.norte', sinCierres)
    await page.goto('/corte')
    await expect(panel(page).getByRole('note')).toHaveText('Primer cierre de Demo Norte: lo hace un administrador, porque hay que capturar el saldo inicial.')
    await expect(panel(page).getByRole('textbox')).toHaveCount(0)
    await expect(panel(page).getByRole('button', { name: /^Revisar cierre/ })).toHaveCount(0)

    const contexto = await browser.newContext({ locale: 'es-MX', timezoneId: 'America/Monterrey', viewport: { width: 1366, height: 768 }, baseURL: test.info().project.use.baseURL })
    const otra = await contexto.newPage()
    api.persona = null
    await entrar(otra, 'admin.demo', undefined, api)
    await otra.goto('/corte')
    await expect(panel(otra).getByRole('note')).toHaveText('Primer cierre de Demo Norte. No hay un cierre anterior del que arrastrar el saldo: captura una sola vez el efectivo con el que arrancó la caja.')
    const saldo = panel(otra).getByLabel('Saldo inicial (solo en el primer cierre)')
    await expect(saldo).toBeFocused()
    await expect(cifra(otra, 'saldoInicial')).toContainText('Se captura arriba.')
    await expect(cifra(otra, 'esperado')).toContainText('—')
    await saldo.fill('1000')
    await expect(cifra(otra, 'esperado')).toContainText('$5,524.50')
    await captura(otra, '12-corte-primer-cierre-1366')
    await sinViolacionesGraves(otra)
    await capturar(otra, { contado: '5524.50', retiro: '4000' })
    await expect(panel(otra)).toContainText('Cuadra')
    await panel(otra).getByRole('button', { name: /^Revisar cierre/ }).click()
    await expect(dialogo(otra)).toContainText('Saldo inicial$1,000.00')
    await dialogo(otra).getByRole('button', { name: /^Cerrar el día/ }).click()
    await expect(aviso(otra, 'Día 14 dic 2026 cerrado. Saldo a continuar: $1,524.50.')).toBeVisible()
    expect(api.cierresRecibidos).toEqual([{ fecha: HOY, esperadoCentavos: 552450, contadoCentavos: 552450, retiroBancoCentavos: 400000, saldoInicialCentavos: 100000 }])
    await expect(panel(otra)).toContainText('Capturado en el primer cierre.')
    await contexto.close()
  })

  test('Q4: el cajero no ve el cierre ni lo pide a la API, aunque traiga ?dia=', async ({ page }) => {
    const api = await entrar(page, 'caja.norte')
    await page.goto('/corte?dia=2026-12-13')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Gastos del día')
    await expect(page.getByRole('heading', { name: 'Mis gastos de hoy (3)' })).toBeVisible()
    await expect(panel(page)).toHaveCount(0)
    await expect(page.getByRole('link', { name: /Ver reporte/ })).toHaveCount(0)
    expect(api.peticiones.filter((x) => x.includes('/cierres'))).toEqual([])
  })

  test('A 360 px: una columna con el cierre primero, sin scroll horizontal y botones de 44 px (frame 13)', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 })
    await entrar(page, 'super.norte')
    await page.goto('/corte')
    await expect(page.getByRole('link', { name: 'Ver reporte', exact: true })).toHaveAttribute('href', `/corte/reporte?fecha=${HOY}`)
    await capturar(page, { contado: '8689.80', retiro: '6000', observaciones: 'Faltan $50 de cambio; se revisa mañana con la caja.' })
    await expect(panel(page)).toContainText('Faltan $50.00')
    const cierreY = (await panel(page).boundingBox())!.y
    expect((await panelRegistrar(page).boundingBox())!.y).toBeGreaterThan(cierreY)
    for (const nombre of [/^Revisar cierre/, /^Actualizar/]) {
      expect((await panel(page).getByRole('button', { name: nombre }).boundingBox())!.height).toBeGreaterThanOrEqual(44)
    }
    expect((await page.getByRole('link', { name: 'Ver reporte', exact: true }).boundingBox())!.height).toBeGreaterThanOrEqual(44)
    expect(await anchoDelDocumento(page)).toBeLessThanOrEqual(360)
    await captura(page, '13-corte-supervisor-360')
    await sinViolacionesGraves(page, { sinMenu: true })
  })
})
