// Validaciones del cliente para datos opcionales (REQ-52): solo se aplican si el dato se captura.
// La API vuelve a validar; estas reglas solo evitan el viaje.

export const limpiarCelular = (s: string) => s.replace(/\s/g, '')
// El teléfono provisional (REQ-13) se escribe como regex para que ese valor no viaje en el código del cliente.
export const esProvisional = (s: string) => /^0{10}$/.test(limpiarCelular(s))
export const celularValido = (s: string) => /^\d{10}$/.test(limpiarCelular(s)) && !esProvisional(s)
/** El error de un teléfono capturado (FX-6 paso 1), o null si sirve. Vacío lo decide quien llama. */
export const errorCelular = (s: string) => (esProvisional(s) ? MSG_PROVISIONAL : celularValido(s) ? null : MSG_CELULAR)

// Misma lógica que normalizarCorreo de keyloop-api (src/core/contacto.ts): un solo @, usuario y dominio no vacíos,
// dominio con punto y TLD de 2 o más letras, sin espacios ni caracteres inválidos.
const USUARIO = /^[a-z0-9!#$%&'*+/=?^_`{|}~-]+(\.[a-z0-9!#$%&'*+/=?^_`{|}~-]+)*$/
const ETIQUETA = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?$/

/** El correo recortado y en minúsculas, o null si no tiene formato. */
export function normalizarCorreo(s: string): string | null {
  const t = s.trim().toLowerCase()
  const partes = t.split('@')
  if (partes.length !== 2) return null
  const [usuario, dominio] = partes as [string, string]
  if (usuario.length === 0 || usuario.length > 64 || !USUARIO.test(usuario)) return null
  const etiquetas = dominio.split('.')
  if (dominio.length > 253 || etiquetas.length < 2) return null
  if (!etiquetas.every((e) => e.length <= 63 && ETIQUETA.test(e))) return null
  return /^[a-z]{2,}$/.test(etiquetas[etiquetas.length - 1]!) ? t : null
}

export const MSG_CELULAR = 'Escriba un teléfono de 10 dígitos'
export const MSG_PROVISIONAL = 'Escriba el teléfono real del titular'
export const MSG_CORREO = 'Escribe un correo como nombre@correo.example.'
