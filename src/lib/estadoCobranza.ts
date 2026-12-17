import type { components } from '../api/tipos'
import type { cobranza } from '../tema/tokens'

// Spec 017 (W-2, UX-W2-1): lo que se ve de cada estado de cobranza. El enum de la API no cambia; SUSPENDER se parte en
// Suspendido o Moroso con `suspension` (D-3). Mapa único: lo usan la píldora, la tira de meses y los textos planos.

export type EstadoCobranzaId = components['schemas']['TagVistaDto']['estadoCobranza']
export type Suspension = NonNullable<components['schemas']['TagVistaDto']['suspension']>
export type ClaveCobranza = keyof typeof cobranza

export interface EtiquetaDeCobranza {
  clave: ClaveCobranza
  texto: string
}

const POR_ESTADO: Record<Exclude<EstadoCobranzaId, 'SUSPENDER'>, EtiquetaDeCobranza> = {
  OK: { clave: 'ok', texto: 'Al corriente' },
  AVISAR: { clave: 'avisar', texto: 'Por vencer' },
  MOROSO: { clave: 'moroso', texto: 'Por pagar' },
  SIN_PAGO: { clave: 'sinPago', texto: 'Sin pagos' },
}

/**
 * Etiqueta de un estado de cobranza. SUSPENDER sin `suspension` (un DTO que no la trae) se dice "Fuera del panel" con los
 * colores de Suspendido: nunca se adivina Suspendido o Moroso. Un estado desconocido cae en "Sin pagos" (gris, sin color).
 */
export function etiquetaDeCobranza(estado: string, suspension?: Suspension | null): EtiquetaDeCobranza {
  if (estado === 'SUSPENDER') {
    if (suspension === 'MOROSO') return { clave: 'suspenderMoroso', texto: 'Moroso' }
    return { clave: 'suspender', texto: suspension === 'SUSPENDIDO' ? 'Suspendido' : 'Fuera del panel' }
  }
  return POR_ESTADO[estado as keyof typeof POR_ESTADO] ?? POR_ESTADO.SIN_PAGO
}

/** El texto de la etiqueta, para tablas y totales sin píldora (Importación). */
export const textoDeCobranza = (estado: string, suspension?: Suspension | null): string => etiquetaDeCobranza(estado, suspension).texto
