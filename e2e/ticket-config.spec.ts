import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { ApiFalsa, CONTRASENA } from './api-falsa'

// T-28 (spec 003): pestaña Ticket de Configuración. AC-32 (la UI) y AC-UX-16; el contenido del PDF lo prueba keyloop-api.

async function entrarComo(page: Page, usuario: string) {
  const api = new ApiFalsa()
  await api.instalar(page)
  await page.goto('/')
  await page.getByLabel('Usuario').fill(usuario)
  await page.getByLabel('Contraseña').fill(CONTRASENA)
  await page.keyboard.press('Enter')
  if (usuario === 'admin.demo') {
    await expect(page.getByRole('heading', { name: 'Elegir privada' })).toBeVisible()
    await page.keyboard.press('Enter')
  }
  await expect(page.getByLabel('Buscar', { exact: true })).toBeVisible()
  return api
}

const publicidad = (page: Page) => page.getByLabel('Espacio publicitario (opcional)')
const telefono = (page: Page) => page.getByLabel('Teléfono de emergencia (opcional)')
const ultima = (api: ApiFalsa) => api.vistasPrevias[api.vistasPrevias.length - 1]

test('AC-32: admin.demo cambia el espacio y el teléfono, y la vista previa cambia al escribir', async ({ page }) => {
  const api = await entrarComo(page, 'admin.demo')
  await page.goto('/configuracion/ticket')
  await expect(page.getByRole('heading', { name: 'Configuración · Ticket', level: 1 })).toBeVisible()
  await expect(publicidad(page)).toHaveValue('¡¡ ANÚNCIATE AQUÍ (DEMO) !!')
  await expect(telefono(page)).toHaveValue('8710000099')
  await expect(page.getByTitle('Vista previa del ticket de 80 mm')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Guardar' })).toBeDisabled()

  await publicidad(page).fill('OFERTA DE LA SEMANA\nAQUÍ')
  await telefono(page).fill('55 5550 0100')
  await expect.poll(() => ultima(api)).toEqual({ textoPublicitario: 'OFERTA DE LA SEMANA\nAQUÍ', telefonoEmergencia: '5555500100' })
  await page.getByRole('button', { name: 'Guardar' }).click()
  await expect(page.getByText('Guardado. Aplica a los tickets siguientes.')).toBeVisible()
  expect(api.parchesConfig).toEqual([{ textoPublicitario: 'OFERTA DE LA SEMANA\nAQUÍ', telefonoEmergencia: '5555500100' }])
  expect(api.ticketConfig.telefonoEmergencia).toBe('5555500100')
})

test('AC-32: super.norte no puede cambiarlos', async ({ page }) => {
  const api = await entrarComo(page, 'super.norte')
  await page.goto('/configuracion/ticket')
  await expect(page.getByText('Configuración es del administrador')).toBeVisible()
  expect(api.vistasPrevias).toEqual([])
  expect(api.parchesConfig).toEqual([])
})

test('AC-UX-16: el contador impide pasar de 6 renglones y de 40 caracteres', async ({ page }) => {
  await entrarComo(page, 'admin.demo')
  await page.goto('/configuracion/ticket')
  await publicidad(page).fill('1\n2\n3')
  await expect(page.getByText('3 de 6 renglones')).toBeVisible()
  await publicidad(page).fill('1\n2\n3\n4\n5\n6\n7\n8')
  await expect(publicidad(page)).toHaveValue('1\n2\n3\n4\n5\n6')
  await expect(page.getByText('6 de 6 renglones')).toBeVisible()
  await expect(page.getByRole('status').filter({ hasText: 'límite de 6 renglones' })).toBeVisible()
  await publicidad(page).fill('X'.repeat(60))
  await expect(publicidad(page)).toHaveValue('X'.repeat(40))
})

test('M-5: el espacio publicitario quita lo que la impresora no imprime (emojis) y lo dice; los acentos se quedan', async ({ page }) => {
  await entrarComo(page, 'admin.demo')
  await page.goto('/configuracion/ticket')
  await publicidad(page).fill('Ofertas 😀 ¡Ñandú! café')
  await expect(publicidad(page)).toHaveValue('Ofertas  ¡Ñandú! café')
  await expect(page.getByRole('status').filter({ hasText: 'Se quitaron emojis o símbolos' })).toBeVisible()
  await publicidad(page).fill('ABC')
  await expect(publicidad(page)).toHaveValue('ABC')
  await publicidad(page).fill('Solo texto')
  await expect(page.getByText('Se quitaron emojis')).toHaveCount(0)
})

test('AC-UX-16: vacíos los dos, el vacío se dice y se guardan como vacíos; la vista previa los pide vacíos', async ({ page }) => {
  const api = await entrarComo(page, 'admin.demo')
  await page.goto('/configuracion/ticket')
  await publicidad(page).fill('')
  await telefono(page).fill('')
  await expect(page.getByText('Sin espacio publicitario: el ticket no lo imprime.')).toBeVisible()
  await expect.poll(() => ultima(api)).toEqual({ textoPublicitario: null, telefonoEmergencia: null })
  await page.getByRole('button', { name: 'Guardar' }).click()
  await expect(page.getByText('Guardado. Aplica a los tickets siguientes.')).toBeVisible()
  expect(api.parchesConfig).toEqual([{ textoPublicitario: '', telefonoEmergencia: null }])
})

test('AC-UX-16: un teléfono incompleto se marca junto al campo, no guarda y la vista previa no lo imprime', async ({ page }) => {
  const api = await entrarComo(page, 'admin.demo')
  await page.goto('/configuracion/ticket')
  await telefono(page).fill('55555')
  await expect(page.getByText('El teléfono tiene 10 dígitos.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Guardar' })).toBeDisabled()
  await expect.poll(() => ultima(api)?.telefonoEmergencia).toBeNull()
  await telefono(page).fill('')
  await page.getByRole('button', { name: 'Descartar' }).click()
  await expect(telefono(page)).toHaveValue('8710000099')
})

