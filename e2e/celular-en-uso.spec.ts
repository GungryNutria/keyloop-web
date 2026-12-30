import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { ApiFalsa, CONTRASENA, fichaDeMaria } from './api-falsa'
import { quieto } from './quieto'

// SCRUM-84 (AC-3 y AC-12): en una privada, un celular lo usa un solo titular. Se avisa en el campo antes de guardar y, si la consulta falla, lo dice el 409
// de la API: siempre en el campo, con lo escrito y el foco. El pre-registro retomado está en `pre-registro-051.spec.ts`. API simulada, datos ficticios.

const OCUPADO = '5555550144'
const LIBRE = '5555550199'
const EN_USO = 'Ese número ya está en uso.'
const MEDIDAS = [360, 768, 1366]

async function entrar(page: Page, usuario = 'super.norte') {
  const api = new ApiFalsa()
  api.celularesEnUso[OCUPADO] = { titularId: 'rosa', titular: 'Rosa Prueba' }
  await api.instalar(page)
  await page.goto('/entrar')
  await page.getByLabel('Usuario').fill(usuario)
  await page.getByLabel('Contraseña').fill(CONTRASENA)
  await page.keyboard.press('Enter')
  if (usuario === 'admin.demo') {
    await expect(page.getByRole('heading', { name: 'Elegir privada' })).toBeVisible()
    await page.keyboard.press('Enter')
  }
  await expect(page.getByRole('heading', { name: 'Caja', level: 1 })).toBeVisible()
  return api
}
async function abrir(page: Page, ficha: Record<string, unknown> = {}, usuario?: string) {
  const api = await entrar(page, usuario)
  api.titulares.set('maria', { ...fichaDeMaria(), celular: '5555550101', ...ficha } as never)
  await page.goto('/titular/maria')
  await expect(page.getByRole('heading', { level: 1 })).toContainText('María')
  return api
}
const aviso = (page: Page) => page.getByRole('alert').filter({ hasText: EN_USO })
const ver = (page: Page) => page.getByRole('link', { name: 'Ver ficha de Rosa Prueba' })
const foto = async (page: Page, nombre: string) => {
  await quieto(page)
  if (process.env.CAPTURAS) await page.screenshot({ path: `${process.env.CAPTURAS}/${nombre}-${page.viewportSize()!.width}.png` })
}
async function sinFallas(page: Page) {
  await quieto(page)
  const r = await new AxeBuilder({ page }).analyze()
  expect(r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => v.id)).toEqual([])
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
}

