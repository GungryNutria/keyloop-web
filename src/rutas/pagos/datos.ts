import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from '../../api/cliente'
import { cabecerasDeSondeo, useSondeoDe } from '../../api/sondeo'
import { exigir, type SesionVista } from '../../sesion/sesion'
import { consultaDelFiltro, puedeVerPagosEnLinea, type EstadoPago, type Filtro } from './textos'

// Spec 020 F2 (T-7): datos de «Pagos en línea» (`GET /pagos-en-linea`, `pago.ver`).

export const clavePagos = ['pagos-en-linea'] as const

export interface FiltrosPagos {
  filtro: Filtro
  privadaId: string | undefined
  desde: string
  hasta: string
  pagina: number
}

export const TAMANO_PAGINA = 50

/** La consulta de la API para unos filtros: solo lo que lleva valor. */
export function consultaDePagos(f: FiltrosPagos): { privadaId?: string; estado?: EstadoPago; desde?: string; hasta?: string; conAlerta?: boolean; pagina: number; tamano: number } {
  return {
    ...consultaDelFiltro(f.filtro),
    ...(f.privadaId ? { privadaId: f.privadaId } : {}),
    ...(f.desde ? { desde: f.desde } : {}),
    ...(f.hasta ? { hasta: f.hasta } : {}),
    pagina: f.pagina,
    tamano: TAMANO_PAGINA,
  }
}

export function usePagosEnLinea(f: FiltrosPagos) {
  return useQuery({
    queryKey: [...clavePagos, 'lista', f],
    queryFn: () => exigir(api.GET('/api/v1/pagos-en-linea', { params: { query: consultaDePagos(f) } })),
    placeholderData: keepPreviousData,
  })
}

/** Las alertas abiertas de la privada activa, cada minuto. Solo se pide para quien tiene `pago.ver`. */
export function useConsultaDeAlertas(sesion: SesionVista) {
  const privadaId = sesion.privadaActiva?.id
  const activa = !!privadaId && puedeVerPagosEnLinea(sesion.usuario.rol)
  const alertas = useQuery({
    queryKey: [...clavePagos, 'alertas', privadaId],
    enabled: activa,
    queryFn: (contexto) => exigir(api.GET('/api/v1/pagos-en-linea', { params: { query: { privadaId, conAlerta: true, tamano: 1 } }, headers: cabecerasDeSondeo(contexto) })),
  })
  useSondeoDe(alertas, activa ? 60_000 : undefined)
  return alertas
}

/** El número del riel. */
export function useAlertasAbiertas(sesion: SesionVista): number {
  const q = useConsultaDeAlertas(sesion)
  return puedeVerPagosEnLinea(sesion.usuario.rol) ? (q.data?.alertasAbiertas ?? 0) : 0
}

export function useResolverAlerta() {
  const clientes = useQueryClient()
  return useMutation({
    mutationFn: ({ id, motivo }: { id: string; motivo: string }) =>
      exigir(api.POST('/api/v1/pagos-en-linea/alertas/{id}/resolver', { params: { path: { id } }, body: { motivo } })),
    onSettled: () => clientes.invalidateQueries({ queryKey: clavePagos }),
  })
}

export function useActivarPagos() {
  const clientes = useQueryClient()
  return useMutation({
    mutationFn: ({ activo, motivo }: { activo: boolean; motivo: string }) => exigir(api.PUT('/api/v1/pagos-en-linea/activacion', { body: { activo, motivo } })),
    onSettled: () => clientes.invalidateQueries({ queryKey: clavePagos }),
  })
}
