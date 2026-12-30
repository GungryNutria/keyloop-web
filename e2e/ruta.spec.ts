import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { ApiFalsa, CONTRASENA } from './api-falsa'
import { quieto } from './quieto'

// T-16 (spec 003, FX-1 y UX-D10): ruta y título en todas las pantallas (AC-20, AC-UX-1, AC-UX-2).

async function entrarComo(page: Page, usuario: string) {
  const api = new ApiFalsa()
  await api.instalar(page)
  await page.goto('/entrar')
  await page.getByLabel('Usuario').fill(usuario)
  await page.getByLabel('Contraseña').fill(CONTRASENA)
  await page.keyboard.press('Enter')
  if (usuario === 'admin.demo') {
    await expect(page.getByRole('heading', { name: 'Elegir privada' })).toBeVisible()
    await page.keyboard.press('Enter')
  }
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  return api
}

const riel = (page: Page) => page.getByRole('navigation', { name: 'Principal' })
const ruta = (page: Page) => page.getByRole('navigation', { name: 'Ruta' })
const titulo = (page: Page) => page.getByRole('heading', { level: 1 })

const PANTALLAS: [string, string, string, string][] = [
  // [usuario, url, h1, ruta]
  ['caja.norte', '/titular/maria', 'María Ejemplo · Residente', 'Caja / María Ejemplo'],
  ['caja.norte', '/unidad/u101', 'UNO-A-101', 'Caja / UNO-A-101'],
  ['caja.norte', '/titular/maria/cobrar', 'Cobro', 'Caja / María Ejemplo / Cobro'],
  ['caja.norte', '/alta', 'Alta de titular', 'Caja / Alta de titular'],
  ['caja.norte', '/solicitudes', 'Solicitudes', 'Solicitudes'],
  ['caja.norte', '/corte', 'Corte de caja', 'Corte de caja'],
  ['super.norte', '/carga', 'Carga al panel', 'Carga al panel'],
  ['super.norte', '/inventario/agregar', 'Agregar TAGs', 'Inventario / Agregar TAGs'],
  ['caja.norte', '/reportes', 'Tickets de Demo Norte', 'Reportes / Tickets'],
  ['super.norte', '/reportes/dia', 'Reporte de cierre · sáb 5 dic 2026', 'Reportes / Día'],
  ['admin.demo', '/configuracion/precios', 'Configuración · Precios', 'Configuración / Precios'],
  ['admin.demo', '/configuracion/usuarios', 'Configuración · Usuarios', 'Configuración / Usuarios'],
]

test.describe('AC-20 y AC-UX-1: cada pantalla tiene su título y su ruta', () => {
  for (const [usuario, url, h1, texto] of PANTALLAS) {
    test(`${url}: «${h1}» con la ruta «${texto}»`, async ({ page }) => {
      await entrarComo(page, usuario)
      await page.goto(url)
      await expect(titulo(page)).toHaveText(h1)
      await expect(titulo(page)).toHaveCount(1)
      await expect(ruta(page)).toHaveText(texto)
      const ultimo = ruta(page).locator('[aria-current="page"]')
      await expect(ultimo).toHaveCount(1)
      await expect(ultimo).toHaveText(texto.split(' / ').at(-1)!)
      await expect(ultimo).not.toHaveAttribute('href', /.*/)
      // En Reportes, «Reportes» no es enlace: llevaría a la primera pestaña, que ya está a la vista.
      await expect(ruta(page).getByRole('link')).toHaveCount(url.startsWith('/reportes') ? 0 : texto.split(' / ').length - 1)
      await quieto(page)
      const graves = (await new AxeBuilder({ page }).analyze()).violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')
      expect(graves, JSON.stringify(graves.map((v) => v.id))).toEqual([])
    })
  }

  test('Caja no lleva ruta y la búsqueda sigue con el foco; volver por la ruta también la enfoca', async ({ page }) => {
    await entrarComo(page, 'caja.norte')
    await expect(titulo(page)).toHaveText('Caja')
    await expect(ruta(page)).toHaveCount(0)
    await expect(page.getByLabel('Buscar', { exact: true })).toBeFocused()
    await page.goto('/titular/maria')
    await ruta(page).getByRole('link', { name: 'Caja' }).click()
    await expect(page).toHaveURL('/')
    await expect(page.getByLabel('Buscar', { exact: true })).toBeFocused()
  })

  test('desde el cobro, el nombre del titular en la ruta regresa a su ficha', async ({ page }) => {
    await entrarComo(page, 'caja.norte')
    await page.goto('/titular/maria/cobrar')
    await ruta(page).getByRole('link', { name: 'María Ejemplo' }).click()
    await expect(page).toHaveURL(/\/titular\/maria$/)
    await expect(titulo(page)).toHaveText('María Ejemplo · Residente')
  })

  test('el alta dice el paso en una línea bajo el título', async ({ page }) => {
    await entrarComo(page, 'caja.norte')
    await page.goto('/alta')
    await expect(page.getByRole('status').filter({ hasText: 'Paso 1 de 4 · Titular' })).toBeVisible()
  })
})

