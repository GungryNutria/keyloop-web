import { expect, test, type Page } from '@playwright/test'
import { ApiFalsa, CONTRASENA } from './api-falsa'

// Carga al panel con cientos de cambios: la lista hace scroll dentro de su tarjeta y la página no crece sin límite. API simulada.

// Cientos de TAGs sintéticos (números y titulares ficticios).
const ENTRAN = Array.from({ length: 300 }, (_, i) => ({ tagId: `e${i}`, numero: String(20000000 + i), titular: `Titular Prueba ${i}`, motivo: 'nuevo', reemplazadoPor: null }))
const SALEN = Array.from({ length: 200 }, (_, i) => ({ tagId: `s${i}`, numero: String(30000000 + i), titular: `Titular Muestra ${i}`, motivo: 'SACADO', reemplazadoPor: null }))

async function entrar(page: Page) {
  const api = new ApiFalsa()
  api.entranCarga = ENTRAN
  api.salenCarga = SALEN
  await api.instalar(page)
  await page.goto('/entrar')
  await page.getByLabel('Usuario').fill('super.norte')
  await page.getByLabel('Contraseña').fill(CONTRASENA)
  await page.keyboard.press('Enter')
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
}

test('con cientos de TAGs la lista de cambios hace scroll dentro de la tarjeta y la página cabe en ~1.5 pantallas', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 })
  await entrar(page)
  await page.goto('/carga')
  await expect(page.getByRole('region', { name: 'Entran', exact: true }).getByRole('heading')).toHaveText('Entran (300)')
  // Spec 017 (UX-W2-5): un SACADO de antes de la D-8 sale con la cancelación.
  await expect(page.getByRole('region', { name: 'Salen por cancelación' }).getByRole('heading')).toHaveText('Salen por cancelación (200)')

  // Primero la página (el contenido se desplaza en <main>): sin el arreglo, con 500 cambios mide más de 10 000 px.
  const alto = await page.getByRole('main').evaluate((e) => e.scrollHeight)
  expect(alto).toBeLessThanOrEqual(768 * 1.5)

  const lista = page.getByRole('region', { name: 'Cambios de la carga, desplazable' })
  await expect(lista).toHaveAttribute('tabindex', '0')
  const { scrollHeight, clientHeight } = await lista.evaluate((e) => ({ scrollHeight: e.scrollHeight, clientHeight: e.clientHeight }))
  expect(scrollHeight).toBeGreaterThan(clientHeight)

  // El título de la tarjeta, los totales y Descargar quedan fuera de la lista desplazable.
  await expect(page.getByRole('heading', { name: 'Resumen: primera carga' })).toBeVisible()
  await expect(lista.getByRole('heading', { name: 'Totales' })).toHaveCount(0)
  await expect(lista.getByRole('button', { name: /Descargar/ })).toHaveCount(0)
  await expect(page.getByRole('button', { name: /^Descargar/ }).first()).toBeInViewport()

  // Con el teclado: el foco llega a la lista y Av Pág (PageDown) la desplaza.
  await lista.focus()
  await page.keyboard.press('PageDown')
  await expect.poll(() => lista.evaluate((e) => e.scrollTop)).toBeGreaterThan(0)
})
