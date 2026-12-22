import type { AccesoPadres } from '../../lib/accesoPadres'
import { formatoFecha } from '../../lib/formato'
import type { Rol } from '../../sesion/sesion'
import { avisoDeCorte, fechaEnZona, generaCargas, ultimaCargaDe } from './corteDelPeriodo'

// Spec 028 (S7, frames 05 a 09): un solo aviso a la vez en Caja y en Carga al panel. Lógica pura, sin React.

export interface AvisoDeCarga {
  /** Nombre accesible de la región. */
  region: string
  titulo: string
  detalle: string
  /** Pide generar la carga: en Caja lleva el botón (o, en el celular, dónde hacerlo). */
  pideCarga: boolean
}

const REGION_CORTE = 'Carga del periodo'
const REGION_PADRES = 'Acceso de padres'

export interface EntradaDelAviso {
  rol: Rol
  hoy: string
  corte: string
  zona: string
  /** `undefined` si GET /cargas falló o no se pidió (cajero). */
  cargas: { generadaEn: string }[] | undefined
  /** `undefined` si no se pudo leer (o la API todavía no lo tiene): queda solo el aviso del corte. */
  acceso: AccesoPadres | undefined
}

/**
 * Orden: el de padres con la carga pendiente (y agrega el corte: una carga resuelve los dos), el del corte y, al final, «está
 * suspendido». El cajero ve siempre este último: no genera cargas. `cargaPendiente` lo decide la API; aquí no se comparan fechas.
 */
export function avisoDeCarga(e: EntradaDelAviso): AvisoDeCarga | null {
  const { acceso } = e
  const corte = avisoDeCorte(e)
  const cambio = acceso?.cambiadoEn ? fechaEnZona(acceso.cambiadoEn, e.zona) : null

  if (acceso?.cargaPendiente && generaCargas(e.rol)) {
    const hecho = acceso.suspendido ? 'suspendió' : 'reabrió'
    const quien = acceso.cambiadoPor?.nombre ? `${acceso.cambiadoPor.nombre} lo ${hecho}` : `Se ${hecho}`
    const ultima = e.cargas && ultimaCargaDe(e.cargas, e.zona)
    const carga = ultima === undefined ? '' : ultima === null ? ' y todavía no hay cargas' : ` y la última carga es del ${formatoFecha(ultima)}`
    const hasta = ultima === null ? 'generes la primera y la subas al panel' : 'subas la nueva'
    return {
      region: REGION_PADRES,
      titulo: `Acceso de padres ${acceso.suspendido ? 'suspendido' : 'reabierto'}: falta generar la carga.`,
      detalle: `${quien}${cambio ? ` el ${formatoFecha(cambio)}` : ''}${carga}. Los padres ${acceso.suspendido ? 'siguen entrando' : 'no pueden entrar'} hasta que ${hasta}.`
        + (corte ? ` También incluye el corte del ${formatoFecha(corte.corte)}.` : ''),
      pideCarga: true,
    }
  }
  if (corte) {
    const ultima = corte.ultimaCarga ? `la última carga es del ${formatoFecha(corte.ultimaCarga)}.` : 'todavía no hay cargas.'
    return { region: REGION_CORTE, titulo: 'Ya puedes descargar la carga del periodo.', detalle: `El corte fue el ${formatoFecha(corte.corte)} y ${ultima}`, pideCarga: true }
  }
  if (acceso?.suspendido) {
    return {
      region: REGION_PADRES,
      titulo: 'El acceso de padres de familia está suspendido.',
      detalle: `${cambio ? `Desde el ${formatoFecha(cambio)}. ` : ''}Se les puede cobrar. Profesores y directores siguen entrando.`,
      pideCarga: false,
    }
  }
  return null
}