for (const ancho of MEDIDAS) {
  test.describe(`${ancho} px`, () => {
    test.use({ viewport: { width: ancho, height: 800 } })

    test('editar: lo dice al escribirlo, no pregunta por la cuenta y Guardar regresa al campo', async ({ page }) => {
      const api = await abrir(page, { portal: { activadoEn: '2026-12-04T01:21:00.000Z' } })
      await page.getByRole('button', { name: 'Editar', exact: true }).click()
      const dialogo = page.getByRole('dialog')
      const telefono = dialogo.getByLabel('Teléfono (WhatsApp)', { exact: true })
      await dialogo.getByLabel('Nombre').fill('María Corregida')
      await telefono.fill(OCUPADO)
      await expect(aviso(page)).toBeVisible()
      await expect(ver(page)).toHaveAttribute('href', '/titular/rosa')
      await expect(ver(page)).toHaveAttribute('target', '_blank')
      await expect(dialogo.getByRole('radiogroup')).toHaveCount(0)
      await dialogo.getByRole('button', { name: 'Guardar' }).click()
      await expect(telefono).toBeFocused()
      expect(api.editados).toEqual([])
      await sinFallas(page)
      await foto(page, 'editar')
      await telefono.fill('5555550101')
      await expect(aviso(page)).toHaveCount(0)
      await dialogo.getByRole('button', { name: 'Guardar' }).click()
      await expect(dialogo).toHaveCount(0)
      expect(api.editados).toEqual([expect.objectContaining({ nombre: 'María Corregida' })])
    })

    test('alta con TAG: si la consulta falla llega al cobro, la vista previa lo dice y regresa al teléfono con todo', async ({ page }) => {
      const api = await entrar(page, 'caja.norte')
      api.busquedaCaida = true
      await page.goto('/alta')
      await page.getByRole('button', { name: 'Proveedor', exact: true }).click()
      await page.getByLabel('Nombre', { exact: true }).fill('Proveedor Ejemplo')
      await page.getByLabel('Teléfono').fill(OCUPADO)
      const siguiente = page.getByRole('button', { name: /^Siguiente/ })
      await siguiente.click()
      await expect(page.getByRole('heading', { name: 'Vehículos de Proveedor Ejemplo' })).toBeVisible()
      await siguiente.click()
      await page.getByRole('button', { name: 'Agregar TAG' }).click()
      await page.getByLabel(/^Número de TAG 1/).fill('10000099')
      await siguiente.click()
      await page.getByRole('button', { name: /^Cobrar el alta/ }).click()
      await expect(page).toHaveURL('/alta/cobrar')
      await expect(page.getByRole('alert').filter({ hasText: 'El teléfono ya está en uso.' })).toHaveCount(1)
      await expect(page.getByRole('button', { name: /^Confirmar/ })).toBeDisabled()
      await sinFallas(page)
      await foto(page, 'cobro')
      expect(api.tickets).toEqual([])
      api.busquedaCaida = false
      await page.getByRole('button', { name: 'Volver a Titular' }).click()
      const telefono = page.getByLabel('Teléfono')
      await expect(telefono).toBeFocused()
      await expect(telefono).toHaveValue(OCUPADO)
      await expect(aviso(page)).toBeVisible()
      await expect(ver(page)).toBeVisible()
      await sinFallas(page)
      await foto(page, 'alta')
      await siguiente.click()
      await expect(page.getByRole('status').filter({ hasText: /^Paso 1/ })).toBeVisible()
      await expect(telefono).toBeFocused()
      await telefono.fill(LIBRE)
      await siguiente.click()
      await siguiente.click()
      await expect(page.getByLabel(/^Número de TAG 1/)).toHaveValue('10000099')
    })

    test('completar: el 409 se queda en el campo', async ({ page }) => {
      const api = await abrir(page, { celular: null, telefonoProvisional: true }, 'caja.norte')
      api.busquedaCaida = true
      await page.getByRole('button', { name: 'Completar teléfono' }).click()
      const campo = page.getByRole('textbox', { name: 'teléfono' })
      await campo.fill(OCUPADO)
      await page.keyboard.press('Enter')
      await expect(aviso(page)).toBeVisible()
      await expect(ver(page)).toBeVisible()
      await expect(campo).toBeFocused()
      await expect(campo).toHaveValue(OCUPADO)
      await sinFallas(page)
      await foto(page, 'completar')
      await campo.fill(LIBRE)
      await page.keyboard.press('Enter')
      await expect(campo).toHaveCount(0)
    })
  })
}

test('editar con la consulta caída: se puede guardar un número libre, y el 409 de uno en uso va al campo', async ({ page }) => {
  const api = await abrir(page)
  api.busquedaCaida = true
  await page.getByRole('button', { name: 'Editar', exact: true }).click()
  const dialogo = page.getByRole('dialog')
  const telefono = dialogo.getByLabel('Teléfono (WhatsApp)', { exact: true })
  await dialogo.getByLabel('Correo (opcional)').fill('nuevo@ejemplo.mx')
  await telefono.fill(OCUPADO)
  await dialogo.getByRole('button', { name: 'Guardar' }).click()
  await expect(aviso(page)).toHaveCount(1)
  await expect(telefono).toBeFocused()
  await expect(dialogo.getByLabel('Correo (opcional)')).toHaveValue('nuevo@ejemplo.mx')
  await telefono.fill(LIBRE)
  await dialogo.getByRole('button', { name: 'Guardar' }).click()
  await expect(dialogo).toHaveCount(0)
  expect(api.editados.at(-1)).toMatchObject({ celular: LIBRE, correo: 'nuevo@ejemplo.mx' })
})

test('alta sin TAG con la consulta caída: el 409 al guardar regresa al teléfono, y corregido se guarda', async ({ page }) => {
  const api = await entrar(page, 'caja.norte')
  api.busquedaCaida = true
  await page.goto('/alta')
  await page.getByRole('button', { name: 'Proveedor', exact: true }).click()
  await page.getByLabel('Nombre', { exact: true }).fill('Proveedor Ejemplo')
  await page.getByLabel('Teléfono').fill(OCUPADO)
  const siguiente = page.getByRole('button', { name: /^Siguiente/ })
  const alResumen = async () => { for (const x of ['Vehículos de Proveedor Ejemplo', 'TAGs de Proveedor Ejemplo', 'Resumen antes de guardar']) { await siguiente.click(); await expect(page.getByRole('heading', { name: x })).toBeVisible() } }
  await alResumen()
  await page.getByRole('button', { name: /^Guardar/ }).click()
  const telefono = page.getByLabel('Teléfono')
  await expect(telefono).toBeFocused()
  await expect(telefono).toHaveValue(OCUPADO)
  await expect(aviso(page)).toHaveCount(1)
  await telefono.fill(LIBRE)
  await alResumen()
  await expect(page.getByRole('alert')).toHaveCount(0)
  await page.getByRole('button', { name: /^Guardar/ }).click()
  await expect(page).toHaveURL(/\/titular\/nuevo-/)
  expect(api.altas.at(-1)).toMatchObject({ celular: LIBRE })
})

