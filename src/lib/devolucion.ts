import { formatoFechaCorta, formatoFechaHora } from './formato'
import { METODO_REEMBOLSO, type MetodoReembolso } from './suspension'

// T-0 019 (diseño 019-devoluciones, frames 04 a 07): las devoluciones de lo pagado en línea por suspensión, sin DOM. Con tarjeta van por
// Openpay; por SPEI (spec 025) las hace la oficina a mano. `DevolucionEnLineaSolicitudDto` no dice cuál es: aquí los textos sirven para las dos. La API las crea `pendiente`
// al aprobar; el barrido las hace (`hecha`) o las retiene (`retenida`, con `motivo` = la alerta: CONTRACARGO, REEMBOLSADO_FUERA o
// REEMBOLSO_FALLIDO). Se resuelven fuera del sistema y nunca en efectivo.

export type EstadoDevolucion = 'pendiente' | 'hecha' | 'retenida'

/** La píldora: siempre ícono y texto, nunca solo color. */
export const ESTADO_DEVOLUCION: Record<EstadoDevolucion, string> = { pendiente: 'Pendiente', hecha: 'Devuelta', retenida: 'Retenida' }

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
  if (d.estado === 'pendiente') return 'Falta que se haga. Un supervisor la sigue en Pagos en línea.'
  const porque = {
    CONTRACARGO: 'El banco abrió un contracargo de este cobro',
    REEMBOLSADO_FUERA: 'Openpay muestra una devolución de este cobro que no hizo el sistema',
    REEMBOLSO_FALLIDO: 'Openpay no aceptó la devolución',
  }[d.motivo ?? ''] ?? 'Algo no cuadró en Openpay'
  return `${porque}, así que no se devolvió por el sistema. Lo resuelve un supervisor con Openpay; no se devuelve en efectivo.`
}

/** El total del bloque «Reembolso aprobado»: lo que salió de la caja más las devoluciones de lo pagado en línea. */
export const totalReembolsado = (caja: number, devoluciones: readonly { montoCentavos: number }[]): number =>
  devoluciones.reduce((t, d) => t + d.montoCentavos, caja)

export const NOTA_DEVOLUCION = 'Si el residente pregunta: lo pagado por SPEI se lo transfiere la oficina; lo pagado con tarjeta vuelve a la misma tarjeta y su banco puede tardar unos días en mostrarlo.'

// ---------- «Pagos en línea» (frames 06 y 07) ----------

/** La nota corta junto a la píldora en «Devoluciones por suspensión»: intentos o desde cuándo, cuándo se hizo o por qué se retuvo. */
export function detalleDeDevolucion(d: { estado: EstadoDevolucion; motivo: string | null; intentos: number; creadaEn: string; hechaEn: string | null }): string {
  if (d.estado === 'pendiente') return d.intentos > 0 ? `${d.intentos} ${d.intentos === 1 ? 'intento' : 'intentos'}` : `desde ${formatoFechaCorta(d.creadaEn)}`
  if (d.estado === 'hecha') return d.hechaEn ? formatoFechaCorta(d.hechaEn) : ''
  return { CONTRACARGO: 'contracargo', REEMBOLSADO_FUERA: 'fuera del sistema', REEMBOLSO_FALLIDO: '2.ª parcial' }[d.motivo ?? ''] ?? 'se resuelve fuera'
}
