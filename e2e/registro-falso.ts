import type { Page, Route } from '@playwright/test'
import type { components } from '../src/api/tipos'
import { partesDe, type Parte } from './documentos-falsos'

// Spec 051: la API pública del pre-registro, simulada con las reglas de keyloop-api (`registro-publico.service.ts`). Personas, códigos y textos inventados.

export type Registro = components['schemas']['RegistroDto']
type ClaseDoc = Registro['documentos']['requeridos'][number]
type ClaseFirma = Registro['firmas'][number]['clase']
type Ruta = 'abrir' | 'datos' | 'vehiculos' | 'aviso' | 'firma' | 'terminar' | 'documentos' | 'firma/texto' | 'firma/firmar'
/** Lo que contesta la siguiente petición: un error; se pierde antes o después de guardar; o la página de un proxy. */
export type Sigue = { estado: number; codigo: string; detalles?: object; campos?: { campo: string; codigo: string; mensaje: string }[] } | 'sin red' | 'se pierde' | 'proxy'

const TITULO: Record<ClaseFirma, string> = { aviso_privacidad: 'Aviso de privacidad', reglamento: 'Reglamento de residentes' }
export const TOKEN = 'inventado-registro-'.padEnd(43, 'Ab_9')
export const VENCE = '2030-12-31T17:40:00.000Z'
export const DATOS = { nombre: 'María Ejemplo', celular: '8110000001', correo: null, tenencia: 'propietario', razonSocial: null, puesto: null, alumno: null, nivel: null, escuela: null }
const NADA: Registro['datos'] = { nombre: null, celular: null, correo: null, tenencia: null, razonSocial: null, puesto: null, alumno: null, nivel: null, escuela: null }

export class RegistroFalso {
  token = TOKEN
  /** El registro de otra persona, con su propio enlace. */
  otro?: RegistroFalso
  /** La respuesta de esa ruta no sale hasta que se cumpla. */
  detenida: Partial<Record<Ruta, Promise<void>>> = {}
  tipo: Registro['tipo'] = 'residente'
  privada = 'Demo Norte'
  vivo = true
  terminado = false
  datos: Registro['datos'] = { ...NADA }
  vehiculos: Registro['vehiculos'] = null
  subidos: Registro['documentos']['subidos'] = []
  firmadas: { clase: ClaseFirma; nombre: string }[] = []
  enlacesFirma: string[] = []
  /** Cuántos párrafos lleva cada texto. */
  largo = 14
  version = '2026-12-29'
  /** Lo que se iba a imprimir en la última lectura atendida de cada texto, por enlace de firma. */
  leidos = new Map<string, string>()
  sigue: Partial<Record<Ruta, Sigue[]>> = {}
  pedidas: { ruta: Ruta; cuerpo: Record<string, unknown>; cabeceras: Record<string, string> }[] = []
  subidas: Parte[][] = []
  /** Cuánto tarda cada respuesta, por ruta. */
  tarda: Partial<Record<Ruta, number>> = {}
  codigo = '042913'

