import { expect, test, type Page } from '@playwright/test'
import { ApiFalsa, CONTRASENA } from './api-falsa'
import { AvisosFalsos } from './avisos-056'
import { PreRegistrosFalsos } from './pre-registros-falsos'

// Spec 056 (E4) con la 051: la ventana de avisos en el alta de 6 pasos y en el pre-registro, y su sondeo sin renovar la sesión (SCRUM-73).

async function entrar(page: Page) {
  const api = new ApiFalsa()
  await api.instalar(page)
  const pre = new PreRegistrosFalsos()
  await pre.instalar(page)
  const f = new AvisosFalsos(api)
  await f.instalar(page)
  await page.goto('/entrar')
  await page.getByLabel('Usuario').fill('caja.norte')
  await page.getByLabel('Contraseña').fill(CONTRASENA)
  await page.getByRole('button', { name: /^Entrar/ }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Caja' })).toBeVisible()
  return { f, pre }
}
const aviso = (page: Page) => page.getByRole('region', { name: 'Aviso al equipo', exact: true })
const boton = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
/** Los controles que quedan debajo del aviso. */
const debajo = (page: Page) => aviso(page).evaluate((e) => {
  const c = e.getBoundingClientRect()
  return Array.from(document.querySelectorAll('main :is(button, input, a, [role=combobox], [role=img])')).filter((x) => { const r = x.getBoundingClientRect(); return r.width && r.left < c.right && c.left < r.right && r.top < c.bottom && c.top < r.bottom }).map((x) => x.textContent || x.getAttribute('aria-label') || x.id)
})

test('el pre-registro pregunta cómo va con X-Sondeo; al abrirlo, no', async ({ page }) => {
  test.slow()
  const { pre } = await entrar(page)
  const pedidas: boolean[] = []
  page.on('request', (r) => { if (r.method() === 'GET' && /\/pre-registros\/0{8}-/.test(r.url())) pedidas.push(r.headers()['x-sondeo'] === '1') })
  await page.getByRole('button', { name: /^Dar de alta/ }).click()
  await boton(page, 'Por el residente').click()
  await page.getByLabel('Unidad (obligatoria)').fill('uno')
  await page.getByRole('option', { name: /UNO-A-102/ }).click()
  await boton(page, 'Crear QR').click()
  await expect(page.getByText('Todavía no lo abre.')).toBeVisible()
  await expect.poll(() => pedidas.length, { timeout: 20_000 }).toBeGreaterThanOrEqual(3)
  expect(pedidas[0]).toBe(false)
  expect(pedidas.slice(1).every(Boolean)).toBe(true)
  ;[...pre.pres.values()][0]!.abierto = true
  await expect(page.getByText('Ya lo abrió en su celular. Falta que termine.')).toBeVisible({ timeout: 10_000 })
})

for (const [width, height] of [[1366, 768], [768, 1024], [360, 740]] as const) {
  test(`a ${width}: en el alta y en el QR el aviso no mueve el foco, no pierde lo capturado y no tapa «Siguiente» ni el QR`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    const { f } = await entrar(page)
    await page.getByRole('button', { name: /^Dar de alta/ }).click()
    await expect(page.getByText(/^Paso 1 de 6/)).toBeVisible()
    const nombre = page.getByLabel('Nombre', { exact: true })
    await nombre.fill('Rosa')
    f.publicar('Hoy cerramos a las 18:00', 'Haz el corte antes de las 18:30.', { fin: '2099-01-01T00:00:00.000Z' })
    f.ahora = () => Date.parse('2026-12-29T23:59:00.000Z')
    await page.evaluate(() => { window.dispatchEvent(new Event('visibilitychange')) })
    await expect(aviso(page)).toBeVisible()
    await expect(nombre).toBeFocused()
    await page.keyboard.type(' Ejemplo')
    await expect(nombre).toHaveValue('Rosa Ejemplo')
    expect((await debajo(page)).filter((x) => /Siguiente|Atrás/.test(x))).toEqual([])
    if (process.env.CAPTURAS_056) await page.screenshot({ path: `${process.env.CAPTURAS_056}/20-aviso-en-el-alta-${width}.png` })
    await boton(page, 'Por el residente').click()
    await page.getByLabel('Unidad (obligatoria)').fill('uno')
    await page.getByRole('option', { name: /UNO-A-102/ }).click()
    await boton(page, 'Crear QR').click()
    await expect(page.getByRole('img', { name: /^QR/ })).toBeVisible()
    if (process.env.CAPTURAS_056) await page.screenshot({ path: `${process.env.CAPTURAS_056}/21-aviso-en-el-qr-${width}.png` })
    expect(await debajo(page)).toEqual([])
  })
}
