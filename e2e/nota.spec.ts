import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { ApiFalsa, CONTRASENA, fichaDeMaria } from './api-falsa'

// SPEC 004, T-7 (AC-10, R-7): la nota del titular se edita en la ficha y se ve destacada en el cobro
// (también en el de Agregar TAG). Sin nota no se muestra. API simulada.

const NOTA = 'Paga el día 15 con transferencia. El TAG del Versa se reporta perdido seguido: confirmar placas antes de reponer.'

async function entrar(page: Page, ajustar?: (api: ApiFalsa) => void) {
  const api = new ApiFalsa()
  ajustar?.(api)
  await api.instalar(page)
  await page.goto('/entrar')
  await page.getByLabel('Usuario').fill('caja.norte')
  await page.getByLabel('Contraseña').fill(CONTRASENA)
  await page.keyboard.press('Enter')
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  return api
}

const conNota = (nota: string | null, cambios: Record<string, unknown> = {}) => (api: ApiFalsa) => { api.titulares.set('maria', { ...fichaDeMaria(), nota, ...cambios }) }
const nota = (page: Page) => page.getByRole('note', { name: 'Nota del titular' })
const datos = (page: Page) => page.getByRole('region', { name: 'Datos' })
const dialogo = (page: Page) => page.getByRole('dialog', { name: 'Nota de María Ejemplo' })

async function sinViolacionesGraves(page: Page) {
  const r = await new AxeBuilder({ page }).analyze()
  expect(r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'), JSON.stringify(r.violations.map((v) => v.id))).toEqual([])
}

test.describe('AC-10: nota en la ficha', () => {
  test('sin nota no se muestra; "Agregar nota" en Datos abre el diálogo, guarda con PUT y la nota aparece', async ({ page }) => {
    const api = await entrar(page)
    await page.goto('/titular/maria')
    await expect(page.getByRole('heading', { name: 'María Ejemplo · Residente', level: 1 })).toBeVisible()
    await expect(nota(page)).toHaveCount(0)
    await datos(page).getByRole('button', { name: 'Agregar nota' }).click()
    await expect(dialogo(page)).toContainText('La ve la caja al cobrar. Para quitarla, borra el texto y guarda.')
    const campo = dialogo(page).getByLabel('Nota (máximo 300 caracteres)')
    await expect(campo).toBeFocused()
    await expect(dialogo(page)).toContainText('0 de 300')
    await campo.fill(`  ${NOTA}  `)
    await expect(dialogo(page)).toContainText(`${NOTA.length + 4} de 300`)
    await sinViolacionesGraves(page)
    await dialogo(page).getByRole('button', { name: 'Guardar' }).click()
    await expect(dialogo(page)).toHaveCount(0)
    expect(api.notas).toEqual([{ id: 'maria', cuerpo: { nota: NOTA } }])
    await expect(nota(page)).toContainText(NOTA)
    await expect(datos(page).getByRole('button', { name: 'Agregar nota' })).toHaveCount(0)
    await expect(nota(page).getByRole('button', { name: 'Editar nota' })).toBeFocused()
  })

  test('con nota: va entre la cabecera y Datos; borrarla y guardar la quita', async ({ page }) => {
    const api = await entrar(page, conNota(NOTA))
    await page.goto('/titular/maria')
    await expect(nota(page)).toContainText(NOTA)
    const cajaNota = (await nota(page).boundingBox())!
    const cajaDatos = (await datos(page).boundingBox())!
    expect(cajaNota.y + cajaNota.height).toBeLessThanOrEqual(cajaDatos.y)
    await expect(datos(page).getByRole('button', { name: 'Agregar nota' })).toHaveCount(0)
    await sinViolacionesGraves(page)
    await nota(page).getByRole('button', { name: 'Editar nota' }).click()
    const campo = dialogo(page).getByLabel('Nota (máximo 300 caracteres)')
    await expect(campo).toHaveValue(NOTA)
    await campo.fill('')
    await dialogo(page).getByRole('button', { name: 'Guardar' }).click()
    await expect(nota(page)).toHaveCount(0)
    expect(api.notas).toEqual([{ id: 'maria', cuerpo: { nota: '' } }])
    await expect(datos(page).getByRole('button', { name: 'Agregar nota' })).toBeFocused()
  })

  test('el campo admite 300 caracteres como máximo; Cancelar no guarda', async ({ page }) => {
    const api = await entrar(page)
    await page.goto('/titular/maria')
    await datos(page).getByRole('button', { name: 'Agregar nota' }).click()
    const campo = dialogo(page).getByLabel('Nota (máximo 300 caracteres)')
    await campo.pressSequentially('x'.repeat(10))
    await campo.fill('y'.repeat(301))
    await expect(campo).toHaveAttribute('maxlength', '300')
    await dialogo(page).getByRole('button', { name: 'Cancelar' }).click()
    await expect(dialogo(page)).toHaveCount(0)
    expect(api.notas).toEqual([])
  })

  test('titular dado de baja: la nota se lee, sin Editar nota ni Agregar nota', async ({ page }) => {
    await entrar(page, conNota(NOTA, { estado: 'baja', motivoBaja: 'Se mudó' }))
    await page.goto('/titular/maria')
    await expect(nota(page)).toContainText(NOTA)
    await expect(page.getByRole('button', { name: 'Editar nota' })).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Agregar nota' })).toHaveCount(0)
  })

  test('los saltos de línea de la nota se respetan', async ({ page }) => {
    await entrar(page, conNota('Primera línea\nSegunda línea'))
    await page.goto('/titular/maria')
    await expect(nota(page).getByText('Primera línea')).toHaveCSS('white-space', 'pre-wrap')
  })
})

test.describe('AC-10: nota en el cobro', () => {
  test('destacada en /titular/:id/cobrar, después del subtítulo y antes de los TAGs', async ({ page }) => {
    await entrar(page, conNota(NOTA))
    await page.goto('/titular/maria/cobrar')
    await expect(page.getByRole('group', { name: 'TAG 10000002' })).toBeVisible()
    await expect(nota(page)).toContainText(NOTA)
    await expect(nota(page).getByRole('button')).toHaveCount(0)
    const cajaNota = (await nota(page).boundingBox())!
    const primerTag = (await page.getByRole('group', { name: 'TAG 10000001' }).boundingBox())!
    expect(cajaNota.y + cajaNota.height).toBeLessThanOrEqual(primerTag.y)
    await expect(nota(page)).toHaveCSS('border-left-width', '4px')
    await sinViolacionesGraves(page)
  })

  test('sin nota (null) el cobro no muestra nada', async ({ page }) => {
    await entrar(page)
    await page.goto('/titular/maria/cobrar')
    await expect(page.getByRole('group', { name: 'TAG 10000002' })).toBeVisible()
    await expect(nota(page)).toHaveCount(0)
  })

  test('también en el cobro que abre Agregar TAG', async ({ page }) => {
    await entrar(page, conNota(NOTA))
    await page.goto('/titular/maria/agregar-tag')
    await page.getByLabel('Número de TAG 1 (8 dígitos)').fill('10000888')
    await page.keyboard.press('Enter')
    await expect(page).toHaveURL(/\/titular\/maria\/cobrar$/)
    await expect(nota(page)).toContainText(NOTA)
  })
})
