import type { components } from '../src/api/tipos'

// Spec 041: el inventario como lo lleva keyloop-api (core/inventario.ts e inventario.service.ts). Datos ficticios.

type Esquemas = components['schemas']
type Asignacion = Esquemas['AsignacionDto']
type Motivo = NonNullable<Esquemas['TagInventarioDto']['motivoBloqueo']>
type Accion = Esquemas['CambiarEstadoInventarioDto']['accion']
export type Respuesta = { estado: number; cuerpo: unknown }

interface Plastico {
  estado: Esquemas['TagInventarioDto']['estado']
  motivo: Motivo | null
  desde: string
  bloque: string | null
  cambio: Esquemas['CambioInventarioDto'] | null
  /** La más reciente primero. */
  asignaciones: Asignacion[]
}
const TEXTO: Record<Motivo, string> = { perdido: 'perdido', robado: 'robado', danado: 'dañado' }
const no = (estado: number, codigo: string, mensaje: string): Respuesta => ({ estado, cuerpo: { codigo, mensaje } })
const ok = (cuerpo: unknown, estado = 200): Respuesta => ({ estado, cuerpo })
const mas = (n: string, k: number) => String(Number(n) + k).padStart(8, '0')

export const asignacion = (titularId: string, nombre: string, desde: string, x: Partial<Asignacion> = {}): Asignacion =>
  ({ tagId: `${titularId}-${desde}`, titularId, nombre, desde: `${desde}T18:00:00.000Z`, hasta: null, fin: 'LO_TIENE', motivo: null, ...x })

export class InventarioFalso {
  readonly tags = new Map<string, Plastico>()
  bloques: (Omit<Esquemas['BloqueAgregadoDto'], 'porQuitar' | 'seQuedan'>)[] = []
  /** Sin esto, un número que nadie registró se vende como antes de la 041 (los e2e que no hablan del inventario). */
  exige = false
  /** Cuerpos de los cambios de estado y de las altas de bloque, con su llave. */
  cambios: { numero: string; cuerpo: unknown }[] = []
  altas: { cuerpo: unknown; llave: string }[] = []
  private readonly llaves = new Map<string, string>()

  poner(numero: string, x: Partial<Plastico> = {}) {
    this.tags.set(numero, { estado: 'libre', motivo: null, desde: '2026-11-01T18:00:00.000Z', bloque: null, cambio: null, asignaciones: [], ...x })
    return this
  }
  ponerBloque(id: string, primero: string, cantidad: number, en: string) {
    for (let i = 0; i < cantidad; i++) if (!this.tags.has(mas(primero, i))) this.poner(mas(primero, i), { bloque: id, desde: en })
    const agregados = [...this.tags.values()].filter((t) => t.bloque === id).length
    this.bloques.unshift({ id, primero, ultimo: mas(primero, cantidad - 1), agregados, en, por: { id: 'u3', nombre: 'super.norte' }, quitados: 0, deshechoEn: null })
    return this
  }

  private persona(t: Plastico) {
    const a = t.asignaciones[0]
    return a && (t.estado === 'en_uso' || t.estado === 'no_devuelto') ? { titularId: a.titularId, nombre: a.nombre } : null
  }
  private fila(numero: string, t: Plastico) {
    return { numero, estado: t.estado, motivoBloqueo: t.motivo, persona: this.persona(t), desde: t.desde }
  }
  private detalle(numero: string): Respuesta {
    const t = this.tags.get(numero)
    if (!t) return no(404, 'NO_ENCONTRADO', 'No se encontró lo que buscas.')
    const acciones: Accion[] = t.estado === 'libre' ? [...(t.asignaciones.length ? ['no_devuelto' as const] : []), 'bloquear'] : t.estado === 'no_devuelto' ? ['devolver', 'bloquear'] : t.estado === 'bloqueado' ? ['desbloquear'] : []
    return ok({ ...this.fila(numero, t), cambio: t.cambio, acciones, asignaciones: t.asignaciones })
  }
  private bloque(b: InventarioFalso['bloques'][number]) {
    const porQuitar = [...this.tags.values()].filter((t) => t.bloque === b.id && t.estado === 'libre' && t.asignaciones.length === 0).length
    return { ...b, porQuitar, seQuedan: b.agregados - b.quitados - porQuitar }
  }

