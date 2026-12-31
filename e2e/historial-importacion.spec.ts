import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { ApiFalsa, CONTRASENA, historialDemo, vistaPreviaImportacion } from './api-falsa'
import { quieto } from './quieto'

// SPEC 015 (D-9, D-11; docs/diseno/015): panel "Historial de pagos" en la vista previa de importación, contra la API simulada.
// La unidad es la celda (un TAG en un mes); el historial no cuenta en `conteos`.

test.use({ viewport: { width: 1366, height: 768 } })

async function entrarComoAdmin(page: Page) {
  const api = new ApiFalsa()
  await api.instalar(page)
  await page.goto('/entrar')
  await page.getByLabel('Usuario').fill('admin.demo')
  await page.getByLabel('Contraseña').fill(CONTRASENA)
  await page.keyboard.press('Enter')
  await expect(page.getByRole('heading', { name: 'Elegir privada' })).toBeVisible()
  await page.getByRole('radio', { name: /Demo Norte/ }).click()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('navigation', { name: 'Principal' })).toBeVisible()
  return api
}

async function subir(page: Page, nombre = 'historial.xlsx') {
  await page.goto('/configuracion/importar')
  await page.getByTestId('archivo-importacion').setInputFiles({ name: nombre, mimeType: 'text/csv', buffer: Buffer.from('x') })
}

