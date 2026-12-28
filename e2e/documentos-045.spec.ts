import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import type { components } from '../src/api/tipos'
import { ApiFalsa, CONTRASENA, fichaDeMaria } from './api-falsa'
import { elegirMetodo } from './metodo'

// Spec 045, primera parte (docs/diseno/045): subir documentos. API simulada; las fotos se dibujan aquí y no son de nadie. Con CAPTURAS_045=<carpeta>
// guarda cada pantalla con el número de su frame.

type Lista = components['schemas']['DocumentosTitularDto']
type Doc = Lista['documentos'][number]
const doc = (clase: Doc['clase'], x: Partial<Doc> = {}): Doc => ({ id: `d-${clase}`, clase, origen: 'fotos', paginas: 2, bytes: 100, subidoEn: '2026-12-05T17:28:00.000Z', subidoPor: { id: 'u1', nombre: 'caja.norte' }, ...x })
const PDF = Buffer.from('%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[]/Count 0>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF')

interface Parte { campo: string; nombre: string | null; datos: Buffer }
function partesDe(cuerpo: Buffer, tipo: string): Parte[] {
  const marca = Buffer.from(`--${/boundary=(.+)$/.exec(tipo)![1]}`)
  const partes: Parte[] = []
  for (let i = cuerpo.indexOf(marca); ; ) {
    const j = cuerpo.indexOf(marca, i + marca.length)
    if (j < 0) return partes
    const trozo = cuerpo.subarray(i + marca.length + 2, j - 2)
    const corte = trozo.indexOf('\r\n\r\n')
    const cabeza = trozo.subarray(0, corte).toString('utf8')
    partes.push({ campo: / name="([^"]+)"/.exec(cabeza)![1]!, nombre: /filename="([^"]*)"/.exec(cabeza)?.[1] ?? null, datos: trozo.subarray(corte + 4) })
    i = j
  }
}
/** Lo que dice un JPEG de sí mismo. `normal`: SOF0; el progresivo es SOF2. */
function jpeg(b: Buffer) {
  expect(b.subarray(0, 2).toString('hex')).toBe('ffd8')
  for (let i = 2; ; ) {
    const [marca, largo] = [b[i + 1]!, b.readUInt16BE(i + 2)]
    if (marca >= 0xc0 && marca <= 0xc2) return { normal: marca === 0xc0, alto: b.readUInt16BE(i + 5), ancho: b.readUInt16BE(i + 7), exif: b.includes('Exif') }
    i += 2 + largo
  }
}

class DocumentosFalsos {
  habilitado = true
  documentos: Doc[] = []
  subidas: Parte[][] = []
  abiertos = 0
  /** El siguiente envío: se guarda y se pierde la respuesta, o lo rechaza la API. */
  sigue: 'pierde' | { estado: number; codigo: string; detalles?: object } | null = null
  constructor(private api: ApiFalsa) {}
  private lista(id: string): Lista {
    const f = this.api.titulares.get(id)
    if (!this.habilitado || !f) return { habilitado: this.habilitado, acepta: [], requeridos: [], faltan: [], documentos: [] }
    const requeridos: Doc['clase'][] = f.tipo !== 'residente' ? [] : ['ine', 'comprobante_domicilio', ...(f.tenencia === 'inquilino' ? ['contrato_arrendamiento' as const] : [])]
    return { habilitado: true, acepta: requeridos, requeridos, faltan: requeridos.filter((c) => !this.documentos.some((d) => d.clase === c)), documentos: this.documentos }
  }
  async instalar(page: Page) {
    await page.route(/\/api\/v1\/titulares\/[^/]+\/documentos$/, async (r) => {
      const id = /titulares\/([^/]+)\//.exec(r.request().url())![1]!
      const json = (status: number, cuerpo: unknown) => r.fulfill({ status, contentType: 'application/json', body: JSON.stringify(cuerpo) })
      if (r.request().method() === 'GET') return json(200, this.lista(id))
      const partes = partesDe(r.request().postDataBuffer()!, r.request().headers()['content-type']!)
      this.subidas.push(partes)
      const sigue = this.sigue
      this.sigue = null
      if (sigue && sigue !== 'pierde') return json(sigue.estado, { codigo: sigue.codigo, mensaje: 'De la API.', detalles: sigue.detalles })
      const clase = partes.find((p) => p.campo === 'clase')!.datos.toString() as Doc['clase']
      const fotos = partes.filter((p) => p.campo === 'fotos').length
      this.documentos = [...this.documentos.filter((d) => d.clase !== clase), doc(clase, { id: `n${this.subidas.length}`, origen: fotos ? 'fotos' : 'pdf', paginas: fotos || null })]
      return sigue === 'pierde' ? r.abort('failed') : json(201, this.lista(id))
    })
    await page.route(/\/api\/v1\/documentos\/[^/]+(\/archivo)?$/, (r) => {
      if (r.request().method() === 'GET') { this.abiertos++; return r.fulfill({ status: 200, contentType: 'application/pdf', body: PDF }) }
      const id = r.request().url().split('/').at(-1)
      this.documentos = this.documentos.filter((d) => d.id !== id)
      return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(this.lista('maria')) })
    })
  }
}

