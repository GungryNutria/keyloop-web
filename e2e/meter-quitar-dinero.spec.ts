import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { ApiFalsa, CONTRASENA, PERSONAS, type CierreFalso } from './api-falsa'
import { quieto } from './quieto'

// Meter o quitar dinero hoy: dos botones, qué billetes y cuánto queda. Personas y cifras inventadas. Último corte, mar 29 dic 2026: 100 de $1,000 y 1 de $200.
// Con CAPTURAS_METER=<carpeta> guarda las pantallas a 360 y 1366.

const [MAR, HOY] = ['2026-12-29', '2026-12-30']
const MOTIVO = 'Se trajo cambio para la caja.'
const piezas = (xs: [number, number][]) => xs.map(([denominacionCentavos, cantidad]) => ({ denominacionCentavos, cantidad }))
const quien = (usuario: string) => ({ id: PERSONAS[usuario]!.id, nombre: usuario })
function escenario(extra: Partial<CierreFalso> = {}) {
  const api = new ApiFalsa()
  api.hoyPrivada = HOY
  api.solicitudesPendientes = 0
  api.cobrosEfectivo = {}
  api.gastos = []
  api.cierres = [{
    id: `c-${MAR}`, fecha: MAR, saldoInicial: { centavos: 10_020_000, origen: 'arrastre', desdeCierre: '2026-12-28', diasSinCerrar: [] }, efectivoCobradoCentavos: 0, gastosEfectivoCentavos: 0, ticketsEfectivo: 0,
    gastosRegistrados: 0, gastosCancelados: 0, contadoCentavos: 10_020_000, retiroBancoCentavos: 0, ajusteSaldoCentavos: 0, observaciones: null, cerradoPor: quien('super.norte'), cerradoEn: `${MAR}T23:30:00.000Z`, ajuste: null,
    contadoDesglose: piezas([[100000, 100], [20000, 1]]), ...extra,
  }]
  return api
}
/** Una solicitud de ajuste de admin.demo ya aplicada, sin su movimiento guardado. */
function mia(ajuste: { ajusteCentavos: number; ajusteDesglose?: ReturnType<typeof piezas> }, motivo = MOTIVO) {
  const [persona, en] = [quien('admin.demo'), `${HOY}T14:00:00.000Z`]
  return {
    id: 'vieja', tipo: 'cierre_ajuste', estado: 'aprobada', ticketId: null, ticketFolio: null, ticketEstado: null, tagId: null, tagNumero: null, montoCentavos: ajuste.ajusteCentavos, descuento: null, gasto: null, suspension: null, reembolso: null,
    devolucionesEnLinea: [], devolucionPedida: null, devolucionAprobada: null, regresos: [], ticketTotalCentavos: null, autorizable: false, autoaprobada: true, motivoRechazo: null, motivo, solicitadaPor: persona, resueltaPor: persona,
    creadaEn: en, resueltaEn: en, cierreAjuste: { cierreId: `c-${MAR}`, cierreFecha: MAR, saldoCalculadoCentavos: 10_020_000, correccionCentavos: 0, movimientoCentavos: null, movimientoDesglose: null, ...ajuste },
  } as unknown as ApiFalsa['resueltas'][number]
}
/** Un ajuste de antes, de +$500, sin su movimiento guardado. */
function conHistorial() {
  const persona = quien('admin.demo')
  const en = `${HOY}T14:00:00.000Z`
  const api = escenario({ ajusteSaldoCentavos: 50000, ajusteDesglose: piezas([[50000, 1]]), ajuste: { motivo: 'Cambio de la semana.', solicitadoPor: persona, autorizoPor: persona, en }, version: 2 })
  api.resueltas = [mia({ ajusteCentavos: 50000 }, 'Cambio de la semana.')]
  return api
}
const SIN_DESGLOSE = { contadoDesglose: undefined }
const dialogo = (page: Page) => page.getByRole('dialog')
const boton = (page: Page, name: string) => dialogo(page).getByRole('button', { name, exact: true })
const casilla = (page: Page, d: number) => page.locator(`#ajuste-${d}`)
async function abrir(page: Page, api: ApiFalsa, usuario = 'admin.demo') {
  api.persona = null
  await api.instalar(page)
  await page.goto('/entrar')
  await page.getByLabel('Usuario').fill(usuario)
  await page.getByLabel('Contraseña').fill(CONTRASENA)
  await page.getByRole('button', { name: /^Entrar/ }).click()
  if (PERSONAS[usuario]!.privadas.length > 1) await page.getByRole('button', { name: 'Entrar a Demo Norte' }).click()
  await expect(page).toHaveURL('/')
  await page.goto(`/corte?dia=${MAR}`)
  await page.getByRole('button', { name: usuario === 'admin.demo' ? 'Meter o quitar dinero hoy' : 'Pedir ajuste de saldo' }).click()
  await expect(dialogo(page)).toContainText('Hay en la caja$')
}
async function escribir(page: Page, sentido: 'Meter' | 'Quitar', de: [number, number][], motivo = MOTIVO) {
  await boton(page, `${sentido} dinero`).click()
  for (const [d, n] of de) await casilla(page, d).fill(String(n))
  if (motivo) await page.getByLabel('Motivo (obligatorio)').fill(motivo)
}
async function revisar(page: Page) {
  await quieto(page)
  await expect.poll(() => page.evaluate(() => getComputedStyle(document.querySelector('.MuiDialog-container')!).opacity)).toBe('1')
  const r = await new AxeBuilder({ page }).analyze()
  expect(r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => v.id)).toEqual([])
  expect(await dialogo(page).evaluate((e) => [e, ...Array.from(e.querySelectorAll('*'))].filter((x) => x.scrollWidth > x.clientWidth + 1 && getComputedStyle(x).overflowX !== 'visible' && x.tagName !== 'INPUT' && x.tagName !== 'TEXTAREA').length)).toBe(0)
}

