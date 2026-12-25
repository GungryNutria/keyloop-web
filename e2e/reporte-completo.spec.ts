import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Locator, type Page } from '@playwright/test'
import { ApiFalsa, CONTRASENA } from './api-falsa'
import { reporteNormal, reportePesado, reporteVacio } from './reporte-037'
import { reporteF1 } from './reporte-f1'

// Spec 037 T-3 (AC-12): las secciones nuevas del reporte de cierre contra los mockups aprobados, con sus mismos datos sintéticos.
// Con CAPTURAS_037=<carpeta> guarda la pantalla completa y cada sección, con los nombres de las capturas del diseño.

type Reporte = ReturnType<typeof reporteNormal>

async function abrir(page: Page, r: Reporte | Record<string, unknown>, ancho = 1366) {
  const api = new ApiFalsa()
  const fecha = r.fecha as string
  api.hoyPrivada = fecha
  api.solicitudesPendientes = 0
  api.reporteCierre = r as unknown as Record<string, unknown>
  await api.instalar(page)
  await page.goto('/entrar')
  await page.getByLabel('Usuario').fill('super.norte')
  await page.getByLabel('Contraseña').fill(CONTRASENA)
  await page.getByRole('button', { name: /^Entrar/ }).click()
  await expect(page).toHaveURL('/')
  await page.setViewportSize({ width: ancho, height: ancho === 360 ? 740 : 768 })
  await page.goto(`/corte/reporte?fecha=${fecha}`)
  await expect(page.getByRole('region', { name: /^Resultados: / })).toBeVisible()
}

const SECCIONES = { horas: /^Productividad hora por hora$/, grafica: /^Recaudación por día y forma de pago · /, 'gasto-diario': /^Gasto diario del mes · /, ingresos: /^Ingresos del día( \(\d+\))?$/, ajustes: /^Ajustes y cancelaciones del mes · / } as const
const seccion = (page: Page, s: keyof typeof SECCIONES) => page.getByRole('region', { name: SECCIONES[s] })
const filas = (l: Locator) => l.getByRole('row').evaluateAll((trs) => trs.map((tr) => Array.from((tr as HTMLTableRowElement).cells, (c) => c.textContent)))
const desborde = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)

/** Copia sin esos campos (lo que manda una API anterior). */
const sin = (o: object, ...claves: string[]) => Object.fromEntries(Object.entries(o).filter(([k]) => !claves.includes(k)))

