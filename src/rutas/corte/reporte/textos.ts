import { formatoFecha, formatoMes, formatoMoneda, mesAbreviado } from '../../../lib/formato'

import type { components } from '../../../api/tipos'

// Spec 012 T-3 (diseño 010-012/spec/03-reporte-pantalla.md): textos del reporte de cierre, sin DOM. Las cifras ya vienen
// redondeadas de la API (D-3); aquí solo se arman frases.

export type Reporte = components['schemas']['ReporteCierreDto']
export type Metodo = Reporte['metodos'][number]
export type Periodo = 'dia' | 'mtd' | 'ytd'

export const METODO: Record<Metodo, string> = { efectivo: 'Efectivo', tarjeta: 'Tarjeta', transferencia: 'Transferencia', en_linea: 'En línea' }

const MESES_LARGOS = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'] as const

/** "2026-10" → "Octubre" (tabla de gasto YTD por mes). */
export function mesLargo(mes: string): string {
  const n = Number(mes.slice(5, 7))
  const nombre = MESES_LARGOS[n - 1]
  if (!nombre) throw new RangeError(`Mes inválido: ${mes}`)
  return nombre
}

/** Encabezado de cada periodo: DÍA "14 dic 2026", MTD "dic 2026", YTD "2026". */
export function etiquetasDePeriodo(fecha: string): Record<Periodo, { nombre: string; periodo: string }> {
  const [anio] = fecha.split('-')
  return {
    dia: { nombre: 'DÍA', periodo: formatoFecha(fecha) },
    mtd: { nombre: 'MTD', periodo: formatoFecha(fecha).replace(/^\d+ /, '') },
    ytd: { nombre: 'YTD', periodo: anio! },
  }
}

const sinAnio = (iso: string) => formatoFecha(iso).replace(/ \d{4}$/, '')

/**
 * Línea de periodos (B0): "MTD: 1 al 14 dic 2026 · YTD: 1 ene al 14 dic 2026" y, si los datos registrados empiezan después del
 * inicio del año, la nota del YTD corto (riesgo 1 de la 012). El diseño decía "Datos en Keyloop", pero la marca no puede salir en
 * la UI (spec 003, AC-6; `verificar-textos-dist`); el PDF dice "datos desde".
 */
export function lineaDePeriodos(r: Pick<Reporte, 'fecha' | 'mtdDesde' | 'ytdDesde' | 'datosDesde'>): string {
  const hasta = formatoFecha(r.fecha)
  const base = `MTD: ${Number(r.mtdDesde.slice(8, 10))} al ${hasta} · YTD: ${sinAnio(r.ytdDesde)} al ${hasta}`
  return r.datosDesde && r.datosDesde > r.ytdDesde
    ? `${base} · Datos registrados desde el ${formatoFecha(r.datosDesde)}, el YTD no incluye lo anterior.`
    : base
}

/** UX-D14: la diferencia del conteo en texto, sin rojo (no es un error del usuario). */
export function textoDiferencia(centavos: number): string {
  if (centavos === 0) return 'Cuadra'
  return `${centavos < 0 ? 'Faltan' : 'Sobran'} ${formatoMoneda(Math.abs(centavos))}`
}

/** Nombre del PDF si el servidor no manda `Content-Disposition`. */
export const nombrePdf = (fecha: string) => `reporte-cierre-${fecha}.pdf`

/**
 * Spec 019 (mockup 25): monto de la fila "− Devoluciones", que la API manda en negativo. Con el signo menos tipográfico (U+2212) del
 * diseño, no el guion de `Intl`; el cero va sin signo.
 */
export const montoNegativo = (centavos: number): string => (centavos === 0 ? formatoMoneda(0) : `−${formatoMoneda(Math.abs(centavos))}`)

/**
 * La nota de Resultados: con reembolsos, el Total los descuenta y restan en el periodo en que se aprobaron. T-0 019 (frame 08): con
 * devoluciones de lo pagado en línea, dice que «En línea» cuenta el día en que se hizo y no sale de la caja.
 */
/** Spec 044: la misma nota que el PDF del reporte. */
export const NOTA_IVA = 'IVA de los tickets vigentes con factura; puede no coincidir con lo que entró ese día.'

export const notaDeResultados = (conReembolsos: boolean, conEnLinea = false, conDevoluciones = false): string => (conDevoluciones
  ? `Neto = ingresos − gastos; el Total descuenta además las devoluciones (efectivo, transferencia y en línea). Todos los gastos son en efectivo. ${NOTA_DEVOLUCIONES}`
  : conReembolsos
    ? 'Neto = ingresos − gastos; el Total descuenta además las devoluciones (efectivo y transferencia), en el periodo en que se aprobaron. Todos los gastos son en efectivo.'
    : 'Neto = ingresos − gastos. Todos los gastos son en efectivo.') + (conEnLinea ? ` ${NOTA_EN_LINEA}` : '')

/** T-0 019 (frame 08): el renglón «En línea» de «− Devoluciones». */
export const NOTA_DEVOLUCIONES = '«En línea» en devoluciones son las devoluciones de lo pagado en línea (por SPEI, con una transferencia de la oficina; con tarjeta, por Openpay): cuentan el día en que se hicieron, no el día en que se aprobó la suspensión, y no salen de la caja.'

/** Spec 020 F2 (frame 11): «En línea» es el pago desde el portal (spec 025: por SPEI; antes, con tarjeta); no pasa por la caja. */
export const NOTA_EN_LINEA = '«En línea» (pago desde el portal del residente) sale solo si hubo pagos en línea en el año y no entra al efectivo esperado en caja.'