test('meter: se elige el botón, se escriben los billetes y se ve la cuenta', async ({ page }) => {
  const api = escenario()
  await abrir(page, api)
  await expect(dialogo(page).getByRole('heading', { level: 2 })).toHaveText('Meter o quitar dinero hoy')
  await expect(dialogo(page)).toContainText('Hay en la caja$100,200.00')
  // Antes de elegir no hay nada que guardar.
  await expect(dialogo(page).getByRole('button')).toHaveText(['Meter dinero', 'Quitar dinero', 'Volver Esc'])
  await escribir(page, 'Meter', [], '')
  await boton(page, 'Meter $0').click()
  await expect(page.locator('#ajuste-error')).toHaveText('Escribe cuántos billetes o monedas metes.')
  await expect(casilla(page, 100000)).toBeFocused()
  await casilla(page, 50000).fill('1')
  await expect(dialogo(page)).toContainText('Hay en la caja$100,200.00Metes+$500.00Queda$100,700.00')
  await boton(page, 'Meter $500').click()
  await expect(dialogo(page)).toContainText('Escribe el motivo.')
  await expect(page.getByLabel('Motivo (obligatorio)')).toBeFocused()
  expect(api.ajustesRecibidos).toEqual([])
  await page.getByLabel('Motivo (obligatorio)').fill(MOTIVO)
  await revisar(page)
  await boton(page, 'Meter $500').evaluate((b: HTMLElement) => { b.click(); b.click(); b.click() })
  await expect(page.getByText('Metiste $500.')).toBeVisible()
  await expect(dialogo(page)).toHaveCount(0)
  expect(api.ajustesRecibidos.map((a) => a.cuerpo)).toEqual([{ ajusteCentavos: 50000, ajusteDesglose: piezas([[50000, 1]]), motivo: MOTIVO, versionVista: 1 }])
  await expect(page.getByRole('region', { name: 'Cierre del día' })).toContainText('$100,700.00')
})

test('con el teclado: elegir, escribir y guardar', async ({ page }) => {
  const api = escenario()
  await abrir(page, api)
  await boton(page, 'Meter dinero').focus()
  await page.keyboard.press('Space')
  await expect(boton(page, 'Meter dinero')).toHaveAttribute('aria-pressed', 'true')
  await page.keyboard.press('Tab')
  await page.keyboard.press('Tab')
  await expect(casilla(page, 100000)).toBeFocused()
  await page.keyboard.press('Enter')
  await page.keyboard.type('2')
  await expect(casilla(page, 50000)).toHaveValue('2')
  await page.getByLabel('Motivo (obligatorio)').focus()
  await page.keyboard.type(MOTIVO)
  await page.keyboard.press('Tab')
  await page.keyboard.press('Tab')
  await expect(boton(page, 'Meter $1,000')).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.getByText('Metiste $1,000.')).toBeVisible()
  expect(api.ajustesRecibidos).toHaveLength(1)
})