  /** `GET /tags/libres`: los Libres que empiezan con `q`, en orden, hasta `limite` (20 por omisión), con el total que coincide. */
  libres(q: URLSearchParams): Respuesta {
    const prefijo = q.get('q') ?? ''
    const limite = Number(q.get('limite') ?? 20)
    const todos = [...this.tags].filter(([n, t]) => t.estado === 'libre' && n.startsWith(prefijo)).map(([n]) => n).sort()
    return ok({ items: todos.slice(0, limite).map((numero) => ({ numero })), total: todos.length, limite })
  }

  /** `GET /tags/disponibilidad`; `reutilizable`: lo canceló la anulación del ticket al que sustituye el cobro. */
  disponibilidad(numero: string, gestiona: boolean, dueno: { titularId: string; nombre: string } | null, reutilizable: boolean): Respuesta {
    const t = this.tags.get(numero)
    const estado = reutilizable ? 'NO_DEVUELTO' : t ? ({ libre: 'LIBRE', en_uso: 'EN_USO', no_devuelto: 'NO_DEVUELTO', bloqueado: 'BLOQUEADO' } as const)[t.estado] : dueno ? 'EN_USO' : this.exige ? 'NO_REGISTRADO' : 'LIBRE'
    const persona = t ? this.persona(t) : dueno
    const disponible = estado === 'LIBRE' || reutilizable
    const mensaje = disponible ? null : {
      LIBRE: null,
      EN_USO: `El TAG ${numero} ya existe y es de ${persona?.nombre}.`,
      NO_REGISTRADO: `El TAG ${numero} no está en el inventario. ${gestiona ? 'Agrégalo en Inventario.' : 'Pide a un supervisor que lo agregue.'}`,
      NO_DEVUELTO: `El TAG ${numero} lo tuvo ${persona?.nombre} y no está marcado como devuelto. Si ya lo tienes, ${gestiona ? 'márcalo en Inventario.' : 'avisa a un supervisor.'}`,
      BLOQUEADO: `El TAG ${numero} está bloqueado (${t?.motivo && TEXTO[t.motivo]}). Usa otro.`,
    }[estado]
    return ok({ numero, disponible, estado, persona, motivoBloqueo: t?.motivo ?? null, mensaje })
  }

  atender(metodo: string, url: URL, cuerpo: () => unknown, llave: string, quien: string, ahora: string): Respuesta | undefined {
    const ruta = url.pathname.replace('/api/v1/inventario', '')
    if (ruta === '/tags') return this.listar(url.searchParams)
    const uno = /^\/tags\/(\d+)$/.exec(ruta)
    if (uno) return this.detalle(uno[1]!)
    const estado = /^\/tags\/(\d+)\/estado$/.exec(ruta)
    if (estado) return this.cambiar(estado[1]!, cuerpo() as { accion: Accion; motivo?: Motivo }, quien, ahora)
    if (ruta === '/bloques' && metodo === 'GET') {
      const ultimo = this.bloques.find((b) => !b.deshechoEn && b.agregados > 0)
      return ok({ items: this.bloques.map((b) => this.bloque(b)), siguienteNumero: ultimo ? mas(ultimo.ultimo, 1) : null })
    }
    if (ruta === '/bloques/vista-previa') return this.vistaPrevia(cuerpo() as { primero: string; cantidad: number })
    if (ruta === '/bloques') return this.crear(cuerpo() as { primero: string; cantidad: number; nuevosEsperados: number }, llave, ahora)
    const deshacer = /^\/bloques\/([^/]+)\/deshacer$/.exec(ruta)
    if (!deshacer) return undefined
    const b = this.bloques.find((x) => x.id === deshacer[1])!
    const quitados = this.bloque(b).porQuitar
    if (quitados === 0) return no(409, 'BLOQUE_SIN_LIBRES', 'De este bloque ya no queda ninguno por quitar.')
    for (const [n, t] of this.tags) if (t.bloque === b.id && t.estado === 'libre' && t.asignaciones.length === 0) this.tags.delete(n)
    Object.assign(b, { quitados: b.quitados + quitados, deshechoEn: ahora })
    return ok({ id: b.id, quitados, seQuedaron: b.agregados - b.quitados })
  }

