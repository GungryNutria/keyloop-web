import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { ApiFalsa, CONTRASENA } from './api-falsa'
import { elegirMetodo } from './metodo'

// Spec 052 (docs/diseno/052): «Anular y cobrar de nuevo» con el ejemplo del diseño: el ticket 98 se cobró por $500.00 (5 meses de $100.00 del
// TAG 10000001); el cobro nuevo sale por $200.00 (se devuelven $300.00) o por $700.00 (faltan $200.00). API simulada y datos ficticios. Con
// CAPTURAS_052=<carpeta> guarda cada pantalla.

type Detalle = ApiFalsa['detalles'][string]
const MEDIDAS = [[1366, 768], [360, 740]] as const
const MOTIVO = 'Se cobraron 5 meses y solo eran 2'

/** El 98, vigente y en plazo. `x` cambia lo que haga falta. */
const ticket98 = (x: object = {}) => ({
  id: 't98', folio: 98, estado: 'vigente', fecha: '2026-12-04T17:10:00.000Z', titular: { id: 'maria', nombre: 'María Ejemplo' }, cajero: { id: 'u1', nombre: 'caja.norte' }, autor: 'usuario',
  metodo: 'efectivo', referencia: null, observaciones: null, anuladoEn: null, anuladoMotivo: null, anuladoPor: null, anuladoAutorizoPor: null, anulacionSinAutorizacion: false,
  renglones: [{ tipo: 'mensual', tagId: 'tm1', numero: '10000001', desdeMes: '2026-11', hastaMes: '2027-03', mesesCubiertos: 5, mesesCobrados: 5, mesesRegalo: 0, cantidadRegalo: 0, vigenteHasta: null, cantidad: 5, precioUnitarioCentavos: 10000, importeCentavos: 50000, sinNumero: false }],
  tags: [{ tagId: 'tm1', numero: '10000001', estadoActual: 'MOROSO', estadoNuevo: 'OK', suspensionActual: null, suspensionNueva: null, pagadoHastaAnterior: '2026-10', pagadoHastaNuevo: '2027-03', reanuda: null }],
  subtotalCentavos: 50000, ajusteCentavos: 0, descuentoCentavos: 0, extrasCentavos: 0, totalSinIvaCentavos: 50000, ivaBp: 0, ivaCentavos: 0, totalCentavos: 50000, descuento: null,
  saldoAFavorCentavos: 0, saldoAplicadoCentavos: 0, porCobrarCentavos: 50000, porDevolverCentavos: 0, saldoVenceEn: null,
  sustituyeA: null, sustituidoPor: null, devolucionSobrante: null, anulacionPendiente: null, tagsReutilizables: [], devolucion: null, saldoSinDevolver: null,
  plazoAnular: { hasta: '2026-12-06T17:10:00.000Z', vencido: false }, plazoCobrarDeNuevo: null, ...x,
}) as unknown as Detalle