test('quitar: solo lo que hay, con tope por pieza; se suma al ajuste y a la corrección de antes', async ({ page }) => {
  const api = escenario({
    ajusteSaldoCentavos: 100000, ajusteDesglose: piezas([[50000, 2]]), ajuste: { motivo: 'x', solicitadoPor: quien('admin.demo'), autorizoPor: quien('admin.demo'), en: `${HOY}T14:00:00.000Z` },
    correcciones: [{ id: 'k1', montoCentavos: -20000, desglose: piezas([[20000, -1]]), motivo: 'x', corrigio: quien('admin.demo'), en: `${HOY}T15:00:00.000Z` }], version: 3,
  })
  await abrir(page, api)
  await expect(dialogo(page)).toContainText('Hay en la caja$101,000.00')
  await escribir(page, 'Quitar', [[50000, 3]])
  await expect(casilla(page, 20000)).toHaveCount(0)
  await expect(dialogo(page).getByRole('alert')).toHaveText('Solo hay 2')
  await expect(dialogo(page)).toContainText('Queda—')
  await boton(page, 'Quitar $1,500').click()
  await expect(casilla(page, 50000)).toBeFocused()
  expect(api.ajustesRecibidos).toEqual([])
  await casilla(page, 50000).fill('1')
  await expect(dialogo(page)).toContainText('Quitas−$500.00Queda$100,500.00')
  await revisar(page)
  await boton(page, 'Quitar $500').click()
  await expect(page.getByText('Quitaste $500.')).toBeVisible()
  expect(api.ajustesRecibidos[0]!.cuerpo).toEqual({ ajusteCentavos: 50000, ajusteDesglose: piezas([[50000, 1]]), motivo: MOTIVO, versionVista: 3 })
})

test('hay en la caja cuenta lo de hoy, y no se quita lo que ya salió', async ({ page }) => {
  const api = escenario()
  api.cobrosEfectivo = { [HOY]: { centavos: 30000, tickets: 1 } }
  api.gastos = [{ id: 'g1', folio: 1, montoCentavos: 100000, concepto: 'Focos', autorizo: null, estado: 'registrado', registradoPor: quien('super.norte'), creadoEn: `${HOY}T15:12:00.000Z`, cancelacion: null, dia: HOY }]
  await abrir(page, api)
  await expect(dialogo(page)).toContainText('Hay en la caja$99,500.00')
  await expect(dialogo(page)).toContainText('Último corte $100,200.00 · Cobros, gastos y devoluciones en efectivo después −$700.00')
  await escribir(page, 'Quitar', [[100000, 100]])
  await expect(dialogo(page).getByRole('alert')).toHaveText('Solo hay $99,500 en la caja: no se puede quitar más.')
  await boton(page, 'Quitar $100,000').click()
  await expect(casilla(page, 100000)).toBeFocused()
  expect(api.ajustesRecibidos).toEqual([])
})

test('corte sin desglose: mismas denominaciones, se manda solo el monto sumado al de antes, y el tope es el total', async ({ page }) => {
  const api = escenario({ ...SIN_DESGLOSE, ajusteSaldoCentavos: -10_000_000 })
  await abrir(page, api)
  await expect(dialogo(page)).toContainText('Hay en la caja$200.00')
  await escribir(page, 'Quitar', [[50000, 1]])
  await expect(dialogo(page)).toContainText('aquí se guarda solo el total, no los billetes.')
  await expect(dialogo(page).getByRole('alert')).toHaveText('Solo hay $200 en la caja: no se puede quitar más.')
  await escribir(page, 'Meter', [[50000, 1]])
  await expect(dialogo(page)).toContainText('Queda$700.00')
  await boton(page, 'Meter $500').click()
  await expect(page.getByText('Metiste $500.')).toBeVisible()
  expect(api.ajustesRecibidos.map((a) => a.cuerpo)).toEqual([{ ajusteCentavos: -9_950_000, motivo: MOTIVO, versionVista: 1 }])
})

