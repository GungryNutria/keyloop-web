import type { components } from '../../api/tipos'

export type CrearTitular = Omit<components['schemas']['CrearTitularDto'], 'vehiculos' | 'tags'>
export type TagNuevo = components['schemas']['TagNuevoDto']
export type VehiculoNuevo = components['schemas']['VehiculoNuevoDto']

/** Lo que el alta le entrega al cobro (REQ-54): el alta se crea en la misma transacción del ticket. */
export interface AltaPayload {
  nombre: string
  /** Si se agregan TAGs a un titular que ya existe. */
  titularId?: string
  /** Si el titular es nuevo. */
  titular?: CrearTitular
  vehiculos?: VehiculoNuevo[]
  tags: TagNuevo[]
}

export const NUMERO_DE_TAG = /^\d{8}$/
