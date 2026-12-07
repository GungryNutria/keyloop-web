import { expect, test, type Page } from '@playwright/test'
import { entrarComo, sinViolacionesGraves } from './f1'

// T-25 contra la API real con F1: alta guiada que termina en el cobro, unidad, reposición y estado de TAG.

const sufijo = () => Date.now().toString(36) + Math.floor(Math.random() * 36 ** 2).toString(36)
const numeroTag = (p: string) => p + String(Date.now() + Math.floor(Math.random() * 1000)).slice(-7)
const buscador = (page: Page) => page.getByRole('combobox', { name: 'Buscar' })

async function abrirAlta(page: Page) {
  await page.getByRole('heading', { name: 'Caja', level: 1 }).click()
  await page.keyboard.press('Alt+KeyN')
  await expect(page.getByText('Paso 1 de 4 · Titular')).toBeVisible()
}

async function crearUnidadNueva(page: Page, interior: string) {
  await page.getByLabel('Edificio o torre').fill('T25')
  await page.getByLabel('Depto o casa').fill(interior)
  await page.getByRole('button', { name: 'Crear unidad' }).click()
  await expect(page.getByRole('status').filter({ hasText: /UNO-T25-/ })).toBeVisible()
}

test.describe('T-25: alta, unidad, reposición y estado de TAG (API real)', () => {
  test('AC-52/AC-UX-34: alta de residente con unidad nueva que termina en el cobro; luego reposición', async ({ page }) => {
    await entrarComo(page, 'caja.norte')
    const nombre = `Alta ${sufijo()}`
    const tag = numeroTag('9')
    await abrirAlta(page)
    await expect(page.getByRole('button', { name: 'Personal especial' })).toHaveCount(0) // el cajero no da de alta personal especial
    await page.getByLabel('Nombre', { exact: true }).fill(nombre)
    await page.getByLabel('Teléfono').fill('55 5550 0301')
    await crearUnidadNueva(page, sufijo())
    await sinViolacionesGraves(page)
    await page.keyboard.press('Enter') // Siguiente (paso 2)
    await expect(page.getByRole('heading', { name: new RegExp(`Vehículos de ${nombre}`) })).toBeVisible()
    await page.getByRole('button', { name: 'Agregar vehículo' }).click()
    await page.getByLabel(/^Marca y modelo del vehículo 1/).fill('Sedán gris')
    await page.getByLabel(/^Placas del vehículo 1/).fill('RDM-301')
    await page.getByRole('button', { name: /^Siguiente/ }).click()
    await page.getByRole('button', { name: 'Agregar TAG' }).click()
    await page.getByLabel('Número de TAG 1 (8 dígitos)').fill(tag)
    await page.getByRole('button', { name: /^Siguiente/ }).click()
    await expect(page.getByRole('heading', { name: 'Resumen antes de guardar' })).toBeVisible()
    await expect(page.getByText(/se dan de alta junto con su primer cobro/)).toBeVisible()
    await page.getByRole('button', { name: /^Cobrar el alta/ }).click()

    // El alta se cobra: nuevo TAG por omisión (P2-11) y el total sale del servidor.
    await expect(page.getByRole('heading', { name: `Alta y cobro de ${nombre}` })).toBeVisible()
    await expect(page.getByRole('checkbox', { name: /^Cargo de TAG nuevo/ })).toBeChecked()
    await expect(page.getByRole('status', { name: /^Total \$/ })).toBeVisible()
    await expect(page.getByRole('button', { name: /^Confirmar/ })).toBeEnabled()
    await page.getByRole('heading', { name: /Alta y cobro/ }).click()
    await page.keyboard.press('Enter')
    await expect(page.getByRole('heading', { name: /^Folio \d+/ })).toBeVisible()
    await page.keyboard.press('Enter') // Siguiente

    // El titular quedó dado de alta con su TAG.
    await buscador(page).fill(nombre)
    await expect(page.getByRole('option').first()).toBeVisible()
    await page.keyboard.press('Enter')
    await expect(page.getByRole('table', { name: 'TAGs del titular' })).toContainText(tag)
    await expect(page.getByRole('button', { name: /^Cobrar/ })).toBeEnabled()

    // Reposición activa (003/REQ-26): el TAG nuevo queda activo y el anterior se cancela, sin solicitud.
    await page.getByRole('button', { name: `Reponer el TAG ${tag}` }).click()
    await expect(page.getByRole('heading', { name: 'Reposición de TAG', level: 1 })).toBeVisible()
    const nuevo = numeroTag('8')
    await page.getByLabel(new RegExp(`Número del TAG nuevo que repone al ${tag}`)).fill(nuevo)
    await expect(page.getByRole('status', { name: /^Total \$/ })).toBeVisible()
    await expect(page.getByRole('button', { name: /^Confirmar/ })).toBeEnabled()
    await page.getByRole('button', { name: /^Confirmar/ }).click()
    const que = page.getByRole('region', { name: 'Qué pasó con cada TAG' })
    await expect(que).toContainText(`${nuevo} · activo · Reemplaza a ${tag}`)
    await expect(que).toContainText('CANCELADO')
    await page.getByRole('button', { name: /^Siguiente/ }).click()
  })

  test('AC-120/AC-UX-78: un residente sin tenencia, vehículos ni TAG se guarda sin cobro y su ficha abre en Agregar TAG', async ({ page }) => {
    await entrarComo(page, 'caja.norte')
    const nombre = `Pendiente ${sufijo()}`
    await abrirAlta(page)
    await page.getByLabel('Nombre', { exact: true }).fill(nombre)
    await page.getByLabel('Teléfono').fill('5555500309') // 003/FX-6: el teléfono es obligatorio
    await crearUnidadNueva(page, sufijo())
    await page.keyboard.press('Enter')
    await expect(page.getByRole('button', { name: 'Agregar vehículo' })).toBeFocused()
    await page.keyboard.press('Tab')
    await page.keyboard.press('Enter')
    await expect(page.getByRole('button', { name: 'Agregar TAG' })).toBeFocused()
    await page.keyboard.press('Tab')
    await page.keyboard.press('Enter')
    await expect(page.getByRole('heading', { name: 'Resumen antes de guardar' })).toBeVisible()
    await expect(page.getByText('Falta dato').first()).toBeVisible()
    await expect(page.getByText(/^Sin TAG: se guarda sin cobro\./)).toBeVisible()
    await sinViolacionesGraves(page)
    await page.keyboard.press('Enter') // Guardar
    await expect(page.getByRole('status').filter({ hasText: 'Titular guardado sin TAG' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Agregar TAG' })).toBeFocused()
    await expect(page.getByText('Sin TAG: no se cobra hasta que tenga uno.')).toBeVisible()
    await expect(page.getByRole('button', { name: /^Cobrar/ })).toHaveCount(0)
    await sinViolacionesGraves(page)
  })

  test('AC-UX-11: un TAG que ya existe se avisa con el nombre de su titular y el foco va al campo; uno corto, también', async ({ page }) => {
    await entrarComo(page, 'caja.norte')
    await abrirAlta(page)
    await page.getByLabel('Nombre', { exact: true }).fill('Prueba errores')
    await page.getByLabel('Teléfono').fill('5555500301')
    await crearUnidadNueva(page, sufijo())
    await page.keyboard.press('Enter')
    await page.getByRole('button', { name: /^Siguiente/ }).click() // vehículos
    await page.getByRole('button', { name: 'Agregar TAG' }).click()
    await page.getByLabel('Número de TAG 1 (8 dígitos)').fill('1000001')
    await page.getByRole('button', { name: /^Siguiente/ }).click()
    await expect(page.getByText('Faltan dígitos: un TAG tiene 8 y escribiste 7.')).toBeVisible()
    await expect(page.getByLabel('Número de TAG 1 (8 dígitos)')).toBeFocused()
    await page.getByLabel('Número de TAG 1 (8 dígitos)').fill('10000001')
    await page.getByRole('button', { name: /^Siguiente/ }).click()
    await expect(page.getByText(/^Este TAG ya es de .*Ejemplo/)).toBeVisible()
    await sinViolacionesGraves(page)
  })

  test('AC-UX-61/62: si la unidad ya existe se avisa y se ofrece usarla', async ({ page }) => {
    await entrarComo(page, 'caja.norte')
    await abrirAlta(page)
    await page.getByLabel('Edificio o torre').fill('A')
    await page.getByLabel('Depto o casa').fill('101')
    await page.getByRole('button', { name: 'Crear unidad' }).click()
    await expect(page.getByRole('alert').filter({ hasText: 'La unidad UNO-A-101 ya existe.' })).toBeVisible()
    await page.getByRole('button', { name: 'Usar esa unidad' }).click()
    await expect(page.getByRole('status').filter({ hasText: 'UNO-A-101' })).toBeVisible()
  })

  test('AC-UX-57/36: el supervisor da de alta personal especial sin cobro, saca, reintegra y cancela un TAG con motivo', async ({ page }) => {
    await entrarComo(page, 'super.norte')
    await abrirAlta(page)
    await page.getByRole('button', { name: 'Personal especial' }).click()
    const nombre = `Oficial ${sufijo()}`
    const tag = numeroTag('7')
    await page.getByLabel('Nombre', { exact: true }).fill(nombre)
    await page.getByLabel(/^Teléfono/).fill('5555500302')
    await page.getByLabel('Dependencia o motivo').fill('Seguridad')
    await page.keyboard.press('Enter')
    await page.getByRole('button', { name: /^Siguiente/ }).click()
    await page.getByRole('button', { name: 'Agregar TAG' }).click()
    await page.getByLabel('Número de TAG 1 (8 dígitos)').fill(tag)
    await page.getByRole('button', { name: /^Siguiente/ }).click()
    await expect(page.getByText(/Sin cobro: el titular y sus TAGs se guardan ahora/)).toBeVisible()
    await page.getByRole('button', { name: /^Guardar/ }).click()
    await expect(page.getByRole('table', { name: 'TAGs del titular' })).toContainText(tag)

    await page.getByRole('button', { name: `Sacar el TAG ${tag}` }).click()
    const dialogo = page.getByRole('dialog', { name: `Sacar el TAG ${tag}` })
    await expect(dialogo.getByLabel('Motivo (obligatorio)')).toBeFocused() // el foco no está en la acción
    await expect(dialogo.getByRole('button', { name: 'Sacar TAG' })).toBeDisabled()
    await sinViolacionesGraves(page)
    await dialogo.getByLabel('Motivo (obligatorio)').fill('Sale de turno')
    await dialogo.getByRole('button', { name: 'Sacar TAG' }).click()
    await expect(page.getByRole('table', { name: 'TAGs del titular' })).toContainText('SACADO')
    await page.getByRole('button', { name: `Reintegrar el TAG ${tag}` }).click()
    await page.getByRole('dialog').getByLabel('Motivo (obligatorio)').fill('Regresa')
    await page.getByRole('dialog').getByRole('button', { name: 'Reintegrar TAG' }).click()
    await expect(page.getByRole('table', { name: 'TAGs del titular' })).not.toContainText('SACADO')
    await page.getByRole('button', { name: `Cancelar el TAG ${tag}` }).click()
    await page.getByRole('dialog').getByLabel('Motivo (obligatorio)').fill('Se perdió')
    await page.getByRole('dialog').getByRole('button', { name: 'Cancelar TAG' }).click()
    // Un TAG cancelado sale de "TAGs" y pasa a "TAGs dados de baja" (003/REQ-21).
    await expect(page.getByRole('button', { name: /^TAGs dados de baja/ })).toBeVisible()
  })

  test('El cajero no ve Sacar, Reintegrar ni Editar; sí Agregar TAG y Reponer', async ({ page }) => {
    await entrarComo(page, 'caja.norte')
    await buscador(page).fill('ejemplo')
    await expect(page.getByRole('option').first()).toBeVisible()
    await page.keyboard.press('Enter')
    await expect(page.getByRole('button', { name: 'Agregar TAG' })).toBeVisible()
    await expect(page.getByRole('button', { name: /^Reponer el TAG/ }).first()).toBeVisible()
    await expect(page.getByRole('button', { name: /^Sacar el TAG/ })).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Editar' })).toHaveCount(0)
  })

  test('Agregar TAG a un titular existente: los números van al cobro, que los da de alta', async ({ page }) => {
    await entrarComo(page, 'caja.norte')
    await buscador(page).fill('ejemplo')
    await expect(page.getByRole('option').first()).toBeVisible()
    await page.keyboard.press('Enter')
    await page.getByRole('button', { name: 'Agregar TAG' }).click()
    const tag = numeroTag('6')
    await page.getByLabel('Número de TAG 1 (8 dígitos)').fill(tag)
    await page.getByRole('button', { name: /^Cobrar/ }).click()
    await expect(page.getByRole('heading', { name: 'Venta de TAG nuevo', level: 1 })).toBeVisible()
    await expect(page.getByRole('button', { name: /^Confirmar/ })).toBeEnabled()
    await page.getByRole('button', { name: /^Confirmar/ }).click()
    await expect(page.getByRole('heading', { name: /^Folio \d+/ })).toBeVisible()
  })
})