test('otra persona metió dinero con la ventana abierta: su movimiento no se borra', async ({ page }) => {
  const api = escenario()
  await abrir(page, api)
  await escribir(page, 'Meter', [[50000, 1]])
  Object.assign(api.cierres[0]!, { ajusteSaldoCentavos: 20000, ajusteDesglose: piezas([[20000, 1]]), version: 2, ajuste: { motivo: 'Otro', solicitadoPor: quien('super.norte'), autorizoPor: quien('super.norte'), en: `${HOY}T14:00:00.000Z` } })
  await boton(page, 'Meter $500').click()
  await expect(dialogo(page).getByRole('alert')).toContainText('La caja cambió y tu movimiento no se guardó.')
  await expect(dialogo(page).getByRole('alert')).toBeFocused()
  expect(api.ajustesRecibidos).toEqual([])
  // Lo escrito se conserva, contra la cuenta nueva.
  await expect(dialogo(page)).toContainText('Hay en la caja$100,400.00Metes+$500.00Queda$100,900.00')
  await boton(page, 'Meter $500').click()
  await expect(page.getByText('Metiste $500.')).toBeVisible()
  expect(api.ajustesRecibidos.map((a) => a.cuerpo)).toEqual([{ ajusteCentavos: 70000, ajusteDesglose: piezas([[50000, 1], [20000, 1]]), motivo: MOTIVO, versionVista: 2 }])
})

test('se perdió la respuesta: se relee y no se guarda dos veces', async ({ page }) => {
  const api = escenario()
  await abrir(page, api)
  await escribir(page, 'Meter', [[50000, 1]])
  api.pierdeRespuesta = /POST .*\/ajuste$/
  await boton(page, 'Meter $500').click()
  await expect(page.getByText('Metiste $500.')).toBeVisible()
  expect(api.ajustesRecibidos).toHaveLength(1)
  expect(api.cierres[0]!.ajusteSaldoCentavos).toBe(50000)
})

test('sin red: antes de salir dice que no se guardó; si se cortó al mandar, solo se reintenta lo mismo', async ({ page }) => {
  const api = escenario()
  await abrir(page, api)
  await escribir(page, 'Meter', [[50000, 1]])
  api.sinRed = /\/cierres\//
  await boton(page, 'Meter $500').click()
  await expect(dialogo(page).getByRole('alert')).toHaveText('No se pudo conectar. No se guardó nada. Revisa la conexión e intenta otra vez.')
  api.sinRed = /POST .*\/ajuste$/
  await boton(page, 'Meter $500').click()
  await expect(dialogo(page).getByRole('alert')).toContainText('No sabemos si se guardó tu movimiento.')
  await revisar(page)
  api.sinRed = null
  await boton(page, 'Reintentar').click()
  await expect(page.getByText('Metiste $500.')).toBeVisible()
  expect(api.ajustesRecibidos).toHaveLength(1)
  expect(api.cierres[0]!.ajusteSaldoCentavos).toBe(50000)
})

for (const sin of [false, true]) {
  test(`el supervisor pide quitar y quien autoriza ve qué sale y cuánto queda${sin ? ', sin desglose' : ''}`, async ({ page, browser }) => {
    test.slow()
    // Ya había +$1,000: el ajuste acumulado queda en +$800, pero lo que se pide es quitar $200.
    const api = escenario({ ajusteSaldoCentavos: 100000, ...(sin ? SIN_DESGLOSE : { ajusteDesglose: piezas([[100000, 1]]) }) })
    await abrir(page, api, 'super.norte')
    await escribir(page, 'Quitar', [[20000, 1]])
    await expect(dialogo(page)).toContainText('QuedaCuando se autorice$101,000.00')
    await boton(page, 'Pedir quitar $200').click()
    await expect(page.getByText('Pediste quitar $200. Un administrador lo autoriza en Solicitudes.')).toBeVisible()
    expect(api.ajustesRecibidos[0]!.cuerpo).toMatchObject({ ajusteCentavos: 80000 })
    const contexto = await browser.newContext({ locale: 'es-MX', timezoneId: 'America/Monterrey', baseURL: test.info().project.use.baseURL })
    const otra = await contexto.newPage()
    api.persona = null
    await api.instalar(otra)
    await otra.goto('/entrar')
    await otra.getByLabel('Usuario').fill('admin.demo')
    await otra.getByLabel('Contraseña').fill(CONTRASENA)
    await otra.getByRole('button', { name: /^Entrar/ }).click()
    await otra.getByRole('button', { name: 'Entrar a Demo Norte' }).click()
    await expect(otra).toHaveURL('/')
    await otra.goto('/solicitudes')
    const detalle = otra.getByRole('region', { name: 'Detalle de la solicitud' })
    await expect(detalle).toContainText('Quitar $200')
    await expect(detalle).toContainText(sin ? 'solo se guarda el total.' : 'Con: 1 billete de $200.')
    await expect(detalle).toContainText('Hay en la caja $101,200.00 · Queda $101,000.00')
    await expect(otra.getByRole('listbox', { name: 'Solicitudes pendientes' })).toContainText('Quitar $200')
    await contexto.close()
  })
}

