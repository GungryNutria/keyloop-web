import type { Page } from '@playwright/test'
import { createHash } from 'node:crypto'
import type { components } from '../src/api/tipos'
import { type Catalogo, derivarUnidad, DomicilioNoEncontrado, estadoDe, MovimientoInvalido, normalizarEdificio, normalizarInterior, normalizarTexto, simular } from './mover-de-la-api'

// Los domicilios de keyloop-api (spec 058, #274 y #280): las listas, agregar, editar, dar de baja y mover, con sus reglas. Nombres inventados.

interface Fila { id: string; nombre: string }
interface Calle extends Fila { claveCorta: string; coloniaId: string | null }
interface Edificio extends Fila { calleId: string; dentro?: boolean | null }
interface Unidad { id: string; calleId: string; edificioId: string | null; interior: string; /** Con un residente. */ ocupada?: boolean; residentes?: number; tags?: number; altas?: number; /** La casa en una privada por casa (`CasaVistaDto`). */ casa?: components['schemas']['CasaVistaDto'] }
type Respuesta = { estado: number; cuerpo: unknown }

const norm = normalizarTexto, edificioNorm = normalizarEdificio, interiorNorm = normalizarInterior
const gente = (u: Unidad) => u.residentes ?? (u.ocupada ? 1 : 0)
const suma = (us: Unidad[]) => us.reduce((n, u) => n + gente(u), 0)
const choca = (codigo: string, detalles?: unknown, mensaje = 'No se guardó nada.'): Respuesta => ({ estado: 409, cuerpo: { codigo, mensaje, ...(detalles ? { detalles } : {}) } })
const orden = (a: string, b: string) => a.localeCompare(b, 'es', { numeric: true })
const NO = { estado: 404, cuerpo: { codigo: 'NO_ENCONTRADO', mensaje: 'No se encontró lo que buscas.' } }
const invalido = (campo: string, mensaje: string) => ({ estado: 400, cuerpo: { codigo: 'VALIDACION', mensaje: 'Hay datos inválidos en la solicitud.', campos: [{ campo, codigo: 'invalido', mensaje }] } })

export class DomiciliosFalsos {
  colonias: Fila[] = []
  calles: Calle[] = [{ id: 'c1', nombre: 'Calle Uno', claveCorta: 'UNO', coloniaId: null }]
  edificios: Edificio[] = [{ id: 'eA', nombre: 'Torre A', calleId: 'c1' }]
  unidades: Unidad[] = [{ id: 'u101', calleId: 'c1', edificioId: 'eA', interior: '101', ocupada: true }, { id: 'u102', calleId: 'c1', edificioId: 'eA', interior: '102' }]
  /** Cuerpos de `POST /unidades`, en orden. */
  creadas: components['schemas']['CrearUnidadDto'][] = []
  /** Lo que esperan las respuestas cuya ruta coincide (una calle lenta). */
  lenta: { ruta: RegExp; hasta: Promise<unknown> } | null = null
  /** Casas dadas de baja: agregarlas otra vez las reactiva con el mismo id. */
  enBaja: Unidad[] = []
  /** Lo que se escribió, en orden: «MÉTODO ruta» y su cuerpo. */
  escrituras: { que: string; cuerpo: unknown }[] = []
  /** Corre una vez, justo antes de atender la petición que coincide: lo que otra persona cambió mientras tanto. */
  antesDe: { que: RegExp; hacer: () => void } | null = null
  /** Errores que se responden en vez de atender. */
  falla: { que: RegExp; estado: number; cuerpo: unknown } | null = null
  private n = 0

  clave(u: Unidad) {
    return derivarUnidad(this.calles.find((c) => c.id === u.calleId)!, this.edificios.find((x) => x.id === u.edificioId)?.nombre, u.interior).clave
  }