async function entrar(page: Page, usuario: string, preparar?: (api: ApiFalsa) => void) {
  const api = new ApiFalsa()
  api.solicitudesPendientes = 0
  api.precioMes = 10000
  // Como si el 98 ya estuviera anulado, el TAG debe desde noviembre.
  api.deudaDePropuesta = [{ tagId: 'tm1', estado: 'MOROSO', desde: '2026-11', meses: 2 }]
  api.detalles = { t98: ticket98() }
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
  // Un botón que se acaba de encender pasa por colores intermedios (transición de MUI): axe mediría el contraste a medias.
  await expect.poll(() => page.evaluate(() => document.getAnimations().filter((a) => a.effect?.getTiming().iterations !== Infinity).length)).toBe(0)
  const r = await new AxeBuilder({ page }).exclude('button[aria-controls="cajon-principal"]').analyze()
  const graves = r.violations.filter((v) => (v.impact === 'serious' || v.impact === 'critical') && !(v.id === 'scrollable-region-focusable' && v.nodes.every((n) => n.target.join() === 'main')))
  expect(graves.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join()).join(' | ')}`), nombre).toEqual([])
  expect(await page.evaluate(() => [document.documentElement, document.querySelector('main')!].map((e) => e.scrollWidth - e.clientWidth)), `${nombre}: desborde`).toEqual([0, 0])
  const carpeta = process.env.CAPTURAS_052
  if (!carpeta) return
  const { width, height } = page.viewportSize()!
  const alto = await page.evaluate(() => { const m = document.querySelector('main')!; return m.scrollHeight - m.clientHeight + window.innerHeight })
  await page.setViewportSize({ width, height: Math.max(height, alto) })
  await page.screenshot({ path: `${carpeta}/${nombre}-${width}.png` })
  await page.setViewportSize({ width, height })
}

/** Del ticket 98 al cobro, con el motivo. */
async function alCobro(page: Page) {
  await page.goto('/ticket/t98')
  await page.getByRole('button', { name: 'Anular y cobrar de nuevo' }).click()
  const f = page.getByRole('region', { name: 'Anular y cobrar de nuevo el ticket 98' })
  await expect(f.getByRole('textbox', { name: 'Motivo (obligatorio)' })).toBeFocused()
  await f.getByRole('textbox', { name: 'Motivo (obligatorio)' }).fill(MOTIVO)
  await f.getByRole('button', { name: 'Seguir al cobro' }).click()
  await expect(page).toHaveURL(/\/titular\/maria\/cobrar$/)
}
const queda = (page: Page, texto: string) => expect(page.getByRole('status', { name: texto })).toBeVisible()
const confirmar = (page: Page) => page.getByRole('button', { name: /^Anular y/ }).last()
const meses = async (page: Page, n: number) => {
  const tag = page.getByRole('group', { name: 'TAG 10000001', exact: true })
  for (let i = 5; i > n; i--) await tag.getByRole('button', { name: /^Un mes menos/ }).click()
  for (let i = 5; i < n; i++) await tag.getByRole('button', { name: /^Un mes más/ }).click()
}

for (const [ancho, alto] of MEDIDAS) {
  test.describe(`a ${ancho}`, () => {
    test.use({ viewport: { width: ancho, height: alto }, ...(ancho === 360 ? { hasTouch: true, isMobile: true } : {}) })

    test('01, 03, 05, 13 y 15 · 500 → 200: un solo POST anula el 98, cobra el 101 y devuelve $300.00', async ({ page }) => {
      const api = await entrar(page, 'caja.norte')
      await page.goto('/ticket/t98')
      const boton = page.getByRole('button', { name: 'Anular y cobrar de nuevo' })
      await expect(boton).toHaveAccessibleDescription('Para corregirlo ya: se anula al confirmar el cobro nuevo, sin autorización.')
      await revisar(page, '01-ticket-cajero')
      await boton.click()
      await expect(page.getByRole('button', { name: 'Solicitar anulación' })).toHaveCount(0)
      await page.getByRole('textbox', { name: 'Motivo (obligatorio)' }).fill(MOTIVO)
      await revisar(page, '03-motivo')
      await page.getByRole('button', { name: 'Seguir al cobro' }).click()
      await expect(page).toHaveURL(/\/titular\/maria\/cobrar$/)
      await expect(page.getByRole('note').filter({ hasText: 'Anula el ticket 98 · $500.00 a favor' })).toContainText(`Motivo: ${MOTIVO}`)
      // Abre con los 5 meses del 98: lo cubre justo.
      await queda(page, 'A cobrar $0.00')
      // Va en el historial, como «Cobrar de nuevo»: recargar conserva el modo y el motivo.
      await page.reload()
      await expect(page.getByRole('note').filter({ hasText: 'Anula el ticket 98 · $500.00 a favor' })).toContainText(`Motivo: ${MOTIVO}`)
      await queda(page, 'A cobrar $0.00')
      await meses(page, 2)
      await queda(page, 'A devolver $300.00')
      await expect(page.getByRole('group', { name: 'Cómo se devuelve' }).getByRole('button', { name: 'Efectivo' })).toHaveAttribute('aria-pressed', 'true')
      await expect(confirmar(page)).toContainText(ancho === 360 ? 'Anular y devolver' : 'Anular y devolver $300.00')
      await revisar(page, '05-cobro-se-devuelven')
      expect(api.tickets).toEqual([])
      expect(api.detalles.t98!.estado).toBe('vigente')
      await confirmar(page).click()
      await expect(page).toHaveURL(/\/ticket\/t1$/)
      expect(api.tickets).toHaveLength(1)
      expect(api.tickets[0]).toMatchObject({ anulaTicketId: 't98', motivoAnulacion: MOTIVO, devolucionMetodo: 'efectivo', totalEsperadoCentavos: 20000 })
      expect(api.tickets[0]).not.toHaveProperty('sustituyeTicketId')
      const nuevo = page.getByRole('region', { name: 'Ticket 101', exact: true })
      await expect(nuevo).toContainText('Sustituye al ticket 98')
      await expect(nuevo).toContainText('Saldo del ticket 98−$500.00')
      await expect(nuevo).toContainText('Devuelto en efectivo$300.00')
      await revisar(page, '13-ticket-nuevo-devuelto')
      await page.goto('/ticket/t98')
      const anulado = page.getByRole('note', { name: 'ANULADO' })
      await expect(anulado).toContainText('Anuló caja.norte sin autorización, al cobrar de nuevo')
      await expect(anulado).toContainText(`Motivo: ${MOTIVO}`)
      await expect(anulado).toContainText('Sustituido por el ticket 101')
      await expect(anulado).not.toContainText(/Se devolvieron|autorizó/)
      await expect(page.getByRole('button', { name: /cobrar de nuevo/i })).toHaveCount(0)
      await revisar(page, '15-anulado-sin-autorizacion')
    })

    test('02, 06 y 14 · el administrador: 500 → 700, cobra los $200.00 que faltan', async ({ page }) => {
      const api = await entrar(page, 'admin.demo')
      await page.goto('/ticket/t98')
      await expect(page.getByRole('button', { name: 'Anular ticket' })).toBeVisible()
      await revisar(page, '02-ticket-administrador')
      await alCobro(page)
      await meses(page, 7)
      await queda(page, 'A cobrar $200.00')
      await expect(confirmar(page)).toBeDisabled()
      await elegirMetodo(page, 'Tarjeta')
      await expect(confirmar(page)).toHaveText(/^Anular y cobrar/)
      await revisar(page, '06-cobro-faltan')
      await confirmar(page).click()
      await expect(page).toHaveURL(/\/ticket\/t1$/)
      expect(api.tickets).toMatchObject([{ anulaTicketId: 't98', metodo: 'tarjeta', totalEsperadoCentavos: 70000 }])
      await expect(page.getByRole('region', { name: 'Ticket 101', exact: true })).toContainText('Pagado con tarjeta$200.00')
      await revisar(page, '14-ticket-nuevo-pagado')
    })

    test('04 y 07 · pagado en línea: lo que sobra va en efectivo o transferencia, sin proponer', async ({ page }) => {
      const api = await entrar(page, 'super.norte', (a) => { a.detalles.t98 = ticket98({ metodo: 'en_linea', autor: 'residente', cajero: null }) })
      await page.goto('/ticket/t98')
      await page.getByRole('button', { name: 'Anular y cobrar de nuevo' }).click()
      const f = page.getByRole('region', { name: 'Anular y cobrar de nuevo el ticket 98' })
      await expect(f).toContainText('Se pagó en línea: lo que sobre no se regresa por Openpay; se devuelve en efectivo o por transferencia.')
      await f.getByRole('textbox', { name: 'Motivo (obligatorio)' }).fill(MOTIVO)
      await revisar(page, '04-motivo-en-linea')
      await f.getByRole('button', { name: 'Seguir al cobro' }).click()
      await meses(page, 2)
      await queda(page, 'A devolver $300.00')
      const como = page.getByRole('group', { name: 'Cómo se devuelve' })
      await expect(como.getByRole('button', { pressed: true })).toHaveCount(0)
      await expect(confirmar(page)).toBeDisabled()
      await revisar(page, '07-cobro-en-linea')
      await como.getByRole('button', { name: 'Transferencia' }).click()
      await confirmar(page).click()
      await expect(page).toHaveURL(/\/ticket\/t1$/)
      expect(api.tickets).toMatchObject([{ anulaTicketId: 't98', devolucionMetodo: 'transferencia' }])
    })

    test('09 · con la caja cerrada no se devuelve: no se anula ni se cobra', async ({ page }) => {
      const api = await entrar(page, 'caja.norte')
      const hoy = api.hoyPrivada
      api.cierres.push({
        id: 'c', fecha: hoy, saldoInicial: { centavos: 0, origen: 'captura', desdeCierre: null, diasSinCerrar: [] }, efectivoCobradoCentavos: 0, gastosEfectivoCentavos: 0, ticketsEfectivo: 0, gastosRegistrados: 0,
        gastosCancelados: 0, contadoCentavos: 0, retiroBancoCentavos: 0, ajusteSaldoCentavos: 0, observaciones: null, cerradoPor: { id: 'u3', nombre: 'super.norte' }, cerradoEn: `${hoy}T23:00:00.000Z`, ajuste: null,
      })
      await alCobro(page)
      await meses(page, 2)
      await queda(page, 'A devolver $300.00')
      await confirmar(page).click()
      const alerta = page.getByRole('alert').filter({ hasText: 'La caja de hoy ya está cerrada' }).first()
      await expect(alerta).toContainText('no se pueden devolver $300.00. El ticket 98 sigue vigente. Si el cobro nuevo no sale por menos, sí se puede.')
      if (ancho !== 360) await expect(alerta).toContainText('No se anuló ni se cobró')
      expect(api.detalles.t98!.estado).toBe('vigente')
      await revisar(page, '09-error-caja-cerrada')
    })

    test('10 y 11 · con una anulación pendiente se ve sin hacer nada; fuera de plazo no sale', async ({ page }) => {
      const pedida = { solicitudId: 's1', solicitadaPor: { id: 'u9', nombre: 'caja.sur' }, motivo: 'Error', devolucion: null, en: '2026-12-05T16:00:00.000Z' }
      const api = await entrar(page, 'caja.norte', (a) => { a.detalles.t98 = ticket98({ anulacionPendiente: pedida }) })
      await page.goto('/ticket/t98')
      const boton = page.getByRole('button', { name: 'Anular y cobrar de nuevo' })
      await expect(boton).toHaveAttribute('aria-disabled', 'true')
      await expect(boton).toHaveAccessibleDescription('No se puede mientras haya una anulación pendiente de este ticket.')
      await boton.click({ force: true })
      await boton.focus()
      await page.keyboard.press('Enter')
      await expect(page.getByRole('region', { name: /^Anular y cobrar de nuevo/ })).toHaveCount(0)
      await revisar(page, '10-anulacion-pendiente')
      api.detalles.t98 = ticket98({ plazoAnular: { hasta: '2026-12-04T17:10:00.000Z', vencido: true } })
      await page.goto('/ticket/t98')
      await expect(page.getByText('Ya no se puede anular')).toBeVisible()
      await expect(page.getByRole('button', { name: 'Anular y cobrar de nuevo' })).toHaveCount(0)
      await revisar(page, '11-plazo-vencido')
    })

    test('12 · otra caja ya lo hizo: lo dice y enlaza su ticket', async ({ page }) => {
      const api = await entrar(page, 'caja.norte')
      await alCobro(page)
      await meses(page, 2)
      await queda(page, 'A devolver $300.00')
      api.detalles.t98!.sustituidoPor = { id: 't0', folio: 100, estado: 'vigente', puedeVerlo: true }
      await confirmar(page).click()
      const alerta = page.getByRole('alert').filter({ hasText: 'ya se anuló y se cobró de nuevo' }).first()
      await expect(alerta).toContainText('El ticket 98 ya se anuló y se cobró de nuevo en el ticket 100. No se cobró otra vez.')
      // La vista previa dice lo mismo: se dice una sola vez.
      await expect(page.getByText(/ya se anuló y se cobró de nuevo/)).toHaveCount(1)
      await revisar(page, '12-error-ya-cobrado')
      await alerta.getByRole('link', { name: 'Ver el ticket 100' }).click()
      await expect(page).toHaveURL(/\/ticket\/t0$/)
    })

    test('16 y 17 · el corte y el reporte del día, con el total por usuario', async ({ page }) => {
      const caja = { id: 'u1', nombre: 'caja.norte' }
      const api = await entrar(page, 'super.norte', (a) => {
        a.anuladosSinAutorizacion = {
          filas: [
            { en: '2026-12-05T17:20:00.000Z', hora: '11:20', usuario: caja, motivo: MOTIVO, anulado: { ticketId: 't98', folio: 98, dia: '2026-12-04', totalCentavos: 50000, metodo: 'efectivo' }, nuevo: { ticketId: 't1', folio: 101, totalCentavos: 20000 }, diferenciaCentavos: -30000, diferenciaMetodo: 'efectivo' },
            { en: '2026-12-05T18:05:00.000Z', hora: '12:05', usuario: caja, motivo: 'Faltó cobrar dos meses', anulado: { ticketId: 't99', folio: 99, dia: '2026-12-05', totalCentavos: 50000, metodo: 'tarjeta' }, nuevo: { ticketId: 't2', folio: 102, totalCentavos: 70000 }, diferenciaCentavos: 20000, diferenciaMetodo: 'tarjeta' },
          ],
          porUsuario: [{ usuario: caja, veces: 2, devueltoCentavos: 30000, cobradoCentavos: 20000 }],
          total: { veces: 2, devueltoCentavos: 30000, cobradoCentavos: 20000 },
        }
      })
      for (const [ruta, nombre] of [['/corte', '16-corte'], ['/corte/reporte', '17-reporte']] as const) {
        await page.goto(ruta)
        const panel = page.getByRole('heading', { name: 'Anulados y cobrados de nuevo sin autorización (2)' })
        await expect(panel).toBeVisible()
        await expect(page.getByRole('main')).toContainText('No se suma aquí. Lo devuelto ya está en Devoluciones del día')
        await expect(page.getByRole('region', { name: 'Anulados y cobrados de nuevo sin autorización, por usuario, desplazable' }).getByRole('row', { name: /^Total/ })).toContainText('2$300.00$200.00')
        await panel.scrollIntoViewIfNeeded()
        await revisar(page, nombre)
      }
      expect(api.tickets).toEqual([])
    })
  })
}

test('SCRUM-79: no alcanza el efectivo para devolver; el ticket sigue vigente, el cobro no se pierde y pasa por transferencia', async ({ page }) => {
  const api = await entrar(page, 'caja.norte', (a) => { a.enCaja = { centavos: 10000, cierreFecha: '2026-12-04' } })
  await alCobro(page)
  await meses(page, 2)
  await confirmar(page).click()
  const alerta = page.getByRole('alert').filter({ hasText: 'No hay suficiente efectivo en la caja para devolver esta cantidad.' })
  await expect(alerta).toContainText('El ticket 98 sigue vigente.')
  await expect(alerta).not.toContainText('$')
  await expect(alerta.getByRole('link')).toHaveCount(0)
  expect(api.detalles.t98!.estado).toBe('vigente')
  await revisar(page, '20-no-alcanza')
  await page.getByRole('group', { name: 'Cómo se devuelve' }).getByRole('button', { name: 'Transferencia' }).click()
  await confirmar(page).click()
  await expect(page).toHaveURL(/\/ticket\/t1$/)
  expect(api.tickets.at(-1)).toMatchObject({ anulaTicketId: 't98', motivoAnulacion: MOTIVO, devolucionMetodo: 'transferencia' })
})
