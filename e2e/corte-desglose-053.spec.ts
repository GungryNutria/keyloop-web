import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { ApiFalsa, CONTRASENA, PERSONAS, type CierreFalso, type GastoFalso } from './api-falsa'
import { reporteF1 } from './reporte-f1'
import { quieto } from './quieto'

// Spec 053: corte de caja por billetes y monedas (`/corte/contar`), retiro para corte y corte del cajero. Diseño: docs/diseno/053.
// Escenario ficticio, mar 29 dic 2026 en Demo Norte (America/Monterrey):
//   saldo inicial 1,215.50 + efectivo 9,550.00 − gastos 1,325.50 = esperado 9,440.00
//   contado 9,390.00 (faltan 50.00) − retiro 7,400.00 = saldo a continuar 1,990.00
// Con CAPTURAS_053=<carpeta> guarda las pantallas a 1366, 1180 y 390.

const AYER = '2026-12-28'
const HOY = '2026-12-29'
const MANANA = '2026-12-30'
const TODAS = [100000, 50000, 20000, 10000, 5000, 2000, 1000, 500, 200, 100, 50]
const CONTADO = [2, 10, 6, 7, 5, 4, 8, 11, 8, 7, 4]
const RETIRO = [2, 10, 2]
const RECIBE = 'Laura Muestra'
const OBS = 'Faltan $50; se revisa mañana con la caja.'
const MOTIVO = 'Apareció un billete de $50 atrás del cajón.'
const filas = (cuantas: number[]) => TODAS.map((d, i) => ({ denominacionCentavos: d, cantidad: cuantas[i] ?? 0 })).filter((x) => x.cantidad !== 0)
const CUERPO = {
  fecha: HOY, esperadoCentavos: 944000, contadoCentavos: 939000, retiroBancoCentavos: 740000, contadoDesglose: filas(CONTADO), retiroDesglose: filas(RETIRO), retiroRecibe: RECIBE, observaciones: OBS,
}

const quien = (usuario: string) => ({ id: PERSONAS[usuario]!.id, nombre: usuario })
const gasto = (folio: number, montoCentavos: number, concepto: string, usuario: string): GastoFalso => ({
  id: `g${folio}`, folio, montoCentavos, concepto, autorizo: null, estado: 'registrado', registradoPor: quien(usuario), creadoEn: `${HOY}T15:12:00.000Z`, cancelacion: null, dia: HOY,
})
const cierre = (fecha: string, extra: Partial<CierreFalso>): CierreFalso => ({
  id: `c-${fecha}`, fecha, saldoInicial: { centavos: 121550, origen: 'arrastre', desdeCierre: '2026-12-27', diasSinCerrar: [] }, efectivoCobradoCentavos: 0, gastosEfectivoCentavos: 0,
  ticketsEfectivo: 0, gastosRegistrados: 0, gastosCancelados: 0, contadoCentavos: 121550, retiroBancoCentavos: 0, ajusteSaldoCentavos: 0, observaciones: null, cerradoPor: quien('super.norte'),
  cerradoEn: `${fecha}T23:00:00.000Z`, ajuste: null, ...extra,
})
const cierreDeHoy = (extra: Partial<CierreFalso> = {}) => cierre(HOY, {
  saldoInicial: { centavos: 121550, origen: 'arrastre', desdeCierre: AYER, diasSinCerrar: [] }, efectivoCobradoCentavos: 955000, gastosEfectivoCentavos: 132550, ticketsEfectivo: 14, gastosRegistrados: 3,
  contadoCentavos: 939000, retiroBancoCentavos: 740000, contadoDesglose: filas(CONTADO), retiroDesglose: filas(RETIRO), retiroRecibe: RECIBE, observaciones: OBS, cerradoEn: '2026-12-30T03:03:00.000Z', ...extra,
})
const ANULADOS = {
  filas: [{
    en: `${HOY}T17:20:00.000Z`, hora: '11:20', usuario: quien('caja.norte'), motivo: 'Se cobraron 5 meses y solo eran 2',
    anulado: { ticketId: 't98', folio: 98, dia: AYER, totalCentavos: 50000, metodo: 'tarjeta' }, nuevo: { ticketId: 't101', folio: 101, totalCentavos: 70000 }, diferenciaCentavos: 20000, diferenciaMetodo: 'tarjeta',
  }],
  porUsuario: [{ usuario: quien('caja.norte'), veces: 1, devueltoCentavos: 0, cobradoCentavos: 20000 }], total: { veces: 1, devueltoCentavos: 0, cobradoCentavos: 20000 },
}

function escenario() {
  const api = new ApiFalsa()
  api.hoyPrivada = HOY
  api.solicitudesPendientes = 0
  api.gastos = [gasto(41, 18000, 'Garrafones de agua', 'caja.norte'), gasto(42, 64550, 'Material de limpieza', 'caja.norte'), gasto(43, 50000, 'Reparación de la pluma', 'super.norte')]
  api.cobrosEfectivo = { [HOY]: { centavos: 955000, tickets: 14 } }
  api.cierres = [cierre(AYER, {})]
  api.anuladosSinAutorizacion = ANULADOS as unknown as typeof api.anuladosSinAutorizacion
  return api
}

async function entrar(page: Page, usuario: string, api = escenario()) {
  api.persona = null
  await api.instalar(page)
  await page.goto('/entrar')
  await page.getByLabel('Usuario').fill(usuario)
  await page.getByLabel('Contraseña').fill(CONTRASENA)
  await page.getByRole('button', { name: /^Entrar/ }).click()
  if (PERSONAS[usuario]!.privadas.length > 1) await page.getByRole('button', { name: 'Entrar a Demo Norte' }).click()
  await expect(page).toHaveURL('/')
  return api
}

const panel = (page: Page) => page.getByRole('region', { name: 'Cierre del día' })
const cuenta = (page: Page) => page.getByRole('region', { name: 'Cuenta del corte' })
const retiro = (page: Page) => page.getByRole('region', { name: 'Retiro para corte' })
const dialogo = (page: Page) => page.getByRole('dialog')
const casilla = (page: Page, d: number) => page.locator(`#contado-${d}`)
const sale = (page: Page, d: number) => page.locator(`#retiro-${d}`)
const observaciones = (page: Page) => page.locator('#cierre-observaciones')
const revisar = (page: Page) => page.getByRole('button', { name: 'Revisar cierre' }).click()
const cerrar = (page: Page) => dialogo(page).getByRole('button', { name: 'Cerrar el día' }).click()
const conteosGuardados = (page: Page) => page.evaluate(() => Object.keys(sessionStorage).filter((k) => k.startsWith('caja.conteo.')))

/** Con el teclado, como se usa: cada Enter pasa a la siguiente. */
async function contar(page: Page, cuantas = CONTADO) {
  await casilla(page, 100000).focus()
  for (const n of cuantas) { await page.keyboard.type(String(n)); await page.keyboard.press('Enter') }
}
async function retirar(page: Page, { nombre = RECIBE, cuantas = RETIRO } = {}) {
  await page.getByRole('button', { name: 'Agregar retiro' }).click()
  await expect(sale(page, 100000)).toBeFocused()
  for (const n of cuantas) { await page.keyboard.type(String(n)); await page.keyboard.press('Enter') }
  await page.getByLabel('Nombre de quien lo recibe').fill(nombre)
}
async function contarTodo(page: Page) {
  await page.goto('/corte/contar')
  await contar(page)
  await retirar(page)
  await observaciones(page).fill(OBS)
}

