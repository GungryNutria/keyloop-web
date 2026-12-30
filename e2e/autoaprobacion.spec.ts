import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import type { components } from '../src/api/tipos'
import { ApiFalsa, CONTRASENA } from './api-falsa'
import { elegirMetodo } from './metodo'
import { quieto } from './quieto'

// Spec 035 (docs/diseno/035): lo que pide un administrador queda aprobado al hacerlo, sin diálogos ni pasos nuevos, y el Historial de
// Solicitudes. API simulada y datos ficticios. Con CAPTURAS_035=<carpeta> guarda cada pantalla a 1366 y 360, con el número de su frame.

type Solicitud = components['schemas']['SolicitudDto']
const MARCA = 'Aprobada automáticamente (administrador)'
const MEDIDAS = [[1366, 768], [360, 740]] as const

async function entrar(page: Page, usuario: string, preparar?: (api: ApiFalsa) => void) {
  const api = new ApiFalsa()
  api.solicitudesPendientes = 0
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

/** Sin violaciones graves de axe ni desborde horizontal; el `main` que desplaza es del shell (AGENTS.md). */
async function revisar(page: Page, nombre: string) {
  await expect.poll(() => page.evaluate(() =>
    Array.from(document.querySelectorAll('.MuiDialog-container, .MuiBackdrop-root:not(.MuiBackdrop-invisible), .MuiSnackbarContent-root'), (e) => getComputedStyle(e).opacity).every((o) => o === '1'))).toBe(true)
  await quieto(page)
  const r = await new AxeBuilder({ page }).exclude('button[aria-controls="cajon-principal"]').analyze()
  const graves = r.violations.filter((v) => (v.impact === 'serious' || v.impact === 'critical') && !(v.id === 'scrollable-region-focusable' && v.nodes.every((n) => n.target.join() === 'main')))
  expect(graves.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join()).join(' | ')}`), nombre).toEqual([])
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), `${nombre}: desborde`).toBeLessThanOrEqual(0)
  const carpeta = process.env.CAPTURAS_035
  if (!carpeta) return
  const { width, height } = page.viewportSize()!
  const alto = await page.evaluate(() => {
    const dialogo = document.querySelector('.MuiDialog-paperFullScreen .MuiDialogContent-root')
    if (dialogo) return dialogo.scrollHeight - dialogo.clientHeight + window.innerHeight
    if (document.querySelector('[role=dialog]')) return window.innerHeight
    const main = document.querySelector('main')
    return main ? main.scrollHeight - main.clientHeight + window.innerHeight : window.innerHeight
  })
  await page.setViewportSize({ width, height: Math.max(height, alto) })
  await page.screenshot({ path: `${carpeta}/${nombre}-${width}.png` })
  await page.setViewportSize({ width, height })
}

const tactiles = async (page: Page, dentro: string) => {
  const chicos = await page.locator(`${dentro} button, ${dentro} [role=tab]`).evaluateAll((es) => es.filter((e) => e.getClientRects().length > 0 && e.getBoundingClientRect().height < 44).map((e) => e.textContent))
  expect(chicos).toEqual([])
}

/** Un Enter que se deja oprimido: una pulsación y varias repeticiones, como las manda el teclado. */
async function enterSostenido(page: Page, veces = 5) {
  for (let i = 0; i < veces; i++) await page.keyboard.down('Enter')
  await page.keyboard.up('Enter')
}

const SUGERIDO: components['schemas']['SugeridoReembolsoDto'] = {
  desde: '2027-01', hasta: '2027-03', meses: 3, mesesSinTicket: 0, centavos: 105000, cajaCentavos: 105000, enLineaCentavos: 0,
  desglose: [{ ticketId: 't0', folio: 1342, en: '2026-11-14T16:00:00.000Z', tipo: 'mensual', desde: '2027-01', hasta: '2027-03', meses: 3, porMesCentavos: 35000, subtotalCentavos: 105000, metodo: 'efectivo', retenido: false, motivoRetenido: null }],
}
/** María con el TAG 10000001 pagado hasta mar 2027. */
function pagadoPorAdelantado(api: ApiFalsa) {
  Object.assign((api.titulares.get('maria')!.tags as Record<string, unknown>[])[0]!, { pagadoHasta: '2027-03', estadoCobranza: 'OK', suspension: null, mesesAtraso: 0 })
  api.sugeridos.tm1 = SUGERIDO
}
const EFECTO: components['schemas']['RegresoDto'][] = [
  { tagId: 'tm1', numero: '10000001', efecto: 'regresa_pagado', pagadoHasta: '2026-10', estadoAdminNuevo: null, suspendidoDesde: null },
  { tagId: 'r0', numero: '10000333', efecto: 'se_cancela', pagadoHasta: null, estadoAdminNuevo: null, suspendidoDesde: null },
  { tagId: 'tm2', numero: '10000002', efecto: 'vuelve_a_estado', pagadoHasta: '2026-08', estadoAdminNuevo: 'activo', suspendidoDesde: null },
]

const ANA = { id: 'u1', nombre: 'Ana Muestra' }
const LUIS = { id: 'u3', nombre: 'Luis Muestra' }
const YO = { id: 'u4', nombre: 'admin.demo' }
const resuelta = (x: Partial<Solicitud> & Pick<Solicitud, 'id' | 'tipo'>): Solicitud => ({
  estado: 'aprobada', ticketId: null, ticketFolio: null, ticketEstado: null, tagId: null, tagNumero: null, montoCentavos: null, descuento: null, gasto: null, cierreAjuste: null, suspension: null, reembolso: null,
  devolucionPedida: null, devolucionAprobada: null,   devolucionesEnLinea: [], motivo: 'Mes equivocado', solicitadaPor: ANA, resueltaPor: LUIS, resueltaEn: '2026-12-05T18:00:00.000Z', motivoRechazo: null, creadaEn: '2026-12-05T17:00:00.000Z', regresos: [], regresoCasa: null,
  autorizable: false, autoaprobada: false, ticketTotalCentavos: null, ...x,
})
/** Las seis del frame 17 y relleno hasta 132. */
const RESUELTAS: Solicitud[] = [
  resuelta({ id: 'h1', tipo: 'descuento_libre', ticketFolio: 1358, montoCentavos: 5000, motivo: 'Cortesía por falla de la pluma', solicitadaPor: YO, resueltaPor: YO, autoaprobada: true, creadaEn: '2026-12-06T00:24:00.000Z', resueltaEn: '2026-12-06T00:24:00.000Z' }),
  resuelta({ id: 'h2', tipo: 'anulacion', ticketFolio: 1357, ticketTotalCentavos: 55000, motivo: 'Se cobró al titular equivocado', solicitadaPor: YO, resueltaPor: YO, autoaprobada: true, creadaEn: '2026-12-06T00:17:00.000Z', resueltaEn: '2026-12-06T00:17:00.000Z' }),
  resuelta({
    id: 'h3', tipo: 'suspension', tagNumero: '00051120', motivo: 'Se mudó', creadaEn: '2026-12-05T17:02:00.000Z', resueltaEn: '2026-12-05T18:40:00.000Z',
    suspension: { objetivo: 'tag', tagId: 'x', tagNumero: '00051120', unidadId: null, unidadClave: null, titularId: null, titularNombre: null, pagadoHasta: null, periodoEnCurso: '2026-12', sugerido: null },
    reembolso: { id: 'r', montoCentavos: 70000, sugeridoCentavos: 70000, metodo: 'efectivo', ticketIds: [], desde: '2027-01', hasta: '2027-02', meses: 2, en: '2026-12-05T18:40:00.000Z' },
  }),
  resuelta({ id: 'h4', tipo: 'anulacion', estado: 'rechazada', ticketFolio: 1330, ticketTotalCentavos: 35000, motivoRechazo: 'El mes es correcto', creadaEn: '2026-12-04T23:30:00.000Z', resueltaEn: '2026-12-04T23:48:00.000Z' }),
  resuelta({ id: 'h5', tipo: 'gasto_cancelacion', gasto: { id: 'g', folio: 79, montoCentavos: 8500, concepto: 'Agua', estado: 'cancelado' }, motivo: 'Se capturó dos veces', solicitadaPor: LUIS, resueltaPor: YO, creadaEn: '2026-12-03T19:10:00.000Z', resueltaEn: '2026-12-03T19:15:00.000Z' }),
  resuelta({ id: 'h6', tipo: 'cierre_ajuste', cierreAjuste: { cierreId: 'c', cierreFecha: '2026-12-02', saldoCalculadoCentavos: 150000, ajusteCentavos: -5000, correccionCentavos: 0, movimientoCentavos: null, movimientoDesglose: null }, montoCentavos: -5000, motivo: 'Faltó registrar cambio entregado', solicitadaPor: YO, resueltaPor: YO, autoaprobada: true, creadaEn: '2026-12-03T15:05:00.000Z', resueltaEn: '2026-12-03T15:05:00.000Z' }),
  ...Array.from({ length: 126 }, (_, i) => resuelta({ id: `r${i}`, tipo: 'anulacion', ticketFolio: 1200 - i, ticketTotalCentavos: 35000, creadaEn: '2026-11-10T17:00:00.000Z', resueltaEn: `2026-11-10T18:00:00.${String(999 - i)}Z` })),
]

for (const [ancho, alto] of MEDIDAS) {
  const movil = ancho < 600
  test.describe(`Spec 035 · administrador a ${ancho}`, () => {
    test.use({ viewport: { width: ancho, height: alto } })
    test.setTimeout(120_000)

    test('AC-10 y AC-13: descuento, aprobado al cobrar; el foco y la impresión no cambian (frames 01 y 02)', async ({ page }) => {
      const api = await entrar(page, 'admin.demo')
      await page.goto('/titular/maria/cobrar')
      const total = movil ? page.getByRole('group', { name: 'Total y confirmar' }) : page.getByRole('region', { name: 'Vista previa del cobro' })
      await expect(total.getByRole('status')).toHaveText('$360.00')
      await page.getByRole('group', { name: 'Descuento' }).getByRole('button', { name: /^Agregar descuento/ }).click()
      const d = page.getByRole('dialog')
      await d.getByLabel('Monto del descuento').fill('50')
      await d.getByLabel('Justificación (obligatoria)').fill('Cortesía por falla de la pluma')
      await expect(d.getByRole('note')).toHaveText('Se aprueba al cobrar.Queda en el Historial de Solicitudes.')
      await revisar(page, '01-descuento')
      await d.getByRole('button', { name: 'Aplicar descuento' }).click()
      await expect(page.getByRole('region', { name: 'Vista previa del cobro' })).toContainText('Se aprueba al cobrar.')
      await expect(page.getByText(/revisión/)).toHaveCount(0)
      await elegirMetodo(page)
      await page.getByRole('button', { name: 'Confirmar' }).click()
      await expect(page).toHaveURL(/\/ticket\/t1$/)
      await expect(page.getByText('Descuento de $50.00 aprobado.')).toBeVisible()
      await expect(page.getByRole('button', { name: /^Siguiente/ })).toBeFocused()
      if (!movil) await expect.poll(() => api.peticiones.filter((x) => x === 'GET /api/v1/tickets/t1/pdf').length).toBe(1)
      await expect(page.getByRole('dialog')).toHaveCount(0)
      await revisar(page, '02-descuento-listo')
    })

    test('AC-10 y AC-12: anular; un Enter sostenido no anula y ANULADO sale sin recargar (frames 03, 04 y 10)', async ({ page }) => {
      const api = await entrar(page, 'admin.demo', (a) => { a.efectoDeAnular = EFECTO })
      await page.goto('/ticket/t0')
      await page.getByRole('button', { name: 'Anular ticket', exact: true }).focus()
      await enterSostenido(page)
      const f = page.getByRole('region', { name: 'Anular el ticket 100' })
      const motivo = f.getByRole('textbox', { name: 'Motivo (obligatorio)' })
      // Spec 043: lo primero es si se devuelve dinero.
      await expect(f.getByRole('radio', { name: 'Sí' })).toBeFocused()
      await expect(f.getByRole('listitem')).toHaveText(['10000001 regresa a pagado hasta oct 2026', '10000333 se cancelará', '10000002 vuelve a activo con pagado hasta ago 2026'])
      await expect(f.getByRole('button', { name: 'Anular ticket' })).toBeDisabled()
      expect(api.anulaciones).toEqual([])
      // Escape cierra sin hacer nada.
      await page.keyboard.press('Escape')
      await expect(f).toHaveCount(0)
      await page.getByRole('button', { name: 'Anular ticket', exact: true }).click()
      await motivo.fill('Se cobró al titular equivocado')
      await f.getByRole('radio', { name: 'No' }).check()
      const anular = f.getByRole('button', { name: 'Anular sin devolver' })
      await revisar(page, '03-anular')
      if (movil) await tactiles(page, '[aria-label="Anular el ticket 100"]')

      api.falloDeAnular = { estado: 409, cuerpo: { codigo: 'ANULAR_POSTERIOR_PRIMERO', mensaje: 'Primero hay que anular el ticket 101, que paga meses posteriores del mismo TAG.' } }
      await anular.focus()
      // Oprimido: la primera pulsación manda; las repeticiones, no.
      await enterSostenido(page)
      await expect(f.getByRole('alert')).toContainText('No se anuló el ticket.')
      await expect(anular).toBeFocused()
      expect(api.anulaciones).toHaveLength(1)
      await revisar(page, '10-error-anular')

      api.falloDeAnular = null
      // Con éxito, un Enter oprimido o repetido se queda en el ticket: el foco va al recuadro, no a «Volver».
      await enterSostenido(page)
      await expect(page.getByText('Ticket 100 anulado.')).toBeVisible()
      await enterSostenido(page)
      await page.keyboard.press('Enter')
      await page.keyboard.press('Enter')
      await expect(page).toHaveURL(/\/ticket\/t0$/)
      const ticket = page.getByRole('region', { name: 'Ticket 100' })
      await expect(ticket.getByRole('note')).toContainText(/ANULADO\s*Anuló admin\.demo · .*Motivo: Se cobró al titular equivocado/)
      await expect(ticket).not.toContainText('Pagado hasta')
      await expect(page.getByRole('button', { name: 'Anular ticket' })).toHaveCount(0)
      await expect(ticket.getByRole('note', { name: 'ANULADO' })).toBeFocused()
      expect(api.anulaciones).toHaveLength(2)
      await revisar(page, '04-anulado')
    })

    test('AC-11: suspender con el reembolso en el mismo formulario (frames 05, 06 y 11)', async ({ page }) => {
      const api = await entrar(page, 'admin.demo', pagadoPorAdelantado)
      await page.goto('/titular/maria')
      await page.getByRole('button', { name: 'Suspender el TAG 10000001' }).click()
      const d = page.getByRole('dialog', { name: 'Suspender el TAG 10000001' })
      const justificacion = d.getByRole('textbox', { name: 'Justificación (obligatoria)' })
      await expect(justificacion).toBeFocused()
      await justificacion.fill('Vendió el coche')
      const enviar = d.getByRole('button', { name: 'Suspender y reembolsar $1,050.00' })
      await expect(enviar).toBeEnabled()
      await revisar(page, '05-suspender')
      if (movil) await tactiles(page, '[role=dialog]')
      // Enter dentro de un monto no envía.
      await d.getByRole('textbox', { name: /Monto en caja/ }).press('Enter')
      expect(api.solicitudesSuspension).toEqual([])

      // Hoy ya se cerró la caja.
      const hoy = api.hoyPrivada
      api.cierres.push({
        id: 'c', fecha: hoy, saldoInicial: { centavos: 0, origen: 'captura', desdeCierre: null, diasSinCerrar: [] }, efectivoCobradoCentavos: 0, gastosEfectivoCentavos: 0, ticketsEfectivo: 0, gastosRegistrados: 0,
        gastosCancelados: 0, contadoCentavos: 0, retiroBancoCentavos: 0, ajusteSaldoCentavos: 0, observaciones: null, cerradoPor: LUIS, cerradoEn: `${hoy}T23:00:00.000Z`, ajuste: null,
      })
      await enviar.click()
      await expect(d.getByRole('alert')).toHaveText('No se suspendió el TAG ni se reembolsó nada.La caja de este día ya se cerró: no se puede registrar el reembolso. Hazlo mañana.')
      await expect(justificacion).toHaveValue('Vendió el coche')
      await revisar(page, '11-error-dia-cerrado')

      api.cierres.pop()
      await enviar.focus()
      await enterSostenido(page)
      await expect(page.getByText('TAG 10000001 suspendido · reembolso $1,050.00 en efectivo.')).toBeVisible()
      await expect(d).toHaveCount(0)
      await expect(page.getByRole('button', { name: 'Reanudar el TAG 10000001' })).toBeVisible()
      await expect(page.getByRole('heading', { name: /^TAGs \(/ })).toBeFocused()
      expect(api.solicitudesSuspension.at(-1)).toEqual({ id: 'tm1', cuerpo: { motivo: 'Vendió el coche', reembolso: { montoCentavos: 105000, metodo: 'efectivo', sugeridoCentavos: 105000, enLineaCentavos: 0 } } })
      // El título recibe el foco: repetir Enter no abre ni manda nada.
      await enterSostenido(page)
      await expect(page).toHaveURL(/\/titular\/maria$/)
      await expect(page.getByRole('dialog')).toHaveCount(0)
      expect(api.solicitudesSuspension).toHaveLength(2)
      expect(api.reembolsos).toHaveLength(1)
      await revisar(page, '06-suspendido')
    })

    test('la respuesta de la suspensión se pierde: no reembolsa dos veces y dice lo que quedó', async ({ page }) => {
      const api = await entrar(page, 'admin.demo', pagadoPorAdelantado)
      await page.goto('/titular/maria')
      await page.getByRole('button', { name: 'Suspender el TAG 10000001' }).click()
      const d = page.getByRole('dialog', { name: 'Suspender el TAG 10000001' })
      await d.getByRole('textbox', { name: /Justificación/ }).fill('Vendió el coche')
      // La API la guarda, la respuesta no llega y la red sigue caída.
      api.pierdeRespuesta = /^POST .*\/solicitar-suspension$/
      api.sinRed = /^GET .*\/titulares\/maria$/
      await d.getByRole('button', { name: 'Suspender y reembolsar $1,050.00' }).click()
      await expect(d.getByRole('alert')).toHaveText('No se pudo conectar con el servidor.Revisa la conexión y reintenta. No se suspenderá dos veces.')
      await expect(page.getByText(/TAG 10000001 suspendido/)).toHaveCount(0)
      api.sinRed = null
      await d.getByRole('button', { name: 'Reintentar' }).click()
      await expect(page.getByText('TAG 10000001 suspendido · reembolso $1,050.00 en efectivo.')).toBeVisible()
      expect(api.solicitudesSuspension).toHaveLength(1)
      expect(api.reembolsos).toHaveLength(1)
    })

    test('cancelar un gasto; sin conexión no afirma nada (frames 07, 08 y 12)', async ({ page }) => {
      const api = await entrar(page, 'admin.demo', (a) => {
        a.gastos = [83, 84].map((folio) => ({ id: `x${folio}`, folio, montoCentavos: 12000, concepto: 'Garrafones de agua', autorizo: null, estado: 'registrado', registradoPor: YO, creadoEn: `${a.hoyPrivada}T16:00:00.000Z`, cancelacion: null, dia: a.hoyPrivada }))
      })
      await page.goto('/corte')
      await page.getByRole('button', { name: 'Cancelar el gasto 84' }).click()
      const d = page.getByRole('dialog', { name: 'Cancelar el gasto 84' })
      await expect(d.getByRole('textbox')).toBeFocused()
      await expect(d).toContainText('El gasto deja de contar en la caja. No se puede deshacer.')
      await d.getByRole('textbox').fill('Se capturó dos veces')
      await revisar(page, '07-cancelar-gasto')
      api.sinRed = /gastos/
      await d.getByRole('button', { name: 'Cancelar gasto', exact: true }).click()
      await expect(d.getByRole('alert')).toHaveText('No se pudo conectar con el servidor.Revisa la conexión y reintenta. No se cancelará dos veces.')
      await expect(d.getByRole('button', { name: 'Reintentar' })).toBeFocused()
      await revisar(page, '12-error-conexion')
      api.sinRed = null
      await enterSostenido(page)
      await expect(page.getByText('Gasto 84 cancelado.')).toBeVisible()
      await expect(page.getByRole('heading', { name: 'Gastos del día' })).toBeFocused()
      await enterSostenido(page)
      await expect(page).toHaveURL(/\/corte$/)
      await expect(page.getByRole('dialog')).toHaveCount(0)
      expect(api.cancelacionesGasto).toHaveLength(1)
      await expect(page.getByRole('button', { name: 'Cancelar el gasto 84' })).toHaveCount(0)
      await revisar(page, '08-gasto-cancelado')
    })

    test('AC-18: Mis solicitudes con la marca y el Historial (frames 14, 17, 18 y 19)', async ({ page }) => {
      const api = await entrar(page, 'admin.demo', (a) => { a.resueltas = [...RESUELTAS] })
      await page.goto('/solicitudes')
      await page.getByRole('tab', { name: 'Mis solicitudes' }).click()
      const mias = page.getByRole('list', { name: 'Mis solicitudes' }).getByRole('listitem')
      await expect(mias).toHaveCount(3)
      await expect(mias.first()).toContainText(MARCA)
      await revisar(page, '14-mis-solicitudes')

      await page.getByRole('tab', { name: 'Historial' }).click()
      const filas = page.getByLabel('Solicitudes resueltas').getByRole(movil ? 'listitem' : 'row')
      await expect(filas).toHaveCount(movil ? 25 : 26)
      await expect(filas.nth(movil ? 0 : 1)).toContainText(/Descuento · ticket 1358.*\$50\.00/)
      await expect(page.getByText(movil ? 'Página 1 de 6 · 132 solicitudes' : '1–25 de 132 solicitudes')).toBeVisible()
      await revisar(page, '17-historial')
      if (movil) await tactiles(page, 'main')
      await page.getByRole('button', { name: movil ? 'Siguiente' : 'Ir a la página 2' }).click()
      await expect(page).toHaveURL(/\?vista=historial&pagina=2$/)

      await page.getByRole('checkbox', { name: 'Solo aprobadas automáticamente' }).click()
      // Tecleada, el año llega dígito por dígito (1 de enero: se lee igual en día/mes que en mes/día).
      await page.getByLabel('Resueltas desde').focus()
      await page.keyboard.type('01012026', { delay: 30 })
      await expect(page).toHaveURL(/desde=2026-01-01/)
      await page.getByLabel('Resueltas desde').fill('2026-12-01')
      await page.getByLabel('Hasta').fill('2026-12-23')
      await expect(page).toHaveURL(/\?vista=historial&resultado=aprobada&auto=1&desde=2026-12-01&hasta=2026-12-23$/)
      await expect(page.getByText('3 solicitudes')).toBeVisible()
      await expect(filas).toHaveCount(movil ? 3 : 4)
      await revisar(page, '18-historial-filtrado')
      // La URL basta para volver a la misma vista.
      await page.reload()
      await expect(page.getByText('3 solicitudes')).toBeVisible()
      await expect(page.getByRole('combobox', { name: 'Resultado' })).toHaveText('Aprobadas')

      await page.getByRole('combobox', { name: 'Tipo' }).click()
      await page.getByRole('option', { name: 'Ajustes del corte' }).click()
      await page.getByRole('combobox', { name: 'Resultado' }).click()
      await page.getByRole('option', { name: 'Rechazadas' }).click()
      await expect(page.getByRole('checkbox', { name: 'Solo aprobadas automáticamente' })).not.toBeChecked()
      await expect(page.getByText('Ninguna solicitud coincide con estos filtros.')).toBeVisible()
      // El menú del filtro se desvanece ya oculto para `getByRole`: se espera a que salga del DOM antes de medir contraste.
      await expect(page.locator('.MuiPopover-root')).toHaveCount(0)
      await revisar(page, '19-historial-vacio')
      await page.getByRole('button', { name: 'Quitar filtros' }).click()
      await expect(page).toHaveURL(/\?vista=historial$/)
      await expect(page.getByRole('combobox', { name: 'Tipo' })).toBeFocused()
      expect(api.consultasHistorial.at(-1)).toEqual({ pagina: '1', tamano: '25' })
    })

    test('la propia que ya estaba pendiente la aprueba él mismo, y lleva la marca (frame 13)', async ({ page }) => {
      await entrar(page, 'admin.demo', (a) => {
        a.gastos = [{
          id: 'x80', folio: 80, montoCentavos: 35000, concepto: 'Garrafones de agua', autorizo: null, estado: 'registrado', registradoPor: YO, creadoEn: `${a.hoyPrivada}T16:00:00.000Z`, cancelacion: null,
          dia: a.hoyPrivada, solicitud: { por: YO, motivo: 'Se capturó dos veces', en: `${a.hoyPrivada}T16:10:00.000Z` },
        }]
      })
      await page.goto('/solicitudes')
      const detalle = page.getByRole('region', { name: 'Detalle de la solicitud' })
      await expect(detalle).toContainText('Pidió admin.demo')
      await revisar(page, '13-propia-pendiente')
      await detalle.getByRole('button', { name: /^Aprobar/ }).click()
      await expect(page.getByText('Gasto 80 cancelado.')).toBeVisible()
      await page.getByRole('tab', { name: 'Historial' }).click()
      await expect(page.getByLabel('Solicitudes resueltas')).toContainText(MARCA)
    })

    test('el supervisor ve el Historial y no aprueba lo suyo; el cajero ni ve la pestaña (AC-14, AC-19, frames 15 y 16)', async ({ page }) => {
      const api = await entrar(page, 'super.norte', (a) => { a.resueltas = [...RESUELTAS]; a.solicitudesPendientes = 1; a.autorizable = false })
      await page.goto('/solicitudes')
      await expect(page.getByRole('region', { name: 'Detalle de la solicitud' })).toContainText('Lo autoriza el administrador: nadie autoriza lo que pidió o lo que cobró.')
      await revisar(page, '16-supervisor')
      await page.getByRole('tab', { name: 'Historial' }).click()
      await expect(page.getByLabel('Solicitudes resueltas')).toBeVisible()

      api.persona = null
      api.solicitudesPendientes = 0
      api.consultasHistorial = []
      await page.goto('/entrar')
      await page.getByLabel('Usuario').fill('caja.norte')
      await page.getByLabel('Contraseña').fill(CONTRASENA)
      await page.getByRole('button', { name: /^Entrar/ }).click()
      await expect(page).toHaveURL('/')
      await page.goto('/solicitudes?vista=historial')
      await expect(page.getByText('Mis solicitudes · Demo Norte')).toBeVisible()
      await expect(page.getByRole('tab')).toHaveCount(0)
      expect(api.consultasHistorial).toEqual([])
      await page.goto('/ticket/t0')
      await expect(page.getByRole('button', { name: 'Solicitar anulación' })).toBeVisible()
      await expect(page.getByRole('button', { name: 'Anular ticket' })).toHaveCount(0)
      await revisar(page, '15-cajero')
    })
  })
}

test('la casa: Suspender desde la ficha y desde la unidad, con su efecto', async ({ page }) => {
  const api = await entrar(page, 'admin.demo', (a) => { a.modalidad = 'por_unidad'; a.pagadoCasa = '2027-03'; a.sugeridos.u101 = SUGERIDO })
  await page.goto('/unidad/u101')
  await page.getByRole('button', { name: 'Suspender la casa UNO-A-101' }).click()
  const d = page.getByRole('dialog', { name: 'Suspender la casa UNO-A-101' })
  await expect(d).toContainText(/La casa se suspende hoy \(desde \w+ \d+\) y sus TAGs salen de la siguiente carga\./)
  await d.getByRole('textbox', { name: /Justificación/ }).fill('Se mudaron')
  await d.getByRole('radio', { name: 'Sin reembolso' }).click()
  await d.getByRole('button', { name: 'Suspender sin reembolso' }).click()
  await expect(page.getByText('Casa UNO-A-101 suspendida sin reembolso.')).toBeVisible()
  await expect(page.getByRole('heading', { name: /^Cuota de la casa/ })).toBeFocused()
  await expect(page.getByRole('button', { name: 'Reanudar casa UNO-A-101' })).toBeVisible()
  expect(api.solicitudesSuspension).toEqual([{ id: 'u101', cuerpo: { motivo: 'Se mudaron', reembolso: { montoCentavos: 0, sugeridoCentavos: 105000, enLineaCentavos: 0 } } }])
})

test('el ajuste del administrador sigue igual y sale en el Historial (frame 09)', async ({ page }) => {
  await entrar(page, 'admin.demo', (a) => {
    a.cierres.push({
      id: 'c1', fecha: '2026-12-04', saldoInicial: { centavos: 0, origen: 'captura', desdeCierre: null, diasSinCerrar: [] }, efectivoCobradoCentavos: 200000, gastosEfectivoCentavos: 0, ticketsEfectivo: 1, gastosRegistrados: 0,
      gastosCancelados: 0, contadoCentavos: 200000, retiroBancoCentavos: 50000, ajusteSaldoCentavos: 0, observaciones: null, cerradoPor: LUIS, cerradoEn: '2026-12-05T02:05:00.000Z', ajuste: null,
    })
  })
  await page.goto('/corte?dia=2026-12-04')
  await page.getByRole('button', { name: 'Meter o quitar dinero hoy' }).click()
  const d = page.getByRole('dialog', { name: /^Meter o quitar dinero hoy/ })
  await d.getByRole('button', { name: 'Quitar dinero' }).click()
  await page.locator('#ajuste-5000').fill('1')
  await d.getByLabel('Motivo (obligatorio)').fill('Faltó registrar cambio entregado')
  await revisar(page, '09-ajuste')
  await d.getByRole('button', { name: 'Quitar $50' }).click()
  await expect(page.getByText('Quitaste $50.')).toBeVisible()
  await page.goto('/solicitudes?vista=historial')
  await expect(page.getByRole('row', { name: /Quitar \$50 · corte del 4 dic 2026.*−\$50\.00/ })).toContainText(MARCA)
})
