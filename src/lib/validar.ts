// Validaciones del cliente para datos opcionales (REQ-52): solo se aplican si el dato se captura.
// La API vuelve a validar; estas reglas solo evitan el viaje.

export const limpiarCelular = (s: string) => s.replace(/\s/g, '')
export const celularValido = (s: string) => /^\d{10}$/.test(limpiarCelular(s))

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

export const MSG_CELULAR = 'El celular tiene 10 dígitos.'
export const MSG_CORREO = 'Escribe un correo como nombre@correo.example.'
