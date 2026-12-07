import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { ApiFalsa, CONTRASENA } from './api-falsa'

// T-13 (spec 003): sin plataforma ni operador (AC-1) y alta de privada por el administrador (AC-2).

async function entrarComo(page: Page, usuario: string) {
  const api = new ApiFalsa()
  await api.instalar(page)
  await page.goto('/')
  await page.getByLabel('Usuario').fill(usuario)
  await page.getByLabel('Contraseña').fill(CONTRASENA)
  await page.keyboard.press('Enter')
  if (usuario === 'admin.demo') {
    await expect(page.getByRole('heading', { name: 'Elegir privada' })).toBeVisible()
    await page.keyboard.press('Enter')
  }
  await expect(page.getByLabel('Buscar', { exact: true })).toBeVisible()
  return api
}

const riel = (page: Page) => page.getByRole('navigation', { name: 'Principal' })

test('AC-1: ninguna sesión ve Plataforma y /plataforma es una ruta inexistente', async ({ page }) => {
  await entrarComo(page, 'admin.demo')
  await expect(riel(page)).not.toContainText('Plataforma')
  await expect(riel(page)).not.toContainText('Operador')
  await page.goto('/plataforma')
  await expect(page).toHaveURL('/')
  await expect(page.getByLabel('Buscar', { exact: true })).toBeVisible()
})

test('AC-1: el cajero tampoco ve Plataforma ni Privadas', async ({ page }) => {
  await entrarComo(page, 'caja.norte')
  await expect(riel(page)).not.toContainText('Plataforma')
  await page.goto('/configuracion/privadas')
  await expect(page.getByText('Configuración es del administrador')).toBeVisible()
})

test('AC-2: admin.demo da de alta Demo Oriente copiando Demo Norte y la privada activa no cambia', async ({ page }) => {
  const api = await entrarComo(page, 'admin.demo')
  await expect(riel(page)).toContainText('Demo Norte')
  await riel(page).getByRole('link', { name: 'Configuración' }).click()
  await page.getByRole('tab', { name: 'Privadas' }).click()
  await expect(page.getByRole('heading', { name: 'Privadas', level: 1 })).toBeVisible()
  await expect(page.getByRole('region', { name: /Privadas \(3\)/ })).toContainText('Demo Poniente')

  await page.getByRole('button', { name: 'Nueva privada' }).click()
  await page.getByLabel('Nombre de la privada').fill('Demo Oriente')
  await page.getByLabel('Organización para la carga al panel').fill('ORG-ORIENTE')
  await page.getByLabel('Folio inicial (propio, nunca se copia)').fill('5000')
  await page.getByLabel(/Copiar la configuración de/).click()
  await page.getByRole('option', { name: 'Demo Norte' }).click()
  await page.getByRole('button', { name: 'Ver resumen' }).click()
  const resumen = page.getByRole('region', { name: 'Resumen antes de guardar' })
  await expect(resumen).toContainText('Demo Oriente · ORG-ORIENTE · folio inicial 5000 · Por TAG')
  await expect(resumen).toContainText('Se copia la configuración de Demo Norte')
  const graves = (await new AxeBuilder({ page }).analyze()).violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')
  expect(graves).toEqual([])
  await resumen.getByRole('button', { name: /Guardar/ }).click()

  await expect(page.getByRole('region', { name: /Privadas \(4\)/ })).toContainText('Demo Oriente')
  expect(api.altasPrivada).toEqual([{
    nombre: 'Demo Oriente', organizacionCarga: 'ORG-ORIENTE', zonaHoraria: 'America/Monterrey', folioInicial: 5000,
    modalidadCobro: 'por_tag', copiarConfiguracionDe: '11111111-1111-4111-8111-111111111111',
  }])
  // No cambia la privada activa y la nueva aparece en el selector.
  await expect(riel(page)).toContainText('Demo Norte')
  await page.getByRole('button', { name: /Demo Norte/ }).click()
  await expect(page.getByRole('menuitem', { name: /Demo Oriente/ })).toBeVisible()
})

test('Nueva privada sin copiar avisa que hay que configurar precios y valida el folio', async ({ page }) => {
  await entrarComo(page, 'admin.demo')
  await page.goto('/configuracion/privadas')
  await page.getByRole('button', { name: 'Nueva privada' }).click()
  await page.getByLabel('Nombre de la privada').fill('Demo Sin Copia')
  await page.getByLabel('Organización para la carga al panel').fill('ORG')
  await page.getByLabel('Folio inicial (propio, nunca se copia)').fill('0')
  await expect(page.getByRole('button', { name: 'Ver resumen' })).toBeDisabled()
  await page.getByLabel('Folio inicial (propio, nunca se copia)').fill('1')
  await page.getByRole('button', { name: 'Ver resumen' }).click()
  await expect(page.getByRole('region', { name: 'Resumen antes de guardar' })).toContainText('el administrador debe configurar los precios antes de cobrar')
})
