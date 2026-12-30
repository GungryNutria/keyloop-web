import { expect, test, type Page } from '@playwright/test'
import { abrirCancelar, abrirFicha, altaCobrada, cambiarA, elegirTipoResidente, entrarComo, importarTitular, numeroTag, pasarDocumentos, sinViolacionesGraves, sufijo } from './f1'
import { elegirMetodo } from '../metodo'

// T-25 contra la API real con F1: alta guiada que termina en el cobro, unidad, reposición y estado de TAG.

const buscador = (page: Page) => page.getByRole('combobox', { name: 'Buscar' })

async function abrirAlta(page: Page) {
  await page.getByRole('heading', { name: 'Caja', level: 1 }).click()
  await page.keyboard.press('Alt+KeyN')
  // Con almacén de documentos (spec 050), 6 pasos, o 5 si la API no pide firmas; 4 sin él.
  await expect(page.getByText(/^Paso 1 de [456] · Titular$/)).toBeVisible()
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
    await elegirTipoResidente(page)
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
    await pasarDocumentos(page)
    await expect(page.getByText(/se dan de alta junto con su primer cobro/)).toBeVisible()
    await page.getByRole('button', { name: /^Cobrar el alta/ }).click()

    // El alta se cobra: nuevo TAG por omisión (P2-11) y el total sale del servidor.
    await expect(page.getByRole('heading', { name: `Alta y cobro de ${nombre}` })).toBeVisible()
    await expect(page.getByRole('checkbox', { name: /^Cargo de TAG nuevo/ })).toBeChecked()
    await expect(page.getByRole('status', { name: /^Total \$/ })).toBeVisible()
    await elegirMetodo(page)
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
    await elegirMetodo(page)
    await expect(page.getByRole('button', { name: /^Confirmar/ })).toBeEnabled()
    await page.getByRole('button', { name: /^Confirmar/ }).click()
    const que = page.getByRole('region', { name: 'Qué pasó con cada TAG' })
    await expect(que).toContainText(`${nuevo} · activo · Reemplaza a ${tag}`)
    await expect(que).toContainText('CANCELADO')
    await page.getByRole('button', { name: /^Siguiente/ }).click()
  })

  test('AC-120/AC-UX-78: un residente sin vehículos ni TAG se guarda sin cobro y su ficha abre en Agregar TAG', async ({ page }) => {
    await entrarComo(page, 'caja.norte')
    const nombre = `Pendiente ${sufijo()}`
    await abrirAlta(page)
    await page.getByLabel('Nombre', { exact: true }).fill(nombre)
    await page.getByLabel('Teléfono').fill('5555500309') // 003/FX-6: el teléfono es obligatorio
    await elegirTipoResidente(page)
    await crearUnidadNueva(page, sufijo())
    await page.keyboard.press('Enter')
    await expect(page.getByRole('button', { name: 'Agregar vehículo' })).toBeFocused()
    await page.keyboard.press('Tab')
    await page.keyboard.press('Enter')
    await expect(page.getByRole('button', { name: 'Agregar TAG' })).toBeFocused()
    await page.keyboard.press('Tab')
    await page.keyboard.press('Enter')
    await pasarDocumentos(page)
    await expect(page.locator('dl')).toContainText('Propietario')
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
    await elegirTipoResidente(page)
    await crearUnidadNueva(page, sufijo())
    await page.keyboard.press('Enter')
    await page.getByRole('button', { name: /^Siguiente/ }).click() // vehículos
    await page.getByRole('button', { name: 'Agregar TAG' }).click()
    await page.getByLabel('Número de TAG 1 (8 dígitos)').fill('1000001')
    await page.getByRole('button', { name: /^Siguiente/ }).click()
    await expect(page.getByText('Faltan dígitos: un TAG tiene 8 y escribiste 7.')).toBeVisible()
    await expect(page.getByLabel('Número de TAG 1 (8 dígitos)')).toBeFocused()
    await page.getByLabel('Número de TAG 1 (8 dígitos)').fill('10000001')
    await expect(page.getByText(/^El TAG \d{8} ya existe y es de .*Ejemplo/)).toBeVisible()
    await expect(page.getByRole('button', { name: /^Siguiente/ })).toBeDisabled()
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

  test('AC-UX-57/36: el supervisor da de alta personal especial con su entrega en $0 (spec 042), cancela y reactiva un TAG con motivo (spec 017: sin Sacar ni Reintegrar)', async ({ page }) => {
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
    await pasarDocumentos(page, false)
    await expect(page.getByText('Personal especial, sin cobro. Al registrar la entrega se guarda todo y sale un ticket en $0.00.')).toBeVisible()
    await page.getByRole('button', { name: /^Ir a la entrega/ }).click()
    await expect(page.getByRole('heading', { level: 1, name: `Entrega de TAG a ${nombre}` })).toBeVisible()
    await page.getByRole('button', { name: /^Registrar entrega/ }).click()
    await expect(page.getByRole('heading', { name: /^Folio \d+/ })).toBeVisible()
    await page.keyboard.press('Enter') // Siguiente
    await abrirFicha(page, nombre)
    await expect(page.getByRole('table', { name: 'TAGs del titular' })).toContainText(tag)

    await expect(page.getByRole('button', { name: /^(Sacar|Reintegrar) el TAG/ })).toHaveCount(0)
    await abrirCancelar(page, tag)
    const dialogo = page.getByRole('dialog', { name: `Cancelar el TAG ${tag}` })
    await expect(dialogo.getByLabel('Motivo (obligatorio)')).toBeFocused() // el foco no está en la acción
    await expect(dialogo.getByRole('button', { name: 'Cancelar TAG' })).toBeDisabled()
    await sinViolacionesGraves(page)
    await dialogo.getByLabel('Motivo (obligatorio)').fill('Sale de turno')
    await dialogo.getByRole('button', { name: 'Cancelar TAG' }).click()
    // Un TAG cancelado sale de "TAGs" y pasa a "Dados de baja (N)" (003/REQ-21); de ahí se reactiva (spec 017, S-4).
    await page.getByRole('button', { name: /^Dados de baja/ }).click()
    await page.getByRole('button', { name: `Reactivar el TAG ${tag}` }).click()
    await page.getByRole('dialog').getByLabel('Motivo (obligatorio)').fill('Regresa de turno')
    await page.getByRole('dialog').getByRole('button', { name: 'Reactivar TAG' }).click()
    await expect(page.getByText(`Se reactivó el TAG ${tag}.`)).toBeVisible()
    await expect(page.getByRole('table', { name: 'TAGs del titular' })).toContainText(tag)
  })

  test('El cajero no ve Cancelar ni Editar; sí Agregar TAG y Reponer', async ({ page }) => {
    await entrarComo(page, 'caja.norte')
    await buscador(page).fill('ejemplo')
    await expect(page.getByRole('option').first()).toBeVisible()
    await page.keyboard.press('Enter')
    await expect(page.getByRole('button', { name: 'Agregar TAG' })).toBeVisible()
    await expect(page.getByRole('button', { name: /^Reponer el TAG/ }).first()).toBeVisible()
    await expect(page.getByRole('button', { name: /^Más acciones del TAG/ })).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Editar' })).toHaveCount(0)
  })

  test('Agregar TAG a un titular existente: los números van al cobro, que los da de alta', async ({ page }) => {
    test.setTimeout(60_000)
    await entrarComo(page, 'caja.norte')
    // Un titular propio y al corriente: con uno compartido, el cobro depende de si otra prueba ya le cobró lo vencido.
    const { nombre } = await altaCobrada(page)
    await abrirFicha(page, nombre)
    await page.getByRole('button', { name: 'Agregar TAG' }).click()
    const tag = numeroTag('6')
    await page.getByLabel('Número de TAG 1 (8 dígitos)').fill(tag)
    await page.getByRole('button', { name: /^Cobrar/ }).click()
    await expect(page.getByRole('heading', { name: 'Venta de TAG nuevo', level: 1 })).toBeVisible()
    await elegirMetodo(page)
    await expect(page.getByRole('button', { name: /^Confirmar/ })).toBeEnabled()
    await page.getByRole('button', { name: /^Confirmar/ }).click()
    await expect(page.getByRole('heading', { name: /^Folio \d+/ })).toBeVisible()
  })

  test('Spec 026: Agregar TAG a un titular con un TAG vencido y otro al corriente trae solo el vencido y lo cobra junto con el nuevo', async ({ page }) => {
    test.setTimeout(90_000)
    const { nombre, tags: [vencido, alCorriente] } = await importarTitular(page, ['2026-09', '2026-12'])
    await cambiarA(page, 'caja.norte')
    const llegarAlCobro = async () => {
      await abrirFicha(page, nombre)
      await page.getByRole('button', { name: 'Agregar TAG' }).click()
      await page.getByLabel('Número de TAG 1 (8 dígitos)').fill(nuevo)
      await page.getByRole('button', { name: /^Cobrar/ }).click()
      await expect(page.getByText('Un ticket es de un solo titular. Ya trae su TAG que debe, con los meses propuestos.')).toBeVisible()
    }
    const nuevo = numeroTag('6')
    await llegarAlCobro()
    const confirmar = page.getByRole('button', { name: /^Confirmar/ })
    await expect(page.getByRole('group', { name: `TAG ${alCorriente}`, exact: true })).toHaveCount(0)
    await elegirMetodo(page)
    await expect(confirmar).toBeEnabled()
    // Sin lo vencido, la API lo rechaza.
    await page.getByRole('button', { name: `Quitar el TAG ${vencido} del ticket` }).click()
    await expect(page.getByRole('alert')).toContainText('Tiene pagos vencidos: para dar de alta otro TAG, incluye en este cobro lo que debe')
    await expect(confirmar).toBeDisabled()
    await page.getByRole('button', { name: /^Cancelar/ }).click()
    await llegarAlCobro()
    await elegirMetodo(page)
    await expect(confirmar).toBeEnabled()
    await confirmar.click()
    await expect(page.getByRole('heading', { name: /^Folio \d+/ })).toBeVisible()
    const que = page.getByRole('region', { name: 'Qué pasó con cada TAG' })
    await expect(que).toContainText(nuevo)
    // El mismo ticket pagó lo vencido.
    await abrirFicha(page, nombre)
    const fila = page.getByRole('table', { name: 'TAGs del titular' }).getByRole('row', { name: new RegExp(vencido!) })
    await expect(fila).toContainText('dic 2026')
    await expect(fila).toContainText('Al corriente')
  })
})
