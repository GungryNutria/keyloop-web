import type { components } from '../../api/tipos'
import { ErrorDeApi } from '../../api/errores'
import { formatoFecha, formatoFechaConDia, formatoMoneda } from '../../lib/formato'

// Spec 011 (diseño 010-012/spec/02): lógica pura del panel Cierre del día, sin DOM. Las fórmulas son las de `core/cierre.ts` de la
// API (D-1) y solo sirven de vista previa: la cifra que vale es la que devuelve la API.

export type CierreDia = components['schemas']['CierreDiaDto']
export type ReembolsoDelDia = components['schemas']['ReembolsoDelDiaDto']
export type Movimiento = components['schemas']['MovimientoPosteriorDto']

export const LARGO_OBSERVACIONES = 300
export const LARGO_MOTIVO_AJUSTE = 300

/**
 * El esperado que se ve y que se manda como `esperadoCentavos` (D-11). La API lo da nulo en el primer cierre (D-14): ahí sale del
 * saldo inicial capturado más el efectivo menos los gastos; `null` mientras no haya saldo inicial.
 */
export function esperadoDe(d: CierreDia, saldoCapturado: number | null): number | null {
  if (d.esperadoCentavos !== null) return d.esperadoCentavos
  if (!d.requiereSaldoInicial || saldoCapturado === null) return null
  // Spec 019: los reembolsos en efectivo también salen de la caja.
  return saldoCapturado + d.efectivoCobradoCentavos - d.gastosEfectivoCentavos - d.reembolsosEfectivoCentavos
}

/**
 * D-1: saldo a continuar = esperado − retiro (parte del esperado, no de lo contado). Un retiro vacío vale 0. Recibe también lo contado
 * a propósito: la prueba fija con contado ≠ esperado que no entra en la fórmula (la vieja de R-2 era contado − retiro).
 */
export const saldoAContinuarDe = (c: { esperado: number; contado: number | null; retiro: number | null }) => c.esperado - (c.retiro ?? 0)

export type Diferencia = { tipo: 'vacia' } | { tipo: 'cuadra' } | { tipo: 'faltan' | 'sobran'; texto: string }

/** UX-D14: "Cuadra", "Faltan $X" o "Sobran $X" (texto, sin rojo); sin contado todavía, nada que comparar. */
export function diferenciaDe(contado: number | null, esperado: number | null): Diferencia {
  if (contado === null || esperado === null) return { tipo: 'vacia' }
  const d = contado - esperado
  if (d === 0) return { tipo: 'cuadra' }
  return d < 0 ? { tipo: 'faltan', texto: `Faltan ${formatoMoneda(-d)}` } : { tipo: 'sobran', texto: `Sobran ${formatoMoneda(d)}` }
}

/** Spec 043: el ticket que usó el saldo de un anulado cuenta solo lo que entró; se dice cuál, porque su total es otro. */
export function textoDeTickets(n: number, conSaldo: readonly Pick<CierreDia['ticketsConSaldo'][number], 'folio' | 'metodo' | 'entroCentavos'>[] = []): string {
  if (n === 0) return 'Sin tickets en efectivo'
  const parciales = conSaldo.filter((t) => t.metodo === 'efectivo' && t.entroCentavos > 0)
  const base = `${n} ${n === 1 ? 'ticket' : 'tickets'} en efectivo`
  if (parciales.length === 0) return base
  if (parciales.length === 1) return `${base} · el ${parciales[0]!.folio} cuenta solo lo que entró: ${formatoMoneda(parciales[0]!.entroCentavos)}`
  return `${base} · cuentan solo lo que entró: ${parciales.map((t) => `el ${t.folio}, ${formatoMoneda(t.entroCentavos)}`).join('; ')}`
}

/** "1 devolución · ticket 120, cobrado el 26 dic", "1 devolución · suspensión del TAG 10000001" o "3 devoluciones" (specs 019 y 043). */
export function textoDeDevoluciones(filas: readonly Pick<ReembolsoDelDia, 'tipo' | 'concepto' | 'ticketFolios' | 'ticketFecha'>[]): string {
  if (filas.length === 0) return 'Sin devoluciones'
  if (filas.length > 1) return `${filas.length} devoluciones`
  const r = filas[0]!
  const cobrado = r.tipo === 'anulacion' && r.ticketFecha ? `, cobrado el ${formatoFecha(r.ticketFecha).replace(/ \d{4}$/, '')}` : ''
  return `1 devolución · ${r.tipo === 'anulacion' && r.ticketFolios.length === 1 ? `ticket ${r.ticketFolios[0]}` : `${r.concepto.charAt(0).toLowerCase()}${r.concepto.slice(1)}`}${cobrado}`
}

