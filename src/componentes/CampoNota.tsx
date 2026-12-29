import Box from '@mui/material/Box'
import Typography from '@mui/material/Typography'
import { useId } from 'react'
import { Campo } from './Campo'

/** La nota del titular (SPEC 004) admite hasta 300 caracteres. */
export const NOTA_MAXIMO = 300

// Nota del titular: multilínea, con tope y contador. La usan la ficha (Editar nota) y el alta en caja; también la retomará
// la caja en el pre-registro (spec 051), donde el residente no la captura.
export function CampoNota({ etiqueta, valor, onCambio, ayuda, id: idPropio, autoFocus }: {
  etiqueta: string
  valor: string
  onCambio: (nota: string) => void
  /** Texto bajo el campo, a la izquierda del contador. */
  ayuda?: string
  id?: string
  autoFocus?: boolean
}) {
  const generado = useId()
  const id = idPropio ?? generado
  const ayudaId = `${id}-ayuda`
  const contadorId = `${id}-contador`
  return (
    <Box>
      <Campo etiqueta={etiqueta} id={id} autoFocus={autoFocus} multiline minRows={3} value={valor} onChange={(e) => onCambio(e.target.value)}
        slotProps={{ htmlInput: { maxLength: NOTA_MAXIMO, 'aria-describedby': ayuda ? `${ayudaId} ${contadorId}` : contadorId } }} />
      <Box sx={{ display: 'flex', gap: 2, mt: 1, mx: 3, fontSize: 12, color: 'text.secondary' }}>
        {ayuda && <Typography id={ayudaId} sx={{ fontSize: 'inherit', color: 'inherit' }}>{ayuda}</Typography>}
        <Typography id={contadorId} aria-live="polite" sx={{ fontSize: 'inherit', color: 'inherit', ml: 'auto', whiteSpace: 'nowrap' }}>{valor.length} de {NOTA_MAXIMO}</Typography>
      </Box>
    </Box>
  )
}
