import { useQueries, useQuery } from '@tanstack/react-query'
import { api } from '../../api/cliente'
import type { components } from '../../api/tipos'
import { exigir, type SesionVista } from '../../sesion/sesion'

export type Solicitud = components['schemas']['SolicitudDto']
export type EstadoSolicitud = Solicitud['estado']

export const claveSolicitudes = ['solicitudes'] as const

/** Lista de la privada activa. Cajero: solo las suyas (lo fuerza la API). `mias` es para supervisor y administrador. */
export const useSolicitudes = (filtro: { estado?: EstadoSolicitud; mias?: boolean }, opciones?: { activa?: boolean; cada?: number }) =>
  useQuery({
    queryKey: [...claveSolicitudes, filtro],
    enabled: opciones?.activa ?? true,
    refetchInterval: opciones?.cada,
    queryFn: () =>
      exigir(api.GET('/api/v1/solicitudes', { params: { query: { estado: filtro.estado, mias: filtro.mias ? 'true' : undefined, tamano: 200 } } })),
  })

/**
 * Contador del riel: pendientes que no pidió el propio usuario. La API cuenta también las suyas y no dice
 * cuáles puede autorizar (hueco: falta un indicador `autorizable`), así que esto es una aproximación.
 */
export function useContadorBandeja(sesion: SesionVista): number {
  const supervisa = sesion.usuario.rol === 'supervisor' || sesion.usuario.rol === 'administrador'
  const lista = useSolicitudes({ estado: 'pendiente' }, { activa: supervisa && !!sesion.privadaActiva, cada: 30_000 })
  return lista.data ? lista.data.items.filter((s) => s.solicitadaPor.id !== sesion.usuario.id).length : 0
}

/** Detalle del ticket de cada solicitud (total, titular y quién cobró). */
export function useTicketsDe(solicitudes: Solicitud[]) {
  const ids = [...new Set(solicitudes.map((s) => s.ticketId).filter((x): x is string => !!x))]
  const consultas = useQueries({
    queries: ids.map((id) => ({
      queryKey: ['ticket', id],
      queryFn: () => exigir(api.GET('/api/v1/tickets/{id}', { params: { path: { id } } })),
    })),
  })
  return new Map(ids.map((id, i) => [id, consultas[i]?.data] as const))
}

const RANGOS: [number, string][] = [[86_400, 'd'], [3_600, 'h'], [60, 'min']]
/** "hace 12 min", "hace 1 h", "hace 2 d". */
export function hace(iso: string, ahora = Date.now()): string {
  const s = Math.max(0, Math.round((ahora - new Date(iso).getTime()) / 1000))
  for (const [seg, u] of RANGOS) if (s >= seg) return `hace ${Math.floor(s / seg)} ${u}`
  return 'hace un momento'
}