export function textoDeGastosDelCierre(registrados: number, cancelados: number): string {
  if (registrados === 0 && cancelados === 0) return 'Sin gastos'
  const base = `${registrados} ${registrados === 1 ? 'gasto' : 'gastos'}`
  return cancelados ? `${base} (sin ${cancelados} ${cancelados === 1 ? 'cancelado' : 'cancelados'})` : base
}

const textoDeDias = (n: number) => `${n} ${n === 1 ? 'día' : 'días'} sin cerrar`

/** Sublínea del saldo inicial según su origen (UX-D8). `cerrado` usa la forma corta del frame 08. */
export function origenDelSaldo(d: CierreDia, cerrado = false): string | null {
  const s = d.saldoInicial
  if (d.requiereSaldoInicial) return 'Se captura arriba.'
  if (!s) return null
  if (s.origen === 'captura') return 'Capturado en el primer cierre.'
  if (s.diasSinCerrar.length) return `Arrastrado: último cierre más ${textoDeDias(s.diasSinCerrar.length)}.`
  if (!s.desdeCierre) return null
  return cerrado ? `Del cierre del ${formatoFechaConDia(s.desdeCierre)}.` : `Saldo a continuar del cierre del ${formatoFechaConDia(s.desdeCierre)}.`
}

/** "Cómo se calculó" (D-2): una fila por día sin cerrar, con su neto. */
export const textoDeDiaSinCerrar = (x: { fecha: string; efectivoCentavos: number; gastosCentavos: number }) =>
  `${formatoFechaConDia(x.fecha)} sin cerrar: efectivo ${formatoMoneda(x.efectivoCentavos)} − gastos ${formatoMoneda(x.gastosCentavos)}`

const METODO = { efectivo: 'efectivo', tarjeta: 'tarjeta', transferencia: 'transferencia', en_linea: 'en línea' } as const

/** D-12: la fila de un movimiento posterior al cierre. */
export function textoDeMovimiento(m: Movimiento): string {
  const metodo = m.metodo ? METODO[m.metodo] : ''
  switch (m.tipo) {
    case 'ticket_anulado': return `Ticket ${m.folio ?? ''} anulado · ${metodo} · ${m.hora}`
    case 'ticket_cobrado': return `Ticket ${m.folio ?? ''} cobrado después del cierre · ${metodo} · ${m.hora}`
    case 'gasto_cancelado': return `Gasto ${m.folio ?? ''} cancelado · ${m.hora}`
  }
}

/**
 * Spec 020 F2 (frame 11): si todo lo que pasó después del cierre fueron tickets en línea (cobrados o anulados: la anulación se devuelve a
 * la tarjeta), el efectivo no cambió y no hay ajuste que pedir. Con cualquier otro movimiento, la frase de siempre (D-12).
 */
export const soloPagosEnLinea = (movimientos: readonly Pick<Movimiento, 'metodo'>[]): boolean =>
  movimientos.length > 0 && movimientos.every((m) => m.metodo === 'en_linea')

export const NOTA_SOLO_EN_LINEA = 'El cierre no cambia. Un pago en línea no toca el efectivo, así que no hace falta ajustar el saldo.'

export type CampoCierre = 'saldoInicial' | 'contado' | 'retiro' | 'observaciones'
export type ErroresCierre = Partial<Record<CampoCierre, string>>

export const MSG_RETIRO = 'No puede ser mayor que lo contado.'
export const MSG_OBSERVACIONES = 'Escribe observaciones: el efectivo contado no coincide con el esperado.'

/** Validación al pulsar "Revisar cierre" (Q5: observaciones obligatorias si la diferencia no es 0). */
export function validarCierre(v: {
  requiereSaldoInicial: boolean
  saldoInicial: number | null
  contado: number | null
  retiro: number | null
  observaciones: string
  esperado: number | null
}): ErroresCierre {
  const e: ErroresCierre = {}
  if (v.requiereSaldoInicial && v.saldoInicial === null) e.saldoInicial = 'Escribe el saldo inicial de la caja.'
  if (v.contado === null) e.contado = 'Escribe lo contado.'
  if (v.retiro !== null && v.contado !== null && v.retiro > v.contado) e.retiro = MSG_RETIRO
  if (v.contado !== null && v.esperado !== null && v.contado !== v.esperado && !v.observaciones.trim()) e.observaciones = MSG_OBSERVACIONES
  return e
}