async function sinFades(page: Page) {
  await expect.poll(() => page.evaluate(() =>
    Array.from(document.querySelectorAll('.MuiDialog-container, .MuiBackdrop-root:not(.MuiBackdrop-invisible)'), (e) => getComputedStyle(e).opacity).every((o) => o === '1'))).toBe(true)
}
/** Sin el botón del menú del celular, que ya falla `label-content-name-mismatch` en toda la app. */
async function sinViolacionesGraves(page: Page) {
  await quieto(page)
  await sinFades(page)
  await quieto(page)
  const r = await new AxeBuilder({ page }).exclude('button[aria-controls="cajon-principal"]').analyze()
  expect(r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'), JSON.stringify(r.violations.map((v) => [v.id, v.nodes[0]?.html]))).toEqual([])
}

test.describe('Spec 053: contar la caja y cerrar', () => {
  test('AC-1: 3 billetes de $200 y 50 monedas de $5 son $850.00, y lo que falta por contar se dice', async ({ page }) => {
    const api = await entrar(page, 'super.norte')
    await page.goto('/corte')
    await panel(page).getByRole('link', { name: 'Contar y cerrar el día' }).click()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Contar la caja · mar 29 dic 2026')
    await expect(page.getByRole('navigation', { name: 'Ruta' })).toHaveText('Corte de caja / Contar y cerrar')
    await expect(casilla(page, 100000)).toBeFocused()
    await expect(retiro(page)).toContainText('Primero termina de contar.')
    await casilla(page, 20000).fill('3')
    await casilla(page, 500).fill('50')
    await expect(cuenta(page)).toContainText('Contado$850.00')
    await expect(cuenta(page)).toContainText('Diferencia9 sin contar')
    await expect(cuenta(page)).toContainText('Saldo a continuarPara mañana—')
    // Vacía no es cero.
    await revisar(page)
    await expect(page.getByRole('alert')).toHaveText('Faltan por contar: $1,000, $500, $100, $50, $20, $10, $2, $1 y 50¢.')
    await expect(casilla(page, 100000)).toBeFocused()
    await expect(casilla(page, 100000)).toHaveAttribute('aria-invalid', 'true')
    await sinViolacionesGraves(page)
    await page.getByRole('button', { name: 'Poner 0 en las vacías' }).click()
    await expect(casilla(page, 50)).toHaveValue('0')
    await expect(casilla(page, 20000)).toHaveValue('3')
    await expect(cuenta(page)).toContainText('Faltan $8,590.00')
    expect(api.cierresRecibidos).toEqual([])
  })

  test('AC-2: se cierra con retiro; el desglose manda, mañana arranca con lo que quedó y el conteo guardado se borra', async ({ page }) => {
    const api = await entrar(page, 'super.norte')
    await contarTodo(page)
    await expect(cuenta(page)).toContainText('Contado$9,390.00')
    await expect(cuenta(page)).toContainText('DiferenciaFaltan $50.00')
    await expect(cuenta(page)).toContainText('Retiro para corte$7,400.00')
    await expect(cuenta(page)).toContainText('Saldo a continuarPara mañana$1,990.00')
    await sinViolacionesGraves(page)
    expect(await conteosGuardados(page)).toHaveLength(1)
    await revisar(page)
    await expect(dialogo(page).getByRole('button', { name: 'Volver' })).toBeFocused()
    await expect(dialogo(page)).toContainText('Retiro para corteLo recibe Laura Muestra$7,400.00')
    await expect(dialogo(page)).toContainText('Mañana arranca con $1,990.00 de saldo inicial.')
    await expect(dialogo(page).getByRole('table', { name: 'Billetes y monedas' }).getByRole('row').nth(1)).toHaveText('$1,0002−20')
    await sinViolacionesGraves(page)
    await cerrar(page)
    await expect(page.getByRole('status').filter({ hasText: 'Día 29 dic 2026 cerrado. Saldo a continuar: $1,990.00.' })).toBeVisible()
    await expect(page).toHaveURL(`/corte?dia=${HOY}`)
    await expect(panel(page).getByRole('heading', { name: 'Cierre del día' })).toBeFocused()
    expect(api.cierresRecibidos).toEqual([CUERPO])
    await expect(panel(page)).toContainText('Lo recibió Laura Muestra')
    await expect(panel(page)).toContainText('Saldo a continuarContado − retiro$1,990.00')
    await expect(page.locator('body')).not.toContainText(/banco/i)
    expect(await conteosGuardados(page)).toEqual([])
    await sinViolacionesGraves(page)

    api.hoyPrivada = MANANA
    await page.goto('/corte')
    await expect(panel(page).locator('[data-cifra="saldoInicial"]')).toHaveText(/^Saldo inicial.*\$1,990\.00$/)
  })

  test('AC-3: no se retiran más piezas de las que hay, y el retiro lleva quién lo recibe', async ({ page }) => {
    const api = await entrar(page, 'super.norte')
    await page.goto('/corte/contar')
    await contar(page)
    await retirar(page, { nombre: '', cuantas: [2, 12] })
    await expect(retiro(page).getByRole('alert')).toHaveText('Solo hay 10')
    await expect(cuenta(page)).toContainText('Saldo a continuarPara mañana—')
    await revisar(page)
    await expect(dialogo(page)).toHaveCount(0)
    await expect(sale(page, 50000)).toBeFocused()
    await expect(page.getByText('Escribe el nombre de quien lo recibe.')).toBeVisible()
    await expect(page.getByText('Escribe observaciones: el efectivo contado no coincide con el esperado.')).toBeVisible()
    await sinViolacionesGraves(page)
    // «Todas» llena la casilla con lo que hay.
    await page.getByRole('button', { name: 'Todas, 10 billetes de 500 pesos' }).click()
    await expect(sale(page, 50000)).toHaveValue('10')
    await expect(retiro(page).getByRole('alert')).toHaveCount(0)
    await page.getByRole('button', { name: 'Quitar retiro' }).click()
    await expect(cuenta(page)).toContainText('Saldo a continuarPara mañana$9,390.00')
    expect(api.cierresRecibidos).toEqual([])
  })

  test('D8: menos de 50 centavos de diferencia se ve y no pide observaciones; sin retiro no se manda nada de él', async ({ page }) => {
    const api = escenario()
    api.cobrosEfectivo[HOY]!.centavos -= 4970 // esperado 9,390.30
    await entrar(page, 'super.norte', api)
    await page.goto('/corte/contar')
    await contar(page)
    await expect(cuenta(page)).toContainText('DiferenciaFaltan $0.30')
    await expect(page.getByLabel('Observaciones (opcionales: la diferencia es de menos de 50 centavos)')).toBeVisible()
    await revisar(page)
    await expect(dialogo(page)).toContainText('Retiro para corteSin retiro')
    await cerrar(page)
    await expect(panel(page)).toContainText('Solo lectura.')
    expect(api.cierresRecibidos).toEqual([{ fecha: HOY, esperadoCentavos: 939030, contadoCentavos: 939000, retiroBancoCentavos: 0, contadoDesglose: filas(CONTADO) }])
  })

  test('D-11: entra un cobro mientras se revisa; regresa al conteo intacto y dice cuánto cambió', async ({ page }) => {
    const api = await entrar(page, 'super.norte')
    await contarTodo(page)
    await revisar(page)
    api.cobrosEfectivo[HOY] = { centavos: 985000, tickets: 15 }
    const consultas = () => api.peticiones.filter((x) => x === 'GET /api/v1/cierres/dia').length
    const antes = consultas()
    await page.evaluate(() => window.dispatchEvent(new Event('visibilitychange')))
    await expect.poll(consultas).toBeGreaterThan(antes)
    // La confirmación sigue con lo revisado.
    await expect(dialogo(page)).toContainText('Esperado en caja$9,440.00')
    await cerrar(page)
    await expect(dialogo(page)).toHaveCount(0)
    await expect(page.getByRole('alert')).toHaveText('Entraron movimientos mientras revisabas. Revisa las cifras nuevas antes de cerrar. El esperado pasó de $9,440.00 a $9,740.00.')
    await expect(page.getByRole('alert')).toBeFocused()
    await expect(casilla(page, 500)).toHaveValue('11')
    await expect(cuenta(page)).toContainText('Faltan $350.00')
    await revisar(page)
    await cerrar(page)
    await expect(panel(page)).toContainText('Solo lectura.')
    expect(api.cierresRecibidos.map((c) => c.esperadoCentavos)).toEqual([944000, 974000])
  })

  test('primer cierre: el administrador captura el saldo inicial en pesos; un supervisor no llega a contar', async ({ page, browser }) => {
    const api = escenario()
    api.cierres = []
    await entrar(page, 'super.norte', api)
    await page.goto('/corte/contar')
    await expect(page).toHaveURL(/\/corte\?dia=2026-12-29$/)
    await expect(panel(page).getByRole('note')).toHaveText('Primer cierre de Demo Norte: lo hace un administrador, porque hay que capturar el saldo inicial.')
    await expect(panel(page).getByRole('link', { name: /^Contar/ })).toHaveCount(0)

    const contexto = await browser.newContext({ locale: 'es-MX', timezoneId: 'America/Monterrey', viewport: { width: 1366, height: 768 }, baseURL: test.info().project.use.baseURL })
    const otra = await contexto.newPage()
    await entrar(otra, 'admin.demo', api)
    await otra.goto('/corte/contar')
    await expect(otra.getByLabel('Saldo inicial (solo en el primer cierre)')).toBeFocused()
    await otra.getByLabel('Saldo inicial (solo en el primer cierre)').fill('1165.50')
    await contar(otra)
    await expect(cuenta(otra)).toContainText('Esperado en caja$9,390.00')
    await expect(cuenta(otra)).toContainText('Cuadra')
    await sinViolacionesGraves(otra)
    await revisar(otra)
    await expect(dialogo(otra)).toContainText('Saldo inicial$1,165.50')
    await cerrar(otra)
    await expect(panel(otra)).toContainText('Capturado en el primer cierre.')
    expect(api.cierresRecibidos).toEqual([{ fecha: HOY, esperadoCentavos: 939000, contadoCentavos: 939000, retiroBancoCentavos: 0, contadoDesglose: filas(CONTADO), saldoInicialCentavos: 116550 }])
    await contexto.close()
  })
})

test.describe('Spec 053: nunca se cierra dos veces ni se pierde el conteo', () => {
  test('se pierde la respuesta del cierre: se relee el día y termina bien, con un solo envío', async ({ page }) => {
    const api = await entrar(page, 'super.norte')
    await contarTodo(page)
    await revisar(page)
    api.pierdeRespuesta = /POST .*\/cierres$/
    await cerrar(page)
    await expect(page.getByRole('status').filter({ hasText: 'Día 29 dic 2026 cerrado. Saldo a continuar: $1,990.00.' })).toBeVisible()
    expect(api.cierresRecibidos).toHaveLength(1)
  })

  test('sin red no afirma nada; al volver, si sí se había cerrado, lo dice sin mandarlo otra vez', async ({ page }) => {
    const api = await entrar(page, 'super.norte')
    await contarTodo(page)
    await revisar(page)
    api.pierdeRespuesta = /cierres/
    await cerrar(page)
    await expect(dialogo(page).getByRole('alert')).toContainText('No se pudo conectar con el servidor.')
    await expect(dialogo(page).getByRole('alert')).toContainText('Tu conteo sigue aquí y el día no se cerrará dos veces.')
    await sinViolacionesGraves(page)
    api.pierdeRespuesta = null
    await dialogo(page).getByRole('button', { name: 'Reintentar' }).click()
    await expect(panel(page)).toContainText('Solo lectura.')
    await expect(page.getByRole('alert')).toHaveCount(0)
    expect(api.cierresRecibidos).toHaveLength(1)
  })

  test('sin red y sin haberse cerrado: se recarga, el conteo sigue y se cierra una vez', async ({ page }) => {
    const api = await entrar(page, 'super.norte')
    await contarTodo(page)
    await revisar(page)
    api.sinRed = /cierres/
    await cerrar(page)
    await expect(dialogo(page).getByRole('button', { name: 'Reintentar' })).toBeVisible()
    api.sinRed = null
    await page.goto('/corte')
    await expect(panel(page)).toContainText(/Tienes un conteo sin terminar de las \d\d:\d\d\./)
    await panel(page).getByRole('link', { name: 'Seguir contando' }).click()
    await expect(casilla(page, 500)).toHaveValue('11')
    await expect(sale(page, 50000)).toHaveValue('10')
    await expect(page.getByLabel('Nombre de quien lo recibe')).toHaveValue(RECIBE)
    await revisar(page)
    await cerrar(page)
    await expect(panel(page)).toContainText('Solo lectura.')
    expect(api.cierresRecibidos).toEqual([CUERPO])
  })

  test('lo cerró otra persona mientras se contaba: se dice con las dos cifras y no se cierra otra vez', async ({ page }) => {
    const api = await entrar(page, 'caja.norte')
    await contarTodo(page)
    await revisar(page)
    api.cierres.push(cierreDeHoy({ contadoCentavos: 944000, contadoDesglose: filas([2, 10, 6, 7, 6, 4, 8, 11, 8, 7, 4]), retiroBancoCentavos: 0, retiroDesglose: undefined, retiroRecibe: undefined, observaciones: null }))
    await cerrar(page)
    const alerta = page.getByRole('alert')
    await expect(alerta).toContainText('super.norte cerró este día mientras contabas.')
    await expect(alerta).toContainText('Tu conteo no se guardó. Contaste $9,390.00 y el cierre dice $9,440.00.')
    await expect(alerta).toBeFocused()
    expect(api.cierres.filter((c) => c.fecha === HOY)).toHaveLength(1)
    expect(await conteosGuardados(page)).toEqual([])
  })

  test('el conteo guardado es de quien lo hizo y de hoy: otro usuario no lo ve y al día siguiente ya no está', async ({ page }) => {
    const api = await entrar(page, 'super.norte')
    await page.goto('/corte/contar')
    await contar(page, [2, 10])
    expect(await conteosGuardados(page)).toHaveLength(1)
    await page.goto('/corte')
    await expect(panel(page).getByRole('link', { name: 'Seguir contando' })).toBeVisible()
    api.hoyPrivada = MANANA
    await page.goto(`/corte?dia=${HOY}`)
    await expect(panel(page).getByRole('link', { name: 'Contar y cerrar el día' })).toBeVisible()
    expect(await conteosGuardados(page)).toEqual([])

    api.hoyPrivada = HOY
    await page.goto('/corte/contar')
    await contar(page, [2, 10])
    expect(await conteosGuardados(page)).toHaveLength(1)
    await entrar(page, 'caja.norte', api)
    expect(await conteosGuardados(page)).toEqual([])
  })
})

test.describe('Spec 053: el cajero (AC-6 y D9)', () => {
  test('cuenta y cierra hoy; ve los anulados sin autorización y nada del ajuste, las devoluciones ni el reporte', async ({ page }) => {
    const api = await entrar(page, 'caja.norte')
    // `?dia=` se ignora: nunca pide otro día.
    await page.goto(`/corte?dia=${AYER}`)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Corte de caja')
    await expect(page.getByRole('textbox', { name: 'Día', exact: true })).toHaveCount(0)
    await expect(panel(page)).toContainText('Esperado en caja$9,440.00')
    await expect(page.getByRole('heading', { name: 'Anulados y cobrados de nuevo sin autorización (1)' })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Mis gastos de hoy (2)' })).toBeVisible()
    await expect(page.getByRole('heading', { name: /^Devoluciones del día/ })).toHaveCount(0)
    await expect(page.getByRole('main').getByRole('link', { name: /reporte/i })).toHaveCount(0)
    await sinViolacionesGraves(page)
    await contarTodo(page)
    await revisar(page)
    await cerrar(page)
    await expect(panel(page)).toContainText('Cerró caja.norte')
    await expect(panel(page)).toContainText('Saldo a continuarContado − retiro$1,990.00')
    await expect(panel(page).getByRole('button', { name: /ajust/i })).toHaveCount(0)
    expect(api.cierresRecibidos).toEqual([CUERPO])
    expect(api.peticiones.filter((x) => x.includes('/reportes/cierre'))).toEqual([])
  })

  test('pasó la medianoche mientras contaba: la API no lo deja cerrar ayer y se dice por qué', async ({ page }) => {
    const api = await entrar(page, 'caja.norte')
    await contarTodo(page)
    await revisar(page)
    api.hoyPrivada = MANANA
    await cerrar(page)
    await expect(page.getByRole('alert')).toContainText('Cambió el día mientras contabas.')
    await expect(page.getByRole('alert')).toContainText('Un día atrasado lo cierra un supervisor o un administrador.')
    await expect(page).toHaveURL('/corte')
    await expect(panel(page)).toContainText('último cierre más 1 día sin cerrar')
    expect(api.cierres.some((c) => c.fecha === HOY)).toBe(false)
  })
})

test.describe('Spec 053: cambia el día a medianoche con la pantalla abierta', () => {
  const volverALaVentana = (page: Page) => page.evaluate(() => window.dispatchEvent(new Event('visibilitychange')))

  test('el cajero en Corte pasa solo al día nuevo', async ({ page }) => {
    const api = await entrar(page, 'caja.norte')
    await page.goto('/corte')
    await expect(panel(page)).toContainText('Esperado en caja$9,440.00')
    api.hoyPrivada = MANANA
    await volverALaVentana(page)
    await expect(page.getByText(/gastos en efectivo de hoy, mié 30 dic 2026/)).toBeVisible()
    await expect(panel(page)).toContainText('último cierre más 1 día sin cerrar')
  })

  test('el cajero que estaba contando se entera de por qué ya no puede cerrarlo', async ({ page }) => {
    const api = await entrar(page, 'caja.norte')
    await page.goto('/corte/contar')
    await contar(page, [2, 10])
    api.hoyPrivada = MANANA
    await volverALaVentana(page)
    await expect(page.getByRole('alert')).toContainText('Cambió el día mientras contabas.')
    await expect(page.getByRole('alert')).toContainText('Un día atrasado lo cierra un supervisor o un administrador.')
    await expect(page).toHaveURL('/corte')
    await expect.poll(() => conteosGuardados(page)).toEqual([])
  })

  test('el supervisor sigue en el día que contaba y lo cierra', async ({ page }) => {
    const api = await entrar(page, 'super.norte')
    await contarTodo(page)
    api.hoyPrivada = MANANA
    await volverALaVentana(page)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Contar la caja · mar 29 dic 2026')
    await expect(casilla(page, 500)).toHaveValue('11')
    await revisar(page)
    await cerrar(page)
    await expect(panel(page)).toContainText('Solo lectura.')
    expect(api.cierresRecibidos).toEqual([CUERPO])
  })

  test('al cajero se le explica aunque la configuración conteste antes que el corte', async ({ page }) => {
    const api = await entrar(page, 'caja.norte')
    await page.goto('/corte/contar')
    await contar(page, [2, 10, 6])
    api.hoyPrivada = MANANA
    await page.route('**/api/v1/cierres/dia*', async (r) => { await new Promise((s) => setTimeout(s, 700)); await r.fallback() })
    await page.context().setOffline(true)
    await page.waitForTimeout(200)
    await page.context().setOffline(false)
    await expect(page.getByRole('alert')).toHaveText('Cambió el día mientras contabas.Tu conteo del mar 29 dic 2026 no se guardó. Un día atrasado lo cierra un supervisor o un administrador.')
    await expect(page).toHaveURL('/corte')
    await sinViolacionesGraves(page)
    await page.reload()
    await expect(panel(page)).toContainText('Esperado en caja')
    await expect(page.getByRole('alert')).toHaveCount(0)
  })

  for (const seGuardo of [true, false]) {
    test(`se perdió la respuesta y pasó la medianoche (${seGuardo ? 'sí' : 'no'} se guardó): no se afirma que quedó sin cerrar`, async ({ page }) => {
      const api = await entrar(page, 'caja.norte')
      await contarTodo(page)
      await revisar(page)
      if (seGuardo) api.pierdeRespuesta = /cierres/
      else api.sinRed = /cierres/
      await cerrar(page)
      await expect(dialogo(page).getByRole('button', { name: 'Reintentar' })).toBeVisible()
      api.hoyPrivada = MANANA
      api.pierdeRespuesta = null
      api.sinRed = null
      await dialogo(page).getByRole('button', { name: 'Reintentar' }).click()
      await expect(page).toHaveURL('/corte')
      await expect(page.getByRole('alert')).toHaveText(seGuardo
        ? 'El mar 29 dic 2026 ya quedó cerrado.Se perdió la conexión al cerrarlo y cambió el día, pero ese día ya tiene su cierre.'
        : 'No sabemos si el mar 29 dic 2026 quedó cerrado.Se perdió la conexión al cerrarlo y cambió el día. Pide a un supervisor o a un administrador que lo revise.')
      expect(api.cierres.filter((c) => c.fecha === HOY)).toHaveLength(seGuardo ? 1 : 0)
    })
  }

  test('el conteo que retoma un supervisor sigue guardado aunque no lo toque', async ({ page }) => {
    const api = await entrar(page, 'super.norte')
    await contarTodo(page)
    await page.reload()
    await expect(casilla(page, 500)).toHaveValue('11')
    api.hoyPrivada = MANANA
    await volverALaVentana(page)
    await expect(cuenta(page)).toContainText('Para el día siguiente')
    expect(await conteosGuardados(page)).toHaveLength(1)
    await page.reload()
    await expect(casilla(page, 500)).toHaveValue('11')
  })
})

test.describe('Spec 053: ajuste por piezas y su solicitud', () => {
  test('AC-4: el supervisor pide +1 billete de $50, el administrador lo autoriza y el segundo ajuste dice solo lo que cambia', async ({ page, browser }) => {
    test.slow() // dos sesiones y dos ajustes en el mismo test
    const api = escenario()
    api.cierres.push(cierreDeHoy())
    await entrar(page, 'super.norte', api)
    const pedir = async (cuantos: string) => {
      await page.goto('/corte')
      await panel(page).getByRole('button', { name: 'Pedir ajuste de saldo' }).click()
      await page.locator('#ajuste-5000').fill(cuantos)
      await page.getByLabel('Motivo (obligatorio)').fill(MOTIVO)
      await dialogo(page).getByRole('button', { name: 'Pedir ajuste' }).click()
      await expect(page.getByRole('status').filter({ hasText: 'Ajuste enviado a Solicitudes.' })).toBeVisible()
    }
    await page.goto('/corte')
    await panel(page).getByRole('button', { name: 'Pedir ajuste de saldo' }).click()
    await dialogo(page).getByRole('button', { name: 'Pedir ajuste' }).click()
    await expect(dialogo(page).getByText('No cambiaste ninguna cantidad.')).toBeVisible()
    await page.locator('#ajuste-5000').fill('6')
    await expect(dialogo(page)).toContainText('Ajuste+$50.00')
    await expect(dialogo(page)).toContainText('Saldo a continuarCuando se autorice$2,040.00')
    await sinViolacionesGraves(page)
    await pedir('6')
    expect(api.ajustesRecibidos[0]!.cuerpo).toEqual({ ajusteCentavos: 5000, ajusteDesglose: filas([0, 0, 0, 0, 1]), motivo: MOTIVO, versionVista: 1 })

    const contexto = await browser.newContext({ locale: 'es-MX', timezoneId: 'America/Monterrey', viewport: { width: 1366, height: 768 }, baseURL: test.info().project.use.baseURL })
    const otra = await contexto.newPage()
    const autorizar = async (textos: string[]) => {
      const antes = api.persona
      await entrar(otra, 'admin.demo', api)
      await otra.goto('/solicitudes')
      const detalle = otra.getByRole('region', { name: 'Detalle de la solicitud' })
      for (const t of textos) await expect(detalle).toContainText(t)
      await sinViolacionesGraves(otra)
      await detalle.getByRole('button', { name: /^Aprobar/ }).click()
      await expect.poll(() => api.ajustePendiente).toBeNull()
      api.persona = antes
    }
    await autorizar(['Saldo a continuar $1,990.00 → $2,040.00', 'Cambia: +1 billete de $50.'])
    await page.goto('/corte')
    await expect(panel(page)).toContainText(`Ajuste de saldoMotivo: ${MOTIVO} · Autorizó admin.demo · Se hizo el mar 29 dic 2026.+$50.00`)
    await expect(panel(page)).toContainText('Saldo a continuarContado − retiro ± ajuste$2,040.00')

    // El segundo sustituye al primero: a la API va el total (+2) y a quien autoriza se le dice lo que cambia (+1).
    await pedir('7')
    expect(api.ajustesRecibidos[1]!.cuerpo).toEqual({ ajusteCentavos: 10000, ajusteDesglose: filas([0, 0, 0, 0, 2]), motivo: MOTIVO, versionVista: 2 })
    await autorizar(['ajuste total +$100.00', 'Saldo a continuar $2,040.00 → $2,090.00', 'Cambia: +1 billete de $50.'])
    await contexto.close()
  })
})

test.describe('Spec 053: día atrasado', () => {
  const volverALaVentana = (page: Page) => page.evaluate(() => window.dispatchEvent(new Event('visibilitychange')))
  /** Hoy es 30 y el 29 quedó sin cerrar. */
  const atrasado = (centavos: number, gastado = 0) => {
    const api = escenario()
    api.hoyPrivada = MANANA
    if (centavos) api.cobrosEfectivo[MANANA] = { centavos, tickets: 1 }
    if (gastado) api.gastos.push({ ...gasto(44, gastado, 'Focos', 'super.norte'), dia: MANANA })
    return api
  }

  for (const [caso, api, texto] of [
    ['entró dinero después', atrasado(120000, 20000), 'Después de este día entraron $1,000.00 en efectivo, ya restado lo que salió. Sepáralos: no van en este conteo.'],
    ['salió dinero después', atrasado(0, 30000), 'Después de este día salieron $300.00 en efectivo. Ya no están en la caja, pero ese día sí estaban: súmalos a este conteo. Anótalos en los billetes y monedas con que se pagó; si no lo sabes, en los que sumen esa cantidad.'],
  ] as const) {
    test(`${caso}: se avisa antes de contar y al confirmar, y nada dice «mañana»`, async ({ page }) => {
      await entrar(page, 'super.norte', api)
      await page.goto(`/corte/contar?dia=${HOY}`)
      await expect(page.getByRole('note')).toHaveText(texto)
      await contar(page)
      await retirar(page)
      await observaciones(page).fill('Faltan $50.')
      await expect(cuenta(page)).toContainText('Saldo a continuarPara el día siguiente$1,990.00')
      await expect(page.getByRole('main')).not.toContainText(/mañana/i)
      await sinViolacionesGraves(page)
      await revisar(page)
      await expect(dialogo(page).getByRole('note')).toHaveText(texto)
      await expect(dialogo(page)).toContainText('El día siguiente arranca con $1,990.00 de saldo inicial.')
      await expect(dialogo(page)).not.toContainText(/mañana/i)
      await sinViolacionesGraves(page)
      await cerrar(page)
      await expect(panel(page)).toContainText('Solo lectura.')
    })
  }

  test('sin movimientos después no hay aviso', async ({ page }) => {
    await entrar(page, 'super.norte', atrasado(0))
    await page.goto(`/corte/contar?dia=${HOY}`)
    await expect(cuenta(page)).toContainText('Para el día siguiente')
    await expect(page.getByRole('note')).toHaveCount(0)
  })

  test('contando hoy no hay aviso; si pasa la medianoche y entra dinero, aparece', async ({ page }) => {
    const api = await entrar(page, 'super.norte')
    await page.goto('/corte/contar')
    await expect(cuenta(page)).toContainText('Para mañana')
    await expect(page.getByRole('note')).toHaveCount(0)
    api.hoyPrivada = MANANA
    api.cobrosEfectivo[MANANA] = { centavos: 70000, tickets: 1 }
    await volverALaVentana(page)
    await expect(page.getByRole('note')).toContainText('entraron $700.00')
    await expect(cuenta(page)).toContainText('Para el día siguiente')
  })
})

test.describe('Spec 053: movimientos después de un cierre con desglose', () => {
  test('ni el corte ni el ajuste sugieren un saldo', async ({ page }) => {
    const api = escenario()
    api.cierres.push(cierreDeHoy())
    api.movimientos[HOY] = [{ tipo: 'ticket_anulado', folio: 120, metodo: 'efectivo', en: '2026-12-30T04:10:00.000Z', hora: '22:10', montoCentavos: 30000, efectoCentavos: -30000 }]
    await entrar(page, 'admin.demo', api)
    await page.goto('/corte')
    await expect(panel(page).getByRole('note')).toContainText('El saldo a continuar sale de lo que se contó: usa «Meter o quitar dinero hoy» solo si este dinero entró o salió de la caja después de contar.')
    await expect(panel(page)).not.toContainText('$1,690.00')
    await panel(page).getByRole('button', { name: 'Meter o quitar dinero hoy' }).click()
    await expect(dialogo(page)).toContainText('Saldo a continuar actual$1,990.00')
    await expect(dialogo(page)).not.toContainText(/movimientos posteriores|1,690/)
  })
})

test.describe('Spec 053: el aviso de «Tu conteo no se guardó»', () => {
  const OTRAS = [2, 10, 6, 7, 6, 4, 8, 11, 8, 7, 4]
  const salir = async (page: Page) => {
    await page.getByRole('button', { name: /salir|cerrar sesión/i }).first().click()
    await expect(page).toHaveURL('/entrar')
  }

  test('es de quien contó: otra persona no lo ve con Atrás', async ({ page }) => {
    const api = await entrar(page, 'super.norte')
    await contarTodo(page)
    await revisar(page)
    api.cierres.push(cierreDeHoy({ cerradoPor: quien('admin.demo'), contadoCentavos: 944000, contadoDesglose: filas(OTRAS) }))
    await cerrar(page)
    await expect(page.getByRole('alert')).toContainText('Tu conteo no se guardó. Contaste $9,390.00')
    await page.getByRole('navigation').getByRole('link', { name: 'Caja' }).first().click()
    await expect(page).toHaveURL('/')
    await salir(page)
    // En la misma pestaña y sin recargar: el historial sigue ahí.
    await page.getByLabel('Usuario').fill('caja.norte')
    await page.getByLabel('Contraseña').fill(CONTRASENA)
    await page.getByRole('button', { name: /^Entrar/ }).click()
    await expect(page).toHaveURL('/')
    await page.goBack()
    await expect(page).toHaveURL(/\/corte/)
    await expect(panel(page)).toContainText('Solo lectura.')
    await expect(page.getByRole('alert')).toHaveCount(0)
    await expect(page.locator('body')).not.toContainText('$9,390.00')
  })

  test('al recargar ya no está', async ({ page }) => {
    const api = await entrar(page, 'super.norte')
    await contarTodo(page)
    await revisar(page)
    api.cierres.push(cierreDeHoy({ cerradoPor: quien('admin.demo'), contadoCentavos: 944000, contadoDesglose: filas(OTRAS) }))
    await cerrar(page)
    await expect(page.getByRole('alert')).toContainText('Tu conteo no se guardó.')
    await page.reload()
    await expect(panel(page)).toContainText('Solo lectura.')
    await expect(page.getByRole('alert')).toHaveCount(0)
  })

  for (const [caso, extra, texto] of [
    ['otro total y otro retiro', { contadoCentavos: 944000, contadoDesglose: filas(OTRAS), retiroBancoCentavos: 0, retiroDesglose: undefined, retiroRecibe: undefined },
      'Contaste $9,390.00 y el cierre dice $9,440.00. También cambia el retiro: tú, $7,400.00; el cierre, sin retiro.'],
    ['el mismo total y otro retiro', { retiroBancoCentavos: 200000, retiroDesglose: filas([2]) }, 'El total contado es el mismo, pero cambia el retiro: tú, $7,400.00; el cierre, $2,000.00.'],
    ['los mismos totales con otras piezas', { contadoDesglose: filas([2, 10, 6, 6, 7, 4, 8, 11, 8, 7, 4]) }, 'Los totales son los mismos, pero cambian los billetes y las monedas.'],
  ] as const) {
    test(`la misma persona cerró en otro equipo con ${caso}`, async ({ page }) => {
      const api = await entrar(page, 'super.norte')
      await contarTodo(page)
      await revisar(page)
      api.cierres.push(cierreDeHoy(extra))
      await cerrar(page)
      await expect(page.getByRole('alert')).toHaveText(`Este día ya se había cerrado con tu usuario.Tu conteo no se guardó. ${texto}`)
      await expect(page.getByRole('status').filter({ hasText: 'cerrado. Saldo' })).toHaveCount(0)
      expect(api.cierres.filter((c) => c.fecha === HOY)).toHaveLength(1)
    })
  }

  test('el conteo guardado se borra al salir', async ({ page }) => {
    await entrar(page, 'super.norte')
    await page.goto('/corte/contar')
    await contar(page, [2, 10])
    expect(await conteosGuardados(page)).toHaveLength(1)
    await page.goto('/')
    await salir(page)
    expect(await conteosGuardados(page)).toEqual([])
  })

  test('al cambiar de privada se borra, pero solo si el cambio funcionó', async ({ page }) => {
    const api = await entrar(page, 'admin.demo')
    await page.goto('/corte/contar')
    await contar(page, [2, 10])
    const aSur = async () => {
      await page.goto('/privada')
      await page.getByText('Demo Sur').first().click()
      await page.getByRole('button', { name: /^Entrar a Demo Sur/ }).click()
    }
    api.sinRed = /PUT .*\/sesion\/privada$/
    await aSur()
    await expect(page.getByRole('alert')).toBeVisible()
    expect(await conteosGuardados(page)).toHaveLength(1)
    api.sinRed = null
    await aSur()
    await expect(page).toHaveURL('/')
    expect(await conteosGuardados(page)).toEqual([])
    await page.goto('/corte/contar')
    await expect(casilla(page, 100000)).toHaveValue('')
  })
})

test.describe('Spec 053: un solo envío y topes', () => {
  /** Los clics seguidos, sin dejar que la pantalla se vuelva a pintar entre uno y otro. */
  const tresClics = (page: Page, nombre: string) => dialogo(page).getByRole('button', { name: nombre }).evaluate((b: HTMLElement) => { b.click(); b.click(); b.click() })

  test('doble clic en «Cerrar el día»', async ({ page }) => {
    const api = await entrar(page, 'super.norte')
    await contarTodo(page)
    await revisar(page)
    await tresClics(page, 'Cerrar el día')
    await expect(panel(page)).toContainText('Solo lectura.')
    expect(api.cierresRecibidos).toEqual([CUERPO])
  })

  test('doble clic al ajustar por piezas', async ({ page }) => {
    const api = escenario()
    api.cierres.push(cierreDeHoy())
    await entrar(page, 'admin.demo', api)
    await page.goto('/corte')
    await panel(page).getByRole('button', { name: 'Meter o quitar dinero hoy' }).click()
    await page.locator('#ajuste-5000').fill('6')
    await page.getByLabel('Motivo (obligatorio)').fill(MOTIVO)
    await tresClics(page, 'Aplicar ajuste')
    await expect(panel(page)).toContainText('$2,040.00')
    expect(api.ajustesRecibidos).toHaveLength(1)
  })

  test('doble clic al ajustar en pesos un cierre de antes', async ({ page }) => {
    const api = await entrar(page, 'admin.demo')
    await page.goto(`/corte?dia=${AYER}`)
    await panel(page).getByRole('button', { name: 'Meter o quitar dinero hoy' }).click()
    await page.getByLabel('Saldo a continuar correcto').fill('1200')
    await page.getByLabel('Motivo (obligatorio)').fill(MOTIVO)
    await tresClics(page, 'Aplicar ajuste')
    await expect(panel(page)).toContainText('$1,200.00')
    expect(api.ajustesRecibidos).toHaveLength(1)
  })

  test('hay 5 billetes de $50 y se quieren retirar 6: no pasa', async ({ page }) => {
    const api = await entrar(page, 'super.norte')
    await page.goto('/corte/contar')
    await contar(page)
    await observaciones(page).fill(OBS)
    await page.getByRole('button', { name: 'Agregar retiro' }).click()
    await page.getByLabel('Nombre de quien lo recibe').fill(RECIBE)
    await sale(page, 5000).fill('6')
    await expect(retiro(page).getByRole('alert')).toHaveText('Solo hay 5')
    await revisar(page)
    await expect(dialogo(page)).toHaveCount(0)
    await expect(sale(page, 5000)).toBeFocused()
    await sale(page, 5000).fill('5')
    await expect(retiro(page).getByRole('alert')).toHaveCount(0)
    await revisar(page)
    await expect(dialogo(page)).toContainText('$250.00')
    expect(api.cierresRecibidos).toEqual([])
  })

  test('a 390 px el error del ajuste queda junto a su grupo y «0/300» en un renglón', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    const api = escenario()
    api.cierres.push(cierreDeHoy())
    await entrar(page, 'admin.demo', api)
    await page.goto('/corte')
    await panel(page).getByRole('button', { name: 'Meter o quitar dinero hoy' }).click()
    await page.locator('#ajuste-100000').fill('')
    await dialogo(page).getByRole('button', { name: 'Aplicar ajuste' }).click()
    const error = dialogo(page).getByRole('group', { name: 'Billetes' }).getByRole('alert')
    await expect(error).toHaveText('Hay casillas vacías: escribe 0 donde no deba haber piezas.')
    await expect(error).toBeInViewport()
    expect((await dialogo(page).getByText('0/300', { exact: true }).boundingBox())!.height).toBeLessThan(24)
    await sinViolacionesGraves(page)
  })
})

test.describe('Spec 053: Reportes › Día', () => {
  const conCaja = (extra: Record<string, unknown>) => {
    const api = escenario()
    const r = reporteF1() as unknown as { efectivoEnCaja: Record<string, unknown> } & Record<string, unknown>
    r.efectivoEnCaja = { ...r.efectivoEnCaja, ...extra }
    api.reporteCierre = r as typeof api.reporteCierre
    return api
  }
  const caja = (page: Page) => page.getByRole('region', { name: /^Efectivo en caja/ })

  test('AC-5: «Retiro para corte» y el faltante, que hace cuadrar la suma con el saldo a continuar', async ({ page }) => {
    await entrar(page, 'super.norte', conCaja({
      saldoInicialCentavos: 121550, efectivoCobradoCentavos: 955000, gastosEfectivoCentavos: 132550, reembolsosEfectivoCentavos: 0, contadoCentavos: 939000, diferenciaCentavos: -5000, retiroBancoCentavos: 740000,
      saldoCalculadoCentavos: 199000, saldoAContinuarCentavos: 199000, desglose: { contado: filas(CONTADO), retiro: filas(RETIRO), retiroRecibe: RECIBE, ajuste: null, saldo: filas([0, 0, 4, 7, 5, 4, 8, 11, 8, 7, 4]) },
    }))
    await page.goto(`/reportes/dia?fecha=${HOY}`)
    await expect(caja(page)).toContainText('Faltante$50.00')
    await expect(caja(page)).toContainText('Retiro para corte$7,400.00')
    await expect(caja(page)).toContainText('Saldo a continuar$1,990.00')
    await expect(page.locator('body')).not.toContainText(/banco/i)
  })

  test('un cierre sin desglose conserva su cuenta de antes, sin renglón de faltante', async ({ page }) => {
    await entrar(page, 'super.norte', conCaja({}))
    await page.goto(`/reportes/dia?fecha=${HOY}`)
    await expect(caja(page)).toContainText('Retiro para corte')
    await expect(caja(page)).not.toContainText(/Faltante|Sobrante/)
  })
})

test.describe('Spec 053: con la API anterior', () => {
  test('el cajero se queda con sus gastos y no llega a contar', async ({ page }) => {
    const api = escenario()
    api.apiSinDesglose = true
    await entrar(page, 'caja.norte', api)
    await page.goto('/corte/contar')
    await expect(page).toHaveURL('/corte')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Gastos del día')
    await expect(page.getByRole('heading', { name: 'Mis gastos de hoy (2)' })).toBeVisible()
    await expect(panel(page)).toHaveCount(0)
  })

  test('el supervisor ve el corte, pero al cerrar se dice que no se pudo; nada se cierra y el conteo sigue', async ({ page }) => {
    const api = escenario()
    api.apiSinDesglose = true
    await entrar(page, 'super.norte', api)
    await contarTodo(page)
    await revisar(page)
    await cerrar(page)
    await expect(dialogo(page).getByRole('alert')).toHaveText('No se cerró el día.El sistema se está actualizando y todavía no puede guardar los billetes y las monedas. Reintenta en unos minutos. Tu conteo sigue aquí.')
    expect(api.cierres.some((c) => c.fecha === HOY)).toBe(false)
    expect(api.cierresRecibidos).toHaveLength(1)
    await dialogo(page).getByRole('button', { name: 'Volver' }).click()
    await expect(casilla(page, 500)).toHaveValue('11')
  })
})

test.describe('Spec 053: iPad y celular', () => {
  for (const [ancho, alto] of [[1180, 820], [820, 1180], [744, 1133], [390, 844]] as const) {
    test(`a ${ancho} px se cuenta y se retira sin desbordarse, con botones de 44 px`, async ({ browser }) => {
      const contexto = await browser.newContext({ locale: 'es-MX', timezoneId: 'America/Monterrey', viewport: { width: ancho, height: alto }, isMobile: true, hasTouch: true, baseURL: test.info().project.use.baseURL })
      const page = await contexto.newPage()
      await entrar(page, 'super.norte')
      await page.goto('/corte/contar')
      await expect(casilla(page, 100000)).toBeVisible()
      const teclado = page.getByRole('group', { name: 'Teclado para contar' })
      if (await teclado.count()) {
        // El teclado de la pantalla: reemplaza lo que había y «Siguiente» avanza sin perder el foco.
        await expect(casilla(page, 100000)).toHaveAttribute('inputmode', 'none')
        await casilla(page, 100000).tap()
        for (const t of ['9', 'Borrar', '1', '2', 'Siguiente', '1', '0', 'Siguiente']) await teclado.getByRole('button', { name: t, exact: true }).tap()
        await expect(casilla(page, 100000)).toHaveValue('12')
        await expect(casilla(page, 50000)).toHaveValue('10')
        await casilla(page, 100000).tap()
        await teclado.getByRole('button', { name: '2', exact: true }).tap()
        await expect(casilla(page, 100000)).toHaveValue('2')
        await teclado.getByRole('button', { name: 'Siguiente' }).tap()
      } else {
        expect(ancho).toBe(390)
        await expect(casilla(page, 100000)).toHaveAttribute('inputmode', 'numeric')
      }
      await contar(page)
      await retirar(page)
      await expect(cuenta(page)).toContainText('$1,990.00')
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(ancho)
      for (const b of await page.getByRole('main').getByRole('button').all()) expect((await b.boundingBox())!.height, await b.innerText()).toBeGreaterThanOrEqual(44)
      await sinViolacionesGraves(page)
      await contexto.close()
    })
  }
})

test('capturas de la spec 053', async ({ browser }) => {
  const carpeta = process.env.CAPTURAS_053
  test.skip(!carpeta, 'Solo con CAPTURAS_053=<carpeta>')
  test.setTimeout(600_000)
  type Caso = [nombre: string, usuario: string, api: () => ApiFalsa, ruta: string, hacer?: (p: Page) => Promise<unknown>]
  const con = (...c: CierreFalso[]) => () => { const a = escenario(); a.cierres.push(...c); return a }
  const ajustado = cierreDeHoy({ ajusteSaldoCentavos: 5000, ajusteDesglose: filas([0, 0, 0, 0, 1]), ajuste: { motivo: MOTIVO, solicitadoPor: quien('super.norte'), autorizoPor: quien('admin.demo'), en: '2026-12-30T14:10:00.000Z' } })
  const pendiente = () => {
    const a = con(cierreDeHoy())()
    a.ajustePendiente = { cierreId: `c-${HOY}`, ajusteCentavos: 5000, ajusteDesglose: filas([0, 0, 0, 0, 1]), motivo: MOTIVO, por: quien('super.norte'), en: '2026-12-30T02:30:00.000Z' }
    return a
  }
  const atrasado = () => { const a = escenario(); a.hoyPrivada = MANANA; a.cobrosEfectivo[MANANA] = { centavos: 100000, tickets: 1 }; return a }
  const salio = () => { const a = escenario(); a.hoyPrivada = MANANA; a.gastos.push({ ...gasto(44, 30000, 'Focos', 'super.norte'), dia: MANANA }); return a }
  const conMovimiento = () => {
    const a = con(cierreDeHoy())()
    a.movimientos[HOY] = [{ tipo: 'ticket_anulado', folio: 120, metodo: 'efectivo', en: '2026-12-30T04:10:00.000Z', hora: '22:10', montoCentavos: 30000, efectoCentavos: -30000 }]
    return a
  }
  const llenar = async (p: Page) => { await contar(p); await retirar(p); await observaciones(p).fill(OBS) }
  const ajustar = async (p: Page) => { await p.getByRole('button', { name: 'Pedir ajuste de saldo' }).click(); await p.locator('#ajuste-5000').fill('6'); await p.getByLabel('Motivo (obligatorio)').fill(MOTIVO) }
  const CASOS: Caso[] = [
    ['01-abierto-supervisor', 'super.norte', escenario, '/corte'],
    ['02-contar-vacio', 'super.norte', escenario, '/corte/contar'],
    ['05-contado-y-retiro', 'super.norte', escenario, '/corte/contar', llenar],
    ['06-errores', 'super.norte', escenario, '/corte/contar', async (p) => { await contar(p); await retirar(p, { nombre: '', cuantas: [2, 12] }); await revisar(p) }],
    ['07-confirmar', 'super.norte', escenario, '/corte/contar', async (p) => { await llenar(p); await revisar(p) }],
    ['10-cerrado', 'super.norte', con(cierreDeHoy()), '/corte'],
    ['11-sin-desglose', 'super.norte', escenario, `/corte?dia=${AYER}`],
    ['12-pedir-ajuste', 'super.norte', con(cierreDeHoy()), '/corte', ajustar],
    ['14-solicitud', 'admin.demo', pendiente, '/solicitudes'],
    ['15-cerrado-con-ajuste', 'super.norte', con(ajustado), '/corte'],
    ['16-cajero-abierto', 'caja.norte', escenario, '/corte'],
    ['21-atrasado', 'super.norte', atrasado, `/corte/contar?dia=${HOY}`, llenar],
    ['22-atrasado-confirmar', 'super.norte', atrasado, `/corte/contar?dia=${HOY}`, async (p) => { await llenar(p); await revisar(p) }],
    ['23-movimientos', 'super.norte', conMovimiento, '/corte'],
    ['25-salio-dinero-contar', 'super.norte', salio, `/corte/contar?dia=${HOY}`],
    ['26-salio-dinero-confirmar', 'super.norte', salio, `/corte/contar?dia=${HOY}`, async (p) => { await llenar(p); await revisar(p) }],
    ['27-cajero-movimientos', 'caja.norte', conMovimiento, '/corte'],
    ['24-ajuste-con-error', 'super.norte', con(cierreDeHoy()), '/corte', async (p) => { await ajustar(p); await p.locator('#ajuste-100000').fill(''); await dialogo(p).getByRole('button', { name: 'Pedir ajuste' }).click() }],
    ['17-cajero-cerrado', 'caja.norte', con(cierreDeHoy({ cerradoPor: quien('caja.norte') })), '/corte'],
  ]
  for (const [width, height] of [[1366, 768], [1180, 820], [390, 844]] as const) {
    for (const [nombre, usuario, api, ruta, hacer] of CASOS) {
      const contexto = await browser.newContext({ locale: 'es-MX', timezoneId: 'America/Monterrey', viewport: { width, height }, isMobile: width !== 1366, hasTouch: width !== 1366, reducedMotion: 'reduce', baseURL: test.info().project.use.baseURL })
      const page = await contexto.newPage()
      await page.clock.setFixedTime(new Date('2026-12-30T03:00:00.000Z'))
      await entrar(page, usuario, api())
      await page.goto(ruta)
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
      await page.waitForLoadState('networkidle')
      await hacer?.(page)
      await sinFades(page)
      const alto = await page.evaluate(() => Math.max(...Array.from(document.querySelectorAll('*'), (e) => e.scrollHeight)))
      await page.setViewportSize({ width, height: Math.max(height, Math.min(alto, 3000)) })
      await page.screenshot({ path: `${carpeta}/${nombre}-${width}.png` })
      await contexto.close()
    }
  }
})
