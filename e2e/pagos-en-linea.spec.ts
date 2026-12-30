import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { ApiFalsa, CONTRASENA, PERSONAS, type PagoFalso } from './api-falsa'
import { reporteF1 } from './reporte-f1'

// Spec 020 F2, T-7 (AC-25; diseño 020-f2, frames 09 a 12): el pago en línea en el panel. Tickets «En línea» sin cajero, el reporte de
// cierre con su fila, la nota del cierre y la sección «Pagos en línea» (supervisor y administrador) con el contrato de keyloop-api #95.
// Escenario ficticio de Demo Norte. Con CAPTURAS_020_T7=<carpeta> guarda las capturas.

const HOY = '2026-12-14'

const alerta = (id: string, pagoId: string, tipo: PagoFalso['alertas'][number]['tipo'], detalle: Record<string, unknown> = {}): PagoFalso['alertas'][number] => ({
  id, pagoId, privadaId: '11111111-1111-4111-8111-111111111111', tipo, variante: null, detalle, creadaEn: '2026-12-18T16:00:00.000Z', resolucion: null,
})
const pago = (id: string, titularNombre: string, creadoEn: string, totalCentavos: number, extra: Partial<PagoFalso>): PagoFalso => ({
  medio: 'tarjeta', referencia: null, cargoServicioCentavos: 0, expiraEn: creadoEn, recibidoCentavos: null, aDevolverCentavos: null, titularCelular: null, claveRastreo: null,
  id, privadaId: '11111111-1111-4111-8111-111111111111', privadaNombre: 'Demo Norte', titularId: 'maria', titularNombre, unidadClave: null, estado: 'aplicado',
  estadoDesde: creadoEn, totalCentavos, periodo: '2026-12', cargoId: 'tr_ficticio', motivo: null, ticket: null,
  reembolso: { intentos: 0, error: null, reembolsadoEn: null }, creadoEn, actualizadoEn: creadoEn, alertas: [], devoluciones: [], ...extra,
})
/** Frame 12: 3 pagos con alerta (reembolso fallido, contracargo, reembolsado fuera) y 2 sin alerta. */
const pagosDelFrame = (): PagoFalso[] => [
  pago('p1', 'Jorge Muestra', '2026-12-19T00:30:00.000Z', 60000, {
    estado: 'por_reembolsar', motivo: 'PAGO_YA_NO_APLICA:MES_YA_PAGADO', cargoId: null, reembolso: { intentos: 3, error: 'OPENPAY_4001', reembolsadoEn: null },
    alertas: [alerta('a1', 'p1', 'REEMBOLSO_FALLIDO', { intentos: 3, error: 'OPENPAY_4001' })],
  }),
  pago('p2', 'Mariana Ejemplo', '2026-12-17T16:12:00.000Z', 30000, { ticket: { id: 't1', folio: 1340, estado: 'vigente' }, alertas: [alerta('a2', 'p2', 'CONTRACARGO')] }),
  pago('p3', 'Óscar Muestra', '2026-12-16T02:05:00.000Z', 90000, { ticket: { id: 't0', folio: 1322, estado: 'vigente' }, alertas: [alerta('a3', 'p3', 'REEMBOLSADO_FUERA')] }),
  pago('p4', 'María Ejemplo', '2026-12-15T18:00:00.000Z', 120000, { ticket: { id: 'tl', folio: 1351, estado: 'vigente' } }),
  pago('p5', 'Lucía Ejemplo', '2026-12-15T17:00:00.000Z', 60000, { estado: 'rechazado', motivo: 'PASARELA:3001 tarjeta declinada' }),
]