test('Teclear no pide una vista previa por letra (debounce)', async ({ page }) => {
  const api = await entrarComo(page, 'admin.demo')
  await page.goto('/configuracion/ticket')
  await expect.poll(() => api.vistasPrevias.length).toBe(1)
  await publicidad(page).click()
  await page.keyboard.press('Control+A')
  await page.keyboard.type('HOLA MUNDO', { delay: 20 })
  await expect.poll(() => ultima(api)?.textoPublicitario).toBe('HOLA MUNDO')
  expect(api.vistasPrevias.length).toBeLessThanOrEqual(3)
})

test('Error de la vista previa: se dice y se puede reintentar', async ({ page }) => {
  const api = await entrarComo(page, 'admin.demo')
  api.vistaPreviaFalla = true
  await page.goto('/configuracion/ticket')
  await expect(page.getByText('No se pudo generar la vista previa.')).toBeVisible()
  api.vistaPreviaFalla = false
  await page.getByRole('button', { name: 'Reintentar' }).click()
  await expect(page.getByTitle('Vista previa del ticket de 80 mm')).toBeVisible()
  const graves = (await new AxeBuilder({ page }).analyze()).violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')
  expect(graves).toEqual([])
})

// AC-50 (REQ-51): "Imprimir prueba" manda a imprimir el PDF de la vista previa vigente; no crea ticket ni toca otra API.
// Chromium sin cabeza no imprime ni carga PDF en iframes: se cuentan los iframes ocultos de imprimirPdf que llegan a print().
test('AC-50: Imprimir prueba imprime la vista previa vigente, sin crear ticket, y se deshabilita al cargar o fallar', async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as unknown as { __impresiones: number }
    w.__impresiones = 0
    const imprimieron = new Set<HTMLIFrameElement>()
    const ocultos = new WeakSet<HTMLIFrameElement>()
    Object.defineProperty(HTMLIFrameElement.prototype, 'src', {
      configurable: true,
      get: () => '',
      set(this: HTMLIFrameElement) { if (this.getAttribute('aria-hidden') === 'true') { ocultos.add(this); setTimeout(() => this.dispatchEvent(new Event('load')), 0) } },
    })
    Object.defineProperty(HTMLIFrameElement.prototype, 'contentWindow', {
      configurable: true,
      get(this: HTMLIFrameElement) { return ocultos.has(this) ? { focus: () => {}, print: () => { imprimieron.add(this); w.__impresiones = imprimieron.size } } : null },
    })
  })
  const api = await entrarComo(page, 'admin.demo')
  await page.goto('/configuracion/ticket')
  const boton = page.getByRole('button', { name: 'Imprimir prueba' })
  await expect(page.getByTitle('Vista previa del ticket de 80 mm')).toBeVisible()
  await expect(boton).toBeEnabled()
  const antes = api.peticiones.length
  await boton.click()
  await expect.poll(() => page.evaluate(() => (window as unknown as { __impresiones: number }).__impresiones)).toBe(1)
  expect(api.peticiones.slice(antes)).toEqual([])
  expect(api.parchesConfig).toEqual([])

  // Con la vista previa cargando (se está escribiendo) el botón se deshabilita.
  await publicidad(page).fill('OTRO TEXTO')
  await expect(boton).toBeDisabled()
  await expect(boton).toBeEnabled()

  // Con error, también.
  api.vistaPreviaFalla = true
  await publicidad(page).fill('FALLA')
  await expect(page.getByText('No se pudo generar la vista previa.')).toBeVisible()
  await expect(boton).toBeDisabled()
  const graves = (await new AxeBuilder({ page }).analyze()).violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')
  expect(graves).toEqual([])
})
