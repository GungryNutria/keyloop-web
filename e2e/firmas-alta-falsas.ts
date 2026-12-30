import type { Page } from '@playwright/test'
import { AnclasFalsas } from './altas-en-espera-falsas'
import { partesDe, PDF, type Firma, type Pendiente } from './documentos-falsos'

// Spec 050 (F2): las firmas de un alta en espera con las reglas de keyloop-api (`firmas/pendientes.ts`), simuladas. Una firma o una hoja impresa solo
// cuenta con el nombre, la unidad y el tipo con que se hizo. Sin esta clase, `AnclasFalsas` es la API de antes: no pide firmas. Todo inventado.

type Clase = Firma['clase']
interface Datos { tipo: string; nombre: string | null; unidadId: string | null }
interface Hecha { clase: Clase; datos: Datos; medio: Firma['medio']; id: string; paginas: number | null; reemplazada?: boolean }
interface Impresa { clase: Clase; datos: Datos; id: string }
const REGLAMENTO: Record<string, string> = { residente: 'Reglamento de residentes', proveedor: 'Reglamento de proveedores', escolar: 'Reglamento escolar' }
const VERSION = '2026-12-27'
const POR = { id: 'u1', nombre: 'caja.norte' }
const EN = '2026-12-29T17:34:00.000Z'
const CLASES: Clase[] = ['aviso_privacidad', 'reglamento']

export class AnclasConFirmas extends AnclasFalsas {
  hechas = new Map<string, Hecha[]>()
  impresas = new Map<string, Impresa[]>()
  /** `FIRMAS_ALTA_EXIGIR`: apagada, la API no rechaza el alta sin firmas. */
  exige = true
  codigos: { altaId: string; id: string; token: string; vivo: boolean; abiertoEn: string | null; venceEn: string }[] = []
  /** Los cuerpos de las firmas en pantalla. */
  firmados: { altaId: string; cuerpo: { clase: Clase; version: string; leidoCompleto: boolean; huellaImpreso: string } }[] = []
  papeles: Record<string, string>[] = []
  /** La siguiente firma: se guarda y se pierde la respuesta, no llega, o la API la rechaza. */
  sigueFirma: 'pierde' | 'cae' | { estado: number; codigo: string } | null = null
  /** Con lo que se dio de alta, y lo que la ancla sabía. */
  comparados: { alta: Datos; ancla: Datos }[] = []
  private k = 0

