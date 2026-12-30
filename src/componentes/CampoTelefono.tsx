import type { SxProps, Theme } from '@mui/material/styles'
import { useId, type ReactNode } from 'react'
import { capturarTelefono, MSG_TELEFONO_PEGADO } from '../lib/captura'
import { useCaptura } from '../lib/useCaptura'
import { Campo } from './Campo'

export const ETIQUETA_TELEFONO = 'Teléfono (WhatsApp)'

/** Spec 040 (A5 y A6): el teléfono de un titular. Solo números, 10 como máximo; lo pegado se limpia y nunca se corta. */
export function CampoTelefono({ id: idPropio, valor, onCambio, error, ayuda, descritoPor, sx }: {
  id?: string; valor: string; onCambio: (valor: string) => void; error?: ReactNode; ayuda?: string
  /** Id de un texto de fuera que también describe el campo. */
  descritoPor?: string
  /** Estilo del texto que se captura. */
  sx?: SxProps<Theme>
}) {
  const generado = useId()
  const id = idPropio ?? generado
  const { noCabe, alEscribir } = useCaptura(capturarTelefono, valor, onCambio)
  const mensaje = noCabe ? MSG_TELEFONO_PEGADO : error
  return (
    <Campo etiqueta={ETIQUETA_TELEFONO} id={id} inputMode="numeric" value={valor} onChange={(e) => alEscribir(e.target)} error={!!mensaje} helperText={mensaje || ayuda}
      slotProps={{ htmlInput: { sx, ...(descritoPor ? { 'aria-describedby': mensaje || ayuda ? `${descritoPor} ${id}-helper-text` : descritoPor } : {}) } }} />
  )
}
