import { expect, test, type Page } from '@playwright/test'
import { ApiFalsa, CONTRASENA } from './api-falsa'
import { elegirMetodo } from './metodo'

// Regresar del cobro del alta no pierde lo capturado: con «Atrás», con la flecha del navegador y tras recargar. Confirmar o cancelar lo
// borra. API simulada con datos ficticios. Con CAPTURAS_ATRAS=<carpeta> guarda la captura del botón.

const NOTA = 'Paga los viernes, avisar en la caseta.'

async function entrar(page: Page) {
  const api = new ApiFalsa()
  api.metodosPago = { activos: ['efectivo', 'tarjeta', 'transferencia'], porOmision: 'efectivo' }
  await api.instalar(page)
  await page.goto('/entrar')
  await page.getByLabel('Usuario').fill('caja.norte')
  await page.getByLabel('Contraseña').fill(CONTRASENA)
  await page.getByRole('button', { name: /^Entrar/ }).click()
  await expect(page).toHaveURL('/')
}

async function hastaElCobro(page: Page) {
  await page.goto('/alta')
  await page.getByLabel('Nombre', { exact: true }).fill('Rosa Pendiente')
  await page.getByLabel('Teléfono').fill('5555550102')
  await page.getByLabel('Nota (opcional)').fill(NOTA)
  await page.getByLabel('Unidad (obligatoria)').fill('uno')
  await page.getByRole('option', { name: /UNO-A-102/ }).click()
  // Obligatorio en el alta (#158).
  await page.getByRole('combobox', { name: 'Tipo de residente' }).click()
  await page.getByRole('option', { name: 'Propietario' }).click()
  await page.getByRole('button', { name: /^Siguiente/ }).click()
  await page.getByRole('button', { name: 'Agregar vehículo' }).click()
  await page.getByLabel('Placas del vehículo 1 (opcional)').fill('ABC1234')
  await page.getByRole('button', { name: /^Siguiente/ }).click()
  await page.getByRole('button', { name: 'Agregar TAG' }).click()
  await page.getByLabel(/^Número de TAG 1/).fill('10000881')
  await page.getByRole('button', { name: /^Siguiente/ }).click()
  await page.getByRole('button', { name: /^Cobrar el alta/ }).click()
  await expect(page.getByRole('heading', { name: 'Alta y cobro de Rosa Pendiente' })).toBeVisible()
}

async function enElResumen(page: Page) {
  await expect(page).toHaveURL(/\/alta$/)
  await expect(page.getByText('Paso 4 de 4 · Resumen')).toBeVisible()
  await expect(page.getByText('ABC1234')).toBeVisible()
  await expect(page.getByText('10000881')).toBeVisible()
  await expect(page.getByText(NOTA)).toBeVisible()
  // Lo capturado sigue completo: el paso 1 tiene el nombre.
  await page.getByRole('button', { name: /^Volver|^Atrás/ }).click()
  await page.getByRole('button', { name: /^Volver|^Atrás/ }).click()
  await page.getByRole('button', { name: /^Volver|^Atrás/ }).click()
  await expect(page.getByLabel('Nombre', { exact: true })).toHaveValue('Rosa Pendiente')
  await expect(page.getByLabel('Nota (opcional)')).toHaveValue(NOTA)
}

const guardada = (page: Page) => page.evaluate(() => Object.keys(sessionStorage).filter((k) => k.startsWith('caja.altaEnCurso.')).length)

test.describe('regresar del cobro del alta', () => {
  test.beforeEach(async ({ page }) => {
    await entrar(page)
    await hastaElCobro(page)
  })

  test('con «Atrás»', async ({ page }) => {
    const atras = page.getByRole('button', { name: 'Atrás', exact: true })
    if (process.env.CAPTURAS_ATRAS) await page.getByRole('region', { name: 'Vista previa del cobro' }).screenshot({ path: `${process.env.CAPTURAS_ATRAS}/atras-1366.png` })
    await atras.click()
    await enElResumen(page)
  })

  test('con la flecha del navegador y tras recargar', async ({ page }) => {
    await page.goBack()
    await expect(page.getByText('Paso 4 de 4 · Resumen')).toBeVisible()
    await page.reload()
    await enElResumen(page)
  })

  test('recargar en el cobro y regresar', async ({ page }) => {
    await page.reload()
    await expect(page.getByRole('heading', { name: 'Alta y cobro de Rosa Pendiente' })).toBeVisible()
    await page.getByRole('button', { name: 'Atrás', exact: true }).click()
    await enElResumen(page)
  })

  test('cancelar lo borra: un alta nueva sale vacía', async ({ page }) => {
    // El borrador y lo que se está cobrando.
    expect(await guardada(page)).toBe(2)
    await page.getByRole('button', { name: /^Cancelar/ }).click()
    await expect(page).toHaveURL('/')
    expect(await guardada(page)).toBe(0)
    await page.goBack()
    await page.goBack()
    await expect(page).toHaveURL(/\/alta$/)
    await expect(page.getByLabel('Nombre', { exact: true })).toHaveValue('')
  })

  test('confirmar lo borra', async ({ page }) => {
    await elegirMetodo(page)
    await page.getByRole('button', { name: /^Confirmar/ }).click()
    await expect(page).toHaveURL(/\/ticket\//)
    expect(await guardada(page)).toBe(0)
  })
})

test('en tableta, «Atrás» junto a Cancelar', async ({ page }) => {
  await page.setViewportSize({ width: 768, height: 1024 })
  await entrar(page)
  await hastaElCobro(page)
  if (process.env.CAPTURAS_ATRAS) await page.screenshot({ path: `${process.env.CAPTURAS_ATRAS}/atras-768.png` })
  await page.getByRole('button', { name: 'Atrás', exact: true }).click()
  await enElResumen(page)
})
