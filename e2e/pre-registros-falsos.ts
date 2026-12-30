import { expect, type Page } from '@playwright/test'
import type { components } from '../src/api/tipos'
import { doc, PDF } from './documentos-falsos'
import { AnclasConFirmas } from './firmas-alta-falsas'

// Spec 051 (D1): el pre-registro en la caja con las reglas de keyloop-api, simulado. Es una ancla más de `AnclasConFirmas` que solo toca quien la tiene
// tomada: `tomado` lo dice, y las demás rutas responden 409 `PRE_REGISTRO_PERDIDO`. Personas, códigos y tokens inventados.

/** El principal es el relleno; va a la derecha, o arriba en el celular. */
export async function esPrincipal(page: Page, este: string, otro: string) {
  const [x, y] = [este, otro].map((name) => page.getByRole('button', { name, exact: true }))
  await expect(x!).toHaveClass(/MuiButton-contained/)
  await expect(y!).toHaveClass(/MuiButton-outlined/)
  const [a, b] = [(await x!.boundingBox())!, (await y!.boundingBox())!]
  if (page.viewportSize()!.width < 600) expect(a.y).toBeLessThan(b.y)
  else expect(a.x).toBeGreaterThan(b.x)
}

type S = components['schemas']
type Guardar = S['GuardarPreRegistroDto']
type Tipo = S['CrearPreRegistroDto']['tipo']
/** Quién lo tiene: esta caja, otra persona o el mismo usuario en otro equipo. */
type Quien = 'aqui' | 'otra' | 'otraSesion' | null
interface Pre { id: string; tipo: Tipo; unidad: { id: string; clave: string } | null; codigo: string | null; tomado: Quien; abierto: boolean; terminado: boolean; vence: string; datos: Guardar | null; cancelado: boolean }

export const CODIGO = '482913'
export const EN_USO = { por: { nombre: 'caja.sur' }, desde: '2026-12-29T17:32:00.000Z' }
const U102 = { id: 'u102', clave: 'UNO-A-102' }
export const DATOS: Record<Tipo, Guardar> = {
  residente: { nombre: 'María Ejemplo', celular: '5555550100', tenencia: 'propietario', unidadId: U102.id, vehiculos: [{ marcaModelo: 'Nissan Versa', placas: 'ABC1234' }] },
  proveedor: { nombre: 'Transportes Demo', celular: '5555550103', razonSocial: 'Transportes Demo SA', vehiculos: [] },
  escolar: { nombre: 'Laura Ejemplo', celular: '5555550104', puesto: 'docente', escuela: 'Escuela Demo', vehiculos: [] },
}

export class PreRegistrosFalsos extends AnclasConFirmas {
  pres = new Map<string, Pre>()
  creados: Record<string, unknown>[] = []
  tokens: string[] = []
  retomados: Record<string, unknown>[] = []
  guardados: { id: string; cuerpo: Guardar }[] = []
  soltados: string[] = []
  abiertos: string[] = []
  consultas = 0
  /** Las veces que la caja preguntó si la API tiene la ruta. */
  sondas = 0
  /** Una API anterior a la spec 051. */
  sinRutas = false
  /** Se apagó el almacén: la lista contesta `habilitado: false`. */
  sinAlmacen = false
  sinRed = false
  /** Spec 051 E4. `undefined`: una API sin el campo. */
  correo: boolean | undefined = false
  correos: { id: string; correo: string; token: string }[] = []
  /** Lo que tarda en contestar el envío. */
  demoraCorreo = 0
  /** «QR nuevo» crea el enlace, pero la respuesta se pierde. */
  pierdeEnlace = false
  /** Ya dados de alta: el id de su titular. */
  registrados = new Map<string, string>()
  /** Lo que responde la siguiente llamada de cada tipo. */
  sigue: Partial<Record<'crear' | 'retomar' | 'guardar' | 'enlace' | 'cancelar' | 'archivo' | 'correo', 'cae' | { estado: number; codigo: string; detalles?: object}>> = {}

