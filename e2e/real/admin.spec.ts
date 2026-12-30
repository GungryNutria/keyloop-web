import { expect, test } from '@playwright/test'
import { altaCobrada, cambiarA, entrarComo, sinViolacionesGraves, unico } from './f1'

test.describe('T-27: administración con la API real', () => {
  test('AC-56: el cajero no ve Configuración y por enlace directo recibe Sin permiso', async ({ page }) => {
    await entrarComo(page, 'caja.norte')
    await expect(page.getByRole('navigation', { name: 'Principal' }).getByRole('link', { name: 'Configuración' })).toHaveCount(0)
    await page.goto('/configuracion/precios')
    await expect(page.getByText('Configuración es del administrador')).toBeVisible()
  })

  test('AC-UX-45/56: precios con confirmación antes y después; con tickets emitidos la API pide fecha posterior', async ({ page }) => {
    // En una base recién sembrada todavía no hay una tarifa de hoy con tickets, y «desde ahora» sí se guarda: entonces la prueba cobra un
    // alta con ella y vuelve a intentar. No depende de lo que hayan hecho otras.
    test.setTimeout(90_000)
    const confirmar = page.getByRole('region', { name: /Confirmar cambio/ })
    const enUso = confirmar.getByRole('alert')
    const guardarDesdeAhora = async () => {
      await page.getByRole('link', { name: 'Configuración' }).click()
      await expect(page.getByRole('heading', { name: 'Configuración · Precios' })).toBeVisible()
      const campo = page.getByLabel('Proveedor · mensualidad')
      const antes = await campo.inputValue()
      const nuevo = antes === '$117.00' ? '118' : '117'
      await campo.fill(nuevo) // AC-UX-16: 118 se muestra $118.00 al salir
      await campo.blur()
      await expect(campo).toHaveValue(`$${nuevo}.00`)
      await page.getByRole('button', { name: 'Revisar cambio' }).click()
      await expect(confirmar).toContainText(`${antes} → $${nuevo}.00`)
      await expect(confirmar).toContainText('Los tickets ya emitidos no cambian')
      await sinViolacionesGraves(page)
      await confirmar.getByRole('button', { name: /Guardar/ }).click()
      await expect(enUso.or(page.getByText('Precios guardados'))).toBeVisible()
    }
    await entrarComo(page, 'admin.demo', 'Demo Norte')
    await guardarDesdeAhora()
    if (!(await enUso.isVisible())) {
      await cambiarA(page, 'caja.norte')
      await altaCobrada(page)
      await cambiarA(page, 'admin.demo', 'Demo Norte')
      await guardarDesdeAhora()
    }
    // Con tickets emitidos, "desde ahora" no se permite: se ve el mensaje de la API.
    await expect(enUso).toContainText('elige una fecha posterior')
    // Con una fecha posterior sí guarda; esa versión queda programada y el precio vigente no cambia.
    await confirmar.getByRole('button', { name: 'Volver' }).click()
    await page.getByLabel('Aplica desde (opcional)').fill(`${2040 + (Date.now() % 50)}-01-01`)
    await page.getByRole('button', { name: 'Revisar cambio' }).click()
    await page.getByRole('region', { name: /Confirmar cambio/ }).getByRole('button', { name: /Guardar/ }).click()
    await expect(page.getByText('Precios guardados')).toBeVisible()
  })

  test('Precios: la anualidad ya no se captura aquí y se dice que va en Promos (spec 024); un precio vacío no se puede revisar', async ({ page }) => {
    await entrarComo(page, 'admin.demo', 'Demo Norte')
    await page.goto('/configuracion/precios')
    await expect(page.getByText('La anualidad cobra los 12 meses. El mes de regalo se activa en Promos.')).toBeVisible()
    await expect(page.getByLabel(/Anualidad/)).toHaveCount(0)
    await page.getByLabel('Proveedor · mensualidad').fill('')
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

  test('spec 006 AC-4: sin pestaña Descuentos; /configuracion/descuentos lleva a Precios', async ({ page }) => {
    await entrarComo(page, 'admin.demo', 'Demo Norte')
    await page.goto('/configuracion/descuentos')
    await expect(page).toHaveURL(/\/configuracion\/precios$/)
    await expect(page.getByRole('heading', { name: 'Configuración · Precios' })).toBeVisible()
    await expect(page.getByRole('tab', { name: 'Descuentos' })).toHaveCount(0)
    await sinViolacionesGraves(page)
  })

  test('Ciclos: un solo ciclo con inicio y fin (spec 028); y el tope escolar rechaza 0', async ({ page }) => {
    await entrarComo(page, 'admin.demo', 'Demo Norte')
    await page.goto('/configuracion/ciclos')
    const ciclo = page.getByRole('region', { name: 'Ciclo escolar' })
    const fin = ciclo.getByLabel('Fin')
    const original = await fin.inputValue()
    await ciclo.getByLabel('Inicio').fill('2026-08-31')
    await fin.fill('2026-08-31')
    await fin.blur()
    await expect(ciclo.getByRole('alert')).toHaveText('El fin debe ser después del inicio.')
    // Una fecha distinta de la guardada, para que haya cambio en cada corrida.
    await fin.fill(original === '2027-07-09' ? '2027-07-16' : '2027-07-09')
    await ciclo.getByRole('button', { name: 'Guardar' }).click()
    await expect(ciclo).toContainText('2026-2027')
    await expect(ciclo.getByRole('button', { name: 'Guardar' })).toBeDisabled()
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
    await page.getByRole('tab', { name: 'Tickets' }).click()
    await page.getByLabel('Privada').click()
    await page.getByRole('option', { name: 'Todas las privadas' }).click()
    await expect(page.getByRole('heading', { name: 'Todas las privadas de InnovAccess' })).toBeVisible()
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
