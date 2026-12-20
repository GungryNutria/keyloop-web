import { ErrorDeApi } from '../../api/errores'
import type { components } from '../../api/tipos'
import { formatoHora } from '../../lib/formato'
import { fechaCorta, mesesDelConcepto } from '../textos'

// Lógica pura del pago en línea del portal (spec 020 F2, T-6; diseño 020-f2, frames 02 a 08): a dónde se puede navegar, cuándo se
// vuelve a consultar el pago y qué desenlace se pinta. El estado sale siempre de `GET /residente/pagos/:id`, nunca de la URL.

export type PagoEnLinea = components['schemas']['PagoEnLineaDto']
export type EstadoPago = PagoEnLinea['estado']
export type APagar = components['schemas']['APagarDto']
export type RenglonAPagar = APagar['renglones'][number]
export type ConceptoPago = PagoEnLinea['conceptos'][number]

/**
 * Los hosts del formulario de Openpay, los mismos de `HOST_OPENPAY` de keyloop-api (`comun/openpay.ts`): sandbox y producción.
 * Ningún otro subdominio de openpay.mx (review de #80, R1).
 */
export const HOSTS_OPENPAY: ReadonlySet<string> = new Set(['sandbox-api.openpay.mx', 'api.openpay.mx'])

/**
 * S4: solo se navega al formulario de Openpay (`https:` y un host exacto de `HOSTS_OPENPAY`, sin usuario ni puerto). La API ya filtra
 * por el host exacto del ambiente; esto es la segunda barrera contra una respuesta manipulada (open redirect).
 */
export function esUrlDeOpenpay(url: unknown): url is string {
  if (typeof url !== 'string') return false
  let u: URL
  try {
    u = new URL(url)
  } catch {
    return false
  }
  return u.protocol === 'https:' && !u.username && !u.password && !u.port && HOSTS_OPENPAY.has(u.hostname.toLowerCase())
}

/** El regreso consulta cada 3 s hasta 60 s (T-0 §4.2); después se detiene y lo dice. */
export const CONSULTA_CADA_MS = 3_000
export const CONSULTA_HASTA_MS = 60_000

/** Abierto: todavía puede cambiar solo (Openpay confirma o el intento vence). */
export const esAbierto = (estado: EstadoPago): boolean => estado === 'creando' || estado === 'pendiente'

/** Cada cuánto volver a pedir el pago: solo mientras está abierto y dentro de los 60 s; si no, nunca (`false`). */
export function siguienteConsulta(estado: EstadoPago | undefined, transcurridoMs: number): number | false {
  if (estado === undefined || !esAbierto(estado)) return false
  return transcurridoMs < CONSULTA_HASTA_MS ? CONSULTA_CADA_MS : false
}

/** Las tarjetas del regreso (diseño 020-f2, decisión 5): un color por desenlace. */
export type Desenlace =
  | 'preparando' // `creando`: el cargo todavía no existe en Openpay
  | 'confirmando' // `pendiente`
  | 'sin_respuesta' // abierto y pasaron los 60 s
  | 'aplicado'
  | 'rechazado'
  | 'expirado'
  | 'devolviendo' // `por_reembolsar`
  | 'devuelto' // `reembolsado`

export function desenlace(estado: EstadoPago, agotado: boolean): Desenlace {
  switch (estado) {
    case 'creando': return agotado ? 'sin_respuesta' : 'preparando'
    case 'pendiente': return agotado ? 'sin_respuesta' : 'confirmando'
    case 'aplicado': return 'aplicado'
    case 'rechazado': return 'rechazado'
    case 'expirado': return 'expirado'
    case 'por_reembolsar': return 'devolviendo'
    case 'reembolsado': return 'devuelto'
  }
}

/**
 * Qué hace la pantalla Pagar con un error del `POST /residente/pagos`:
 * - `bloqueo`: información (azul) que deja «Ir a pagar» deshabilitado: límite de intentos (frame 08), tope, pago en curso de la casa,
 *   pago en línea no disponible (terminan en «paga en la caja») o términos desactualizados (`recargar`: «Los términos cambiaron, recarga»).
 * - `error`: rojo y se puede reintentar (Openpay no respondió, sin conexión).
 * - `nada`: ya no hay nada que pagar (lo pagó en la caja mientras tanto): se recarga lo que debe.
 */
