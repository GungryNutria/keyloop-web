import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { ApiFalsa, CONTRASENA, PERSONAS, type CierreFalso, type GastoFalso } from './api-falsa'
import { quieto } from './quieto'

// Spec 011 (AC-8, D-11, D-12, D-14, Q3, Q5): cierre de caja en `/corte`. Diseño docs/diseno/010-012 (frames 06 a 13,
// spec/02-corte-cierre.md). Escenario ficticio F1 a lun 14 dic 2026 (America/Monterrey, UTC-6): el cierre del dom 13 dejó $4,215.30;
// el 14 entraron $6,850.00 en 9 tickets en efectivo y los gastos 13 (cancelado), 14, 15 y 16 ($2,325.50). Esperado: $8,739.80.
// Desde la spec 053 la caja se cuenta por billetes y monedas en `/corte/contar` (corte-desglose-053.spec.ts); los cierres de este escenario
// son de antes, sin desglose, y no cambian ni una cifra.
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
  // «Agregar gasto» se enciende al leerse la lista: a medio cambio de color, axe mide un contraste que no se queda.
  await quieto(page)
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
const gastos = (page: Page) => page.getByRole('region', { name: 'Gastos del día' })
const dialogo = (page: Page) => page.getByRole('dialog')
const aviso = (page: Page, texto: string) => page.getByRole('status').filter({ hasText: texto })
const anchoDelDocumento = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth)

