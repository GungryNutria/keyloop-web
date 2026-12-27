import { ETIQUETA_TELEFONO } from '../../componentes/CampoTelefono'
import { errorCelular, limpiarCelular, MSG_CORREO, normalizarCorreo } from '../../lib/validar'

// Datos opcionales que la caja puede completar en línea (REQ-129), con su etiqueta, su control y su validación.
export type CampoCompletable =
  | 'celular' | 'correo' | 'tenencia' | 'razonSocial' | 'escuela' | 'alumno' | 'nivel'
  | 'dependenciaMotivo' | 'marcaModelo' | 'placas'

/** Lo que se pide de un escolar según su relación con la escuela (spec 040, A7 y A8). Sin saberla no se pide nada. */
export type CampoEscolar = 'escuela' | 'alumno' | 'nivel'
export const camposDeEscolar = (puesto: string | null | undefined): CampoEscolar[] => (!puesto ? [] : puesto === 'docente' ? ['escuela'] : ['alumno', 'nivel'])

interface Definicion {
  etiqueta: string
  /** Cómo se llama el campo al abrirlo, si no es la etiqueta: igual que en la ficha y en el alta. */
  campo?: string
  guardado: string
  opciones?: [valor: string, texto: string][]
}

export const TENENCIAS: [string, string][] = [['propietario', 'Propietario'], ['inquilino', 'Inquilino']]
export const NIVELES: [string, string][] = [['kinder', 'Kinder'], ['primaria', 'Primaria'], ['secundaria', 'Secundaria']]

export const CAMPOS: Record<CampoCompletable, Definicion> = {
  celular: { etiqueta: 'teléfono', campo: ETIQUETA_TELEFONO, guardado: 'Teléfono guardado' },
  correo: { etiqueta: 'correo', guardado: 'Correo guardado' },
  tenencia: { etiqueta: 'tipo de residente', guardado: 'Tipo de residente guardado', opciones: TENENCIAS },
  razonSocial: { etiqueta: 'razón social', guardado: 'Razón social guardada' },
  escuela: { etiqueta: 'escuela', guardado: 'Escuela guardada' },
  alumno: { etiqueta: 'alumno', guardado: 'Alumno guardado' },
  nivel: { etiqueta: 'nivel', guardado: 'Nivel guardado', opciones: NIVELES },
  dependenciaMotivo: { etiqueta: 'dependencia o motivo', guardado: 'Dependencia o motivo guardado' },
  marcaModelo: { etiqueta: 'marca o modelo', guardado: 'Marca o modelo guardado' },
  placas: { etiqueta: 'placas', guardado: 'Placas guardadas' },
}

/** El valor limpio listo para la API, o el error que se ve junto al campo. */
export function validarCampo(campo: CampoCompletable, crudo: string): { valor: string } | { error: string } {
  const v = crudo.trim()
  if (!v) return { error: 'Escribe el dato o cancela.' }
  if (campo === 'celular') return errorCelular(v) ? { error: errorCelular(v)! } : { valor: limpiarCelular(v) }
  if (campo === 'correo') {
    const c = normalizarCorreo(v)
    return c ? { valor: c } : { error: MSG_CORREO }
  }
  return { valor: v }
}

/** El texto con que se lee un valor de lista ("propietario" → "Propietario"). */
export const textoDe = (campo: CampoCompletable, valor: string) =>
  CAMPOS[campo].opciones?.find(([v]) => v === valor)?.[1] ?? valor
