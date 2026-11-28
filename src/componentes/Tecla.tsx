import Box from '@mui/material/Box'
import type { SxProps, Theme } from '@mui/material/styles'

// Pista de una tecla junto a su acción (DESIGN.md: "Cobrar  F2"). Decorativa: la acción ya tiene nombre.
export function Tecla({ children, sx }: { children: string; sx?: SxProps<Theme> }) {
  return (
    <Box
      component="kbd"
      aria-hidden="true"
      sx={[
        {
          display: { xs: 'none', md: 'inline-block' }, // sin atajos a la vista por debajo de md (UX-D7)
          font: 'inherit',
          fontSize: 13,
          lineHeight: 1.3,
          px: 1.5,
          py: 0.5,
          border: 1,
          borderColor: 'inputBorder',
          borderRadius: '4px',
          color: 'text.primary',
          bgcolor: 'background.paper',
          whiteSpace: 'nowrap',
        },
        ...(Array.isArray(sx) ? sx : [sx]),
      ]}
    >
      {children}
    </Box>
  )
}
