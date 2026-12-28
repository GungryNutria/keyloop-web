import type { operations } from '../../api/tipos'
import { sumarMeses } from '../../lib/meses'
import type { EstadoFactura } from './datos'

// Spec 044 (F5): los filtros de «Facturas» y el folio fiscal. Lógica pura, sin React. El orden lo pone la API: en «Por atender», las más antiguas primero.

type Consulta = NonNullable<operations['FacturasController_listar_v1']['parameters']['query']>
export type EstadoFiltro = NonNullable<Consulta['estado']>
export interface Filtros { estado: EstadoFiltro; /** «2026-12»; vacío, todos. */ mes: string }

export const TAMANO = 25
export const ETIQUETA_DE_ESTADO: Record<EstadoFactura, string> = { pendiente: 'Pendiente', hecha: 'Hecha', rechazada: 'Rechazada', cancelada: 'Cancelada', por_cancelar: 'Por cancelar' }
export const ESTADOS: { valor: EstadoFiltro; etiqueta: string }[] = [
  { valor: 'por_atender', etiqueta: 'Por atender' }, { valor: 'todas', etiqueta: 'Todas' }, { valor: 'pendiente', etiqueta: 'Pendiente' }, { valor: 'por_cancelar', etiqueta: 'Por cancelar' },
  { valor: 'hecha', etiqueta: 'Hecha' }, { valor: 'rechazada', etiqueta: 'Rechazada' }, { valor: 'cancelada', etiqueta: 'Cancelada' },
]

/** Lo que pide la URL; un valor que no existe se ignora. */
export function filtrosDe(p: URLSearchParams): Filtros {
  const mes = p.get('mes') ?? ''
  return { estado: ESTADOS.find((e) => e.valor === p.get('estado'))?.valor ?? 'por_atender', mes: /^\d{4}-(0[1-9]|1[0-2])$/.test(mes) ? mes : '' }
}

/** Cambia un filtro y vuelve a la página 1. */
export function conFiltros(p: URLSearchParams, cambio: Partial<Filtros>): URLSearchParams {
  const f = { ...filtrosDe(p), ...cambio }
  const n = new URLSearchParams(p)
  n.delete('pagina')
  for (const [k, v] of [['estado', f.estado === 'por_atender' ? '' : f.estado], ['mes', f.mes]] as const) {
    if (v) n.set(k, v)
    else n.delete(k)
  }
  return n
}

/** Lo que se manda a la API, igual en la lista y en el Excel. */
export const consultaDe = (f: Filtros): { estado: EstadoFiltro; mes?: string } => ({ estado: f.estado, ...(f.mes ? { mes: f.mes } : {}) })

/** El último año y, si la URL trae uno más viejo, también ese. */
export function mesesParaElegir(actual: string, elegido: string): string[] {
  const meses = Array.from({ length: 12 }, (_, i) => sumarMeses(actual, -i))
  return elegido && !meses.includes(elegido) ? [...meses, elegido].sort().reverse() : meses
}

export const vacio = (f: Filtros): string => (f.estado === 'por_atender' && !f.mes ? 'No hay facturas pendientes.' : 'No hay facturas con esos filtros.')

/** El folio fiscal (UUID del CFDI), con o sin guiones; `null` si no son sus 32 letras y números. Como `normalizarFolioFiscal` de keyloop-api. */
export function normalizarFolio(entrada: string): string | null {
  const x = entrada.replace(/[\s-]/g, '').toUpperCase()
  return /^[0-9A-F]{32}$/.test(x) ? x.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5') : null
}
