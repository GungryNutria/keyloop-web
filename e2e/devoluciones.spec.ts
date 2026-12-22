import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import type { components } from '../src/api/tipos'
import { ApiFalsa, CONTRASENA, type PagoFalso, type SuspensionFalsa } from './api-falsa'
import { reporteF1 } from './reporte-f1'

// T-0 019 (diseño docs/diseno/019-devoluciones, frames 01 a 08 con las correcciones 1 y 2 del Chief): lo pagado en línea vuelve a la
// tarjeta por Openpay al aprobar una suspensión. API simulada (contrato keyloop-api #96 + #97) y datos ficticios de Demo Norte.
// Con CAPTURAS_019_DEV=<carpeta> guarda una captura de cada pantalla a 1366 y a 360.

type Renglon = components['schemas']['DesgloseReembolsoDto']
const PRIVADA = '11111111-1111-4111-8111-111111111111'
const cajero = { id: 'u1', nombre: 'caja.norte' }
const supervisor = { id: 'u3', nombre: 'super.norte' }

const renglon = (ticketId: string, folio: number | null, en: string, metodo: Renglon['metodo'], desde: string, hasta: string, meses: number, motivoRetenido: Renglon['motivoRetenido'] = null): Renglon => ({
  ticketId, folio, en, tipo: 'mensual', desde, hasta, meses, porMesCentavos: 30000, subtotalCentavos: meses * 30000, metodo, retenido: motivoRetenido !== null, motivoRetenido,
})
const sugerido = (desglose: Renglon[]): components['schemas']['SugeridoReembolsoDto'] => {
  const caja = desglose.filter((d) => d.metodo !== 'en_linea').reduce((t, d) => t + d.subtotalCentavos, 0)
  const enLinea = desglose.filter((d) => d.metodo === 'en_linea' && !d.retenido).reduce((t, d) => t + d.subtotalCentavos, 0)
  return { desde: '2027-01', hasta: '2027-04', meses: desglose.reduce((t, d) => t + d.meses, 0), mesesSinTicket: 0, centavos: caja + enLinea, cajaCentavos: caja, enLineaCentavos: enLinea, desglose }
}
const solicitud = (id: string, tagId: string, tagNumero: string, motivo: string, extra: Partial<SuspensionFalsa> = {}): SuspensionFalsa => ({
  id, tagId, tagNumero, titularId: 'maria', titularNombre: 'María Ejemplo', pagadoHasta: '2027-04', motivo, por: cajero, en: '2026-12-20T21:40:00.000Z',
  estado: 'pendiente', resueltaPor: null, motivoRechazo: null, reembolso: null, ...extra,
})

/** Frames 01 y 02: 10000001 con efectivo + 2 cobros en línea; 10000002 por transferencia + un cobro en línea con contracargo. */
function bandeja(api: ApiFalsa) {
  api.solicitudesPendientes = 0
  api.hoyPrivada = '2026-12-20'
  api.sugeridos.tm1 = sugerido([
    renglon('t1301', 1301, '2026-10-15T16:00:00.000Z', 'efectivo', '2027-01', '2027-01', 1),
    renglon('t1342', 1342, '2026-11-18T16:00:00.000Z', 'en_linea', '2027-02', '2027-03', 2),
    renglon('t1351', 1351, '2026-12-14T16:00:00.000Z', 'en_linea', '2027-04', '2027-04', 1),
  ])
  api.sugeridos.tm2 = sugerido([
    renglon('t1290', 1290, '2026-10-02T16:00:00.000Z', 'transferencia', '2027-01', '2027-03', 3),
    renglon('t1360', 1360, '2026-12-15T16:00:00.000Z', 'en_linea', '2027-04', '2027-04', 1, 'contracargo'),
  ])
  // La API las entrega de la más nueva a la más vieja; la bandeja muestra primero la más antigua (ss-1).
  api.suspensiones.push(solicitud('ss-2', 'tm2', '10000002', 'Vendió el coche y ya no lo va a usar.'), solicitud('ss-1', 'tm1', '10000001', 'Se mudó a otra ciudad; ya no usará el acceso.'))
}

async function entrar(page: Page, api: ApiFalsa, usuario: string) {
  api.persona = null
  await page.goto('/entrar')
  await page.getByLabel('Usuario').fill(usuario)
  await page.getByLabel('Contraseña').fill(CONTRASENA)
  await page.getByRole('button', { name: /^Entrar/ }).click()
  if (usuario === 'admin.demo') await page.getByRole('button', { name: 'Entrar a Demo Norte' }).click()
  await expect(page).toHaveURL('/')
}

