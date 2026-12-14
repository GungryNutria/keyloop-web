import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { ApiFalsa, CONTRASENA } from './api-falsa'

// SPEC 004 (R de "auto nuevo al agregar TAG") en el cobro: la tarjeta "TAG nuevo" ofrece "Nuevo vehículo (marca o placas)"
// como "Agregar TAG". El vehículo viaja en el borrador (`alta.vehiculos` + `tags[i].vehiculoIndice`) y se crea con el ticket.

async function abrirCobro(page: Page) {
  const api = new ApiFalsa()
  await api.instalar(page)
  await page.goto('/entrar')
  await page.getByLabel('Usuario').fill('caja.norte')
  await page.getByLabel('Contraseña').fill(CONTRASENA)
  await page.keyboard.press('Enter')
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await page.goto('/titular/maria/cobrar')
  await expect(page.getByRole('group', { name: 'TAG 10000002' })).toBeVisible()
  return api
}

const NUMERO = 'Número del TAG nuevo (8 dígitos)'
const NUEVO_VEHICULO = 'Nuevo vehículo (marca o placas)'
const tarjeta = (page: Page, n: number) => page.getByRole('group', { name: `TAG nuevo ${n}`, exact: true })
const talon = (page: Page) => page.getByRole('region', { name: 'Vista previa del cobro' })
const confirmar = (page: Page) => page.getByRole('button', { name: /^Confirmar/ })
const elegirVehiculo = async (page: Page, n: number, opcion: string) => {
  await tarjeta(page, n).getByLabel('Vehículo (opcional)').click()
  await page.getByRole('option', { name: opcion }).click()
}
const agregarTag = async (page: Page, n: number, numero: string) => {
  await page.getByRole('button', { name: 'Agregar TAG nuevo' }).click()
  await tarjeta(page, n).getByLabel(NUMERO).fill(numero)
}
const sinFallasGraves = async (page: Page) => {
  // Con el talón ya calculado: mientras recalcula, Confirmar está deshabilitado (gris sobre gris) y axe lo reporta.
  await expect(talon(page).locator('[aria-busy="false"]')).toHaveCount(1)
  await expect(confirmar(page)).toBeEnabled()
  const r = await new AxeBuilder({ page }).analyze()
  expect(r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'), JSON.stringify(r.violations.map((v) => v.id))).toEqual([])
}

test('las opciones son las de "Agregar TAG"; el vehículo nuevo abre Marca y modelo y Placas y va al encabezado de la tarjeta', async ({ page }) => {
  await abrirCobro(page)
  await agregarTag(page, 1, '10000888')
  await tarjeta(page, 1).getByLabel('Vehículo (opcional)').click()
  await expect(page.getByRole('option')).toHaveText(['Sin vehículo', 'Versa gris · ABC-123', 'Aveo rojo · XYZ-456', NUEVO_VEHICULO])
  await page.keyboard.press('Escape')
  // Esc en la lista solo la cierra: el cobro sigue abierto.
  await expect(page).toHaveURL(/\/titular\/maria\/cobrar$/)
  await expect(tarjeta(page, 1).getByLabel('Marca y modelo')).toHaveCount(0)

  await elegirVehiculo(page, 1, NUEVO_VEHICULO)
  await expect(tarjeta(page, 1).getByLabel('Vehículo (opcional)')).toHaveText(NUEVO_VEHICULO)
  await tarjeta(page, 1).getByLabel('Marca y modelo').fill('Sentra azul')
  await tarjeta(page, 1).getByLabel('Placas').fill('NUE-001')
  await expect(tarjeta(page, 1)).toContainText('Sentra azul · NUE-001')
  await sinFallasGraves(page)
})

test('dos TAGs nuevos con su propio vehículo nuevo: el POST /tickets lleva alta.vehiculos y vehiculoIndice', async ({ page }) => {
  const api = await abrirCobro(page)
  await agregarTag(page, 1, '10000888')
  await elegirVehiculo(page, 1, NUEVO_VEHICULO)
  await tarjeta(page, 1).getByLabel('Marca y modelo').fill('  Sentra azul ')
  await agregarTag(page, 2, '10000889')
  await elegirVehiculo(page, 2, NUEVO_VEHICULO)
  await tarjeta(page, 2).getByLabel('Placas').fill('NUE-001')
  await agregarTag(page, 3, '10000890')
  await elegirVehiculo(page, 3, 'Aveo rojo · XYZ-456')
  await expect(tarjeta(page, 2)).toContainText('NUE-001')
  await expect(talon(page)).toContainText('TAG nuevo 10000888, 10000889, 10000890')
  await expect(talon(page).getByRole('status', { name: /^Total \$/ })).toBeVisible()
  expect(api.tickets).toHaveLength(0)

  await confirmar(page).click()
  await expect(page).toHaveURL(/\/ticket\/t1/)
  expect(api.tickets).toEqual([{
    titularId: 'maria',
    alta: {
      vehiculos: [{ marcaModelo: 'Sentra azul' }, { placas: 'NUE-001' }],
      tags: [{ numero: '10000888', vehiculoIndice: 0 }, { numero: '10000889', vehiculoIndice: 1 }, { numero: '10000890', vehiculoId: 'vm2' }],
    },
    metodo: 'efectivo',
    renglones: [
      { tagId: 'tm1', esquema: 'mensual', meses: 1 },
      { tagId: 'tm2', esquema: 'mensual', meses: 3 },
      { tagIndiceAlta: 0, esquema: 'mensual', meses: 1 },
      { tagIndiceAlta: 1, esquema: 'mensual', meses: 1 },
      { tagIndiceAlta: 2, esquema: 'mensual', meses: 1 },
    ],
    extras: { nuevoTag: 3 },
    totalEsperadoCentavos: expect.any(Number),
  }])
})

test('vehículo nuevo sin marca ni placas no confirma: el error va en Marca y modelo con el foco', async ({ page }) => {
  const api = await abrirCobro(page)
  const cuerpos: { alta?: { vehiculos?: unknown[] } }[] = []
  page.on('request', (r) => { if (r.url().endsWith('/api/v1/cobro/vista-previa')) cuerpos.push(r.postDataJSON()) })
  await agregarTag(page, 1, '10000888')
  await elegirVehiculo(page, 1, NUEVO_VEHICULO)
  // Mientras no tenga marca ni placas no viaja: el talón calcula el total igual y Confirmar lleva al campo pendiente.
  await expect(talon(page).getByRole('status', { name: /^Total \$/ })).toBeVisible()
  await expect(tarjeta(page, 1).getByRole('alert')).toHaveCount(0)
  await confirmar(page).click()
  await expect(tarjeta(page, 1).getByRole('alert')).toHaveText('Escribe la marca o las placas, o elige otro vehículo.')
  await expect(tarjeta(page, 1).getByLabel('Marca y modelo')).toBeFocused()
  await expect(tarjeta(page, 1).getByLabel('Marca y modelo')).toHaveAttribute('aria-invalid', 'true')
  await expect(tarjeta(page, 1).getByLabel('Placas')).toHaveAttribute('aria-invalid', 'true')
  await sinFallasGraves(page)
  expect(api.tickets).toHaveLength(0)
  expect(cuerpos.some((c) => c.alta?.vehiculos)).toBe(false)

  // Al escribir las placas el error se va y el ticket se confirma con el vehículo.
  await tarjeta(page, 1).getByLabel('Placas').fill('NUE-001')
  await expect(tarjeta(page, 1).getByRole('alert')).toHaveCount(0)
  await confirmar(page).click()
  await expect(page).toHaveURL(/\/ticket\/t1/)
  expect((api.tickets[0] as { alta: unknown }).alta).toEqual({ vehiculos: [{ placas: 'NUE-001' }], tags: [{ numero: '10000888', vehiculoIndice: 0 }] })
})

test('marca de más de 80 caracteres: el talón muestra el error de la API, como al venir de "Agregar TAG"', async ({ page }) => {
  const api = await abrirCobro(page)
  await agregarTag(page, 1, '10000888')
  await elegirVehiculo(page, 1, NUEVO_VEHICULO)
  await tarjeta(page, 1).getByLabel('Marca y modelo').fill('M'.repeat(81))
  await expect(talon(page).getByRole('alert')).toHaveText('El campo "alta.vehiculos.0.marcaModelo" no es válido.')
  await expect(confirmar(page)).toBeDisabled()
  expect(api.tickets).toHaveLength(0)
  await tarjeta(page, 1).getByLabel('Marca y modelo').fill('M'.repeat(80))
  await expect(talon(page).getByRole('alert')).toHaveCount(0)
  await expect(confirmar(page)).toBeEnabled()
})
