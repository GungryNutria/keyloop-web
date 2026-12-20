import { useAPagar } from '../api'
import { debePedirAPagar, ofertaSegunPrivada, type InicioParaPagar, type OfertaDeInicio } from './pago'

/**
 * Lo que ofrece «Lo que debes hoy» (frame 01): pide la vista previa solo si la privada tiene el pago en línea (`debePedirAPagar`) y decide
 * con la misma regla qué se pinta (`ofertaSegunPrivada`). La compuerta vive aquí y no en Inicio para que una prueba la cubra.
 */
export function useOfertaDeInicio(inicio: InicioParaPagar): OfertaDeInicio | null {
  const aPagar = useAPagar(debePedirAPagar(inicio))
  return ofertaSegunPrivada(inicio, aPagar)
}
