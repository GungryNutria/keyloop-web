import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { ApiFalsa, CONTRASENA, fichaDeJose } from './api-falsa'

// Teléfono obligatorio (spec 003, T-22; AC-9, AC-12, AC-13, AC-UX-11) contra la API simulada, que repite las
// reglas de keyloop-api (T-19): obligatorio salvo visita y personal especial, 10 dígitos y sin provisional.

async function entrar(page: Page, usuario = 'caja.norte') {
  const api = new ApiFalsa()
  await api.instalar(page)
  await page.goto('/entrar')
  await page.getByLabel('Usuario').fill(usuario)
  await page.getByLabel('Contraseña').fill(CONTRASENA)
  await page.keyboard.press('Enter')
  await expect(page.getByRole('navigation', { name: 'Principal' })).toBeVisible()
  return api
}

const dd = (page: Page, termino: string) => page.locator(`dt:text-is("${termino}") + dd`)

async function sinViolacionesGraves(page: Page) {
  const r = await new AxeBuilder({ page }).analyze()
  expect(r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'), JSON.stringify(r.violations.map((v) => v.id))).toEqual([])
}

async function llenarResidente(page: Page, telefono: string) {
  await page.goto('/alta')
  await page.getByLabel('Nombre', { exact: true }).fill('Rosa Pendiente')
  if (telefono) await page.getByLabel('Teléfono', { exact: true }).fill(telefono)
  await page.getByLabel('Unidad (obligatoria)').fill('uno')
  await page.getByRole('option', { name: /UNO-A-102/ }).click()
}

test.describe('alta (AC-9, AC-UX-11)', () => {
  test('residente: la etiqueta es "Teléfono" sin "(opcional)"; sin teléfono o con 87100000 se rechaza junto al campo', async ({ page }) => {
    await entrar(page)
    await llenarResidente(page, '')
    await expect(page.getByLabel('Teléfono', { exact: true })).toBeVisible()
    await expect(page.getByText('Teléfono (opcional)')).toHaveCount(0)
    await page.getByRole('button', { name: /^Siguiente/ }).click()
    await expect(page.getByText('Escriba un teléfono de 10 dígitos')).toBeVisible()
    await expect(page.getByLabel('Teléfono', { exact: true })).toBeFocused()
    await sinViolacionesGraves(page)

    await page.getByLabel('Teléfono', { exact: true }).fill('87100000')
    await page.getByRole('button', { name: /^Siguiente/ }).click()
    await expect(page.getByText('Escriba un teléfono de 10 dígitos')).toBeVisible()
    await expect(page.getByRole('status').filter({ hasText: 'Paso 1 de 4 · Titular' })).toBeVisible()
  })

  test('el valor provisional se rechaza con "Escriba el teléfono real del titular" y no se muestra como dato', async ({ page }) => {
    await entrar(page)
    await llenarResidente(page, ['0', '0', '0', '0', '0', '0', '0', '0', '0', '0'].join(''))
    await page.getByRole('button', { name: /^Siguiente/ }).click()
    await expect(page.getByText('Escriba el teléfono real del titular')).toBeVisible()
    await expect(page.getByLabel('Teléfono', { exact: true })).toBeFocused()
  })

  test('proveedor y escolar también lo exigen; visita programada y personal especial dicen "Teléfono (opcional)"', async ({ page }) => {
    await entrar(page, 'super.norte')
    await page.goto('/alta')
    for (const tipo of ['Proveedor', 'Escolar']) {
      await page.getByRole('button', { name: tipo, exact: true }).click()
      await expect(page.getByLabel('Teléfono', { exact: true })).toBeVisible()
    }
    for (const tipo of ['Visita programada', 'Personal especial']) {
      await page.getByRole('button', { name: tipo, exact: true }).click()
      await expect(page.getByLabel('Teléfono (opcional)')).toBeVisible()
    }
  })

  test('visita programada sin teléfono avanza al paso 2', async ({ page }) => {
    await entrar(page)
    await page.goto('/alta')
    await page.getByRole('button', { name: 'Visita programada', exact: true }).click()
    await page.getByLabel('Nombre', { exact: true }).fill('Visita Demo')
    await page.getByRole('button', { name: /^Siguiente/ }).click()
    await expect(page.getByRole('heading', { name: 'Vehículos de Visita Demo' })).toBeVisible()
  })

  test('residente con teléfono válido avanza y lo manda sin espacios', async ({ page }) => {
    await entrar(page)
    await llenarResidente(page, '55 5555 0102')
    await page.getByRole('button', { name: /^Siguiente/ }).click()
    await expect(page.getByRole('heading', { name: 'Vehículos de Rosa Pendiente' })).toBeVisible()
  })
})

test.describe('ficha con teléfono provisional (AC-12, AC-13)', () => {
  test('la ficha dice "Falta dato", ninguna pantalla muestra el provisional y Completar acepta el teléfono real', async ({ page }) => {
    const api = await entrar(page)
    api.titulares.set('jose', fichaDeJose())
    await page.goto('/titular/jose')
    await expect(page.getByRole('heading', { name: 'José Muestra' })).toBeVisible()
    await expect(dd(page, 'Teléfono')).toContainText('Falta dato')
    expect(await page.locator('body').innerText()).not.toMatch(/0{10}/)

    await page.getByRole('button', { name: 'Completar teléfono' }).click()
    await page.getByRole('textbox', { name: 'teléfono' }).fill('7777777777')
    await page.getByRole('textbox', { name: 'teléfono' }).press('Enter')
    await expect(page.getByRole('alert').filter({ hasText: 'Escriba un teléfono de 10 dígitos' })).toHaveCount(0)
    await expect(dd(page, 'Teléfono')).toHaveText('7777777777')
    expect(api.completados[0]).toEqual({ ruta: '/api/v1/titulares/jose/completar', cuerpo: { celular: '7777777777' } })
  })

  test('Completar rechaza 9 dígitos y el provisional junto al campo', async ({ page }) => {
    const api = await entrar(page)
    api.titulares.set('jose', fichaDeJose())
    await page.goto('/titular/jose')
    await page.getByRole('button', { name: 'Completar teléfono' }).click()
    const campo = page.getByRole('textbox', { name: 'teléfono' })
    await campo.fill('871000000')
    await campo.press('Enter')
    await expect(page.getByRole('alert').filter({ hasText: 'Escriba un teléfono de 10 dígitos' })).toBeVisible()
    await campo.fill('0'.repeat(10))
    await campo.press('Enter')
    await expect(page.getByRole('alert').filter({ hasText: 'Escriba el teléfono real del titular' })).toBeVisible()
    expect(api.completados).toHaveLength(0)
  })

  test('Editar abre con el aviso y el campo vacío; sin teléfono no guarda y deja el foco en el campo; con teléfono guarda', async ({ page }) => {
    const api = await entrar(page, 'super.norte')
    api.titulares.set('jose', fichaDeJose())
    await page.goto('/titular/jose')
    await page.getByRole('button', { name: /^Editar/ }).click()
    const dialogo = page.getByRole('dialog', { name: /Editar a José Muestra/ })
    await expect(dialogo.getByText('Este titular no tiene teléfono registrado. Para guardar cualquier cambio, escriba su teléfono.')).toBeVisible()
    const campo = dialogo.getByLabel('Teléfono', { exact: true })
    await expect(campo).toHaveValue('')
    await sinViolacionesGraves(page)

    await dialogo.getByLabel('Nombre', { exact: true }).fill('José Muestra Ruiz')
    await dialogo.getByRole('button', { name: 'Guardar' }).click()
    await expect(dialogo.getByText('Escriba un teléfono de 10 dígitos')).toBeVisible()
    await expect(campo).toBeFocused()
    expect(api.editados).toHaveLength(0)

    await campo.fill('8710000004')
    await dialogo.getByRole('button', { name: 'Guardar' }).click()
    await expect(dialogo).toHaveCount(0)
    expect(api.editados[0]).toMatchObject({ nombre: 'José Muestra Ruiz', celular: '8710000004' })
    await expect(dd(page, 'Teléfono')).toHaveText('8710000004')
  })

  test('Editar un titular con teléfono no muestra el aviso', async ({ page }) => {
    const api = await entrar(page, 'super.norte')
    api.titulares.set('jose', { ...fichaDeJose(), celular: '8710000004', telefonoProvisional: false })
    await page.goto('/titular/jose')
    await page.getByRole('button', { name: /^Editar/ }).click()
    await expect(page.getByText('Este titular no tiene teléfono registrado')).toHaveCount(0)
    await expect(page.getByLabel('Teléfono', { exact: true })).toHaveValue('8710000004')
  })
})
