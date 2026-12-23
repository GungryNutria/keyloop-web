import type { components } from '../../api/tipos'
import { formatoFechaCorta, formatoFechaHora, formatoMoneda } from '../../lib/formato'
import { ROLES_PAGO_VER } from '../../sesion/navegacion'
import type { Rol } from '../../sesion/sesion'

// Spec 020 F2 (T-7; diseño 020-f2, frame 12): textos de «Pagos en línea», sin DOM. Español claro para un supervisor que no es técnico:
// cada alerta dice qué pasó y qué hacer. Nunca hay datos de la tarjeta (la API no los manda).

export type ListaPagos = components['schemas']['ListaPagosEnLineaDto']
export type PagoPanel = components['schemas']['PagoPanelDto']
export type AlertaPago = components['schemas']['AlertaPagoDto']
export type EstadoPago = PagoPanel['estado']
export type TipoAlerta = AlertaPago['tipo']
export type Barrido = ListaPagos['barrido']
export type DevolucionPago = PagoPanel['devoluciones'][number]

export const RUTA_PAGOS_EN_LINEA = '/pagos-en-linea'

/** `pago.ver` de la matriz de la API: supervisor y administrador. */
export const puedeVerPagosEnLinea = (rol: Rol): boolean => ROLES_PAGO_VER.includes(rol)

/** Abierta = sin resolución. */
export const alertaAbierta = (a: AlertaPago): boolean => a.resolucion === null

// ---------- Filtros ----------

export type Filtro = 'todos' | 'con_alerta' | 'en_proceso' | 'aplicados' | 'reembolso_pendiente' | 'reembolsados' | 'rechazados' | 'sin_completar'

/**
 * Los filtros del frame 12. `GET /pagos-en-linea` acepta un solo `estado`, así que cada filtro de estado es uno del contrato
 * (desviación del frame: «Reembolsos» y «No completados» juntaban dos). «En proceso» es `pendiente`: `creando` dura segundos y, si se
 * queda, sale en «Con alerta» (`SIN_CONCILIAR`).
 */
export const FILTROS: readonly { valor: Filtro; etiqueta: string }[] = [
  { valor: 'todos', etiqueta: 'Todos' },
  { valor: 'con_alerta', etiqueta: 'Con alerta' },
  { valor: 'en_proceso', etiqueta: 'En proceso' },
  { valor: 'aplicados', etiqueta: 'Aplicados' },
  { valor: 'reembolso_pendiente', etiqueta: 'Reembolso pendiente' },
  { valor: 'reembolsados', etiqueta: 'Reembolsados' },
  { valor: 'rechazados', etiqueta: 'Rechazados' },
  { valor: 'sin_completar', etiqueta: 'Sin completar' },
]

/** Filtro por omisión (S19): «Con alerta». */
export const FILTRO_INICIAL: Filtro = 'con_alerta'

const ESTADO_DEL_FILTRO: Partial<Record<Filtro, EstadoPago>> = {
  en_proceso: 'pendiente', aplicados: 'aplicado', reembolso_pendiente: 'por_reembolsar', reembolsados: 'reembolsado', rechazados: 'rechazado', sin_completar: 'expirado',
}

export const esFiltro = (x: string | null): x is Filtro => FILTROS.some((f) => f.valor === x)

/** Lo que va en la consulta de `GET /pagos-en-linea` por cada filtro. */
export function consultaDelFiltro(f: Filtro): { conAlerta?: true; estado?: EstadoPago } {
  if (f === 'con_alerta') return { conAlerta: true }
  const estado = ESTADO_DEL_FILTRO[f]
  return estado ? { estado } : {}
}

/** Lista vacía, según el filtro. */
export const textoSinPagos = (f: Filtro): string =>
  f === 'con_alerta' ? 'No hay alertas abiertas. Todo en orden.' : 'No hay pagos en línea con estos filtros.'

