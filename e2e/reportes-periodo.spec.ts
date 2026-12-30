import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page, type Route } from '@playwright/test'
import { ApiFalsa, CONTRASENA } from './api-falsa'
import { comprobar, mesVacio, PERIODOS, type Periodo } from './periodos-054'

// Spec 054, T5: reportes de Mes y Año. Diseño docs/diseno/reportes-mes-anio. Con CAPTURAS_REPORTES=<carpeta> guarda las capturas.

/** `GET /reportes/mes` y `/reportes/anio` como keyloop-api@386a960: 403 al cajero, 400 si está mal escrito y 422 si es futuro. */
class PeriodosFalsos {
  peticiones: string[] = []
  /** Responde 500. */
  falla = false
  /** Si no es null, la respuesta espera a que se cumpla. */
  espera: Promise<void> | null = null
  constructor(readonly escenario: 'A' | 'B' | 'C', public hoy: string, readonly rol: string) {}

  async atender(ruta: Route) {
    const url = new URL(ruta.request().url())
    const tipo = url.pathname.includes('/reportes/mes') ? 'mes' : 'anio'
    const actual = this.hoy.slice(0, tipo === 'mes' ? 7 : 4)
    const periodo = url.searchParams.get(tipo) ?? actual
    this.peticiones.push(`${tipo} ${periodo}`)
    if (this.espera) await this.espera
    const json = (status: number, body: unknown) => ruta.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) }).catch(() => undefined)
    if (this.rol === 'cajero') return json(403, { codigo: 'SIN_PERMISO', mensaje: 'No tienes permiso para esta acción.' })
    if (!(tipo === 'mes' ? /^[1-9]\d{3}-(0[1-9]|1[0-2])$/ : /^[1-9]\d{3}$/).test(periodo)) {
      return json(400, { codigo: 'VALIDACION', mensaje: 'Hay datos inválidos en la solicitud.', campos: [{ campo: tipo, codigo: 'matches', mensaje: tipo === 'mes' ? 'El mes va como AAAA-MM.' : 'El año va como AAAA.' }] })
    }
    if (periodo > actual) return json(422, { codigo: 'FECHA_FUTURA', mensaje: 'No se puede consultar un periodo futuro.', detalles: { periodo, hoy: this.hoy } })
    if (this.falla) return json(500, { codigo: 'ERROR_INTERNO', mensaje: 'Algo salió mal.' })
    const datos: Periodo | undefined = PERIODOS[`${this.escenario}/${tipo}/${periodo}`] ?? (tipo === 'mes' ? mesVacio(periodo, this.hoy, '2026-10-01') : undefined)
    return datos ? json(200, { ...datos, hoy: this.hoy }) : json(500, { codigo: 'ERROR_INTERNO', mensaje: `Falta ${periodo} en periodos-054.ts` })
  }
}

const HOY = { A: '2026-12-14', B: '2028-01-12', C: '2026-10-03' } as const
const ROL: Record<string, string> = { 'super.norte': 'supervisor', 'admin.demo': 'administrador', 'caja.norte': 'cajero' }

async function entrar(page: Page, { usuario = 'super.norte', escenario = 'A' }: { usuario?: string; escenario?: 'A' | 'B' | 'C' } = {}) {
  const api = new ApiFalsa()
  api.hoyPrivada = HOY[escenario]
  api.solicitudesPendientes = 0
  await api.instalar(page)
  const periodos = new PeriodosFalsos(escenario, HOY[escenario], ROL[usuario]!)
  await page.route(/\/api\/v1\/reportes\/(mes|anio)(\?|$)/, (r) => periodos.atender(r))
  await page.goto('/entrar')
  await page.getByLabel('Usuario').fill(usuario)
  await page.getByLabel('Contraseña').fill(CONTRASENA)
  await page.getByRole('button', { name: /^Entrar/ }).click()
  if (usuario === 'admin.demo') await page.getByRole('button', { name: 'Entrar a Demo Norte' }).click()
  await expect(page).toHaveURL('/')
  return { api, periodos }
}

const main = (page: Page) => page.getByRole('main')
const titulo = (page: Page) => page.getByRole('heading', { level: 1 })
const region = (page: Page, name: string) => main(page).getByRole('region', { name, exact: true })
const renglones = (page: Page, nombre: 'Día por día' | 'Mes por mes') => page.getByRole('table', { name: nombre })
const resumen = (page: Page) => region(page, 'Cobrado, gastos y neto')

