import { tomarCodigo } from '../firma-publica/codigo'

// Spec 051: el enlace del pre-registro (`/registro#<token>`). Se quita de la dirección al leerlo. Es la única página pública que lo guarda, en
// `sessionStorage` y solo `{ token, venceEn }`: al abrir la cámara, un celular con poca memoria descarta la página, y el QR se quedó en la caja.

const CLAVE = 'registro.enlace'
/** Lo que genera la API: 32 bytes en base64url. Con otra cosa ni se le pregunta. */
const VALIDO = /^[\w-]{40,64}$/
/** Lo más que dura. Hasta que la API dice cuánto le queda, se guarda con esto. */
const HORAS = 48

export type Enlace = { en: 'bueno'; token: string } | { en: 'no sirve' } | { en: 'ninguno' }

export function guardarEnlace(token: string, venceEn: string): void {
  try { sessionStorage.setItem(CLAVE, JSON.stringify({ token, venceEn })) } catch { /* sin dónde guardar, solo se pierde al recargar */ }
}
export function borrarEnlace(): void {
  try { sessionStorage.removeItem(CLAVE) } catch { /* no había nada */ }
}

function guardado(): Enlace {
  const leer = (): { token?: unknown; venceEn?: unknown } | null => { try { return JSON.parse(sessionStorage.getItem(CLAVE) ?? 'null') } catch { return null } }
  const x = leer()
  if (typeof x?.token !== 'string' || !VALIDO.test(x.token)) return { en: 'ninguno' }
  if (typeof x.venceEn === 'string' && Date.parse(x.venceEn) <= Date.now()) { borrarEnlace(); return { en: 'no sirve' } }
  return { en: 'bueno', token: x.token }
}

/** El de la dirección o, al recargar, el guardado. */
export function tomarEnlace(): Enlace {
  const token = tomarCodigo()
  if (token === null) return guardado()
  if (!VALIDO.test(token)) { borrarEnlace(); return { en: 'no sirve' } }
  guardarEnlace(token, new Date(Date.now() + HORAS * 3_600_000).toISOString())
  return { en: 'bueno', token }
}

export const direccionDe = (token: string): string => `${window.location.origin}/registro#${token}`
