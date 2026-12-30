import { ErrorDeApi } from '../api/errores'
import { formatoFechaConDia } from './formato'

// SCRUM-79: la caja no puede quedar en negativo. Un solo lugar arma lo que se dice cuando la API rechaza una salida de efectivo.

export interface FaltaEfectivo {
  titulo: string
  /** Lo que hay; la API no se lo manda al cajero. */
  hay: number | null
  detalle: string
  /** Dónde lo arregla el administrador. */
  enlace: { texto: string; a: string } | null
}

/** `null` si es otro error. El texto es el de la API: su primera frase es qué pasó y lo demás, qué hacer. */
export function faltaEfectivo(e: unknown, admin: boolean): FaltaEfectivo | null {
  if (!(e instanceof ErrorDeApi) || e.error.codigo !== 'EFECTIVO_INSUFICIENTE') return null
  const corte = e.message.indexOf('. ')
  const { maximoCentavos, cierreFecha } = (e.error.detalles ?? {}) as { maximoCentavos?: unknown; cierreFecha?: unknown }
  return {
    titulo: corte < 0 ? e.message : e.message.slice(0, corte + 1),
    hay: typeof maximoCentavos === 'number' ? maximoCentavos : null,
    detalle: corte < 0 ? '' : e.message.slice(corte + 2),
    enlace: admin && typeof cierreFecha === 'string' ? { texto: `Ir al corte del ${formatoFechaConDia(cierreFecha)}`, a: `/corte?dia=${cierreFecha}` } : null,
  }
}
