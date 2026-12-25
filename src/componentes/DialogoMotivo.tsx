import Button from '@mui/material/Button'
import Dialog from '@mui/material/Dialog'
import DialogActions from '@mui/material/DialogActions'
import DialogContent from '@mui/material/DialogContent'
import DialogTitle from '@mui/material/DialogTitle'
import Typography from '@mui/material/Typography'
import Box from '@mui/material/Box'
import { useState, type ReactNode } from 'react'
import { BotonDirecto } from './AccionDirecta'
import { Campo } from './Campo'

// Confirmación con motivo obligatorio (captura B4 y patrón de T-17): el foco inicial es el motivo, nunca el
// botón que confirma; la acción se activa al escribirlo; Esc cierra sin efecto.
// UX-D17 (spec 010): `texto` admite bloques (va en un div: dos párrafos dentro de un <p> son DOM inválido) y `maxLength` activa el contador.
export function DialogoMotivo({ titulo, texto, etiquetaAccion, placeholder, error, cargando, maxLength, etiquetaMotivo = 'Motivo (obligatorio)', directa, onConfirmar, onCerrar }: {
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
  /** Spec 035: la acción que se aplica al enviarla: botón rojo (o `color`), sin cerrar mientras se envía y con su recuadro de error. */
  directa?: { color?: 'error' | 'primary'; enviando: boolean; textoEnviando: string; enDuda: boolean; error: ReactNode }
  onConfirmar: (motivo: string) => void
  onCerrar: () => void
}) {
  const [motivo, setMotivo] = useState('')
  const cerrar = () => { if (!directa?.enviando) onCerrar() }
  return (
    <Dialog open onClose={cerrar} maxWidth="xs" aria-labelledby="dialogo-motivo-titulo">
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
        {directa?.error && <Box sx={{ mt: 3 }}>{directa.error}</Box>}
      </DialogContent>
      <DialogActions sx={{ p: 4, pt: 0, ...(directa ? { '@media (max-width: 599.95px)': { flexDirection: 'column-reverse' } } : {}) }}>
        <Button variant="outlined" onClick={cerrar} disabled={directa?.enviando}>Volver</Button>
        {directa ? (
          <BotonDirecto color={directa.color ?? 'error'} enviando={directa.enviando} textoEnviando={directa.textoEnviando} enDuda={directa.enDuda} disabled={!motivo.trim()} onClick={() => onConfirmar(motivo.trim())}>{etiquetaAccion}</BotonDirecto>
        ) : (
          <Button variant="contained" disabled={!motivo.trim() || cargando} onClick={() => onConfirmar(motivo.trim())}>{etiquetaAccion}</Button>
        )}
      </DialogActions>
    </Dialog>
  )
}