export type ErrorDelPagar =
  | { tipo: 'bloqueo'; titulo: string; texto: string; recargar?: true }
  | { tipo: 'error'; texto: string }
  | { tipo: 'nada'; texto: string }

const PAGA_EN_CAJA = 'Mientras, puedes pagar en la caja de tu privada.'

/**
 * La `Idempotency-Key` es una por intención de pago (review de #80, R2): se renueva solo tras una respuesta definitiva de la API (2xx o
 * 4xx). Tras un error de red o un 5xx no se sabe si la API creó el pago, así que el reintento va con la misma llave y la API devuelve
 * ese pago en lugar de crear otro.
 */
export function renovarLlaveTras(error: unknown | null): boolean {
  if (error === null) return true
  if (!(error instanceof ErrorDeApi)) return false
  return error.estado >= 400 && error.estado < 500
}

export type InicioParaPagar = { data?: { privada: { pagosEnLinea: boolean } }; isPending: boolean }

/** Solo se pide la vista previa (`a-pagar`) si la privada tiene el pago en línea: si no, la API responde 422 y no vale la pena. */
export const debePedirAPagar = (inicio: InicioParaPagar): boolean => inicio.data?.privada.pagosEnLinea === true

/**
 * Qué ofrece Inicio según la privada (frame 01): sin `pagosEnLinea` no hay botón, aunque la vista previa tuviera monto (`null`: el
 * bloque de la caja); mientras Inicio carga, `esperando`.
 */
export function ofertaSegunPrivada(
  inicio: InicioParaPagar,
  aPagar: Parameters<typeof ofertaDeInicio>[0],
): OfertaDeInicio | null {
  if (debePedirAPagar(inicio)) return ofertaDeInicio(aPagar)
  return inicio.isPending ? { tipo: 'esperando' } : null
}

export function errorDelPagar(error: unknown, ahora: Date = new Date()): ErrorDelPagar {
  if (!(error instanceof ErrorDeApi)) return { tipo: 'error', texto: 'Algo salió mal. Reintenta.' }
  const { codigo, mensaje, detalles } = error.error
  switch (codigo) {
    case 'DEMASIADOS_INTENTOS': {
      // La API de la F2 no manda cuándo; si algún día manda `reintentarEnSegundos` (como los códigos), se dice la hora.
      const s = typeof detalles?.reintentarEnSegundos === 'number' ? detalles.reintentarEnSegundos : null
      const cuando = s === null ? 'en una hora' : `a las ${formatoHora(new Date(ahora.getTime() + s * 1000))}`
      return { tipo: 'bloqueo', titulo: 'Llegaste al límite de intentos de pago por ahora.', texto: `Podrás intentar otra vez ${cuando}. ${PAGA_EN_CAJA}` }
    }
    case 'TOPE_EXCEDIDO':
      return { tipo: 'bloqueo', titulo: 'Este pago no se puede hacer en línea.', texto: mensaje }
    case 'PAGO_EN_CURSO':
      return { tipo: 'bloqueo', titulo: 'Ya hay un pago en línea en curso para tu casa.', texto: mensaje }
    case 'PAGO_EN_LINEA_NO_DISPONIBLE':
      return { tipo: 'bloqueo', titulo: 'El pago en línea no está disponible.', texto: mensaje }
    case 'CORREO_REQUERIDO':
      return { tipo: 'bloqueo', titulo: 'Falta tu correo.', texto: mensaje }
    case 'NADA_QUE_PAGAR':
      return { tipo: 'nada', texto: mensaje }
    case 'TERMINOS_DESACTUALIZADOS':
      // T-2b: la API ya publica otros términos que los de esta página (se desplegó antes que la web, o la pestaña es vieja).
      return { tipo: 'bloqueo', titulo: 'Los términos cambiaron.', texto: 'Recarga la página para leer los nuevos y aceptarlos.', recargar: true }
    default:
      return { tipo: 'error', texto: error.estado === 0 ? 'Sin conexión. Reintenta cuando tengas señal.' : mensaje }
  }
}

/**
 * Después de crear el pago:
 * - si el total congelado no es el que vio el residente, no se navega: el residente confirma el total nuevo (nunca se cobra un monto que
 *   no vio). La vista previa (`GET /residente/pagos/a-pagar`) y el POST hacen la misma cuenta, así que solo pasa si algo cambió entre
 *   las dos (pagó en la caja, cambió la tarifa o el periodo): queda como defensa;
 * - a Openpay si su URL es válida;
 * - si no (todavía `creando`, o la API no entregó la URL), al regreso a consultarlo.
 */
