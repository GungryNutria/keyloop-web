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

/** Convierte lo que devolvió openapi-fetch (o una excepción de red) en un ErrorDeApi. */
export function comoErrorDeApi(estado: number, cuerpo: unknown): ErrorDeApi {
  return new ErrorDeApi(estado, esErrorApi(cuerpo) ? cuerpo : { codigo: 'ERROR', mensaje: 'Algo salió mal. Reintenta.' })
}

export function errorDeRed(): ErrorDeApi {
  return new ErrorDeApi(0, SIN_CONEXION)
}
