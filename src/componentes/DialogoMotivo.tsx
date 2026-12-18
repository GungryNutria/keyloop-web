import Button from '@mui/material/Button'
import Dialog from '@mui/material/Dialog'
import DialogActions from '@mui/material/DialogActions'
import DialogContent from '@mui/material/DialogContent'
import DialogTitle from '@mui/material/DialogTitle'
import Typography from '@mui/material/Typography'
import Box from '@mui/material/Box'
import { useState, type ReactNode } from 'react'
import { Campo } from './Campo'

// Confirmación con motivo obligatorio (captura B4 y patrón de T-17): el foco inicial es el motivo, nunca el
// botón que confirma; la acción se activa al escribirlo; Esc cierra sin efecto.
// UX-D17 (spec 010): `texto` admite bloques (va en un div: dos párrafos dentro de un <p> son DOM inválido) y `maxLength` activa el contador.
export function DialogoMotivo({ titulo, texto, etiquetaAccion, placeholder, error, cargando, maxLength, etiquetaMotivo = 'Motivo (obligatorio)', onConfirmar, onCerrar }: {
  titulo: string
  texto: ReactNode
  etiquetaAccion: string
  placeholder: string
  error?: string | null
  cargando?: boolean
  /** Tope del motivo; con él, la ayuda muestra el contador `n/max`. */
  maxLength?: number
  /** Spec 019: la solicitud de suspensión pide "Justificación (obligatoria)". */
  etiquetaMotivo?: string
  onConfirmar: (motivo: string) => void
  onCerrar: () => void
}) {
  const [motivo, setMotivo] = useState('')
  return (
    <Dialog open onClose={onCerrar} maxWidth="xs" aria-labelledby="dialogo-motivo-titulo">
      <DialogTitle id="dialogo-motivo-titulo" sx={{ fontWeight: 700 }}>{titulo}</DialogTitle>
      <DialogContent>
        <Typography component="div" sx={{ mb: 3 }}>{texto}</Typography>
        <Campo
          etiqueta={etiquetaMotivo} autoFocus multiline minRows={2} value={motivo} placeholder={placeholder}
          onChange={(e) => setMotivo(maxLength ? e.target.value.slice(0, maxLength) : e.target.value)}
          {...(maxLength
            ? {
              slotProps: { htmlInput: { maxLength } },
              helperText: <Box component="span" sx={{ display: 'block', textAlign: 'right' }}>{motivo.length}/{maxLength}</Box>,
            }
            : {})}
        />
        {error && <Typography role="alert" color="error" sx={{ mt: 2 }}>{error}</Typography>}
      </DialogContent>
      <DialogActions sx={{ p: 4, pt: 0 }}>
        <Button variant="outlined" onClick={onCerrar}>Volver</Button>
        <Button variant="contained" disabled={!motivo.trim() || cargando} onClick={() => onConfirmar(motivo.trim())}>{etiquetaAccion}</Button>
      </DialogActions>
    </Dialog>
  )
}
