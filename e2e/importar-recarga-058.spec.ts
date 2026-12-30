import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page, type Route } from '@playwright/test'
import { ApiFalsa, CONTRASENA, vistaPreviaImportacion } from './api-falsa'
import { quieto } from './quieto'

// SCRUM-90: recargar mientras se guarda, respuestas perdidas, 409 al confirmar y un archivo que no cambia nada. API simulada, datos inventados.
test.use({ viewport: { width: 1366, height: 768 } })
const conteos = (x: object) => ({ nuevas: 0, actualizadas: 0, sinCambios: 0, conError: 0, conAdvertencia: 0, conservados: 0, ...x })
const NUEVAS = vistaPreviaImportacion({ conteos: conteos({ nuevas: 20 }) })

async function abrir(page: Page, importacion = NUEVAS) {
  const api = new ApiFalsa()
  await api.instalar(page)
  api.importacion = importacion
  await page.goto('/entrar')
  await page.getByLabel('Usuario').fill('admin.demo')
  await page.getByLabel('Contraseña').fill(CONTRASENA)
  await page.keyboard.press('Enter')
  await page.getByRole('radio', { name: /Demo Norte/ }).click()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('navigation', { name: 'Principal' })).toBeVisible()
  await page.goto('/configuracion/importar')
  await subir(page)
}
async function subir(page: Page) {
  await page.getByTestId('archivo-importacion').setInputFiles({ name: 'demo.xlsx', mimeType: 'text/csv', buffer: Buffer.from('x') })
  await expect(page.getByText(/Vista previa: aún no se guardó nada/)).toBeVisible()
}
const dialogo = (page: Page) => page.getByRole('dialog')
const importar = async (page: Page) => {
  await page.getByRole('button', { name: /^Importar 20 filas válidas/ }).click()
  return dialogo(page).getByRole('button', { name: 'Importar' })
}
const aviso = (page: Page) => page.getByRole('region', { name: 'Tu última importación' })
const guardado = (page: Page) => page.evaluate(() => sessionStorage.getItem('importacion.porSaber'))
const error = (status: number, codigo: string, mensaje: string) => (r: Route) => r.fulfill({ status, json: { codigo, mensaje } })
async function revisar(page: Page, nombre: string) {
  for (const width of [1366, 360]) {
    await page.setViewportSize({ width, height: 768 })
    await quieto(page)
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), `${nombre} a ${width}`).toBe(0)
    const r = await new AxeBuilder({ page }).analyze()
    expect(r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => v.id), `${nombre} a ${width}`).toEqual([])
    if (process.env.CAPTURAS_058) await page.screenshot({ path: `${process.env.CAPTURAS_058}/${nombre}-${width}.png` })
  }
  await page.setViewportSize({ width: 1366, height: 768 })
}

test('recargar mientras guarda: el navegador pregunta y, al volver, se dice si quedó guardada', async ({ page }) => {
  await abrir(page)
  await page.route('**/confirmar', () => undefined) // nunca contesta
  let estado = 'vista_previa'
  await page.route('**/importaciones/imp-015', (r) => r.fulfill({ json: { ...NUEVAS, estado, archivoNombre: 'demo.xlsx' } }))
  await (await importar(page)).click()
  await expect(dialogo(page).getByRole('status')).toHaveText('Guardando… No cierres ni recargues esta página.')
  await expect(dialogo(page).getByRole('button', { name: 'Volver' })).toBeDisabled()
  await page.keyboard.press('Escape')
  await expect(dialogo(page)).toBeVisible()
  await revisar(page, '05-guardando')

  let pregunta = ''
  page.once('dialog', (d) => { pregunta = d.type(); void d.accept() })
  await page.reload()
  expect(pregunta).toBe('beforeunload')
  // La API dice lo mismo si sigue en curso que si no se guardó: no se afirma ninguna de las dos.
  await expect(aviso(page)).toContainText('No sabemos si se guardó «demo.xlsx»: puede seguir guardándose o no haberse guardado.')
  expect(await guardado(page)).toBe('imp-015')
  await revisar(page, '06-no-se-sabe')

  estado = 'confirmada'
  await expect(aviso(page)).toContainText('Sí se guardó «demo.xlsx» en Demo Norte.', { timeout: 15_000 })
  await revisar(page, '07-si-se-guardo')
  await aviso(page).getByRole('button', { name: 'Entendido' }).click()
  await expect(aviso(page)).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Elegir archivo' })).toBeFocused()
  expect(await guardado(page)).toBeNull()
})