// Spec 037: textos de las secciones nuevas, los mismos que en el PDF de keyloop-api (`reporte-imprimible.ts`).

export type Productividad = Reporte['productividad']
export type TicketDelDia = Reporte['ingresosDelDia']['tickets'][number]
export type AjusteDelReporte = Reporte['ajustes'][number]

export const nTickets = (n: number): string => `${n} ${n === 1 ? 'ticket' : 'tickets'}`

const NOTA_CLIENTE = 'Cliente atendido = titular distinto con un ticket vigente.'

/**
 * Qué divide el promedio: lo cobrado en caja entre las horas de la primera a la última con cobros en caja. Si hubo pagos en línea, dice
 * cuántos tickets son de cada uno, porque la columna Tickets los trae juntos y la división no saldría. Sin `horasDeReloj` (API anterior
 * a la 037) el promedio es por hora con actividad.
 */
export function notaDeProductividad(p: Pick<Productividad, 'tickets' | 'ticketsEnCaja' | 'horasDeReloj'>): string {
  if (p.horasDeReloj === undefined) return `Tickets por hora con actividad = tickets ÷ horas de reloj (zona de la privada) con al menos un ticket vigente. ${NOTA_CLIENTE}`
  const enLinea = p.tickets - p.ticketsEnCaja
  const reparto = enLinea > 0 ? ` Ese día hubo ${nTickets(p.ticketsEnCaja)} en caja y ${enLinea} en línea.` : ''
  return `Tickets por hora = tickets cobrados en caja ÷ horas de reloj de la primera a la última con cobros en caja, aunque alguna esté vacía; los pagos en línea no cuentan.${reparto} ${NOTA_CLIENTE}`
}

export const NOTA_HORAS = 'Van todas las horas de la primera a la última con cobros en caja, aunque alguna esté vacía, y la hora de un pago en línea fuera de ese horario. La columna Clientes no se suma: quien pagó en dos horas cuenta en cada una, y en el total una sola vez.'

/** 9 → "09:00–09:59". */
export function rangoDeHora(hora: number): string {
  const h = String(hora).padStart(2, '0')
  return `${h}:00–${h}:59`
}

/** "dic 2026", "ene a jun 2027" o "dic 2026 a ene 2027". */
export function textoDePeriodo({ desde, hasta }: { desde: string; hasta: string }): string {
  if (desde === hasta) return formatoMes(desde)
  return `${desde.slice(0, 4) === hasta.slice(0, 4) ? mesAbreviado(desde) : formatoMes(desde)} a ${formatoMes(hasta)}`
}

const CONCEPTO: Record<TicketDelDia['conceptos'][number], string> = { nuevo_tag: 'TAG nuevo', porta_tag: 'Porta TAG', reposicion: 'Reposición' }

/** Columna Meses: los meses y, si el ticket cobró además un TAG nuevo, porta TAG o reposición, ambos ("dic 2026 · TAG nuevo"). */
export function mesesDelTicket(t: Pick<TicketDelDia, 'periodos' | 'conceptos'>): string {
  const partes = [t.periodos.map(textoDePeriodo).join(', '), ...t.conceptos.map((c) => CONCEPTO[c])]
  return partes.filter(Boolean).join(' · ') || '—'
}

/** Spec 043: «de $600.00; $500.00 venían del ticket 120», o `null` si entró todo el ticket. */
export const notaDelSaldo = (t: Pick<TicketDelDia, 'saldoAplicadoCentavos' | 'ticketCentavos' | 'sustituyeFolio'>): string | null =>
  t.saldoAplicadoCentavos > 0 ? `de ${formatoMoneda(t.ticketCentavos)}; ${formatoMoneda(t.saldoAplicadoCentavos)} venían del ticket ${t.sustituyeFolio}` : null
export const NOTA_INGRESOS = 'Cada ticket cuenta lo que entró ese día. Lo que venía de un ticket anulado no se suma otra vez.'

/** Spec 025: el cargo por servicio no es ingreso de la privada; explica por qué el total del día no lo trae. */
export const notaDeCargo = (centavos: number): string =>
  `Aparte se cobraron ${formatoMoneda(centavos)} de cargo por servicio en línea; no es ingreso de la privada.`

const AJUSTE: Record<AjusteDelReporte['tipo'], { operacion: string; estado: string }> = {
  ticket_anulado: { operacion: 'Ticket', estado: 'Anulado' },
  gasto_cancelado: { operacion: 'Gasto', estado: 'Cancelado' },
  saldo_ajustado: { operacion: 'Saldo del corte', estado: 'Ajustado' },
  saldo_corregido: { operacion: 'Saldo del corte', estado: 'Corregido' },
}

/** "Ticket 2036", "Gasto 62" o "Saldo del corte" (sin folio). */
export const operacionDelAjuste = (a: Pick<AjusteDelReporte, 'tipo' | 'folio'>): string => AJUSTE[a.tipo].operacion + (a.folio === null ? '' : ` ${a.folio}`)
export const estadoDelAjuste = (a: Pick<AjusteDelReporte, 'tipo'>): string => AJUSTE[a.tipo].estado

/** Cuántos días tiene el mes de una fecha: "2026-12-17" → 31. */
export const diasDelMes = (fecha: string): number => new Date(Date.UTC(Number(fecha.slice(0, 4)), Number(fecha.slice(5, 7)), 0)).getUTCDate()
