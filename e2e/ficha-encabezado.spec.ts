import { expect, test, type Page } from '@playwright/test'
import { ApiFalsa, CONTRASENA, fichaDeMaria } from './api-falsa'

// T-14, REQ-20, AC-18 y AC-UX-4 (spec 003): orden del encabezado de la ficha. Datos ficticios; API simulada.

async function abrir(page: Page, usuario: string, medida: { width: number; height: number }) {
  const api = new ApiFalsa()
  await api.instalar(page)
  await page.setViewportSize({ width: 1366, height: 768 }) // se entra en escritorio; la medida se aplica a la ficha
  await page.goto('/entrar')
  await page.getByLabel('Usuario').fill(usuario)
  await page.getByLabel('Contraseña').fill(CONTRASENA)
  await page.keyboard.press('Enter')
  await expect(page.getByRole('navigation', { name: 'Principal' })).toBeVisible()
  api.titulares.set('maria', fichaDeMaria() as never)
  await page.setViewportSize(medida)
  await page.goto('/titular/maria')
  await expect(page.getByRole('heading', { level: 1, name: 'María Ejemplo' })).toBeVisible()
}

/** Nombres accesibles de los botones del encabezado (la superficie que contiene el h1), en orden de DOM. */
const botonesDelEncabezado = (page: Page) =>
  page.evaluate(() => {
    const caja = document.querySelector('h1')!.parentElement!.parentElement!
    return Array.from(caja.querySelectorAll('button')).map((b) => b.getAttribute('aria-label') ?? b.textContent?.replace(/\s+/g, ' ').trim() ?? '')
  })

for (const medida of [{ width: 1366, height: 768 }, { width: 1024, height: 768 }]) {
  test.describe(`${medida.width} x ${medida.height}`, () => {
    test('super.norte: Editar, Cobrar F2, Más acciones; el DOM, lo visual y la tabulación coinciden', async ({ page }) => {
      await abrir(page, 'super.norte', medida)
      expect(await botonesDelEncabezado(page)).toEqual(['Editar', 'Cobrar F2', 'Más acciones del titular'])
      const x = async (nombre: string | RegExp) => (await page.getByRole('button', { name: nombre }).first().boundingBox())!.x
      const [e, c, m] = [await x('Editar'), await x(/^Cobrar/), await x('Más acciones del titular')]
      expect(e).toBeLessThan(c)
      expect(c).toBeLessThan(m)
      await expect(page.getByRole('button', { name: /^Cobrar/ })).toContainText('F2')
      await page.getByRole('button', { name: 'Editar' }).focus()
      await page.keyboard.press('Tab')
      await expect(page.getByRole('button', { name: /^Cobrar/ })).toBeFocused()
      await page.keyboard.press('Tab')
      await expect(page.getByRole('button', { name: 'Más acciones del titular' })).toBeFocused()
    })

    test('super.norte: Editar, Cobrar F2 y Más acciones miden lo mismo de alto', async ({ page }) => {
      await abrir(page, 'super.norte', medida)
      const carpeta = process.env.CAPTURAS_FIX_COBRAR
      if (carpeta) await page.locator('h1').locator('xpath=../..').screenshot({ path: `${carpeta}/encabezado-${medida.width}.png` })
      const alto = async (nombre: string | RegExp) => (await page.getByRole('button', { name: nombre }).first().boundingBox())!.height
      const [e, c, m] = [await alto('Editar'), await alto(/^Cobrar/), await alto('Más acciones del titular')]
      expect(Math.abs(c - e), `Editar ${e} · Cobrar ${c} · Más acciones ${m}`).toBeLessThan(1)
      expect(Math.abs(m - e), `Editar ${e} · Cobrar ${c} · Más acciones ${m}`).toBeLessThan(1)
    })

    test('caja.norte: sin Editar ni menú, Cobrar es el primero', async ({ page }) => {
      await abrir(page, 'caja.norte', medida)
      expect(await botonesDelEncabezado(page)).toEqual(['Cobrar F2'])
    })
  })
}

test.describe('360 x 740', () => {
  const movil = { width: 360, height: 740 }
  test('super.norte: Cobrar va en la barra fija y Más acciones es el último del encabezado', async ({ page }) => {
    await abrir(page, 'super.norte', movil)
    expect(await botonesDelEncabezado(page)).toEqual(['Editar', 'Más acciones del titular'])
    const cobrar = page.getByRole('button', { name: /^Cobrar/ })
    await expect(cobrar).toBeVisible()
    const y = (await cobrar.boundingBox())!.y
    expect(y).toBeGreaterThan((await page.getByRole('button', { name: 'Más acciones del titular' }).boundingBox())!.y)
    // Objetivos táctiles: 44 px como mínimo en el encabezado y en la barra.
    for (const nombre of ['Editar', 'Más acciones del titular', /^Cobrar/]) {
      expect((await page.getByRole('button', { name: nombre }).first().boundingBox())!.height).toBeGreaterThanOrEqual(44)
    }
    const carpeta = process.env.CAPTURAS_FIX_COBRAR
    if (carpeta) await page.screenshot({ path: `${carpeta}/ficha-360.png` })
  })

  test('caja.norte: Cobrar en la barra fija', async ({ page }) => {
    await abrir(page, 'caja.norte', movil)
    await expect(page.getByRole('button', { name: /^Cobrar/ })).toBeVisible()
  })
})
