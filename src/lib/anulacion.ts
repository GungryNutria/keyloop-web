import type { components } from '../api/tipos'
import { ErrorDeApi } from '../api/errores'
import { formatoFechaHora, formatoMoneda, ZONA_POR_OMISION } from './formato'

// Spec 043 y parte B de la 040: anular con devolución y cobrar de nuevo. Reglas y textos sin DOM (docs/diseno/043).
// «A favor» solo se dice en el cobro abierto desde el ticket anulado y en el ticket que sale de ahí (regla del dueño, 2026-12-27): ningún
// texto de este archivo lo dice, salvo los de `textosDeSustituir`.

export type MetodoDevolucion = 'efectivo' | 'transferencia'
export type Devolucion = components['schemas']['DevolucionVistaDto']
type CuerpoDevolucion = components['schemas']['DevolucionDto']

const COMO: Record<string, string> = { efectivo: 'en efectivo', transferencia: 'por transferencia', tarjeta: 'con tarjeta', en_linea: 'en línea' }
/** «en efectivo», «por transferencia»… */
export const enQue = (metodo: string): string => COMO[metodo] ?? metodo

/** «mar 29 dic, 10:52», en la zona de la privada: para un plazo de dos días el año sobra. */
export function formatoPlazo(iso: string, zona: string = ZONA_POR_OMISION): string {
  const dia = new Intl.DateTimeFormat('es-MX', { timeZone: zona, weekday: 'short' }).format(new Date(iso)).replace('.', '')
  return `${dia} ${formatoFechaHora(iso, zona).replace(/ \d{4},/, ',')}`
}

// ---------- ¿Se devuelve dinero? ----------

/** Lo que se va contestando en el formulario. `null`: todavía no se elige. */
export interface Decision { devuelve: boolean | null; monto: number | null; metodo: MetodoDevolucion | null }

const comoDevolucion = (metodo: string): MetodoDevolucion | null => (metodo === 'efectivo' || metodo === 'transferencia' ? metodo : null)

/** Sin marcar; con «Sí» se propone todo lo cobrado, en la forma en que se pagó. Lo pagado con tarjeta no tiene una forma obvia. */
export const decisionInicial = (total: number, metodoDelTicket: string): Decision => ({ devuelve: null, monto: total, metodo: comoDevolucion(metodoDelTicket) })

/** Quien autoriza empieza con lo que se pidió. Una solicitud de antes no lo trae: lo captura él. */
export function decisionPedida(pedida: Devolucion | null | undefined, total: number, metodoDelTicket: string): Decision {
  if (!pedida) return decisionInicial(total, metodoDelTicket)
  if (pedida.montoCentavos === 0) return { ...decisionInicial(total, metodoDelTicket), devuelve: false }
  return { devuelve: true, monto: pedida.montoCentavos, metodo: pedida.metodo }
}

/** Un pago en línea lo devuelve Openpay completo, y de una entrega en $0.00 no hay qué devolver. */
export const preguntaDevolucion = (t: { metodo: string; totalCentavos: number }): boolean => t.metodo !== 'en_linea' && t.totalCentavos > 0

export interface ErroresDeDevolucion { devuelve?: string; monto?: string; metodo?: string }

export function erroresDeDevolucion(d: Decision, total: number): ErroresDeDevolucion {
  if (d.devuelve === null) return { devuelve: 'Elige si se devuelve dinero.' }
  if (!d.devuelve) return {}
  return {
    ...(d.monto === null || d.monto < 1 || d.monto > total ? { monto: `Escribe un monto de $0.01 a ${formatoMoneda(total)}.` } : {}),
    ...(d.metodo === null ? { metodo: 'Elige cómo se devuelve.' } : {}),
  }
}
export const hayError = (e: object): boolean => Object.values(e).some(Boolean)

/** `devolucion` de solicitar y de aprobar; no va en un pago en línea (la API lo rechaza) ni en una entrega de $0.00: no se preguntó. */
export function cuerpoDeDevolucion(d: Decision, t: { metodo: string; totalCentavos: number }): { devolucion?: CuerpoDevolucion } {
  if (!preguntaDevolucion(t)) return {}
  if (!d.devuelve) return { devolucion: { montoCentavos: 0 } }
  return { devolucion: { montoCentavos: d.monto!, metodo: d.metodo! } }
}

