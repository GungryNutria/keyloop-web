import type { components } from '../../api/tipos'
import { formatoFechaHora } from '../../lib/formato'
import { limpiarCelular } from '../../lib/validar'

// Spec 021 (T-5, D-4 de docs/diseno/021/spec/021-recordatorios.md): la fila «Avisos por WhatsApp» de la ficha. Lógica pura, sin React.

type Ficha = Pick<components['schemas']['TitularFichaDto'], 'tipo' | 'celular' | 'telefonoProvisional' | 'avisosWhatsapp'>

/** Visita programada y personal especial no tienen la fila: no se les cobra periodo. */
export const llevaAvisos = (tipo: Ficha['tipo']) => tipo !== 'visita_programada' && tipo !== 'personal_especial'

/**
 * Por qué no se pueden activar (se lee junto al interruptor, no en un tooltip). Solo cuenta al encender: si ya acepta, apagar
 * siempre se puede. La API oculta el provisional como `celular: null` y lo marca con `telefonoProvisional`.
 */
export function razonSinCelular(f: Ficha): string | null {
  if (f.celular) return null
  return f.telefonoProvisional
    ? 'Teléfono provisional: registra el real con Editar para poder activarlos.'
    : 'Sin teléfono: regístralo con Editar para poder activarlos.'
}

/** La línea de abajo del interruptor: quién lo marcó y cuándo, o qué preguntarle. */
export function detalleDeAvisos(f: Ficha, zona: string): string {
  const razon = razonSinCelular(f)
  const a = f.avisosWhatsapp
  if (!a.acepta) return razon ?? 'Pregúntale si quiere un aviso antes de que venza su pago.'
  if (!a.actualizadoEn) return 'Acepta avisos en este teléfono.'
  const cuando = formatoFechaHora(a.actualizadoEn, zona)
  // La API no dice qué usuario de la caja lo marcó: el nombre se lee en el Historial.
  return a.origen === 'portal' ? `Lo marcó el residente en el portal · ${cuando.split(',')[0]}` : `Se marcó en la caja · ${cuando}`
}

/** D-4: al editar, si cambia el teléfono de alguien que aceptaba, se le avisa al cajero antes de guardar. */
export function cambioQuitaAceptacion(acepta: boolean, celularGuardado: string | null, celularEscrito: string): boolean {
  return acepta && !!celularGuardado && limpiarCelular(celularEscrito) !== celularGuardado
}

export const AVISO_CAMBIO_DE_TELEFONO = 'Al cambiar el teléfono se quita su aceptación de avisos por WhatsApp. Después de guardar, pregúntale otra vez.'
