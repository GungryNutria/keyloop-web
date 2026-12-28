import { expect, test, type Page } from '@playwright/test'
import { fichaDeMaria } from './api-falsa'
import { doc, entrar, hoja, MEDIDAS, renglon, revisar, SECCION, type DocumentosFalsos, type Firma } from './documentos-falsos'

// Spec 045, la firma en la caja y en papel (docs/diseno/045, frames 08, 11 a 13, 19 a 29). API simulada; textos, personas y firmas inventados.

const completo = (d: DocumentosFalsos) => { d.conFirmas = true; d.documentos = [doc('ine'), doc('comprobante_domicilio', { origen: 'pdf', paginas: null })] }
const firma = (clase: Firma['clase'], x: Partial<Firma> = {}): Firma => ({ id: `f-${clase}`, documentoId: `df-${clase}`, clase, titulo: clase === 'reglamento' ? 'Reglamento de residentes' : 'Aviso de privacidad', tipoPersona: 'residente', version: '2026-12-27', firmadoEn: '2026-12-05T17:30:00.000Z', medio: 'caja', paginas: 3, atendio: { id: 'u1', nombre: 'caja.norte' }, alCorriente: true, ...x })
const DIALOGO = '[role=dialog]'
const texto = (page: Page) => page.getByRole('region', { name: /^Texto de/ })
const boton = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const recuadro = (page: Page) => page.getByRole('img', { name: /^Recuadro para firmar/ })

/** El texto dejó de desplazarse. */
const quieto = (page: Page) => texto(page).evaluate((r) => new Promise<void>((ok) => { let antes = -1; const ver = () => { if (r.scrollTop === antes) ok(); else { antes = r.scrollTop; setTimeout(ver, 200) } }; ver() }))

/** Una rúbrica inventada, con ratón o con el dedo, en partes del recuadro. */
async function rubrica(page: Page, dedo: boolean, [x0, x1] = [0.2, 0.75]) {
  const c = (await recuadro(page).boundingBox())!
  const puntos = Array.from({ length: 60 }, (_, i) => ({ x: c.x + c.width * (x0 + (x1 - x0) * (i / 59)), y: c.y + c.height * (0.45 + 0.25 * Math.sin(i / 3.2) * (1 - i / 90)) }))
  if (!dedo) {
    await page.mouse.move(puntos[0]!.x, puntos[0]!.y)
    await page.mouse.down()
    for (const p of puntos) await page.mouse.move(p.x, p.y)
    await page.mouse.up()
    return
  }
  // Toques de verdad: el navegador decide si se desplaza la página.
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [puntos[0]!] })
  for (const p of puntos) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [p] })
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
}
async function hastaFirmar(page: Page, cual = 'Leer y firmar el reglamento') {
  await boton(page, cual).click()
  await expect(texto(page)).toBeFocused()
  await page.keyboard.press('End')
  await boton(page, 'Firmar').click()
}
/** Lo que se ve de la firma, en la pantalla. */
const tinta = (page: Page) => recuadro(page).locator('path').evaluate((p) => { const r = p.getBoundingClientRect(); return { x: r.x, y: r.y, ancho: r.width, alto: r.height } })

