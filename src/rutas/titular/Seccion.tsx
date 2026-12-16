import Box from '@mui/material/Box'
import Typography from '@mui/material/Typography'
import type { ReactNode } from 'react'

// UX-D8 (spec 004): cada sección de la ficha lleva su `h2` y su superficie con filete; todas con el mismo espacio entre sí.
export const SUPERFICIE = { bgcolor: 'background.paper', border: 1, borderColor: 'hairline', borderRadius: 1.5 } as const

/** `enfocable`: el h2 recibe el foco por programa (el historial lo enfoca al cambiar de página, spec 016 UX-D8). */
export function Seccion({ id, titulo, accion, superficie = true, enfocable = false, children }: {
  id: string; titulo: string; accion?: ReactNode; superficie?: boolean; enfocable?: boolean; children: ReactNode
}) {
  return (
    <Box component="section" aria-labelledby={id} sx={{ minWidth: 0, ...(superficie ? SUPERFICIE : { border: '1px solid transparent' }) }}>
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 2, px: superficie ? 4 : 0, minHeight: { xs: 44, md: 36 } }}>
        <Typography id={id} component="h2" tabIndex={enfocable ? -1 : undefined}
          sx={{ m: 0, fontSize: 16, fontWeight: 700, lineHeight: 1.25, display: 'flex', alignItems: 'center', minHeight: { xs: 44, md: 36 } }}>{titulo}</Typography>
        {accion}
      </Box>
      {children}
    </Box>
  )
}