async function sinViolaciones(page: Page) {
  await page.waitForLoadState('networkidle')
  await page.waitForTimeout(450)
  // SCRUM-33: el contador invisible de «Abrir menú» del shell, ajeno a esta pantalla.
  const r = await new AxeBuilder({ page }).exclude('button[aria-controls="cajon-principal"]').analyze()
  expect(r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([])
}

async function capturas(page: Page, escenario: string) {
  const carpeta = process.env.CAPTURAS_037
  if (!carpeta) return
  const ventana = page.viewportSize()!
  // El shell desplaza su propio contenedor: la ventana crece al alto del contenido.
  const alto = await page.evaluate(() => Math.max(...Array.from(document.querySelectorAll('*'), (e) => e.scrollHeight)))
  await page.setViewportSize({ width: ventana.width, height: alto })
  await page.screenshot({ path: `${carpeta}/pantalla-${escenario}-${ventana.width}.png`, fullPage: true })
  for (const s of Object.keys(SECCIONES) as (keyof typeof SECCIONES)[]) await seccion(page, s).screenshot({ path: `${carpeta}/seccion-${s}-${escenario}-${ventana.width}.png` })
  await page.getByRole('region', { name: 'Productividad del día', exact: true }).screenshot({ path: `${carpeta}/seccion-productividad-${escenario}-${ventana.width}.png` })
  await page.setViewportSize(ventana)
}

test.describe('Spec 037: reporte de cierre completo', () => {
  test('orden de las secciones, cifras del día normal y axe a 1366', async ({ page }) => {
    await abrir(page, reporteNormal())
    await expect(page.getByRole('main').getByRole('heading', { level: 2 })).toHaveText([
      'Resultados: ingresos, gastos y neto', 'Forma de pago', 'Efectivo en caja · al cierre, 20:05', 'Productividad del día', 'Productividad hora por hora',
      'Recaudación por día y forma de pago · dic 2026', 'Recaudación diaria MTD · dic 2026', 'Gasto diario del mes · dic 2026', 'Gastos YTD por mes · 2026',
      'Ingresos del día (14)', 'Gastos del día', 'Reembolsos del día (2)', 'Ajustes y cancelaciones del mes · dic 2026',
    ])

    // Los pagos en línea de las 08 y las 18 no fijan el rango: 12 tickets en caja ÷ 9 horas (de 09 a 17) = 1.3.
    const prod = page.getByRole('region', { name: 'Productividad del día', exact: true })
    expect((await filas(prod.getByRole('table')))[1]).toEqual(['13', '14', '9', '1.3', '$1,616.07'])
    await expect(prod).toContainText('Ese día hubo 12 tickets en caja y 2 en línea.')

    const horas = await filas(seccion(page, 'horas'))
    expect(horas).toHaveLength(13)
    expect(horas[1]).toEqual(['08:00–08:59', '1', '1', '$437.50'])
    expect(horas[2]).toEqual(['09:00–09:59', '2', '3', '$1,562.50'])
    expect(horas[7]).toEqual(['14:00–14:59', '0', '0', '$0.00'])
    expect(horas.at(-1)).toEqual(['Total del día', '13', '14', '$22,625.00'])

    const grafica = seccion(page, 'grafica')
    const svg = grafica.getByRole('img')
    await expect(svg).toHaveAccessibleName(/^Recaudación por día y forma de pago: día 1 \$8,125\.00, 3\.2 %; .*día 17 \$22,625\.00, 9\.0 %$/)
    await expect(grafica).toContainText('De abajo hacia arriba:EfectivoTarjetaTransferenciaEn línea')
    await expect(svg).toContainText('$0.00')

    const gasto = seccion(page, 'gasto-diario')
    expect((await filas(gasto)).at(-2)?.[0]).toBe('17')
    await expect(gasto.locator('tr[aria-current="date"]')).toContainText('$1,680.00')
    await expect(gasto.getByRole('img')).toHaveAccessibleName(/^Gasto por día, porcentaje del gasto del mes: día 1 /)

    const ingresos = await filas(seccion(page, 'ingresos'))
    expect(ingresos.find((f) => f[0] === '2122')).toEqual(['2122', '09:48', 'Teodosio Ventura Muestra', 'TAG nuevo', 'Efectivo', '$250.00'])
    expect(ingresos.find((f) => f[2] === 'Domitila Quintanar Ejemplo')?.[3]).toBe('dic 2026 · TAG nuevo')
    expect(ingresos.find((f) => f[2] === 'Casimiro Loredo Muestra')?.[3]).toBe('sep 2026, dic 2026, feb a jun 2027')
    expect(ingresos.at(-1)).toEqual(['Total del día · 14 tickets', '$22,625.00'])
    await expect(page.getByRole('button', { name: /^Ver los/ })).toHaveCount(0)

    const ajustes = await filas(seccion(page, 'ajustes'))
    expect(ajustes[1]).toEqual(['Ticket 2036Anulado', '28 nov 2026', '2 dic 2026, 10:12', '$875.00', '$0.00', '-$875.00', 'Se cobró dos veces el mismo TAG; el pago bueno es el ticket 2035.'])
    expect(ajustes[2]?.slice(0, 6)).toEqual(['Saldo del corteAjustado', '9 dic 2026', '10 dic 2026, 08:31', '$2,739.80', '$2,789.80', '+$50.00'])
    expect(ajustes[3]?.[2]).toBe('17 dic 2026, 11:34Hecho este día')

    await sinViolaciones(page)
    await capturas(page, 'normal')
  })

  test('AC-3: quien pagó en dos horas cuenta en cada una y una sola vez en el total', async ({ page }) => {
    await abrir(page, reporteF1())
    const horas = await filas(seccion(page, 'horas'))
    expect(horas.slice(1, -1).reduce((n, f) => n + Number(f[1]), 0)).toBe(17)
    expect(horas.at(-1)).toEqual(['Total del día', '15', '17', '$14,650.00'])
  })

  test('día pesado: 20 renglones y el botón los abre; el total es siempre el del día', async ({ page }) => {
    const r = reportePesado()
    await abrir(page, r)
    const s = seccion(page, 'ingresos')
    await expect(s.getByRole('row')).toHaveCount(22)
    await expect(s).toContainText('Se muestran 20 de 52 tickets.')
    await expect(s.getByRole('row').last()).toHaveText('Total del día · 52 tickets$55,562.50')
    // Ninguna etiqueta de la gráfica se sale del dibujo ni se encima con la de al lado, con los 31 días.
    for (const g of [seccion(page, 'grafica'), seccion(page, 'gasto-diario')]) {
      const cajas = await g.locator('svg').evaluate((svg) => {
        const marco = svg.getBoundingClientRect()
        return Array.from(svg.querySelectorAll('text[transform]'), (t) => t.getBoundingClientRect()).map((c) => ({ x: c.left, der: c.right, arriba: c.top - marco.top }))
      })
      expect(cajas.length).toBeGreaterThan(15)
      for (const [i, c] of cajas.entries()) {
        expect(c.arriba).toBeGreaterThanOrEqual(0)
        if (i > 0) expect(c.x).toBeGreaterThanOrEqual(cajas[i - 1]!.der - 1)
      }
    }
    await sinViolaciones(page)
    await capturas(page, 'pesado')

    const boton = s.getByRole('button', { name: 'Ver los 52 tickets' })
    await expect(boton).toHaveAttribute('aria-expanded', 'false')
    await boton.click()
    await expect(s.getByRole('row')).toHaveCount(54)
    await expect(s).toContainText('Se muestran los 52 tickets.')
    await s.getByRole('button', { name: 'Ver solo 20' }).click()
    await expect(s.getByRole('row')).toHaveCount(22)
  })

  test('a 360: tarjetas con 10 y botón, la gráfica abre con el día del reporte a la vista, sin desborde de página y axe', async ({ page }) => {
    await abrir(page, reportePesado(), 360)
    const s = seccion(page, 'ingresos')
    await expect(s.getByRole('table')).toHaveCount(0)
    await expect(s.getByRole('list').getByRole('listitem')).toHaveCount(10)
    await expect(s).toContainText('Total del día · 52 tickets$55,562.50')
    const region = page.getByRole('region', { name: 'Recaudación por día y forma de pago, desplazable' })
    const { inicio, ancho, contenido } = await region.evaluate((r) => ({ inicio: r.scrollLeft, ancho: r.clientWidth, contenido: r.scrollWidth }))
    expect(contenido).toBeGreaterThan(ancho)
    expect(inicio + ancho).toBeGreaterThanOrEqual(contenido - 1)
    // La tabla por hora cabe entera, sin desplazarse.
    const horas = seccion(page, 'horas')
    expect(await horas.evaluate((e) => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(0)
    expect(await desborde(page)).toBeLessThanOrEqual(0)
    await sinViolaciones(page)
    await capturas(page, 'pesado')
    await s.getByRole('button', { name: 'Ver los 52 tickets' }).click()
    await expect(s.getByRole('list').getByRole('listitem')).toHaveCount(52)
    expect(await desborde(page)).toBeLessThanOrEqual(0)
  })

  test('a 360, día normal: los ajustes van en tarjetas con el motivo completo', async ({ page }) => {
    await abrir(page, reporteNormal(), 360)
    const a = seccion(page, 'ajustes')
    await expect(a.getByRole('table')).toHaveCount(0)
    await expect(a.getByRole('listitem')).toHaveCount(4)
    await expect(a.getByRole('listitem').nth(2)).toContainText('Ticket 2124Anulado')
    await expect(a.getByRole('listitem').nth(2)).toContainText('a nombre del mismo titular.')
    expect(await desborde(page)).toBeLessThanOrEqual(0)
    await sinViolaciones(page)
    await capturas(page, 'normal')
  })

  for (const ancho of [1366, 360]) {
    test(`día sin movimientos a ${ancho}: cada sección dice que no hay, sin tablas ni gráficas vacías`, async ({ page }) => {
      await abrir(page, reporteVacio(), ancho)
      await expect(seccion(page, 'horas')).toContainText('Sin tickets este día.')
      await expect(seccion(page, 'grafica')).toContainText('Sin cobros en el mes.')
      await expect(seccion(page, 'gasto-diario')).toContainText('Sin gastos en el mes.')
      await expect(seccion(page, 'ingresos')).toContainText('Sin tickets este día.')
      await expect(seccion(page, 'ajustes')).toContainText('Sin ajustes ni cancelaciones en el mes.')
      for (const s of Object.keys(SECCIONES) as (keyof typeof SECCIONES)[]) await expect(seccion(page, s).locator('table, svg')).toHaveCount(0)
      expect(await desborde(page)).toBeLessThanOrEqual(0)
      await sinViolaciones(page)
      await capturas(page, 'vacio')
    })
  }

  test('con una API anterior (sin los campos nuevos) la pantalla no truena y no salen esas secciones', async ({ page }) => {
    const errores: string[] = []
    page.on('pageerror', (e) => errores.push(e.message))
    const r = reporteNormal()
    const productividad = {
      ...sin(r.productividad, 'ticketsEnCaja', 'horasDeReloj', 'primeraHora', 'ultimaHora'),
      horas: r.productividad.horas.filter((h) => h.tickets > 0).map((h) => sin(h, 'clientes')),
    }
    await abrir(page, { ...sin(r, 'ingresosDelDia', 'gastoDiario', 'ajustes'), productividad })
    for (const s of ['horas', 'gasto-diario', 'ingresos', 'ajustes'] as const) await expect(seccion(page, s)).toHaveCount(0)
    // La gráfica sale de datos que esa API ya manda, y la productividad dice cómo la calculaba.
    await expect(seccion(page, 'grafica').getByRole('img')).toBeVisible()
    await expect(page.getByRole('columnheader', { name: 'Tickets por hora con actividad' })).toBeVisible()
    await expect(page.getByRole('region', { name: 'Reembolsos del día (2)' })).toBeVisible()
    expect(errores).toEqual([])
  })

  test('cargo por servicio del día: va como nota, fuera del total; en 0 no sale', async ({ page }) => {
    const r = reporteNormal()
    r.resultados.dia.cargoServicio = { centavos: 1740 }
    await abrir(page, r)
    const s = seccion(page, 'ingresos')
    await expect(s).toContainText('El total no incluye $17.40 de cargo por servicio en línea: lo cobra InnovAccess y no es ingreso de la privada.')
    await expect(s.getByRole('row').last()).toContainText('$22,625.00')

    const cero = reporteNormal()
    cero.resultados.dia.cargoServicio = { centavos: 0 }
    await page.unrouteAll()
    await abrir(page, cero)
    await expect(seccion(page, 'ingresos')).not.toContainText('cargo por servicio')
  })
})
