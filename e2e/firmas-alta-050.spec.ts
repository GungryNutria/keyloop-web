import { expect, test, type Page } from '@playwright/test'
import { AnclasFalsas } from './altas-en-espera-falsas'
import { ApiFalsa, CONTRASENA } from './api-falsa'
import { hoja, MEDIDAS, PDF, renglon, revisar as revisarPantalla } from './documentos-falsos'
import { AnclasConFirmas } from './firmas-alta-falsas'
import { elegirMetodo } from './metodo'

// Spec 050 (F2), paso 5 «Firmas» del alta (docs/diseno/050-f2). API simulada con las reglas de keyloop-api; personas, textos y firmas inventados. Con
// CAPTURAS_050=<carpeta> guarda las pantallas con el número de su frame.

const DIALOGO = '[role=dialog]'
const boton = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const siguiente = (page: Page) => page.getByRole('button', { name: /^Siguiente/ })
const volver = (page: Page) => page.getByRole('button', { name: /^(Volver|Atrás)( Esc)?$/ })
const paso = (page: Page, p: string) => expect(page.getByText(new RegExp(`^Paso ${p}`))).toBeVisible()
const estado = (page: Page) => page.getByRole('status').filter({ hasText: /^(Residente|Proveedor|Escolar)/ })
const texto = (page: Page) => page.getByRole('region', { name: /^Texto de/ })
const recuadro = (page: Page) => page.getByRole('img', { name: /^Recuadro para firmar/ })
const LOS_DOS = ['aviso_privacidad', 'reglamento'] as const

/** En computadora los botones de la barra de abajo miden menos de 44 px, como en el resto del alta. */
async function revisar(page: Page, frame: string, donde = '#alta-form [role=group]') {
  await revisarPantalla(page, frame, donde)
  const carpeta = process.env.CAPTURAS_050
  if (!carpeta) return
  const { width, height } = page.viewportSize()!
  const alto = donde === DIALOGO ? 0 : await page.evaluate(() => { const m = document.querySelector('main')!; return m.scrollHeight - m.clientHeight + window.innerHeight })
  await page.setViewportSize({ width, height: Math.max(height, Math.min(alto, 2600)) })
  await page.waitForTimeout(300)
  await page.screenshot({ path: `${carpeta}/${frame}-${width}.png` })
  await page.setViewportSize({ width, height })
}
async function entrar<A extends AnclasFalsas>(page: Page, anclas: A) {
  const api = new ApiFalsa()
  api.solicitudesPendientes = 0
  await api.instalar(page)
  await anclas.instalar(page)
  await page.goto('/entrar')
  await page.getByLabel('Usuario').fill('caja.norte')
  await page.getByLabel('Contraseña').fill(CONTRASENA)
  await page.getByRole('button', { name: /^Entrar/ }).click()
  await expect(page).toHaveURL('/')
  await page.goto('/alta')
  return { api, anclas }
}
/** El aviso breve queda encima de la barra de abajo unos segundos en el celular. */
async function sinAviso(page: Page) {
  await page.mouse.move(1, 1)
  await expect(page.locator('.MuiSnackbar-root')).toHaveCount(0, { timeout: 10_000 })
}
async function residente(page: Page) {
  await page.getByLabel('Nombre', { exact: true }).fill('Rosa Ejemplo')
  await page.getByLabel('Teléfono').fill('5555550102')
  await page.getByLabel('Unidad (obligatoria)').fill('uno')
  await page.getByRole('option', { name: /UNO-A-102/ }).click()
  await page.getByRole('combobox', { name: 'Tipo de residente' }).click()
  await page.getByRole('option', { name: 'Propietario' }).click()
}
/** De «Titular» a «Documentos». */
async function hastaDocumentos(page: Page, conTag: boolean) {
  await siguiente(page).click()
  await siguiente(page).click()
  if (conTag) {
    await page.getByRole('button', { name: 'Agregar TAG' }).click()
    await page.getByLabel(/^Número de TAG 1/).fill('10000881')
  }
  await siguiente(page).click()
  await paso(page, '4 de')
}
async function subirLosDos(page: Page) {
  for (const cual of ['INE', 'Comprobante de domicilio']) {
    const elegir = page.waitForEvent('filechooser')
    await renglon(page, cual).getByRole('button', { name: /^Subir PDF/ }).click()
    await (await elegir).setFiles({ name: 'uno.pdf', mimeType: 'application/pdf', buffer: PDF })
    await expect(renglon(page, cual)).toContainText('PDF ·')
  }
  await sinAviso(page)
}
async function residenteEnFirmas(page: Page, conTag = false) {
  await residente(page)
  await hastaDocumentos(page, conTag)
  await subirLosDos(page)
  await siguiente(page).click()
  await paso(page, '5 de 6 · Firmas')
}
/** Leer hasta el final y dibujar una rúbrica inventada. */
async function leerYRubricar(page: Page, dedo: boolean) {
  await texto(page).evaluate((r) => { r.scrollTop = r.scrollHeight })
  await boton(page, 'Firmar').click()
  const c = (await recuadro(page).boundingBox())!
  const puntos = Array.from({ length: 50 }, (_, i) => ({ x: c.x + c.width * (0.2 + 0.55 * (i / 49)), y: c.y + c.height * (0.45 + 0.25 * Math.sin(i / 3)) }))
  if (!dedo) {
    await page.mouse.move(puntos[0]!.x, puntos[0]!.y)
    await page.mouse.down()
    for (const p of puntos) await page.mouse.move(p.x, p.y)
    await page.mouse.up()
    return
  }
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [puntos[0]!] })
  for (const p of puntos) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [p] })
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
}