test('el teléfono se tomó después de la vista previa: el 409 al confirmar también regresa al teléfono', async ({ page }) => {
  const api = await entrar(page, 'caja.norte')
  await page.goto('/alta')
  await page.getByRole('button', { name: 'Proveedor', exact: true }).click()
  await page.getByLabel('Nombre', { exact: true }).fill('Proveedor Ejemplo')
  await page.getByLabel('Teléfono').fill(LIBRE)
  const siguiente = page.getByRole('button', { name: /^Siguiente/ })
  await siguiente.click()
  await siguiente.click()
  await page.getByRole('button', { name: 'Agregar TAG' }).click()
  await page.getByLabel(/^Número de TAG 1/).fill('10000098')
  await siguiente.click()
  await page.getByRole('button', { name: /^Cobrar el alta/ }).click()
  const confirmar = page.getByRole('button', { name: /^Confirmar/ })
  await page.getByRole('button', { name: 'Efectivo' }).click()
  await expect(confirmar).toBeEnabled()
  api.celularesEnUso[LIBRE] = { titularId: 'rosa', titular: 'Rosa Prueba' }
  await confirmar.click()
  await expect(page.getByRole('alert').filter({ hasText: 'El teléfono ya está en uso.' })).toHaveCount(1)
  expect(api.tickets).toEqual([])
  await page.getByRole('button', { name: 'Volver a Titular' }).click()
  await expect(page.getByLabel('Teléfono')).toBeFocused()
  await expect(aviso(page)).toBeVisible()
})

test('cambiar tipo: en su campo si se captura; si no, dice dónde cambiarlo', async ({ page }) => {
  const api = await abrir(page, { tipo: 'visita_programada', celular: null, telefonoProvisional: true, tenencia: null }, 'admin.demo')
  const abrirTipo = async (tipo: string) => {
    await page.getByRole('button', { name: 'Más acciones del titular' }).click()
    await page.getByRole('menuitem', { name: 'Cambiar tipo' }).click()
    await page.getByRole('dialog').getByRole('combobox', { name: 'Tipo nuevo' }).click()
    await page.getByRole('option', { name: tipo, exact: true }).click()
    await page.getByRole('dialog').getByLabel('Motivo (obligatorio)').fill('Prueba')
  }
  const dialogo = page.getByRole('dialog')
  const cambiar = dialogo.getByRole('button', { name: 'Cambiar tipo' })
  api.busquedaCaida = true
  await abrirTipo('Proveedor')
  await dialogo.getByLabel('Teléfono (WhatsApp)').fill(OCUPADO)
  await cambiar.click()
  await expect(aviso(page)).toBeVisible()
  await expect(dialogo.getByLabel('Teléfono (WhatsApp)')).toBeFocused()
  await expect(dialogo.getByLabel('Motivo (obligatorio)')).toHaveValue('Prueba')
  await foto(page, 'cambiar-tipo')

  api.titulares.set('maria', { ...fichaDeMaria(), tipo: 'proveedor', celular: OCUPADO } as never)
  await page.reload()
  await abrirTipo('Residente')
  await cambiar.click()
  await expect(dialogo.getByRole('alert')).toHaveText(`${EN_USO} Cámbialo primero en su ficha.`)
})

test('relación escolar con teléfono pendiente: se corrige ahí mismo y se guarda', async ({ page }) => {
  const api = await abrir(page, { tipo: 'escolar', puesto: 'docente', celular: null, telefonoProvisional: true, tenencia: null, unidad: null })
  api.busquedaCaida = true
  await page.getByRole('button', { name: 'Cambiar la relación con la escuela' }).click()
  const dialogo = page.getByRole('dialog')
  const telefono = dialogo.getByLabel('Teléfono (WhatsApp)')
  await dialogo.getByRole('radio', { name: 'Padre de familia' }).check()
  await telefono.fill(OCUPADO)
  await dialogo.getByRole('button', { name: 'Guardar' }).click()
  await expect(aviso(page)).toBeVisible()
  await expect(telefono).toBeFocused()
  await telefono.fill(LIBRE)
  await dialogo.getByRole('button', { name: 'Guardar' }).click()
  await expect(dialogo).toHaveCount(0)
  expect(api.editados.at(-1)).toEqual({ puesto: 'padre de familia', celular: LIBRE })
})
