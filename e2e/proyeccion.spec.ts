import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Locator, type Page } from '@playwright/test'
import { ApiFalsa, CONTRASENA } from './api-falsa'

// Spec 014 T-3 (AC-12, D-19, DV-7, DV-8): proyección de ingresos en `/reportes/proyeccion`. Diseño docs/diseno/014 (frames 01 a 07).
// Las cifras son las de `_generar.py` (escenario F1, mar 15 dic 2026), servidas por la API simulada (proyeccion-f1.ts).
// Con CAPTURAS_014=<carpeta> guarda las capturas de los frames 01, 02 y 07.

const HOY = '2026-12-15'
const RUTA = '/reportes/proyeccion'

async function entrar(page: Page, usuario: string, api = new ApiFalsa()) {
  api.hoyPrivada = HOY
  api.solicitudesPendientes = 0
  await api.instalar(page)
  await page.goto('/entrar')
  await page.getByLabel('Usuario').fill(usuario)
  await page.getByLabel('Contraseña').fill(CONTRASENA)
  await page.getByRole('button', { name: /^Entrar/ }).click()
  if (usuario === 'admin.demo') await page.getByRole('button', { name: /^Entrar a/ }).click()
  await expect(page).toHaveURL('/')
  return api
}

/**
 * `sinMenu`: a 360 px el botón "Abrir menú" del encabezado ya falla `label-content-name-mismatch` para el supervisor en cualquier
 * pantalla (deuda del shell, la misma exclusión que cierre.spec); no es de esta pantalla.
 */
async function sinViolacionesGraves(page: Page, sinMenu = false) {
  // Sin transiciones a medias: el menú del selector y los diálogos de MUI se desvanecen (225 ms) antes de quitarse del DOM.
  await page.waitForLoadState('networkidle')
  await expect(page.getByRole('listbox')).toHaveCount(0)
  await expect(page.locator('.MuiPopover-root, .MuiDialog-root')).toHaveCount(0)
  await page.waitForTimeout(450)
  const axe = new AxeBuilder({ page })
  const r = await (sinMenu ? axe.exclude('button[aria-controls="cajon-principal"]') : axe).analyze()
  expect(r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'), JSON.stringify(r.violations.map((v) => v.id))).toEqual([])
}

async function captura(page: Page, nombre: string) {
  const carpeta = process.env.CAPTURAS_014
  if (!carpeta) return
  // El shell desplaza su propio contenedor: la ventana crece al alto del contenido para que la captura salga completa.
  const ventana = page.viewportSize()!
  // El foco en Resumen desplaza el contenedor del shell: la captura empieza arriba.
  await page.evaluate(() => document.querySelectorAll('*').forEach((e) => { e.scrollTop = 0 }))
  const alto = await page.evaluate(() => Math.max(...Array.from(document.querySelectorAll('*'), (e) => e.scrollHeight)))
  await page.setViewportSize({ width: ventana.width, height: alto })
  await page.screenshot({ path: `${carpeta}/${nombre}.png`, fullPage: true })
  await page.setViewportSize(ventana)
}

const titulo = (page: Page) => page.getByRole('heading', { level: 1 })
const correr = (page: Page) => page.getByRole('button', { name: 'Correr proyección' })
const pdfB0 = (page: Page) => page.getByRole('button', { name: 'Descargar PDF', exact: true })
const tarjeta = (page: Page, etiqueta: string) => page.getByRole('region', { name: etiqueta, exact: true })
const tabla = (page: Page, nombre: string) => page.getByRole('table', { name: nombre, exact: true })
const celdas = (fila: Locator) => fila.getByRole('cell').allTextContents()
const filaDe = (t: Locator, cabecera: string) => t.getByRole('row').filter({ has: t.page().getByRole('rowheader', { name: cabecera, exact: true }) })
const historico = (page: Page) => page.getByRole('region', { name: 'Histórico de Demo Norte' })
const anchoDelDocumento = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth)