  async responder(metodo: string, url: URL, cuerpo: () => unknown, rol = 'administrador'): Promise<Respuesta | undefined> {
    const ruta = url.pathname.replace('/api/v1', '')
    if (this.lenta?.ruta.test(ruta)) await this.lenta.hasta
    const ok = (x: unknown) => ({ estado: 200, cuerpo: x })
    const que = `${metodo} ${ruta}`
    if (this.antesDe?.que.test(que)) { const { hacer } = this.antesDe; this.antesDe = null; hacer() }
    if (this.falla?.que.test(que)) return this.falla
    if (metodo !== 'GET' && !(metodo === 'POST' && ruta === '/unidades')) {
      const r = this.escribir(metodo, ruta, cuerpo, rol)
      if (r && !ruta.endsWith('vista-previa')) this.escrituras.push({ que, cuerpo: cuerpo() })
      return r
    }
    if (metodo === 'POST' && ruta === '/unidades') return this.crear(cuerpo() as components['schemas']['CrearUnidadDto'], rol)
    if (metodo !== 'GET') return undefined
    if (ruta === '/colonias') return ok(this.colonias.map((c) => ({ ...c, ...this.deColonia(c.id) })))
    if (ruta === '/calles' && url.searchParams.get('detalle') === 'true') {
      return ok(this.calles.map((c) => ({
        ...c, colonia: this.colonias.find((x) => x.id === c.coloniaId)?.nombre ?? null,
        edificios: this.edificios.filter((x) => x.calleId === c.id).length, unidades: this.unidades.filter((x) => x.calleId === c.id).length, residentes: suma(this.unidades.filter((x) => x.calleId === c.id)),
      })))
    }
    const lista = /^\/calles\/([^/]+)\/(edificios|unidades)$/.exec(ruta)
    if (lista) {
      const calleId = lista[1]!
      if (!this.calles.some((c) => c.id === calleId)) return NO
      const casas = this.unidades.filter((u) => u.calleId === calleId)
      if (lista[2] === 'edificios') {
        return ok({
          edificios: this.edificios.filter((e) => e.calleId === calleId).sort((a, b) => orden(a.nombre, b.nombre)).map((e) => ({ id: e.id, nombre: e.nombre, dentroFraccionamiento: e.dentro ?? null, unidades: casas.filter((u) => u.edificioId === e.id).length, residentes: suma(casas.filter((u) => u.edificioId === e.id)) })),
          sinEdificio: casas.filter((u) => !u.edificioId).length, residentesSinEdificio: suma(casas.filter((u) => !u.edificioId)),
        })
      }
      const edificioId = url.searchParams.get('edificioId')
      return ok(casas.filter((u) => u.edificioId === edificioId).sort((a, b) => orden(a.interior, b.interior)).map((u) => ({ id: u.id, interior: u.interior, clave: this.clave(u), conResidentes: gente(u) > 0, residentes: gente(u) })))
    }
    const una = /^\/unidades\/([^/]+)$/.exec(ruta)
    const u = una && una[1] !== 'u101' && this.unidades.find((x) => x.id === una[1])
    if (u) return ok({ id: u.id, clave: this.clave(u), calle: this.calles.find((c) => c.id === u.calleId)!.nombre, edificio: this.edificios.find((e) => e.id === u.edificioId)?.nombre ?? null, interior: u.interior, titulares: [], ...(u.casa ? { casa: u.casa } : {}) })
    return undefined
  }

  private deColonia(id: string) {
    const calles = this.calles.filter((x) => x.coloniaId === id)
    const casas = this.unidades.filter((u) => calles.some((c) => c.id === u.calleId))
    return { calles: calles.length, unidades: casas.length, residentes: suma(casas) }
  }

