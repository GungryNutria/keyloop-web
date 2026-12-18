import type { components } from '../api/tipos'
import type { cobranza } from '../tema/tokens'

// Spec 017 (W-2, UX-W2-1): lo que se ve de cada estado de cobranza. El enum de la API no cambia. Decisión del Chief
// (2026-12-18): desde el primer corte sin pagar el TAG es "Moroso"; todo SUSPENDER se ve igual, tenga o no `suspension`.
// Mapa único: lo usan la píldora, la tira de meses y los textos planos.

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

const MOROSO: EtiquetaDeCobranza = { clave: 'suspenderMoroso', texto: 'Moroso' }

/**
 * Etiqueta de un estado de cobranza. Todo SUSPENDER es "Moroso" (cualquier corte, con o sin `suspension`); el MOROSO del enum
 * (dentro de la gracia) es "Por pagar". Ojo (riesgo R2): `suspension === 'MOROSO'` de la API son 2 cortes o más, no la etiqueta
 * "Moroso" de la web. Un estado desconocido cae en "Sin pagos" (gris).
 */
// eslint-disable-next-line @typescript-eslint/no-unused-vars -- la firma se queda (los componentes la pasan); la etiqueta ya no la usa
export function etiquetaDeCobranza(estado: string, _suspension?: Suspension | null): EtiquetaDeCobranza {
  if (estado === 'SUSPENDER') return MOROSO
  return POR_ESTADO[estado as keyof typeof POR_ESTADO] ?? POR_ESTADO.SIN_PAGO
}

/** El texto de la etiqueta, para tablas y totales sin píldora (Importación). */
export const textoDeCobranza = (estado: string, suspension?: Suspension | null): string => etiquetaDeCobranza(estado, suspension).texto
