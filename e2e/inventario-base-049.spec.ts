import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { ApiFalsa, CONTRASENA } from './api-falsa'
import { asignacion } from './inventario-falso'

// Spec 049 (docs/diseno/049): crear el inventario base. API simulada; personas y números de TAG inventados. Con CAPTURAS_049=<carpeta>
// guarda cada pantalla con el número de su frame.

const ANCHOS = [[1920, 950], [1366, 768], [1180, 820], [360, 740]] as const
const EN = '2026-11-01T18:00:00.000Z'

/** 40 TAGs en uso con huecos de un número entre ellos (39 por rellenar) y, lejos, otra serie de 3. El último es el 10009003. */
function llenar(api: ApiFalsa) {
  api.inventario.exige = true
  for (let i = 0; i < 40; i++) api.inventario.poner(String(10_000_001 + i * 2), { estado: 'en_uso', desde: EN, asignaciones: [asignacion(`p${i}`, i === 0 ? 'María Ejemplo' : `Persona Ficticia ${i}`, '2026-11-01')] })
  for (let i = 1; i <= 3; i++) api.inventario.poner(String(10_009_000 + i), { estado: 'en_uso', desde: EN, asignaciones: [asignacion(`q${i}`, `Persona Prueba ${i}`, '2026-11-01')] })
}
async function entrar(page: Page, usuario: string, preparar: (api: ApiFalsa) => void = llenar) {
  const api = new ApiFalsa()
  api.solicitudesPendientes = 0
  preparar(api)
  await api.instalar(page)
  await page.goto('/entrar')
  await page.getByLabel('Usuario').fill(usuario)
  await page.getByLabel('Contraseña').fill(CONTRASENA)
  await page.getByRole('button', { name: /^Entrar/ }).click()
  if (usuario === 'admin.demo') await page.getByRole('button', { name: 'Entrar a Demo Norte' }).click()
  await expect(page).toHaveURL('/')
  await page.goto('/inventario')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Inventario de TAGs')
  return api
}
async function revisar(page: Page, nombre: string) {
  await expect.poll(() => page.evaluate(() => document.getAnimations().filter((x) => x.playState === 'running').length)).toBe(0)
  const { width, height } = page.viewportSize()!
  const r = await new AxeBuilder({ page }).exclude('button[aria-controls="cajon-principal"]').analyze()
  const graves = r.violations.filter((v) => (v.impact === 'serious' || v.impact === 'critical') && !(v.id === 'scrollable-region-focusable' && v.nodes.every((n) => n.target.join() === 'main')))
  expect(graves.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join()).join(' | ')}`), `${nombre} a ${width}`).toEqual([])
  const desborde = await page.evaluate(() => [document.documentElement, document.querySelector('main')!, ...Array.from(document.querySelectorAll('[role=dialog], .MuiDialogContent-root'))].map((e) => e.scrollWidth - e.clientWidth))
  expect(Math.max(...desborde), `${nombre} a ${width}: desborde`).toBe(0)
  if (width === 360) {
    const chicos = await page.locator('main :is(button, a), [role=dialog] button').evaluateAll((es) => es.filter((e) => e.getClientRects().length > 0 && e.getBoundingClientRect().height < 43.5).map((e) => e.textContent))
    expect(chicos, `${nombre}: táctil`).toEqual([])
  }
  if (!process.env.CAPTURAS_049) return
  // En el celular el diálogo es más alto que la pantalla: se captura completo.
  const alto = await page.evaluate(() => { const c = document.querySelector('.MuiDialogContent-root'); const m = document.querySelector('main')!; return c ? innerHeight + c.scrollHeight - c.clientHeight + (c.scrollHeight > c.clientHeight ? 80 : 0) : Math.min(1100, innerHeight + m.scrollHeight - m.clientHeight) })
  await page.setViewportSize({ width, height: Math.max(height, alto) })
  await page.screenshot({ path: `${process.env.CAPTURAS_049}/${nombre}-${width}.png` })
  await page.setViewportSize({ width, height })
}
const enCadaAncho = async (page: Page, nombre: string) => { for (const [width, height] of ANCHOS) { await page.setViewportSize({ width, height }); await revisar(page, nombre) } await page.setViewportSize({ width: 1366, height: 768 }) }
const abrir = async (page: Page) => { await page.getByRole('button', { name: 'Crear inventario base' }).click(); return page.getByRole('dialog', { name: 'Crear inventario base de Demo Norte' }) }

test('01, 02, 06 a 08 · crear, ver qué se generó y deshacerlo', async ({ page }) => {
  test.slow()
  const api = await entrar(page, 'admin.demo')
  await expect(page.getByRole('button', { name: 'Crear inventario base' })).toBeVisible()
  await enCadaAncho(page, '01-boton')
  const d = await abrir(page)
  await expect(d.getByRole('heading', { name: /^Crear inventario base/ })).toBeFocused()
  await expect(d.getByLabel('Desde qué número (8 dígitos)')).toHaveValue('10009004')
  await expect(d.getByRole('button', { name: 'Crear 2,039 TAGs' })).toBeEnabled()
  await expect(d).toContainText('Del 10009004 al 10011003.')
  await enCadaAncho(page, '02-vista-previa')
  // Esc no guarda y el foco regresa al botón.
  await page.keyboard.press('Escape')
  await expect(page.getByRole('button', { name: 'Crear inventario base' })).toBeFocused()
  expect(api.inventario.bases).toEqual([])

  await abrir(page)
  await d.getByLabel('Cuántos generar').fill('20')
  await expect(d.getByText('Revisando…')).toBeVisible()
  await d.getByRole('button', { name: 'Crear 59 TAGs' }).dblclick()
  const franja = page.getByRole('status').filter({ hasText: '59 TAGs quedaron Libres' })
  await expect(franja).toBeFocused()
  await expect(franja).toContainText('39 que faltaban y 20 del 10009004 al 10009023.')
  expect(api.inventario.bases.map((x) => x.cuerpo)).toEqual([{ siguientes: 20, desde: '10009004', nuevosEsperados: 59 }])
  await expect(page.getByRole('group', { name: 'Filtrar por estado' }).getByRole('button', { name: /^Todos/ })).toContainText('102')
  await expect(page.getByRole('row').filter({ hasText: '10000002' })).toContainText('LibreGenerado')
  await enCadaAncho(page, '06-resultado')

  await page.getByRole('link', { name: '10000002' }).click()
  await expect(page.getByRole('main')).toContainText(/Se puede vender\. Se generó con el inventario base el \d+ \w+ \d{4}: antes de venderlo, confirma que lo tienes\./)
  await enCadaAncho(page, '08-tag-generado')

  // Un paquete que se encima toma los generados: deshacer la base ya no los quita.
  await page.goto('/inventario/agregar')
  await page.getByLabel('Primer número (8 dígitos)').fill('10009014')
  await page.getByLabel('Cuántos TAGs').fill('20')
  await page.getByRole('button', { name: 'Revisar' }).click()
  await expect(page.getByRole('main')).toContainText('10 ya estaban generados. Siguen Libres y pasan a este bloque.')
  await enCadaAncho(page, '09-paquete-encimado')
  await page.getByRole('button', { name: 'Agregar 20 TAGs' }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Se agregaron 20 TAGs' })).toContainText('10 ya estaban generados.')
  await expect(page.getByLabel('Primer número (8 dígitos)')).toHaveValue('10009034')

  Object.assign(api.inventario.tags.get('10000004')!, { estado: 'bloqueado', motivo: 'perdido' })
  await page.reload()
  await page.getByRole('button', { name: /^Deshacer el inventario base del/ }).click()
  const x = page.getByRole('dialog', { name: 'Deshacer el inventario base' })
  await expect(x).toContainText('Se quitan 48 TAGs libres. Ya no se podrán vender.')
  await expect(x).toContainText('1 se queda en el inventario: ya se entregó o está bloqueado.')
  await expect(x).toContainText('10 también se quedan: ya son de un paquete que se agregó después.')
  await expect(x.getByRole('button', { name: 'Volver' })).toBeFocused()
  await enCadaAncho(page, '07-deshacer')
  await x.getByRole('button', { name: 'Deshacer inventario base' }).click()
  await expect(page.getByText('Se quitaron 48 TAGs.')).toBeVisible()
  expect(api.inventario.tags.has('10009014')).toBe(true)
  expect(api.inventario.tags.has('10000002')).toBe(false)
})

test('03 · sin TAGs: pide el número, crea y deshace desde el resultado', async ({ page }) => {
  test.slow()
  const api = await entrar(page, 'admin.demo', (a) => { a.inventario.exige = true })
  await expect(page.getByText('Todavía no hay TAGs registrados')).toBeVisible()
  await enCadaAncho(page, '03-vacio')
  const d = await abrir(page)
  await expect(d).toContainText('Sin TAGs no hay huecos que rellenar.')
  await enCadaAncho(page, '03-sin-tags')
  await d.getByRole('button', { name: 'Crear inventario base' }).click()
  await expect(d.getByRole('alert')).toHaveText('Escribe el primer número.')
  await expect(d.getByLabel('Desde qué número (8 dígitos)')).toBeFocused()
  await page.keyboard.type('2000 0001')
  await d.getByLabel('Cuántos generar').fill('1')
  await d.getByRole('button', { name: 'Crear 1 TAG', exact: true }).click()
  const franja = page.getByRole('status').filter({ hasText: '1 TAG quedó Libre' })
  await expect(franja).toBeFocused()
  await expect(franja).toContainText('Del 20000001 al 20000001.')
  await franja.getByRole('button', { name: 'Deshacer' }).click()
  await page.getByRole('button', { name: 'Deshacer inventario base' }).click()
  await expect(page.getByText('Todavía no hay TAGs registrados')).toBeVisible()
  await expect(franja).toHaveCount(0)
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused()
  expect(api.inventario.tags.size).toBe(0)
})

test('04 y 05 · sin huecos, y repetirlo no agrega nada; los de otra privada se saltan', async ({ page }) => {
  test.slow()
  const api = await entrar(page, 'admin.demo', (a) => { a.inventario.exige = true; for (let i = 1; i <= 5; i++) a.inventario.poner(String(10_000_000 + i)); a.inventario.deOtraPrivada = new Set(['10000006', '10000007']) })
  let d = await abrir(page)
  await expect(d).toContainText('No hay huecos que rellenar.')
  await expect(d).toContainText('Se podrán vender. 2 ya están en otra privada y no se crean.')
  await enCadaAncho(page, '04-sin-huecos')
  await d.getByRole('button', { name: 'Crear 1,998 TAGs' }).click()
  await expect(page.getByRole('status').filter({ hasText: '1,998 TAGs quedaron Libres' })).toBeVisible()
  api.inventario.deOtraPrivada.clear()
  api.inventario.poner('10000006').poner('10000007')
  await page.reload()
  d = await abrir(page)
  await d.getByLabel('Desde qué número (8 dígitos)').fill('10000006')
  await expect(d).toContainText('Esos números ya están en el inventario.')
  await expect(d).toContainText('No hay números nuevos.')
  await expect(d.getByRole('button', { name: 'Crear inventario base' })).toBeDisabled()
  await enCadaAncho(page, '05-ya-creado')
  // Para generar más se cambia la cantidad.
  await d.getByLabel('Cuántos generar').fill('2010')
  await expect(d).toContainText('Del 10000006 al 10002015. 2,000 ya estaban y no cambian.')
  await expect(d.getByRole('button', { name: 'Crear 10 TAGs' })).toBeEnabled()
})

test('si se corta la conexión, reintentar no crea dos veces', async ({ page }) => {
  const api = await entrar(page, 'admin.demo')
  const d = await abrir(page)
  api.inventario.pierdeBase = true
  await d.getByRole('button', { name: 'Crear 2,039 TAGs' }).click()
  await expect(d.getByRole('alert')).toContainText('No se creará dos veces.')
  await enCadaAncho(page, '10-sin-conexion')
  await d.getByRole('button', { name: 'Reintentar' }).click()
  await expect(page.getByRole('status').filter({ hasText: '2,039 TAGs quedaron Libres' })).toBeVisible()
  expect(api.inventario.bases).toHaveLength(2)
  expect(api.inventario.bases[1]).toEqual(api.inventario.bases[0])
  expect(api.inventario.bloques).toHaveLength(1)
  expect(api.inventario.tags.size).toBe(43 + 2039)
})

test('si el inventario cambia mientras se ve, avisa y vuelve a revisar', async ({ page }) => {
  const api = await entrar(page, 'admin.demo')
  const d = await abrir(page)
  await expect(d.getByRole('button', { name: 'Crear 2,039 TAGs' })).toBeEnabled()
  api.inventario.poner('10000002')
  await d.getByRole('button', { name: 'Crear 2,039 TAGs' }).click()
  await expect(d.getByRole('alert')).toHaveText('El inventario cambió. Revisa de nuevo.')
  await expect(d.getByRole('button', { name: 'Crear 2,038 TAGs' })).toBeEnabled()
  expect(api.inventario.bloques).toEqual([])
  await enCadaAncho(page, '11-cambio')
})

test('el supervisor no lo ve, ni deshace uno', async ({ page }) => {
  const api = await entrar(page, 'super.norte', (a) => {
    llenar(a)
    a.inventario.atender('POST', new URL('http://x/api/v1/inventario/base'), () => ({ siguientes: 5, nuevosEsperados: 44 }), 'k', 'admin.demo', EN, true)
  })
  expect(api.inventario.bloques).toHaveLength(1)
  await expect(page.getByRole('link', { name: 'Agregar TAGs' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Crear inventario base' })).toHaveCount(0)
  await page.getByRole('link', { name: 'Agregar TAGs' }).click()
  await expect(page.getByText('Inventario base', { exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: /^Deshacer/ })).toHaveCount(0)
})
