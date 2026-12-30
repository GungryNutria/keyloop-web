import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page, type Route } from '@playwright/test'
import { hoja, PDF, renglon } from './documentos-falsos'
import { quieto } from './quieto'
import { RegistroFalso, TOKEN } from './registro-falso'

// Spec 051 (T-3), frames 20 a 43: el pre-registro en el celular de la persona. API simulada; todo inventado. Con CAPTURAS_051=<carpeta> guarda cada
// pantalla con el número de su frame.

const boton = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const titulo = (page: Page, name: string) => page.getByRole('heading', { level: 1, name })
const recuadro = (page: Page) => page.getByRole('img', { name: /^Recuadro para firmar/ })
const archivo = (n = 'credencial de Maria.pdf') => ({ name: n, mimeType: 'application/pdf', buffer: PDF })

async function abrir(page: Page, preparar?: (r: RegistroFalso) => void) {
  const r = new RegistroFalso()
  preparar?.(r)
  await r.instalar(page)
  await page.goto(`/registro#${TOKEN}`)
  return r
}
/** Sin violaciones graves de axe, nada fuera de la pantalla y todo lo que se toca de 44 px. */
async function revisar(page: Page, nombre: string) {
  await page.waitForTimeout(350)
  await quieto(page)
  const { violations } = await new AxeBuilder({ page }).analyze()
  expect(violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join()).join(' | ')}`), nombre).toEqual([])
  expect(await page.evaluate(() => [document.documentElement, ...Array.from(document.querySelectorAll('main, main *'))].filter((e) => e.scrollWidth - e.clientWidth > 1 && getComputedStyle(e).overflowX !== 'visible' && !e.matches('input, span') && e.clientWidth > 1).map((e) => `${e.tagName}.${e.className}`)), `${nombre}: desborde`).toEqual([])
  expect(await page.locator('button:not(p button), [role=combobox], input:not([type=file]):not([aria-hidden=true])').evaluateAll((es) => es.filter((e) => e.getClientRects().length > 0 && (e.closest('.MuiInputBase-root') ?? e).getBoundingClientRect().height < 43.5).map((e) => e.textContent || e.id)), `${nombre}: táctil`).toEqual([])
  const carpeta = process.env.CAPTURAS_051
  if (carpeta) await page.screenshot({ path: `${carpeta}/${nombre}-${page.viewportSize()!.width}.png` })
}
async function rubrica(page: Page) {
  const c = (await recuadro(page).boundingBox())!
  const cdp = await page.context().newCDPSession(page)
  const puntos = Array.from({ length: 40 }, (_, i) => ({ x: c.x + c.width * (0.2 + 0.55 * (i / 39)), y: c.y + c.height * (0.45 + 0.25 * Math.sin(i / 3)) }))
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [puntos[0]!] })
  for (const p of puntos) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [p] })
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
}
async function hastaElRecuadro(page: Page, cual: string) {
  await boton(page, `Leer y firmar ${cual}`).click()
  const texto = page.getByRole('region', { name: /^Texto de/ })
  await expect(texto).toBeVisible()
  await texto.evaluate((r) => { r.scrollTop = r.scrollHeight })
  await boton(page, 'Firmar').click()
  await expect(recuadro(page)).toBeVisible()
}
async function firmar(page: Page, cual: string) {
  await hastaElRecuadro(page, cual)
  await rubrica(page)
  await boton(page, 'Aceptar y firmar').click()
}
/** Solo el texto, al doble de su tamaño calculado, como lo agranda el teléfono. */
const agrandar = (page: Page) => page.evaluate(() => {
  const t = Array.from(document.querySelectorAll<HTMLElement>('body, body *:not(svg):not(svg *)'))
  t.forEach((e) => e.style.removeProperty('font-size'))
  const m = t.map((e) => parseFloat(getComputedStyle(e).fontSize))
  t.forEach((e, i) => e.style.setProperty('font-size', `${m[i]! * 2}px`, 'important'))
})
const PRIVADA_LARGA = 'Fraccionamiento Residencial Ejemplo del Norte'
const guardado = (page: Page) => page.evaluate(() => ({ local: { ...localStorage }, sesion: { ...sessionStorage } }))

const MEDIDAS = [['celular', 360, 740, true], ['texto grande', 240, 493, true], ['iPad', 820, 1180, true], ['escritorio', 1366, 768, true]] as const
for (const [donde, width, height, hasTouch] of MEDIDAS) {
  test.describe(`en ${donde}`, () => {
    // «Texto grande»: un celular de 360 con todo al 150 %.
    test.use({ viewport: { width, height }, hasTouch, ...(width === 240 ? { deviceScaleFactor: 1.5 } : {}) })

    test('AC-1 · un residente llena, sube, firma, termina y recibe su código', async ({ page }) => {
      test.slow()
      const pedidas: string[] = []
      const consola: string[] = []
      page.on('request', (r) => { if (!/^(data|blob):/.test(r.url())) pedidas.push(r.url()) })
      page.on('console', (m) => { if (!/\[vite\]|React DevTools/.test(m.text())) consola.push(m.text()) })
      page.on('pageerror', (e) => consola.push(e.message))
      const api = await abrir(page)

      await expect(titulo(page, 'Tus datos')).toBeFocused()
      await expect(page).toHaveURL('/registro')
      await expect(page.getByText('Paso 1 de 4')).toBeVisible()
      await expect(page.getByText('Residente · UNO-A-102')).toBeVisible()
      await revisar(page, '20-datos')
      await boton(page, 'Siguiente').click()
      await expect(page.getByLabel('Nombre completo')).toBeFocused()
      for (const t of ['Falta tu nombre.', 'Escribe los 10 dígitos de tu teléfono.', 'Elige una opción.']) await expect(page.getByText(t)).toBeVisible()
      await revisar(page, '21-datos-errores')
      expect(api.de('datos')).toHaveLength(0)
      await page.getByLabel('Nombre completo').fill('María Ejemplo')
      await page.getByLabel('Teléfono (WhatsApp)').fill('+52 81 1000 0001')
      const contrato = page.getByText('Más adelante te pediremos tu contrato de arrendamiento.')
      await boton(page, 'Propietario').click()
      await expect(contrato).toHaveCount(0)
      await boton(page, 'Inquilino').click()
      await expect(contrato).toBeVisible()
      await page.getByLabel('Correo (opcional)').fill('maria@correo.example')
      await boton(page, 'Siguiente').click()

      await expect(titulo(page, 'Tus vehículos')).toBeFocused()
      expect(api.datos).toMatchObject({ nombre: 'María Ejemplo', celular: '8110000001', tenencia: 'inquilino', correo: 'maria@correo.example', puesto: null })
      await boton(page, 'Agregar vehículo').click()
      await expect(page.getByLabel('Marca y modelo')).toBeFocused()
      await boton(page, 'Siguiente').click()
      await expect(page.getByText('Escribe la marca o las placas, o quita el vehículo.')).toBeVisible()
      await page.getByLabel('Marca y modelo').fill('Sedán gris')
      await page.getByLabel('Placas').fill('ABC-123-4')
      await revisar(page, '25-vehiculos')
      await boton(page, 'Siguiente').click()

      await expect(titulo(page, 'Tus documentos')).toBeFocused()
      expect(api.vehiculos).toEqual([{ marcaModelo: 'Sedán gris', placas: 'ABC-123-4' }])
      await expect(page.getByText('Para seguir, sube la INE, el comprobante y el contrato.')).toBeVisible()
      await expect(boton(page, 'Siguiente')).toBeDisabled()
      await revisar(page, '26-documentos')
      const fotos = await hoja(page, 'Foto de ejemplo')
      await boton(page, 'Tomar fotos de la INE').click()
      await page.getByLabel('Fotos del documento', { exact: true }).setInputFiles(fotos)
      await expect(boton(page, 'Subir 1 foto')).toBeEnabled({ timeout: 20_000 })
      await revisar(page, '26-fotos')
      await boton(page, 'Subir 1 foto').click()
      await expect(renglon(page, 'INE')).toContainText('1 foto · 29 dic 2026, 11:28')
      for (const [cual, nombre] of [['del comprobante de domicilio', 'Comprobante de domicilio'], ['del contrato de arrendamiento', 'Contrato de arrendamiento']] as const) {
        await boton(page, `Subir PDF ${cual}`).click()
        await page.getByLabel('Documento en PDF').setInputFiles(archivo())
        await expect(renglon(page, nombre)).toContainText('PDF · ')
      }
      await revisar(page, '29-documentos-completos')
      // El nombre del archivo no viaja, y la foto va reducida.
      expect(api.subidas.flat().filter((p) => p.nombre).map((p) => p.nombre)).toEqual(['foto-1.jpg', 'documento.pdf', 'documento.pdf'])
      await boton(page, 'Siguiente').click()

      await expect(titulo(page, 'Tus firmas')).toBeFocused()
      await expect(page.getByText('Para terminar, firma el aviso de privacidad y el reglamento.')).toBeVisible()
      await revisar(page, '32-firmas')
      await boton(page, 'Leer y firmar el aviso de privacidad').click()
      await expect(boton(page, 'Firmar')).toBeDisabled()
      await revisar(page, '33-leer')
      await page.goBack()
      await firmar(page, 'el aviso de privacidad')
      await expect(renglon(page, 'Aviso de privacidad')).toContainText('Firmado el 29 dic 2026, 11:34')
      await expect(page.locator('#firma-reglamento')).toBeFocused()
      await hastaElRecuadro(page, 'el reglamento')
      await expect(page.getByText('El documento llevará tu nombre completo, la fecha y el domicilio de UNO-A-102.')).toBeVisible()
      await rubrica(page)
      await revisar(page, '34-firmar')
      await boton(page, 'Aceptar y firmar').click()
      await expect(boton(page, 'Terminar')).toBeEnabled()
      await revisar(page, '35-firmas-completas')
      expect(api.enlacesFirma, 'un solo enlace de firma para los dos').toHaveLength(1)
      await boton(page, 'Terminar').click()

      await expect(titulo(page, 'Listo, ya terminaste')).toBeFocused()
      await expect(page.getByText('042 913')).toBeVisible()
      await expect(page.getByText('0 4 2 9 1 3')).toBeAttached()
      await revisar(page, '38-listo')

      // AC-21 y regla 10: el enlace, solo en el cuerpo (en la subida, en su cabecera) y en `sessionStorage`.
      expect(pedidas.filter((u) => u.includes(TOKEN) && !u.endsWith(`/registro#${TOKEN}`))).toEqual([])
      const origen = new URL(page.url()).origin
      expect(pedidas.filter((u) => !u.startsWith(origen))).toEqual([])
      for (const p of api.pedidas) {
        expect(p.cabeceras.cookie, p.ruta).toBeUndefined()
        expect(p.cabeceras.referer, p.ruta).toBeUndefined()
        expect(JSON.stringify(p.cabeceras).includes(TOKEN), p.ruta).toBe(p.ruta === 'documentos')
      }
      expect(await guardado(page)).toEqual({ local: {}, sesion: { 'registro.enlace': JSON.stringify({ token: TOKEN, venceEn: '2030-12-31T17:40:00.000Z' }) } })
      expect(await page.evaluate(() => JSON.stringify([history.state, location.href, document.cookie, performance.getEntriesByType('resource').map((x) => x.name), document.documentElement.outerHTML]))).not.toContain(TOKEN)
      expect(consola).toEqual([])
      // Nada de la caja.
      expect(pedidas.filter((u) => /\/src\/(main|rutas\/router|sesion\/|api\/cliente|residente\/(?!aviso-privacidad))|\/api\/v1\/(?!registro\/|firma\/)/.test(u))).toEqual([])
    })

    test('los demás estados se ven bien', async ({ page }) => {
      test.slow()
      const api = await abrir(page, (r) => { r.hasta('firmas'); r.firmadas = [{ clase: 'aviso_privacidad', nombre: 'Otro Nombre' }] })
      await expect(renglon(page, 'Aviso de privacidad')).toContainText('Vuelve a firmar')
      await expect(page.getByText('Cambiaste tu nombre después de firmar.')).toBeVisible()
      await revisar(page, '37-volver-a-firmar')
      await boton(page, 'Seguir después').click()
      await expect(page.getByText('Lo que ya guardaste te espera hasta el 31 dic 2030, 11:40.', { exact: false })).toBeVisible()
      await revisar(page, '39-seguir-despues')
      await boton(page, 'Seguir aquí').click()
      await boton(page, 'Atrás').click()
      await boton(page, 'Atrás').click()
      await boton(page, 'Atrás').click()
      await expect(page.getByText('Si lo cambias, tendrás que firmar otra vez.')).toBeVisible()
      await revisar(page, '36-nombre-ya-firmado')
      api.sigue.datos = ['sin red']
      await boton(page, 'Siguiente').click()
      await expect(page.getByText('Revisa tu internet y toca Siguiente otra vez.')).toBeVisible()
      await revisar(page, '24-no-se-guardo')
      await boton(page, 'aviso de privacidad').click()
      await expect(page.getByRole('region', { name: 'Texto de «Aviso de privacidad»' })).toBeVisible()
      await expect(boton(page, 'Firmar')).toHaveCount(0)
      await page.goBack()
      await expect(boton(page, 'aviso de privacidad')).toBeFocused()

      api.tipo = 'escolar'
      api.hasta('vehiculos')
      await page.reload()
      await boton(page, 'Atrás').click()
      await expect(page.getByLabel('Nombre del alumno')).toHaveValue('Leo Ejemplo')
      await expect(page.getByText('Paso 1 de 3')).toBeVisible()
      await revisar(page, '23-datos-escolar')
      api.tipo = 'proveedor'
      api.hasta('vehiculos')
      await page.reload()
      await boton(page, 'Atrás').click()
      await revisar(page, '22-datos-proveedor')

      api.sigue.abrir = [{ estado: 429, codigo: 'DEMASIADOS_INTENTOS', detalles: { reintentarEn: 290 } }]
      await page.reload()
      await expect(page.getByText('Espera 5 minutos y vuelve a intentar, o pide ayuda en la caja.')).toBeVisible()
      await expect(boton(page, 'Volver a intentar')).toBeDisabled()
      await revisar(page, '42-demasiados-intentos')
      api.sigue.abrir = ['sin red']
      await page.reload()
      await expect(page.getByText('No hay conexión.')).toBeVisible()
      await expect(page.getByRole('banner')).toHaveText('Registro')
      await revisar(page, '43-sin-conexion')
      await boton(page, 'Reintentar').click()
      await expect(titulo(page, 'Tus vehículos')).toBeVisible()
      api.vivo = false
      await page.reload()
      await expect(titulo(page, 'Este enlace ya venció o ya se usó')).toBeVisible()
      await revisar(page, '40-enlace-no-vigente')
      await page.reload()
      await expect(titulo(page, 'Abre otra vez tu enlace')).toBeVisible()
      await revisar(page, '41-sin-enlace')
    })

    test('documentos: subiendo, sin lugar, sin red, sin almacén y sin más archivos', async ({ page }) => {
      test.slow()
      const api = await abrir(page, (r) => { r.hasta('documentos') })
      const pdf = async () => { await boton(page, 'Subir PDF de la INE').click(); await page.getByLabel('Documento en PDF').setInputFiles(archivo()) }
      api.tarda.documentos = 2_500
      await pdf()
      await expect(page.getByText('Espera a que termine de subir.')).toBeVisible()
      await page.goBack()
      await expect(titulo(page, 'Tus documentos')).toBeVisible()
      await revisar(page, '27-documentos-subiendo')
      await expect(renglon(page, 'INE')).toContainText('PDF · ')
      api.tarda = {}
      api.subidos = []
      await page.reload()
      api.sigue.documentos = ['proxy']
      await pdf()
      await expect(renglon(page, 'INE')).toContainText('No se subió la INE.')
      await revisar(page, '28-documentos-error')
      await renglon(page, 'INE').getByRole('button', { name: 'Reintentar' }).click()
      await expect(renglon(page, 'INE')).toContainText('PDF · ')
      const comprobante = async () => { await boton(page, 'Subir PDF del comprobante de domicilio').click(); await page.getByLabel('Documento en PDF').setInputFiles(archivo()) }
      api.sigue.documentos = [{ estado: 503, codigo: 'ALMACEN_NO_DISPONIBLE' }]
      await comprobante()
      await expect(page.getByText('No se puede seguir: tus documentos no se pueden guardar ahora.')).toBeVisible()
      await revisar(page, '30-almacen-caido')
      await expect(page.getByText('Espera unos minutos, toca Reintentar y sube el documento otra vez.', { exact: false })).toBeVisible()
      api.sigue.abrir = ['sin red']
      await boton(page, 'Reintentar').click()
      await expect(page.getByText('No hay conexión.')).toBeVisible()
      await expect(page.getByText('No sabemos si se subió.')).toHaveCount(0)
      api.sigue.abrir = [{ estado: 429, codigo: 'DEMASIADOS_INTENTOS', detalles: { reintentarEn: 290 } }]
      await boton(page, 'Reintentar').click()
      await expect(page.getByText('Demasiados intentos.', { exact: true })).toBeVisible()
      await revisar(page, '30b-demasiados-intentos')
      await boton(page, 'Reintentar').click()
      await expect(boton(page, 'Subir PDF del comprobante de domicilio')).toBeEnabled()
      await expect(page.locator('#documento-comprobante_domicilio')).toBeFocused()
      api.sigue.documentos = [{ estado: 409, codigo: 'SUBIDAS_AGOTADAS' }]
      await comprobante()
      await expect(page.getByText('Ya no se pueden subir más archivos con este enlace.')).toBeVisible()
      await revisar(page, '31-tope-de-archivos')
    })
  })
}