  private datosDe(altaId: string): Datos {
    const c = this.puts.findLast((p) => p.altaId === altaId)!.cuerpo
    return { tipo: c.tipo as string, nombre: ((c.nombre as string | null) ?? '').trim() || null, unidadId: (c.unidadId as string | null) ?? null }
  }
  private static mismos = (a: Datos, b: Datos) => a.nombre === b.nombre && a.unidadId === b.unidadId
  private static delTipo = (x: { clase: Clase; datos: Datos }, clase: Clase, d: Datos) => x.clase === clase && (clase === 'aviso_privacidad' || x.datos.tipo === d.tipo)
  private titulo = (clase: Clase, tipo: string) => (clase === 'reglamento' ? REGLAMENTO[tipo]! : 'Aviso de privacidad')
  pendientes(altaId: string | null, d: Datos): Pendiente[] {
    if (!(d.tipo in REGLAMENTO)) return []
    const viva = altaId && this.anclas.get(altaId) && !this.anclas.get(altaId)!.vencida
    return CLASES.flatMap((clase): Pendiente[] => {
      const suyas = viva ? (this.hechas.get(altaId) ?? []).filter((h) => !h.reemplazada && AnclasConFirmas.delTipo(h, clase, d)) : []
      if (suyas.some((h) => AnclasConFirmas.mismos(h.datos, d))) return []
      const i = viva ? (this.impresas.get(altaId) ?? []).findLast((x) => AnclasConFirmas.delTipo(x, clase, d)) : undefined
      return [{ clase, titulo: this.titulo(clase, d.tipo), version: VERSION, borrador: false, volverAFirmar: suyas.length > 0, motivo: suyas.length > 0 ? 'DATOS_CAMBIARON' : 'SIN_FIRMAR', faltanDatos: [],
        impreso: i ? { id: i.id, version: VERSION, en: '2026-12-29T17:33:00.000Z', por: POR, vale: AnclasConFirmas.mismos(i.datos, d) } : null }]
    })
  }
  override lista(altaId: string) {
    const d = this.datosDe(altaId)
    const vencida = this.anclas.get(altaId)!.vencida
    const firmas = vencida || !(d.tipo in REGLAMENTO) ? [] : (this.hechas.get(altaId) ?? []).filter((h) => !h.reemplazada && AnclasConFirmas.delTipo(h, h.clase, d) && AnclasConFirmas.mismos(h.datos, d))
    const c = this.codigos.findLast((x) => x.altaId === altaId && x.vivo)
    return {
      ...super.lista(altaId), firmasPendientes: this.pendientes(altaId, d) as ReturnType<AnclasFalsas['lista']>['firmasPendientes'],
      firmas: firmas.map((h): Firma => ({ id: h.id, documentoId: `d${h.id}`, clase: h.clase, titulo: this.titulo(h.clase, d.tipo), tipoPersona: d.tipo as Firma['tipoPersona'], version: VERSION, firmadoEn: EN, medio: h.medio, paginas: h.paginas, atendio: POR, alCorriente: true })),
      enlaceFirma: c ? { id: c.id, venceEn: c.venceEn, abiertoEn: c.abiertoEn, por: POR } : null,
    }
  }
  firmar(altaId: string, clase: Clase, medio: Firma['medio'] = 'caja', paginas: number | null = 3) {
    this.hechas.set(altaId, [...(this.hechas.get(altaId) ?? []), { clase, medio, paginas, id: `f${++this.k}`, datos: this.datosDe(altaId) }])
    // Con todo firmado, el código ya se usó.
    if (this.pendientes(altaId, this.datosDe(altaId)).length === 0) this.codigos.forEach((c) => { if (c.altaId === altaId) c.vivo = false })
  }