const DE_OTRO = { ajusteSaldoCentavos: 20000, ajusteDesglose: piezas([[20000, 1]]), version: 2, ajuste: { motivo: 'Otro', solicitadoPor: quien('super.norte'), autorizoPor: quien('super.norte'), en: `${HOY}T14:00:00.000Z` } }
/** La API guarda, pero se pierde la respuesta y la red se cae: tampoco se puede releer. */
async function guardaYSeVaLaRed(page: Page, api: ApiFalsa, accion: string) {
  api.pierdeRespuesta = /POST .*\/ajuste$/
  await page.route('**/cierres/*/ajuste', (ruta) => { api.sinRed = /GET .*\/(cierres|solicitudes)/; return ruta.fallback() }, { times: 1 })
  await boton(page, accion).click()
  await expect(dialogo(page).getByRole('alert')).toContainText(/no sabemos si se guardó/i)
  api.pierdeRespuesta = null
}
const reabrir = (page: Page, usuario = 'admin.demo') => page.getByRole('button', { name: usuario === 'admin.demo' ? 'Meter o quitar dinero hoy' : 'Pedir ajuste de saldo' }).click()

for (const como of ['cerrar y abrir', 'cambiar de pantalla', 'recargar'] as const) {
  test(`se guardó y no se supo; ${como}: no se escribe otro hasta comprobarlo, y se dice que sí se guardó`, async ({ page }) => {
    const api = escenario()
    await abrir(page, api)
    await escribir(page, 'Quitar', [[100000, 1]])
    await guardaYSeVaLaRed(page, api, 'Quitar $1,000')
    if (como === 'cerrar y abrir') await page.context().setOffline(true)
    // Vuelve la red, pero todavía no se puede comprobar.
    else api.sinRed = /GET .*\/solicitudes/
    await dialogo(page).getByRole('button', { name: 'Cerrar' }).last().click()
    await expect(dialogo(page)).toHaveCount(0)
    if (como === 'cambiar de pantalla') {
      await page.getByRole('link', { name: 'Inventario' }).click()
      await page.goBack()
    }
    if (como === 'recargar') await page.reload()
    await reabrir(page)
    await expect(dialogo(page).getByRole('alert')).toContainText('No sabemos si se guardó tu movimiento.Quitar $1,000 · corte del 29 dic 2026 · Motivo: Se trajo cambio')
    await expect(dialogo(page)).toContainText('No hay conexión. Lo comprobamos solos cuando vuelva.')
    await expect(boton(page, 'Quitar dinero')).toHaveCount(0)
    await expect(dialogo(page).getByRole('checkbox')).toHaveCount(0)
    await expect(dialogo(page)).not.toContainText(/no se guardó|otra persona/i)
    await revisar(page)
    api.sinRed = null
    await page.context().setOffline(false)
    await page.evaluate(() => window.dispatchEvent(new Event('online')))
    await expect(dialogo(page).getByRole('alert')).toContainText('Sí se guardó tu movimiento.')
    await expect(dialogo(page).getByRole('alert')).toContainText('Ya está en la caja: no lo repitas.')
    await revisar(page)
    expect(api.ajustesRecibidos).toHaveLength(1)
    expect(api.cierres[0]!.ajusteSaldoCentavos).toBe(-100000)
    // Ya se sabe: el siguiente se cuenta contra lo que de verdad hay.
    await boton(page, 'Escribir otro').click()
    await expect(dialogo(page)).toContainText('Hay en la caja$99,200.00')
  })
}

