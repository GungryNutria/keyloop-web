import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { ApiFalsa, CONTRASENA, fichaDeSofia, tagEscolar } from './api-falsa'
import { elegirMetodo } from './metodo'
import { quieto } from './quieto'

// El TAG nuevo de un escolar se cobra por ciclo (REQ-96), nunca por mes, por los tres caminos: ficha → Agregar TAG, Cobrar → Agregar TAG
// nuevo y el alta. API simulada, que lo rechaza como keyloop-api, y datos ficticios; hoy es 5 dic 2026.

const NUEVO = '10000888'
const CICLO = { id: 'c1', nombre: '2026-2027', inicio: '2026-08-31', fin: '2027-07-09' }
const confirmar = (page: Page) => page.getByRole('button', { name: /^Confirmar/ })
const vigencia = (page: Page, tarjeta: string) => page.getByRole('group', { name: tarjeta, exact: true }).getByLabel('Vigente hasta')
const RANGO_NUEVO = '"Vigente hasta" debe estar entre 2026-12-06 y 2027-12-05.'

async function entrar(page: Page, preparar?: (api: ApiFalsa) => void, ancho = 1366) {
  await page.setViewportSize({ width: ancho, height: ancho === 360 ? 740 : 768 })
  const api = new ApiFalsa()
  api.ciclo = { ...CICLO }
  api.titulares.set('sofia', fichaDeSofia())
  api.titularDelTicket = { id: 'sofia', nombre: 'Sofía Cantú Rivas' }
  preparar?.(api)
  await api.instalar(page)
  await page.goto('/entrar')
  await page.getByLabel('Usuario').fill('caja.norte')
  await page.getByLabel('Contraseña').fill(CONTRASENA)
  await page.keyboard.press('Enter')
  await expect(page.getByRole('heading', { level: 1, name: 'Caja' })).toBeVisible()
  return api
}
async function agregarTag(page: Page) {
  await page.goto('/titular/sofia')
  await page.getByRole('button', { name: 'Agregar TAG', exact: true }).click()
  await page.getByLabel('Número de TAG 1 (8 dígitos)').fill(NUEVO)
  await page.getByRole('button', { name: /^Cobrar/ }).click()
}
/** Ficha → Cobrar, ya con el ciclo leído: "Cobrar" no lo espera. */
async function abrirCobrar(page: Page) {
  await page.goto('/titular/sofia')
  const ciclo = page.waitForResponse('**/api/v1/ciclos/actual')
  await page.getByRole('button', { name: /^Cobrar/ }).first().click()
  await (await ciclo).finished()
}
const total = (page: Page, t: string) => expect(page.getByRole('status', { name: `Total ${t}`, exact: true })).toBeVisible()
/** Cobra y comprueba que el ticket manda el total que se vio. */
async function cobrar(page: Page, api: ApiFalsa, centavos: number) {
  await expect(confirmar(page)).toBeEnabled()
  await expect(page.getByRole('alert')).toHaveCount(0)
  await confirmar(page).click()
  await expect(page).toHaveURL(/\/ticket\/t1/)
  expect(api.tickets).toHaveLength(1)
  const t = api.tickets[0] as { totalEsperadoCentavos: number; renglones: unknown[] }
  expect(t.totalEsperadoCentavos).toBe(centavos)
  return t
}
async function revisar(page: Page, nombre: string) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0)
  await quieto(page)
  const r = await new AxeBuilder({ page }).analyze()
  expect(r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'), JSON.stringify(r.violations.map((v) => v.id))).toEqual([])
  if (process.env.CAPTURAS_ESCOLAR) await page.screenshot({ path: `${process.env.CAPTURAS_ESCOLAR}/${nombre}.png` })
}
const vencida = () => fichaDeSofia('padre de familia', { tags: [tagEscolar('ts1', '00061187', '2026-07', { estadoCobranza: 'SUSPENDER' })] })

