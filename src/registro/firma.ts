import { ErrorDeApi } from '../api/errores'
import { pedirFirma } from './api'

/**
 * El enlace de 30 minutos con que se lee y se firma en `/firma/*` (spec 051). Es interno: se pide al necesitarlo y, si ya no sirve (410 de `/firma/*`), se
 * pide otro sin avisar. Nunca dos a la vez: el nuevo cancela al anterior. Con `sinRepetir` (al firmar), el 410 se devuelve: un enlace nuevo no sirve para
 * firmar lo que no se leyó con él, y la firma no se manda otra vez sin la persona.
 */
export function crearPermisoDeFirma(token: string) {
  let actual: Promise<string> | null = null
  const dame = () => {
    if (!actual) {
      const este = pedirFirma(token).then((f) => f.token)
      actual = este
      este.catch(() => { if (actual === este) actual = null })
    }
    return actual
  }
  return async <T>(hacer: (enlace: string) => Promise<T>, { sinRepetir = false } = {}): Promise<T> => {
    const usado = dame()
    const enlace = await usado
    try {
      return await hacer(enlace)
    } catch (e) {
      if (!(e instanceof ErrorDeApi && e.estado === 410)) throw e
      if (actual === usado) actual = null
      if (sinRepetir) throw e
      return hacer(await dame())
    }
  }
}
export type PermisoDeFirma = ReturnType<typeof crearPermisoDeFirma>
