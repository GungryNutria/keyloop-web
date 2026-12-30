import type { Page } from '@playwright/test'
import type { components } from '../src/api/tipos'
import { partesDe } from './documentos-falsos'

// Spec 050 (F1): la ancla del alta (`/altas-en-espera/:altaId`) con las reglas de keyloop-api, simulada. Sin instalarla, `ApiFalsa` responde 404 y
// el alta sigue como antes de la spec (sin el paso «Documentos»). Archivos inventados.

type Lista = components['schemas']['DocumentosAltaDto']
type Doc = Lista['documentos'][number]
type Requerido = Lista['requeridos'][number]
interface Ancla { tipo: string; tenencia: string | null; documentos: Doc[]; vencida: boolean }

export class AnclasFalsas {
  anclas = new Map<string, Ancla>()
  puts: { altaId: string; cuerpo: Record<string, unknown> }[] = []
  gets: string[] = []
  subidas: { altaId: string; campos: Record<string, string>; archivos: { campo: string; nombre: string | null }[] }[] = []
  /** Lo que llevó `documentosAlta` en cada `POST /tickets` y `POST /titulares`. */
  altas: (string | null)[] = []
  /** Sin almacén en la privada (D1). */
  apagada = false
  /** La siguiente subida la rechaza la API. */
  sigueSubida: { estado: number; codigo: string } | null = null
  /** Cuánto tarda cada subida en responder. */
  demora = 0
  /** La ancla ya se ligó a este titular (p. ej. se fue la red al confirmar): el alta responde 409 `ALTA_YA_REGISTRADA`. */
  yaRegistrada: string | null = null
  private n = 0

  private requeridos = (a: Ancla): Requerido[] => (a.tipo !== 'residente' ? [] : ['ine', 'comprobante_domicilio', ...(a.tenencia === 'inquilino' ? ['contrato_arrendamiento' as const] : [])])
  lista(altaId: string): Lista {
    const a = this.anclas.get(altaId)!
    const r = this.requeridos(a)
    const documentos = a.vencida ? [] : a.documentos
    return {
      habilitado: true, venceEn: '2026-12-30T17:00:00.000Z', vencida: a.vencida, vencidos: a.vencida ? [...new Set(a.documentos.map((d) => d.clase))] : [], acepta: [...r, 'adicional'], requeridos: r,
      faltan: r.filter((c) => !documentos.some((d) => d.clase === c)), documentos, firmas: [], firmasPendientes: [], enlaceFirma: null,
    }
  }
  /** La única ancla de la prueba (la última que se preparó). */
  get ultima(): string { return this.puts.at(-1)!.altaId }

  async instalar(page: Page) {
    const json = (estado: number, cuerpo: unknown) => ({ status: estado, contentType: 'application/json', body: JSON.stringify(cuerpo) })
    await page.route(/\/api\/v1\/altas-en-espera\/[^/]+(\/documentos(\/[^/]+)?)?$/, async (r) => {
      const req = r.request()
      const [, altaId, sub, documentoId] = /altas-en-espera\/([^/]+)(\/documentos)?(?:\/([^/]+))?$/.exec(new URL(req.url()).pathname)!
      if (this.apagada) return r.fulfill(json(409, { codigo: 'DOCUMENTOS_APAGADOS', mensaje: 'La privada no guarda documentos.' }))
      const a = this.anclas.get(altaId!)
      if (req.method() === 'PUT') {
        const cuerpo = req.postDataJSON() as Record<string, unknown>
        this.puts.push({ altaId: altaId!, cuerpo })
        if (a?.vencida) return r.fulfill(json(410, { codigo: 'ALTA_VENCIDA', mensaje: 'Esta alta venció.' }))
        this.anclas.set(altaId!, { documentos: a?.documentos ?? [], vencida: false, tipo: cuerpo.tipo as string, tenencia: (cuerpo.tenencia as string | null) ?? null })
        return r.fulfill(json(200, this.lista(altaId!)))
      }
      if (!a) return r.fulfill(json(404, { codigo: 'NO_ENCONTRADO', mensaje: 'No se encontró.' }))
      if (req.method() === 'GET' && !sub) { this.gets.push(altaId!); return r.fulfill(json(200, this.lista(altaId!))) }
      if (req.method() === 'DELETE' && documentoId) { a.documentos = a.documentos.filter((d) => d.id !== documentoId); return r.fulfill(json(200, this.lista(altaId!))) }
      if (req.method() === 'POST' && sub) {
        const partes = partesDe(req.postDataBuffer()!, (await req.allHeaders())['content-type']!)
        const campos = Object.fromEntries(partes.filter((p) => p.nombre === null).map((p) => [p.campo, p.datos.toString('utf8')]))
        this.subidas.push({ altaId: altaId!, campos, archivos: partes.filter((p) => p.nombre !== null).map((p) => ({ campo: p.campo, nombre: p.nombre })) })
        if (this.demora) await new Promise((listo) => setTimeout(listo, this.demora))
        const s = this.sigueSubida
        this.sigueSubida = null
        if (s) return r.fulfill(json(s.estado, { codigo: s.codigo, mensaje: 'De la API.' }))
        if (a.vencida) return r.fulfill(json(410, { codigo: 'ALTA_VENCIDA', mensaje: 'Esta alta venció.' }))
        const fotos = partes.filter((p) => p.campo === 'fotos').length
        const nuevo: Doc = { id: `00000000-0000-4000-8000-${String(++this.n).padStart(12, '0')}`, clase: campos.clase as Doc['clase'], descripcion: campos.descripcion ?? null, origen: fotos ? 'fotos' : 'pdf',
          paginas: fotos || null, bytes: 100, subidoEn: '2026-12-29T17:28:00.000Z', subidoPor: { id: 'u1', nombre: 'caja.norte' }, enSuCelular: false }
        a.documentos = [...a.documentos.filter((d) => d.id !== campos.reemplaza && (nuevo.clase === 'adicional' || d.clase !== nuevo.clase)), nuevo]
        return r.fulfill(json(201, this.lista(altaId!)))
      }
      return r.fulfill(json(404, { codigo: 'NO_ENCONTRADO', mensaje: 'No se encontró.' }))
    })
    // Como keyloop-api: con `documentosAlta`, a un residente sin lo que se le pide no se le da de alta (422) y no se guarda nada.
    await page.route(/\/api\/v1\/(tickets|titulares)$/, async (r) => {
      if (r.request().method() !== 'POST') return r.fallback()
      const cuerpo = r.request().postDataJSON() as { alta?: { titular?: Record<string, unknown> } } & Record<string, unknown>
      const titular = r.request().url().endsWith('/tickets') ? cuerpo.alta?.titular : cuerpo
      if (!titular) return r.fallback()
      const altaId = (titular.documentosAlta as string | undefined) ?? null
      this.altas.push(altaId)
      if (altaId && this.yaRegistrada) return r.fulfill(json(409, { codigo: 'ALTA_YA_REGISTRADA', mensaje: 'Esta alta ya se guardó.', detalles: { titularId: this.yaRegistrada } }))
      const a = altaId ? this.anclas.get(altaId) : undefined
      if (a && titular.tipo === 'residente') {
        const l = this.lista(altaId!)
        if (l.faltan.length) return r.fulfill(json(422, { codigo: 'DOCUMENTOS_REQUERIDOS', mensaje: 'Faltan documentos del titular.', detalles: { faltan: l.faltan, requeridos: l.requeridos, vencidos: l.vencidos } }))
      }
      return r.fallback()
    })
  }
}