  /** Lo que solo hace el administrador (E4). */
  private escribir(metodo: string, ruta: string, cuerpo: () => unknown, rol: string): Respuesta | undefined {
    const x = /^\/(colonias|calles|edificios|unidades)(?:\/([^/]+))?(?:\/(baja|edificios))?$/.exec(ruta)
    const mover = /^\/domicilios\/mover(\/vista-previa)?$/.exec(ruta)
    if (!mover && (!x || (metodo === 'POST' && x[1] === 'unidades' && !x[3] && x[2] !== 'baja-vacias'))) return undefined
    if (rol !== 'administrador') return { estado: 403, cuerpo: { codigo: 'SIN_PERMISO', mensaje: 'No tienes permiso para esta acción.' } }
    if (mover) return this.mover(cuerpo() as components['schemas']['MoverPedidoDto'], !!mover[1])
    const [, nivel, id, accion] = x!
    if (id === 'baja-vacias') return this.bajaVacias((cuerpo() as { unidadIds: string[] }).unidadIds)
    if (accion === 'baja') return this.baja(nivel!, id!, nivel === 'unidades' ? {} : (cuerpo() as { incluirVacios?: boolean }))
    const d = cuerpo() as { nombre?: string; claveCorta?: string; coloniaId?: string; dentroFraccionamiento?: boolean | null; interior?: string }
    const nombre = d.nombre?.trim()
    const ya = (de: Fila[], n: (y: string) => string) => (nombre ? de.find((y) => y.id !== id && n(y.nombre) === n(nombre)) : undefined)
    if (nivel === 'colonias') {
      const existente = ya(this.colonias, norm)
      if (existente) return choca('COLONIA_DUPLICADA', { existente: { id: existente.id, nombre: existente.nombre } })
      if (!id) { const c = { id: `o${++this.n}`, nombre: nombre! }; this.colonias.push(c); return { estado: 201, cuerpo: { ...c, ...this.deColonia(c.id) } } }
      const c = this.colonias.find((y) => y.id === id)
      if (!c) return NO
      c.nombre = nombre!
      return { estado: 200, cuerpo: c }
    }
    if (nivel === 'calles' && accion !== 'edificios') {
      const c = this.calles.find((y) => y.id === id)
      if (id && !c) return NO
      const coloniaId = c ? c.coloniaId : d.coloniaId ?? null
      if (ya(this.calles.filter((y) => y.coloniaId === coloniaId), norm)) return choca('CALLE_DUPLICADA', undefined, 'Ya existe una calle con ese nombre.')
      if (!c) { const nueva = { id: `cn${++this.n}`, nombre: nombre!, claveCorta: d.claveCorta ?? this.claveLibre(nombre!), coloniaId }; this.calles.push(nueva); return { estado: 201, cuerpo: { ...nueva, unidades: 0 } } }
      const unidades = this.unidades.filter((u) => u.calleId === id).length
      if (d.claveCorta && d.claveCorta !== c.claveCorta && unidades) return choca('CALLE_CON_UNIDADES', { unidades })
      Object.assign(c, nombre ? { nombre } : {}, d.claveCorta ? { claveCorta: d.claveCorta } : {})
      return { estado: 200, cuerpo: { ...c, unidades } }
    }
    if (nivel === 'unidades') {
      const u = this.unidades.find((y) => y.id === id)
      if (!u) return NO
      const clave = this.clave({ ...u, interior: d.interior! })
      const existente = this.unidades.find((y) => y !== u && this.clave(y) === clave)
      if (existente) return choca('UNIDAD_DUPLICADA', { existente: { id: existente.id, clave } }, `Ya existe la unidad ${clave}.`)
      u.interior = d.interior!.trim()
      return { estado: 200, cuerpo: { id: u.id, clave } }
    }
    const e = accion ? undefined : this.edificios.find((y) => y.id === id)
    const calleId = accion ? id! : e?.calleId
    if (!this.calles.some((c) => c.id === calleId)) return NO
    const existente = (nombre ? this.edificios.find((y) => y !== e && y.calleId === calleId && edificioNorm(y.nombre) === edificioNorm(nombre)) : undefined)
    if (existente) return choca('EDIFICIO_DUPLICADO', { existente: { id: existente.id, nombre: existente.nombre } })
    if (!e) { const nuevo = { id: `en${++this.n}`, nombre: nombre!, calleId: calleId!, dentro: d.dentroFraccionamiento ?? null }; this.edificios.push(nuevo); return { estado: 201, cuerpo: { id: nuevo.id, nombre: nuevo.nombre, dentroFraccionamiento: nuevo.dentro, unidades: 0, residentes: 0 } } }
    Object.assign(e, nombre ? { nombre } : {}, d.dentroFraccionamiento !== undefined ? { dentro: d.dentroFraccionamiento } : {})
    return { estado: 200, cuerpo: { id: e.id, nombre: e.nombre, dentroFraccionamiento: e.dentro ?? null } }
  }

