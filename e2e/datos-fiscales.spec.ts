import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { ApiFalsa, CONTRASENA, fichaDeMaria } from './api-falsa'
import { pdfDe, PERSONA, qrDe, RFC, SECRETOS, urlDelSat } from './constancia-falsa'

// Spec 044 (F4): datos de facturación con la API simulada y constancias inventadas. Aquí corre pdf.js y jsQR de verdad.
// Con CAPTURAS_044=<carpeta> guarda las capturas de cada ancho.

const NOMBRE = 'MARÍA EJEMPLO DEMO'
const CORREO = 'facturas@ejemplo.test'
const CATALOGO: ApiFalsa['catalogoFiscal'] = {
  regimenes: [
    { clave: '601', nombre: 'General de Ley Personas Morales', fisica: false, moral: true },
    { clave: '605', nombre: 'Sueldos y salarios', fisica: true, moral: false },
    { clave: '612', nombre: 'Actividades empresariales y profesionales', fisica: true, moral: false },
    { clave: '626', nombre: 'Régimen Simplificado de Confianza', fisica: true, moral: true },
  ],
  usos: [
    { clave: 'G03', nombre: 'Gastos en general', regimenes: ['601', '612', '626'] },
    { clave: 'S01', nombre: 'Sin efectos fiscales', regimenes: ['601', '605', '612', '626'] },
  ],
}
const GUARDADO = { rfc: RFC, razonSocial: NOMBRE, regimenFiscal: '612', codigoPostal: '64000', usoCfdi: 'G03', correo: CORREO }

async function entrar(page: Page, usuario: string, preparar?: (a: ApiFalsa) => void) {
  const api = new ApiFalsa()
  api.catalogoFiscal = CATALOGO
  preparar?.(api)
  await api.instalar(page)
  await page.goto('/entrar')
  await page.getByLabel('Usuario').fill(usuario)
  await page.getByLabel('Contraseña').fill(CONTRASENA)
  await page.keyboard.press('Enter')
  await expect(page.getByRole('heading', { level: 1, name: 'Caja' })).toBeVisible()
  return api
}

/** Todo lo que sale del navegador y todo lo que se escribe en la consola. */
function vigilar(page: Page) {
  const salio: string[] = []
  page.on('request', (r) => salio.push(`${r.method()} ${r.url()} ${r.postDataBuffer()?.toString('latin1') ?? ''}`))
  page.on('console', (m) => salio.push(m.text()))
  return async (salioElRfc: boolean) => {
    const todo = salio.join('\n')
    // Comprueba también que se está mirando: el RFC guardado sí sale.
    expect(todo.includes(RFC)).toBe(salioElRfc)
    for (const secreto of Object.values(SECRETOS)) expect(todo).not.toContain(secreto)
    expect(todo).not.toContain('%PDF')
    expect(todo).not.toMatch(/https?:\/\/[^/\s]*sat\.gob\.mx/)
    // Ni en la página ni en lo que guarda el navegador.
    const guardado = await page.evaluate(() => JSON.stringify([document.documentElement.outerHTML, { ...localStorage }, { ...sessionStorage }, history.state]))
    for (const secreto of Object.values(SECRETOS)) expect(guardado).not.toContain(secreto)
  }
}

async function revisar(page: Page, nombre: string) {
  await page.waitForTimeout(350) // el diálogo termina de aparecer
  const r = await new AxeBuilder({ page }).exclude('button[aria-controls="cajon-principal"]').analyze()
  expect(r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => v.id), nombre).toEqual([])
  // También el diálogo: se desplaza por dentro, y la página no lo nota.
  const desborde = await page.evaluate(() => [document.documentElement, ...Array.from(document.querySelectorAll('.MuiDialogContent-root'))].map((e) => e.scrollWidth - e.clientWidth))
  expect(Math.max(...desborde), `${nombre}: desborde`).toBeLessThanOrEqual(0)
  const carpeta = process.env.CAPTURAS_044
  if (!carpeta) return
  const antes = page.viewportSize()!
  const alto = await page.evaluate(() => Math.max(innerHeight, document.querySelector('[role="dialog"]') ? 0 : (document.querySelector('main')?.scrollHeight ?? 0) + (document.querySelector('header')?.clientHeight ?? 0) + 120))
  await page.setViewportSize({ width: antes.width, height: alto })
  await page.waitForTimeout(200)
  await page.screenshot({ path: `${carpeta}/${nombre}-${antes.width}.png` })
  await page.setViewportSize(antes)
}