/** Lo que se ve y, creciendo la ventana, la pantalla entera (en escritorio se desplaza `main`, no la página). */
async function captura(page: Page, nombre: string, completa = false) {
  const carpeta = process.env.CAPTURAS_REPORTES
  if (!carpeta) return
  const medida = page.viewportSize()!
  await page.waitForTimeout(450)
  await page.screenshot({ path: `${carpeta}/${nombre}-${medida.width}.png` })
  if (!completa) return
  const alto = await main(page).evaluate((m) => m.scrollHeight + m.getBoundingClientRect().top)
  await page.setViewportSize({ width: medida.width, height: Math.ceil(alto) })
  await page.waitForTimeout(200)
  await page.screenshot({ path: `${carpeta}/${nombre}-${medida.width}-completa.png` })
  await page.setViewportSize(medida)
}

test('los datos de prueba cumplen los cuadres del contrato', () => comprobar())

for (const usuario of ['super.norte', 'admin.demo']) {
  test(`${usuario}: Mes y Año en sus pestañas, con los totales de la API`, async ({ page }) => {
    const { periodos } = await entrar(page, { usuario })
    await page.goto('/reportes/dia')
    await page.getByRole('tab', { name: 'Mes', exact: true }).click()
    await expect(page).toHaveURL('/reportes/mes')
    await expect(titulo(page)).toHaveText('Reporte del mes · dic 2026')
    await expect(main(page)).toContainText('Demo Norte · 1 al 14 dic 2026')
    await expect(page.getByText('Mes en curso', { exact: true })).toBeVisible()
    await expect(resumen(page)).toContainText('$181,830.00')
    await expect(resumen(page)).toContainText('$158,357.00')
    await page.getByRole('tab', { name: 'Año', exact: true }).click()
    await expect(page).toHaveURL('/reportes/anio')
    await expect(titulo(page)).toHaveText('Reporte del año · 2026')
    await expect(page.getByText('Datos registrados desde el 1 oct 2026; no incluye lo anterior.')).toBeVisible()
    await expect(renglones(page, 'Mes por mes').getByRole('row', { name: /^Enero a septiembre/ })).toBeVisible()
    expect(periodos.peticiones).toEqual(['mes 2026-12', 'anio 2026'])
  })
}

test('los renglones «Sin cerrar» son los de la API y el texto dice «con efectivo»', async ({ page }) => {
  await entrar(page)
  await page.goto('/reportes/mes')
  const tabla = renglones(page, 'Día por día')
  await expect(tabla.getByText('Sin cerrar', { exact: true })).toHaveCount(2)
  for (const dia of ['vie 4 dic 2026', 'mié 9 dic 2026']) await expect(tabla.getByRole('row').filter({ has: page.getByRole('link', { name: dia }) })).toContainText('Sin cerrar')
  await expect(main(page).getByText('2 días con efectivo sin cerrar', { exact: true })).toHaveCount(2) // el estado y Cortes de caja
  await expect(region(page, 'Cortes de caja')).toContainText('Retiros para corte$65,000.00')
  await expect(region(page, 'Cortes de caja')).toContainText('1 día con cambios después del cierre: +$45.50 en efectivo.')
  expect(await main(page).innerText()).not.toMatch(/banco/i)
})

test('una privada que nunca ha cerrado: con efectivo cobrado y ningún «Sin cerrar»', async ({ page }) => {
  await entrar(page, { escenario: 'C' })
  await page.goto('/reportes/mes')
  await expect(region(page, 'Cortes de caja')).toContainText('Sin días cerrados: no hay retiros ni diferencias que mostrar.')
  await expect(region(page, 'Cortes de caja').getByRole('definition')).toHaveText(['—', '—', '—'])
  await expect(page.getByText(/sin cerrar/i)).toHaveCount(0)
  await expect(renglones(page, 'Día por día').getByText('En curso', { exact: true })).toHaveCount(1)
})

test('tocar un mes abre Mes, tocar un día abre Día y Atrás regresa al renglón', async ({ page }) => {
  await entrar(page, { escenario: 'B' })
  await page.goto('/reportes/anio?anio=2027')
  // Cualquier celda del renglón, no solo el enlace.
  await renglones(page, 'Mes por mes').getByRole('row').filter({ has: page.getByRole('link', { name: 'Octubre 2027, ver el mes' }) }).getByRole('cell').nth(1).click()
  await expect(page).toHaveURL('/reportes/mes?mes=2027-10')
  await expect(titulo(page)).toHaveText('Reporte del mes · oct 2027')
  const dia = page.getByRole('link', { name: 'jue 28 oct 2027, ver el día' })
  await dia.click()
  await expect(page).toHaveURL('/reportes/dia?fecha=2027-10-28')
  await expect(titulo(page)).toHaveText('Reporte de cierre · jue 28 oct 2027')
  await page.goBack()
  await expect(page).toHaveURL('/reportes/mes?mes=2027-10')
  await expect(dia).toBeFocused()
  await expect(dia).toBeInViewport()
  await page.goBack()
  await expect(page).toHaveURL('/reportes/anio?anio=2027')
  await expect(page.getByRole('link', { name: 'Octubre 2027, ver el mes' })).toBeFocused()
})