  private claveLibre(nombre: string) {
    const base = norm(nombre).replace(/[^a-z0-9]/g, '').toUpperCase().slice(0, 9)
    let clave = base
    for (let n = 2; this.calles.some((c) => c.claveCorta === clave); n++) clave = base + n
    return clave
  }

  private conGente(us: Unidad[]): Respuesta | null {
    const casas = us.filter((u) => gente(u) || u.tags || u.altas).map((u) => ({ unidadId: u.id, clave: this.clave(u), residentes: gente(u), tags: u.tags ?? gente(u), altasEnEspera: u.altas ?? 0 }))
    const de = (k: 'residentes' | 'tags' | 'altasEnEspera') => casas.reduce((n, c) => n + c[k], 0)
    return casas.length ? choca('DOMICILIO_CON_RESIDENTES', { domicilios: casas.length, residentes: de('residentes'), tags: de('tags'), altasEnEspera: de('altasEnEspera'), casas }) : null
  }
  private quitar(us: Unidad[]) { this.unidades = this.unidades.filter((u) => !us.includes(u)); this.enBaja.push(...us) }

  private bajaVacias(ids: string[]): Respuesta {
    if (ids.some((x) => ![...this.unidades, ...this.enBaja].some((u) => u.id === x))) return NO
    const us = this.unidades.filter((u) => ids.includes(u.id))
    const no = this.conGente(us)
    if (no) return no
    this.quitar(us)
    return { estado: 200, cuerpo: { bajas: us.length } }
  }

  private baja(nivel: string, id: string, { incluirVacios }: { incluirVacios?: boolean }): Respuesta {
    const calles = this.calles.filter((c) => (nivel === 'colonias' ? c.coloniaId : nivel === 'calles' ? c.id : null) === id)
    const edificios = this.edificios.filter((e) => (nivel === 'edificios' ? e.id === id : calles.some((c) => c.id === e.calleId)))
    const casas = this.unidades.filter((u) => (nivel === 'unidades' ? u.id === id : nivel === 'edificios' ? u.edificioId === id : calles.some((c) => c.id === u.calleId)))
    if (!(nivel === 'colonias' ? this.colonias.some((c) => c.id === id) : { calles, edificios, unidades: casas }[nivel]!.length)) return NO
    const no = this.conGente(casas)
    if (no) return no
    const vacios = { calles: nivel === 'colonias' ? calles.length : 0, edificios: nivel === 'edificios' ? 0 : edificios.length, domicilios: nivel === 'unidades' ? 0 : casas.length }
    if (!incluirVacios && vacios.calles + vacios.edificios + vacios.domicilios) return choca('DOMICILIO_CON_VACIOS', vacios)
    this.quitar(casas)
    this.edificios = this.edificios.filter((e) => !edificios.includes(e))
    this.calles = this.calles.filter((c) => !calles.includes(c))
    this.colonias = this.colonias.filter((c) => c.id !== id)
    return { estado: 200, cuerpo: { id, ...vacios } }
  }