test('doble clic: una sola petición; al terminar no queda nada pendiente ni pregunta al salir', async ({ page }) => {
  await abrir(page)
  let enviadas = 0
  page.on('request', (r) => { if (r.url().endsWith('/confirmar')) enviadas++ })
  await (await importar(page)).dblclick()
  await expect(page.getByRole('region', { name: 'Importación guardada' })).toBeVisible()
  expect([enviadas, await guardado(page)]).toEqual([1, null])
  let pregunta = false
  page.on('dialog', (d) => { pregunta = true; void d.accept() })
  await page.reload()
  expect(pregunta).toBe(false)
  await expect(aviso(page)).toHaveCount(0)
})

test('se pierde la respuesta: no dice que no se guardó; al reintentar resulta que ya estaba', async ({ page }) => {
  await abrir(page)
  await page.route('**/confirmar', (r) => r.abort())
  await page.route('**/importaciones/imp-015', (r) => r.fulfill({ json: { ...NUEVAS, estado: 'confirmada', archivoNombre: 'demo.xlsx' } }))
  await (await importar(page)).click()
  await expect(dialogo(page).getByRole('alert')).toContainText('No sabemos si se guardó. Reintenta: si ya se guardó, no se repite.')
  await expect(dialogo(page).getByRole('alert')).not.toContainText('No se guardó nada')
  await page.route('**/confirmar', error(409, 'IMPORTACION_RESUELTA', 'Esta importación ya se confirmó.'))
  await dialogo(page).getByRole('button', { name: 'Reintentar' }).click()
  await expect(aviso(page)).toContainText('Sí se guardó «demo.xlsx» en Demo Norte.')
  await expect(dialogo(page)).toHaveCount(0)
})

test('cualquier otro 409 al confirmar: no se guardó nada y hay que subirlo otra vez', async ({ page }) => {
  await abrir(page)
  await page.route('**/confirmar', error(409, 'ALGO_NUEVO', 'El archivo ya no coincide con lo que hay.'))
  await (await importar(page)).click()
  await expect(dialogo(page).getByRole('alert')).toHaveText('El archivo ya no coincide con lo que hay. No se guardó nada: sube el archivo otra vez.')
  await expect(dialogo(page).getByRole('button', { name: 'Reintentar' })).toHaveCount(0)
  expect(await guardado(page)).toBeNull()
  await dialogo(page).getByRole('button', { name: 'Subir el archivo otra vez' }).click()
  await expect(page.getByRole('button', { name: 'Elegir archivo' })).toBeFocused()
  await expect(aviso(page)).toHaveCount(0)
})

test('un error de la API que no es 409: no se guardó y se puede reintentar', async ({ page }) => {
  await abrir(page)
  await page.route('**/confirmar', error(500, 'ERROR_INTERNO', 'Algo salió mal.'))
  await (await importar(page)).click()
  await expect(dialogo(page).getByRole('alert')).toHaveText('Algo salió mal. No se guardó nada: puedes reintentar.')
  await expect(dialogo(page).getByRole('button', { name: 'Reintentar' })).toBeEnabled()
})

test('de otra privada (404) no se dice nada', async ({ page }) => {
  await abrir(page)
  await page.evaluate(() => sessionStorage.setItem('importacion.porSaber', 'imp-de-otra'))
  const respuesta = page.waitForResponse('**/importaciones/imp-de-otra')
  await page.reload()
  await respuesta
  await expect(page.getByRole('button', { name: 'Elegir archivo' })).toBeVisible()
  await expect(aviso(page)).toHaveCount(0)
})

test('un archivo que no cambia nada: lo dice y no ofrece importar, tampoco con Enter', async ({ page }) => {
  await abrir(page, { ...vistaPreviaImportacion({ conteos: conteos({ sinCambios: 930 }) }), porHoja: { Titulares: conteos({ sinCambios: 300 }) } })
  await expect(page.getByText('Este archivo no cambia nada')).toBeVisible()
  await expect(page.getByRole('button', { name: /^Importar/ })).toHaveCount(0)
  await expect(page.getByText('personas entran')).toHaveCount(0)
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur())
  await page.keyboard.press('Enter')
  await expect(dialogo(page)).toHaveCount(0)
  await revisar(page, '08-no-cambia')
  await page.getByRole('button', { name: /^Cancelar/ }).click()
  await expect(page.getByRole('button', { name: 'Elegir archivo' })).toBeVisible()
})
