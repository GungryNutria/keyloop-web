import type { components } from '../../api/tipos'
import { ENTRA_AL_REABRIR } from '../../lib/accesoPadres'
import { entraConEstado } from '../../lib/casa'
import { formatoMes } from '../../lib/formato'
import { aIndice, sumarMeses } from '../../lib/meses'

// Spec 017 (W-3, UX-W3-2 y UX-W3-3): textos de "Reactivar" en "TAGs dados de baja". Lógica pura, sin React.

type NoReactivable = NonNullable<components['schemas']['TagVistaDto']['noReactivable']>

const POR_QUE_NO: Record<NoReactivable, string> = {
  REASIGNADO: 'Se devolvió, se bloqueó o ya lo tiene otra persona.',
  REPUESTO: 'Lo reemplazó otro TAG: no se reactiva.',
  ANULADO: 'Su ticket se anuló: no se reactiva.',
}

/** Por qué un TAG cancelado no se reactiva (lo decide la API en `noReactivable`); `null` si se puede reactivar. */
export const porQueNoSeReactiva = (noReactivable: NoReactivable | null): string | null => (noReactivable ? POR_QUE_NO[noReactivable] : null)

export interface TextoReactivar {
  parrafo: string
  /** Lo que va en negritas al inicio de la nota. */
  nota: string
  /** Lo que sigue a las negritas (vacío si no debe nada). */
  notaResto: string
}

interface Cobranza {
  pagadoHasta: string | null
  estadoCobranza: string
}

const NOTA_CARGA = (estado: string, sinAcceso: boolean) => !entraConEstado(estado) ? 'No entra en la carga al panel hasta que se cobre.'
  : sinAcceso ? `${ENTRA_AL_REABRIR[0]!.toUpperCase()}${ENTRA_AL_REABRIR.slice(1)}.` : 'Entra en la siguiente carga al panel.'

/**
 * Texto del diálogo "Reactivar el TAG n". Reactivar conserva `pagado_hasta` (S-4): vuelve con su adeudo, incluidos los meses
 * que estuvo cancelado. En una privada por casa (D-9) el pagado y el estado son los de la casa.
 * La nota dice si entra en la carga según el estado de cobranza que ya calcula la API (no solo si debe): del día D+1 al D+N
 * un TAG que debe el periodo sigue entrando (spec 017, D-1). `sinAcceso` (spec 028): es de un padre y el acceso está suspendido.
 */
export function textoReactivar({ tag, casa, periodoEnCurso, sinAcceso = false }: { tag: Cobranza & { sinCobro?: boolean }; casa?: Cobranza & { clave: string }; periodoEnCurso: string; sinAcceso?: boolean }): TextoReactivar {
  // Un TAG sin cobro no debe meses ni se le cobra: texto neutro, sin adeudo ni descuento (review de W-3, N2).
  if (tag.sinCobro) return { parrafo: 'Vuelve a quedar activo, sin cobro.', nota: NOTA_CARGA(tag.estadoCobranza, sinAcceso), notaResto: '' }
  const { pagadoHasta, estadoCobranza } = casa ?? tag
  const debe = pagadoHasta === null || aIndice(pagadoHasta) < aIndice(periodoEnCurso)
  const parrafo = casa
    ? `Vuelve a quedar activo con la cuota de su casa ${casa.clave}, ${pagadoHasta ? `pagada hasta ${formatoMes(pagadoHasta)}` : 'sin pagos'}.`
    : pagadoHasta === null ? 'Vuelve a quedar activo, sin pagos.'
    : debe ? `Vuelve a quedar activo, con su adeudo: está pagado hasta ${formatoMes(pagadoHasta)}, así que debe desde ${formatoMes(sumarMeses(pagadoHasta, 1))}, incluidos los meses que estuvo cancelado.`
    : `Vuelve a quedar activo: está pagado hasta ${formatoMes(pagadoHasta)}.`
  return {
    parrafo,
    nota: NOTA_CARGA(estadoCobranza, sinAcceso),
    notaResto: debe ? 'Si hay que perdonar meses, aplica un descuento al cobrar.' : '',
  }
}