  private mover(d: components['schemas']['MoverPedidoDto'], soloVer: boolean): Respuesta {
    const activa = { estado: 'activa' }
    const catalogo: Catalogo = {
      colonias: this.colonias.map((c) => ({ ...c, ...activa })),
      calles: this.calles.map((c) => ({ ...c, nombreNorm: norm(c.nombre), ...activa })),
      edificios: this.edificios.map((e) => ({ id: e.id, calleId: e.calleId, nombre: e.nombre, nombreNorm: edificioNorm(e.nombre), dentro: e.dentro ?? null, ...activa })),
      casas: this.unidades.map((u) => ({ id: u.id, calleId: u.calleId, edificioId: u.edificioId, interior: u.interior, clave: this.clave(u), busqueda: '', ...activa, residentes: gente(u), quienes: String(gente(u)), ocupada: !!(gente(u) || u.tags || u.altas) })),
    }
    const pedido = { movimientos: d.movimientos, juntar: d.juntar ?? [], ...(d.darDeBaja ? { darDeBaja: d.darDeBaja } : {}) }
    try {
      const r = simular(catalogo, pedido)
      const huella = createHash('sha256').update(JSON.stringify(estadoDe(catalogo, simular(catalogo, pedido, true).alcance))).digest('hex')
      const { domicilios, residentes, movimientos, coincidencias, repetidos, dentroDistinto, sinDestino } = r
      const vista = { domicilios, residentes, movimientos, coincidencias, repetidos, dentroDistinto, sinDestino, listo: coincidencias.length + repetidos.length + sinDestino.length === 0, huella }
      if (soloVer) return { estado: 200, cuerpo: vista }
      if (d.huella !== huella) return choca('DOMICILIOS_CAMBIARON', { vistaPrevia: vista })
      if (coincidencias.length) return choca('MISMO_NOMBRE_SIN_CONFIRMAR', { coincidencias })
      if (repetidos.length) return choca('DOMICILIOS_REPETIDOS', { repetidos })
      if (sinDestino.length) return choca('DOMICILIOS_SIN_DESTINO', { sinDestino })
      const dadosDeBaja: unknown[] = []
      for (const p of r.pasos) {
        if (p.tipo === 'colonia') this.calles.find((c) => c.id === p.calleId)!.coloniaId = p.a
        else if (p.tipo === 'calle') {
          this.edificios.find((e) => e.id === p.edificioId)!.calleId = p.a
          for (const u of this.unidades) if (u.edificioId === p.edificioId) u.calleId = p.a
        } else if (p.tipo === 'casas') { for (const u of this.unidades) if (p.ids.includes(u.id)) Object.assign(u, { calleId: p.calleId, edificioId: p.edificioId }) } else if (p.tipo === 'dentro') this.edificios.find((e) => e.id === p.edificioId)!.dentro = p.valor
        else {
          dadosDeBaja.push({ nivel: p.nivel, id: p.id, nombre: [...catalogo.colonias, ...catalogo.calles, ...catalogo.edificios].find((x) => x.id === p.id)!.nombre })
          this.colonias = this.colonias.filter((x) => x.id !== p.id); this.calles = this.calles.filter((x) => x.id !== p.id); this.edificios = this.edificios.filter((x) => x.id !== p.id)
        }
      }
      return { estado: 200, cuerpo: { domicilios, residentes, dadosDeBaja } }
    } catch (e) {
      if (e instanceof MovimientoInvalido) return invalido(e.campo, e.message)
      if (e instanceof DomicilioNoEncontrado) return NO
      throw e
    }
  }