async function sinViolacionesGraves(page: Page) {
  await quieto(page)
  const r = await new AxeBuilder({ page }).analyze()
  expect(r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'), JSON.stringify(r.violations.map((v) => v.id))).toEqual([])
}

const panelHistorial = (page: Page) => page.getByRole('region', { name: 'Historial de pagos (hoja Historial)' })
const cifra = (page: Page, tabla: string, renglon: string) => page.getByRole('table', { name: tabla, exact: true }).getByRole('row', { name: new RegExp(`^${renglon}\\b`) }).getByRole('cell')

const SOLO_HISTORIAL = () =>
  vistaPreviaImportacion({
    historial: historialDemo({
      nuevas: 1402, actualizadas: 0, aCero: 0, sinCambios: 0,
      omitidas: { traslape: 74, tagInexistente: 4, valorInvalido: 3, anteriorA2022: 0, tagRepetido: 0, tagInvalido: 0, mesInvalido: 0 },
    }),
  })

test.describe('historial de pagos en la importación (SPEC 015, AC-12)', () => {
  test('ayuda de la pestaña: subtítulo y párrafo de la hoja Historial (frame 04)', async ({ page }) => {
    await entrarComoAdmin(page)
    await page.goto('/configuracion/importar')
    await expect(page.getByText('Sube domicilios, titulares, vehículos, TAGs o el historial de pagos de un Excel o CSV; antes de guardar ves qué pasaría.')).toBeVisible()
    await expect(page.getByRole('region', { name: 'Elige el archivo' })).toContainText('La hoja Historial es opcional: trae cuántos meses pagó cada TAG en cada mes desde marzo de 2022 (columnas tag, mes y meses_pagados). Un archivo puede traer solo esa hoja.')
  })

  test('archivo con TAGs e historial: conteos, panel, 7 motivos con su total y confirmar ambos (frame 01)', async ({ page }) => {
    const api = await entrarComoAdmin(page)
    api.importacion = vistaPreviaImportacion({
      conteos: { nuevas: 2, actualizadas: 3, sinCambios: 1, conError: 0, conAdvertencia: 1, conservados: 0 },
      advertencias: [{ hoja: 'Titulares', fila: 4, columna: 'telefono', motivo: 'El teléfono no tiene 10 dígitos: se importa sin teléfono.' }],
      historial: historialDemo(),
    })
    await subir(page, 'demo-norte-2026-12.xlsx')

    // Los conteos de filas siguen (el historial no se suma ahí) y el panel va entre ellos y la rejilla de Errores.
    await expect(page.getByText('filas nuevas')).toBeVisible()
    const panel = panelHistorial(page)
    await expect(panel).toBeVisible()
    const h2 = await page.getByRole('heading', { level: 2 }).allTextContents()
    expect(h2.indexOf('Historial de pagos (hoja Historial)')).toBeLessThan(h2.findIndex((t) => t.startsWith('Errores')))

    await expect(panel.locator('dt:text-is("Meses del archivo") + dd')).toHaveText('mar 2022–nov 2026 (57 meses)')
    await expect(panel.locator('dt:text-is("Mes de arranque") + dd')).toHaveText('oct 2026 · 37 tickets de servicio en ese mes')
    await expect(panel.locator('dt:text-is("Se guardan") + dd')).toHaveText('mar 2022–sep 2026 (55 meses)')
    await expect(panel).toContainText('los meses del archivo de oct 2026 en adelante no se guardan.')

    await expect(cifra(page, 'Entran (celdas)', 'Nuevas')).toHaveText('1,284')
    await expect(cifra(page, 'Entran (celdas)', 'Pasan a cero')).toHaveText('5')
    await expect(cifra(page, 'Entran (celdas)', 'Total')).toHaveText('2,238')
    // 7 motivos de la API en 5 renglones: tagInvalido, mesInvalido y valorInvalido van juntos en "Celda inválida".
    await expect(cifra(page, 'No entran (celdas)', 'Traslape con tickets')).toHaveText('74')
    await expect(cifra(page, 'No entran (celdas)', 'TAG inexistente')).toHaveText('4')
    await expect(cifra(page, 'No entran (celdas)', 'Celda inválida')).toHaveText('3')
    await expect(cifra(page, 'No entran (celdas)', 'Anterior a mar 2022')).toHaveText('2')
    await expect(cifra(page, 'No entran (celdas)', 'TAG repetido')).toHaveText('3')
    await expect(cifra(page, 'No entran (celdas)', 'Total')).toHaveText('86')
    await expect(panel).toContainText('Una celda inválida trae un TAG que no es de 8 dígitos, un mes que no es AAAA-MM o, en meses_pagados, texto, decimales, un número negativo o mayor que 120.')
    await expect(panel).toContainText('1 TAG no existe en Demo Norte: 90004417. Dalo de alta en la hoja Tags o corrígelo en el Excel.')
    await expect(panel.getByRole('note')).toHaveText('Conviene confirmar fuera del horario de caja. Mientras se guarda el historial, los cobros de Demo Norte esperan a que termine.')
    await sinViolacionesGraves(page)

    const importar = page.getByRole('button', { name: /^Importar 6 filas válidas \(1 con advertencia\) y el historial/ })
    await expect(importar).toBeEnabled()
    await expect(importar).toHaveAttribute('aria-describedby', 'nota-caja')
    await importar.click()
    const dialogo = page.getByRole('dialog', { name: 'Importar 6 filas válidas y el historial a Demo Norte' })
    await expect(dialogo).toContainText('El historial se guarda en la misma operación: 2,238 celdas de mar 2022 a sep 2026.')
    await expect(dialogo.getByRole('note')).toHaveText('Hazlo fuera del horario de caja. Mientras se guarda, los cobros de Demo Norte esperan a que termine.')
    await dialogo.getByRole('button', { name: 'Importar' }).click()

    const final = page.getByRole('region', { name: 'Importación guardada' })
    await expect(final).toContainText('Se guardaron 2 filas nuevas y 3 actualizadas en Demo Norte.')
    await expect(final).toContainText('Historial de pagos: 1,284 celdas nuevas, 37 actualizadas y 5 en cero, de mar 2022 a sep 2026.')
    expect(api.importacionesConfirmadas).toEqual(['imp-015'])
  })

  test('solo historial: sin conteos de filas, confirmar habilitado (también con Enter) y diálogo con aviso de caja (frames 02 y 03)', async ({ page }) => {
    const api = await entrarComoAdmin(page)
    api.importacion = SOLO_HISTORIAL()
    await subir(page, 'historial-demo-norte.xlsx')

    await expect(panelHistorial(page)).toBeVisible()
    await expect(page.getByText('filas nuevas')).toHaveCount(0)
    for (const nombre of [/^Errores/, /^Advertencias/, /^Unidades$/, /^TAGs:/]) await expect(page.getByRole('region', { name: nombre })).toHaveCount(0)
    await expect(cifra(page, 'Entran (celdas)', 'Total')).toHaveText('1,402')
    await expect(cifra(page, 'No entran (celdas)', 'Total')).toHaveText('81')

    const importar = page.getByRole('button', { name: /^Importar el historial de pagos/ })
    await expect(importar).toBeEnabled()
    await expect(page.getByText(/^No hay filas/)).toHaveCount(0)

    // Enter con el foco fuera de un control abre la confirmación (antes exigía validas > 0).
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur())
    await page.keyboard.press('Enter')
    const dialogo = page.getByRole('dialog', { name: 'Importar el historial de pagos a Demo Norte' })
    await expect(dialogo).toBeVisible()
    await expect(dialogo.getByRole('button', { name: 'Volver' })).toBeFocused()
    await expect(dialogo).toContainText('Se guardan 1,402 celdas de mar 2022 a sep 2026, todas juntas o ninguna. 81 no entran: 74 por traslape con tickets, 4 de un TAG que no existe y 3 inválidas. Desde InnovAccess no se deshace.')
    await expect(dialogo.getByRole('note')).toHaveText('Hazlo fuera del horario de caja. Mientras se guarda, los cobros de Demo Norte esperan a que termine.')
    await sinViolacionesGraves(page)

    await dialogo.getByRole('button', { name: 'Importar' }).click()
    const final = page.getByRole('region', { name: 'Importación guardada' })
    await expect(final.getByRole('status')).toHaveText('Historial de pagos: 1,402 celdas nuevas, 0 actualizadas y 0 en cero, de mar 2022 a sep 2026.')
    expect(api.importacionesConfirmadas).toEqual(['imp-015'])
  })

  test('más TAGs inexistentes que los mostrados: 20 números y "y N más"; sin celdas que entren no se confirma', async ({ page }) => {
    const api = await entrarComoAdmin(page)
    const cien = Array.from({ length: 100 }, (_, i) => String(90004400 + i))
    api.importacion = vistaPreviaImportacion({
      historial: historialDemo({
        arranque: { mes: '2022-03', tickets: 1 }, hastaGuardado: null,
        nuevas: 0, actualizadas: 0, aCero: 0, sinCambios: 0,
        omitidas: { traslape: 10, tagInexistente: 140, valorInvalido: 0, anteriorA2022: 0, tagRepetido: 0, tagInvalido: 0, mesInvalido: 0 },
        tagsInexistentes: cien, tagsInexistentesTotal: 130,
      }),
    })
    await subir(page)

    const panel = panelHistorial(page)
    await expect(panel.locator('dt:text-is("Mes de arranque") + dd')).toHaveText('mar 2022 · 1 ticket de servicio en ese mes')
    await expect(panel.locator('dt:text-is("Se guardan") + dd')).toHaveText('Ningún mes: todos son de tickets')
    const linea = panel.locator('p', { hasText: /^130 TAGs no existen en Demo Norte:/ })
    await expect(linea).toContainText('90004400, 90004401')
    await expect(linea).toContainText('90004419 y 110 más. Dalos de alta en la hoja Tags o corrígelos en el Excel.')
    await expect(linea).not.toContainText('90004420')

    // C-1: sin celdas que entren no hay aviso de caja ni descripción en el botón.
    await expect(panel.getByRole('note')).toHaveCount(0)
    await expect(page.getByRole('button', { name: /^Importar el historial de pagos/ })).toBeDisabled()
    await expect(page.getByRole('button', { name: /^Importar el historial de pagos/ })).not.toHaveAttribute('aria-describedby')
    await expect(page.getByText('No hay filas ni celdas válidas: corrige el archivo y súbelo de nuevo.')).toBeVisible()
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur())
    await page.keyboard.press('Enter')
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await sinViolacionesGraves(page)
  })
})