  override async instalar(page: Page) {
    await super.instalar(page)
    const json = (estado: number, cuerpo: unknown) => ({ status: estado, contentType: 'application/json', body: JSON.stringify(cuerpo) })
    await page.route(/\/api\/v1\/altas-en-espera\/[^/]+\/(firmas(\/.*)?|enlaces-firma)$/, async (r) => {
      const req = r.request()
      const [, altaId, resto] = /altas-en-espera\/([^/]+)\/(.+)$/.exec(new URL(req.url()).pathname) as unknown as [string, string, string]
      const a = this.anclas.get(altaId)
      if (!a) return r.fulfill(json(404, { codigo: 'NO_ENCONTRADO', mensaje: 'No se encontró.' }))
      if (a.vencida) return r.fulfill(json(410, { codigo: 'ALTA_VENCIDA', mensaje: 'Esta alta venció.' }))
      const d = this.datosDe(altaId)
      const huella = Buffer.from(JSON.stringify([d.nombre, d.unidadId])).toString('hex').padEnd(64, '0').slice(0, 64)
      if (resto === 'enlaces-firma') {
        this.codigos.forEach((c) => { if (c.altaId === altaId) c.vivo = false })
        if (req.method() === 'DELETE') return r.fulfill({ status: 204 })
        const n = this.codigos.length + 1
        const c = { altaId, id: `e${n}`, token: `inventado-${n}-`.padEnd(43, 'Ab_9'), vivo: true, abiertoEn: null, venceEn: new Date(await page.evaluate(() => Date.now()) + 30 * 60_000).toISOString() }
        this.codigos.push(c)
        return r.fulfill(json(201, { id: c.id, token: c.token, venceEn: c.venceEn, documentos: this.pendientes(altaId, d).map(({ clase, titulo }) => ({ clase, titulo })) }))
      }
      if (resto.endsWith('/texto')) {
        const clase = resto.split('/')[1] as Clase
        const titulo = this.titulo(clase, d.tipo)
        const texto = [`# ${titulo}`, ...Array.from({ length: 14 }, (_, i) => `## ${i + 1}. Parte de ejemplo\n\nEste es un texto de ejemplo; no trae ninguna regla. Se lee como una página normal, con letra grande, y baja con el dedo.`), 'Aquí termina el ejemplo.'].join('\n\n')
        return r.fulfill(json(200, { clase, titulo, version: VERSION, borrador: false, texto, huella: 'a'.repeat(64), impreso: { nombre: d.nombre ?? '', domicilio: d.unidadId ? 'Calle Uno, edificio Torre A, int. 102, Demo Norte' : null }, huellaImpreso: huella }))
      }
      if (resto === 'firmas/impresion') {
        const { clase } = req.postDataJSON() as { clase: Clase }
        this.impresas.set(altaId, [...(this.impresas.get(altaId) ?? []), { clase, datos: d, id: `i${++this.k}` }])
        return r.fulfill({ status: 200, contentType: 'application/pdf', body: PDF })
      }
      if (resto === 'firmas/papel') {
        const partes = partesDe(req.postDataBuffer()!, (await req.allHeaders())['content-type']!)
        const campos = Object.fromEntries(partes.filter((p) => p.nombre === null).map((p) => [p.campo, p.datos.toString('utf8')]))
        this.papeles.push(campos)
        const suya = this.hechas.get(altaId)?.find((h) => `d${h.id}` === campos.reemplaza)
        const i = this.impresas.get(altaId)?.find((x) => x.id === campos.impresionId)
        if (!suya && !i) return r.fulfill(json(409, { codigo: 'SIN_IMPRIMIR', mensaje: 'Primero imprímelo.' }))
        if (i && !AnclasConFirmas.mismos(i.datos, d)) return r.fulfill(json(409, { codigo: 'DATOS_CAMBIARON', mensaje: 'El nombre o el domicilio cambiaron desde que se imprimió. Imprímelo otra vez.' }))
        if (suya) suya.reemplazada = true
        this.firmar(altaId, (suya ?? i)!.clase, 'papel', partes.filter((p) => p.campo === 'fotos').length || null)
        return r.fulfill(json(201, this.lista(altaId)))
      }
      const cuerpo = req.postDataJSON() as (typeof this.firmados)[number]['cuerpo']
      this.firmados.push({ altaId, cuerpo })
      const sigue = this.sigueFirma
      this.sigueFirma = null
      if (sigue === 'cae') return r.abort('failed')
      if (sigue && sigue !== 'pierde') return r.fulfill(json(sigue.estado, { codigo: sigue.codigo, mensaje: 'De la API.' }))
      if (cuerpo.huellaImpreso !== huella) return r.fulfill(json(409, { codigo: 'DATOS_CAMBIARON', mensaje: 'De la API.' }))
      this.firmar(altaId, cuerpo.clase)
      return sigue === 'pierde' ? r.abort('failed') : r.fulfill(json(201, this.lista(altaId)))
    })
    // El alta: lo que falta firmar con los datos con que se registra, no con los de la ancla. Los documentos los revisa `AnclasFalsas`.
    await page.route(/\/api\/v1\/(tickets|titulares)$/, async (r) => {
      if (r.request().method() !== 'POST') return r.fallback()
      const cuerpo = r.request().postDataJSON() as { alta?: { titular?: Record<string, unknown> } } & Record<string, unknown>
      const t = r.request().url().endsWith('/tickets') ? cuerpo.alta?.titular : cuerpo
      if (!t) return r.fallback()
      const altaId = (t.documentosAlta as string | undefined) ?? null
      const alta: Datos = { tipo: t.tipo as string, nombre: (t.nombre as string).trim(), unidadId: (t.unidadId as string | undefined) ?? null }
      if (altaId) this.comparados.push({ alta, ancla: this.datosDe(altaId) })
      const firmas = this.pendientes(altaId, alta)
      const sinDocumentos = !altaId || this.lista(altaId).faltan.length === 0
      if (this.apagada || !this.exige || firmas.length === 0 || !sinDocumentos) return r.fallback()
      this.altas.push(altaId)
      return r.fulfill(json(422, { codigo: 'DOCUMENTOS_REQUERIDOS', mensaje: 'Falta firmar.', detalles: { faltan: [], requeridos: [], vencidos: [], firmas: firmas.map(({ clase, titulo, version, motivo }) => ({ clase, titulo, version, motivo })) } }))
    })
  }
}
