import { expect, test, type Page } from '@playwright/test'
import { ApiFalsa, CONTRASENA } from './api-falsa'

// SCRUM-34: en MUI 9, `<Typography color="text.secondary">` no pinta nada; va en `sx`. Se mide el color calculado. API simulada.

const SECUNDARIO = 'rgb(74, 83, 97)' // `inkMuted` de tema/tokens.ts (#4A5361)

async function entrar(page: Page) {
  await new ApiFalsa().instalar(page)
  await page.goto('/entrar')
  await page.getByLabel('Usuario').fill('super.norte')
  await page.getByLabel('Contraseña').fill(CONTRASENA)
  await page.keyboard.press('Enter')
  await expect(page.getByRole('heading', { level: 1, name: 'Caja' })).toBeVisible()
}

for (const [pantalla, ruta, texto] of [
  ['cobro', '/titular/maria/cobrar', 'Alt A anualidad para todos los TAGs.'],
  ['ticket', '/ticket/t1', /sin factura|Sin factura/],
  ['Pagos en línea', '/pagos-en-linea', /^Pagos (con tarjeta )?desde el portal del residente/],
  ['Carga al panel', '/carga', /^Genera, revisa qué entra/],
  ['Reportes › Proyección', '/reportes/proyeccion', /^Calcula el mes en curso/],
  ['Reportes › Titulares sin teléfono', '/reportes/sin-telefono', /titulares? sin teléfono|tienen teléfono/],
] as const) {
  test(`${pantalla}: el texto secundario lleva su color`, async ({ page }) => {
    await entrar(page)
    await page.goto(ruta)
    await expect(page.getByRole('main').getByText(texto).first()).toHaveCSS('color', SECUNDARIO)
  })
}

test('la ayuda de atajos y el texto normal: cada uno con su color', async ({ page }) => {
  await entrar(page)
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: /^Atajos/ }).click()
  const d = page.getByRole('dialog', { name: 'Atajos de teclado' })
  await expect(d.getByText('Todo se puede hacer sin mouse.')).toHaveCSS('color', SECUNDARIO)
  await expect(d.getByText('Anualidad para todos los TAGs')).toHaveCSS('color', 'rgb(22, 28, 38)')
})