test('en celular, los renglones también abren su día y Atrás regresa al que se tocó', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await entrar(page, { escenario: 'B' })
  await page.goto('/reportes/mes?mes=2027-10')
  const dia = page.getByRole('list', { name: 'Día por día' }).getByRole('link', { name: /^jue 28/ })
  await dia.click()
  await expect(page).toHaveURL('/reportes/dia?fecha=2027-10-28')
  await page.goBack()
  await expect(dia).toBeFocused()
  await expect(dia).toBeInViewport()
})

test('selector: límites, dos toques seguidos, elegir mes y elegir año', async ({ page }) => {
  await entrar(page)
  await page.goto('/reportes/mes')
  await expect(resumen(page)).toBeVisible()
  const siguiente = page.getByRole('button', { name: 'Mes siguiente' })
  await expect(siguiente).toHaveAttribute('aria-disabled', 'true')
  await siguiente.focus()
  await expect(siguiente).toBeFocused()
  await siguiente.click({ force: true })
  await expect(page).toHaveURL('/reportes/mes')
  // Dos toques sin esperar a que pinte: dos meses.
  await page.getByRole('button', { name: /^Mes anterior/ }).evaluate((b: HTMLElement) => { b.click(); b.click() })
  await expect(page).toHaveURL('/reportes/mes?mes=2026-10')
  await expect(page.getByRole('button', { name: 'Mes anterior' })).toHaveAttribute('aria-disabled', 'true')

  await page.getByRole('button', { name: 'Octubre 2026, elegir mes' }).click()
  const lista = page.getByRole('dialog', { name: 'Elegir mes' })
  await expect(lista.getByRole('button', { name: 'oct 2026' })).toBeFocused()
  await expect(lista.getByRole('button', { name: 'sep 2026' })).toBeDisabled()
  await lista.getByRole('button', { name: 'dic 2026' }).click()
  await expect(page).toHaveURL('/reportes/mes?mes=2026-12')
  await expect(lista).toBeHidden()

  await page.goto('/reportes/anio')
  await page.getByRole('button', { name: '2026, elegir año' }).click()
  await expect(page.getByRole('menuitem')).toHaveText(['2026'])
})

test('periodo vacío: lo dice, sin cifras, y lleva al primero con datos', async ({ page }) => {
  await entrar(page)
  await page.goto('/reportes/mes?mes=2026-09')
  await expect(page.getByText('No hay movimientos en sep 2026.')).toBeVisible()
  await expect(page.getByText('Los datos de Demo Norte empiezan el 1 oct 2026.')).toBeVisible()
  await expect(resumen(page)).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Descargar PDF' })).toBeDisabled()
  await page.getByRole('button', { name: 'Ver oct 2026' }).click()
  await expect(page).toHaveURL('/reportes/mes?mes=2026-10')
})

test('futuro y mal escrito: el mensaje de la API y regreso al periodo en curso', async ({ page }) => {
  await entrar(page)
  await page.goto('/reportes/mes?mes=2027-03')
  await expect(main(page).getByRole('alert')).toContainText('No se puede consultar un periodo futuro.')
  await page.getByRole('button', { name: 'Ver dic 2026' }).click()
  await expect(resumen(page)).toBeVisible()
  await page.goto('/reportes/anio?anio=dos')
  await expect(main(page).getByRole('alert')).toContainText('El año va como AAAA.')
  await page.getByRole('button', { name: 'Ver 2026' }).click()
  await expect(resumen(page)).toBeVisible()
})

test('periodo vacío en la dirección (`?mes=`, `?anio=`): abre el actual', async ({ page }) => {
  const { periodos } = await entrar(page)
  await page.goto('/reportes/mes?mes=')
  await expect(titulo(page)).toHaveText('Reporte del mes · dic 2026')
  await expect(resumen(page)).toBeVisible()
  await page.goto('/reportes/anio?anio=')
  await expect(resumen(page)).toBeVisible()
  expect(periodos.peticiones).toEqual(['mes 2026-12', 'anio 2026'])
})

