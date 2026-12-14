import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { ApiFalsa, CONTRASENA } from './api-falsa'

// SPEC 004, T-5 (AC-6, R-3): Configuración > Calles con editar y eliminar; el 409 CALLE_CON_UNIDADES se ve
// en un `role=alert`. API simulada.

const CALLES = [
  { id: 'c1', nombre: 'Calle Uno', claveCorta: 'UNO' },
  { id: 'c2', nombre: 'Robles', claveCorta: 'ROB' },
  { id: 'c3', nombre: 'Paseo de los Fresnos', claveCorta: 'FRE' },
]

async function abrirCalles(page: Page, ajustar?: (api: ApiFalsa) => void) {
  const api = new ApiFalsa()
  api.calles = CALLES.map((c) => ({ ...c }))
  ajustar?.(api)
  await api.instalar(page)
  await page.goto('/')
  await page.getByLabel('Usuario').fill('admin.demo')
  await page.getByLabel('Contraseña').fill(CONTRASENA)
  await page.keyboard.press('Enter')
  await expect(page.getByRole('heading', { name: 'Elegir privada' })).toBeVisible()
  await page.keyboard.press('Enter')
  await expect(page.getByLabel('Buscar', { exact: true })).toBeVisible()
  await page.goto('/configuracion/calles')
  await expect(tabla(page)).toBeVisible()
  return api
}

const tabla = (page: Page) => page.getByRole('table', { name: 'Calles' })
const fila = (page: Page, nombre: string) => tabla(page).getByRole('row').filter({ has: page.getByRole('cell', { name: nombre, exact: true }) })
const panelEditar = (page: Page, nombre: string) => page.getByRole('region', { name: `Editar la calle ${nombre}` })
const panelEliminar = (page: Page, nombre: string) => page.getByRole('region', { name: `Eliminar la calle ${nombre}` })
const aviso = (page: Page, texto: string) => page.getByRole('status').filter({ hasText: texto })

