import { expect, test } from '@playwright/test'
import { fichaDeMaria } from './api-falsa'
import { doc, entrar, hoja, ILEGIBLE, inquilino, jpeg, MEDIDAS, PDF, renglon, revisar, SECCION, tomar } from './documentos-falsos'
import { elegirMetodo } from './metodo'

// Spec 045, primera parte (docs/diseno/045): subir documentos. API simulada; las fotos se dibujan aquí y no son de nadie.

for (const [ancho, alto, dedo] of MEDIDAS) {
  test.describe(`a ${ancho}`, () => {
    test.use({ viewport: { width: ancho, height: alto }, ...(dedo ? { hasTouch: true, isMobile: true } : {}) })

    test('09 · fotos: se reducen, se ordenan y suben como JPEG normal, sin nombre ni datos de la cámara', async ({ page }) => {
      const { docs } = await entrar(page, 'caja.norte', '/titular/maria/documentos', inquilino)
      const consola: string[] = []
      page.on('console', (m) => consola.push(m.text()))
      await expect(renglon(page, 'Contrato de arrendamiento')).toContainText('Completo y firmado')
      await revisar(page, '07-documentos-inquilino')
      const elegir = page.waitForEvent('filechooser')
      await renglon(page, 'Contrato de arrendamiento').getByRole('button', { name: 'Tomar fotos' }).click()
      expect((await elegir).isMultiple()).toBe(!dedo)
      await tomar(page, [await hoja(page, 'CONTRATO DE EJEMPLO 1'), await hoja(page, 'CONTRATO DE EJEMPLO 2', 900, 600), ILEGIBLE])
      const d = page.getByRole('dialog', { name: 'Fotos del contrato de arrendamiento' })
      await expect(d.getByRole('alert')).toHaveText('La foto 3 es HEIC y este navegador no la lee. Usa un JPG o sube un PDF.')
      await expect(d.getByRole('button', { name: 'Subir 3 fotos' })).toBeDisabled()
      await expect(d.getByRole('img', { name: 'Foto 1' })).toBeVisible()
      await revisar(page, '09-fotos', '[role=dialog]')
      await d.getByRole('button', { name: 'Quitar la foto 3' }).click()
      await d.getByRole('button', { name: 'Mover la foto 2 antes' }).click()
      // Quedó en la orilla: el foco pasa al otro botón, no se pierde.
      await expect(d.getByRole('button', { name: 'Mover la foto 1 después' })).toBeFocused()
      docs.sigue = 'pierde'
      await d.getByRole('button', { name: 'Subir 2 fotos' }).click()
      await expect(d.getByRole('alert')).toHaveText('No sabemos si se subió el contrato.Tus fotos siguen aquí. Reintenta: no se sube dos veces.')
      await revisar(page, '10-fotos-sin-conexion', '[role=dialog]')
      await d.getByRole('button', { name: 'Reintentar' }).click()
      await expect(d).toHaveCount(0)
      await expect(renglon(page, 'Contrato de arrendamiento')).toContainText('2 fotos · 5 dic 2026, 11:28 · caja.norte')

      const [una, otra] = docs.subidas.map((s) => s.filter((p) => p.campo === 'fotos'))
      expect(una!.map((p) => p.nombre)).toEqual(['foto-1.jpg', 'foto-2.jpg'])
      expect(una!.map((p) => jpeg(p.datos))).toEqual([{ normal: true, ancho: 900, alto: 600, exif: false }, { normal: true, ancho: 1875, alto: 2500, exif: false }])
      // Al reintentar viajan los mismos bytes: la API lo reconoce y no lo duplica.
      expect(otra!.map((p) => p.datos.equals(una![Number(p.nombre!.slice(5, 6)) - 1]!.datos))).toEqual([true, true])
      expect(docs.subidas[0]!.some((p) => p.datos.includes('Maria') || p.nombre?.includes('Maria'))).toBe(false)
      expect(consola.join('\n')).not.toMatch(/Maria|jpg|png|heic/i)
      const guardado = await page.evaluate(() => JSON.stringify([{ ...localStorage }, { ...sessionStorage }, history.state]))
      expect(guardado).not.toMatch(/Maria Ejemplo\.|foto-1/)
    })

    test('06 y 10 · un PDF: el error sale en su renglón, y al completar se termina', async ({ page }) => {
      const { docs } = await entrar(page, 'caja.norte', '/titular/maria/documentos', (x) => { x.documentos = [doc('ine')] })
      const comprobante = renglon(page, 'Comprobante de domicilio')
      await expect(page.getByText('Falta 1', { exact: true })).toBeVisible()
      await revisar(page, '06-documentos-propietario')
      docs.sigue = { estado: 422, codigo: 'PDF_CON_CONTRASENA' }
      const subir = async () => {
        const elegir = page.waitForEvent('filechooser')
        await comprobante.getByRole('button', { name: 'Subir PDF' }).click()
        await (await elegir).setFiles({ name: 'Recibo de Maria.pdf', mimeType: 'application/pdf', buffer: PDF })
      }
      await subir()
      await expect(comprobante.getByRole('alert')).toHaveText('No se subió el comprobante.El PDF está protegido con contraseña. Prueba con «Tomar fotos».')
      await revisar(page, '10-error-al-subir')
      await subir()
      await expect(comprobante).toContainText('PDF · 5 dic 2026, 11:28 · caja.norte')
      expect(docs.subidas[1]!.map((p) => [p.campo, p.nombre])).toEqual([['clase', null], ['archivo', 'documento.pdf']])
      await page.getByRole('button', { name: 'Terminar', exact: true }).click()
      await expect(page).toHaveURL('/titular/maria')
      await expect(page.getByRole('region', { name: 'Documentos' })).toContainText('Completos')
    })

    test('19, 20 y 23 · la ficha: el cajero ve; el supervisor abre, y queda registrado una vez', async ({ page }) => {
      const { docs } = await entrar(page, 'caja.norte', '/titular/maria', (x) => { x.documentos = [doc('ine')] })
      await expect(page.getByText('Faltan documentos', { exact: true })).toBeVisible()
      await expect(page.getByRole('region', { name: 'Documentos' }).getByRole('button')).toHaveText(['Completar'])
      await revisar(page, '19-ficha-cajero', SECCION)
      await page.context().clearCookies()
      const s = await entrar(page, 'super.norte', '/titular/maria', (x) => { x.documentos = [doc('ine'), doc('comprobante_domicilio', { origen: 'pdf', paginas: null })] })
      await expect(page.getByText('Faltan documentos', { exact: true })).toHaveCount(0)
      await revisar(page, '20-ficha-supervisor', SECCION)
      await page.getByRole('button', { name: 'Abrir la INE' }).click()
      const visor = page.getByRole('dialog', { name: 'INE', exact: true })
      await expect(visor).toContainText('Queda registrado que lo abriste.')
      const ver = dedo ? visor.getByRole('link', { name: 'Ver el PDF' }) : visor.locator('iframe')
      await expect(ver).toHaveAttribute(dedo ? 'href' : 'src', /^blob:/)
      const bajada = page.waitForEvent('download')
      await visor.getByRole('link', { name: 'Descargar PDF' }).click()
      expect((await bajada).suggestedFilename()).toBe('ine.pdf')
      expect([docs.abiertos, s.docs.abiertos]).toEqual([0, 1])
      if (dedo) await revisar(page, '23-abrir', '[role=dialog]')
      await visor.getByRole('button', { name: 'Cerrar' }).click()
      await expect(visor).toHaveCount(0)
      await expect(page.getByRole('button', { name: 'Abrir la INE' })).toBeFocused()
    })
  })
}

