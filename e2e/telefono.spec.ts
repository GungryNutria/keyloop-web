import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { ApiFalsa, CONTRASENA, fichaDeJose } from './api-falsa'
import { quieto } from './quieto'

// Teléfono obligatorio (spec 003, T-22; AC-9, AC-12, AC-13, AC-UX-11) contra la API simulada, que repite las
// reglas de keyloop-api (T-19): 10 dígitos y sin provisional. En el alta es obligatorio en todos los tipos (spec 040, A4 a A6).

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
  await quieto(page) // un diálogo a medio aparecer es translúcido
  const r = await new AxeBuilder({ page }).analyze()
  expect(r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'), JSON.stringify(r.violations.map((v) => v.id))).toEqual([])
}

async function llenarResidente(page: Page, telefono: string) {
  await page.goto('/alta')
  await page.getByLabel('Nombre', { exact: true }).fill('Rosa Pendiente')
  if (telefono) await page.getByLabel('Teléfono (WhatsApp)', { exact: true }).fill(telefono)
  await page.getByRole('combobox', { name: 'Tipo de residente' }).click()
  await page.getByRole('option', { name: 'Propietario' }).click()
  await page.getByLabel('Unidad (obligatoria)').fill('uno')
  await page.getByRole('option', { name: /UNO-A-102/ }).click()
}

