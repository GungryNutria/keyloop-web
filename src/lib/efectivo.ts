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

const A_LA_CAJA = '/configuracion/caja'

/**
 * `null` si es otro error. Sin efectivo, el texto es el de la API: su primera frase es qué pasó y lo demás, qué hacer. SCRUM-82: también cuando
 * nadie ha contado con cuánto empieza la caja.
 */
export function faltaEfectivo(e: unknown, admin: boolean): FaltaEfectivo | null {
  if (!(e instanceof ErrorDeApi)) return null
  if (e.error.codigo === 'CAJA_SIN_CONFIGURAR') {
    return {
      titulo: 'Todavía no se puede sacar efectivo de la caja.', hay: null,
      detalle: `${admin ? 'Primero cuenta con cuánto dinero empieza la caja.' : 'Pídele a un administrador que ponga con cuánto dinero empieza la caja.'}${e.message.includes('transferencia') ? ' También puedes devolver por transferencia.' : ''}`,
      enlace: admin ? { texto: 'Poner el dinero de la caja', a: A_LA_CAJA } : null,
    }
  }
  if (e.error.codigo !== 'EFECTIVO_INSUFICIENTE') return null
  const corte = e.message.indexOf('. ')
  const { maximoCentavos, cierreFecha } = (e.error.detalles ?? {}) as { maximoCentavos?: unknown; cierreFecha?: unknown }
  return {
    titulo: corte < 0 ? e.message : e.message.slice(0, corte + 1),
    hay: typeof maximoCentavos === 'number' ? maximoCentavos : null,
    detalle: corte < 0 ? '' : e.message.slice(corte + 2),
    // Sin cortes todavía no hay «Meter o quitar dinero hoy»: se vuelve a contar.
    enlace: !admin ? null
      : typeof cierreFecha === 'string' ? { texto: `Ir al corte del ${formatoFechaConDia(cierreFecha)}`, a: `/corte?dia=${cierreFecha}` }
      : cierreFecha === null ? { texto: 'Ir a Configuración › Caja', a: A_LA_CAJA } : null,
  }
}
