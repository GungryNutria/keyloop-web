import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { ApiFalsa, CONTRASENA } from './api-falsa'

// E2E del cambio de contraseña propio (DT-2) contra la API simulada (misma lógica que PUT /sesion/contrasena).

const NUEVA = 'otra-clave-larga-1'

async function entrar(page: Page) {
  const api = new ApiFalsa()
  await api.instalar(page)
  await page.goto('/entrar')
  await page.getByLabel('Usuario').fill('caja.norte')
  await page.getByLabel('Contraseña').fill(CONTRASENA)
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL('/')
  return api
}

const dialogo = (page: Page) => page.getByRole('dialog', { name: 'Cambiar contraseña' })

async function abrir(page: Page) {
  await page.getByRole('button', { name: 'Cambiar contraseña' }).click()
  await expect(dialogo(page)).toBeVisible()
}

async function llenar(page: Page, actual: string, nueva: string, confirmar: string) {
  await dialogo(page).getByLabel('Contraseña actual', { exact: true }).fill(actual)
  await dialogo(page).getByLabel('Contraseña nueva', { exact: true }).fill(nueva)
  await dialogo(page).getByLabel('Confirmar contraseña nueva', { exact: true }).fill(confirmar)
}

test('abre desde el riel, con el foco en la contraseña actual y axe limpio', async ({ page }) => {
  await entrar(page)
  await abrir(page)
  await expect(dialogo(page).getByLabel('Contraseña actual', { exact: true })).toBeFocused()
  await page.getByRole('button', { name: 'Mostrar contraseña nueva' }).click()
  await expect(dialogo(page).getByLabel('Contraseña nueva', { exact: true })).toHaveAttribute('type', 'text')
  const r = await new AxeBuilder({ page }).analyze()
  expect(r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'), JSON.stringify(r.violations.map((v) => v.id))).toEqual([])
  await page.keyboard.press('Escape')
  await expect(dialogo(page)).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Cambiar contraseña' })).toBeFocused()
})

test('valida 12 caracteres y que coincidan, sin llamar a la API', async ({ page }) => {
  const api = await entrar(page)
  await abrir(page)
  await llenar(page, CONTRASENA, 'corta', 'otra')
  await dialogo(page).getByRole('button', { name: 'Guardar contraseña' }).click()
  await expect(dialogo(page).getByText('Usa 12 caracteres o más.')).toBeVisible()
  await expect(dialogo(page).getByText('Las contraseñas no coinciden.')).toBeVisible()
  expect(api.cambiosContrasena).toEqual([])
})

test('éxito: cierra el diálogo, avisa y la nueva contraseña sirve para entrar', async ({ page }) => {
  const api = await entrar(page)
  await abrir(page)
  await llenar(page, CONTRASENA, NUEVA, NUEVA)
  await page.keyboard.press('Enter')
  await expect(dialogo(page)).toHaveCount(0)
  await expect(page.getByRole('status').filter({ hasText: 'Contraseña cambiada. Se cerraron 1 sesión más.' })).toBeVisible()
  expect(api.cambiosContrasena).toHaveLength(1)
  expect(api.cambiosContrasena[0]).toMatchObject({ actual: CONTRASENA, nueva: NUEVA })
  // La escritura sale del mismo origen que la página (el navegador manda Origin).
  expect(api.cambiosContrasena[0]!.origin).toBe(new URL(page.url()).origin)
  expect(api.contrasena).toBe(NUEVA)
})

test('422: la actual es incorrecta; el error queda en ese campo y el diálogo abierto', async ({ page }) => {
  await entrar(page)
  await abrir(page)
  await llenar(page, 'no-es-esa-clave', NUEVA, NUEVA)
  await page.keyboard.press('Enter')
  await expect(dialogo(page).getByRole('alert')).toHaveText('La contraseña actual no es correcta.')
  await expect(dialogo(page).getByLabel('Contraseña actual', { exact: true })).toBeFocused()
})

test('429 tras 5 fallos: mensaje de espera', async ({ page }) => {
  await entrar(page)
  await abrir(page)
  await llenar(page, 'no-es-esa-clave', NUEVA, NUEVA)
  for (let i = 0; i < 5; i++) {
    await dialogo(page).getByRole('button', { name: 'Guardar contraseña' }).click()
    await expect(dialogo(page).getByRole('alert')).toHaveText('La contraseña actual no es correcta.')
  }
  await dialogo(page).getByRole('button', { name: 'Guardar contraseña' }).click()
  await expect(dialogo(page).getByRole('alert')).toContainText('Demasiados intentos fallidos. Espera 15 minutos')
})
