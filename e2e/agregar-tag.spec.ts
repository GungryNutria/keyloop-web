import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { ApiFalsa, CONTRASENA } from './api-falsa'
import { elegirMetodo } from './metodo'
import { quieto } from './quieto'

// SPEC 004, T-6 (AC-8, R-5): "Agregar TAG" elige por TAG Sin vehículo, uno del titular o un vehículo nuevo.
// El vehículo nuevo viaja en el borrador del ticket (`alta.vehiculos` + `tags[i].vehiculoIndice`); cancelar no crea nada.

async function abrirAgregarTag(page: Page) {
  const api = new ApiFalsa()
  await api.instalar(page)
  await page.goto('/entrar')
  await page.getByLabel('Usuario').fill('caja.norte')
  await page.getByLabel('Contraseña').fill(CONTRASENA)
  await page.keyboard.press('Enter')
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await page.goto('/titular/maria/agregar-tag')
  await expect(page.getByRole('heading', { name: 'Agregar TAG a María Ejemplo', level: 1 })).toBeVisible()
  return api
}

const grupo = (page: Page, n: number) => page.getByRole('group', { name: `TAG ${n}`, exact: true })
const elegirVehiculo = async (page: Page, n: number, opcion: string) => {
  await grupo(page, n).getByLabel(`Vehículo del TAG ${n} (opcional)`).click()
  await page.getByRole('option', { name: opcion }).click()
}
const confirmar = (page: Page) => page.getByRole('button', { name: /^Confirmar/ })
const escrituras = (api: ApiFalsa) => api.peticiones.filter((p) => !p.startsWith('GET ') && !p.includes('/vista-previa') && !p.startsWith('POST /api/v1/sesion'))

