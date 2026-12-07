import { expect, test } from '@playwright/test'
import { entrarComo, sinViolacionesGraves, sufijo } from './f1'

// T-28 contra la API real con F1: importación con vista previa (errores por hoja, fila y columna,
// comparación de ESTATUS) y confirmación. Se usan CSV con claves únicas para poder repetir la corrida.

const csv = (nombre: string, contenido: string) => ({ name: nombre, mimeType: 'text/csv', buffer: Buffer.from(contenido) })

test.describe('T-28: importación (API real)', () => {
  test('AC-UX-17/42/45: vista previa con errores, diferencias de ESTATUS, solo diferencias; confirma solo las válidas', async ({ page }) => {
    await entrarComo(page, 'admin.demo', 'Demo Norte')
    const s = sufijo()
    const num = (n: number) => String(Date.now() * 10 + n).slice(-8)

    // 1) Titulares: dos proveedores nuevos con su clave.
    await page.goto('/configuracion/importar')
    await expect(page.getByRole('heading', { name: 'Configuración · Importar' })).toBeVisible()
    await page.getByTestId('archivo-importacion').setInputFiles(
      csv('titulares.csv', `clave_externa,tipo,nombre,celular,razon_social\nI${s}A,proveedor,Proveedor Uno ${s},5555500311,Uno SA\nI${s}B,proveedor,Proveedor Dos ${s},5555500312,Dos SA\n`),
    )
    await expect(page.getByText('Vista previa: aún no se guardó nada')).toBeVisible()
    await page.getByRole('button', { name: /^Importar 2 filas válidas/ }).click()
    await expect(page.getByRole('dialog')).toContainText('Se guardan todas juntas o no se guarda ninguna')
    await expect(page.getByRole('button', { name: 'Volver' })).toBeFocused() // el foco inicial no va en lo que confirma
    await page.getByRole('button', { name: 'Importar', exact: true }).click()
    await expect(page.getByRole('status').filter({ hasText: 'Se guardaron 2 filas nuevas' })).toBeVisible()

    // 2) TAGs: uno corto y uno repetido (errores) y dos válidos, uno con ESTATUS distinto al que calcula InnovAccess.
    await page.getByRole('button', { name: 'Importar otro archivo' }).click()
    const a = num(1)
    const b = num(2)
    await page.getByTestId('archivo-importacion').setInputFiles(
      csv('tags.csv', `numero,titular,pagado_hasta,estatus\n1000001,I${s}A,2026-10,OK\n${a},I${s}A,2026-12,OK\n${b},I${s}B,2026-12,SUSPENDER\n${b},I${s}B,2026-12,OK\n`),
    )
    await expect(page.getByRole('heading', { name: /^Errores \(2\)/ })).toBeVisible()
    await expect(page.getByText('Hoja Tags · fila 2 · columna numero')).toBeVisible()
    await expect(page.getByText('El TAG debe tener exactamente 8 dígitos.')).toBeVisible()
    await expect(page.getByText('El TAG está repetido en el archivo.')).toBeVisible()
    await expect(page.getByText('La columna REVISIÓN del archivo, si la trae, se ignora.')).toBeVisible()
    const tabla = page.getByRole('table', { name: 'TAGs de la importación' })
    await expect(tabla).toContainText(a)
    await expect(tabla).toContainText('≠ DIFERENCIA') // SUSPENDER del Excel contra lo que calcula InnovAccess
    await expect(page.getByText(/Se importa el estado calculado por InnovAccess/)).toBeVisible()
    await sinViolacionesGraves(page)

    const filtro = page.getByRole('checkbox', { name: /^Solo diferencias/ })
    const difs = Number(/\((\d+)\)/.exec((await filtro.evaluate((e) => e.closest('label')?.textContent)) ?? '')?.[1])
    expect(difs).toBeGreaterThanOrEqual(1)
    await filtro.check()
    await expect(tabla.getByRole('row')).toHaveCount(difs + 1) // encabezado y las filas con diferencia
    await expect(tabla).toContainText(b)

    // Las diferencias no bloquean: se importan las 2 válidas.
    await page.getByRole('button', { name: /^Importar 2 filas válidas/ }).click()
    await page.getByRole('button', { name: 'Importar', exact: true }).click()
    await expect(page.getByRole('status').filter({ hasText: 'Se guardaron 2 filas nuevas' })).toBeVisible()
  })

  test('AC-UX-79: un celular mal escrito entra vacío con advertencia, en su sección y sin bloquear el botón', async ({ page }) => {
    await entrarComo(page, 'admin.demo', 'Demo Norte')
    const s = sufijo()
    await page.goto('/configuracion/importar')
    await page.getByTestId('archivo-importacion').setInputFiles(
      csv('titulares.csv', `clave_externa,tipo,nombre,celular,razon_social\nW${s}A,proveedor,Proveedor Aviso ${s},87100000,Aviso SA\n`),
    )
    await expect(page.getByRole('heading', { name: 'Errores (0): estas filas no se importan' })).toBeVisible()
    await expect(page.getByRole('heading', { name: /^Advertencias \(1\): estas filas sí se importan/ })).toBeVisible()
    await expect(page.getByText('Hoja Titulares · fila 2 · columna celular')).toBeVisible()
    await expect(page.getByText(/no tiene 10 dígitos\. Se importa con teléfono provisional/)).toBeVisible()
    await expect(page.getByRole('button', { name: /^Importar 1 fila válida \(1 con advertencia\)/ })).toBeEnabled()
    await sinViolacionesGraves(page)
    await page.getByRole('button', { name: /^Importar 1 fila válida/ }).click()
    await page.getByRole('button', { name: 'Importar', exact: true }).click()
    await expect(page.getByRole('status').filter({ hasText: 'Se guardaron 1 filas nuevas' })).toBeVisible()
  })

  test('Sin filas válidas no se puede confirmar; Cancelar no deja rastro; un archivo que no es Excel ni CSV se rechaza', async ({ page }) => {
    await entrarComo(page, 'admin.demo', 'Demo Norte')
    await page.goto('/configuracion/importar')
    await page.getByTestId('archivo-importacion').setInputFiles(csv('tags.csv', 'numero,titular,pagado_hasta,estatus\n123,NOEXISTE,2026-10,OK\n'))
    await expect(page.getByRole('button', { name: /^Importar 0 filas válidas/ })).toBeDisabled()
    await expect(page.getByText('El titular no está en el archivo ni en el sistema.')).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.getByRole('button', { name: 'Elegir archivo' })).toBeVisible()

    await page.getByTestId('archivo-importacion').setInputFiles({ name: 'datos.txt', mimeType: 'text/plain', buffer: Buffer.from('hola') })
    await expect(page.getByRole('alert')).toContainText(/Excel|CSV|xlsx/)
  })

  test('La plantilla se descarga y el supervisor no ve Importar', async ({ page }) => {
    await entrarComo(page, 'admin.demo', 'Demo Norte')
    await page.goto('/configuracion/importar')
    const bajada = page.waitForEvent('download')
    await page.getByRole('button', { name: 'Descargar la plantilla' }).click()
    expect((await bajada).suggestedFilename()).toBe('plantilla-innovaccess.xlsx')
    await page.getByRole('button', { name: 'Salir' }).click()
    await entrarComo(page, 'super.norte')
    await page.goto('/configuracion/importar')
    await expect(page.getByRole('button', { name: 'Elegir archivo' })).toHaveCount(0)
  })
})