async function sinViolacionesGraves(page: Page) {
  const r = await new AxeBuilder({ page }).analyze()
  expect(r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'), JSON.stringify(r.violations.map((v) => v.id))).toEqual([])
}

test.describe('AC-6: lista de calles', () => {
  test('tabla Nombre · Clave corta · Acciones, con Editar y Eliminar nombrados por la calle', async ({ page }) => {
    await abrirCalles(page)
    await expect(tabla(page).getByRole('columnheader')).toHaveText(['Nombre', 'Clave corta', 'Acciones'])
    await expect(tabla(page).getByRole('row')).toHaveCount(4)
    await expect(fila(page, 'Robles')).toContainText('ROB')
    await expect(page.getByRole('button', { name: 'Editar la calle Robles' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Eliminar la calle Robles' })).toBeVisible()
    await expect(page.getByText('Solo se elimina una calle sin unidades. La clave corta no cambia si la calle ya tiene unidades.')).toBeVisible()
    await sinViolacionesGraves(page)
  })
})

test.describe('AC-6: editar', () => {
  test('el PATCH lleva solo el nombre si solo cambió el nombre; aviso "Calle guardada"', async ({ page }) => {
    const api = await abrirCalles(page)
    await page.getByRole('button', { name: 'Editar la calle Robles' }).click()
    const panel = panelEditar(page, 'Robles')
    await expect(panel).toBeVisible()
    await expect(fila(page, 'Robles')).toContainText('Editando')
    await expect(page.getByRole('region', { name: 'Nueva calle' })).toHaveCount(0)
    // Sin cambios no se guarda.
    await expect(panel.getByRole('button', { name: /Guardar cambios/ })).toBeDisabled()
    await panel.getByLabel('Nombre').fill('Robles Norte')
    await panel.getByRole('button', { name: /Guardar cambios/ }).click()
    await expect(aviso(page, 'Calle guardada')).toBeVisible()
    expect(api.callesEditadas).toEqual([{ id: 'c2', cuerpo: { nombre: 'Robles Norte' } }])
    await expect(fila(page, 'Robles Norte')).toContainText('ROB')
    await expect(panel).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Editar la calle Robles Norte' })).toBeFocused()
  })

  test('la clave va en mayúsculas y sin espacios; Enter guarda', async ({ page }) => {
    const api = await abrirCalles(page)
    await page.getByRole('button', { name: 'Editar la calle Robles' }).click()
    const panel = panelEditar(page, 'Robles')
    await panel.getByLabel('Clave corta (para la clave de la unidad)').fill(' rbl ')
    await page.keyboard.press('Enter')
    await expect(aviso(page, 'Calle guardada')).toBeVisible()
    expect(api.callesEditadas).toEqual([{ id: 'c2', cuerpo: { claveCorta: 'RBL' } }])
  })

  test('409 al cambiar la clave de una calle con unidades: alerta junto a Clave corta; Esc cancela sin guardar', async ({ page }) => {
    const api = await abrirCalles(page, (a) => { a.unidadesPorCalle = { c2: 3 } })
    await page.getByRole('button', { name: 'Editar la calle Robles' }).click()
    const panel = panelEditar(page, 'Robles')
    const clave = panel.getByLabel('Clave corta (para la clave de la unidad)')
    await clave.fill('RBL')
    await panel.getByRole('button', { name: /Guardar cambios/ }).click()
    await expect(panel.getByRole('alert')).toHaveText('La calle Robles tiene 3 unidades; no se puede cambiar su clave corta. El nombre sí se puede cambiar.')
    await expect(clave).toBeFocused()
    await expect(fila(page, 'Robles')).toContainText('ROB')
    await sinViolacionesGraves(page)
    await page.keyboard.press('Escape')
    await expect(panel).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Editar la calle Robles' })).toBeFocused()
    expect(api.callesEditadas).toHaveLength(1)
  })

  test('409 con 1 unidad dice "1 unidad"', async ({ page }) => {
    await abrirCalles(page, (a) => { a.unidadesPorCalle = { c2: 1 } })
    await page.getByRole('button', { name: 'Editar la calle Robles' }).click()
    const panel = panelEditar(page, 'Robles')
    await panel.getByLabel('Clave corta (para la clave de la unidad)').fill('RBL')
    await page.keyboard.press('Enter')
    await expect(panel.getByRole('alert')).toHaveText('La calle Robles tiene 1 unidad; no se puede cambiar su clave corta. El nombre sí se puede cambiar.')
  })

  test('409 sin detalles.unidades: se muestra el mensaje de la API', async ({ page }) => {
    await abrirCalles(page, (a) => { a.unidadesPorCalle = { c2: 2 }; a.sinDetalleUnidades = true })
    await page.getByRole('button', { name: 'Editar la calle Robles' }).click()
    const panel = panelEditar(page, 'Robles')
    await panel.getByLabel('Clave corta (para la clave de la unidad)').fill('RBL')
    await page.keyboard.press('Enter')
    await expect(panel.getByRole('alert')).toHaveText('La calle tiene 2 unidades: no se puede cambiar su clave corta.')
  })
})

test.describe('AC-6: eliminar', () => {
  test('confirmación con el foco en Volver; al eliminar la calle sale de la lista y avisa "Calle eliminada"', async ({ page }) => {
    const api = await abrirCalles(page)
    await page.getByRole('button', { name: 'Eliminar la calle Robles' }).click()
    const panel = panelEliminar(page, 'Robles')
    await expect(panel).toContainText('Deja de aparecer aquí y al crear unidades. Se puede crear otra calle con el mismo nombre.')
    await expect(panel.getByRole('button', { name: 'Volver' })).toBeFocused()
    await panel.getByRole('button', { name: /^Eliminar/ }).click()
    await expect(aviso(page, 'Calle eliminada')).toBeVisible()
    expect(api.callesDeBaja).toEqual(['c2'])
    await expect(fila(page, 'Robles')).toHaveCount(0)
    await expect(tabla(page).getByRole('row')).toHaveCount(3)
    await expect(panel).toHaveCount(0)
  })

  test('Volver no elimina nada', async ({ page }) => {
    const api = await abrirCalles(page)
    await page.getByRole('button', { name: 'Eliminar la calle Robles' }).click()
    await panelEliminar(page, 'Robles').getByRole('button', { name: 'Volver' }).click()
    await expect(panelEliminar(page, 'Robles')).toHaveCount(0)
    expect(api.callesDeBaja).toEqual([])
    await expect(tabla(page).getByRole('row')).toHaveCount(4)
  })

  test('409 al eliminar una calle con unidades: alerta en la confirmación y la calle sigue', async ({ page }) => {
    await abrirCalles(page, (a) => { a.unidadesPorCalle = { c2: 3 } })
    await page.getByRole('button', { name: 'Eliminar la calle Robles' }).click()
    const panel = panelEliminar(page, 'Robles')
    await panel.getByRole('button', { name: /^Eliminar/ }).click()
    await expect(panel.getByRole('alert')).toHaveText('La calle Robles tiene 3 unidades; no se puede eliminar. Solo se elimina una calle sin unidades.')
    await expect(fila(page, 'Robles')).toBeVisible()
    await sinViolacionesGraves(page)
  })
})
