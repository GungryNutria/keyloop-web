import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { ApiFalsa, CONTRASENA } from './api-falsa'
import { elegirMetodo } from './metodo'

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
  await elegirMetodo(page)
  await expect(confirmar(page)).toBeEnabled()
  await page.waitForTimeout(450) // el botón cambia de color en 250 ms: a medias, axe mide un color que no se queda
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

  await elegirMetodo(page)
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
      { tagId: 'tm1', esquema: 'mensual', desde: '2026-11', meses: 1 },
      { tagId: 'tm2', esquema: 'mensual', desde: '2026-09', meses: 3 },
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
  await elegirMetodo(page)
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

test('Marca se detiene en 80 y Placas en 8 letras o números (spec 040, A1): el POST lleva lo que cabe', async ({ page }) => {
  // Con estos topes el error de longitud de la API ya no es alcanzable desde la pantalla; la api-falsa lo sigue validando.
  const api = await abrirCobro(page)
  await agregarTag(page, 1, '10000888')
  await elegirVehiculo(page, 1, NUEVO_VEHICULO)
  const marca = tarjeta(page, 1).getByLabel('Marca y modelo')
  const placas = tarjeta(page, 1).getByLabel('Placas')
  await expect(marca).toHaveAttribute('maxlength', '80')
  await expect(tarjeta(page, 1).getByText('Máximo 8 letras o números')).toBeVisible()
  await marca.click()
  await page.keyboard.type('M'.repeat(85))
  await placas.click()
  await page.keyboard.type('PPP-12-34567')
  await expect(marca).toHaveValue('M'.repeat(80))
  await expect(placas).toHaveValue('PPP-12-345')
  await expect(talon(page).getByRole('alert')).toHaveCount(0)
  await elegirMetodo(page)
  await confirmar(page).click()
  await expect(page).toHaveURL(/\/ticket\/t1/)
  expect((api.tickets[0] as { alta: unknown }).alta).toEqual({ vehiculos: [{ marcaModelo: 'M'.repeat(80), placas: 'PPP-12-345' }], tags: [{ numero: '10000888', vehiculoIndice: 0 }] })
})

test('Confirmar con una reposición y un TAG nuevo pendientes lleva el foco en orden visual', async ({ page }) => {
  await abrirCobro(page)
  // La reposición (tarjeta de 10000002) va antes que el TAG nuevo, que se agrega al final.
  await page.getByRole('group', { name: 'TAG 10000002' }).getByRole('button', { name: 'Reponer', exact: true }).click()
  await page.getByRole('button', { name: 'Agregar TAG nuevo' }).click()
  await elegirVehiculo(page, 1, NUEVO_VEHICULO)
  const repone = page.getByLabel('Número del TAG nuevo que repone al 10000002 (8 dígitos)')
  const numeroNuevo = tarjeta(page, 1).getByLabel(NUMERO)
  const marca = tarjeta(page, 1).getByLabel('Marca y modelo')
  await page.getByRole('heading', { level: 1 }).click()
  await elegirMetodo(page)
  await confirmar(page).click()
  await expect(repone).toBeFocused()
  await repone.fill('10000889')
  await page.getByRole('heading', { level: 1 }).click()
  await confirmar(page).click()
  await expect(numeroNuevo).toBeFocused()
  await numeroNuevo.fill('10000888')
  await page.getByRole('heading', { level: 1 }).click()
  await confirmar(page).click()
  await expect(marca).toBeFocused()
})

test('Marca queda bajo Número y Placas bajo Vehículo; sin espacio para dos columnas, todo apilado', async ({ page }) => {
  await abrirCobro(page)
  await agregarTag(page, 1, '10000888')
  await elegirVehiculo(page, 1, NUEVO_VEHICULO)
  // El recuadro que se ve, no el `input` de adentro: el del número deja lugar a la lupa.
  const recuadro = (etiqueta: string) => tarjeta(page, 1).locator('.MuiInputBase-root').filter({ has: page.getByLabel(etiqueta, { exact: true }) })
  const caja = async (etiqueta: string) => (await recuadro(etiqueta).boundingBox())!
  const texto = async (etiqueta: string) => tarjeta(page, 1).getByLabel(etiqueta, { exact: true }).evaluate((e) => e.getBoundingClientRect().x + parseFloat(getComputedStyle(e).paddingLeft))
  const [numero, vehiculo, marca, placas] = [await caja(NUMERO), await caja('Vehículo (opcional)'), await caja('Marca y modelo'), await caja('Placas')]
  expect(Math.abs(marca.x - numero.x)).toBeLessThan(1)
  expect(Math.abs(marca.width - numero.width)).toBeLessThan(1)
  expect(Math.abs(placas.x - vehiculo.x)).toBeLessThan(1)
  expect(Math.abs(placas.width - vehiculo.width)).toBeLessThan(1)
  expect(placas.y).toBeCloseTo(marca.y, 0)
  // Mismo alto y el texto empieza en la misma línea.
  expect([numero.height, vehiculo.height, marca.height, placas.height]).toEqual([36, 36, 36, 36])
  expect(Math.abs((await texto('Marca y modelo')) - (await texto(NUMERO)))).toBeLessThan(1)
  // 800 px (entre sm y md): Número y Vehículo van apilados, y Marca y Placas también.
  await page.setViewportSize({ width: 800, height: 900 })
  const [n2, v2, m2, p2] = [await caja(NUMERO), await caja('Vehículo (opcional)'), await caja('Marca y modelo'), await caja('Placas')]
  expect(v2.y).toBeGreaterThan(n2.y + n2.height)
  expect(m2.y).toBeGreaterThan(v2.y + v2.height)
  expect(p2.y).toBeGreaterThan(m2.y + m2.height)
  expect(Math.abs(p2.x - m2.x)).toBeLessThan(1)
})