const dialogo = (page: Page) => page.getByRole('dialog', { name: 'Datos de facturación' })
const seccion = (page: Page) => page.getByRole('region', { name: 'Facturación' })
const cargarPdf = (page: Page, buffer: Buffer) => page.getByLabel('Constancia en PDF').setInputFiles({ name: 'constancia.pdf', mimeType: 'application/pdf', buffer })
const cargarFoto = (page: Page, buffer: Buffer) => page.getByLabel('Foto del QR').setInputFiles({ name: 'qr.gif', mimeType: 'image/gif', buffer })
async function elegir(page: Page, lista: string, opcion: string) {
  await dialogo(page).getByRole('combobox', { name: lista }).click()
  await page.getByRole('option', { name: opcion }).click()
}
/** La cámara del navegador, de mentira: enseña `imagen`, no da permiso o no existe. Deja en `window.pista` la pista de video. */
const camara = (page: Page, modo: 'bloqueada' | 'no-hay' | { imagen: string }) => page.addInitScript((m) => {
  navigator.mediaDevices.getUserMedia = async (pedido) => {
    if (m === 'bloqueada') throw new DOMException('no', 'NotAllowedError')
    if (m === 'no-hay') throw new DOMException('no', 'NotFoundError')
    const foto = new Image()
    foto.src = (m as { imagen: string }).imagen
    await foto.decode()
    const c = Object.assign(document.createElement('canvas'), { width: 1280, height: 720 })
    const ctx = c.getContext('2d')!
    const pintar = () => { ctx.fillStyle = '#777'; ctx.fillRect(0, 0, 1280, 720); ctx.drawImage(foto, 440, 160, 400, 400) }
    pintar()
    setInterval(pintar, 50)
    const video = c.captureStream(20)
    Object.assign(window, { pista: video.getVideoTracks()[0], pedido })
    return video
  }
}, modo)
const pista = (page: Page) => page.evaluate(() => (window as unknown as { pista: MediaStreamTrack }).pista.readyState)

