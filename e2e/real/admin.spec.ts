import { expect, test } from '@playwright/test'
import { entrarComo, sinViolacionesGraves, unico } from './f1'

test.describe('T-27: administración con la API real', () => {
  test('AC-56: el cajero no ve Configuración y por enlace directo recibe Sin permiso', async ({ page }) => {
    await entrarComo(page, 'caja.norte')
    await expect(page.getByRole('navigation', { name: 'Principal' }).getByRole('link', { name: 'Configuración' })).toHaveCount(0)
    await page.goto('/configuracion/precios')
    await expect(page.getByText('Configuración es del administrador')).toBeVisible()
  })

  test('AC-UX-45/56: precios con confirmación antes y después; con tickets emitidos la API pide fecha posterior', async ({ page }) => {
    await entrarComo(page, 'admin.demo', 'Demo Norte')
    await page.getByRole('link', { name: 'Configuración' }).click()
    await expect(page.getByRole('heading', { name: 'Configuración de Demo Norte' })).toBeVisible()
    const campo = page.getByLabel('Proveedor · mensualidad')
    const antes = await campo.inputValue()
    const nuevo = antes === '$117.00' ? '118' : '117'
    await campo.fill(nuevo) // AC-UX-16: 118 se muestra $118.00 al salir
    await campo.blur()
    await expect(campo).toHaveValue(`$${nuevo}.00`)
    await page.getByRole('button', { name: 'Revisar cambio' }).click()
    const confirmar = page.getByRole('region', { name: /Confirmar cambio/ })
    await expect(confirmar).toContainText(`${antes} → $${nuevo}.00`)
    await expect(confirmar).toContainText('Los tickets ya emitidos no cambian')
    await sinViolacionesGraves(page)
    // Con tickets emitidos (la E2E de cobro los crea), "desde ahora" no se permite: se ve el mensaje de la API.
    await confirmar.getByRole('button', { name: /Guardar/ }).click()
    await expect(confirmar.getByRole('alert')).toContainText('elige una fecha posterior')
    // Con una fecha posterior sí guarda; esa versión queda programada y el precio vigente no cambia.
    await confirmar.getByRole('button', { name: 'Volver' }).click()
    await page.getByLabel('Aplica desde (opcional)').fill(`${2040 + (Date.now() % 50)}-01-01`)
    await page.getByRole('button', { name: 'Revisar cambio' }).click()
    await page.getByRole('region', { name: /Confirmar cambio/ }).getByRole('button', { name: /Guardar/ }).click()
    await expect(page.getByText('Precios guardados')).toBeVisible()
  })

  test('Precios: una anualidad de 13 meses se rechaza antes de enviar', async ({ page }) => {
    await entrarComo(page, 'admin.demo', 'Demo Norte')
    await page.goto('/configuracion/precios')
    await page.getByLabel(/Anualidad · meses que se cobran de 12/).fill('13')
    await expect(page.getByText('Escribe un número entero de 1 a 12.')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Revisar cambio' })).toBeDisabled()
  })

  test('Métodos de pago: no se puede dejar sin método por omisión', async ({ page }) => {
    await entrarComo(page, 'admin.demo', 'Demo Norte')
    await page.goto('/configuracion/precios')
    for (const m of ['Efectivo', 'Tarjeta', 'Transferencia']) {
      const c = page.getByRole('group', { name: 'Métodos habilitados' }).getByRole('checkbox', { name: new RegExp(m) })
      if (await c.isChecked()) await c.uncheck()
    }
    await expect(page.getByText('Habilita al menos un método')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Guardar métodos' })).toBeDisabled()
  })

  test('AC-UX-46/47: descuentos, crear y desactivar con confirmación', async ({ page }) => {
    await entrarComo(page, 'admin.demo', 'Demo Norte')
    await page.goto('/configuracion/descuentos')
    const nombre = unico('Demo')
    await page.getByLabel('Nombre').fill(nombre)
    await page.getByRole('textbox', { name: 'Valor', exact: true }).fill('20')
    await page.getByRole('button', { name: 'Crear', exact: true }).click()
    await expect(page.getByRole('cell', { name: nombre, exact: true })).toBeVisible()
    await page.getByRole('button', { name: `Desactivar ${nombre}` }).click()
    await expect(page.getByRole('region', { name: `Desactivar el descuento ${nombre}` })).toContainText('Los tickets que ya lo usaron conservan su descuento')
    await page.getByRole('button', { name: 'Desactivar', exact: true }).click()
    await expect(page.getByRole('row', { name: new RegExp(nombre) })).toContainText('Inactivo')
    await sinViolacionesGraves(page)
  })

  test('Ciclos: un ciclo traslapado muestra el error de la API; y el tope escolar rechaza 0', async ({ page }) => {
    await entrarComo(page, 'admin.demo', 'Demo Norte')
    await page.goto('/configuracion/ciclos')
    await page.getByLabel('Nombre').fill(unico('Ciclo'))
    await page.getByLabel('Inicio').fill('2030-09-01')
    await page.getByLabel('Fin').fill('2031-03-31')
    await page.getByRole('button', { name: 'Agregar ciclo' }).click()
    await expect(page.getByText(/1 sep 2030 a 31 mar 2031/)).toBeVisible()
    await page.getByLabel('Nombre').fill(unico('Otro'))
    await page.getByLabel('Inicio').fill('2031-01-01')
    await page.getByLabel('Fin').fill('2031-06-30')
    await page.getByRole('button', { name: 'Agregar ciclo' }).click()
    await expect(page.getByRole('alert').first()).toContainText(/traslap/i)
    await page.getByLabel('Meses (por omisión 12)').fill('0')
    await expect(page.getByText('Escribe un número entero mayor que 0.')).toBeVisible()
    await sinViolacionesGraves(page)
  })

  test('Cobranza: cambia los meses de gracia con confirmación', async ({ page }) => {
    await entrarComo(page, 'admin.demo', 'Demo Norte')
    await page.goto('/configuracion/cobranza')
    const gracia = page.getByLabel('Meses de gracia')
    const original = await gracia.inputValue()
    await gracia.fill(original === '2' ? '1' : '2')
    await page.getByRole('button', { name: 'Revisar cambio' }).click()
    await page.getByRole('region', { name: /Confirmar cambio/ }).getByRole('button', { name: /Guardar/ }).click()
    await expect(page.getByText('Cobranza guardada')).toBeVisible()
    await page.reload()
    await expect(page.getByLabel('Meses de gracia')).not.toHaveValue(original)
    await sinViolacionesGraves(page)
  })

  test('AC-UX-68: logo con archivo inválido, luego válido; la vista previa aparece', async ({ page }) => {
    await entrarComo(page, 'admin.demo', 'Demo Norte')
    await page.goto('/configuracion/logo')
    await page.locator('input[type=file]').setInputFiles({ name: 'logo-demo.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4') })
    await expect(page.getByRole('alert')).toContainText('logo-demo.pdf no se puede usar: solo PNG, JPEG o WebP. El logo anterior no cambió.')
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64')
    await page.locator('input[type=file]').setInputFiles({ name: 'logo.png', mimeType: 'image/png', buffer: png })
    await expect(page.getByRole('status')).toContainText('Logo de la empresa guardado')
    await expect(page.getByAltText('Logo en color')).toBeVisible()
  })

  test('AC-UX-57/62: usuarios, alta con privadas y la regla de al menos una', async ({ page }) => {
    await entrarComo(page, 'admin.demo', 'Demo Norte')
    await page.goto('/configuracion/usuarios')
    const usuario = unico('caja.t27').replace(/ /g, '.')
    await page.getByLabel('Usuario', { exact: true }).fill(usuario)
    await page.getByLabel('Nombre', { exact: true }).fill('Prueba T27')
    await page.getByLabel(/Contraseña inicial/).fill('clave-larga-123')
    await expect(page.getByText('Marca al menos una privada para guardar.')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Crear usuario' })).toBeDisabled()
    await page.getByRole('checkbox', { name: 'Demo Sur' }).check()
    await page.getByRole('button', { name: 'Crear usuario' }).click()
    await expect(page.getByRole('row', { name: new RegExp(usuario) })).toContainText('Demo Sur')
    await sinViolacionesGraves(page)
  })

  test('AC-UX-71/AC-116: "Todas las privadas" con totales por privada', async ({ page }) => {
    await entrarComo(page, 'admin.demo', 'Demo Norte')
    await page.getByRole('link', { name: 'Reportes' }).click()
    await page.getByLabel('Privada').click()
    await page.getByRole('option', { name: 'Todas las privadas' }).click()
    await expect(page.getByRole('heading', { name: 'Todas las privadas de Accesos Demo' })).toBeVisible()
    await expect(page.getByRole('region', { name: /Totales por privada/ })).toContainText('Total general')
    await sinViolacionesGraves(page)
  })

  test('AC-2: el administrador da de alta una privada copiando la configuración de otra', async ({ page }) => {
    await entrarComo(page, 'admin.demo', 'Demo Norte')
    await page.goto('/configuracion/privadas')
    await page.getByRole('button', { name: 'Nueva privada' }).click()
    const nombre = unico('Demo Copia')
    await page.getByLabel('Nombre de la privada').fill(nombre)
    await page.getByLabel('Organización para la carga al panel').fill('ORG-COPIA')
    await page.getByLabel('Folio inicial (propio, nunca se copia)').fill('50000')
    await page.getByLabel(/Copiar la configuración de/).click()
    await page.getByRole('option', { name: 'Demo Norte' }).click()
    await page.getByRole('button', { name: 'Ver resumen' }).click()
    const resumen = page.getByRole('region', { name: 'Resumen antes de guardar' })
    await expect(resumen).toContainText('Se copia la configuración de Demo Norte')
    await resumen.getByRole('button', { name: /Guardar/ }).click()
    await expect(page.getByText(nombre)).toBeVisible()
  })
})