  private crear(d: components['schemas']['CrearUnidadDto'], rol: string): Respuesta {
    this.creadas.push(d)
    for (const [id, nombre] of [['coloniaId', 'colonia'], ['calleId', 'calle'], ['edificioId', 'edificio']] as const) if (d[id] && d[nombre]?.trim()) return invalido(id, 'Elige uno de la lista o escribe uno nuevo, no los dos.')
    if (!interiorNorm(d.interior)) return invalido('interior', 'El depto o casa es obligatorio.')
    let colonia = d.coloniaId ? this.colonias.find((c) => c.id === d.coloniaId) : d.colonia ? this.colonias.find((c) => norm(c.nombre) === norm(d.colonia!)) : null
    if (colonia === undefined && d.coloniaId) return NO
    let calle = d.calleId ? this.calles.find((c) => c.id === d.calleId) : undefined
    if (d.calleId && (!calle || (colonia && calle.coloniaId !== colonia.id))) return NO
    if (!calle && !d.calle?.trim()) return invalido('calleId', 'La calle es obligatoria.')
    calle ??= this.calles.find((c) => norm(c.nombre) === norm(d.calle!) && c.coloniaId === (colonia?.id ?? null))
    if (!calle && !colonia && !d.colonia && this.colonias.length > 0) return invalido('coloniaId', 'Elige la colonia de la calle.')
    let edificio = d.edificioId ? this.edificios.find((e) => e.id === d.edificioId && e.calleId === calle?.id) : d.edificio && calle ? this.edificios.find((e) => e.calleId === calle!.id && edificioNorm(e.nombre) === edificioNorm(d.edificio!)) : undefined
    if (d.edificioId && !edificio) return NO
    if (d.sinEdificio && rol !== 'administrador') return { estado: 403, cuerpo: { codigo: 'SIN_PERMISO', mensaje: 'Solo un administrador puede agregar una casa sin edificio.' } }
    if (!d.sinEdificio && !d.edificioId && !d.edificio?.trim() && calle && this.edificios.some((e) => e.calleId === calle!.id)) return invalido('edificio', 'El edificio es obligatorio.')
    if (d.colonia && !colonia) this.colonias.push(colonia = { id: `o${++this.n}`, nombre: d.colonia.trim() })
    if (!calle) this.calles.push(calle = { id: `cn${++this.n}`, nombre: d.calle!.trim(), claveCorta: norm(d.calle!).replace(/[^a-z0-9]/g, '').toUpperCase().slice(0, 10), coloniaId: colonia?.id ?? null })
    if (d.edificio?.trim() && !edificio) this.edificios.push(edificio = { id: `en${++this.n}`, nombre: d.edificio.trim(), calleId: calle.id })
    const nueva: Unidad = { id: `un${++this.n}`, calleId: calle.id, edificioId: edificio?.id ?? null, interior: d.interior.trim() }
    const clave = this.clave(nueva)
    const existente = this.unidades.find((u) => this.clave(u) === clave)
    if (existente) return { estado: 409, cuerpo: { codigo: 'UNIDAD_DUPLICADA', mensaje: `Ya existe la unidad ${clave}.`, detalles: { existente: { id: existente.id, clave } } } }
    // Una casa en baja con esa clave se reactiva: conserva su id y su historia.
    const otraVez = this.enBaja.find((u) => u.calleId === nueva.calleId && u.edificioId === nueva.edificioId && interiorNorm(u.interior) === interiorNorm(nueva.interior))
    if (otraVez) this.enBaja = this.enBaja.filter((u) => u !== otraVez)
    this.unidades.push(otraVez ?? nueva)
    return { estado: 201, cuerpo: { id: (otraVez ?? nueva).id, clave } }
  }
}

/** Una privada con los cuatro niveles: dos colonias, la misma calle en las dos, una calle sin edificios, una con casas sueltas y una sin colonia. */
export function conColonias(): DomiciliosFalsos {
  const d = new DomiciliosFalsos()
  d.colonias = [{ id: 'azul', nombre: 'Prado Azul' }, { id: 'verde', nombre: 'Prado Verde' }]
  d.calles = [
    { id: 'lucero', nombre: 'Lucero', claveCorta: 'LUCERO', coloniaId: 'azul' }, { id: 'veleta', nombre: 'Veleta', claveCorta: 'VELETA', coloniaId: 'azul' },
    { id: 'cometa', nombre: 'Cometa', claveCorta: 'COMETA', coloniaId: 'azul' }, { id: 'brisa', nombre: 'Brisa', claveCorta: 'BRISA', coloniaId: 'azul' },
    { id: 'lucero2', nombre: 'Lucero', claveCorta: 'LUCERO2', coloniaId: 'verde' }, { id: 'farol', nombre: 'Farol', claveCorta: 'FAROL', coloniaId: null },
  ]
  d.edificios = [
    ...Array.from({ length: 26 }, (_, i) => ({ id: `lucero-${i + 1}`, nombre: `Torre ${i + 1}`, calleId: 'lucero' })),
    ...['Torre 3', 'Torre 5'].map((nombre, i) => ({ id: `veleta-${i}`, nombre, calleId: 'veleta' })),
    { id: 'lucero2-1', nombre: 'Torre 1', calleId: 'lucero2' }, { id: 'lucero2-2', nombre: 'Torre 2', calleId: 'lucero2' },
  ]
  d.unidades = [
    ...d.edificios.flatMap((e) => ['101', '102', '203', '204'].map((interior, i) => ({ id: `${e.id}-${interior}`, calleId: e.calleId, edificioId: e.id, interior, ocupada: i === 1 }))),
    ...['1', '2', '12'].map((x) => ({ id: `brisa-${x}`, calleId: 'brisa', edificioId: null, interior: x })),
    ...['7', '8'].map((x) => ({ id: `veleta-casa-${x}`, calleId: 'veleta', edificioId: null, interior: x })),
    { id: 'farol-9', calleId: 'farol', edificioId: null, interior: '9' },
  ]
  return d
}

