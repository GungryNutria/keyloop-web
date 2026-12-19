import type { components, operations } from '../../api/tipos'
import { formatoFechaHora } from '../../lib/formato'

// Spec 016: historial del titular (UX-D2 a UX-D9 de docs/diseno/016/spec/01-historial.md). Lógica pura, sin React.

export type Movimiento = components['schemas']['MovimientoDto']
export type Filtro = NonNullable<NonNullable<operations['TitularesController_historialDe_v1']['parameters']['query']>['tipo']>
export type Vista = 'ficha' | 'historial'

export const TAMANO_HISTORIAL = 25

export const FILTROS: { valor: Filtro; etiqueta: string }[] = [
  { valor: 'todos', etiqueta: 'Todos' },
  { valor: 'titular', etiqueta: 'Titular' },
  { valor: 'tags', etiqueta: 'TAGs' },
  { valor: 'tickets', etiqueta: 'Tickets' },
  { valor: 'documentos', etiqueta: 'Documentos' },
]

const ETIQUETA_TIPO: Record<Movimiento['tipo'], string> = { titular: 'Titular', tags: 'TAG', tickets: 'Ticket', documentos: 'Documento' }
const NOMBRE_EN_VACIO: Record<Movimiento['tipo'], string> = { titular: 'titular', tags: 'TAGs', tickets: 'tickets', documentos: 'documentos' }

/** Etiqueta neutra de la fila (UX-D6): Titular, TAG, Ticket o Documento. */
export const etiquetaTipo = (tipo: Movimiento['tipo']) => ETIQUETA_TIPO[tipo]

// `sistema` (spec 017, D-5: la migración fin-sacado) está en el contrato; un autor que la web no conoce se lee neutro, sin romper la fila.
// Spec 021 (D-5): el job de avisos firma como `recordatorios` y se lee «Sistema».
const AUTOR_SIN_USUARIO: Record<string, string> = { residente: 'App del residente', sistema: 'Sistema', recordatorios: 'Sistema' }
export const AUTOR_DESCONOCIDO = 'Origen no identificado'

/** Autor de la fila: el nombre del usuario, la app del residente, el sistema o, si el autor es nuevo, un texto neutro. */
export function quienLoHizo(m: Movimiento): string {
  const autor: string = m.autor
  if (autor === 'usuario') return m.usuario?.nombre || '—'
  return AUTOR_SIN_USUARIO[autor] ?? AUTOR_DESCONOCIDO
}

export const autorizoTexto = (m: Movimiento) => (m.autorizo ? `Autorizó: ${m.autorizo.nombre}` : null)

export const motivoTexto = (m: Movimiento) => (m.motivo ? `Motivo: ${m.motivo}` : null)

/** Segunda línea del estado vacío (UX-D9). */
export const textoVacio = (filtro: Filtro) =>
  filtro === 'todos' ? 'Este titular todavía no tiene movimientos.' : `Este titular no tiene movimientos de ${NOMBRE_EN_VACIO[filtro]}.`

export const paginas = (cantidad: number, tamano = TAMANO_HISTORIAL) => Math.max(1, Math.ceil(cantidad / tamano))

const movimientos = (n: number) => `${n} ${n === 1 ? 'movimiento' : 'movimientos'}`

/** Conteo del pie (UX-D8): "1–25 de 48 movimientos"; con una sola página, solo "3 movimientos". */
export function textoConteo(pagina: number, cantidad: number, tamano = TAMANO_HISTORIAL) {
  if (cantidad <= tamano) return movimientos(cantidad)
  const desde = (pagina - 1) * tamano + 1
  const hasta = Math.min(pagina * tamano, cantidad)
  return `${desde}–${hasta} de ${movimientos(cantidad)}`
}

/** Pie a 360 px: "Página 1 de 2 · 48 movimientos". */
export const textoPaginaMovil = (pagina: number, cantidad: number, tamano = TAMANO_HISTORIAL) =>
  `Página ${pagina} de ${paginas(cantidad, tamano)} · ${movimientos(cantidad)}`

/** Nota del encabezado (UX-D4). `primerRegistro` es un instante ISO: se lee como día de la privada. */
export const notaDeRegistro = (primerRegistro: string | null, zona: string) =>
  primerRegistro ? `Registrado desde ${formatoFechaHora(primerRegistro, zona).split(',')[0]} · Hora de la privada` : 'Hora de la privada'

// --- Estado en la URL (UX-D3): ?vista=historial&tipo=&pagina= ---

/** Sin permiso (`bitacora.ver`) siempre es la ficha, aunque la URL pida el historial (AC-2). */
export const vistaDe = (params: URLSearchParams, supervisa: boolean): Vista =>
  supervisa && params.get('vista') === 'historial' ? 'historial' : 'ficha'

export const filtroDe = (params: URLSearchParams): Filtro => FILTROS.find((f) => f.valor === params.get('tipo'))?.valor ?? 'todos'

export function paginaDe(params: URLSearchParams): number {
  const n = Number(params.get('pagina'))
  return Number.isInteger(n) && n >= 1 ? n : 1
}

/** A la ficha se vuelve sin filtro ni página; al historial se entra en "Todos", página 1. */
export function conVista(params: URLSearchParams, vista: Vista): URLSearchParams {
  const p = new URLSearchParams(params)
  p.delete('tipo')
  p.delete('pagina')
  if (vista === 'historial') p.set('vista', 'historial')
  else p.delete('vista')
  return p
}

/** Cambiar de filtro reinicia la página (AC-3). */
export function conFiltro(params: URLSearchParams, filtro: Filtro): URLSearchParams {
  const p = new URLSearchParams(params)
  if (filtro === 'todos') p.delete('tipo')
  else p.set('tipo', filtro)
  p.delete('pagina')
  return p
}

export function conPagina(params: URLSearchParams, pagina: number): URLSearchParams {
  const p = new URLSearchParams(params)
  if (pagina <= 1) p.delete('pagina')
  else p.set('pagina', String(pagina))
  return p
}

/**
 * `?pagina=` escrito a mano: si no es un entero válido se quita (página 1) y, ya conocido el total, si se pasa se lleva a la
 * última. Devuelve los parámetros corregidos, o `null` si la URL ya está bien.
 */
export function paginaCorregida(params: URLSearchParams, total: number | null): URLSearchParams | null {
  const cruda = params.get('pagina')
  if (cruda === null) return null
  const pagina = total === null ? paginaDe(params) : Math.min(paginaDe(params), total)
  return pagina > 1 && cruda === String(pagina) ? null : conPagina(params, pagina)
}