test.describe('Cobro del alta, agregar TAG y confirmación', () => {
  test('el cobro del alta vuelve por la ruta al Resumen del alta con lo capturado', async ({ page }) => {
    await entrarComo(page, 'caja.norte')
    await page.goto('/alta')
    await page.getByLabel('Nombre', { exact: true }).fill('Rosa Pendiente')
    await page.getByLabel('Teléfono (WhatsApp)', { exact: true }).fill('8711234567')
    await page.getByRole('combobox', { name: 'Tipo de residente' }).click()
    await page.getByRole('option', { name: 'Propietario' }).click()
    await page.getByLabel('Unidad (obligatoria)').fill('uno')
    await page.getByRole('option', { name: /UNO-A-102/ }).click()
    await page.keyboard.press('Enter')
    await page.getByRole('button', { name: /^Siguiente/ }).click()
    await page.getByRole('button', { name: 'Agregar TAG' }).click()
    await page.getByLabel(/Número de TAG|TAG 1/).first().fill('12345678')
    await page.getByRole('button', { name: /^Siguiente/ }).click()
    await page.getByRole('button', { name: /^Cobrar el alta/ }).click()
    await expect(titulo(page)).toHaveText('Alta y cobro de Rosa Pendiente')
    await expect(ruta(page)).toHaveText('Caja / Alta de titular / Cobro')
    await ruta(page).getByRole('link', { name: 'Alta de titular' }).click()
    await expect(page).toHaveURL(/\/alta$/)
    await expect(page.getByRole('status').filter({ hasText: 'Paso 4 de 4 · Resumen' })).toBeVisible()
    await expect(page.getByRole('main')).toContainText('Rosa Pendiente')
    await expect(page.getByRole('main')).toContainText('12345678')
  })

  test('el cobro de Agregar TAG usa la ruta de un cobro normal, con el titular enlazado', async ({ page }) => {
    await entrarComo(page, 'caja.norte')
    await page.goto('/titular/maria/agregar-tag')
    await page.getByLabel(/Número de TAG 1/).fill('12345678')
    await page.keyboard.press('Enter')
    await expect(page).toHaveURL(/\/titular\/maria\/cobrar$/)
    await expect(titulo(page)).toHaveText('Venta de TAG nuevo')
    await expect(ruta(page)).toHaveText('Caja / María Ejemplo / Venta de TAG nuevo')
    await ruta(page).getByRole('link', { name: 'María Ejemplo' }).click()
    await expect(page).toHaveURL(/\/titular\/maria$/)
  })

  test('la confirmación lleva Caja / titular / Ticket n, sin tomar el foco; el h1 sigue siendo Folio n', async ({ page }) => {
    await entrarComo(page, 'caja.norte')
    await page.goto('/ticket/t1')
    await expect(titulo(page)).toHaveText('Folio 101')
    await expect(ruta(page)).toHaveText('Caja / María Ejemplo / Ticket 101')
    await expect(ruta(page).locator('[aria-current="page"]')).toHaveText('Ticket 101')
    await expect(ruta(page).getByRole('link')).toHaveCount(2)
    await expect(ruta(page).locator(':focus')).toHaveCount(0)
    await ruta(page).getByRole('link', { name: 'María Ejemplo' }).click()
    await expect(page).toHaveURL(/\/titular\/maria$/)
  })

  test('en el alta, a 1366, la ruta y el título van primero y los pasos después', async ({ page }) => {
    await entrarComo(page, 'caja.norte')
    await page.goto('/alta')
    const y = async (l: ReturnType<Page['locator']>) => (await l.boundingBox())!.y
    const pasos = page.getByRole('list', { name: 'Pasos del alta' })
    await expect(pasos).toBeVisible()
    expect(await y(ruta(page))).toBeLessThan(await y(titulo(page)))
    expect(await y(titulo(page))).toBeLessThan(await y(pasos))
  })
})

