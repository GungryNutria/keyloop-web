import { ErrorDeApi } from '../api/errores'
import { MUY_CORTA } from '../rutas/firmas/textos'

/** Qué hacer con cada respuesta del contrato (`enlaces.controller.ts` de keyloop-api). */
export type Falla =
  | { tipo: 'vencido' }
  /** 429, con los segundos que faltan. */
  | { tipo: 'espera'; segundos: number }
  /** Lo que se leyó ya no es lo de ahora: se abre otra vez. */
  | { tipo: 'cambio'; yaFirmado: boolean }
  | { tipo: 'sin leer' }
  /** Se perdió la respuesta: no se sabe si llegó. */
  | { tipo: 'duda' }
  /** Volver a mandar lo mismo puede servir, o no. */
  | { tipo: 'otra'; texto: string }

const CAMBIO = new Set(['DATOS_CAMBIARON', 'DOCUMENTO_NO_VIGENTE', 'DOCUMENTO_NO_DISPONIBLE', 'YA_FIRMADO'])

export function fallaDe(e: unknown): Falla {
  if (!(e instanceof ErrorDeApi)) return { tipo: 'duda' }
  const { estado, error: { codigo, detalles } } = e
  if (estado === 410) return { tipo: 'vencido' }
  if (estado === 429) return { tipo: 'espera', segundos: typeof detalles?.reintentarEn === 'number' && detalles.reintentarEn > 0 ? detalles.reintentarEn : 60 }
  if (CAMBIO.has(codigo)) return { tipo: 'cambio', yaFirmado: codigo === 'YA_FIRMADO' }
  if (codigo === 'LECTURA_INCOMPLETA') return { tipo: 'sin leer' }
  if (codigo === 'TRAZO_INVALIDO') return { tipo: 'otra', texto: MUY_CORTA }
  if (codigo === 'ALMACEN_NO_DISPONIBLE') return { tipo: 'otra', texto: 'No se guardó tu firma. Reintenta.' }
  if (estado === 0 || estado >= 500) return { tipo: 'duda' }
  return { tipo: 'otra', texto: 'No se guardó tu firma. Firma en la caja.' }
}

export const textoDeEspera = (segundos: number): string => {
  const m = Math.ceil(segundos / 60)
  return `Espera ${m} ${m === 1 ? 'minuto' : 'minutos'} y vuelve a intentar, o firma en la caja.`
}
