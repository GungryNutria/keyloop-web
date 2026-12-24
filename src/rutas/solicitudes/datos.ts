import { useQueries, useQuery, type QueryClient } from '@tanstack/react-query'
import { api } from '../../api/cliente'
import type { components } from '../../api/tipos'
import { formatoMes } from '../../lib/formato'
import { exigir, type SesionVista } from '../../sesion/sesion'
import { claveCierre, claveGastos } from '../corte/datos'
import { clavePagos } from '../pagos/datos'

export type Solicitud = components['schemas']['SolicitudDto']
export type EstadoSolicitud = Solicitud['estado']
export type Regreso = components['schemas']['RegresoDto']

const mes = (iso: string | null) => (iso ? formatoMes(iso) : 'sin pago')

/** Qué pasará con un TAG si se anula el ticket (REQ-29): "10000777 se cancelará", "10000002 vuelve a activo con pagado hasta sep 2026". */
export function textoDeRegreso(r: Regreso): string {
  if (r.efecto === 'se_cancela') return `${r.numero} se cancelará`
  if (r.efecto === 'vuelve_a_estado') return `${r.numero} vuelve a ${r.estadoAdminNuevo ?? 'su estado'} con pagado hasta ${mes(r.pagadoHasta)}`
  return `${r.numero} regresa a pagado hasta ${mes(r.pagadoHasta)}`
}

/**
 * Spec 008 (R-6): si el ticket pagó la cuota de una casa, al anularlo la casa regresa a lo que tenía y sus TAGs con ella:
 * "La casa UNO-A-102 regresa a pagado hasta nov 2026 y sus TAGs con ella."; `null` si el ticket no lleva cuota.
 */
export function textoDeRegresoDeCasa(renglones: { tipo: string; unidadClave?: string; pagadoHastaAnterior?: string | null }[]): string | null {
  const cuota = renglones.find((r) => r.tipo === 'cuota_unidad' && r.unidadClave)
  if (!cuota) return null
  return `La casa ${cuota.unidadClave} ${cuota.pagadoHastaAnterior ? `regresa a pagado hasta ${formatoMes(cuota.pagadoHastaAnterior)}` : 'queda sin pagos'} y sus TAGs con ella.`
}

export const claveSolicitudes = ['solicitudes'] as const

/** Lo que puede cambiar al aplicarse una solicitud, la apruebe otra persona o nazca aprobada (spec 035): se vuelve a leer. */
export function refrescarTrasAplicar(clientes: QueryClient) {
  for (const queryKey of [claveSolicitudes, ['titular'], ['ticket'], claveGastos, claveCierre, ['unidad'], ['busqueda'], clavePagos]) void clientes.invalidateQueries({ queryKey })
}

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
 * Spec 019 (UX-1): los TAGs y las casas con una solicitud de suspensión pendiente, para la marca y el botón deshabilitado. La ficha de la
 * API no lo trae: sale de `GET /solicitudes?estado=pendiente`, que al cajero solo le da las suyas (una pendiente de otro cajero se ve
 * hasta que la API responde 409 `SOLICITUD_PENDIENTE`).
 */
export function useSuspensionesPendientes() {
  const lista = useSolicitudes({ estado: 'pendiente' })
  const pendientes = (lista.data?.items ?? []).filter((s) => s.tipo === 'suspension' && s.estado === 'pendiente')
  return {
    tags: new Set(pendientes.map((s) => s.suspension?.tagId ?? s.tagId).filter((x): x is string => !!x)),
    casas: new Set(pendientes.map((s) => s.suspension?.unidadId).filter((x): x is string => !!x)),
  }
}

/** Contador del riel: las pendientes que este usuario puede autorizar (`autorizable`). */
export function useContadorBandeja(sesion: SesionVista): number {
  const supervisa = sesion.usuario.rol === 'supervisor' || sesion.usuario.rol === 'administrador'
  const lista = useSolicitudes({ estado: 'pendiente' }, { activa: supervisa && !!sesion.privadaActiva, cada: 30_000 })
  return lista.data ? lista.data.items.filter((s) => s.autorizable).length : 0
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