for (const [ancho, alto] of [[1366, 768], [360, 740]] as const) {
  test.describe(`a ${ancho}`, () => {
    test.use({ viewport: { width: ancho, height: alto } })

    test('ficha con el PDF: llena lo que trae, se revisa, se guarda y nada más sale del navegador', async ({ page }) => {
      const api = await entrar(page, 'caja.norte')
      const nadaDeMas = vigilar(page)
      await page.goto('/titular/maria')
      await expect(seccion(page)).toContainText('Sin datos de facturación.')
      await revisar(page, '01-ficha-sin-datos')
      await seccion(page).getByRole('button', { name: 'Agregar' }).click()
      await expect(dialogo(page)).toContainText('¿Cómo los quieres llenar?')
      await revisar(page, '02-elegir')
      await cargarPdf(page, pdfDe(PERSONA))
      await expect(dialogo(page).getByRole('note')).toHaveText('Revisa que todo sea igual a la constancia. Faltan el uso de CFDI y el correo. El archivo no se guarda.')
      await expect(dialogo(page).getByLabel('RFC')).toHaveValue(RFC)
      await expect(dialogo(page).getByLabel('Nombre o razón social')).toHaveValue(NOMBRE)
      await expect(dialogo(page).getByLabel('Código postal')).toHaveValue('64000')
      await expect(dialogo(page).getByRole('combobox', { name: 'Régimen fiscal' })).toHaveText('612 · Actividades empresariales y profesionales')
      // El foco va a lo primero que falta.
      await expect(dialogo(page).getByRole('combobox', { name: 'Uso de CFDI' })).toBeFocused()
      await revisar(page, '03-revisar-pdf')
      expect(api.fiscalesGuardados).toEqual([])
      await elegir(page, 'Uso de CFDI', 'G03 · Gastos en general')
      await dialogo(page).getByLabel('Correo para la factura').fill(CORREO)
      await dialogo(page).getByLabel('Correo para la factura').press('Enter')
      await expect(dialogo(page)).toHaveCount(0)
      expect(api.fiscalesGuardados).toEqual([GUARDADO])
      await expect(seccion(page)).toContainText('612 · Actividades empresariales y profesionales')
      // El cajero agrega pero no edita; el foco no se pierde.
      await expect(seccion(page).getByRole('button')).toHaveCount(0)
      await expect(page.getByRole('heading', { name: 'Facturación' })).toBeFocused()
      await nadaDeMas(true)
    })

    test('ficha con la cámara: lee el QR sola, se apaga y llena solo el RFC', async ({ page }) => {
      await camara(page, { imagen: qrDe(urlDelSat()).url })
      const api = await entrar(page, 'caja.norte')
      const nadaDeMas = vigilar(page)
      await page.goto('/titular/maria')
      await seccion(page).getByRole('button', { name: 'Agregar' }).click()
      await dialogo(page).getByRole('button', { name: /^Escanear el QR/ }).click()
      await expect(dialogo(page).getByRole('note')).toHaveText('El QR solo trae el RFC. Escribe lo demás viendo la constancia.')
      expect(await pista(page)).toBe('ended')
      expect(await page.evaluate(() => JSON.stringify((window as unknown as { pedido: unknown }).pedido))).toContain('environment')
      await expect(dialogo(page).getByLabel('RFC')).toHaveValue(RFC)
      await expect(dialogo(page).getByLabel('Código postal')).toBeFocused()
      await revisar(page, '05-revisar-qr')
      expect(api.fiscalesGuardados).toEqual([])
      await nadaDeMas(false)
    })

    test('escribir a mano: errores junto a cada campo, el uso que no va con el régimen y el rechazo de la API', async ({ page }) => {
      const api = await entrar(page, 'caja.norte')
      await page.goto('/titular/maria')
      await seccion(page).getByRole('button', { name: 'Agregar' }).click()
      await dialogo(page).getByRole('button', { name: /^Escribir los datos/ }).click()
      await expect(dialogo(page).getByLabel('RFC')).toBeFocused()
      await page.keyboard.type('eema80010')
      await expect(dialogo(page).getByLabel('RFC')).toHaveValue('EEMA80010')
      await dialogo(page).getByLabel('Código postal').fill('640')
      await dialogo(page).getByLabel('Nombre o razón social').fill(NOMBRE)
      await elegir(page, 'Régimen fiscal', '605 · Sueldos y salarios')
      await elegir(page, 'Uso de CFDI', 'G03 · Gastos en general')
      await dialogo(page).getByRole('button', { name: 'Guardar datos' }).click()
      await expect(dialogo(page).getByRole('alert')).toHaveText([
        'El RFC lleva 13 letras y números, o 12 si es empresa.', 'Escribe los 5 números.', 'No va con el régimen 605. Elige S01 · Sin efectos fiscales.', 'Falta el correo para la factura.',
      ])
      await expect(dialogo(page).getByLabel('RFC')).toBeFocused()
      await revisar(page, '06-errores')
      expect(api.fiscalesGuardados).toEqual([])

      await dialogo(page).getByLabel('RFC').fill(RFC)
      await dialogo(page).getByLabel('Código postal').fill('64000')
      await elegir(page, 'Régimen fiscal', '612')
      await dialogo(page).getByLabel('Correo para la factura').fill(CORREO)
      api.fallaFiscal = { estado: 400, cuerpo: { codigo: 'VALIDACION', mensaje: 'Hay datos inválidos en la solicitud.', campos: [{ campo: 'razonSocial', codigo: 'invalido', mensaje: 'El nombre no es válido.' }] } }
      await dialogo(page).getByRole('button', { name: 'Guardar datos' }).click()
      await expect(dialogo(page).getByRole('alert')).toHaveText('El nombre no es válido.')
      await expect(dialogo(page).getByLabel('Nombre o razón social')).toBeFocused()
      api.fallaFiscal = null
      await dialogo(page).getByRole('button', { name: 'Guardar datos' }).click()
      await expect(dialogo(page)).toHaveCount(0)
      expect(api.fiscalesGuardados.at(-1)).toEqual(GUARDADO)
    })

    test('SCRUM-85 · otra persona los cambió: se dice en su campo, no se pierde lo escrito y volver a guardar los usa', async ({ page }) => {
      const api = await entrar(page, 'super.norte', (a) => { a.titulares.set('maria', { ...fichaDeMaria(), datosFiscales: [{ id: 'df1', ...GUARDADO }] }) })
      await page.goto('/titular/maria')
      await seccion(page).getByRole('button', { name: 'Editar' }).click()
      await dialogo(page).getByLabel('Código postal').fill('64010')
      api.fallaFiscal = { estado: 409, cuerpo: { codigo: 'TITULAR_CAMBIO', mensaje: 'Otra persona cambió los datos de facturación.', detalles: { campos: ['correo'], vigentes: { id: 'df2', ...GUARDADO, correo: 'otro@ejemplo.test' } } } }
      await dialogo(page).getByRole('button', { name: 'Guardar datos' }).click()
      await expect(dialogo(page).getByRole('alert')).toHaveText('Otra persona lo cambió. Ahora dice: otro@ejemplo.test. Revísalo y vuelve a guardar.')
      await expect(dialogo(page).getByLabel('Correo para la factura')).toBeFocused()
      await expect(dialogo(page).getByLabel('Código postal')).toHaveValue('64010')
      await revisar(page, '85-otra-persona')
      api.fallaFiscal = null
      await dialogo(page).getByRole('button', { name: 'Guardar datos' }).click()
      await expect(dialogo(page)).toHaveCount(0)
      expect(api.fiscalesVistos).toEqual([GUARDADO, { ...GUARDADO, correo: 'otro@ejemplo.test' }])
    })

    test('lo que no se puede leer: PDF, foto, QR ajeno y cámara bloqueada; siempre se puede probar otra cosa', async ({ page }) => {
      await camara(page, 'bloqueada')
      await entrar(page, 'caja.norte')
      await page.goto('/titular/maria')
      await seccion(page).getByRole('button', { name: 'Agregar' }).click()
      const aviso = dialogo(page).getByRole('alert')
      const opcionPdf = dialogo(page).getByRole('button', { name: /^Cargar la constancia/ })
      for (const malo of [pdfDe([[]]), Buffer.from('esto no es un PDF'), pdfDe([[[60, 700, 'Recibo de luz'], [60, 680, `RFC: ${RFC}`]]])]) {
        await cargarPdf(page, malo)
        await expect(aviso).toHaveText('No se pudo leer la constanciaUsa el PDF que da el SAT, no una foto ni un escaneo. O prueba con el QR.')
        await expect(opcionPdf).toBeFocused()
      }
      await revisar(page, '07-pdf-no-se-lee')
      await cargarFoto(page, qrDe('https://ejemplo.test/?D3=1_EEMA800101AB1').imagen)
      await expect(aviso).toHaveText('Ese QR no es de una constanciaUsa el que viene en la constancia del SAT.')
      await cargarFoto(page, Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7', 'base64'))
      await expect(aviso).toHaveText('No se encontró el QRToma la foto de cerca y con buena luz.')
      await dialogo(page).getByRole('button', { name: /^Escanear el QR/ }).click()
      await expect(aviso).toHaveText('La cámara está bloqueadaDale permiso en el navegador, o toma una foto del QR y cárgala.')
      await revisar(page, '08-camara-bloqueada')
      await cargarFoto(page, qrDe(urlDelSat()).imagen)
      await expect(dialogo(page).getByLabel('RFC')).toHaveValue(RFC)
    })

    test('alta: se agregan, se ven en el Resumen y viajan con el titular; Esc y Enter del diálogo no tocan el alta', async ({ page }) => {
      const api = await entrar(page, 'caja.norte')
      await page.goto('/alta')
      await page.getByLabel('Nombre', { exact: true }).fill('María Ejemplo')
      await page.getByLabel('Teléfono (WhatsApp)').fill('5555550100')
      await expect(page.getByText('Datos de facturación (opcional)')).toBeVisible()
      await revisar(page, '09-alta-agregar')
      await page.getByRole('button', { name: 'Agregar datos de facturación' }).click()
      await page.keyboard.press('Escape')
      await expect(dialogo(page)).toHaveCount(0)
      await expect(page.getByLabel('Nombre', { exact: true })).toHaveValue('María Ejemplo')
      await page.getByRole('button', { name: 'Agregar datos de facturación' }).click()
      await cargarPdf(page, pdfDe(PERSONA))
      await elegir(page, 'Uso de CFDI', 'G03 · Gastos en general')
      await dialogo(page).getByLabel('Correo para la factura').fill(CORREO)
      await dialogo(page).getByLabel('Correo para la factura').press('Enter')
      await expect(dialogo(page)).toHaveCount(0)
      // Guardar en el diálogo no es «Siguiente» en el alta.
      await expect(page.getByRole('status').filter({ hasText: 'Paso 1 de 4' })).toBeVisible()
      await expect(page.getByRole('alert')).toHaveCount(0)
      const caja = page.getByRole('group', { name: 'Datos de facturación' })
      await expect(caja).toContainText(`${RFC} · ${NOMBRE}`)
      await expect(caja.getByRole('button', { name: 'Editar datos de facturación' })).toBeFocused()
      await revisar(page, '10-alta-agregados')
      await page.getByRole('combobox', { name: 'Tipo de residente' }).click()
      await page.getByRole('option', { name: 'Propietario' }).click()
      await page.getByLabel('Unidad (obligatoria)').fill('uno')
      await page.getByRole('option', { name: /UNO-A-102/ }).click()
      const siguiente = page.getByRole('button', { name: /^Siguiente/ })
      for (const paso of [2, 3, 4]) {
        await siguiente.click()
        await expect(page.getByRole('status').filter({ hasText: `Paso ${paso} de 4` })).toBeVisible()
      }
      await expect(page.locator('dl')).toContainText(`Datos de facturación${RFC}`)
      await page.getByRole('button', { name: /^Guardar/ }).click()
      await expect(page).toHaveURL(/\/titular\/nuevo-1$/)
      expect(api.altas).toEqual([{ tipo: 'residente', nombre: 'María Ejemplo', celular: '5555550100', tenencia: 'propietario', unidadId: 'u102', datosFiscales: GUARDADO }])
      await expect(seccion(page)).toContainText(RFC)
    })
  })
}

test('escanear: la cámara se ve, y al cancelar se apaga', async ({ page }) => {
  await camara(page, { imagen: qrDe('x').url.replace(/base64,.*/, 'base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7') })
  await entrar(page, 'caja.norte')
  await page.goto('/titular/maria')
  await seccion(page).getByRole('button', { name: 'Agregar' }).click()
  await page.getByRole('button', { name: /^Escanear el QR/ }).click()
  const escaner = page.getByRole('dialog', { name: 'Escanear el QR' })
  await expect(escaner).toContainText('Apunta al QR de la constancia. Se lee solo.')
  await expect.poll(() => escaner.locator('video').evaluate((v: HTMLVideoElement) => v.videoWidth)).toBeGreaterThan(0)
  await expect(escaner.getByRole('button', { name: 'Usar una foto' })).toBeFocused()
  await revisar(page, '04-escanear')
  await page.setViewportSize({ width: 360, height: 740 })
  await revisar(page, '04-escanear')
  expect(await pista(page)).toBe('live')
  await escaner.getByRole('button', { name: 'Cancelar' }).click()
  await expect(escaner).toHaveCount(0)
  expect(await pista(page)).toBe('ended')
})

test('si el navegador no deja cargar el lector de PDF, se dice y se puede seguir de otra forma', async ({ page }) => {
  await entrar(page, 'caja.norte')
  await page.route(/pdf\.worker/, (r) => r.abort())
  await page.goto('/titular/maria')
  await seccion(page).getByRole('button', { name: 'Agregar' }).click()
  await cargarPdf(page, pdfDe(PERSONA))
  await expect(dialogo(page).getByRole('alert')).toHaveText('No se pudo abrir el lectorRevisa la conexión y reintenta, o escribe los datos.')
  await expect(dialogo(page).getByText('Leyendo la constancia…')).toHaveCount(0)
  await dialogo(page).getByRole('button', { name: /^Escribir los datos/ }).click()
  await expect(dialogo(page).getByLabel('RFC')).toBeFocused()
})

test('sin cámara en el equipo se ofrece la foto', async ({ page }) => {
  await camara(page, 'no-hay')
  await entrar(page, 'caja.norte')
  await page.goto('/titular/maria')
  await seccion(page).getByRole('button', { name: 'Agregar' }).click()
  await page.getByRole('button', { name: /^Escanear el QR/ }).click()
  await expect(page.getByRole('dialog', { name: 'Escanear el QR' })).toContainText('No hay una cámara disponible en este equipo.')
  await cargarFoto(page, qrDe(urlDelSat()).imagen)
  await expect(dialogo(page).getByLabel('RFC')).toHaveValue(RFC)
})

test('supervisor: ve los datos y los edita; lo que la API vieja no mandaba sale como «Falta dato»', async ({ page }) => {
  const api = await entrar(page, 'super.norte', (a) => { a.titulares.set('maria', { ...fichaDeMaria(), datosFiscales: [{ id: 'df1', ...GUARDADO, correo: null }] }) })
  await page.goto('/titular/maria')
  await expect(seccion(page)).toContainText('CorreoFalta dato')
  await seccion(page).getByRole('button', { name: 'Editar datos de facturación' }).click()
  await expect(dialogo(page).getByLabel('RFC')).toHaveValue(RFC)
  await expect(dialogo(page).getByLabel('Correo para la factura')).toBeFocused()
  await page.keyboard.type(CORREO)
  await dialogo(page).getByRole('button', { name: 'Guardar datos' }).click()
  await expect(dialogo(page)).toHaveCount(0)
  expect(api.fiscalesGuardados).toEqual([GUARDADO])
  await expect(seccion(page).getByRole('button', { name: 'Editar datos de facturación' })).toBeFocused()
  await revisar(page, '11-ficha-con-datos')
  await page.setViewportSize({ width: 360, height: 740 })
  await revisar(page, '11-ficha-con-datos')
})

test('apagada mientras el catálogo no responda, o si responde otra cosa: ni en la ficha ni en el alta, y lo guardado se sigue viendo', async ({ page }) => {
  const api = await entrar(page, 'super.norte', (a) => {
    a.catalogoFiscal = null
    a.titulares.set('maria', { ...fichaDeMaria(), datosFiscales: [{ id: 'df1', rfc: RFC, razonSocial: NOMBRE }] })
  })
  for (const catalogo of [null, { regimenes: [], usos: [] }, { otro: 1 }]) {
    api.catalogoFiscal = catalogo as never
    await page.goto('/titular/maria')
    await expect(page.getByRole('region', { name: 'Datos fiscales' })).toContainText(RFC)
    await expect(seccion(page)).toHaveCount(0)
    await page.goto('/alta')
    await expect(page.getByLabel('Unidad (obligatoria)')).toBeVisible()
    await page.waitForLoadState('networkidle')
    await expect(page.getByText(/facturación/)).toHaveCount(0)
  }
})

test('escolar, visita y personal especial no la llevan; al cambiar de tipo en el alta se descarta', async ({ page }) => {
  await entrar(page, 'super.norte')
  await page.goto('/alta')
  await page.getByRole('button', { name: 'Agregar datos de facturación' }).click()
  await dialogo(page).getByRole('button', { name: /^Escribir los datos/ }).click()
  await dialogo(page).getByLabel('RFC').fill(RFC)
  await dialogo(page).getByLabel('Código postal').fill('64000')
  await dialogo(page).getByLabel('Nombre o razón social').fill(NOMBRE)
  await elegir(page, 'Régimen fiscal', '612')
  await elegir(page, 'Uso de CFDI', 'S01')
  await dialogo(page).getByLabel('Correo para la factura').fill(CORREO)
  await dialogo(page).getByRole('button', { name: 'Guardar datos' }).click()
  await expect(page.getByRole('group', { name: 'Datos de facturación' })).toBeVisible()
  for (const tipo of ['Escolar', 'Visita programada', 'Personal especial']) {
    await page.getByRole('button', { name: tipo, exact: true }).click()
    await expect(page.getByText(/facturación/)).toHaveCount(0)
  }
  await page.getByRole('button', { name: 'Proveedor', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Agregar datos de facturación' })).toBeVisible()
})
