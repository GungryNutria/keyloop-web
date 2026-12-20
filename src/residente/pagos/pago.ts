import { ErrorDeApi } from '../../api/errores'
import type { components } from '../../api/tipos'
import { formatoHora } from '../../lib/formato'

// Lógica pura del pago en línea del portal (spec 020 F2, T-6; diseño 020-f2, frames 02 a 08): a dónde se puede navegar, cuándo se
// vuelve a consultar el pago y qué desenlace se pinta. El estado sale siempre de `GET /residente/pagos/:id`, nunca de la URL.

export type PagoEnLinea = components['schemas']['PagoEnLineaDto']
export type EstadoPago = PagoEnLinea['estado']

/**
 * S4: solo se navega al formulario de Openpay (`https:` y un host `openpay.mx` o `*.openpay.mx`, sin usuario ni puerto). La API ya
 * filtra por el host exacto del ambiente; esto es la segunda barrera contra una respuesta manipulada (open redirect).
 */
export function esUrlDeOpenpay(url: unknown): url is string {
  if (typeof url !== 'string') return false
  let u: URL
  try {
    u = new URL(url)
  } catch {
    return false
  }
  const host = u.hostname.toLowerCase()
  return u.protocol === 'https:' && !u.username && !u.password && !u.port && (host === 'openpay.mx' || host.endsWith('.openpay.mx'))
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
 * - `bloqueo`: información (azul) que deja «Ir a pagar» deshabilitado: límite de intentos (frame 08), tope, pago en curso de la casa o
 *   pago en línea no disponible. Todos terminan en «paga en la caja».
 * - `error`: rojo y se puede reintentar (Openpay no respondió, sin conexión).
 * - `nada`: ya no hay nada que pagar (lo pagó en la caja mientras tanto): se recarga lo que debe.
 */
export type ErrorDelPagar =
  | { tipo: 'bloqueo'; titulo: string; texto: string }
  | { tipo: 'error'; texto: string }
  | { tipo: 'nada'; texto: string }

const PAGA_EN_CAJA = 'Mientras, puedes pagar en la caja de tu privada.'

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
    default:
      return { tipo: 'error', texto: error.estado === 0 ? 'Sin conexión. Reintenta cuando tengas señal.' : mensaje }
  }
}

/**
 * Después de crear el pago:
 * - si el total congelado no es el que vio el residente (la API cobra también lo que vence este periodo, que `GET /residente/adeudo`
 *   no trae), no se navega: el residente confirma el total nuevo (nunca se cobra un monto que no vio);
 * - a Openpay si su URL es válida;
 * - si no (todavía `creando`, o la API no entregó la URL), al regreso a consultarlo.
 */
export type Siguiente = { a: 'openpay'; url: string } | { a: 'regreso'; id: string } | { a: 'reconfirmar'; totalCentavos: number }

export function siguienteTrasCrear(pago: Pick<PagoEnLinea, 'id' | 'url' | 'totalCentavos'>, totalMostrado: number): Siguiente {
  if (pago.totalCentavos !== totalMostrado) return { a: 'reconfirmar', totalCentavos: pago.totalCentavos }
  return esUrlDeOpenpay(pago.url) ? { a: 'openpay', url: pago.url } : { a: 'regreso', id: pago.id }
}