test('no llegó y otra persona movió la caja: se comprueba, se dice que no se guardó y se puede hacer otra vez', async ({ page }) => {
  const api = escenario()
  await abrir(page, api)
  await escribir(page, 'Meter', [[50000, 1]])
  api.sinRed = /POST .*\/ajuste$/
  await boton(page, 'Meter $500').click()
  await expect(boton(page, 'Reintentar')).toBeVisible()
  Object.assign(api.cierres[0]!, DE_OTRO)
  api.sinRed = null
  await boton(page, 'Reintentar').click()
  await expect(dialogo(page).getByRole('alert')).toContainText('No se guardó tu movimiento.')
  await revisar(page)
  expect(api.ajustesRecibidos).toEqual([])
  await boton(page, 'Escribir otro').click()
  await expect(dialogo(page)).toContainText('Hay en la caja$100,400.00')
  await escribir(page, 'Meter', [[50000, 1]])
  await boton(page, 'Meter $500').click()
  await expect(page.getByText('Metiste $500.')).toBeVisible()
  expect(api.cierres[0]!.ajusteSaldoCentavos).toBe(70000)
})

test('se guardó, no se supo y luego otra persona movió la caja: se dice que sí se guardó', async ({ page }) => {
  const api = escenario()
  await abrir(page, api)
  await escribir(page, 'Meter', [[50000, 1]])
  await guardaYSeVaLaRed(page, api, 'Meter $500')
  Object.assign(api.cierres[0]!, DE_OTRO, { ajusteSaldoCentavos: 70000, ajusteDesglose: piezas([[50000, 1], [20000, 1]]), version: 3 })
  api.sinRed = null
  await boton(page, 'Reintentar').click()
  await expect(page.getByText('Metiste $500.')).toBeVisible()
  expect(api.ajustesRecibidos).toHaveLength(1)
  expect(api.cierres[0]!.ajusteSaldoCentavos).toBe(70000)
})

test('no aparece todavía: dice dónde revisar, y solo con «Ya revisé» se escribe otro', async ({ page }) => {
  const api = escenario()
  await abrir(page, api)
  await escribir(page, 'Meter', [[50000, 1]])
  api.sinRed = /POST .*\/ajuste$/
  await boton(page, 'Meter $500').click()
  await expect(dialogo(page)).toContainText('Todavía no aparece. Toca «Reintentar»: no se guarda dos veces.')
  await expect(dialogo(page).getByRole('link', { name: 'Solicitudes › Historial' })).toHaveAttribute('href', '/solicitudes?vista=historial')
  await expect(boton(page, 'Escribir otro')).toHaveCount(0)
  await revisar(page)
  await dialogo(page).getByRole('checkbox', { name: 'Ya revisé y mi movimiento no se guardó.' }).check()
  await boton(page, 'Escribir otro').click()
  await expect(boton(page, 'Meter dinero')).toBeVisible()
  // La duda se borró: al abrir de nuevo ya no sale.
  await page.keyboard.press('Escape')
  await reabrir(page)
  await expect(boton(page, 'Meter dinero')).toBeVisible()
})

test('la caja cambió por otro movimiento de la misma persona: no culpa a nadie más y pide confirmar', async ({ page }) => {
  const api = escenario()
  await abrir(page, api)
  await escribir(page, 'Quitar', [[100000, 1]])
  Object.assign(api.cierres[0]!, { ajusteSaldoCentavos: -100000, ajusteDesglose: piezas([[100000, -1]]), version: 2, ajuste: { motivo: MOTIVO, solicitadoPor: quien('admin.demo'), autorizoPor: quien('admin.demo'), en: `${HOY}T14:00:00.000Z`, movimientoCentavos: -100000, movimientoDesglose: piezas([[100000, -1]]) } })
  await boton(page, 'Quitar $1,000').click()
  await expect(dialogo(page).getByRole('alert')).toContainText(`Antes se guardó otro tuyo: Quitar $1,000 · ${MOTIVO}`)
  await expect(boton(page, 'Quitar $1,000')).toBeDisabled()
  await dialogo(page).getByRole('checkbox', { name: 'Ya revisé: este es otro movimiento.' }).check()
  await expect(boton(page, 'Quitar $1,000')).toBeEnabled()
  expect(api.ajustesRecibidos).toEqual([])
})

