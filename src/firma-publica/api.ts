import { comoErrorDeApi, ErrorDeApi, errorDeRed } from '../api/errores'
import type { components } from '../api/tipos'

// Spec 045: lo que habla la página pública con la API. Sin sesión ni cookies; el código va en el cuerpo, nunca en la dirección.

export type Vista = components['schemas']['FirmaCelularDto']
export type Texto = components['schemas']['TextoFirmaDto']
export type Clase = Vista['documentos'][number]['clase']
type Firma = Omit<components['schemas']['FirmarEnCelularDto'], 'token'>

/** En una red mala, una petición puede quedarse colgada sin fallar nunca. Firmar tarda más: la API arma el PDF. */
const TOPE_MS = { abrir: 30_000, texto: 30_000, firmar: 120_000 } as const

async function pedir<T>(que: keyof typeof TOPE_MS, cuerpo: object): Promise<T> {
  const control = new AbortController()
  const tope = setTimeout(() => control.abort(), TOPE_MS[que])
  try {
    const r = await fetch(`/api/v1/firma/${que}`, {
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

export const abrir = (token: string) => pedir<Vista>('abrir', { token })
export const leerTexto = (token: string, clase: Clase) => pedir<Texto>('texto', { token, clase })
export const firmar = (token: string, firma: Firma) => pedir<Vista>('firmar', { token, ...firma })
