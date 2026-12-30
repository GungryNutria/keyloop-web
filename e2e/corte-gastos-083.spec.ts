import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { ApiFalsa, CONTRASENA, PERSONAS, type CierreFalso, type GastoFalso } from './api-falsa'
import { quieto } from './quieto'

// SCRUM-83: «Gastos del día» como tabla, con «Agregar gasto» y «Contar la caja» arriba. Escenario ficticio, mar 29 dic 2026 en Demo Norte:
//   saldo inicial 1,215.50 + efectivo 2,700.00 − gastos 1,325.50 = esperado 2,590.00
// Con CAPTURAS_083=<carpeta> guarda las pantallas.

const HOY = '2026-12-29'
const AYER = '2026-12-28'
const quien = (usuario: string) => ({ id: PERSONAS[usuario]!.id, nombre: usuario })
const gasto = (folio: number, montoCentavos: number, concepto: string, hora: string, usuario: string, extra: Partial<GastoFalso> = {}): GastoFalso => ({
  id: `g${folio}`, folio, montoCentavos, concepto, autorizo: null, estado: 'registrado', registradoPor: quien(usuario), creadoEn: `${HOY}T${hora}:00.000Z`, cancelacion: null, dia: HOY, ...extra,
})
const CIERRE_DE_AYER: CierreFalso = {
  id: 'c-ayer', fecha: AYER, saldoInicial: { centavos: 121550, origen: 'arrastre', desdeCierre: '2026-12-27', diasSinCerrar: [] }, efectivoCobradoCentavos: 0, gastosEfectivoCentavos: 0,
  ticketsEfectivo: 0, gastosRegistrados: 0, gastosCancelados: 0, contadoCentavos: 121550, retiroBancoCentavos: 0, ajusteSaldoCentavos: 0, observaciones: null, cerradoPor: quien('super.norte'),
  cerradoEn: `${AYER}T23:00:00.000Z`, ajuste: null,
}

function escenario() {
  const api = new ApiFalsa()
  api.hoyPrivada = HOY
  api.solicitudesPendientes = 0
  api.gastos = [
    gasto(41, 18000, 'Garrafones de agua', '15:12', 'caja.norte'),
    gasto(42, 64550, 'Material de limpieza', '15:48', 'caja.norte', { autorizo: 'Laura Muestra' }),
    gasto(43, 9000, 'Hojas para la impresora', '16:05', 'super.norte', { estado: 'cancelado', cancelacion: { en: `${HOY}T16:10:00.000Z`, solicitadaPor: quien('super.norte'), autorizoPor: quien('admin.demo'), motivo: 'Repetido' } }),
    gasto(44, 50000, 'Reparación de la pluma', '16:31', 'super.norte'),
  ]
  api.cobrosEfectivo = { [HOY]: { centavos: 270000, tickets: 9 } }
  api.cierres = [{ ...CIERRE_DE_AYER }]
  return api
}

async function entrar(page: Page, usuario: string, api = escenario()) {
  await api.instalar(page)
  await page.goto('/entrar')
  await page.getByLabel('Usuario').fill(usuario)
  await page.getByLabel('Contraseña').fill(CONTRASENA)
  await page.getByRole('button', { name: /^Entrar/ }).click()
  if (PERSONAS[usuario]!.privadas.length > 1) await page.getByRole('button', { name: 'Entrar a Demo Norte' }).click()
  await expect(page).toHaveURL('/')
  return api
}

const gastos = (page: Page) => page.getByRole('region', { name: /^(Gastos del día|Mis gastos de hoy)$/ })
const agregar = (page: Page) => gastos(page).getByRole('button', { name: 'Agregar gasto' })
const contar = (page: Page) => gastos(page).getByRole('link', { name: 'Contar la caja' })
const seguir = (page: Page) => gastos(page).getByRole('link', { name: 'Seguir contando' })
const ventana = (page: Page) => page.getByRole('dialog', { name: 'Agregar gasto' })
const casilla = (page: Page, d: number) => page.locator(`#contado-${d}`)
const guardar = (page: Page) => ventana(page).getByRole('button', { name: 'Agregar gasto' })