for (const [ancho, alto] of [[1366, 768], [360, 740]] as const) {
  test(`05 · al terminar el alta, el ticket sigue con documentos (${ancho})`, async ({ page }) => {
    await page.setViewportSize({ width: ancho, height: alto })
    // Desde Caja: /alta abierta por dirección cambia su propia entrada del historial al montarse y pisaba la que se arma aquí.
    await entrar(page, 'caja.norte', '/', (_, api) => { api.titulares.set('nuevo', { ...fichaDeMaria(), id: 'nuevo', nombre: 'Rosa Ficticia' }) })
    await page.evaluate(() => {
      const titular = { tipo: 'residente', nombre: 'Rosa Ficticia', celular: '5555500320', unidadId: 'u101' }
      history.replaceState({ usr: { alta: { nombre: titular.nombre, titular, tags: [{ numero: '10000777' }] } }, key: 'prueba', idx: 0 }, '', '/alta/cobrar')
    })
    await page.reload()
    await elegirMetodo(page)
    await expect(page.getByRole('button', { name: /^Confirmar/ })).toBeEnabled()
    await page.getByRole('button', { name: /^Confirmar/ }).click()
    const seguir = page.getByRole('button', { name: /^Seguir con documentos/ })
    await expect(page.getByText(/^Faltan 2 documentos de /)).toBeVisible()
    await expect(seguir).toBeFocused()
    await revisar(page, '05-ticket-seguir', 'nada')
    await page.keyboard.press('Enter')
    await expect(page.getByRole('heading', { level: 1, name: /^Documentos de/ })).toBeVisible()
    if (ancho === 1366) {
      await expect(page.getByRole('list', { name: 'Pasos del alta' }).getByRole('listitem')).toHaveCount(5)
      await revisar(page, '06-documentos-del-alta')
    }
    await page.getByRole('button', { name: 'Terminar después' }).click()
    await expect(page.getByRole('heading', { level: 1, name: 'Caja' })).toBeVisible()
  })
}

