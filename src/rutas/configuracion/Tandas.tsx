import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Typography from '@mui/material/Typography'
import { useId, useState } from 'react'
import { formatoNumero } from '../../lib/formato'

/** Con miles de renglones pintarlos todos traba la pantalla: se ven por tandas. */
export const POR_TANDA = 100

export function useTandas(total: number) {
  const prefijo = useId()
  const [vistas, setVistas] = useState(POR_TANDA)
  const idDe = (i: number) => `${prefijo}${i}`
  const verMas = () => {
    setVistas(vistas + POR_TANDA)
    // El botón se va o cambia: el foco sigue en el primero de los nuevos (que lleva `tabIndex={-1}`).
    setTimeout(() => document.getElementById(idDe(vistas))?.focus(), 0)
  }
  return { vistas, idDe, total, verMas }
}

/** `que` distingue este botón de los de otras listas de la misma pantalla. */
export function VerMas({ tandas: { vistas, total, verMas }, que }: { tandas: ReturnType<typeof useTandas>; que?: string }) {
  const faltan = total - vistas
  if (faltan <= 0) return null
  const texto = `Ver ${Math.min(POR_TANDA, faltan)} más`
  return (
    <Box sx={{ mt: 2, display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 3 }}>
      <Button variant="outlined" onClick={verMas} aria-label={que && `${texto}: ${que}`}>{texto}</Button>
      <Typography role="status" sx={{ color: 'text.secondary' }}>Se ven {formatoNumero(vistas)} de {formatoNumero(total)}.</Typography>
    </Box>
  )
}