test.describe('Riel: Caja sigue activa dentro de la ficha, la unidad, el cobro y el alta (UX-D10)', () => {
  for (const url of ['/', '/titular/maria', '/unidad/u101', '/titular/maria/cobrar', '/alta']) {
    test(url, async ({ page }) => {
      await entrarComo(page, 'caja.norte')
      await page.goto(url)
      await expect(titulo(page)).toBeVisible()
      await expect(riel(page).getByRole('link', { name: /^Caja/ })).toHaveAttribute('aria-current', url === '/' ? 'page' : 'true')
      await expect(riel(page).locator('[aria-current]')).toHaveCount(1)
    })
  }
  test('otra sección sí desactiva Caja', async ({ page }) => {
    await entrarComo(page, 'caja.norte')
    await page.goto('/solicitudes')
    await expect(riel(page).getByRole('link', { name: /^Solicitudes/ })).toHaveAttribute('aria-current', 'page')
    await expect(riel(page).getByRole('link', { name: /^Caja/ })).not.toHaveAttribute('aria-current', /.*/)
  })
})

test('AC-UX-2: el título del cobro sigue a lo que lleva el ticket sin mover los controles de las otras tarjetas', async ({ page }) => {
  await entrarComo(page, 'caja.norte')
  await page.goto('/titular/maria/cobrar')
  await expect(titulo(page)).toHaveText('Cobro')
  const mas = page.getByRole('group', { name: 'TAG 10000001' }).getByRole('button', { name: 'Un mes más para 10000001' })
  const antes = (await mas.boundingBox())!
  const tarjeta = page.getByRole('group', { name: 'TAG 10000002' })

  await tarjeta.getByRole('button', { name: 'Reponer' }).click()
  await expect(titulo(page)).toHaveText('Reposición de TAG')
  await expect(ruta(page)).toHaveText('Caja / María Ejemplo / Reposición de TAG')
  await page.getByRole('button', { name: 'Agregar TAG nuevo' }).click()
  await expect(titulo(page)).toHaveText('Reposición y TAG nuevo')
  await tarjeta.getByRole('button', { name: 'No reponer' }).click()
  await expect(titulo(page)).toHaveText('Venta de TAG nuevo')
  await page.getByRole('button', { name: /^Quitar el TAG nuevo/ }).click()
  await expect(titulo(page)).toHaveText('Cobro')
  expect(await mas.boundingBox()).toEqual(antes)
})

test.describe('Móvil (390 x 844): la ruta es un enlace «‹ pantalla anterior» de 44 px', () => {
  test.use({ viewport: { width: 390, height: 844 } })
  for (const [url, anterior, destino] of [['/titular/maria', 'Caja', '/'], ['/titular/maria/cobrar', 'María Ejemplo', '/titular/maria']] as const) {
    test(url, async ({ page }) => {
      await entrarComo(page, 'caja.norte')
      await page.goto(url)
      const enlace = ruta(page).getByRole('link')
      await expect(enlace).toHaveCount(1)
      await expect(enlace).toHaveText(`‹ ${anterior}`)
      const caja = (await enlace.boundingBox())!
      expect(caja.height).toBeGreaterThanOrEqual(44)
      expect(caja.width).toBeGreaterThanOrEqual(44)
      await enlace.click()
      await expect(page).toHaveURL(destino)
    })
  }
  test('una sección de primer nivel no tiene pantalla anterior', async ({ page }) => {
    await entrarComo(page, 'caja.norte')
    await page.goto('/solicitudes')
    await expect(titulo(page)).toHaveText('Solicitudes')
    await expect(ruta(page)).toHaveCount(0)
  })
})