test('la pantalla abierta al cambiar de año: con la siguiente respuesta ya se puede ir a enero', async ({ page }) => {
  const { periodos } = await entrar(page)
  await page.goto('/reportes/mes')
  await expect(resumen(page)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Mes siguiente' })).toHaveAttribute('aria-disabled', 'true')
  // La configuración ya leída se queda en 2026; la API ya va en 2027.
  periodos.hoy = '2027-01-01'
  await page.getByRole('button', { name: 'Mes anterior: nov 2026' }).click()
  await page.getByRole('button', { name: 'Mes siguiente: dic 2026' }).click()
  await page.getByRole('button', { name: 'Mes siguiente: ene 2027' }).click()
  await expect(page).toHaveURL('/reportes/mes?mes=2027-01')
  await expect(page.getByText('No hay movimientos en ene 2027.')).toBeVisible()
})

test('error: se reintenta sin salir y el selector sigue vivo; cargando no deja cifras del mes anterior', async ({ page }) => {
  const { periodos } = await entrar(page)
  periodos.falla = true
  await page.goto('/reportes/mes')
  await expect(main(page).getByRole('alert')).toContainText('Algo salió mal.')
  await expect(page.getByRole('button', { name: /^Mes anterior/ })).not.toHaveAttribute('aria-disabled', 'true')
  periodos.falla = false
  await page.getByRole('button', { name: 'Reintentar' }).click()
  await expect(resumen(page)).toBeVisible()
  let soltar = () => {}
  periodos.espera = new Promise((listo) => { soltar = listo })
  await page.getByRole('button', { name: /^Mes anterior/ }).click()
  await expect(titulo(page)).toHaveText('Reporte del mes · nov 2026')
  await expect(resumen(page)).toHaveCount(0)
  await expect(page.getByRole('status', { name: 'Cargando' })).toBeVisible()
  soltar()
  await expect(page.getByText('No hay movimientos en nov 2026.')).toBeVisible()
})

test('Descargar PDF: pide el periodo en pantalla y lo guarda con el nombre del servidor; si falla, se reintenta', async ({ page }) => {
  await entrar(page, { escenario: 'B' })
  const pedidos: string[] = []
  let falla = true
  await page.route(/\/api\/v1\/reportes\/(mes|anio)\/pdf/, (r) => {
    const { pathname, search } = new URL(r.request().url())
    pedidos.push(pathname.replace('/api/v1/reportes/', '') + search)
    if (falla) return r.fulfill({ status: 502, body: 'x' })
    const nombre = pathname.includes('/mes/') ? 'reporte-mes-demo-norte-2027-10.pdf' : 'reporte-anio-demo-norte-2027.pdf'
    return r.fulfill({ status: 200, contentType: 'application/pdf', headers: { 'Content-Disposition': `attachment; filename="${nombre}"` }, body: '%PDF-1.4\n%%EOF' })
  })
  const boton = page.getByRole('button', { name: 'Descargar PDF' })
  await page.goto('/reportes/mes?mes=2027-10')
  await boton.click()
  await expect(main(page).getByRole('alert')).toContainText('No se pudo generar el PDF. Reintenta.')
  falla = false
  let descarga = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Reintentar' }).click()
  expect((await descarga).suggestedFilename()).toBe('reporte-mes-demo-norte-2027-10.pdf')
  await expect(main(page).getByRole('alert')).toHaveCount(0)
  await page.goto('/reportes/anio?anio=2027')
  descarga = page.waitForEvent('download')
  await boton.click()
  expect((await descarga).suggestedFilename()).toBe('reporte-anio-demo-norte-2027.pdf')
  expect(pedidos).toEqual(['mes/pdf?mes=2027-10', 'mes/pdf?mes=2027-10', 'anio/pdf?anio=2027'])
})

test('cajero: sin pestañas, «Sin permiso» por dirección y ninguna petición', async ({ page }) => {
  const { periodos } = await entrar(page, { usuario: 'caja.norte' })
  await page.goto('/reportes')
  await expect(page).toHaveURL('/reportes/tickets')
  await expect(page.getByRole('tab')).toHaveCount(0)
  for (const [url, nombre] of [['/reportes/mes', 'Reporte del mes'], ['/reportes/anio?anio=2026', 'Reporte del año']] as const) {
    await page.goto(url)
    await expect(page.getByRole('heading', { name: `${nombre} es del supervisor y el administrador` })).toBeVisible()
    await page.waitForLoadState('networkidle')
  }
  expect(periodos.peticiones).toEqual([])
})

async function revisarMedidas(page: Page, donde: string) {
  const m = await page.evaluate(() => {
    const principal = document.querySelector('main')!
    const chicos = Array.from(principal.querySelectorAll<HTMLElement>('button, a[href]')).filter((e) => !e.closest('nav, [role=tablist]')).map((e) => ({ nombre: e.getAttribute('aria-label') ?? e.textContent ?? '', caja: e.getBoundingClientRect() }))
      .filter(({ caja }) => caja.width < 43.5 || caja.height < 43.5).map(({ nombre, caja }) => `${nombre} ${caja.width}x${caja.height}`)
    // Hasta dónde llega lo pintado en `main`; de más sería la franja en blanco que dejan los textos ocultos mal contenidos.
    const fondo = Math.max(...Array.from(principal.children, (e) => e.getBoundingClientRect().bottom)) - principal.getBoundingClientRect().top + principal.scrollTop
    return {
      ancho: Math.max(document.documentElement.scrollWidth - innerWidth, principal.scrollWidth - principal.clientWidth),
      alto: document.documentElement.scrollHeight - innerHeight,
      contenedor: principal.parentElement!.scrollHeight - principal.parentElement!.clientHeight,
      sobra: principal.scrollHeight > principal.clientHeight ? principal.scrollHeight - fondo - parseFloat(getComputedStyle(principal).paddingBottom) : 0,
      chicos,
    }
  })
  expect(m.ancho, `${donde}: desborde a lo ancho`).toBeLessThanOrEqual(0)
  expect(m.alto, `${donde}: la página se alarga`).toBeLessThanOrEqual(0)
  expect(m.contenedor, `${donde}: lo que envuelve a main se alarga`).toBeLessThanOrEqual(0)
  expect(m.sobra, `${donde}: franja en blanco al final`).toBeLessThanOrEqual(2)
  expect(m.chicos, `${donde}: controles de menos de 44 px`).toEqual([])
}

for (const [width, height] of [[1366, 768], [1180, 820], [1179, 820], [1024, 768], [1023, 768], [820, 1180], [390, 844], [360, 740]] as const) {
  test(`a ${width}: sin desborde ni franja en blanco, controles de 44 px, encabezado fijo y axe sin hallazgos graves`, async ({ page }) => {
    test.slow()
    await page.setViewportSize({ width, height })
    await entrar(page, { escenario: 'B' })
    for (const [nombre, url] of [['02-mes-terminado', '/reportes/mes?mes=2027-10'], ['04-anio-terminado', '/reportes/anio?anio=2027']] as const) {
      await page.goto(url)
      await expect(resumen(page)).toBeVisible()
      await revisarMedidas(page, `${nombre} a ${width}`)
      // «Descargar PDF» acaba de habilitarse: a media transición, su color no es el final.
      await page.evaluate(() => Promise.all(document.getAnimations().map((x) => x.finished)))
      const axe = await new AxeBuilder({ page }).include('main').analyze()
      expect(axe.violations.filter((v) => ['serious', 'critical'].includes(v.impact ?? '')).map((v) => `${v.id}: ${v.nodes[0]?.html}`)).toEqual([])
      await captura(page, nombre, true)
      // El encabezado de los renglones queda pegado arriba, sin renglones asomando por encima. Los 12 del año pueden caber sin llegar a pegarse.
      if (nombre !== '02-mes-terminado') continue
      const hueco = await main(page).evaluate((m) => {
        m.scrollTop = m.scrollHeight - m.clientHeight - 200
        const fijo = Array.from(m.querySelectorAll('*')).filter((e) => getComputedStyle(e).position === 'sticky').at(-1)!
        return Math.abs(fijo.getBoundingClientRect().top - m.getBoundingClientRect().top)
      })
      expect(hueco).toBeLessThanOrEqual(1)
    }
  })
}

for (const [width, height] of [[1366, 768], [1180, 820], [390, 844]] as const) {
  test(`capturas a ${width}`, async ({ page }) => {
    test.skip(!process.env.CAPTURAS_REPORTES, 'Solo con CAPTURAS_REPORTES')
    test.slow()
    await page.setViewportSize({ width, height })
    const { periodos } = await entrar(page)
    await page.goto('/reportes/mes')
    await expect(resumen(page)).toBeVisible()
    await captura(page, '01-mes-en-curso', true)
    await page.getByRole('button', { name: /elegir mes$/ }).click()
    await captura(page, '05-elegir-mes')
    await page.goto('/reportes/anio')
    await expect(resumen(page)).toBeVisible()
    await captura(page, '03-anio-en-curso', true)
    await page.goto('/reportes/mes?mes=2026-09')
    await expect(page.getByText('Sin datos')).toBeVisible()
    await captura(page, '08-sin-datos')
    periodos.falla = true
    await page.goto('/reportes/mes')
    await expect(page.getByRole('button', { name: 'Reintentar' })).toBeVisible()
    await captura(page, '10-error')
  })
}