test.describe('en el celular', () => {
  test.use({ viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true })

  for (const [ancho, alto] of [[360, 740], [820, 1180]] as const) {
    test(`letra al 200 % y una privada de nombre largo, a ${ancho}: nada se corta, se encima ni se parte`, async ({ page }) => {
      test.slow()
      await page.setViewportSize({ width: ancho, height: alto })
      const privada = PRIVADA_LARGA
      const api = await abrir(page, (r) => { r.privada = privada; r.hasta('vehiculos') })
      const ver = async (nombre: string) => {
        await agrandar(page)
        await page.waitForTimeout(200)
        const mal = await page.evaluate(() => {
          const visto = (e: Element) => e.getClientRects().length > 0 && !e.closest('[aria-hidden=true]') && getComputedStyle(e).position !== 'absolute'
          const partidas: string[] = []
          const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
          while (w.nextNode()) {
            const n = w.currentNode as Text
            if (!n.parentElement || !visto(n.parentElement) || n.parentElement.closest('script, style')) continue
            for (const x of n.data.matchAll(/[^\s-]+/g)) {
              const g = document.createRange()
              g.setStart(n, x.index); g.setEnd(n, x.index + x[0].length)
              if (new Set(Array.from(g.getClientRects()).map((c) => Math.round(c.top))).size > 1) partidas.push(x[0])
            }
          }
          const botones = Array.from(document.querySelectorAll('button')).filter((b) => visto(b)).filter((b) => { const g = document.createRange(); g.selectNodeContents(b); const t = g.getBoundingClientRect(); const c = b.getBoundingClientRect(); return t.height > c.height + 1 || t.width > c.width + 1 || c.right > innerWidth || (b.closest('form > :last-child') && c.width - t.width < 24) }).map((b) => b.textContent)
          const barra = document.querySelector('header')!
          return { partidas, botones, desborda: document.documentElement.scrollWidth - innerWidth, barra: barra.scrollWidth - barra.clientWidth, alta: barra.getBoundingClientRect().height > innerHeight / 2 }
        })
        expect.soft(mal, nombre).toEqual({ partidas: [], botones: [], desborda: 0, barra: 0, alta: false })
        await expect(page.getByRole('banner')).toContainText(nombre === 'leer' ? 'Aviso de privacidad' : nombre === 'firmar' ? 'Firma del aviso' : privada)
        const carpeta = process.env.CAPTURAS_051
        if (carpeta) await page.screenshot({ path: `${carpeta}/200-${nombre}-${ancho}.png` })
      }
      await boton(page, 'Agregar vehículo').click()
      await page.getByLabel('Marca y modelo').fill('Sedán gris')
      await ver('vehiculos')
      await boton(page, 'Siguiente').click()
      await expect(titulo(page, 'Tus documentos')).toBeVisible()
      await ver('documentos')
      // La barra, que así es muy alta, se va con el contenido; Atrás y Siguiente siguen a la vista.
      if (ancho === 360) {
        const caja = (await renglon(page, 'Comprobante de domicilio').boundingBox())!
        await page.mouse.move(caja.x + 100, 300)
        await page.mouse.wheel(0, 400)
        await expect(page.getByRole('banner')).not.toBeInViewport()
        await expect(boton(page, 'Atrás')).toBeInViewport({ ratio: 1 })
        await page.locator('button', { hasText: 'Subir PDF' }).last().focus()
        await page.keyboard.press('Shift+Tab')
        const [enfocado, pie] = await Promise.all([page.locator('button:focus').boundingBox(), boton(page, 'Atrás').boundingBox()])
        expect(enfocado!.y + enfocado!.height, 'lo que tiene el foco no queda debajo del pie').toBeLessThan(pie!.y)
        if (process.env.CAPTURAS_051) await page.screenshot({ path: `${process.env.CAPTURAS_051}/200-documentos-abajo-360.png` })
      }
      api.hasta('firmas')
      await page.reload()
      await expect(titulo(page, 'Tus firmas')).toBeVisible()
      await ver('firmas')
      await boton(page, 'Leer y firmar el aviso de privacidad').click()
      await expect(boton(page, 'Firmar')).toBeVisible()
      await ver('leer')
      await page.getByRole('region', { name: /^Texto de/ }).evaluate((r) => { r.scrollTop = r.scrollHeight })
      await boton(page, 'Firmar').click()
      await expect(recuadro(page)).toBeVisible()
      await ver('firmar')
      api.terminado = true
      await page.reload()
      await expect(titulo(page, 'Listo, ya terminaste')).toBeVisible()
      await ver('listo')
      const [a, b] = await Promise.all(['042', '913'].map((x) => page.getByText(x, { exact: true }).boundingBox()))
      expect(b!.y, 'el código, en un solo renglón').toBe(a!.y)
      await page.getByText('913', { exact: true }).scrollIntoViewIfNeeded()
      if (process.env.CAPTURAS_051) await page.screenshot({ path: `${process.env.CAPTURAS_051}/200-listo-${ancho}.png` })
      api.terminado = false
      api.hasta('vehiculos')
      await page.reload()
      await boton(page, 'Atrás').click()
      await expect(titulo(page, 'Tus datos')).toBeVisible()
      await ver('datos')
      await boton(page, 'Inquilino').evaluate((e) => e.scrollIntoView({ block: 'center' }))
      if (process.env.CAPTURAS_051) await page.screenshot({ path: `${process.env.CAPTURAS_051}/200-datos-tenencia-${ancho}.png` })
    })
  }

  // Con la letra al 200 %, lo que recibe el foco con el teclado no queda debajo de la barra ni del pie.
  for (const [ancho, alto] of [[360, 740], [320, 568], [740, 360]] as const) {
    for (const paso of ['datos', 'vehiculos', 'documentos', 'firmas'] as const) {
      test(`letra al 200 %, a ${ancho} × ${alto}, en ${paso}: el foco siempre se ve`, async ({ page }) => {
        await page.setViewportSize({ width: ancho, height: alto })
        await abrir(page, (r) => { r.privada = PRIVADA_LARGA; if (paso !== 'datos') r.hasta(paso); if (paso === 'vehiculos') r.sigue.vehiculos = ['sin red'] })
        await expect(page.getByRole('button', { name: /^(Siguiente|Terminar)$/ })).toBeVisible()
        // Con sus errores a la vista el pie y los campos son más altos.
        if (paso === 'datos') { await boton(page, 'Siguiente').click(); await expect(page.getByText('Falta tu nombre.')).toBeVisible() }
        if (paso === 'vehiculos') { await boton(page, 'Siguiente').click(); await expect(page.getByText('No se guardó.')).toBeVisible() }
        await agrandar(page)
        // Con la barra así de alta, la pantalla cambia a desplazarse completa: se mide ya acomodada.
        await expect.poll(() => page.evaluate(() => { const b = document.querySelector('header')!; return (b.offsetHeight > innerHeight / 5) === (getComputedStyle(b.parentElement!).overflowY === 'auto') })).toBe(true)
        await quieto(page)
        const tapados: unknown[] = []
        const vistos = new Set<string>()
        for (const tecla of ['Tab', 'Shift+Tab']) {
          for (let i = 0; i < 26; i++) {
            await page.keyboard.press(tecla)
            // La página se acomoda en el siguiente cuadro.
            const f = await page.evaluate(() => new Promise<{ que: string; visto: number } | null>((listo) => requestAnimationFrame(() => requestAnimationFrame(() => {
              const e = document.activeElement
              if (!e || e === document.body) { listo(null); return }
              const c = e.getBoundingClientRect()
              const x = Math.min(Math.max(c.left + c.width / 2, 1), innerWidth - 1)
              const puntos = Array.from({ length: 12 }, (_, k) => c.top + (c.height * (k + 0.5)) / 12)
              const visto = puntos.filter((y) => { const q = y >= 0 && y <= innerHeight ? document.elementFromPoint(x, y) : null; return !!q && (e.contains(q) || !!q.closest('label, .MuiInputBase-root')?.contains(e)) }).length / puntos.length
              listo({ que: `${e.getAttribute('aria-label') ?? e.id}|${(e.textContent ?? '').slice(0, 24)}`, visto })
            }))))
            if (!f) continue
            vistos.add(f.que)
            if (f.visto < 0.5) tapados.push({ tecla, ...f })
          }
        }
        expect(vistos.size, 'el teclado recorre la pantalla').toBeGreaterThan(paso === 'firmas' ? 2 : 3)
        expect(tapados).toEqual([])
      })
    }
  }
  test('con el celular acostado se puede llenar y seguir', async ({ page }) => {
    await page.setViewportSize({ width: 740, height: 360 })
    const api = await abrir(page)
    await expect(boton(page, 'Siguiente')).toBeInViewport({ ratio: 1 })
    api.sigue.datos = ['sin red']
    await page.getByLabel('Nombre completo').fill('María Ejemplo')
    await page.getByLabel('Teléfono (WhatsApp)').fill('8110000001')
    await boton(page, 'Propietario').click()
    await boton(page, 'Siguiente').click()
    await expect(page.getByText('No se guardó.')).toBeInViewport({ ratio: 1 })
    await expect(boton(page, 'Siguiente')).toBeInViewport({ ratio: 1 })
    await revisar(page, '24-acostado')
  })

  test('AC-14 · recargar regresa al primer paso incompleto; lo guardado sigue y el enlace no se ve', async ({ page }) => {
    const api = await abrir(page, (r) => { r.hasta('documentos') })
    await expect(titulo(page, 'Tus documentos')).toBeVisible()
    // «Atrás» del celular va al paso anterior, no fuera de la página, aunque se haya entrado directo aquí.
    await page.goBack()
    await expect(page.getByLabel('Marca y modelo')).toHaveValue('Sedán gris')
    await page.goBack()
    await expect(titulo(page, 'Tus datos')).toBeVisible()
    await page.reload()
    await expect(titulo(page, 'Tus documentos')).toBeVisible()
    await expect(page).toHaveURL('/registro')
    // Terminó en otro lado: al recargar, su código. Y es final aunque falten firmas.
    api.terminado = true
    await page.reload()
    await expect(page.getByText('042 913')).toBeVisible()
  })

  test('«Atrás» del celular regresa un paso y conserva lo escrito; el enlace de otra persona empieza de cero', async ({ page }) => {
    const api = await abrir(page)
    await page.getByLabel('Nombre completo').fill('María Ejemplo')
    await page.getByLabel('Teléfono (WhatsApp)').fill('8110000001')
    await boton(page, 'Propietario').click()
    await boton(page, 'Siguiente').click()
    await boton(page, 'Agregar vehículo').click()
    await page.getByLabel('Marca y modelo').fill('Sedán')
    await page.goBack()
    await expect(titulo(page, 'Tus datos')).toBeVisible()
    await expect(page.getByLabel('Nombre completo')).toHaveValue('María Ejemplo')
    await page.goForward()
    await expect(page.getByLabel('Marca y modelo')).toHaveValue('Sedán')
    await page.evaluate(() => { location.hash = 'z'.repeat(43) })
    await expect(titulo(page, 'Este enlace ya venció o ya se usó')).toBeVisible()
    await expect(page).toHaveURL('/registro')
    expect(await page.evaluate(() => history.length)).toBeLessThan(8)
    expect((await guardado(page)).sesion).toEqual({})
    expect(api.pedidas.at(-1)!.cuerpo).toEqual({ token: 'z'.repeat(43) })
  })

  // Dos personas en el mismo celular: la respuesta de A llega cuando ya se abrió el enlace de B.
  for (const [caso, ruta, vive] of [['se guardó', 'vehiculos', true], ['410', 'vehiculos', false], ['abrir, se guardó', 'abrir', true], ['abrir, 410', 'abrir', false], ['firma guardada', 'firma/firmar', true]] as const) {
    test(`otro enlace en la misma pestaña · respuesta tardía del primero (${caso}): todo sigue siendo de la segunda persona`, async ({ page }) => {
      const b = new RegistroFalso().hasta('documentos')
      b.token = 'inventado-de-rosa-'.padEnd(43, 'Cd_7')
      b.datos = { ...b.datos, nombre: 'Rosa Ficticia' }
      let soltar = () => {}
      const a = await abrir(page, (r) => {
        r.hasta(ruta === 'firma/firmar' ? 'firmas' : 'vehiculos').otro = b
        r.detenida[ruta] = new Promise((ok) => { soltar = ok })
      })
      if (ruta === 'vehiculos') await boton(page, 'Siguiente').click()
      if (ruta === 'firma/firmar') await firmar(page, 'el reglamento')
      await expect.poll(() => a.de(ruta).length).toBe(1)
      await page.evaluate((t) => { location.hash = t }, b.token)
      await expect(titulo(page, 'Tus documentos')).toBeVisible()
      a.vivo = vive
      // Tras firmar, la página de A pregunta cómo quedó: la última respuesta es ese `abrir`.
      const ultima = ruta === 'firma/firmar' ? 'abrir' : ruta
      const llego = page.waitForResponse((r) => r.url().endsWith(`/${ultima}`) && (r.request().postDataJSON() as { token: string }).token === a.token)
      soltar()
      await (await llego).finished()
      await page.waitForTimeout(300)
      await expect(titulo(page, 'Tus documentos')).toBeVisible()
      expect(JSON.parse((await guardado(page)).sesion['registro.enlace']!)).toMatchObject({ token: b.token })

      await page.reload()
      await expect(titulo(page, 'Tus documentos')).toBeVisible()
      await boton(page, 'Subir PDF de la INE').click()
      await page.getByLabel('Documento en PDF').setInputFiles(archivo())
      await expect(renglon(page, 'INE')).toContainText('PDF · ')
      expect(b.de('documentos').map((p) => p.cabeceras['x-registro-token'])).toEqual([b.token])
      expect(a.de('documentos')).toEqual([])
      await boton(page, 'Atrás').click()
      await boton(page, 'Atrás').click()
      await expect(page.getByLabel('Nombre completo')).toHaveValue('Rosa Ficticia')
    })
  }

  test('AC-3 · un enlace mal escrito ni se pregunta, y un 400 al abrir es el mismo final', async ({ page }) => {
    const api = new RegistroFalso()
    await api.instalar(page)
    await page.goto('/registro#hola')
    await expect(titulo(page, 'Este enlace ya venció o ya se usó')).toBeVisible()
    expect(api.pedidas).toEqual([])
    api.sigue.abrir = [{ estado: 400, codigo: 'VALIDACION' }]
    await page.evaluate((t) => { location.hash = t }, TOKEN)
    await expect(titulo(page, 'Este enlace ya venció o ya se usó')).toBeVisible()
    expect(api.de('abrir')).toHaveLength(1)
  })

  test('reglas 1 y 5 · un 410 a media captura es el final; terminado en otro lado, el código', async ({ page }) => {
    const api = await abrir(page, (r) => { r.hasta('documentos') })
    await expect(titulo(page, 'Tus documentos')).toBeVisible()
    api.terminado = true
    await boton(page, 'Subir PDF de la INE').click()
    await page.getByLabel('Documento en PDF').setInputFiles(archivo())
    await expect(page.getByText('042 913')).toBeVisible()
    api.terminado = false
    await page.reload()
    await boton(page, 'Atrás').click()
    await expect(titulo(page, 'Tus vehículos')).toBeVisible()
    api.vivo = false
    await boton(page, 'Siguiente').click()
    await expect(titulo(page, 'Este enlace ya venció o ya se usó')).toBeVisible()
    expect((await guardado(page)).sesion).toEqual({})
  })

  test('cambian el nombre en otro celular antes de abrir el documento: el nombre que se ve es el que se firma', async ({ page }) => {
    const api = await abrir(page, (r) => { r.hasta('firmas') })
    await expect(titulo(page, 'Tus firmas')).toBeVisible()
    api.datos = { ...api.datos, nombre: 'María Ejemplo Corregida' }
    // Sin saber cómo está el registro, no hay texto que firmar.
    api.sigue.abrir = ['sin red']
    await boton(page, 'Leer y firmar el aviso de privacidad').click()
    await expect(page.getByText('No hay conexión.')).toBeVisible()
    await expect(boton(page, 'Firmar')).toHaveCount(0)
    await boton(page, 'Reintentar').click()
    await page.getByRole('region', { name: /^Texto de/ }).evaluate((r) => { r.scrollTop = r.scrollHeight })
    await boton(page, 'Firmar').click()
    await expect(page.getByText('Nombre completo: María Ejemplo Corregida')).toBeVisible()
    await rubrica(page)
    await boton(page, 'Aceptar y firmar').click()
    await expect(renglon(page, 'Aviso de privacidad')).toContainText('Firmado el')
    expect(api.firmadas).toMatchObject([{ clase: 'aviso_privacidad', nombre: 'María Ejemplo Corregida' }])
    expect(api.de('firma/firmar')).toHaveLength(1)
  })

  test('un `abrir` pedido antes de cambiar el nombre llega tarde: no se muestra ese nombre, sino el que se firma', async ({ page }) => {
    const api = await abrir(page, (r) => { r.hasta('firmas') })
    await expect(titulo(page, 'Tus firmas')).toBeVisible()
    let soltar!: () => void
    const suelta = new Promise<void>((ok) => { soltar = ok })
    let retenidas = 0
    // La respuesta lleva los datos de cuando se pidió.
    await page.route(/\/api\/v1\/registro\/abrir$/, async (r) => {
      if (retenidas++ > 0) return r.fallback()
      const foto = JSON.stringify(api.vista())
      await suelta
      return r.fulfill({ status: 200, contentType: 'application/json', body: foto })
    })
    await boton(page, 'Leer y firmar el aviso de privacidad').click()
    await expect.poll(() => retenidas).toBe(1)
    await boton(page, 'Cerrar').click()
    await expect(titulo(page, 'Tus firmas')).toBeVisible()
    api.datos = { ...api.datos, nombre: 'María Ejemplo Corregida' }
    const leida = page.waitForResponse(/\/firma\/texto$/)
    await boton(page, 'Leer y firmar el aviso de privacidad').click()
    await (await leida).finished()
    await expect(page.getByRole('region', { name: /^Texto de/ })).toHaveCount(0)
    soltar()
    await page.getByRole('region', { name: /^Texto de/ }).evaluate((r) => { r.scrollTop = r.scrollHeight })
    await boton(page, 'Firmar').click()
    await expect(page.getByText('Nombre completo: María Ejemplo Corregida')).toBeVisible()
    await rubrica(page)
    await boton(page, 'Aceptar y firmar').click()
    await expect(renglon(page, 'Aviso de privacidad')).toContainText('Firmado el')
    expect(api.firmadas).toMatchObject([{ clase: 'aviso_privacidad', nombre: 'María Ejemplo Corregida' }])
  })
  test('se pierde la respuesta y cambian el nombre: el que se ve no cambia solo, y se lee y se firma otra vez', async ({ page }) => {
    const api = await abrir(page, (r) => { r.hasta('firmas') })
    await hastaElRecuadro(page, 'el aviso de privacidad')
    await rubrica(page)
    api.sigue['firma/firmar'] = ['sin red']
    api.datos = { ...api.datos, nombre: 'María Ejemplo Corregida' }
    await boton(page, 'Aceptar y firmar').click()
    await expect(page.getByText('No se guardó tu firma. Reintenta: no se guarda dos veces.')).toBeVisible()
    await expect(page.getByText('Nombre completo: María Ejemplo', { exact: true })).toBeVisible()
    await boton(page, 'Aceptar y firmar').click()
    await expect(page.getByText('El documento o tus datos cambiaron. Léelo y fírmalo otra vez.')).toBeVisible()
    expect(api.firmadas).toEqual([])
  })

  // La API anota el nombre de la última lectura que atiende. Una abandonada puede llegar al final: se manda lo que se vio y, si ya no es eso, no se guarda.
  test.describe('una lectura abandonada llega tarde y cambian el nombre', () => {
    /** Retiene la primera petición a esa ruta antes de que la API la atienda. */
    async function retener(page: Page, ruta: RegExp, contestar?: Parameters<Route['fulfill']>[0]) {
      let soltar!: () => void
      const suelta = new Promise<void>((ok) => { soltar = ok })
      let n = 0
      await page.route(ruta, async (r) => {
        if (++n > 1) return r.fallback()
        await suelta
        return contestar ? r.fulfill(contestar) : r.fallback()
      })
      return { soltar, llego: () => expect.poll(() => n).toBeGreaterThan(0) }
    }
    const cambiar = (api: RegistroFalso) => { api.datos = { ...api.datos, nombre: 'María Ejemplo Corregida' } }
    /** Se vio el nombre de antes: no se guarda, y se lee y se firma otra vez con el de ahora. */
    async function noSeGuarda(page: Page, api: RegistroFalso) {
      await expect(page.getByText('Nombre completo: María Ejemplo', { exact: true })).toBeVisible()
      await boton(page, 'Aceptar y firmar').click()
      await expect(page.getByText('El documento o tus datos cambiaron. Léelo y fírmalo otra vez.')).toBeVisible()
      expect(api.firmadas).toEqual([])
      expect(api.de('firma/firmar')[0]!.cuerpo.mostrado).toEqual({ nombre: 'María Ejemplo', unidad: 'UNO-A-102' })
      await page.getByRole('region', { name: /^Texto de/ }).evaluate((r) => { r.scrollTop = r.scrollHeight })
      await boton(page, 'Firmar').click()
      await expect(page.getByText('Nombre completo: María Ejemplo Corregida')).toBeVisible()
      await rubrica(page)
      await boton(page, 'Aceptar y firmar').click()
      await expect(renglon(page, 'Aviso de privacidad')).toContainText('Firmado el')
      expect(api.firmadas).toMatchObject([{ clase: 'aviso_privacidad', nombre: 'María Ejemplo Corregida' }])
    }
    for (const [caso, cancela] of [['al cerrar y reabrir', false], ['con 410, porque otro celular pidió su enlace', true]] as const) {
      test(caso, async ({ page }) => {
        const api = await abrir(page, (r) => { r.hasta('firmas') })
        const vieja = await retener(page, /\/firma\/texto$/)
        await boton(page, 'Leer y firmar el aviso de privacidad').click()
        await vieja.llego()
        await boton(page, 'Cerrar').click()
        await expect(titulo(page, 'Tus firmas')).toBeVisible()
        await hastaElRecuadro(page, 'el aviso de privacidad')
        await rubrica(page)
        cambiar(api)
        if (cancela) api.enlacesFirma.push('del-otro-celular')
        const antes = api.de('firma/texto').length
        vieja.soltar()
        // Con el 410, la abandonada vuelve a leer sola con un enlace nuevo.
        await expect.poll(() => api.de('firma/texto').length).toBe(antes + (cancela ? 2 : 1))
        await noSeGuarda(page, api)
      })
    }
    test('sin respuesta y Reintentar', async ({ page }) => {
      const api = await abrir(page, (r) => { r.hasta('firmas') })
      api.sigue['firma/texto'] = ['sin red']
      await boton(page, 'Leer y firmar el aviso de privacidad').click()
      await boton(page, 'Reintentar').click()
      await page.getByRole('region', { name: /^Texto de/ }).evaluate((r) => { r.scrollTop = r.scrollHeight })
      await boton(page, 'Firmar').click()
      await rubrica(page)
      cambiar(api)
      const [primera, segunda] = api.de('firma/texto')
      expect(segunda!.cuerpo.token).toBe(primera!.cuerpo.token)
      // La primera sí había salido, y la API la atiende hasta ahora.
      api.anotarLectura(String(primera!.cuerpo.token), 'aviso_privacidad')
      await noSeGuarda(page, api)
    })
    test('ya cerrado, un «falta algo» tardío no regresa otra pantalla', async ({ page }) => {
      const api = await abrir(page, (r) => { r.hasta('firmas') })
      await boton(page, 'Atrás').click()
      await boton(page, 'Siguiente').click()
      await expect(titulo(page, 'Tus firmas')).toBeVisible()
      const tarde = await retener(page, /\/registro\/firma$/, { status: 409, contentType: 'application/json', body: JSON.stringify({ codigo: 'REGISTRO_INCOMPLETO', mensaje: 'De la API.' }) })
      await boton(page, 'Leer y firmar el aviso de privacidad').click()
      await tarde.llego()
      await boton(page, 'Cerrar').click()
      await expect(titulo(page, 'Tus firmas')).toBeVisible()
      const antes = api.de('abrir').length
      tarde.soltar()
      await expect.poll(() => api.de('abrir').length).toBe(antes + 1)
      await page.waitForTimeout(400)
      await expect(titulo(page, 'Tus firmas')).toBeVisible()
    })
  })

  // Dos celulares con el mismo enlace.
  test.describe('otro celular firma el aviso', () => {
    const enOtro = (api: RegistroFalso) => { api.enlacesFirma.push('del-otro-celular'); api.firmadas.push({ clase: 'aviso_privacidad', nombre: api.datos.nombre! }) }
    async function alDia(page: Page, api: RegistroFalso) {
      await expect(titulo(page, 'Tus firmas')).toBeVisible()
      await expect(renglon(page, 'Aviso de privacidad')).toContainText('Firmado el')
      await expect(page.locator('#firma-reglamento')).toBeFocused()
      expect(api.firmadas).toHaveLength(1)
      await firmar(page, 'el reglamento')
      await expect(boton(page, 'Terminar')).toBeEnabled()
    }
    test('mientras este está en la lista: al abrirlo, la lista queda al día', async ({ page }) => {
      const api = await abrir(page, (r) => { r.hasta('firmas') })
      await expect(titulo(page, 'Tus firmas')).toBeVisible()
      enOtro(api)
      await boton(page, 'Leer y firmar el aviso de privacidad').click()
      await alDia(page, api)
    })
    for (const [caso, preparar] of [['con el enlace cancelado', () => undefined], ['y la API contesta que ya está firmado', (r: RegistroFalso) => { r.sigue['firma/firmar'] = [{ estado: 409, codigo: 'YA_FIRMADO' }] }]] as const) {
      test(`mientras este está en el recuadro, ${caso}`, async ({ page }) => {
        const api = await abrir(page, (r) => { r.hasta('firmas') })
        await hastaElRecuadro(page, 'el aviso de privacidad')
        await rubrica(page)
        enOtro(api)
        preparar(api)
        await boton(page, 'Aceptar y firmar').click()
        await alDia(page, api)
      })
    }
    test('si sigue pendiente, dice que no se puede leer y Reintentar lo abre', async ({ page }) => {
      const api = await abrir(page, (r) => { r.hasta('firmas'); r.sigue['firma/texto'] = [{ estado: 409, codigo: 'DOCUMENTO_NO_DISPONIBLE' }] })
      await boton(page, 'Leer y firmar el aviso de privacidad').click()
      await expect(page.getByText('Este documento no se puede leer ahora.')).toBeVisible()
      await boton(page, 'Reintentar').click()
      await expect(page.getByRole('region', { name: /^Texto de/ })).toBeVisible()
      expect(api.firmadas).toEqual([])
    })
  })

  // El enlace de firma dura 30 minutos: quien tarda más firma con uno que ya no sirve.
  test.describe('más de 30 minutos en «Leer y firmar»', () => {
    async function tardarse(page: Page) {
      const api = await abrir(page, (r) => { r.hasta('firmas') })
      await hastaElRecuadro(page, 'el aviso de privacidad')
      await rubrica(page)
      // «Atrás» del celular regresa al texto y el dibujo sigue ahí.
      await page.goBack()
      await boton(page, 'Firmar').click()
      await expect(boton(page, 'Aceptar y firmar')).toBeEnabled()
      api.enlacesFirma.push('otro-que-lo-cancelo')
      return api
    }
    const intentos = (api: RegistroFalso) => api.de('firma/firmar').map((p) => p.cuerpo)

    test('nada cambió: conserva la lectura y el dibujo, no la manda sola, y al tocar otra vez se guarda', async ({ page }) => {
      const api = await tardarse(page)
      await boton(page, 'Aceptar y firmar').click()
      await expect(page.getByText('Pasó mucho tiempo y tu firma no se guardó. Toca «Aceptar y firmar» otra vez.')).toBeVisible()
      await expect(boton(page, 'Aceptar y firmar')).toBeEnabled()
      await revisar(page, '34-paso-mucho-tiempo')
      expect(intentos(api)).toHaveLength(1)
      expect(api.firmadas).toEqual([])
      await boton(page, 'Volver a leer').click()
      await expect(boton(page, 'Firmar')).toBeEnabled()
      await boton(page, 'Firmar').click()
      await boton(page, 'Aceptar y firmar').click()
      await expect(renglon(page, 'Aviso de privacidad')).toContainText('Firmado el')
      expect(intentos(api)).toHaveLength(2)
      expect(intentos(api)[0]!.trazo).toEqual(intentos(api)[1]!.trazo)
      expect(api.de('firma')).toHaveLength(2)
    })
    for (const [caso, cambia] of [
      ['cambió la versión', (r: RegistroFalso) => { r.version = '2027-01-15' }],
      ['cambió el nombre', (r: RegistroFalso) => { r.datos = { ...r.datos, nombre: 'María Ejemplo Corregida' } }],
    ] as const) {
      test(`${caso}: se lee y se firma otra vez, sin el dibujo anterior`, async ({ page }) => {
        const api = await tardarse(page)
        cambia(api)
        await boton(page, 'Aceptar y firmar').click()
        await expect(page.getByText('El documento o tus datos cambiaron. Léelo y fírmalo otra vez.')).toBeVisible()
        await expect(boton(page, 'Firmar')).toBeDisabled()
        await revisar(page, '33-cambio')
        await page.getByRole('region', { name: /^Texto de/ }).evaluate((r) => { r.scrollTop = r.scrollHeight })
        await boton(page, 'Firmar').click()
        await expect(boton(page, 'Aceptar y firmar')).toBeDisabled()
        await expect(page.getByText(`Nombre completo: ${api.datos.nombre}`)).toBeVisible()
        await rubrica(page)
        await boton(page, 'Aceptar y firmar').click()
        await expect(renglon(page, 'Aviso de privacidad')).toContainText('Firmado el')
        expect(intentos(api)).toHaveLength(2)
      })
    }
    test('cambió el nombre y se va el internet al comparar: nunca firma con un nombre que no se mostró', async ({ page }) => {
      const api = await tardarse(page)
      api.datos = { ...api.datos, nombre: 'María Ejemplo Corregida' }
      // El enlace nuevo ya leyó el texto; lo que no contesta es el registro.
      api.sigue.abrir = ['sin red']
      await boton(page, 'Aceptar y firmar').click()
      await expect(page.getByText('No sabemos si se guardó tu firma. Reintenta: no se guarda dos veces.')).toBeVisible()
      await boton(page, 'Aceptar y firmar').click()
      await expect(page.getByText('El documento o tus datos cambiaron. Léelo y fírmalo otra vez.')).toBeVisible()
      expect(intentos(api)).toHaveLength(1)
      expect(api.firmadas).toEqual([])
    })
    test('se va el internet al comparar: lo dice y el siguiente toque retoma', async ({ page }) => {
      const api = await tardarse(page)
      api.sigue.firma = ['sin red']
      await boton(page, 'Aceptar y firmar').click()
      await expect(page.getByText('No se guardó tu firma. Reintenta: no se guarda dos veces.')).toBeVisible()
      await boton(page, 'Aceptar y firmar').click()
      await expect(page.getByText(/^Pasó mucho tiempo/)).toBeVisible()
      await boton(page, 'Aceptar y firmar').click()
      await expect(renglon(page, 'Aviso de privacidad')).toContainText('Firmado el')
      expect(api.firmadas).toHaveLength(1)
    })
  })

  test('la firma con la respuesta perdida: pregunta y no firma dos veces', async ({ page }) => {
    const api = await abrir(page, (r) => { r.hasta('firmas'); r.sigue['firma/firmar'] = ['sin red', 'se pierde'] })
    await hastaElRecuadro(page, 'el reglamento')
    await rubrica(page)
    await boton(page, 'Aceptar y firmar').click()
    await expect(page.getByText('No se guardó tu firma. Reintenta: no se guarda dos veces.')).toBeVisible()
    await boton(page, 'Aceptar y firmar').click()
    await expect(renglon(page, 'Reglamento')).toContainText('Firmado el')
    expect(api.firmadas).toHaveLength(1)
  })

  test('regla 4 · una subida que se guardó sin respuesta no se da por fallida', async ({ page }) => {
    const api = await abrir(page, (r) => { r.hasta('documentos') })
    api.sigue.documentos = ['se pierde']
    await boton(page, 'Subir PDF de la INE').click()
    await page.getByLabel('Documento en PDF').setInputFiles(archivo())
    await expect(renglon(page, 'INE')).toContainText('PDF · ')
    await expect(page.getByText(/No se subió|No sabemos/)).toHaveCount(0)
    expect(api.subidas).toHaveLength(1)
  })

  test('sin poder copiar, el enlace se muestra para copiarlo a mano', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write'])
    await abrir(page)
    await page.getByLabel('Nombre completo').fill('María')
    await boton(page, 'Seguir después').click()
    await expect(page.getByText('Lo de este paso se guarda al tocar Siguiente.')).toBeVisible()
    await boton(page, 'Copiar enlace').click()
    await expect(page.getByText('Enlace copiado.')).toBeVisible()
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(`${new URL(page.url()).origin}/registro#${TOKEN}`)
    await page.evaluate(() => { navigator.clipboard.writeText = () => Promise.reject(new Error('no')) })
    await boton(page, 'Copiar enlace').click()
    await expect(page.getByLabel('Mantén presionado tu enlace para copiarlo')).toHaveValue(new RegExp(`/registro#${TOKEN}$`))
  })
})
