import type { components } from '../api/tipos'
import type { cobranza } from '../tema/tokens'
import { formatoMes } from './formato'

// Spec 017 (W-2, UX-W2-1) y spec 019 (UX-1, decisión P1 del Chief): en pantalla solo hay Al corriente, Moroso y Suspendido (más
// Sin pagos, Sin cobro y CANCELADO). El enum de la API no cambia: OK, AVISAR y MOROSO se ven "Al corriente"; todo SUSPENDER, "Moroso".
// Mapa único: lo usan la píldora, la tira de meses y los textos planos.

export type EstadoCobranzaId = components['schemas']['TagVistaDto']['estadoCobranza']
export type Suspension = NonNullable<components['schemas']['TagVistaDto']['suspension']>
export type ClaveCobranza = keyof typeof cobranza
/**
 * La suspensión vigente (spec 019). `desde` nulo cuando el dato no trae el mes (búsqueda y carga): entonces se dice solo "Suspendido".
 * `automatica` (spec 027): suspendido por no tener ningún pago registrado; solo lo pide la ficha del panel.
 */
export interface Suspendido { desde: string | null; automatica?: boolean }

export interface EtiquetaDeCobranza {
  clave: ClaveCobranza
  texto: string
}

const AL_CORRIENTE: EtiquetaDeCobranza = { clave: 'ok', texto: 'Al corriente' }
const POR_ESTADO: Record<Exclude<EstadoCobranzaId, 'SUSPENDER'>, EtiquetaDeCobranza> = {
  OK: AL_CORRIENTE,
  AVISAR: AL_CORRIENTE,
  MOROSO: AL_CORRIENTE,
  SIN_PAGO: { clave: 'sinPago', texto: 'Sin pagos' },
}

const MOROSO: EtiquetaDeCobranza = { clave: 'suspenderMoroso', texto: 'Moroso' }

/**
 * La suspensión que se ve: solo la vigente (`suspendido.vigente`); una que todavía no empieza no cambia el estado. `conAutomatica`
 * (spec 027, ficha del panel): la automática se nombra como tal; el portal del residente y las demás vistas siguen con "Suspendido desde".
 */
export const suspendidoVigente = (s: { desde: string; vigente: boolean; automatica?: boolean } | null | undefined, conAutomatica = false): Suspendido | null =>
  !s?.vigente ? null : conAutomatica && s.automatica ? { desde: s.desde, automatica: true } : { desde: s.desde }

/** Spec 027: la suspensión vigente es automática (sin pagos): no se reanuda, se reactiva cobrando el mes en curso en la caja. */
export const suspensionAutomatica = (s: { vigente: boolean; automatica?: boolean } | null | undefined): boolean => !!s?.vigente && !!s.automatica

export const SUSPENDIDO_AUTOMATICO = 'Suspendido automáticamente (sin pagos)'

/**
 * Etiqueta de un estado de cobranza. Suspendido manda sobre el enum (no genera cobro). Todo SUSPENDER es "Moroso" (cualquier corte,
 * con o sin `suspension`); OK, AVISAR y MOROSO del enum son "Al corriente". Ojo (riesgo R2): `suspension === 'MOROSO'` de la API son
 * 2 cortes o más, y `suspension === 'SUSPENDIDO'` es el primer corte sin pagar de la spec 017, no la suspensión de la 019. Un estado
 * desconocido cae en "Sin pagos" (gris).
 */
// `_suspension` se queda en la firma (los componentes la pasan); la etiqueta ya no la usa.
export function etiquetaDeCobranza(estado: string, _suspension?: Suspension | null, suspendido?: Suspendido | null): EtiquetaDeCobranza {
  if (suspendido?.automatica) return { clave: 'suspendido', texto: SUSPENDIDO_AUTOMATICO }
  if (suspendido) return { clave: 'suspendido', texto: suspendido.desde ? `Suspendido desde ${formatoMes(suspendido.desde)}` : 'Suspendido' }
  if (estado === 'SUSPENDER') return MOROSO
  return POR_ESTADO[estado as keyof typeof POR_ESTADO] ?? POR_ESTADO.SIN_PAGO
}

/** El texto de la etiqueta, para tablas y totales sin píldora (Importación). */
export const textoDeCobranza = (estado: string, suspension?: Suspension | null, suspendido?: Suspendido | null): string =>
  etiquetaDeCobranza(estado, suspension, suspendido).texto
