import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { ApiFalsa, CONTRASENA } from './api-falsa'

// Spec 016 (T-2): pestaña Historial de la ficha del titular (AC-1 a AC-6). API simulada, datos ficticios.
// Con CAPTURAS_016=<carpeta> guarda las capturas de escritorio y de 360 px.

const MOVIL_360 = { width: 360, height: 740 }

async function entrar(page: Page, usuario = 'super.norte') {
  const api = new ApiFalsa()
  await api.instalar(page)
  await page.goto('/entrar')
  await page.getByLabel('Usuario').fill(usuario)
  await page.getByLabel('Contraseña').fill(CONTRASENA)
  await page.keyboard.press('Enter')
  await expect(page.getByRole('navigation', { name: 'Principal' })).toBeVisible()
  return api
}

async function sinViolaciones(page: Page, excepto: string[] = []) {
  await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running'))
  const r = await new AxeBuilder({ page }).disableRules(excepto).analyze()
  expect(r.violations, JSON.stringify(r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(' | ')}`))).toEqual([])
}

const sinDesborde = async (page: Page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0)

async function captura(page: Page, nombre: string) {
  const carpeta = process.env.CAPTURAS_016
  if (!carpeta) return
  await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running'))
  await page.screenshot({ path: `${carpeta}/${nombre}.png`, fullPage: true })
}

const lista = (page: Page) => page.getByRole('list', { name: 'Movimientos del titular' })
const filas = (page: Page) => lista(page).getByRole('listitem')
const chip = (page: Page, nombre: string) => page.getByRole('group', { name: 'Filtrar movimientos' }).getByRole('button', { name: nombre, exact: true })
const historiales = (api: ApiFalsa) => api.peticiones.filter((p) => p.endsWith('/historial'))

test('supervisor: pestaña Historial con filas, paginación y filtro en la URL (AC-1, AC-3, AC-4)', async ({ page }) => {
  const api = await entrar(page)
  const pedidas: string[] = []
  page.on('request', (r) => { if (new URL(r.url()).pathname.endsWith('/api/v1/titulares/maria/historial')) pedidas.push(new URL(r.url()).search) })
  await page.goto('/titular/maria')
  await expect(page.getByRole('heading', { level: 1, name: /María Ejemplo/ })).toBeVisible()
  expect(historiales(api)).toEqual([])

  await page.getByRole('tab', { name: 'Historial' }).click()
  await expect(page).toHaveURL(/\?vista=historial$/)
  await expect(page.getByRole('tabpanel', { name: 'Historial' })).toBeVisible()
  await expect(filas(page)).toHaveCount(25)
  expect(pedidas).toEqual(['?tipo=todos&pagina=1&tamano=25'])
  await expect(page.getByText('Registrado desde 1 oct 2026 · Hora de la privada')).toBeVisible()

  // AC-4: fecha local de la privada, etiqueta, frase, motivo, autor y autorizó. Orden de la API (la más reciente primero).
  const primera = filas(page).first()
  await expect(primera).toContainText('14 dic 2026, 17:43')
  await expect(primera).toContainText('Se emitió el ticket 1342 por $350.00: reposición de TAG.')
  const cancelado = filas(page).nth(2)
  await expect(cancelado).toContainText('TAG')
  await expect(cancelado).toContainText('Motivo: TAG dañado, la pluma no lo lee')
  await expect(cancelado).toContainText('Autorizó: super.norte')
  await expect(filas(page).nth(5)).toContainText('App del residente')
  await expect(page.getByText('1–25 de 30 movimientos')).toBeVisible()
  // UX-D1 rev. 2: el texto de la primera pestaña empieza donde el del título.
  const xTexto = (selector: string) => page.locator(selector).first().evaluate((el) => {
    const nodo = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, { acceptNode: (n) => (n.textContent?.trim() ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT) }).nextNode()!
    const r = document.createRange()
    r.selectNodeContents(nodo)
    return r.getBoundingClientRect().left
  })
  expect(Math.abs((await xTexto('#pestana-ficha')) - (await xTexto('h1')))).toBeLessThan(1)
  await sinViolaciones(page)
  await captura(page, 'historial-1366')

  // Página 2: el foco vuelve al h2.
  await page.getByRole('navigation', { name: 'Páginas del historial' }).getByRole('button', { name: 'Ir a la página 2' }).click()
  await expect(page).toHaveURL(/\?vista=historial&pagina=2$/)
  await expect(filas(page)).toHaveCount(5)
  await expect(page.getByText('26–30 de 30 movimientos')).toBeVisible()
  await expect(page.getByRole('heading', { level: 2, name: 'Historial' })).toBeFocused()
  const paginador = page.getByRole('navigation', { name: 'Páginas del historial' })
  await expect(paginador.getByRole('button', { name: 'Página 2', exact: true })).toHaveAttribute('aria-current', 'page')
  await expect(paginador.getByRole('button', { name: 'Ir a la página 1', exact: true })).not.toHaveAttribute('aria-current', 'page')
  await captura(page, 'historial-1366-pagina-2')

  // AC-3: el filtro manda `tipo` y reinicia la página 1.
  await chip(page, 'Tickets').click()
  await expect(page).toHaveURL(/\?vista=historial&tipo=tickets$/)
  await expect(chip(page, 'Tickets')).toHaveAttribute('aria-pressed', 'true')
  await expect(chip(page, 'Todos')).toHaveAttribute('aria-pressed', 'false')
  expect(pedidas.at(-1)).toBe('?tipo=tickets&pagina=1&tamano=25')
  await expect(page.getByText('1–25 de 25 movimientos')).toHaveCount(0)
  await expect(page.getByText('25 movimientos', { exact: true })).toBeVisible()

  // Al recargar se conserva la vista y el filtro; "Ficha" vuelve sin parámetros.
  await page.reload()
  await expect(chip(page, 'Tickets')).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('tab', { name: 'Ficha' }).click()
  await expect(page).toHaveURL(/\/titular\/maria$/)
  await expect(page.getByRole('heading', { level: 2, name: 'Datos' })).toBeVisible()
})

test('cajero: ni pestaña ni llamada, aunque la URL pida el historial (AC-2)', async ({ page }) => {
  const api = await entrar(page, 'caja.norte')
  await page.goto('/titular/maria?vista=historial')
  await expect(page.getByRole('heading', { level: 2, name: 'Datos' })).toBeVisible()
  await expect(page.getByRole('tablist')).toHaveCount(0)
  await expect(page.getByRole('tab', { name: 'Historial' })).toHaveCount(0)
  expect(historiales(api)).toEqual([])
})

test('vacío y error se distinguen; el error reintenta (AC-5)', async ({ page }) => {
  const api = await entrar(page)
  await page.goto('/titular/maria?vista=historial&tipo=documentos')
  // María tiene un solo documento: sin él, el filtro Documentos queda vacío.
  api.historial = api.historial.filter((m) => m.tipo !== 'documentos')
  await page.reload()
  const vacio = page.getByRole('status').filter({ hasText: 'Sin movimientos' })
  await expect(vacio).toContainText('Este titular no tiene movimientos de documentos.')
  await chip(page, 'Todos').click()
  await expect(filas(page)).toHaveCount(25)

  api.fallaHistorial = true
  await chip(page, 'Titular').click()
  await expect(page.getByRole('alert')).toHaveText('No se pudo cargar el historial. Revisa la conexión y reintenta.')
  await expect(page.getByText('Sin movimientos')).toHaveCount(0)
  await expect(chip(page, 'Todos')).toBeVisible()
  // `ErrorConReintento` (compartido, previo a la spec 016) titula "Error" con un h6: heading-order (moderate) bajo el h2.
  await sinViolaciones(page, ['heading-order'])
  await captura(page, 'historial-error-1366')
  api.fallaHistorial = false
  await page.getByRole('button', { name: 'Reintentar' }).click()
  await expect(filas(page)).toHaveCount(1)
  await expect(filas(page).first()).toContainText('App del residente')

  api.historial = []
  await page.goto('/titular/maria?vista=historial')
  await expect(page.getByRole('status').filter({ hasText: 'Sin movimientos' })).toContainText('Este titular todavía no tiene movimientos.')
  await expect(page.getByText('Hora de la privada', { exact: true })).toBeVisible()
  await captura(page, 'historial-vacio-1366')
})

test('a 360 px: una columna, pie con Anterior y Siguiente, sin desbordes (AC-6)', async ({ page }) => {
  await entrar(page)
  await page.setViewportSize(MOVIL_360)
  await page.goto('/titular/maria?vista=historial')
  await expect(filas(page)).toHaveCount(25)
  await expect(page.getByText('Página 1 de 2 · 30 movimientos')).toBeVisible()
  const pie = page.getByRole('navigation', { name: 'Páginas del historial' })
  await expect(pie.getByRole('button', { name: 'Anterior' })).toBeDisabled()
  await sinDesborde(page)
  // Objetivos táctiles de 44 px: pestañas, chips y botones de página.
  for (const c of [page.getByRole('tab', { name: 'Historial' }), chip(page, 'Documentos'), pie.getByRole('button', { name: 'Siguiente' })]) {
    expect((await c.boundingBox())!.height).toBeGreaterThanOrEqual(44)
  }
  await sinViolaciones(page)
  await captura(page, 'historial-360')
  await pie.getByRole('button', { name: 'Siguiente' }).click()
  await expect(page).toHaveURL(/pagina=2/)
  await expect(page.getByText('Página 2 de 2 · 30 movimientos')).toBeVisible()
  await expect(page.getByRole('heading', { level: 2, name: 'Historial' })).toBeFocused()
  await sinDesborde(page)
  await pie.scrollIntoViewIfNeeded()
  await captura(page, 'historial-360-pie')
})

test('?pagina= escrito a mano: fuera de rango va a la última; inválido, a la primera (seguimiento de la 016)', async ({ page }) => {
  await entrar(page)
  // La página 2 se retiene: con la URL ya corregida, lo conservado es la respuesta vacía de la 99 y no se pinta (se ve Cargando).
  // Se espera a que salga la petición de la 2: antes, la 99 fuera de rango ya muestra Cargando y un `toHaveCount(0)` (que
  // reintenta hasta cumplirse) pasaría en esa ventana aunque después se pintara la lista vacía.
  let soltar!: () => void
  let pedida!: () => void
  const retenida = new Promise<void>((r) => { soltar = r })
  const salio = new Promise<void>((r) => { pedida = r })
  await page.route(/\/api\/v1\/titulares\/maria\/historial\?.*pagina=2&/, async (ruta) => { pedida(); await retenida; await ruta.fallback() })
  await page.goto('/titular/maria?vista=historial&pagina=99')
  await expect(page).toHaveURL(/\?vista=historial&pagina=2$/)
  await salio
  expect(await lista(page).count()).toBe(0)
  await expect(page.getByText('26–30 de 30 movimientos')).toHaveCount(0)
  soltar()
  await expect(filas(page)).toHaveCount(5)
  await expect(page.getByText('26–30 de 30 movimientos')).toBeVisible()

  await page.goto('/titular/maria?vista=historial&pagina=abc')
  await expect(page).toHaveURL(/\?vista=historial$/)
  await expect(filas(page)).toHaveCount(25)
  await expect(page.getByText('1–25 de 30 movimientos')).toBeVisible()
})

test('administrador: al cambiar el tipo desde el historial, el historial se vuelve a pedir (seguimiento de la 016)', async ({ page }) => {
  const api = new ApiFalsa()
  await api.instalar(page)
  await page.goto('/entrar')
  await page.getByLabel('Usuario').fill('admin.demo')
  await page.getByLabel('Contraseña').fill(CONTRASENA)
  await page.keyboard.press('Enter')
  await expect(page.getByRole('heading', { name: 'Elegir privada' })).toBeVisible()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('navigation', { name: 'Principal' })).toBeVisible()

  await page.goto('/titular/maria?vista=historial')
  await expect(filas(page)).toHaveCount(25)
  const antes = historiales(api).length
  // La API registra el movimiento del cambio; sin invalidar, la caché seguiría mostrando el historial viejo.
  api.historial = [{ ...api.historial[0]!, id: 9999, tipo: 'titular', frase: 'Cambió el tipo de Residente a Personal especial.' }, ...api.historial]
  await page.getByRole('button', { name: 'Más acciones del titular' }).click()
  await page.getByRole('menuitem', { name: 'Cambiar tipo' }).click()
  const dialogo = page.getByRole('dialog')
  await dialogo.getByRole('combobox', { name: 'Tipo nuevo' }).click()
  await page.getByRole('option', { name: 'Personal especial', exact: true }).click()
  await dialogo.getByLabel('Motivo (obligatorio)').fill('Ahora es guardia de la caseta norte.')
  await dialogo.getByRole('button', { name: 'Cambiar tipo' }).click()
  await expect(dialogo).toHaveCount(0)
  await expect.poll(() => historiales(api).length).toBeGreaterThan(antes)
  await expect(filas(page).first()).toContainText('Cambió el tipo de Residente a Personal especial.')
})
