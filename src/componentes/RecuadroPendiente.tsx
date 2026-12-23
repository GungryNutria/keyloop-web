import Box from '@mui/material/Box'
import Typography from '@mui/material/Typography'
import type { ReactNode } from 'react'

/** Algo que falta hacer dentro de un panel (spec 028, frames 02 y 20): filete azul a la izquierda, dos líneas y, si hay, su acción. */
export function RecuadroPendiente({ titulo, detalle, accion }: { titulo: string; detalle: string; accion?: ReactNode }) {
  return (
    <Box role="status" sx={{
      display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 4, flexWrap: { xs: 'wrap', sm: 'nowrap' },
      border: 1, borderColor: 'hairline', borderLeft: 4, borderLeftColor: 'primary.main', borderRadius: 1.5, px: 3, py: 2.5,
    }}>
      <Box sx={{ minWidth: 0 }}>
        <Typography sx={{ fontWeight: 700 }}>{titulo}</Typography>
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>{detalle}</Typography>
      </Box>
      {accion && <Box sx={{ flexShrink: 0 }}>{accion}</Box>}
    </Box>
  )
}