test.describe('alta (AC-9, AC-UX-11)', () => {
  test('residente: la etiqueta es "Teléfono (WhatsApp)"; sin teléfono o con 87100000 se rechaza junto al campo', async ({ page }) => {
    await entrar(page)
    await llenarResidente(page, '')
    await expect(page.getByLabel('Teléfono (WhatsApp)', { exact: true })).toBeVisible()
    await expect(page.getByText('Teléfono (opcional)')).toHaveCount(0)
    await page.getByRole('button', { name: /^Siguiente/ }).click()
    await expect(page.getByText('Escriba un teléfono de 10 dígitos')).toBeVisible()
    await expect(page.getByLabel('Teléfono (WhatsApp)', { exact: true })).toBeFocused()
    await sinViolacionesGraves(page)

    await page.getByLabel('Teléfono (WhatsApp)', { exact: true }).fill('87100000')
    await page.getByRole('button', { name: /^Siguiente/ }).click()
    await expect(page.getByText('Escriba un teléfono de 10 dígitos')).toBeVisible()
    await expect(page.getByRole('status').filter({ hasText: 'Paso 1 de 4 · Titular' })).toBeVisible()
  })

  test('el valor provisional se rechaza con "Escriba el teléfono real del titular" y no se muestra como dato', async ({ page }) => {
    await entrar(page)
    await llenarResidente(page, ['0', '0', '0', '0', '0', '0', '0', '0', '0', '0'].join(''))
    await page.getByRole('button', { name: /^Siguiente/ }).click()
    await expect(page.getByText('Escriba el teléfono real del titular')).toBeVisible()
    await expect(page.getByLabel('Teléfono (WhatsApp)', { exact: true })).toBeFocused()
  })

  test('todos los tipos lo exigen, también visita programada y personal especial (spec 040, A4)', async ({ page }) => {
    await entrar(page, 'super.norte')
    await page.goto('/alta')
    await page.getByLabel('Nombre', { exact: true }).fill('Persona Demo')
    for (const tipo of ['Proveedor', 'Escolar', 'Visita programada', 'Personal especial']) {
      await page.getByRole('button', { name: tipo, exact: true }).click()
      await page.getByRole('button', { name: /^Siguiente/ }).click()
      await expect(page.getByText('Escriba un teléfono de 10 dígitos')).toBeVisible()
      await expect(page.getByLabel('Teléfono (WhatsApp)', { exact: true })).toBeFocused()
      await expect(page.getByRole('status').filter({ hasText: 'Paso 1 de 4 · Titular' })).toBeVisible()
    }
    // Spec 040 (A10): la dependencia es obligatoria en personal especial y opcional en visita programada.
    await page.getByLabel('Teléfono (WhatsApp)', { exact: true }).fill('5555550102')
    await page.getByRole('button', { name: /^Siguiente/ }).click()
    await expect(page.getByRole('alert')).toHaveText('Falta la dependencia o el motivo.')
    await expect(page.getByLabel('Dependencia o motivo', { exact: true })).toBeFocused()
    await sinViolacionesGraves(page)
    await page.getByRole('button', { name: 'Visita programada', exact: true }).click()
    await expect(page.getByLabel('Dependencia o motivo (opcional)')).toBeVisible()
    await page.getByRole('button', { name: /^Siguiente/ }).click()
    await expect(page.getByRole('heading', { name: 'Vehículos de Persona Demo' })).toBeVisible()
  })

  test('las letras no entran, se detiene en 10 y lo pegado se limpia o se rechaza, sin cortarse (spec 040, A5)', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write'])
    await entrar(page)
    await page.goto('/alta')
    const campo = page.getByLabel('Teléfono (WhatsApp)', { exact: true })
    const pegar = async (texto: string) => {
      await page.evaluate((t) => navigator.clipboard.writeText(t), texto)
      await campo.focus()
      await page.keyboard.press('ControlOrMeta+A')
      await page.keyboard.press('ControlOrMeta+V')
    }
    await campo.click()
    await page.keyboard.type('81a1b0 0000-012345')
    await expect(campo).toHaveValue('8110000001')
    for (const pegado of ['+52 81 1000 0002', '528110000002', '5218110000002', '81-1000-0002', '+52 1 (81) 1000 0002']) {
      await campo.fill('')
      await pegar(pegado)
      await expect(campo).toHaveValue('8110000002')
    }
    // Tecleado con lada, con y sin «+».
    for (const tecleado of ['52 81 1000 0002', '5218110000002', '+52 1 81 1000 0002']) {
      await campo.fill('')
      await campo.click()
      await page.keyboard.type(tecleado)
      await expect(campo).toHaveValue('8110000002')
    }
    // Una letra o un dígito de más en medio no mueven el cursor: lo que sigue se escribe ahí mismo.
    await campo.press('Home')
    for (let i = 0; i < 3; i++) await campo.press('ArrowRight')
    await page.keyboard.type('x9')
    await expect(campo).toHaveValue('8110000002')
    await page.keyboard.press('Backspace')
    await page.keyboard.type('x7')
    await expect(campo).toHaveValue('8170000002')
    await campo.fill('8110000002')
    await pegar('81 1000 0003 ext 45')
    await expect(campo).toHaveValue('8110000002')
    await expect(page.getByRole('alert')).toHaveText('Lo pegado no es un teléfono de 10 dígitos.')
    await campo.press('End')
    await page.keyboard.press('Backspace')
    await expect(campo).toHaveValue('811000000')
    await expect(page.getByRole('alert')).toHaveCount(0)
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
    await expect(dd(page, 'Teléfono (WhatsApp)')).toContainText('Falta dato')
    expect(await page.locator('body').innerText()).not.toMatch(/0{10}/)

    await page.getByRole('button', { name: 'Completar teléfono' }).click()
    await page.getByRole('textbox', { name: 'teléfono' }).fill('7777777777')
    await page.getByRole('textbox', { name: 'teléfono' }).press('Enter')
    await expect(page.getByRole('alert').filter({ hasText: 'Escriba un teléfono de 10 dígitos' })).toHaveCount(0)
    await expect(dd(page, 'Teléfono (WhatsApp)')).toHaveText('7777777777')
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
    const campo = dialogo.getByLabel('Teléfono (WhatsApp)', { exact: true })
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
    await expect(dd(page, 'Teléfono (WhatsApp)')).toHaveText('8710000004')
  })

  test('Editar un titular con teléfono no muestra el aviso', async ({ page }) => {
    const api = await entrar(page, 'super.norte')
    api.titulares.set('jose', { ...fichaDeJose(), celular: '8710000004', telefonoProvisional: false })
    await page.goto('/titular/jose')
    await page.getByRole('button', { name: /^Editar/ }).click()
    await expect(page.getByText('Este titular no tiene teléfono registrado')).toHaveCount(0)
    await expect(page.getByLabel('Teléfono (WhatsApp)', { exact: true })).toHaveValue('8710000004')
  })

  test('personal especial: sin teléfono marca «Falta dato» y se puede editar lo demás; el que tiene no se puede borrar (spec 040, A9)', async ({ page }) => {
    const api = await entrar(page, 'super.norte')
    const base = { ...fichaDeJose(), tipo: 'personal_especial', unidad: null, telefonoProvisional: false }
    api.titulares.set('sin', { ...base, id: 'sin', celular: null })
    api.titulares.set('con', { ...base, id: 'con', celular: '8710000004' })
    await page.goto('/titular/sin')
    await expect(dd(page, 'Teléfono (WhatsApp)')).toContainText('Falta dato')
    // Spec 040 (A10): la dependencia también se marca y se completa aquí.
    await expect(dd(page, 'Dependencia o motivo')).toContainText('Falta dato')
    await page.getByRole('button', { name: 'Completar dependencia o motivo' }).click()
    await page.keyboard.type('Bomberos')
    await page.keyboard.press('Enter')
    await expect(dd(page, 'Dependencia o motivo')).toHaveText('Bomberos')
    expect(api.completados).toEqual([{ ruta: '/api/v1/titulares/sin/completar', cuerpo: { dependenciaMotivo: 'Bomberos' } }])
    await page.getByRole('button', { name: /^Editar/ }).click()
    await page.getByRole('dialog').getByLabel('Nombre', { exact: true }).fill('Oficial Demo')
    await page.getByRole('dialog').getByRole('button', { name: 'Guardar' }).click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    expect(api.editados).toEqual([{ nombre: 'Oficial Demo', celular: null, correo: null }])

    await page.goto('/titular/con')
    await page.getByRole('button', { name: /^Editar/ }).click()
    await page.getByRole('dialog').getByLabel('Teléfono (WhatsApp)', { exact: true }).fill('')
    await page.getByRole('dialog').getByRole('button', { name: 'Guardar' }).click()
    await expect(page.getByRole('dialog').getByText('Escriba un teléfono de 10 dígitos')).toBeVisible()
    expect(api.editados).toHaveLength(1)
  })
})
