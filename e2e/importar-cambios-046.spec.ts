import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { ApiFalsa, CONTRASENA, vistaPreviaImportacion } from './api-falsa'

// Spec 046: «Personas que van a cambiar» en la vista previa de la importación. API simulada; personas, TAGs y casas inventados. Con
// CAPTURAS_046=<carpeta> guarda cada pantalla.
test.use({ viewport: { width: 1366, height: 768 } })
type Cambios = NonNullable<ReturnType<typeof vistaPreviaImportacion>['titularesQueCambian']>
type Persona = Cambios['lista'][number]

const persona = (fila: number, nombre: string, x: Partial<Persona> = {}, despues: Partial<Persona['despues']> = {}): Persona => {
  const antes = { nombre, celular: '5555550100', razonSocial: null, claveExterna: `A-${fila}`, casa: `Calle Uno, ${100 + fila}`, correo: null, tenencia: 'propietario' }
  return { titularId: `t${fila}`, fila, reconocidoPor: 'clave', tag: null, tagAjeno: null, otraPersona: false, enBaja: false, campos: [], otrosDatos: [], conserva: [], antes, despues: { ...antes, ...despues }, ...x }
}
const resumen = (lista: Persona[]) => vistaPreviaImportacion({
  conteos: { nuevas: 0, actualizadas: lista.length, sinCambios: 4, conError: 0, conAdvertencia: 1, conservados: 0 },
  advertencias: [{ hoja: 'Titulares', fila: 9, columna: 'nombre', motivo: 'Se le reconoció por el TAG 10000009, que es de Jorge Muestra.' }],
  titularesQueCambian: { total: lista.length, otraPersona: lista.filter((p) => p.otraPersona).length, lista },
})
async function abrir(page: Page, importacion: ReturnType<typeof vistaPreviaImportacion>) {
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
  await page.getByTestId('archivo-importacion').setInputFiles({ name: 'demo-norte.xlsx', mimeType: 'text/csv', buffer: Buffer.from('x') })
  return api
}
async function revisar(page: Page, nombre: string) {
  const r = await new AxeBuilder({ page }).analyze()
  expect(r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join()).join(' | ')}`), nombre).toEqual([])
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0)
  if (process.env.CAPTURAS_046) await page.screenshot({ path: `${process.env.CAPTURAS_046}/${nombre}-1366.png` })
}
const panel = (page: Page) => page.getByRole('region', { name: /^Personas que van a cambiar( \([\d,]+\))?$/ })

test('antes de confirmar: quién cambia, qué dato, y primero lo que hay que revisar', async ({ page }) => {
  const api = await abrir(page, resumen([
    persona(2, 'María Ejemplo', { campos: ['celular', 'casa'], otrosDatos: ['escuela', 'comentarios'] }, { celular: '5555550199', casa: 'Calle Dos 7' }),
    persona(4, 'Rosa Ficticia', { campos: ['correo'], enBaja: true }, { correo: 'rosa@ejemplo.test' }),
    persona(9, 'Jorge Muestra', { campos: ['nombre', 'celular', 'claveExterna'], otraPersona: true, reconocidoPor: 'tag', tag: '10000009', conserva: ['datosFacturacion', 'documentos', 'firmas'] }, { nombre: 'Luisa Inventada', celular: '5555550177', claveExterna: 'B-9' }),
    persona(12, 'Ana Prueba', { campos: ['tenencia'], tagAjeno: '10000012' }, { tenencia: 'inquilino' }),
    persona(15, 'Pedro Demo', { otrosDatos: ['conFactura'] }),
  ]))
  await expect(panel(page)).toBeVisible()
  await expect(page.getByRole('heading', { level: 2, name: 'Personas que van a cambiar (5)' })).toBeVisible()
  const grupos = page.getByRole('table', { name: 'Personas que van a cambiar' }).locator('tbody')
  await expect(grupos.locator('th > div:first-child')).toHaveText(['Jorge Muestra', 'Ana Prueba', 'Rosa Ficticia', 'María Ejemplo', 'Pedro Demo'])
  await expect(grupos.first()).toContainText('Parece otra persona')
  await expect(grupos.first()).toContainText('Conserva los datos de facturación, los documentos y las firmas de Jorge Muestra.')
  // Antes de los errores y las advertencias, y del botón que confirma.
  const h2 = await page.getByRole('heading', { level: 2 }).allTextContents()
  expect(h2.findIndex((t) => t.startsWith('Personas que van'))).toBeLessThan(h2.findIndex((t) => t.startsWith('Errores')))
  await revisar(page, '01-cambian')
  await page.getByRole('region', { name: 'Personas que van a cambiar, desplazable' }).evaluate((r) => { r.scrollTop = r.scrollHeight })
  await revisar(page, '02-cambian-al-final')
  expect(api.importacionesConfirmadas).toEqual([])
  // Sin confirmación por fila: el botón de siempre sigue igual.
  await expect(page.getByRole('button', { name: /^Importar 9 filas válidas/ })).toBeEnabled()
})

test('cinco mil personas: la pantalla no se traba', async ({ page }) => {
  await abrir(page, resumen(Array.from({ length: 5_000 }, (_, i) => persona(i + 2, `Persona ${i}`, { campos: ['celular', 'casa'], otrosDatos: ['escuela'], enBaja: i === 4_990 }, { celular: '5555550199', casa: 'Calle Dos 7' }))))
  await expect(page.getByRole('heading', { level: 2, name: 'Personas que van a cambiar (5,000)' })).toBeVisible()
  await expect(page.getByText('Persona 4990', { exact: true })).toBeVisible()
  const t = await page.evaluate(async () => {
    const b = Array.from(document.querySelectorAll('button')).find((x) => x.textContent === 'Ver 100 más')!
    const desde = performance.now()
    b.click()
    await new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok)))
    return performance.now() - desde
  })
  expect(t).toBeLessThan(1_000)
  await expect(page.getByText('Se ven 200 de 5,000.')).toBeVisible()
  expect(await page.evaluate(() => document.querySelectorAll('*').length)).toBeLessThan(6_000)
  await revisar(page, '03-miles')
})

test('una importación anterior no trae el dato, y a nadie le cambian', async ({ page }) => {
  await abrir(page, { ...resumen([]), titularesQueCambian: undefined })
  await expect(panel(page)).toContainText('Vuelve a subir el archivo para verlo.')
  await revisar(page, '04-sin-el-dato')
  await abrir(page, resumen([]))
  await expect(panel(page)).toContainText('A nadie que ya exista le cambian sus datos personales. Sus TAGs y vehículos se ven aparte.')
  await revisar(page, '05-nadie')
})
