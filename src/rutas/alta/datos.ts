import type { components } from '../../api/tipos'
import type { DatosFiscales } from '../facturacion/datos'
import type { UnidadElegida } from '../domicilio/datos'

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
  /** Lo capturado en el formulario del alta: el cobro lo devuelve intacto al volver por la ruta. */
  borrador?: BorradorAlta
}

export interface BorradorAlta {
  tipo: string
  d: Record<string, string>
  unidad: UnidadElegida | null
  vehiculos: { marcaModelo: string; placas: string }[]
  tags: { numero: string; vehiculo: string }[]
  fiscales?: DatosFiscales | null
  /** Spec 050: la ancla de lo subido y lo firmado. Solo el id: se vuelve a leer de la API. */
  altaId?: string
  /** La referencia con la que viaja al cobro (`usePorCobrar`): volver a cobrar esta alta reemplaza lo que llevaba. */
  ref?: string
  /** El paso en el que se estaba corrigiendo, o el primero de un pre-registro retomado: ahí se vuelve a abrir, porque lo de adelante todavía no se revisa. */
  paso?: string
  /** Al regresar del cobro con «Volver a Documentos» (422): el alta abre en ese paso. */
  aDocumentos?: boolean
  /** Lo mismo con «Volver a Firmas». */
  aFirmas?: boolean
  /** SCRUM-84: con «Volver a Titular», porque el teléfono es de otro. */
  aTitular?: boolean
  /** Spec 051: es un pre-registro retomado, y su id es el `altaId`. Aquí nunca van su código ni el token del QR. */
  preRegistro?: { id: string; venceEn: string }
}

export const NUMERO_DE_TAG = /^\d{8}$/

/** Valor del selector de vehículo de un TAG nuevo que pide capturar un vehículo nuevo (SPEC 004). */
export const VEHICULO_NUEVO = 'nuevo'
export const MSG_VEHICULO_NUEVO = 'Escribe la marca o las placas, o elige otro vehículo.'

/** Un TAG nuevo con su vehículo: vacío, el id de uno del titular o `VEHICULO_NUEVO` con su marca y placas. */
export interface TagConVehiculo { numero: string; vehiculo: string; marcaModelo: string; placas: string }

export const faltaVehiculoNuevo = (t: TagConVehiculo) => t.vehiculo === VEHICULO_NUEVO && !t.marcaModelo.trim() && !t.placas.trim()

/**
 * Arma `vehiculos` y `tags` del alta de un titular existente: cada vehículo nuevo se agrega a `vehiculos` y su TAG lo
 * apunta con `vehiculoIndice`; uno del titular va por `vehiculoId`. Un vehículo nuevo sin marca ni placas no viaja.
 */
export function tagsConVehiculos(tags: TagConVehiculo[]): { vehiculos: VehiculoNuevo[]; tags: TagNuevo[] } {
  const vehiculos: VehiculoNuevo[] = []
  const nuevos = tags.map((t): TagNuevo => {
    if (t.vehiculo === VEHICULO_NUEVO) {
      if (faltaVehiculoNuevo(t)) return { numero: t.numero }
      const marcaModelo = t.marcaModelo.trim()
      const placas = t.placas.trim()
      vehiculos.push({ ...(marcaModelo ? { marcaModelo } : {}), ...(placas ? { placas } : {}) })
      return { numero: t.numero, vehiculoIndice: vehiculos.length - 1 }
    }
    return t.vehiculo ? { numero: t.numero, vehiculoId: t.vehiculo } : { numero: t.numero }
  })
  return { vehiculos, tags: nuevos }
}
