import { expect, test, type Page } from '@playwright/test'
import { ApiFalsa, CONTRASENA } from './api-falsa'

// AC-8 (spec 003, I-3): el riel muestra el logo propio de la privada activa y, si no tiene, el de InnovAccess.

const riel = (page: Page) => page.getByRole('navigation', { name: 'Principal' })
// El logo del pie del riel, dentro de su placa blanca.
const logoDelRiel = (page: Page) => riel(page).locator('img').last()

async function medidas(page: Page) {
  return logoDelRiel(page).evaluate((i: HTMLImageElement) => {
    const r = i.getBoundingClientRect()
    const placa = getComputedStyle(i.parentElement!)
    return { alt: i.alt, alto: Math.round(r.height), ancho: r.width, natural: i.naturalWidth / i.naturalHeight, fondo: placa.backgroundColor, relleno: placa.padding }
  })
}

async function cambiarA(page: Page, privada: string) {
  await page.keyboard.press('Alt+KeyP')
  await page.getByRole('menuitem', { name: new RegExp(privada) }).click()
  await expect(page.getByText(`Ahora trabajas en ${privada}`)).toBeVisible()
}

test('AC-8: el riel usa el logo de la privada activa, sin deformarlo, y vuelve al de InnovAccess', async ({ page }) => {
  const api = new ApiFalsa()
  await api.instalar(page)
  await page.goto('/entrar')
  await page.getByLabel('Usuario').fill('admin.demo')
  await page.getByLabel('Contraseña').fill(CONTRASENA)
  await page.keyboard.press('Enter')
  await expect(page.getByRole('heading', { name: 'Elegir privada' })).toBeVisible()
  await page.keyboard.press('Enter') // Demo Norte

  // Demo Norte no tiene logo: InnovAccess en su placa blanca, a 32 px.
  await expect(logoDelRiel(page)).toHaveAttribute('alt', 'InnovAccess')
  const norte = await medidas(page)
  expect(norte).toMatchObject({ alto: 32, fondo: 'rgb(255, 255, 255)', relleno: '6px 8px' })

  // Demo Sur sube un logo de 2:1: el riel lo muestra sin deformarlo, a 32 px y con la misma placa.
  await cambiarA(page, 'Demo Sur')
  await page.goto('/configuracion/logo')
  const [selector] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: 'Subir logo propio' }).click()])
  await selector.setFiles({ name: 'sur.png', mimeType: 'image/png', buffer: Buffer.from('png') })
  await expect(logoDelRiel(page)).toHaveAttribute('alt', 'Demo Sur')
  await expect.poll(() => logoDelRiel(page).evaluate((i: HTMLImageElement) => i.naturalWidth)).toBeGreaterThan(0)
  const sur = await medidas(page)
  expect(sur).toMatchObject({ alto: 32, fondo: 'rgb(255, 255, 255)', relleno: '6px 8px' })
  expect(sur.ancho / sur.alto).toBeCloseTo(sur.natural, 1)
  expect(sur.natural).toBeCloseTo(2, 1)

  // De Demo Sur a Demo Norte: vuelve InnovAccess sin recargar.
  await cambiarA(page, 'Demo Norte')
  await expect(logoDelRiel(page)).toHaveAttribute('alt', 'InnovAccess')
  expect((await medidas(page)).alto).toBe(32)

  // Y de vuelta a Demo Sur trae el suyo; al quitarlo, vuelve InnovAccess.
  await cambiarA(page, 'Demo Sur')
  await expect(logoDelRiel(page)).toHaveAttribute('alt', 'Demo Sur')
  await page.goto('/configuracion/logo')
  await expect(logoDelRiel(page)).toHaveAttribute('alt', 'Demo Sur')
  await page.getByRole('button', { name: 'Quitar el de la privada' }).click()
  await page.getByRole('button', { name: 'Quitar', exact: true }).click()
  await expect(logoDelRiel(page)).toHaveAttribute('alt', 'InnovAccess')
  expect((await medidas(page)).alto).toBe(32)
})