/** Lo que se entrega según el formulario; 0 mientras no haya un monto que valga. */
export const montoADevolver = (d: Decision, total: number): number => (d.devuelve && d.monto !== null && d.monto >= 1 && d.monto <= total ? d.monto : 0)

/** Lo que no se devuelve, mientras se escribe: la API solo lo sabe hasta anular. `null` si no hay nada que decir. */
export function noSeDevuelven(d: Decision, total: number): number | null {
  if (d.devuelve === null || (d.devuelve && montoADevolver(d, total) === 0)) return null
  const resto = total - montoADevolver(d, total)
  return resto > 0 ? resto : null
}

export const YA_NO = 'Después ya no se podrán devolver.'
export const NO_ENTREGUES = 'No entregues el dinero hasta que se autorice.'

/** «devolver $40.00 en efectivo» o «sin devolver dinero». */
export const textoDePedida = (d: Devolucion): string => (d.montoCentavos > 0 && d.metodo ? `devolver ${formatoMoneda(d.montoCentavos)} ${enQue(d.metodo)}` : 'sin devolver dinero')

/** El aviso breve de quien la aplicó. `ya`: lo autorizó otra persona y apenas ahora se puede entregar. */
export function avisoDeAnulado(folio: number | null, d: { montoCentavos: number; metodo?: string | null } | undefined, ya = false): string {
  const base = `Ticket ${folio ?? ''} anulado.`
  if (!d || d.montoCentavos === 0 || !d.metodo) return base
  const [monto, como] = [formatoMoneda(d.montoCentavos), enQue(d.metodo)]
  if (ya) return `${base} Ya se pueden ${d.metodo === 'efectivo' ? 'entregar' : 'devolver'} ${monto} ${como}.`
  return `${base} ${d.metodo === 'efectivo' ? 'Entrega' : 'Devuelve'} ${monto} ${como}.`
}

/** La devolución de una solicitud aprobada, en «Mis solicitudes» y el Historial: se autorizó; que se haya entregado no se sabe. */
export const textoDeAprobada = (d: Devolucion): string => (d.montoCentavos > 0 && d.metodo ? `Autorizado: ${textoDePedida(d)}` : 'Autorizado sin devolución')

// ---------- Errores ----------

export const CAJA_CERRADA = 'La caja de hoy ya está cerrada. Podrás devolver mañana.'

const mensaje = (e: unknown): string => (e instanceof ErrorDeApi ? e.error.campos?.map((c) => c.mensaje).join(' ') || e.message : 'Algo salió mal. Reintenta.')

/** «2026-12-29», en la zona de la privada. */
export const diaEn = (d: Date, zona: string): string => new Intl.DateTimeFormat('en-CA', { timeZone: zona }).format(d)
/** Mañana solo se podrá si el plazo sigue: con uno que termina hoy no se promete. `que`: lo que termina. */
function cajaCerrada(hasta: string | null | undefined, que: string, ahora: Date, zona: string): string {
  if (!hasta) return CAJA_CERRADA
  if (diaEn(new Date(hasta), zona) <= diaEn(ahora, zona)) return `La caja de hoy ya está cerrada y ${que} termina hoy, ${formatoPlazo(hasta, zona)}: ya no se podrá devolver.`
  return `${CAJA_CERRADA} Hazlo antes del ${formatoPlazo(hasta, zona)}: ahí termina ${que}.`
}

/**
 * Con la caja del día cerrada no se devuelve de ninguna forma, tampoco por transferencia: el texto de la API no dice cuándo sí. `hasta`: el plazo
 * para anular, al pedirla; quien autoriza no tiene plazo.
 */
export const errorDeAnular = (e: unknown, hasta?: string | null, ahora = new Date(), zona = ZONA_POR_OMISION): string | null =>
  (!e ? null : e instanceof ErrorDeApi && e.error.codigo === 'DIA_CERRADO' ? cajaCerrada(hasta, 'el plazo para anular', ahora, zona) : mensaje(e))

// ---------- El ticket que sustituye al anulado ----------

