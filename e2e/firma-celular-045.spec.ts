import { expect, test, type Page } from '@playwright/test'
import jsQR from 'jsqr'
import { ApiFalsa } from './api-falsa'
import { doc, DocumentosFalsos, entrar, MEDIDAS, renglon, revisar } from './documentos-falsos'

// Spec 045, frames 14 a 18: el QR en la caja y la firma en el celular del cliente. API simulada; textos, persona, código y firma inventados.

const listo = (d: DocumentosFalsos) => { d.conFirmas = true; d.conCelular = true; d.documentos = [doc('ine'), doc('comprobante_domicilio')] }
const DIALOGO = '[role=dialog]'
const boton = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const texto = (page: Page) => page.getByRole('region', { name: /^Texto de/ })
const recuadro = (page: Page) => page.getByRole('img', { name: /^Recuadro para firmar/ })

/** Lo que leería una cámara: se decodifica la imagen de la pantalla. */
async function escanear(page: Page): Promise<string> {
  const png = await page.getByRole('img', { name: 'Código para firmar en el celular' }).screenshot({ scale: 'css' })
  const { datos, w, h } = await page.evaluate(async (b64) => {
    const i = await createImageBitmap(await (await fetch(`data:image/png;base64,${b64}`)).blob())
    const c = Object.assign(document.createElement('canvas'), { width: i.width, height: i.height })
    const x = c.getContext('2d')!
    x.drawImage(i, 0, 0)
    return { datos: Array.from(x.getImageData(0, 0, i.width, i.height).data), w: i.width, h: i.height }
  }, png.toString('base64'))
  const r = jsQR(new Uint8ClampedArray(datos), w, h)
  expect(r, 'el QR se puede leer').not.toBeNull()
  return r!.data
}
async function rubrica(page: Page) {
  const c = (await recuadro(page).boundingBox())!
  const cdp = await page.context().newCDPSession(page)
  const puntos = Array.from({ length: 50 }, (_, i) => ({ x: c.x + c.width * (0.2 + 0.55 * (i / 49)), y: c.y + c.height * (0.45 + 0.25 * Math.sin(i / 3)) }))
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [puntos[0]!] })
  for (const p of puntos) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [p] })
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
}
async function leerYFirmar(page: Page) {
  await expect(boton(page, 'Firmar')).toBeDisabled()
  await texto(page).evaluate((r) => { r.scrollTop = r.scrollHeight })
  await boton(page, 'Firmar').click()
  await rubrica(page)
}

for (const [ancho, alto, dedo] of MEDIDAS) {
  test.describe(`14 · el QR en la caja, a ${ancho}`, () => {
    test.use({ viewport: { width: ancho, height: alto }, ...(dedo ? { hasTouch: true, isMobile: true } : {}) })
    test('se confirma, se escanea y se ve en vivo cada firma', async ({ page }) => {
      const pedidas: string[] = []
      page.on('request', (r) => pedidas.push(r.url()))
      const { docs } = await entrar(page, 'caja.norte', '/titular/maria/documentos', listo)
      await boton(page, 'Firmar en su celular').click()
      const d = page.getByRole('dialog', { name: 'Firmar en su celular' })
      await expect(d).toContainText('Domicilio: Calle Uno, edificio Torre A, int. 101, Demo Norte')
      await revisar(page, '14-confirmar', DIALOGO)
      expect(docs.codigos).toHaveLength(0)
      await boton(page, 'Están bien, crear código').click()
      await expect(d.getByRole('img', { name: 'Código para firmar en el celular' })).toBeVisible()
      expect(await escanear(page)).toBe(`${new URL(page.url()).origin}/firma#${docs.codigos[0]!.token}`)
      docs.codigos[0]!.abiertoEn = new Date().toISOString()
      await expect(d).toContainText('Ya lo abrió en su celular.', { timeout: 8_000 })
      docs['firmar']('aviso_privacidad', 'residente', 'celular', 3)
      await expect(d).toContainText('Aviso de privacidad, firmado', { timeout: 8_000 })
      await expect(d).toContainText('Reglamento, esperando la firma…')
      await revisar(page, '14-qr', DIALOGO)
      docs['firmar']('reglamento', 'residente', 'celular', 3)
      await expect(d).toContainText('Listo: ya firmó todo.', { timeout: 8_000 })
      await revisar(page, '14-listo', DIALOGO)
      await boton(page, 'Cerrar').last().click()
      await expect(renglon(page, 'Reglamento')).toContainText('Firmado en su celular el 5 dic 2026, 11:30')
      const origen = new URL(page.url()).origin
      expect(pedidas.filter((u) => !u.startsWith(origen) && !/^(data|blob):/.test(u))).toEqual([])
    })
  })
}

test('14 · cerrar deja el código sirviendo, y se puede cancelar', async ({ page }) => {
  const { docs } = await entrar(page, 'caja.norte', '/titular/maria/documentos', listo)
  await boton(page, 'Firmar en su celular').click()
  await boton(page, 'Están bien, crear código').click()
  // Con el código, el pie cambia de botones: un clic antes caería en «Código nuevo».
  await expect(page.getByRole('img', { name: 'Código para firmar en el celular' })).toBeVisible()
  await boton(page, 'Cerrar').click()
  await expect(page.getByText(/^Hay un código que sirve hasta las/)).toBeVisible()
  await revisar(page, '14-codigo-vivo')
  await boton(page, 'Firmar en su celular').click()
  await boton(page, 'Cancelar código').click()
  await expect(page.getByText(/^Hay un código que sirve/)).toHaveCount(0)
  expect(docs.codigos.map((c) => c.vivo)).toEqual([false])
})