  /** Lo que la persona hizo en su celular: llenó, subió y firmó todo. */
  terminar(tipo: Tipo, { id = '00000000-0000-4000-8000-0000000051aa', codigo = CODIGO, datos = DATOS[tipo] }: { id?: string; codigo?: string; datos?: Guardar } = {}): Pre {
    const p = Object.assign(this.pres.get(id) ?? { id, tipo, unidad: tipo === 'residente' ? U102 : null, tomado: null, abierto: true, cancelado: false, vence: '2026-12-31T17:40:00.000Z' }, { codigo, terminado: true, datos }) as Pre
    this.pres.set(id, p)
    this.anclas.set(id, { tipo, tenencia: datos.tenencia ?? null, vencida: false, documentos: tipo !== 'residente' ? [] : [
      doc('ine', { id: 'd-ine', subidoEn: '2026-12-29T17:28:00.000Z', enSuCelular: true }), doc('comprobante_domicilio', { id: 'd-comprobante', origen: 'pdf', paginas: null, subidoEn: '2026-12-29T17:29:00.000Z', enSuCelular: true }),
      ...(datos.tenencia === 'inquilino' ? [doc('contrato_arrendamiento', { id: 'd-contrato', subidoEn: '2026-12-29T17:30:00.000Z', enSuCelular: true })] : []),
    ] })
    this.saber(p, datos)
    this.firmar(id, 'aviso_privacidad', 'celular')
    this.firmar(id, 'reglamento', 'celular')
    return p
  }
  override lista(id: string) {
    const l = super.lista(id)
    return this.sinAlmacen ? { ...l, habilitado: false, acepta: [], requeridos: [], faltan: [], documentos: [], firmas: [], firmasPendientes: [] } : l
  }
  private saber(p: Pre, d: Guardar) { this.puts.push({ altaId: p.id, cuerpo: { tipo: p.tipo, nombre: d.nombre, unidadId: d.unidadId ?? null, tenencia: d.tenencia ?? null } }) }
  /** Lo tomó alguien más: a esta caja ya no le deja nada. */
  quitar(id: string, quien: Quien) { this.pres.get(id)!.tomado = quien }
  vencer(id: string) { this.anclas.get(id)!.vencida = true }
  perdido(p: Pre) {
    const motivo = p.tomado === 'otra' ? 'OTRA_CAJA' : p.tomado === 'otraSesion' ? 'OTRA_SESION' : 'SIN_TOMAR'
    return { codigo: 'PRE_REGISTRO_PERDIDO', mensaje: 'Ya no lo tiene esta caja.', detalles: { motivo, tomadoPor: p.tomado === 'otra' ? { nombre: 'caja.sur' } : p.tomado ? { nombre: 'caja.norte' } : null, desde: p.tomado ? EN_USO.desde : null } }
  }

