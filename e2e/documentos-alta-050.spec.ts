import { expect, test, type Page } from '@playwright/test'
import { AnclasFalsas } from './altas-en-espera-falsas'
import { ApiFalsa, CONTRASENA } from './api-falsa'
import { hoja, PDF, revisar, tomar } from './documentos-falsos'
import { elegirMetodo } from './metodo'

// Spec 050 (F1), paso 4 «Documentos» del alta (docs/diseno/050). API simulada; personas y archivos inventados. Con CAPTURAS_050=<carpeta> guarda las
// pantallas con el número de su frame, a 1180 (iPad horizontal) y 390 (celular).

const MEDIDAS = [[1180, 820, false], [390, 844, true]] as const
const capturar = async (page: Page, frame: string) => {
  const carpeta = process.env.CAPTURAS_050
  if (!carpeta) return
  const { width, height } = page.viewportSize()!
  const alto = await page.evaluate(() => { const m = document.querySelector('main')!; return m.scrollHeight - m.clientHeight + window.innerHeight })
  await page.setViewportSize({ width, height: Math.max(height, Math.min(alto, 2600)) })
  // Al crecer la ventana el cobro vuelve a pedir la vista previa: se espera a que termine.
  await expect(page.locator('.MuiCircularProgress-root, .MuiSkeleton-root')).toHaveCount(0)
  await page.waitForTimeout(500)
  await page.screenshot({ path: `${carpeta}/${frame}-${width}.png` })
  await page.setViewportSize({ width, height })
}

async function entrar(page: Page) {
  const api = new ApiFalsa()
  api.metodosPago = { activos: ['efectivo', 'tarjeta'], porOmision: 'efectivo' }
  await api.instalar(page)
  const anclas = new AnclasFalsas()
  await anclas.instalar(page)
  await page.goto('/entrar')
  await page.getByLabel('Usuario').fill('caja.norte')
  await page.getByLabel('Contraseña').fill(CONTRASENA)
  await page.getByRole('button', { name: /^Entrar/ }).click()
  await expect(page).toHaveURL('/')
  return { api, anclas }
}

/** En el celular el aviso breve («… documento guardado») queda encima de la barra de abajo unos segundos; con el puntero encima no se va. */
async function sinAviso(page: Page) {
  await page.mouse.move(1, 1)
  await expect(page.locator('.MuiSnackbar-root')).toHaveCount(0, { timeout: 10_000 })
}
const siguiente = (page: Page) => page.getByRole('button', { name: /^Siguiente/ })
const renglon = (page: Page, nombre: string) => page.getByRole('group', { name: nombre, exact: true })
async function subirPdf(page: Page, donde: ReturnType<Page['getByRole']>) {
  const elegir = page.waitForEvent('filechooser')
  await donde.getByRole('button', { name: /^Subir PDF/ }).click()
  await (await elegir).setFiles({ name: 'Documento de alguien.pdf', mimeType: 'application/pdf', buffer: PDF })
}

async function residenteHastaDocumentos(page: Page, conTag = true) {
  await page.goto('/alta')
  await page.getByLabel('Nombre', { exact: true }).fill('Rosa Ejemplo')
  await page.getByLabel('Teléfono').fill('5555550102')
  await page.getByLabel('Unidad (obligatoria)').fill('uno')
  await page.getByRole('option', { name: /UNO-A-102/ }).click()
  await page.getByRole('combobox', { name: 'Tipo de residente' }).click()
  await page.getByRole('option', { name: 'Propietario' }).click()
  await siguiente(page).click()
  await siguiente(page).click()
  if (conTag) {
    await page.getByRole('button', { name: 'Agregar TAG' }).click()
    await page.getByLabel(/^Número de TAG 1/).fill('10000881')
  }
  await siguiente(page).click()
  await expect(page.getByText('Paso 4 de 5 · Documentos')).toBeVisible()
}