const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`

/**
 * Pie de la tabla: «3 pagos con alerta abierta» o «41 pagos en línea». La tabla cuenta pagos y la API cuenta alertas (`alertasAbiertas`,
 * sin los filtros de fecha): un pago puede tener varias. Si no coinciden, el pie lo aclara.
 */
export function textoDelPie(f: Filtro, total: number, alertasAbiertas: number): string {
  if (f !== 'con_alerta') return plural(total, 'pago en línea', 'pagos en línea')
  const pagos = plural(total, 'pago con alerta abierta', 'pagos con alerta abierta')
  return alertasAbiertas === total ? pagos : `${pagos} (${plural(alertasAbiertas, 'alerta abierta', 'alertas abiertas')} en total)`
}

/**
 * Frame 10: qué pasa al anular un ticket en línea. El ticket no trae el medio: por SPEI la devuelve la oficina a mano (spec 025); con
 * tarjeta, la API pide la devolución a Openpay, salvo que el pago esté retenido por un
 * contracargo o por una devolución hecha desde Openpay (B1 de la T-4). Quien no ve «Pagos en línea» (el cajero) no puede revisarlo.
 */
export const avisoDeAnulacionEnLinea = (veLosPagos: boolean): string =>
  `Si pagó por SPEI, la oficina le hace una transferencia y registra la clave de rastreo. Si pagó con tarjeta, el sistema pide la devolución a Openpay, salvo que el banco ya la haya hecho por un contracargo o se haya devuelto desde Openpay. ${veLosPagos ? 'Míralo en Pagos en línea' : 'Un supervisor lo ve en Pagos en línea'}. No sale efectivo de la caja.`

// ---------- Estado de cada pago ----------

export type Tono = 'enProceso' | 'aplicado' | 'reembolsoPendiente' | 'reembolsado' | 'noCompletado'

export const ESTADO_PAGO: Record<EstadoPago, { texto: string; tono: Tono }> = {
  creando: { texto: 'En proceso', tono: 'enProceso' },
  pendiente: { texto: 'En proceso', tono: 'enProceso' },
  aplicado: { texto: 'Aplicado', tono: 'aplicado' },
  por_reembolsar: { texto: 'Reembolso pendiente', tono: 'reembolsoPendiente' },
  reembolsado: { texto: 'Reembolsado', tono: 'reembolsado' },
  rechazado: { texto: 'Rechazado', tono: 'noCompletado' },
  expirado: { texto: 'Sin completar', tono: 'noCompletado' },
}

const YA_NO_APLICA: Record<string, string> = {
  MES_YA_PAGADO: 'ya había otro pago de esos meses',
  TOTAL_CAMBIO: 'cambió el precio mientras pagaba',
  TAG_SUSPENDIDO: 'se suspendió un TAG',
  CASA_SUSPENDIDA: 'se suspendió la casa',
  TITULAR_EN_BAJA: 'el titular se dio de baja',
  MODALIDAD_CAMBIO: 'cambió la forma de cobro de la privada',
}

/**
 * Por qué un pago no se aplicó o se devolvió, a partir de `motivo` (interno de la API): solo en `por_reembolsar`, `reembolsado` y
 * `rechazado`, como `motivoLegible` de keyloop-api. `null` sin motivo. El detalle técnico de la pasarela nunca se muestra.
 */
export function motivoDelPago(p: Pick<PagoPanel, 'estado' | 'motivo'>): string | null {
  if (!p.motivo || !['por_reembolsar', 'reembolsado', 'rechazado'].includes(p.estado)) return null
  const conflicto = /^PAGO_YA_NO_APLICA:(.+)$/.exec(p.motivo)
  if (conflicto) return `Ya no aplicaba: ${YA_NO_APLICA[conflicto[1]!] ?? 'cambió la cuenta en la caja'}.`
  switch (p.motivo) {
    case 'MONTO_DISTINTO': return 'Openpay cobró otro monto.'
    case 'CARGO_DISTINTO': return 'El cargo de Openpay no corresponde a este pago.'
    case 'REEMBOLSADO_FUERA': return 'Se devolvió desde Openpay.'
    case 'SIN_CARGO': return 'Openpay no registró el cargo.'
    case 'TICKET_ANULADO': return 'Se anuló el ticket.'
  }
  if (p.motivo.startsWith('PASARELA:')) return 'El banco u Openpay no autorizaron el cargo.'
  return null
}

// ---------- SPEI (spec 025, T-8; diseño 025, frames 18 a 20) ----------

/** La regla de la API (`CLAVE_RASTREO`): de 1 a 30 letras o números, sin espacios ni signos. */
export const CLAVE_RASTREO = /^[A-Za-z0-9]{1,30}$/

/** «8100000047» → «81 0000 0047» (frame 19: el celular completo, para marcar). Otro formato, tal cual. */
export const celularEnGrupos = (c: string): string => (/^\d{10}$/.test(c) ? `${c.slice(0, 2)} ${c.slice(2, 6)} ${c.slice(6)}` : c)

/** «0000 1234 5678 9012 3456»: la referencia en grupos de 4, como la dicta el residente al llamar. */
export const referenciaEnGrupos = (r: string): string => r.replace(/\s+/g, '').replace(/(.{4})(?=.)/g, '$1 ')


/** «22 dic, 18:55» (sin año), en la zona de la privada. */
const fechaCortaHora = (iso: string, zona?: string): string => formatoFechaHora(iso, zona).replace(/ \d{4},/, ',')

/**
 * La línea bajo el estado de un pago SPEI (frame 18): «Esperando la transferencia · vence …», «Cancelada por el titular · …» (Q-1) o
 * «Devolución a mano» (T-3: SPEI se devuelve por transferencia hecha a mano). `null` en lo demás (el motivo de siempre).
 */
export function lineaSpei(p: Pick<PagoPanel, 'medio' | 'estado' | 'motivo' | 'expiraEn' | 'estadoDesde'>, zona?: string): string | null {
  if (p.medio !== 'spei') return null
  if (p.estado === 'pendiente' || p.estado === 'creando') return `Esperando la transferencia · vence ${fechaCortaHora(p.expiraEn, zona)}`
  if (p.estado === 'expirado') return p.motivo === 'CANCELADO' ? `Cancelada por el titular · ${fechaCortaHora(p.estadoDesde, zona)}` : 'Venció sin transferencia'
  if (p.estado === 'por_reembolsar') return 'Devolución a mano'
  return null
}

/** Lo que hay que devolver a mano: lo de la devolución por suspensión, o `aDevolverCentavos` del pago (con los $6.00 si no fue culpa del residente). */
export function aDevolverDe(a: AlertaPago, p: PagoPanel): number | null {
  const dev = devolucionDeAlerta(a, p)
  if (dev) return dev.montoCentavos
  return p.aDevolverCentavos ?? p.recibidoCentavos
}

/** Si la alerta se cierra con «Registrar devolución» (T-3) en lugar de «Resolver»: la API responde 409 `USAR_DEVOLUCION_MANUAL`. */
export const esDevolucionManual = (a: AlertaPago): boolean => a.tipo === 'DEVOLUCION_MANUAL'

/** Lo que tenía que llegar por SPEI: las cuotas más el cargo por servicio, el monto que vio el residente. */
const importeDeLaReferencia = (p: PagoPanel): number => p.totalCentavos + p.cargoServicioCentavos

/** Openpay no devuelve SPEI: las demás alertas del mismo pago mandan a la de «Devolver a mano», que trae el monto y los pasos. */
const SPEI_A_MANO = 'No se devuelve por Openpay: sigue la alerta «Devolver a mano» de este pago.'

function queHacerManual(a: AlertaPago, p: PagoPanel): string {
  const monto = aDevolverDe(a, p)
  const cuanto = monto !== null ? formatoMoneda(monto) : 'lo que llegó'
  const dev = devolucionDeAlerta(a, p)
  const porque = dev
    ? `Hay que devolver ${cuanto} por la suspensión${dev.devolucion ? ` del ${formatoFechaCorta(dev.devolucion.creadaEn)}` : ''}.`
    : p.motivo === 'MONTO_DISTINTO' && p.recibidoCentavos !== null
      ? `Llegaron ${formatoMoneda(p.recibidoCentavos)} y la referencia era por ${formatoMoneda(importeDeLaReferencia(p))}.`
      : 'Llegó la transferencia, pero ya no se podía aplicar.'
  return `${porque} Llama al titular, pide su CLABE (no la anotes) y transfiere ${cuanto}. Luego registra la clave de rastreo.`
}

// ---------- Alertas ----------

const numero = (d: Record<string, unknown>, k: string): number | null => (typeof d[k] === 'number' ? d[k] : null)
const texto = (d: Record<string, unknown>, k: string): string | null => (typeof d[k] === 'string' ? d[k] : null)

/** «3 intentos: Openpay sin saldo suficiente (4001)». El error 4001 de Openpay es falta de saldo; otro error no se detalla. */
function intentosDeReembolso(a: AlertaPago, p: PagoPanel): string {
  const n = numero(a.detalle, 'intentos') ?? p.reembolso.intentos
  const error = texto(a.detalle, 'error') ?? p.reembolso.error ?? ''
  const porque = /4001/.test(error) ? 'Openpay sin saldo suficiente (4001)' : 'Openpay no aceptó la devolución'
  return `${plural(n, 'intento', 'intentos')}: ${porque}`
}

const folioDe = (p: PagoPanel) => (p.ticket ? `el ticket ${p.ticket.folio}` : 'el ticket')

/** `REEMBOLSADO_FUERA` con variante `parcial` (R5 de la T-4): Openpay devolvió menos del total y el sistema no manda otra devolución. */
const esParcial = (a: AlertaPago) => a.tipo === 'REEMBOLSADO_FUERA' && a.variante === 'parcial'

/**
 * La variante de `CONTRACARGO` sale de una lista blanca de la API: `chargeback_pending|accepted|adjustment`,
 * `chargeback.created|accepted|rejected`, `chargeback_otro` y `chargeback.otro`. Solo «aceptado» y «rechazado» cambian qué hacer.
 */
function desenlaceDeContracargo(variante: string | null): 'aceptado' | 'rechazado' | 'abierto' {
  if (variante === 'chargeback_accepted' || variante === 'chargeback.accepted') return 'aceptado'
  if (variante === 'chargeback.rejected') return 'rechazado'
  return 'abierto'
}

/**
 * T-0 019: la devolución por suspensión de la que viene una alerta, por `detalle.devolucionId` o por la variante `devolucion:<id>`
 * (`REEMBOLSADO_FUERA` y `SIN_CONCILIAR`); `null` si la alerta es del pago. Si la lista del pago no la trae, sale del detalle.
 */
export function devolucionDeAlerta(a: AlertaPago, p: PagoPanel): { id: string; montoCentavos: number | null; devolucion: DevolucionPago | null } | null {
  const id = texto(a.detalle, 'devolucionId') ?? (a.variante?.startsWith('devolucion:') ? a.variante.slice('devolucion:'.length) : null)
  if (!id) return null
  const devolucion = p.devoluciones.find((d) => d.id === id) ?? null
  return { id, montoCentavos: devolucion?.montoCentavos ?? numero(a.detalle, 'montoCentavos'), devolucion }
}

/** Título de la alerta; el reembolso parcial se dice aparte del reembolsado fuera del sistema, y las de una devolución, como tales. */
export function tituloDeAlerta(a: AlertaPago, p?: PagoPanel): string {
  const dev = p ? devolucionDeAlerta(a, p) : null
  if (dev && a.tipo !== 'DEVOLUCION_MANUAL') {
    if (a.tipo === 'SIN_CONCILIAR') return 'Devolución sin conciliar'
    if (a.tipo === 'REEMBOLSO_FALLIDO' && dev.devolucion?.estado !== 'retenida') return 'Devolución fallida'
    if (a.tipo === 'REEMBOLSO_FALLIDO' || a.tipo === 'REEMBOLSADO_FUERA') return 'Devolución retenida'
  }
  return esParcial(a) ? 'Reembolso parcial' : TITULO_ALERTA[a.tipo]
}

/** «$300.00» de una devolución, o vacío si no se sabe el monto. */
const cuantoDe = (m: number | null) => (m !== null ? formatoMoneda(m) : '')

/** Qué hacer con una alerta de una devolución por suspensión (frame 06); `null` si la alerta no es de una devolución. */
function queHacerConDevolucion(a: AlertaPago, p: PagoPanel): string | null {
  const dev = devolucionDeAlerta(a, p)
  if (!dev || a.tipo === 'CONTRACARGO') return null
  const monto = cuantoDe(dev.montoCentavos)
  const de = monto ? `de ${monto} ` : ''
  const fecha = dev.devolucion ? ` del ${formatoFechaCorta(dev.devolucion.creadaEn)}` : ''
  const fuera = 'se resuelve fuera (desde el panel de Openpay o con el residente), nunca en efectivo. Después, resuelve la alerta con lo que se hizo.'
  switch (a.tipo) {
    case 'SIN_CONCILIAR':
      return `La devolución ${de}por suspensión lleva más de 48 h pendiente. Búscala en Openpay con el cargo; si ya salió, el sistema la marca sola en la siguiente revisión.`
    case 'REEMBOLSO_FALLIDO': {
      if (dev.devolucion?.estado === 'retenida') {
        return `Openpay no aceptó una segunda devolución parcial sobre este cobro (${monto || 'la devolución'} por la suspensión${fecha}). El sistema ya no la intenta: ${fuera}`
      }
      const n = numero(a.detalle, 'intentos') ?? dev.devolucion?.intentos ?? 0
      const error = texto(a.detalle, 'error') ?? dev.devolucion?.error ?? ''
      const porque = /4001/.test(error) ? 'Openpay sin saldo suficiente (4001)' : 'Openpay no aceptó la devolución'
      return `${plural(n, 'intento', 'intentos')} de devolver ${monto || 'la devolución'} por la suspensión: ${porque}. Se reintenta sola, cada vez más espaciado; si sigue, revisa el saldo en Openpay.`
    }
    case 'REEMBOLSADO_FUERA':
      return `Openpay muestra una devolución de este cobro que no hizo el sistema, así que la devolución ${de}por la suspensión${fecha} quedó retenida: ${fuera}`
    default:
      return null
  }
}

/** Lo retenido por contracargo de las devoluciones de un pago, para decirlo en la alerta «Contracargo». */
const retenidoPorContracargo = (p: PagoPanel): number =>
  p.devoluciones.filter((d) => d.estado === 'retenida' && d.motivo === 'CONTRACARGO').reduce((t, d) => t + d.montoCentavos, 0)

export const TITULO_ALERTA: Record<TipoAlerta, string> = {
  MONTO_DISTINTO: 'Monto distinto',
  CARGO_DISTINTO: 'Cargo que no corresponde',
  REEMBOLSO_FALLIDO: 'Reembolso fallido',
  REEMBOLSADO_FUERA: 'Reembolsado fuera del sistema',
  CONTRACARGO: 'Contracargo',
  SIN_CONCILIAR: 'Sin conciliar',
  ATORADO: 'Atorado',
  TICKET_ANULADO: 'Ticket anulado',
  DEVOLUCION_MANUAL: 'Devolver a mano',
}

/** Qué pasó y qué hacer con cada tipo de alerta (frame 12: «Cada alerta dice qué hacer»). */
export function queHacer(a: AlertaPago, p: PagoPanel): string {
  if (esDevolucionManual(a)) return queHacerManual(a, p)
  const deDevolucion = queHacerConDevolucion(a, p)
  if (deDevolucion) return deDevolucion
  switch (a.tipo) {
    case 'DEVOLUCION_MANUAL':
      return queHacerManual(a, p)
    case 'MONTO_DISTINTO': {
      const cobrado = numero(a.detalle, 'cobradoCentavos')
      if (p.medio === 'spei') {
        const llego = cobrado ?? p.recibidoCentavos
        return `${llego !== null ? `Llegaron ${formatoMoneda(llego)}` : 'Llegó otro monto'} y la referencia era por ${formatoMoneda(importeDeLaReferencia(p))}. No se hizo ticket. ${SPEI_A_MANO}`
      }
      const cuanto = cobrado !== null ? `Openpay cobró ${formatoMoneda(cobrado)} y el pago era de ${formatoMoneda(p.totalCentavos)}` : 'Openpay cobró otro monto'
      return `${cuanto}. No se hizo ticket y el sistema lo devuelve solo; revisa en Openpay que la devolución salga.`
    }
    case 'CARGO_DISTINTO':
      // Variante `id`: al consultar, Openpay devolvió otro cargo (N2) y la API no toca nada. Sin variante: lo cobrado no corresponde
      // al pago (moneda, orden o método; S22) y, como MONTO_DISTINTO, no hay ticket y el barrido lo devuelve.
      if (a.variante === 'id') return 'Openpay respondió con un cargo que no es el de este pago. No se tocó nada: revísalo en Openpay y avisa a soporte técnico.'
      return p.medio === 'spei'
        ? `Lo que llegó no corresponde a este pago. No se hizo ticket. ${SPEI_A_MANO}`
        : 'Lo que cobró Openpay no corresponde a este pago. No se hizo ticket y el sistema lo devuelve solo; revisa en Openpay que la devolución salga.'
    case 'REEMBOLSO_FALLIDO':
      return `${intentosDeReembolso(a, p)}. Se reintenta solo, cada vez más espaciado (hasta cada 4 horas); si sigue, revisa el saldo en Openpay.`
    case 'REEMBOLSADO_FUERA': {
      if (!esParcial(a)) return `Alguien lo devolvió desde Openpay; ${folioDe(p)} sigue vigente. Revisa si hay que anularlo.`
      const devuelto = numero(a.detalle, 'reembolsadoCentavos')
      const cuanto = devuelto !== null ? `Openpay devolvió solo ${formatoMoneda(devuelto)} de ${formatoMoneda(p.totalCentavos)}` : 'Openpay devolvió solo una parte'
      return `${cuanto}. El sistema no devuelve el resto por su cuenta: decide en Openpay si se devuelve lo que falta.`
    }
    case 'CONTRACARGO': {
      const fecha = formatoFechaHora(a.creadaEn).split(', ')[0]
      const desenlace = desenlaceDeContracargo(a.variante)
      // B1 de la API: con contracargo el pago se retiene y nunca se manda `/refund`; anular el ticket no devuelve otra vez.
      if (desenlace !== 'rechazado' && p.ticket?.estado === 'anulado') {
        return `Contracargo del ${fecha}: el ticket ${p.ticket.folio} ya está anulado; el sistema no manda devolución porque el banco ya la hizo.`
      }
      if (desenlace === 'aceptado') {
        return p.ticket
          ? `El banco le dio la razón al tarjetahabiente (${fecha}): el dinero regresó a su tarjeta. Pide la anulación del ticket ${p.ticket.folio}.`
          : `El banco le dio la razón al tarjetahabiente (${fecha}): el dinero ya regresó a su tarjeta, no hace falta devolverlo.`
      }
      if (desenlace === 'rechazado') return `El banco rechazó el contracargo (${fecha}): el cobro se queda. Confírmalo en Openpay y resuelve la alerta.`
      // T-0 019 (frame 06): con una devolución por suspensión retenida, el contracargo lo dice; ya no hay ticket que anular por ese monto.
      const retenido = retenidoPorContracargo(p)
      if (retenido > 0) {
        return `El banco abrió un contracargo el ${formatoFechaCorta(a.creadaEn)}. La devolución por suspensión de ${formatoMoneda(retenido)} quedó retenida: el sistema no la manda mientras haya contracargo. Manda la evidencia a Openpay; si el banco da la razón al tarjetahabiente, el dinero ya regresó a su tarjeta.`
      }
      return `El banco abrió un contracargo el ${fecha}. Manda la evidencia a Openpay; si el banco da la razón al tarjetahabiente, pide la anulación del ticket.`
    }
    case 'SIN_CONCILIAR':
      // Un SPEI `por_reembolsar` no espera a Openpay: espera a que la oficina lo devuelva.
      if (p.medio === 'spei' && p.estado === 'por_reembolsar') return `Lleva más de 48 horas sin devolverse. ${SPEI_A_MANO}`
      return 'Lleva más de 48 horas sin confirmarse ni devolverse. Búscalo en Openpay y avisa a soporte técnico.'
    case 'ATORADO':
      return 'El sistema no pudo terminar de procesarlo: el cobro puede estar hecho sin ticket ni devolución. Avisa hoy a soporte técnico.'
    case 'TICKET_ANULADO':
      // Con un contracargo o una devolución desde Openpay (abierta o resuelta) la API retiene el pago y no lo devuelve otra vez.
      return p.alertas.some((x) => x.tipo === 'CONTRACARGO' || x.tipo === 'REEMBOLSADO_FUERA')
        ? `Se anuló ${folioDe(p)}, pero no se devuelve otra vez: ya hubo un contracargo o una devolución desde Openpay. Revisa la otra alerta.`
        : p.medio === 'spei' ? `Se anuló ${folioDe(p)}. ${SPEI_A_MANO}`
        : `Se anuló ${folioDe(p)}; el sistema devuelve el dinero a la tarjeta solo. Revisa que el pago llegue a «Reembolsado».`
  }
}

/** Una alerta ya resuelta: «Resuelta por Luis Medina el 19 dic 2026, 10:12: Se mandó la evidencia». */
export const textoDeResolucion = (r: NonNullable<AlertaPago['resolucion']>, zona?: string): string =>
  `Resuelta por ${r.usuarioNombre || 'alguien del panel'} el ${formatoFechaHora(r.en, zona)}: ${r.motivo}`

// ---------- Conciliación (barrido) ----------

/**
 * Estado del barrido que concilia los pagos con Openpay. Atrasado: aviso con qué hacer. Al día: la última corrida. Sin corridas y sin
 * atraso (el pago en línea está apagado en el servidor): nada.
 */
export function estadoDelBarrido(b: Barrido, zona?: string): { atrasado: boolean; texto: string; queHacer?: string } | null {
  if (b.atrasado) {
    return {
      atrasado: true,
      texto: b.ultimaCorridaEn ? `La conciliación no corre desde ${formatoFechaHora(b.ultimaCorridaEn, zona)}.` : 'La conciliación no ha corrido nunca.',
      queHacer: 'Mientras no corra, los pagos pueden quedarse sin confirmar o sin devolver. Avisa a soporte técnico.',
    }
  }
  return b.ultimaCorridaEn ? { atrasado: false, texto: `Última conciliación con Openpay: ${formatoFechaHora(b.ultimaCorridaEn, zona)}.` } : null
}

// ---------- Interruptor del Pagar (solo administrador) ----------

export function textoDeActivacion(activo: boolean, privada: string): string {
  return activo ? `Encendido en ${privada}: los residentes ven «Pagar» en su portal.` : `Apagado en ${privada}: los residentes no ven «Pagar» y pagan en la caja.`
}

/** Con el pago en línea apagado en el servidor, encender una privada no muestra el botón. */
export const AVISO_SIN_PAGAR = 'El pago en línea está apagado en el servidor; «Pagar» no aparece aunque lo enciendas.'

export function dialogoDeActivacion(activar: boolean, privada: string): { titulo: string; texto: string; accion: string } {
  return activar
    ? { titulo: `Encender el pago en línea en ${privada}`, texto: 'Los residentes verán «Pagar» en su portal y podrán pagar por transferencia SPEI.', accion: 'Encender' }
    : { titulo: `Apagar el pago en línea en ${privada}`, texto: 'Los residentes dejan de ver «Pagar». Los pagos que ya están en curso se terminan de confirmar o devolver.', accion: 'Apagar' }
}
