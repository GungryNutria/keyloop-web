// Validaciones del cliente para datos opcionales (REQ-52): solo se aplican si el dato se captura.
// La API vuelve a validar; estas reglas solo evitan el viaje.

export const limpiarCelular = (s: string) => s.replace(/\s/g, '')
export const celularValido = (s: string) => /^\d{10}$/.test(limpiarCelular(s))

// Un solo @, usuario y dominio no vacíos, dominio con punto y TLD de 2 o más letras, sin espacios ni caracteres inválidos.
const CORREO = /^[a-z0-9._%+-]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/

/** El correo recortado y en minúsculas, o null si no tiene formato. */
export function normalizarCorreo(s: string): string | null {
  const c = s.trim().toLowerCase()
  return CORREO.test(c) ? c : null
}

export const MSG_CELULAR = 'El celular tiene 10 dígitos.'
export const MSG_CORREO = 'Escribe un correo como nombre@correo.example.'