for (const [ancho, alto, dedo] of MEDIDAS) {
  test.describe(`a ${ancho}`, () => {
    test.use({ viewport: { width: ancho, height: alto }, ...(dedo ? { hasTouch: true, isMobile: true } : {}) })
    test.slow()

    test('residente: sin firmas no se sigue; firma en la caja, en papel y se cobra (01 a 08, 23)', async ({ page }) => {
      const { anclas } = await entrar(page, new AnclasConFirmas())
      await residenteEnFirmas(page, true)
      await expect(estado(page)).toHaveText('Residente, propietario · Faltan 2')
      await expect(siguiente(page)).toBeDisabled()
      await expect(page.getByText('Para seguir, falta firmar el aviso de privacidad y el reglamento.')).toBeVisible()
      await expect(page.getByRole('group', { name: 'Datos que salen impresos' })).toContainText('Domicilio: Calle Uno, edificio Torre A, int. 102, Demo Norte')
      await revisar(page, '01-pendientes')

      await boton(page, 'Leer y firmar el aviso de privacidad').click()
      await expect(texto(page)).toBeFocused()
      await revisar(page, '04-leer', DIALOGO)
      // Esc cierra la lectura, no el alta.
      await page.keyboard.press('Escape')
      await expect(page.getByRole('dialog')).toHaveCount(0)
      await paso(page, '5 de 6 · Firmas')
      await boton(page, 'Leer y firmar el aviso de privacidad').click()
      await leerYRubricar(page, dedo)
      await revisar(page, '05-firmar', DIALOGO)
      await boton(page, 'Aceptar y firmar').click()
      await expect(page.getByRole('heading', { name: 'Firmado', exact: true })).toBeVisible()
      await expect(page.getByRole('dialog')).toContainText('Pasa a su ficha al confirmar el alta.')
      await revisar(page, '06-firmado-y-sigue', DIALOGO)
      expect(anclas.firmados[0]!.cuerpo).toMatchObject({ clase: 'aviso_privacidad', version: '2026-12-27', leidoCompleto: true })
      await boton(page, 'Volver a Firmas').click()
      await expect(estado(page)).toHaveText('Residente, propietario · Falta 1')
      await sinAviso(page)
      await revisar(page, '02-una-firmada')

      await boton(page, 'Leer y firmar el reglamento').click()
      await boton(page, 'Firmar en papel').click()
      const d = page.getByRole('dialog', { name: 'Firmar en papel · Reglamento' })
      await revisar(page, '07-papel', DIALOGO)
      await d.getByRole('button', { name: 'Imprimir', exact: true }).click()
      await expect(d).toContainText('Impreso el 29 dic 2026, 11:33')
      await d.getByRole('button', { name: 'Cerrar' }).last().click()
      await expect(renglon(page, 'Reglamento')).toContainText('Impreso el 29 dic 2026. Falta subir el firmado.')
      await expect(siguiente(page)).toBeDisabled()
      await revisar(page, '08-papel-falta-subir')
      await boton(page, 'Subir el firmado del reglamento').click()
      await d.getByRole('button', { name: 'Tomar fotos' }).click()
      await page.getByLabel('Fotos del firmado').setInputFiles([await hoja(page, 'HOJA DE EJEMPLO 1', 900, 1200)])
      await page.getByRole('dialog', { name: 'Fotos del reglamento firmado' }).getByRole('button', { name: 'Subir 1 foto' }).click()
      await expect(estado(page)).toHaveText('Residente, propietario · Completas')
      await expect(renglon(page, 'Reglamento')).toContainText('Firmado en papel · 1 foto')
      await sinAviso(page)
      await revisar(page, '03-completas')

      await siguiente(page).click()
      await paso(page, '6 de 6 · Resumen')
      await expect(page.getByText('Aviso de privacidad · Reglamento')).toBeVisible()
      await revisar(page, '23-resumen')
      await page.getByRole('button', { name: /^Cobrar el alta/ }).click()
      await elegirMetodo(page)
      await page.getByRole('button', { name: /^Confirmar/ }).first().click()
      await expect(page).toHaveURL(/\/ticket\//)
      expect(anclas.altas).toEqual([anclas.ultima])
      expect(anclas.comparados).toEqual([{ alta: anclas.comparados[0]!.ancla, ancla: anclas.comparados[0]!.ancla }])
    })

    test('en su celular: el código, cerrar y que la firma aparezca sola (10 a 14)', async ({ page }) => {
      const { anclas } = await entrar(page, new AnclasConFirmas())
      await residenteEnFirmas(page)
      await boton(page, 'Firmar en su celular').click()
      const d = page.getByRole('dialog', { name: 'Firmar en su celular' })
      await expect(d).toContainText('Domicilio: Calle Uno, edificio Torre A, int. 102, Demo Norte')
      await revisar(page, '10-celular-confirmar', DIALOGO)
      expect(anclas.codigos).toHaveLength(0)
      await boton(page, 'Están bien, crear código').click()
      await expect(d.getByRole('img', { name: 'Código para firmar en el celular' })).toBeVisible()
      await revisar(page, '11-celular-qr', DIALOGO)
      await d.getByRole('button', { name: 'Cerrar' }).last().click()
      await expect(page.getByText(/^Hay un código que sirve hasta las \d+:\d\d\. Lo que firme en su celular aparece aquí\.$/)).toBeVisible()
      await revisar(page, '14-celular-cerrado-esperando')
      anclas.firmar(anclas.ultima, 'aviso_privacidad', 'celular')
      await expect(estado(page)).toHaveText('Residente, propietario · Falta 1', { timeout: 8_000 })
      await expect(siguiente(page)).toBeDisabled()
      // Con el diálogo abierto también, y al terminar lo dice.
      await boton(page, 'Firmar en su celular').click()
      await boton(page, 'Están bien, crear código').click()
      await expect(d.getByRole('img', { name: 'Código para firmar en el celular' })).toBeVisible()
      anclas.firmar(anclas.ultima, 'reglamento', 'celular')
      await expect(d).toContainText('Listo: ya firmó todo.', { timeout: 8_000 })
      await revisar(page, '12-celular-listo', DIALOGO)
      await d.getByRole('button', { name: /^(Listo|Cerrar)$/ }).last().click()
      await expect(estado(page)).toHaveText('Residente, propietario · Completas')
      await expect(siguiente(page)).toBeEnabled()
    })

    test('«Corregir en Titular» y cambiar el nombre ya firmado: se vuelve a firmar (15)', async ({ page }) => {
      const { anclas } = await entrar(page, new AnclasConFirmas())
      await residenteEnFirmas(page)
      for (const c of LOS_DOS) anclas.firmar(anclas.ultima, c)
      await volver(page).click()
      await paso(page, '4 de 6 · Documentos')
      await siguiente(page).click()
      await expect(estado(page)).toHaveText('Residente, propietario · Completas')
      while (!(await page.getByText('Paso 1 de 6 · Titular').isVisible())) await volver(page).click()
      await page.getByLabel('Nombre', { exact: true }).fill('Rosa Ejemplo Demo')
      await siguiente(page).click()
      await siguiente(page).click()
      await siguiente(page).click()
      await siguiente(page).click()
      await expect(estado(page)).toHaveText('Residente, propietario · Faltan 2')
      await expect(renglon(page, 'Reglamento')).toContainText('Cambió el nombre o la unidad después de firmar. Esa firma ya no sirve.')
      await expect(page.getByRole('group', { name: 'Datos que salen impresos' })).toContainText('Rosa Ejemplo Demo')
      await revisar(page, '15-datos-cambiaron')
      await boton(page, 'Corregir en Titular').click()
      await paso(page, '1 de 6 · Titular')
      await expect(page.getByLabel('Nombre', { exact: true })).toHaveValue('Rosa Ejemplo Demo')
    })

    test('sin respuesta y sin almacén: lo dice, no se sigue, y firmar otra vez lo quita (16 a 18)', async ({ page }) => {
      const { anclas } = await entrar(page, new AnclasConFirmas())
      await residenteEnFirmas(page)
      anclas.firmar(anclas.ultima, 'reglamento')
      await boton(page, 'Leer y firmar el aviso de privacidad').click()
      await leerYRubricar(page, dedo)
      anclas.sigueFirma = { estado: 503, codigo: 'ALMACEN_NO_DISPONIBLE' }
      await boton(page, 'Aceptar y firmar').click()
      await expect(page.getByRole('dialog').getByRole('alert')).toBeVisible()
      await revisar(page, '17-error-no-se-guardo', DIALOGO)
      // La firma sigue dibujada: se reintenta, esta vez no hay respuesta.
      anclas.sigueFirma = 'cae'
      await boton(page, 'Aceptar y firmar').click()
      await expect(page.getByRole('dialog').getByRole('alert')).toContainText('No sabemos si se guardó la firma.')
      await revisar(page, '16-error-sin-respuesta', DIALOGO)
      await page.keyboard.press('Escape')
      await page.getByRole('dialog', { name: '¿Salir sin firmar?' }).getByRole('button', { name: /^Salir/ }).click()
      await expect(page.getByRole('dialog')).toHaveCount(0)
      await paso(page, '5 de 6 · Firmas')
      await expect(page.getByText('Las firmas no se pueden guardar ahora.', { exact: true })).toBeVisible()
      await expect(page.getByText('No se puede seguir: las firmas no se pueden guardar ahora.')).toBeVisible()
      await expect(siguiente(page)).toBeDisabled()
      await revisar(page, '18-almacen-caido')
      await boton(page, 'Reintentar').click()
      await expect(page.getByText('Las firmas no se pueden guardar ahora.', { exact: true })).toHaveCount(0)
      await expect(boton(page, 'Leer y firmar el aviso de privacidad')).toBeEnabled()
    })

    for (const [tipo, nombre, reglamento, frame] of [['Proveedor', 'Transportes Demo', 'Reglamento de proveedores', '20-proveedor'], ['Escolar', 'Laura Ejemplo', 'Reglamento escolar', '21-escolar']] as const) {
      test(`${tipo}: firma, y se da de alta con los mismos datos aunque antes se eligiera una unidad (${frame.slice(0, 2)}, R-8)`, async ({ page }) => {
        const { api, anclas } = await entrar(page, new AnclasConFirmas())
        // Como residente, con su unidad; luego se corrige el tipo.
        await residente(page)
        await page.getByRole('button', { name: tipo, exact: true }).or(page.getByRole('radio', { name: tipo, exact: true })).first().click()
        await page.getByLabel('Nombre', { exact: true }).fill(`${nombre} `)
        if (tipo === 'Escolar') {
          await page.getByRole('button', { name: 'Personal escolar', exact: true }).click()
          await page.getByLabel('Escuela', { exact: true }).fill('Escuela Demo')
        }
        await hastaDocumentos(page, false)
        await siguiente(page).click()
        await expect(estado(page)).toHaveText(`${tipo} · Faltan 2`)
        await expect(page.getByRole('group', { name: 'Datos que salen impresos' })).not.toContainText('Calle Uno')
        await expect(renglon(page, 'Reglamento')).toBeVisible()
        await revisar(page, frame)
        await boton(page, 'Leer y firmar el reglamento').click()
        await expect(page.getByRole('dialog')).toContainText(reglamento)
        await leerYRubricar(page, dedo)
        await boton(page, 'Aceptar y firmar').click()
        await expect(page.getByRole('heading', { name: 'Firmado', exact: true })).toBeVisible()
        await boton(page, 'Volver a Firmas').click()
        anclas.firmar(anclas.ultima, 'aviso_privacidad', 'celular')
        await volver(page).click()
        await paso(page, '4 de 6 · Documentos')
        await sinAviso(page)
        await siguiente(page).click()
        await expect(estado(page)).toHaveText(`${tipo} · Completas`)
        await siguiente(page).click()
        await paso(page, '6 de 6 · Resumen')
        await expect(page.getByText(/UNO-A-102/)).toHaveCount(0)
        await page.getByRole('button', { name: /^Guardar/ }).last().click()
        await expect(page).toHaveURL(/\/titular\/nuevo-1/)
        expect(anclas.comparados).toEqual([{ alta: { tipo: tipo.toLowerCase(), nombre, unidadId: null }, ancla: { tipo: tipo.toLowerCase(), nombre, unidadId: null } }])
        expect(api.altas).toHaveLength(1)
      })
    }

    test('422 en el cobro y sin TAG: «Volver a Firmas»; con la bandera apagada la API no rechaza (24, 25)', async ({ page }) => {
      const { api, anclas } = await entrar(page, new AnclasConFirmas())
      await residenteEnFirmas(page, true)
      for (const c of LOS_DOS) anclas.firmar(anclas.ultima, c)
      await volver(page).click()
      await siguiente(page).click()
      await siguiente(page).click()
      await page.getByRole('button', { name: /^Cobrar el alta/ }).click()
      await elegirMetodo(page)
      // Mientras cobraban salió otra versión del reglamento.
      const suyas = anclas.hechas.get(anclas.ultima)!
      anclas.hechas.set(anclas.ultima, suyas.filter((h) => h.clase !== 'reglamento'))
      await page.getByRole('button', { name: /^Confirmar/ }).first().click()
      await expect(page.getByText('No se guardó el alta y no se cobró nada: falta firmar el reglamento. Vuelve a Firmas.').first()).toBeVisible()
      await revisar(page, '24-cobro-falta-firma', '[role=alert]')
      await boton(page, 'Volver a Firmas').click()
      await paso(page, '5 de 6 · Firmas')
      await expect(estado(page)).toHaveText('Residente, propietario · Falta 1')
      anclas.firmar(anclas.ultima, 'reglamento')
      await volver(page).click()
      await siguiente(page).click()
      await siguiente(page).click()
      // Sin TAG: se da de alta sin pasar por el cobro.
      await volver(page).click()
      await volver(page).click()
      await volver(page).click()
      await page.getByRole('button', { name: /^Quitar.*TAG/ }).first().click()
      await siguiente(page).click()
      await siguiente(page).click()
      await siguiente(page).click()
      await paso(page, '6 de 6 · Resumen')
      const firmadas = anclas.hechas.get(anclas.ultima)!
      anclas.hechas.set(anclas.ultima, [])
      await page.getByRole('button', { name: /^Guardar/ }).last().click()
      await expect(page.getByText('Falta firmar el aviso de privacidad y el reglamento. Vuelve a Firmas.')).toBeVisible()
      await revisar(page, '25-sin-tag-falta-firma')
      await boton(page, 'Volver a Firmas').click()
      await expect(estado(page)).toHaveText('Residente, propietario · Faltan 2')
      // Apagada, la web detiene igual…
      anclas.exige = false
      await expect(siguiente(page)).toBeDisabled()
      anclas.hechas.set(anclas.ultima, firmadas)
      await volver(page).click()
      await siguiente(page).click()
      await siguiente(page).click()
      await page.getByRole('button', { name: /^Guardar/ }).last().click()
      // …y con las firmas se da de alta.
      await expect(page).toHaveURL(/\/titular\/nuevo-/)
      expect(api.altas).toHaveLength(1)
    })

    test('pasaron las 24 horas: el proveedor firma otra vez en otra ancla (26)', async ({ page }) => {
      const { anclas } = await entrar(page, new AnclasConFirmas())
      await page.getByRole('button', { name: 'Proveedor', exact: true }).or(page.getByRole('radio', { name: 'Proveedor', exact: true })).first().click()
      await page.getByLabel('Nombre', { exact: true }).fill('Transportes Demo')
      await page.getByLabel('Teléfono').fill('5555550102')
      await hastaDocumentos(page, false)
      const primera = anclas.ultima
      for (const c of LOS_DOS) anclas.firmar(primera, c)
      await siguiente(page).click()
      await expect(estado(page)).toHaveText('Proveedor · Completas')
      anclas.anclas.get(primera)!.vencida = true
      await siguiente(page).click()
      await expect(estado(page)).toHaveText('Proveedor · Faltan 2')
      await expect(renglon(page, 'Reglamento')).toContainText('Las firmas se guardan 24 horas y se borraron. Hay que firmar otra vez.')
      expect(anclas.ultima).not.toBe(primera)
      await revisar(page, '26-vencieron')
    })

    test('la API de hoy (sin firmas del alta), sin almacén y visita programada: no hay paso (19, 22)', async ({ page }) => {
      const pedidas: string[] = []
      page.on('request', (r) => pedidas.push(new URL(r.url()).pathname))
      const { anclas } = await entrar(page, new AnclasFalsas())
      await residente(page)
      await hastaDocumentos(page, false)
      await paso(page, '4 de 5 · Documentos')
      await subirLosDos(page)
      await siguiente(page).click()
      await paso(page, '5 de 5 · Resumen')
      await page.getByRole('button', { name: /^Guardar/ }).last().click()
      await expect(page).toHaveURL(/\/titular\/nuevo-/)
      expect(anclas.altas).toEqual([anclas.ultima])
      expect(pedidas.filter((p) => /altas-en-espera\/.*(firma)/.test(p))).toEqual([])

      const conFirmas = new AnclasConFirmas()
      await conFirmas.instalar(page)
      await page.goto('/alta')
      await page.getByRole('button', { name: 'Visita programada', exact: true }).or(page.getByRole('radio', { name: 'Visita programada', exact: true })).first().click()
      await page.getByLabel('Nombre', { exact: true }).fill('Visita Demo')
      await page.getByLabel('Teléfono').fill('5555550102')
      await hastaDocumentos(page, false)
      await paso(page, '4 de 5 · Documentos')
      await revisar(page, '22-visita-sin-firmas')
      conFirmas.apagada = true
      await page.goto('/alta')
      await residente(page)
      await siguiente(page).click()
      await expect(page.getByText('Paso 2 de 4 · Vehículos')).toBeVisible()
    })
  })
}

test('corregir el nombre tras ir a cobrar y volver con la flecha de adelante: no se cobra lo de antes, pide firmar otra vez', async ({ page }) => {
  test.slow()
  const { api, anclas } = await entrar(page, new AnclasConFirmas())
  await residenteEnFirmas(page, true)
  const firmarTodo = async () => {
    for (const c of ['aviso_privacidad', 'reglamento'] as const) anclas.firmar(anclas.ultima, c)
    await page.getByRole('button', { name: /^(Volver|Atrás)/ }).click()
    await siguiente(page).click()
    await paso(page, '5 de 6 · Firmas')
    await siguiente(page).click()
    await paso(page, '6 de 6 · Resumen')
  }
  const sinPersona = async () => expect(await page.evaluate(() => JSON.stringify(history.state))).not.toMatch(/Rosa|5555550102|UNO-A-102|10000881/)
  await firmarTodo()
  await page.getByRole('button', { name: /^Cobrar el alta/ }).click()
  await expect(page.getByRole('heading', { name: 'Alta y cobro de Rosa Ejemplo' })).toBeVisible()
  await sinPersona()
  await page.goBack()
  await paso(page, '6 de 6 · Resumen')
  for (let i = 0; i < 5; i++) await page.getByRole('button', { name: /^(Volver|Atrás)/ }).click()
  await page.getByLabel('Nombre', { exact: true }).fill('Rosa Corregida')
  await page.goForward()
  await expect(page).toHaveURL('/alta')
  await paso(page, '1 de 6 · Titular')
  await expect(page.getByLabel('Nombre', { exact: true })).toHaveValue('Rosa Corregida')
  await sinPersona()
  for (const x of ['2 de 6', '3 de 6', '4 de 6', '5 de 6']) { await siguiente(page).click(); await paso(page, x) }
  await expect(renglon(page, 'Reglamento')).toContainText('Volver a firmar')
  await expect(siguiente(page)).toBeDisabled()
  expect(api.tickets).toEqual([])
  // Firmado con el nombre corregido, se cobra ese.
  await firmarTodo()
  await page.getByRole('button', { name: /^Cobrar el alta/ }).click()
  await expect(page.getByRole('heading', { name: 'Alta y cobro de Rosa Corregida' })).toBeVisible()
  await elegirMetodo(page)
  await page.getByRole('button', { name: /^Confirmar/ }).click()
  await expect(page).toHaveURL(/\/ticket\//)
  expect(anclas.comparados.at(-1)!.alta).toEqual(anclas.comparados.at(-1)!.ancla)
  expect(anclas.comparados.at(-1)!.alta.nombre).toBe('Rosa Corregida')
})
