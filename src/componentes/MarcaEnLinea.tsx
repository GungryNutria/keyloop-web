import PublicIcon from '@mui/icons-material/Public'
import Box from '@mui/material/Box'
import { colores } from '../tema/tokens'

/**
 * Spec 020 F2 (diseño 020-f2, frames 09 y 10): la marca «En línea» de un ticket cobrado por la pasarela, sin cajero. Rectángulo con
 * borde `primary` y globo, para que no se confunda con «Tarjeta» de la caja (que va como texto). Nunca solo color: lleva el texto.
 */
export function MarcaEnLinea() {
  return (
    <Box component="span" sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5, height: 24, px: 1.25, border: 1, borderColor: colores.primary, borderRadius: '2px', bgcolor: colores.surface, color: colores.primary, fontSize: 13, fontWeight: 700, whiteSpace: 'nowrap', verticalAlign: 'middle' }}>
      <PublicIcon sx={{ fontSize: 16 }} aria-hidden="true" />
      En línea
    </Box>
  )
}