for (const ancho of [1366, 360]) {
  test.describe(`TAG nuevo de un escolar a ${ancho}`, () => {
    for (const [puesto, quien] of [['padre de familia', 'padre de familia'], ['docente', 'personal escolar']] as const) {
      test(`ficha → Agregar TAG (${quien}): por ciclo, con el fin del ciclo propuesto`, async ({ page }) => {
        const api = await entrar(page, (a) => { a.titulares.set('sofia', fichaDeSofia(puesto)) }, ancho)
        await agregarTag(page)
        await expect(vigencia(page, `TAG ${NUEVO}`)).toHaveValue(CICLO.fin)
        await expect(confirmar(page)).toBeDisabled()
        await elegirMetodo(page)
        await total(page, '$1,400.00')
        if (ancho === 360) await expect(page.getByRole('group', { name: `TAG ${NUEVO}`, exact: true })).toContainText('Ciclo escolar $1,200.00')
        await revisar(page, `ficha-${puesto.slice(0, 5)}-${ancho}`)
        const t = await cobrar(page, api, 140000)
        expect(t.renglones).toEqual([{ tagIndiceAlta: 0, esquema: 'ciclo', vigenteHasta: CICLO.fin }])
      })

      test(`alta guiada (${quien})`, async ({ page }) => {
        const api = await entrar(page, undefined, ancho)
        await page.goto('/alta')
        await page.getByRole('button', { name: 'Escolar', exact: true }).click()
        await page.getByLabel('Nombre').fill('Sofía Cantú Rivas')
        await page.getByLabel('Teléfono').fill('8100000000')
        await page.getByRole('group', { name: 'Relación con la escuela' }).getByRole('button', { name: quien === 'personal escolar' ? 'Personal escolar' : 'Padre de familia' }).click()
        if (quien === 'personal escolar') await page.getByLabel('Escuela', { exact: true }).fill('Colegio Demo')
        else {
          await page.getByLabel('Alumno', { exact: true }).fill('Mateo Luna Cantú')
          await page.getByRole('combobox', { name: 'Nivel' }).click()
          await page.getByRole('option', { name: 'Primaria' }).click()
        }
        const siguiente = page.getByRole('button', { name: /^Siguiente/ })
        await siguiente.click()
        await expect(page.getByRole('status').filter({ hasText: 'Paso 2 de 4' })).toBeVisible()
        await siguiente.click()
        await page.getByRole('button', { name: 'Agregar TAG' }).click()
        await page.getByLabel('Número de TAG 1 (8 dígitos)').fill(NUEVO)
        await siguiente.click()
        await page.getByRole('button', { name: /^Cobrar el alta/ }).click()
        await expect(vigencia(page, `TAG ${NUEVO}`)).toHaveValue(CICLO.fin)
        await elegirMetodo(page)
        await total(page, '$1,400.00')
        const t = await cobrar(page, api, 140000)
        expect(t).toMatchObject({ alta: { titular: { tipo: 'escolar', puesto }, tags: [{ numero: NUEVO }] } })
        expect(t.renglones).toEqual([{ tagIndiceAlta: 0, esquema: 'ciclo', vigenteHasta: CICLO.fin }])
      })
    }

    test('Cobrar → Agregar TAG nuevo, con otro vencido: los dos por ciclo en el mismo ticket', async ({ page }) => {
      const api = await entrar(page, (a) => { a.titulares.set('sofia', vencida()) }, ancho)
      await abrirCobrar(page)
      await page.getByRole('button', { name: 'Agregar TAG nuevo' }).click()
      await page.getByLabel('Número del TAG nuevo (8 dígitos)').fill(NUEVO)
      await expect(vigencia(page, 'TAG nuevo 1')).toHaveValue(CICLO.fin)
      await elegirMetodo(page)
      await total(page, '$2,600.00')
      await revisar(page, `cobrar-${ancho}`)
      const t = await cobrar(page, api, 260000)
      expect(t.renglones).toEqual([{ tagId: 'ts1', esquema: 'ciclo', vigenteHasta: CICLO.fin }, { tagIndiceAlta: 0, esquema: 'ciclo', vigenteHasta: CICLO.fin }])
    })

    test('sin ciclo configurado: la fecha va vacía, Confirmar apagado con su motivo, y se enciende al escribirla', async ({ page }) => {
      const api = await entrar(page, (a) => { a.ciclo = null }, ancho)
      await agregarTag(page)
      const fecha = vigencia(page, `TAG ${NUEVO}`)
      await expect(fecha).toHaveValue('')
      await elegirMetodo(page)
      await expect(page.getByRole('alert')).toHaveText(RANGO_NUEVO)
      await expect(confirmar(page)).toBeDisabled()
      await revisar(page, `sin-ciclo-${ancho}`)
      await fecha.fill('2027-06-30')
      await total(page, '$1,400.00')
      const t = await cobrar(page, api, 140000)
      expect(t.renglones).toEqual([{ tagIndiceAlta: 0, esquema: 'ciclo', vigenteHasta: '2027-06-30' }])
    })
  })
}