for (const [ancho, alto, dedo] of MEDIDAS) {
  test.describe(`a ${ancho}`, () => {
    test.use({ viewport: { width: ancho, height: alto }, ...(dedo ? { hasTouch: true, isMobile: true } : {}) })
    // Recorre el alta completa, con fotos que se convierten en el navegador.
    test.slow()

    test('residente: sin INE y comprobante no se sigue; con ellos se cobra y el ticket lleva la ancla (01 a 04, 11)', async ({ page }) => {
      const { anclas } = await entrar(page)
      await residenteHastaDocumentos(page)
      await expect(page.getByRole('status').filter({ hasText: 'Residente, propietario' })).toHaveText('Residente, propietario · Faltan 2')
      await expect(siguiente(page)).toBeDisabled()
      await expect(page.getByText('Para seguir, sube la INE y el comprobante.')).toBeVisible()
      await revisar(page, '01-vacio', '#alta-form [role=group]')
      await capturar(page, '01-vacio')
      expect(anclas.puts[0]!.cuerpo).toMatchObject({ tipo: 'residente', tenencia: 'propietario', nombre: 'Rosa Ejemplo' })

      await subirPdf(page, renglon(page, 'INE'))
      await expect(renglon(page, 'INE')).toContainText('PDF · 29 dic 2026, 11:28')
      await expect(page.getByText('Para seguir, sube el comprobante.')).toBeVisible()
      // Fotos, con el diálogo de siempre.
      const elegir = page.waitForEvent('filechooser')
      await renglon(page, 'Comprobante de domicilio').getByRole('button', { name: 'Tomar fotos' }).click()
      await elegir
      await tomar(page, [await hoja(page, 'RECIBO DE EJEMPLO')])
      await page.getByRole('dialog').getByRole('button', { name: /^Subir 1 foto/ }).click()
      await expect(renglon(page, 'Comprobante de domicilio')).toContainText('1 foto · 29 dic 2026, 11:28')
      await expect(page.getByRole('status').filter({ hasText: 'Residente, propietario' })).toHaveText('Residente, propietario · Completos')
      await expect(siguiente(page)).toBeEnabled()
      await capturar(page, '04-completo')
      // Nada de archivos con su nombre original.
      expect(anclas.subidas.flatMap((s) => s.archivos.map((a) => a.nombre))).toEqual(['documento.pdf', 'foto-1.jpg'])

      await sinAviso(page)
      await siguiente(page).click()
      await expect(page.getByText('Paso 5 de 5 · Resumen')).toBeVisible()
      await expect(page.getByText('INE · Comprobante de domicilio')).toBeVisible()
      await capturar(page, '11-resumen')
      await page.getByRole('button', { name: /^Cobrar el alta/ }).click()
      await expect(page.getByRole('heading', { name: 'Alta y cobro de Rosa Ejemplo' })).toBeVisible()
      await elegirMetodo(page)
      await page.getByRole('button', { name: /^Confirmar/ }).first().click()
      await expect(page).toHaveURL(/\/ticket\//)
      expect(anclas.altas).toEqual([anclas.ultima])
    })

    test('«Atrás» del cobro y recargar conservan lo subido; 422 en el cobro: «Volver a Documentos» y lo vencido se vuelve a subir (11, 13, 14)', async ({ page }) => {
      const { anclas } = await entrar(page)
      await residenteHastaDocumentos(page)
      await subirPdf(page, renglon(page, 'INE'))
      await expect(renglon(page, 'INE')).toContainText('PDF ·')
      await subirPdf(page, renglon(page, 'Comprobante de domicilio'))
      await expect(siguiente(page)).toBeEnabled()
      await sinAviso(page)
      await siguiente(page).click()
      await page.getByRole('button', { name: /^Cobrar el alta/ }).click()
      await expect(page.getByRole('heading', { name: 'Alta y cobro de Rosa Ejemplo' })).toBeVisible()
      await page.goBack()
      await expect(page.getByText('Paso 5 de 5 · Resumen')).toBeVisible()
      await page.reload()
      await expect(page.getByText('INE · Comprobante de domicilio')).toBeVisible()
      await page.getByRole('button', { name: /^Volver|^Atrás/ }).click()
      await expect(renglon(page, 'INE')).toContainText('PDF ·')
      await sinAviso(page)
      await siguiente(page).click()
      await page.getByRole('button', { name: /^Cobrar el alta/ }).click()

      // Pasaron las 24 horas: la API no da de alta y no cobra.
      const primera = anclas.ultima
      anclas.anclas.get(primera)!.vencida = true
      await elegirMetodo(page)
      await page.getByRole('button', { name: /^Confirmar/ }).first().click()
      const texto = 'No se guardó el alta y no se cobró nada: faltan la INE y el comprobante. Lo subido se guarda 24 horas. Vuelve a Documentos para subirlos.'
      await expect(page.getByText(texto).first()).toBeVisible()
      // Confirmar queda como está: si se vuelve a tocar sin subir, sale lo mismo.
      await expect(page.getByRole('button', { name: /^Confirmar/ }).first()).toBeEnabled()
      await capturar(page, '13-cobro-falta-documento')
      await page.getByRole('button', { name: 'Volver a Documentos' }).click()
      await expect(page.getByText('Paso 4 de 5 · Documentos')).toBeVisible()
      await expect(renglon(page, 'INE')).toContainText('INE · Venció')
      await expect(renglon(page, 'INE')).toContainText('Lo subido se guarda 24 horas y se borró. Súbelo otra vez.')
      await capturar(page, '14-vencido')
      const segunda = anclas.ultima
      expect(segunda).not.toBe(primera)
      await subirPdf(page, renglon(page, 'INE'))
      await subirPdf(page, renglon(page, 'Comprobante de domicilio'))
      await expect(siguiente(page)).toBeEnabled()
      await sinAviso(page)
      await siguiente(page).click()
      await page.getByRole('button', { name: /^Cobrar el alta/ }).click()
      await elegirMetodo(page)
      await page.getByRole('button', { name: /^Confirmar/ }).first().click()
      await expect(page).toHaveURL(/\/ticket\//)
      expect(anclas.altas).toEqual([primera, segunda])
    })

    test('Confirmar con la ancla ya ligada a un alta guardada: «Esta alta ya se guardó» y «Ver al titular» abre su ficha', async ({ page }) => {
      const { anclas } = await entrar(page)
      await residenteHastaDocumentos(page)
      await subirPdf(page, renglon(page, 'INE'))
      await expect(renglon(page, 'INE')).toContainText('PDF ·')
      await subirPdf(page, renglon(page, 'Comprobante de domicilio'))
      await expect(siguiente(page)).toBeEnabled()
      await sinAviso(page)
      await siguiente(page).click()
      await page.getByRole('button', { name: /^Cobrar el alta/ }).click()
      anclas.yaRegistrada = 'maria'
      await elegirMetodo(page)
      await page.getByRole('button', { name: /^Confirmar/ }).first().click()
      await expect(page.getByText('Esta alta ya se guardó.').first()).toBeVisible()
      await page.getByRole('button', { name: 'Ver al titular' }).first().click()
      await expect(page).toHaveURL(/\/titular\/maria$/)
    })

    test('proveedor: el paso solo trae adicionales y no detiene; con uno, el alta lleva la ancla (12, 16 a 19, 21, 22)', async ({ page }) => {
      const { anclas } = await entrar(page)
      await page.goto('/alta')
      await page.getByRole('button', { name: 'Proveedor' }).click()
      await page.getByLabel('Nombre', { exact: true }).fill('Transportes Demo')
      await page.getByLabel('Teléfono').fill('5555550103')
      for (let i = 0; i < 3; i++) await siguiente(page).click()
      await expect(page.getByText('Paso 4 de 5 · Documentos')).toBeVisible()
      await expect(page.getByRole('heading', { name: 'Adicionales (opcional) · 0 de 5' })).toBeVisible()
      await expect(renglon(page, 'INE')).toHaveCount(0)
      await expect(siguiente(page)).toBeEnabled()
      await revisar(page, '21-proveedor-paso4', '#alta-form [role=group]')
      await capturar(page, '21-proveedor-paso4')

      const agregar = page.getByRole('group', { name: 'Agregar un archivo adicional' })
      await agregar.getByRole('button', { name: /^Subir PDF/ }).click()
      await expect(page.getByText('Escribe qué es antes de subirlo.')).toBeVisible()
      await expect(page.getByLabel('Qué es')).toBeFocused()
      await page.getByLabel('Qué es').fill('Carta poder')
      anclas.demora = 5000
      await subirPdf(page, agregar)
      await expect(page.getByText('Espera a que termine de subir.')).toBeVisible()
      await expect(siguiente(page)).toBeDisabled()
      await capturar(page, '18-adicional-subiendo')
      await expect(renglon(page, 'Carta poder')).toContainText('PDF · 29 dic 2026, 11:28', { timeout: 10_000 })
      anclas.demora = 0
      await expect(page.getByLabel('Qué es')).toHaveValue('')
      await sinAviso(page)
      await capturar(page, '22-proveedor-paso4-con-adicional')
      await renglon(page, 'Carta poder').getByRole('button', { name: 'Quitar Carta poder' }).click()
      await expect(renglon(page, 'Carta poder')).toHaveCount(0)
      await page.getByLabel('Qué es').fill('Acta constitutiva')
      await subirPdf(page, agregar)
      await expect(renglon(page, 'Acta constitutiva')).toBeVisible()
      await sinAviso(page)
      await siguiente(page).click()
      await expect(page.getByText('Paso 5 de 5 · Resumen')).toBeVisible()
      await expect(page.getByText('Acta constitutiva')).toBeVisible()
      await page.getByRole('button', { name: /^Guardar/ }).click()
      await expect(page).toHaveURL(/\/titular\//)
      expect(anclas.altas).toEqual([anclas.ultima])
      expect(anclas.subidas.map((s) => s.campos)).toEqual([{ clase: 'adicional', descripcion: 'Carta poder' }, { clase: 'adicional', descripcion: 'Acta constitutiva' }])
    })

    test('sin almacén en la privada: cuatro pasos y el alta no manda la ancla (D1)', async ({ page }) => {
      const { anclas } = await entrar(page)
      anclas.apagada = true
      await page.goto('/alta')
      await page.getByRole('button', { name: 'Visita programada' }).click()
      await page.getByLabel('Nombre', { exact: true }).fill('Visita Ejemplo')
      await page.getByLabel('Teléfono').fill('5555550104')
      for (let i = 0; i < 3; i++) await siguiente(page).click()
      await expect(page.getByText('Paso 4 de 4 · Resumen')).toBeVisible()
      await page.getByRole('button', { name: /^Guardar/ }).click()
      await expect(page).toHaveURL(/\/titular\//)
      expect(anclas.altas).toEqual([null])
    })
  })
}
