import { expect, test, type Page } from '@playwright/test'
import { ApiFalsa, CONTRASENA } from './api-falsa'

// SCRUM-46 T1: las secciones de Reportes en pestañas y el reporte del día fuera de Corte. Diseño docs/diseno/reportes-secciones.
// Con CAPTURAS_REPORTES=<carpeta> guarda las capturas a 1366, 1180 y 390.

const HOY = '2026-12-14'
const DE_SUPERVISION = ['Día', 'Mes', 'Año', 'Proyección', 'Tickets', 'Titulares sin teléfono']
const CIERRE = {
  id: 'cie-14', fecha: HOY, saldoInicial: { centavos: 421530, origen: 'arrastre', desdeCierre: '2026-12-13', diasSinCerrar: [] },
  efectivoCobradoCentavos: 685000, gastosEfectivoCentavos: 232550, ticketsEfectivo: 9, gastosRegistrados: 3, gastosCancelados: 0,
  contadoCentavos: 873980, retiroBancoCentavos: 600000, ajusteSaldoCentavos: 0, observaciones: null,
  cerradoPor: { id: 'u2', nombre: 'super.norte' }, cerradoEn: '2026-12-15T03:03:00.000Z', ajuste: null,
}

async function entrar(page: Page, usuario: string, preparar?: (api: ApiFalsa) => void) {
  const api = new ApiFalsa()
  api.hoyPrivada = HOY
  api.solicitudesPendientes = 0
  api.sinTelefono = [
    { id: 'ana', nombre: 'Ana Prueba', tipo: 'residente', unidad: { id: 'u101', clave: 'UNO-A-101' } },
    { id: 'jose', nombre: 'José Muestra', tipo: 'residente', unidad: { id: 'u204', clave: 'UNO-A-204' } },
  ]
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

async function captura(page: Page, nombre: string) {
  const carpeta = process.env.CAPTURAS_REPORTES
  if (!carpeta) return
  await page.waitForLoadState('networkidle')
  await page.waitForTimeout(450)
  await page.screenshot({ path: `${carpeta}/${nombre}-${page.viewportSize()!.width}.png` })
}

const titulo = (page: Page) => page.getByRole('heading', { level: 1 })
const pestanas = (page: Page) => page.getByRole('main').getByRole('tab')
const ruta = (page: Page) => page.getByRole('navigation', { name: 'Ruta' })
const alReporte = (page: Page) => page.getByRole('main').getByRole('link', { name: /reporte/i })

for (const usuario of ['super.norte', 'admin.demo']) {
  // Mes y Año se recorren en reportes-periodo.spec.ts.
  test(`${usuario}: Reportes abre en Día y las pestañas llevan a cada sección`, async ({ page }) => {
    await entrar(page, usuario)
    await page.getByRole('navigation', { name: 'Principal' }).getByRole('link', { name: /^Reportes/ }).click()
    await expect(page).toHaveURL('/reportes/dia')
    await expect(titulo(page)).toHaveText('Reporte de cierre · lun 14 dic 2026')
    await expect(pestanas(page)).toHaveText(DE_SUPERVISION)
    for (const [pestana, url, h1] of [
      ['Proyección', '/reportes/proyeccion', 'Proyección de ingresos · Demo Norte'],
      ['Tickets', '/reportes/tickets', 'Tickets de Demo Norte'],
      ['Titulares sin teléfono', '/reportes/sin-telefono', 'Titulares sin teléfono'],
      ['Día', '/reportes/dia', 'Reporte de cierre · lun 14 dic 2026'],
    ] as const) {
      await page.getByRole('tab', { name: pestana, exact: true }).click()
      await expect(page).toHaveURL(url)
      await expect(titulo(page)).toHaveText(h1)
      await expect(page.getByRole('tab', { selected: true })).toHaveText(pestana)
      await expect(ruta(page)).toHaveText(`Reportes / ${pestana}`)
      await expect(page.getByRole('navigation', { name: 'Principal' }).locator('[aria-current="page"]')).toHaveText(/^Reportes/)
    }
  })
}

test('cajero: Reportes abre en Tickets, sin barra; las demás secciones siguen sin permiso y sin pedirse', async ({ page }) => {
  const api = await entrar(page, 'caja.norte')
  await page.goto('/reportes')
  await expect(page).toHaveURL('/reportes/tickets')
  await expect(titulo(page)).toHaveText('Tickets de Demo Norte')
  await expect(ruta(page)).toHaveText('Reportes / Tickets')
  await expect(page.getByRole('tablist')).toHaveCount(0)
  for (const [url, quien] of [
    ['/reportes/dia', 'Reporte de cierre es del supervisor y el administrador'],
    ['/reportes/proyeccion', 'Proyección de ingresos es del supervisor y el administrador'],
    ['/reportes/sin-telefono', 'Titulares sin teléfono es del supervisor y el administrador'],
  ] as const) {
    await page.goto(url)
    await expect(page.getByRole('heading', { name: quien })).toBeVisible()
    await expect(ruta(page)).toHaveCount(0)
    await expect(page.getByRole('tablist')).toHaveCount(0)
  }
  expect(api.peticiones.filter((p) => /\/reportes\/|\/proyecciones|sin-telefono/.test(p))).toEqual([])
})

test.describe('la dirección anterior, /corte/reporte (la trae la plantilla de WhatsApp)', () => {
  test('lleva a Día con su fecha; sin fecha, a hoy; Atrás no regresa a ella', async ({ page }) => {
    await entrar(page, 'super.norte')
    await page.goto('/corte/reporte?fecha=2026-12-13')
    await expect(page).toHaveURL('/reportes/dia?fecha=2026-12-13')
    await expect(titulo(page)).toHaveText('Reporte de cierre · dom 13 dic 2026')
    await page.goBack()
    await expect(page).toHaveURL('/')
    await page.goto('/corte/reporte')
    await expect(page).toHaveURL('/reportes/dia')
    await expect(titulo(page)).toHaveText('Reporte de cierre · lun 14 dic 2026')
  })

  test('el cajero ve «Sin permiso» y no se pide el reporte', async ({ page }) => {
    const api = await entrar(page, 'caja.norte')
    await page.goto('/corte/reporte?fecha=2026-12-13')
    await expect(page).toHaveURL('/reportes/dia?fecha=2026-12-13')
    await expect(page.getByRole('heading', { name: 'Reporte de cierre es del supervisor y el administrador' })).toBeVisible()
    expect(api.peticiones.filter((p) => p.includes('/reportes/cierre'))).toEqual([])
  })
})

for (const cerrado of [false, true]) {
  test(`Corte no enlaza al reporte con el día ${cerrado ? 'cerrado' : 'abierto'}`, async ({ page }) => {
    await entrar(page, 'super.norte', (api) => { if (cerrado) api.cierres = [structuredClone(CIERRE)] as never })
    await page.goto('/corte')
    await expect(page.getByText(cerrado ? 'Día cerrado' : 'Día sin cerrar', { exact: true }).first()).toBeVisible()
    await expect(alReporte(page)).toHaveCount(0)
  })
}

for (const [width, height] of [[1366, 768], [1180, 820], [390, 844]] as const) {
  test(`a ${width}: la barra no recorta sus pestañas, la elegida queda a la vista y nada se desborda`, async ({ page }) => {
    test.slow() // cinco pantallas
    await page.setViewportSize({ width, height })
    await entrar(page, 'super.norte', (api) => { api.cierres = [structuredClone(CIERRE)] as never })
    for (const [nombre, url, elegida] of [
      ['01-dia', '/reportes/dia', 'Día'], ['03-proyeccion', '/reportes/proyeccion', 'Proyección'],
      ['04-tickets', '/reportes/tickets', 'Tickets'], ['05-sin-telefono', '/reportes/sin-telefono', 'Titulares sin teléfono'],
    ] as const) {
      await page.goto(url)
      const pestana = page.getByRole('tab', { name: elegida, exact: true })
      await expect(pestana).toHaveAttribute('aria-selected', 'true')
      await expect(pestana).toBeInViewport({ ratio: 0.99 })
      await expect(titulo(page)).toBeVisible()
      const m = await page.getByRole('main').evaluate((main) => {
        const barra = main.querySelector('.MuiTabs-root')!
        const alto = (e: Element) => e.getBoundingClientRect().height
        return {
          barra: alto(barra), pestana: Math.max(...Array.from(barra.querySelectorAll('[role=tab]'), alto)),
          desborde: Math.max(...[document.documentElement, main].map((e) => e.scrollWidth - e.clientWidth)),
        }
      })
      expect(m.barra).toBeGreaterThanOrEqual(m.pestana)
      expect(m.barra).toBeGreaterThanOrEqual(width === 390 ? 44 : 36)
      expect(m.desborde).toBeLessThanOrEqual(0)
      await captura(page, nombre)
    }
    await page.goto('/corte')
    await expect(page.getByText('Día cerrado', { exact: true }).first()).toBeVisible()
    await captura(page, '08-corte-cerrado')
  })
}

// Los «solo para lector» con position: absolute (Pastel, ListaDeGastos) alargaban el documento si `main` no estaba posicionado:
// al bajar al fondo se movía la página entera y el riel azul dejaba una franja blanca.
for (const [width, height] of [[1366, 768], [740, 360]] as const) {
  test(`Reportes › Día a ${width}x${height}: el documento no pasa de la ventana y nada deja una franja blanca tras desplazarse`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    await entrar(page, 'super.norte', (api) => { api.cierres = [structuredClone(CIERRE)] as never })
    await page.goto('/reportes/dia')
    await expect(titulo(page)).toBeVisible()
    await page.waitForLoadState('networkidle')
    // En escritorio se desplaza `main`; con el celular acostado, lo que lo envuelve.
    await page.evaluate(() => {
      window.scrollTo(0, document.documentElement.scrollHeight)
      const main = document.querySelector('main')!
      for (const e of [main, main.parentElement!]) e.scrollTo(0, 1e6)
    })
    const m = await page.evaluate(() => {
      const main = document.querySelector('main')!
      const riel = document.querySelector('nav[aria-label="Principal"]')
      return {
        documento: document.documentElement.scrollHeight, ventana: window.innerHeight, scrollY: window.scrollY,
        bajado: main.scrollTop + main.parentElement!.scrollTop,
        main: main.getBoundingClientRect().bottom,
        riel: riel ? riel.closest('div')!.getBoundingClientRect().bottom : null,
      }
    })
    expect(m.bajado).toBeGreaterThan(0)
    expect(m.documento).toBeLessThanOrEqual(m.ventana)
    expect(m.scrollY).toBe(0)
    expect(Math.abs(m.main - m.ventana)).toBeLessThanOrEqual(1)
    // El riel solo existe desde 1024 px.
    if (width >= 1024) expect(m.riel).toBeGreaterThanOrEqual(m.ventana - 1)
    else expect(m.riel).toBeNull()
    if (process.env.CAPTURAS_REPORTES) await page.screenshot({ path: `${process.env.CAPTURAS_REPORTES}/franja-fondo-${width}.png` })
  })
}
