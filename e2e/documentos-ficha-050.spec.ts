import { expect, test, type Page } from '@playwright/test'
import { fichaDeMaria } from './api-falsa'
import { doc, entrar, PDF, revisar } from './documentos-falsos'

// Spec 050 (enmienda A4), frame 23: los adicionales en la pantalla Documentos de la ficha. API simulada; personas y archivos inventados. Con
// CAPTURAS_050=<carpeta> guarda la pantalla a 1180 (iPad horizontal) y 390 (celular).

const MEDIDAS = [[1180, 820, false], [390, 844, true]] as const
const PAGINA = '/titular/maria/documentos'
const capturar = async (page: Page, frame: string) => {
  const carpeta = process.env.CAPTURAS_050
  if (!carpeta) return
  const { width, height } = page.viewportSize()!
  const alto = await page.evaluate(() => { const m = document.querySelector('main')!; return m.scrollHeight - m.clientHeight + window.innerHeight })
  await page.setViewportSize({ width, height: Math.max(height, Math.min(alto, 2600)) })
  await page.mouse.move(1, 1)
  await page.waitForTimeout(300)
  await page.screenshot({ path: `${carpeta}/${frame}-${width}.png` })
  await page.setViewportSize({ width, height })
}
const completos = [
  doc('ine', { id: 'd-ine', subidoEn: '2026-12-29T17:28:00.000Z' }),
  doc('comprobante_domicilio', { id: 'd-comp', origen: 'pdf', paginas: null, subidoEn: '2026-12-29T17:29:00.000Z' }),
  doc('adicional', { id: 'ad1', descripcion: 'Carta poder', paginas: 3, subidoEn: '2026-12-29T17:35:00.000Z' }),
  doc('adicional', { id: 'ad2', descripcion: 'Acta constitutiva', origen: 'pdf', paginas: null, subidoEn: '2026-12-29T17:37:00.000Z' }),
]
const tarjeta = (page: Page) => page.getByRole('region', { name: /^Adicionales \(opcional\)/ })
async function subirPdf(page: Page, boton: ReturnType<Page['getByRole']>) {
  const elegir = page.waitForEvent('filechooser')
  await boton.click()
  await (await elegir).setFiles({ name: 'Carta de alguien.pdf', mimeType: 'application/pdf', buffer: PDF })
}