test('ficha → Agregar TAG con otro vencido: trae los dos y se pagan en el mismo ticket', async ({ page }) => {
  const api = await entrar(page, (a) => { a.titulares.set('sofia', vencida()) })
  await agregarTag(page)
  await expect(page.getByText('Un ticket es de un solo titular. Ya trae su TAG que debe, con los meses propuestos.')).toBeVisible()
  await elegirMetodo(page)
  await total(page, '$2,600.00')
  const t = await cobrar(page, api, 260000)
  expect(t.renglones).toEqual([{ tagId: 'ts1', esquema: 'ciclo', vigenteHasta: CICLO.fin }, { tagIndiceAlta: 0, esquema: 'ciclo', vigenteHasta: CICLO.fin }])
})

test('Cobrar a un escolar al corriente: sin renovar el que ya tiene, solo el nuevo', async ({ page }) => {
  const api = await entrar(page)
  await abrirCobrar(page)
  await page.getByRole('button', { name: 'Quitar el TAG 00061187 del ticket' }).click()
  await page.getByRole('button', { name: 'Agregar TAG nuevo' }).click()
  await page.getByLabel('Número del TAG nuevo (8 dígitos)').fill(NUEVO)
  await elegirMetodo(page)
  await total(page, '$1,400.00')
  const t = await cobrar(page, api, 140000)
  expect(t.renglones).toEqual([{ tagIndiceAlta: 0, esquema: 'ciclo', vigenteHasta: CICLO.fin }])
})

for (const [cual, ciclo] of [['terminado', { ...CICLO, inicio: '2025-08-25', fin: '2026-07-10' }], ['que aún no empieza', { ...CICLO, inicio: '2027-08-30', fin: '2028-07-07' }]] as const) {
  test(`con el ciclo ${cual}, la fecha la escribe la cajera`, async ({ page }) => {
    await entrar(page, (a) => { a.ciclo = { ...ciclo } })
    await agregarTag(page)
    await expect(vigencia(page, `TAG ${NUEVO}`)).toHaveValue('')
    await elegirMetodo(page)
    await expect(page.getByRole('alert')).toHaveText(RANGO_NUEVO)
    await expect(confirmar(page)).toBeDisabled()
  })
}

test('el ciclo que carga tarde se espera, y volver a leerlo no pisa la fecha que ya escribió la cajera', async ({ page }) => {
  const api = await entrar(page)
  let soltar: () => void = () => undefined
  const espera = new Promise<void>((ok) => { soltar = ok })
  let lecturas = 0
  await page.route('**/api/v1/ciclos/actual', async (r) => { if (lecturas++ === 0) await espera; await r.fallback() })
  await agregarTag(page)
  await expect.poll(() => lecturas).toBe(1)
  await page.waitForTimeout(500)
  await expect(confirmar(page)).toHaveCount(0)
  // Nunca se calcula sin la fecha.
  expect(api.borradores).toEqual([])
  soltar()
  const fecha = vigencia(page, `TAG ${NUEVO}`)
  await expect(fecha).toHaveValue(CICLO.fin)
  await fecha.fill('2027-05-31')
  await elegirMetodo(page)
  // Al regresar la red se vuelve a leer todo, y el ciclo ya es otro.
  api.ciclo = { ...CICLO, fin: '2027-07-16' }
  await page.evaluate(() => { window.dispatchEvent(new Event('offline')); window.dispatchEvent(new Event('online')) })
  await expect.poll(() => lecturas).toBeGreaterThan(1)
  await page.waitForTimeout(400)
  await expect(fecha).toHaveValue('2027-05-31')
  const t = await cobrar(page, api, 140000)
  expect(t.renglones).toEqual([{ tagIndiceAlta: 0, esquema: 'ciclo', vigenteHasta: '2027-05-31' }])
})

