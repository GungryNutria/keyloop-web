import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import type { RefObject } from 'react'
import { Tecla } from '../../componentes/Tecla'
import { Buscador } from './Buscador'

// Encabezado de 56 px: la búsqueda siempre visible (DESIGN.md) y el acceso al mapa de atajos.
export function Encabezado({ busqueda, onAtajos }: { busqueda: RefObject<HTMLInputElement | null>; onAtajos: () => void }) {
  return (
    <Box
      component="header"
      sx={{
        height: 56,
        flexShrink: 0,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 4,
        px: 6,
        bgcolor: 'background.paper',
        borderBottom: 1,
        borderColor: 'hairline',
      }}
    >
      <Buscador campo={busqueda} />
      <Button variant="outlined" onClick={onAtajos} sx={{ gap: 2, color: 'text.primary', borderColor: 'inputBorder' }}>
        Atajos <Tecla>?</Tecla>
      </Button>
    </Box>
  )
}
