import { ELEGIR_PRIVADA, eventosApi, NO_AUTENTICADO } from '../api/cliente'
import { ErrorDeApi } from '../api/errores'
import { enviarFormulario, type OpcionesDeEnvio } from './enviarFormulario'

/** Sube un formulario con archivos desde la caja. */
export const subirFormulario = (ruta: string, cuerpo: FormData, x: Pick<OpcionesDeEnvio, 'onAvance' | 'senal'> = {}): Promise<unknown> =>
  enviarFormulario(ruta, cuerpo, x).catch((e: unknown) => {
    // Lo mismo que hace `cliente.ts` con las demás llamadas.
    if (e instanceof ErrorDeApi && e.estado === 401) eventosApi.dispatchEvent(new Event(NO_AUTENTICADO))
    else if (e instanceof ErrorDeApi && e.error.codigo === 'ELEGIR_PRIVADA') eventosApi.dispatchEvent(new Event(ELEGIR_PRIVADA))
    throw e
  })