test('las opciones: Sin vehículo, los del titular y Nuevo vehículo (marca o placas)', async ({ page }) => {
  await abrirAgregarTag(page)
  await expect(page.getByText('Los TAGs nuevos y sus vehículos nuevos se dan de alta junto con su cobro; si no se confirma, no se guarda nada.')).toBeVisible()
  await expect(grupo(page, 1).getByLabel('Vehículo del TAG 1 (opcional)')).toHaveText('Sin vehículo')
  await grupo(page, 1).getByLabel('Vehículo del TAG 1 (opcional)').click()
  await expect(page.getByRole('option')).toHaveText(['Sin vehículo', 'Versa gris · ABC-123', 'Aveo rojo · XYZ-456', 'Nuevo vehículo (marca o placas)'])
  await page.keyboard.press('Escape')
  // Esc en la lista solo la cierra: no sale de la pantalla.
  await expect(page).toHaveURL(/\/agregar-tag$/)
  await expect(grupo(page, 1).getByLabel('Marca y modelo')).toHaveCount(0)
  await quieto(page)
  const r = await new AxeBuilder({ page }).analyze()
  expect(r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'), JSON.stringify(r.violations.map((v) => v.id))).toEqual([])
})

test('AC-8: vehículo nuevo sin marca ni placas no avanza; el error va en Marca y modelo con el foco', async ({ page }) => {
  const api = await abrirAgregarTag(page)
  await grupo(page, 1).getByLabel('Número de TAG 1 (8 dígitos)').fill('10000888')
  await elegirVehiculo(page, 1, 'Nuevo vehículo (marca o placas)')
  await page.getByRole('button', { name: /^Cobrar/ }).click()
  await expect(grupo(page, 1).getByRole('alert')).toHaveText('Escribe la marca o las placas, o elige otro vehículo.')
  await expect(grupo(page, 1).getByLabel('Marca y modelo')).toBeFocused()
  await expect(page).toHaveURL(/\/agregar-tag$/)
  expect(escrituras(api)).toEqual([])
})

test('AC-8: POST /tickets lleva alta.vehiculos=[{marcaModelo}] y tags[0].vehiculoIndice=0; otro TAG con vehículo del titular lleva vehiculoId', async ({ page }) => {
  const api = await abrirAgregarTag(page)
  await grupo(page, 1).getByLabel('Número de TAG 1 (8 dígitos)').fill('10000888')
  await elegirVehiculo(page, 1, 'Nuevo vehículo (marca o placas)')
  await grupo(page, 1).getByLabel('Marca y modelo').fill('  Sentra azul ')
  await page.getByRole('button', { name: '+ Agregar otro TAG' }).click()
  await grupo(page, 2).getByLabel('Número de TAG 2 (8 dígitos)').fill('10000889')
  await elegirVehiculo(page, 2, 'Versa gris · ABC-123')
  await page.getByRole('button', { name: /^Cobrar/ }).click()
  await expect(page).toHaveURL(/\/titular\/maria\/cobrar$/)
  expect(api.tickets).toHaveLength(0)
  await elegirMetodo(page)
  await confirmar(page).click()
  await expect(page).toHaveURL(/\/ticket\/t1/)
  const cuerpo = api.tickets[0] as { titularId: string; alta: { vehiculos: unknown[]; tags: unknown[] } }
  expect(cuerpo.titularId).toBe('maria')
  expect(cuerpo.alta.vehiculos).toEqual([{ marcaModelo: 'Sentra azul' }])
  expect(cuerpo.alta.tags).toEqual([{ numero: '10000888', vehiculoIndice: 0 }, { numero: '10000889', vehiculoId: 'vm1' }])
})

test('AC-8: con placas solas también vale; Sin vehículo no manda vehículos', async ({ page }) => {
  const api = await abrirAgregarTag(page)
  await grupo(page, 1).getByLabel('Número de TAG 1 (8 dígitos)').fill('10000888')
  await elegirVehiculo(page, 1, 'Nuevo vehículo (marca o placas)')
  await grupo(page, 1).getByLabel('Placas').fill('NUE-001')
  await page.getByRole('button', { name: '+ Agregar otro TAG' }).click()
  await grupo(page, 2).getByLabel('Número de TAG 2 (8 dígitos)').fill('10000889')
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/\/titular\/maria\/cobrar$/)
  await elegirMetodo(page)
  await confirmar(page).click()
  await expect(page).toHaveURL(/\/ticket\/t1/)
  const cuerpo = api.tickets[0] as { alta: { vehiculos: unknown[]; tags: unknown[] } }
  expect(cuerpo.alta.vehiculos).toEqual([{ placas: 'NUE-001' }])
  expect(cuerpo.alta.tags).toEqual([{ numero: '10000888', vehiculoIndice: 0 }, { numero: '10000889' }])
})

test('AC-8: cancelar en Agregar TAG o en el cobro no hace ningún POST', async ({ page }) => {
  const api = await abrirAgregarTag(page)
  await grupo(page, 1).getByLabel('Número de TAG 1 (8 dígitos)').fill('10000888')
  await elegirVehiculo(page, 1, 'Nuevo vehículo (marca o placas)')
  await grupo(page, 1).getByLabel('Marca y modelo').fill('Sentra azul')
  await page.getByRole('button', { name: /^Cancelar/ }).click()
  await expect(page).toHaveURL(/\/titular\/maria$/)
  expect(escrituras(api)).toEqual([])

  // Ahora hasta el cobro, y ahí se cancela.
  await page.goto('/titular/maria/agregar-tag')
  await grupo(page, 1).getByLabel('Número de TAG 1 (8 dígitos)').fill('10000888')
  await elegirVehiculo(page, 1, 'Nuevo vehículo (marca o placas)')
  await grupo(page, 1).getByLabel('Marca y modelo').fill('Sentra azul')
  await page.getByRole('button', { name: /^Cobrar/ }).click()
  await expect(page).toHaveURL(/\/titular\/maria\/cobrar$/)
  await page.getByRole('region', { name: 'Vista previa del cobro' }).getByRole('button', { name: /^Cancelar/ }).click()
  await expect(page).toHaveURL(/\/titular\/maria$/)
  expect(api.tickets).toEqual([])
  expect(escrituras(api)).toEqual([])
})
