import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Locator, type Page } from '@playwright/test'
import { ApiFalsa, CONTRASENA } from './api-falsa'
import { reporteF1, reporteF1Vacio } from './reporte-f1'

// Spec 012 T-3 (AC-11, AC-2, AC-5, AC-6, D-9/D-14, D-19): reporte de cierre en `/corte/reporte`. Diseño docs/diseno/010-012
// (frames 14 a 16, spec/03-reporte-pantalla.md). Las cifras son las del oráculo `_generar.py` (escenario F1, lun 14 dic 2026),
// servidas por la API simulada (reporte-f1.ts). Con CAPTURAS_012=<carpeta> guarda las capturas de los frames.

const HOY = '2026-12-14'
const RUTA = `/corte/reporte?fecha=${HOY}`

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

async function sinViolacionesGraves(page: Page, excluir?: string) {
  // Como responsivo.spec: sin transiciones a medias (el contador del botón de menú se anima al llegar la bandeja).
  await page.waitForLoadState('networkidle')
  await page.waitForTimeout(450)
  const axe = new AxeBuilder({ page })
  const r = await (excluir ? axe.exclude(excluir) : axe).analyze()
  expect(r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'), JSON.stringify(r.violations.map((v) => v.id))).toEqual([])
}

async function captura(page: Page, nombre: string) {
  const carpeta = process.env.CAPTURAS_012
  if (!carpeta) return
  // El shell desplaza su propio contenedor: la ventana crece al alto del contenido para que la captura salga completa.
  const ventana = page.viewportSize()!
  const alto = await page.evaluate(() => Math.max(...Array.from(document.querySelectorAll('*'), (e) => e.scrollHeight)))
  await page.setViewportSize({ width: ventana.width, height: alto })
  await page.screenshot({ path: `${carpeta}/${nombre}.png`, fullPage: true })
  await page.setViewportSize(ventana)
}

const titulo = (page: Page) => page.getByRole('heading', { level: 1 })
const tabla = (page: Page, nombre: string) => page.getByRole('table', { name: nombre, exact: true })
/** Textos de las celdas de una fila (sin la cabecera de fila). */
const celdas = (fila: Locator) => fila.getByRole('cell').allTextContents()
const filaDe = (t: Locator, cabecera: string) => t.getByRole('row').filter({ has: t.page().getByRole('rowheader', { name: cabecera, exact: true }) })
const pasteles = (page: Page) => page.getByRole('figure').filter({ has: page.getByRole('img', { name: /^Forma de pago / }) })
const campoDia = (page: Page) => page.getByRole('textbox', { name: 'Día', exact: true })
const anchoDelDocumento = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth)