  private listar(q: URLSearchParams): Respuesta {
    const todos = [...this.tags].sort(([a], [b]) => a.localeCompare(b))
    const de = (e: string) => todos.filter(([, t]) => t.estado === e).length
    const [pagina, tamano] = [Number(q.get('pagina') ?? 1), Number(q.get('tamano') ?? 50)]
    const filas = todos.filter(([n, t]) => (!q.get('estado') || t.estado === q.get('estado')) && n.endsWith(q.get('q') ?? ''))
    return ok({
      items: filas.slice((pagina - 1) * tamano, pagina * tamano).map(([n, t]) => this.fila(n, t)), cantidad: filas.length, pagina, tamano,
      totales: { todos: todos.length, libres: de('libre'), enUso: de('en_uso'), noDevueltos: de('no_devuelto'), bloqueados: de('bloqueado') },
    })
  }

  private cambiar(numero: string, d: { accion: Accion; motivo?: Motivo }, nombre: string, en: string): Respuesta {
    const t = this.tags.get(numero)!
    this.cambios.push({ numero, cuerpo: d })
    if (t.estado === 'en_uso') return no(422, 'TAG_EN_USO', `El TAG ${numero} está en uso: primero cancélalo en la ficha de la persona.`)
    const a = t.asignaciones[0]
    if (d.accion === 'devolver' && a) a.fin = 'DEVUELTO'
    if (d.accion === 'no_devuelto' && a) a.fin = 'CANCELADO'
    const estado = ({ devolver: 'libre', desbloquear: 'libre', bloquear: 'bloqueado', no_devuelto: 'no_devuelto' } as const)[d.accion]
    Object.assign(t, { estado, motivo: d.accion === 'bloquear' ? d.motivo! : null, desde: en, cambio: { nombre, en } })
    return this.detalle(numero)
  }

  private vistaPrevia({ primero, cantidad }: { primero: string; cantidad: number }): Respuesta {
    const registrados = Array.from({ length: cantidad }, (_, i) => mas(primero, i)).filter((n) => this.tags.has(n))
    if (registrados.length === cantidad) return no(422, 'BLOQUE_SIN_NUEVOS', 'Esos TAGs ya están registrados.')
    return ok({ primero, ultimo: mas(primero, cantidad - 1), cantidad, nuevos: cantidad - registrados.length, enUsoSinRegistrar: 0, yaRegistrados: registrados.length, numerosRegistrados: registrados.slice(0, 10) })
  }
  private crear(d: { primero: string; cantidad: number; nuevosEsperados: number }, llave: string, en: string): Respuesta {
    this.altas.push({ cuerpo: d, llave })
    if (!llave) return no(400, 'VALIDACION', 'Falta la cabecera Idempotency-Key.')
    const previo = this.llaves.get(llave)
    if (previo) return ok(this.bloque(this.bloques.find((b) => b.id === previo)!), 201)
    const v = this.vistaPrevia(d)
    if (v.estado !== 200) return v
    if ((v.cuerpo as { nuevos: number }).nuevos !== d.nuevosEsperados) return no(409, 'BLOQUE_CAMBIO', 'El inventario cambió. Revisa de nuevo.')
    const id = `bloque-${this.bloques.length + 1}`
    this.ponerBloque(id, d.primero, d.cantidad, en)
    this.llaves.set(llave, id)
    return ok(this.bloque(this.bloques[0]!), 201)
  }
}