/**
 * A 360 el botón «Abrir menú» ya falla `label-content-name-mismatch` en cualquier pantalla (previo; ver cierre.spec). Y en el shell de
 * develop el `main` es el que desplaza (`overflow: auto` con la barra fija): una pantalla larga sin controles (Mis solicitudes del cajero)
 * da `scrollable-region-focusable` en el `main`, que no es de esta pantalla.
 */
async function sinViolacionesGraves(page: Page) {
  await page.waitForTimeout(450)
  const r = await new AxeBuilder({ page }).exclude('button[aria-controls="cajon-principal"]').analyze()
  r.violations = r.violations.map((v) => (v.id === 'scrollable-region-focusable' ? { ...v, nodes: v.nodes.filter((n) => n.target.join() !== 'main') } : v)).filter((v) => v.nodes.length > 0)
  expect(r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'), JSON.stringify(r.violations.map((v) => v.id))).toEqual([])
}

const sinDesborde = async (page: Page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0)

async function captura(page: Page, nombre: string) {
  const carpeta = process.env.CAPTURAS_019_DEV
  if (!carpeta) return
  // El `main` es el que desplaza (barra fija): para ver la pantalla entera, la ventana crece a su alto y luego vuelve.
  const antes = page.viewportSize()!
  const alto = await page.evaluate(() => (document.querySelector('main')?.scrollHeight ?? 0) + (document.querySelector('header')?.clientHeight ?? 0) + 120)
  await page.setViewportSize({ width: antes.width, height: Math.max(antes.height, alto) })
  await page.waitForTimeout(300)
  await page.screenshot({ path: `${carpeta}/${nombre}.png`, fullPage: true })
  await page.setViewportSize(antes)
}

test.describe('T-0 019 · devolver a la tarjeta lo pagado en línea', () => {
  for (const ancho of [1366, 360]) {
    test(`bandeja a ${ancho}: sugerido partido, dos montos con su tope, método según la caja y el cobro retenido`, async ({ page }) => {
      test.setTimeout(90_000)
      await page.setViewportSize({ width: ancho, height: ancho === 360 ? 740 : 768 })
      const api = new ApiFalsa()
      bandeja(api)
      await api.instalar(page)
      await entrar(page, api, 'super.norte')
      await page.goto('/solicitudes')
      const detalle = page.getByRole('region', { name: 'Detalle de la solicitud' })

      // Frame 01: «Pagó», subtotales, dos partes, Efectivo por omisión (1301 en efectivo) y el resumen gris.
      await expect(detalle.getByRole('heading', { name: 'Suspensión del TAG 10000001' })).toBeVisible()
      const desglose = detalle.getByLabel('Desglose por ticket')
      await expect(desglose).toContainText('En línea')
      // A 360 los subtotales van bajo la lista del desglose, no dentro.
      await expect(detalle).toContainText(/En caja\s*\$300\.00/)
      await expect(detalle).toContainText(/A la tarjeta \(Openpay\)\s*\$900\.00/)
      await expect(detalle).toContainText(/Sugerido\s*\$1,200\.00/)
      await expect(detalle.getByRole('textbox', { name: 'Monto en caja (hasta $300.00)' })).toHaveValue('$300.00')
      await expect(detalle.getByRole('textbox', { name: 'Monto a la tarjeta (hasta $900.00)' })).toHaveValue('$900.00')
      await expect(detalle.getByText(/se devuelve empezando por el último mes \(abr 2027\) hacia atrás/)).toBeVisible()
      await expect(detalle.getByRole('radio', { name: 'Efectivo' })).toHaveAttribute('aria-checked', 'true')
      await expect(detalle.getByRole('status')).toHaveText('$300.00 sale hoy de la caja en efectivo · $900.00 vuelve a la tarjeta (2 cobros en línea; el sistema la pide a Openpay en los siguientes minutos).')
      await expect(detalle.getByRole('button', { name: /^Aprobar y reembolsar \$1,200\.00/ })).toBeVisible()
      await sinDesborde(page)
      await sinViolacionesGraves(page)
      await captura(page, `01-aprobar-partido-${ancho}`)

      // Frame 02: el ticket 1290 se pagó por transferencia → Transferencia; el cobro 1360 está retenido por contracargo.
      await page.getByRole('option', { name: /Suspensión del TAG 10000002/ }).click()
      await expect(detalle.getByRole('heading', { name: 'Suspensión del TAG 10000002' })).toBeVisible()
      await expect(detalle.getByLabel('Desglose por ticket')).toContainText('Retenido: se resuelve fuera')
      await expect(detalle).toContainText('A la tarjeta (Openpay) · $300.00 retenido')
      await expect(detalle.getByRole('radio', { name: 'Transferencia' })).toHaveAttribute('aria-checked', 'true')
      await expect(detalle.getByText('Se pagó en la caja por transferencia o con tarjeta de terminal.', { exact: false })).toBeVisible()
      const retenido = detalle.getByRole('textbox', { name: 'Monto a la tarjeta', exact: true })
      await expect(retenido).toHaveAttribute('aria-disabled', 'true')
      await expect(retenido).toHaveAttribute('readonly', '')
      await expect(retenido).toHaveValue('$0.00')
      await expect(retenido).toHaveAccessibleDescription(/está retenido/)
      await retenido.focus()
      await expect(retenido).toBeFocused()
      const aviso = detalle.getByRole('note').filter({ hasText: 'está retenido' })
      await expect(aviso).toContainText('El cobro en línea del ticket 1360 ($300.00) está retenido')
      await expect(aviso).toContainText('Tiene un contracargo del banco, así que el sistema no lo devuelve. Se resuelve fuera del sistema: revísalo en Pagos en línea. No lo devuelvas en efectivo.')
      await expect(detalle.getByRole('status')).toHaveText('$900.00 se devuelve por transferencia. A la tarjeta: $0.00 (retenido, se resuelve fuera).')
      await sinDesborde(page)
      await sinViolacionesGraves(page)
      await captura(page, `02-aprobar-retenido-${ancho}`)
    })
  }

  test('aprobar manda las dos partes; con mezcla de métodos hay que elegir; «Sin reembolso» manda las dos en 0; 422 REEMBOLSO_EXCEDE relee la bandeja', async ({ page }) => {
    test.setTimeout(90_000)
    const api = new ApiFalsa()
    bandeja(api)
    // 10000003: efectivo y tarjeta de terminal en la caja → ningún método marcado.
    api.sugeridos.tm3 = sugerido([
      renglon('t1201', 1201, '2026-09-01T16:00:00.000Z', 'efectivo', '2027-01', '2027-01', 1),
      renglon('t1202', 1202, '2026-10-01T16:00:00.000Z', 'tarjeta', '2027-02', '2027-02', 1),
      renglon('t1203', null, '2026-11-01T16:00:00.000Z', 'en_linea', '2027-03', '2027-03', 1),
    ])
    api.suspensiones.push(solicitud('ss-3', 'tm3', '10000003', 'Se va de la privada.'))
    await api.instalar(page)
    await entrar(page, api, 'super.norte')
    await page.goto('/solicitudes')
    const detalle = page.getByRole('region', { name: 'Detalle de la solicitud' })

    // Mezcla: ningún chip marcado, la ayuda pide elegir y aprobar no sale hasta elegir.
    await page.getByRole('option', { name: /Suspensión del TAG 10000003/ }).click()
    await expect(detalle.getByRole('radio', { name: 'Efectivo' })).toHaveAttribute('aria-checked', 'false')
    await expect(detalle.getByRole('radio', { name: 'Transferencia' })).toHaveAttribute('aria-checked', 'false')
    await expect(detalle.getByText('Elige cómo se devuelve: se pagó en la caja de varias formas.')).toBeVisible()
    await expect(detalle.getByRole('status')).toHaveText('$600.00 se devuelve desde la caja · $300.00 vuelve a la tarjeta (1 cobro en línea; el sistema la pide a Openpay en los siguientes minutos).')
    await detalle.getByRole('button', { name: /^Aprobar y reembolsar \$900\.00/ }).click()
    await expect(detalle.getByText('Elige cómo se devuelve: efectivo o transferencia.')).toBeVisible()
    await captura(page, '01b-aprobar-mezcla-1366')
    expect(api.aprobacionesSuspension).toEqual([])
    await detalle.getByRole('radio', { name: 'Transferencia' }).click()
    await detalle.getByRole('textbox', { name: 'Monto a la tarjeta (hasta $300.00)' }).fill('100')
    await detalle.getByRole('button', { name: /^Aprobar y reembolsar \$700\.00/ }).click()
    await expect(page.getByText('Suspensión aprobada · reembolso $600.00 en transferencia y $100.00 a la tarjeta.')).toBeVisible()
    expect(api.aprobacionesSuspension.at(-1)).toEqual({ id: 'ss-3', cuerpo: { reembolso: { montoCentavos: 60000, metodo: 'transferencia', sugeridoCentavos: 90000, enLineaCentavos: 10000 } } })

    // «Sin reembolso» en el frame 01: las dos partes en 0, sin método.
    await page.getByRole('option', { name: /Suspensión del TAG 10000001/ }).click()
    await detalle.getByRole('radio', { name: 'Sin reembolso' }).check()
    await detalle.getByRole('button', { name: /^Aprobar sin reembolso/ }).click()
    await expect(page.getByText('Suspensión aprobada sin reembolso.')).toBeVisible()
    expect(api.aprobacionesSuspension.at(-1)).toEqual({ id: 'ss-1', cuerpo: { reembolso: { montoCentavos: 0, sugeridoCentavos: 120000, enLineaCentavos: 0 } } })

    // 422 REEMBOLSO_EXCEDE (el reparto entre caja y tarjeta cambió con el mismo total): se dice el mensaje de la API y la bandeja se relee.
    await page.getByRole('option', { name: /Suspensión del TAG 10000002/ }).click()
    const t = api.sugeridos.tm2!
    api.sugeridos.tm2 = { ...t, cajaCentavos: t.cajaCentavos - 100, enLineaCentavos: 100 }
    await detalle.getByRole('textbox', { name: 'Monto en caja (hasta $900.00)' }).fill('900')
    await detalle.getByRole('button', { name: /^Aprobar y reembolsar \$900\.00/ }).click()
    await expect(detalle.getByRole('alert')).toHaveText('El reembolso no puede pasar del sugerido.')
    await expect(detalle.getByRole('textbox', { name: 'Monto en caja (hasta $899.00)' })).toBeVisible()
  })

  for (const ancho of [1366, 360]) {
    test(`Mis solicitudes a ${ancho}: lo que salió de la caja y cada devolución con su estado; folio nulo «—»`, async ({ page }) => {
      await page.setViewportSize({ width: ancho, height: ancho === 360 ? 740 : 768 })
      const api = new ApiFalsa()
      api.solicitudesPendientes = 0
      api.hoyPrivada = '2026-12-20'
      const dev = (id: string, ticketFolio: number | null, montoCentavos: number, estado: 'pendiente' | 'hecha' | 'retenida', extra: object = {}) => ({
        id, pagoId: `p-${id}`, ticketId: `t-${id}`, ticketFolio, montoCentavos, sugeridoCentavos: montoCentavos, estado, motivo: null, en: '2026-12-20T22:10:00.000Z', hechaEn: null, ...extra,
      })
      api.suspensiones.push(
        solicitud('ss-1', 'tm1', '10000001', 'Se mudó a otra ciudad', {
          estado: 'aprobada', resueltaPor: supervisor,
          reembolso: { id: 're-1', montoCentavos: 30000, sugeridoCentavos: 120000, metodo: 'efectivo', ticketIds: ['t1301'], desde: '2027-01', hasta: '2027-01', meses: 1, en: '2026-12-20T22:10:00.000Z' },
          devolucionesEnLinea: [dev('d1', 1342, 60000, 'hecha', { hechaEn: '2026-12-20T22:25:00.000Z' }), dev('d2', 1351, 30000, 'pendiente')],
        }),
        solicitud('ss-2', 'tm2', '10000002', 'Ya no vive en la privada', {
          estado: 'aprobada', resueltaPor: supervisor, devolucionesEnLinea: [dev('d3', null, 30000, 'retenida', { motivo: 'CONTRACARGO' })],
        }),
      )
      await api.instalar(page)
      await entrar(page, api, 'caja.norte')
      await page.goto('/solicitudes')
      const lista = page.getByRole('list', { name: 'Mis solicitudes' })
      const primero = lista.getByRole('region', { name: 'Reembolso aprobado' }).first()
      await expect(primero).toContainText('$1,200.00')
      await expect(primero).toContainText('Efectivo · 20 dic 2026, 16:10')
      await expect(primero).toContainText('Salió de la caja')
      await expect(primero).toContainText('Ticket 1342 · cobro en línea')
      await expect(primero).toContainText('Devuelta')
      await expect(primero).toContainText('Pendiente')
      await expect(primero).toContainText('El sistema la pide a Openpay; se reintenta sola.')
      const segundo = lista.getByRole('region', { name: 'Reembolso aprobado' }).nth(1)
      await expect(segundo).toContainText('Ticket — · cobro en línea')
      await expect(segundo).toContainText('Retenida')
      await expect(segundo).toContainText('El banco abrió un contracargo de este cobro, así que no se devolvió por el sistema.')
      await expect(segundo).not.toContainText('En caja')
      await sinDesborde(page)
      await sinViolacionesGraves(page)
      await captura(page, `04-solicitud-aprobada-${ancho}`)
    })

    test(`Pagos en línea a ${ancho}: devoluciones de cada pago y sus alertas`, async ({ page }) => {
      await page.setViewportSize({ width: ancho, height: ancho === 360 ? 740 : 768 })
      const api = new ApiFalsa()
      api.solicitudesPendientes = 0
      api.hoyPrivada = '2026-12-20'
      const alerta = (id: string, pagoId: string, tipo: PagoFalso['alertas'][number]['tipo'], variante: string | null, detalle: Record<string, unknown>, creadaEn = '2026-12-19T16:00:00.000Z'): PagoFalso['alertas'][number] =>
        ({ id, pagoId, privadaId: PRIVADA, tipo, variante, detalle, creadaEn, resolucion: null })
      const dev = (id: string, montoCentavos: number, estado: 'pendiente' | 'hecha' | 'retenida', extra: object = {}): PagoFalso['devoluciones'][number] =>
        ({ forma: 'openpay', claveRastreo: null, id, solicitudId: 'ss-1', ticketId: 'k', ticketFolio: 1338, montoCentavos, estado, motivo: null, intentos: 0, error: null, creadaEn: '2026-12-19T16:00:00.000Z', hechaEn: null, ...extra })
      const pago = (id: string, titularNombre: string, creadoEn: string, totalCentavos: number, folio: number, devoluciones: PagoFalso['devoluciones'], alertas: PagoFalso['alertas']): PagoFalso => ({
        medio: 'tarjeta', referencia: null, cargoServicioCentavos: 0, expiraEn: creadoEn, recibidoCentavos: null, aDevolverCentavos: null, titularCelular: null, claveRastreo: null,
        id, privadaId: PRIVADA, privadaNombre: 'Demo Norte', titularId: 'maria', titularNombre, unidadClave: null, estado: 'aplicado', estadoDesde: creadoEn, totalCentavos, periodo: '2026-12',
        cargoId: `tr${id}x8kz1m`, motivo: null, ticket: { id: `k${id}`, folio, estado: 'vigente' }, reembolso: { intentos: 0, error: null, reembolsadoEn: null }, creadoEn, actualizadoEn: creadoEn,
        alertas, devoluciones,
      })
      api.pagosEnLinea = [
        pago('1', 'Jorge Muestra', '2026-11-19T01:02:00.000Z', 90000, 1338, [dev('d1', 60000, 'pendiente', { intentos: 3, error: 'OPENPAY_4001' })],
          [alerta('a1', '1', 'REEMBOLSO_FALLIDO', 'd1', { devolucionId: 'd1', intentos: 3, error: 'OPENPAY_4001', montoCentavos: 60000 })]),
        pago('2', 'Patricia Ejemplo', '2026-10-02T17:40:00.000Z', 60000, 1288,
          [dev('d2', 30000, 'hecha', { hechaEn: '2026-11-02T18:00:00.000Z' }), dev('d3', 30000, 'retenida', { motivo: 'REEMBOLSO_FALLIDO', intentos: 1 })],
          [alerta('a2', '2', 'REEMBOLSO_FALLIDO', 'd3', { devolucionId: 'd3', montoCentavos: 30000 })]),
        pago('3', 'Óscar Muestra', '2026-12-16T02:05:00.000Z', 90000, 1322, [dev('d4', 30000, 'retenida', { motivo: 'CONTRACARGO' })],
          [alerta('a3', '3', 'CONTRACARGO', 'chargeback_pending', { devolucionId: 'd4' }, '2026-12-17T18:00:00.000Z')]),
        pago('4', 'Lucía Ejemplo', '2026-12-10T15:15:00.000Z', 120000, 1349, [dev('d5', 30000, 'pendiente', { creadaEn: '2026-12-17T18:00:00.000Z' })],
          [alerta('a4', '4', 'SIN_CONCILIAR', 'devolucion:d5', { devolucionId: 'd5', montoCentavos: 30000 })]),
      ]
      await api.instalar(page)
      await entrar(page, api, 'super.norte')
      await page.goto('/pagos-en-linea')
      const principal = page.getByRole('main')
      await expect(principal.getByText('Devolución fallida', { exact: true })).toBeVisible()
      await expect(principal.getByText('Devolución retenida', { exact: true })).toBeVisible()
      await expect(principal.getByText('Devolución sin conciliar', { exact: true })).toBeVisible()
      await expect(principal.getByText('Contracargo', { exact: true })).toBeVisible()
      await expect(principal).toContainText('3 intentos de devolver $600.00 por la suspensión: Openpay sin saldo suficiente (4001).')
      await expect(principal).toContainText('La devolución por suspensión de $300.00 quedó retenida: el sistema no la manda mientras haya contracargo.')
      const devs = principal.getByRole('list', { name: 'Devoluciones por suspensión del pago de Patricia Ejemplo' })
      await expect(devs).toContainText('Devuelta')
      await expect(devs).toContainText('2 nov')
      await expect(devs).toContainText('2.ª parcial')
      await expect(principal.getByRole('list', { name: 'Devoluciones por suspensión del pago de Lucía Ejemplo' })).toContainText('desde 17 dic')
      await sinDesborde(page)
      await sinViolacionesGraves(page)
      await captura(page, `06-pagos-devoluciones-${ancho}`)
    })

    test(`reporte de cierre a ${ancho}: «En línea» en − Reembolsos en los tres periodos`, async ({ page }) => {
      await page.setViewportSize({ width: ancho, height: ancho === 360 ? 740 : 768 })
      const api = new ApiFalsa()
      api.solicitudesPendientes = 0
      api.hoyPrivada = '2026-12-14'
      type Tabla = { granTotal: number } & Record<string, unknown>
      const r = reporteF1() as unknown as { resultados: Record<string, Tabla> } & Record<string, unknown>
      const fila = (ef: number, tr: number, el: number) => ({
        totalCentavos: -(ef + tr + el), porMetodo: [{ metodo: 'efectivo', centavos: -ef }, { metodo: 'transferencia', centavos: -tr }, { metodo: 'en_linea', centavos: -el }],
      })
      const filas: Record<string, ReturnType<typeof fila>> = { dia: fila(30000, 0, 60000), mtd: fila(150000, 90000, 150000), ytd: fila(150000, 90000, 150000) }
      for (const p of ['dia', 'mtd', 'ytd']) r.resultados[p] = { ...r.resultados[p], reembolsos: filas[p], granTotal: r.resultados[p]!.granTotal + filas[p]!.totalCentavos }
      r.reembolsosDelDia = [{
        id: 're1', en: '2026-12-14T22:10:00.000Z', hora: '16:10', concepto: 'Suspensión del TAG 10000001', titularNombre: 'María Ejemplo',
        autorizoPor: supervisor, metodo: 'efectivo', montoCentavos: 30000, ticketFolios: [1301],
      }]
      api.reporteCierre = r
      await api.instalar(page)
      await entrar(page, api, 'super.norte')
      await page.goto('/corte/reporte?fecha=2026-12-14')
      const res = page.getByRole('table', { name: 'Resultados: ingresos, gastos y neto' })
      const reembolsos = res.getByRole('row').filter({ has: page.getByRole('rowheader', { name: '− Reembolsos' }) })
      await expect(reembolsos).toBeVisible()
      const celdas = await reembolsos.getByRole('cell').allTextContents()
      expect(celdas[2]).toBe('−$900.00Efectivo −$300.00Transferencia $0.00En línea −$600.00')
      expect(celdas[5]).toContain('En línea −$1,500.00')
      expect(celdas[8]).toContain('En línea −$1,500.00')
      await expect(page.getByText(/«En línea» en reembolsos son las devoluciones a la tarjeta por Openpay/)).toBeVisible()
      // Seguimiento de la T-0 019: a 1366 la tabla cabe entera (YTD con su Neto), sin desplazarse; a 360 se desplaza.
      const region = page.getByRole('region', { name: 'Resultados, desplazable' })
      const sobra = await region.evaluate((e) => e.scrollWidth - e.clientWidth)
      if (ancho === 1366) expect(sobra).toBeLessThanOrEqual(0)
      else expect(sobra).toBeGreaterThan(0)
      // Frame 08: la nota de «Reembolsos del día», con el enlace para el supervisor.
      await expect(page.getByRole('region', { name: /^Reembolsos del día/ }).getByRole('link', { name: 'Pagos en línea' })).toBeVisible()
      await sinDesborde(page)
      await sinViolacionesGraves(page)
      await captura(page, `08-reporte-en-linea-${ancho}`)
    })
  }
})