const CAMPO_DEL_CODIGO: Record<string, CampoCierre> = {
  RETIRO_MAYOR_QUE_CONTADO: 'retiro', OBSERVACIONES_REQUERIDAS: 'observaciones', SALDO_INICIAL_REQUERIDO: 'saldoInicial',
}
const CAMPO_DE_LA_API: Record<string, CampoCierre> = {
  saldoInicialCentavos: 'saldoInicial', contadoCentavos: 'contado', retiroBancoCentavos: 'retiro', observaciones: 'observaciones',
}

export type ErrorAlCerrar =
  | { tipo: 'diaCerrado' }
  | { tipo: 'cifras'; mensaje: string }
  | { tipo: 'campos'; errores: ErroresCierre }
  | { tipo: 'refrescar'; mensaje: string }
  | { tipo: 'general'; mensaje: string }

/**
 * Dónde va un error de `POST /cierres` (spec/02, Confirmación): `DIA_CERRADO` cierra el diálogo y deja la vista del día cerrado;
 * `CIFRAS_CAMBIARON` (D-11) cierra y refresca el flujo; los 422 de campo van al campo; fuera de orden, fecha futura y ajuste
 * pendiente se quedan en el diálogo y refrescan.
 */
export function errorAlCerrar(e: unknown): ErrorAlCerrar {
  if (!(e instanceof ErrorDeApi)) return { tipo: 'general', mensaje: 'Algo salió mal. Reintenta.' }
  const codigo = e.error.codigo
  if (codigo === 'DIA_CERRADO') return { tipo: 'diaCerrado' }
  if (codigo === 'CIFRAS_CAMBIARON') return { tipo: 'cifras', mensaje: e.message }
  const porCodigo = CAMPO_DEL_CODIGO[codigo]
  if (porCodigo) return { tipo: 'campos', errores: { [porCodigo]: e.message } }
  const errores: ErroresCierre = {}
  for (const c of e.error.campos ?? []) {
    const campo = CAMPO_DE_LA_API[c.campo]
    if (campo && !errores[campo]) errores[campo] = c.mensaje
  }
  if (Object.keys(errores).length) return { tipo: 'campos', errores }
  if (['CIERRE_FUERA_DE_ORDEN', 'FECHA_FUTURA', 'AJUSTE_PENDIENTE', 'SIN_PERMISO', 'SALDO_INICIAL_NO_APLICA'].includes(codigo)) return { tipo: 'refrescar', mensaje: e.message }
  return { tipo: 'general', mensaje: e.message }
}

export type CifraDelFlujo = 'saldoInicial' | 'efectivo' | 'gastos' | 'reembolsos' | 'esperado'

/** Tras un 409 `CIFRAS_CAMBIARON`, qué filas del flujo cambiaron entre lo que se revisó y lo que hay ahora (se resaltan). */
export function cifrasQueCambiaron(antes: CierreDia, despues: CierreDia, saldoCapturado: number | null = null): CifraDelFlujo[] {
  const par: [CifraDelFlujo, number | null | undefined, number | null | undefined][] = [
    ['saldoInicial', antes.saldoInicial?.centavos, despues.saldoInicial?.centavos],
    ['efectivo', antes.efectivoCobradoCentavos, despues.efectivoCobradoCentavos],
    ['gastos', antes.gastosEfectivoCentavos, despues.gastosEfectivoCentavos],
    ['reembolsos', antes.reembolsosEfectivoCentavos, despues.reembolsosEfectivoCentavos],
    // En el primer cierre la API da el esperado nulo (D-14): se compara el que se ve.
    ['esperado', esperadoDe(antes, saldoCapturado), esperadoDe(despues, saldoCapturado)],
  ]
  return par.filter(([, a, b]) => a !== b).map(([c]) => c)
}

/**
 * UX-D6: se captura el saldo a continuar correcto y el ajuste es el total del cierre (`correcto − saldoCalculado`, lo que fija
 * `ajustarSaldo`), no un incremento sobre un ajuste anterior. `sinCambio`: igual al saldo a continuar actual (la API daría
 * `AJUSTE_SIN_CAMBIO`); un ajuste total de 0 sí es un cambio si había uno previo.
 */
export function ajusteDe(correcto: number | null, cierre: { saldoCalculadoCentavos: number; saldoAContinuarCentavos: number }) {
  if (correcto === null) return null
  return { ajusteCentavos: correcto - cierre.saldoCalculadoCentavos, sinCambio: correcto === cierre.saldoAContinuarCentavos }
}
