import StickyNote2Outlined from '@mui/icons-material/StickyNote2Outlined'
import Box from '@mui/material/Box'
import Typography from '@mui/material/Typography'
import { useId, type ReactNode } from 'react'

// Nota del titular (SPEC 004, mockups 04, 05, 12 y 13): destacada con el borde primario y un filete izquierdo de 4 px.
// Se lee en la ficha y en el cobro; sin nota no se muestra nada.
export function NotaDelTitular({ nota, accion }: { nota: string | null | undefined; accion?: ReactNode }) {
  const id = useId()
  if (!nota) return null
  return (
    <Box role="note" aria-labelledby={id}
      sx={{
        display: 'flex', flexWrap: { xs: 'wrap', md: 'nowrap' }, alignItems: 'flex-start', gap: 3, minWidth: 0,
        bgcolor: 'background.paper', border: 1, borderLeft: 4, borderColor: 'primary.main', borderRadius: 1.5, pl: 3, pr: 4, pt: 2, pb: 3,
      }}>
      <StickyNote2Outlined aria-hidden="true" sx={{ color: 'primary.main', fontSize: 20, mt: 0.5, flexShrink: 0 }} />
      <Box sx={{ flex: 1, minWidth: 0, flexBasis: { xs: 'calc(100% - 32px)', md: 'auto' } }}>
        <Typography id={id} component="span" sx={{ display: 'block', fontSize: 13, fontWeight: 700, color: 'primary.main', letterSpacing: '.02em', mt: 0.5 }}>
          Nota del titular
        </Typography>
        <Typography sx={{ fontSize: 16, fontWeight: 600, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{nota}</Typography>
      </Box>
      {accion && <Box sx={{ flexShrink: 0, ml: { xs: 8, md: 0 } }}>{accion}</Box>}
    </Box>
  )
}
