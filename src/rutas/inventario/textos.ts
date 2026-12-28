import type { components } from '../../api/tipos'
import { formatoFechaHora } from '../../lib/formato'

// Spec 041: textos y reglas del inventario de TAGs. Lógica pura, sin React. Qué se puede hacer con un TAG lo dice la API (`acciones`).

export type TagInventario = components['schemas']['TagInventarioDto']
export type Detalle = components['schemas']['TagInventarioDetalleDto']
export type EstadoInventario = TagInventario['estado']
export type Accion = Detalle['acciones'][number]
export type MotivoBloqueo = NonNullable<TagInventario['motivoBloqueo']>
export type Bloque = components['schemas']['BloqueAgregadoDto']
export type Revision = components['schemas']['VistaPreviaBloqueDto']
type Totales = components['schemas']['TotalesInventarioDto']

export const ESTADO: Record<EstadoInventario, string> = { libre: 'Libre', en_uso: 'En uso', no_devuelto: 'No devuelto', bloqueado: 'Bloqueado' }
export const MOTIVO: Record<MotivoBloqueo, string> = { perdido: 'Perdido', robado: 'Robado', danado: 'Dañado' }

/** Los totales son el filtro. */
export const FILTROS: { estado: EstadoInventario | null; etiqueta: string; total: keyof Totales }[] = [
  { estado: null, etiqueta: 'Todos', total: 'todos' },
  { estado: 'libre', etiqueta: 'Libres', total: 'libres' },
  { estado: 'en_uso', etiqueta: 'En uso', total: 'enUso' },
  { estado: 'no_devuelto', etiqueta: 'No devueltos', total: 'noDevueltos' },
  { estado: 'bloqueado', etiqueta: 'Bloqueados', total: 'bloqueados' },
]

export const miles = (n: number): string => n.toLocaleString('es-MX')
export const nTags = (n: number): string => `${miles(n)} ${n === 1 ? 'TAG' : 'TAGs'}`
export const soloDigitos = (s: string): string => s.replace(/\D/g, '')
/** "5 dic 2026", en la zona de la privada. */
export const diaDe = (instante: string): string => formatoFechaHora(instante).split(',')[0]!

// ---------- Lista ----------

export const POR_PAGINA = 50
/** Con menos dígitos la API no busca. */
export const MINIMO_DE_BUSQUEDA = 4

export interface Consulta { estado: EstadoInventario | null; q: string; pagina: number }

/** Filtro, búsqueda y página de la URL; lo que no existe se ignora. */
export function consultaDe(p: URLSearchParams): Consulta {
  const estado = p.get('estado')
  const pagina = Number(p.get('pagina'))
  return {
    estado: FILTROS.find((f) => f.estado !== null && f.estado === estado)?.estado ?? null,
    q: (p.get('q') ?? '').replace(/\D/g, '').slice(0, 8),
    pagina: Number.isInteger(pagina) && pagina > 1 ? pagina : 1,
  }
}
export function urlDe({ estado, q, pagina }: Consulta): string {
  const p = new URLSearchParams({ ...(estado ? { estado } : {}), ...(q ? { q } : {}), ...(pagina > 1 ? { pagina: String(pagina) } : {}) })
  return p.toString()
}
/** "1–50 de 250 TAGs"; si caben en una página, "7 TAGs". */
export function textoDePagina(x: { cantidad: number; pagina: number; tamano: number }): string {
  if (x.cantidad <= x.tamano) return nTags(x.cantidad)
  const desde = (x.pagina - 1) * x.tamano + 1
  return `${miles(desde)}–${miles(Math.min(x.pagina * x.tamano, x.cantidad))} de ${nTags(x.cantidad)}`
}

// ---------- Detalle ----------