for (const [ancho, alto, dedo] of MEDIDAS) {
  test.describe(`a ${ancho}`, () => {
    test.use({ viewport: { width: ancho, height: alto }, ...(dedo ? { hasTouch: true, isMobile: true } : {}) })

    test('24, 11, 12 y 13 · leer hasta el final, firmar y seguir con el que falta', async ({ page }) => {
      const consola: string[] = []
      page.on('console', (m) => consola.push(m.text()))
      const { docs } = await entrar(page, 'caja.norte', '/titular/maria/documentos', completo)
      await expect(page.getByRole('group', { name: 'Datos que salen impresos' })).toContainText('Domicilio: Calle Uno, edificio Torre A, int. 101, Demo Norte')
      await revisar(page, '06-documentos-por-firmar')
      await boton(page, 'Leer y firmar el reglamento').click()
      await expect(texto(page)).toBeFocused()
      await expect(boton(page, 'Firmar')).toBeDisabled()
      await expect(page.getByText('Baja hasta el final para poder firmar.')).toBeVisible()
      // Un solo desplazamiento, renglones de 700 px a lo más y letra de 18.
      expect(await texto(page).evaluate((r) => ({ letra: getComputedStyle(r.querySelector('p')!).fontSize, cabe: r.querySelector('p')!.getBoundingClientRect().width <= 700, otros: Array.from(document.querySelectorAll('[role=dialog] *')).filter((e) => e !== r && e.scrollHeight > e.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(e).overflowY)).length }))).toEqual({ letra: '18px', cabe: true, otros: 0 })
      await revisar(page, '24-leer', DIALOGO)
      await page.keyboard.press('PageDown')
      await expect.poll(() => texto(page).evaluate((r) => r.scrollTop)).toBeGreaterThan(100)
      // Chromium pierde «Fin» si llega mientras «Av Pág» todavía desplaza: primero se detiene.
      await quieto(page)
      await expect(boton(page, 'Firmar')).toBeDisabled()
      await page.keyboard.press('End')
      await expect(boton(page, 'Firmar')).toBeEnabled()
      await revisar(page, '11-leer-al-final', DIALOGO)
      await page.keyboard.press('Home')
      await expect.poll(() => texto(page).evaluate((r) => r.scrollTop)).toBe(0)
      await expect(boton(page, 'Firmar')).toBeEnabled()
      await boton(page, 'Firmar').click()
      await expect(boton(page, 'Aceptar y firmar')).toBeDisabled()
      await expect(page.getByRole('dialog')).toContainText('Nombre completo: María Ejemplo Demo')
      const antes = await recuadro(page).boundingBox()
      await rubrica(page, dedo)
      // Al firmar no se movió nada.
      expect(await recuadro(page).boundingBox()).toEqual(antes)
      await revisar(page, '12-firmar', DIALOGO)
      docs.sigueFirma = 'cae'
      await boton(page, 'Aceptar y firmar').click()
      await expect(page.getByRole('alert')).toHaveText('No sabemos si se guardó la firma. Reintenta: no se guarda dos veces.')
      await revisar(page, '12-firmar-sin-conexion', DIALOGO)
      docs.sigueFirma = 'pierde'
      await boton(page, 'Aceptar y firmar').click()
      await expect(page.getByRole('heading', { name: 'Firmado', exact: true })).toBeFocused()
      await revisar(page, '13-firmado', DIALOGO)
      expect(docs.firmados[1]).toEqual(docs.firmados[0])
      const [{ trazo, ...lo }] = docs.firmados as [DocumentosFalsos['firmados'][number]]
      expect(lo).toEqual({ clase: 'reglamento', version: '2026-12-27', huella: 'a'.repeat(64), huellaImpreso: 'b'.repeat(64), leidoCompleto: true })
      expect(trazo.lineas).toHaveLength(1)
      expect(trazo.lineas[0]!.length).toBeGreaterThan(20)
      expect(trazo.lineas.flat(2).every((n) => Math.abs(n * 10 - Math.round(n * 10)) < 1e-6)).toBe(true)
      expect(trazo.lineas.flat().every(([x, y]) => x! >= 0 && x! <= trazo.ancho && y! >= 0 && y! <= trazo.alto)).toBe(true)
      // El que falta, desde aquí.
      await boton(page, 'Seguir con el aviso de privacidad').click()
      await expect(boton(page, 'Firmar')).toBeDisabled()
      await page.keyboard.press('End')
      await boton(page, 'Firmar').click()
      await expect(page.getByText('Leí el aviso de privacidad.')).toBeVisible()
      await rubrica(page, dedo)
      await boton(page, 'Aceptar y firmar').click()
      await boton(page, 'Volver a Documentos').click()
      await expect(page.getByText('Completos', { exact: true })).toBeVisible()
      await expect(renglon(page, 'Aviso de privacidad')).toContainText('Firmado el 5 dic 2026, 11:30')
      await revisar(page, '26-documentos-firmados')
      expect(consola.join('\n')).not.toMatch(/Maria|María|trazo|Reglamento/i)
      expect(await page.evaluate(() => JSON.stringify([{ ...localStorage }, { ...sessionStorage }, history.state]))).not.toMatch(/lineas|huella|Texto de ejemplo/)
    })

    test('25 a 27 · en papel: imprimir, subir las fotos y corregirlas desde la ficha', async ({ page }) => {
      const { docs } = await entrar(page, 'caja.norte', '/titular/maria/documentos', completo)
      await boton(page, 'Leer y firmar el reglamento').click()
      await boton(page, 'Firmar en papel').click()
      const d = page.getByRole('dialog', { name: 'Firmar en papel · Reglamento' })
      await expect(d.getByRole('button', { name: 'Tomar fotos' })).toBeDisabled()
      await revisar(page, '25-papel-sin-imprimir', DIALOGO)
      await d.getByRole('button', { name: 'Imprimir', exact: true }).click()
      await expect(d).toContainText('Impreso el 5 dic 2026, 11:40')
      await expect(d.getByRole('link', { name: 'Abrir para imprimir' })).toHaveCount(dedo ? 1 : 0)
      await revisar(page, '25-papel-impreso', DIALOGO)
      await d.getByRole('button', { name: 'Terminar después' }).click()
      await expect(renglon(page, 'Reglamento')).toContainText('Impreso el 5 dic 2026. Falta subir el firmado.')
      await revisar(page, '25-falta-subir')
      await boton(page, 'Subir el firmado del reglamento').click()
      await d.getByRole('button', { name: 'Tomar fotos' }).click()
      await page.getByLabel('Fotos del firmado').setInputFiles([await hoja(page, 'HOJA DE EJEMPLO 1', 900, 1200)])
      const fotos = page.getByRole('dialog', { name: 'Fotos del reglamento firmado' })
      await fotos.getByRole('button', { name: 'Subir 1 foto' }).click()
      await expect(d).toHaveCount(0)
      expect(docs.subidas[0]!.map((p) => [p.campo, p.nombre ?? p.datos.toString()])).toEqual([['impresionId', 'i-reglamento'], ['fotos', 'foto-1.jpg']])
      await expect(renglon(page, 'Reglamento')).toContainText('Firmado en papel · 1 foto · 5 dic 2026, 11:30 · caja.norte')
      await revisar(page, '26-documentos-en-papel')
    })

    test('19, 20, 23 y 27 · la ficha: el cajero ve; el supervisor abre lo firmado', async ({ page }) => {
      const firmas = [firma('reglamento', { medio: 'papel' }), firma('aviso_privacidad'), firma('reglamento', { id: 'vieja', documentoId: 'df-vieja', version: '2026-01-10', alCorriente: false })]
      await entrar(page, 'caja.norte', '/titular/maria', (d) => { completo(d); d.firmas = firmas.slice(0, 1) })
      await expect(page.getByRole('region', { name: 'Documentos' }).getByRole('button')).toHaveText(['Completar'])
      await expect(renglon(page, 'Aviso de privacidad')).toContainText('Falta la firma')
      await revisar(page, '19-ficha-cajero', SECCION)
      await page.context().clearCookies()
      const { docs } = await entrar(page, 'super.norte', '/titular/maria', (d) => { completo(d); d.firmas = firmas })
      await expect(renglon(page, 'Reglamento')).toContainText('Firmado en papel · subido el 5 dic 2026')
      await expect(renglon(page, 'Reglamento de residentes, versión 2026-01-10')).toBeVisible()
      await revisar(page, '27-ficha-supervisor', SECCION)
      await boton(page, 'Abrir el aviso de privacidad firmado').click()
      const v = page.getByRole('dialog', { name: 'Aviso de privacidad firmado' })
      await expect(v).toContainText('Firmó: 5 dic 2026, 11:30')
      await expect(v.getByRole('button', { name: 'Imprimir' })).toHaveCount(dedo ? 0 : 1)
      const bajada = page.waitForEvent('download')
      await v.getByRole('link', { name: 'Descargar PDF' }).click()
      expect((await bajada).suggestedFilename()).toBe('aviso-privacidad-firmado.pdf')
      if (dedo) await revisar(page, '23-abrir-firmado', DIALOGO)
      await v.getByRole('button', { name: 'Cerrar' }).click()
      expect(docs.abiertos).toBe(1)
      await expect(boton(page, 'Abrir el aviso de privacidad firmado')).toBeFocused()
    })

    test('22 y 29 · versión nueva, y falta un dato de la privada', async ({ page }) => {
      await entrar(page, 'caja.norte', '/titular/maria/documentos', (d) => { completo(d); d.version = '2027-02-01'; d.firmas = [firma('aviso_privacidad'), firma('reglamento', { version: '2026-01-10', alCorriente: false })] })
      await expect(renglon(page, 'Reglamento')).toContainText('Firmó la versión 2026-01-10. Hay una nueva.')
      await revisar(page, '22-version-nueva')
      await page.context().clearCookies()
      await entrar(page, 'caja.norte', '/titular/maria/documentos', (d) => { completo(d); d.faltanDatos = ['fraccionamientoNombre']; d.firmas = [firma('aviso_privacidad')] })
      await expect(renglon(page, 'Reglamento')).toContainText('A Demo Norte le falta el nombre del fraccionamiento, que va en el texto.')
      await expect(renglon(page, 'Reglamento').getByRole('button')).toHaveCount(0)
      await revisar(page, '29-falta-un-dato')
    })
  })
}

