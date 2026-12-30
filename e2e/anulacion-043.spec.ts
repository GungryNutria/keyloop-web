import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { ApiFalsa, CONTRASENA } from './api-falsa'
import { elegirMetodo } from './metodo'
import { reporteNormal } from './reporte-037'
import { quieto } from './quieto'

// Spec 043 y parte B de la 040 (docs/diseno/043): anular con devolución y cobrar de nuevo, con el ejemplo del diseño: el ticket 120 fue de
// $540.00, se devolvieron $40.00 y quedaron $500.00. API simulada y datos ficticios. Con CAPTURAS_043=<carpeta> guarda cada pantalla.

type Detalle = ApiFalsa['detalles'][string]
const MEDIDAS = [[1366, 768], [360, 740]] as const
const PLAZO = '2026-12-31T16:52:00.000Z'
const LUIS = { id: 'u3', nombre: 'super.norte' }
const SOLO_TM1 = [{ tagId: 'tm1', estado: 'MOROSO', desde: '2026-11', meses: 1 }]

/** El 120, anulado: llevaba nueve meses de $60.00 del TAG 10000001. `x` cambia lo que haga falta. */
const ticket120 = (x: object = {}) => ({
  id: 't120', folio: 120, estado: 'anulado', fecha: '2026-11-28T16:00:00.000Z', titular: { id: 'maria', nombre: 'María Ejemplo' }, cajero: { id: 'u9', nombre: 'caja.sur' }, autor: 'usuario',
  metodo: 'efectivo', referencia: null, observaciones: null, anuladoEn: '2026-11-28T18:00:00.000Z', anuladoMotivo: 'Se cobraron meses de menos', anuladoPor: { id: 'u9', nombre: 'caja.sur' }, anuladoAutorizoPor: LUIS,
  renglones: [{ tipo: 'mensual', tagId: 'tm1', numero: '10000001', desdeMes: '2026-11', hastaMes: '2027-07', mesesCubiertos: 9, mesesCobrados: 9, mesesRegalo: 0, cantidadRegalo: 0, vigenteHasta: null, cantidad: 9, precioUnitarioCentavos: 6000, importeCentavos: 54000, sinNumero: false }],
  tags: [{ tagId: 'tm1', numero: '10000001', estadoActual: 'MOROSO', estadoNuevo: 'OK', suspensionActual: null, suspensionNueva: null, pagadoHastaAnterior: '2026-10', pagadoHastaNuevo: '2027-07', reanuda: null }],
  subtotalCentavos: 54000, ajusteCentavos: 0, descuentoCentavos: 0, extrasCentavos: 0, totalSinIvaCentavos: 54000, ivaBp: 0, ivaCentavos: 0, totalCentavos: 54000, descuento: null,
  saldoAFavorCentavos: 0, saldoAplicadoCentavos: 0, porCobrarCentavos: 54000, porDevolverCentavos: 0, saldoVenceEn: null,
  sustituyeA: null, sustituidoPor: null, devolucionSobrante: null, anulacionPendiente: null, tagsReutilizables: [],
  devolucion: { montoCentavos: 4000, metodo: 'efectivo', en: '2026-11-28T18:00:00.000Z', autorizo: LUIS },
  saldoSinDevolver: { centavos: 50000, venceEn: PLAZO, estado: 'disponible' },
  plazoAnular: null, plazoCobrarDeNuevo: { hasta: PLAZO, vencido: false }, ...x,
}) as unknown as Detalle
const VIGENTE = { estado: 'vigente', anuladoEn: null, anuladoMotivo: null, devolucion: null, saldoSinDevolver: null, plazoCobrarDeNuevo: null }