for (const [cual, sigueFallando] of [['responde bien', false], ['vuelve a fallar', true]] as const) {
  test(`si el ciclo falló y al volver la red ${cual}, se conservan la fecha escrita y el método`, async ({ page }) => {
    const api = await entrar(page)
    let lecturas = 0
    await page.route('**/api/v1/ciclos/actual', async (r) => {
      if (lecturas++ > 0) await new Promise((ok) => setTimeout(ok, 600))
      return lecturas === 1 || sigueFallando ? r.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ codigo: 'ERROR_INTERNO', mensaje: 'Algo salió mal.' }) }) : r.fallback()
    })
    await agregarTag(page)
    const fecha = vigencia(page, `TAG ${NUEVO}`)
    await fecha.fill('2027-05-31')
    await elegirMetodo(page)
    await total(page, '$1,400.00')
    const releido = page.waitForResponse('**/api/v1/ciclos/actual')
    await page.evaluate(() => { window.dispatchEvent(new Event('offline')); window.dispatchEvent(new Event('online')) })
    await releido
    await page.waitForTimeout(400)
    await expect(fecha).toHaveValue('2027-05-31')
    const t = await cobrar(page, api, 140000)
    expect(t).toMatchObject({ metodo: 'efectivo', renglones: [{ tagIndiceAlta: 0, esquema: 'ciclo', vigenteHasta: '2027-05-31' }] })
  })
}

test('con el ciclo colgado, "Cobrar" abre: se renueva lo vencido y el TAG nuevo sale sin fecha, que no se pisa si el ciclo llega después', async ({ page }) => {
  const api = await entrar(page, (a) => { a.titulares.set('sofia', vencida()) })
  let soltar: () => void = () => undefined
  const espera = new Promise<void>((ok) => { soltar = ok })
  await page.route('**/api/v1/ciclos/actual', async (r) => { await espera; await r.fallback() })
  await page.goto('/titular/sofia')
  await page.getByRole('button', { name: /^Cobrar/ }).first().click()
  // La renovación trae su fecha de la propuesta: no depende del ciclo.
  await expect(vigencia(page, 'TAG 00061187')).toHaveValue(CICLO.fin)
  await elegirMetodo(page)
  await total(page, '$1,200.00')
  await expect(confirmar(page)).toBeEnabled()
  await page.getByRole('button', { name: 'Agregar TAG nuevo' }).click()
  await page.getByLabel('Número del TAG nuevo (8 dígitos)').fill(NUEVO)
  const fecha = vigencia(page, 'TAG nuevo 1')
  await expect(fecha).toHaveValue('')
  await expect(page.getByRole('alert')).toHaveText(RANGO_NUEVO)
  await expect(confirmar(page)).toBeDisabled()
  await fecha.fill('2027-06-30')
  const ciclo = page.waitForResponse('**/api/v1/ciclos/actual')
  soltar()
  await ciclo
  await page.waitForTimeout(400)
  await expect(fecha).toHaveValue('2027-06-30')
  await total(page, '$2,600.00')
  const t = await cobrar(page, api, 260000)
  expect(t.renglones).toEqual([{ tagId: 'ts1', esquema: 'ciclo', vigenteHasta: CICLO.fin }, { tagIndiceAlta: 0, esquema: 'ciclo', vigenteHasta: '2027-06-30' }])
})

test('si el ciclo no se puede leer, el cobro sigue y la fecha la escribe la cajera', async ({ page }) => {
  await entrar(page)
  await page.route('**/api/v1/ciclos/actual', (r) => r.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ codigo: 'ERROR_INTERNO', mensaje: 'Algo salió mal.' }) }))
  await agregarTag(page)
  await elegirMetodo(page)
  await expect(page.getByRole('alert')).toHaveText(RANGO_NUEVO)
  await vigencia(page, `TAG ${NUEVO}`).fill('2027-07-09')
  await expect(confirmar(page)).toBeEnabled()
})

test('un residente no cambia: su TAG nuevo va por mes y no se pide el ciclo', async ({ page }) => {
  const api = await entrar(page, (a) => { a.estadosDePropuesta = ['OK'] })
  await page.goto('/titular/maria/agregar-tag')
  await page.getByLabel('Número de TAG 1 (8 dígitos)').fill(NUEVO)
  await page.getByRole('button', { name: /^Cobrar/ }).click()
  await elegirMetodo(page)
  await total(page, '$290.00')
  expect(api.borradores.at(-1)).toMatchObject({ renglones: [{ tagIndiceAlta: 0, esquema: 'mensual', meses: 1 }] })
  expect(api.peticiones.some((p) => p.includes('/ciclos/'))).toBe(false)
})
