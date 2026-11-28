import { expect, test, type Page } from '@playwright/test'
import { ApiFalsa, CONTRASENA } from './api-falsa'

// DT-4: la web usa los campos nuevos de la API (autorizable, porOrganizacion, anuladoPor y anuladoAutorizoPor).

async function entrarComo(page: Page, usuario: string) {
  await page.goto('/')
  await page.getByLabel('Usuario').fill(usuario)
  await page.getByLabel('Contraseña').fill(CONTRASENA)
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL('/')
}

test('AC-UX-37: la API dice si la solicitud se puede autorizar; la web no lo calcula', async ({ page }) => {
  const api = new ApiFalsa()
  await api.instalar(page)
  await entrarComo(page, 'super.norte')
  await expect(page.getByRole('navigation', { name: 'Principal' })).toContainText('1 por autorizar')
  await page.goto('/solicitudes')
  await expect(page.getByRole('button', { name: /^Aprobar/ })).toBeVisible()

  // Misma solicitud, pero la API dice que este usuario no la puede autorizar.
  api.autorizable = false
  await page.goto('/solicitudes')
  await expect(page.getByText('Lo autoriza el administrador').first()).toBeVisible()
  await expect(page.getByRole('button', { name: /^Aprobar/ })).toHaveCount(0)
  await expect(page.getByRole('navigation', { name: 'Principal' })).not.toContainText('por autorizar')
})

test('AC-UX-59: la vista previa de la carga muestra los totales por organización', async ({ page }) => {
  const api = new ApiFalsa()
  await api.instalar(page)
  await entrarComo(page, 'super.norte')
  await page.goto('/carga')
  const lista = page.getByRole('list', { name: 'Totales por organización' })
  await expect(lista).toContainText('Residentes Norte · 2 filas · 3 TAGs')
  await expect(lista).toContainText('Proveedores Norte · 1 fila · 2 TAGs')
})

test('AC-UX-19: el ticket anulado dice quién lo pidió y quién lo autorizó', async ({ page }) => {
  const api = new ApiFalsa()
  api.t0Anulado = true
  await api.instalar(page)
  await entrarComo(page, 'super.norte')
  await page.goto('/ticket/t0')
  const nota = page.getByRole('note').filter({ hasText: 'ANULADO' })
  await expect(nota).toContainText('Solicitó caja.norte')
  await expect(nota).toContainText('autorizó super.norte')
  await expect(nota).toContainText('Motivo: Cobro duplicado')
})
