import { expect, test, type Page } from '@playwright/test'
import { buscador, cambiarA, entrarComo, sinViolacionesGraves, sufijo } from './f1'

// T-55 y T-57 contra la API real con F1: "Falta dato" y Completar en línea (AC-UX-77, AC-123).

async function altaSinNada(page: Page) {
  const nombre = `Completar ${sufijo()}`
  await page.getByRole('heading', { name: /Buscar un titular/ }).click()
  await page.keyboard.press('Alt+KeyN')
  await page.getByLabel('Nombre', { exact: true }).fill(nombre)
  await page.getByLabel('Edificio o torre').fill('T55')
  await page.getByLabel('Depto o casa').fill(sufijo())
  await page.getByRole('button', { name: 'Crear unidad' }).click()
  await expect(page.getByRole('status').filter({ hasText: /UNO-T55-/ })).toBeVisible()
  await page.keyboard.press('Enter')
  await page.getByRole('button', { name: 'Agregar vehículo' }).click()
  await page.getByLabel(/^Marca y modelo del vehículo 1/).fill('Auto Demo')
  await page.getByRole('button', { name: /^Siguiente/ }).click() // TAGs
  await page.getByRole('button', { name: /^Siguiente/ }).click() // resumen
  await page.getByRole('button', { name: /^Guardar/ }).click()
  await expect(page.getByRole('heading', { name: nombre })).toBeVisible()
  return nombre
}

const dd = (page: Page, termino: string) => page.locator(`dt:text-is("${termino}") + dd`)

test.describe('T-55 y T-57: completar un dato vacío (API real)', () => {
  test('AC-123: el cajero completa lo vacío y no puede cambiar lo capturado; el supervisor sí edita', async ({ page }) => {
    await entrarComo(page, 'caja.norte')
    const nombre = await altaSinNada(page)
    await expect(dd(page, 'Celular')).toContainText('Falta dato')
    await expect(dd(page, 'Tenencia')).toContainText('Falta dato')
    await expect(dd(page, 'Correo')).toContainText('Sin correo')
    await expect(page.getByRole('list', { name: 'Vehículos' })).toContainText('Placas: Falta dato')
    await sinViolacionesGraves(page)

    await page.getByRole('button', { name: 'Completar celular' }).click()
    await page.keyboard.type('871000006')
    await page.keyboard.press('Enter')
    await expect(page.getByRole('alert').filter({ hasText: /10 dígitos/ })).toBeVisible()
    await page.keyboard.type('0')
    await page.keyboard.press('Enter')
    await expect(dd(page, 'Celular')).toHaveText('8710000060')
    await expect(page.getByRole('button', { name: 'Completar tenencia' })).toBeFocused()
    await page.keyboard.press('Enter')
    await page.getByLabel('tenencia', { exact: true }).selectOption('inquilino')
    await page.keyboard.press('Enter')
    await expect(dd(page, 'Tenencia')).toHaveText('Inquilino')
    await page.getByRole('button', { name: 'Completar placas' }).click()
    await page.keyboard.type('QWE-111-A')
    await page.keyboard.press('Enter')
    await expect(page.getByRole('list', { name: 'Vehículos' })).toContainText('QWE-111-A')

    // Lo capturado ya no se ofrece al cajero; el supervisor lo edita.
    await expect(page.getByRole('button', { name: 'Completar celular' })).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Editar' })).toHaveCount(0)
    await cambiarA(page, 'super.norte')
    await buscador(page).fill(nombre)
    await expect(page.getByRole('option').first()).toBeVisible()
    await page.keyboard.press('Enter')
    await expect(page.getByRole('heading', { name: nombre })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Completar celular' })).toHaveCount(0)
    await page.getByRole('button', { name: 'Editar' }).click()
    await expect(page.getByLabel('Celular (opcional, 10 dígitos)')).toHaveValue('8710000060')
    await page.getByLabel('Celular (opcional, 10 dígitos)').fill('')
    await page.getByRole('dialog').getByRole('button', { name: 'Guardar' }).click()
    await expect(dd(page, 'Celular')).toContainText('Falta dato') // vaciar un dato lo vuelve a marcar
  })
})