test.describe('Spec 014: proyección de ingresos en /reportes/proyeccion', () => {
  test('AC-12: el supervisor corre la proyección y ve M, M+1 y M+2 (frame 01), descarga el PDF y pasa axe', async ({ page }) => {
    const api = await entrar(page, 'super.norte')
    await page.goto('/reportes')
    await expect(page.getByText('Otros reportes:')).toHaveText('Otros reportes: Titulares sin teléfono · Reporte de cierre · Proyección de ingresos')
    await page.getByRole('link', { name: 'Proyección de ingresos' }).click()
    await expect(page).toHaveURL(RUTA)

    // Estado inicial (03): sin resultado, sin PDF, con la última corrida del histórico.
    await expect(titulo(page)).toHaveText('Proyección de ingresos · Demo Norte')
    await expect(page.getByText('Residentes', { exact: true })).toBeVisible()
    await expect(pdfB0(page)).toBeDisabled()
    await expect(page.getByRole('heading', { name: 'Todavía no corres la proyección en esta sesión' })).toBeVisible()
    await expect(page.getByText('Toca Correr proyección para ver el mes en curso (dic 2026) y los dos siguientes. Tarda unos segundos.')).toBeVisible()
    await expect(page.getByText(/^Última corrida: 12 dic 2026 · estimado de dic 2026 \$158,400\.00 · Descargar su PDF$/)).toBeVisible()
    expect(api.corridasProyeccion).toEqual([])

    await correr(page).click()
    await expect(page.getByRole('heading', { name: 'Resumen', level: 2 })).toBeFocused()
    expect(api.corridasProyeccion).toEqual([{ alcance: 'privada' }])
    await expect(page.getByText('Residentes · cobro por TAG · cada periodo inicia el día 1')).toBeVisible()
    await expect(page.getByText('Corrida del 15 dic 2026 · dic 2026 a feb 2027')).toBeVisible()

    // B1 · M, M+1 y M+2.
    const m = tarjeta(page, 'DIC 2026 · mes en curso')
    await expect(m).toContainText('Estimado$166,050.00entre $140,676.30 y $189,900.00Confianza alta74.2 %')
    await expect(m.getByRole('img')).toHaveAccessibleName('Confianza 74.2 %; alta desde 70 %, media desde 40 %')
    await expect(m.getByRole('definition')).toHaveText(['$172,350.00', '$61,200.00', '$128,700.00'])
    const m1 = tarjeta(page, 'ENE 2027 · dentro de 1 mes')
    await expect(m1).toContainText('$192,900.00')
    await expect(m1).toContainText('Confianza media64.5 %')
    await expect(m1.getByRole('definition')).toHaveText(['$213,750.00', '—', '$213,750.00'])
    await expect(m1).toContainText('Cobrado (Y) (aún no empieza)')
    await expect(tarjeta(page, 'FEB 2027 · dentro de 2 meses')).toContainText('$110,700.00')

    // B2 · indicadores y gráfica.
    const ind = tabla(page, 'Indicadores por mes')
    await expect(ind.getByRole('columnheader')).toHaveText(['Indicador', 'dic 2026', 'ene 2027', 'feb 2027'])
    expect(await celdas(filaDe(ind, 'Cobrado en caja (Y)'))).toEqual(['$61,200.00', '—', '—'])
    expect(await celdas(filaDe(ind, 'Estimado (Y + probable)'))).toEqual(['$166,050.00', '$192,900.00', '$110,700.00'])
    expect(await celdas(filaDe(ind, 'Confianza'))).toEqual(['74.2 % (alta)', '64.5 % (media)', '56.9 % (media)'])
    const grafica = page.getByRole('img', { name: /^Por mes, teórico/ })
    await expect(grafica).toHaveAccessibleName(/^Por mes, teórico, cobrado, pendiente y estimado: dic 2026: X \$172,350\.00, Y \$61,200\.00, Z \$128,700\.00, estimado \$166,050\.00; ene 2027: X \$213,750\.00, Y sin dato,/)
    await expect(grafica.locator('g > rect')).toHaveCount(10)

    // B3 · reparto y confianza.
    const pastel = page.getByRole('img', { name: /^Lo pendiente \(Z\) de dic 2026 por método: total \$128,700\.00/ })
    await expect(pastel).toBeVisible()
    const rep = tabla(page, 'Lo pendiente (Z) de dic 2026 por método')
    expect(await celdas(rep.getByRole('row').last())).toEqual(['Total', '$128,700.00', '100.0 %'])
    await expect(page.getByText('La mitad de lo pendiente se supone por transferencia; la otra mitad, como se cobró en el año: efectivo 47.5 %, transferencia 29.2 % y tarjeta 23.3 %. Los porcentajes se redondean por separado; su suma puede dar 99.9 % o 100.1 %.')).toBeVisible()
    await expect(page.getByText('Se mide comparando, en los 9 periodos anteriores, lo que se habría estimado con lo que de verdad se cobró. Baja en cada mes siguiente porque se proyecta más lejos. Hoy la sostienen: 96.6 % de los TAGs al corriente, 3.4 % con 1 periodo de atraso y 2.2 % con algún pago atípico.')).toBeVisible()

    // B4 · cohorte y supuestos tal cual de la API.
    expect(await celdas(filaDe(tabla(page, 'Quiénes entran'), 'En la proyección'))).toEqual(['412', '100.0 %'])
    await expect(page.getByText('Fuera de la proyección: 67 (sacados 31, cancelados 4, por activar 6, sin cobro 3, sin pagos 12, con 2 o más periodos de atraso 9, suspendidos 2).')).toBeVisible()
    await expect(page.getByRole('region', { name: 'Supuestos' }).getByRole('listitem')).toHaveCount(6)
    await expect(page.getByText('Probabilidad de pago: 94.6 % al corriente y 75.4 % con 1 periodo de atraso. Confianza medida contra 9 periodos anteriores; baja en cada mes siguiente.')).toBeVisible()

    // B5 · matriz paginada en cliente (25 de 412).
    const matriz = tabla(page, 'Meses pagados por TAG · ene a dic 2026')
    await expect(matriz.locator('tbody tr')).toHaveCount(25)
    await expect(page.getByText('1–25 de 412')).toBeVisible()
    expect(await celdas(filaDe(matriz, '10000122'))).toEqual(['UNO-B-201', 'Al corriente', 'dic 2026', '12', ...Array(11).fill('·0')])
    await page.getByRole('button', { name: 'Página siguiente' }).first().click()
    await expect(page.getByText('26–50 de 412')).toBeVisible()

    // B6 · la corrida nueva queda arriba del histórico.
    const hist = historico(page)
    await expect(hist.getByRole('rowheader').first()).toHaveText('15 dic 2026')
    await expect(hist.getByText('1–4 de 4 corridas')).toBeVisible()
    await expect(hist.getByLabel('Desde')).toHaveValue('2026-01')

    // PDF de B0 con el nombre del servidor.
    const descarga = page.waitForEvent('download')
    await pdfB0(page).click()
    expect((await descarga).suggestedFilename()).toBe('proyeccion-demo-norte-2026-12-15.pdf')
    expect(api.pdfsProyeccion).toEqual(['00000000-0000-4000-8000-000000000001'])

    await expect(page.locator('body')).not.toContainText(/keyloop/i)
    await page.getByRole('button', { name: 'Página anterior' }).first().click()
    await sinViolacionesGraves(page)
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur())
    await captura(page, '01-proyeccion-supervisor-1366')
  })

  test('el resultado sigue al volver a la pantalla; dos corridas el mismo día llevan la hora y cada una su PDF', async ({ page }) => {
    const api = await entrar(page, 'super.norte')
    await page.goto('/reportes')
    await page.getByRole('link', { name: 'Proyección de ingresos' }).click()
    await correr(page).click()
    await expect(tarjeta(page, 'DIC 2026 · mes en curso')).toBeVisible()
    // Salir y volver por el enlace (sin recargar): la caché conserva la corrida (gcTime: Infinity) y no se vuelve a correr.
    await page.getByRole('link', { name: 'Reportes' }).first().click()
    await page.getByRole('link', { name: 'Proyección de ingresos' }).click()
    await expect(tarjeta(page, 'DIC 2026 · mes en curso')).toBeVisible()
    expect(api.corridasProyeccion).toHaveLength(1)

    await correr(page).click()
    await expect(page.getByRole('heading', { name: 'Resumen', level: 2 })).toBeFocused()
    const hist = historico(page)
    await expect(hist.getByRole('rowheader')).toHaveText(['15 dic 2026 10:42', '15 dic 2026 10:00', '12 dic 2026', '14 nov 2026', '15 oct 2026'])
    const descarga = page.waitForEvent('download')
    await hist.getByRole('button', { name: 'Descargar PDF de la corrida del 15 dic 2026 10:00' }).click()
    await descarga
    expect(api.pdfsProyeccion).toEqual(['00000000-0000-4000-8000-000000000001'])
    expect(await celdas(hist.getByRole('row').filter({ hasText: 'nov 2026' }).first())).toContain('Dentro del rango')
  })

  test('AC-12: el admin corre "Todas las privadas" con el aviso de omitidas y sin matriz (frame 02), y pasa axe', async ({ page }) => {
    const api = await entrar(page, 'admin.demo')
    await page.goto(RUTA)
    await page.getByRole('combobox', { name: 'Privada' }).click()
    await page.getByRole('option', { name: 'Todas las privadas' }).click()
    expect(api.corridasProyeccion).toEqual([])
    await correr(page).click()
    expect(api.corridasProyeccion).toEqual([{ alcance: 'todas' }])
    await expect(titulo(page)).toHaveText('Proyección de ingresos · Todas las privadas (2)')
    await expect(page.getByText('Residentes · Demo Norte y Demo Sur')).toBeVisible()
    await expect(page.getByRole('status').filter({ hasText: 'No incluidas' })).toHaveText('No incluidas: Demo Poniente (sin tarifa vigente). Sus cifras no están en el total. Registra su tarifa en Configuración › Precios y vuelve a correr la proyección.')
    await expect(tarjeta(page, 'DIC 2026 · mes en curso')).toContainText('$271,800.00')
    const porPrivada = tabla(page, 'dic 2026 por privada')
    expect(await celdas(filaDe(porPrivada, 'Demo Sur'))).toEqual(['$103,410.00', '$42,840.00', '$77,220.00', '$105,750.00', '68.2 %'])
    expect(await celdas(filaDe(porPrivada, 'Total'))).toEqual(['$275,760.00', '$104,040.00', '$205,920.00', '$271,800.00', '72.0 %'])
    await expect(page.getByText('La mitad de lo pendiente se supone por transferencia; la otra mitad, según la mezcla por método del año a la fecha.', { exact: false })).toBeVisible()
    await expect(page.getByText(/Hoy la sostienen: 96\.7 % de los TAGs al corriente, 3\.3 % con 1 periodo de atraso y 2\.1 % con algún pago atípico\./)).toBeVisible()
    await expect(page.getByText('Fuera de la proyección: 107 (sacados 49, cancelados 7, por activar 10, sin cobro 5, sin pagos 19, con 2 o más periodos de atraso 14, suspendidos 3).')).toBeVisible()
    await expect(page.getByRole('table', { name: /^Meses pagados/ })).toHaveCount(0)

    // Volver a "Demo Norte (activa)" no corre nada: estado inicial de ese alcance.
    await page.getByRole('combobox', { name: 'Privada' }).click()
    await page.getByRole('option', { name: 'Demo Norte (activa)' }).click()
    await expect(page.getByRole('heading', { name: 'Todavía no corres la proyección en esta sesión' })).toBeVisible()
    await page.getByRole('combobox', { name: 'Privada' }).click()
    await page.getByRole('option', { name: 'Todas las privadas' }).click()
    await expect(titulo(page)).toHaveText('Proyección de ingresos · Todas las privadas (2)')
    expect(api.corridasProyeccion).toHaveLength(1)

    await sinViolacionesGraves(page)
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur())
    await captura(page, '02-todas-admin-omitidas-1366')
  })

  test('histórico: 422 RANGO_INVALIDO marca los dos campos y conserva la última tabla', async ({ page }) => {
    await entrar(page, 'super.norte')
    await page.goto(RUTA)
    const hist = historico(page)
    await expect(hist.getByText('1–3 de 3 corridas')).toBeVisible()
    await hist.getByLabel('Desde').fill('2027-03')
    await expect(hist.getByRole('alert')).toHaveText('El rango va de un mes a otro posterior, con 36 meses como máximo.')
    await expect(hist.getByLabel('Desde')).toHaveAttribute('aria-invalid', 'true')
    await expect(hist.getByLabel('Hasta')).toHaveAttribute('aria-invalid', 'true')
    await expect(hist.getByText('1–3 de 3 corridas')).toBeVisible()
    await hist.getByLabel('Desde').fill('2027-01')
    await expect(hist.getByRole('alert')).toHaveCount(0)
    await expect(hist.getByText('1–2 de 2 corridas')).toBeVisible()
  })

  test('422 SIN_TARIFA: el supervisor ve a quién pedirla, sin enlace', async ({ page }) => {
    const api = new ApiFalsa()
    api.sinTarifaProyeccion = true
    await entrar(page, 'super.norte', api)
    await page.goto(RUTA)
    await correr(page).click()
    const alerta = page.getByRole('alert').filter({ hasText: 'tarifa vigente' })
    await expect(alerta).toHaveText('La privada Demo Norte no tiene una tarifa vigente.Sin tarifa no hay con qué valuar lo que se espera cobrar. Pide al administrador que registre la tarifa en Configuración › Precios.')
    await expect(alerta.getByRole('link')).toHaveCount(0)
    await expect(pdfB0(page)).toBeDisabled()
  })

  test('si la corrida falla, no queda nada del resultado anterior (h1, línea, omitidas ni PDF); Reintentar lo trae de nuevo', async ({ page }) => {
    const api = await entrar(page, 'admin.demo')
    await page.goto(RUTA)
    await page.getByRole('combobox', { name: 'Privada' }).click()
    await page.getByRole('option', { name: 'Todas las privadas' }).click()
    await correr(page).click()
    await expect(titulo(page)).toHaveText('Proyección de ingresos · Todas las privadas (2)')
    await expect(pdfB0(page)).toBeEnabled()

    api.fallaProyeccion = { estado: 500, cuerpo: { codigo: 'ERROR_INTERNO', mensaje: 'Algo salió mal.' } }
    await correr(page).click()
    await expect(page.getByRole('alert').filter({ hasText: 'Algo salió mal.' })).toBeVisible()
    await expect(titulo(page)).toHaveText('Proyección de ingresos · Todas las privadas')
    await expect(page.getByText(/^Corrida del /)).toHaveCount(0)
    await expect(page.getByText(/^No incluidas:/)).toHaveCount(0)
    await expect(page.getByRole('region', { name: 'Resumen' })).toHaveCount(0)
    await expect(pdfB0(page)).toBeDisabled()

    api.fallaProyeccion = null
    await page.getByRole('button', { name: 'Reintentar' }).click()
    await expect(titulo(page)).toHaveText('Proyección de ingresos · Todas las privadas (2)')
    await expect(page.getByText(/^No incluidas:/)).toBeVisible()
  })

  test('el cajero no tiene permiso (SinPermiso) y no ve el enlace', async ({ page }) => {
    const api = await entrar(page, 'caja.norte')
    await page.goto(RUTA)
    await expect(page.getByRole('heading', { name: 'Proyección de ingresos es del supervisor y el administrador' })).toBeVisible()
    expect(api.peticiones.filter((p) => p.includes('/proyecciones'))).toEqual([])
    await page.goto('/reportes')
    await expect(page.getByRole('link', { name: 'Proyección de ingresos' })).toHaveCount(0)
  })

  test('360: una columna, sin desborde horizontal, histórico en tarjetas (frame 07) y axe', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 })
    await entrar(page, 'super.norte')
    await page.goto(RUTA)
    await correr(page).click()
    await expect(tarjeta(page, 'FEB 2027 · dentro de 2 meses')).toBeVisible()
    expect(await anchoDelDocumento(page)).toBeLessThanOrEqual(360)
    const [a, b] = await Promise.all([correr(page).boundingBox(), pdfB0(page).boundingBox()])
    expect(b!.y).toBeGreaterThan(a!.y)
    expect(Math.abs(a!.width - b!.width)).toBeLessThan(1)
    const cajas = await Promise.all(['DIC 2026 · mes en curso', 'ENE 2027 · dentro de 1 mes'].map((n) => tarjeta(page, n).boundingBox()))
    expect(cajas[1]!.y).toBeGreaterThan(cajas[0]!.y + cajas[0]!.height - 1)
    await expect(page.getByRole('region', { name: 'Indicadores por mes, desplazable' })).toBeVisible()
    await expect(page.getByRole('region', { name: 'Meses pagados por TAG, desplazable' })).toBeVisible()
    await expect(historico(page).getByRole('list', { name: 'Histórico de corridas' }).getByRole('listitem')).toHaveCount(4)
    await expect(historico(page).getByText('Corrida del 15 dic 2026', { exact: true })).toBeVisible()
    await sinViolacionesGraves(page, true)
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur())
    await captura(page, '07-proyeccion-360')
  })
})
