import { expect, test, type Page } from '@playwright/test'
import { ApiFalsa, CONTRASENA } from './api-falsa'
import { elegirMetodo } from './metodo'

// Hotfix: la propuesta de un titular que no es residente trae `anualidad: null` en cada renglón y el cobro tronaba al
// abrir (TypeError al leer `desde`). API simulada: María Ejemplo como proveedor con 2 TAGs en SIN PAGO.
// Con CAPTURAS_HOTFIX=<carpeta> guarda la captura de la pantalla.

async function abrirCobroDeProveedor(page: Page) {
  const api = new ApiFalsa()
  api.titulares.get('maria')!.tipo = 'proveedor'
  api.estadosDePropuesta = ['SIN_PAGO', 'SIN_PAGO']
  api.sinAnualidad = true
  await api.instalar(page)
  await page.goto('/entrar')
  await page.getByLabel('Usuario').fill('caja.norte')
  await page.getByLabel('Contraseña').fill(CONTRASENA)
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL('/')
  await page.goto('/titular/maria/cobrar')
  return api
}

const PISTA = 'Alt A anualidad para todos los TAGs.'
const talon = (page: Page) => page.getByLabel('Vista previa del cobro')

test('un proveedor sin anualidad abre Cobro, ve sus renglones sin "Anualidad" y confirma el ticket', async ({ page }) => {
  const api = await abrirCobroDeProveedor(page)
  for (const n of ['10000001', '10000002']) {
    const atajos = page.getByRole('group', { name: `TAG ${n}`, exact: true }).getByRole('group', { name: `Atajos de meses de ${n}` })
    await expect(atajos.getByRole('button', { name: '12', exact: true })).toBeVisible()
    await expect(atajos.getByRole('button', { name: 'Anualidad' })).toHaveCount(0)
  }
  await expect(talon(page).locator('[aria-busy]')).toHaveAttribute('aria-busy', 'false')
  await expect(talon(page).getByText('Mensualidad').first()).toBeVisible()
  const carpeta = process.env.CAPTURAS_HOTFIX
  if (carpeta) await page.screenshot({ path: `${carpeta}/cobro-proveedor.png`, fullPage: false })

  // SCRUM-30: sin ningún renglón con anualidad, la pista del atajo no sale en la pantalla; en la ayuda global sí.
  await expect(page.getByText(PISTA)).toHaveCount(0)
  await page.keyboard.press('?')
  await expect(page.getByRole('dialog', { name: 'Atajos de teclado' })).toContainText('Anualidad para todos los TAGs')
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)

  // Alt A no lleva a anualidad a un TAG que no la tiene: el cobro sigue mensual.
  await page.keyboard.press('Alt+KeyA')
  await expect(talon(page).locator('[aria-busy]')).toHaveAttribute('aria-busy', 'false')
  await expect(page.getByRole('group', { name: 'TAG 10000001', exact: true })).toBeVisible()

  await elegirMetodo(page)
  await talon(page).getByRole('button', { name: 'Confirmar' }).click()
  await expect(page).toHaveURL(/\/ticket\/t1$/)
  const renglones = (api.tickets[0] as { renglones: { tagId: string; esquema: string }[] }).renglones
  expect(renglones.map((r) => [r.tagId, r.esquema])).toEqual([['tm1', 'mensual'], ['tm2', 'mensual']])
})

test('SCRUM-30: un residente, con anualidad en sus renglones, sí ve la pista de Alt A', async ({ page }) => {
  await new ApiFalsa().instalar(page)
  await page.goto('/entrar')
  await page.getByLabel('Usuario').fill('caja.norte')
  await page.getByLabel('Contraseña').fill(CONTRASENA)
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL('/')
  await page.goto('/titular/maria/cobrar')
  await expect(page.getByText(PISTA)).toBeVisible()
})
