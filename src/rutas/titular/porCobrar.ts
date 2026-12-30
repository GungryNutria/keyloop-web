import { guardarDelHistorial } from '../../lib/altaEnCurso'
import type { PorReanudar } from '../../lib/reanudar'
import { useClaveDeAlta } from '../alta/altaEnCurso'
import type { AltaPayload, BorradorAlta, TagConVehiculo } from '../alta/datos'

/** Lo que otra pantalla le pasa al cobro y lleva datos de una persona o un motivo escrito a mano. */
export interface PorCobrar {
  alta?: AltaPayload
  /** Se corrigió después de ir al cobro, o es un pre-registro recién retomado (spec 051): falta «Cobrar el alta», no hay nada que cobrar y el cobro regresa a esa pantalla. */
  corregida?: BorradorAlta
  /** Lo mismo en «Agregar TAG». */
  tagsCorregidos?: TagConVehiculo[]
  /** Spec 052: el ticket que se anula al confirmar, con su motivo. */
  anula?: string
  motivo?: string
  /** Spec 036. Se lee con `leerPorReanudar`. */
  reanudar?: PorReanudar
}

/** El `state` del cobro: `ref` es la referencia de un `PorCobrar`; lo demás son ids que la API vuelve a comprobar. */
export interface EstadoDelCobro { ref?: string; reponer?: string; sustituye?: string }

/** Guarda lo que se va a cobrar, a nombre de quien está en la caja y en su privada, y da la referencia para el `state`. */
export function usePorCobrar() {
  const clave = useClaveDeAlta()
  return (x: PorCobrar, ref?: string) => guardarDelHistorial(clave, x, ref)
}