/** Lo que se dice bajo el número. */
export function situacion(t: Detalle): string {
  const dia = diaDe(t.desde)
  switch (t.estado) {
    // Spec 049: nadie lo ha tenido en la mano. La API deja de mandar la fecha en cuanto se entrega o lo trae un paquete.
    case 'libre': return t.generadoEn ? `Se puede vender. Se generó con el inventario base el ${diaDe(t.generadoEn)}: antes de venderlo, confirma que lo tienes.` : `Se puede vender. Está libre desde el ${dia}.`
    case 'en_uso': return `Lo tiene ${t.persona?.nombre ?? 'otra persona'} desde el ${dia}.`
    case 'no_devuelto': return `${t.persona ? `Lo tuvo ${t.persona.nombre}. ` : ''}Nadie ha marcado que lo devolvió.`
    case 'bloqueado': return `${t.motivoBloqueo ? `${MOTIVO[t.motivoBloqueo]}. ` : ''}${t.cambio ? `Lo bloqueó ${t.cambio.nombre} el ${diaDe(t.cambio.en)}.` : `Está bloqueado desde el ${dia}.`}`
  }
}
export function comoTermino(a: Detalle['asignaciones'][number]): string {
  if (a.fin === 'LO_TIENE') return 'Lo tiene'
  if (a.fin === 'DEVUELTO') return 'Devuelto'
  return a.motivo ? `Cancelado: ${a.motivo}` : 'Cancelado'
}
/** A quién regresa un TAG que se marcó devuelto por error: el último que lo tuvo. */
export const quienLoTenia = (t: Detalle): string => t.asignaciones[0]?.nombre ?? 'quien lo tuvo'

export const BOTON: Record<Accion, string> = { devolver: 'Marcar devuelto', no_devuelto: 'No estaba devuelto', bloquear: 'Bloquear', desbloquear: 'Quitar bloqueo' }
/** A dónde lleva cada acción: con esto se sabe si una respuesta que se perdió sí se guardó. */
export const DESTINO: Record<Accion, EstadoInventario> = { devolver: 'libre', no_devuelto: 'no_devuelto', bloquear: 'bloqueado', desbloquear: 'libre' }
export function avisoDe(accion: Accion, t: Detalle): string {
  switch (accion) {
    case 'devolver': return `TAG ${t.numero} devuelto. Queda Libre.`
    case 'no_devuelto': return `TAG ${t.numero} corregido. Queda No devuelto, de ${quienLoTenia(t)}.`
    case 'bloquear': return `TAG ${t.numero} bloqueado.`
    case 'desbloquear': return `TAG ${t.numero} sin bloqueo. Queda Libre.`
  }
}

// ---------- Bloques ----------

export const TOPE_BLOQUE = 1000
export interface ErroresDeBloque { primero?: string; cantidad?: string }
export function erroresDeBloque(primero: string, cantidad: string): ErroresDeBloque {
  const n = Number(cantidad)
  return {
    ...(primero.length === 8 ? {} : { primero: primero ? 'Faltan dígitos: un TAG tiene 8.' : 'Escribe el primer número.' }),
    ...(cantidad === '' ? { cantidad: 'Escribe cuántos son.' } : n < 1 || n > TOPE_BLOQUE ? { cantidad: 'De 1 a 1,000.' } : {}),
  }
}
/** Hasta 10 números, los que manda la API, "y N más". */
export function registrados(r: Pick<Revision, 'numerosRegistrados' | 'yaRegistrados'>): string {
  const mas = r.yaRegistrados - r.numerosRegistrados.length
  return `${r.numerosRegistrados.join(', ')}${mas > 0 ? ` y ${miles(mas)} más` : ''}`
}
/** Los que quedan Libres con el bloque: los nuevos y los que ya había generado el inventario base (spec 049). */
export const libresDe = (r: Pick<Revision, 'nuevos' | 'generados'>): number => r.nuevos + (r.generados || 0)
/** Sin ninguno Libre, el bloque solo registra números que ya tiene alguien. */
export const botonDeAgregar = (r: Pick<Revision, 'nuevos' | 'generados' | 'enUsoSinRegistrar'>): string => (libresDe(r) > 0 ? `Agregar ${nTags(libresDe(r))}` : `Registrar ${nTags(r.enUsoSinRegistrar)}`)
