import { ErrorDeApi } from '../../api/errores'
import { enDuda } from '../../lib/accionDirecta'
import { formatoFechaConDia, formatoMoneda } from '../../lib/formato'
import { mensajeDe } from '../configuracion/datos'
import type { CierreDia, CierreHecho } from './cierre'
import { BILLETES, cara, enLista, TODAS, type Piezas } from './denominaciones'

// Spec 057 (diseño aprobado de la 057): textos de los cortes corregidos, sin DOM. Todas las cifras son de la API.

export const LARGO_MOTIVO = 300

/** Una cifra que al cajero puede no llegarle: la API la manda nula si el corte se corrigió. */
export const pesosORaya = (centavos: number | null | undefined): string => (centavos === null || centavos === undefined ? '—' : formatoMoneda(centavos))

/** «lun 28 dic», donde el año ya se dijo. */
export const diaSinAnio = (iso: string): string => formatoFechaConDia(iso).replace(/ \d{4}$/, '')

/** «1 billete de $500 y 2 monedas de $10», sin signo: si se quitó o se metió ya está dicho. */
export const piezasMovidas = (p: Piezas): string =>
  enLista(TODAS.filter((d) => p[d]).map((d) => `${Math.abs(p[d])} ${BILLETES.includes(d) ? 'billete' : 'moneda'}${Math.abs(p[d]) === 1 ? '' : 's'} de ${cara(d)}`))

/** «faltaban $500.00», «sobraban $100.00» o «cuadraba». */
export const comoQuedo = (diferencia: number): string =>
  (diferencia === 0 ? 'cuadraba' : `${diferencia < 0 ? 'faltaban' : 'sobraban'} ${formatoMoneda(Math.abs(diferencia))}`)

/** El original quita solo la corrección: con un ajuste, ya no es como quedó al cerrar. */
export const antesDeCorregir = (conAjuste: boolean): string => (conAjuste ? 'Sin la corrección' : 'Al cerrar')

/** Lo único que se le dice al cajero: que hubo una corrección. Ni cuánto, ni por qué, ni quién. */
export function avisosAlCajero(d: Pick<CierreDia, 'saldoInicialCorregido'>, c: Pick<CierreHecho, 'corregido'>): string[] {
  return [
    ...(c.corregido ? ['Este corte tuvo una corrección. Si tienes dudas, pregunta a tu supervisor.'] : []),
    ...(d.saldoInicialCorregido ? ['Un corte anterior tuvo una corrección. Aquí ves las cifras con las que se cerró.'] : []),
  ]
}

export const NO_SE_PUEDE_CORREGIR = {
  sin_desglose: 'Este corte no se puede corregir: se hizo antes de contar por billetes y monedas.',
  siguiente_sin_desglose: 'Este corte no se puede corregir: el siguiente se hizo antes de contar por billetes y monedas.',
} as const

export const MSG_SOLICITUD = 'Hay un ajuste pendiente en Solicitudes. Resuélvelo y vuelve a intentar.'
export const MSG_SIN_RED = 'No se pudo conectar con el servidor. Reintenta.'

export type ErrorAlCorregir =
  /** Alguien movió este corte o el siguiente: hay que pedir otra vista previa. */
  | { tipo: 'cambiaron' }
  | { tipo: 'piezas'; mensaje: string; maximoCentavos?: number }
  | { tipo: 'motivo'; mensaje: string }
  /** `duda`: no se sabe si se guardó. */
  | { tipo: 'general'; mensaje: string; duda: boolean }

export function errorAlCorregir(e: unknown): ErrorAlCorregir {
  const mensaje = mensajeDe(e)!
  if (!(e instanceof ErrorDeApi)) return { tipo: 'general', mensaje, duda: false }
  if (enDuda(e)) return { tipo: 'general', mensaje: e.estado === 0 ? MSG_SIN_RED : mensaje, duda: true }
  switch (e.error.codigo) {
    case 'CIFRAS_CAMBIARON': return { tipo: 'cambiaron' }
    case 'SOLICITUD_PENDIENTE': return { tipo: 'general', mensaje: MSG_SOLICITUD, duda: false }
    case 'MOTIVO_REQUERIDO': return { tipo: 'motivo', mensaje }
    case 'EFECTIVO_INSUFICIENTE': {
      const maximo = e.error.detalles?.maximoCentavos
      return { tipo: 'piezas', mensaje, ...(typeof maximo === 'number' ? { maximoCentavos: maximo } : {}) }
    }
    case 'DESGLOSE_REQUERIDO': case 'DESGLOSE_INVALIDO': case 'DESGLOSE_NO_COINCIDE': case 'CORRECCION_MAYOR_QUE_SALDO': return { tipo: 'piezas', mensaje }
    default: return { tipo: 'general', mensaje, duda: false }
  }
}