  hasta(paso: 'vehiculos' | 'documentos' | 'firmas' | 'terminar') {
    this.datos = this.tipo === 'residente' ? { ...DATOS } : this.tipo === 'proveedor' ? { ...DATOS, tenencia: null, razonSocial: 'Jardines Ejemplo' } : { ...DATOS, tenencia: null, puesto: 'padre de familia', alumno: 'Leo Ejemplo', nivel: 'primaria' }
    this.vehiculos = paso === 'vehiculos' ? null : [{ marcaModelo: 'Sedán gris', placas: 'ABC-123-4' }]
    this.subidos = paso === 'firmas' || paso === 'terminar' ? this.requeridos().map((c) => this.subido(c)) : []
    if (paso === 'terminar') this.firmadas = (['aviso_privacidad', 'reglamento'] as const).map((clase) => ({ clase, nombre: this.datos.nombre! }))
    return this
  }
  subido = (clase: ClaseDoc, paginas: number | null = 2, id = `d-${clase}`) => ({ id, clase, origen: paginas ? 'fotos' as const : 'pdf' as const, paginas, subidoEn: '2026-12-29T17:28:00.000Z' })
  private requeridos(): ClaseDoc[] { return this.tipo !== 'residente' ? [] : ['ine', 'comprobante_domicilio', ...(this.datos.tenencia === 'inquilino' ? ['contrato_arrendamiento' as const] : [])] }
  vista(): Registro {
    const requeridos = this.requeridos()
    const subidos = this.subidos.filter((d) => requeridos.includes(d.clase))
    const faltan = requeridos.filter((c) => !subidos.some((d) => d.clase === c))
    const vale = (c: ClaseFirma) => this.firmadas.find((f) => f.clase === c && f.nombre === this.datos.nombre)
    const firmas = (['aviso_privacidad', 'reglamento'] as const).filter(vale)
    const pendientes = (['aviso_privacidad', 'reglamento'] as const).filter((c) => !vale(c))
    return {
      estado: this.terminado ? 'terminado' : 'llenando', privada: this.privada, tipo: this.tipo, unidad: this.tipo === 'residente' ? 'UNO-A-102' : null, venceEn: VENCE,
      paso: !this.datos.nombre ? 'datos' : !this.vehiculos ? 'vehiculos' : faltan.length > 0 ? 'documentos' : 'firmas',
      datos: this.datos, vehiculos: this.vehiculos, documentos: { requeridos, faltan, subidos },
      firmas: firmas.map((clase) => ({ clase, titulo: TITULO[clase], firmadoEn: '2026-12-29T17:34:00.000Z' })),
      firmasPendientes: pendientes.map((clase) => ({ clase, titulo: TITULO[clase], motivo: this.firmadas.some((f) => f.clase === clase) ? 'DATOS_CAMBIARON' : 'SIN_FIRMAR' })),
      codigo: this.terminado ? this.codigo : null,
    }
  }
  private huella = () => this.version.replace(/\D/g, '').padEnd(64, 'a')
  private texto = (clase: ClaseFirma) => ({ clase, titulo: TITULO[clase], version: this.version, borrador: true, huella: this.huella(),
    texto: [`# ${TITULO[clase]}`, ...Array.from({ length: this.largo }, (_, i) => `## ${i + 1}. Parte de ejemplo\n\nEste es un texto de ejemplo; no trae ninguna regla. Se lee como una página normal, con letra grande, y baja con el dedo.`), 'Aquí termina el ejemplo.'].join('\n\n') })
  /** Lo que hace la API al atender una lectura, aunque el celular ya no la espere. */
  anotarLectura(enlace: string, clase: ClaseFirma) { this.leidos.set(`${enlace} ${clase}`, `${this.huella()} ${this.datos.nombre}`) }
  de = (ruta: Ruta) => this.pedidas.filter((p) => p.ruta === ruta)

