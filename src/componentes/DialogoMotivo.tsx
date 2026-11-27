import Button from '@mui/material/Button'
import Dialog from '@mui/material/Dialog'
import DialogActions from '@mui/material/DialogActions'
import DialogContent from '@mui/material/DialogContent'
import DialogTitle from '@mui/material/DialogTitle'
import Typography from '@mui/material/Typography'
import { useState } from 'react'
import { Campo } from './Campo'

// Confirmación con motivo obligatorio (captura B4 y patrón de T-17): el foco inicial es el motivo, nunca el
// botón que confirma; la acción se activa al escribirlo; Esc cierra sin efecto.
export function DialogoMotivo({ titulo, texto, etiquetaAccion, placeholder, error, cargando, onConfirmar, onCerrar }: {
  titulo: string
  texto: string
  etiquetaAccion: string
  placeholder: string
  error?: string | null
  cargando?: boolean
  onConfirmar: (motivo: string) => void
  onCerrar: () => void
}) {
  const [motivo, setMotivo] = useState('')
  return (
    <Dialog open onClose={onCerrar} maxWidth="xs" aria-labelledby="dialogo-motivo-titulo">
      <DialogTitle id="dialogo-motivo-titulo" sx={{ fontWeight: 700 }}>{titulo}</DialogTitle>
      <DialogContent>
        <Typography sx={{ mb: 3 }}>{texto}</Typography>
        <Campo etiqueta="Motivo (obligatorio)" autoFocus multiline minRows={2} value={motivo} placeholder={placeholder} onChange={(e) => setMotivo(e.target.value)} />
        {error && <Typography role="alert" color="error" sx={{ mt: 2 }}>{error}</Typography>}
      </DialogContent>
      <DialogActions sx={{ p: 4, pt: 0 }}>
        <Button variant="outlined" onClick={onCerrar}>Volver</Button>
        <Button variant="contained" disabled={!motivo.trim() || cargando} onClick={() => onConfirmar(motivo.trim())}>{etiquetaAccion}</Button>
      </DialogActions>
    </Dialog>
  )
}