test.describe('girar el iPad', () => {
  test.use({ viewport: { width: 1180, height: 820 }, hasTouch: true, isMobile: true })
  test('la firma no se borra ni se deforma, y se puede seguir', async ({ page }) => {
    const { docs } = await entrar(page, 'caja.norte', '/titular/maria/documentos', completo)
    await hastaFirmar(page)
    await rubrica(page, true, [0.1, 0.9])
    const antes = await tinta(page)
    for (const [width, height] of [[820, 1180], [360, 740], [820, 1180]] as const) {
      await page.setViewportSize({ width, height })
      const [c, t] = [(await recuadro(page).boundingBox())!, await tinta(page)]
      expect(t.ancho / t.alto).toBeCloseTo(antes.ancho / antes.alto, 1)
      expect([t.x >= c.x, t.y >= c.y, t.x + t.ancho <= c.x + c.width, t.y + t.alto <= c.y + c.height]).toEqual([true, true, true, true])
    }
    await revisar(page, '12-firmar-girado', DIALOGO)
    await rubrica(page, true, [0.3, 0.6])
    await expect(recuadro(page)).toBeVisible()
    await page.setViewportSize({ width: 1180, height: 820 })
    const despues = await tinta(page)
    expect(Math.abs(despues.ancho - antes.ancho)).toBeLessThan(2)
    await boton(page, 'Aceptar y firmar').click()
    await expect(page.getByRole('heading', { name: 'Firmado', exact: true })).toBeVisible()
    expect(docs.firmados[0]!.trazo.lineas).toHaveLength(2)
  })
})