test('el primer envío llegó tarde y la API contesta que las cifras cambiaron: se dice que se guardó', async ({ page }) => {
  const api = escenario()
  await abrir(page, api)
  await escribir(page, 'Meter', [[50000, 1]])
  await page.route('**/cierres/*/ajuste', (ruta) => {
    api.resueltas = [mia({ ajusteCentavos: 50000, ajusteDesglose: piezas([[50000, 1]]) })]
    Object.assign(api.cierres[0]!, { ajusteSaldoCentavos: 50000, ajusteDesglose: piezas([[50000, 1]]), version: 2, ajuste: { motivo: MOTIVO, solicitadoPor: quien('admin.demo'), autorizoPor: quien('admin.demo'), en: `${HOY}T14:00:00.000Z` } })
    return ruta.fallback()
  })
  await boton(page, 'Meter $500').click()
  await expect(page.getByText('Metiste $500.')).toBeVisible()
  expect(api.ajustesRecibidos).toHaveLength(1)
  expect(api.cierres[0]!.ajusteSaldoCentavos).toBe(50000)
})

test('supervisor: su solicitud llegó tarde y la API dice que ya hay una pendiente; se le dice que es la suya', async ({ page }) => {
  const api = escenario()
  await abrir(page, api, 'super.norte')
  await escribir(page, 'Quitar', [[100000, 1]])
  await page.route('**/cierres/*/ajuste', (ruta) => {
    api.ajustePendiente = { cierreId: `c-${MAR}`, ajusteCentavos: -100000, ajusteDesglose: piezas([[100000, -1]]), motivo: MOTIVO, por: quien('super.norte'), en: `${HOY}T15:00:00.000Z` }
    return ruta.fallback()
  })
  await boton(page, 'Pedir quitar $1,000').click()
  await expect(page.getByText('Pediste quitar $1,000. Un administrador lo autoriza en Solicitudes.')).toBeVisible()
  await expect(dialogo(page)).toHaveCount(0)
})

test('supervisor: la pendiente es de otra persona; no se le dice que es la suya', async ({ page }) => {
  const api = escenario()
  await abrir(page, api, 'super.norte')
  await escribir(page, 'Quitar', [[100000, 1]])
  api.ajustePendiente = { cierreId: `c-${MAR}`, ajusteCentavos: -100000, ajusteDesglose: piezas([[100000, -1]]), motivo: MOTIVO, por: { id: 'u99', nombre: 'super.sur' }, en: `${HOY}T15:00:00.000Z` }
  await boton(page, 'Pedir quitar $1,000').click()
  await expect(dialogo(page).getByRole('alert')).toHaveText('Este cierre ya tiene un ajuste de saldo pendiente de autorizar.')
  await expect(boton(page, 'Pedir quitar $1,000')).toBeVisible()
})

test('se pidió quitar y el dinero ya salió: no alcanza y no se ofrece aprobar', async ({ page }) => {
  const api = escenario()
  await abrir(page, api)
  api.ajustePendiente = { cierreId: `c-${MAR}`, ajusteCentavos: -10_000_000, ajusteDesglose: piezas([[100000, -100]]), motivo: 'Al banco.', por: quien('super.norte'), en: `${HOY}T15:00:00.000Z` }
  api.gastos = [{ id: 'g1', folio: 1, montoCentavos: 900000, concepto: 'Portón', autorizo: null, estado: 'registrado', registradoPor: quien('super.norte'), creadoEn: `${HOY}T15:12:00.000Z`, cancelacion: null, dia: HOY }]
  await page.goto('/solicitudes')
  const detalle = page.getByRole('region', { name: 'Detalle de la solicitud' })
  await expect(detalle.getByRole('alert')).toHaveText('No alcanza el efectivo.Hay $91,200.00 en la caja y se pide quitar $100,000.00. No se puede aprobar.Leer otra vez')
  await expect(detalle).not.toContainText('Queda')
  await expect(detalle.getByRole('button', { name: /^Aprobar/ })).toHaveCount(0)
  await expect(detalle.getByRole('button', { name: /^Rechazar/ })).toBeVisible()
  await page.getByRole('listbox', { name: 'Solicitudes pendientes' }).focus()
  await page.waitForTimeout(700)
  await page.keyboard.press('Enter')
  await page.waitForTimeout(300)
  expect(api.aprobadas).toEqual([])
  // Se canceló el gasto: al leer otra vez, alcanza.
  api.gastos = []
  await detalle.getByRole('button', { name: 'Leer otra vez' }).click()
  await expect(detalle.getByRole('button', { name: /^Aprobar/ })).toBeVisible()
  await expect(detalle).toContainText('Queda $200.00')
})

