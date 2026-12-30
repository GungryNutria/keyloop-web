import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { ApiFalsa, CONTRASENA, PERSONAS, type CierreFalso } from './api-falsa'
import { PERIODOS } from './periodos-054'
import { quieto } from './quieto'
import { reporteF1 } from './reporte-f1'

// Spec 057: corregir un corte cerrado (diseño 057, frames 01 a 21). Hoy es mié 30 dic 2026 en Demo Norte; personas y cifras inventadas:
//   lun 28: contado 3,000 − retiro 1,000 = saldo 2,000; se corrige con −1 billete de $500 → 1,500
//   mar 29: 2,000 + 1,900 − 400 = esperado 3,500; contado 3,000, faltan 500 → con la corrección 1,500 → 3,000, cuadra; saldo 1,800
//   mié 30, sin cerrar: inicial 1,800
// Con CAPTURAS_057=<carpeta> guarda las pantallas.

const [LUN, MAR, HOY] = ['2026-12-28', '2026-12-29', '2026-12-30']
const MOTIVO = 'Se pagó la compostura de la pluma y no se anotó.'
const SIN_RED = 'No se pudo conectar con el servidor. Reintenta.'
type Piezas = [number, number][]
const piezas = (xs: Piezas) => xs.map(([denominacionCentavos, cantidad]) => ({ denominacionCentavos, cantidad }))
const quien = (usuario: string) => ({ id: PERSONAS[usuario]!.id, nombre: usuario })
const cierre = (fecha: string, extra: Partial<CierreFalso>): CierreFalso => ({
  id: `c-${fecha}`, fecha, saldoInicial: { centavos: 100000, origen: 'arrastre', desdeCierre: '2026-12-27', diasSinCerrar: [] }, efectivoCobradoCentavos: 200000, gastosEfectivoCentavos: 0, ticketsEfectivo: 5,
  gastosRegistrados: 0, gastosCancelados: 0, contadoCentavos: 300000, retiroBancoCentavos: 100000, ajusteSaldoCentavos: 0, observaciones: null, cerradoPor: quien('super.norte'), cerradoEn: `${fecha}T23:30:00.000Z`, ajuste: null,
  contadoDesglose: piezas([[50000, 4], [20000, 5]]), retiroDesglose: piezas([[50000, 2]]), retiroRecibe: 'Laura Muestra', ...extra,
})
const delMartes = (extra: Partial<CierreFalso> = {}) => cierre(MAR, {
  saldoInicial: { centavos: 200000, origen: 'arrastre', desdeCierre: LUN, diasSinCerrar: [] }, efectivoCobradoCentavos: 190000, gastosEfectivoCentavos: 40000, ticketsEfectivo: 6, gastosRegistrados: 1,
  retiroBancoCentavos: 120000, retiroDesglose: piezas([[50000, 2], [20000, 1]]), observaciones: 'Faltan $500; se revisa.', ...extra,
})
const correccion = (id: string, montoCentavos: number, denominacionCentavos: number, motivo = MOTIVO) =>
  ({ id, montoCentavos, desglose: piezas([[denominacionCentavos, montoCentavos / denominacionCentavos]]), motivo, corrigio: quien('admin.demo'), en: `${HOY}T18:12:00.000Z` })
const MENOS_500 = correccion('k1', -50000, 50000)