test('un proveedor solo firma: aviso y su reglamento (frame 08)', async ({ page }) => {
  await entrar(page, 'caja.norte', '/titular/maria/documentos', (d, api) => { d.conFirmas = true; api.titulares.set('maria', { ...fichaDeMaria(), tipo: 'proveedor', tenencia: null, unidad: null }); d.impreso.domicilio = null })
  await expect(page.getByText('Faltan 2', { exact: true })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Para subir' })).toHaveCount(0)
  await expect(page.getByRole('group', { name: 'Datos que salen impresos' })).toContainText('sin casa registrada, sale vacío')
  await revisar(page, '08-documentos-proveedor')
})

test('letra al 200 %: se lee y se firma sin nada fuera de la pantalla', async ({ page }) => {
  // 1366 × 768 con zoom de 200 % son 683 × 384.
  await page.setViewportSize({ width: 683, height: 384 })
  await entrar(page, 'caja.norte', '/titular/maria/documentos', completo)
  await hastaFirmar(page)
  await rubrica(page, false)
  await boton(page, 'Aceptar y firmar').click()
  await expect(page.getByRole('heading', { name: 'Firmado', exact: true })).toBeVisible()
})

test('28 · Configuración, Privadas: el nombre del fraccionamiento', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 })
  const { api } = await entrar(page, 'admin.demo', '/configuracion/privadas', (_, a) => { a.reglamentos.fraccionamientoNombre = null })
  await expect(page.getByText('Falta el nombre del fraccionamiento. Sin él no se firma el reglamento de residentes.')).toBeVisible()
  await revisar(page, '28-datos-reglamentos', '[aria-label^="Datos para los reglamentos"]')
  await page.getByLabel('Nombre del fraccionamiento').fill('Fraccionamiento Demo Sur')
  await expect(page.getByText('Vale para lo que se firme desde ahora.')).toBeVisible()
  await page.getByRole('button', { name: 'Guardar' }).click()
  await expect(page.getByText('Datos guardados.')).toBeVisible()
  await expect(page.getByText(/^Falta el nombre/)).toHaveCount(0)
  expect(api.parchesConfig).toEqual([{ fraccionamientoNombre: 'Fraccionamiento Demo Sur' }])
})
