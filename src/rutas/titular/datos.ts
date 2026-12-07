import { useQuery } from '@tanstack/react-query'
import { api } from '../../api/cliente'
import type { components } from '../../api/tipos'
import { exigir } from '../../sesion/sesion'

export type Ficha = components['schemas']['TitularFichaDto']
export type TagVista = components['schemas']['TagVistaDto']
export type Propuesta = components['schemas']['PropuestaDto']
export type VistaPrevia = components['schemas']['VistaPreviaDto']
export type TicketDetalle = components['schemas']['TicketDetalleDto']
export type Borrador = components['schemas']['BorradorDto']

export const useFicha = (id: string, activo = true) =>
  useQuery({ queryKey: ['titular', id], queryFn: () => exigir(api.GET('/api/v1/titulares/{id}', { params: { path: { id } } })), enabled: activo })

export const useTicket = (id: string) =>
  useQuery({ queryKey: ['ticket', id], queryFn: () => exigir(api.GET('/api/v1/tickets/{id}', { params: { path: { id } } })) })

/** Entra a la carga al panel: activo y en OK, AVISAR o MOROSO (plan.md, estado de cobranza). */
export const entraEnLaCarga = (t: TagVista) =>
  t.estadoAdmin === 'activo' && (t.estadoCobranza === 'OK' || t.estadoCobranza === 'AVISAR' || t.estadoCobranza === 'MOROSO')

export const TIPO_TITULAR: Record<Ficha['tipo'], string> = {
  residente: 'Residente',
  proveedor: 'Proveedor',
  escolar: 'Escolar',
  visita_programada: 'Visita programada',
  personal_especial: 'Personal especial',
}
