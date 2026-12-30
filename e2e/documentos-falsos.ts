import AxeBuilder from '@axe-core/playwright'
import { expect, type Page } from '@playwright/test'
import type { ListaDeDocumentos } from '../src/rutas/documentos/textos'
import { ApiFalsa, CONTRASENA, fichaDeMaria } from './api-falsa'

// Spec 045: la API de documentos y de la firma, simulada. Fotos, textos y firmas inventados. Con CAPTURAS_045=<carpeta>, `revisar` guarda cada pantalla
// con el número de su frame.

export type Lista = ListaDeDocumentos
export type Doc = Lista['documentos'][number]
export type Firma = Lista['firmas'][number]
export type Pendiente = Lista['firmasPendientes'][number]
export const doc = (clase: Doc['clase'], x: Partial<Doc> = {}): Doc => ({ id: `d-${clase}`, clase, descripcion: null, origen: 'fotos', paginas: 2, bytes: 100, subidoEn: '2026-12-05T17:28:00.000Z', subidoPor: { id: 'u1', nombre: 'caja.norte' }, enSuCelular: false, ...x })
export const PDF = Buffer.from('%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[]/Count 0>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF')

export interface Parte { campo: string; nombre: string | null; datos: Buffer }
export function partesDe(cuerpo: Buffer, tipo: string): Parte[] {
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
export function jpeg(b: Buffer) {
  expect(b.subarray(0, 2).toString('hex')).toBe('ffd8')
  for (let i = 2; ; ) {
    const [marca, largo] = [b[i + 1]!, b.readUInt16BE(i + 2)]
    if (marca >= 0xc0 && marca <= 0xc2) return { normal: marca === 0xc0, alto: b.readUInt16BE(i + 5), ancho: b.readUInt16BE(i + 7), exif: b.includes('Exif') }
    i += 2 + largo
  }
}

export class DocumentosFalsos {
  habilitado = true
  /** Spec 050: una API que acepta adicionales (para todos los tipos). */
  adicionales = false
  // --- la firma: las reglas de keyloop-api (`firmas.service.ts`), sin sus textos ---
  /** Apagada, la API no pide firmas: así corre lo de subir documentos. */
  conFirmas = false
  firmas: Firma[] = []
  version = '2026-12-27'
  /** Lo que le falta a la privada. */
  faltanDatos: Pendiente['faltanDatos'] = []
  impresos: Partial<Record<Firma['clase'], NonNullable<Pendiente['impreso']>>> = {}
  firmados: { clase: Firma['clase']; version: string; huella: string; huellaImpreso: string; leidoCompleto: boolean; trazo: { ancho: number; alto: number; lineas: number[][][] } }[] = []
  /** La firma en el celular: el código vivo, y los que ha creado. Los errores que siguen, por ruta. */
  conCelular = false
  codigos: { id: string; token: string; vivo: boolean; abiertoEn: string | null }[] = []
  publicas: { ruta: string; cuerpo: Record<string, unknown>; cabeceras: Record<string, string> }[] = []
  siguePublica: Partial<Record<'abrir' | 'texto' | 'firmar', { estado: number; codigo: string; detalles?: object }>> = {}
  /** Lo que la API dice que se imprime. */
  impreso: { nombre: string; domicilio: string | null } = { nombre: 'María Ejemplo Demo', domicilio: 'Calle Uno, edificio Torre A, int. 101, Demo Norte' }
  /** Cuántos párrafos lleva el texto. */
  largo = 14
  /** El siguiente POST de una firma. */
  sigueFirma: 'pierde' | 'cae' | { estado: number; codigo: string } | null = null
  documentos: Doc[] = []
  subidas: Parte[][] = []
  abiertos = 0
  /** El siguiente envío: se guarda y se pierde la respuesta, o lo rechaza la API. */
  sigue: 'pierde' | { estado: number; codigo: string; detalles?: object } | null = null
  constructor(private api: ApiFalsa) {}
  private lista(id: string): Lista {
    const f = this.api.titulares.get(id)
    if (!this.habilitado || !f) return { habilitado: this.habilitado, acepta: [], requeridos: [], faltan: [], documentos: [], firmas: [], firmasPendientes: [] }
    const requeridos: Lista['requeridos'] = f.tipo !== 'residente' ? [] : ['ine', 'comprobante_domicilio', ...(f.tenencia === 'inquilino' ? ['contrato_arrendamiento' as const] : [])]
    return { habilitado: true, acepta: [...requeridos, ...(this.adicionales ? ['adicional' as const] : [])], requeridos, faltan: requeridos.filter((c) => !this.documentos.some((d) => d.clase === c)), documentos: this.documentos, firmas: this.firmas, firmasPendientes: this.pendientes(f.tipo as string), ...(this.conCelular ? { enlaceFirma: this.enlace() } : {}) }
  }
  private enlace() {
    const c = this.codigos.at(-1)
    return c?.vivo ? { id: c.id, venceEn: new Date(Date.now() + 28 * 60_000).toISOString(), abiertoEn: c.abiertoEn, por: { id: 'u1', nombre: 'caja.norte' } } : null
  }
  /** La página pública: sin sesión, con el código en el cuerpo. */
  private async instalarCelular(page: Page) {
    await page.route(/\/api\/v1\/titulares\/[^/]+\/enlaces-firma$/, (r) => {
      this.codigos.forEach((c) => { c.vivo = false })
      if (r.request().method() === 'DELETE') return r.fulfill({ status: 204 })
      const n = this.codigos.length + 1
      this.codigos.push({ id: `e${n}`, token: `inventado-${n}-`.padEnd(43, 'Ab_9'), vivo: true, abiertoEn: null })
      return r.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify({ id: `e${n}`, token: this.codigos.at(-1)!.token, venceEn: new Date(Date.now() + 30 * 60_000).toISOString(), documentos: this.pendientes('residente').filter((p) => p.faltanDatos.length === 0).map(({ clase, titulo }) => ({ clase, titulo })) }) })
    })
    await page.route(/\/api\/v1\/firma\/(abrir|texto|firmar)$/, async (r) => {
      const ruta = r.request().url().split('/').at(-1) as 'abrir' | 'texto' | 'firmar'
      const cuerpo = r.request().postDataJSON() as Record<string, unknown> & { clase: Firma['clase'] }
      this.publicas.push({ ruta, cuerpo, cabeceras: await r.request().allHeaders() })
      const json = (estado: number, c: unknown) => r.fulfill({ status: estado, contentType: 'application/json', body: JSON.stringify(c) })
      const sigue = this.siguePublica[ruta]
      delete this.siguePublica[ruta]
      if (sigue) return json(sigue.estado, { codigo: sigue.codigo, mensaje: 'De la API.', detalles: sigue.detalles })
      const c = this.codigos.find((x) => x.token === cuerpo.token && x.vivo)
      if (!c) return json(410, { codigo: 'ENLACE_NO_VIGENTE', mensaje: 'Este código ya venció.' })
      if (ruta === 'abrir') c.abiertoEn ??= new Date().toISOString()
      if (ruta === 'texto') return json(200, { clase: cuerpo.clase, titulo: this.titulo(cuerpo.clase, 'residente'), version: this.version, borrador: cuerpo.clase === 'reglamento', texto: this.texto(cuerpo.clase, 'residente'), huella: 'a'.repeat(64) })
      if (ruta === 'firmar') this.firmar(cuerpo.clase, 'residente', 'celular', 3)
      const faltan = this.pendientes('residente')
      if (faltan.length === 0) c.vivo = false
      return json(200, { nombre: 'María E.', privada: 'Demo Norte', venceEn: new Date().toISOString(), documentos: faltan.map(({ clase, titulo, borrador }) => ({ clase, titulo, borrador })) })
    })
  }
  private firmar(clase: Firma['clase'], tipo: string, medio: Firma['medio'], paginas: number | null) {
    this.firmas = [{ id: `f${this.firmas.length + 1}`, documentoId: `df-${clase}`, clase, titulo: this.titulo(clase, tipo), tipoPersona: tipo as Firma['tipoPersona'], version: this.version, firmadoEn: '2026-12-05T17:30:00.000Z', medio, paginas, atendio: { id: 'u1', nombre: 'caja.norte' }, alCorriente: true }, ...this.firmas.filter((f) => !(f.clase === clase && f.version === this.version))]
  }
  private titulo = (clase: Firma['clase'], tipo: string) => (clase === 'aviso_privacidad' ? 'Aviso de privacidad' : tipo === 'proveedor' ? 'Reglamento de proveedores' : tipo === 'escolar' ? 'Reglamento escolar' : 'Reglamento de residentes')
  private pendientes(tipo: string): Pendiente[] {
    if (!this.conFirmas || !['residente', 'proveedor', 'escolar'].includes(tipo)) return []
    return (['aviso_privacidad', 'reglamento'] as const).filter((c) => !this.firmas.some((f) => f.clase === c && f.alCorriente)).map((clase) => ({
      clase, titulo: this.titulo(clase, tipo), version: this.version, borrador: clase === 'reglamento', volverAFirmar: this.firmas.some((f) => f.clase === clase), faltanDatos: clase === 'reglamento' ? this.faltanDatos : [], impreso: this.impresos[clase] ?? null,
    }))
  }
  private texto = (clase: Firma['clase'], tipo: string) => [`# ${this.titulo(clase, tipo)}`, ...(clase === 'reglamento' ? ['> **BORRADOR.** Texto de ejemplo. No es el reglamento.'] : []),
    ...Array.from({ length: this.largo }, (_, i) => (i % 4 === 2 ? `${i + 1}. Primer punto inventado.\n${i + 3}. Segundo punto inventado.` : `## ${i + 1}. Parte de ejemplo\n\nEste es un texto de ejemplo; no trae ninguna regla. Se lee como una página normal, con letra grande, y baja con el dedo.`)), 'Aquí termina el ejemplo.'].join('\n\n')
  private async instalarFirmas(page: Page) {
    await page.route(/\/api\/v1\/titulares\/[^/]+\/firmas(\/.*)?$/, async (r) => {
      const [, id, resto = ''] = /titulares\/([^/]+)\/firmas(?:\/(.*))?$/.exec(r.request().url())!
      const tipo = this.api.titulares.get(id!)!.tipo as string
      const json = (estado: number, cuerpo: unknown) => r.fulfill({ status: estado, contentType: 'application/json', body: JSON.stringify(cuerpo) })
      const firma = (clase: Firma['clase'], medio: Firma['medio'], paginas: number | null) => this.firmar(clase, tipo, medio, paginas)
      if (resto.endsWith('/texto')) {
        const clase = resto.split('/')[0] as Firma['clase']
        return json(200, { clase, titulo: this.titulo(clase, tipo), version: this.version, borrador: clase === 'reglamento', texto: this.texto(clase, tipo), huella: 'a'.repeat(64), impreso: this.impreso, huellaImpreso: 'b'.repeat(64) })
      }
      if (resto === 'impresion') {
        const { clase } = r.request().postDataJSON() as { clase: Firma['clase'] }
        this.impresos[clase] = { id: `i-${clase}`, version: this.version, en: '2026-12-05T17:40:00.000Z', por: { id: 'u1', nombre: 'caja.norte' }, vale: true }
        return r.fulfill({ status: 200, contentType: 'application/pdf', body: PDF })
      }
      if (resto === 'papel') {
        const partes = partesDe(r.request().postDataBuffer()!, r.request().headers()['content-type']!)
        this.subidas.push(partes)
        firma('reglamento', 'papel', partes.filter((p) => p.campo === 'fotos').length || null)
        return json(200, this.lista(id!))
      }
      const cuerpo = r.request().postDataJSON() as (typeof this.firmados)[number]
      this.firmados.push(cuerpo)
      const sigue = this.sigueFirma
      this.sigueFirma = null
      if (sigue === 'cae') return r.abort('failed')
      if (sigue && sigue !== 'pierde') return json(sigue.estado, { codigo: sigue.codigo, mensaje: 'De la API.' })
      firma(cuerpo.clase, 'caja', 3)
      return sigue === 'pierde' ? r.abort('failed') : json(200, this.lista(id!))
    })
  }
  async instalar(page: Page) {
    await this.instalarFirmas(page)
    await this.instalarCelular(page)
    await page.route(/\/api\/v1\/titulares\/[^/]+\/documentos$/, async (r) => {
      const id = /titulares\/([^/]+)\//.exec(r.request().url())![1]!
      const json = (status: number, cuerpo: unknown) => r.fulfill({ status, contentType: 'application/json', body: JSON.stringify(cuerpo) })
      if (r.request().method() === 'GET') return json(200, this.lista(id))
      const partes = partesDe(r.request().postDataBuffer()!, r.request().headers()['content-type']!)
      this.subidas.push(partes)
      const sigue = this.sigue
      this.sigue = null
      if (sigue && sigue !== 'pierde') return json(sigue.estado, { codigo: sigue.codigo, mensaje: 'De la API.', detalles: sigue.detalles })
      const campo = (k: string) => partes.find((p) => p.campo === k)?.datos.toString()
      const clase = campo('clase') as Doc['clase']
      const fotos = partes.filter((p) => p.campo === 'fotos').length
      const nuevo = doc(clase, { id: `n${this.subidas.length}`, origen: fotos ? 'fotos' : 'pdf', paginas: fotos || null, descripcion: clase === 'adicional' ? campo('descripcion') ?? null : null })
      // De los adicionales hay varios: `reemplaza` elige cuál (spec 050).
      this.documentos = [...this.documentos.filter((d) => (clase === 'adicional' ? d.id !== campo('reemplaza') : d.clase !== clase)), nuevo]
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

export async function entrar(page: Page, usuario: string, ruta: string, preparar?: (docs: DocumentosFalsos, api: ApiFalsa) => void) {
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
export const inquilino = (_: DocumentosFalsos, api: ApiFalsa) => { api.titulares.set('maria', { ...fichaDeMaria(), tenencia: 'inquilino' }) }

/** Sin violaciones graves de axe, nada fuera de la pantalla y botones de 44 px a cualquier ancho en lo de documentos. */
export async function revisar(page: Page, nombre: string, donde = 'main') {
  await expect.poll(() => page.evaluate(() => document.getAnimations().filter((x) => x.playState === 'running' && !((x.effect as KeyframeEffect).target as Element).closest('.MuiTouchRipple-root')).length)).toBe(0)
  const r = await new AxeBuilder({ page }).exclude('button[aria-controls="cajon-principal"]').analyze()
  const graves = r.violations.filter((v) => (v.impact === 'serious' || v.impact === 'critical') && !(v.id === 'scrollable-region-focusable' && v.nodes.every((n) => n.target.join() === 'main')))
  expect(graves.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join()).join(' | ')}`), nombre).toEqual([])
  expect(await page.evaluate(() => [document.documentElement, document.querySelector('main') ?? document.body].map((e) => e.scrollWidth - e.clientWidth)), `${nombre}: desborde`).toEqual([0, 0])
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
export const renglon = (page: Page, nombre: string) => page.getByRole('group', { name: nombre, exact: true })
export const SECCION = '[aria-labelledby=sec-documentos]'

/** Una hoja inventada, dibujada en el navegador. PNG con parte transparente: en el JPEG tiene que quedar blanca. */
export async function hoja(page: Page, texto: string, ancho = 3000, alto = 4000) {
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
export const ILEGIBLE = { name: 'foto de Maria.heic', mimeType: 'image/heic', buffer: Buffer.from('esto no es una foto') }
/** Con el dedo se toman de una en una; en computadora se eligen varias. */
export async function tomar(page: Page, hojas: { name: string; mimeType: string; buffer: Buffer }[]) {
  const conDedo = await page.evaluate(() => matchMedia('(pointer: coarse)').matches)
  const lotes = conDedo ? hojas.map((h) => [h]) : [hojas]
  for (const [i, lote] of lotes.entries()) await page.getByLabel(i === 0 ? 'Fotos del documento' : 'Más fotos del documento').setInputFiles(lote)
  await expect(page.getByRole('dialog').getByRole('listitem')).toHaveCount(hojas.length)
  await expect(page.getByText('Preparando…')).toHaveCount(0)
}
export const MEDIDAS = [[1366, 768, false], [1180, 820, true], [360, 740, true]] as const