async function entrar(page: Page, usuario: string, preparar?: (api: ApiFalsa) => void) {
  const api = new ApiFalsa()
  api.hoyPrivada = HOY
  api.solicitudesPendientes = 0
  api.pagosEnLinea = pagosDelFrame()
  preparar?.(api)
  await api.instalar(page)
  await page.goto('/entrar')
  await page.getByLabel('Usuario').fill(usuario)
  await page.getByLabel('Contraseña').fill(CONTRASENA)
  await page.getByRole('button', { name: /^Entrar/ }).click()
  if (usuario === 'admin.demo') await page.getByRole('button', { name: 'Entrar a Demo Norte' }).click()
  await expect(page).toHaveURL('/')
  return api
}

/** `sinMenu`: a 360 el botón «Abrir menú» ya falla `label-content-name-mismatch` en cualquier pantalla (previo; ver cierre.spec). */
async function sinViolacionesGraves(page: Page, { sinMenu = false } = {}) {
  await page.waitForLoadState('networkidle')
  await page.waitForTimeout(450)
  const axe = new AxeBuilder({ page })
  const r = await (sinMenu ? axe.exclude('button[aria-controls="cajon-principal"]') : axe).analyze()
  expect(r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'), JSON.stringify(r.violations.map((v) => v.id))).toEqual([])
}

async function captura(page: Page, nombre: string) {
  const carpeta = process.env.CAPTURAS_020_T7
  if (carpeta) await page.screenshot({ path: `${carpeta}/${nombre}.png` })
}

const riel = (page: Page) => page.getByRole('navigation', { name: 'Principal' })
const tabla = (page: Page) => page.getByRole('table', { name: 'Pagos en línea' })
const filas = (page: Page) => tabla(page).getByRole('row')

test.describe('Spec 020 F2, T-7: tickets «En línea»', () => {
  test('AC-25: la lista distingue «En línea» (sin cajero) de «Tarjeta» de la caja (frame 09)', async ({ page }) => {
    await entrar(page, 'super.norte', (api) => { api.ticketEnLinea = true })
    await page.goto('/reportes/tickets')
    const t = page.getByRole('table', { name: 'Tickets' })
    await expect(t.getByRole('columnheader', { name: 'Cobró' })).toBeVisible()
    const enLinea = t.getByRole('row').filter({ hasText: '102' })
    const tarjeta = t.getByRole('row').filter({ hasText: '103' })
    // Cobró: la marca «En línea» (no hay cajero); Método: «En línea». La de la caja: el cajero y «Tarjeta».
    await expect(enLinea.getByRole('cell').nth(3)).toHaveText('En línea')
    await expect(enLinea.getByRole('cell').nth(4)).toHaveText('En línea')
    await expect(tarjeta.getByRole('cell').nth(3)).toHaveText('caja.norte')
    await expect(tarjeta.getByRole('cell').nth(4)).toHaveText('Tarjeta')
    await captura(page, '09-tickets-lista')
    await sinViolacionesGraves(page)
  })

  test('AC-25: el detalle dice «sin cajero», la pasarela y cómo se devuelve al anular (frame 10)', async ({ page }) => {
    await entrar(page, 'super.norte')
    await page.goto('/ticket/tl')
    await expect(page.getByRole('heading', { level: 1, name: 'Folio 102' })).toBeVisible()
    const autor = page.getByRole('definition').filter({ hasText: 'sin cajero' })
    await expect(autor).toHaveText('En línea · sin cajero (lo aplicó el sistema al confirmarse el pago)')
    await expect(page.getByText('Openpay', { exact: true })).toBeVisible()
    await expect(page.getByText('En línea · sin factura')).toBeVisible()
    await expect(page.getByRole('note').filter({ hasText: 'Si se anula, se devuelve lo que pagó en línea.' })).toContainText('Si pagó por SPEI, la oficina le hace una transferencia y registra la clave de rastreo. Si pagó con tarjeta, el sistema pide la devolución a Openpay')
    await expect(page.getByRole('link', { name: 'Ver los pagos en línea ›' })).toBeVisible()
    await captura(page, '10-ticket-detalle')
    await sinViolacionesGraves(page)
    // Discriminante: un ticket de la caja no dice «sin cajero» ni lleva el aviso.
    await page.goto('/ticket/t0')
    await expect(page.getByRole('heading', { level: 1, name: 'Folio 100' })).toBeVisible()
    await expect(page.getByText('Efectivo · sin factura')).toBeVisible()
    await expect(page.getByText('sin cajero')).toHaveCount(0)
    await expect(page.getByText('Si se anula, se devuelve lo que pagó en línea.')).toHaveCount(0)
  })

  test('el cajero ve el ticket en línea pero no el enlace a «Pagos en línea»', async ({ page }) => {
    await entrar(page, 'caja.norte')
    await page.goto('/ticket/tl')
    await expect(page.getByText('Openpay', { exact: true })).toBeVisible()
    await expect(page.getByRole('link', { name: 'Ver los pagos en línea ›' })).toHaveCount(0)
  })
})

test.describe('Spec 020 F2, T-7: corte y reporte', () => {
  test('reporte de cierre: fila «En línea» con su marca, columna en la recaudación y la nota (frame 11)', async ({ page }) => {
    await entrar(page, 'super.norte', (api) => {
      const r = reporteF1()
      const EN = { dia: 150000, mtd: 480000, ytd: 480000 } as const
      r.metodos = [...r.metodos, 'en_linea']
      for (const p of ['dia', 'mtd', 'ytd'] as const) {
        const t = r.resultados[p]
        t.filas.push({ etiqueta: 'en_linea', valores: [EN[p], 0], total: EN[p] })
        t.totalesColumna[0] = (t.totalesColumna[0] ?? 0) + EN[p]
        t.granTotal += EN[p]
      }
      const dia14 = r.recaudacionDiaria.dias.find((d) => d.dia === 14)!
      dia14.enLineaCentavos = EN.dia
      dia14.totalCentavos += EN.dia
      r.recaudacionDiaria.total.enLineaCentavos = EN.mtd
      r.recaudacionDiaria.total.totalCentavos += EN.mtd
      api.reporteCierre = r
    })
    await page.goto(`/corte/reporte?fecha=${HOY}`)
    const resultados = page.getByRole('table', { name: 'Resultados: ingresos, gastos y neto' })
    const fila = resultados.getByRole('row').filter({ has: page.getByRole('rowheader', { name: 'En línea' }) })
    await expect(fila.getByRole('cell')).toHaveText(['$1,500.00', '—', '$1,500.00', '$4,800.00', '—', '$4,800.00', '$4,800.00', '—', '$4,800.00'])
    await expect(page.getByText('«En línea» (pago desde el portal del residente) sale solo si hubo pagos en línea en el año y no entra al efectivo esperado en caja.')).toBeVisible()
    const recaudacion = page.getByRole('table', { name: /^Recaudación diaria MTD/ })
    await expect(recaudacion.getByRole('columnheader', { name: 'En línea' })).toBeVisible()
    await expect(recaudacion.getByRole('row').filter({ hasText: 'Total MTD' }).getByRole('cell').nth(4)).toHaveText('$4,800.00')
    await captura(page, '11-reporte-cierre')
    await sinViolacionesGraves(page)
  })

  test('sin pagos en línea, el reporte queda como antes (sin fila ni columna ni nota)', async ({ page }) => {
    await entrar(page, 'super.norte')
    await page.goto(`/corte/reporte?fecha=${HOY}`)
    await expect(page.getByRole('table', { name: 'Resultados: ingresos, gastos y neto' })).toBeVisible()
    await expect(page.getByRole('rowheader', { name: 'En línea' })).toHaveCount(0)
    await expect(page.getByRole('columnheader', { name: 'En línea' })).toHaveCount(0)
    await expect(page.getByText(/«En línea»/)).toHaveCount(0)
  })

  test('cierre: un pago en línea después del cierre no pide ajuste de saldo (frame 11)', async ({ page }) => {
    const quien = { id: PERSONAS['super.norte']!.id, nombre: 'super.norte' }
    await entrar(page, 'super.norte', (api) => {
      api.cobrosEfectivo = { [HOY]: { centavos: 0, tickets: 0 } }
      api.cierres = [{
        id: `c-${HOY}`, fecha: HOY, saldoInicial: { centavos: 421530, origen: 'arrastre', desdeCierre: '2026-12-13', diasSinCerrar: [] }, efectivoCobradoCentavos: 0,
        gastosEfectivoCentavos: 0, ticketsEfectivo: 0, gastosRegistrados: 0, gastosCancelados: 0, contadoCentavos: 421530, retiroBancoCentavos: 0, ajusteSaldoCentavos: 0,
        observaciones: null, cerradoPor: quien, cerradoEn: '2026-12-15T03:05:00.000Z', ajuste: null,
      }]
      api.movimientos[HOY] = [{ tipo: 'ticket_cobrado', folio: 1352, metodo: 'en_linea', montoCentavos: 30000, en: '2026-12-15T04:14:00.000Z', hora: '22:14', efectoCentavos: 0 }]
    })
    await page.goto('/corte')
    const nota = page.getByRole('note', { name: 'Movimientos después del cierre' })
    await expect(nota).toContainText('Ticket 1352 cobrado después del cierre · en línea · 22:14')
    await expect(nota).toContainText('El cierre no cambia. Un pago en línea no toca el efectivo, así que no hace falta ajustar el saldo.')
    await expect(nota).not.toContainText('pide un ajuste de saldo')
    await captura(page, '11-cierre-movimiento-en-linea')
  })
})

test.describe('Spec 020 F2, T-7: «Pagos en línea»', () => {
  test('supervisor: riel con 3 alertas, «Con alerta» por omisión con qué hacer, sin scroll a 1366×768 y axe (frame 12)', async ({ page }) => {
    const api = await entrar(page, 'super.norte')
    const entrada = riel(page).getByRole('link', { name: /^Pagos en línea/ })
    // Entre «Corte de caja» y «Carga al panel», con el número de alertas abiertas.
    await expect(riel(page).getByRole('listitem')).toHaveText(['Inicio', /^Caja/, /^Solicitudes/, /^Corte de caja/, 'Pagos en línea3 alertas abiertas', 'Carga al panel', 'Inventario', 'Reportes'])
    await entrada.click()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Pagos en línea · Demo Norte')
    await expect(page.getByRole('button', { name: 'Con alerta' })).toHaveAttribute('aria-pressed', 'true')
    expect(api.consultasPagos.at(-1)).toEqual({ conAlerta: 'true', privadaId: '11111111-1111-4111-8111-111111111111', pagina: '1', tamano: '50' })
    await expect(filas(page)).toHaveCount(4)
    const jorge = filas(page).filter({ hasText: 'Jorge Muestra' })
    await expect(jorge).toContainText('Reembolso pendiente')
    await expect(jorge).toContainText('Ya no aplicaba: ya había otro pago de esos meses.')
    await expect(jorge).toContainText('Reembolso fallido')
    await expect(jorge).toContainText('3 intentos: Openpay sin saldo suficiente (4001). Se reintenta solo, cada vez más espaciado (hasta cada 4 horas); si sigue, revisa el saldo en Openpay.')
    // R4: el cargo de Openpay en la fila, o «Sin cargo».
    await expect(jorge).toContainText('Sin cargo')
    await expect(filas(page).filter({ hasText: 'Mariana Ejemplo' })).toContainText('Cargo tr_ficticio')
    await expect(filas(page).filter({ hasText: 'Mariana Ejemplo' })).toContainText('Manda la evidencia a Openpay')
    await expect(filas(page).filter({ hasText: 'Óscar Muestra' })).toContainText('Alguien lo devolvió desde Openpay; el ticket 1322 sigue vigente. Revisa si hay que anularlo.')
    await expect(page.getByText('Última conciliación con Openpay: 18 dic 2026, 09:00.')).toBeVisible()
    await expect(page.getByText('3 pagos con alerta abierta')).toBeInViewport()
    // El supervisor no tiene el interruptor (solo el administrador).
    await expect(page.getByRole('switch')).toHaveCount(0)
    // Nunca datos de la tarjeta.
    await expect(page.locator('main')).not.toContainText(/\*{4}|\b4111\b|tarjeta terminada/)
    await captura(page, '12-pagos-en-linea')
    await sinViolacionesGraves(page)
  })

  test('filtros: «Aplicados» pide solo ese estado; «Todos», sin filtro; las fechas van a la consulta', async ({ page }) => {
    const api = await entrar(page, 'super.norte')
    await page.goto('/pagos-en-linea')
    await expect(filas(page)).toHaveCount(4)
    await page.getByRole('button', { name: 'Aplicados' }).click()
    await expect(filas(page)).toHaveCount(4)
    expect(api.consultasPagos.at(-1)).toMatchObject({ estado: 'aplicado' })
    expect(api.consultasPagos.at(-1)).not.toHaveProperty('conAlerta')
    await page.getByRole('button', { name: 'Todos' }).click()
    await expect(filas(page)).toHaveCount(6)
    await expect(filas(page).filter({ hasText: 'Lucía Ejemplo' })).toContainText('El banco u Openpay no autorizaron el cargo.')
    await expect(page.locator('main')).not.toContainText('3001')
    await page.getByLabel('Desde').fill('2026-12-01')
    await expect.poll(() => api.consultasPagos.at(-1)?.desde).toBe('2026-12-01')
    expect(api.consultasPagos.at(-1)).not.toHaveProperty('estado')
  })

  test('resolver una alerta con motivo: sale de «Con alerta» y baja el número; 409 se explica', async ({ page }) => {
    const api = await entrar(page, 'super.norte')
    await page.goto('/pagos-en-linea')
    await page.getByRole('button', { name: 'Resolver la alerta Contracargo del pago de Mariana Ejemplo' }).click()
    const dialogo = page.getByRole('dialog', { name: 'Resolver «Contracargo»' })
    await expect(dialogo.getByRole('button', { name: 'Resolver' })).toBeDisabled()
    await dialogo.getByLabel('Qué se hizo (obligatorio)').fill('Se mandó la evidencia a Openpay')
    await captura(page, '12-resolver-alerta')
    await dialogo.getByRole('button', { name: 'Resolver' }).click()
    await expect(dialogo).toHaveCount(0)
    expect(api.resoluciones).toEqual([{ id: 'a2', motivo: 'Se mandó la evidencia a Openpay' }])
    await expect(filas(page)).toHaveCount(3)
    await expect(page.getByText('2 pagos con alerta abierta')).toBeVisible()
    await expect(riel(page).getByRole('link', { name: /^Pagos en línea/ })).toHaveText('Pagos en línea2 alertas abiertas')
    // En «Todos» la resuelta queda en gris con quién y qué se hizo.
    await page.getByRole('button', { name: 'Todos' }).click()
    await expect(filas(page).filter({ hasText: 'Mariana Ejemplo' })).toContainText('Resuelta por super.norte el 18 dic 2026, 11:00: Se mandó la evidencia a Openpay')

    // Otra persona ya la resolvió: la API responde 409 y la pantalla lo dice.
    api.resolverPago = { estado: 409, codigo: 'ALERTA_RESUELTA', mensaje: 'La alerta ya se resolvió.' }
    await page.getByRole('button', { name: 'Resolver la alerta Reembolso fallido del pago de Jorge Muestra' }).click()
    const otro = page.getByRole('dialog', { name: 'Resolver «Reembolso fallido»' })
    await otro.getByLabel('Qué se hizo (obligatorio)').fill('Se recargó el saldo')
    await otro.getByRole('button', { name: 'Resolver' }).click()
    await expect(otro.getByRole('alert')).toHaveText('La alerta ya se resolvió. La lista ya se actualizó.')
  })

  test('R5: a 360 px el frame 12 va en tarjetas, con filtros y «Resolver» de 44 px y sin scroll horizontal', async ({ page }) => {
    await entrar(page, 'super.norte')
    await page.setViewportSize({ width: 360, height: 740 })
    await page.goto('/pagos-en-linea')
    const tarjetas = page.getByRole('list', { name: 'Pagos en línea' }).getByRole('listitem')
    await expect(tarjetas).toHaveCount(3)
    await expect(page.getByRole('table', { name: 'Pagos en línea' })).toHaveCount(0)
    const jorge = tarjetas.filter({ hasText: 'Jorge Muestra' })
    await expect(jorge).toContainText('Sin cargo')
    await expect(jorge).toContainText('Reembolso fallido')
    for (const boton of [page.getByRole('button', { name: 'Con alerta' }), page.getByRole('button', { name: 'Sin completar' }), jorge.getByRole('button', { name: /^Resolver la alerta/ })]) {
      const caja = (await boton.boundingBox())!
      expect(caja.height).toBeGreaterThanOrEqual(44)
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360)
    await captura(page, '12-pagos-en-linea-360')
    // El shell desplaza su propio contenedor: se lleva la segunda tarjeta a la vista para la captura de las tarjetas.
    await tarjetas.filter({ hasText: 'Mariana Ejemplo' }).scrollIntoViewIfNeeded()
    await captura(page, '12-pagos-en-linea-360-tarjetas')
    await sinViolacionesGraves(page, { sinMenu: true })
  })

  test('la conciliación atrasada se avisa con qué hacer', async ({ page }) => {
    await entrar(page, 'super.norte', (api) => { api.barridoPagos = { ultimaCorridaEn: '2026-12-18T15:00:00.000Z', atrasado: true, umbralMin: 45 } })
    await page.goto('/pagos-en-linea')
    const aviso = page.getByRole('alert').filter({ hasText: 'La conciliación no corre desde 18 dic 2026, 09:00.' })
    await expect(aviso).toContainText('Avisa a soporte técnico.')
    await captura(page, '12-conciliacion-atrasada')
  })

  test('administrador: apaga el Pagar de la privada activa con motivo', async ({ page }) => {
    const api = await entrar(page, 'admin.demo', (a) => { a.pagarDisponible = false })
    await page.goto('/pagos-en-linea')
    const interruptor = page.getByRole('switch', { name: 'Pago en línea en el portal' })
    await expect(interruptor).toBeChecked()
    await expect(page.getByText('Encendido en Demo Norte: los residentes ven «Pagar» en su portal.')).toBeVisible()
    await expect(page.getByText(/El pago en línea está apagado en el servidor/)).toBeVisible()
    await captura(page, '12-pagos-en-linea-admin')
    await interruptor.click()
    const dialogo = page.getByRole('dialog', { name: 'Apagar el pago en línea en Demo Norte' })
    await dialogo.getByLabel('Motivo (obligatorio)').fill('Pausa del piloto')
    await dialogo.getByRole('button', { name: 'Apagar' }).click()
    await expect(dialogo).toHaveCount(0)
    expect(api.activaciones).toEqual([{ activo: false, motivo: 'Pausa del piloto' }])
    await expect(interruptor).not.toBeChecked()
    await expect(page.getByText('Apagado en Demo Norte: los residentes no ven «Pagar» y pagan en la caja.')).toBeVisible()
    await sinViolacionesGraves(page)
  })

  test('el cajero no ve la sección ni la pide a la API, aunque entre por el enlace', async ({ page }) => {
    const api = await entrar(page, 'caja.norte')
    await expect(riel(page).getByRole('link', { name: /^Pagos en línea/ })).toHaveCount(0)
    await page.goto('/pagos-en-linea')
    await expect(page.getByRole('heading', { name: 'Pagos en línea es de supervisor y administrador' })).toBeVisible()
    expect(api.peticiones.filter((p) => p.includes('/pagos-en-linea'))).toEqual([])
  })
})
