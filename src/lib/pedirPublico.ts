import { comoErrorDeApi, ErrorDeApi, errorDeRed } from '../api/errores'

/**
 * Lo que hablan con la API las páginas públicas: la firma (spec 045) y el pre-registro (spec 051). Sin sesión ni cookies; el enlace va en el cuerpo, nunca
 * en la dirección. `topeMs`: en una red mala, una petición puede quedarse colgada sin fallar nunca.
 */
export async function pedirPublico<T>(ruta: string, cuerpo: object, topeMs: number): Promise<T> {
  const control = new AbortController()
  const tope = setTimeout(() => control.abort(), topeMs)
  try {
    const r = await fetch(`/api/v1/${ruta}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo), credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer', redirect: 'error', signal: control.signal,
    })
    // Un proxy puede contestar sin el formato de la API. Si se corta a media respuesta, pudo guardarse: es como quedarse sin red.
    const texto = await r.text()
    let datos: unknown
    try { datos = JSON.parse(texto) } catch { datos = undefined }
    if (!r.ok) throw comoErrorDeApi(r.status, datos)
    if (datos === undefined) throw errorDeRed()
    return datos as T
  } catch (e) {
    throw e instanceof ErrorDeApi ? e : errorDeRed()
  } finally {
    clearTimeout(tope)
  }
}