/** Los únicos textos que dicen «a favor». */
export const textosDeSustituir = (folio: number | null) => ({
  titulo: (saldo: number) => `Sustituye al ticket ${folio}${saldo > 0 ? ` · ${formatoMoneda(saldo)} a favor` : ''}`,
  detalle: (venceEn: string | null, zona?: string) => `El saldo se usa en este cobro.${venceEn ? ` Si no se usa antes del ${formatoPlazo(venceEn, zona)}, se pierde.` : ''}`,
  renglon: `A favor, del ticket ${folio}`,
  vencido: `El saldo del ticket ${folio} ya venció.`,
})

/** Lo que dice la API cuando no se puede cobrar de nuevo; `saldo`: si había algo que perder, y `venceEn`, hasta cuándo. */
export function errorDeSustituir(e: unknown, folio: number | null, saldo: number, venceEn: string | null = null, ahora = new Date(), zona = ZONA_POR_OMISION): string | null {
  if (!(e instanceof ErrorDeApi)) return null
  if (e.error.codigo === 'SUSTITUCION_FUERA_DE_PLAZO' && saldo > 0) return textosDeSustituir(folio).vencido
  return e.error.codigo === 'DIA_CERRADO' ? cajaCerrada(venceEn, 'el plazo del saldo', ahora, zona) : null
}

// ---------- Spec 052: anular y cobrar de nuevo ----------

/** Lo que sobre se devuelve en efectivo o por transferencia: de un pago en línea o con tarjeta se dice, porque no regresa por donde entró. */
export function textoDeLoQueSobra(metodo: string): string | null {
  if (metodo === 'en_linea') return 'Se pagó en línea: lo que sobre no se regresa por Openpay; se devuelve en efectivo o por transferencia.'
  return metodo === 'tarjeta' ? 'Se pagó con tarjeta: lo que sobre se devuelve en efectivo o por transferencia.' : null
}

/** El botón de confirmar dice que también se anula. `corto`: en la barra del celular. */
export function textoDeAnularYConfirmar(cuenta: { porCobrar: number; porDevolver: number } | null, corto = false): string {
  if (cuenta?.porDevolver) return corto ? 'Anular y devolver' : `Anular y devolver ${formatoMoneda(cuenta.porDevolver)}`
  return cuenta?.porCobrar ? 'Anular y cobrar' : 'Anular y confirmar'
}

export const NO_SE_ANULO = 'No se anuló ni se cobró'

/** El ticket que hizo otra caja, para enlazarlo. */
export type Ligado = { id: string; folio: number; puedeVerlo: boolean }

/**
 * Por qué no se pudo anular y cobrar (el POST es atómico: el ticket sigue vigente). `null` si es un error de siempre del cobro.
 * `porDevolver`: lo que se iba a devolver; `pidio`: quien pidió la anulación pendiente, si se sabe.
 */
export function errorDeAnularYCobrar(e: unknown, x: { folio: number | null; porDevolver: number; pidio?: string | null }, zona: string = ZONA_POR_OMISION): { texto: string; ligado: Ligado | null } | null {
  if (!(e instanceof ErrorDeApi)) return null
  const f = x.folio
  const solo = (texto: string) => ({ texto, ligado: null })
  const detalles = (e.error.detalles ?? {}) as { hasta?: string; sustituidoPor?: Ligado }
  switch (e.error.codigo) {
    case 'DIA_CERRADO':
      return solo(`La caja de hoy ya está cerrada: no se pueden devolver ${formatoMoneda(x.porDevolver)}. El ticket ${f} sigue vigente. Si el cobro nuevo no sale por menos, sí se puede.`)
    case 'SOLICITUD_PENDIENTE':
      return solo(`El ticket ${f} tiene una anulación pendiente${x.pidio ? ` que pidió ${x.pidio}` : ''}. Primero se autoriza o se rechaza. El ticket ${f} sigue vigente.`)
    case 'ANULACION_FUERA_DE_PLAZO':
      return solo(`Ya no se puede anular el ticket ${f}${detalles.hasta ? `: el plazo terminó el ${formatoPlazo(detalles.hasta, zona)}` : ''}. Sigue vigente.`)
    case 'TICKET_YA_SUSTITUIDO': {
      const otro = detalles.sustituidoPor ?? null
      return { texto: `El ticket ${f} ya se anuló y se cobró de nuevo${otro ? ` en el ticket ${otro.folio}` : ''}. No se cobró otra vez.`, ligado: otro }
    }
    default:
      return null
  }
}