test.describe('en el celular del cliente', () => {
  test.use({ viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true })
  /** Otro teléfono: sin haber pasado por la caja. */
  async function celular(page: Page, preparar?: (d: DocumentosFalsos) => void) {
    const docs = new DocumentosFalsos(new ApiFalsa())
    listo(docs)
    docs.codigos = [{ id: 'e1', token: 'inventado-1-'.padEnd(43, 'Ab_9'), vivo: true, abiertoEn: null }]
    preparar?.(docs)
    await docs.instalar(page)
    return { docs, abrir: () => page.goto(`/firma#${docs.codigos[0]!.token}`) }
  }

  test('15 a 17 · lee y firma lo que falta, sin sesión y sin dejar rastro del código', async ({ page }) => {
    const pedidas: string[] = []
    const consola: string[] = []
    page.on('request', (r) => { if (!/^(data|blob):/.test(r.url())) pedidas.push(r.url()) })
    page.on('console', (m) => { if (!/\[vite\]|React DevTools/.test(m.text())) consola.push(m.text()) })
    page.on('pageerror', (e) => consola.push(e.message))
    const { docs, abrir } = await celular(page)
    await abrir()
    await expect(page.getByText('Para María E. · Documento 1 de 2')).toBeVisible()
    await expect(page).toHaveURL('/firma')
    await revisar(page, '15-cliente-leer', 'body')
    await leerYFirmar(page)
    await expect(page.getByText(/^El documento llevará tu nombre completo/)).toBeVisible()
    await revisar(page, '16-cliente-firmar', 'body')
    await boton(page, 'Aceptar y firmar').click()
    await expect(page.getByText('Para María E. · Documento 2 de 2')).toBeVisible()
    await texto(page).evaluate((r) => { r.scrollTop = r.scrollHeight })
    await expect(boton(page, 'Firmar')).toBeEnabled()
    // La nota agranda el pie, y el último renglón se sigue viendo.
    await expect(page.getByText('Aquí termina el ejemplo.')).toBeInViewport({ ratio: 1 })
    expect(await texto(page).evaluate((r) => r.scrollHeight - r.clientHeight - r.scrollTop)).toBeLessThan(2)
    await revisar(page, '15-cliente-al-final', 'body')
    await boton(page, 'Firmar').click()
    await rubrica(page)
    await boton(page, 'Aceptar y firmar').click()
    await expect(page.getByRole('heading', { level: 1, name: 'Listo, ya firmaste' })).toBeVisible()
    await revisar(page, '17-cliente-listo', 'body')
    expect(docs.firmas.map((f) => [f.clase, f.medio])).toEqual([['reglamento', 'celular'], ['aviso_privacidad', 'celular']])
    const { token } = docs.codigos[0]!
    // Solo en el cuerpo de cada petición: ni en una dirección, ni en una cabecera, ni guardado.
    expect(docs.publicas.every((p) => p.cuerpo.token === token && !JSON.stringify(p.cabeceras).includes(token) && !p.cabeceras.cookie && !p.cabeceras.referer)).toBe(true)
    expect(pedidas.filter((u) => u.includes(token) && !u.endsWith(`/firma#${token}`))).toEqual([])
    const origen = new URL(page.url()).origin
    expect(pedidas.filter((u) => !u.startsWith(origen))).toEqual([])
    // Ni la aplicación ni su sesión.
    expect(pedidas.filter((u) => /\/src\/(main|rutas\/router|sesion\/|residente\/(?!aviso-privacidad))|\/api\/v1\/(?!firma\/)/.test(u))).toEqual([])
    expect(await page.evaluate(() => JSON.stringify([{ ...localStorage }, { ...sessionStorage }, history.state, location.href, document.cookie, performance.getEntriesByType('resource').map((x) => x.name), document.documentElement.outerHTML]))).not.toContain(token)
    expect(consola).toEqual([])
    expect(await page.locator('meta[name=robots]').getAttribute('content')).toContain('noindex')
    expect(await page.locator('meta[name=referrer]').getAttribute('content')).toBe('no-referrer')
  })

  test('18 · al recargar pide escanear otra vez; otro escaneo en la misma pestaña empieza de cero', async ({ page }) => {
    const { docs, abrir } = await celular(page)
    await abrir()
    await expect(page.getByText('Para María E. · Documento 1 de 2')).toBeVisible()
    await page.reload()
    await expect(page.getByRole('heading', { level: 1, name: 'Vuelve a escanear el código' })).toBeVisible()
    await revisar(page, '18-cliente-escanear-otra-vez', 'body')
    await page.evaluate((t) => { location.hash = t }, docs.codigos[0]!.token)
    await expect(page.getByText('Para María E. · Documento 1 de 2')).toBeVisible()
    await expect(page).toHaveURL('/firma')
    docs.codigos[0]!.vivo = false
    await leerYFirmar(page)
    await boton(page, 'Aceptar y firmar').click()
    await expect(page.getByRole('heading', { level: 1, name: 'Este código ya venció o ya se usó' })).toBeVisible()
    await revisar(page, '18-cliente-vencido', 'body')
  })

  test('demasiados intentos', async ({ page }) => {
    const { abrir } = await celular(page, (d) => { d.siguePublica.abrir = { estado: 429, codigo: 'DEMASIADOS_INTENTOS', detalles: { reintentarEn: 240 } } })
    await abrir()
    await expect(page.getByText('Espera 4 minutos y vuelve a intentar, o firma en la caja.')).toBeVisible()
    await expect(boton(page, 'Volver a intentar')).toBeDisabled()
    await revisar(page, '18-cliente-intentos', 'body')
  })
})