/** Una privada de calle y casa, sin colonias ni edificios. */
export function soloCalleYCasa(): DomiciliosFalsos {
  const d = new DomiciliosFalsos()
  d.calles = [{ id: 'c1', nombre: 'Calle Uno', claveCorta: 'UNO', coloniaId: null }, { id: 'c2', nombre: 'Calle Dos', claveCorta: 'DOS', coloniaId: null }]
  d.edificios = []
  d.unidades = Array.from({ length: 20 }, (_, i) => ({ id: `dos-${i + 1}`, calleId: 'c2', edificioId: null, interior: `Casa ${i + 1}`, ocupada: i % 2 === 1 }))
  return d
}

/** El departamento libre del escenario (UNO-A-102). La calle y la torre son las únicas y se llenan solas. */
export async function elegirDomicilio(page: Page) {
  await page.getByRole('combobox', { name: 'Departamento o casa', exact: true }).fill('102')
  await page.getByRole('option', { name: /^102/ }).click()
}

/** Para Configuración › Domicilios (SCRUM-88): tres colonias, «Farol» en dos de ellas con edificios del mismo nombre, y casi todo con alguien viviendo. */
export function paraConfigurar(): DomiciliosFalsos {
  const d = new DomiciliosFalsos()
  d.colonias = [{ id: 'lomas', nombre: 'Lomas de Papel' }, { id: 'picado', nombre: 'Papel Picado' }, { id: 'azul', nombre: 'Prado Azul' }]
  const calle = (id: string, nombre: string, coloniaId: string, torres: number) => {
    d.calles.push({ id, nombre, claveCorta: id.toUpperCase().slice(0, 10), coloniaId })
    for (let t = 1; t <= torres; t++) d.edificios.push({ id: `${id}-${t}`, nombre: `Torre ${t}`, calleId: id, dentro: t !== 5 })
  }
  d.calles = []
  d.edificios = []
  for (const [id, nombre, colonia, torres] of [['acuarela', 'Acuarela', 'lomas', 2], ['caracol', 'Caracol', 'lomas', 1], ['farol2', 'Farol', 'lomas', 3], ['mosaico', 'Mosaico', 'lomas', 1], ['brujula', 'Brújula', 'azul', 3], ['cometa', 'Cometa', 'azul', 12], ['farol', 'Farol', 'azul', 7], ['lucero', 'Lucero', 'azul', 4], ['molino', 'Molino', 'azul', 0]] as const) calle(id, nombre, colonia, torres)
  d.edificios.push({ id: 'molino-a', nombre: 'Edificio A', calleId: 'molino' })
  // Torre 5 está vacía; en las demás vive alguien en el 102 y el 301.
  d.unidades = d.edificios.flatMap((e) => ['101', '102', '201', '202', '301'].map((interior) => ({ id: `${e.id}-${interior}`, calleId: e.calleId, edificioId: e.id, interior, ocupada: e.nombre !== 'Torre 5' && (interior === '102' || interior === '301') })))
  // Lo que pasa a Molino o a Torre 12 no se repite si no se pide.
  for (const u of d.unidades) if (u.edificioId === 'molino-a') u.interior = `A${u.interior}`
  d.unidades.push(...['7', '8'].map((x) => ({ id: `brujula-casa-${x}`, calleId: 'brujula', edificioId: null, interior: x })))
  return d
}