test.describe('Spec 012: reporte de cierre en /corte/reporte', () => {
  test('AC-11: frame 14 con las cifras F1 (rejilla, 3 pasteles, caja, productividad, recaudación, gasto YTD y del día) y axe', async ({ page }) => {
    const api = await entrar(page, 'super.norte')
    await page.goto(RUTA)
    await expect(titulo(page)).toHaveText('Reporte de cierre · lun 14 dic 2026')
    await expect(page.getByRole('navigation', { name: 'Ruta' })).toHaveText('Corte de caja / Reporte de cierre')
    await expect(page.getByText('Demo Norte ·')).toContainText('Día cerrado')
    await expect(page.getByText('por super.norte · 21:03')).toBeVisible()
    await expect(page.getByText('MTD: 1 al 14 dic 2026 · YTD: 1 ene al 14 dic 2026 · Datos registrados desde el 1 oct 2026, el YTD no incluye lo anterior.')).toBeVisible()
    await expect(campoDia(page)).toHaveValue(HOY)
    await expect(campoDia(page)).toHaveAttribute('max', HOY)

    // B1 · una rejilla DÍA | MTD | YTD con fila Total y columna Neto por periodo (UX-D9); "—" en gastos que no son en efectivo.
    const res = tabla(page, 'Resultados: ingresos, gastos y neto')
    await expect(res.getByRole('columnheader', { name: /^(DÍA|MTD|YTD)/ })).toHaveText(['DÍA14 dic 2026', 'MTDdic 2026', 'YTD2026'])
    expect(await celdas(filaDe(res, 'Efectivo'))).toEqual(['$6,250.00', '-$1,680.00', '$4,570.00', '$70,640.00', '-$23,473.00', '$47,167.00', '$268,315.00', '-$157,628.00', '$110,687.00'])
    expect(await celdas(filaDe(res, 'Tarjeta'))).toEqual(['$3,600.00', '—', '$3,600.00', '$48,390.00', '—', '$48,390.00', '$131,480.00', '—', '$131,480.00'])
    expect(await celdas(filaDe(res, 'Transferencia'))).toEqual(['$4,800.00', '—', '$4,800.00', '$62,800.00', '—', '$62,800.00', '$176,205.00', '—', '$176,205.00'])
    expect(await celdas(filaDe(res, 'Total'))).toEqual(['$14,650.00', '-$1,680.00', '$12,970.00', '$181,830.00', '-$23,473.00', '$158,357.00', '$576,000.00', '-$157,628.00', '$418,372.00'])
    await expect(res.getByRole('row')).toHaveCount(6)

    // B2 · AC-2: tres pasteles en orden DÍA, MTD (al centro), YTD, con el gran total encima igual a la suma de sus segmentos.
    const pies = pasteles(page)
    await expect(pies).toHaveCount(3)
    const esperados = [
      { cab: 'DÍA · 14 dic 2026', total: '$14,650.00', filas: [['$6,250.00', '42.7 %'], ['$3,600.00', '24.6 %'], ['$4,800.00', '32.8 %']] },
      { cab: 'MTD · dic 2026', total: '$181,830.00', filas: [['$70,640.00', '38.8 %'], ['$48,390.00', '26.6 %'], ['$62,800.00', '34.5 %']] },
      { cab: 'YTD · 2026', total: '$576,000.00', filas: [['$268,315.00', '46.6 %'], ['$131,480.00', '22.8 %'], ['$176,205.00', '30.6 %']] },
    ]
    const centros: number[] = []
    for (const [i, e] of esperados.entries()) {
      const pie = pies.nth(i)
      await expect(pie).toHaveAccessibleName(`${e.cab} ${e.total}`)
      await expect(pie.getByRole('img')).toHaveAccessibleName(
        `Forma de pago ${e.cab.split(' ')[0]}: total ${e.total}; Efectivo ${e.filas[0]![0]}, ${e.filas[0]![1]}; Tarjeta ${e.filas[1]![0]}, ${e.filas[1]![1]}; Transferencia ${e.filas[2]![0]}, ${e.filas[2]![1]}`,
      )
      const leyenda = pie.getByRole('table')
      for (const [j, m] of ['Efectivo', 'Tarjeta', 'Transferencia'].entries()) {
        expect((await leyenda.getByRole('row').nth(j + 1).getByRole('cell').allTextContents()).slice(1)).toEqual(e.filas[j])
        expect(await leyenda.getByRole('row').nth(j + 1).getByRole('cell').first().textContent()).toBe(m)
      }
      expect(await leyenda.getByRole('row').last().getByRole('cell').allTextContents()).toEqual(['Total', e.total, '100.0 %'])
      const centavos = (t: string) => Number(t.replace(/[$,.]/g, ''))
      expect(e.filas.reduce((s, f) => s + centavos(f[0]!), 0)).toBe(centavos(e.total))
      // El SVG dibuja un sector por método con monto (la transferencia con el rayado).
      await expect(pie.locator('svg path')).toHaveCount(3)
      await expect(pie.locator('svg path[fill^="url(#"]')).toHaveCount(1)
      const caja = (await pie.boundingBox())!
      centros.push(caja.x + caja.width / 2)
    }
    expect(centros[0]! < centros[1]! && centros[1]! < centros[2]!).toBe(true)
    await expect(page.getByText('Los porcentajes se redondean por separado; su suma puede dar 99.9 % o 100.1 %.')).toHaveCount(4)

    // B3 · Efectivo en caja (del cierre, D-8) y productividad (D-2, spec 037 en lugar de D-11, AC-6: un decimal en el promedio, centavos en el dinero).
    const caja = page.getByRole('region', { name: 'Efectivo en caja · al cierre, 21:03' })
    await expect(caja.getByRole('definition')).toHaveText(['$4,215.30', '$6,850.00', '$2,325.50', '$6,000.00', '$2,739.80', '$8,689.80 · Faltan $50.00'])
    await expect(caja).toContainText('Movimientos posteriores al cierre: 2 · efecto en la caja +$45.50.')
    const prod = tabla(page, 'Productividad del día')
    await expect(prod.getByRole('columnheader')).toHaveText(['Clientes atendidos', 'Tickets', 'Horas, de la primera a la última', 'Tickets por hora', 'Ticket promedio'])
    expect(await celdas(prod.getByRole('row').last())).toEqual(['15', '17', '9', '1.9', '$861.76'])

    // B4 · AC-5: recaudación del 1 al 14 con la columna DÍA centrada en encabezado, celdas y Total; el día 14 resaltado.
    const rec = tabla(page, 'Recaudación diaria MTD · dic 2026')
    await expect(rec.getByRole('row')).toHaveCount(16)
    const hoy = rec.locator('tr[aria-current="date"]')
    expect(await celdas(hoy)).toEqual(['14', '$6,250.00', '$3,600.00', '$4,800.00', '$14,650.00', '8.1 %'])
    expect(await celdas(rec.getByRole('row').nth(12))).toEqual(['12', '$8,690.00', '$9,390.00', '$9,600.00', '$27,680.00', '15.2 %'])
    expect(await celdas(rec.getByRole('row').last())).toEqual(['Total MTD', '$70,640.00', '$48,390.00', '$62,800.00', '$181,830.00', '100.0 %'])
    const alineacion = await rec.evaluate((t) => Array.from(t.querySelectorAll('tr'), (tr) => getComputedStyle(tr.children[0]!).textAlign))
    expect(new Set(alineacion)).toEqual(new Set(['center']))

    // B5 · gasto YTD por mes con "Sin datos" antes de los datos de Keyloop y la gráfica de columnas con las mismas cifras.
    const gytd = tabla(page, 'Gastos YTD por mes · 2026')
    expect(await celdas(filaDe(gytd, 'Enero'))).toEqual(['Sin datos', '—'])
    expect(await celdas(filaDe(gytd, 'Octubre'))).toEqual(['$61,240.00', '38.9 %'])
    expect(await celdas(filaDe(gytd, 'Noviembre'))).toEqual(['$72,915.00', '46.3 %'])
    expect(await celdas(filaDe(gytd, 'Diciembre'))).toEqual(['$23,473.00', '14.9 %'])
    expect(await celdas(filaDe(gytd, 'Total YTD'))).toEqual(['$157,628.00', '100.0 %'])
    const columnas = page.getByRole('img', { name: /^Gasto por mes/ })
    await expect(columnas).toHaveAccessibleName('Gasto por mes, porcentaje del total del año: oct 38.9 %; nov 46.3 %; dic 14.9 %')
    await expect(columnas.locator('rect')).toHaveCount(3)
    await expect(page.getByRole('figure', { name: 'Porcentaje de cada mes sobre el gasto del año. Los montos están en la tabla.' })).toBeVisible()

    // B6 · gastos del día por folio, con los cancelados y el total sin ellos.
    const gdia = tabla(page, 'Gastos del día')
    expect(await celdas(gdia.getByRole('row').nth(1))).toEqual(['13', '08:31', 'Focos para la caseta', '—', 'caja.norte', 'Cancelado', '$320.00'])
    expect(await celdas(gdia.getByRole('row').nth(3))).toEqual(['15', '12:05', 'Material de limpieza', '—', 'caja.norte', 'Cancelado', '$645.50'])
    expect(await celdas(gdia.getByRole('row').nth(4))).toEqual(['16', '17:40', 'Pago de jardinería (quincena)', 'Administración', 'super.norte', 'Registrado', '$1,500.00'])
    expect(await celdas(gdia.getByRole('row').last())).toEqual(['Total del día (sin cancelados)', '$1,680.00'])
    await expect(gdia.getByRole('row').nth(1).getByRole('cell').last()).toHaveCSS('text-decoration-line', 'line-through')

    // Las filas Total llevan el borde superior de 2 px en tinta (#161C26), no en hairline (review ux-lead C1).
    for (const t of [res, rec, gytd, gdia]) {
      const ultima = t.getByRole('row').last().getByRole('cell').last()
      await expect(ultima).toHaveCSS('border-top-color', 'rgb(22, 28, 38)')
      await expect(ultima).toHaveCSS('border-top-width', '2px')
    }

    expect(api.peticiones.filter((p) => p.startsWith('GET /api/v1/reportes/cierre'))).toEqual(['GET /api/v1/reportes/cierre'])
    await sinViolacionesGraves(page)
    await captura(page, '14-reporte-1366')
  })

  test('spec 019 (frame 25, review W5): la fila "− Devoluciones" va antes del Total, en negativo con el signo menos del diseño, y el Total la descuenta', async ({ page }) => {
    const api = new ApiFalsa()
    type Tabla = { granTotal: number } & Record<string, unknown>
    const r = reporteF1() as unknown as { resultados: Record<string, Tabla>; efectivoEnCaja: Record<string, unknown> } & Record<string, unknown>
    // $1,200.00 en efectivo y $900.00 por transferencia, el mismo día: los 3 periodos los llevan (la API ya descuenta el Total).
    const fila = { totalCentavos: -210000, porMetodo: [{ metodo: 'efectivo', centavos: -120000 }, { metodo: 'transferencia', centavos: -90000 }] }
    for (const p of ['dia', 'mtd', 'ytd']) r.resultados[p] = { ...r.resultados[p], reembolsos: fila, granTotal: r.resultados[p].granTotal - 210000 }
    r.efectivoEnCaja = { ...r.efectivoEnCaja, reembolsosEfectivoCentavos: 120000 }
    r.reembolsosDelDia = [{
      id: 're1', en: '2026-12-14T22:10:00.000Z', hora: '16:10', concepto: 'Suspensión del TAG 10000001', titularNombre: 'María Ejemplo',
      autorizoPor: { id: 'u3', nombre: 'super.norte' }, metodo: 'efectivo', montoCentavos: 120000, ticketFolios: [1301, 1342],
    }]
    api.reporteCierre = r
    await entrar(page, 'super.norte', api)
    await page.goto(RUTA)
    const res = tabla(page, 'Resultados: ingresos, gastos y neto')
    await expect(res.getByRole('row')).toHaveCount(7)
    const filas = await res.getByRole('row').allTextContents()
    expect(filas.findIndex((f) => f.startsWith('− Devoluciones'))).toBe(filas.length - 2)
    const reembolsos = await celdas(filaDe(res, '− Devoluciones'))
    expect(reembolsos).toEqual(Array.from({ length: 3 }, () => ['—', '—', '\u2212$2,100.00Efectivo \u2212$1,200.00Transferencia \u2212$900.00']).flat())
    // El signo es U+2212 (el del mockup 25), no el guion de `Intl`.
    for (const c of reembolsos) expect(c).not.toContain('-$')
    expect((await celdas(filaDe(res, 'Total')))[2]).toBe('$10,870.00')
    await expect(page.getByText(/el Total descuenta además las devoluciones .* en el periodo en que se aprobaron/)).toBeVisible()
    const caja = page.getByRole('region', { name: /^Efectivo en caja/ })
    await expect(caja.getByRole('term').filter({ hasText: 'Devoluciones en efectivo' })).toBeVisible()
    await expect(caja).toContainText('Devoluciones en efectivo$1,200.00')
    const seccion = page.getByRole('region', { name: 'Devoluciones del día (1)' })
    await expect(seccion).toContainText('Aprobó super.norte · tickets 1301 y 1342')
    await sinViolacionesGraves(page)
  })

  test('frame 15: día sin cobros ni cierre con ceros, "—" en los % sin total y "Sin cobros"; sin dividir entre cero (AC-4, D-19)', async ({ page }) => {
    const api = new ApiFalsa()
    api.reporteCierre = reporteF1Vacio()
    await entrar(page, 'admin.demo', api)
    await page.goto(RUTA)
    await expect(titulo(page)).toHaveText('Reporte de cierre · lun 14 dic 2026')
    await expect(page.getByText('Día sin cerrar', { exact: true })).toBeVisible()
    await expect(page.getByText('por super.norte')).toHaveCount(0)

    const res = tabla(page, 'Resultados: ingresos, gastos y neto')
    expect((await celdas(filaDe(res, 'Total'))).slice(0, 3)).toEqual(['$0.00', '$0.00', '$0.00'])
    expect((await celdas(filaDe(res, 'Total'))).slice(3, 6)).toEqual(['$167,180.00', '-$21,793.00', '$145,387.00'])

    const dia = pasteles(page).first()
    await expect(dia).toHaveAccessibleName('DÍA · 14 dic 2026 $0.00')
    await expect(dia.getByRole('img')).toHaveAccessibleName('Forma de pago DÍA: total $0.00; Efectivo $0.00, —; Tarjeta $0.00, —; Transferencia $0.00, —')
    await expect(dia.locator('svg')).toContainText('Sin cobros')
    await expect(dia.locator('svg path')).toHaveCount(0)
    const leyenda = dia.getByRole('table')
    for (const n of [1, 2, 3]) expect((await celdas(leyenda.getByRole('row').nth(n))).slice(1)).toEqual(['$0.00', '—'])
    expect(await celdas(leyenda.getByRole('row').last())).toEqual(['Total', '$0.00', '—'])

    const caja = page.getByRole('region', { name: 'Efectivo en caja', exact: true })
    await expect(caja).toContainText('Día sin cerrar: el efectivo en caja aparece cuando se cierre el día en Corte de caja.')
    await expect(caja.getByRole('link', { name: 'Corte de caja' })).toHaveAttribute('href', `/corte?dia=${HOY}`)
    expect(await celdas(tabla(page, 'Productividad del día').getByRole('row').last())).toEqual(['0', '0', '0', '0.0', '$0.00'])
    expect(await celdas(tabla(page, 'Recaudación diaria MTD · dic 2026').locator('tr[aria-current="date"]'))).toEqual(['14', '$0.00', '$0.00', '$0.00', '$0.00', '0.0 %'])
    await expect(page.getByRole('region', { name: 'Gastos del día', exact: true })).toContainText('Sin gastos registrados este día.')
    await expect(tabla(page, 'Gastos del día')).toHaveCount(0)

    await sinViolacionesGraves(page)
    await captura(page, '15-reporte-dia-vacio-1366')
  })

  test('frame 16: a 360 px todo va en una columna, sin desbordar la página; las tablas anchas se desplazan con nombre y foco', async ({ page }) => {
    await entrar(page, 'super.norte')
    await page.setViewportSize({ width: 360, height: 740 })
    await page.goto(RUTA)
    await expect(titulo(page)).toHaveText('Reporte de cierre · lun 14 dic 2026')
    await expect(page.getByRole('link', { name: 'Corte de caja' }).first()).toBeVisible()
    await expect(pasteles(page)).toHaveCount(3)
    const xs = await Promise.all([0, 1, 2].map(async (i) => (await pasteles(page).nth(i).boundingBox())!.x))
    expect(new Set(xs).size).toBe(1)
    for (const nombre of ['Resultados', 'Productividad del día', 'Recaudación diaria', 'Gastos del día']) {
      const region = page.getByRole('region', { name: `${nombre}, desplazable` })
      await expect(region).toHaveAttribute('tabindex', '0')
    }
    // "Transferencia" no se parte en la leyenda de ningún pastel (review ux-lead C2): su texto ocupa un solo renglón.
    const renglones = await pasteles(page).getByRole('cell', { name: 'Transferencia', exact: true }).evaluateAll((celdas) => celdas.map((c) => {
      const texto = Array.from(c.childNodes).find((n) => n.nodeType === Node.TEXT_NODE)!
      const rango = document.createRange()
      rango.selectNodeContents(texto)
      return rango.getClientRects().length
    }))
    expect(renglones).toEqual([1, 1, 1])
    const resultados = page.getByRole('region', { name: 'Resultados, desplazable' })
    expect(await resultados.evaluate((r) => r.scrollWidth > r.clientWidth)).toBe(true)
    expect(await anchoDelDocumento(page)).toBeLessThanOrEqual(360)
    // SCRUM-33 (hallazgo previo, fuera de esta pantalla): a < 600 px el botón "Abrir menú" del shell lleva el contador invisible
    // "0" de la bandeja y axe marca label-content-name-mismatch (también en /corte con el supervisor). Se excluye solo ese nodo.
    await sinViolacionesGraves(page, 'button[aria-controls="cajon-principal"]')
    await captura(page, '16-reporte-360')
  })

  test('Descargar PDF baja el archivo del servidor con el nombre de su Content-Disposition; un fallo avisa y se reintenta', async ({ page }) => {
    const api = await entrar(page, 'super.norte')
    await page.goto(RUTA)
    const boton = page.getByRole('button', { name: 'Descargar PDF', exact: true })
    const descarga = page.waitForEvent('download')
    await boton.click()
    expect((await descarga).suggestedFilename()).toBe('reporte-cierre-demo-norte-2026-12-14.pdf')
    expect(api.pdfsReporte).toEqual([HOY])

    api.fallaPdfReporte = { estado: 500, cuerpo: { codigo: 'ERROR_INTERNO', mensaje: 'No se pudo generar el reporte. Reintenta en un momento.' } }
    await boton.click()
    const alerta = page.getByRole('alert').filter({ hasText: 'No se pudo generar el reporte. Reintenta en un momento.' })
    await expect(alerta).toBeVisible()
    api.fallaPdfReporte = null
    const otra = page.waitForEvent('download')
    await alerta.getByRole('button', { name: 'Reintentar' }).click()
    expect((await otra).suggestedFilename()).toBe('reporte-cierre-demo-norte-2026-12-14.pdf')
    await expect(alerta).toHaveCount(0)
    expect(api.pdfsReporte).toEqual([HOY, HOY, HOY])
  })

  test('D-9: el cajero no ve el reporte (ni el enlace) y no se pide a la API; el supervisor llega desde Reportes', async ({ page }) => {
    const api = await entrar(page, 'caja.norte')
    await page.goto(RUTA)
    await expect(page.getByRole('heading', { name: 'Reporte de cierre es del supervisor y el administrador' })).toBeVisible()
    await expect(page.getByText('Tu rol (Cajero) no puede ver esta pantalla.')).toBeVisible()
    expect(api.peticiones.some((p) => p.includes('/reportes/cierre'))).toBe(false)
    await page.goto('/reportes')
    await expect(titulo(page)).toBeVisible()
    await expect(page.getByRole('link', { name: 'Reporte de cierre' })).toHaveCount(0)

    const otra = new ApiFalsa()
    await page.context().clearCookies()
    await entrar(page, 'super.norte', otra)
    await page.goto('/reportes')
    await page.getByRole('link', { name: 'Reporte de cierre' }).click()
    await expect(page).toHaveURL('/corte/reporte')
    await expect(titulo(page)).toHaveText('Reporte de cierre · lun 14 dic 2026')
  })

  test('422 FECHA_FUTURA: el mensaje va bajo Día y se conserva el último día válido; otro día válido cambia la URL', async ({ page }) => {
    await entrar(page, 'super.norte')
    await page.goto('/corte/reporte?fecha=2026-12-20')
    await expect(page.getByText('No se puede consultar un día futuro.')).toBeVisible()
    await expect(page.getByRole('table')).toHaveCount(0)

    await page.goto(RUTA)
    await expect(titulo(page)).toHaveText('Reporte de cierre · lun 14 dic 2026')
    await campoDia(page).fill('2026-12-21')
    await expect(page.getByText('No se puede consultar un día futuro.')).toBeVisible()
    await expect(campoDia(page)).toHaveAttribute('aria-invalid', 'true')
    await expect(page).toHaveURL(RUTA)
    await expect(titulo(page)).toHaveText('Reporte de cierre · lun 14 dic 2026')
    await expect(tabla(page, 'Resultados: ingresos, gastos y neto')).toBeVisible()

    await campoDia(page).fill('2026-12-13')
    await expect(page).toHaveURL('/corte/reporte?fecha=2026-12-13')
    await expect(titulo(page)).toHaveText('Reporte de cierre · dom 13 dic 2026')
    await expect(page.getByText('No se puede consultar un día futuro.')).toHaveCount(0)
    await sinViolacionesGraves(page)
  })
})