test.describe('Spec 011: cierre de caja en /corte', () => {
  test('AC-8: el flujo del día en vivo y la puerta a contar (frame 06)', async ({ page }) => {
    await entrar(page, 'super.norte')
    await page.goto('/corte')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Corte de caja')
    await expect(page.getByText('Día sin cerrar', { exact: true })).toBeVisible()
    await expect(page.getByRole('main').getByRole('link', { name: /reporte/i })).toHaveCount(0)
    await expect(cifra(page, 'saldoInicial')).toHaveText(/^Saldo inicial.*\$4,215\.30$/)
    await expect(cifra(page, 'saldoInicial')).toContainText('Saldo a continuar del cierre del dom 13 dic 2026.')
    await expect(cifra(page, 'efectivo')).toContainText('Efectivo cobrado9 tickets en efectivo$6,850.00')
    await expect(cifra(page, 'gastos')).toContainText('Gastos en efectivo3 gastos (sin 1 cancelado)$2,325.50')
    // Spec 019 (UX-7): la fila de reembolsos siempre se ve, también en $0.00.
    await expect(cifra(page, 'reembolsos')).toContainText('Devoluciones en efectivoSin devoluciones$0.00')
    await expect(cifra(page, 'esperado')).toContainText('Esperado en caja$8,739.80')
    await expect(panel(page)).toContainText(/Cifras en vivo · \d\d:\d\d/)
    await expect(gastos(page).getByRole('link', { name: 'Contar la caja' })).toHaveAttribute('href', `/corte/contar?dia=${HOY}`)
    await captura(page, '06-supervisor-abierto-1366')
    await sinViolacionesGraves(page)
    expect(await anchoDelDocumento(page)).toBe(1366)
  })

  test('D-12 y D-6: movimientos posteriores; el supervisor pide el ajuste y un administrador lo autoriza en Solicitudes (frames 08 y 09)', async ({ page, browser }) => {
    test.slow() // dos sesiones en el mismo test
    const api = await entrar(page, 'super.norte', conDiaCerrado)
    await page.goto('/corte')
    const movimientos = panel(page).getByRole('note', { name: 'Movimientos después del cierre' })
    await expect(movimientos).toContainText('Ticket 1287 anulado · efectivo · 21:40−$600.00')
    await expect(movimientos).toContainText('Gasto 15 cancelado · 22:05+$645.50')
    await expect(movimientos).toContainText('Efecto en la caja+$45.50')
    await expect(movimientos).toContainText('El cierre no cambia. Con estos movimientos, el saldo a continuar sería $2,785.30; si así es, pide un ajuste de saldo.')
    await expect(panel(page)).toContainText('Observaciones: Faltan $50 de cambio; se revisa mañana con la caja.')
    // Spec 053: con la fórmula de antes, y se dice que no hay desglose.
    await expect(panel(page)).toContainText('Saldo calculadoEsperado − retiro$2,739.80')
    await expect(panel(page)).toContainText('Sin desglose')
    await expect(gastos(page)).toBeVisible()
    await expect(gastos(page).getByRole('button', { name: 'Agregar gasto' })).toHaveCount(0)
    await expect(gastos(page).getByRole('link')).toHaveCount(0)
    // La lista de gastos sigue en vivo; el snapshot del cierre no cambia.
    await expect(gastos(page)).toContainText('Total · 2 gastos · Los cancelados no cuentan$1,680.00')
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
    expect(api.ajustesRecibidos).toEqual([{ id: `c-${HOY}`, cuerpo: { ajusteCentavos: 4550, motivo: 'Ticket 1287 anulado y gasto 15 cancelado después del cierre.', versionVista: 1 } }])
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
    await expect(panel(page).getByRole('note', { name: 'Movimientos después del cierre' })).toContainText('si así es, usa «Meter o quitar dinero hoy».')
    await panel(page).getByRole('button', { name: 'Meter o quitar dinero hoy' }).click()
    await expect(dialogo(page).getByRole('heading', { name: 'Meter o quitar dinero hoy · cierre del lun 14 dic 2026' })).toBeVisible()
    await expect(dialogo(page)).toContainText('El ajuste se aplica de inmediato y cambia el saldo inicial del día siguiente.')
    await dialogo(page).getByLabel('Saldo a continuar correcto').fill('2785.30')
    await dialogo(page).getByLabel('Motivo (obligatorio)').fill('Movimientos posteriores al cierre.')
    await dialogo(page).getByRole('button', { name: 'Aplicar ajuste' }).click()
    await expect(aviso(page, 'Saldo ajustado: $2,785.30.')).toBeVisible()
    expect(api.ajustesRecibidos[0]!.cuerpo).toEqual({ ajusteCentavos: 4550, motivo: 'Movimientos posteriores al cierre.', versionVista: 1 })
    await expect(panel(page)).toContainText('Saldo a continuar$2,785.30')
    await expect(panel(page)).toContainText('Autorizó admin.demo')

    // Con un ajuste previo, el diálogo lo muestra; volver a $0.00 de ajuste es un cambio válido.
    await panel(page).getByRole('button', { name: 'Meter o quitar dinero hoy' }).click()
    await expect(dialogo(page)).toContainText('Saldo a continuar actual (con ajuste de +$45.50)$2,785.30')
    await dialogo(page).getByLabel('Saldo a continuar correcto').fill('2739.80')
    await expect(dialogo(page)).toContainText('Ajuste total: $0.00 sobre el saldo calculado.')
    await expect(dialogo(page).getByRole('button', { name: 'Aplicar ajuste' })).toBeEnabled()
    await dialogo(page).getByRole('button', { name: 'Volver' }).click()

    await page.goto('/corte?dia=2026-12-13')
    await expect(panel(page)).toContainText('Se mete o se saca ahora. Se anota en el último corte, lun 14 dic.')
    await expect(panel(page).getByRole('link', { name: 'Ir al último corte' })).toBeVisible()
    await expect(panel(page).getByRole('button', { name: 'Meter o quitar dinero hoy' })).toHaveCount(0)
  })

  test('D-2: arrastre con un día sin cerrar, desglosado; un día anterior al primer cierre no se cierra (frame 10)', async ({ page }) => {
    await entrar(page, 'super.norte', (api) => {
      api.hoyPrivada = '2026-12-16'
      // Con cortes de antes de SCRUM-82 no hay caja inicial.
      api.cajaInicial = null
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
    await captura(page, '10-corte-arrastre-1366')
    await sinViolacionesGraves(page)

    await page.goto('/corte?dia=2026-12-12')
    await expect(panel(page).getByRole('note')).toHaveText('Este día es anterior al primer cierre de Demo Norte (13 dic 2026). No se cierra: sus movimientos no entran en el saldo inicial.')
    await expect(panel(page).getByRole('link', { name: /^Contar/ })).toHaveCount(0)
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
    await expect(page.getByRole('link', { name: 'Contar la caja' })).toHaveCount(0)
    await captura(page, '11-corte-bloqueado-1366')
    await sinViolacionesGraves(page)
    // Tampoco por la URL.
    await page.goto('/corte/contar')
    await expect(page).toHaveURL(/\/corte\?dia=2026-12-15$/)
    expect(api.cierresRecibidos).toHaveLength(0)
  })

  test('A 360 px: una columna con el cierre primero, sin scroll horizontal y botones de 44 px (frame 13)', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 })
    await entrar(page, 'super.norte')
    await page.goto('/corte')
    const cierreY = (await panel(page).boundingBox())!.y
    expect((await gastos(page).boundingBox())!.y).toBeGreaterThan(cierreY)
    expect((await gastos(page).getByRole('link', { name: 'Contar la caja' }).boundingBox())!.height).toBeGreaterThanOrEqual(44)
    expect((await panel(page).getByRole('button', { name: /^Actualizar/ }).boundingBox())!.height).toBeGreaterThanOrEqual(44)
    expect(await anchoDelDocumento(page)).toBeLessThanOrEqual(360)
    await captura(page, '13-corte-supervisor-360')
    await sinViolacionesGraves(page, { sinMenu: true })
  })
})