function escenario() {
  const api = new ApiFalsa()
  api.hoyPrivada = HOY
  api.solicitudesPendientes = 0
  api.cobrosEfectivo = {}
  api.cierres = [cierre(LUN, {}), delMartes()]
  return api
}
/** Como queda después de corregir el lunes. */
function corregido() {
  const api = escenario()
  api.cierres = [cierre(LUN, { correcciones: [MENOS_500], version: 2 }), delMartes({ version: 2, inicialCorregido: { montoCentavos: -50000, cierreFecha: LUN }, saldoInicial: { centavos: 150000, origen: 'arrastre', desdeCierre: LUN, diasSinCerrar: [] } })]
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
const corte = async (page: Page, dia: string) => { await page.goto(`/corte?dia=${dia}`); await expect(panel(page)).toContainText('Cerró super.norte') }
const panel = (page: Page) => page.getByRole('region', { name: 'Cierre del día' })
const dialogo = (page: Page) => page.getByRole('dialog')
const boton = (page: Page, name: string) => dialogo(page).getByRole('button', { name, exact: true })
const pieza = (page: Page, d: number) => page.locator(`#corrige-${d}`)
const guardar = async (page: Page) => { await page.waitForTimeout(650); await boton(page, 'Guardar corrección').click() }
async function capturar(page: Page, { sentido = 'Quitar dinero', de = [[50000, 1]] as Piezas, motivo = MOTIVO } = {}) {
  await panel(page).getByRole('button', { name: 'Corregir este corte' }).click()
  await dialogo(page).getByRole('radio', { name: new RegExp(sentido) }).check()
  for (const [d, n] of de) await pieza(page, d).fill(String(n))
  await page.getByLabel('Motivo (obligatorio)').fill(motivo)
}
async function hastaLaVista(page: Page, opciones = {}) {
  await capturar(page, opciones)
  await boton(page, 'Ver cómo queda').click()
  await expect(dialogo(page).getByRole('heading', { name: 'Revisar la corrección · lun 28 dic' })).toBeFocused()
}

/** Sin desborde, botones de 44 px, axe y, si se pide, la captura. */
async function revisar(page: Page, frame: string) {
  await expect.poll(() => page.evaluate(() => Array.from(document.querySelectorAll('.MuiDialog-container'), (e) => getComputedStyle(e).opacity).every((o) => o === '1'))).toBe(true)
  await quieto(page)
  const malos = await page.evaluate(() => {
    const raiz = document.querySelector('[role=dialog]') ?? document.querySelector('main')!
    const chicos = Array.from(raiz.querySelectorAll('button, [role=dialog] input:not([type=radio])'), (e) => [e.textContent || e.id, (e.closest('.MuiInputBase-root') ?? e).getBoundingClientRect().height] as const).filter(([, h]) => h > 0 && h < 43.5)
    const anchos = Array.from(document.querySelectorAll('html, main, .MuiDialogContent-root')).filter((e) => e.scrollWidth > e.clientWidth + 1).map((e) => e.className || e.tagName)
    return { chicos, anchos }
  })
  expect(malos.anchos).toEqual([])
  if (page.viewportSize()!.width < 600) expect(malos.chicos).toEqual([])
  const r = await new AxeBuilder({ page }).exclude('button[aria-controls="cajon-principal"]').analyze()
  expect(r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'), JSON.stringify(r.violations.map((v) => [v.id, v.nodes[0]?.html]))).toEqual([])
  const carpeta = process.env.CAPTURAS_057
  if (!carpeta) return
  const { width, height } = page.viewportSize()!
  const alto = await page.evaluate(() => { const e = document.querySelector('[role=dialog] .MuiDialogContent-root') ?? document.querySelector('main')!; return e.scrollHeight - e.clientHeight + window.innerHeight })
  await page.setViewportSize({ width, height: Math.min(2600, Math.max(height, alto + (alto > height ? 80 : 0))) })
  await page.waitForTimeout(250)
  await page.screenshot({ path: `${carpeta}/${frame}-${width}.png` })
  await page.setViewportSize({ width, height })
}

for (const [ancho, alto] of [[1366, 768], [1180, 820], [390, 844]] as const) {
  test.describe(`a ${ancho}`, () => {
    test.use({ viewport: { width: ancho, height: alto } })

    test('corregir un corte anterior: captura, vista previa, guardado y cómo quedan los dos cortes', async ({ page }) => {
      const api = await entrar(page, 'admin.demo')
      await corte(page, LUN)
      await expect(panel(page)).toContainText('¿Hay que meter o quitar dinero? Elige cuándo se movió.')
      await expect(panel(page)).toContainText('Se mete o se saca ahora. Se anota en el último corte, mar 29 dic.')
      await expect(panel(page)).not.toContainText('Solo lectura')
      await revisar(page, '02-corte-anterior')
      await capturar(page)
      await expect(dialogo(page)).toContainText('Saldo a continuar, ahora$2,000.00Corrección−$500.00Saldo a continuar, corregido$1,500.00')
      await revisar(page, '04-quitar')
      await boton(page, 'Ver cómo queda').click()
      await expect(dialogo(page).getByRole('heading', { name: 'Revisar la corrección · lun 28 dic' })).toBeFocused()
      await expect(dialogo(page)).toContainText('Se quita $500.00: 1 billete de $500.')
      await expect(dialogo(page).getByRole('table', { name: /^Este corte/ })).toContainText('Contado$3,000.00IgualRetiro para corte$1,000.00IgualSaldo a continuar$2,000.00$1,500.00')
      await expect(dialogo(page).getByRole('table', { name: /^El corte siguiente/ })).toContainText(/Saldo inicial\$2,000\.00\$1,500\.00Esperado en caja\$3,500\.00\$3,000\.00Contado\$3,000\.00Igual.*Saldo a continuar\$1,800\.00Igual/)
      await revisar(page, '06-vista-previa')
      expect(api.correccionesRecibidas).toEqual([])
      await guardar(page)
      await expect(page.getByText('Corte corregido. Saldo a continuar: $1,500.00.')).toBeVisible()
      await expect(dialogo(page)).toHaveCount(0)
      expect(api.correccionesRecibidas).toEqual([{
        id: `c-${LUN}`, llave: expect.stringMatching(/^[0-9a-f-]{36}$/),
        cuerpo: { correccionCentavos: -50000, desglose: piezas([[50000, -1]]), motivo: MOTIVO, versionVista: 1, siguienteVista: { cierreId: `c-${MAR}`, version: 1 } },
      }])
      await expect(panel(page)).toContainText('Corregido')
      await expect(panel(page)).toContainText('±CorrecciónAbajo dice quién y por qué.−$500.00')
      await expect(panel(page)).toContainText('Al cerrar era $2,000.00.')
      await expect(panel(page).getByRole('region', { name: 'Corrección de este corte' })).toContainText(`Se quitó: 1 billete de $500−$500.00Motivo: ${MOTIVO}admin.demo · 30 dic 2026, 12:12`)
      await page.mouse.move(0, 0) // encima, el aviso no se va
      await expect(page.getByText('Corte corregido. Saldo')).toHaveCount(0, { timeout: 15_000 })
      await revisar(page, '08-corregido-admin')
      await panel(page).getByRole('link', { name: 'Ir al último corte' }).click()
      await expect(panel(page).getByRole('note')).toContainText('Este corte cambió por la corrección del lun 28 dic 2026. Lo contado y el retiro siguen igual.')
      await expect(panel(page)).toContainText('Al cerrar era $2,000.00.')
      await expect(panel(page)).toContainText('Al cerrar faltaban $500.00.')
      await expect(panel(page)).toContainText('Observaciones al cerrar: Faltan $500')
      await expect(panel(page).getByText('Corregido', { exact: true })).toHaveCount(0)
      await revisar(page, '09-siguiente')
      await panel(page).getByRole('link', { name: 'Ver esa corrección' }).click()
      await expect(page).toHaveURL(`/corte?dia=${LUN}`)
    })

    test('último corte: meter dinero cambia el día de hoy', async ({ page }) => {
      await entrar(page, 'admin.demo')
      await corte(page, MAR)
      await revisar(page, '01-ultimo-corte')
      await panel(page).getByRole('button', { name: 'Corregir este corte' }).click()
      await revisar(page, '03-al-abrir')
      await dialogo(page).getByRole('radio', { name: /Meter dinero/ }).check()
      await pieza(page, 10000).fill('2')
      await page.getByLabel('Motivo (obligatorio)').fill(MOTIVO)
      await revisar(page, '05-meter')
      await boton(page, 'Ver cómo queda').click()
      await expect(dialogo(page)).toContainText('Se mete $200.00: 2 billetes de $100.')
      await expect(dialogo(page).getByRole('table', { name: /^El día de hoy/ })).toContainText('Saldo inicial$1,800.00$2,000.00Esperado en caja$1,800.00$2,000.00')
      await revisar(page, '07-sin-siguiente')
    })

    test('el cajero sabe que hubo una corrección, pero no cuánto, por qué ni quién', async ({ page }) => {
      const api = corregido()
      api.hoyPrivada = LUN
      api.cierres.pop()
      const respuestas: string[] = []
      page.on('response', async (r) => { if (r.url().includes('/api/v1/')) respuestas.push(await r.text().catch(() => '')) })
      await entrar(page, 'caja.norte', api)
      await page.goto('/corte')
      await expect(panel(page).getByRole('note')).toHaveText('Este corte tuvo una corrección. Si tienes dudas, pregunta a tu supervisor.')
      await expect(panel(page).getByText('Corregido', { exact: true })).toBeVisible()
      await expect(panel(page)).toContainText('Saldo a continuar—')
      await expect(panel(page)).not.toContainText(/1,500|Al cerrar|Corrección|admin\.demo|compostura|Queda/)
      await expect(panel(page).getByRole('button')).toHaveCount(0)
      await revisar(page, '11-cajero')
      await page.goto('/inicio')
      const inicio = page.getByRole('region', { name: /[Cc]orte/ }).first()
      await expect(inicio).toContainText('Saldo a continuar—')
      await expect(inicio).not.toContainText(/1,500|Corrección/)
      await revisar(page, '22-inicio-cajero')
      expect(respuestas.some((r) => r.includes('"corregido":true'))).toBe(true)
      expect(respuestas.join('')).not.toMatch(/compostura|admin\.demo|-50000|150000|correccionCentavos|correccionDesglose|"correcciones"/)
    })
  })
}

test('cajero con el corte de ayer corregido: ve las cifras con las que cerró', async ({ page }) => {
  const api = corregido()
  api.hoyPrivada = MAR
  await entrar(page, 'caja.norte', api)
  await page.goto('/corte')
  await expect(panel(page).getByRole('note')).toHaveText('Un corte anterior tuvo una corrección. Aquí ves las cifras con las que se cerró.')
  await expect(panel(page)).toContainText('$3,500.00')
  await expect(panel(page)).toContainText('$1,800.00')
  await expect(panel(page)).not.toContainText(/1,500\.00|Corregido|Al cerrar/)
})

test('supervisor: ve la corrección completa y no corrige', async ({ page }) => {
  await entrar(page, 'super.norte', corregido())
  await corte(page, LUN)
  await expect(panel(page)).toContainText('Este corte solo lo corrige un administrador.')
  await expect(panel(page)).toContainText('Solo lectura.')
  await expect(panel(page).getByRole('region', { name: 'Corrección de este corte' })).toContainText('admin.demo')
  await expect(panel(page).getByRole('button')).toHaveCount(0)
  await revisar(page, '10-supervisor')
  await corte(page, MAR)
  await expect(panel(page).getByRole('button')).toHaveText(['Pedir ajuste de saldo'])
})

test('sin red al guardar: se conserva todo y el reintento lleva la misma llave, sin corregir dos veces', async ({ page }) => {
  const api = await entrar(page, 'admin.demo')
  await corte(page, LUN)
  await hastaLaVista(page)
  api.pierdeRespuesta = /POST .*\/correcciones$/
  await guardar(page)
  await expect(dialogo(page).getByRole('alert')).toHaveText(SIN_RED)
  await expect(boton(page, 'Cambiar')).toBeDisabled()
  api.pierdeRespuesta = null
  await boton(page, 'Guardar corrección').click()
  await expect(page.getByText('Corte corregido. Saldo a continuar: $1,500.00.')).toBeVisible()
  const [a, b] = api.correccionesRecibidas
  expect(api.correccionesRecibidas).toHaveLength(2)
  expect(b).toEqual(a)
  expect(api.cierres[0]!.correcciones).toHaveLength(1)
})

test('sin red al pedir la vista previa: se queda lo escrito', async ({ page }) => {
  const api = await entrar(page, 'admin.demo')
  await corte(page, LUN)
  await capturar(page)
  api.sinRed = /POST .*vista-previa$/
  await boton(page, 'Ver cómo queda').click()
  await expect(dialogo(page).getByRole('alert')).toHaveText(SIN_RED)
  await expect(pieza(page, 50000)).toHaveValue('1')
  await expect(page.getByLabel('Motivo (obligatorio)')).toHaveValue(MOTIVO)
  api.sinRed = null
  await boton(page, 'Ver cómo queda').click()
  await expect(boton(page, 'Guardar corrección')).toBeVisible()
})

test('doble y triple clic: una vista previa y una corrección', async ({ page }) => {
  const api = await entrar(page, 'admin.demo')
  await corte(page, LUN)
  await capturar(page)
  await boton(page, 'Ver cómo queda').click({ clickCount: 3, delay: 60 })
  await expect(boton(page, 'Guardar corrección')).toBeVisible()
  expect(api.vistasPedidas).toHaveLength(1)
  expect(api.correccionesRecibidas).toHaveLength(0)
  await page.waitForTimeout(650)
  await boton(page, 'Guardar corrección').evaluate((b: HTMLElement) => { b.click(); b.click(); b.click() })
  await expect(dialogo(page)).toHaveCount(0)
  expect(api.correccionesRecibidas).toHaveLength(1)
})

test('las cifras cambiaron: avisa, trae las nuevas y guarda con otra llave (frame 16)', async ({ page }) => {
  const api = await entrar(page, 'admin.demo')
  await corte(page, LUN)
  await hastaLaVista(page)
  api.cierres[0]!.correcciones = [correccion('otra', -20000, 20000, 'Otra persona')]
  api.cierres[0]!.version = 2
  await guardar(page)
  const aviso = dialogo(page).getByRole('alert')
  await expect(aviso).toContainText('Las cifras cambiaron y tu corrección no se guardó.')
  await expect(aviso).toBeFocused()
  await expect(dialogo(page).getByRole('table', { name: /^Este corte/ })).toContainText('Saldo a continuar$1,800.00$1,300.00')
  await revisar(page, '16-cambiaron')
  await guardar(page)
  await expect(page.getByText('Corte corregido. Saldo a continuar: $1,300.00.')).toBeVisible()
  const [a, b] = api.correccionesRecibidas
  expect(b!.llave).not.toBe(a!.llave)
  expect(b!.cuerpo).toMatchObject({ correccionCentavos: -50000, versionVista: 2 })
  await expect(panel(page)).toContainText('±Correcciones (2)Abajo dice quién y por qué.−$700.00')
})

test('las cifras cambiaron y ya no hay tantas piezas: regresa con «Solo hay n»', async ({ page }) => {
  const api = await entrar(page, 'admin.demo')
  await corte(page, LUN)
  await hastaLaVista(page, { de: [[50000, 2]] })
  api.cierres[0]!.correcciones = [MENOS_500]
  api.cierres[0]!.version = 2
  await guardar(page)
  await expect(dialogo(page).getByRole('alert')).toHaveText('Solo hay 1')
  await expect(pieza(page, 50000)).toBeFocused()
  await expect(page.getByLabel('Motivo (obligatorio)')).toHaveValue(MOTIVO)
  expect(api.correccionesRecibidas).toHaveLength(1)
})

test('errores de la captura: qué falta, piezas de más y dinero que ya se usó (frames 14, 15 y 17)', async ({ page }) => {
  const api = await entrar(page, 'admin.demo')
  await corte(page, LUN)
  await panel(page).getByRole('button', { name: 'Corregir este corte' }).click()
  await boton(page, 'Ver cómo queda').click()
  await expect(dialogo(page).getByRole('alert')).toHaveText(['Elige si el dinero salió o entró.', 'Escribe el motivo de la corrección.0/300'])
  await expect(dialogo(page).getByRole('radio', { name: /Quitar dinero/ })).toBeFocused()
  await revisar(page, '17-faltan-datos')
  await dialogo(page).getByRole('radio', { name: /Quitar dinero/ }).check()
  await page.getByLabel('Motivo (obligatorio)').fill(MOTIVO)
  await boton(page, 'Ver cómo queda').click()
  await expect(dialogo(page).getByRole('alert')).toHaveText('Escribe cuántos billetes o monedas se movieron.')
  await pieza(page, 50000).fill('3')
  await expect(dialogo(page).getByRole('alert')).toHaveText('Solo hay 2')
  await expect(dialogo(page)).toContainText('Saldo a continuar, corregido—')
  await boton(page, 'Ver cómo queda').click()
  await expect(pieza(page, 50000)).toBeFocused()
  await revisar(page, '14-piezas-de-mas')
  expect(api.vistasPedidas).toEqual([])
  // Cambiar de opción vacía las piezas y conserva el motivo.
  await dialogo(page).getByRole('radio', { name: /Meter dinero/ }).check()
  await expect(pieza(page, 50000)).toHaveValue('')
  await expect(page.getByLabel('Motivo (obligatorio)')).toHaveValue(MOTIVO)
  await dialogo(page).getByRole('radio', { name: /Quitar dinero/ }).check()
  api.cierres[1]!.gastosEfectivoCentavos = 295000
  await pieza(page, 50000).fill('2')
  await boton(page, 'Ver cómo queda').click()
  await expect(dialogo(page).getByRole('alert')).toHaveText('No se puede quitar $1,000.00: ese dinero ya se usó después. Lo más que se puede quitar es $950.00.')
  await revisar(page, '15-no-hay-tanto')
})

test('«Cambiar» y Esc regresan con lo escrito', async ({ page }) => {
  await entrar(page, 'admin.demo')
  await corte(page, LUN)
  await hastaLaVista(page)
  await boton(page, 'Cambiar').click()
  await expect(pieza(page, 50000)).toBeFocused()
  await expect(pieza(page, 50000)).toHaveValue('1')
  await boton(page, 'Ver cómo queda').click()
  await expect(boton(page, 'Guardar corrección')).toBeVisible()
  await page.mouse.click(5, 5)
  await expect(boton(page, 'Guardar corrección')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(pieza(page, 50000)).toHaveValue('1')
})

test('cortes que no se pueden corregir: sin desglose, con el siguiente sin desglose y con un ajuste pendiente', async ({ page }) => {
  const api = escenario()
  Object.assign(api.cierres[1]!, { contadoDesglose: undefined, retiroDesglose: undefined })
  await entrar(page, 'admin.demo', api)
  await corte(page, LUN)
  await expect(panel(page)).toContainText('Este corte no se puede corregir: el siguiente se hizo antes de contar por billetes y monedas.')
  await corte(page, MAR)
  await expect(panel(page)).toContainText('Este corte no se puede corregir: se hizo antes de contar por billetes y monedas.')
  await expect(panel(page).getByRole('button')).toHaveText(['Meter o quitar dinero hoy'])
  await revisar(page, '13-sin-desglose')
  api.cierres = escenario().cierres
  api.ajustePendiente = { cierreId: `c-${MAR}`, ajusteCentavos: 5000, ajusteDesglose: piezas([[5000, 1]]), motivo: 'x', por: quien('super.norte'), en: `${HOY}T15:00:00.000Z` }
  await corte(page, MAR)
  await expect(panel(page)).toContainText('Resuélvelo antes de corregir este corte.')
  await expect(panel(page).getByRole('link', { name: 'Ver en Solicitudes' })).toBeVisible()
  await expect(panel(page).getByRole('button')).toHaveCount(0)
  await revisar(page, '23-ajuste-pendiente')
})

test('ajuste pendiente que llegó mientras se corregía', async ({ page }) => {
  const api = await entrar(page, 'admin.demo')
  await corte(page, MAR)
  await capturar(page, { de: [[20000, 1]] })
  api.ajustePendiente = { cierreId: `c-${MAR}`, ajusteCentavos: 5000, ajusteDesglose: piezas([[5000, 1]]), motivo: 'x', por: quien('super.norte'), en: `${HOY}T15:00:00.000Z` }
  await boton(page, 'Ver cómo queda').click()
  await expect(dialogo(page).getByRole('alert')).toHaveText('Hay un ajuste pendiente en Solicitudes. Resuélvelo y vuelve a intentar.')
  await expect(page.getByText('Resuélvelo antes de corregir este corte.')).toBeAttached()
  await expect(page.locator('main').getByText('Corregir este corte', { exact: true })).toHaveCount(0)
})

test('ajuste y corrección a la vez: el ajuste no cuenta dos veces la corrección', async ({ page }) => {
  const api = corregido()
  Object.assign(api.cierres[1]!, { correcciones: [correccion('k2', -20000, 20000)], version: 3 })
  await entrar(page, 'admin.demo', api)
  await corte(page, MAR)
  await panel(page).getByRole('button', { name: 'Meter o quitar dinero hoy' }).click()
  await expect(dialogo(page)).toContainText('Saldo a continuar actual$1,600.00')
  await page.locator('#ajuste-10000').fill('1')
  await page.getByLabel('Motivo (obligatorio)').fill('Se metió cambio.')
  await boton(page, 'Aplicar ajuste').click()
  await expect(page.getByText('Saldo ajustado: $1,700.00.')).toBeVisible()
  expect(api.ajustesRecibidos[0]!.cuerpo).toEqual({ ajusteCentavos: 10000, ajusteDesglose: piezas([[10000, 1]]), motivo: 'Se metió cambio.', versionVista: 3 })
  await expect(panel(page)).toContainText('Se hizo el mié 30 dic 2026.')
  await expect(panel(page)).toContainText('Sin la corrección era $1,900.00.')
  await expect(panel(page)).toContainText('Este corte cambió por la corrección del lun 28')
  const tabla = panel(page).getByRole('table', { name: 'Billetes y monedas del cierre' })
  await expect(tabla.getByRole('columnheader')).toHaveText(['Pieza', 'Contado', 'Retiro', 'Ajuste', 'Corrección', 'Queda'])
  await revisar(page, '24-ajuste-y-correccion')
  await page.setViewportSize({ width: 390, height: 844 })
  await expect(tabla.getByRole('columnheader')).toHaveText(['Pieza', 'Contado', 'Retiro', 'Cambio', 'Queda'])
  await revisar(page, '24-ajuste-y-correccion')
})

for (const [usuario, abre, manda] of [['admin.demo', 'Meter o quitar dinero hoy', 'Aplicar ajuste'], ['super.norte', 'Pedir ajuste de saldo', 'Pedir ajuste']] as const) {
  for (const refresca of [true, false]) {
    test(`${usuario}: otra persona corrige con el ajuste abierto, ${refresca ? 'y la ventana recupera el foco (caso A)' : 'sin refresco (caso B)'}`, async ({ page }) => {
      const api = await entrar(page, usuario)
      await corte(page, MAR)
      await panel(page).getByRole('button', { name: abre }).click()
      await page.locator('#ajuste-10000').fill('1')
      await page.getByLabel('Motivo (obligatorio)').fill('Se metió cambio.')
      Object.assign(api.cierres[1]!, { correcciones: [MENOS_500], version: 2 })
      if (refresca) {
        const llego = page.waitForResponse(/cierres\/dia/)
        await page.evaluate(() => { document.dispatchEvent(new Event('visibilitychange', { bubbles: true })) })
        await llego
        await expect(page.locator('main')).toContainText('$1,300.00')
      }
      await expect(dialogo(page)).toContainText('Saldo a continuar actual$1,800.00')
      await boton(page, manda).click()
      const aviso = dialogo(page).getByRole('alert')
      await expect(aviso).toContainText('Las cifras cambiaron y tu ajuste no se guardó.')
      await expect(aviso).toBeFocused()
      // Viaja lo que se vio, con su versión; la captura empieza otra vez y un segundo clic no manda nada.
      expect(api.ajustesRecibidos.map((a) => a.cuerpo)).toEqual([{ ajusteCentavos: 10000, ajusteDesglose: piezas([[10000, 1]]), motivo: 'Se metió cambio.', versionVista: 1 }])
      await expect(dialogo(page)).toContainText('Saldo a continuar actual$1,300.00')
      await expect(page.locator('#ajuste-50000')).toHaveValue('1')
      await expect(page.locator('#ajuste-10000')).toHaveValue('0')
      await boton(page, manda).click()
      await expect(dialogo(page)).toContainText('No cambiaste ninguna cantidad.')
      expect(api.ajustesRecibidos).toHaveLength(1)
      await page.locator('#ajuste-10000').fill('1')
      await boton(page, manda).click()
      await expect(dialogo(page)).toHaveCount(0)
      expect(api.ajustesRecibidos[1]!.cuerpo).toEqual({ ajusteCentavos: 10000, ajusteDesglose: piezas([[10000, 1]]), motivo: 'Se metió cambio.', versionVista: 2 })
    })
  }
}

test('ajuste en pesos: si otra persona ajusta con el diálogo abierto, se escribe otra vez', async ({ page }) => {
  const api = escenario()
  Object.assign(api.cierres[1]!, { contadoDesglose: undefined, retiroDesglose: undefined })
  await entrar(page, 'admin.demo', api)
  await corte(page, MAR)
  await panel(page).getByRole('button', { name: 'Meter o quitar dinero hoy' }).click()
  await page.getByLabel('Saldo a continuar correcto').fill('2400')
  await page.getByLabel('Motivo (obligatorio)').fill('Se metió cambio.')
  Object.assign(api.cierres[1]!, { ajusteSaldoCentavos: -50000, version: 2 })
  await boton(page, 'Aplicar ajuste').click()
  await expect(dialogo(page).getByRole('alert')).toContainText('Las cifras cambiaron y tu ajuste no se guardó.')
  await expect(page.getByLabel('Saldo a continuar correcto')).toHaveValue('')
  await expect(dialogo(page)).toContainText('Saldo a continuar actual (con ajuste de -$500.00)')
  await boton(page, 'Aplicar ajuste').click()
  await expect(dialogo(page)).toContainText('Escribe el saldo a continuar correcto.')
  expect(api.ajustesRecibidos).toHaveLength(1)
})

for (const ancho of [600, 1024, 1180, 1280, 1366]) {
  test(`ajuste y corrección a ${ancho}: la tabla de piezas cabe con cifras grandes`, async ({ page }) => {
    await page.setViewportSize({ width: ancho, height: 820 })
    const api = escenario()
    api.cierres[1] = delMartes({
      contadoCentavos: 15000000, contadoDesglose: piezas([[100000, 150]]), retiroBancoCentavos: 3000000, retiroDesglose: piezas([[100000, 30]]), ajusteSaldoCentavos: 1200000, ajusteDesglose: piezas([[100000, 12]]),
      correcciones: [correccion('k2', 1200000, 100000)], version: 3,
    })
    await entrar(page, 'admin.demo', api)
    await corte(page, MAR)
    const tabla = panel(page).getByRole('table', { name: 'Billetes y monedas del cierre' })
    await expect(tabla.getByRole('columnheader')).toHaveText(['Pieza', 'Contado', 'Retiro', 'Ajuste', 'Corrección', 'Queda'])
    const [t, p] = [(await tabla.boundingBox())!, (await panel(page).boundingBox())!]
    expect(t.x + t.width).toBeLessThanOrEqual(p.x + p.width - 8)
    await revisar(page, '25-tabla-ancha')
  })
}

test('a 390, doble toque en «Cambiar»: regresa a la captura y no se pierde nada', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await entrar(page, 'admin.demo')
  await corte(page, LUN)
  await hastaLaVista(page)
  const c = (await boton(page, 'Cambiar').boundingBox())!
  await page.mouse.dblclick(c.x + c.width / 2, c.y + c.height / 2, { delay: 40 })
  await expect(boton(page, 'Ver cómo queda')).toBeVisible()
  await expect(pieza(page, 50000)).toHaveValue('1')
  await expect(page.getByLabel('Motivo (obligatorio)')).toHaveValue(MOTIVO)
  // Pasado el doble toque, «Volver» sí cierra.
  await page.waitForTimeout(650)
  await boton(page, 'Volver').click()
  await expect(dialogo(page)).toHaveCount(0)
})

test('a 1180, doble clic en «Meter o quitar dinero hoy»: el diálogo se queda abierto', async ({ page }) => {
  await page.setViewportSize({ width: 1180, height: 820 })
  await entrar(page, 'admin.demo')
  await corte(page, MAR)
  const b = panel(page).getByRole('button', { name: 'Meter o quitar dinero hoy' })
  await b.scrollIntoViewIfNeeded()
  const c = (await b.boundingBox())!
  await page.mouse.dblclick(c.x + c.width / 2, c.y + c.height / 2, { delay: 120 })
  await page.waitForTimeout(400)
  await expect(dialogo(page)).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(dialogo(page)).toHaveCount(0)
})

test('se corrigió y se deshizo: el saldo es el de antes y las dos quedan (frame 12)', async ({ page }) => {
  const api = escenario()
  Object.assign(api.cierres[0]!, { correcciones: [correccion('k2', 50000, 50000, 'Era de otro día.'), MENOS_500], version: 3 })
  await entrar(page, 'admin.demo', api)
  await corte(page, LUN)
  await expect(panel(page)).toContainText('±Correcciones (2)Abajo dice quién y por qué.$0.00')
  await expect(panel(page)).toContainText('Al cerrar era $2,000.00.')
  await expect(panel(page).getByRole('region', { name: 'Correcciones de este corte' }).getByRole('listitem')).toHaveCount(2)
  await revisar(page, '12-deshecho')
})

test('Inicio del administrador y Solicitudes cuentan la corrección', async ({ page }) => {
  const api = corregido()
  api.hoyPrivada = LUN
  api.cierres.pop()
  api.ajustePendiente = { cierreId: `c-${LUN}`, ajusteCentavos: 5000, ajusteDesglose: piezas([[5000, 1]]), motivo: 'Apareció', por: quien('super.norte'), en: `${LUN}T23:40:00.000Z` }
  await entrar(page, 'admin.demo', api)
  await page.goto('/inicio')
  await expect(page.locator('main')).toContainText('±Corrección−$500.00')
  await expect(page.locator('main')).toContainText('Saldo a continuar$1,500.00')
  await page.goto('/solicitudes')
  await expect(page.getByRole('region', { name: 'Detalle de la solicitud' })).toContainText('$1,500.00 → $1,550.00')
})

test('con la API anterior y sin correcciones no hay nada nuevo', async ({ page }) => {
  const api = escenario()
  api.apiSin057 = true
  await entrar(page, 'admin.demo', api)
  await corte(page, LUN)
  await expect(panel(page)).not.toContainText(/Correc|Corregi|Al cerrar era|NaN/)
  await corte(page, MAR)
  await expect(panel(page).getByRole('button')).toHaveText(['Meter o quitar dinero hoy'])
  await expect(panel(page)).toContainText('Contado − retiro')
})

test.describe('Reportes', () => {
  const caja = (page: Page) => page.getByRole('region', { name: 'Efectivo en caja' })
  const reporteCon = (extra: object) => { const r = reporteF1(); return { ...r, efectivoEnCaja: { ...r.efectivoEnCaja!, ...extra } } as typeof r }

  test('Día: corregido, y cambiado por el corte anterior (frames 18 y 19)', async ({ page }) => {
    const api = escenario()
    api.reporteCierre = reporteCon({ correcciones: 1, correccionesCentavos: -50000, original: { saldoInicialCentavos: 471500, diferenciaCentavos: -5000, saldoAContinuarCentavos: 268950 } })
    await entrar(page, 'super.norte', api)
    await page.goto('/reportes/dia?fecha=2026-12-14')
    await expect(caja(page)).toContainText('±Correcciones-$500.00')
    await expect(caja(page).getByRole('note').first()).toContainText('Corte corregido. Al cerrar, el saldo a continuar era $2,689.50.')
    await revisar(page, '18-dia-corregido')
    api.reporteCierre = reporteCon({ saldoInicialCorregido: { montoCentavos: -50000, cierreFecha: '2026-12-12' }, original: { saldoInicialCentavos: 471500, diferenciaCentavos: -55000, saldoAContinuarCentavos: 268950 } })
    await page.reload()
    await expect(caja(page).getByRole('note').first()).toContainText('Cambió por la corrección del sáb 12 dic 2026. Al cerrar, el saldo inicial era $4,715.00 y faltaban $550.00.')
    await revisar(page, '19-dia-siguiente')
    await caja(page).getByRole('link', { name: 'Ver el corte' }).click()
    await expect(page).toHaveURL(/\/corte\?dia=/)
  })

  test('Mes: cuántos cortes corregidos y cómo eran; sin correcciones, como siempre (frame 20)', async ({ page }) => {
    const mes = PERIODOS['A/mes/2026-12']!
    let dto = mes
    const cortes = page.getByRole('region', { name: 'Cortes de caja' })
    dto = { ...mes, cortes: { ...mes.cortes, cortesCorregidos: 1, faltantesAlCerrarCentavos: 55000, sobrantesAlCerrarCentavos: mes.cortes.sobrantesCentavos } }
    await entrar(page, 'super.norte')
    await page.route(/\/api\/v1\/reportes\/mes(\?|$)/, (r) => r.fulfill({ json: dto }))
    await page.goto('/reportes/mes')
    await expect(cortes).toContainText('ya con las correcciones.')
    await expect(cortes).toContainText('1 corte corregido. Al cerrar, los faltantes eran $550.00.')
    await expect(cortes).toContainText('el retiro y las diferencias no cambian por esto.')
    await revisar(page, '20-mes')
    dto = { ...mes, cortes: { ...mes.cortes, cambioDesdeAntes: true, faltantesAlCerrarCentavos: 55000 } }
    await page.reload()
    await expect(cortes).toContainText('Cambió por una corrección de un corte anterior a este mes.')
    dto = mes
    await page.reload()
    await expect(cortes).toContainText('Lo que se guardó al cerrar')
    await expect(cortes).not.toContainText(/correc|corregid/i)
  })
})