async function entrar(page: Page, usuario: string, preparar?: (api: ApiFalsa) => void) {
  const api = new ApiFalsa()
  api.solicitudesPendientes = 0
  api.precioMes = 6000
  api.deudaDePropuesta = SOLO_TM1
  api.detalles = { t120: ticket120() }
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

/** Sin violaciones graves de axe ni nada fuera de la pantalla, de lado. */
async function revisar(page: Page, nombre: string) {
  await expect.poll(() => page.evaluate(() => Array.from(document.querySelectorAll('.MuiSnackbarContent-root'), (e) => getComputedStyle(e).opacity).every((o) => o === '1'))).toBe(true)
  await quieto(page)
  const r = await new AxeBuilder({ page }).exclude('button[aria-controls="cajon-principal"]').analyze()
  const graves = r.violations.filter((v) => (v.impact === 'serious' || v.impact === 'critical') && !(v.id === 'scrollable-region-focusable' && v.nodes.every((n) => n.target.join() === 'main')))
  expect(graves.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join()).join(' | ')}`), nombre).toEqual([])
  expect(await page.evaluate(() => [document.documentElement, document.querySelector('main')!].map((e) => e.scrollWidth - e.clientWidth)), `${nombre}: desborde`).toEqual([0, 0])
  const carpeta = process.env.CAPTURAS_043
  if (!carpeta) return
  const { width, height } = page.viewportSize()!
  const alto = await page.evaluate(() => { const m = document.querySelector('main')!; return m.scrollHeight - m.clientHeight + window.innerHeight })
  await page.setViewportSize({ width, height: Math.max(height, alto) })
  await page.screenshot({ path: `${carpeta}/${nombre}-${width}.png` })
  await page.setViewportSize({ width, height })
}
const sinFavor = async (page: Page) => expect(await page.locator('main').innerText()).not.toMatch(/a favor/i)
async function cobrarDeNuevo(page: Page) {
  await page.goto('/ticket/t120')
  await page.getByRole('button', { name: 'Cobrar de nuevo' }).click()
  await expect(page).toHaveURL(/\/titular\/maria\/cobrar$/)
}
/** Lo que se cobra o se devuelve: en el talón o, en el celular, en la barra fija. */
const queda = (page: Page, texto: string) => expect(page.getByRole('status', { name: texto })).toBeVisible()
const confirmar = (page: Page) => page.getByRole('button', { name: /^Confirmar/ }).last()
const tag1 = (page: Page) => page.getByRole('group', { name: 'TAG 10000001', exact: true })

for (const [ancho, alto] of MEDIDAS) {
  test.describe(`a ${ancho}`, () => {
    test.use({ viewport: { width: ancho, height: alto }, ...(ancho === 360 ? { hasTouch: true, isMobile: true } : {}) })

    test('01 y 04 · el cajero la solicita con devolución, y queda pendiente', async ({ page }) => {
      const api = await entrar(page, 'caja.norte')
      await page.goto('/ticket/t0')
      await page.getByRole('button', { name: 'Solicitar anulación' }).click()
      const f = page.getByRole('region', { name: 'Solicitar anulación del ticket 100' })
      await expect(f.getByRole('radio', { name: 'Sí' })).toBeFocused()
      await f.getByRole('radio', { name: 'Sí' }).check()
      await f.getByRole('textbox', { name: 'Cuánto se devuelve' }).fill('40')
      await f.getByRole('textbox', { name: 'Motivo (obligatorio)' }).fill('Se cobraron meses de menos')
      await expect(f).toContainText('No se devuelven $20.00. Después ya no se podrán devolver.')
      await expect(f).toContainText('No entregues el dinero hasta que se autorice.')
      await revisar(page, '01-anular-cajero')
      await f.getByRole('button', { name: 'Solicitar anulación' }).click()
      await expect(f).toHaveCount(0)
      expect(api.anulaciones).toEqual([{ id: 't0', cuerpo: { motivo: 'Se cobraron meses de menos', devolucion: { montoCentavos: 4000, metodo: 'efectivo' } } }])
      const pedida = { solicitudId: 's1', solicitadaPor: { id: 'u1', nombre: 'caja.norte' }, motivo: 'Se cobraron meses de menos', devolucion: { montoCentavos: 4000, metodo: 'efectivo' }, en: '2026-11-28T17:00:00.000Z' }
      api.detalles.t0 = ticket120({ id: 't0', ...VIGENTE, anulacionPendiente: pedida })
      await page.goto('/ticket/t0')
      await expect(page.getByRole('main')).toContainText('La pidió caja.norte: devolver $40.00 en efectivo. No se devuelven $500.00.')
      await expect(page.getByRole('button', { name: 'Solicitar anulación' })).toHaveCount(0)
      await sinFavor(page)
      await revisar(page, '04-anulacion-pendiente')
    })

    test('02 y 03 · el administrador anula directo, con y sin devolución', async ({ page }) => {
      const api = await entrar(page, 'admin.demo')
      await page.goto('/ticket/t0')
      await page.getByRole('button', { name: 'Anular ticket' }).click()
      const f = page.getByRole('region', { name: 'Anular el ticket 100' })
      await f.getByRole('radio', { name: 'No' }).check()
      await f.getByRole('textbox', { name: 'Motivo (obligatorio)' }).fill('Titular equivocado')
      await revisar(page, '03-anular-sin-devolver')
      await f.getByRole('radio', { name: 'Sí' }).check()
      await f.getByRole('textbox', { name: 'Cuánto se devuelve' }).fill('40')
      await revisar(page, '02-anular-administrador')
      await f.getByRole('button', { name: 'Anular y devolver $40.00' }).click()
      await expect(page.getByText('Ticket 100 anulado. Entrega $40.00 en efectivo.')).toBeVisible()
      expect(api.anulaciones).toHaveLength(1)
      await sinFavor(page)
    })

    test('05 · quien autoriza corrige el monto', async ({ page }) => {
      const api = await entrar(page, 'super.norte', (a) => {
        a.solicitudesPendientes = 1
        a.devolucionPedida = { montoCentavos: 4000, metodo: 'efectivo' }
        a.regresos = [{ tagId: 'tm1', numero: '10000001', pagadoHasta: '2026-10', efecto: 'regresa_pagado', estadoAdminNuevo: null }]
      })
      await page.goto('/solicitudes')
      const d = page.getByRole('region', { name: 'Detalle de la solicitud' })
      await expect(d.getByRole('textbox', { name: 'Cuánto se devuelve' })).toHaveValue('$40.00')
      await expect(d.getByRole('button', { name: /^Aprobar y devolver \$40\.00/ })).toBeVisible()
      await revisar(page, '05-solicitud')
      await d.getByRole('textbox', { name: 'Cuánto se devuelve' }).fill('60.01')
      await d.getByRole('button', { name: /^Aprobar/ }).click()
      await expect(d.getByText('Escribe un monto de $0.01 a $60.00.')).toBeVisible()
      expect(api.aprobadasCon).toEqual([])
      await d.getByRole('textbox', { name: 'Cuánto se devuelve' }).fill('25')
      await d.getByRole('button', { name: /^Aprobar y devolver \$25\.00/ }).click()
      await expect(page.getByText('Ticket 100 anulado. Ya se pueden entregar $25.00 en efectivo.')).toBeVisible()
      expect(api.aprobadasCon).toEqual([{ devolucion: { montoCentavos: 2500, metodo: 'efectivo' } }])
    })

    test('06 · un TAG con la anulación pendiente no se cobra; los demás sí', async ({ page }) => {
      await entrar(page, 'caja.norte', (a) => {
        a.deudaDePropuesta = [{ tagId: 'tm2', estado: 'SUSPENDER', desde: '2026-09', meses: 3 }]
        a.avisosDePropuesta = [{ tagId: 'tm1', numero: '10000001', motivo: 'ANULACION_PENDIENTE', anulacion: { solicitudId: 's1', ticketId: 't120', folio: 120 } }]
      })
      await page.goto('/titular/maria/cobrar')
      await expect(page.getByRole('note').filter({ hasText: 'El ticket 120 tiene una anulación por autorizar' })).toContainText('El TAG 10000001 no se puede cobrar hasta que se resuelva.')
      await expect(page.getByRole('group', { name: 'TAG 10000002', exact: true })).toBeVisible()
      await sinFavor(page)
      await revisar(page, '06-cobro-anulacion-pendiente')
    })

    test('07, 08 y 21 · el anulado con plazo, vencido, y el que ya no se anula', async ({ page }) => {
      const api = await entrar(page, 'caja.norte')
      await page.goto('/ticket/t120')
      const anulado = page.getByRole('note', { name: 'ANULADO' })
      await expect(anulado).toContainText('Se devolvieron $40.00 en efectivo')
      await expect(anulado).toContainText('Se puede cobrar de nuevo hasta el jue 31 dic, 10:52.')
      await expect(page.getByRole('main')).not.toContainText(/Pagado hasta|Al corriente/)
      await sinFavor(page)
      await revisar(page, '07-anulado-con-saldo')
      api.detalles.t120 = ticket120({ plazoCobrarDeNuevo: { hasta: PLAZO, vencido: true }, saldoSinDevolver: { centavos: 50000, venceEn: PLAZO, estado: 'perdido' } })
      await page.goto('/ticket/t120')
      await expect(page.getByText('Ya no se puede cobrar de nuevo.')).toBeVisible()
      await expect(page.getByRole('button', { name: 'Cobrar de nuevo' })).toHaveCount(0)
      await revisar(page, '08-anulado-saldo-perdido')
      api.detalles.t120 = ticket120({ ...VIGENTE, plazoAnular: { hasta: PLAZO, vencido: true } })
      await page.goto('/ticket/t120')
      await expect(page.getByRole('region', { name: 'Ticket 120' })).toBeVisible()
      await expect(page.getByRole('button', { name: 'Solicitar anulación' })).toHaveCount(0)
      await revisar(page, '21-fuera-de-plazo')
    })

    test('09, 13 y 15 · cuesta más: se cobra la diferencia y los dos tickets quedan ligados', async ({ page }) => {
      const api = await entrar(page, 'caja.norte')
      await cobrarDeNuevo(page)
      // Abre con los nueve meses del anulado; uno más son $600.00.
      await queda(page, 'A cobrar $40.00')
      await tag1(page).getByRole('button', { name: /^Un mes más/ }).click()
      await queda(page, 'A cobrar $100.00')
      await elegirMetodo(page)
      await expect(confirmar(page)).toBeEnabled()
      await revisar(page, '09-cobro-cuesta-mas')
      await confirmar(page).click()
      await expect(page).toHaveURL(/\/ticket\/t1$/)
      expect(api.tickets).toMatchObject([{ sustituyeTicketId: 't120', totalEsperadoCentavos: 60000 }])
      const nuevo = page.getByRole('region', { name: 'Ticket 101' })
      await expect(nuevo).toContainText('ticket 120')
      await expect(nuevo).toContainText('−$500.00')
      await expect(nuevo).toContainText('Pagado en efectivo$100.00')
      await revisar(page, '13-ticket-nuevo-pagado')
      await page.goto('/ticket/t120')
      await expect(page.getByRole('note', { name: 'ANULADO' })).toContainText('Sustituido por el ticket 101')
      await expect(page.getByRole('button', { name: 'Cobrar de nuevo' })).toHaveCount(0)
      await sinFavor(page)
      await revisar(page, '15-anulado-sustituido')
    })

    test('10 · cuesta igual: no se cobra nada', async ({ page }) => {
      await entrar(page, 'caja.norte', (a) => { a.detalles.t120 = ticket120({ devolucion: null, saldoSinDevolver: { centavos: 54000, venceEn: PLAZO, estado: 'disponible' } }) })
      await cobrarDeNuevo(page)
      await queda(page, 'A cobrar $0.00')
      await expect(page.getByText('No se cobra nada: lo cubre el saldo.')).toBeVisible()
      await expect(confirmar(page)).toBeEnabled()
      await revisar(page, '10-cobro-cuesta-igual')
    })

    test('11 y 14 · cuesta menos: el cajero devuelve lo que sobra, una sola vez', async ({ page }) => {
      const api = await entrar(page, 'caja.norte')
      await cobrarDeNuevo(page)
      for (let i = 0; i < 4; i++) await tag1(page).getByRole('button', { name: /^Un mes menos/ }).click()
      await queda(page, 'A devolver $200.00')
      await expect(confirmar(page)).toContainText('Confirmar y devolver')
      await expect(confirmar(page)).toBeEnabled()
      await revisar(page, '11-cobro-cuesta-menos')
      await confirmar(page).dblclick()
      await expect(page).toHaveURL(/\/ticket\/t1$/)
      expect(api.tickets).toHaveLength(1)
      expect(api.tickets).toMatchObject([{ sustituyeTicketId: 't120', devolucionMetodo: 'efectivo', totalEsperadoCentavos: 30000 }])
      await expect(page.getByRole('region', { name: 'Ticket 101' })).toContainText('Devuelto en efectivo$200.00')
      await revisar(page, '14-ticket-nuevo-devuelto')
    })

    test('12 · la reposición del anulado viene puesta y su TAG se puede usar', async ({ page }) => {
      await entrar(page, 'caja.norte', (a) => {
        a.detalles.t120 = ticket120({ tagsReutilizables: [{ tagId: 'r1', numero: '10000888', origen: 'reposicion', vehiculoId: null, repone: { tagId: 'tm1', numero: '10000001' } }] })
      })
      await cobrarDeNuevo(page)
      await expect(tag1(page).getByRole('combobox', { name: /Número del TAG nuevo que repone/ })).toHaveValue('10000888')
      await expect(tag1(page)).toContainText('Es el TAG del ticket 120. Se puede usar.')
      await revisar(page, '12-cobro-reposicion')
    })

    test('12 · el TAG nuevo del anulado viene puesto, con su número, su vehículo y sus meses, y se puede vender', async ({ page }) => {
      const api = await entrar(page, 'caja.norte', (a) => {
        a.deudaDePropuesta = []
        a.avisosDePropuesta = [{ tagId: 'n1', numero: '10000777', motivo: 'CANCELADO' }]
        const [renglon] = ticket120().renglones
        a.detalles.t120 = ticket120({
          renglones: [{ ...renglon, tagId: 'n1', numero: '10000777', mesesCubiertos: 4, mesesCobrados: 4, cantidad: 4, importeCentavos: 24000 }],
          tags: [{ ...ticket120().tags[0], tagId: 'n1', numero: '10000777' }],
          tagsReutilizables: [{ tagId: 'n1', numero: '10000777', origen: 'nuevo', vehiculoId: null, repone: null }],
        })
      })
      await cobrarDeNuevo(page)
      await expect(page.getByRole('combobox', { name: /Número del TAG nuevo/ })).toHaveValue('10000777')
      const m = page.getByRole('main')
      await expect(m).toContainText('Es el TAG del ticket 120. Se puede usar.')
      await expect(m).toContainText('4 meses')
      // Ni «cancelado» ni «ya es de otro»: en este cobro sí se puede.
      await expect(m).not.toContainText(/está cancelado|ya existe|no está marcado/)
      // Cuatro meses de $60.00 y el TAG de $200.00.
      await queda(page, 'A devolver $60.00')
      await revisar(page, '12-cobro-tag-nuevo')
      await confirmar(page).click()
      await expect(page).toHaveURL(/\/ticket\/t1$/)
      expect(api.tickets).toMatchObject([{ sustituyeTicketId: 't120', alta: { tags: [{ numero: '10000777' }] }, renglones: [{ tagIndiceAlta: 0, meses: 4 }] }])
    })

    test('20 · el reporte: el ticket que usó el saldo, el anulado y el dinero que se quedó', async ({ page }) => {
      await entrar(page, 'super.norte', (a) => {
        const r = reporteNormal()
        const [uno, dos, ...resto] = r.ingresosDelDia.tickets
        r.ingresosDelDia.tickets = [{ ...uno!, folio: 120, anulado: true }, { ...dos!, folio: 121, totalCentavos: 10000, ticketCentavos: 60000, saldoAplicadoCentavos: 50000, sustituyeFolio: 120 }, ...resto]
        r.dineroRetenido = [{ folio: 120, cobradoEl: '2026-12-16', cobradoCentavos: 54000, devueltoCentavos: 4000, quedoCentavos: 50000, destino: 'usado', folioNuevo: 121 }]
        a.hoyPrivada = r.fecha
        a.reporteCierre = r as unknown as Record<string, unknown>
      })
      await page.goto('/corte/reporte')
      const m = page.getByRole('main')
      await expect(m).toContainText('de $600.00; $500.00 venían del ticket 120')
      await expect(m).toContainText('· Anulado')
      await expect(page.getByRole('region', { name: 'Dinero que se quedó de tickets anulados', exact: true })).toContainText('Se usaron en el ticket 121')
      await sinFavor(page)
      await revisar(page, '20-reporte')
    })

    test('19 · el corte: la devolución, lo que entró y el dinero que se quedó', async ({ page }) => {
      await entrar(page, 'super.norte', (a) => {
        const dia = a.hoyPrivada
        a.cobrosEfectivo = { [dia]: { centavos: 10000, tickets: 1 } }
        a.reembolsos = [
          { id: 'd1', dia, tipo: 'anulacion', ticketFecha: '2026-11-27', en: `${dia}T16:52:00.000Z`, hora: '10:52', concepto: 'Anulación del ticket 120', titularNombre: 'María Ejemplo', autorizoPor: LUIS, metodo: 'efectivo', montoCentavos: 4000, ticketFolios: [120] },
          { id: 'd2', dia, tipo: 'sobrante', ticketFecha: '2026-11-28', en: `${dia}T18:05:00.000Z`, hora: '12:05', concepto: 'Sobrante del ticket 119, al cobrar el 122', titularNombre: 'María Ejemplo', autorizoPor: { id: 'u1', nombre: 'caja.norte' }, metodo: 'transferencia', montoCentavos: 20000, ticketFolios: [122] },
        ]
        a.ticketsConSaldo = [{ folio: 121, metodo: 'efectivo', entroCentavos: 10000, totalCentavos: 60000, saldoCentavos: 50000, sustituyeFolio: 120 }]
        a.dineroRetenido = [
          { folio: 120, cobradoEl: '2026-11-27', cobradoCentavos: 54000, devueltoCentavos: 4000, quedoCentavos: 50000, destino: 'usado', folioNuevo: 121 },
          { folio: 118, cobradoEl: '2026-11-26', cobradoCentavos: 9000, devueltoCentavos: 0, quedoCentavos: 9000, destino: 'perdido', folioNuevo: null },
        ]
      })
      await page.goto('/corte')
      const m = page.getByRole('main')
      await expect(m).toContainText('1 devolución · ticket 120, cobrado el 27 nov')
      await expect(m).toContainText('el 121 cuenta solo lo que entró: $100.00')
      await expect(m).toContainText('Entregó caja.norte')
      // El monto se ve sin desplazar nada de lado, también en el celular.
      const monto = page.getByRole('region', { name: 'Devoluciones del día (2)' }).getByText('$200.00')
      await monto.scrollIntoViewIfNeeded()
      expect(await monto.evaluate((e) => [e.getBoundingClientRect().right <= innerWidth, e.closest('[tabindex="0"]')?.scrollLeft ?? 0])).toEqual([true, 0])
      const quedo = page.getByRole('region', { name: 'Dinero que se quedó de tickets anulados', exact: true })
      await expect(quedo).toContainText('Se usaron en el ticket 121')
      await expect(quedo).toContainText('nadie los usó')
      await expect(quedo).toContainText('No se suma aquí.')
      await sinFavor(page)
      await revisar(page, '19-corte')
    })

    test('la lista de tickets suma lo que entró', async ({ page }) => {
      const fila = (folio: number, estado: string, totalCentavos: number, entroCentavos: number) => ({
        id: `t${folio}`, folio, estado, fecha: '2026-11-28T16:00:00.000Z', titular: 'María Ejemplo', cajeroId: 'u1', cajeroNombre: 'caja.norte', autor: 'usuario' as const, requiereFactura: false, metodo: 'efectivo', totalCentavos, entroCentavos,
        privada: { id: '11111111-1111-4111-8111-111111111111', nombre: 'Demo Norte' },
      })
      await entrar(page, 'super.norte', (a) => { a.filasDeTickets = [fila(120, 'anulado', 54000, 54000), fila(121, 'vigente', 60000, 10000), fila(119, 'anulado', 9000, 0), fila(117, 'vigente', 9000, 9000)] })
      await page.goto('/reportes/tickets')
      const m = page.getByRole('main')
      await expect(m).toContainText('de $600.00')
      await expect(m).toContainText('Se cobró y cuenta ese día')
      await expect(m).toContainText('era $90.00')
      await expect(m).toContainText('Las devoluciones no se restan aquí')
      if (ancho === 360) await expect(m).toContainText('4 tickets · Entró $730.00')
      await revisar(page, 'lista-de-tickets')
    })
  })
}

test('caja cerrada: no se devuelve de ninguna forma, y sin devolver sí se anula', async ({ page }) => {
  const api = await entrar(page, 'admin.demo', (a) => { a.falloDeAnular = { estado: 409, cuerpo: { codigo: 'DIA_CERRADO', mensaje: 'La caja de este día ya se cerró.' } } })
  await page.goto('/ticket/t0')
  await page.getByRole('button', { name: 'Anular ticket' }).click()
  const f = page.getByRole('region', { name: 'Anular el ticket 100' })
  await f.getByRole('radio', { name: 'Sí' }).check()
  await f.getByRole('radio', { name: 'Transferencia' }).click()
  await f.getByRole('textbox', { name: 'Motivo (obligatorio)' }).fill('Titular equivocado')
  await f.getByRole('button', { name: /^Anular y devolver/ }).click()
  await expect(f.getByRole('alert')).toContainText('La caja de hoy ya está cerrada. Podrás devolver mañana.')
  api.falloDeAnular = null
  await f.getByRole('radio', { name: 'No' }).check()
  await f.getByRole('button', { name: 'Anular sin devolver' }).click()
  await expect(page.getByText('Ticket 100 anulado.')).toBeVisible()
})

test('recargar el cobro que sustituye lo conserva; el de la ficha no lo trae', async ({ page }) => {
  await entrar(page, 'caja.norte')
  await cobrarDeNuevo(page)
  await expect(page.getByText('Sustituye al ticket 120 · $500.00 a favor')).toBeVisible()
  await page.reload()
  await expect(page.getByText('Sustituye al ticket 120 · $500.00 a favor')).toBeVisible()
  await page.goto('/')
  await page.goto('/titular/maria/cobrar')
  await queda(page, 'Total $60.00')
  await sinFavor(page)
})