async function entrar(page: Page, usuario: string, ruta: string, preparar?: (docs: DocumentosFalsos, api: ApiFalsa) => void) {
  const api = new ApiFalsa()
  api.solicitudesPendientes = 0
  const docs = new DocumentosFalsos(api)
  preparar?.(docs, api)
  await api.instalar(page)
  await docs.instalar(page)
  await page.goto('/entrar')
  await page.getByLabel('Usuario').fill(usuario)
  await page.getByLabel('Contraseña').fill(CONTRASENA)
  await page.getByRole('button', { name: /^Entrar/ }).click()
  if (usuario === 'admin.demo') await page.getByRole('button', { name: 'Entrar a Demo Norte' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Caja' })).toBeVisible()
  await page.goto(ruta)
  return { api, docs }
}
const inquilino = (_: DocumentosFalsos, api: ApiFalsa) => { api.titulares.set('maria', { ...fichaDeMaria(), tenencia: 'inquilino' }) }

/** Sin violaciones graves de axe, nada fuera de la pantalla y botones de 44 px a cualquier ancho en lo de documentos. */
async function revisar(page: Page, nombre: string, donde = 'main') {
  await expect.poll(() => page.evaluate(() => document.getAnimations().filter((x) => x.playState === 'running' && !((x.effect as KeyframeEffect).target as Element).closest('.MuiTouchRipple-root')).length)).toBe(0)
  const r = await new AxeBuilder({ page }).exclude('button[aria-controls="cajon-principal"]').analyze()
  const graves = r.violations.filter((v) => (v.impact === 'serious' || v.impact === 'critical') && !(v.id === 'scrollable-region-focusable' && v.nodes.every((n) => n.target.join() === 'main')))
  expect(graves.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join()).join(' | ')}`), nombre).toEqual([])
  expect(await page.evaluate(() => [document.documentElement, document.querySelector('main')!].map((e) => e.scrollWidth - e.clientWidth)), `${nombre}: desborde`).toEqual([0, 0])
  const chicos = await page.locator(`${donde} button`).evaluateAll((es) => es.filter((e) => e.getClientRects().length > 0 && e.getBoundingClientRect().height < 43.5).map((e) => e.textContent))
  expect(chicos, `${nombre}: táctil`).toEqual([])
  const carpeta = process.env.CAPTURAS_045
  if (!carpeta) return
  const { width, height } = page.viewportSize()!
  const alto = await page.evaluate(() => { const m = document.querySelector('main')!; return document.querySelector('[role=dialog]') ? 0 : m.scrollHeight - m.clientHeight + window.innerHeight })
  await page.setViewportSize({ width, height: Math.max(height, Math.min(alto, 2600)) })
  await page.screenshot({ path: `${carpeta}/${nombre}-${width}.png` })
  await page.setViewportSize({ width, height })
}
const renglon = (page: Page, nombre: string) => page.getByRole('group', { name: nombre, exact: true })
const SECCION = '[aria-labelledby=sec-documentos]'

/** Una hoja inventada, dibujada en el navegador. PNG con parte transparente: en el JPEG tiene que quedar blanca. */
async function hoja(page: Page, texto: string, ancho = 3000, alto = 4000) {
  const url = await page.evaluate(([t, w, h]) => {
    const c = Object.assign(document.createElement('canvas'), { width: w, height: h })
    const x = c.getContext('2d')!
    x.fillStyle = '#7F838A'; x.fillRect(0, 0, w, h * 0.96)
    x.fillStyle = '#fff'; x.fillRect(w * 0.15, h * 0.08, w * 0.7, h * 0.84)
    x.fillStyle = '#555'; x.font = `bold ${w / 22}px sans-serif`; x.fillText(t, w * 0.2, h * 0.16)
    x.fillStyle = '#CFD3DA'; for (let i = 0; i < 9; i++) x.fillRect(w * 0.2, h * (0.22 + i * 0.06), w * (0.6 - (i % 3) * 0.05), h * 0.018)
    return c.toDataURL('image/png')
  }, [texto, ancho, alto] as const)
  return { name: 'INE de Maria Ejemplo.png', mimeType: 'image/png', buffer: Buffer.from(url.split(',')[1]!, 'base64') }
}
const ILEGIBLE = { name: 'foto de Maria.heic', mimeType: 'image/heic', buffer: Buffer.from('esto no es una foto') }
/** Con el dedo se toman de una en una; en computadora se eligen varias. */
async function tomar(page: Page, hojas: { name: string; mimeType: string; buffer: Buffer }[]) {
  const conDedo = await page.evaluate(() => matchMedia('(pointer: coarse)').matches)
  const lotes = conDedo ? hojas.map((h) => [h]) : [hojas]
  for (const [i, lote] of lotes.entries()) await page.getByLabel(i === 0 ? 'Fotos del documento' : 'Más fotos del documento').setInputFiles(lote)
  await expect(page.getByRole('dialog').getByRole('listitem')).toHaveCount(hojas.length)
  await expect(page.getByText('Preparando…')).toHaveCount(0)
}

const MEDIDAS = [[1366, 768, false], [1180, 820, true], [360, 740, true]] as const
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
    await entrar(page, 'caja.norte', '/alta', (_, api) => { api.titulares.set('nuevo', { ...fichaDeMaria(), id: 'nuevo', nombre: 'Rosa Ficticia' }) })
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
