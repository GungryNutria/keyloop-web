import type { Page } from '@playwright/test'
import type { components } from '../src/api/tipos'

// Los domicilios de keyloop-api (spec 058, #274): las cuatro listas y `POST /unidades`, con sus reglas. Nombres inventados.

interface Fila { id: string; nombre: string }
interface Calle extends Fila { claveCorta: string; coloniaId: string | null }
interface Edificio extends Fila { calleId: string }
interface Unidad { id: string; calleId: string; edificioId: string | null; interior: string; ocupada?: boolean }
type Respuesta = { estado: number; cuerpo: unknown }

const norm = (x: string) => x.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim()
const edificioNorm = (x: string) => norm(x).replace(/^(torre|edificio|edif\.?|bloque)\s+/, '')
const interiorNorm = (x: string) => norm(x).replace(/^(departamento|depto\.?|dpto\.?|casa|interior|int\.?|numero|num\.?|no\.?|#)\s*/, '').replace(/^0+(?=\d)/, '')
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
  private n = 0

  clave(u: Unidad) {
    const e = this.edificios.find((x) => x.id === u.edificioId)
    return [this.calles.find((c) => c.id === u.calleId)!.claveCorta, e && edificioNorm(e.nombre), interiorNorm(u.interior)].filter(Boolean).join('-').replace(/ /g, '').toUpperCase()
  }

  async responder(metodo: string, url: URL, cuerpo: () => unknown): Promise<Respuesta | undefined> {
    const ruta = url.pathname.replace('/api/v1', '')
    if (this.lenta?.ruta.test(ruta)) await this.lenta.hasta
    const ok = (x: unknown) => ({ estado: 200, cuerpo: x })
    if (metodo === 'POST' && ruta === '/unidades') return this.crear(cuerpo() as components['schemas']['CrearUnidadDto'])
    if (metodo !== 'GET') return undefined
    if (ruta === '/colonias') return ok(this.colonias.map((c) => ({ ...c, calles: this.calles.filter((x) => x.coloniaId === c.id).length })))
    if (ruta === '/calles' && url.searchParams.get('detalle') === 'true') {
      return ok(this.calles.map((c) => ({
        ...c, colonia: this.colonias.find((x) => x.id === c.coloniaId)?.nombre ?? null,
        edificios: this.edificios.filter((x) => x.calleId === c.id).length, unidades: this.unidades.filter((x) => x.calleId === c.id).length,
      })))
    }
    const lista = /^\/calles\/([^/]+)\/(edificios|unidades)$/.exec(ruta)
    if (lista) {
      const calleId = lista[1]!
      if (!this.calles.some((c) => c.id === calleId)) return NO
      const casas = this.unidades.filter((u) => u.calleId === calleId)
      if (lista[2] === 'edificios') {
        return ok({
          edificios: this.edificios.filter((e) => e.calleId === calleId).sort((a, b) => orden(a.nombre, b.nombre)).map((e) => ({ id: e.id, nombre: e.nombre, dentroFraccionamiento: null, unidades: casas.filter((u) => u.edificioId === e.id).length })),
          sinEdificio: casas.filter((u) => !u.edificioId).length,
        })
      }
      const edificioId = url.searchParams.get('edificioId')
      return ok(casas.filter((u) => u.edificioId === edificioId).sort((a, b) => orden(a.interior, b.interior)).map((u) => ({ id: u.id, interior: u.interior, clave: this.clave(u), conResidentes: !!u.ocupada })))
    }
    const una = /^\/unidades\/([^/]+)$/.exec(ruta)
    const u = una && una[1] !== 'u101' && this.unidades.find((x) => x.id === una[1])
    if (u) return ok({ id: u.id, clave: this.clave(u), calle: this.calles.find((c) => c.id === u.calleId)!.nombre, edificio: this.edificios.find((e) => e.id === u.edificioId)?.nombre ?? null, interior: u.interior, titulares: [] })
    return undefined
  }

  private crear(d: components['schemas']['CrearUnidadDto']): Respuesta {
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
    if (!d.edificioId && !d.edificio?.trim() && calle && this.edificios.some((e) => e.calleId === calle!.id)) return invalido('edificio', 'El edificio es obligatorio.')
    if (d.colonia && !colonia) this.colonias.push(colonia = { id: `o${++this.n}`, nombre: d.colonia.trim() })
    if (!calle) this.calles.push(calle = { id: `cn${++this.n}`, nombre: d.calle!.trim(), claveCorta: norm(d.calle!).replace(/[^a-z0-9]/g, '').toUpperCase().slice(0, 10), coloniaId: colonia?.id ?? null })
    if (d.edificio?.trim() && !edificio) this.edificios.push(edificio = { id: `en${++this.n}`, nombre: d.edificio.trim(), calleId: calle.id })
    const nueva: Unidad = { id: `un${++this.n}`, calleId: calle.id, edificioId: edificio?.id ?? null, interior: d.interior.trim() }
    const clave = this.clave(nueva)
    const existente = this.unidades.find((u) => this.clave(u) === clave)
    if (existente) return { estado: 409, cuerpo: { codigo: 'UNIDAD_DUPLICADA', mensaje: `Ya existe la unidad ${clave}.`, detalles: { existente: { id: existente.id, clave } } } }
    this.unidades.push(nueva)
    return { estado: 201, cuerpo: { id: nueva.id, clave } }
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
