// Forma de los errores de la API (plan.md, Contratos): { codigo, mensaje, campos?, detalles? }.
export interface ErrorApi {
  codigo: string
  mensaje: string
  campos?: { campo: string; codigo: string; mensaje: string }[]
  detalles?: Record<string, unknown>
}

export class ErrorDeApi extends Error {
  readonly estado: number
  readonly error: ErrorApi

  constructor(estado: number, error: ErrorApi) {
    super(error.mensaje)
    this.estado = estado
    this.error = error
  }
}

export function esErrorApi(x: unknown): x is ErrorApi {
  return typeof x === 'object' && x !== null && 'codigo' in x && 'mensaje' in x
}

const SIN_CONEXION: ErrorApi = {
  codigo: 'SIN_CONEXION',
  mensaje: 'No se pudo conectar con el servidor. Revisa la conexión y reintenta.',
}

/** 409 al chocar con el índice único de la `Idempotency-Key`: el envío anterior ya quedó guardado, y repetirlo con la misma llave devuelve lo que hizo. */
export const SOLICITUD_EN_CURSO = 'SOLICITUD_EN_CURSO'

/** La API contestó sobre este cuerpo: no se guardó. Un 401, un 403 o el 409 `ELEGIR_PRIVADA` llegan antes de mirar la llave y no dicen nada del envío anterior. */
export const noSeGuardo = (e: ErrorDeApi) => [400, 409, 410, 422].includes(e.estado) && ![SOLICITUD_EN_CURSO, 'ELEGIR_PRIVADA'].includes(e.error.codigo)

const SIN_FORMA = 'ERROR'
/** La respuesta traía un error de keyloop-api. Lo demás lo pudo contestar el proxy. */
export const esDeLaApi = (e: ErrorDeApi) => e.estado !== 0 && e.error.codigo !== SIN_FORMA

/** Convierte lo que devolvió openapi-fetch (o una excepción de red) en un ErrorDeApi. */
export function comoErrorDeApi(estado: number, cuerpo: unknown): ErrorDeApi {
  return new ErrorDeApi(estado, esErrorApi(cuerpo) ? cuerpo : { codigo: SIN_FORMA, mensaje: 'Algo salió mal. Reintenta.' })
}

export function errorDeRed(): ErrorDeApi {
  return new ErrorDeApi(0, SIN_CONEXION)
}