export type Siguiente = { a: 'openpay'; url: string } | { a: 'regreso'; id: string } | { a: 'reconfirmar'; totalCentavos: number }

export function siguienteTrasCrear(pago: Pick<PagoEnLinea, 'id' | 'url' | 'totalCentavos'>, totalMostrado: number): Siguiente {
  if (pago.totalCentavos !== totalMostrado) return { a: 'reconfirmar', totalCentavos: pago.totalCentavos }
  return esUrlDeOpenpay(pago.url) ? { a: 'openpay', url: pago.url } : { a: 'regreso', id: pago.id }
}

/**
 * Qué ofrece la tarjeta «Lo que debes hoy» de Inicio (frame 01) según `pagosEnLinea` de `GET /residente/inicio` y la vista previa:
 * - `boton`: «Pagar $X en línea», con el total de la API (no el de «Lo que debes hoy»: puede sumar lo por vencer);
 * - `continuar`: hay un pago abierto vigente (`pagoEnCurso`): el POST devolvería ese, con su total congelado;
 * - `caja`: el bloque de la caja de la F1 sin «muy pronto» (`texto`: el mensaje de la API, p. ej. `TOPE_EXCEDIDO` «paga en la caja»);
 * - `nada`: `NADA_QUE_PAGAR`, sin botón ni bloque (la tarjeta queda como en la F1);
 * - `esperando`: todavía no se sabe.
 * Sin pago en línea en la privada no se consulta la vista previa (`consultar: false`): el bloque de la caja con «muy pronto».
 */
export type OfertaDeInicio =
  | { tipo: 'boton'; totalCentavos: number }
  | { tipo: 'continuar'; totalCentavos: number }
  | { tipo: 'caja'; texto: string | null }
  | { tipo: 'nada' }
  | { tipo: 'esperando' }

export function ofertaDeInicio(aPagar: { data?: Pick<APagar, 'totalCentavos' | 'pagoEnCurso'>; error?: unknown; isPending: boolean }): OfertaDeInicio {
  if (aPagar.data?.pagoEnCurso) return { tipo: 'continuar', totalCentavos: aPagar.data.pagoEnCurso.totalCentavos }
  if (aPagar.data) return aPagar.data.totalCentavos > 0 ? { tipo: 'boton', totalCentavos: aPagar.data.totalCentavos } : { tipo: 'nada' }
  if (aPagar.error) {
    if (!(aPagar.error instanceof ErrorDeApi)) return { tipo: 'caja', texto: null }
    const { codigo, mensaje } = aPagar.error.error
    if (codigo === 'NADA_QUE_PAGAR') return { tipo: 'nada' }
    // TOPE_EXCEDIDO y PAGO_EN_LINEA_NO_DISPONIBLE traen su «paga en la caja»; un error de red o del servidor, el bloque de siempre.
    return { tipo: 'caja', texto: codigo === 'TOPE_EXCEDIDO' || codigo === 'PAGO_EN_LINEA_NO_DISPONIBLE' ? mensaje : null }
  }
  return aPagar.isPending ? { tipo: 'esperando' } : { tipo: 'caja', texto: null }
}

/**
 * Los dos grupos del desglose de Pagar (frame 02): «Debes» y «Lo del mes · a más tardar el 25 dic». El frame dice «Por vencer», pero ese
 * texto está prohibido en el bundle (`VERIFICAR_ESTADOS`, spec 019: no es un estado); «lo del mes» es la frase de la misma pantalla.
 * Sin renglones, el grupo no sale.
 */
export interface GrupoAPagar {
  situacion: RenglonAPagar['situacion']
  titulo: string
  renglones: RenglonAPagar[]
}

export function gruposAPagar(renglones: readonly RenglonAPagar[]): GrupoAPagar[] {
  const debe = renglones.filter((r) => r.situacion === 'debe')
  const porVencer = renglones.filter((r) => r.situacion === 'por_vencer')
  // Todos los por vencer comparten la fecha (el último día que cubre lo ya pagado); se toma la primera que venga.
  const limite = porVencer.find((r) => r.fechaLimite)?.fechaLimite
  return [
    { situacion: 'debe' as const, titulo: 'Debes', renglones: debe },
    { situacion: 'por_vencer' as const, titulo: limite ? `Lo del mes · a más tardar el ${fechaCorta(limite)}` : 'Lo del mes', renglones: porVencer },
  ].filter((g) => g.renglones.length > 0)
}

