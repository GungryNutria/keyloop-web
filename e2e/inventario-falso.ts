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
  /** Spec 049: lo generó un inventario base y ningún paquete lo ha traído. */
  generado: boolean
  cambio: Esquemas['CambioInventarioDto'] | null
  /** La más reciente primero. */
  asignaciones: Asignacion[]
}
type EntradaDeBase = Esquemas['BaseDto']
const TEXTO: Record<Motivo, string> = { perdido: 'perdido', robado: 'robado', danado: 'dañado' }
const no = (estado: number, codigo: string, mensaje: string): Respuesta => ({ estado, cuerpo: { codigo, mensaje } })
const ok = (cuerpo: unknown, estado = 200): Respuesta => ({ estado, cuerpo })
const NUMEROS = (n: number) => String(n).padStart(8, '0')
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
  /** Spec 049: números que ya tiene otra privada; se saltan. */
  deOtraPrivada = new Set<string>()
  /** Cuerpos de `POST /inventario/base`, con su llave. */
  bases: { cuerpo: unknown; llave: string }[] = []
  /** La siguiente creación se guarda, pero su respuesta se pierde. */
  pierdeBase = false

  poner(numero: string, x: Partial<Plastico> = {}) {
    this.tags.set(numero, { estado: 'libre', motivo: null, desde: '2026-11-01T18:00:00.000Z', bloque: null, generado: false, cambio: null, asignaciones: [], ...x })
    return this
  }
  private sinUsar = (t: Plastico | undefined) => !!t && t.generado && t.estado === 'libre' && t.asignaciones.length === 0
  ponerBloque(id: string, primero: string, cantidad: number, en: string) {
    let generados = 0
    for (let i = 0; i < cantidad; i++) {
      const n = mas(primero, i)
      const t = this.tags.get(n)
      if (!t) this.poner(n, { bloque: id, desde: en })
      else if (this.sinUsar(t)) {
        // El paquete trae uno que ya se había generado: pasa a ser suyo.
        this.bloques.find((b) => b.id === t.bloque)!.pasados++
        Object.assign(t, { bloque: id, generado: false })
        generados++
      }
    }
    const agregados = [...this.tags.values()].filter((t) => t.bloque === id).length
    this.bloques.unshift({ id, tipo: 'bloque', primero, ultimo: mas(primero, cantidad - 1), agregados, rellenados: 0, generados, pasados: 0, en, por: { id: 'u3', nombre: 'super.norte' }, quitados: 0, deshechoEn: null })
    return this
  }

  private persona(t: Plastico) {
    const a = t.asignaciones[0]
    return a && (t.estado === 'en_uso' || t.estado === 'no_devuelto') ? { titularId: a.titularId, nombre: a.nombre } : null
  }
  private fila(numero: string, t: Plastico) {
    return { numero, estado: t.estado, motivoBloqueo: t.motivo, persona: this.persona(t), desde: t.desde, origen: t.generado ? 'generado' : t.bloque ? 'bloque' : 'importacion', generadoEn: this.sinUsar(t) ? t.desde : null }
  }
  private detalle(numero: string): Respuesta {
    const t = this.tags.get(numero)
    if (!t) return no(404, 'NO_ENCONTRADO', 'No se encontró lo que buscas.')
    const acciones: Accion[] = t.estado === 'libre' ? [...(t.asignaciones.length ? ['no_devuelto' as const] : []), 'bloquear'] : t.estado === 'no_devuelto' ? ['devolver', 'bloquear'] : t.estado === 'bloqueado' ? ['desbloquear'] : []
    return ok({ ...this.fila(numero, t), cambio: t.cambio, acciones, asignaciones: t.asignaciones })
  }
  private bloque(b: InventarioFalso['bloques'][number]) {
    const porQuitar = [...this.tags.values()].filter((t) => t.bloque === b.id && t.estado === 'libre' && t.asignaciones.length === 0).length
    return { ...b, porQuitar, seQuedan: b.agregados - b.quitados - porQuitar - b.pasados }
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

  atender(metodo: string, url: URL, cuerpo: () => unknown, llave: string, quien: string, ahora: string, administra: boolean): Respuesta | undefined {
    const ruta = url.pathname.replace('/api/v1/inventario', '')
    if (ruta === '/tags') return this.listar(url.searchParams)
    const uno = /^\/tags\/(\d+)$/.exec(ruta)
    if (uno) return this.detalle(uno[1]!)
    const estado = /^\/tags\/(\d+)\/estado$/.exec(ruta)
    if (estado) return this.cambiar(estado[1]!, cuerpo() as { accion: Accion; motivo?: Motivo }, quien, ahora)
    if (ruta === '/bloques' && metodo === 'GET') {
      const ultimo = this.bloques.find((b) => b.tipo === 'bloque' && !b.deshechoEn && b.agregados > 0)
      return ok({ items: this.bloques.map((b) => this.bloque(b)), siguienteNumero: ultimo ? mas(ultimo.ultimo, 1) : null })
    }
    if (ruta === '/bloques/vista-previa') return this.vistaPrevia(cuerpo() as { primero: string; cantidad: number })
    if (ruta === '/bloques') return this.crear(cuerpo() as { primero: string; cantidad: number; nuevosEsperados: number }, llave, ahora)
    if (ruta.startsWith('/base')) {
      if (!administra) return no(403, 'SIN_PERMISO', 'No tienes permiso para esta acción.')
      return ruta === '/base' ? this.crearBase(cuerpo() as EntradaDeBase & { nuevosEsperados: number }, llave, ahora) : this.vistaDeBase(cuerpo() as EntradaDeBase).respuesta
    }
    const deshacer = /^\/bloques\/([^/]+)\/deshacer$/.exec(ruta)
    if (!deshacer) return undefined
    const b = this.bloques.find((x) => x.id === deshacer[1])!
    if (b.tipo === 'base' && !administra) return no(403, 'SIN_PERMISO', 'No tienes permiso para esta acción.')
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
    const generados = registrados.filter((n) => this.sinUsar(this.tags.get(n))).length
    const ya = registrados.filter((n) => !this.sinUsar(this.tags.get(n)))
    if (ya.length === cantidad) return no(422, 'BLOQUE_SIN_NUEVOS', 'Esos TAGs ya están registrados. No hace falta agregarlos.')
    return ok({ primero, ultimo: mas(primero, cantidad - 1), cantidad, nuevos: cantidad - registrados.length, generados, enUsoSinRegistrar: 0, yaRegistrados: ya.length, numerosRegistrados: ya.slice(0, 10) })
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

  /** Como `planearBase` de keyloop-api (core/inventario.ts), sin los retirados. */
  private vistaDeBase({ siguientes = 2000, desde }: EntradaDeBase): { respuesta: Respuesta; numeros: string[]; vista?: Esquemas['VistaPreviaBaseDto'] } {
    const todos = [...this.tags.keys()].sort()
    const reales = todos.filter((n) => !this.tags.get(n)!.generado)
    const sugerido = reales.length ? mas(reales.at(-1)!, 1) : null
    const primero = desde ?? sugerido
    if (!primero) return { respuesta: no(422, 'INVENTARIO_VACIO', 'Todavía no hay TAGs en el inventario. Escribe desde qué número generar.'), numeros: [] }
    if (Number(primero) + siguientes - 1 > 99_999_999) return { respuesta: no(422, 'BLOQUE_FUERA_DE_RANGO', 'Pasa de 99999999.'), numeros: [] }
    const tramo = Array.from({ length: siguientes }, (_, i) => mas(primero, i))
    const generados = tramo.filter((n) => !this.tags.has(n) && !this.deOtraPrivada.has(n))
    const vivos = [...new Set([...todos, ...tramo])].map(Number).sort((a, b) => a - b)
    const huecos: string[][] = []
    let ajenos = tramo.filter((n) => !this.tags.has(n)).length - generados.length
    for (let i = 1; i < vivos.length; i++) {
      const faltan = vivos[i]! - vivos[i - 1]! - 1
      if (faltan < 1 || faltan > 100) continue
      const hueco = Array.from({ length: faltan }, (_, k) => NUMEROS(vivos[i - 1]! + 1 + k))
      ajenos += hueco.filter((n) => this.deOtraPrivada.has(n)).length
      huecos.push(hueco.filter((n) => !this.deOtraPrivada.has(n)))
    }
    const rellenados = huecos.flat()
    const vista = {
      registrados: todos.length, ultimoRegistrado: reales.at(-1) ?? null, desdeSugerido: sugerido, huecos: huecos.filter((h) => h.length > 0).length, rellenados: rellenados.length, siguientes,
      primero: tramo[0] ?? null, ultimo: tramo.at(-1) ?? null, yaRegistrados: tramo.filter((n) => this.tags.has(n)).length, enOtraPrivada: ajenos, nuevos: rellenados.length + generados.length,
    }
    const respuesta = vista.nuevos === 0 ? { estado: 422, cuerpo: { codigo: 'BASE_SIN_NUEVOS', mensaje: 'Esos números ya están en el inventario. No hay números nuevos.', detalles: vista } } : ok(vista)
    return { respuesta, numeros: [...rellenados, ...generados].sort(), vista }
  }
  private crearBase(d: EntradaDeBase & { nuevosEsperados: number }, llave: string, en: string): Respuesta {
    this.bases.push({ cuerpo: d, llave })
    const previo = this.llaves.get(llave)
    if (previo) return ok(this.bloque(this.bloques.find((b) => b.id === previo)!), 201)
    const { respuesta, numeros, vista } = this.vistaDeBase(d)
    if (respuesta.estado !== 200) return respuesta
    if (vista!.nuevos !== d.nuevosEsperados) return no(409, 'INVENTARIO_CAMBIO', 'El inventario cambió. Revisa de nuevo.')
    const id = `base-${this.bloques.length + 1}`
    for (const n of numeros) this.poner(n, { bloque: id, generado: true, desde: en })
    this.bloques.unshift({ id, tipo: 'base', primero: numeros[0]!, ultimo: numeros.at(-1)!, agregados: numeros.length, rellenados: vista!.rellenados, generados: 0, pasados: 0, en, por: { id: 'u4', nombre: 'admin.demo' }, quitados: 0, deshechoEn: null })
    this.llaves.set(llave, id)
    if (this.pierdeBase) { this.pierdeBase = false; return { estado: 0, cuerpo: null } }
    return ok(this.bloque(this.bloques[0]!), 201)
  }
}
