import { expect, test, type Page } from '@playwright/test'
import { abrirFicha, buscador, cambiarA, importarTitular, pedir, sinViolacionesGraves } from './f1'

// T-55 y T-57 contra la API real con F1: "Falta dato" y Completar en línea (AC-UX-77, AC-123).

// El alta ya exige el tipo de residente: un residente sin él solo llega por la importación, que lo deja opcional.
async function residenteSinNada(page: Page) {
  const { nombre } = await importarTitular(page, ['2026-12'], 'residente')
  await abrirFicha(page, nombre)
  const titularId = page.url().split('/').at(-1)!
  const r = await pedir(page, 'POST', `/titulares/${titularId}/vehiculos`, { marcaModelo: 'Auto Demo' })
  expect(r.estado, JSON.stringify(r.cuerpo)).toBe(201)
  await cambiarA(page, 'caja.norte')
  await abrirFicha(page, nombre)
  return nombre
}

const dd = (page: Page, termino: string) => page.locator(`dt:text-is("${termino}") + dd`)

test.describe('T-55 y T-57: completar un dato vacío (API real)', () => {
  test('AC-123: el cajero completa lo vacío y no puede cambiar lo capturado; el supervisor sí edita', async ({ page }) => {
    const nombre = await residenteSinNada(page)
    await expect(dd(page, 'Residente')).toContainText('Falta dato')
    await expect(dd(page, 'Correo')).toContainText('Sin correo')
    await expect(page.getByRole('list', { name: 'Vehículos' })).toContainText('Placas: Falta dato')
    await sinViolacionesGraves(page)

    await expect(dd(page, 'Teléfono (WhatsApp)')).toHaveText('5555500313')
    await page.getByRole('button', { name: 'Completar tipo de residente' }).click()
    await page.getByLabel('tipo de residente', { exact: true }).selectOption('inquilino')
    await page.keyboard.press('Enter')
    await expect(dd(page, 'Residente')).toHaveText('Inquilino')
    await page.getByRole('button', { name: 'Completar placas' }).click()
    await page.keyboard.type('QWE-111-A')
    await page.keyboard.press('Enter')
    await expect(page.getByRole('list', { name: 'Vehículos' })).toContainText('QWE-111-A')

    // Lo capturado ya no se ofrece al cajero; el supervisor lo edita.
    await expect(page.getByRole('button', { name: 'Completar teléfono' })).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Editar' })).toHaveCount(0)
    await cambiarA(page, 'super.norte')
    await buscador(page).fill(nombre)
    await expect(page.getByRole('option').first()).toBeVisible()
    await page.keyboard.press('Enter')
    await expect(page.getByRole('heading', { name: nombre })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Completar teléfono' })).toHaveCount(0)
    await page.getByRole('button', { name: 'Editar' }).click()
    await expect(page.getByLabel('Teléfono')).toHaveValue('5555500313')
    await page.getByLabel('Teléfono').fill('5555500356')
    await page.getByRole('dialog').getByRole('button', { name: 'Guardar' }).click()
    await expect(dd(page, 'Teléfono (WhatsApp)')).toHaveText('5555500356')
  })
})