test('alta sin TAG: sigue con documentos y, al terminar, la ficha con el foco en Agregar TAG', async ({ page }) => {
  await entrar(page, 'caja.norte', '/alta')
  await page.getByLabel('Nombre', { exact: true }).fill('Rosa Ficticia')
  await page.getByLabel('Teléfono (WhatsApp)').fill('5555550100')
  await page.getByRole('combobox', { name: 'Tipo de residente' }).click()
  await page.getByRole('option', { name: 'Propietario' }).click()
  await page.getByLabel('Unidad (obligatoria)').fill('uno')
  await page.getByRole('option', { name: /UNO-A-102/ }).click()
  for (const paso of [2, 3, 4]) {
    await page.getByRole('button', { name: /^Siguiente/ }).click()
    await expect(page.getByRole('status').filter({ hasText: `Paso ${paso} de 4` })).toBeVisible()
  }
  await page.getByRole('button', { name: /^Guardar/ }).click()
  await expect(page).toHaveURL(/\/titular\/nuevo-1\/documentos$/)
  await page.getByRole('button', { name: 'Terminar después' }).click()
  await expect(page).toHaveURL(/\/titular\/nuevo-1$/)
  await expect(page.getByText('Titular guardado sin TAG')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Agregar TAG' })).toBeFocused()
})

test('apagada: ni en el alta, ni en la ficha, ni con la dirección directa', async ({ page }) => {
  await entrar(page, 'super.norte', '/titular/maria/documentos', (x) => { x.habilitado = false })
  await expect(page).toHaveURL('/titular/maria')
  await expect(page.getByRole('heading', { level: 1 })).toContainText('María Ejemplo')
  await expect(page.locator('main')).not.toContainText(/documentos/i)
})

test('administrador: elimina con motivo y vuelve a faltar', async ({ page }) => {
  await entrar(page, 'admin.demo', '/titular/maria', (x) => { x.documentos = [doc('ine')] })
  await page.getByRole('button', { name: 'Más acciones de la INE' }).click()
  await page.getByRole('menuitem', { name: 'Eliminar' }).click()
  await page.getByLabel('Motivo (obligatorio)').fill('Es de otra persona')
  await revisar(page, '20-eliminar', '[role=dialog]')
  await page.getByRole('button', { name: 'Eliminar', exact: true }).click()
  await expect(renglon(page, 'INE')).toContainText('Falta')
})
