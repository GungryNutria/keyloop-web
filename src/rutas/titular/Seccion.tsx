import Box from '@mui/material/Box'
import Typography from '@mui/material/Typography'
import type { ReactNode } from 'react'

// UX-D8 (spec 004): cada sección de la ficha lleva su `h2` y su superficie con filete; todas con el mismo espacio entre sí.
export const SUPERFICIE = { bgcolor: 'background.paper', border: 1, borderColor: 'hairline', borderRadius: 1.5 } as const

/** `enfocable`: el h2 recibe el foco por programa (el historial lo enfoca al cambiar de página, spec 016 UX-D8). */
/** `subtitulo` (spec 019, UX-2): texto secundario junto al título ("2 de 4 entran en la siguiente carga al panel"); en móvil baja de línea. */
export function Seccion({ id, titulo, subtitulo, accion, superficie = true, enfocable = false, children }: {
  id: string; titulo: string; subtitulo?: string; accion?: ReactNode; superficie?: boolean; enfocable?: boolean; children: ReactNode
}) {
  const h2 = (
    <Typography id={id} component="h2" tabIndex={enfocable ? -1 : undefined}
      sx={{ m: 0, fontSize: 16, fontWeight: 700, lineHeight: 1.25, display: 'flex', alignItems: 'center', minHeight: { xs: 44, md: 36 } }}>{titulo}</Typography>
  )
  return (
    <Box component="section" aria-labelledby={id} sx={{ minWidth: 0, ...(superficie ? SUPERFICIE : { border: '1px solid transparent' }) }}>
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 2, px: superficie ? 4 : 0, minHeight: { xs: 44, md: 36 } }}>
        {subtitulo ? (
          <Box sx={{ display: 'flex', alignItems: 'baseline', columnGap: 1.5, flexWrap: 'wrap', minWidth: 0 }}>
            {h2}
            <Typography component="span" sx={{ fontSize: 14, color: 'text.secondary', display: { xs: 'none', md: 'inline' } }}>{subtitulo}</Typography>
          </Box>
        ) : h2}
        {accion}
      </Box>
      {subtitulo && <Typography sx={{ fontSize: 14, color: 'text.secondary', display: { xs: 'block', md: 'none' }, px: superficie ? 4 : 0, mb: 1 }}>{subtitulo}</Typography>}
      {children}
    </Box>
  )
}
