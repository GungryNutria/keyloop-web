import { formatoFechaHora } from './formato'
import { METODO_REEMBOLSO, type MetodoReembolso } from './suspension'

// T-0 019 (diseño 019-devoluciones, frames 04 a 07): las devoluciones a la tarjeta por suspensión, sin DOM. La API las crea `pendiente`
// al aprobar; el barrido las hace (`hecha`) o las retiene (`retenida`, con `motivo` = la alerta: CONTRACARGO, REEMBOLSADO_FUERA o
// REEMBOLSO_FALLIDO). Se resuelven fuera del sistema y nunca en efectivo.

export type EstadoDevolucion = 'pendiente' | 'hecha' | 'retenida'

/** La píldora: siempre ícono y texto, nunca solo color. */
export const ESTADO_DEVOLUCION: Record<EstadoDevolucion, string> = { pendiente: 'Pendiente', hecha: 'Devuelta', retenida: 'Retenida' }

/** «19 dic» de un instante, en la zona de la privada. */
const dia = (iso: string) => formatoFechaHora(iso).split(', ')[0]!.replace(/ \d{4}$/, '')

/** «Ticket 1342» o, sin folio (`ticketFolio` nulo), «Ticket —». */
export const ticketDeDevolucion = (folio: number | null): string => `Ticket ${folio ?? '—'}`

// ---------- «Mis solicitudes» (frames 04 y 05) ----------

/** El renglón de la caja: «Efectivo · 20 dic 2026, 16:10». */
export const queDeLaCaja = (r: { metodo: MetodoReembolso; en: string }, zona?: string): string => `${METODO_REEMBOLSO[r.metodo]} · ${formatoFechaHora(r.en, zona)}`

/** La píldora de la caja: el efectivo sale al aprobar; la transferencia solo se registra. */
export const estadoDeLaCaja = (metodo: MetodoReembolso): string => (metodo === 'efectivo' ? 'Salió de la caja' : 'Registrado')

/** Lo que va bajo la píldora de una devolución en «Mis solicitudes»: cuándo se hizo, que se reintenta sola o por qué se retuvo. */
export function notaDeDevolucion(d: { estado: EstadoDevolucion; motivo: string | null; hechaEn: string | null }, zona?: string): string | null {
  if (d.estado === 'hecha') return d.hechaEn ? formatoFechaHora(d.hechaEn, zona) : null
  if (d.estado === 'pendiente') return 'El sistema la pide a Openpay; se reintenta sola.'
  const porque = {
    CONTRACARGO: 'El banco abrió un contracargo de este cobro',
    REEMBOLSADO_FUERA: 'Openpay muestra una devolución de este cobro que no hizo el sistema',
    REEMBOLSO_FALLIDO: 'Openpay no aceptó la devolución',
  }[d.motivo ?? ''] ?? 'Algo no cuadró en Openpay'
  return `${porque}, así que no se devolvió por el sistema. Lo resuelve un supervisor con Openpay; no se devuelve en efectivo.`
}

/** El total del bloque «Reembolso aprobado»: lo que salió de la caja más las devoluciones a la tarjeta. */
export const totalReembolsado = (caja: number, devoluciones: readonly { montoCentavos: number }[]): number =>
  devoluciones.reduce((t, d) => t + d.montoCentavos, caja)

export const NOTA_DEVOLUCION = 'Openpay la devuelve a la misma tarjeta con la que se pagó. Si el residente pregunta: su banco puede tardar unos días en mostrarla en el estado de cuenta.'

// ---------- «Pagos en línea» (frames 06 y 07) ----------

/** La nota corta junto a la píldora en «Devoluciones por suspensión»: intentos o desde cuándo, cuándo se hizo o por qué se retuvo. */
export function detalleDeDevolucion(d: { estado: EstadoDevolucion; motivo: string | null; intentos: number; creadaEn: string; hechaEn: string | null }): string {
  if (d.estado === 'pendiente') return d.intentos > 0 ? `${d.intentos} ${d.intentos === 1 ? 'intento' : 'intentos'}` : `desde ${dia(d.creadaEn)}`
  if (d.estado === 'hecha') return d.hechaEn ? dia(d.hechaEn) : ''
  return { CONTRACARGO: 'contracargo', REEMBOLSADO_FUERA: 'fuera del sistema', REEMBOLSO_FALLIDO: '2.ª parcial' }[d.motivo ?? ''] ?? 'se resuelve fuera'
}
