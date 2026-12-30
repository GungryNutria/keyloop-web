import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { DECISIONES, MSG_SIN_DECIDIR, PREGUNTA, REVISA_EL_NUMERO } from '../src/rutas/titular/cuentaPortal'
import { ApiFalsa, CONTRASENA } from './api-falsa'
import { quieto } from './quieto'

// SCRUM-84: al cambiar el teléfono de quien ya usa el portal, la caja dice si es la misma persona. API simulada, datos ficticios.

const NUEVO = '5555550199'
const [[, MISMA], [, MAL]] = DECISIONES as [(typeof DECISIONES)[number], (typeof DECISIONES)[number]]

async function abrir(page: Page, { activado = true } = {}) {
  const api = new ApiFalsa()
  Object.assign(api.titulares.get('maria')!, { celular: '5555550101', portal: { activadoEn: activado ? '2026-12-04T01:21:00.000Z' : null } })
  await api.instalar(page)
  await page.goto('/entrar')
  await page.getByLabel('Usuario').fill('super.norte')
  await page.getByLabel('Contraseña').fill(CONTRASENA)
  await page.keyboard.press('Enter')
  await expect(page.getByRole('heading', { name: 'Caja', level: 1 })).toBeVisible()
  await page.goto('/titular/maria')
  await page.getByRole('button', { name: 'Editar', exact: true }).click()
  const dialogo = page.getByRole('dialog', { name: /Editar a / })
  await expect(dialogo).toBeVisible()
  return { api, dialogo, telefono: dialogo.getByLabel('Teléfono (WhatsApp)', { exact: true }), pregunta: dialogo.getByRole('radiogroup', { name: PREGUNTA }), guardar: dialogo.getByRole('button', { name: 'Guardar' }) }
}

test('sin respuesta no se guarda; con el teclado se contesta y el cuerpo lleva la decisión', async ({ page }) => {
  const { api, dialogo, telefono, pregunta, guardar } = await abrir(page)
  await expect(pregunta).toHaveCount(0)
  await telefono.fill('55555')
  await expect(pregunta).toHaveCount(0)
  await telefono.fill(NUEVO)
  await expect(pregunta).toBeVisible()
  await expect(dialogo.getByText(REVISA_EL_NUMERO)).toBeVisible()
  await expect(pregunta.getByRole('radio', { checked: true })).toHaveCount(0)

  await guardar.click()
  await expect(dialogo.getByRole('alert')).toHaveText(MSG_SIN_DECIDIR)
  await expect(pregunta.getByRole('radio', { name: MISMA })).toBeFocused()
  expect(api.editados).toHaveLength(0)

  await page.keyboard.press('Space')
  await expect(pregunta.getByRole('radio', { name: MISMA })).toBeChecked()
  await expect(dialogo.getByRole('alert')).toHaveCount(0)
  await guardar.click()
  await expect(dialogo).toHaveCount(0)
  expect(api.editados).toEqual([expect.objectContaining({ celular: NUEVO, cuentaPortal: 'conservar' })])
  await expect(page.getByRole('status').filter({ hasText: 'Entra al portal con el número nuevo y su misma contraseña.' })).toBeVisible()
})

test('«El número estaba mal» retira la cuenta y lo dice', async ({ page }) => {
  const { api, dialogo, telefono, pregunta, guardar } = await abrir(page)
  await telefono.fill(NUEVO)
  await pregunta.getByText(MAL).click()
  await guardar.click()
  await expect(dialogo).toHaveCount(0)
  expect(api.editados).toEqual([expect.objectContaining({ cuentaPortal: 'retirar' })])
  await expect(page.getByRole('status').filter({ hasText: 'La cuenta no se pasó: la persona crea la suya con el número correcto.' })).toBeVisible()
})

test('si el número ya tenía cuenta, lo dice', async ({ page }) => {
  const { api, telefono, pregunta, guardar } = await abrir(page)
  api.cambioDePortal = 'ya_tenia'
  await telefono.fill(NUEVO)
  await pregunta.getByText(MISMA).click()
  await guardar.click()
  await expect(page.getByRole('status').filter({ hasText: 'Teléfono guardado. Ese número ya tenía cuenta: entra con la contraseña de esa cuenta.' })).toBeVisible()
})

test('si se pidió conservarla y no se pudo, no dice que el número estaba mal', async ({ page }) => {
  const { api, telefono, pregunta, guardar } = await abrir(page)
  api.cambioDePortal = 'retirada'
  await telefono.fill(NUEVO)
  await pregunta.getByText(MISMA).click()
  await guardar.click()
  await expect(page.getByRole('status').filter({ hasText: 'La cuenta no se pudo pasar: para entrar al portal, crea su contraseña con el número nuevo.' })).toBeVisible()
})

test('editar otro dato no la pide, y al regresar el número original se quita', async ({ page }) => {
  const { api, dialogo, telefono, pregunta, guardar } = await abrir(page)
  const original = await telefono.inputValue()
  await telefono.fill(NUEVO)
  await pregunta.getByText(MISMA).click()
  await telefono.fill(original)
  await expect(pregunta).toHaveCount(0)
  await dialogo.getByLabel('Correo (opcional)').fill('nuevo@ejemplo.mx')
  await guardar.click()
  await expect(dialogo).toHaveCount(0)
  expect(api.editados).toHaveLength(1)
  expect(api.editados[0]).not.toHaveProperty('cuentaPortal')
})

test('activó el portal después de abrir la ficha: el 422 hace la pregunta sin perder lo escrito', async ({ page }) => {
  const { api, dialogo, telefono, pregunta, guardar } = await abrir(page, { activado: false })
  api.titulares.get('maria')!.portal = { activadoEn: '2026-12-05T01:21:00.000Z' }
  await dialogo.getByLabel('Nombre').fill('María Corregida')
  await telefono.fill(NUEVO)
  await expect(pregunta).toHaveCount(0)
  await guardar.click()
  await expect(pregunta).toBeVisible()
  await expect(dialogo.getByRole('alert')).toHaveCount(1)
  await expect(pregunta.getByRole('radio', { name: MISMA })).toBeFocused()
  await expect(dialogo.getByLabel('Nombre')).toHaveValue('María Corregida')
  await expect(telefono).toHaveValue(NUEVO)
  await pregunta.getByText(MISMA).click()
  await guardar.click()
  await expect(dialogo).toHaveCount(0)
  expect(api.editados.at(-1)).toMatchObject({ celular: NUEVO, cuentaPortal: 'conservar' })
})

for (const ancho of [360, 768, 1366]) {
  test(`${ancho} px: la pregunta cabe y no tiene fallas graves de accesibilidad`, async ({ page }) => {
    await page.setViewportSize({ width: ancho, height: 800 })
    const { dialogo, telefono, pregunta, guardar } = await abrir(page)
    await telefono.fill(NUEVO)
    await guardar.click()
    await expect(dialogo.getByRole('alert')).toBeVisible()
    await quieto(page)
    expect(await dialogo.evaluate((d) => d.scrollWidth <= d.clientWidth)).toBe(true)
    await expect(guardar).toBeInViewport()
    const r = await new AxeBuilder({ page }).analyze()
    expect(r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => v.id)).toEqual([])
    await pregunta.getByText(MISMA).click()
    if (process.env.CAPTURAS) await page.screenshot({ path: `${process.env.CAPTURAS}/pregunta-${ancho}.png` })
  })
}
