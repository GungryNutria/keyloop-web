import { celularValido, limpiarCelular, MSG_CELULAR, MSG_CORREO, normalizarCorreo } from '../../lib/validar'

// Datos opcionales que la caja puede completar en línea (REQ-129), con su etiqueta, su control y su validación.
export type CampoCompletable =
  | 'celular' | 'correo' | 'tenencia' | 'razonSocial' | 'escuela' | 'alumno' | 'nivel'
  | 'marcaModelo' | 'placas'

interface Definicion {
  etiqueta: string
  guardado: string
  opciones?: [valor: string, texto: string][]
}

export const TENENCIAS: [string, string][] = [['propietario', 'Propietario'], ['inquilino', 'Inquilino']]
export const NIVELES: [string, string][] = [['kinder', 'Kinder'], ['primaria', 'Primaria'], ['secundaria', 'Secundaria']]

export const CAMPOS: Record<CampoCompletable, Definicion> = {
  celular: { etiqueta: 'celular', guardado: 'Celular guardado' },
  correo: { etiqueta: 'correo', guardado: 'Correo guardado' },
  tenencia: { etiqueta: 'tenencia', guardado: 'Tenencia guardada', opciones: TENENCIAS },
  razonSocial: { etiqueta: 'razón social', guardado: 'Razón social guardada' },
  escuela: { etiqueta: 'escuela', guardado: 'Escuela guardada' },
  alumno: { etiqueta: 'alumno', guardado: 'Alumno guardado' },
  nivel: { etiqueta: 'nivel', guardado: 'Nivel guardado', opciones: NIVELES },
  marcaModelo: { etiqueta: 'marca o modelo', guardado: 'Marca o modelo guardado' },
  placas: { etiqueta: 'placas', guardado: 'Placas guardadas' },
}

/** El valor limpio listo para la API, o el error que se ve junto al campo. */
export function validarCampo(campo: CampoCompletable, crudo: string): { valor: string } | { error: string } {
  const v = crudo.trim()
  if (!v) return { error: 'Escribe el dato o cancela.' }
  if (campo === 'celular') return celularValido(v) ? { valor: limpiarCelular(v) } : { error: MSG_CELULAR }
  if (campo === 'correo') {
    const c = normalizarCorreo(v)
    return c ? { valor: c } : { error: MSG_CORREO }
  }
  return { valor: v }
}

/** El texto con que se lee un valor de lista ("propietario" → "Propietario"). */
export const textoDe = (campo: CampoCompletable, valor: string) =>
  CAMPOS[campo].opciones?.find(([v]) => v === valor)?.[1] ?? valor