for (const [ancho, alto, dedo] of MEDIDAS) {
  test.describe(`a ${ancho}`, () => {
    test.use({ viewport: { width: ancho, height: alto }, ...(dedo ? { hasTouch: true, isMobile: true } : {}) })

    test('supervisor: ve, abre, reemplaza y agrega adicionales; no cuentan en «Faltan» (23)', async ({ page }) => {
      const { docs } = await entrar(page, 'super.norte', PAGINA, (d) => { d.adicionales = true; d.documentos = [...completos] })
      await expect(page.getByRole('status').filter({ hasText: 'Residente' })).toHaveText('Residente, propietario · Completos')
      await expect(tarjeta(page).getByRole('heading', { level: 2 })).toHaveText('Adicionales (opcional) · 2 de 5')
      await expect(tarjeta(page).getByRole('group', { name: 'Carta poder' })).toContainText('3 fotos · 29 dic 2026, 11:35 · caja.norte')
      await revisar(page, '23-ficha-adicionales')
      await capturar(page, '23-ficha-adicionales')

      const carta = tarjeta(page).getByRole('group', { name: 'Carta poder' })
      await carta.getByRole('button', { name: 'Reemplazar Carta poder' }).click()
      const elegir = page.waitForEvent('filechooser')
      await page.getByRole('menuitem', { name: 'Subir PDF' }).click()
      await (await elegir).setFiles({ name: 'Carta de alguien.pdf', mimeType: 'application/pdf', buffer: PDF })
      await expect(tarjeta(page).getByRole('group', { name: 'Carta poder' })).toContainText('PDF ·')
      const reemplazo = docs.subidas.at(-1)!.filter((p) => p.nombre === null).map((p) => [p.campo, p.datos.toString()])
      expect(reemplazo).toEqual([['clase', 'adicional'], ['reemplaza', 'ad1'], ['descripcion', 'Carta poder']])

      const agregar = tarjeta(page).getByRole('group', { name: 'Agregar un archivo adicional' })
      await agregar.getByLabel('Qué es').fill('Poder notarial')
      await subirPdf(page, agregar.getByRole('button', { name: 'Subir PDF del archivo adicional' }))
      await expect(tarjeta(page).getByRole('group', { name: 'Poder notarial' })).toBeVisible()
      await expect(tarjeta(page).getByRole('heading', { level: 2 })).toHaveText('Adicionales (opcional) · 3 de 5')
      await expect(agregar.getByLabel('Qué es')).toHaveValue('')
      // Los archivos viajan con nombre fijo.
      expect(docs.subidas.flatMap((x) => x.filter((p) => p.nombre !== null).map((p) => p.nombre))).toEqual(['documento.pdf', 'documento.pdf'])

      await tarjeta(page).getByRole('group', { name: 'Poder notarial' }).getByRole('button', { name: 'Abrir Poder notarial' }).click()
      await expect(page.getByRole('dialog')).toBeVisible()
      expect(docs.abiertos).toBe(1)
    })

    test('la caja solo agrega: sin Abrir ni Reemplazar', async ({ page }) => {
      await entrar(page, 'caja.norte', PAGINA, (d) => { d.adicionales = true; d.documentos = [...completos] })
      const carta = tarjeta(page).getByRole('group', { name: 'Carta poder' })
      await expect(carta).toBeVisible()
      await expect(carta.getByRole('button')).toHaveCount(0)
      await expect(tarjeta(page).getByLabel('Qué es')).toBeVisible()
    })

    test('proveedor sin nada pedido ni subido: su ficha trae «Documentos» con «Agregar archivo»; sin almacén, como hoy', async ({ page }) => {
      const proveedor = (d: { adicionales: boolean }, api: { titulares: Map<string, unknown> }) => { d.adicionales = true; api.titulares.set('maria', { ...fichaDeMaria(), tipo: 'proveedor', tenencia: null, razonSocial: 'Transportes Demo' }) }
      await entrar(page, 'caja.norte', '/titular/maria', proveedor)
      const tarjeta = page.getByRole('region', { name: 'Documentos' })
      await expect(tarjeta.getByRole('button', { name: 'Agregar un archivo adicional' })).toBeVisible()
      await expect(tarjeta).not.toContainText(/Falta|Completar|Completos/)
      await expect(page.getByText('Faltan documentos')).toHaveCount(0)
      await tarjeta.scrollIntoViewIfNeeded()
      await capturar(page, '23b-ficha-proveedor')
      await tarjeta.getByRole('button', { name: 'Agregar un archivo adicional' }).click()
      await expect(tarjeta.page().getByRole('region', { name: /^Adicionales \(opcional\) · 0 de 5/ })).toBeVisible()
      await revisar(page, '23b-pantalla-proveedor')
    })

    test('proveedor sin almacén: sin tarjeta «Documentos»', async ({ page }) => {
      await entrar(page, 'caja.norte', '/titular/maria', (d, api) => { d.habilitado = false; api.titulares.set('maria', { ...fichaDeMaria(), tipo: 'proveedor', tenencia: null }) })
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
      await expect(page.getByRole('button', { name: /^Agregar TAG/ }).first()).toBeVisible()
      await expect(page.getByRole('region', { name: 'Documentos' })).toHaveCount(0)
    })

    test('administrador: Eliminar con motivo', async ({ page }) => {
      const { docs } = await entrar(page, 'admin.demo', PAGINA, (d) => { d.adicionales = true; d.documentos = [...completos] })
      const carta = tarjeta(page).getByRole('group', { name: 'Carta poder' })
      await carta.getByRole('button', { name: 'Más acciones de Carta poder' }).click()
      await page.getByRole('menuitem', { name: 'Eliminar' }).click()
      const d = page.getByRole('dialog', { name: 'Eliminar Carta poder' })
      await d.getByLabel('Motivo (obligatorio)').fill('Se subió por error')
      await d.getByRole('button', { name: 'Eliminar' }).click()
      await expect(carta).toHaveCount(0)
      expect(docs.documentos.map((x) => x.id)).not.toContain('ad1')
    })
  })
}
