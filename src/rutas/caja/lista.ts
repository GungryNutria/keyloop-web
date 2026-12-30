import type { components, operations } from '../../api/tipos'
import { TIPO_TITULAR } from '../titular/datos'

// Spec 056 (E1): la lista de titulares de Caja, sin DOM. Los filtros, el orden y la página van en la dirección; lo buscado, nunca: dejaría nombres de
// personas en el historial de una computadora compartida.

export type TitularDeLista = components['schemas']['TitularFilaDto']
export type PaginaDeTitulares = components['schemas']['PaginaTitularesDto']
type Consulta = NonNullable<operations['TitularesController_listar_v1']['parameters']['query']>
export type EstadoDeFiltro = NonNullable<Consulta['estado']>
export type Tipo = NonNullable<Consulta['tipo']>
export type Orden = NonNullable<Consulta['orden']>

export interface Filtros { estado: EstadoDeFiltro | null; tipo: Tipo | null; orden: Orden; direccion: 'asc' | 'desc' }

export const TAMANO = 25
/** Con menos, la API no busca; con más, la rechaza. */
export const sePuedeListar = (q: string) => q.length >= 2 && q.length <= 100

/** En el orden del diseño. */
export const TIPOS: readonly Tipo[] = ['residente', 'escolar', 'proveedor', 'visita_programada', 'personal_especial']
const ESTADOS: readonly EstadoDeFiltro[] = ['moroso', 'suspendido']
const ORDENES: readonly Orden[] = ['nombre', 'unidad', 'estado']
const uno = <T extends string>(valores: readonly T[], x: string | null): T | null => valores.find((v) => v === x) ?? null

/** Lo que no se conoce se ignora: la dirección se puede escribir a mano. */
export const filtrosDe = (p: URLSearchParams): Filtros => ({
  estado: uno(ESTADOS, p.get('estado')),
  tipo: uno(TIPOS, p.get('tipo')),
  orden: uno(ORDENES, p.get('orden')) ?? 'nombre',
  direccion: p.get('direccion') === 'desc' ? 'desc' : 'asc',
})

/** Cambiar un filtro o el orden regresa a la página 1; lo que va por omisión no se escribe. */
export function conFiltros(p: URLSearchParams, cambio: Partial<Filtros>): URLSearchParams {
  const f = { ...filtrosDe(p), ...cambio }
  return new URLSearchParams([
    ...(f.estado ? [['estado', f.estado]] : []), ...(f.tipo ? [['tipo', f.tipo]] : []),
    ...(f.orden !== 'nombre' ? [['orden', f.orden]] : []), ...(f.direccion === 'desc' ? [['direccion', 'desc']] : []),
  ])
}

/** La primera vez, de menor a mayor; otra vez en la misma columna, al revés. */
export const alOrdenar = (f: Filtros, orden: Orden): Partial<Filtros> => ({ orden, direccion: f.orden === orden && f.direccion === 'asc' ? 'desc' : 'asc' })

export const consultaDe = (f: Filtros, q: string, pagina: number): Consulta => ({
  ...(q ? { q } : {}), ...(f.estado ? { estado: f.estado } : {}), ...(f.tipo ? { tipo: f.tipo } : {}), orden: f.orden, direccion: f.direccion, pagina: Math.min(pagina, 1_000_000), tamano: TAMANO,
})

/** «1 a 25 de 248»; si caben en una página, «5 titulares». */
export function textoDelPie(pagina: number, total: number): string {
  if (total <= TAMANO) return `${total} ${total === 1 ? 'titular' : 'titulares'}`
  return `${(pagina - 1) * TAMANO + 1} a ${Math.min(pagina * TAMANO, total)} de ${total}`
}

export const tipoVisible = (t: Pick<TitularDeLista, 'tipo'>) => (t.tipo === 'residente' ? null : TIPO_TITULAR[t.tipo])

/** «1 de 2»: cuántos de sus TAGs activos están así; nada si son todos. */
export function parteDe(t: Pick<TitularDeLista, 'estado' | 'tagsActivos' | 'tagsMorosos' | 'tagsSuspendidos'>): string | null {
  const n = t.estado === 'moroso' ? t.tagsMorosos : t.estado === 'suspendido' ? t.tagsSuspendidos : 0
  return n > 0 && n < t.tagsActivos ? `${n} de ${t.tagsActivos}` : null
}

/** El estado sale de los TAGs activos: quien solo tiene uno sin activar no es «Sin TAG». */
export const textoSinTag = (t: Pick<TitularDeLista, 'tagsTotal'>) => (t.tagsTotal > 0 ? 'Sin TAG activo' : 'Sin TAG')

/** Por debajo de 1024: «UNO-A-101 · 2 TAGs», «Escolar · 1 TAG». */
export const resumenDe = (t: Pick<TitularDeLista, 'tipo' | 'unidad' | 'tagsTotal'>) =>
  [t.unidad, tipoVisible(t) ?? (t.unidad ? null : TIPO_TITULAR[t.tipo]), t.tagsTotal > 0 ? `${t.tagsTotal} ${t.tagsTotal === 1 ? 'TAG' : 'TAGs'}` : null].filter(Boolean).join(' · ')