test('el Historial dice cada movimiento, no el acumulado; en los de antes, que es el acumulado', async ({ page }) => {
  const api = conHistorial()
  await abrir(page, api)
  await escribir(page, 'Quitar', [[100000, 2]], 'Se llevó al banco.')
  await boton(page, 'Quitar $2,000').click()
  await expect(page.getByText('Quitaste $2,000.')).toBeVisible()
  await expect(dialogo(page)).toHaveCount(0)
  await page.getByRole('button', { name: 'Meter o quitar dinero hoy' }).click()
  await escribir(page, 'Meter', [[20000, 2]])
  await boton(page, 'Meter $400').click()
  await expect(page.getByText('Metiste $400.')).toBeVisible()
  const ficha = page.getByRole('region', { name: 'Cierre del día' })
  await expect(ficha).toContainText(`Ajuste acumuladoLo que se ha metido y quitado, sumado. Lo último: Meter $400. Motivo: ${MOTIVO}`)
  await expect(ficha).toContainText('−$1,100.00')
  for (const [ancho, alto] of [[1366, 768], [360, 740]] as const) {
    await page.setViewportSize({ width: ancho, height: alto })
    await page.goto('/solicitudes?vista=historial')
    const filas = ancho === 1366 ? page.getByRole('table', { name: 'Solicitudes resueltas' }).locator('tbody tr') : page.getByRole('list', { name: 'Solicitudes resueltas' }).getByRole('listitem')
    await expect(filas).toHaveCount(3)
    await expect(filas.nth(0)).toContainText(/Meter \$400 · corte del 29 dic 2026.*\+\$400\.00/)
    await expect(filas.nth(1)).toContainText(/Quitar \$2,000 · corte del 29 dic 2026.*−\$2,000\.00/)
    await expect(filas.nth(2)).toContainText(/Ajuste acumulado · corte del 29 dic 2026.*\+\$500\.00/)
    await quieto(page)
    const r = await new AxeBuilder({ page }).exclude('button[aria-controls="cajon-principal"]').analyze()
    expect(r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => v.id)).toEqual([])
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(ancho)
    if (process.env.CAPTURAS_METER) await page.screenshot({ path: `${process.env.CAPTURAS_METER}/5-historial-${ancho}.png`, fullPage: true })
  }
})

test('capturas', async ({ browser }) => {
  const carpeta = process.env.CAPTURAS_METER
  test.skip(!carpeta, 'Solo con CAPTURAS_METER=<carpeta>')
  test.setTimeout(240_000)
  const CASOS: [string, () => ApiFalsa, (p: Page) => Promise<void>][] = [
    ['0-elegir', escenario, async () => {}],
    ['1-meter', escenario, (p) => escribir(p, 'Meter', [[50000, 1]])],
    ['2-quitar', escenario, (p) => escribir(p, 'Quitar', [[100000, 2]], 'Se llevó al banco.')],
    ['3-tope', escenario, (p) => escribir(p, 'Quitar', [[20000, 3]], 'Se llevó al banco.')],
    ['4-sin-desglose', () => escenario(SIN_DESGLOSE), (p) => escribir(p, 'Meter', [[50000, 1]])],
  ]
  for (const [width, height] of [[360, 740], [1366, 768]] as const) {
    for (const [nombre, api, hacer] of CASOS) {
      const contexto = await browser.newContext({ locale: 'es-MX', timezoneId: 'America/Monterrey', viewport: { width, height }, reducedMotion: 'reduce', baseURL: test.info().project.use.baseURL })
      const page = await contexto.newPage()
      await abrir(page, api())
      await hacer(page)
      await revisar(page)
      const alto = await dialogo(page).locator('.MuiDialogContent-root').evaluate((e) => e.scrollHeight - e.clientHeight)
      await page.setViewportSize({ width, height: height + Math.max(0, alto) + (alto > 0 && width > 600 ? 40 : 0) })
      await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur())
      await page.screenshot({ path: `${carpeta}/${nombre}-${width}.png` })
      await contexto.close()
    }
  }
})