const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`

/** «4 mensualidades · 2 TAGs» (un TAG que debe y además vence cuenta una vez) y «· cuota de la casa» si la incluye. */
export function resumenAPagar(renglones: readonly Pick<RenglonAPagar, 'tipo' | 'tagId' | 'meses'>[]): string {
  const meses = renglones.reduce((s, r) => s + r.meses, 0)
  const tags = new Set(renglones.filter((r) => r.tipo === 'mensual').map((r) => r.tagId)).size
  const casa = renglones.some((r) => r.tipo === 'cuota_unidad')
  return [plural(meses, 'mensualidad', 'mensualidades'), tags > 0 ? plural(tags, 'TAG', 'TAGs') : null, casa ? 'cuota de la casa' : null].filter(Boolean).join(' · ')
}

/** Los meses que cubre un pago, de su primer mes a su último («oct, nov y dic 2026»). */
export function mesesDelPago(conceptos: readonly Pick<ConceptoPago, 'desdeMes' | 'hastaMes'>[]): string | null {
  if (conceptos.length === 0) return null
  const desdeMes = conceptos.map((c) => c.desdeMes).sort()[0]!
  const hastaMes = conceptos.map((c) => c.hastaMes).sort().at(-1)!
  return mesesDelConcepto({ desdeMes, hastaMes })
}

/** «Pagaste» del aplicado (frame 05): «oct, nov y dic 2026 · 2 TAGs». */
export function resumenDelPago(conceptos: readonly ConceptoPago[]): string | null {
  const meses = mesesDelPago(conceptos)
  if (!meses) return null
  const tags = new Set(conceptos.filter((c) => c.tipo === 'mensual').map((c) => c.tagId)).size
  const casa = conceptos.some((c) => c.tipo === 'cuota_unidad')
  return [meses, tags > 0 ? plural(tags, 'TAG', 'TAGs') : null, casa ? 'cuota de la casa' : null].filter(Boolean).join(' · ')
}

/**
 * Por qué se devolvió un pago (frame 07), a partir del `motivo` de la API (`motivoLegible` de keyloop-api). Es la parte resaltada de
 * «Openpay cobró tu pago, pero ya no aplicaba: …». `null` si no hay motivo o no se conoce: la pantalla dice la frase general, sin
 * inventar (decisión 7). `PAGO_RECHAZADO` y `SIN_CARGO` no son de una devolución: ahí no hubo cobro.
 */
/**
 * T-7 (Q4): la oficina anuló el ticket de un pago ya aplicado y se devuelve el dinero. No es «ya no aplicaba»: sí se aplicó, y después se
 * anuló. Con este motivo, el regreso dice la frase propia en lugar de la de devolución.
 */
// El portal no sabe cuánto se devuelve (un contracargo o una devolución parcial desde Openpay): el texto no promete «completo».
export const DEVOLUCION_POR_ANULACION = { texto: 'Se anuló el ticket; te devolvemos el dinero', detalle: 'Se aplicó a tu cuenta y después se anuló el ticket.', paso: 'Devolución a la misma tarjeta' } as const
export const esDevolucionPorAnulacion = (motivo: string | null): boolean => motivo === 'TICKET_ANULADO'

export function motivoDeDevolucion(motivo: string | null, conceptos: readonly Pick<ConceptoPago, 'desdeMes' | 'hastaMes'>[]): string | null {
  switch (motivo) {
    case 'MES_YA_PAGADO': {
      const meses = mesesDelPago(conceptos)
      return meses ? `${meses} ya se pagaron en la caja` : 'esos meses ya se pagaron en la caja'
    }
    case 'TOTAL_CAMBIO': return 'cambió el precio mientras pagabas'
    case 'TAG_SUSPENDIDO':
    case 'CASA_SUSPENDIDA': return 'un TAG se suspendió'
    case 'TITULAR_EN_BAJA':
    case 'MODALIDAD_CAMBIO': return 'tu cuenta cambió en la caja'
    case 'MONTO_DISTINTO':
    case 'CARGO_DISTINTO': return 'el monto no coincidió'
    case 'REEMBOLSADO_FUERA': return 'el cargo ya se había devuelto'
    default: return null
  }
}