  async instalar(page: Page) {
    await page.route(/\/api\/v1\/(registro\/\w+|firma\/(texto|firmar))$/, (r) => this.contestar(r))
  }
  private async contestar(r: Route): Promise<void> {
    const ruta = /\/api\/v1\/(?:registro\/(\w+)|(firma\/\w+))$/.exec(r.request().url())!.slice(1).find(Boolean) as Ruta
    const cabeceras = await r.request().allHeaders()
    const subida = ruta === 'documentos'
    const cuerpo = subida ? {} : (r.request().postDataJSON() as Record<string, unknown>)
    const token = subida ? cabeceras['x-registro-token'] : cuerpo.token
    if (this.otro && (token === this.otro.token || this.otro.enlacesFirma.includes(String(token)))) return this.otro.contestar(r)
    this.pedidas.push({ ruta, cuerpo, cabeceras })
    const json = (estado: number, c: unknown) => r.fulfill({ status: estado, contentType: 'application/json', body: JSON.stringify(c) })
    const mal = (estado: number, codigo: string, detalles?: object) => json(estado, { codigo, mensaje: 'De la API.', detalles })
    if (this.tarda[ruta]) await new Promise((ok) => setTimeout(ok, this.tarda[ruta]))
    await this.detenida[ruta]
    const sigue = this.sigue[ruta]?.shift()
    if (sigue === 'sin red') return r.abort('failed')
    if (sigue === 'proxy') return r.fulfill({ status: 504, contentType: 'text/html', body: '<html>Gateway Time-out</html>' })
    if (sigue && typeof sigue === 'object') return json(sigue.estado, { ...sigue, mensaje: 'De la API.' })
    const bien = (c: unknown = this.vista()) => (sigue === 'se pierde' ? r.abort('failed') : json(200, c))

    if (ruta === 'firma/texto' || ruta === 'firma/firmar') {
      if (cuerpo.token !== this.enlacesFirma.at(-1) || !this.vivo) return mal(410, 'ENLACE_NO_VIGENTE')
      const clase = cuerpo.clase as ClaseFirma
      const llave = `${String(cuerpo.token)} ${clase}`
      if (ruta === 'firma/texto') {
        const { firmasPendientes: faltan } = this.vista()
        // Sin nada por firmar, el enlace ya no sirve; si falta otro documento, este «no está disponible».
        if (faltan.length === 0) return mal(410, 'ENLACE_NO_VIGENTE')
        if (!faltan.some((p) => p.clase === clase)) return mal(409, 'DOCUMENTO_NO_DISPONIBLE')
        this.anotarLectura(String(cuerpo.token), clase)
        return bien(this.texto(clase))
      }
      if (this.vista().firmas.some((f) => f.clase === clase)) return mal(409, 'YA_FIRMADO')
      if (cuerpo.version !== this.version) return mal(409, 'DOCUMENTO_NO_VIGENTE', { version: this.version })
      // Con un enlace que no leyó este texto, o si desde entonces cambió el nombre.
      if (this.leidos.get(llave) !== `${String(cuerpo.huella)} ${this.datos.nombre}`) return mal(409, 'DATOS_CAMBIARON')
      // Lo que se vio no es lo que se va a imprimir.
      const visto = cuerpo.mostrado as { nombre: string; unidad: string | null } | undefined
      if (visto && (visto.nombre !== this.datos.nombre || visto.unidad !== this.vista().unidad)) return mal(409, 'DATOS_CAMBIARON')
      this.firmadas = [...this.firmadas.filter((f) => f.clase !== clase), { clase, nombre: this.datos.nombre! }]
      return bien({ nombre: 'María E.', privada: 'Demo Norte', venceEn: VENCE, documentos: [] })
    }
    if (token !== this.token || !this.vivo) return mal(410, 'ENLACE_NO_VIGENTE')
    if (this.terminado && ['datos', 'vehiculos', 'documentos', 'firma'].includes(ruta)) return mal(409, 'REGISTRO_TERMINADO')
    if (ruta === 'aviso') return bien(this.texto('aviso_privacidad'))
    if (ruta === 'datos') { const d = { ...cuerpo }; delete d.token; this.datos = { ...NADA, ...d } }
    if (ruta === 'vehiculos') this.vehiculos = cuerpo.vehiculos as Registro['vehiculos']
    if (ruta === 'firma') {
      if (this.vista().firmasPendientes.length === 0) return mal(409, 'NADA_POR_FIRMAR')
      this.enlacesFirma.push(`enlace-firma-${this.enlacesFirma.length + 1}`)
      return bien({ token: this.enlacesFirma.at(-1), venceEn: VENCE, documentos: [] })
    }
    if (ruta === 'terminar') {
      const v = this.vista()
      if (v.paso !== 'firmas' || v.firmasPendientes.length > 0) return mal(409, 'REGISTRO_INCOMPLETO', { paso: v.paso })
      this.terminado = true
    }
    if (subida) {
      const partes = partesDe(r.request().postDataBuffer()!, cabeceras['content-type']!)
      this.subidas.push(partes)
      const campo = (k: string) => partes.find((p) => p.campo === k)?.datos.toString()
      const clase = campo('clase') as ClaseDoc
      const antes = this.subidos.find((d) => d.clase === clase)
      if (antes && !campo('reemplaza')) return mal(409, 'DOCUMENTO_YA_EXISTE')
      if (antes && campo('reemplaza') !== antes.id) return mal(409, 'DOCUMENTO_CAMBIO')
      this.subidos = [...this.subidos.filter((d) => d.clase !== clase), this.subido(clase, partes.filter((p) => p.campo === 'fotos').length || null, `n${this.subidas.length}`)]
    }
    return bien()
  }
}