  override async instalar(page: Page) {
    await super.instalar(page)
    const json = (estado: number, cuerpo: unknown) => ({ status: estado, contentType: 'application/json', body: JSON.stringify(cuerpo) })
    const NADA = json(404, { codigo: 'NO_ENCONTRADO', mensaje: 'No se encontró lo que buscas.' })
    // El candado, antes que las rutas del alta.
    await page.route(/\/api\/v1\/altas-en-espera\/[^/]+/, (r) => {
      const p = this.pres.get(/altas-en-espera\/([^/]+)/.exec(r.request().url())![1]!)
      if (!p) return r.fallback()
      // Con la ruta del alta por caja, un pre-registro no existe.
      if (r.request().method() === 'PUT') return r.fulfill(NADA)
      const titularId = this.registrados.get(p.id)
      if (titularId) return r.fulfill(json(409, { codigo: 'ALTA_YA_REGISTRADA', mensaje: 'Esta alta ya se registró.', detalles: { titularId } }))
      return p.tomado === 'aqui' ? r.fallback() : r.fulfill(json(409, this.perdido(p)))
    })
    await page.route(/\/api\/v1\/(tickets|titulares)$/, (r) => {
      if (r.request().method() !== 'POST') return r.fallback()
      const c = r.request().postDataJSON() as { alta?: { titular?: { documentosAlta?: string } }; documentosAlta?: string }
      const p = this.pres.get((r.request().url().endsWith('/tickets') ? c.alta?.titular?.documentosAlta : c.documentosAlta) ?? '')
      return !p || p.tomado === 'aqui' ? r.fallback() : r.fulfill(json(409, this.perdido(p)))
    })
    await page.route(/\/api\/v1\/pre-registros(\/.*)?$/, async (r) => {
      const req = r.request()
      if (this.sinRutas) { this.sondas++; return r.fulfill(NADA) }
      const resto = /pre-registros\/?(.*)$/.exec(new URL(req.url()).pathname)![1]!
      const m = req.method()
      if (resto === 'disponible') { this.sondas++; return r.fulfill(json(400, { codigo: 'VALIDACION', mensaje: 'Hay datos inválidos en la solicitud.' })) }
      if (this.sinRed) return r.abort('failed')
      const [id = '', sub = '', documentoId = ''] = resto.split('/')
      const que = resto === 'retomar' ? 'retomar' : m === 'POST' ? (sub === 'enlace' ? 'enlace' : sub === 'correo' ? 'correo' : 'crear') : m === 'PUT' ? 'guardar' : m === 'DELETE' && !sub ? 'cancelar' : sub === 'documentos' ? 'archivo' : null
      const s = que && this.sigue[que]
      if (s) {
        delete this.sigue[que]
        if (que === 'retomar') this.retomados.push(req.postDataJSON() as Record<string, unknown>)
        return s === 'cae' ? r.abort('failed') : r.fulfill(json(s.estado, { codigo: s.codigo, mensaje: 'De la API.', detalles: s.detalles }))
      }
      const creado = (p: Pre) => {
        const token = `inventado-${this.tokens.length + 1}-`.padEnd(43, 'Ab_9')
        this.tokens.push(token)
        return r.fulfill(json(201, { id: p.id, token, venceEn: p.vence, tipo: p.tipo, unidad: p.unidad, correoDisponible: this.correo }))
      }
      if (que === 'crear') {
        const c = req.postDataJSON() as { tipo: Tipo; unidadId?: string }
        this.creados.push(c)
        if ((c.tipo === 'residente') !== !!c.unidadId) return r.fulfill(json(400, { codigo: 'VALIDACION', mensaje: 'Hay datos inválidos en la solicitud.' }))
        const p: Pre = { id: `00000000-0000-4000-8000-0000000051${String(this.creados.length).padStart(2, '0')}`, tipo: c.tipo, unidad: c.unidadId ? U102 : null, codigo: null, tomado: null, abierto: false, terminado: false, vence: '2026-12-31T17:40:00.000Z', datos: null, cancelado: false }
        this.pres.set(p.id, p)
        return creado(p)
      }
      if (que === 'retomar') {
        const c = req.postDataJSON() as { codigo: string; tomar?: boolean }
        this.retomados.push(c)
        const p = [...this.pres.values()].find((x) => x.codigo === c.codigo && !x.cancelado && !this.anclas.get(x.id)?.vencida)
        if (!p) return r.fulfill(json(404, { codigo: 'CODIGO_NO_SIRVE', mensaje: 'Ese código no sirve.' }))
        if (p.tomado === 'otra' && !c.tomar) return r.fulfill(json(409, { codigo: 'PRE_REGISTRO_TOMADO', mensaje: 'Lo tiene caja.sur.', detalles: EN_USO }))
        p.tomado = 'aqui'
        const d = p.datos!
        return r.fulfill(json(200, { id: p.id, venceEn: p.vence, terminadoEn: '2026-12-29T17:35:00.000Z', tipo: p.tipo, unidad: p.unidad, nombre: d.nombre, tenencia: d.tenencia ?? null, celular: d.celular, correo: d.correo ?? null, razonSocial: d.razonSocial ?? null, puesto: d.puesto ?? null, alumno: d.alumno ?? null, nivel: d.nivel ?? null, escuela: d.escuela ?? null, vehiculos: d.vehiculos, documentos: this.lista(p.id) }))
      }
      const p = this.pres.get(id)
      if (!p) return r.fulfill(NADA)
      if (que === 'correo') {
        if (this.demoraCorreo) await new Promise((listo) => setTimeout(listo, this.demoraCorreo))
        const c = req.postDataJSON() as { correo: string; token: string }
        if (!this.correo) return r.fulfill(NADA)
        if (c.token !== this.tokens.at(-1)) return r.fulfill(json(410, { codigo: 'ENLACE_NO_VIGENTE', mensaje: 'Este enlace ya no sirve. Pide uno nuevo en la caja.' }))
        if (this.correos.length >= 3) return r.fulfill(json(429, { codigo: 'CORREOS_AGOTADOS', mensaje: 'Ya se mandó este enlace las veces permitidas. La persona puede usar el QR.', detalles: { reintentarEn: 90000 } }))
        this.correos.push({ id, ...c })
        return r.fulfill(json(200, { enviadoEn: '2026-12-29T17:42:00.000Z', restantes: 3 - this.correos.length }))
      }
      if (que === 'enlace') return p.terminado ? r.fulfill(json(409, { codigo: 'PRE_REGISTRO_TERMINADO', mensaje: 'La persona ya terminó. Pídele su código para retomarlo.' })) : this.pierdeEnlace ? (this.tokens.push('perdido'), r.abort('failed')) : (p.abierto = false, creado(p))
      if (que === 'cancelar') { p.cancelado = true; return r.fulfill({ status: 204 }) }
      if (sub === 'toma') { this.soltados.push(id); if (p.tomado === 'aqui') p.tomado = null; return r.fulfill({ status: 204 }) }
      if (m === 'GET' && !sub) {
        this.consultas++
        const estado = this.registrados.has(id) ? 'registrado' : p.cancelado || this.anclas.get(id)?.vencida ? 'vencido' : p.tomado ? 'tomado' : p.terminado ? 'terminado' : p.abierto ? 'abierto' : 'sin_abrir'
        return r.fulfill(json(200, { id, estado, venceEn: p.vence, tipo: p.tipo, unidad: p.unidad, abiertoEn: null, terminadoEn: null, tomadoPor: p.tomado ? { nombre: 'caja.sur' } : null, tomadoEn: p.tomado ? EN_USO.desde : null, correoDisponible: this.correo }))
      }
      if (p.tomado !== 'aqui') return r.fulfill(json(409, this.perdido(p)))
      if (this.anclas.get(id)?.vencida) return r.fulfill(json(410, { codigo: 'ALTA_VENCIDA', mensaje: 'Este pre-registro venció o se canceló. Empieza otro.' }))
      if (que === 'archivo') {
        this.abiertos.push(documentoId)
        return r.fulfill({ status: 200, contentType: 'application/pdf', body: PDF })
      }
      const cuerpo = req.postDataJSON() as Guardar
      this.guardados.push({ id, cuerpo })
      if (!Array.isArray(cuerpo.vehiculos) || cuerpo.vehiculos.length > 10) return r.fulfill(json(400, { codigo: 'VALIDACION', mensaje: 'Son hasta 10 vehículos.' }))
      p.datos = cuerpo
      this.anclas.get(id)!.tenencia = cuerpo.tenencia ?? null
      this.saber(p, cuerpo)
      return r.fulfill(json(200, this.lista(id)))
    })
  }
}