async function llenar(page: Page, monto = '350', concepto = 'Focos para la caseta') {
  await agregar(page).click()
  await expect(ventana(page).getByLabel('Monto')).toBeFocused()
  await ventana(page).getByLabel('Monto').fill(monto)
  await ventana(page).getByLabel('Concepto').fill(concepto)
}
async function contarAMedias(page: Page) {
  await page.goto('/corte')
  await contar(page).click()
  await casilla(page, 100000).focus()
  for (const n of [1, 1, 3, 2]) { await page.keyboard.type(String(n)); await page.keyboard.press('Enter') }
  await expect(casilla(page, 5000)).toBeFocused()
  await page.getByRole('navigation', { name: 'Ruta' }).getByRole('link', { name: 'Corte de caja' }).click()
}

async function revisar(page: Page, nombre: string) {
  await quieto(page)
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
  const r = await new AxeBuilder({ page }).exclude('button[aria-controls="cajon-principal"]').analyze()
  expect(r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'), JSON.stringify(r.violations.map((v) => [v.id, v.nodes[0]?.html]))).toEqual([])
  const carpeta = process.env.CAPTURAS_083
  if (carpeta) await page.screenshot({ path: `${carpeta}/${nombre}.png`, fullPage: true })
}

for (const ancho of [360, 1180, 1366]) {
  test.describe(`SCRUM-83 a ${ancho} px`, () => {
    test.use({ viewport: { width: ancho, height: ancho === 360 ? 740 : 768 } })

    test('sin gastos, con gastos y la ventana (frames 08, 09a y 10)', async ({ page }) => {
      const api = await entrar(page, 'super.norte')
      const antes = api.gastos
      api.gastos = []
      await page.goto('/corte')
      await expect(gastos(page)).toContainText('Todavía no hay gastos hoy.')
      await expect(gastos(page)).not.toContainText('Total')
      await revisar(page, `08-sin-gastos-${ancho}`)
      api.gastos = antes
      await page.reload()
      await expect(gastos(page)).toContainText('Total · 3 gastos · Los cancelados no cuentan$1,325.50')
      for (const boton of [agregar(page), contar(page), gastos(page).getByRole('button', { name: 'Cancelar el gasto 42' })]) expect((await boton.boundingBox())!.height).toBeGreaterThanOrEqual(44)
      // Una sola fila de botones, a la misma altura.
      expect((await agregar(page).boundingBox())!.y).toBe((await contar(page).boundingBox())!.y)
      await revisar(page, `09a-con-gastos-${ancho}`)
      await llenar(page)
      await expect(ventana(page)).toContainText('Sale del efectivo de la caja.')
      await revisar(page, `10-agregar-gasto-${ancho}`)
      await page.keyboard.press('Escape')
      await expect(ventana(page)).toHaveCount(0)
      await expect(agregar(page)).toBeFocused()
      expect(api.altasGasto).toHaveLength(0)
    })

    test('el cajero ve los suyos, sin quién registró (frame 09b)', async ({ page }) => {
      await entrar(page, 'caja.norte')
      await page.goto('/corte')
      await expect(gastos(page)).toContainText('Total de tus gastos · 2 gastos$825.50')
      await expect(gastos(page)).not.toContainText('Registró')
      await expect(gastos(page)).not.toContainText('caja.norte')
      await expect(gastos(page)).toContainText('Autorizó: Laura Muestra')
      await revisar(page, `09b-cajero-${ancho}`)
    })

    test('un gasto con el conteo a medias no lo borra y se avisa (frames 12, 13 y 14)', async ({ page }) => {
      const api = await entrar(page, 'super.norte')
      await contarAMedias(page)
      await expect(seguir(page)).toBeVisible()
      await expect(gastos(page)).toContainText(/Tienes un conteo sin terminar de las \d\d:\d\d\. No se pierde si agregas un gasto\./)
      await revisar(page, `12-conteo-a-medias-${ancho}`)

      await llenar(page)
      await ventana(page).getByLabel('Concepto').press('Enter')
      await expect(page.getByRole('status').filter({ hasText: 'Gasto 45 agregado · $350.00.' })).toBeVisible()
      await expect(ventana(page)).toHaveCount(0)
      await expect(agregar(page)).toBeFocused()
      await expect(gastos(page).getByRole('status')).toContainText(/Tu conteo de las \d\d:\d\d sigue guardado\.El esperado cambió de \$2,590\.00 a \$2,240\.00\. Si ya habías contado ese dinero, corrige tu conteo\./)
      await revisar(page, `13-gasto-agregado-${ancho}`)
      expect(api.altasGasto).toHaveLength(1)

      await seguir(page).click()
      const aviso = page.getByRole('status').filter({ hasText: 'El esperado cambió desde que empezaste a contar.' })
      await expect(aviso).toContainText('Pasó de $2,590.00 a $2,240.00 por el gasto 45. Tus casillas siguen como las dejaste. Si ese dinero ya estaba contado, corrige esas piezas.')
      await expect(casilla(page, 100000)).toBeFocused()
      await expect(casilla(page, 10000)).toHaveValue('2')
      await revisar(page, `14-volver-al-conteo-${ancho}`)
      // Corregir una pieza no quita el aviso, y las reglas de Enter siguen.
      await page.keyboard.type('2')
      await page.keyboard.press('Enter')
      await expect(casilla(page, 50000)).toBeFocused()
      await page.reload()
      await expect(aviso).toBeVisible()
      await expect(casilla(page, 100000)).toHaveValue('2')
    })
  })
}

test.describe('SCRUM-83: reglas', () => {
  test('un cobro, o un gasto con un cobro de por medio, avisa solo con las cifras; si el esperado vuelve a ser el de antes, no hay aviso', async ({ page }) => {
    const api = await entrar(page, 'super.norte')
    await contarAMedias(page)
    api.cobrosEfectivo = { [HOY]: { centavos: 300000, tickets: 10 } }
    await page.reload()
    await expect(gastos(page).getByRole('status')).toContainText('El esperado cambió de $2,590.00 a $2,890.00.')
    await llenar(page)
    await guardar(page).click()
    await expect(gastos(page).getByRole('status')).toContainText('de $2,590.00 a $2,540.00')
    await seguir(page).click()
    const nota = page.getByRole('status').filter({ hasText: 'El esperado cambió' })
    await expect(nota).toContainText('Pasó de $2,590.00 a $2,540.00. Tus casillas')
    await expect(nota).not.toContainText('por el gasto')
    api.cobrosEfectivo = { [HOY]: { centavos: 305000, tickets: 11 } }
    await page.goto('/corte')
    await expect(gastos(page)).toContainText('Tienes un conteo sin terminar')
    await expect(gastos(page).getByRole('status')).toHaveCount(0)
  })

  test('doble clic al abrir no la cierra; mientras guarda tampoco se cierra y no se manda dos veces', async ({ page }) => {
    const api = await entrar(page, 'caja.norte')
    await page.goto('/corte')
    await agregar(page).dblclick()
    await expect(ventana(page)).toBeVisible()
    await page.mouse.click(5, 5)
    await expect(ventana(page)).toBeVisible()
    await ventana(page).getByLabel('Monto').fill('350')
    await ventana(page).getByLabel('Concepto').fill('Focos')
    let soltar = () => {}
    const espera = new Promise<void>((r) => { soltar = r })
    await page.route('**/api/v1/gastos', async (r) => { if (r.request().method() === 'POST') await espera; await r.fallback() })
    await guardar(page).dblclick()
    await expect(ventana(page).getByRole('progressbar')).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(ventana(page)).toBeVisible()
    soltar()
    await expect(ventana(page)).toHaveCount(0)
    await expect(agregar(page)).toBeFocused()
    expect(api.altasGasto).toHaveLength(1)
  })

  test('sin red: el foco va al aviso, lo escrito sigue y al reabrir y repetir el mismo gasto se usa la misma llave', async ({ page }) => {
    const api = await entrar(page, 'super.norte')
    await page.goto('/corte')
    await llenar(page)
    const llaves: (string | undefined)[] = []
    page.on('request', (r) => { if (r.method() === 'POST' && r.url().endsWith('/gastos')) llaves.push(r.headers()['idempotency-key']) })
    api.sinRed = /gastos/
    await guardar(page).click()
    await expect(ventana(page).getByRole('alert')).toBeFocused()
    await expect(ventana(page).getByLabel('Monto')).toHaveValue('$350.00')
    await expect(ventana(page).getByLabel('Concepto')).toHaveValue('Focos para la caseta')
    api.sinRed = null
    await ventana(page).getByRole('button', { name: 'Volver' }).click()
    await expect(agregar(page)).toBeFocused()
    await llenar(page)
    await guardar(page).click()
    await expect(ventana(page)).toHaveCount(0)
    expect(llaves).toHaveLength(2)
    expect(llaves[1]).toBe(llaves[0])
  })

  test('sin conexión: sale el error, se puede cerrar y al volver la red no se manda nada', async ({ page, context }) => {
    const api = await entrar(page, 'caja.norte')
    await page.goto('/corte')
    await llenar(page)
    await context.setOffline(true)
    // `page.route` contesta aunque el navegador esté sin red; se corta igual que lo haría ella.
    api.sinRed = /gastos/
    await guardar(page).click()
    await expect(ventana(page).getByRole('alert')).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(ventana(page)).toHaveCount(0)
    api.sinRed = null
    const envios: string[] = []
    page.on('request', (r) => { if (r.method() === 'POST') envios.push(r.url()) })
    const releida = page.waitForResponse((r) => r.url().includes('/gastos?') && r.ok())
    await context.setOffline(false)
    await releida
    await page.waitForTimeout(500)
    expect(envios).toEqual([])
    expect(api.altasGasto).toHaveLength(0)
    expect(api.gastos).toHaveLength(4)
  })

  test('se guarda y se pierde la respuesta: se trata como guardado, y un segundo gasto idéntico tiene otro folio', async ({ page }) => {
    const api = await entrar(page, 'caja.norte')
    await page.goto('/corte')
    await llenar(page)
    api.pierdeRespuesta = /POST .*\/gastos$/
    await guardar(page).click()
    await expect(page.getByRole('status').filter({ hasText: 'Gasto 45 agregado · $350.00.' })).toBeVisible()
    await expect(ventana(page)).toHaveCount(0)
    await expect(agregar(page)).toBeFocused()
    api.pierdeRespuesta = null
    await llenar(page)
    await guardar(page).click()
    await expect(page.getByRole('status').filter({ hasText: 'Gasto 46 agregado · $350.00.' })).toBeVisible()
    expect(api.altasGasto[1]!.llave).not.toBe(api.altasGasto[0]!.llave)
    expect(api.gastos).toHaveLength(6)
  })

  test('se pierde la respuesta y tampoco se puede leer la lista: se sabe al volver la red, sin borrar otro gasto que ya se escribía', async ({ page, context }) => {
    const api = await entrar(page, 'caja.norte')
    await page.goto('/corte')
    await llenar(page)
    api.pierdeRespuesta = /POST .*\/gastos$/
    api.sinRed = /^GET .*\/(gastos|cierres)/
    await guardar(page).click()
    await expect(ventana(page).getByRole('alert')).toBeFocused()
    await ventana(page).getByLabel('Concepto').fill('Pilas')
    await context.setOffline(true)
    api.pierdeRespuesta = null
    api.sinRed = null
    // Al volver la red, la lista se relee sola, con la ventana abierta.
    await context.setOffline(false)
    // Se ve en el aviso de abajo, que con la ventana abierta un lector de pantalla no alcanza: a él se le dice dentro.
    await expect(page.locator('.MuiSnackbar-root')).toContainText('Gasto 45 agregado · $350.00.')
    await expect(ventana(page).getByRole('status')).toHaveText('Gasto 45 agregado · $350.00.')
    await expect(ventana(page).getByRole('alert')).toHaveCount(0)
    await expect(ventana(page).getByLabel('Monto')).toHaveValue('$350.00')
    await expect(ventana(page).getByLabel('Concepto')).toHaveValue('Pilas')
    expect(api.altasGasto).toHaveLength(1)
    await guardar(page).click()
    await expect(page.getByRole('status').filter({ hasText: 'Gasto 46 agregado' })).toBeVisible()
    expect(api.gastos.map((g) => g.concepto).slice(-2)).toEqual(['Focos para la caseta', 'Pilas'])
  })

  test('un segundo gasto idéntico que no llega a la API no se confunde con el primero, aunque la lista se relea después', async ({ page }) => {
    const api = await entrar(page, 'caja.norte')
    await page.goto('/corte')
    await expect(agregar(page)).toBeEnabled()
    let soltar = () => {}
    const espera = new Promise<void>((r) => { soltar = r })
    await page.route('**/api/v1/gastos?**', async (r) => { await espera; await r.fallback() })
    await llenar(page)
    await guardar(page).click()
    await expect(ventana(page)).toHaveCount(0)
    await llenar(page)
    api.sinRed = /^POST .*\/gastos$/
    await guardar(page).click()
    await expect(ventana(page).getByRole('alert')).toBeFocused()
    soltar()
    // La ventana deja la lista fuera del árbol accesible.
    await expect(page.getByRole('row', { name: /^45 /, includeHidden: true })).toBeAttached()
    await expect(ventana(page).getByRole('alert')).toBeVisible()
    await expect(ventana(page).getByLabel('Concepto')).toHaveValue('Focos para la caseta')
    api.sinRed = null
    await guardar(page).click()
    await expect(page.getByRole('status').filter({ hasText: 'Gasto 46 agregado · $350.00.' })).toBeVisible()
    expect(api.gastos).toHaveLength(6)
  })

  test('«Agregar gasto» espera a que la lista se lea; si falla, se puede reintentar', async ({ page }) => {
    const api = await entrar(page, 'caja.norte')
    api.sinRed = /^GET .*\/gastos/
    await page.goto('/corte')
    await expect(gastos(page).getByRole('button', { name: 'Reintentar' })).toBeVisible()
    await expect(agregar(page)).toBeDisabled()
    api.sinRed = null
    await gastos(page).getByRole('button', { name: 'Reintentar' }).click()
    await expect(agregar(page)).toBeEnabled()
    // Con la lista ya leída, que una relectura falle no lo apaga.
    api.sinRed = /^GET .*\/gastos/
    await llenar(page)
    await guardar(page).click()
    await expect(ventana(page)).toHaveCount(0)
    await expect(gastos(page).getByRole('button', { name: 'Reintentar' })).toBeVisible()
    await expect(agregar(page)).toBeEnabled()
  })

  for (const usuario of ['caja.norte', 'super.norte']) {
    test(`corrigen el corte anterior con el conteo a medias: ${usuario === 'caja.norte' ? 'el cajero no ve cifras' : 'el supervisor sí'}, en Corte y al contar`, async ({ page }) => {
      const api = await entrar(page, usuario)
      await contarAMedias(page)
      Object.assign(api.cierres[0]!, { contadoCentavos: 71550, retiroBancoCentavos: 0, ajusteSaldoCentavos: -50000 })
      await page.reload()
      const [enCorte, alContar] = [gastos(page).getByRole('status'), page.getByRole('status').filter({ hasText: 'El esperado cambió desde que empezaste a contar.' })]
      if (usuario === 'caja.norte') {
        await expect(enCorte).toContainText('El esperado cambió desde que empezaste a contar. Revisa tu conteo.')
        await expect(enCorte).not.toContainText('$')
      } else await expect(enCorte).toContainText(/El esperado cambió de \$2,590\.00 a \$/)
      await seguir(page).click()
      await expect(alContar).toContainText(usuario === 'caja.norte' ? 'Revisa tu conteo.' : 'Pasó de $2,590.00 a $')
      if (usuario === 'caja.norte') await expect(alContar).not.toContainText('$')
    })

    test(`409 al cerrar porque cambió el saldo inicial: ${usuario}`, async ({ page }) => {
      const api = await entrar(page, usuario)
      await page.goto('/corte/contar')
      await casilla(page, 100000).focus()
      // $2,590.00: 2 de 1,000, 1 de 500, 1 de 50 y 2 de 20.
      for (const n of [2, 1, 0, 0, 1, 2, 0, 0, 0, 0, 0]) { await page.keyboard.type(String(n)); await page.keyboard.press('Enter') }
      await page.getByRole('button', { name: 'Revisar cierre' }).click()
      Object.assign(api.cierres[0]!, { ajusteSaldoCentavos: -50000 })
      await page.getByRole('dialog').getByRole('button', { name: 'Cerrar el día' }).click()
      const alerta = page.getByRole('alert').filter({ hasText: /esperado/i })
      await expect(alerta).toBeFocused()
      if (usuario === 'caja.norte') await expect(alerta).toHaveText('El esperado cambió desde que empezaste a contar. Revisa tu conteo.')
      else await expect(alerta).toContainText('El esperado pasó de $2,590.00 a $2,090.00.')
      expect(api.cierres).toHaveLength(1)
    })
  }

  test('si cierran el día con la ventana abierta, no se pierde lo escrito y al salir el foco va al título', async ({ page }) => {
    const api = await entrar(page, 'super.norte')
    await page.goto('/corte')
    await llenar(page)
    api.diaCerrado = true
    api.cierres.push({ ...CIERRE_DE_AYER, id: 'c-hoy', fecha: HOY, cerradoEn: `${HOY}T23:00:00.000Z` })
    await guardar(page).click()
    await expect(ventana(page).getByRole('alert')).toContainText('La caja de hoy ya está cerrada')
    await expect(page.getByText('Día cerrado', { exact: true }).first()).toBeAttached()
    await expect(ventana(page).getByLabel('Concepto')).toHaveValue('Focos para la caseta')
    await ventana(page).getByRole('button', { name: 'Volver' }).click()
    await expect(agregar(page)).toHaveCount(0)
    await expect(contar(page)).toHaveCount(0)
    await expect(gastos(page).getByRole('heading', { name: 'Gastos del día' })).toBeFocused()
  })

  test('otro día sin cerrar: se cuenta, pero no se agregan gastos', async ({ page }) => {
    const api = escenario()
    api.cierres = [{ ...CIERRE_DE_AYER, fecha: '2026-12-27' }]
    await entrar(page, 'super.norte', api)
    await page.goto(`/corte?dia=${AYER}`)
    await expect(contar(page)).toHaveAttribute('href', `/corte/contar?dia=${AYER}`)
    await expect(gastos(page)).toContainText('No hay gastos en este día.')
    await expect(agregar(page)).toHaveCount(0)
  })

  for (const ancho of [600, 1024, 1280]) {
    test(`textos y montos largos caben a ${ancho} px`, async ({ page }) => {
      await page.setViewportSize({ width: ancho, height: 800 })
      const api = escenario()
      api.gastos.push(gasto(12045, 12345650, 'Mantenimientocorrectivoypreventivodelaplumadeaccesovehicular y cambio de motor del portón', '17:00', 'super.norte', { autorizo: 'María Guadalupe Hernández Villarreal de la Garza', solicitud: { por: quien('super.norte'), motivo: 'Repetido', en: `${HOY}T17:30:00.000Z` } }))
      await entrar(page, 'super.norte', api)
      await page.goto('/corte')
      await expect(gastos(page)).toContainText('$123,456.50')
      await expect(gastos(page)).toContainText('Cancelación pendiente')
      const sobra = await gastos(page).getByRole('table').evaluate((t) => t.getBoundingClientRect().right - t.parentElement!.getBoundingClientRect().right)
      expect(sobra).toBeLessThanOrEqual(0)
      await gastos(page).getByRole('table').scrollIntoViewIfNeeded()
      // Ningún encabezado se parte y al concepto le queda ancho para leerse.
      const anchos = await gastos(page).getByRole('columnheader').evaluateAll((c) => c.map((e) => e.getBoundingClientRect()).map((r) => [r.width, r.height] as const))
      expect(Math.max(...anchos.map(([, alto]) => alto))).toBeLessThanOrEqual(44)
      expect(anchos[2]![0]).toBeGreaterThanOrEqual(80)
      await revisar(page, `textos-largos-${ancho}`)
    })
  }
})
